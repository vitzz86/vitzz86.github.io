"""IC Q&A for the Open Capital Network strategy: the questions an investment committee, CEO, CFO/Risk, General
Counsel and a partner would ask about each strategy item, answered only from that item's playbook.

Runs in GitHub Actions only when ANTHROPIC_API_KEY is set, and only when the strategy content changed or the last
run is older than 7 days. Guardrails (same as the AI analyst note):
- the model sees only the item's playbook, flattened into citable facts with stable keys (gate, risk:2, perm:ID3 …);
- every answer must cite at least one fact key; answers whose citations do not exist are dropped;
- questions the facts cannot answer are kept as open questions with a proposed owner — never invented answers;
- every call is logged with model, prompt version, tokens, cost, latency and validation results.
Usage: python3 scripts/strategy_qa.py [--dry-run]
"""
import datetime as dt, hashlib, json, os, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'tower/data/strategy.json'
DEST = ROOT / 'data/strategy-qa.json'
NOW = dt.datetime.now(dt.timezone.utc); STAMP = NOW.isoformat()
MODEL = 'claude-opus-5-5'
PROMPT_VERSION = 'ic-qa-v1'
PRICE_IN, PRICE_OUT = 4.0, 20.0
AUDIENCES = ['Investment committee / CEO', 'CFO and Risk', 'Legal and compliance', 'Partner (funder, lender or fund manager)', 'Product and operations']

SYSTEM = ('You are the PMO for a fintech strategy programme, preparing an item for its investment-committee review. '
          'You answer strictly from the FACTS provided for the item; each fact has a key. You never use outside knowledge, never invent numbers, partners, dates or approvals. '
          'Every answer cites the fact keys it relies on. If the facts do not answer a question, leave the answer empty, explain the gap and propose the owner who should close it. '
          'Write in plain English for executives: short sentences, no jargon.')
TASK = ('Write 8 to 10 questions the following audiences will ask about this item before approving it: ' + ', '.join(AUDIENCES) + '. '
        'Cover: why now and why Fazz, money at risk and who carries it, the gate and stop rule, permissions and what is not yet confirmed, '
        'the biggest risks and their early warnings, partner terms, operations and data, and what has to be true for the 2029 plan. '
        'For each: audience, question, answer (2-4 sentences, empty if the facts cannot answer), sources (fact keys), confidence (high if the facts state it directly, medium if it combines facts, low if partly assumed), '
        'and gap (what is missing, empty if none). Then list up to 5 open questions the team must close, each with an owner role and the fact keys that raise it.')
SCHEMA = {
    'type': 'object', 'additionalProperties': False, 'required': ['questions', 'openQuestions'],
    'properties': {
        'questions': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['audience', 'question', 'answer', 'sources', 'confidence', 'gap'],
            'properties': {'audience': {'type': 'string', 'enum': AUDIENCES}, 'question': {'type': 'string'}, 'answer': {'type': 'string'}, 'sources': {'type': 'array', 'items': {'type': 'string'}},
                           'confidence': {'type': 'string', 'enum': ['high', 'medium', 'low']}, 'gap': {'type': 'string'}}}},
        'openQuestions': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['question', 'owner', 'sources'],
            'properties': {'question': {'type': 'string'}, 'owner': {'type': 'string'}, 'sources': {'type': 'array', 'items': {'type': 'string'}}}}},
    },
}


def facts(item, st):
    """Flatten an item's playbook into citable facts {key: text}. Keys are stable so the UI can link them."""
    pb, f = item['playbook'], {}
    for k in ('problem', 'proposal', 'beneficiaries', 'next'):
        if item.get(k): f[k] = item[k]
    for k in ('oneLine', 'who', 'fazzDoes', 'partners', 'why', 'target', 'revenue', 'gate', 'stopIf', 'commits', 'reportsBack', 'launch', 'decision', 'driver2029', 'drivers', 'guardrails'):
        if pb.get(k): f[k] = pb[k]
    for n, k in enumerate(item.get('kpis') or []): f[f'kpi:{n}'] = k
    for n, s in enumerate(pb.get('flow') or []): f[f'flow:{n}'] = f'{s[0]}: {s[1]}'
    for n, t in enumerate(pb.get('tasks') or []): f[f'task:{n}'] = f"{t['phase']} · {t['workstream']} · {t['owner']}: {t['task']}{' (gate)' if t.get('gate') else ''}"
    for n, r in enumerate(pb.get('risks') or []): f[f'risk:{n}'] = f"{r['title']} ({r['likelihood']} likelihood / {r['impact']} impact). {r.get('detail', '')} Mitigation: {r['mitigation']} Owner: {r['owner']}. Early warning: {r['warning']}."
    for p in pb.get('permissions') or []: f[f"perm:{p['ref']}"] = f"{p['activity']} — {p['rule']} ({p['market']}). Requires: {p['requires']} Network complies by: {p['complies']} Status: {p['status']}."
    for c in item.get('cases') or []: f['case:' + c['who']] = f"{c['who']}: {c['title']} Metrics: {'; '.join(v + ' ' + l for v, l in c.get('metrics') or [])}. Lesson: {c['lesson']}"
    for c in pb.get('collateral') or []:
        x = st['collateral'][c]; f['collateral:' + c] = f'{x[0]}: security {x[1]}; verification {x[2]}; enforcement {x[3]}; advance rate {x[4]}; starts {x[5]}.'
    if pb.get('pricing'):
        x = st['pricing'][pb['pricing']]; f['pricing'] = f"{x['title']}: all-in {x['allIn']} = " + '; '.join(f'{l} {v}%' for l, v in x['lines']) + '. Alternatives: ' + '; '.join(f'{a} {b}' for a, b in x['alts']) + '. Verdict: ' + x['verdict']
    for d in pb.get('depends') or []: f['depends:' + d] = 'Needs ' + d + ' first'
    for n, e in enumerate(pb.get('economics') or []): f[f'econ:{n}'] = f'{e[0]}: {e[1]}'
    P = st['programme']
    f['prog:ask'] = P['ask']
    f['prog:budget'] = '2027 budget: ' + '; '.join(f'{k} US${v}m' for k, v in P['budget2027']) + '.'
    f['prog:finance'] = P['finance']['note']
    f['prog:governance'] = ' '.join(P['governance'])
    f['prog:decisions'] = '; '.join(f"{d['when']}: {d['title']}" for d in P['decisions'])
    return f


