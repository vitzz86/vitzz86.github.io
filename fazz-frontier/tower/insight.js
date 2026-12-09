// Insight layer: ecosystem activity (who is moving), the change log (what changed and when),
// and briefing additions (since your last visit, so-what for the strategy, people moves).
import { normalizeName } from './ecosystem-model.js?v=51ac1440a808';
import { formatWib } from './programme.js?v=51ac1440a808';

const DAY = 86400000;
const LEGAL = /\b(tbk|pt|plc|ltd|limited|inc|corp|corporation|berhad|bhd|sdn|group|holdings?|co)\b\.?/gi;
const LINKEDIN = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\//i;
const DOMAINS = {
  news: ['News', 'blue'], leadership: ['Leadership lead', 'accent'], people: ['Leadership roster', 'accent'], ecosystem: ['Ecosystem registry', 'green'],
  regulation: ['Regulation', 'amber'], apps: ['App store', 'out'], status: ['Service status', 'red'], research: ['Research', 'out'],
  reviews: ['Customer reviews', 'out'], strategy: ['Strategy', 'green'], system: ['System', 'out'], release: ['Product release', 'blue'], workspace: ['Workspace edit', 'out'],
};
export const MOVE = /\b(appoint\w*|names?d?\s+(new\s+)?(ceo|chief|president|head|director|chair\w*|cfo|cto|coo)|new (ceo|chief|president|head|chair\w*|cfo|cto)|resign\w*|steps? down|stepping down|joins? as|hire[sd]?|promoted|promotes|successor|succeeds?|depart\w*|to lead|mengangkat|menunjuk|mundur|reshuffle)\b/i;
export const isLeadershipSignal = s => (s.events || []).includes('Leadership') || /· leadership$/.test(s.sourceName || '');

export function derivedAliases(company) {
  const out = new Set([company.name, ...(company.aliases || [])]);
  const base = company.name.replace(/\([^)]*\)/g, ' ').replace(LEGAL, ' ').replace(/\s+/g, ' ').trim();
  if (base.length >= 3) out.add(base);
  const paren = company.name.match(/\(([^)]+)\)/); if (paren && paren[1].length >= 3) out.add(paren[1]);
  if (company.newsQuery) out.add(company.newsQuery);
  return [...out].map(normalizeName).filter(n => n.length >= 3);
}

export function buildActivity(signals, companies, now = Date.now()) {
  const byName = new Map();
  for (const c of companies) for (const n of derivedAliases(c)) if (!byName.has(n)) byName.set(n, c);
  // People indexed by surname: a headline is only regex-tested against people whose surname appears in it.
  const bySurname = new Map();
  for (const c of companies) for (const p of c.people || []) {
    const n = normalizeName(p.name); if (!(n.split(' ').length >= 2 && n.length >= 7)) continue;
    const last = n.split(' ').slice(-1)[0];
    if (!bySurname.has(last)) bySurname.set(last, []);
    bySurname.get(last).push({ n, re: new RegExp('\\b' + n.replace(/ /g, '\\W+') + '\\b'), person: p, company: c });
  }
  const stats = new Map(companies.map(c => [c.id, { company: c, n7: 0, n30: 0, n90: 0, prev30: 0, events: {}, last: null, leadership: [] }]));
  const moves = [];
  for (const s of signals || []) {
    if (s.noise) continue;
    const t = new Date((s.date || '1970-01-01') + 'T12:00:00').getTime(), age = (now - t) / DAY;
    if (age > 120) continue;
    const hit = new Set();
    for (const n of [s.entityClean || s.entity, ...(s.mentions || [])]) { const c = byName.get(normalizeName(n)); if (c) hit.add(c.id); }
    const title = normalizeName(s.title);
    const named = age <= 60 ? [...new Set(title.split(' '))].flatMap(w => bySurname.get(w) || []).filter(p => p.re.test(title)) : [];
    named.forEach(p => hit.add(p.company.id));
    const lead = isLeadershipSignal(s);
    for (const id of hit) {
      const r = stats.get(id); if (!r) continue;
      if (age <= 7) r.n7++;
      if (age <= 30) r.n30++; else if (age <= 60) r.prev30++;
      if (age <= 90) r.n90++;
      if (age <= 30) for (const e of s.events || []) r.events[e] = (r.events[e] || 0) + 1;
      if (!r.last || (s.date || '') > (r.last.date || '')) r.last = s;
      if (lead && age <= 60) r.leadership.push(s);
    }
    if ((lead || named.length) && age <= 60 && MOVE.test(s.title || '')) moves.push({ s, people: named, companies: [...hit].map(id => stats.get(id)?.company).filter(Boolean), lead });
  }
  moves.sort((a, b) => (b.s.date || '').localeCompare(a.s.date || '') || (b.people.length - a.people.length));
  return { stats: [...stats.values()], moves };
}

