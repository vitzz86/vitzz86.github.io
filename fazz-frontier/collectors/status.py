"""Partner & competitor service status from their public Statuspage APIs (/api/v2/*.json).

Records current status, components that are not operational, and incidents from the last
90 days with start/resolve times, so reliability can be compared from real published data.
Each provider's page reflects what that provider chose to publish.
"""
import datetime as dt, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/status.json'
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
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


def hours(a, b):
    try:
        s = dt.datetime.fromisoformat(a.replace('Z', '+00:00'))
        e = dt.datetime.fromisoformat((b or STAMP).replace('Z', '+00:00'))
        return round((e - s).total_seconds() / 3600, 2)
    except Exception:
        return None


def collect(spec, prior):
    sid, name, base, role = spec
    try:
        summ = get(base + '/api/v2/summary.json')
        inc = get(base + '/api/v2/incidents.json')
        cutoff = (NOW - dt.timedelta(days=90)).isoformat()
        incidents = []
        for i in inc.get('incidents', []):
            if (i.get('created_at') or '') < cutoff:
                continue
            incidents.append({'id': i.get('id'), 'name': i.get('name'), 'status': i.get('status'), 'impact': i.get('impact'),
                              'createdAt': i.get('created_at'), 'resolvedAt': i.get('resolved_at'), 'durationHours': hours(i.get('created_at'), i.get('resolved_at')),
                              'components': [c.get('name') for c in (i.get('components') or [])][:6], 'url': i.get('shortlink') or (base + '/incidents/' + str(i.get('id')))})
        comps = [c for c in summ.get('components', []) if not c.get('group')]
        degraded = [{'name': c['name'], 'status': c['status']} for c in comps if c.get('status') not in ('operational', None)]
        d30 = (NOW - dt.timedelta(days=30)).isoformat()
        return {'id': sid, 'name': name, 'role': role, 'url': base, 'indicator': summ['status']['indicator'], 'description': summ['status']['description'],
                'componentCount': len(comps), 'degraded': degraded[:12], 'degradedCount': len(degraded),
                'active': [{'name': i['name'], 'impact': i.get('impact'), 'status': i.get('status'), 'createdAt': i.get('created_at'), 'url': i.get('shortlink')} for i in summ.get('incidents', [])],
                'incidents': incidents, 'stats': {'incidents30d': sum(i['createdAt'] >= d30 for i in incidents), 'incidents90d': len(incidents),
                'majorOrCritical90d': sum(i['impact'] in ('major', 'critical') for i in incidents), 'capped': len(inc.get('incidents', [])) >= 50 and len(incidents) >= 50, 'incidentHours90d': round(sum(i['durationHours'] or 0 for i in incidents), 1)},
                'status': 'retrieved', 'retrievedAt': STAMP}
    except Exception as err:
        old = prior.get(sid)
        return {**(old or {'id': sid, 'name': name, 'role': role, 'url': base}), 'status': 'retained' if old else 'unavailable', 'error': type(err).__name__, 'attemptedAt': STAMP}


def main():
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'services': []}
    by = {s['id']: s for s in prior.get('services', [])}
    with ThreadPoolExecutor(max_workers=4) as pool:
        services = list(pool.map(lambda s: collect(s, by), SERVICES))
    out = {'collectedAt': STAMP, 'method': 'Public Statuspage APIs published by each provider (summary + incidents). Incident counts and durations are as published; providers differ in how granularly they report, so compare trends, not absolute counts.', 'services': services}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print([(s['name'], s.get('indicator'), (s.get('stats') or {}).get('incidents90d')) for s in services])


if __name__ == '__main__':
    main()
