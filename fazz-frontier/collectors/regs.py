"""Regulation library collector: official OJK and Bank Indonesia publication lists.

Reads only the regulators' public listing and detail pages (no undocumented APIs).
Every run adds newly published instruments to a persistent index, enriches a bounded
number with the official abstract / summary, effective date and PDF links, and keeps
the curated core set (with analyst explanations) from regulations.json.
Nothing is generated: summaries are quoted from the regulator's own page.
"""
import datetime as dt, hashlib, html, json, re, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
DEST = DATA / 'regulations-index.json'
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) FrontierRegulationMonitor/1.0 (+public research)', 'Accept-Language': 'id,en;q=0.8'}
MONTHS = {m: i + 1 for i, m in enumerate(['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'])}
DETAIL_BUDGET = 14  # detail pages per regulator per run (polite, bounded)

# Topic dictionary (explicit, auditable). Matches title + sector + summary.
TOPICS = [
    ('Payments', r'sistem pembayaran|pembayaran|payment|qris|uang elektronik|e-money|transfer dana|remitan|kartu'),
    ('Digital assets & crypto', r'aset keuangan digital|aset kripto|kripto|crypto|digital (payment )?token|stablecoin|tokeni'),
    ('Fintech & innovation', r'inovasi teknologi sektor keuangan|itsk|sandbox|teknologi finansial|fintech|pendanaan bersama|lpbbti|peer.to.peer'),
    ('Consumer protection', r'pelindungan konsumen|perlindungan konsumen|konsumen|consumer protection|edukasi'),
    ('AML / CFT', r'pencucian uang|pendanaan terorisme|apu|ppt|ppspm|aml|cft|travel rule'),
    ('Data & IT risk', r'data|teknologi informasi|siber|cyber|keamanan informasi|technology risk|outsourcing|alih daya'),
    ('Lending & financing', r'pembiayaan|kredit|pinjam|lending|financing|modal ventura|gadai'),
    ('Banking', r'bank umum|perbankan|bank perekonomian|giro wajib|likuiditas|bank\b'),
    ('Capital markets', r'pasar modal|efek|sukuk|reksa dana|bursa|penawaran umum|emiten'),
    ('Insurance & pensions', r'asuransi|penjamin|dana pensiun|reasuransi'),
    ('Monetary & FX', r'moneter|valuta asing|devisa|nilai tukar|operasi moneter'),
    ('Reporting & governance', r'laporan|pelaporan|tata kelola|governance|manajemen risiko|audit'),
]
RELEVANT = {'Payments', 'Digital assets & crypto', 'Fintech & innovation', 'Consumer protection', 'AML / CFT', 'Data & IT risk', 'Lending & financing', 'Monetary & FX'}


def get(url, tries=3):
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            body = urllib.request.urlopen(req, timeout=40).read(12_000_001)
            if len(body) > 12_000_000:
                raise ValueError('Response limit')
            text = body.decode('utf-8', 'replace')
            if 'Request Rejected' in text[:400]:
                raise ValueError('Rejected by site firewall')
            return text
        except Exception as err:  # transient WAF / network errors are common on these sites
            last = err
            time.sleep(2 + 3 * k)
    raise last


def clean(s):
    s = re.sub(r'<(script|style)\b[\s\S]*?</\1>', ' ', s, flags=re.I)
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('​', '')
    return re.sub(r'\s+', ' ', s).strip()


def topics(*text):
    t = ' '.join(x or '' for x in text).lower()
    return [label for label, pat in TOPICS if re.search(pat, t)]


def id_date(s):
    """'29 Oktober 2026' or '1/1/2027' (d/m/yyyy) -> ISO date."""
    s = (s or '').strip()
    m = re.match(r'(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})', s)
    if m and m[2].lower() in MONTHS:
        return dt.date(int(m[3]), MONTHS[m[2].lower()], int(m[1])).isoformat()
    m = re.match(r'(\d{1,2})/(\d{1,2})/(\d{4})', s)
    if m:
        try:
            return dt.date(int(m[3]), int(m[2]), int(m[1])).isoformat()
        except ValueError:
            return None
    return None


def rid(regulator, url):
    return regulator.lower() + '-' + hashlib.sha256(url.encode()).hexdigest()[:16]


TYPE_CODES = {'Peraturan OJK': 'POJK', 'Surat Edaran OJK': 'SEOJK', 'Peraturan ADK': 'PADK', 'Peraturan Bank Indonesia': 'PBI', 'Peraturan Anggota Dewan Gubernur': 'PADG', 'Surat Edaran Bank Indonesia': 'SEBI'}


