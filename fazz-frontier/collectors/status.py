"""Partner & competitor service status from their public Statuspage APIs (/api/v2/*.json).

For each provider: what is wrong right now (active incidents with the provider's own latest
update text, components not operational grouped by area), scheduled maintenance, and the last
90 days of incidents with their update timeline. Sandbox / testnet / staging components are
classified separately from production so headline figures reflect customer-facing impact.
All text is the provider's published wording, stored verbatim (bounded length).
"""
import datetime as dt, json, re, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/status.json'
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
NONPROD = re.compile(r'sandbox|testnet|test net|staging|faucet|devnet|\bdemo\b|\bdev\b', re.I)
SERVICES = [
    ('xendit', 'Xendit', 'https://status.xendit.co', 'Payments competitor (ID/SEA)'),
    ('airwallex', 'Airwallex', 'https://status.airwallex.com', 'Cross-border competitor'),
    ('stripe', 'Stripe', 'https://www.stripestatus.com', 'Global payments benchmark'),
    ('wise', 'Wise', 'https://status.wise.com', 'Cross-border benchmark'),
    ('circle', 'Circle', 'https://status.circle.com', 'Stablecoin issuer (USDC)'),
    ('paxos', 'Paxos', 'https://status.paxos.com', 'Stablecoin issuer'),
    ('coinbase', 'Coinbase', 'https://status.coinbase.com', 'Exchange & on/off-ramp'),
    ('fireblocks', 'Fireblocks', 'https://status.fireblocks.com', 'Custody infrastructure'),
    ('chainalysis', 'Chainalysis', 'https://status.chainalysis.com', 'Compliance infrastructure'),
]


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 FrontierStatusMonitor/1.0'})
    return json.load(urllib.request.urlopen(req, timeout=30))


def iso(s):
    return dt.datetime.fromisoformat(s.replace('Z', '+00:00')) if s else None


def hours(a, b):
    try:
        return round(((iso(b) if b else NOW) - iso(a)).total_seconds() / 3600, 2)
    except Exception:
        return None


def clip(s, n):
    s = re.sub(r'\s+', ' ', s or '').strip()
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0] + '…'


def env_of(name, comps):
    text = ' '.join([name or ''] + list(comps))
    return 'non-production' if NONPROD.search(text) and not re.search(r'\bproduction\b|\bmainnet\b', name or '', re.I) else 'production'


def incident(i, base, n_updates=6):
    comps = [c.get('name') for c in (i.get('components') or [])]
    ups = sorted(i.get('incident_updates') or [], key=lambda u: u.get('created_at') or '')
    return {'id': i.get('id'), 'name': i.get('name'), 'status': i.get('status'), 'impact': i.get('impact'),
            'createdAt': i.get('started_at') or i.get('created_at'), 'resolvedAt': i.get('resolved_at'),
            'durationHours': hours(i.get('started_at') or i.get('created_at'), i.get('resolved_at')),
            'components': comps[:10], 'environment': env_of(i.get('name'), comps),
            'latestUpdate': clip(ups[-1]['body'], 600) if ups else None,
            'updates': [{'status': u.get('status'), 'at': u.get('created_at'), 'body': clip(u.get('body'), 400)} for u in ups[-n_updates:]],
            'url': i.get('shortlink') or (base + '/incidents/' + str(i.get('id')))}


def collect(spec, prior):
    sid, name, base, role = spec
    try:
        summ = get(base + '/api/v2/summary.json')
        inc = get(base + '/api/v2/incidents.json')
        comps = summ.get('components', [])
        groups = {c['id']: c['name'] for c in comps if c.get('group')}
        leaves = [c for c in comps if not c.get('group')]
        degraded = [{'name': c['name'], 'group': groups.get(c.get('group_id')), 'status': c['status'],
                     'environment': 'non-production' if NONPROD.search(c['name'] + ' ' + (groups.get(c.get('group_id')) or '')) else 'production'}
                    for c in leaves if c.get('status') not in ('operational', None)]
        active = [incident(i, base) for i in summ.get('incidents', [])]
        maint = [{'name': m.get('name'), 'status': m.get('status'), 'scheduledFor': m.get('scheduled_for'), 'scheduledUntil': m.get('scheduled_until'),
                  'components': [c.get('name') for c in (m.get('components') or [])][:8], 'url': m.get('shortlink')}
                 for m in summ.get('scheduled_maintenances', [])][:10]
        cutoff = (NOW - dt.timedelta(days=90)).isoformat()
        incidents = [incident(i, base, 4) for i in inc.get('incidents', []) if (i.get('created_at') or '') >= cutoff]
        prod = [i for i in incidents if i['environment'] == 'production']
        d30 = (NOW - dt.timedelta(days=30)).isoformat()
        monthly = {}
        for i in prod:
            m = (i['createdAt'] or '')[:7]
            monthly[m] = monthly.get(m, 0) + 1
        capped = len(inc.get('incidents', [])) >= 50 and len(incidents) >= 50
        return {'id': sid, 'name': name, 'role': role, 'url': base, 'indicator': summ['status']['indicator'], 'description': summ['status']['description'],
                'componentCount': len(leaves), 'degraded': degraded[:40], 'degradedCount': len(degraded),
                'degradedProduction': sum(d['environment'] == 'production' for d in degraded),
                'active': active, 'maintenance': maint, 'incidents': incidents,
                'stats': {'incidents30d': sum(i['createdAt'] >= d30 for i in incidents), 'incidents90d': len(incidents),
                          'production90d': len(prod), 'nonProduction90d': len(incidents) - len(prod),
                          'productionMajorOrCritical90d': sum(i['impact'] in ('major', 'critical') for i in prod),
                          'productionHours90d': round(sum(i['durationHours'] or 0 for i in prod if i['resolvedAt']), 1),
                          'unresolved': sum(1 for i in incidents if not i['resolvedAt']),
                          'majorOrCritical90d': sum(i['impact'] in ('major', 'critical') for i in incidents),
                          'incidentHours90d': round(sum(i['durationHours'] or 0 for i in incidents), 1), 'capped': capped},
                'monthlyProduction': dict(sorted(monthly.items())), 'status': 'retrieved', 'retrievedAt': STAMP}
    except Exception as err:
        old = prior.get(sid)
        return {**(old or {'id': sid, 'name': name, 'role': role, 'url': base}), 'status': 'retained' if old else 'unavailable', 'error': type(err).__name__, 'attemptedAt': STAMP}


def main():
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'services': []}
    by = {s['id']: s for s in prior.get('services', [])}
    with ThreadPoolExecutor(max_workers=4) as pool:
        services = list(pool.map(lambda s: collect(s, by), SERVICES))
    out = {'collectedAt': STAMP, 'method': 'Public Statuspage APIs (summary + incidents) published by each provider; incident text is the provider\'s own wording. Sandbox, testnet and staging components/incidents are classified as non-production by name. Production incident hours count resolved incidents only. Providers differ in how granularly they publish, so compare trends rather than absolute counts. The incidents feed returns at most 50 items ("+" marks a capped count).', 'services': services}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print([(s['name'], s.get('indicator'), len(s.get('active') or []), (s.get('stats') or {}).get('production90d'), (s.get('stats') or {}).get('nonProduction90d')) for s in services])


if __name__ == '__main__':
    main()
