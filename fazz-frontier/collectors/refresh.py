"""Public evidence only. Runs on a standard free GitHub-hosted runner; Claude research uses the configured CI secret; public collectors use direct providers."""
import concurrent.futures,datetime as dt,hashlib,json,os,re,runpy,urllib.request,importlib.util,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'data';NOW=dt.datetime.now(dt.timezone.utc).isoformat()
def load(name,default):
 try:return json.loads((DATA/(name+'.json')).read_text())
 except FileNotFoundError:return default
def new_hour(stamp):
 try:
  at=dt.datetime.fromisoformat(stamp.replace('Z','+00:00'))
  return not at.tzinfo or at.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H')!=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H')
 except (AttributeError,ValueError,TypeError):return True
prior=load('public-monitor',{'news':{'items':[],'updates':[],'runs':[]},'regulations':{'checks':[],'updates':[]}})
known={r['sourceUrl'] for r in load('news',{'items':[]})['items']}
# Rebuild the news watchlist when the curated ecosystem registry changed (new organisations, aliases, leadership feeds), or weekly.
try:
 _rh=hashlib.sha256(json.dumps(json.loads((ROOT/'tower/data/ecosystem.json').read_text())['companies'],sort_keys=True).encode()).hexdigest()[:16]
 if (ROOT/'collectors/build_sources.py').exists() and (load('news-sources',{}).get('registryHash')!=_rh or (lambda t:(dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(t.replace('Z','+00:00'))).total_seconds() if t else 999999)(load('news-sources',{}).get('updatedAt',''))>=604800):runpy.run_path(str(ROOT/'collectors/build_sources.py'))['main']()
except Exception as err:print('Watchlist rebuild unavailable; prior sources retained:',type(err).__name__)
for collector in ['market','news']:
 try:
  mod=runpy.run_path(str(ROOT/'collectors'/(collector+'.py')));mod['main']()
 except Exception as err:print('Collector',collector,'failed; keeping prior dated data and continuing other collectors:',type(err).__name__)
# Public storefronts are checked hourly; Google controls when metrics change.
review_data=load('reviews',{'apps':[]});stamps=[r.get('retrievedAt','') for r in review_data['apps']]
try:review_age=max((dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(t.replace('Z','+00:00'))).total_seconds() for t in stamps)
except Exception:review_age=999999
if not stamps or any(new_hour(t) for t in stamps):
 try:
  if not importlib.util.find_spec('google_play_scraper'):subprocess.run([sys.executable,'-m','pip','install','--disable-pip-version-check','--quiet','google-play-scraper==1.2.7'],check=True)
  runpy.run_path(str(ROOT/'collectors/reviews.py'))['main']()
 except Exception as err:print('Public review refresh unavailable; prior dated sample retained:',type(err).__name__)
# Frontier Control Tower collectors. Each is isolated: one failure never blocks the others.
def age_seconds(name,key):
 try:return (dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(load(name,{}).get(key,'').replace('Z','+00:00'))).total_seconds()
 except Exception:return 999999
def ensure(module,spec):
 if not importlib.util.find_spec(module):subprocess.run([sys.executable,'-m','pip','install','--disable-pip-version-check','--quiet',spec],check=True)
def run_collector(name,needs_play=False,needs=()):
 try:
  if needs_play:ensure('google_play_scraper','google-play-scraper==1.2.7')
  for module,spec in needs:ensure(module,spec)
  runpy.run_path(str(ROOT/'collectors'/(name+'.py')))['main']()
 except Exception as err:print('Collector',name,'unavailable; prior dated data retained:',type(err).__name__)
run_collector('status')                                   # every run (~15 min, subject to scheduler delays)
if age_seconds('regulations-index','updatedAt')>=3300:run_collector('regs',needs=[('pypdf','pypdf==6.17.0')]+([('anthropic','anthropic')] if os.environ.get('ANTHROPIC_API_KEY') else []))  # hourly; AI summaries only with a key
if new_hour(load('apps',{}).get('collectedAt')):run_collector('apps',needs_play=True)
if new_hour(load('rankings',{}).get('collectedAt')):
 try:subprocess.run(['node',str(ROOT/'collectors/rankings.mjs')],check=True,timeout=180)
 except Exception as err:print('Rankings collector failed; prior dated chart retained:',type(err).__name__)
if new_hour(load('voice',{}).get('collectedAt')):run_collector('voice',needs_play=True)
if age_seconds('research','linksCheckedAt')>=86400:run_collector('research_check')         # daily link check
if (ROOT/'collectors/ecosystem.py').exists() and age_seconds('ecosystem-checks','checkedAt')>=86400:run_collector('ecosystem')
# Daily AI analyst note (needs the ANTHROPIC_API_KEY secret). Also runs once in Actions after a local run, to prove the secret works in production.
if os.environ.get('FRONTIER_ENABLE_AI')=='true' and os.environ.get('ANTHROPIC_API_KEY') and (age_seconds('ai-brief','generatedAt')>=72000 or (load('ai-brief',{}).get('lastRun') or {}).get('runner')!='github-actions'):run_collector('ai_brief',needs=[('anthropic','anthropic')])
# Strategy IC Q&A (needs the ANTHROPIC_API_KEY secret): re-drafted when the strategy changes, or weekly.
try:
 _sh=hashlib.sha256(json.dumps(json.loads((ROOT/'tower/data/strategy.json').read_text())['ideas'],sort_keys=True).encode()).hexdigest()[:16]
