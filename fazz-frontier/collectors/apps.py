"""App performance monitor: Fazz apps and their Indonesian competitors.

Sources (public, no credentials):
- Google Play public storefront via the open-source google-play-scraper (Indonesia, Indonesian).
Every run appends one dated point per app to the history, so trends are real and start
from the first collection. Review statistics are computed from the newest public reviews
(a convenience sample, labelled as such). No reviewer identity is stored.
"""
import datetime as dt, hashlib, json, re, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from google_play_scraper import app as play_app, reviews as play_reviews, Sort

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/apps.json'
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
TODAY = NOW.date().isoformat()
SAMPLE = 100

# (play id, display name, group, segment)
APPS = [
    ('com.payfazz.android', 'Payfazz', 'Fazz', 'Agent & PPOB'),
    ('com.fazz.fazza_android', 'Fazza', 'Fazz', 'Consumer wallet & savings'),
    ('org.owline.kasirpintar', 'Kasir Pintar', 'Fazz', 'Merchant POS'),
    ('com.bukalapak.mitra', 'Mitra Bukalapak', 'Competitor', 'Agent & PPOB'),
    ('com.shopee.mitra.id', 'Mitra Shopee', 'Competitor', 'Agent & PPOB'),
    ('com.bukuwarung', 'BukuWarung', 'Competitor', 'Agent & PPOB'),
    ('id.dana', 'DANA', 'Competitor', 'Consumer wallet & savings'),
    ('ovo.id', 'OVO', 'Competitor', 'Consumer wallet & savings'),
    ('com.gojek.gopay', 'GoPay', 'Competitor', 'Consumer wallet & savings'),
    ('com.shopeepay.id', 'ShopeePay', 'Competitor', 'Consumer wallet & savings'),
    ('id.flip', 'Flip', 'Competitor', 'Consumer wallet & savings'),
    ('com.innovecto.etalastic', 'Qasir', 'Competitor', 'Merchant POS'),
    ('com.valar.pintu', 'Pintu', 'Competitor', 'Crypto & investing'),
    ('id.co.bitcoin', 'Indodax', 'Competitor', 'Crypto & investing'),
    ('com.binance.cloud.tokocrypto', 'Tokocrypto', 'Competitor', 'Crypto & investing'),
    ('com.rekeningku', 'Reku', 'Competitor', 'Crypto & investing'),
    ('com.EmasDigi', 'Pluang', 'Competitor', 'Crypto & investing'),
]
THEMES = [
    ('Transactions & balance', r'transaksi|saldo|transfer|top.?up|pembayaran|bayar|pulsa|token|tarik|withdraw|deposit'),
    ('Login & verification', r'login|masuk|daftar|verifikasi|otp|akun|ktp|kyc|blokir|terblokir'),
    ('Reliability & speed', r'error|eror|lambat|lemot|loading|gangguan|gagal|crash|force close|bug|update'),
    ('Customer support', r'\bcs\b|customer service|layanan|respon|bantuan|komplain|keluhan|hubungi'),
    ('Fees & pricing', r'biaya|mahal|murah|harga|admin|potongan|fee|bunga'),
    ('Fraud & security', r'penipu|tipu|scam|hack|dibobol|hilang|keamanan|aman'),
]


