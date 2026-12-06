"""Direct, bounded news collection for the competitor & ecosystem watchlist (no generated article text).

Sources (dist/data/news-sources.json, built by scripts/build_sources.py):
  official   company newsrooms and top crypto exchanges' own announcement APIs (strategic items only)
  media      industry and Indonesian business media RSS, filtered to the watchlist
  discovery  Google News queries per company, English and Bahasa Indonesia
Every headline must name its subject (must-match on the title without the publisher suffix) and must not
match known homonyms. Media headlines are credited to the watchlist company they name. Headlines are kept
for 120 days across runs; prior headlines are re-checked against today's filters on every run.
"""
import concurrent.futures, time, urllib.error, datetime as dt, email.utils, hashlib, html, json, re, urllib.parse, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/news.json'
CFG = json.loads((ROOT / 'data/news-sources.json').read_text())
PRIOR = json.loads(DEST.read_text()) if DEST.exists() else {'items': []}
NOW = dt.datetime.now(dt.timezone.utc); STAMP = NOW.isoformat()
KEEP_DAYS, PER_FEED, TOTAL = 120, 100, 9000
FEEDS = CFG['items']
rx = lambda p: re.compile(p, re.I) if p else None
COMPANIES = [dict(c, _m=rx(c.get('media')), _not=rx(c.get('not'))) for c in CFG.get('companies', []) if c.get('media')]
GROUP_OF = {c['name']: c['group'] for c in CFG.get('companies', [])}
MONTH = r'(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}'
JUNK = re.compile(r'^convert \d|\bconverter\b|exchange rate today|kurs .{0,12} hari ini|price (prediction|forecast|target|analysis)|weekly forecast|support near|resistance level|live stream|top \d+ business accounts|\bpresale\b|\bairdrop\b|^(bitcoin|ethereum|chainlink|aave|uniswap|morpho|xrp|solana|bnb) price|harga (bitcoin|kripto|emas) hari ini'
                  r'|saldo (dana )?gratis|penghasil (uang|saldo)|dana kaget|klaim (saldo|hari ini)|^(cara|panduan|tutorial|tips) |\bcara (cairkan|daftar|isi|top ?up|bayar|cek|mengatasi|membeli|menjual)\b|referral code|kode (referral|promo)|promo code|best .{0,30} alternatives|review 20\d\d|pros,? (and )?cons|\bvs\.? .{0,40}\(20\d\d\)|sampai kapan\?|free fire|\bdiamond\b|\bmlbb\b|mobile legends|top up game|\bwdp\b|spin ruby|kumpulkan saldo|halaman \d|^foto ?:|\bripple effects?\b'
                  r'|mahjong|bonanza|gates of olympus|megaways|\bscatter|gacor|maxwin|tembak ikan|bocoran|sticky respin|new member|\bslot\b|\bspin\b'
                  r'|fortune rabbit|pg soft|game arcade|(bisa|mampu) (menghasilkan|cairkan|ubah) saldo|menghasilkan (saldo|uang)|cairkan saldo|saldo dana (rp|gratis|hingga)|gratis tanpa|diklaim bisa|aplikasi nonton .{0,30}saldo|cat match', re.I)  # slot-game SEO spam on hijacked sites


def clean(s): return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', re.sub(r'<(style|script)\b[^>]*>[\s\S]*?</\1>', ' ', s, flags=re.I)))).strip()
def bare(t): return re.sub(r'\s+-\s+[^-]+$', '', t)  # Google News appends " - Publisher"


def topic(t):
    t = t.lower()
    return next((label for label, pat in [('Stablecoins', r'stablecoin|usdc|usdt|rlusd|xusd|xsgd|pyusd|fdusd|circle|tether'), ('Payments', r'payment|pembayaran|settlement|wallet|dompet|cross.border|remit|qris|transfer|card|kartu'), ('AI & operations', r'\bai\b|agent|automation|saas|\bllm'), ('Regulation', r'regulat|\bsec\b|\bmas\b|\bojk\b|bank indonesia|licen[cs]|izin|banking|compliance|aturan|fatf'), ('DeFi & infrastructure', r'aave|morpho|defi|liquidity|ethereum|blockchain|tokeni[sz]|custody|rwa|real-world'), ('Exchanges', r'exchange|bursa|binance|coinbase|okx|bybit|kraken|indodax|tokocrypto|pintu|listing')] if re.search(pat, t)), 'Digital assets')


