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

def verify_published(local, published, *, timeout_seconds=600, clock=time.monotonic,
                     sleep=time.sleep, fetch=None):
    """Allow queued Pages builds ten minutes, with a bounded wall-clock wait."""
    expected=dt.datetime.fromisoformat(local['checkedAt'].replace('Z','+00:00'))
    deadline=clock()+timeout_seconds
    last='No published receipt'
    while clock()<deadline:
        try:
            if fetch:
                actual=fetch()
            else:
                req=urllib.request.Request(published.rstrip('/')+'/monitoring.json?verify='+str(time.time_ns()),headers={'User-Agent':'FrontierPublicationVerifier/1.0','Cache-Control':'no-cache'})
                with urllib.request.urlopen(req,timeout=min(20,max(1,deadline-clock()))) as response:
                    actual=json.load(response)
            observed=dt.datetime.fromisoformat(actual['checkedAt'].replace('Z','+00:00'))
            if observed>=expected and not validate(actual):
                print('Verified hourly datasets on published GitHub domain:',actual['checkedAt'])
                return actual
            last='Published receipt has not reached the collected version yet'
        except Exception as err:
            last=type(err).__name__+': '+str(err)[:150]
        remaining=deadline-clock()
        if remaining>0:sleep(min(10,remaining))
    raise SystemExit('Publication verification failed after '+str(timeout_seconds)+' seconds: '+last)

def main():
    p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--published');args=p.parse_args()
    local=json.loads((Path(args.data)/'monitoring.json').read_text())
    errors=validate(local)
    if errors:raise SystemExit('; '.join(errors))
    if args.published:
        verify_published(local,args.published)
        return
    print('Hourly contracts passed:',local['checkedAt'])

if __name__=='__main__':main()
