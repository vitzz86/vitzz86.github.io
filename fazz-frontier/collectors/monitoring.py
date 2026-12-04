"""Deterministic hourly coverage receipt. No AI, credentials or synthetic values."""
import datetime as dt, json, os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'

def age_minutes(stamp, now):
    try:
        when = dt.datetime.fromisoformat(stamp.replace('Z', '+00:00'))
        if not when.tzinfo: return None
        age = (now-when).total_seconds()/60
        return age if age >= -5 else None
    except (TypeError, ValueError, AttributeError): return None

def receipt(data, now):
    specs = [('news','News and institution updates','retrievedAt','feeds'), ('apps','Ratings, versions and recent review signals','collectedAt','apps'),
             ('voice','Review sentiment, themes and word clouds','collectedAt','apps'), ('rankings','Indonesia Top free chart positions','collectedAt','charts'),
             ('status','Competitor and infrastructure service status','collectedAt','services')]
    rows=[]
    for key,label,stamp,items in specs:
        d=data.get(key,{})
        raw=d.get(items,[])
        raw=list(raw.values()) if isinstance(raw,dict) else raw
        successful=sum(r.get('status')=='retrieved' for r in raw)
        age=age_minutes(d.get(stamp),now)
        fresh=age is not None and age<=90
        status='unavailable' if not raw or not successful else 'delayed' if not fresh else 'retrieved' if successful==len(raw) else 'partial'
        rows.append({'id':key,'label':label,'status':status,'collectedAt':d.get(stamp),'ageMinutes':round(age,1) if age is not None else None,
                     'retrieved':successful,'total':len(raw),'cadenceMinutes':15 if key in ('news','status') else 60,
                     'failures':[{'name':r.get('name') or r.get('entity') or r.get('category') or r.get('id'), 'status':r.get('status'), 'error':r.get('error')} for r in raw if r.get('status')!='retrieved']})
    return rows

def main():
    now=dt.datetime.now(dt.timezone.utc)
    data={}
    for key in ['news','apps','voice','rankings','status']:
        try:data[key]=json.loads((DATA/(key+'.json')).read_text())
        except (FileNotFoundError,json.JSONDecodeError):data[key]={}
    rows=receipt(data,now)
    critical=[r['id'] for r in rows if r['status'] in ('unavailable','delayed')]
    prior={}
    try:prior=json.loads((DATA/'monitoring.json').read_text())
    except (FileNotFoundError,json.JSONDecodeError):pass
    out={'checkedAt':now.isoformat(),'cadenceMinutes':60,'datasets':rows,'criticalFailures':critical,
         'status':'attention' if critical else 'partial' if any(r['status']=='partial' for r in rows) else 'retrieved',
         'digest':{'apps':[{'id':a['id'],'name':a['name'],'group':a['group'],'status':a.get('status'),'rating':a.get('rating'),'version':a.get('version'),'retrievedAt':a.get('retrievedAt'),'recentNegativeShare':a.get('sample',{}).get('negativeShare'),'sampleSize':a.get('sample',{}).get('n'),'operationalSignal':a.get('operationalSignal')} for a in data.get('apps',{}).get('apps',[])], 'rankings':data.get('rankings',{}).get('apps',[]),'versionChanges':data.get('apps',{}).get('changes',[])[:10],'services':[{'id':s['id'],'name':s['name'],'status':s.get('status'),'retrievedAt':s.get('retrievedAt'),'indicator':s.get('indicator'),'productionActive':sum(i.get('environment')=='production' for i in s.get('active',[]))} for s in data.get('status',{}).get('services',[])]},
         'claudeAutomatic':False,'claudeMode':'Manual workflow opt-in only; routine collection and star/keyword sentiment require no AI tokens.',
         'method':'Successful retrieval and timestamp checks, not validation of source claims or transactional uptime. Exact download counts are unavailable; rankings are bounded public chart positions. Unknown app-specific operational status remains unavailable.',
         'runs':[{'at':now.isoformat(),'status':'attention' if critical else 'complete','criticalFailures':critical},*prior.get('runs',[])][:72]}
    (DATA/'monitoring.json').write_text(json.dumps(out,ensure_ascii=False,indent=1)+'\n')
    print(json.dumps({'collector':'monitoring','at':out['checkedAt'],'status':out['status'],'criticalFailures':critical}))
    return out

if __name__=='__main__':main()
