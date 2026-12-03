// Programme-derived views. No internal Fazz results or approvals are inferred.
export function addDays(date, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Use a valid calendar date');
  const d = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10) !== date) throw Error('Use a valid calendar date');
  d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10);
}
export const DISCLAIMER = 'Candidate programme, not Fazz internal operating data. Targets, partners, owner roles, economics and timing require validation and approval. Recorded task completion is not evidence of regulatory or launch approval.';
export function formatWib(value) {
  const date=value==null || value===''?new Date(NaN):new Date(value); if(!Number.isFinite(date.getTime()))return 'Unavailable';
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const part=k=>parts.find(x=>x.type===k)?.value;
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} WIB`;
}
export function formatPlanDate(value) {return new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T00:00:00Z'));}
export function proposedDecisionOwner(d) {return d.owner && !/unassigned/i.test(d.owner)?d.owner:({D30:'Programme lead',D90:'CFO / Head of Risk',M6:'Programme lead / Head of Risk',E27:'CFO / Programme lead'})[d.id] || 'Programme lead';}
export function isRecentCriticalReview(t,today=new Date().toISOString().slice(0,10)) {
  const date=String(t.date || '').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today||date<addDays(today,-30))return false;
  const missing=/(?:saldo|uang|dana\b|balance|money|funds?).{0,80}(?:hilang|terpotong|berkurang|belum kembali|tidak kembali|missing|stolen|disappear)|(?:hilang|kehilangan|missing|stolen).{0,50}(?:saldo|uang|dana\b|balance|money|funds?)|(?:transfer|top.?up|setor|deposit|refund|pembayaran).{0,70}(?:belum masuk|tidak masuk|gak masuk|ga masuk|never arrived|not received|not credited)/i;
  return t.type==='Fraud report' || missing.test(t.text || '');
}
export function isUrgentReview(t,today) {return t.priority==='P1'&&!/Closed|Resolved|Duplicate/i.test(t.status || '')&&isRecentCriticalReview(t,today);}
export function programmeProgress(tasks,start,today=new Date().toISOString().slice(0,10)) {
 const done=tasks.filter(t=>t.status==='Done').length;
 return start>today&&!done?`Plan starts Day 0 = ${formatPlanDate(start)}; ${tasks.length} ${tasks.length===1?'task':'tasks'} scheduled`:`${done}/${tasks.length} recorded tasks complete`;
}
export function programmePortfolio(strategy, api, meta = {}) {
  const items = api.items(), start = api.startDate();
  const initiatives = (strategy?.pilots || []).map(p => {
    const i = items.find(x => x.id === p.id); if (!i) return null;
    const ts = api.tasksOf(i), progress = api.prog_(i);
    const gates = ts.filter(t => t.gate && t.status !== 'Done').sort((a,b) => api.dueOf(a).localeCompare(api.dueOf(b)));
    return {id:'programme-' + i.id.toLowerCase(), fromIdea:i.id, code:i.id, name:i.title, track:/\bAI\b|automation/i.test(i.theme)?'ai':'rails', stage:'Proposed', rag:'grey', owner:i.owner || 'Unassigned', sponsor:'Unassigned', objective:i.proposal, why:i.problem,
      progress:progress.pct, candidate:true, keywords:(i.signals || '').split('|').filter(x => /^[\w -]+$/.test(x)), updates:[],
      nextGate:{name:gates[0]?.task || 'Validate charter and baseline', date:gates[0] ? api.dueOf(gates[0]) : api.dayDate(30), criteria:[gates[0] ? (gates[0].acceptance || 'Evidence-backed completion of: '+gates[0].task) : i.next].filter(Boolean)},
      milestones:ts.map(t => ({name:t.task,start:api.dayDate(({'Days 1–30':0,'Days 31–60':30,'Days 61–90':60,'Months 4–6':90,'Months 7–12':182,'Prepare (2027 H2)':182,'Launch year':365})[t.phase] || 0), end:api.dueOf(t), status:t.status === 'Done'?'done':t.status === 'Blocked'?'at-risk':'planned'})), regs:[], dependencies:[]};
  }).filter(Boolean);
  const riskMap = new Map();
  for (const i of items) for (const r of i.playbook?.risks || []) {
    const id=r.ref || i.id + ':' + r.title;
    if (!riskMap.has(id)) riskMap.set(id, {id,type:'Risk',title:r.title,likelihood:({Low:1,Medium:3,High:5})[r.likelihood] || 3,impact:({Low:1,Medium:3,High:5})[r.impact] || 3, owner:r.owner,mitigation:r.mitigation,trigger:r.warning,status:api.riskStatus(r),initiative:initiatives.find(p=>p.fromIdea===i.id)?.id || '', candidate:true,sourceIdea:i.id,detail:r.detail || ''});
  }
  const decisionsNeeded = (strategy?.programme?.decisions || []).filter(d => !/Approved|Closed|Passed/.test(api.prog().decisions?.[d.id]?.status || '')).map(d => ({...d,ask:d.detail,due:api.dayDate(({D30:30,D90:90,M6:182,E27:365})[d.id] || 90),owner:proposedDecisionOwner(d),ownerProposed:true,level:'Proposed steering',impact:'Candidate gate requires an accountable decision owner.',candidate:true}));
  const baseline = initiatives.find(i=>i.fromIdea==='B0');
  const edges = baseline ? initiatives.filter(i=>i!==baseline).map(i=>({from:baseline.id,to:i.id,status:'at-risk',label:'Baseline validation required',owner:baseline.owner,neededBy:i.nextGate.date})) : [];
  return {meta:{...meta,asOf:new Date().toISOString().slice(0,10),scenario:'Candidate programme',deckUrl:'documents/strategy-deck.pdf',onePagerUrl:'documents/one-page-summary.pdf',disclaimer:DISCLAIMER},initiatives,stages:['Proposed','Discovery','Build','Pilot','Scale'],tracks:{rails:{name:'Digital-asset rails',short:'Rails'},ai:{name:'Practical AI',short:'AI'}},raid:[...riskMap.values()],decisionsNeeded,crossDeps:{enablers:baseline?[baseline.id]:[],delivery:initiatives.filter(i=>i!==baseline).map(i=>i.id),external:[],edges},regImpacts:[],regStages:[],aiPipeline:[],aiCase:null};
}

export function reportingCalendar(start, decisions = [], today = new Date().toISOString().slice(0,10)) {
  const events=[]; const day=new Date(today+'T00:00:00Z');
  let monday=addDays(today,(8-day.getUTCDay())%7);
  for(let k=0;k<4;k++) events.push({id:'weekly-'+k,date:addDays(monday,k*7),title:'Weekly programme status',owner:'PMO',report:'weekly'});
  for(let k=0;k<3;k++){const date=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+k+1,1)).toISOString().slice(0,10);events.push({id:'monthly-'+k,date,title:'Monthly CEO / steering review',owner:'PMO + executive sponsor',report:'steering'});}
  for(const d of decisions) events.push({id:d.id,date:addDays(start,({D30:30,D90:90,M6:182,E27:365})[d.id] || 90),title:d.title,owner:proposedDecisionOwner(d)+' (proposed)',report:d.id==='D90'?'ic':'risk'});
  return events.sort((a,b)=>a.date.localeCompare(b.date));
}

export function programmeAlerts(api, tickets, decisions, today = new Date().toISOString().slice(0,10)) {
  const out=[];const seen=new Set();
  for(const i of api.items()){
    for(const [k,t] of api.tasksOf(i).entries()) if(t.status==='Blocked' || (t.status!=='Done' && api.dueOf(t)<today)) out.push({id:`task:${i.id}:${k}`,type:t.status==='Blocked'?'Blocked task':'Overdue task',title:t.task,owner:t.owner || 'Unassigned',date:api.dueOf(t),href:'#/ideas/'+i.id+'?tab=plan'});
    for(const r of i.playbook?.risks || []) if(api.riskStatus(r)==='Triggered') {const id='risk:'+(r.ref || i.id+':'+r.title);if(!seen.has(id)){seen.add(id);out.push({id,type:'Triggered risk',title:r.title,owner:r.owner,date:'',href:'#/ideas/'+i.id+'?tab=risks'});}}
  }
  for(const t of tickets) if(isUrgentReview(t,today)) out.push({id:'ticket:'+t.tid,type:'P1 customer issue',title:t.text || t.type,owner:t.owner || 'Unassigned',date:t.date,href:'#/tickets/'+t.tid});
  for(const d of decisions) if(d.due<=addDays(today,14)) out.push({id:'decision:'+d.id,type:d.due<today?'Overdue decision':'Decision due',title:d.title,owner:d.owner || 'Unassigned',date:d.due,href:'#/strategy'});
  return out;
}
