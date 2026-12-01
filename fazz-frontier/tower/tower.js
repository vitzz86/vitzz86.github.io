// Frontier Control Tower — static PMO cockpit. No runtime APIs, no secrets.
// Curated portfolio: ./data/program.json. Live public evidence: ../data/*.json
// (refreshed by the existing GitHub Actions collector on Pages).

import { registerIntel } from './intel.js';
import { registerMarket } from './market.js';
import { registerWork } from './work.js';
import { registerStrategy } from './strategy.js';
import { registerTeam } from './team.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5;
const fmtD = (d, o = { day: '2-digit', month: 'short', year: 'numeric' }) => (d ? new Date(d + (String(d).length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-GB', o) : '—');
const fmtShort = (d) => fmtD(d, { day: '2-digit', month: 'short' });
const ago = (iso) => {
  if (!iso) return 'unknown';
  const m = Math.round((Date.now() - new Date(iso)) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 48) return h + ' h ago';
  return Math.round(h / 24) + ' days ago';
};
const daysUntil = (d) => Math.round((new Date(d + 'T00:00:00') - todayStart()) / DAY);
const todayStart = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('tower:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tower:' + k, JSON.stringify(v)); } catch {} },
};
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); };

const I = {
  overview: '<path d="M3 12l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  portfolio: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  signals: '<path d="M4 18a8 8 0 0 1 0-12"/><path d="M8 15a4 4 0 0 1 0-6"/><circle cx="12" cy="12" r="1.5"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M20 6a8 8 0 0 1 0 12"/>',
  regulators: '<path d="M4 9l8-5 8 5"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8"/><path d="M3 20h18"/>',
  raid: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  ai: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/><path d="M9.5 14.5l1.5-5 1.5 5M10 13h2M14.5 9.5v5"/>',
  report: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h6"/>',
  deps: '<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6c6 0 5 6 9 6M7.5 18c6 0 5-6 9-6"/>',
  ecosystem: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/>',
  briefing: '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  library: '<path d="M5 4h4v16H5zM10 4h4v16h-4z"/><path d="M15.5 4.5l3.8 1 -3.6 15 -3.8-1z"/>',
  apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13v7M13 16.5h7"/>',
  status: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  research: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><circle cx="11.5" cy="14" r="2.5"/><path d="M13.5 16l2 2"/>',
  aiops: '<path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5L12 14.5 7.5 16.8l.9-5L4.8 8.3l5-.7z"/><path d="M5 21h14"/>',
  connect: '<path d="M9 7V3M15 7V3"/><rect x="6" y="7" width="12" height="6" rx="2"/><path d="M12 13v3a4 4 0 0 1-4 4"/>',
  admin: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><path d="M17 8h4M19 6v4"/>',
  digest: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/><circle cx="17" cy="16.5" r="1.2"/>',
  strategy: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><circle cx="4" cy="8" r="1.6"/><circle cx="10" cy="2.8" r="1.2"/><circle cx="16" cy="11" r="1.6"/>',
  ideas: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  tickets: '<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 5v12" stroke-dasharray="2 2"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
};
const NAV = [
  { grp: 'Intelligence · live data' },
  { id: 'briefing', label: 'Executive briefing', href: '#/' },
  { id: 'digest', label: 'Weekly digest', href: '#/digest' },
  { id: 'ecosystem', label: 'Ecosystem news', href: '#/ecosystem' },
  { id: 'signals', label: 'All headlines', href: '#/signals', badge: 'newSignals' },
  { id: 'library', label: 'Regulations', href: '#/library', badge: 'newRegs' },
  { id: 'apps', label: 'Customer voice', href: '#/apps' },
  { id: 'status', label: 'Service status', href: '#/status' },
  { id: 'research', label: 'Research library', href: '#/research' },
  { grp: 'Workspace', ws: true },
  { id: 'overview', label: 'Portfolio overview', href: '#/overview' },
  { id: 'strategy', label: 'Open Capital Network', href: '#/strategy' },
  { id: 'portfolio', label: 'Initiatives', href: '#/portfolio' },
  { id: 'ideas', label: 'Ideas bank', href: '#/ideas' },
  { id: 'tickets', label: 'Review tickets', href: '#/tickets' },
  { id: 'deps', label: 'Dependencies', href: '#/deps' },
  { id: 'raid', label: 'RAID & gates', href: '#/raid' },
  { id: 'ai', label: 'AI pipeline', href: '#/ai' },
  { id: 'report', label: 'Reports by audience', href: '#/report' },
  { id: 'plan', label: 'PMO offer & 90 days', href: '#/plan' },
  { grp: 'Platform' },
  { id: 'aiops', label: 'AI operations', href: '#/aiops' },
  { id: 'connect', label: 'Connect AI (MCP)', href: '#/connect' },
  { id: 'admin', label: 'Members & audit', href: '#/admin' },
];
const INTEL_VIEWS = new Set(['tickets', 'digest', 'company', 'aiops', 'briefing', 'ecosystem', 'signals', 'library', 'regulators', 'apps', 'status', 'research']);

// ---------- data ----------
const S = { P: null, news: { items: [], feeds: [] }, monitor: null, regs: { items: [] }, market: null, signals: [], loadErr: [] };

async function getJSON(url, optional) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    if (!optional) throw e;
    S.loadErr.push(url);
    return null;
  }
}

async function load() {
  const [P, news, monitor, regs, market, regIndex, apps, status, research, voice, aiBrief, ideasSeed, issues, strategy, strategyQa] = await Promise.all([
    getJSON('data/program.json'),
    getJSON('../data/news.json', true),
    getJSON('../data/public-monitor.json', true),
    getJSON('../data/regulations.json', true),
    getJSON('../data/market.json', true),
    getJSON('../data/regulations-index.json', true),
    getJSON('../data/apps.json', true),
    getJSON('../data/status.json', true),
    getJSON('../data/research.json', true),
    getJSON('../data/voice.json', true),
    getJSON('../data/ai-brief.json', true),
    getJSON('data/ideas.json'),
    getJSON('../data/review-issues.json', true),
    getJSON('data/strategy.json', true),
    getJSON('../data/strategy-qa.json', true),
  ]);
  S.strategyQa = strategyQa;
  S.ideasSeed = ideasSeed; S.issues = issues; S.strategy = strategy;
  S.regIndex = regIndex; S.apps = apps; S.status = status; S.research = research; S.voice = voice; S.aiBrief = aiBrief;
  S.exampleProgram = JSON.parse(JSON.stringify(P));
  S.P = P;
  S.news = news || { items: [], feeds: [] };
  S.monitor = monitor;
  S.regs = regs || { items: [] };
  S.market = market;
  S.init = Object.fromEntries(P.initiatives.map((i) => [i.id, i]));
  S.signals = buildSignals();
  S.coSet = new Set((S.news.coverage || []).map((c) => c.name));
}

// ---------- signal scoring ----------
const NOISE = /^convert \d|converter\b|rama fazza|apotek fazza|amdk fazza|sheikh hamdan|mahjong|pgsoft|\bslot\b|togel|judi|casino|gacor|alternatives and competitors|best .{0,30}alternatives|exchange rate today|kurs (dollar|dolar)|price prediction|horoscope|\bjobs?\b at/i;
const TIER = { official: { w: 3, label: 'Primary source', cls: 'green' }, governance: { w: 2, label: 'Governance', cls: 'blue' }, media: { w: 2, label: 'Media', cls: '' }, discovery: { w: 1, label: 'Discovery lead', cls: 'out' } };
const kwRe = (k) => new RegExp((/^\w/.test(k) ? '\\b' : '') + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/\w$/.test(k) ? '\\b' : ''), 'i');

function buildSignals() {
  const P = S.P;
  const matchers = P.initiatives.filter((i) => i.keywords?.length).map((i) => ({ id: i.id, res: i.keywords.map(kwRe) }));
  const regMatch = P.regulators.map((r) => ({ id: r.id, ents: r.match.map((m) => m.toLowerCase()), re: new RegExp('\\b(' + [r.id === 'BI' ? 'Bank Indonesia' : r.id, r.name].map((x) => x.replace(/[()]/g, '')).join('|') + ')\\b', 'i') }));
  const newIds = new Set();
  const runs = S.monitor?.news?.runs || [];
  const lastRun = runs[0]?.checked_at;
  if (lastRun) for (const u of S.monitor.news.updates || []) if (u.detected_at === lastRun) newIds.add(u.item_id);
  const now = Date.now();
  const seen = new Set();
  const out = [];
  for (const it of S.news.items || []) {
    const key = (it.title || '').toLowerCase().replace(/\s+-\s+[^-]+$/, '').slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    const tierKey = it.sourceType || (/primary|company-reported/i.test(it.evidence || '') ? 'official' : 'media');
    const tier = TIER[tierKey] || TIER.media;
    const title = it.title || '';
    const links = matchers.filter((m) => m.res.some((re) => re.test(title))).map((m) => m.id);
    const regs = regMatch.filter((r) => r.ents.includes((it.entity || '').toLowerCase()) || r.re.test(title)).map((r) => r.id);
    const age = (now - new Date((it.date || '1970-01-01') + 'T12:00:00')) / DAY;
    const noise = NOISE.test(title);
    let score = tier.w + links.length * 2 + (regs.length ? 1 : 0) + (age <= 3 ? 2 : age <= 7 ? 1 : 0);
    if (noise) score = 0;
    const entity = (it.entity || '').replace(/ discovery$/, '');
    out.push({ ...it, entityClean: entity, tierKey, tier, links, regs, age, noise, score, isNew: newIds.has(it.id) && age <= 21 });
  }
  return out.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.score - a.score);
}
const scoreCls = (s) => (s >= 6 ? 'hi' : s >= 4 ? 'md' : '');
const triage = () => (S.team?.mode === 'team' && C.teamApi ? C.teamApi.triageMap() : store.get('triage', {}));
function setTriage(id, v) { const t = triage(); if (t[id] === v) delete t[id]; else t[id] = v; store.set('triage', t); }

function regStatus(id) {
  const c = (S.monitor?.regulations?.checks || []).find((x) => x.source_id === id);
  const upd = (S.monitor?.regulations?.updates || []).find((x) => x.source_id === id);
  return { check: c, lastChange: upd?.detected_at };
}
function regChangesPending() {
  const rev = store.get('regReviewed', {});
  return (S.monitor?.regulations?.updates || []).filter((u) => !rev[u.id]);
}


// ---------- PMO metrics: cadence, slip, health trend ----------
const isoDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function reportWeeks(n = 6) { const a = new Date(S.P.meta.asOf + 'T00:00:00'); const out = []; for (let k = n - 1; k >= 0; k--) out.push(isoDay(new Date(a.getTime() - k * 7 * DAY))); return out; }
const activeInits = () => S.P.initiatives.filter((i) => i.stage !== 'Proposed');
const latestUpdate = (i) => (i.updates || []).at(-1);
const updateOverdue = (i) => i.stage !== 'Proposed' && (i.updates || []).length > 0 && latestUpdate(i).week < S.P.meta.asOf;
const slipDays = (i) => (i.nextGate?.baseline ? Math.round((new Date(i.nextGate.date) - new Date(i.nextGate.baseline)) / DAY) : 0);
function portfolioMetrics() {
  const a = activeInits();
  const slips = a.map((i) => ({ i, d: slipDays(i), cause: i.nextGate.slipCause }));
  const total = slips.reduce((s, x) => s + Math.max(0, x.d), 0);
  const ext = slips.filter((x) => x.cause === 'external').reduce((s, x) => s + x.d, 0);
  const onBaseline = slips.filter((x) => x.d <= 0).length;
  const onTime = a.filter((i) => !updateOverdue(i)).length;
  const rcOpen = (S.P.regImpacts || []).filter((r) => r.stage < 5).length;
  return { a, slips, total, ext, extPct: total ? Math.round((ext / total) * 100) : 0, onBaseline, onTime, rcOpen };
}
function healthStrip(i) {
  const ups = i.updates || [];
  if (!ups.length) return '<span class="muted tiny">—</span>';
  const first = ups[0].week;
  return `<span class="hstrip" aria-label="Health over the last six weeks">${reportWeeks().map((w) => { const u = ups.find((x) => x.week === w); if (u) return `<i class="${esc(u.health)}" title="${esc(fmtShort(w))}: ${esc(u.health)}"></i>`; if (w > first) return `<i class="miss" title="${esc(fmtShort(w))}: update missed"></i>`; return '<i class="none"></i>'; }).join('')}</span>`;
}
const slipPill = (i) => { const d = slipDays(i); if (!i.nextGate?.baseline) return ''; return d > 0 ? `<span class="pill ${i.nextGate.slipCause === 'external' ? 'blue' : 'amber'}" title="${esc(i.nextGate.slipReason || '')}">+${d}d ${i.nextGate.slipCause === 'external' ? 'ext' : 'int'}</span>` : '<span class="pill green">on baseline</span>'; };
const levelPill = (l) => (l ? `<span class="pill ${/CEO/.test(l) ? 'red' : 'out'}">${esc(l)}</span>` : '');