# Business-event taxonomy (English + Bahasa Indonesia), in the spirit of Feedly "Strategic Moves" / CB Insights event types.
EVENTS = [
    ('Funding & M&A', r'\braises?\b|raised|(?<!pre)(?<!pre-)funding|series [a-f]\b|seed round|pre-seed|investment (from|by|in)|invests? in|acquir|akuisisi|merger|\bmerge|\bstake\b|\bipo\b|go(es|ing)? public|listing on (nasdaq|nyse|idx|bei)|pendanaan|suntikan (dana|modal)|valuation|valuasi|buys (a |an |stake|majority)|takeover|backs\b'),
    ('Partnership', r'partner|kerja ?sama|kolaborasi|collaborat|teams? up|gandeng|joins? forces|integrat|alliance|\bmou\b|memorandum|sinergi|tie-up|selects?\b|picks?\b|taps\b'),
    ('Product launch', r'launch|introduc|unveil|rolls? out|debut|meluncurkan|luncurkan|hadirkan|rilis|new feature|fitur baru|now (supports|available|live)|goes live|pilot|beta|perkenalkan|menghadirkan'),
    ('Licence & approval', r'licen[cs]|approv|in-principle|\bizin\b|perizinan|registered|registration|charter|authori[sz]|granted|green ?light|clearance|terdaftar|mendapat izin|kantongi izin|sandbox'),
    ('Enforcement & legal', r'\bfined?\b|penalt|sanction|lawsuit|\bsue[sd]?\b|court|probe|investigat|\bban(s|ned)?\b|cease|blokir|denda|cabut izin|enforcement|settle(s|d|ment) with|charged|indict|halts?|warning letter|teguran|gugat|exit[s]? (the )?uk|ordered to'),
    ('Outage & security', r'outage|\bdown\b|disrupt|gangguan|\beror\b|\berror\b|hack|exploit|breach|stolen|theft|bocor|security incident|scam|fraud|penipuan|phishing|drain|frozen|freez|stuck funds|tertahan'),
    ('Expansion', r'expan|enters?\b|new market|ekspansi|masuk pasar|\bhub\b|opens? (office|in)|go(es)? global|into (indonesia|singapore|thailand|vietnam|malaysia|philippines|asia)|cross-border|lintas negara|regional'),
    ('Leadership', r'\bceo\b|appoint|hires?\b|names? .{0,40} as|steps? down|resign|\bchief\b|direktur utama|menunjuk|executive|\bcfo\b|\bcoo\b|president|komisaris|leadership|bos '),
    ('Results & metrics', r'revenue|profit|\bloss(es)?\b|earnings|quarterly|\bq[1-4] (20\d\d|results)|transaction volume|\bgmv\b|\btpv\b|\baum\b|\blaba\b|pendapatan|\brugi\b|kinerja|annual report|laporan keuangan|(\d|juta|million|ribu|thousand) (users|pengguna|merchants?|mitra|nasabah|customers)|user base|market share|pangsa pasar'),
]
EVENTS_RE = [(n, re.compile(p, re.I)) for n, p in EVENTS]
def events(title): return [n for n, r in EVENTS_RE if r.search(bare(title))]


def credit(title):
    """Watchlist companies a headline names (first = primary)."""
    t = bare(title)
    matches=[c for c in COMPANIES if c['_m'].search(t) and not (c['_not'] and c['_not'].search(t))]
    # A named subsidiary takes precedence over a broad family-brand regex.
    specific_families={c.get('familyId') for c in matches if c.get('familyId') and c.get('entityLevel') not in ['Group / listed bank','Group / listed company']}
    return [c['name'] for c in matches if not(c.get('familyId') in specific_families and c.get('entityLevel') in ['Group / listed bank','Group / listed company'])]


def fid(url): return hashlib.sha1(url.encode()).hexdigest()[:10]  # short, stable feed id stored on each headline


def ms(v): return dt.datetime.fromtimestamp(int(v) / 1000, dt.timezone.utc)


