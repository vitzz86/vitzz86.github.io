"""Re-check every research report link (no dependencies, polite, sequential).

For each item with a pdfUrl: HEAD, then a ranged GET fallback; 'live' needs HTTP 200/206
and a PDF content type or %PDF signature. Landing-only items are checked on landingUrl.
Updates linkStatus ('live' | 'broken' | 'unverified') and linkCheckedAt in place.
'unverified' means the site refused automated access (401/403/429) — not proof the link is dead.
"""
import datetime as dt, json, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/research.json'
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
BLOCKED = {401, 403, 429}


def probe(url, want_pdf):
    """Return 'live' | 'broken' | 'unverified'."""
    for method in ('HEAD', 'GET'):
        headers = {'User-Agent': UA, 'Accept': 'application/pdf,text/html;q=0.9,*/*;q=0.8'}
        if method == 'GET':
            headers['Range'] = 'bytes=0-1023'
        try:
            req = urllib.request.Request(url, method=method, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as r:
                ctype = (r.headers.get('Content-Type') or '').lower()
                if method == 'HEAD':
                    if not want_pdf and r.status == 200:
                        return 'live'
                    if want_pdf and 'pdf' in ctype:
                        return 'live'
                    continue  # HEAD inconclusive (e.g. HTML wrapper) -> try ranged GET
                head = r.read(1024)
                if not want_pdf:
                    return 'live' if r.status in (200, 206) else 'broken'
                return 'live' if (head.startswith(b'%PDF') or 'pdf' in ctype) else 'broken'
        except urllib.error.HTTPError as e:
            if e.code in BLOCKED:
                return 'unverified'
            if method == 'HEAD' and e.code in (405, 501):
                continue
            if method == 'GET':
                return 'broken'
        except Exception:
            if method == 'GET':
                return 'unverified'
    return 'broken'


def main():
    data = json.loads(DEST.read_text())
    counts = {}
    for item in data['items']:
        url = item.get('pdfUrl') or item.get('landingUrl')
        if not url:
            continue
        status = probe(url, bool(item.get('pdfUrl')))
        item['linkStatus'] = status
        item['linkCheckedAt'] = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
        counts[status] = counts.get(status, 0) + 1
        time.sleep(1)
    data['linksCheckedAt'] = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    DEST.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps({'checked': sum(counts.values()), **counts}))


if __name__ == '__main__':
    main()
