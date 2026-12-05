// Collection health describes timestamps and retrieval, not the truth of a source.
export const EVIDENCE = [
  ['news','news','News','retrievedAt',60],
  ['monitor','public-monitor','Source checks','updatedAt',60],
  ['market','market','Market snapshots','collectedAt',60],
  ['regIndex','regulations-index','Regulation library','updatedAt',180],
  ['apps','apps','App-store metrics','collectedAt',90],
  ['voice','voice','Review analysis','collectedAt',90],
  ['issues','review-issues','Review tickets','collectedAt',90],
  ['status','status','Service status','collectedAt',60],
  ['rankings','rankings','Public app charts','collectedAt',90],
  ['monitoring','monitoring','Hourly coverage receipt','checkedAt',60],
  ['sessionBrief','session-brief','AI Notes review','reviewedAt',120],
  ['ecosystemChecks','ecosystem-checks','Ecosystem source checks','checkedAt',2880],
  ['research','research','Research links','linksCheckedAt',2880],
  ['aiBrief','ai-brief','Claude analyst note','generatedAt',Infinity],
  ['strategyQa','strategy-qa','Claude IC Q&A','generatedAt',Infinity],
];

export function collectionHealth(at, limitMinutes, now = Date.now()) {
  if (!at) return {status:'Unavailable', healthy:false, valid:false, age:null};
  const timestamp = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(at) ? Date.parse(at) : NaN;
  const day=typeof at==='string'?at.slice(0,10):'';
  const calendar=Date.parse(day+'T00:00:00Z');
  if (!Number.isFinite(timestamp) || !Number.isFinite(calendar) || new Date(calendar).toISOString().slice(0,10)!==day) return {status:'Invalid timestamp', healthy:false, valid:false, age:null};
  const age = (now - timestamp) / 60000;
  if (age < -5) return {status:'Future timestamp', healthy:false, valid:false, age};
  const healthy = age <= limitMinutes;
  return {status:healthy?'Within expected window':'Delayed', healthy, valid:true, age};
}

export function relativeTime(at, now = Date.now()) {
  const health = collectionHealth(at, Infinity, now);
  if (!health.valid) return health.status.toLowerCase();
  const minutes = Math.max(0, Math.round(health.age));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes+' min ago';
  const hours = Math.round(minutes/60);
  return hours < 48 ? hours+' h ago' : Math.round(hours/24)+' days ago';
}

export function providerObservationAvailable(service, now = Date.now()) {
  return !!service && service.status === 'retrieved' && collectionHealth(service.retrievedAt, 60, now).healthy;
}

export function providerExceptions(state) {
  const failures=[];
  const check=(row,label)=>{
    if(!row?.status || ['retrieved','ok'].includes(row.status)) return;
    failures.push({label,status:row.status,detail:row.status==='retained'
      ? 'Provider could not be reached; its previous dated snapshot is retained.'
      : 'Latest provider evidence is unavailable. '+(row.error || row.note || 'Open the original source to check.')});
  };
  for(const row of state.news?.feeds || []) check(row,row.entity || row.name || 'News provider');
  for(const [name,row] of Object.entries(state.market?.feeds || {})) check(row,'Market · '+name);
  for(const row of state.status?.services || []) check(row,'Service status · '+row.name);
  for(const row of state.regIndex?.sources || []) check(row,'Regulations · '+row.regulator);
  for(const row of state.apps?.apps || []) {check(row,'App store · '+row.name);if(row.sample?.status==='unavailable')check(row.sample,'Review sample · '+row.name);}
  for(const row of Object.values(state.voice?.apps || {}))check(row,'Review analysis · '+(row.name || 'app'));
  for(const row of state.rankings?.charts || [])check(row,'App chart · '+row.category);
  for(const row of state.research?.items || []) {
    if(!['broken','unverified'].includes(row.linkStatus)) continue;
    failures.push({label:'Research · '+row.title,status:row.linkStatus,
      detail:row.linkStatus==='broken'?'The selected link did not pass the latest check; use the report landing page.'
        :'Automated verification was blocked or inconclusive; this does not prove the report link is broken.'});
  }
  return failures;
}
