import {collectionHealth} from './evidence.js?v=1c99655e73b5';

export function rankText(row) {
  if(!row || row.status==='unavailable')return 'Unavailable';
  if(row.status==='ranked' && Number.isInteger(row.rank) && row.rank>0)return '#'+row.rank+' · '+row.category;
  return 'Not in observed '+row.chartSize+' · '+row.category;
}

export function renderAppMonitor(S,esc,formatWib) {
  const apps=S.apps?.apps || [],ranks=S.rankings?.apps || [];
  const rows=apps.map(a=>{
    const rank=ranks.find(r=>r.id===a.id),sample=a.sample || {},op=a.operationalSignal || {};
    const fresh=a.status==='retrieved' && collectionHealth(a.retrievedAt,90).healthy;
    const pts=(S.apps?.hourlyHistory?.[a.id] || []).filter(p=>p.at!==a.retrievedAt),prev=pts.at(-1);
    const delta=prev && Number.isFinite(prev.rating) && Number.isFinite(a.rating) ? a.rating-prev.rating : null;
    const change=delta===null?'Baseline':(delta>=0?'+':'')+delta.toFixed(3)+' since prior observation';
    const rankFresh=rank?.observedAt && collectionHealth(rank.observedAt,90).healthy;
    const rankLabel=rankText(rank)+(rank?.status!=='unavailable' && !rankFresh?' · delayed':'');
    const sampleFresh=sample.status==='retrieved' && collectionHealth(sample.retrievedAt,90).healthy;
    return `<tr><td><a href="#/apps/${esc(a.id)}"><b>${esc(a.name)}</b></a><div class="tiny muted">${esc(a.group)} · ${fresh?'Collected':'Retained / unavailable'} ${esc(formatWib(a.retrievedAt))}</div></td><td class="num">${Number.isFinite(a.rating)?a.rating.toFixed(2)+'★':'Unavailable'}<div class="tiny muted">${esc(change)}</div></td><td>${sampleFresh && sample.n?Math.round(sample.negativeShare*100)+'% 1–2★':'Unavailable'}<div class="tiny muted">${sampleFresh?sample.n+' newest reviews':'Prior evidence is not current sentiment'}</div></td><td>${esc(a.version || 'Unavailable')}<div class="tiny muted">Store updated ${esc(a.updatedAt || 'unavailable')}</div></td><td>${esc(rankLabel)}<div class="tiny muted">ID · Top free category chart</div></td><td>${op.observedAt && sampleFresh?(op.reliabilityReports || 0)+' reliability reports / '+(op.recentSampleSize || 0)+' reviews dated in last 7 days':'Review signal unavailable'}<div class="tiny muted">Official app uptime unavailable</div></td></tr>`;
  }).join('');
  const changes=(S.apps?.changes || []).slice(0,8);
  return `<section class="card"><h2>Hourly app watch</h2><p class="small">Ratings, recent review signals, versions and public chart positions across ${apps.length} apps. Last storefront check: ${esc(formatWib(S.apps?.collectedAt))}. Charts checked: ${esc(formatWib(S.rankings?.collectedAt))}.</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>App and collection</th><th>Google Play rating</th><th>Recent negative reviews</th><th>Store version</th><th>Public chart position</th><th>Operational evidence</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Awaiting public collection.</td></tr>'}</tbody></table></div><p class="tiny muted">Chart positions are not exact download counts. “Not in observed chart” does not establish a rank beyond that chart. Review sentiment uses stars and keyword rules, not an AI model or a representative survey. Reliability complaints are unverified customer reports; they do not establish an outage. <a href="#/status">Official competitor and infrastructure status feeds</a> are monitored separately.</p><h3>Version changes observed</h3>${changes.length?'<ul class="small">'+changes.map(c=>`<li><a href="#/apps/${esc(c.appId)}">${esc(c.name)}</a> · ${esc(c.from)} to ${esc(c.to)} · first observed ${esc(formatWib(c.observedAt))}</li>`).join('')+'</ul>':'<p class="small muted">No version change observed since the recorded baseline. This is not proof that no staged release exists.</p>'}</section>`;
}

export function renderSessionBrief(d,esc,formatWib) {
  if(!d?.reviewedAt)return '';
  const delayed=!collectionHealth(d.reviewedAt,120).healthy;
  return `<section class="card"><p class="eyebrow">ChatGPT session research · ${delayed?'previous review':'latest review'}</p><h2>${esc(d.headline || 'What needs attention')}</h2><p class="tiny muted">Reviewed ${esc(formatWib(d.reviewedAt))} · analyst interpretation for review · no Claude API</p>${(d.items || []).slice(0,4).map(i=>`<p class="small"><b>${esc(i.title)}</b> ${esc(i.fact)}<br><span class="muted">PMO implication:</span> ${esc(i.implication)} ${(i.sources || []).filter(s=>/^https:\/\//.test(s.url)).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label || 'Source')}</a>`).join(' · ')}</p>`).join('') || '<p class="small muted">No material development recorded in this review.</p>'}<p class="tiny muted">${esc(d.coverageNote || 'Source dates, evidence gaps and proposals remain distinct from confirmed outcomes.')}</p></section>`;
}
