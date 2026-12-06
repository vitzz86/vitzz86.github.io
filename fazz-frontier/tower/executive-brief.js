import {combineAiNotes} from './ai-notes.js?v=958034b2aaca';
import {prioritySignals} from './ecosystem-insights.js?v=958034b2aaca';
import {safeUrl,evidenceDate} from './ecosystem-model.js?v=958034b2aaca';
const sentence=value=>String(value||'').trim().split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
const cleanTitle=value=>String(value||'').replace(/^carry-forward(?:\s+from\s+\d{1,2}\s+[A-Za-z]+)?\s*[:—–-]\s*/i,'').replace(/:\s*carry-forward$/i,'').trim();
const institutionKey=(S,title)=>{
  const text=String(title||'').toLowerCase();
  return [...(S.ecosystem?.companies||[])].sort((a,b)=>b.name.length-a.name.length).find(c=>{
    const name=c.name.toLowerCase(),at=text.indexOf(name);
    return at>=0&&!/[a-z0-9]/.test(text[at-1]||'')&&!/[a-z0-9]/.test(text[at+name.length]||'');
  })?.id||'';
};
export function executiveRead(S,{now=Date.now(),sourceUrl=()=>''}={}) {
  const combined=combineAiNotes(S.sessionBrief,S.aiBrief,sourceUrl),review=combined?.current;
  const reviewAge=review?(now-Date.parse(review.at))/36e5:Infinity;
  const rows=[],institutions=new Set();
  if(reviewAge>=-1&&reviewAge<=36){
    for(const item of review.items||[]){const source=(item.sources||[]).map(s=>typeof s==='string'?{url:sourceUrl(s)}:s).find(s=>safeUrl(s?.url)),institution=institutionKey(S,item.title);if(!source||(institution&&institutions.has(institution)))continue;
      if(institution)institutions.add(institution);
      rows.push({title:cleanTitle(item.title||'Reviewed research signal'),finding:sentence(cleanTitle(item.text)),action:item.implication||'Confirm the source and decide whether a programme action is required.',url:safeUrl(source.url),date:item.date||review.at,classification:'Reviewed note',fullFinding:item.text,fullAction:item.implication||''});if(rows.length===3)break;
    }
  }
  const used=new Set(rows.map(x=>x.url));
  for(const lead of prioritySignals(S.signals,{now,days:7,limit:8})){if(rows.length===3)break;const institution=institutionKey(S,lead.entityClean||lead.entity);if(used.has(lead.sourceUrl)||(institution&&institutions.has(institution)))continue;used.add(lead.sourceUrl);if(institution)institutions.add(institution);rows.push({title:lead.entityClean||lead.entity||'Institutional update',finding:lead.title,action:lead.angle.question,url:safeUrl(lead.sourceUrl),date:lead.date,classification:lead.tierKey==='official'?'Institution announcement · review':'Discovery lead · verify',fullFinding:lead.title,fullAction:lead.angle.question});}
  return {rows,reviewedAt:review?.at||null,reviewDelayed:reviewAge>36,newsAt:S.news?.retrievedAt||S.news?.collectedAt||null,method:'Prioritised public evidence; no inferred Fazz exposure, approval or market availability.'};
}
export function renderExecutiveRead(S,{esc,formatWib,sourceUrl,now=Date.now()}) {
  const read=executiveRead(S,{now,sourceUrl});
  const stamp=read.reviewedAt?formatWib(read.reviewedAt):'No current reviewed-note timestamp';
  return `<section class="ei-section-brief ei-executive-read" aria-labelledby="executive-read-title"><div class="row"><p class="eyebrow">30-second scan · 3 priorities</p>${read.reviewDelayed?'<span class="pill amber">Research review delayed · leads below need verification</span>':''}</div><h2 id="executive-read-title">Know the signal. Take the next step.</h2><div class="grid g3">${read.rows.map((r,i)=>`<article class="ei-executive-item"><span class="tiny muted">${i+1}. ${esc(r.classification)} · ${esc(evidenceDate(r.date))}</span><h3><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ↗</a></h3><p>${esc(r.finding)}</p><p><b>Next:</b> ${esc(r.action)}</p><details><summary>Full context & action</summary><p>${esc(r.fullFinding)}</p><p><b>Proposed action:</b> ${esc(r.fullAction||'Confirm the source and assess whether a programme change is needed.')}</p><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Read original source</a></details></article>`).join('')||'<p>No current source-linked priority is available in this snapshot. Check Data health and the institution sources before relying on the briefing.</p>'}</div><p class="tiny muted">Reviewed notes: ${esc(stamp)}. Announcements and discovery leads are not independently confirmed adoption. <a href="#/datahealth">Freshness & coverage</a> · <a href="#/ecosystem?view=developments">All supporting developments</a></p></section>`;
}
