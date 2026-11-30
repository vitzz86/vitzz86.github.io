#!/usr/bin/env python3
"""Keyless, bounded public collectors. No environment files or AI calls.

Adapted from GoTo's per-provider timestamp checks and bounded store collection.
Each failed feed is explicit; last good data is retained with original timestamps.
"""
from __future__ import annotations
import concurrent.futures as futures
import datetime as dt
import hashlib
import json
import math
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
import tempfile
RAW = Path(tempfile.gettempdir()) / 'fazz-public-research' / NOW.strftime('%Y%m%dT%H%M%SZ')
RAW.mkdir(parents=True, exist_ok=True)
DEST = ROOT / 'data/market.json'
PRIOR = json.loads(DEST.read_text()) if DEST.exists() else {}
HEADERS = {'User-Agent': 'FazzFrontier/1.0 public research (no commercial API)'}

def get(url, name):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as res:
        body = res.read(18_000_000)
    (RAW / (name + '.raw')).write_bytes(body)
    return body

def finite(n):
    return isinstance(n, (float, int)) and not isinstance(n, bool) and math.isfinite(n)

def jsonget(url, name):
    return json.loads(get(url, name))

def pct(a, b):
    return (a / b - 1) * 100 if finite(a) and finite(b) and b > 0 else None

def chains():
    url = 'https://api.llama.fi/chains'
    rows = jsonget(url, 'chains')
    wanted = {'Ethereum': 'L1', 'Solana': 'L1', 'Tron': 'L1', 'Avalanche': 'L1', 'Base': 'L2', 'Arbitrum': 'L2', 'OP Mainnet': 'L2', 'Optimism': 'L2', 'Polygon': 'Sidechain'}
    out = [{'name': r['name'], 'layer': wanted[r['name']], 'tvl': r['tvl'], 'sourceUrl': url, 'observedAt': None, 'retrievedAt': STAMP} for r in rows if r.get('name') in wanted and finite(r.get('tvl')) and r['tvl'] >= 0]
    if not out: raise ValueError('No valid chain rows')
    return sorted(out, key=lambda x: x['tvl'], reverse=True)

def stablecoins():
    url = 'https://stablecoins.llama.fi/stablecoins?includePrices=true'
    rows = jsonget(url, 'stablecoins')['peggedAssets']
    targets = {'Tether', 'USD Coin', 'StraitsX XUSD', 'XSGD', 'StraitsX XIDR'}
    out = []
    for r in rows:
        if r.get('name') not in targets: continue
        peg = r['pegType']
        # Native registry circulating units differ by peg: only USD pegs are
        # displayed as USD supply. Non-USD supply is unavailable until verified.
        curr = r.get('circulating', {}).get('peggedUSD') if peg == 'peggedUSD' else None
        prev = r.get('circulatingPrevWeek', {}).get('peggedUSD') if peg == 'peggedUSD' else None
        price = r.get('price')
        out.append({'id': r['id'], 'name': r['name'], 'symbol': r['symbol'], 'peg': peg.removeprefix('pegged'), 'priceUsd': price if finite(price) and price > 0 else None, 'supplyUsd': curr, 'supply7dPct': pct(curr, prev), 'pegDeviationPct': (price - 1)*100 if peg == 'peggedUSD' and finite(price) else None, 'chains': r.get('chains', []), 'sourceUrl': url, 'retrievedAt': STAMP, 'observedAt': None})
    if len(out) < 3: raise ValueError('Stablecoin registry incomplete')
    return out

def history():
    url = 'https://stablecoins.llama.fi/stablecoincharts/all'
    rows = jsonget(url, 'stablecoin-history')
    out = []
    for r in rows:
        t = int(r['date']); v = r.get('totalCirculatingUSD', {}).get('peggedUSD')
        if t > NOW.timestamp() + 300: continue
        if finite(v) and v > 0: out.append({'date': dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat(), 'value': v})
    if len(out) < 10: raise ValueError('Insufficient supply history')
    return {'points': sorted(out, key=lambda r: r['date'])[-366:], 'unit': 'USD', 'scope': 'USD-pegged stablecoins; provider aggregate', 'sourceUrl': url, 'retrievedAt': STAMP}