def ojk_list():
    url = 'https://www.ojk.go.id/id/regulasi/Default.aspx'
    doc = get(url)
    rows = re.findall(r'<td>\s*([^<]{3,60}?)\s*</td>\s*<td>\s*<strong>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>\s*</strong>\s*<div class="caption">([\s\S]*?)</div>', doc)
    out = []
    for number, href, title, caption in rows:
        parts = [clean(p) for p in clean(caption).split('•')]
        kind = parts[0] if parts else ''
        link = urllib.parse.urljoin(url, href)
        num = clean(number)
        code = TYPE_CODES.get(kind, kind)
        out.append({'id': rid('OJK', link), 'regulator': 'OJK', 'jurisdiction': 'Indonesia', 'type': kind, 'code': (code + ' ' + num) if code and code not in num else num,
                    'number': num, 'year': (re.search(r'(20\d\d|19\d\d)', num) or [None])[0], 'title': clean(title), 'sector': parts[1] if len(parts) > 1 else None,
                    'url': link, 'origin': 'collected'})
    if not out:
        raise ValueError('No OJK rows parsed')
    return url, out


def bi_list():
    url = 'https://www.bi.go.id/id/publikasi/peraturan/default.aspx'
    doc = get(url)
    blocks = re.findall(r'<a href="([^"]+)" class="link-berita-item-sp-iru"[^>]*>([\s\S]*?)</a>\s*<div class="media__subtitle mb-3">\s*<p class="p-editor">([\s\S]*?)</p>\s*</div>\s*<div class="media__subtitle">\s*<p class="p-editor">([\s\S]*?)</p>', doc)
    out = []
    for href, title, date, caption in blocks:
        link = urllib.parse.urljoin(url, href)
        title = clean(title)
        parts = [clean(p) for p in clean(caption).split('•')]
        kind = parts[0] if parts else ''
        m = re.search(r'Nomor\s+([\w./-]+)(?:\s+Tahun\s+(\d{4}))?', title)
        num = (m[1] + ('/' + m[2] if m and m[2] else '')) if m else ''
        code = TYPE_CODES.get(kind, kind)
        out.append({'id': rid('BI', link), 'regulator': 'BI', 'jurisdiction': 'Indonesia', 'type': kind, 'code': (code + ' ' + num).strip(), 'number': num,
                    'year': (re.search(r'(20\d\d)', title) or [None])[0], 'title': title, 'sector': parts[1] if len(parts) > 1 else None,
                    'publishedAt': id_date(clean(date)), 'url': link, 'origin': 'collected'})
    if not out:
        raise ValueError('No BI rows parsed')
    return url, out


def enrich(item):
    """Fetch the official detail page; quote the regulator's own abstract/summary."""
    doc = get(item['url'])
    text = clean(doc)
    pdfs = list(dict.fromkeys(urllib.parse.urljoin(item['url'], h) for h in re.findall(r'href="([^"]+\.pdf)"', doc, re.I)))
    item['documents'] = [{'label': ('FAQ' if 'faq' in p.lower() else 'Abstract' if 'abstrak' in p.lower() else 'Attachment' if 'lampiran' in p.lower() else 'Full text'), 'url': p} for p in pdfs[:6]]
    if item['regulator'] == 'OJK':
        m = re.search(r'Abstrak\s*:\s*(.{40,1500}?)(?:\s+Tanggal Berlaku|\s+Lampiran|\s+Page Content|$)', text)
        if m:
            item['summary'] = m[1].strip()
        m = re.search(r'Tanggal Berlaku\s*:\s*(\d{1,2}/\d{1,2}/\d{4})', text)
        if m:
            item['effectiveAt'] = id_date(m[1])
    else:
        m = re.search(r'Berlaku\s*:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})', text)
        if m:
            item['effectiveAt'] = id_date(m[1])
        m = re.search(r'LATAR BELAKANG\s*(.{60,1500}?)(?:\s+[A-Z][A-Z ]{6,40}\s|$)', text)
        if m:
            item['summary'] = m[1].strip()
    if item.get('summary') and len(item['summary']) > 1200:
        item['summary'] = item['summary'][:1200].rsplit(' ', 1)[0] + '…'
    item['summaryLanguage'] = 'id'
    item['summarySource'] = 'Quoted from the official regulation page' if item.get('summary') else None
    item['enrichedAt'] = STAMP