def main():
    dry = '--dry-run' in sys.argv
    st = json.loads(SRC.read_text())
    content_hash = hashlib.sha256(json.dumps(st['ideas'], sort_keys=True).encode()).hexdigest()[:16]
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'items': {}, 'runs': []}
    if dry:
        for i in st['ideas']:
            f = facts(i, st); print(i['id'], len(f), 'facts', len(json.dumps(f)) // 4, '≈tokens')
        return
    if not os.environ.get('ANTHROPIC_API_KEY'):
        print('Strategy Q&A skipped: ANTHROPIC_API_KEY not set'); return
    import anthropic
    client = anthropic.Anthropic()
    items, runs = dict(prior.get('items', {})), []
    for i in st['ideas']:
        f = facts(i, st)
        run = {'at': STAMP, 'item': i['id'], 'model': MODEL, 'promptVersion': PROMPT_VERSION, 'facts': len(f), 'runner': 'github-actions' if os.environ.get('GITHUB_ACTIONS') else 'local'}
        t0 = time.time()
        try:
            msg = client.beta.messages.create(
                model=MODEL, max_tokens=12000, output_config={'effort': 'medium', 'format': {'type': 'json_schema', 'schema': SCHEMA}},
                betas=['server-side-fallback-2026-07-01'], fallbacks='default', system=SYSTEM,
                messages=[{'role': 'user', 'content': f"{TASK}\n\nITEM: {i['id']} {i['title']} ({i['job']}, {i['horizon']})\n\nFACTS (JSON, key → fact):\n" + json.dumps(f, ensure_ascii=False)}])
            run['latencyMs'] = int((time.time() - t0) * 1000)
            run['inputTokens'], run['outputTokens'] = msg.usage.input_tokens, msg.usage.output_tokens
            run['costUsd'] = round(msg.usage.input_tokens / 1e6 * PRICE_IN + msg.usage.output_tokens / 1e6 * PRICE_OUT, 4)
            if msg.stop_reason == 'refusal': raise ValueError('Model declined the request')
            if msg.stop_reason == 'max_tokens': raise ValueError('Output limit reached')
            data = json.loads(''.join(b.text for b in msg.content if b.type == 'text'))
            kept, dropped = [], 0
            for n, q in enumerate(data.get('questions') or []):
                src = [s for s in q.get('sources') or [] if isinstance(s, str)]
                answered = bool((q.get('answer') or '').strip())
                if answered and (not src or not all(s in f for s in src)):
                    dropped += 1; continue
                if not answered and not (q.get('gap') or '').strip():
                    dropped += 1; continue
                kept.append({**q, 'sources': src, 'id': hashlib.sha1((i['id'] + q['question']).encode()).hexdigest()[:10]})
            opens = [{**o, 'sources': [s for s in o.get('sources') or [] if s in f]} for o in data.get('openQuestions') or []]
            run['validation'] = {'questions': len(data.get('questions') or []), 'kept': len(kept), 'dropped': dropped, 'rule': 'answers must cite fact keys that exist in the item playbook; unanswerable questions must state the gap'}
            run['status'] = 'ok' if kept else 'empty'
            items[i['id']] = {'generatedAt': STAMP, 'questions': kept, 'openQuestions': opens, 'factKeys': sorted(f)}
        except Exception as err:
            run['latencyMs'] = int((time.time() - t0) * 1000); run['status'] = 'error'; run['error'] = type(err).__name__ + ': ' + str(err)[:200]
        runs.append(run)
        print(json.dumps({k: run.get(k) for k in ('item', 'status', 'costUsd', 'validation', 'error')}))
    out = {'generatedAt': STAMP, 'contentHash': content_hash, 'model': MODEL, 'promptVersion': PROMPT_VERSION, 'items': items,
           'lastRun': {'at': STAMP, 'runner': runs[0]['runner'] if runs else None, 'items': len(runs), 'ok': sum(r['status'] == 'ok' for r in runs), 'costUsd': round(sum(r.get('costUsd', 0) for r in runs), 4)},
           'runs': (runs + prior.get('runs', []))[:200],
           'method': f'Drafted by {MODEL} from each item’s playbook only (deck-derived facts with stable keys). Answers without valid citations are dropped; unanswerable questions are kept as gaps. AI draft — review before use in an IC pack.'}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