def quote(pair):
    key, sym, label, unit = pair
    url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + urllib.parse.quote(sym, safe='') + '?range=6mo&interval=1d'
    r = jsonget(url, key)['chart']['result'][0]
    m = r['meta']; t = m['regularMarketTime']
    if m['symbol'] != sym or t > NOW.timestamp() + 300: raise ValueError('Invalid symbol or future timestamp')
    points = [{'date': dt.datetime.fromtimestamp(ts, dt.timezone.utc).date().isoformat(), 'value': v} for ts, v in zip(r['timestamp'], r['indicators']['quote'][0]['close']) if ts <= NOW.timestamp()+300 and finite(v) and v > 0]
    if not points or not finite(m['regularMarketPrice']) or m['regularMarketPrice'] <= 0: raise ValueError('Quote missing')
    return {'id': key, 'label': label, 'unit': unit, 'value': m['regularMarketPrice'], 'observedAt': dt.datetime.fromtimestamp(t, dt.timezone.utc).isoformat(), 'retrievedAt': STAMP, 'sourceUrl': 'https://finance.yahoo.com/quote/' + urllib.parse.quote(sym, safe=''), 'apiUrl': url, 'points': points, 'changePct': pct(points[-1]['value'], points[-2]['value']) if len(points)>1 else None, 'marketState': 'Provider daily observations; may be delayed'}

QUOTES = [('usdidr', 'IDR=X', 'USD / IDR', 'IDR per USD'), ('usdsgd', 'SGD=X', 'USD / SGD', 'SGD per USD'), ('btc', 'BTC-USD', 'Bitcoin', 'USD'), ('eth', 'ETH-USD', 'Ethereum', 'USD'), ('ust10y', '^TNX', 'US Treasury 10Y', '%')]

def store_app(spec):
    appid, name = spec
    url = 'https://play.google.com/store/apps/details?' + urllib.parse.urlencode({'id': appid, 'hl': 'id', 'gl': 'ID'})
    html = get(url, appid).decode()
    blocks = re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', html, re.S)
    for b in blocks:
        d = json.loads(b)
        if d.get('@type') not in ['SoftwareApplication', 'MobileApplication']: continue
        rating = d.get('aggregateRating', {})
        if not rating: raise ValueError('No aggregate rating')
        title = d.get('name', name)
        if name.lower().split()[0] not in title.lower() and name != 'Payfazz': raise ValueError('App identity mismatch')
        out = {'name': name, 'storeName': title, 'appId': appid, 'rating': float(rating['ratingValue']), 'ratingCount': int(rating.get('ratingCount', 0)), 'reviews': [], 'sentiment': None, 'sourceUrl': url, 'retrievedAt': STAMP, 'observedAt': None, 'scope': 'Google Play Indonesia; aggregate rating, not sentiment. Review sample unavailable.'}
        icon = d.get('image')
        if icon and urllib.parse.urlparse(icon).hostname in ['play-lh.googleusercontent.com', 'lh3.googleusercontent.com']:
            try:
                asset = get(icon, appid + '-icon')
                (ROOT/'assets'/(appid+'.png')).write_bytes(asset)
                out['logo'] = 'assets/' + appid + '.png'
            except Exception: pass
        if not 0 <= out['rating'] <= 5 or out['ratingCount'] < 0: raise ValueError('Invalid rating')
        return out
    raise ValueError('Store structured data unavailable')

def main():
    tasks = {'chains': chains, 'stablecoins': stablecoins, 'supplyHistory': history}
    for spec in QUOTES: tasks[spec[0]] = lambda s=spec: quote(s)
    for spec in [('org.owline.kasirpintar', 'Kasir Pintar'), ('com.payfazz.android', 'Payfazz')]: tasks[spec[0]] = lambda s=spec: store_app(s)
    result = {'schemaVersion': 1, 'collectedAt': STAMP, 'feeds': {}, 'data': {}}
    def run(item):
        key, fn = item
        try:
            value = fn()
            return key, {'status': 'retrieved', 'attemptedAt': STAMP}, value
        except Exception as e:
            prior = PRIOR.get('data', {}).get(key)
            return key, {'status': 'retained' if prior is not None else 'unavailable', 'attemptedAt': STAMP, 'error': type(e).__name__, 'message': 'Public source could not be validated in this run.'}, prior
    with futures.ThreadPoolExecutor(max_workers=4) as pool:
        for key, status, value in pool.map(run, tasks.items()):
            result['feeds'][key] = status
            result['data'][key] = value
            print(key, status['status'])
    # Immutable raw run manifest permits independent verification.
    manifest = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in RAW.glob('*.raw')}
    (RAW/'manifest.json').write_text(json.dumps(manifest, indent=2))
    tmp = DEST.with_suffix('.tmp')
    tmp.write_text(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))
    tmp.replace(DEST)
    (ROOT/'data/collection-run.json').write_text(json.dumps({'collectedAt': STAMP, 'feeds': result['feeds'], 'rawManifest': 'Ephemeral runner manifest; raw responses are not published'}, indent=2))

if __name__ == '__main__': main()
