// Public evidence and analyst hypotheses are separate. No inferred partnership edges.
const nameMemo = new Map();
export const normalizeName = value => {
  const key = String(value || '');
  let out = nameMemo.get(key);
  if (out === undefined) { out = key.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim(); if (nameMemo.size > 60000) nameMemo.clear(); nameMemo.set(key, out); }
  return out;
};
export const safeUrl = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
export function evidenceDate(value) {
  if(!value)return 'Date unavailable';
  if(/^\d{4}$/.test(value))return value;
  if(/^\d{4}-\d{2}$/.test(value))return new Date(value+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
  const at=new Date(value);return Number.isFinite(at.getTime())?at.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Date unavailable';
}
export function companyFor(data, value) {
  const key = normalizeName(decodeSafe(value));
  return (data?.companies || []).find(c => [c.id,c.name,...(c.aliases || [])].some(n => normalizeName(n) === key));
}
export function decodeSafe(value) { try { return decodeURIComponent(value || ''); } catch { return String(value || ''); } }
export function evidenceFor(data, record) { return (record?.sourceIds || []).map(id => data.sources.find(s => s.id === id)).filter(Boolean); }
export function validRelationships(data) {
  const ids = new Set([...(data?.companies || []),...(data?.assets || [])].map(c=>c.id));
  return (data?.relationships || []).filter(e => ids.has(e.from) && ids.has(e.to) && e.from !== e.to && evidenceFor(data,e).some(s=>safeUrl(s.url)));
}
export function filteredCompanies(data, q, followed = [], signals = []) {
  const terms = (q.get('q') || '').toLowerCase().split(/\s+/).filter(Boolean);
  return (data?.companies || []).filter(c => {
    const hay = [c.name,c.description,c.category,c.country,...(c.markets || []),...(c.aliases || []),...(c.capabilities || [])].join(' ').toLowerCase();
    return terms.every(t=>hay.includes(t)) && (!q.get('category') || q.get('category') === c.category)
      && (!q.get('country') || c.country===q.get('country'))
      && (!q.get('review') || (q.get('review') === 'reviewed' ? !!c.sourceIds?.length : !c.sourceIds?.length))
      && (!q.get('solution') || c.opportunity?.solution === q.get('solution'))
      && (!q.get('activity') || (q.get('activity')==='documented' ? hasDigitalAssetActivity(c) : c.activityCategory===q.get('activity') || (c.secondaryActivities || []).includes(q.get('activity'))))
      && (!q.get('level') || c.entityLevel===q.get('level'))
      && (!q.get('following') || followed.includes(c.name));
  }).sort((a,b)=>{
    const sort=q.get('sort');
    if(sort==='name')return a.name.localeCompare(b.name);
    if(sort==='crypto')return Number(hasDigitalAssetActivity(b))-Number(hasDigitalAssetActivity(a))||a.name.localeCompare(b.name);
    if(sort==='news')return (relatedSignals(signals,b)[0]?.date || '').localeCompare(relatedSignals(signals,a)[0]?.date || '')||a.name.localeCompare(b.name);
    return Number(!!b.sourceIds?.length)-Number(!!a.sourceIds?.length)||a.name.localeCompare(b.name);
  });
}
export function hasDigitalAssetActivity(company) {
  return !!company?.sourceIds?.length && company.cryptoEvidenceConfirmed!==false && !!company.activityCategory && !['Not reviewed','Adjacent payments only','Historical activity','Blockchain research'].includes(company.activityCategory);
}
export function familyMembers(data, company) {
  return company?.familyId ? data.companies.filter(c=>c.familyId===company.familyId) : [];
}
export function relationshipStyle(edge,data) {
  const text=[edge.label,edge.type,edge.note].join(' '),status=edge.status || '';
  const target=(data?.assets || []).some(a=>a.id===edge.from||a.id===edge.to);
  const domain=edge.domain || (/group.affiliation|founder|backer|family affiliation/i.test(text)?'Corporate affiliation':target||/xstocks|tokenised sukuk|tokeni[sz]ed securit/i.test(text)?'Tokenised assets':/tokenised.deposit|tokenized.deposit/i.test(text)?'Tokenised deposits':/stablecoin|\bPHX\b/i.test(text)?'Stablecoins':/layer.2|ethereum|network|incubat|blockchain/i.test(text)?'Blockchain infrastructure':'Fiat payments');
  const pattern=/historical|unverified|reconfirm/i.test(status)?'historical':/pilot|poc|conditional|plan|propos|research|sandbox|\bmou\b|memorandum|explorat/i.test(status)?'pilot':'documented';
  return {domain,pattern};
}
export function relationshipComponents(data) {
  const edges=validRelationships(data),remaining=new Set(edges.flatMap(e=>[e.from,e.to])),components=[];
  while(remaining.size){const ids=new Set([remaining.values().next().value]),queue=[...ids];while(queue.length){const id=queue.shift();remaining.delete(id);for(const e of edges.filter(e=>e.from===id||e.to===id)){const next=e.from===id?e.to:e.from;if(!ids.has(next)){ids.add(next);queue.push(next);}}}const related=edges.filter(e=>ids.has(e.from)&&ids.has(e.to));const pivot=[...ids].sort((a,b)=>related.filter(e=>e.from===b||e.to===b).length-related.filter(e=>e.from===a||e.to===a).length)[0];components.push({ids:[...ids],edges:related,pivot});}
  return components.sort((a,b)=>b.edges.length-a.edges.length);
}
// Index headlines by normalised entity / mention name once per headline set, so each company lookup is a few map reads.
const signalIndexes = new WeakMap();
function signalIndex(signals) {
  let idx = signalIndexes.get(signals);
  if (!idx) {
    idx = new Map();
    signals.forEach((s, order) => {
      if (s.noise) return;
      for (const n of new Set([s.entityClean || s.entity, ...(s.mentions || [])].map(normalizeName))) {
        if (!n) continue; let list = idx.get(n); if (!list) idx.set(n, list = []); list.push(order);
      }
    });
    signalIndexes.set(signals, idx);
  }
  return idx;
}
export function relatedSignals(signals, company) {
  if (!company) return [];
  signals = signals || [];
  const idx = signalIndex(signals), orders = new Set();
  for (const n of new Set([company.name,...(company.aliases || [])].map(normalizeName))) for (const o of idx.get(n) || []) orders.add(o);
  const result = [...orders].sort((a, b) => a - b).map(o => signals[o]);
  return [...new Map(result.map(s=>[s.sourceUrl || s.id,s])).values()].sort((a,b)=>(b.date || '').localeCompare(a.date || ''));
}
export function coverageCounts(data) {
  return [...new Set((data?.companies || []).map(c=>c.category))].sort().map(category=>({category,total:data.companies.filter(c=>c.category===category).length,reviewed:data.companies.filter(c=>c.category===category&&c.sourceIds?.length).length}));
}
export function graphSubset(data, focus, mode = 'focus') {
  let edges = validRelationships(data);
  if (mode !== 'all') edges = edges.filter(e=>e.from === focus || e.to === focus);
  const ids = new Set(edges.flatMap(e=>[e.from,e.to])); if(focus)ids.add(focus);
  const nodes = [...(data?.companies || []),...(data?.assets || [])].filter(c=>ids.has(c.id));
  return {nodes,edges};
}
export function opportunityDraft(data, company, fields = {}) {
  if(!company?.opportunity || !company.sourceIds?.length) throw Error('A reviewed profile is required for an opportunity assessment.');
  const owner=String(fields.owner || '').trim(),next=String(fields.next || company.opportunity.next || '').trim();
  if(!next)throw Error('Record a specific validation step.');
  return {id:'ECO-'+company.id.toUpperCase(),title:'Validate: '+company.name+' — '+company.opportunity.solution,
    theme:/AI/.test(company.opportunity.solution)?'AI & automation':/Treasury|Earn/.test(company.opportunity.solution)?'Treasury & yield':'Stablecoin rails',
    status:'Assessing',origin:'Research',created:new Date().toISOString().slice(0,10),owner,
    problem:company.opportunity.rationale,proposal:'Analyst hypothesis for validation: '+company.opportunity.rationale,
    beneficiaries:'Potential Fazz / StraitsX customers and partners; interest has not been established.',next,
    metrics:{reach:null,impact:null,confidence:null,effort:null,fit:null,regRisk:null},
    risks:[...(company.opportunity.unknowns || []),'Legal entity, jurisdiction, commercial interest and delivery feasibility require human confirmation.'],
    kpis:[],cases:[],related:[],signals:'',ecosystemId:company.id,ecosystemAssessment:{classification:'Analyst hypothesis',fit:company.opportunity.fit,solution:company.opportunity.solution,reviewedAt:data.reviewedAt},
    evidence:evidenceFor(data,company).map(s=>({kind:'web',title:s.title,url:s.url,date:s.date || '',publisher:s.publisher || '',note:s.fact})),
    log:[{at:new Date().toISOString(),by:owner || 'you (this browser)',what:'created an unscored, source-linked ecosystem assessment; no approval or customer interest implied'}]};
}
