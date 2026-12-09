import {safeUrl,relatedSignals,evidenceFor,validRelationships} from './ecosystem-model.js?v=51ac1440a808';

export const linkedInProfile = value => {
  try {const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&/(^|\.)linkedin\.com$/.test(u.hostname)&&/^\/in\/[a-z0-9_%.-]+(?:\/[a-z]{2})?\/?$/i.test(u.pathname)?u.origin+u.pathname:'';} catch{return '';}
};
export function leadershipRows(data,q=new URLSearchParams()) {
  const terms=(q.get('q')||'').toLowerCase().split(/\s+/).filter(Boolean);
  return (data?.companies||[]).flatMap(company=>(company.people||[]).map(person=>({company,person}))).filter(({company:c,person:p})=>{
    const hay=[c.name,c.country,c.legalName,p.name,p.role,p.function,p.scope,p.summary,...(p.experience||[]).map(e=>Object.values(e).join(' '))].join(' ').toLowerCase();
    return terms.every(t=>hay.includes(t))&&(!q.get('country')||q.get('country')==='all'||c.country===q.get('country'))&&(!q.get('company')||q.get('company')==='all'||c.id===q.get('company'))&&(!q.get('function')||q.get('function')==='all'||p.function===q.get('function'))&&(!q.get('linkedin')||q.get('linkedin')==='all'||(q.get('linkedin')==='matched'?!!linkedInProfile(p.linkedin):!linkedInProfile(p.linkedin)));
  }).sort((a,b)=>a.company.name.localeCompare(b.company.name)||a.person.name.localeCompare(b.person.name));
}
export function profileCoverage(data,c,signals=[]) {
  const people=c.people||[],sources=evidenceFor(data,c),news=relatedSignals(signals,c);
  return [
    {key:'products',label:'Products',state:c.capabilities?.length&&sources.length?'Source reviewed':'Research required'},
    {key:'people',label:'Leadership',state:people.length?people.length+' public role'+(people.length===1?'':'s'):'Names not verified'},
    {key:'people',label:'LinkedIn',state:people.some(p=>linkedInProfile(p.linkedin))?people.filter(p=>linkedInProfile(p.linkedin)).length+' matched profile'+(people.filter(p=>linkedInProfile(p.linkedin)).length===1?'':'s'):'Profiles not matched'},
    {key:'developments',label:'Developments',state:news.length?news.length+' collected leads':'No matching collected lead'},
    {key:'evidence',label:'Evidence',state:sources.length?'Dated sources':'Research required'},
  ];
}
export function signalAngle(signal) {
  const t=String(signal.title||'').toLowerCase();
  if(/\b(licen[cs]|regulat|law|compliance|sanction|otoritas|aturan|peraturan|izin)\w*/i.test(t))return {label:'Regulatory / permission lead',question:'Ask Legal which activity, entity and effective date are affected before changing the programme scope.'};
  if(/\b(outage|incident|breach|hack|exploit|fraud|gangguan|penipuan)\w*/i.test(t))return {label:'Resilience / customer-risk lead',question:'Check the original incident notice, affected environment and resolution; confirm any actual dependency before escalating.'};
  if(/\b(tokeniz|tokenis|stablecoin|blockchain|digital.asset|onchain|on-chain|xsgd|xusd)\w*/i.test(t))return {label:'Digital-asset infrastructure lead',question:'Verify pilot versus production, legal rights, eligible markets and the fiat settlement path before treating this as an available capability.'};
  if(/\b(partner|collaborat|integrat|mou|acquir|merger|kemitraan|kerja sama|kolaborasi)\w*/i.test(t))return {label:'Partner / distribution lead',question:'Identify the exact entities, incumbent role and uncovered customer need before proposing a Fazz partnership.'};
  if(/\b(funding|fundrais|raises?|raised|series [a-f]|capital raise|invests?|investment|pendanaan|suntikan)\b/i.test(t))return {label:'Commercial / funding lead',question:'Verify the financing parties, commitment stage and intended use of funds before using the announcement in a commercial comparison.'};
  if(/\b(launch|introduc|product|new service|luncur|fitur|rilis)\w*/i.test(t))return {label:'Product / workflow lead',question:'Compare the actual customer journey, integrations, operating responsibilities and restrictions with the relevant Fazz product.'};
  return {label:'Institutional update to review',question:'Open the original source, confirm what changed and decide whether it affects a product, control, partner or delivery milestone.'};
}
export function prioritySignals(signals,{company=null,group=null,limit=3,now=Date.now(),days=30}={}) {
  const scoped=company?relatedSignals(signals,company):(signals||[]);
  const recent=scoped.filter(s=>!s.noise&&safeUrl(s.sourceUrl)&&(!group||group==='all'||s.group===group)&&! /\b(price prediction|price today|technical analysis|trading signal|harga hari ini|giveaway|welcome rewards?|cashback|trading competition|zero fees?|fee discount|airdrop|save \d+.*usdt|first p2p buy|football sponsor|stock pulse|stock picks?|target price|share price forecast)\b/i.test(s.title||'')).filter(s=>{const age=(now-Date.parse(s.date))/86400000;return Number.isFinite(age)&&age>=-1&&age<=days;});
  const ranked=recent.filter(s=>signalAngle(s).label!=='Institutional update to review').map(s=>({s,score:(s.tierKey==='official'?8:0)+(signalAngle(s).label==='Institutional update to review'?0:4)+(company?4:0)-Math.max(0,(now-Date.parse(s.date))/86400000)/3})).sort((a,b)=>b.score-a.score||(b.s.date||'').localeCompare(a.s.date||''));
  const urls=new Set(),titles=new Set(),companies=new Set(),out=[];
  for(const {s}of ranked){const title=String(s.title||'').toLowerCase().replace(/\s+-\s+[^-]+$/,'').replace(/[^a-z0-9]+/g,' ').trim();const key=new URL(s.sourceUrl).origin+new URL(s.sourceUrl).pathname;
    if(urls.has(key)||titles.has(title)||(!company&&companies.has(s.entityClean)))continue;
    urls.add(key);titles.add(title);companies.add(s.entityClean);out.push({...s,angle:signalAngle(s)});if(out.length===limit)break;
  }return out;
}
export function sectionBrief(data,c,tab,{signals=[],apps=[],service=null,appCount=apps.length,hasStatus=!!service}={}) {
  const sources=evidenceFor(data,c),source=sources[0],edges=validRelationships(data).filter(e=>e.from===c.id||e.to===c.id),people=c.people||[],latest=prioritySignals(signals,{company:c,limit:1})[0];
  const line=(text,url=source?.url,label='Source')=>({text,url:safeUrl(url),label});
  const angle=c.opportunity?.rationale||'Which documented capability could address a specific Fazz customer or operating need?',next=c.opportunity?.next||'Establish the customer need and exact contracting entity.';
  const curated=c.researchReadouts?.[tab];
  if(curated){const refs=(curated.sourceIds||[]).map(id=>data.sources.find(s=>s.id===id)).filter(Boolean);return {title:curated.title||'Section readout',lines:[line(curated.summary,refs[0]?.url),line(curated.implication,refs[1]?.url||refs[0]?.url)],next:curated.next||next};}
  if(tab==='products'){
    const names=(c.products||[]).map(p=>p.name),catalogue=names.length?names:c.capabilities||[];
    return {title:'Product readout',lines:[line(c.name+': '+(catalogue.length?catalogue.slice(0,4).join('; ')+'.':'the current product catalogue requires verification.')),line(c.scopeNote||((c.stockProducts||[]).length?'Compare the documented stock products separately: their ownership rights, leverage and redemption arrangements differ.':c.category==='Banks'?'The integration question is which account, payment or treasury workflow is available to the proposed local contracting entity.':'Start the comparison with the actual funding, settlement and exception-handling flow.'))],next};
  }
  if(tab==='relationships'){
    const counterparties=edges.map(e=>[...data.companies,...data.assets].find(n=>n.id===(e.from===c.id?e.to:e.from))).filter(Boolean),names=[...new Set(counterparties.map(n=>n.name))];
    const plans=edges.filter(e=>/pilot|poc|conditional|mou|plan/i.test(e.status||'')).length,historical=edges.filter(e=>/historical|unverified|reconfirm/i.test(e.status||'')).length;
    return {title:'Relationship readout',lines:[line(edges.length?c.name+' has '+edges.length+' reviewed links, including '+names.slice(0,3).join(', ')+(names.length>3?' and '+(names.length-3)+' other record'+(names.length===4?'':'s')+'.':'.'):'No reviewed counterparty link is recorded for '+c.name+'.',edges[0]&&evidenceFor(data,edges[0])[0]?.url||source?.url),line(plans||historical?[plans?plans+' plan / pilot or conditional link'+(plans===1?'':'s'):'',historical?historical+' historical / scope-to-reconfirm link'+(historical===1?'':'s'):''].filter(Boolean).join('; ')+'. Inspect the numbered evidence before treating a link as a current service.':edges.length?'Use the numbered key to distinguish the provider, distributor, issuer and product roles.':'Use the official product baseline for context; an empty map indicates a research gap.')],next:edges.length?'Select the relevant relationship to inspect the exact entities, lifecycle and original source.':'Research the provider, issuer or distribution arrangement for a specific use case.'};
  }
  if(tab==='developments'){
    const reviewed=(c.researchUpdates||[]).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0],rs=reviewed&&(data.sources||[]).find(s=>s.id===reviewed.sourceIds?.[0]);
    return {title:'Development readout',lines:reviewed?[line(reviewed.summary,rs?.url),line(reviewed.implication,rs?.url)]:latest?[line(latest.title,latest.sourceUrl),line(latest.angle.question,latest.sourceUrl)]:[line('No qualifying development from the last 30 days is present in the collected snapshot for '+c.name+'.'),line('The source-reviewed product baseline remains available below; feed silence does not establish inactivity.')],next:reviewed?.next||next};
  }
  if(tab==='people'){
    const role=people.find(p=>/commercial|transaction banking|digital assets|technology/i.test(p.function))||people[0];
    return {title:'Stakeholder readout',lines:[line(people.length?people.length+' public role'+(people.length===1?' is':'s are')+' recorded for '+c.name+'. '+(role?role.name+' is listed as '+role.role+'.':''):'Named leadership for '+c.name+' requires verification.',role?.sourceUrl||source?.url),line(role?.scope&&role.scope!==c.name?'Role scope: '+role.scope+'.':'The role cards provide the original appointment source, professional profile and documented career background.')],next:'Confirm the local business owner and approval route for the specific proposal.'};
  }
  if(tab==='operations'){
    const a=apps[0],rating=a&&Number.isFinite(a.rating)?a.rating.toFixed(2)+'/5':null;
    return {title:'Customer and service readout',lines:[line(a?a.name+(rating?' has an observed Google Play rating of '+rating:': a public app observation is linked below')+'. Review the country and collection date with the sample.':appCount?appCount+' tracked app observations are mapped to '+c.name+'.':'No app-store observation is mapped to '+c.name+' in this monitoring cohort.',a?.url||source?.url),line(hasStatus?'The linked provider-status record shows the collected operating status; inspect the incident, environment and timestamp before escalating.':'The public status-feed catalogue has no dedicated entry for this entity; its incident-response channel remains a research question.',service?.url||source?.url)],next:'Use the measured review themes or confirmed incident to define a specific operating-control question.'};
  }
  if(tab==='opportunities')return {title:'Discovery question',lines:[line(angle),line('Proposed next step: '+next)],next};
  if(tab==='evidence')return {title:'Evidence readout',lines:[line(sources.length+' company evidence record'+(sources.length===1?' is':'s are')+' linked to '+c.name+'.'),line('Review product claims against their original documents; role evidence and automated link checks carry their own dates.')],next:'Resolve the source and jurisdiction gaps that affect the intended decision.'};
  return {title:'Account readout',lines:[line(c.description||'Company baseline research is unavailable.'),line(angle)],next};
}