// ---------- small renderers ----------
const ragDot = (r) => `<span class="rag"><span class="dot ${esc(r)}"></span>${r === 'grey' ? 'Not started' : esc(r)}</span>`;
const trend = (i) => {
  if (!i.ragLastWeek || i.ragLastWeek === i.rag) return '';
  if (i.ragLastWeek === 'new') return '<span class="trend">new this week</span>';
  const order = { green: 0, amber: 1, red: 2 };
  return `<span class="trend">${order[i.rag] > order[i.ragLastWeek] ? '▼ from' : '▲ from'} ${esc(i.ragLastWeek)}</span>`;
};
const trackPill = (t) => `<span class="pill ${t === 'ai' ? 'blue' : 'accent'}">${esc(S.P.tracks[t]?.short || t)}</span>`;
const initChip = (id) => { const i = S.init[id]; return i ? `<a class="pill out" href="#/initiative/${esc(id)}" title="${esc(i.name)}">${esc(i.code)} · ${esc(i.name.length > 26 ? i.name.slice(0, 25) + '…' : i.name)}</a>` : ''; };
const regChip = (r) => `<a class="pill blue" href="#/library?reg=${esc(r === 'BI' ? 'BI' : r)}" title="Regulations by this regulator">${esc(r)}</a>`;
const statusPill = (s) => {
  const m = { pass: 'green', 'in-test': 'amber', 'not-started': '', blocked: 'red', 'at-risk': 'amber', 'on-track': 'green', changed: 'amber', unchanged: 'green', unavailable: 'red', baseline: '', Open: 'amber', Escalated: 'red', Monitoring: 'blue', Validating: 'blue', 'On track': 'green' };
  return `<span class="pill ${m[s] ?? ''}">${esc(String(s).replace('-', ' '))}</span>`;
};
const card = (title, body, sub = '', cls = '') => `<section class="card ${cls}"><div class="card-h"><h2>${title}</h2>${sub ? `<span class="sub">${sub}</span>` : ''}</div>${body}</section>`;

function sigRow(s, opts = {}) {
  const t = triage()[s.id];
  return `<div class="sig ${t === 'dismissed' || s.noise ? 'dim' : ''}">
    <div class="d">${esc(fmtShort(s.date))}</div>
    <div>
      <a class="t" href="${esc(s.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>
      <div class="m">${s.isNew ? '<span class="new-tag">NEW</span>' : ''}${S.coSet?.has(s.entityClean) ? `<a class="co-link" href="#/company/${encodeURIComponent(s.entityClean)}" title="Open company profile">${esc(s.entityClean)}</a>` : `<span>${esc(s.entityClean)}</span>`}<span class="pill ${s.tier.cls}">${s.tier.label}</span>${(s.events || []).slice(0, 2).map((e) => `<span class="pill ev" title="Business event (keyword-tagged)">${esc(e)}</span>`).join('')}${s.regs.map(regChip).join('')}${s.links.map(initChip).join('')}${s.noise ? '<span class="pill red">filtered: low quality</span>' : ''}${t ? `<button type="button" class="pill accent undo" data-tri="${esc(s.id)}" data-v="${esc(t)}" title="Undo">${t === 'raid' ? 'sent to RAID' : esc(t)} ✕</button>` : ''}</div>
    </div>
    <div class="act">${opts.compact ? `<span class="score ${scoreCls(s.score)}" title="Relevance score">${s.score}</span>` : `<span class="score ${scoreCls(s.score)}" title="Relevance: source tier + initiative links + regulator + recency">${s.score}</span>
      <div class="row no-print"><button class="btn sm" data-tri="${esc(s.id)}" data-v="reviewed" aria-pressed="${t === 'reviewed'}">Reviewed</button><button class="btn sm" data-tri="${esc(s.id)}" data-v="raid" aria-pressed="${t === 'raid'}">→ RAID</button><button class="btn sm" data-tri="${esc(s.id)}" data-v="dismissed" aria-pressed="${t === 'dismissed'}">Dismiss</button></div>`}</div>
  </div>`;
}

function lastCollection() {
  // Use whichever is newer: the news file itself or the monitor run that produced it.
  const run = S.monitor?.news?.runs?.[0];
  const newsNewer = !run || (S.news.retrievedAt || '') > (run.checked_at || '');
  const feeds = (newsNewer ? S.news.feeds : run?.detail?.feeds) || S.news.feeds || [];
  const ok = feeds.filter((f) => f.status === 'retrieved').length;
  return { at: newsNewer ? S.news.retrievedAt : run.checked_at, ok, total: feeds.length, feeds };
}

// ---------- views ----------
const V = {};