except Exception:_sh=None
if os.environ.get('FRONTIER_ENABLE_AI')=='true' and os.environ.get('ANTHROPIC_API_KEY') and _sh and (load('strategy-qa',{}).get('contentHash')!=_sh or age_seconds('strategy-qa','generatedAt')>=604800 or (load('strategy-qa',{}).get('lastRun') or {}).get('runner')!='github-actions'):run_collector('strategy_qa',needs=[('anthropic','anthropic')])
news=load('news',{'items':[],'feeds':[]});baseline=not prior['news']['runs'];new=[r for r in news['items'] if r['sourceUrl'] not in known]
updates=prior['news']['updates'][:]
if not baseline:
 for row in new:
  uid='news-change-'+hashlib.sha256(row['sourceUrl'].encode()).hexdigest()[:22]
  if not any(x['id']==uid for x in updates):updates.insert(0,{'id':uid,'item_id':row['id'],'detected_at':NOW,'item':row})
run={'id':'github-'+NOW,'checked_at':NOW,'detail':{'collector':'GitHub Actions · direct free public sources','baseline':baseline,'newHeadlines':0 if baseline else len(new),'headlines':len(news['items']),'feedsRetrieved':sum(f['status']=='retrieved' for f in news['feeds']),'feedsTotal':len(news['feeds'])}}  # full feed health lives in news.json
checks={x['source_id']:x for x in prior['regulations']['checks']};changes=prior['regulations']['updates'][:]
def check(rule):
 sid=rule['id'];old=checks.get(sid,{})
 try:
  req=urllib.request.Request(rule['sourceUrl'],headers={'User-Agent':'FazzFrontier/1.0 public source monitor'})
  with urllib.request.urlopen(req,timeout=18) as response:
   body=response.read(8_000_001);pdf='pdf' in response.headers.get('content-type','')
  if len(body)>8_000_000:raise ValueError('Source exceeds bounded size')
  if not pdf:
   text=body.decode('utf-8','replace');text=re.sub(r'<(script|style|nav|header|footer)\b[^>]*>[\s\S]*?</\1>',' ',text,flags=re.I);text=re.sub(r'<[^>]+>',' ',text);text=re.sub(r'\s+',' ',text).strip()
   if len(text)<150 or re.search(r'access denied|verify.{0,20}(robot|human)|just a moment',text,re.I):raise ValueError('No valid source body')
   body=text.encode()
  digest=hashlib.sha256(body).hexdigest();status='baseline' if not old.get('content_hash') else 'unchanged' if old['content_hash']==digest else 'changed'
  return {'source_id':sid,'checked_at':NOW,'content_hash':digest,'last_success_at':NOW,'status':status,'error':None}
 except Exception as err:return {**old,'source_id':sid,'checked_at':NOW,'status':'unavailable','error':str(err)[:160]}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for row in pool.map(check,load('regulations',{'items':[]})['items']):
  old=checks.get(row['source_id'],{});checks[row['source_id']]=row
  if row['status']=='changed':changes.insert(0,{'id':'reg-'+row['source_id']+'-'+row['content_hash'][:16],'source_id':row['source_id'],'detected_at':NOW,'previous_hash':old.get('content_hash'),'new_hash':row['content_hash']})
out={'updatedAt':NOW,'news':{'items':news['items'],'updates':updates[:200],'runs':[run,*prior['news']['runs']][:30]},'regulations':{'checks':list(checks.values()),'updates':changes[:100]},'scope':'Public evidence only. Human review notes are stored in each visitor browser. A fingerprint difference is not a legal conclusion.'}
(DATA/'public-monitor.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'runAt':NOW,'newsFeeds':len(news['feeds']),'retrieved':sum(x['status']=='retrieved' for x in news['feeds']),'newHeadlines':run['detail']['newHeadlines'],'regulatoryChecks':len(checks)}))
# Import only the owner-approved public research feed; preserve prior notes on failure.
if (ROOT/'collectors/sync_cloud_notes.py').exists():run_collector('sync_cloud_notes')
# Change log: what changed since the previous run (news, regulations, apps, incidents, registry, leadership, strategy).
if (ROOT/'collectors/changes.py').exists():run_collector('changes')
# A durable receipt covers the full hourly scope, including partial provider failures.
runpy.run_path(str(ROOT/'collectors/monitoring.py'))['main']()