def curated():
    """The reviewed core set already in regulations.json (with analyst explanations)."""
    reg = json.loads((DATA / 'regulations.json').read_text())
    out = []
    for r in reg['items']:
        out.append({'id': r['id'], 'regulator': {'Singapore Statutes Online / MAS': 'MAS', 'OJK / BPK register': 'OJK', 'BPK legal register': 'Government', 'State Secretariat': 'Government'}.get(r['authority'], r['authority']),
                    'jurisdiction': r['jurisdiction'], 'type': r['topic'], 'code': r['code'], 'number': r['code'], 'title': r['title'], 'url': r['sourceUrl'],
                    'publishedAt': r.get('publishedAt'), 'effectiveAt': r.get('effectiveAt'), 'status': r['status'], 'summary': (r.get('explanation') or {}).get('plainEnglish') or r.get('summary'),
                    'summaryLanguage': 'en', 'summarySource': 'Analyst plain-English summary of the primary source', 'explanation': r.get('explanation'), 'question': r.get('question'),
                    'evidenceNeeded': r.get('evidenceNeeded'), 'origin': 'curated', 'firstSeenAt': reg.get('reviewedAt')})
    return out


def main():
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'items': [], 'sources': []}
    known = {r['id']: r for r in prior['items']}
    sources = []
    for name, fn in [('OJK', ojk_list), ('BI', bi_list)]:
        try:
            url, rows = fn()
            new = 0
            for r in rows:
                old = known.get(r['id'])
                if old:
                    old.update({k: v for k, v in r.items() if v})
                else:
                    r['firstSeenAt'] = STAMP
                    known[r['id']] = r
                    new += 1
            sources.append({'regulator': name, 'url': url, 'status': 'retrieved', 'listed': len(rows), 'new': new, 'retrievedAt': STAMP})
        except Exception as err:
            sources.append({'regulator': name, 'url': {'OJK': 'https://www.ojk.go.id/id/regulasi/Default.aspx', 'BI': 'https://www.bi.go.id/id/publikasi/peraturan/default.aspx'}[name], 'status': 'unavailable', 'error': type(err).__name__ + ': ' + str(err)[:120], 'attemptedAt': STAMP})
    # Bounded enrichment: newest items without a quoted summary first.
    for name in ['OJK', 'BI']:
        todo = [r for r in known.values() if r['regulator'] == name and r.get('origin') == 'collected' and not r.get('enrichedAt')]
        todo.sort(key=lambda r: (r.get('publishedAt') or r.get('year') or ''), reverse=True)
        for r in todo[:DETAIL_BUDGET]:
            try:
                enrich(r)
            except Exception as err:
                r['enrichError'] = type(err).__name__
            time.sleep(1.5)
    for c in curated():
        prev = known.get(c['id'], {})
        known[c['id']] = {**prev, **c}
    items = list(known.values())
    for r in items:
        r['topics'] = topics(r.get('title'), r.get('sector'), r.get('type'), r.get('summary'))
        r['relevance'] = 'core' if r.get('origin') == 'curated' else 'relevant' if RELEVANT & set(r['topics']) else 'other'
    items.sort(key=lambda r: (r.get('publishedAt') or r.get('effectiveAt') or r.get('firstSeenAt') or ''), reverse=True)
    out = {'updatedAt': STAMP, 'sources': sources, 'officialSearch': [
        {'regulator': 'OJK', 'label': 'OJK regulation database', 'url': 'https://www.ojk.go.id/id/regulasi/Default.aspx'},
        {'regulator': 'BI', 'label': 'Bank Indonesia regulations', 'url': 'https://www.bi.go.id/id/publikasi/peraturan/default.aspx'},
        {'regulator': 'MAS', 'label': 'MAS regulations & guidance', 'url': 'https://www.mas.gov.sg/regulation'},
        {'regulator': 'Government', 'label': 'JDIH BPK (Indonesian laws)', 'url': 'https://peraturan.bpk.go.id/'},
        {'regulator': 'MAS', 'label': 'Singapore Statutes Online', 'url': 'https://sso.agc.gov.sg/'}],
        'method': 'Official OJK and Bank Indonesia publication lists, read every run; new instruments are added permanently. Abstracts and summaries are quoted from the official detail page (Indonesian). The curated core set carries analyst plain-English explanations. Coverage grows from the first collection date; for older instruments use the official search links.',
        'items': items}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(json.dumps({'items': len(items), 'sources': [(s['regulator'], s['status'], s.get('listed'), s.get('new')) for s in sources], 'enriched': sum(1 for r in items if r.get('summary'))}))


if __name__ == '__main__':
    main()
