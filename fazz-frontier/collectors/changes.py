"""Change log: compares the published datasets with the previous run's fingerprints and records what changed.

Writes dist/data/changes.json (newest first, bounded) and dist/data/change-snapshot.json (fingerprints only).
The first run records a baseline entry and no changes. Each entry says what changed, when it was detected,
and links to the evidence. A detected difference is a lead for review, not a verified conclusion.
Run: python3 scripts/changes.py   (the hourly refresh runs it after all collectors)
"""
import datetime as dt, hashlib, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
TOWER = ROOT / 'tower'
KEEP = 600
NOW = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def load(path, default):
    try:
        return json.loads(Path(path).read_text())
    except Exception:
        return default


def h(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def is_leadership(item):
    return 'Leadership' in (item.get('events') or []) or str(item.get('sourceName', '')).endswith('· leadership')


def fingerprints():
    news = load(DATA / 'news.json', {'items': []})
    regs = load(DATA / 'regulations-index.json', {'items': []})
    apps = load(DATA / 'apps.json', {'apps': []})
    status = load(DATA / 'status.json', {'services': []})
    research = load(DATA / 'research.json', {'items': []})
    issues = load(DATA / 'review-issues.json', {'items': []})
    eco = load(TOWER / 'data/ecosystem.json', {'companies': []})
    strategy = load(TOWER / 'data/strategy.json', {'ideas': []})
    people = {}
    for c in eco.get('companies', []):
        for p in c.get('people') or []:
            people[p.get('id') or (c['id'] + ':' + p.get('name', ''))] = {'name': p.get('name'), 'role': p.get('role'), 'org': c['name'], 'orgId': c['id'], 'status': p.get('roleStatus'), 'linkedin': p.get('linkedin')}
    content_keys = ('category', 'type', 'country', 'description', 'capabilities', 'adoption', 'opportunity', 'website', 'parentId')
    return {
        '_monitorRun': (load(DATA / 'public-monitor.json', {}).get('news', {}).get('runs') or [{}])[0].get('checked_at'),
        'regs': {r['id']: {'code': r.get('code'), 'title': r.get('titleEn') or r.get('title'), 'regulator': r.get('regulator'), 'relevance': r.get('relevanceLevel') or r.get('relevance')} for r in regs.get('items', [])},
        'apps': {a['id']: {'name': a.get('name'), 'rating': round(a['rating'], 2) if isinstance(a.get('rating'), (int, float)) else None, 'version': a.get('version'), 'updatedAt': a.get('updatedAt')} for a in apps.get('apps', [])},
        'incidents': {f"{s['id']}:{i['id']}": {'service': s.get('name'), 'name': i.get('name'), 'impact': i.get('impact'), 'status': i.get('status'), 'url': i.get('url'), 'serviceId': s['id']} for s in status.get('services', []) for i in (s.get('incidents') or [])},
        'research': {r['id']: {'title': r.get('title'), 'publisher': r.get('publisher')} for r in research.get('items', [])},
        'issues': len(issues.get('items', [])),
        'companies': {c['id']: {'name': c['name'], 'hash': h({k: c.get(k) for k in content_keys}), 'researchUpdates': len(c.get('researchUpdates') or [])} for c in eco.get('companies', [])},
        'people': people,
        'assets': {a['id']: a.get('name') for a in eco.get('assets', [])},
        'relationships': sorted(h(r) for r in eco.get('relationships', [])),
        'ideas': {i['id']: {'title': i.get('title'), 'hash': h(i), 'status': i.get('status')} for i in strategy.get('ideas', [])},
    }, news


def entry(domain, kind, title, detail='', link='', items=None, key=''):
    e = {'id': 'chg-' + hashlib.sha256((NOW + domain + kind + title + key).encode()).hexdigest()[:16], 'at': NOW, 'domain': domain, 'kind': kind, 'title': title}
    if detail: e['detail'] = detail
    if link: e['link'] = link
    if items: e['items'] = items
    return e


def diff(old, new, news):
    out = []
    # News: one summary entry per run, plus one entry per leadership headline.
    # New headlines are detected by the refresh's public monitor (same run); reuse them instead of storing every id.
    monitor = load(DATA / 'public-monitor.json', {'news': {'runs': [], 'updates': []}}).get('news', {})
    last = (monitor.get('runs') or [{}])[0].get('checked_at')
    seen_at = old.get('_monitorRun')
    added = [u['item'] for u in monitor.get('updates', []) if last and u.get('detected_at') == last and last != seen_at and u.get('item')]
    if added:
        orgs = {}
        for i in added: orgs[i.get('entity', '').replace(' discovery', '')] = orgs.get(i.get('entity', '').replace(' discovery', ''), 0) + 1
        top = sorted(orgs.items(), key=lambda x: -x[1])[:6]
        out.append(entry('news', 'added', f'{len(added)} new headlines across {len(orgs)} organisations', 'Most new coverage: ' + ', '.join(f'{k} ({v})' for k, v in top), '#/signals', [{'title': i['title'], 'url': i.get('sourceUrl'), 'entity': i.get('entity'), 'date': i.get('date')} for i in sorted(added, key=lambda x: x.get('date', ''), reverse=True)[:12]]))
        for i in [i for i in added if is_leadership(i)][:15]:
            out.append(entry('leadership', 'added', i['title'], f"{i.get('entity','')} · {i.get('publisher','')} · {i.get('date','')} · lead from news, not a confirmed appointment", i.get('sourceUrl', ''), key=i['id']))
    for rid, r in new['regs'].items():
        if rid not in old['regs']:
            out.append(entry('regulation', 'added', f"{r['regulator'] or ''} {r['code'] or ''} added to the regulation library".strip(), r['title'] or '', f'#/library/{rid}', key=rid))
    for aid, a in new['apps'].items():
        o = old['apps'].get(aid)
        if not o: continue
        if o.get('version') != a.get('version') and a.get('version'):
            out.append(entry('apps', 'changed', f"{a['name']} released version {a['version']}", f"Previously {o.get('version') or 'not reported'}", f'#/apps/{aid}', key=aid + 'v'))
        if o.get('rating') is not None and a.get('rating') is not None and abs(a['rating'] - o['rating']) >= 0.05:
            out.append(entry('apps', 'changed', f"{a['name']} Google Play rating {o['rating']:.2f} → {a['rating']:.2f}", '', f'#/apps/{aid}', key=aid + 'r'))
    for iid, i in new['incidents'].items():
        o = old['incidents'].get(iid)
        if not o:
            out.append(entry('status', 'added', f"{i['service']}: {i['name']}", f"Impact {i.get('impact') or 'not stated'} · {i.get('status') or ''}", i.get('url') or f"#/status/{i['serviceId']}", key=iid))
        elif o.get('status') != i.get('status') and i.get('status') == 'resolved':
            out.append(entry('status', 'changed', f"{i['service']}: resolved — {i['name']}", '', i.get('url') or f"#/status/{i['serviceId']}", key=iid + 'r'))
    for rid, r in new['research'].items():
        if rid not in old['research']:
            out.append(entry('research', 'added', f"Research added: {r['title']}", r.get('publisher') or '', f'#/research/{rid}', key=rid))
    if new['issues'] != old['issues']:
        d = new['issues'] - old['issues']
        if d: out.append(entry('reviews', 'changed', f"{abs(d)} customer review{'s' if abs(d) != 1 else ''} {'added to' if d > 0 else 'removed from'} the issue sample", f"Now {new['issues']} reviews", '#/tickets'))
    # Ecosystem registry and leadership roster.
    for cid, c in new['companies'].items():
        o = old['companies'].get(cid)
        if not o: out.append(entry('ecosystem', 'added', f"{c['name']} added to the ecosystem registry", '', f"#/company/{c['name']}", key=cid))
        elif o['hash'] != c['hash']: out.append(entry('ecosystem', 'changed', f"{c['name']} profile updated", 'Category, description, capabilities, adoption, opportunity or website changed', f"#/company/{c['name']}", key=cid))
        elif c['researchUpdates'] > o.get('researchUpdates', 0): out.append(entry('ecosystem', 'changed', f"{c['name']}: {c['researchUpdates'] - o.get('researchUpdates', 0)} new research update(s)", '', f"#/company/{c['name']}", key=cid + 'u'))
    for cid, c in old['companies'].items():
        if cid not in new['companies']: out.append(entry('ecosystem', 'removed', f"{c['name']} removed from the ecosystem registry", key=cid))
    for pid, p in new['people'].items():
        o = old['people'].get(pid)
        link = f"#/company/{p['org']}"
        if not o: out.append(entry('people', 'added', f"{p['name']} added · {p['role']} at {p['org']}", '', link, key=pid))
        else:
            if o.get('role') != p.get('role'): out.append(entry('people', 'changed', f"{p['name']} ({p['org']}): role recorded as {p['role']}", f"Previously {o.get('role')}", link, key=pid + 'r'))
            if o.get('status') != p.get('status') and p.get('status'): out.append(entry('people', 'changed', f"{p['name']} ({p['org']}): status {p['status']}", f"Previously {o.get('status') or 'current'}", link, key=pid + 's'))
            if not o.get('linkedin') and p.get('linkedin'): out.append(entry('people', 'changed', f"{p['name']} ({p['org']}): LinkedIn profile linked", '', p['linkedin'], key=pid + 'l'))
    for pid, p in old['people'].items():
        if pid not in new['people']: out.append(entry('people', 'removed', f"{p['name']} removed from {p['org']}'s leadership roster", f"Was {p.get('role')}", key=pid))
    for aid, name in new['assets'].items():
        if aid not in old['assets']: out.append(entry('ecosystem', 'added', f"Asset {name} added to the registry", '', f'#/asset/{aid}', key=aid))
    ra, rr = set(new['relationships']) - set(old['relationships']), set(old['relationships']) - set(new['relationships'])
    if ra or rr: out.append(entry('ecosystem', 'changed', f"Relationship map: {len(ra)} added, {len(rr)} removed", f"{len(new['relationships'])} sourced relationships now", '#/ecosystem?view=map'))
    for iid, i in new['ideas'].items():
        o = old['ideas'].get(iid)
        if not o: out.append(entry('strategy', 'added', f"Strategy item {iid} added: {i['title']}", '', f'#/ideas/{iid}', key=iid))
        elif o['hash'] != i['hash']: out.append(entry('strategy', 'changed', f"Strategy item {iid} updated: {i['title']}", f"Status {i.get('status')}" if o.get('status') != i.get('status') else 'Content changed in the published strategy', f'#/ideas/{iid}', key=iid))
    return out


def backfill(news):
    """First run only: seed the log from dated evidence that already exists, so the history is not empty."""
    out, cutoff = [], (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=45)).date().isoformat()
    def at(day):
        return (day or NOW)[:10] + 'T12:00:00+00:00' if len(day or '') == 10 else (day or NOW)
    for r in load(DATA / 'regulations-index.json', {'items': []}).get('items', []):
        if r.get('origin') == 'collected' and (r.get('firstSeenAt') or '')[:10] >= cutoff:
            e = entry('regulation', 'added', f"{r.get('regulator','')} {r.get('code','')} added to the regulation library".strip(), r.get('titleEn') or r.get('title') or '', f"#/library/{r['id']}", key=r['id']); e['at'] = at(r['firstSeenAt']); out.append(e)
    for s_ in load(DATA / 'status.json', {'services': []}).get('services', []):
        for i in s_.get('incidents') or []:
            if (i.get('createdAt') or '')[:10] >= cutoff:
                e = entry('status', 'added', f"{s_.get('name')}: {i.get('name')}", f"Impact {i.get('impact') or 'not stated'} · {i.get('status') or ''}", i.get('url') or f"#/status/{s_['id']}", key=s_['id'] + i['id']); e['at'] = i['createdAt']; out.append(e)
    for u in load(DATA / 'public-monitor.json', {'news': {'updates': []}}).get('news', {}).get('updates', []):
        i = u.get('item') or {}
        if is_leadership(i):
            e = entry('leadership', 'added', i.get('title', ''), f"{i.get('entity','')} · {i.get('publisher','')} · lead from news, not a confirmed appointment", i.get('sourceUrl', ''), key=u['id']); e['at'] = u['detected_at']; out.append(e)
    seen = set()
    for i in news.get('items', []):
        if is_leadership(i) and (i.get('date') or '') >= cutoff and i['title'] not in seen and len(seen) < 60:
            seen.add(i['title']); e = entry('leadership', 'added', i['title'], f"{i.get('entity','')} · {i.get('publisher','')} · lead from news, not a confirmed appointment", i.get('sourceUrl', ''), key=i['id']); e['at'] = at(i.get('date')); out.append(e)
    for c in load(TOWER / 'data/ecosystem.json', {'companies': []}).get('companies', []):
        for u in c.get('researchUpdates') or []:
            e = entry('ecosystem', 'changed', f"{c['name']}: {u.get('summary') or u.get('title')}", u.get('implication', ''), f"#/company/{c['name']}", key=u.get('id', '')); e['at'] = at(u.get('reviewedAt') or u.get('date')); out.append(e)
    for e in out:
        e['backfilled'] = True
        if e['at'].endswith('T12:00:00+00:00'): e['dateOnly'] = True
    return out