def fetch(f):
    req = urllib.request.Request(f['url'], headers={'User-Agent': 'Mozilla/5.0 (Fazz Frontier public research)', 'Accept-Language': 'en,id;q=0.8'})
    for attempt in range(3):  # Google News rate-limits bursts: back off and retry
        try: raw = urllib.request.urlopen(req, timeout=25).read(8_000_001); break
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503) or attempt == 2: raise
            time.sleep(4 * (attempt + 1))
    if len(raw) > 8_000_000: raise ValueError('Response limit')
    doc, fmt, name, out, pubs = raw.decode('utf-8', 'replace'), f['format'], f['entity'], [], {}
    if fmt == 'rss':
        try: rows = [(r.findtext('title') or '', (r.findtext('link') or '').strip(), r.findtext('pubDate') or '', r.findtext('source') or '') for r in ET.fromstring(doc).findall('.//item')]
        except ET.ParseError:  # some publishers ship malformed XML; read the <item> blocks leniently
            tag = lambda b, n: clean(re.sub(r'<!\[CDATA\[([\s\S]*?)\]\]>', r'\1', (re.search(rf'<{n}\b[^>]*>([\s\S]*?)</{n}>', b) or [None, ''])[1]))
            rows = [(tag(b, 'title'), tag(b, 'link'), tag(b, 'pubDate'), tag(b, 'source')) for b in re.findall(r'<item\b[\s\S]*?</item>', doc)]
        for title, link, d, pub in rows:
            pubs[link] = pub
            try: when = email.utils.parsedate_to_datetime(d)
            except Exception: continue
            if when.tzinfo is None: when = when.replace(tzinfo=dt.timezone(dt.timedelta(hours=7)))  # Indonesian feeds omit the zone (WIB)
            out.append((title, link, when))
    elif fmt == 'binance':
        for cat in json.loads(doc)['data']['catalogs']:
            for a in cat.get('articles', []): out.append((a['title'], 'https://www.binance.com/en/support/announcement/detail/' + a['code'], ms(a['releaseDate'])))
    elif fmt == 'okx':
        for page in json.loads(doc)['data']:
            for a in page['details']: out.append((a['title'], a['url'], ms(a['pTime'])))
    elif fmt == 'bitget':
        for a in json.loads(doc)['data']: out.append((a['annTitle'], a['annUrl'], ms(a['cTime'])))
    elif fmt == 'kucoin':
        for a in json.loads(doc)['data']['items']: out.append((a['annTitle'], a['annUrl'].split('?')[0], ms(a['cTime'])))
    else:  # newsroom HTML
        for link, body in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>', doc, re.I):
            text = clean(body)
            if name == 'StraitsX' and '/blog-post/' in link and (d := re.search(MONTH + '$', text)):
                out.append((re.sub(r'^(Announcements|Transparency|Cards)\s*', '', text[:d.start()]), link, d[0]))
            elif name == 'Ripple' and '/insights/' in link and (d := re.search(MONTH + '$', text)):
                out.append((re.sub(r'^\d+\s*', '', text[:d.start()]), link, d[0]))
            elif name == 'Airwallex' and '/newsroom/' in link:
                p = [clean(x) for x in re.findall(r'<(?:h[1-6]|p)\b[^>]*>([\s\S]*?)</(?:h[1-6]|p)>', body, re.I)]
                if len(p) >= 2: out.append((p[1], link, p[0]))
        out = [(t, l, dt.datetime.strptime(d, '%B %d, %Y').replace(tzinfo=dt.timezone.utc)) for t, l, d in out if re.fullmatch(MONTH, d or '')]
    return [(clean(t), urllib.parse.urljoin(f['url'], l), w, pubs.get(l, '')) for t, l, w in out]


def accept(f, title, link=''):
    """Today's relevance rules for a headline from feed f; returns the credited entity or None."""
    if title and re.search(r'live charts.{0,30}market\s*cap|\bprice,\s*[A-Z0-9]+\s+price|^wrapped .{0,100} to .{0,50}\([A-Z]{3}\)|^.+\([A-Z0-9]{2,12}\) to .{0,50}\([A-Z]{3}\)', title, re.I): return None
    if re.search(r'\bprice today\b|live .{0,35}price.{0,15}chart|price.{0,12}market data',title or '',re.I):return None
    if not title or len(title) < 15 or JUNK.search(title) or (bare(title) == bare(title).lower() and len(bare(title).split()) > 3) or not link.startswith('https://'): return None
    t = bare(title) if f['sourceType'] == 'discovery' else title
    if f.get('must') and not re.search(f['must'], t, re.I): return None
    if f.get('not') and re.search(f['not'], title, re.I): return None
    if f['sourceType'] == 'media':
        names = credit(title)
        return names[0] if names else f['entity']  # uncredited = general industry headline from the watchlist topics
    return f['entity']


def item(f, title, link, when, pub, entity):
    names = credit(title)
    grp = GROUP_OF.get(entity) or f.get('group')
    return {'id': 'news-' + hashlib.sha256(link.encode()).hexdigest()[:22], 'entity': entity, 'group': grp, 'mentions': [n for n in names if n != entity][:4],
            'publisher': pub or f.get('label') or f['entity'], 'sourceType': f['sourceType'], 'title': title, 'date': when.date().isoformat(), 'category': topic(title), 'events': events(title),
            'sourceUrl': link, 'sourceName': f.get('label') or f['entity'], 'feed': fid(f['url']), 'language': f.get('language', 'en'), 'logo': entity.lower(),
            'evidence': {'discovery': 'Aggregator lead; publisher article not reviewed', 'media': 'Publisher headline; not independently verified'}.get(f['sourceType'], 'Primary-source headline'),
            'retrievedAt': STAMP}  # evidence/logo/retrievedAt are read by the original Frontier dashboard