V.overview = () => {
  const P = S.P;
  const M = portfolioMetrics();
  const active = M.a;
  const red = active.filter((i) => i.rag === 'red').length, amber = active.filter((i) => i.rag === 'amber').length;
  const lc = lastCollection();
  const top = S.signals.filter((s) => !s.noise && (s.links.length || s.regs.length) && s.age <= 14).sort((a, b) => b.score - a.score || (b.date || '').localeCompare(a.date || '')).slice(0, 5);
  const upcoming = [...active].sort((a, b) => a.nextGate.date.localeCompare(b.nextGate.date)).slice(0, 6);
  const changes = active.filter((i) => i.ragLastWeek && i.ragLastWeek !== i.rag);
  return `
  <div class="page-head"><div>
    <p class="eyebrow">${esc(P.meta.scenario)} · portfolio as of ${esc(fmtD(P.meta.asOf))}</p>
    <h1>Digital assets & AI portfolio</h1>
    <p class="lede">${active.length} active initiatives across stablecoin rails and practical AI. ${changes.length} changed status this week; ${P.decisionsNeeded.length} decisions needed; ${M.total} days of cumulative gate slip, ${M.extPct}% from external dependencies.</p>
  </div><div class="row no-print"><a class="btn" href="#/report?for=ceo">CEO one-pager</a><a class="btn primary" href="#/report">Steering report</a></div></div>

  <div class="kpis">
    <a class="kpi ${red ? 'alert' : ''}" href="#/portfolio"><div class="v">${red} / ${amber}</div><div class="l">Red / amber<br><span class="tiny">of ${active.length} active · +${P.initiatives.length - active.length} proposed</span></div></a>
    <a class="kpi warn" href="#decisions"><div class="v">${P.decisionsNeeded.length}</div><div class="l">Decisions needed<br><span class="tiny">${P.decisionsNeeded.filter((d) => /CEO/.test(d.level || '')).length} at CEO / ExCo level</span></div></a>
    <a class="kpi ${M.total ? 'warn' : 'good'}" href="#/portfolio"><div class="v">+${M.total}d</div><div class="l">Gate slip vs baseline<br><span class="tiny">${M.extPct}% external · ${M.onBaseline}/${active.length} on baseline</span></div></a>
    <a class="kpi ${M.onTime < active.length ? 'warn' : 'good'}" href="#/report?for=team"><div class="v">${M.onTime}/${active.length}</div><div class="l">Weekly updates on time<br><span class="tiny">missed updates flagged</span></div></a>
    <a class="kpi" href="#/deps"><div class="v">${S.P.crossDeps.edges.filter((e) => e.status === 'blocked').length}</div><div class="l">Blocked dependencies<br><span class="tiny">across the portfolio</span></div></a>
    <a class="kpi ${M.rcOpen ? 'warn' : 'good'}" href="#/regulators"><div class="v">${M.rcOpen}</div><div class="l">Regulatory changes in impact assessment<br><span class="tiny">${regChangesPending().length} page changes unreviewed</span></div></a>
  </div>
  ${C.strategy?.execPanels ? C.strategy.execPanels() : ''}

  <div class="split">
    <div class="stack">
      <section class="card" id="decisions"><div class="card-h"><h2>Decisions needed this week</h2><span class="sub">Framed by the PMO, with a recommendation</span></div>
        <div class="grid">${P.decisionsNeeded.map((d) => `<div class="decision"><div class="row" style="justify-content:space-between"><h3>${esc(d.title)}</h3><span class="row">${levelPill(d.level)}<span class="pill amber">due ${esc(fmtShort(d.due))}</span></span></div><p class="ask">${esc(d.ask)}</p><div class="meta">${initChip(d.initiative)} &nbsp;Impact if not decided: ${esc(d.impact)}</div></div>`).join('')}</div>
      </section>
      <section class="card flush"><div class="card-h" style="padding:16px 18px 0"><h2>Portfolio health</h2><span class="sub">6-week trend from weekly updates · <a href="#/portfolio">board →</a></span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Initiative</th><th>Status</th><th>6-week trend</th><th>Next gate</th><th>Latest update</th></tr></thead><tbody>
        ${active.map((i) => { const u = latestUpdate(i); return `<tr class="link" data-href="#/initiative/${i.id}"><td><span class="code">${esc(i.code)}</span></td><td style="min-width:170px"><a href="#/initiative/${i.id}">${esc(i.name)}</a><div class="tiny muted">${esc(i.stage)} · ${esc(S.P.tracks[i.track].short)}</div></td><td>${ragDot(i.rag)}<div>${trend(i)}</div></td><td>${healthStrip(i)}</td><td class="small" style="white-space:nowrap">${esc(fmtShort(i.nextGate.date))}<div>${slipPill(i)}</div></td><td class="small" style="min-width:220px">${updateOverdue(i) ? '<span class="pill red">update overdue</span> ' : ''}${u ? esc(u.summary) : '—'}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>
    </div>
    <div class="stack">
      ${card('What changed this week', `<ul class="plain small">${changes.map((i) => `<li><span>${ragDot(i.rag)} <a href="#/initiative/${i.id}">${esc(i.code)} ${esc(i.name)}</a> <span class="muted">${trend(i)}</span></span></li>`).join('')}${(S.P.regImpacts || []).filter((r) => r.detected >= reportWeeks(1)[0] && r.stage < 5).map((r) => `<li><span><span class="pill blue">${esc(r.regulator)}</span> <a href="#/regulators">${esc(r.id)} regulatory change</a> → ${r.initiatives.map((x) => esc((S.init[x]?.code || x))).join(', ')}</span></li>`).join('')}</ul>`)}
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Signals that touch the portfolio</h2><a class="small" href="#/signals">All signals →</a></div>
        ${top.length ? top.map((s) => sigRow(s, { compact: true })).join('') : '<div class="empty">No linked signals in the last 14 days.</div>'}
        <div class="tiny muted" style="padding:10px 16px">Last collection ${esc(ago(lc.at))} · ${lc.ok}/${lc.total} feeds retrieved</div>
      </section>
      ${card('Upcoming gates', `<div class="timeline">${upcoming.map((i) => `<div class="tl-item"><div class="when">${esc(fmtShort(i.nextGate.date))}</div><div class="node" style="background:var(--${i.rag})"></div><div class="what"><a href="#/initiative/${i.id}">${esc(i.code)} · ${esc(i.nextGate.name)}</a> ${slipPill(i)}<div class="tiny muted">${esc(i.name)}</div></div></div>`).join('')}</div>`)}
    </div>
  </div>`;
};

V.portfolio = (q) => {
  const P = S.P;
  const tr = q.get('track') || 'all';
  const list = P.initiatives.filter((i) => tr === 'all' || i.track === tr);
  const teamBar = S.team?.mode === 'team' ? `<div class="decision" style="border-left-color:var(--accent);margin-bottom:16px"><div class="row" style="justify-content:space-between"><div><h3>${S.workspaceSource === 'team' ? 'Shared workspace' : 'Your shared workspace is empty'}</h3><p class="ask">${S.workspaceSource === 'team' ? 'Initiatives, updates, RAID and decisions below are your team\'s records.' : 'You are seeing the example portfolio. Import it as a starting point or create your first initiative.'}</p></div><div class="row">${S.workspaceSource !== 'team' && C.teamApi?.can('editor') ? '<button class="btn" data-team="seed">Import example as starting point</button>' : ''}${C.teamApi?.can('editor') ? '<button class="btn primary" data-team="form" data-kind="initiative">New initiative</button>' : ''}</div></div></div>` : '';
  return teamBar + `<div class="page-head"><div><p class="eyebrow">Portfolio</p><h1>Initiatives by stage</h1><p class="lede">Every card has an owner, a dated next gate with written entry criteria, and its current blocker. Proposed items come from the strategy deck and wait for the investment committee.</p></div>
  <div class="seg" role="group" aria-label="Track">${[['all', 'All'], ['rails', 'Stablecoin rails'], ['ai', 'Practical AI']].map(([k, l]) => `<button data-q="track=${k}" aria-pressed="${tr === k}">${l}</button>`).join('')}</div></div>
  <div class="board">${P.stages.map((st) => { const items = list.filter((i) => i.stage === st); return `<div class="col"><div class="col-h"><span>${esc(st)}</span><span>${items.length}</span></div>${items.map((i) => `<a class="icard ${esc(i.rag)}" href="#/initiative/${i.id}">
    <div class="row" style="justify-content:space-between"><span class="code">${esc(i.code)}</span>${i.fromDeck ? '<span class="pill out">strategy deck</span>' : ragDot(i.rag)}</div>
    <h3>${esc(i.name)}</h3>
    <div class="gate">${i.nextGate ? `Next: <b>${esc(i.nextGate.name)}</b> · ${esc(fmtShort(i.nextGate.date))}` : ''} ${slipPill(i)}</div>
    ${i.updates ? `<div class="row" style="margin-top:6px">${healthStrip(i)}${updateOverdue(i) ? '<span class="pill red">update overdue</span>' : ''}</div>` : ''}
    <div class="tiny muted" style="margin-top:4px">${esc(i.owner)}</div>
    ${i.blocker ? `<div class="blk">⛔ ${esc(i.blocker)}</div>` : ''}
    ${i.progress ? `<div class="bar" title="${i.progress}% of milestones complete"><i style="width:${i.progress}%"></i></div>` : ''}
  </a>`).join('') || '<div class="empty">—</div>'}</div>`; }).join('')}</div>`;
};

function gantt(ms) {
  if (!ms.length) return '<div class="empty">Milestones are set after the investment committee.</div>';
  const t0 = new Date('2026-10-01T00:00:00'), t1 = new Date('2027-03-31T00:00:00');
  const span = t1 - t0, pos = (d) => Math.max(0, Math.min(100, ((new Date(d + 'T00:00:00') - t0) / span) * 100));
  const months = []; for (let d = new Date(t0); d <= t1; d.setMonth(d.getMonth() + 1)) months.push(new Date(d));
  const today = (Date.now() - t0) / span * 100;
  const lines = months.map((m) => `<div class="gridl" style="left:${((m - t0) / span) * 100}%"></div>`).join('');
  const todayL = today >= 0 && today <= 100 ? `<div class="today" style="left:${today}%" title="Today"></div>` : '';
  return `<div class="gantt"><div class="gh"><div></div><div class="months">${months.map((m) => `<span style="left:${((m - t0) / span) * 100}%">${m.toLocaleDateString('en-GB', { month: 'short' }) + (m.getMonth() === 0 || m === months[0] ? ' ' + m.getFullYear() : '')}</span>`).join('')}</div></div>
  ${ms.map((m) => `<div class="gr"><div class="gl">${esc(m.name)}<div class="tiny muted">${esc(fmtShort(m.start))}${m.end !== m.start ? ' – ' + esc(fmtShort(m.end)) : ''}</div></div><div class="track">${lines}${todayL}${m.status === 'gate' ? `${m.baseline && m.baseline !== m.start ? `<div class="slipline" style="left:${pos(m.baseline)}%;width:${pos(m.start) - pos(m.baseline)}%"></div><div class="gate-m ghost" style="left:${pos(m.baseline)}%" title="Baseline ${esc(m.baseline)}"></div>` : ''}<div class="gate-m" style="left:${pos(m.start)}%" title="Gate (forecast)"></div>` : m.status === 'external' ? `<div class="ext-m" style="left:${pos(m.start)}%" title="External event"></div>` : `<div class="seg-b ${esc(m.status)}" style="left:${pos(m.start)}%;width:${Math.max(0.8, pos(m.end) - pos(m.start))}%"></div>`}</div></div>`).join('')}
  </div><div class="legend"><span><i style="background:var(--green);opacity:.55"></i>Done</span><span><i style="background:var(--accent)"></i>Active</span><span><i style="background:var(--amber)"></i>At risk</span><span><i style="background:var(--line-2)"></i>Planned</span><span><i style="background:var(--ink);transform:rotate(45deg);width:9px;height:9px"></i>Stage gate (forecast)</span><span><i style="border:1.5px dashed var(--ink);transform:rotate(45deg);width:9px;height:9px;background:none"></i>Baseline</span><span><i style="background:var(--violet);border-radius:50%;width:9px;height:9px"></i>External event</span><span><i style="background:var(--red);width:2px"></i>Today</span></div>`;
}

V.initiative = (q, id) => {
  const i = S.init[id];
  if (!i) return '<div class="empty">Initiative not found. <a href="#/portfolio">Back to portfolio</a></div>';
  const P = S.P;
  const raid = P.raid.filter((r) => r.initiative === id);
  const sigs = S.signals.filter((s) => s.links.includes(id) && !s.noise).slice(0, 8);
  const rules = (i.regs || []).map((rid) => S.regs.items.find((r) => r.id === rid)).filter(Boolean);
  return `<div class="page-head"><div><p class="eyebrow"><span class="code">${esc(i.code)}</span> · ${esc(P.tracks[i.track].name)} · ${esc(i.stage)}${i.flagship ? ' · <span class="pill accent">flagship worked example</span>' : ''}</p>
    <h1>${esc(i.name)}</h1><p class="lede">${esc(i.objective)}</p></div>
    <div class="row no-print">${S.team?.mode === 'team' ? `<button class="btn" data-team="form" data-kind="update" data-ref="initiative:${esc(id)}">Post weekly update</button><button class="btn" data-team="form" data-kind="raid" data-ref="initiative:${esc(id)}">Add RAID item</button><button class="btn" data-team="form" data-kind="decision" data-ref="initiative:${esc(id)}">Request decision</button>` : ''}<button class="btn primary" data-act="update" data-id="${esc(id)}">Generate exec update</button></div></div>
  <div class="kpis k4">
    <div class="kpi"><div class="l">Status</div><div style="margin-top:6px">${ragDot(i.rag)} ${trend(i)}</div><div style="margin-top:6px">${healthStrip(i)}</div></div>
    <div class="kpi"><div class="l">Next gate</div><div style="margin-top:4px;font-weight:600">${esc(i.nextGate?.name || '—')}</div><div class="tiny muted">${esc(fmtD(i.nextGate?.date))} · ${daysUntil(i.nextGate.date)} days</div><div style="margin-top:4px">${slipPill(i)}${i.nextGate.baseline && slipDays(i) > 0 ? `<span class="tiny muted"> baseline ${esc(fmtShort(i.nextGate.baseline))}</span>` : ''}</div></div>
    <div class="kpi"><div class="l">Accountable</div><div style="margin-top:4px;font-size:13px">${esc(i.owner)}</div></div>
    <div class="kpi"><div class="l">Milestones complete</div><div class="v">${i.progress}%</div></div>
  </div>
  ${i.blocker ? `<div class="decision" style="border-left-color:var(--red);margin-bottom:16px"><h3>Current blocker</h3><p class="ask">${esc(i.blocker)}</p>${i.nextGate.slipReason ? `<div class="meta">Slip attribution: ${esc(i.nextGate.slipCause)} — ${esc(i.nextGate.slipReason)}</div>` : ''}</div>` : ''}
  <div class="split">
    <div class="stack">
      ${i.updates ? card('Weekly status updates', `${updateOverdue(i) ? `<div class="note" style="border-color:var(--red);color:var(--red);margin-bottom:10px">Update overdue: last posted ${esc(fmtShort(latestUpdate(i).week))}. The PMO chases on Tuesday and flags it in the steering report.</div>` : ''}<div class="updates">${[...i.updates].reverse().map((u) => `<div class="upd"><div class="uh"><span class="dot ${esc(u.health)}"></span><b class="small">Week of ${esc(fmtShort(u.week))}</b><span class="tiny muted">${esc(i.owner.split(' · ')[0])}</span></div><p>${esc(u.summary)}</p><p class="muted"><b>Next:</b> ${esc(u.next)}</p>${u.ask ? `<p class="ask-l"><b>Ask:</b> ${esc(u.ask)}</p>` : ''}</div>`).join('')}</div>`, 'health · what changed · next · ask') : ''}
      ${card('Why this matters', `<p style="margin:0">${esc(i.why)}</p>${i.sources?.length ? `<p class="small" style="margin:10px 0 0">Public sources: ${i.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}</p>` : ''}`)}
      ${card('Plan & stage gates', gantt(i.milestones || []), 'Oct 2026 – Mar 2027')}
      ${i.acceptance ? card('Acceptance test matrix', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Area</th><th>Test</th><th>Status</th></tr></thead><tbody>${i.acceptance.map((a) => `<tr><td class="small"><b>${esc(a.area)}</b></td><td class="small">${esc(a.test)}</td><td>${statusPill(a.status)}</td></tr>`).join('')}</tbody></table></div>`, `${i.acceptance.filter((a) => a.status === 'pass').length}/${i.acceptance.length} passing`, 'flush-tbl') : ''}
      ${i.dependencies ? card('Dependencies', `<div class="deps">${i.dependencies.map((d) => `<div class="dep ${esc(d.status)}"><div class="box">${esc(d.from)}</div><div class="arr"></div><div class="box">${esc(d.to)}<div class="tiny muted">${esc(d.label)}</div></div>${statusPill(d.status)}</div>`).join('')}</div>`) : ''}
      ${raid.length ? card('RAID for this initiative', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Item</th><th>Owner</th><th>Trigger</th><th>Status</th></tr></thead><tbody>${raid.map((r) => `<tr><td class="code">${esc(r.id)}</td><td class="small"><b>${esc(r.title)}</b><div class="tiny muted">${esc(r.mitigation)}</div></td><td class="small">${esc(r.owner)}</td><td class="small">${esc(r.trigger)}</td><td>${statusPill(r.status)}</td></tr>`).join('')}</tbody></table></div>`) : ''}
    </div>
    <div class="stack">
      ${i.nextGate ? card(`Gate criteria · ${esc(i.nextGate.name)}`, `<ul class="checklist">${i.nextGate.criteria.map((c) => `<li>${esc(c)}</li>`).join('')}</ul><p class="tiny muted" style="margin:10px 0 0">No gate passes without its accountable owner recording the decision.</p>`) : ''}
      ${i.raci ? card('RACI', `<table class="tbl raci"><tbody>${Object.entries(i.raci).map(([f, v]) => `<tr><td class="small"><b>${esc(f)}</b><div class="tiny muted">${esc(v.note)}</div></td><td class="r ${esc(v.role)}">${esc(v.role)}</td></tr>`).join('')}</tbody></table><p class="tiny muted" style="margin:8px 0 0">R responsible · A accountable · C consulted · I informed</p>`) : ''}
      ${i.metrics ? card('Success metrics', `<ul class="checklist">${i.metrics.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`) : ''}
      ${i.decisions ? card('Decision log', i.decisions.map((d) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="tiny muted">${esc(fmtD(d.date))} · ${esc(d.by)}</div><div class="small"><b>${esc(d.decision)}</b></div><div class="tiny muted">${esc(d.basis)}</div></div>`).join('')) : ''}
      ${rules.length ? card('Regulatory dependencies', rules.map((r) => { const st = regStatus(r.id); return `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between"><b class="small">${esc(r.code)}</b>${st.check ? statusPill(st.check.status) : ''}</div><div class="tiny muted">${esc(r.title)} · ${esc(r.status)}</div></div>`; }).join(''), '<a href="#/regulators">Monitor →</a>') : ''}
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Live signals linked</h2><span class="sub">auto-matched</span></div>${sigs.length ? sigs.map((s) => sigRow(s, { compact: true })).join('') : '<div class="empty">No linked headlines in the current collection.</div>'}</section>
    </div>
  </div>`;
};

V.signals = (q) => {
  const P = S.P;
  const win = +(q.get('win') || 30), tier = q.get('tier') || 'all', link = q.get('link') || 'all', showNoise = q.get('noise') === '1', qs = (q.get('q') || '').toLowerCase(), tri = q.get('tri') || 'open';
  const t = triage();
  const lim = +(q.get('n') || 40);
  const ent = q.get('ent') || '', grp = q.get('grp') || 'all';
  const groupsAvail = [...new Set(S.signals.map((s) => s.group).filter(Boolean))].sort();
  const base = S.signals.filter((s) => s.age <= win && (!ent || s.entityClean.replace(/ \(ID\)$/, '') === ent || (s.mentions || []).includes(ent)) && (grp === 'all' || s.group === grp));
  let list = base.filter((s) => (showNoise || !s.noise) && (tier === 'all' || s.tierKey === tier) && (!qs || (s.title + ' ' + s.entityClean).toLowerCase().includes(qs)));
  if (link === 'linked') list = list.filter((s) => s.links.length || s.regs.length);
  else if (link === 'reg') list = list.filter((s) => s.regs.length);
  else if (link !== 'all') list = list.filter((s) => s.links.includes(link));
  if (tri === 'open') list = list.filter((s) => !t[s.id] || t[s.id] === 'raid');
  if (q.get('sort') === 'score') list = [...list].sort((a, b) => b.score - a.score);
  const lc = lastCollection();
  const noiseN = base.filter((s) => s.noise).length;
  // weekly topic chart (last 8 weeks)
  const weeks = 8, cats = ['Stablecoins', 'Payments', 'Regulation', 'AI & operations', 'Exchanges', 'DeFi & infrastructure', 'Digital assets'];
  const colors = ['var(--accent)', 'var(--blue)', 'var(--violet)', 'var(--amber)', '#7aa6a1', '#b6c6c4', '#d4dcdb'];
  const now = todayStart().getTime() + DAY;
  const buckets = Array.from({ length: weeks }, (_, w) => { const end = now - w * 7 * DAY, start = end - 7 * DAY; const items = S.signals.filter((s) => !s.noise && (d => d >= start && d < end)(new Date(s.date + 'T12:00:00').getTime())); return { start, n: items.length, by: cats.map((c) => items.filter((s) => s.category === c).length) }; }).reverse();
  const max = Math.max(1, ...buckets.map((b) => b.n));
  const W = 560, H = 120, bw = W / weeks - 10;
  const chart = `<svg class="spark" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Headlines per week by topic">${buckets.map((b, i) => { let y = H; return b.by.map((v, ci) => { const h = (v / max) * (H - 10); y -= h; return v ? `<rect x="${i * (W / weeks) + 5}" y="${y}" width="${bw}" height="${h}" fill="${colors[ci]}"><title>${cats[ci]}: ${v}</title></rect>` : ''; }).join('') + `<text x="${i * (W / weeks) + 5 + bw / 2}" y="${H + 14}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".6">${new Date(b.start).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</text>`; }).join('')}</svg><div class="legend">${cats.map((c, i) => `<span><i style="background:${colors[i]}"></i>${c}</span>`).join('')}</div>`;
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
  return `<div class="page-head"><div><p class="eyebrow">${ent ? '<a href="#/ecosystem">Ecosystem news</a> · ' + esc(ent) : 'Monitor · signals'}</p><h1>${ent ? 'News about ' + esc(ent) : 'All headlines'}</h1><p class="lede">Public headlines from ${lc.total} company newsrooms, crypto-exchange announcement feeds, industry media and Google News searches, scored for relevance and auto-linked to initiatives and regulators. Triage turns a signal into a reviewed item or a RAID entry; a headline is a lead, not a confirmed event.</p></div></div>
  <div class="kpis">
    <div class="kpi"><div class="v">${base.filter((s) => !s.noise).length}</div><div class="l">Headlines, last ${win} days</div></div>
    <div class="kpi ${S.signals.some((s) => s.isNew) ? 'warn' : ''}"><div class="v">${S.signals.filter((s) => s.isNew && !s.noise).length}</div><div class="l">New in latest collection</div></div>
    <div class="kpi"><div class="v">${base.filter((s) => !s.noise && (s.links.length || s.regs.length)).length}</div><div class="l">Linked to an initiative or regulator</div></div>
    <div class="kpi"><div class="v">${base.filter((s) => s.score >= 6).length}</div><div class="l">High relevance (score ≥ 6)</div></div>
    <div class="kpi ${lc.ok < lc.total ? 'warn' : 'good'}"><div class="v">${lc.ok}/${lc.total}</div><div class="l">Feeds retrieved</div></div>
    <div class="kpi"><div class="v" style="font-size:17px;padding:6px 0">${esc(ago(lc.at))}</div><div class="l">Last collection<br><span class="tiny">auto-refresh every 30 min</span></div></div>
  </div>
  <div class="split">
    <section class="card flush">
      <div class="filters">
        <input type="search" placeholder="Search headlines" value="${esc(q.get('q') || '')}" data-qk="q">
        <select data-qk="link" aria-label="Linked to">${opt('all', 'All signals', link)}${opt('linked', 'Linked to portfolio', link)}${opt('reg', 'Regulator signals', link)}${P.initiatives.filter((i) => i.keywords?.length).map((i) => opt(i.id, i.code + ' · ' + i.name, link)).join('')}</select>
        <select data-qk="grp" aria-label="Company group">${opt('all', 'All company groups', grp)}${groupsAvail.map((x) => opt(x, x, grp)).join('')}</select>
        <select data-qk="tier" aria-label="Source tier">${opt('all', 'All sources', tier)}${Object.entries(TIER).map(([k, v]) => opt(k, v.label, tier)).join('')}</select>
        <select data-qk="win" aria-label="Window">${[7, 14, 30, 90, 120].map((d) => opt(String(d), 'Last ' + d + ' days', String(win))).join('')}</select>
        <select data-qk="tri" aria-label="Triage">${opt('open', 'Untriaged', tri)}${opt('all', 'Include triaged', tri)}</select>
        <button class="btn sm" data-q="sort=${q.get('sort') === 'score' ? 'date' : 'score'}">Sort: ${q.get('sort') === 'score' ? 'relevance' : 'date'}</button>
        ${Object.keys(triage()).length ? `<button class="btn sm" data-act="triage-reset">Reset my triage (${Object.keys(triage()).length})</button>` : ''}<label class="small row" style="gap:4px"><input type="checkbox" data-qk="noise" ${showNoise ? 'checked' : ''}> show ${noiseN} filtered</label>
      </div>
      <div id="siglist">${list.slice(0, lim).map((s) => sigRow(s)).join('') || '<div class="empty">No signals match these filters.</div>'}</div>
      ${list.length > lim ? `<div class="empty">Showing ${lim} of ${list.length}. <button class="btn sm" data-q="n=${lim + 40}">Show 40 more</button></div>` : ''}
    </section>
    <div class="stack">
      ${card('Coverage by week', chart, 'excludes filtered items')}
      ${card('How relevance is scored', `<ul class="ticks small"><li>Source tier: primary 3 · media / governance 2 · discovery 1</li><li>+2 per initiative keyword match</li><li>+1 if a regulator is named</li><li>+2 if ≤ 3 days old, +1 if ≤ 7 days</li><li>Spam and listicle patterns filtered to 0 (shown on request)</li></ul><p class="tiny muted" style="margin:8px 0 0">Triage choices are stored in this browser only.</p>`)}
      ${card('Feed health', `<div class="health">${lc.feeds.map((f) => `<div class="h"><span class="small">${esc(f.entity)}</span>${statusPill(f.status === 'retrieved' ? 'on-track' : f.status === 'retained' ? 'at-risk' : 'blocked').replace(/on track|at risk|blocked/, f.status === 'retrieved' ? 'retrieved' : f.status === 'retained' ? 'prior snapshot' : 'failed')}</div>`).join('') || '<div class="empty">Feed status unavailable.</div>'}</div><p class="tiny muted" style="margin:10px 0 0">A failed feed keeps its previous dated snapshot; it is never shown as fresh.</p>`)}
    </div>
  </div>`;
};

V.regulators = (q) => {
  const P = S.P;
  const juris = q.get('j') || 'all';
  const rules = S.regs.items.filter((r) => juris === 'all' || r.jurisdiction === juris);
  const rev = store.get('regReviewed', {});
  const pending = regChangesPending();
  const regCards = P.regulators.map((R) => {
    const heads = S.signals.filter((s) => s.regs.includes(R.id) && !s.noise && s.age <= 30);
    const rs = S.regs.items.filter((r) => R.ruleAuthorities.some((a) => (r.authority || '').startsWith(a)));
    const checks = rs.map((r) => regStatus(r.id).check).filter(Boolean);
    const next = P.regPipeline.find((e) => e.regulator === R.id && e.status === 'expected');
    return `<section class="card reg-card"><div class="row" style="justify-content:space-between"><h2>${esc(R.id)}</h2><span class="tiny muted">${esc(R.country)}</span></div><div class="tiny muted">${esc(R.name)}</div><p class="small" style="margin:8px 0 0;color:var(--ink-2)">${esc(R.focus)}</p>
      <dl><dt>Headlines, 30d</dt><dd class="num">${heads.length}</dd><dt>Rules tracked</dt><dd class="num">${rs.length}</dd><dt>Page changes</dt><dd class="num">${checks.filter((c) => c.status === 'changed').length}</dd><dt>Source unreachable</dt><dd class="num">${checks.filter((c) => c.status === 'unavailable').length}</dd><dt>Next expected</dt><dd class="small">${next ? esc(fmtShort(next.date)) : '—'}</dd></dl></section>`;
  }).join('');
  const tl = [...P.regPipeline].sort((a, b) => a.date.localeCompare(b.date));
  const todayIso = new Date().toISOString().slice(0, 10);
  const tlHtml = []; let placed = false;
  for (const e of tl) {
    if (!placed && e.date > todayIso) { tlHtml.push(`<div class="tl-item today"><div class="when">Today</div><div class="node"></div><div class="what muted small">${esc(fmtD(todayIso))}</div></div>`); placed = true; }
    tlHtml.push(`<div class="tl-item ${esc(e.status)}"><div class="when">${esc(fmtShort(e.date))}<div class="tiny">${new Date(e.date).getFullYear()}</div></div><div class="node"></div><div class="what"><span class="pill blue">${esc(e.regulator)}</span> ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}<div class="tiny muted">${esc(e.certainty)} · affects ${e.impact.map((x) => initChip(x)).join(' ')}</div></div></div>`);
  }
  const regHeads = S.signals.filter((s) => s.regs.length && !s.noise).slice(0, 12);
  const checkedAt = S.monitor?.regulations?.checks?.[0]?.checked_at;
  const tl0 = [...P.regPipeline].filter((e) => e.status === 'expected').sort((a, c) => a.date.localeCompare(c.date));
  return `<div class="tabs" role="tablist"><a role="tab" href="#/library" aria-selected="false">Rules: what they say</a><a role="tab" href="#/regulators" aria-selected="true">What's changing</a></div>
  <div class="page-head"><div><p class="eyebrow">Regulations</p><h1>What's changing at the regulators</h1><p class="lede">Upcoming rule-making, what each regulator is saying in the news, and how a change becomes an action for the team. For what a rule says, use the <a href="#/library">Rules</a> tab.</p></div>
    <div class="seg" role="group" aria-label="Jurisdiction">${['all', 'Indonesia', 'Singapore', 'Global reference'].map((j) => `<button data-q="j=${encodeURIComponent(j)}" aria-pressed="${juris === j}">${j === 'all' ? 'All' : j === 'Global reference' ? 'Global' : j}</button>`).join('')}</div></div>
  <section class="takeaways"><p class="eyebrow">What this means</p><ol>${tl0.map((e) => `<li><b>${esc(e.regulator)} · ${esc(fmtD(e.date))}:</b> ${esc(e.title)} <span class="muted small">(${esc(e.certainty)})</span></li>`).join('')}<li><b>Every regulator page we depend on is re-checked every 15 minutes.</b> A page change is only a prompt for review, not a new law; new instruments appear in the <a href="#/library">Rules</a> tab automatically.</li></ol></section>
  <div class="grid g4" style="margin-bottom:16px">${regCards}</div>
  <section class="card" style="margin-bottom:16px"><div class="card-h"><h2>How the team turns a change into action</h2><span class="sub"><span class="pill amber">example workspace</span> detect → assess → obligation → control → close · owners and due dates</span></div>${regImpactLog(false)}<p class="tiny muted" style="margin:10px 0 0">The same chain the regulatory-change platforms sell: a change only matters once it is mapped to an obligation, a control and an owner. RC-04 shows a false positive closed with no action.</p></section>
  <div class="split">
    <div class="stack">
      <section class="card flush"><div class="card-h" style="padding:16px 18px 6px"><h2>Rule register & source checks</h2><span class="sub">Pages last checked ${esc(ago(checkedAt))} · ${pending.length} change(s) awaiting review</span></div>
        <div class="tbl-wrap">${rules.map((r) => { const st = regStatus(r.id); const upd = (S.monitor?.regulations?.updates || []).find((u) => u.source_id === r.id); const links = P.ruleLinks[r.id] || []; return `<details class="rule"><summary><span><b class="small">${esc(r.code)}</b><div class="tiny muted">${esc(r.authority)}</div></span><span class="small">${esc(r.title)}<div class="tiny muted">${esc(r.status)}</div><div class="row" style="margin-top:4px">${links.map(initChip).join('')}</div></span><span>${st.check ? statusPill(st.check.status) : '<span class="pill">not checked</span>'}<div class="tiny muted">${st.check ? esc(ago(st.check.checked_at)) : ''}</div></span><span class="small">${upd ? (rev[upd.id] ? '<span class="pill green">change reviewed</span>' : `<button class="btn sm" data-rev="${esc(upd.id)}">Mark change reviewed</button>`) : '<span class="muted tiny">no change detected</span>'}</span></summary>
          <div class="body">${r.explanation ? `<p><b>In plain English.</b> ${esc(r.explanation.plainEnglish)}</p><p><b>Delivery application.</b> ${esc(r.explanation.application)}</p><p><b>Common misreading.</b> ${esc(r.explanation.caution)}</p>` : `<p>${esc(r.summary)}</p>`}<p><b>Delivery question.</b> ${esc(r.question)}</p>${r.evidenceNeeded?.length ? `<p><b>Evidence needed:</b> ${r.evidenceNeeded.map(esc).join(' · ')}</p>` : ''}<p><a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">Primary source ↗</a>${st.check?.error ? ` <span class="tiny muted">Last check error: ${esc(st.check.error)}</span>` : ''}</p></div></details>`; }).join('') || '<div class="empty">No rules for this jurisdiction.</div>'}</div>
        <div class="note" style="margin:12px 16px 16px">A "changed" check means the page fingerprint differs from the previous run — it is a prompt for counsel review, not evidence of a legal amendment. Dynamic page elements can cause false positives; "unavailable" usually means the regulator site blocked the automated check.</div>
      </section>
    </div>
    <div class="stack">
      ${card('Rule-making calendar', `<div class="timeline">${tlHtml.join('')}${placed ? '' : `<div class="tl-item today"><div class="when">Today</div><div class="node"></div><div class="what muted small">${esc(fmtD(todayIso))}</div></div>`}</div><p class="tiny muted" style="margin:6px 0 0">Expected dates are targets from public reporting, labelled by certainty.</p>`)}
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Regulator headlines</h2><a class="small" href="#/signals?link=reg">All →</a></div>${regHeads.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No regulator headlines collected.</div>'}</section>
    </div>
  </div>`;
};

V.deps = () => {
  const D0 = S.P.crossDeps;
  const D = { ...D0, enablers: D0.enablers.filter((id) => S.init[id]), delivery: D0.delivery.filter((id) => S.init[id]), edges: D0.edges.filter((e) => (S.init[e.from] || D0.external.some((x) => x.id === e.from)) && S.init[e.to]) };
  const W = 1010, bw = 370, bh = 54, gap = 14, hgap = 34, xL = 10, xR = W - bw;
  const pos = {};
  const node = (id, ext) => (ext ? { id: ext.id, label: ext.name, sub: ext.kind, ext: true } : { id, label: S.init[id].code + ' · ' + S.init[id].name, sub: S.init[id].stage + (D.enablers.includes(id) ? ' · enabler' : ''), rag: S.init[id].rag });
  let y = 30; const heads = [];
  heads.push({ x: xL, y: y - 12, t: 'Enabling initiatives' });
  D.enablers.forEach((id) => { pos[id] = { x: xL, y, n: node(id) }; y += bh + gap; });
  y += hgap; heads.push({ x: xL, y: y - 12, t: 'External inputs & decisions' });
  D.external.forEach((x) => { pos[x.id] = { x: xL, y, n: node(null, x) }; y += bh + gap; });
  const H = y + 4;
  const rTotal = D.delivery.length * (bh + gap) - gap; let yr = 30 + Math.max(0, (H - 30 - rTotal) / 2 - 20);
  heads.push({ x: xR, y: 18, t: 'Delivery initiatives' });
  D.delivery.forEach((id) => { pos[id] = { x: xR, y: yr, n: node(id) }; yr += bh + gap; });
  const colr = { blocked: 'var(--red)', 'at-risk': 'var(--amber)', 'on-track': 'var(--line-2)' };
  const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const order = { 'on-track': 0, 'at-risk': 1, blocked: 2 };
  const edges = [...D.edges].sort((a, b) => order[a.status] - order[b.status]).map((e) => { const a = pos[e.from], b = pos[e.to]; if (!a || !b) return ''; const x1 = a.x + bw, y1 = a.y + bh / 2, x2 = b.x, y2 = b.y + bh / 2, mx = (x1 + x2) / 2; return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 6},${y2}" fill="none" stroke="${colr[e.status]}" stroke-width="${e.status === 'on-track' ? 1.6 : 2.6}" marker-end="url(#ah-${e.status})"><title>${esc(e.label)} (${esc(e.status)})</title></path><text x="${x2 - 12}" y="${y2 - 9}" class="el" text-anchor="end">${esc(e.status === 'on-track' ? '' : e.label)}</text>`; }).join('');
  const nodes = Object.values(pos).map(({ x, y, n }) => `<a href="${n.ext ? '#/deps' : '#/initiative/' + n.id}"><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="9" class="dn ${n.ext ? 'ext' : ''}"/>${n.rag ? `<circle cx="${x + 16}" cy="${y + bh / 2}" r="5" class="r-${n.rag}"/>` : ''}<text x="${x + (n.rag ? 30 : 14)}" y="${y + 23}" class="dt">${esc(trunc(n.label, 46))}</text><text x="${x + (n.rag ? 30 : 14)}" y="${y + 41}" class="ds">${esc(n.sub)}</text></a>`).join('');
  const markers = Object.entries(colr).map(([k, c]) => `<marker id="ah-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('');
  const svg = `<svg class="depmap" viewBox="0 0 ${W + 10} ${H}" role="img" aria-label="Dependency map"><defs>${markers}</defs>${heads.map((h) => `<text x="${h.x}" y="${h.y}" class="dh">${h.t}</text>`).join('')}${edges}${nodes}</svg>`;
  const blocked = D.edges.filter((e) => e.status !== 'on-track');
  return `<div class="page-head"><div><p class="eyebrow">Cross-functional orchestration</p><h1>Portfolio dependency map</h1><p class="lede">What each initiative waits on — partners, regulators, decisions and other initiatives. Red lines are blocked, amber at risk. Most slip in this portfolio comes from the left-hand column, which is why the PMO escalates there first.</p></div></div>
  <section class="card"><div class="tbl-wrap">${svg}</div>
    <div class="legend"><span><i style="background:var(--red)"></i>Blocked</span><span><i style="background:var(--amber)"></i>At risk</span><span><i style="background:var(--line-2)"></i>On track</span></div></section>
  <div class="grid g2" style="margin-top:16px">
    ${card('Blocked or at risk', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waiting on</th><th>Needed by</th><th>For</th><th>Status</th></tr></thead><tbody>${blocked.map((e) => `<tr><td class="small"><b>${esc(pos[e.from].n.label)}</b></td><td>${initChip(e.to)}</td><td class="small">${esc(e.label)}</td><td>${statusPill(e.status)}</td></tr>`).join('')}</tbody></table></div>`)}
    ${card('How the PMO uses this', `<ul class="ticks small"><li>Every dependency has an owner on both sides and a needed-by date</li><li>Blocked for more than 48 hours → raised at the weekly portfolio review</li><li>Blocked for more than one week, or a gate at risk → steering decision with a recommendation</li><li>External dependencies are tracked separately so slip is attributed honestly</li></ul>`)}
  </div>`;
};

V.raid = (q) => {
  const P = S.P;
  const type = q.get('type') || 'all', ini = q.get('ini') || 'all';
  const list = P.raid.filter((r) => (type === 'all' || r.type === type) && (ini === 'all' || r.initiative === ini));
  const risks = P.raid.filter((r) => r.type === 'Risk');
  const cell = (l, im) => risks.filter((r) => r.likelihood === l && r.impact === im);
  const col = (l, im) => { const s = l * im; return s >= 15 ? 'var(--red-soft)' : s >= 8 ? 'var(--amber-soft)' : 'var(--green-soft)'; };
  let heat = '';
  for (let l = 5; l >= 1; l--) { heat += `<div class="ax">${l}</div>`; for (let im = 1; im <= 5; im++) heat += `<div class="c" style="background:${col(l, im)}">${cell(l, im).map((r) => `<a href="#rk-${esc(r.id)}" title="${esc(r.title)}">${esc(r.id.replace('RK-', 'R'))}</a>`).join('')}</div>`; }
  heat += `<div></div>${[1, 2, 3, 4, 5].map((n) => `<div class="ax">${n}</div>`).join('')}`;
  const gates = P.initiatives.filter((i) => i.stage !== 'Proposed' && i.nextGate).sort((a, b) => a.nextGate.date.localeCompare(b.nextGate.date));
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
  return `<div class="page-head"><div><p class="eyebrow">Governance</p><h1>RAID log & stage gates</h1><p class="lede">Risks, assumptions, issues and dependencies across the portfolio. Each has an owner and a trigger; a trigger that fires escalates to steering. Regulatory risks are tagged to the regulator.</p></div></div>
  <div class="split">
    <section class="card flush">
      <div class="filters"><select data-qk="type" aria-label="Type">${opt('all', 'All types', type)}${['Risk', 'Assumption', 'Issue', 'Dependency'].map((t) => opt(t, t + 's', type)).join('')}</select><select data-qk="ini" aria-label="Initiative">${opt('all', 'All initiatives', ini)}${P.initiatives.filter((i) => i.stage !== 'Proposed').map((i) => opt(i.id, i.code + ' · ' + i.name, ini)).join('')}</select><span class="small muted">${list.length} items</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Item</th><th>Initiative</th><th>L×I</th><th>Owner</th><th>Trigger → mitigation</th><th>Status</th></tr></thead><tbody>
      ${list.map((r) => `<tr id="rk-${esc(r.id)}"><td class="code">${esc(r.id)}</td><td class="small" style="min-width:190px"><b>${esc(r.title)}</b><div class="tiny muted">${esc(r.type)}${r.regulator ? ' · ' + esc(r.regulator) : ''}</div></td><td>${initChip(r.initiative)}</td><td class="num small">${r.likelihood ? `<span class="score ${r.likelihood * r.impact >= 15 ? 'hi' : r.likelihood * r.impact >= 8 ? 'md' : ''}">${r.likelihood}×${r.impact}=${r.likelihood * r.impact}</span>` : '—'}</td><td class="small">${esc(r.owner)}</td><td class="small">${esc(r.trigger)}<div class="tiny muted">→ ${esc(r.mitigation)}</div></td><td>${statusPill(r.status)}</td></tr>`).join('')}
      </tbody></table></div>
    </section>
    <div class="stack">
      ${card('Risk heat map', `<div class="heat">${heat}</div><div class="row tiny muted" style="justify-content:space-between;margin-top:4px;padding-left:32px"><span>Impact →</span><span>Likelihood ↑</span></div>`, 'before mitigation')}
      ${card('Stage gates, next 60 days', `<div class="timeline">${gates.filter((i) => daysUntil(i.nextGate.date) <= 60).map((i) => `<div class="tl-item"><div class="when">${esc(fmtShort(i.nextGate.date))}</div><div class="node" style="background:var(--${i.rag})"></div><div class="what"><a href="#/initiative/${i.id}">${esc(i.code)} · ${esc(i.nextGate.name)}</a><div class="tiny muted">${i.nextGate.criteria.length} entry criteria · ${esc(i.owner)}</div></div></div>`).join('')}</div>`)}
      ${card('Gate rules', `<ul class="ticks small"><li>Written entry criteria agreed before work starts</li><li>Accountable owner records the decision: pass, fix or stop</li><li>Legal & Compliance sign-off is an entry criterion, not a late review</li><li>AI workflows pass on measured evidence, never projected savings</li></ul>`)}
    </div>
  </div>`;
};

V.ai = () => {
  const P = S.P, c = P.aiCase;
  const saved = ((c.baselineMinutes - c.assistedMinutes) * c.casesPerWeek) / 60;
  const pct = ((c.baselineMinutes - c.assistedMinutes) / c.baselineMinutes) * 100;
  const wrong = (c.wrongSuggestions / c.evalSample) * 100;
  const pts = P.aiPipeline.map((a) => ({ ...a, value: a.volume * a.minutes }));
  const maxV = 25;
  const quad = `<div class="quad"><span class="q" style="left:8px;top:6px">High risk · low value — avoid</span><span class="q" style="right:8px;top:6px;text-align:right">High value · high risk — design controls first</span><span class="q" style="left:8px;bottom:6px">Low value — later</span><span class="q" style="right:8px;bottom:6px;color:var(--green);font-weight:600">Start here</span>
    ${pts.map((p) => { const x = (p.value / maxV) * 100, y = ((p.risk - 0.5) / 5) * 100, sz = 26; return `<a class="b ${p.risk >= 4 ? 'hi' : ''}" href="${S.init[p.id] ? '#/initiative/' + p.id : '#/ai'}" style="left:${x}%;bottom:${y}%;width:${sz}px;height:${sz}px" title="${esc(p.name)}">${esc(S.init[p.id]?.code || p.code || 'PMO')}</a><span class="lab ${p.side === 'left' ? 'l' : ''}" style="left:${x}%;bottom:${y}%">${esc(p.short || p.name)}</span>`; }).join('')}
    <span class="xl">Value: volume × minutes per case →</span><span class="yl">Risk →</span></div>`;
  return `<div class="page-head"><div><p class="eyebrow">Process & workflow transformation</p><h1>Practical AI pipeline</h1><p class="lede">Start from an existing workflow, measure its baseline, run a shadow pilot with a human approving every action, and scale only on evidence. Agentic payouts sit at the top of the risk axis on purpose.</p></div></div>
  <div class="split">
    <div class="stack">
      ${card('Where to automate first', quad, 'bubble = candidate workflow')}
      ${card('Backlog', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Workflow</th><th>Pattern</th><th>Data</th><th>Vol.</th><th>Min.</th><th>Risk</th><th>Stage</th></tr></thead><tbody>${P.aiPipeline.map((a) => `<tr><td class="small"><span class="code">${esc(S.init[a.id]?.code || a.code)}</span> <b>${S.init[a.id] ? `<a href="#/initiative/${a.id}">${esc(a.name)}</a>` : esc(a.name)}</b></td><td class="small">${esc(a.pattern)}</td><td class="small">${esc(a.dataSensitivity)}</td><td class="num">${a.volume}</td><td class="num">${a.minutes}</td><td class="num"><span class="score ${a.risk >= 4 ? 'hi' : a.risk >= 3 ? 'md' : ''}">${a.risk}</span></td><td>${esc(a.stage)}</td></tr>`).join('')}</tbody></table></div><p class="tiny muted" style="margin:8px 0 0">Scores 1–5. "Live (PMO)" items are workflows this dashboard itself demonstrates: status consolidation and regulatory change triage.</p>`, '', '')}
    </div>
    <div class="stack">
      ${card(`Worked case · ${esc(S.init[c.initiative].name)}`, `<p class="note" style="margin-top:0">${esc(c.label)}</p>
        <div class="flow" style="margin:12px 0"><div class="st"><b>1 Baseline</b>${c.baselineMinutes} min/case</div><div class="st"><b>2 Evaluate</b>${c.evalSample} cases</div><div class="st on"><b>3 Shadow pilot</b>human approves</div><div class="st"><b>4 Scale gate</b>${esc(fmtShort(S.init[c.initiative].nextGate.date))}</div></div>
        <div class="calc"><div><b>${pct.toFixed(0)}%</b><span>handling time reduction</span></div><div><b>${saved.toFixed(0)} h</b><span>analyst hours / week</span></div><div><b>${wrong.toFixed(1)}%</b><span>wrong suggestions</span></div><div><b>${c.autoPostings}</b><span>automatic postings</span></div></div>
        <p class="small" style="margin:12px 0 4px"><b>Rollback.</b> ${esc(c.rollback)}</p>
        <p class="small" style="margin:8px 0 4px"><b>Scale gate sign-offs</b></p><ul class="checklist">${c.gate.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
        <p class="tiny muted" style="margin:8px 0 0">Capacity freed is not cash saved until headcount or volume decisions are made — reported separately.</p>`)}
      ${card('Agent permission tiers (A4)', `<table class="tbl"><thead><tr><th>Tier</th><th>Agent may</th><th>Control</th></tr></thead><tbody><tr><td><b>Read</b></td><td class="small">Query balances, statuses, documents</td><td class="small">Scoped API keys, logged</td></tr><tr><td><b>Propose</b></td><td class="small">Draft payouts, matches, replies</td><td class="small">Human approves each; receipt stored</td></tr><tr><td><b>Execute</b></td><td class="small">Send within limit to allow-listed payees</td><td class="small">Ring-fenced wallet, per-tx & daily caps, kill switch</td></tr></tbody></table>`)}
    </div>
  </div>`;
};

function regImpactLog(compact) {
  const st = S.P.regStages;
  return (S.P.regImpacts || []).map((r) => `<div class="rc"><div class="row" style="justify-content:space-between"><div class="row"><span class="code">${esc(r.id)}</span><span class="pill blue">${esc(r.regulator)}</span><b class="small">${esc(r.status)}</b></div><span class="tiny muted">detected ${esc(fmtShort(r.detected))} · owner ${esc(r.owner)} · due ${esc(fmtShort(r.due))}</span></div>
    <ol class="chain">${st.map((s, k) => `<li class="${k + 1 < r.stage ? 'done' : k + 1 === r.stage ? 'now' : ''}">${esc(s)}</li>`).join('')}</ol>
    ${compact ? `<p class="small" style="margin:6px 0 0">${esc(r.obligation)} ${r.initiatives.map(initChip).join(' ')}</p>` : `<div class="rcg"><div><span class="eyebrow">What changed</span><p>${esc(r.change)}${r.url ? ` <a href="${esc(r.url)}" target="_blank" rel="noopener">source ↗</a>` : ''}</p></div><div><span class="eyebrow">Assessment</span><p>${esc(r.assessment)}</p></div><div><span class="eyebrow">Obligation / action</span><p>${esc(r.obligation)}</p></div><div><span class="eyebrow">Control & affected initiatives</span><p>${esc(r.control)}</p><div class="row">${r.initiatives.map(initChip).join('') || '<span class="muted tiny">none</span>'}</div></div></div>`}
  </div>`).join('');
}

function execText(aud = 'steering') {
  const P = S.P, active = activeInits(), M = portfolioMetrics();
  const sigs = S.signals.filter((s) => !s.noise && s.age <= 7 && (s.links.length || s.regs.length)).sort((a, b) => b.score - a.score).slice(0, 5);
  const risks = P.raid.filter((r) => r.type === 'Risk').sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact);
  const L = [];
  if (aud === 'ceo') {
    L.push(`CEO BRIEF — FRONTIER PORTFOLIO (${fmtD(P.meta.asOf)})`, `${P.meta.scenario}. Illustrative portfolio; not Fazz internal data.`, '');
    L.push(`In one line: ${active.length} initiatives; ${active.filter((i) => i.rag === 'red').length} red, ${active.filter((i) => i.rag === 'amber').length} amber. ${M.total} days of gate slip, ${M.extPct}% from partners and regulators. AI pilot A1 is on track to a scale decision on ${fmtShort(S.init.recon?.nextGate?.date)}.`, '');
    L.push('DECISION NEEDED FROM YOU'); P.decisionsNeeded.filter((d) => /CEO/.test(d.level || '')).forEach((d) => L.push(`- ${d.title} (by ${fmtShort(d.due)}). Recommendation: ${d.ask}`)); L.push('');
    L.push('FOR AWARENESS (handled at steering)'); P.decisionsNeeded.filter((d) => !/CEO/.test(d.level || '')).forEach((d) => L.push(`- ${d.title} — ${d.level}`)); L.push('');
    L.push(`TOP RISK: ${risks[0].title} (${risks[0].owner}). Mitigation: ${risks[0].mitigation}`);
    return L.join('\n');
  }
  if (aud === 'team') {
    L.push(`DELIVERY TEAM — THIS WEEK (${fmtD(P.meta.asOf)})`, '');
    L.push('UPDATES OWED'); active.filter(updateOverdue).forEach((i) => L.push(`- ${i.code} ${i.name} — ${i.owner} (last update ${fmtShort(latestUpdate(i).week)})`)); if (!active.some(updateOverdue)) L.push('- None'); L.push('');
    L.push('GATES IN THE NEXT 21 DAYS'); active.filter((i) => daysUntil(i.nextGate.date) <= 21).forEach((i) => { L.push(`- ${i.code} ${i.nextGate.name} on ${fmtShort(i.nextGate.date)}`); i.nextGate.criteria.forEach((c) => L.push('    ☐ ' + c)); }); L.push('');
    L.push('BLOCKED DEPENDENCIES'); P.crossDeps.edges.filter((e) => e.status === 'blocked').forEach((e) => L.push(`- ${(S.init[e.to]?.code || e.to)}: ${e.label}`));
    return L.join('\n');
  }
  L.push(`FRONTIER PORTFOLIO — STEERING UPDATE (${fmtD(P.meta.asOf)})`, `${P.meta.scenario}. Illustrative portfolio; not Fazz internal data.`, '');
  L.push(`HEADLINE: ${active.length} active · ${active.filter((i) => i.rag === 'red').length} red · ${active.filter((i) => i.rag === 'amber').length} amber · +${M.total}d gate slip (${M.extPct}% external) · ${M.onTime}/${active.length} updates on time.`, '');
  L.push('DECISIONS NEEDED'); P.decisionsNeeded.forEach((d, n) => L.push(`${n + 1}. [${d.level}] ${d.title} (due ${fmtShort(d.due)}) — ${d.ask}`)); L.push('');
  L.push('STATUS'); active.forEach((i) => L.push(`[${i.rag.toUpperCase()}${i.ragLastWeek && i.ragLastWeek !== i.rag ? ' from ' + i.ragLastWeek : ''}] ${i.code} ${i.name} — ${i.nextGate.name} ${fmtShort(i.nextGate.date)}${slipDays(i) > 0 ? ` (+${slipDays(i)}d, ${i.nextGate.slipCause})` : ''}. ${latestUpdate(i)?.summary || ''}`)); L.push('');
  L.push('TOP RISKS'); risks.slice(0, 4).forEach((r) => L.push(`- ${r.id} ${r.title} (${r.likelihood}×${r.impact}) — ${r.owner}; trigger: ${r.trigger}`)); L.push('');
  L.push('REGULATORY CHANGES IN PROGRESS'); P.regImpacts.filter((r) => r.stage < 5).forEach((r) => L.push(`- ${r.id} ${r.regulator}: ${r.obligation} — ${r.owner}, due ${fmtShort(r.due)}`)); L.push('');
  L.push('EXTERNAL SIGNALS THIS WEEK'); sigs.forEach((s) => L.push(`- ${fmtShort(s.date)} ${s.title} [${[...s.regs, ...s.links.map((x) => (S.init[x]?.code || x))].join(', ')}]`)); if (!sigs.length) L.push('- None linked to the portfolio.');
  return L.join('\n');
}
function initText(id) {
  const i = S.init[id], u = latestUpdate(i);
  const raid = S.P.raid.filter((r) => r.initiative === id && r.status !== 'Closed');
  return [`${i.code} ${i.name} — ${i.rag.toUpperCase()}${i.ragLastWeek && i.ragLastWeek !== i.rag ? ' (was ' + i.ragLastWeek + ')' : ''}`, `Stage: ${i.stage} · ${i.progress}% of milestones complete · Owner: ${i.owner}`, '', u ? `This week: ${u.summary}` : '', u ? `Next: ${u.next}` : '', '', `Next gate: ${i.nextGate.name} on ${fmtD(i.nextGate.date)} (${daysUntil(i.nextGate.date)} days)${slipDays(i) > 0 ? ` — +${slipDays(i)} days vs baseline ${fmtShort(i.nextGate.baseline)} (${i.nextGate.slipCause}: ${i.nextGate.slipReason})` : ' — on baseline'}`, ...i.nextGate.criteria.map((c) => '  ☐ ' + c), '', i.blocker ? `Blocker: ${i.blocker}` : 'Blocker: none', '', 'Open RAID:', ...(raid.length ? raid.map((r) => `- ${r.id} ${r.title} — ${r.owner}; ${r.mitigation}`) : ['- none']), '', `Ask: ${(u && u.ask) || (S.P.decisionsNeeded.find((d) => d.initiative === id) || {}).ask || 'No decision needed this week.'}`].filter((x, k, arr) => !(x === '' && arr[k - 1] === '')).join('\n');
}

V.report = (q) => {
  const P = S.P, active = activeInits(), M = portfolioMetrics();
  const aud = q.get('for') || 'steering';
  const seg = `<div class="seg" role="group" aria-label="Audience">${[['ceo', 'CEO one-pager'], ['steering', 'Steering (BU leaders)'], ['team', 'Delivery team']].map(([k, l]) => `<button data-q="for=${k}" aria-pressed="${aud === k}">${l}</button>`).join('')}</div>`;
  const head = (eyebrow, title, who) => `<div class="rhead"><div><p class="eyebrow">${eyebrow}</p><h1 style="font-size:24px">${title}</h1></div><div class="small muted" style="text-align:right">${esc(P.meta.scenario)}<br>${who}</div></div><p class="note" style="margin-top:14px">${esc(P.meta.disclaimer)}</p>`;
  const risks = P.raid.filter((r) => r.type === 'Risk').sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact);
  let body = '';
  if (aud === 'ceo') {
    const ceoDec = P.decisionsNeeded.filter((d) => /CEO/.test(d.level || '')), other = P.decisionsNeeded.filter((d) => !/CEO/.test(d.level || ''));
    const byTrack = (t) => { const a = active.filter((i) => i.track === t); return `${a.length} initiatives · ${a.filter((i) => i.rag === 'green').length} green, ${a.filter((i) => i.rag === 'amber').length} amber, ${a.filter((i) => i.rag === 'red').length} red`; };
    body = `${head('Frontier portfolio · CEO brief', 'Month to ' + esc(fmtD(P.meta.asOf)), 'From the PMO · 2-minute read')}
    <div class="kpis k4" style="margin-top:16px"><div class="kpi"><div class="v">${active.length}</div><div class="l">active initiatives</div></div><div class="kpi ${active.some((i) => i.rag === 'red') ? 'alert' : ''}"><div class="v">${active.filter((i) => i.rag === 'red').length}</div><div class="l">red (external dependency)</div></div><div class="kpi warn"><div class="v">+${M.total}d</div><div class="l">gate slip, ${M.extPct}% external</div></div><div class="kpi"><div class="v">${ceoDec.length}</div><div class="l">decision for you</div></div></div>
    <h2>The one decision we need from you</h2>${ceoDec.map((d) => `<div class="decision" style="border-left-color:var(--red)"><h3>${esc(d.title)} — by ${esc(fmtShort(d.due))}</h3><p class="ask"><b>Recommendation:</b> ${esc(d.ask)}</p><div class="meta">Why it matters: ${esc(d.impact)}</div></div>`).join('')}
    <h2>Where we are</h2><ul><li class="small"><b>Stablecoin rails:</b> ${byTrack('rails')}. The collections cohort (R1) has moved to amber because a bank partner SLA is late; the PMO has a fallback cohort ready.</li><li class="small"><b>Practical AI:</b> ${byTrack('ai')}. Reconciliation triage (A1) shows a 36% handling-time reduction in its shadow pilot, with zero automatic postings. Scale decision ${esc(fmtShort(S.init.recon?.nextGate?.date))}.</li><li class="small"><b>Regulation:</b> MAS stablecoin amendments and the expected OJK regulation are mapped to specific gates, so neither can surprise a launch.</li></ul>
    <h2>Top risk</h2><p class="small"><b>${esc(risks[0].title)}</b> — owner ${esc(risks[0].owner)}. ${esc(risks[0].mitigation)}.</p>
    <h2>Handled at steering (for awareness)</h2><ul>${other.map((d) => `<li class="small">${esc(d.title)} <span class="muted">— ${esc(d.level)}, due ${esc(fmtShort(d.due))}</span></li>`).join('')}</ul>`;
  } else if (aud === 'team') {
    const owed = active.filter(updateOverdue), soon = active.filter((i) => daysUntil(i.nextGate.date) <= 21);
    body = `${head('Frontier portfolio · delivery team', 'This week: ' + esc(fmtD(P.meta.asOf)), 'For initiative owners and leads')}
    <h2>1 · Updates owed (due Monday, 5 minutes)</h2>${owed.length ? `<ul>${owed.map((i) => `<li class="small"><b>${esc(i.code)} ${esc(i.name)}</b> — ${esc(i.owner)}. Last update ${esc(fmtShort(latestUpdate(i).week))}.</li>`).join('')}</ul>` : '<p class="small">All updates are in.</p>'}<p class="tiny muted">Format: health · what changed · next step · ask. The PMO turns these into the steering report and CEO brief, so nobody writes status twice.</p>
    <h2>2 · Gates in the next 21 days</h2>${soon.map((i) => `<div style="margin:10px 0"><b class="small">${esc(i.code)} · ${esc(i.nextGate.name)} — ${esc(fmtShort(i.nextGate.date))}</b> ${slipPill(i)}<ul class="checklist" style="margin-top:4px">${i.nextGate.criteria.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>`).join('') || '<p class="small">No gates in the next three weeks.</p>'}
    <h2>3 · Blocked — PMO is escalating</h2><ul>${P.crossDeps.edges.filter((e) => e.status === 'blocked').map((e) => `<li class="small"><b>${esc((S.init[e.to]?.code || e.to))}</b> waiting on ${esc(P.crossDeps.external.find((x) => x.id === e.from)?.name || e.from)} — ${esc(e.label)}</li>`).join('')}</ul>
    <h2>4 · Regulatory actions assigned</h2><ul>${P.regImpacts.filter((r) => r.stage < 5).map((r) => `<li class="small"><b>${esc(r.id)}</b> ${esc(r.obligation)} <span class="muted">— ${esc(r.owner)}, due ${esc(fmtShort(r.due))}</span></li>`).join('')}</ul>`;
  } else {
    const sigs = S.signals.filter((s) => !s.noise && s.age <= 7 && (s.links.length || s.regs.length)).sort((a, b) => b.score - a.score).slice(0, 5);
    body = `${head('Frontier portfolio · steering update', 'Week ending ' + esc(fmtD(P.meta.asOf)), 'Prepared by the PMO')}
    <div class="kpis k4" style="margin-top:16px"><div class="kpi"><div class="v">${active.length}</div><div class="l">active initiatives</div></div><div class="kpi alert"><div class="v">${active.filter((i) => i.rag === 'red').length} / ${active.filter((i) => i.rag === 'amber').length}</div><div class="l">red / amber</div></div><div class="kpi warn"><div class="v">+${M.total}d</div><div class="l">gate slip (${M.extPct}% external)</div></div><div class="kpi"><div class="v">${P.decisionsNeeded.length}</div><div class="l">decisions needed</div></div></div>
    <h2>1 · Decisions needed</h2><ol style="padding-left:18px;margin:0">${P.decisionsNeeded.map((d) => `<li style="margin:6px 0"><b>${esc(d.title)}</b> ${levelPill(d.level)} — due ${esc(fmtShort(d.due))}<br><span class="small">${esc(d.ask)} <span class="muted">Impact: ${esc(d.impact)}</span></span></li>`).join('')}</ol>
    <h2>2 · Portfolio status</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Initiative</th><th>Status</th><th>Trend</th><th>Next gate</th><th>This week</th></tr></thead><tbody>${active.map((i) => `<tr><td class="small"><span class="code">${esc(i.code)}</span> ${esc(i.name)}</td><td>${ragDot(i.rag)}<div>${trend(i)}</div></td><td>${healthStrip(i)}</td><td class="small" style="white-space:nowrap">${esc(fmtShort(i.nextGate.date))}<div>${slipPill(i)}</div></td><td class="small">${updateOverdue(i) ? '<span class="pill red">update overdue</span> ' : ''}${esc(latestUpdate(i)?.summary || '—')}</td></tr>`).join('')}</tbody></table></div>
    <h2>3 · Top risks</h2><ul>${risks.slice(0, 4).map((r) => `<li class="small"><b>${esc(r.title)}</b> (${r.likelihood}×${r.impact}) — ${esc(r.owner)}. <span class="muted">${esc(r.mitigation)}</span></li>`).join('')}</ul>
    <h2>4 · Regulatory changes → impact</h2>${regImpactLog(true)}
    <h2>5 · External signals this week</h2><ul>${sigs.map((s) => `<li class="small">${esc(fmtShort(s.date))} · <a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener">${esc(s.title)}</a> <span class="muted">→ ${[...s.regs, ...s.links.map((x) => (S.init[x]?.code || x))].map(esc).join(', ')}</span></li>`).join('') || '<li class="small muted">No signals linked to the portfolio this week.</li>'}</ul>`;
  }
  return `<div class="row no-print" style="justify-content:space-between;margin-bottom:14px;align-items:flex-end"><div><p class="eyebrow">Executive visibility</p><h1>Reports by audience</h1><p class="lede">One set of weekly updates from owners, three outputs. The CEO gets decisions and one risk; steering gets the full picture; teams get what is owed and what is blocked.</p></div><div class="row">${seg}<button class="btn" data-act="copyreport" data-aud="${aud}">Copy as email</button><button class="btn primary" data-act="print">Print / PDF</button></div></div>
  <article class="report">${body}</article>`;
};

V.plan = () => {
  const P = S.P, m = P.meta;
  const links = [m.deckUrl && `<a class="btn primary" href="${esc(m.deckUrl)}" target="_blank" rel="noopener">Strategy deck</a>`, m.cvUrl && `<a class="btn" href="${esc(m.cvUrl)}" target="_blank" rel="noopener">CV</a>`, m.researchUrl && `<a class="btn" href="${esc(m.researchUrl)}">Research workspace</a>`].filter(Boolean).join('');
  return `<div class="page-head"><div><p class="eyebrow">What the PMO offers</p><h1>A PMO the CEO, executives and teams actually want</h1><p class="lede">The PMO's job is not to collect status. It is to make decisions arrive early, keep dependencies from becoming surprises, and give teams their time back. This is the offer, the rhythm that delivers it, and how I would start.</p></div><div class="row">${links}</div></div>
  <div class="grid g3">${P.pmoOffer.map((o) => `<section class="card offer"><p class="eyebrow">${esc(o.audience)} · ${esc(o.cadence)}</p><h2>${esc(o.promise)}</h2><ul class="ticks small" style="margin-top:10px">${o.gets.map((g) => `<li>${esc(g)}</li>`).join('')}</ul><p class="tiny muted" style="margin:10px 0 0"><b>What we ask:</b> ${esc(o.ask)}</p></section>`).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Operating rhythm', `<table class="tbl"><tbody>${P.rhythm.map((r) => `<tr><td class="small" style="white-space:nowrap"><b>${esc(r.when)}</b></td><td class="small">${esc(r.what)}</td><td class="small muted">${esc(r.who)}</td></tr>`).join('')}</tbody></table>`, 'one input, three outputs')}
    ${card('How the PMO measures itself', `<ul class="ticks small">${P.pmoKpis.map((k) => `<li>${esc(k)}</li>`).join('')}</ul><p class="tiny muted" style="margin:8px 0 0">These are computed live on this dashboard from the scenario data: slip attribution, update compliance and open regulatory impacts appear on the overview.</p>`)}
  </div>
  <h2 style="margin:26px 0 12px">First 90 days</h2>
  <div class="grid g3">${P.plan90.map((p) => `<section class="card phase"><p class="eyebrow">${esc(p.phase)}</p><h2>${esc(p.title)}</h2><ul>${p.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    ${card('How this maps to the job description', `<table class="tbl jd"><thead><tr><th>The role asks for</th><th>Shown here (working, not slides)</th></tr></thead><tbody>${[
      ['Lead frontier execution: AI integration and stablecoin payment rails', 'Initiatives with stage gates, baseline vs forecast and a fully worked stablecoin-collections flagship', '#/initiative/collect'],
      ['Cross-functional orchestration across BU, Product, Engineering, Legal & Compliance, Ops', 'Dependency map, RACI, and one set of weekly updates turned into CEO, steering and team reports', '#/deps'],
      ['Commercial acumen and frontier opportunity spotting', 'Ideas bank: market opportunities from signals, research and benchmarking, RICE-scored with strategic fit and regulatory complexity, backed by evidence and case studies, promotable to an initiative', '#/ideas'],
      ['Executive visibility on the competitive landscape', 'Company profiles and battlecards, strategic-moves board, unusual-activity alerts and a weekly digest ready for email', '#/digest'],
      ['Operations and customer outcomes', 'Review tickets: every Fazz 1–2★ app comment is its own ticket — type, priority, owner, linked bug, suggested reply, Jira-ready text and bulk triage', '#/tickets'],
      ['Process & workflow transformation with AI', 'AI pipeline with measured baselines; this platform itself automates intelligence: collectors, AI-written regulation summaries, an MCP server for agents', '#/ai'],
      ['Infrastructure delivery: minting, settlement, on/off-ramp, custody', 'Acceptance matrix for mint/settle/off-ramp/custody, plus live status of Circle, Paxos, Coinbase, Fireblocks and payment peers', '#/status'],
      ['Governance & risk: milestones, regulatory bottlenecks, local compliance', 'Regulations: every OJK/BI rule in plain English, what is changing, change → impact chain; RAID with triggers', '#/library'],
      ['Executive visibility: reporting, dependency tracking, milestone updates', 'Executive briefing in 60 seconds, CEO one-pager, steering report', '#/'],
      ['AI application potential (LLM workflows, automation, productivity)', 'Ask-AI from official sources, AI regulation summaries in the data pipeline, agents connected through MCP with audited writes', '#/connect'],
      ['Web3 infrastructure: stablecoin rails, settlement, on/off-ramps', 'Research library on stablecoins and tokenised cash; ecosystem news on issuers, rails and competitors', '#/research'],
      ['Familiarity with Bank Indonesia, OJK and MAS', 'Regulation library and rule-making calendar for BI, OJK, MAS and FATF', '#/regulators'],
      ['Commercial acumen; enterprise AI adoption', 'Customer voice for Fazz vs 14 competitors; team edition with work-email sign-in, roles and audit log', '#/apps'],
    ].map(([a, b2, h]) => `<tr><td class="small"><b>${a}</b></td><td class="small"><a href="${h}">${b2} →</a></td></tr>`).join('')}</tbody></table>`)}
    ${card('How it is built', `<ul class="ticks small"><li>Static site on GitHub Pages: no server, no runtime AI API, no credentials</li><li>Live public evidence refreshed about every 30 minutes by a GitHub Actions collector (163 sources: company newsrooms, crypto-exchange announcement feeds, industry media, Google News, regulator pages)</li><li>Signals scored and linked to initiatives and regulators in the browser</li><li>Regulator source pages fingerprinted on every run; changes go through a detect → assess → obligation → control chain</li><li>Portfolio, updates, RAID and plans are curated scenario data, clearly labelled</li></ul><p class="tiny muted" style="margin:8px 0 0">${esc(m.disclaimer)}</p>`)}
  </div>`;
};

// ---------- router ----------
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const view = parts[0] || 'briefing';
  return { view: V[view] ? view : 'overview', arg: parts[1], q: new URLSearchParams(qs || '') };
}
function setQuery(patch) {
  const r = route();
  for (const [k, v] of Object.entries(patch)) { if (v === '' || v == null) r.q.delete(k); else r.q.set(k, v); }
  const base = '#/' + (r.view === 'briefing' ? '' : r.view) + (r.arg ? '/' + r.arg : '');
  const s = r.q.toString();
  history.replaceState(null, '', base + (s ? '?' + s : ''));
  render(true);
}

function renderChrome(r) {
  const badges = { newSignals: S.signals.filter((s) => s.isNew && !s.noise && (s.links.length || s.regs.length)).length, regChanges: regChangesPending().length, newRegs: (S.regIndex?.items || []).filter((x) => x.origin === 'collected' && x.relevance !== 'other' && (Date.now() - new Date(x.firstSeenAt)) / 864e5 <= 7).length };
  const active = r.view === 'initiative' ? 'portfolio' : r.view === 'regulators' ? 'library' : r.view === 'company' ? 'ecosystem' : r.view;
  const wsLabel = S.workspaceSource === 'team' || S.workspaceSource === 'team-empty' ? 'Workspace · shared' : 'Workspace · example data';
  $('#nav').innerHTML = NAV.map((n) => n.grp ? `<div class="grp">${n.ws ? wsLabel : n.grp}</div>` : `<a href="${n.href}" ${active === n.id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24">${I[n.id]}</svg>${n.label}${n.badge && badges[n.badge] ? `<span class="badge">${badges[n.badge]}</span>` : ''}</a>`).join('');
  const m = S.P.meta;
  const intel = INTEL_VIEWS.has(r.view) || r.view === 'connect' || r.view === 'admin';
  const team = S.team?.mode === 'team';
  const sc = $('#scenario');
  sc.className = 'scenario ' + (intel ? 'live-bar' : team && S.workspaceSource === 'team' ? 'team-bar' : '');
  const stratView = r.view === 'strategy' || (r.view === 'ideas' && r.arg && (S.strategy?.ideas || []).some((x) => x.id === decodeURIComponent(r.arg)));
  if (stratView) { sc.className = 'scenario team-bar'; sc.innerHTML = `<b>Strategy workspace</b><span class="long">Your Open Capital Network plan (candidate strategy deck, Nov 2026) as working records. Edits ${team ? 'are shared with your team and audited' : 'are saved in this browser; the team edition shares them and keeps an audit trail'}. Targets, partners and timing are assumptions until confirmed.</span><span class="short">Strategy workspace · edits ${team ? 'shared' : 'saved in this browser'}</span>`; } else
  sc.innerHTML = intel
    ? `<b>Live public data</b><span class="long">Collected automatically from official regulators, company newsrooms, news feeds, app stores and status pages. Every item links to its source and shows when it was retrieved.${team ? ' Signed in as ' + esc(S.team.me.email) + '.' : ''}</span><span class="short">Live public data · every item sourced</span>`
    : team && S.workspaceSource === 'team'
      ? `<b>Shared workspace</b><span class="long">Records created by your team, signed in as ${esc(S.team.me.email)} (${esc(S.team.me.role)}). Every change is audited.</span><span class="short">Shared workspace · ${esc(S.team.me.email)}</span>`
      : `<b>Example workspace</b><span class="long">${esc(m.disclaimer)} In the team edition these pages hold your team's own records.</span><span class="short">Example data · illustrative, not Fazz data</span>`;
  $('#side-foot').innerHTML = `Candidate work sample for <b style="color:#e6f2f0">${esc(m.role)}</b><br>${esc(m.candidate)}${m.researchUrl ? `<br><a href="${esc(m.researchUrl)}">Research workspace →</a>` : ''}`;
  const names = { strategy: 'Open Capital Network', ideas: 'Ideas bank', tickets: 'Review tickets', digest: 'Weekly digest', company: 'Company profile', aiops: 'AI operations', ecosystem: 'Ecosystem news', briefing: 'Executive briefing', library: 'Regulations', apps: 'Customer voice', status: 'Service status', research: 'Research library', connect: 'Connect AI (MCP)', admin: 'Members & audit', overview: 'Portfolio overview', portfolio: 'Portfolio', signals: 'Signals', regulators: 'Regulations › What\'s changing', raid: 'RAID & gates', ai: 'AI pipeline', report: 'Reports by audience', plan: 'PMO offer & 90 days', deps: 'Dependencies' };
  $('#crumbs').innerHTML = r.view === 'ideas' && r.arg ? `<a href="#/ideas">Ideas bank</a> / <b>${esc(decodeURIComponent(r.arg))}</b>` : r.view === 'tickets' && r.arg ? `<a href="#/tickets">Review tickets</a> / <b>${esc(decodeURIComponent(r.arg))}</b>` : r.view === 'company' && r.arg ? `<a href="#/ecosystem">Ecosystem news</a> / <b>${esc(decodeURIComponent(r.arg))}</b>` : r.view === 'library' && r.arg ? `<a href="#/library">Regulation library</a> / <b>${esc(S.regIndex?.items?.find((x) => x.id === r.arg)?.code || 'Regulation')}</b>` : r.view === 'apps' && r.arg ? `<a href="#/apps">Customer voice</a> / <b>${esc(S.apps?.apps?.find((x) => x.id === r.arg)?.name || 'App')}</b>` : r.view === 'research' && r.arg ? `<a href="#/research">Research library</a> / <b>Report</b>` : r.view === 'status' && r.arg ? `<a href="#/status">Service status</a> / <b>${esc(S.status?.services?.find((x) => x.id === r.arg)?.name || '')}</b>` : r.view === 'initiative' && S.init[r.arg] ? `<a href="#/portfolio">Portfolio</a> / <b>${esc(S.init[r.arg].code)} ${esc(S.init[r.arg].name)}</b>` : `<b>${names[r.view]}</b>`;
  const lc = lastCollection();
  $('#top-r').innerHTML = `${team ? `<span class="pill accent" title="Signed in">${esc(S.team.me.email)} · ${esc(S.team.me.role)}</span>` : '<a class="pill out" href="#/connect" title="Public, read-only edition">Public edition</a>'}<span class="live" title="Public evidence collection">● <span>Live data </span>${esc(ago(lc.at))}</span><button class="btn sm" id="theme" aria-label="Toggle colour theme">◐</button>`;
}

// Drill-down drawer: chart and word-cloud clicks open their detail in a slide-over panel.
const DRAWER_TARGETS = new Set(['topic-results', 'day-results', 'eco-results', 'term-results', 'idea-results', 'plan-results']);
const drawer = document.getElementById('drawer');
function syncDrawer() {
  const id = drawer.dataset.target;
  const src = id && document.getElementById(id);
  if (!src || !src.innerHTML.trim()) { if (drawer.open) drawer.close('empty'); return; }
  drawer.innerHTML = `<div class="dr-h"><span class="eyebrow">Details</span><button class="btn sm" data-act="drawer-close" aria-label="Close details">✕ Close</button></div><div class="dr-b">${src.innerHTML}</div>`;
  if (!drawer.open) drawer.showModal();
}
drawer.addEventListener('close', () => {
  const keys = (drawer.dataset.keys || '').split(',').filter(Boolean);
  drawer.dataset.target = '';
  if (drawer.returnValue !== 'nav' && keys.length) setQuery(Object.fromEntries(keys.map((k) => [k, ''])));
  drawer.returnValue = '';
});
drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.close(); });

function render(keepScroll) {
  const r = route();
  renderChrome(r);
  const y = scrollY;
  $('#main').innerHTML = V[r.view](r.q, r.arg);
  document.title = ($('#crumbs').textContent || 'Overview') + ' · Frontier Control Tower';
  if (keepScroll) scrollTo(0, y); else { scrollTo(0, 0); }
  $('#side').classList.remove('open');
  if (!keepScroll && drawer.open) drawer.close('nav'); // navigation: drop the old panel, then reopen if the new URL has a drill-down
  if (drawer.open) syncDrawer();
  else {
    // A shared link that already contains a drill-down (e.g. ?topic=Payments) opens its panel too.
    const KEYS = { 'topic-results': 'topic', 'day-results': 'day', 'eco-results': 'co,day,ev', 'term-results': 'term,side', 'idea-results': 'sel', 'plan-results': 'ws,ph' };
    const hit = [...DRAWER_TARGETS].find((id) => document.getElementById(id)?.innerHTML.trim());
    if (hit) { drawer.dataset.target = hit; drawer.dataset.keys = KEYS[hit]; syncDrawer(); }
  }
}

function openModal(title, text) {
  const d = $('#modal');
  d.innerHTML = `<div class="mh"><h2>${esc(title)}</h2><button class="btn sm" data-act="close">Close</button></div><div class="mb"><textarea readonly>${esc(text)}</textarea><div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn primary" data-act="copymodal">Copy</button></div></div>`;
  d.showModal();
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); } catch { toast('Copy failed — select the text manually'); } }

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-q],[data-tri],[data-act],[data-rev],tr[data-href]');
  if (!t) return;
  if (t.matches('tr[data-href]')) { if (!e.target.closest('a,input,select,button,label,textarea')) location.hash = t.dataset.href; return; }
  if (t.dataset.q) {
    // In-place filter: keep the page position, then bring the results into view.
    const patch = {};
    for (const pair of t.dataset.q.split('&')) { const [k, v] = pair.split('='); patch[k] = decodeURIComponent(v) === 'all' ? '' : decodeURIComponent(v); }
    const inDrawer = !!t.closest('#drawer');
    const id = t.dataset.scroll;
    if (inDrawer && !DRAWER_TARGETS.has(id)) drawer.close('nav');
    setQuery(patch);
    if (DRAWER_TARGETS.has(id)) { drawer.dataset.keys = Object.keys(patch).join(','); drawer.dataset.target = id; syncDrawer(); return; }
    const target = id && document.getElementById(id);
    if (target) requestAnimationFrame(() => { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); target.classList.add('flash'); setTimeout(() => target.classList.remove('flash'), 900); });
    return;
  }
  if (t.dataset.tri) { if (S.team?.mode === 'team') { C.teamApi.setTriageShared(t.dataset.tri, t.dataset.v).then(() => render(true)); return; } setTriage(t.dataset.tri, t.dataset.v); if (t.dataset.v === 'raid') toast('Marked for the RAID log — add owner and trigger at the weekly review'); render(true); return; }
  if (t.dataset.rev) { const rev = store.get('regReviewed', {}); rev[t.dataset.rev] = new Date().toISOString(); store.set('regReviewed', rev); toast('Change marked as reviewed'); render(true); return; }
  const a = t.dataset.act;
  if (a === 'print') window.print();
  if (a === 'copyreport') copy(execText(t.dataset.aud));
  if (a === 'update') openModal('Exec update · ' + S.init[t.dataset.id].code, initText(t.dataset.id));
  if (a === 'close') $('#modal').close();
  if (a === 'triage-reset') { store.set('triage', {}); toast('Triage cleared'); render(true); }
  if (a === 'drawer-close') drawer.close();
  if (a === 'copymodal') copy($('#modal textarea').value);
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.qk; if (!k) return;
  setQuery({ [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : (e.target.value === 'all' ? '' : e.target.value) });
});
let st;
document.addEventListener('input', (e) => {
  if (e.target.dataset?.qk !== 'q') return;
  clearTimeout(st); const v = e.target.value;
  st = setTimeout(() => { setQuery({ q: v }); const i = $('input[data-qk=q]'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 250);
});
document.addEventListener('click', (e) => {
  if (e.target.closest('#theme')) {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; store.set('theme', next);
  }
  if (e.target.closest('#menu')) { const s = $('#side'); s.classList.toggle('open'); $('#menu').setAttribute('aria-expanded', s.classList.contains('open')); }
});
window.addEventListener('hashchange', () => render(false));

// Shared context for the intelligence and team modules.
const C = { V, S, esc, fmtD, fmtShort, ago, card, store, toast, setQuery, sigRow, openModal, copy, render, statusPill, initChip, lastCollection, isoDay, teamApi: null };
const intelApi = registerIntel(C);
C.market = registerMarket(C, intelApi);
C.work = registerWork(C, intelApi);
C.strategy = registerStrategy(C, intelApi);

(async () => {
  const th = store.get('theme', null); if (th) document.documentElement.dataset.theme = th;
  try {
    await load();
    C.teamApi = registerTeam(C);
    await C.teamApi.detect();
    if (S.team.mode === 'team') { C.teamApi.applyWorkspace(); }
    render(false);
    // Re-pull live evidence every 5 minutes while the tab is open.
    setInterval(async () => {
      const [news, monitor] = await Promise.all([getJSON('../data/news.json', true), getJSON('../data/public-monitor.json', true)]);
      if (news) S.news = news; if (monitor) S.monitor = monitor;
      S.signals = buildSignals(); S.coSet = new Set((S.news.coverage || []).map((c) => c.name)); render(true);
    }, 5 * 60 * 1000);
  } catch (err) {
    $('#main').innerHTML = `<div class="empty">The portfolio data could not be loaded (${esc(err.message)}).</div>`;
  }
})();
