import {safeUrl,relatedSignals,evidenceFor,validRelationships} from './ecosystem-model.js?v=52af0a1d7c37';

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
  if(/\b(launch|introduc|product|new service|luncur|fitur|rilis)\w*/i.test(t))return {label:'Product / workflow lead',question:'Compare the actual customer journey, integrations, operating responsibilities and restrictions with the relevant Fazz product.'};
  return {label:'Institutional update to review',question:'Open the original source, confirm what changed and decide whether it affects a product, control, partner or delivery milestone.'};
}
export function prioritySignals(signals,{company=null,group=null,limit=3,now=Date.now(),days=30}={}) {
  const scoped=company?relatedSignals(signals,company):(signals||[]);
  const recent=scoped.filter(s=>!s.noise&&safeUrl(s.sourceUrl)&&(!group||group==='all'||s.group===group)&&! /\b(price prediction|price today|technical analysis|trading signal|harga hari ini|giveaway|welcome rewards?|cashback|trading competition|zero fees?|fee discount|airdrop|save \d+.*usdt|first p2p buy|football sponsor)\b/i.test(s.title||'')).filter(s=>{const age=(now-Date.parse(s.date))/86400000;return Number.isFinite(age)&&age>=-1&&age<=days;});
  const ranked=recent.map(s=>({s,score:(s.tierKey==='official'?8:0)+(signalAngle(s).label==='Institutional update to review'?0:4)+(company?4:0)-Math.max(0,(now-Date.parse(s.date))/86400000)/3})).sort((a,b)=>b.score-a.score||(b.s.date||'').localeCompare(a.s.date||''));
  const urls=new Set(),titles=new Set(),companies=new Set(),out=[];
  for(const {s}of ranked){const title=String(s.title||'').toLowerCase().replace(/\s+-\s+[^-]+$/,'').replace(/[^a-z0-9]+/g,' ').trim();const key=new URL(s.sourceUrl).origin+new URL(s.sourceUrl).pathname;
    if(urls.has(key)||titles.has(title)||(!company&&companies.has(s.entityClean)))continue;
    urls.add(key);titles.add(title);companies.add(s.entityClean);out.push({...s,angle:signalAngle(s)});if(out.length===limit)break;
  }return out;
}
export function sectionBrief(data,c,tab,{signals=[],appCount=0,hasStatus=false}={}) {
  const sources=evidenceFor(data,c),source=sources[0],edges=validRelationships(data).filter(e=>e.from===c.id||e.to===c.id),people=c.people||[],latest=prioritySignals(signals,{company:c,limit:1})[0];
  const line=(text,url=source?.url,label='Read the source')=>({text,url:safeUrl(url),label});
  const angle=c.opportunity?.rationale||'Establish a specific customer need and the exact contracting entity before assessing a Fazz opportunity.';
  const next=c.opportunity?.next||'Verify primary evidence, ownership and eligibility before selecting a use case.';
  if(tab==='products')return {title:'What this organisation actually offers',lines:[line((c.capabilities?.length?'The reviewed catalogue covers '+c.capabilities.slice(0,4).join(', ')+'.':'A verified product catalogue is not yet recorded.')),line('For the Fazz comparison, separate the product experience from its legal structure, local eligibility and settlement responsibilities.',c.website,'Official product / company source')],next:'Validate one end-to-end flow: onboarding → funds movement → reconciliation → exceptions → customer support.'};
  if(tab==='relationships'){const e=edges[0],s=e&&evidenceFor(data,e)[0],entities=[...data.companies,...data.assets];return {title:'What the relationships establish',lines:[line(e?(entities.find(x=>x.id===e.from)?.name||e.from)+' → '+(entities.find(x=>x.id===e.to)?.name||e.to)+': '+e.label+'. Status: '+e.status+'.':'No source-reviewed counterparty relationship is recorded for this exact entity.',s?.url||source?.url,'Inspect the relationship evidence'),line('The map shows documented links; it does not establish exclusivity, buying intent or Fazz exposure.')],next:'Identify the incumbent’s role and an uncovered requirement; reconfirm the relationship lifecycle before outreach.'};}
  if(tab==='developments')return {title:'What to learn before reading the feed',lines:latest?[line('Priority monitored lead: '+latest.title,latest.sourceUrl,'Open original development'),line(latest.angle.question,latest.sourceUrl,'Validate this signal')]:[line('No qualifying lead from the last 30 days is present in the collected snapshot for this entity.'),line('Use the documented product baseline for context; feed silence does not establish that the company is inactive.')],next:latest?'Verify the event date and original claim, then record an owner and next action if the development changes a delivery decision.':next};
  if(tab==='people')return {title:'Who to involve in the conversation',lines:[line(people.length?'Public roles recorded include '+people.slice(0,2).map(p=>p.name+' — '+p.role).join('; ')+'.':'Named leadership has not yet been verified for this entity.',people[0]?.sourceUrl||source?.url,'Verify the named role'),line(people.some(p=>linkedInProfile(p.linkedin))?'Matched LinkedIn profiles are linked below. Role relevance is an analyst assessment; delegated decision authority needs confirmation.':'Do not substitute a similar name or a group executive for the local entity’s actual business owner.')],next:'Confirm the business sponsor, product or transaction-banking owner, technology lead and Legal/Compliance decision route.'};
  if(tab==='operations')return {title:'What customer and service evidence can tell you',lines:[line(appCount?appCount+' tracked app observation'+(appCount===1?' is':'s are')+' linked to this organisation. Read the store, country, sample and observation date before comparing sentiment.':'No app-store dataset is mapped to this exact entity; a missing dataset is not a service-quality conclusion.'),line(hasStatus?'A public provider-status record is linked below; separate production incidents from maintenance and sandbox notices.':'No dedicated status feed is mapped here. Confirm the official support and incident channels before setting a monitoring SLA.')],next:'Use measured complaint themes and confirmed incidents to select an operating-control review; never infer an outage from ratings alone.'};
  if(tab==='opportunities')return {title:'A focused commercial question',lines:[line(angle),line('This is an analyst hypothesis, not confirmed appetite, pipeline or an approved Fazz initiative.')],next};
  if(tab==='evidence')return {title:'How strong is this account brief?',lines:[line(sources.length+' company source'+(sources.length===1?' is':'s are')+' recorded. Product research, leadership matching and relationship verification have separate coverage states.'),line('Publication dates, human review dates and automated link checks mean different things; a successful link check does not renew the factual review.')],next:'Open the source that supports the intended decision and resolve any changed page, dated role or jurisdiction gap.'};
  return {title:'The account in two sentences',lines:[line(c.description||'Company baseline research is unavailable.'),line(angle)],next};
}