def run(f):
    try:
        got, seen = [], set()
        for title, link, when, pub in fetch(f):
            if when > NOW + dt.timedelta(minutes=5) or when < NOW - dt.timedelta(days=KEEP_DAYS) or link in seen: continue
            ent = accept(f, title, link)
            if ent: seen.add(link); got.append(item(f, title, link, when, pub, ent))
        got = sorted(got, key=lambda r: r['date'], reverse=True)[:PER_FEED]
        return got, {'entity': f['entity'], 'label': f.get('label') or f['entity'], 'group': f.get('group'), 'language': f.get('language', 'en'), 'sourceUrl': f['url'], 'sourceType': f['sourceType'], 'status': 'retrieved', 'count': len(got), 'retrievedAt': STAMP}
    except Exception as err:
        return [], {'entity': f['entity'], 'label': f.get('label') or f['entity'], 'group': f.get('group'), 'language': f.get('language', 'en'), 'sourceUrl': f['url'], 'sourceType': f['sourceType'], 'status': 'failed', 'count': 0, 'attemptedAt': STAMP, 'error': type(err).__name__}


def main():
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool: results = list(pool.map(run, FEEDS))
    byurl = {fid(f['url']): f for f in FEEDS}
    rows, feeds = {}, []
    # 1) prior headlines (kept 120 days) re-checked against today's rules for their feed
    cutoff = (NOW - dt.timedelta(days=KEEP_DAYS)).date().isoformat()
    for r in PRIOR.get('items', []):
        if r.get('collectionMode') == 'ChatGPT session review': rows[r['sourceUrl']] = r; continue
        f = byurl.get(r.get('feed'))
        if not f or r['date'] < cutoff: continue
        ent = accept(f, r['title'], r['sourceUrl'])
        if ent: rows[r['sourceUrl']] = dict({'logo': ent.lower(), 'retrievedAt': r.get('date'), 'evidence': {'discovery': 'Aggregator lead; publisher article not reviewed', 'media': 'Publisher headline; not independently verified'}.get(r['sourceType'], 'Primary-source headline')} | r, entity=ent, group=GROUP_OF.get(ent) or f.get('group'), mentions=[n for n in credit(r['title']) if n != ent][:4], category=topic(r['title']), events=events(r['title']))
    # 2) this run's headlines (fresh retrieval wins)
    for got, fd in results:
        for r in got: rows[r['sourceUrl']] = r
        kept = sum(1 for r in rows.values() if r.get('feed') == fid(fd['sourceUrl']))
        if fd['status'] == 'failed' and kept: fd['status'], fd['count'] = 'retained', kept
        feeds.append(fd)
    items = sorted(rows.values(), key=lambda r: r['date'], reverse=True)[:TOTAL]
    # 3) coverage: every watchlist company, its feeds and how much it is covered
    d30 = (NOW - dt.timedelta(days=30)).date().isoformat(); d7 = (NOW - dt.timedelta(days=7)).date().isoformat()
    coverage = []
    for c in CFG.get('companies', []):
        own = [r for r in items if r['entity'] == c['name']]
        ment = [r for r in items if c['name'] in (r.get('mentions') or [])]
        fs = [fd for fd in feeds if fd['entity'] == c['name']]
        coverage.append({'name': c['name'], 'group': c['group'], 'n7': sum(r['date'] >= d7 for r in own), 'n30': sum(r['date'] >= d30 for r in own), 'n120': len(own), 'mentions30': sum(r['date'] >= d30 for r in ment),
                         'latest': own[0]['date'] if own else None, 'feeds': [{'label': fd['label'], 'type': fd['sourceType'], 'language': fd['language'], 'status': fd['status'], 'count': fd['count']} for fd in fs],
                         'media': sum(1 for r in own if r['sourceType'] == 'media'), 'official': sum(1 for r in own if r['sourceType'] in ('official', 'governance'))})
    out = {'retrievedAt': STAMP, 'items': items, 'feeds': feeds, 'coverage': coverage,
           'method': CFG.get('method', '') + ' Official sources include company newsrooms and the announcement feeds of top crypto exchanges (strategic items only: stablecoins, payments, licences, regional launches, tokenisation, partnerships). Google News items are aggregator leads, not reviewed publisher facts. Headlines are kept 120 days and re-checked against current filters every run; a failed feed keeps its earlier headlines with their original dates.'}
    DEST.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    ok = sum(f['status'] == 'retrieved' for f in feeds)
    print(f'{len(items)} headlines · {ok}/{len(feeds)} feeds retrieved · failed: ' + ', '.join(f['label'] for f in feeds if f['status'] != 'retrieved'))


if __name__ == '__main__':
    main()