def main():
    snap_path, log_path = DATA / 'change-snapshot.json', DATA / 'changes.json'
    new, news = fingerprints()
    prior = load(snap_path, None)
    log = load(log_path, {'entries': []})
    if not prior:
        entries = [entry('system', 'baseline', 'Change log started', 'Baseline fingerprints recorded for news, regulations, apps, service status, research, the ecosystem registry, leadership roster and strategy. Later runs list what changed. Earlier dated evidence (regulations, incidents, leadership headlines, reviewed research updates) was imported.')] + backfill(news)
    else:
        base = {k: prior.get(k, type(v)() if v is not None else None) for k, v in new.items()}
        entries = diff(base, new, news)
    log['entries'] = sorted(entries + log.get('entries', []), key=lambda e: e['at'], reverse=True)[:KEEP]
    log['updatedAt'] = NOW
    log['method'] = 'Each refresh compares dataset fingerprints with the previous run. Entries are detected differences in public sources and the published registry; news-based leadership entries are leads, not confirmed appointments.'
    log.setdefault('runs', [])
    log['runs'] = ([{'at': NOW, 'changes': len(entries)}] + log['runs'])[:60]
    log_path.write_text(json.dumps(log, ensure_ascii=False, indent=1) + '\n')
    snap_path.write_text(json.dumps({'at': NOW, **new}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(json.dumps({'changes': len(entries), 'kept': len(log['entries'])}))


if __name__ == '__main__':
    main()