def play(aid):
    meta = play_app(aid, lang='id', country='id')
    review_error = None
    try:
        rows, _ = play_reviews(aid, lang='id', country='id', sort=Sort.NEWEST, count=SAMPLE)
    except Exception as err:
        rows, review_error = [], type(err).__name__
    items, themes_all, themes_neg, replied = [], {t: 0 for t, _ in THEMES}, {t: 0 for t, _ in THEMES}, 0
    seen = set()
    for r in rows:
        score = r.get('score')
        rid = r.get('reviewId')
        if score not in range(1, 6) or not r.get('at') or (rid and rid in seen) or r['at'].date() > NOW.date():
            continue
        if rid: seen.add(rid)
        text = ' '.join(str(r.get('content') or '').split())
        hits = [t for t, pat in THEMES if re.search(pat, text, re.I)]
        for t in hits:
            themes_all[t] += 1
            if score <= 2:
                themes_neg[t] += 1
        replied += bool(r.get('replyContent'))
        items.append({'score': score, 'date': r['at'].date().isoformat(), 'version': r.get('reviewCreatedVersion'), 'themes': hits, 'text': text})
    n = len(items)
    neg = [i for i in items if i['score'] <= 2]
    # Two short, redacted, most recent negative excerpts as evidence (no identity kept).
    def redact(s):
        s = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[email]', s)
        s = re.sub(r'(?<!\w)\+?\d[\d\s-]{8,}\d', '[number]', s)
        return (s[:200] + '…') if len(s) > 200 else s
    days = sorted({i['date'] for i in items})
    span = (dt.date.fromisoformat(days[-1]) - dt.date.fromisoformat(days[0])).days + 1 if days else None
    recent = [i for i in items if 0 <= (NOW.date()-dt.date.fromisoformat(i['date'])).days <= 7]
    reliability = [i for i in recent if i['score'] <= 2 and 'Reliability & speed' in i['themes']]
    return {
        'title': meta.get('title'), 'developer': meta.get('developer'), 'rating': meta.get('score'), 'ratingCount': meta.get('ratings'),
        'reviewCount': meta.get('reviews'), 'installs': meta.get('installs'), 'minInstalls': meta.get('realInstalls') or meta.get('minInstalls'),
        'histogram': meta.get('histogram'), 'version': meta.get('version'), 'genreId': meta.get('genreId'), 'genre': meta.get('genre'), 'updatedAt': dt.datetime.fromtimestamp(meta['updated'], dt.timezone.utc).date().isoformat() if meta.get('updated') else None,
        'recentChanges': (meta.get('recentChanges') or '')[:400] or None, 'icon': meta.get('icon'), 'url': 'https://play.google.com/store/apps/details?id=' + aid + '&hl=id&gl=ID',
        'storeListing': {'status': 'available', 'observedAt': STAMP, 'scope': 'Public Indonesian Google Play listing; not a transaction or uptime test.'},
        'operationalSignal': {'status': 'unavailable' if review_error else 'review_reports' if reliability else 'no_reports_in_sample', 'observedAt': None if review_error else STAMP,
                              'officialStatus': 'unavailable', 'reason': 'No verified public app-specific operational status feed configured. Review reports do not establish an outage or uptime.',
                              'recentSampleSize': len(recent), 'reliabilityReports': len(reliability), 'windowDays': 7},
        'sample': {'status': 'unavailable' if review_error else 'retrieved', 'retrievedAt': None if review_error else STAMP, 'error': review_error, 'n': n, 'order': 'newest', 'spanDays': span, 'avgScore': round(sum(i['score'] for i in items) / n, 2) if n else None,
                   'negativeShare': round(len(neg) / n, 3) if n else None, 'distribution': {str(k): sum(i['score'] == k for i in items) for k in range(1, 6)},
                   'devReplyRate': round(replied / n, 3) if n else None, 'themes': themes_all, 'negativeThemes': themes_neg,
                   'positiveShare': round(sum(i['score'] >= 4 for i in items) / n, 3) if n else None,
                   'latestVersionSeen': next((i['version'] for i in items if i['version']), None),
                   'negativeExamples': [{'score': i['score'], 'date': i['date'], 'excerpt': redact(i['text'])} for i in neg[:2] if i['text']]},
    }


