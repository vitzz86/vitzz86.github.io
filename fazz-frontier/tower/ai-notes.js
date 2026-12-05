import {collectionHealth} from './evidence.js?v=b6119d1c10b9';

const timestamp = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
const array = value => Array.isArray(value) ? value : [];
const textKey = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sourceKey = value => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return '';
    url.hash = '';
    for (const name of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(name)) url.searchParams.delete(name);
    url.searchParams.sort();
    return url.href.replace(/\/$/, '');
  } catch { return ''; }
};

// Prefer the newest review, retaining distinct older context behind one disclosure.
export function combineAiNotes(session, historical, sourceUrl = () => '') {
  const review = timestamp(session?.reviewedAt) ? {
    at: session.reviewedAt, headline: session.headline,
    items: array(session.items).map(item => ({...item, text: item.fact, sources: array(item.sources)})),
    actions: [], watch: [], coverage: session.coverageNote,
  } : null;
  const previous = timestamp(historical?.generatedAt) && historical?.brief ? {
    at: historical.generatedAt, headline: historical.brief.headline,
    items: array(historical.brief.bullets), actions: array(historical.brief.actions), watch: array(historical.brief.watch),
  } : null;
  const sets = [review, previous].filter(Boolean).sort((a, b) => timestamp(b.at) - timestamp(a.at));
  if (!sets.length) return null;
  const seenText = new Set(), seenSources = new Set();
  const keys = item => array(item.sources).map(s => sourceKey(typeof s === 'string' ? sourceUrl(s) : s?.url)).filter(Boolean);
  const unique = items => array(items).filter(item => {
    const key = textKey(item.text), urls = keys(item);
    if (!key || seenText.has(key) || urls.some(url => seenSources.has(url))) return false;
    seenText.add(key); urls.forEach(url => seenSources.add(url)); return true;
  });
  const current = {...sets[0], items: unique(sets[0].items)};
  const currentSources = new Set(seenSources);
  const currentActions = new Set([...current.items.map(item => item.implication), ...current.actions.map(item => item.text)].map(textKey).filter(Boolean));
  return {current, earlier: sets.slice(1).map(set => ({...set, items: unique(set.items),
    actions: set.actions.filter(item => !currentActions.has(textKey(item.text)) && !keys(item).some(key => currentSources.has(key))),
    watch: set.watch.filter(item => !currentActions.has(textKey(item.text)) && !keys(item).some(key => currentSources.has(key))),
  }))};
}

export function renderAiNotes({session, historical, esc, formatWib, srcLink, sourceUrl}) {
  const notes = combineAiNotes(session, historical, sourceUrl);
  if (!notes) return '';
  const current = notes.current, delayed = !collectionHealth(current.at, 120).healthy;
  const sources = item => array(item.sources).map(source => {
    if (typeof source === 'string') return srcLink(source);
    return sourceKey(source?.url) ? `<a class="pill out" href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.label || 'Source')} ↗</a>` : '';
  }).filter(Boolean).join(' ');
  const cleanTitle = title => String(title || '').replace(/^carry-forward:\s*/i, '').replace(/:\s*carry-forward$/i, '');
  const line = item => `<li>${item.title ? `<b>${esc(cleanTitle(item.title))}</b>${item.date ? ` <span class="tiny muted">· ${esc(formatWib(item.date).split(',')[0])}</span>` : ''}<br>` : ''}<span>${esc(item.text)}</span>${item.implication ? `<p class="small"><b>Suggested action:</b> ${esc(item.implication)}</p>` : ' '}<span class="srcs">${sources(item)}</span></li>`;
  const sections = set => `${array(set.actions).length ? `<p class="eyebrow" style="margin:14px 0 6px">Suggested actions</p><ul class="ain-l act">${array(set.actions).map(item => `<li>${item.owner ? `<b>Proposed role · ${esc(item.owner)}:</b> ` : ''}${esc(item.text)} <span class="srcs">${sources(item)}</span></li>`).join('')}</ul>` : ''}${array(set.watch).length ? `<p class="eyebrow" style="margin:14px 0 6px">Watch</p><ul class="ain-l">${array(set.watch).map(line).join('')}</ul>` : ''}`;
  const earlier = notes.earlier.filter(set => set.items.length || set.actions.length || set.watch.length);
  const coverage = String(current.coverage || '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, value => formatWib(value));
  return `<section class="ainote" aria-labelledby="ai-notes-title"><div class="ain-h"><h2 class="ain-t" id="ai-notes-title">AI Notes</h2><span class="tiny muted">Reviewed ${esc(formatWib(current.at))}</span>${delayed ? '<span class="pill amber">Review delayed</span>' : ''}</div>
    <p class="small"><b>${esc(current.headline || 'Latest developments')}</b></p><ul class="ain-l">${current.items.slice(0, 4).map(line).join('') || '<li>No material development recorded in this review.</li>'}</ul>${sections(current)}
    ${earlier.map(set => `<details class="more"><summary>Earlier context · ${esc(formatWib(set.at))}</summary><div class="more-b"><p class="tiny muted">Dated background; figures and provider conditions reflect that snapshot. Suggested roles are not assigned owners.</p><ul class="ain-l">${set.items.map(line).join('')}</ul>${sections(set)}</div></details>`).join('')}
    <details class="more"><summary>Sources &amp; coverage</summary><div class="more-b"><p class="small">${esc(coverage || 'Open the linked sources to verify the original evidence. Sources, observations and suggested actions remain distinct.')}</p><p class="tiny muted">Source reference checks do not verify factual accuracy. Notes support review and do not establish regulatory approval or an internal commitment. <a href="#/datahealth">Data health</a> · <a href="#/aiops">Review controls</a></p></div></details></section>`;
}
