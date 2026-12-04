"""Check hourly contracts and, optionally, the actual published receipt. No AI."""
import argparse, datetime as dt, json, time, urllib.request
from pathlib import Path

def validate(data):
    required={'news','apps','voice','rankings','status'}
    rows={r['id']:r for r in data.get('datasets',[])}
    errors=[]
    if required-set(rows):errors.append('Missing hourly datasets: '+','.join(sorted(required-set(rows))))
    for key,row in rows.items():
        if key in required and (row.get('status') in ('unavailable','delayed') or not row.get('retrieved')):errors.append(key+': '+str(row.get('status')))
    if data.get('criticalFailures'):errors.append('Critical failures: '+','.join(data['criticalFailures']))
    return errors

def main():
    p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--published');args=p.parse_args()
    local=json.loads((Path(args.data)/'monitoring.json').read_text())
    errors=validate(local)
    if errors:raise SystemExit('; '.join(errors))
    if args.published:
        expected=dt.datetime.fromisoformat(local['checkedAt'])
        last='No published receipt'
        for attempt in range(30):
            try:
                req=urllib.request.Request(args.published.rstrip('/')+'/monitoring.json?verify='+str(int(time.time())),headers={'User-Agent':'FrontierPublicationVerifier/1.0','Cache-Control':'no-cache'})
                with urllib.request.urlopen(req,timeout=20) as r:actual=json.load(r)
                if dt.datetime.fromisoformat(actual['checkedAt'])>=expected and not validate(actual):
                    print('Verified hourly datasets on published GitHub domain:',actual['checkedAt']);return
                last='Published receipt has not reached the collected version yet'
            except Exception as err:last=type(err).__name__+': '+str(err)[:150]
            time.sleep(10)
        raise SystemExit('Publication verification failed: '+last)
    print('Hourly contracts passed:',local['checkedAt'])

if __name__=='__main__':main()