export function registerInsight(C, intelApi) {
  const { V, S, esc, fmtShort, card, store } = C;
  const { hbars, section } = intelApi;
  const tag = (text, cls = 'out') => `<span class="pill ${cls}">${esc(text)}</span>`;
  const mini = c => C.ecosystem?.logo ? C.ecosystem.logo(c, 'xs') : '';
  const coLink = c => '#/company/' + encodeURIComponent(c.name);
  const when = (v, dateOnly) => { const f = formatWib(v); return f === 'Unavailable' ? esc(v || '') : esc(dateOnly ? f.replace(/,? \d{2}:\d{2}.*$/, '') : f); };
  const ext = (url, text, cls = '') => url ? `<a ${cls ? `class="${cls}"` : ''} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
  const liLink = (p, c) => LINKEDIN.test(p.linkedin || '')
    ? `<a class="li-find" href="${esc(p.linkedin)}" target="_blank" rel="noopener noreferrer" title="Matched LinkedIn profile"><span class="li-badge">in</span> ${esc(p.name)} ↗</a>`
    : `<a class="li-find" href="https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(p.name + ' ' + c.name)}" target="_blank" rel="noopener noreferrer" title="LinkedIn search results, not a verified profile"><span class="li-badge">in</span> ${esc(p.name)} · search ↗</a>`;

  let cache = { key: '', value: null };
  function activityData() {
    const companies = S.ecosystem?.companies || [];
    const key = (S.signals || []).length + ':' + (S.signals?.[0]?.id || '') + ':' + companies.length + ':' + (S.ecosystem?.reviewedAt || '');
    if (cache.key !== key) cache = { key, value: buildActivity(S.signals, companies) };
    return cache.value;
  }

  // ---------- Ecosystem › Activity ----------
  function activity(q) {
    const { stats, moves } = activityData();
    const country = q.get('country') || '', category = q.get('category') || '', sort = q.get('sort') || 'n30';
    const rows = stats.filter(r => (!country || r.company.country === country) && (!category || r.company.category === category));
    const countries = [...new Set(stats.map(r => r.company.country).filter(Boolean))].sort();
    const categories = [...new Set(stats.map(r => r.company.category).filter(Boolean))].sort();
    const active = rows.filter(r => r.n30).sort((a, b) => b[sort] - a[sort] || b.n30 - a.n30);
    const rising = rows.filter(r => r.n30 >= 4 && r.n30 >= 2 * Math.max(1, r.prev30)).sort((a, b) => b.n30 / Math.max(1, b.prev30) - a.n30 / Math.max(1, a.prev30)).slice(0, 6);
    const quiet = rows.filter(r => !r.n90).sort((a, b) => a.company.name.localeCompare(b.company.name));
    const ids = new Set(rows.map(r => r.company.id));
    const filteredMoves = moves.filter(m => !country && !category ? true : m.companies.some(c => ids.has(c.id)));
    const regChanges = (S.changes?.entries || []).filter(e => ['ecosystem', 'people'].includes(e.domain) && Date.now() - Date.parse(e.at) <= 30 * DAY);
    const sel = (name, label, options, value) => `<label class="small">${label} <select data-ins-filter="${name}"><option value="">All</option>${options.map(o => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    const topEvents = r => Object.entries(r.events).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([e, n]) => tag(e + ' ' + n)).join(' ');
    const trend = r => r.prev30 || r.n30 ? (r.n30 > r.prev30 * 1.5 && r.n30 >= 3 ? '<span class="pill green">↑ rising</span>' : r.n30 < r.prev30 * 0.5 ? '<span class="pill out">↓ quieter</span>' : '<span class="pill out">→ steady</span>') : '';
    const sortBtn = (k, l) => `<a class="btn sm ${sort === k ? 'primary' : ''}" href="#/ecosystem?${new URLSearchParams({ view: 'activity', ...(country && { country }), ...(category && { category }), sort: k })}">${l}</a>`;
    const moveRow = m => `<li class="ins-move"><div class="row" style="gap:6px;flex-wrap:wrap">${m.lead ? tag('Leadership lead', 'accent') : tag('Named executive', 'blue')}<span class="tiny muted">${esc(fmtShort(m.s.date))} · ${esc(m.s.publisher || m.s.sourceName || '')}</span>${m.companies.slice(0, 2).map(c => `<a class="tiny ins-org" href="${coLink(c)}">${mini(c)}${esc(c.name)}</a>`).join(' ')}</div><div>${ext(m.s.sourceUrl, esc(m.s.title) + ' ↗')}</div>${m.people.length ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:4px">${m.people.slice(0, 3).map(p => `${liLink(p.person, p.company)} <span class="tiny muted">${esc(p.person.role || '')}</span>`).join('')}</div>` : ''}</li>`;
    return `<section class="ei-section-brief"><p class="eyebrow">Activity · who is moving</p><h2>Coverage momentum, leadership moves and quiet organisations</h2><p>Every organisation in the registry is matched to collected headlines by name, aliases and named executives. Use this to see who is accelerating, who changed leadership and who has gone quiet — then open the profile before drawing a conclusion.</p><p class="small muted">Counts are collected headlines, not market share. Leadership items are news leads, not confirmed appointments; check the publisher article and the person's profile.</p></section>
    <div class="card ei-filters row" style="gap:12px;flex-wrap:wrap">${sel('country', 'Country', countries, country)}${sel('category', 'Sector', categories, category)}<span class="small muted">${rows.length} organisations</span></div>
    <div class="kpis k4"><div class="kpi"><div class="v">${rows.filter(r => r.n7).length}</div><div class="l">Organisations in the news this week</div></div><div class="kpi"><div class="v">${rising.length}</div><div class="l">Rising: coverage at least doubled vs the prior 30 days</div></div><div class="kpi"><div class="v">${filteredMoves.length}</div><div class="l">Leadership moves in the news, 60 days</div></div><div class="kpi"><div class="v">${quiet.length}</div><div class="l">Quiet: no matched headline in 90 days</div></div></div>
    <div class="split hub">${card('Most covered, last 30 days', hbars(active.slice(0, 15).map(r => ({ label: esc(r.company.name), value: r.n30, display: String(r.n30), note: r.n7 + ' this week', href: coLink(r.company) }))) || '<p class="muted small">No matched headlines for this filter.</p>', 'click a bar for the profile')}${card('Rising coverage', rising.length ? `<ul class="plain small">${rising.map(r => `<li><a class="ins-org" href="${coLink(r.company)}">${mini(r.company)}<b>${esc(r.company.name)}</b></a> ${r.n30} headlines vs ${r.prev30} the 30 days before ${r.last ? `<br><span class="muted">Latest: ${ext(r.last.sourceUrl, esc(r.last.title))}</span>` : ''}</li>`).join('')}</ul>` : '<p class="small muted">No organisation doubled its coverage in this filter.</p>', 'last 30 days vs the 30 before')}</div>
    ${section('Leadership moves', 'Appointment, departure and named-executive headlines in the last 60 days · LinkedIn opens in a new tab', `<div class="card"><ul class="plain ins-moves">${filteredMoves.slice(0, 25).map(moveRow).join('') || '<li class="muted small">No leadership headlines matched in the last 60 days.</li>'}</ul></div>`)}
    ${section('Momentum by organisation', `<span class="row" style="gap:6px">${sortBtn('n7', 'Sort: 7 days')}${sortBtn('n30', '30 days')}${sortBtn('n90', '90 days')}</span>`, `<div class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Organisation</th><th>7d</th><th>30d</th><th>90d</th><th>Trend</th><th>Event mix (30d)</th><th>Latest headline</th></tr></thead><tbody>${active.slice(0, 40).map(r => `<tr><td><div class="ins-org">${mini(r.company)}<span><a href="${coLink(r.company)}"><b>${esc(r.company.name)}</b></a><br><span class="tiny muted">${esc(r.company.category || '')} · ${esc(r.company.country || '')}</span></span></div></td><td>${r.n7}</td><td>${r.n30}</td><td>${r.n90}</td><td>${trend(r)}</td><td>${topEvents(r)}</td><td class="small">${r.last ? `${ext(r.last.sourceUrl, esc(r.last.title.slice(0, 110)))}<br><span class="tiny muted">${esc(fmtShort(r.last.date))}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`)}
    <div class="grid g2" style="margin-top:16px">${card('Quiet organisations · no matched headline in 90 days', quiet.length ? `<p class="small muted">Quiet can mean no news, a name the feeds miss, or a local-language gap. Search directly before concluding.</p><ul class="plain small ins-quiet">${quiet.map(r => `<li><a href="${coLink(r.company)}">${esc(r.company.name)}</a> <span class="muted">${esc(r.company.country || '')}</span> · ${ext('https://news.google.com/search?q=' + encodeURIComponent('"' + (r.company.newsQuery || r.company.name.replace(/\([^)]*\)/g, '').trim()) + '"'), 'search news ↗')}</li>`).join('')}</ul>` : '<p class="small">Every organisation in this filter has matched coverage.</p>')}${card('Registry changes, last 30 days', regChanges.length ? `<ul class="plain small">${regChanges.slice(0, 12).map(e => `<li>${tag((DOMAINS[e.domain] || [e.domain])[0], (DOMAINS[e.domain] || [0, 'out'])[1])} ${e.link ? `<a href="${esc(e.link)}" ${/^https?:/.test(e.link) ? 'target="_blank" rel="noopener"' : ''}>${esc(e.title)}</a>` : esc(e.title)} <span class="tiny muted">${esc(fmtShort(e.at))}</span></li>`).join('')}</ul><p class="small"><a href="#/changelog?tab=ecosystem">Full ecosystem history →</a></p>` : '<p class="small muted">No registry changes recorded in the last 30 days. <a href="#/changelog?tab=ecosystem">History →</a></p>')}</div>`;
  }

  // ---------- Change log ----------
  function workspaceEntries() {
    const out = [];
    const push = (rec, kind, href, label) => (rec.log || []).forEach(l => out.push({ at: l.at, domain: 'workspace', kind, title: `${l.by || 'Someone'} ${l.what}`, detail: label, link: href }));
    try { (C.work?.ideas?.() || []).forEach(i => push(i, i.playbook ? 'strategy item' : 'idea', '#/ideas/' + encodeURIComponent(i.id), `${i.id} · ${i.title || ''}`)); } catch { /* workspace not ready */ }
    try { (C.work?.tickets?.() || []).forEach(t => push(t, 'ticket', '#/tickets/' + encodeURIComponent(t.tid), `${t.tid} · ${t.appName || ''}`)); } catch { /* workspace not ready */ }
    return out.filter(e => e.at).sort((a, b) => b.at.localeCompare(a.at));
  }
  const releaseEntries = () => (S.releases?.releases || []).map(r => ({ at: r.at, domain: 'release', kind: 'release', title: r.subject, detail: r.body, sha: r.sha, areas: r.areas, files: r.files }));
  const registryEntries = () => (S.releases?.registry || []).map(r => ({ at: r.at, domain: 'ecosystem', kind: 'registry edit', title: `Registry edited: ${r.subject}`, list: r.changes, more: r.more, sha: r.sha }));

  function entryRow(e) {
    const [label, cls] = DOMAINS[e.domain] || [e.domain, 'out'];
    const link = e.link ? (/^https?:/.test(e.link) ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.title)} ↗</a>` : `<a href="${esc(e.link)}">${esc(e.title)}</a>`) : esc(e.title);
    const items = e.items?.length ? `<details class="small"><summary>${e.items.length} headlines</summary><ul class="plain">${e.items.map(i => `<li>${ext(i.url, esc(i.title))} <span class="tiny muted">${esc(i.entity || '')} · ${esc(i.date || '')}</span></li>`).join('')}</ul></details>` : '';
    const list = e.list?.length ? `<details class="small"><summary>${e.list.length + (e.more || 0)} registry changes</summary><ul class="plain">${e.list.map(x => `<li>${esc(x)}</li>`).join('')}${e.more ? `<li class="muted">+${e.more} more</li>` : ''}</ul></details>` : '';
    const areas = e.areas?.length ? `<div class="row" style="gap:4px;flex-wrap:wrap">${e.areas.map(([a, n]) => `<span class="pill out">${esc(a)} · ${n}</span>`).join('')}</div>` : '';
    const sha = e.sha ? ` · <a class="tiny" href="https://github.com/vitzz86/fazz-frontier/commit/${esc(e.sha)}" target="_blank" rel="noopener">${esc(e.sha)} ↗</a>` : '';
    return `<li class="chg"><span class="chg-t">${when(e.at, e.dateOnly)}</span><div class="chg-b"><div class="row" style="gap:6px;flex-wrap:wrap">${tag(label, cls)}${e.kind && e.kind !== 'added' ? `<span class="tiny muted">${esc(e.kind)}</span>` : ''}${e.backfilled ? '<span class="tiny muted">imported from dated evidence</span>' : ''}${sha}</div><div class="chg-title">${link}</div>${e.detail ? `<p class="small muted">${esc(String(e.detail).slice(0, 400))}</p>` : ''}${areas}${items}${list}</div></li>`;
  }
  function timeline(entries, limit = 120) {
    if (!entries.length) return '<div class="empty">No changes recorded for this view yet.</div>';
    let day = '';
    return `<ul class="plain chg-list">${entries.slice(0, limit).map(e => { const d = formatWib(e.at).replace(/,? \d{2}:\d{2}.*$/, ''); const head = d !== day ? `<li class="chg-day">${esc(d)}</li>` : ''; day = d; return head + entryRow(e); }).join('')}</ul>${entries.length > limit ? `<p class="tiny muted">Showing ${limit} of ${entries.length}. Narrow the period or domain, or export the CSV.</p>` : ''}`;
  }
  const csv = rows => [['when', 'domain', 'kind', 'title', 'detail', 'link'], ...rows.map(e => [e.at, e.domain, e.kind || '', e.title, String(e.detail || (e.list || []).join('; ')).replace(/\s+/g, ' '), e.link || (e.sha ? 'commit ' + e.sha : '')])].map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
  let lastRows = [];

  V.changelog = q => {
    const tab = q.get('tab') || 'overview', period = q.get('period') || (tab === 'releases' || tab === 'ecosystem' ? 'all' : '30'), domain = q.get('domain') || '';
    const data = S.changes?.entries || [];
    const ws = workspaceEntries(), rel = releaseEntries(), reg = registryEntries();
    const pool = { overview: [...data, ...rel, ...ws], data: data.filter(e => ['news', 'regulation', 'apps', 'status', 'research', 'reviews', 'system'].includes(e.domain)), ecosystem: [...data.filter(e => ['ecosystem', 'people', 'leadership', 'strategy'].includes(e.domain)), ...reg], releases: rel, workspace: ws }[tab] || [];
    const limitMs = period === 'all' ? Infinity : Number(period) * DAY;
    let rows = pool.filter(e => Date.now() - Date.parse(e.at) <= limitMs && (!domain || e.domain === domain)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    lastRows = rows;
    const domainsHere = [...new Set(pool.map(e => e.domain))];
    const qs = patch => '#/changelog?' + new URLSearchParams(Object.entries({ tab, period, domain, ...patch }).filter(([, v]) => v));
    const tabs = [['overview', 'Overview'], ['data', 'Data changes'], ['ecosystem', 'Ecosystem & leadership'], ['releases', 'Product releases'], ['workspace', 'Workspace edits']];
    const in24 = data.filter(e => Date.now() - Date.parse(e.at) <= DAY && !e.backfilled).length, in7 = data.filter(e => Date.now() - Date.parse(e.at) <= 7 * DAY).length;
    const lastRun = S.changes?.runs?.[0];
    const counts = {}; rows.forEach(e => { counts[e.domain] = (counts[e.domain] || 0) + 1; });
    return `<div class="page-head"><div><p class="eyebrow">Platform · audit trail</p><h1>Change log</h1><p class="lede">Review what changed and when: new headlines and leadership leads, regulations, app releases and ratings, provider incidents, the ecosystem registry and leadership roster, strategy content, product releases and your own workspace edits.</p></div><button class="btn" data-act="changelog-csv">Export CSV</button></div>
    <div class="kpis k4"><div class="kpi"><div class="v">${in24}</div><div class="l">Detected changes, last 24 hours</div></div><div class="kpi"><div class="v">${in7}</div><div class="l">Detected changes, last 7 days</div></div><div class="kpi"><div class="v">${rel.length}</div><div class="l">Product releases recorded</div></div><div class="kpi"><div class="v small">${lastRun ? esc(C.ago(lastRun.at)) : '—'}</div><div class="l">Last comparison run${lastRun ? ` · ${lastRun.changes} change${lastRun.changes === 1 ? '' : 's'}` : ' · awaiting first collection'}</div></div></div>
    <div class="tabs ins-tabs" role="tablist">${tabs.map(([k, l]) => `<a role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" href="#/changelog?tab=${k}">${l}</a>`).join('')}</div>
    <div class="card ins-filter"><div class="row" style="gap:6px;flex-wrap:wrap"><span class="small muted">Period</span>${[['1', '24 hours'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All']].map(([k, l]) => `<a class="btn sm ${period === k ? 'primary' : ''}" href="${qs({ period: k })}">${l}</a>`).join('')}</div>${domainsHere.length > 1 ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><span class="small muted">Type</span><a class="btn sm ${!domain ? 'primary' : ''}" href="${qs({ domain: '' })}">All</a>${domainsHere.map(d => `<a class="btn sm ${domain === d ? 'primary' : ''}" href="${qs({ domain: d })}">${esc((DOMAINS[d] || [d])[0])}${counts[d] ? ' · ' + counts[d] : ''}</a>`).join('')}</div>` : ''}</div>
    ${tab === 'workspace' ? '<p class="small muted">Workspace edits come from the change history of ideas, strategy items and review tickets. In the public edition they are stored in this browser; the team edition shares and audits them.</p>' : ''}
    ${tab === 'releases' || tab === 'ecosystem' ? `<p class="small muted">${esc(S.releases?.method || 'Release history is generated at build time from the source repository.')}</p>` : ''}
    <div class="card">${timeline(rows)}</div>
    <p class="tiny muted">${esc(S.changes?.method || 'Data changes start once the scheduled collection runs the comparison step.')} Times are Western Indonesia Time (WIB).</p>`;
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-act="changelog-csv"]')) return;
      const blob = new Blob([csv(lastRows)], { type: 'text/csv' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'frontier-change-log-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    document.addEventListener('change', e => {
      const t = e.target.closest('[data-ins-filter]'); if (!t) return;
      const q = new URLSearchParams(location.hash.split('?')[1] || ''); if (t.value) q.set(t.dataset.insFilter, t.value); else q.delete(t.dataset.insFilter); q.set('view', 'activity');
      location.hash = '#/ecosystem?' + q;
    });
  }

  // ---------- Executive briefing additions ----------
  function visitWindow() {
    const now = Date.now(), v = store.get('brief-visit', null) || {};
    if (!v.cur) { store.set('brief-visit', { prev: null, cur: now }); return null; }
    if (now - v.cur > 30 * 60000) { store.set('brief-visit', { prev: v.cur, cur: now }); return v.cur; }
    return v.prev;
  }
  function sinceLastVisit() {
    const since = visitWindow();
    const entries = (S.changes?.entries || []).filter(e => !e.backfilled && e.domain !== 'system');
    const from = since || Date.now() - DAY;
    const fresh = entries.filter(e => Date.parse(e.at) > from);
    const counts = {}; fresh.forEach(e => { counts[e.domain] = (counts[e.domain] || 0) + (e.domain === 'news' ? Number((e.title.match(/^\d+/) || [1])[0]) : 1); });
    const sigs = fresh.length ? [] : (S.signals || []).filter(s => !s.noise && Date.parse(s.retrievedAt || 0) > from && s.isNew).slice(0, 5);
    const top = fresh.filter(e => e.domain !== 'news').slice(0, 6);
    const body = fresh.length
      ? `<div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(counts).map(([d, n]) => tag(`${(DOMAINS[d] || [d])[0]} · ${n}`, (DOMAINS[d] || [0, 'out'])[1])).join('')}</div><ul class="plain small" style="margin-top:8px">${top.map(e => `<li>${e.link ? (/^https?:/.test(e.link) ? ext(e.link, esc(e.title) + ' ↗') : `<a href="${esc(e.link)}">${esc(e.title)}</a>`) : esc(e.title)} <span class="tiny muted">${esc(C.ago(e.at))}</span></li>`).join('')}</ul>`
      : sigs.length ? `<ul class="plain small">${sigs.map(s => `<li>${ext(s.sourceUrl, esc(s.title) + ' ↗')}</li>`).join('')}</ul>` : `<p class="small muted">No detected changes ${since ? 'since your last visit' : 'in the last 24 hours'}.</p>`;
    return card(since ? `Since your last visit · ${esc(formatWib(since))}` : 'What changed in the last 24 hours', body + '<p class="small"><a href="#/changelog">Open the change log →</a></p>');
  }
  function strategySoWhat() {
    const ideas = (S.strategy?.ideas || []).filter(i => i.signals);
    const week = (S.signals || []).filter(s => !s.noise && s.age <= 7);
    const hits = ideas.map(i => { let re; try { re = new RegExp(i.signals, 'i'); } catch { return null; } const m = week.filter(s => re.test(s.title) && !isLeadershipSignal(s)).sort((a, b) => b.score - a.score); return m.length ? { i, m } : null; }).filter(Boolean).sort((a, b) => b.m.length - a.m.length).slice(0, 4);
    if (!hits.length) return card('So what for the strategy', '<p class="small muted">No headlines this week matched the watch terms of the Open Capital Network items.</p>');
    return card('So what for the strategy · this week', `<ul class="plain ins-sowhat">${hits.map(({ i, m }) => `<li><div class="row" style="gap:6px;flex-wrap:wrap"><a href="#/ideas/${esc(i.id)}"><b>${esc(i.code || i.id)} · ${esc(i.title)}</b></a>${tag(m.length + ' headline' + (m.length > 1 ? 's' : ''), 'blue')}</div><div class="small">${ext(m[0].sourceUrl, esc(m[0].title) + ' ↗')}</div>${i.next ? `<div class="tiny muted">Next step in the plan: ${esc(String(i.next).slice(0, 160))}</div>` : ''}</li>`).join('')}</ul><p class="tiny muted">Matched by each item's watch terms. A match is a prompt to review the item, not evidence that the plan should change.</p>`);
  }
  function peopleMoves() {
    const { moves } = activityData();
    const recent = moves.filter(m => m.s.age <= 14).slice(0, 5);
    return card('People moves · 14 days', recent.length ? `<ul class="plain small ins-moves">${recent.map(m => `<li>${ext(m.s.sourceUrl, esc(m.s.title) + ' ↗')} <span class="tiny muted">${esc(fmtShort(m.s.date))}</span>${m.people.length ? `<div>${m.people.slice(0, 2).map(p => liLink(p.person, p.company)).join(' ')}</div>` : ''}</li>`).join('')}</ul><p class="small"><a href="#/ecosystem?view=activity">All leadership moves →</a></p>` : '<p class="small muted">No leadership headlines matched in the last 14 days.</p>');
  }
  const briefing = V.briefing;
  if (briefing) V.briefing = q => {
    const html = briefing(q), marker = '<details class="card ei-brief-support">';
    let extra = '';
    try { extra = `<div class="grid g3 ins-brief">${sinceLastVisit()}${strategySoWhat()}${peopleMoves()}</div>`; } catch (err) { extra = ''; }
    return html.includes(marker) ? html.replace(marker, extra + marker) : html + extra;
  };

  return { activity, activityData, buildActivity };
}
