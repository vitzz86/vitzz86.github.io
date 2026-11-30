"""App performance monitor: Fazz apps and their Indonesian competitors.

Sources (public, no credentials):
- Google Play public storefront via the open-source google-play-scraper (Indonesia, Indonesian).
- Apple iTunes Lookup API (documented, public) for iOS rating, rating count, version and release date.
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

# (play id, display name, group, segment, ios track id or None)
APPS = [
    ('com.payfazz.android', 'Payfazz', 'Fazz', 'Agent & PPOB', None),
    ('com.fazz.fazza_android', 'Fazza', 'Fazz', 'Consumer wallet & savings', 6737800864),
    ('org.owline.kasirpintar', 'Kasir Pintar', 'Fazz', 'Merchant POS', None),
    ('com.bukalapak.mitra', 'Mitra Bukalapak', 'Competitor', 'Agent & PPOB', None),
    ('com.shopee.mitra.id', 'Mitra Shopee', 'Competitor', 'Agent & PPOB', None),
    ('com.bukuwarung', 'BukuWarung', 'Competitor', 'Agent & PPOB', None),
    ('id.dana', 'DANA', 'Competitor', 'Consumer wallet & savings', 1437123008),
    ('ovo.id', 'OVO', 'Competitor', 'Consumer wallet & savings', 1142114207),
    ('com.gojek.gopay', 'GoPay', 'Competitor', 'Consumer wallet & savings', 6446321594),
    ('com.shopeepay.id', 'ShopeePay', 'Competitor', 'Consumer wallet & savings', 6455990519),
    ('id.flip', 'Flip', 'Competitor', 'Consumer wallet & savings', None),
    ('com.innovecto.etalastic', 'Qasir', 'Competitor', 'Merchant POS', None),
    ('com.valar.pintu', 'Pintu', 'Competitor', 'Crypto & investing', 1494119678),
    ('id.co.bitcoin', 'Indodax', 'Competitor', 'Crypto & investing', 1349104693),
    ('com.binance.cloud.tokocrypto', 'Tokocrypto', 'Competitor', 'Crypto & investing', 1538556690),
    ('com.rekeningku', 'Reku', 'Competitor', 'Crypto & investing', 1458706382),
    ('com.EmasDigi', 'Pluang', 'Competitor', 'Crypto & investing', 1341588054),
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
    rows, _ = play_reviews(aid, lang='id', country='id', sort=Sort.NEWEST, count=SAMPLE)
    items, themes_all, themes_neg, replied = [], {t: 0 for t, _ in THEMES}, {t: 0 for t, _ in THEMES}, 0
    for r in rows:
        score = r.get('score')
        if score not in range(1, 6) or not r.get('at'):
            continue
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
    return {
        'title': meta.get('title'), 'developer': meta.get('developer'), 'rating': meta.get('score'), 'ratingCount': meta.get('ratings'),
        'reviewCount': meta.get('reviews'), 'installs': meta.get('installs'), 'minInstalls': meta.get('realInstalls') or meta.get('minInstalls'),
        'histogram': meta.get('histogram'), 'version': meta.get('version'), 'updatedAt': dt.datetime.fromtimestamp(meta['updated'], dt.timezone.utc).date().isoformat() if meta.get('updated') else None,
        'recentChanges': (meta.get('recentChanges') or '')[:400] or None, 'icon': meta.get('icon'), 'url': 'https://play.google.com/store/apps/details?id=' + aid + '&hl=id&gl=ID',
        'sample': {'n': n, 'order': 'newest', 'spanDays': span, 'avgScore': round(sum(i['score'] for i in items) / n, 2) if n else None,
                   'negativeShare': round(len(neg) / n, 3) if n else None, 'distribution': {str(k): sum(i['score'] == k for i in items) for k in range(1, 6)},
                   'devReplyRate': round(replied / n, 3) if n else None, 'themes': themes_all, 'negativeThemes': themes_neg,
                   'latestVersionSeen': next((i['version'] for i in items if i['version']), None),
                   'negativeExamples': [{'score': i['score'], 'date': i['date'], 'excerpt': redact(i['text'])} for i in neg[:2] if i['text']]},
    }


def ios(track):
    u = 'https://itunes.apple.com/lookup?' + urllib.parse.urlencode({'id': track, 'country': 'id'})
    res = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30))['results']
    if not res:
        raise ValueError('Not found in ID storefront')
    r = res[0]
    return {'trackId': track, 'title': r.get('trackName'), 'seller': r.get('sellerName'), 'rating': r.get('averageUserRating'), 'ratingCount': r.get('userRatingCount'),
            'version': r.get('version'), 'updatedAt': (r.get('currentVersionReleaseDate') or '')[:10] or None, 'releaseNotes': (r.get('releaseNotes') or '')[:400] or None,
            'url': r.get('trackViewUrl', '').split('?')[0]}


def collect(spec, prior):
    aid, name, group, segment, track = spec
    old = prior.get(aid, {})
    out = {'id': aid, 'name': name, 'group': group, 'segment': segment, 'platform': 'android', 'retrievedAt': STAMP}
    try:
        out.update(play(aid))
        out['status'] = 'retrieved'
    except Exception as err:
        out.update({k: v for k, v in old.items() if k not in ('status', 'error', 'ios')})
        out.update({'status': 'retained' if old else 'unavailable', 'error': type(err).__name__, 'lastAttemptAt': STAMP})
    if track:
        try:
            out['ios'] = ios(track)
            out['ios']['status'] = 'retrieved'
        except Exception as err:
            out['ios'] = {**(old.get('ios') or {'trackId': track}), 'status': 'unavailable', 'error': type(err).__name__}
    return out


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
                    'sampleAvg': a['sample']['avgScore'], 'negativeShare': a['sample']['negativeShare'],
                    'iosRating': (a.get('ios') or {}).get('rating'), 'iosRatingCount': (a.get('ios') or {}).get('ratingCount')})
        history[a['id']] = pts[-400:]
    out = {'collectedAt': STAMP, 'storefront': 'Indonesia', 'sources': ['Google Play public storefront (google-play-scraper)', 'Apple iTunes Lookup API'],
           'method': 'Store rating and rating count are the stores\' own all-time figures. Sample statistics use the newest ' + str(SAMPLE) + ' public Google Play reviews per app (Indonesian storefront): a recent-experience signal, not a representative survey. Themes are explicit keyword matches (multiple can apply). History adds one point per app per day from the first collection.',
           'themes': [t for t, _ in THEMES], 'apps': apps, 'history': history}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1, allow_nan=False))
    print([(a['name'], a.get('status'), round(a.get('rating') or 0, 2), (a.get('sample') or {}).get('n')) for a in apps])


if __name__ == '__main__':
    main()