def collect(spec, prior):
    aid, name, group, segment = spec
    old = prior.get(aid, {})
    out = {'id': aid, 'name': name, 'group': group, 'segment': segment, 'platform': 'android', 'retrievedAt': STAMP, 'lastAttemptAt': STAMP}
    try:
        out.update(play(aid))
        out['status'] = 'retrieved'
    except Exception as err:
        out.update({k: v for k, v in old.items() if k not in ('status', 'error', 'ios')})
        out.update({'status': 'retained' if old else 'unavailable', 'error': type(err).__name__, 'lastAttemptAt': STAMP})
        if not old: out['retrievedAt'] = None
        out['storeListing'] = {'status': 'unavailable', 'observedAt': None, 'attemptedAt': STAMP, 'reason': 'Storefront retrieval failed; this is not proof that the app was removed or is down.'}
    return out


def observations(apps, prior):
    """Keep real hourly observations separately from the existing daily chart."""
    history = prior.get('hourlyHistory', {})
    changes = prior.get('changes', [])[:]
    old_by = {a['id']: a for a in prior.get('apps', [])}
    hour = STAMP[:13]
    for a in apps:
        if a.get('status') != 'retrieved': continue
        pts = [p for p in history.get(a['id'], []) if p['at'][:13] != hour]
        pts.append({'at': STAMP, 'rating': a.get('rating'), 'ratingCount': a.get('ratingCount'), 'version': a.get('version'), 'updatedAt': a.get('updatedAt'),
                    'negativeShare': a['sample'].get('negativeShare'), 'sampleSize': a['sample'].get('n')})
        history[a['id']] = pts[-744:]
        old = old_by.get(a['id'], {})
        # First observation establishes a baseline, never a fabricated release.
        if old.get('version') and a.get('version') and old['version'] != a['version']:
            event_id = hashlib.sha256((a['id']+old['version']+a['version']+str(a.get('updatedAt'))).encode()).hexdigest()[:20]
            if not any(c['id'] == event_id for c in changes):
                changes.insert(0, {'id': event_id, 'kind': 'version', 'appId': a['id'], 'name': a['name'], 'from': old['version'], 'to': a['version'],
                                  'observedAt': STAMP, 'storeUpdatedAt': a.get('updatedAt'), 'sourceUrl': a['url']})
    return history, changes[:200]


def main():
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'apps': [], 'history': {}}
    by_id = {a['id']: a for a in prior.get('apps', [])}
    with ThreadPoolExecutor(max_workers=4) as pool:
        apps = list(pool.map(lambda s: collect(s, by_id), APPS))
    history = prior.get('history', {})
    for a in apps:
        if a.get('status') != 'retrieved':
            continue
        pts = [p for p in history.get(a['id'], []) if p['date'] != TODAY]
        pts.append({'date': TODAY, 'rating': a.get('rating'), 'ratingCount': a.get('ratingCount'), 'version': a.get('version'),
                    'sampleAvg': a['sample']['avgScore'], 'negativeShare': a['sample']['negativeShare']})
        history[a['id']] = pts[-400:]
    hourly, changes = observations(apps, prior)
    out = {'collectedAt': STAMP, 'cadenceMinutes': 60, 'storefront': 'Indonesia', 'sources': ['Google Play public storefront (google-play-scraper)'],
           'method': 'Hourly public storefront checks. Store rating and rating count are Google Play aggregate figures; install bands are not download rankings. Sample sentiment is star-based: 1-2 negative, 3 neutral, 4-5 positive, using the newest ' + str(SAMPLE) + ' public reviews per app, not a representative survey. Themes are keyword matches. Daily and hourly histories start from actual collection. Version changes record first observation, not a verified release time. App-specific operational status is unavailable without an official feed; review reliability reports are unverified customer signals.',
           'themes': [t for t, _ in THEMES], 'apps': apps, 'history': history, 'hourlyHistory': hourly, 'changes': changes}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1, allow_nan=False))
    print([(a['name'], a.get('status'), round(a.get('rating') or 0, 2), (a.get('sample') or {}).get('n')) for a in apps])


if __name__ == '__main__':
    main()
