// Live intelligence views: briefing, regulation library, apps & competitors, service status, research.
// Every number on these pages comes from a public source collected by the GitHub Actions job,
// shown with its source link and retrieval time. Nothing here is example data.

export function registerIntel(C) {
  const { V, S, esc, fmtD, fmtShort, ago, card, store, toast, setQuery, sigRow, openModal, copy } = C;
  const DAY = 864e5;
  const daysAgo = (d) => (d ? (Date.now() - new Date(String(d).length === 10 ? d + 'T12:00:00' : d)) / DAY : 9999);
  const num = (n, d = 0) => (n == null ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }));
  const compact = (n) => (n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(n));
  const pct = (x) => (x == null ? '—' : Math.round(x * 100) + '%');
  const src = (label, url, at) => `<span class="src">Source: ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>` : esc(label)}${at ? ` · retrieved ${esc(ago(at))}` : ''}</span>`;
  const askAI = (prompt) => 'https://claude.ai/new?q=' + encodeURIComponent(prompt);

  // ---------- regulation helpers ----------
  const REGS = () => S.regIndex?.items || [];
  const regById = (id) => REGS().find((r) => r.id === id);
  const regRefRe = /\b(POJK|SEOJK|PBI|PADG|PADK|PSN\d\d|PS-G\d\d|Payment Services Act|UU P2SK|P2SK)\b[^,.;:]{0,25}/i;
  // Link news to regulations: explicit instrument references, else regulator + shared topic words.
  function relatedNews(reg, limit = 6) {
    const reRegulator = { OJK: /\bOJK\b|Otoritas Jasa Keuangan/i, BI: /Bank Indonesia|\bBI\b/i, MAS: /\bMAS\b|Monetary Authority of Singapore/i, FATF: /FATF/i, Government: /Indonesia/i }[reg.regulator];
    const words = (reg.topics || []).flatMap((t) => ({ 'Payments': ['payment', 'qris', 'e-wallet', 'pembayaran'], 'Digital assets & crypto': ['crypto', 'kripto', 'stablecoin', 'digital asset', 'token'], 'Consumer protection': ['consumer', 'konsumen', 'scam', 'fraud'], 'AML / CFT': ['aml', 'laundering', 'scam', 'terror'], 'Fintech & innovation': ['fintech', 'sandbox', 'innovation', 'p2p'], 'Data & IT risk': ['data', 'cyber', 'outage'], 'Lending & financing': ['lending', 'loan', 'credit', 'pinjol'] }[t] || []));
    const code = (reg.code || '').replace(/\s+/g, ' ').trim();
    return S.signals.filter((s) => !s.noise && ((code.length > 5 && s.title.toLowerCase().includes(code.toLowerCase())) || (reRegulator && reRegulator.test(s.title + ' ' + s.entity) && words.some((w) => s.title.toLowerCase().includes(w))))).slice(0, limit);
  }
  const regAIPrompt = (r) => `You are helping a payments and stablecoin delivery team understand a regulation. Explain ${r.code || ''} "${r.title}" issued by ${r.regulator} (${r.jurisdiction || ''}). Official page: ${r.url}${(r.documents || []).length ? '. Documents: ' + r.documents.map((d) => d.label + ' ' + d.url).join(', ') : ''}. ${r.summary ? 'Official summary (quoted' + (r.summaryLanguage === 'id' ? ', Indonesian' : '') + '): ' + r.summary.slice(0, 900) : ''}\n\nPlease cover: 1) what it requires in plain English, 2) who it applies to, 3) effective date and transition, 4) what a product/engineering/compliance team must do, 5) open questions to confirm with counsel. Read the official source; say clearly where you are unsure. This is not legal advice.`;

  // ---------- app helpers ----------
  const APPS = () => S.apps?.apps || [];
  const appNews = (a) => S.signals.filter((s) => !s.noise && (s.entityClean.toLowerCase() === a.name.toLowerCase() || new RegExp('\\b' + a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s.title))).slice(0, 6);
  const hist = (id) => (S.apps?.history || {})[id] || [];
  function spark(points, key, w = 120, h = 28) {
    const vals = points.map((p) => p[key]).filter((v) => v != null);
    if (vals.length < 2) return `<span class="tiny muted" title="Trend starts from the first collection">${vals.length ? '1 point' : '—'}</span>`;
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const d = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - 3 - ((v - lo) / span) * (h - 6)}`).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="trend"><polyline points="${d}" fill="none" stroke="var(--accent)" stroke-width="1.6"/></svg>`;
  }
  const delta = (points, key, digits = 2) => { const v = points.filter((p) => p[key] != null); if (v.length < 2) return ''; const d = v.at(-1)[key] - v[0][key]; if (Math.abs(d) < 10 ** -digits) return '<span class="tiny muted">±0</span>'; return `<span class="tiny" style="color:var(--${d > 0 ? 'green' : 'red'})">${d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(digits)}</span>`; };
  const ratingCell = (r) => (r == null ? '—' : `<b class="num">${Number(r).toFixed(2)}</b>`);
  const negCls = (x) => (x == null ? '' : x >= 0.4 ? 'red' : x >= 0.2 ? 'amber' : 'green');

  // ---------- status helpers ----------
  const indicatorPill = (i) => `<span class="pill ${{ none: 'green', minor: 'amber', major: 'red', critical: 'red', maintenance: 'blue' }[i] || ''}">${esc({ none: 'Operational', minor: 'Minor issue', major: 'Major issue', critical: 'Critical', maintenance: 'Maintenance' }[i] || i || 'unknown')}</span>`;

  // =====================================================================
  V.briefing = () => {
    const news7 = S.signals.filter((s) => !s.noise && s.age <= 7);
    const linked = news7.filter((s) => s.links.length || s.regs.length).sort((a, b) => b.score - a.score).slice(0, 6);
    const newRegs = REGS().filter((r) => r.origin === 'collected' && daysAgo(r.firstSeenAt) <= 30).sort((a, b) => (a.relevance === 'other') - (b.relevance === 'other')).slice(0, 6);
    const relevantRegs = REGS().filter((r) => r.relevance !== 'other' && daysAgo(r.publishedAt || r.effectiveAt || r.firstSeenAt) <= 60).slice(0, 5);
    const fazz = APPS().filter((a) => a.group === 'Fazz');
    const movers = APPS().map((a) => ({ a, h: hist(a.id) })).filter((x) => x.h.length >= 2).map((x) => ({ ...x, d: (x.h.at(-1).rating || 0) - (x.h[0].rating || 0) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 4);
    const svc = S.status?.services || [];
    const svcIssues = svc.filter((s) => s.indicator && s.indicator !== 'none');
    const reports = (S.research?.items || []).slice(0, 3);
    const lc = C.lastCollection();
    return `<div class="page-head"><div><p class="eyebrow">Live intelligence · ${esc(fmtD(new Date().toISOString().slice(0, 10)))}</p><h1>Executive briefing</h1><p class="lede">What changed in the outside world this week, from live public sources only: regulator publications, news, app-store performance of Fazz and competitors, partner and competitor service status, and research. Every item links to its source.</p></div><div class="row no-print"><a class="btn" href="#/connect">Connect an AI agent</a></div></div>
    <div class="kpis">
      <a class="kpi" href="#/signals"><div class="v">${news7.length}</div><div class="l">Headlines, 7 days<br><span class="tiny">${linked.length ? S.signals.filter((s) => !s.noise && s.age <= 7 && (s.links.length || s.regs.length)).length : 0} linked to regulators or initiatives</span></div></a>
      <a class="kpi ${newRegs.length ? 'warn' : ''}" href="#/library?sort=new"><div class="v">${REGS().filter((r) => r.origin === 'collected' && daysAgo(r.firstSeenAt) <= 30).length}</div><div class="l">New regulations, 30 days<br><span class="tiny">OJK & BI official lists</span></div></a>
      <a class="kpi" href="#/library"><div class="v">${REGS().length}</div><div class="l">Regulations indexed<br><span class="tiny">${REGS().filter((r) => r.summary).length} with official summary</span></div></a>
      <a class="kpi" href="#/apps"><div class="v">${fazz.length ? (fazz.reduce((s, a) => s + (a.rating || 0), 0) / fazz.length).toFixed(2) : '—'}</div><div class="l">Avg Play rating, Fazz apps<br><span class="tiny">vs ${APPS().filter((a) => a.group !== 'Fazz').length} competitors tracked</span></div></a>
      <a class="kpi ${svcIssues.length ? 'warn' : 'good'}" href="#/status"><div class="v">${svcIssues.length}/${svc.length}</div><div class="l">Providers reporting issues<br><span class="tiny">public status pages</span></div></a>
      <a class="kpi" href="#/research"><div class="v">${(S.research?.items || []).length}</div><div class="l">Research reports<br><span class="tiny">live PDF links, summarised</span></div></a>
    </div>
    <div class="split"><div class="stack">
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Signals that matter this week</h2><a class="small" href="#/signals?link=linked">All linked →</a></div>${linked.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No linked headlines in the last 7 days.</div>'}<div class="tiny muted" style="padding:10px 16px">${lc.ok}/${lc.total} feeds retrieved · last collection ${esc(ago(lc.at))}</div></section>
      ${card('New from regulators', `<div class="tbl-wrap"><table class="tbl"><tbody>${(newRegs.length ? newRegs : relevantRegs).map((r) => `<tr class="link" data-href="#/library/${esc(r.id)}"><td><span class="pill blue">${esc(r.regulator)}</span></td><td class="small"><b>${esc(r.code || '')}</b> ${esc(r.title)}<div class="tiny muted">${esc(r.type || '')}${r.effectiveAt ? ' · effective ' + esc(fmtD(r.effectiveAt)) : ''}${r.publishedAt ? ' · published ' + esc(fmtD(r.publishedAt)) : ''}</div></td><td>${(r.topics || []).slice(0, 2).map((t) => `<span class="pill out">${esc(t)}</span>`).join(' ')}</td></tr>`).join('') || '<tr><td class="empty">No new instruments in the last 30 days.</td></tr>'}</tbody></table></div>`, '<a href="#/library">Library →</a>')}
    </div><div class="stack">
      ${card('Fazz apps vs peers (Google Play, Indonesia)', `<table class="tbl"><tbody>${fazz.map((a) => { const peers = APPS().filter((p) => p.group !== 'Fazz' && p.segment === a.segment && p.rating); const avg = peers.length ? peers.reduce((s, p) => s + p.rating, 0) / peers.length : null; return `<tr class="link" data-href="#/apps/${esc(a.id)}"><td class="small"><b>${esc(a.name)}</b><div class="tiny muted">${esc(a.segment)}</div></td><td>${ratingCell(a.rating)}<div class="tiny muted">peers ${avg ? avg.toFixed(2) : '—'}</div></td><td class="small">${pct(a.sample?.negativeShare)} 1–2★<div class="tiny muted">newest ${a.sample?.n || 0}</div></td></tr>`; }).join('')}</tbody></table>${movers.length ? `<p class="tiny muted" style="margin:8px 0 0">Biggest rating moves since tracking began: ${movers.map((m) => `${esc(m.a.name)} ${m.d >= 0 ? '+' : ''}${m.d.toFixed(3)}`).join(' · ')}</p>` : '<p class="tiny muted" style="margin:8px 0 0">Rating trends build up from the first collection (one point per day).</p>'}`, '<a href="#/apps">Apps →</a>')}
      ${card('Partner & competitor status', `<div class="health">${svc.map((s) => `<div class="h"><a class="small" href="#/status">${esc(s.name)}</a>${indicatorPill(s.indicator)}</div>`).join('')}</div>`, '<a href="#/status">Status →</a>')}
      ${reports.length ? card('Research to read', reports.map((r) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><a class="small" href="#/research/${esc(r.id)}"><b>${esc(r.title)}</b></a><div class="tiny muted">${esc(r.publisher)} · ${esc(r.publishedAt || '')}</div></div>`).join(''), '<a href="#/research">Library →</a>') : ''}
    </div></div>`;
  };

  // =====================================================================
  V.library = (q, id) => {
    if (id) return regDetail(id);
    const all = REGS();
    const qs = (q.get('q') || '').trim().toLowerCase(), rg = q.get('reg') || 'all', tp = q.get('topic') || 'all', rel = q.get('rel') || 'all', sort = q.get('sort') || 'date';
    const terms = qs.split(/\s+/).filter(Boolean);
    let list = all.filter((r) => (rg === 'all' || r.regulator === rg) && (tp === 'all' || (r.topics || []).includes(tp)) && (rel === 'all' || (rel === 'relevant' ? r.relevance !== 'other' : r.relevance === rel)));
    if (terms.length) list = list.map((r) => { const hay = [r.code, r.number, r.title, r.summary, r.type, r.sector, (r.topics || []).join(' '), r.explanation?.plainEnglish].join(' ').toLowerCase(); const sc = terms.reduce((s, t) => s + (hay.includes(t) ? (String(r.title).toLowerCase().includes(t) || String(r.code).toLowerCase().includes(t) ? 3 : 1) : -99), 0); return { r, sc }; }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).map((x) => x.r);
    else if (sort === 'new') list = [...list].sort((a, b) => (b.firstSeenAt || '').localeCompare(a.firstSeenAt || ''));
    const topics = [...new Set(all.flatMap((r) => r.topics || []))].sort();
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
    const srcs = S.regIndex?.sources || [];
    return `<div class="page-head"><div><p class="eyebrow">Regulation library</p><h1>Every regulation, in one search</h1><p class="lede">Official OJK and Bank Indonesia publication lists are read automatically; each new instrument is added with its official abstract, effective date and PDF documents. The curated core set (MAS, OJK, BI, PDP, FATF) carries plain-English analyst explanations. Ask an AI to explain any rule from its official text.</p></div></div>
    <div class="kpis">${['OJK', 'BI', 'MAS', 'Government', 'FATF'].map((g) => `<a class="kpi" href="#/library?reg=${g}"><div class="v">${all.filter((r) => r.regulator === g).length}</div><div class="l">${esc({ OJK: 'OJK', BI: 'Bank Indonesia', MAS: 'MAS (Singapore)', Government: 'Indonesian statutes', FATF: 'FATF' }[g])}</div></a>`).join('')}<div class="kpi"><div class="v">${all.filter((r) => r.summary).length}</div><div class="l">With official summary or explanation</div></div></div>
    <div class="split"><section class="card flush">
      <div class="filters"><input type="search" placeholder="Search title, number, topic or summary (e.g. kripto, QRIS, stablecoin)" value="${esc(q.get('q') || '')}" data-qk="q" style="flex:1;min-width:220px">
        <select data-qk="reg" aria-label="Regulator">${opt('all', 'All regulators', rg)}${['OJK', 'BI', 'MAS', 'Government', 'FATF'].map((g) => opt(g, g, rg)).join('')}</select>
        <select data-qk="topic" aria-label="Topic">${opt('all', 'All topics', tp)}${topics.map((t) => opt(t, t, tp)).join('')}</select>
        <select data-qk="rel" aria-label="Relevance">${opt('all', 'All relevance', rel)}${opt('relevant', 'Relevant to payments / digital assets', rel)}${opt('core', 'Curated core', rel)}</select>
        <select data-qk="sort" aria-label="Sort">${opt('date', 'Newest by date', sort)}${opt('new', 'Newest added to index', sort)}</select><span class="small muted">${list.length} results</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Regulator</th><th>Instrument</th><th>Dates</th><th>Topics</th></tr></thead><tbody>
      ${list.slice(0, 150).map((r) => `<tr class="link" data-href="#/library/${esc(r.id)}"><td><span class="pill blue">${esc(r.regulator)}</span>${r.origin === 'curated' ? '<div class="tiny muted" style="margin-top:4px">curated</div>' : ''}</td><td class="small" style="min-width:260px"><b>${esc(r.code || '')}</b> ${esc(r.title)}<div class="tiny muted">${esc(r.type || '')}${r.sector ? ' · ' + esc(r.sector) : ''}${r.summary ? ' · summary available' : ''}</div></td><td class="small" style="white-space:nowrap">${r.publishedAt ? 'Pub. ' + esc(fmtD(r.publishedAt)) + '<br>' : ''}${r.effectiveAt ? 'Eff. ' + esc(fmtD(r.effectiveAt)) : ''}${!r.publishedAt && !r.effectiveAt ? '<span class="muted">' + esc(r.year || '—') + '</span>' : ''}</td><td>${(r.topics || []).slice(0, 3).map((t) => `<span class="pill out" style="margin:1px">${esc(t)}</span>`).join('')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No regulations match. Try the official databases on the right.</td></tr>'}
      </tbody></table></div>${list.length > 150 ? `<div class="empty">Showing 150 of ${list.length}. Narrow the search.</div>` : ''}
    </section><div class="stack">
      ${card('Collection status', `<div class="health">${srcs.map((s) => `<div class="h"><span class="small">${esc(s.regulator)} list</span>${C.statusPill(s.status === 'retrieved' ? 'on-track' : 'blocked').replace(/on track|blocked/, s.status)}</div><div class="tiny muted" style="margin:-2px 0 6px">${s.listed != null ? s.listed + ' listed · ' + s.new + ' new · ' : ''}${esc(ago(s.retrievedAt || s.attemptedAt))}</div>`).join('')}</div><p class="tiny muted" style="margin:8px 0 0">${esc(S.regIndex?.method || '')}</p>`, 'hourly')}
      ${card('Search the full official databases', `<ul class="ticks">${(S.regIndex?.officialSearch || []).map((o) => `<li><a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.label)} ↗</a></li>`).join('')}</ul><p class="tiny muted" style="margin:8px 0 0">For instruments published before monitoring started, use these; anything you add to the team workspace becomes searchable for everyone.</p>`)}
      ${card('Ask AI about regulation', `<p class="small" style="margin:0 0 8px">Each regulation page has an <b>Ask AI</b> button that opens Claude with the official source and quoted summary. Connected agents can also call <code>search_regulations</code> and <code>get_regulation</code> over MCP.</p><a class="btn sm" href="#/connect">Connect an AI agent →</a>`)}
    </div></div>`;
  };

  function regDetail(id) {
    const r = regById(id);
    if (!r) return '<div class="empty">Regulation not found. <a href="#/library">Back to the library</a></div>';
    const news = relatedNews(r);
    const ex = r.explanation;
    const notes = C.teamApi?.notesFor ? C.teamApi.notesFor('reg:' + r.id) : '';
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/library">Regulation library</a> · ${esc(r.regulator)} · ${esc(r.jurisdiction || '')}</p><h1>${esc(r.code ? r.code + ' — ' : '')}${esc(r.title)}</h1><p class="lede">${esc(r.type || '')}${r.sector ? ' · ' + esc(r.sector) : ''}${r.status ? ' · ' + esc(r.status) : ''}</p></div>
      <div class="row no-print"><a class="btn primary" href="${esc(askAI(regAIPrompt(r)))}" target="_blank" rel="noopener">Ask AI to explain ↗</a><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Official page ↗</a></div></div>
    <div class="kpis k4"><div class="kpi"><div class="l">Published</div><div class="v" style="font-size:18px">${esc(fmtD(r.publishedAt) || '—')}</div></div><div class="kpi"><div class="l">Effective</div><div class="v" style="font-size:18px">${esc(r.effectiveAt ? fmtD(r.effectiveAt) : '—')}</div></div><div class="kpi"><div class="l">Added to index</div><div class="v" style="font-size:18px">${esc(r.firstSeenAt ? fmtD(r.firstSeenAt.slice(0, 10)) : '—')}</div></div><div class="kpi"><div class="l">Topics</div><div style="margin-top:6px">${(r.topics || []).map((t) => `<span class="pill out" style="margin:1px">${esc(t)}</span>`).join('') || '—'}</div></div></div>
    <div class="split"><div class="stack">
      ${r.summary ? card(r.origin === 'curated' ? 'Plain-English summary' : 'Official summary (quoted)', `<p style="margin:0">${esc(r.summary)}</p><p class="tiny muted" style="margin:8px 0 0">${esc(r.summarySource || '')}${r.summaryLanguage === 'id' ? ' · Bahasa Indonesia · use Ask AI for an English explanation' : ''}</p>`) : card('Summary', '<p class="small muted" style="margin:0">The official page has not been summarised yet (enrichment runs hourly in batches). Open the official page or ask AI to read it.</p>')}
      ${ex ? card('Analyst explanation', `<p><b>Key points.</b></p><ul>${(ex.keyPoints || []).map((k) => `<li class="small">${esc(k)}</li>`).join('')}</ul><p class="small"><b>Delivery application.</b> ${esc(ex.application || '')}</p><p class="small"><b>Common misreading.</b> ${esc(ex.caution || '')}</p>${r.question ? `<p class="small"><b>Delivery question.</b> ${esc(r.question)}</p>` : ''}<p class="tiny muted">${esc(ex.basis || '')}</p>`) : ''}
      ${card('Documents', (r.documents || []).length ? `<ul class="ticks">${r.documents.map((d) => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)} (PDF) ↗</a></li>`).join('')}</ul>` : `<p class="small" style="margin:0"><a href="${esc(r.url)}" target="_blank" rel="noopener">Official source page ↗</a></p>`)}
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Related news</h2><span class="sub">same regulator + topic, or explicit reference</span></div>${news.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No related headlines in the current collection.</div>'}</section>
    </div><div class="stack">
      ${card('Linked workspace initiatives', (S.P.ruleLinks?.[r.id] || []).map(C.initChip).join(' ') || '<span class="small muted">Not linked to an initiative. In the team edition, link it from an initiative or add a note.</span>')}
      ${notes || card('Team notes', '<p class="small muted" style="margin:0">Notes and interpretations are shared in the team edition (email sign-in). <a href="#/connect">How it works →</a></p>')}
      ${card('Provenance', `<ul class="ticks small"><li>${r.origin === 'curated' ? 'Curated core instrument, reviewed' : 'Collected from the official publication list'}</li><li>Official page: <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(new URL(r.url).hostname)}</a></li>${r.enrichedAt ? `<li>Summary quoted ${esc(ago(r.enrichedAt))}</li>` : ''}</ul><p class="tiny muted" style="margin:8px 0 0">Not legal advice. Confirm applicability and commencement with counsel.</p>`)}
    </div></div>`;
  }

  // =====================================================================
  V.apps = (q, id) => {
    if (id) return appDetail(id);
    const seg = q.get('seg') || 'all';
    const segs = [...new Set(APPS().map((a) => a.segment))];
    const list = APPS().filter((a) => seg === 'all' || a.segment === seg);
    const themes = S.apps?.themes || [];
    return `<div class="page-head"><div><p class="eyebrow">App performance · Indonesia storefront</p><h1>Fazz apps vs competitors</h1><p class="lede">Ratings and rating counts are each store's own figures; the review sample is the newest ${esc(S.apps?.apps?.[0]?.sample?.n || 100)} public Google Play reviews per app, a recent-experience signal. Trends add one point per day from the first collection.</p></div>
      <div class="seg" role="group" aria-label="Segment"><button data-q="seg=all" aria-pressed="${seg === 'all'}">All</button>${segs.map((s) => `<button data-q="seg=${encodeURIComponent(s)}" aria-pressed="${seg === s}">${esc(s)}</button>`).join('')}</div></div>
    ${segs.filter((s) => seg === 'all' || s === seg).map((s) => { const rows = list.filter((a) => a.segment === s).sort((a, b) => (a.group === 'Fazz' ? -1 : 0) - (b.group === 'Fazz' ? -1 : 0) || (b.rating || 0) - (a.rating || 0)); return `<section class="card flush" style="margin-bottom:16px"><div class="card-h" style="padding:16px 18px 4px"><h2>${esc(s)}</h2><span class="sub">${rows.length} apps</span></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>App</th><th>Play rating</th><th>Ratings</th><th>Installs</th><th>iOS</th><th>Newest reviews</th><th>1–2★ share</th><th>Top complaint</th><th>Dev replies</th><th>Last update</th><th>Trend</th></tr></thead><tbody>
      ${rows.map((a) => { const h = hist(a.id); const nt = a.sample?.negativeThemes || {}; const top = Object.entries(nt).sort((x, y) => y[1] - x[1])[0]; return `<tr class="link" data-href="#/apps/${esc(a.id)}"><td class="small" style="min-width:150px"><b>${esc(a.name)}</b> ${a.group === 'Fazz' ? '<span class="pill accent">Fazz</span>' : ''}<div class="tiny muted">${esc(a.developer || '')}</div></td><td>${ratingCell(a.rating)} ${delta(h, 'rating', 3)}</td><td class="num small">${compact(a.ratingCount)}</td><td class="small">${esc(a.installs || '—')}</td><td class="small">${a.ios ? `${a.ios.rating ? Number(a.ios.rating).toFixed(2) : '—'}<div class="tiny muted">${compact(a.ios.ratingCount)}</div>` : '<span class="muted">—</span>'}</td><td class="num small">${a.sample?.avgScore ?? '—'}<div class="tiny muted">n=${a.sample?.n ?? 0}, ${a.sample?.spanDays ?? '?'}d</div></td><td><span class="pill ${negCls(a.sample?.negativeShare)}">${pct(a.sample?.negativeShare)}</span></td><td class="small">${top && top[1] ? esc(top[0]) + ` <span class="tiny muted">(${top[1]})</span>` : '—'}</td><td class="small">${pct(a.sample?.devReplyRate)}</td><td class="small" style="white-space:nowrap">${esc(fmtShort(a.updatedAt))}<div class="tiny muted">v${esc(a.version || '?')}</div></td><td>${spark(h, 'rating')}</td></tr>`; }).join('')}
      </tbody></table></div></section>`; }).join('')}
    ${card('Complaint themes in 1–2★ reviews (newest sample)', `<div class="tbl-wrap"><table class="tbl heatt"><thead><tr><th>App</th>${themes.map((t) => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${list.map((a) => { const nt = a.sample?.negativeThemes || {}; const negN = Math.max(1, Math.round((a.sample?.negativeShare || 0) * (a.sample?.n || 0))); return `<tr><td class="small"><b>${esc(a.name)}</b></td>${themes.map((t) => { const v = nt[t] || 0; const share = v / negN; return `<td class="num small" style="background:color-mix(in srgb, var(--red) ${Math.round(Math.min(1, share) * 55)}%, transparent)">${v || ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div><p class="tiny muted" style="margin:8px 0 0">${esc(S.apps?.method || '')}</p>`, src('Google Play / iTunes', null, S.apps?.collectedAt))}`;
  };

  function appDetail(id) {
    const a = APPS().find((x) => x.id === id);
    if (!a) return '<div class="empty">App not found. <a href="#/apps">Back</a></div>';
    const h = hist(a.id);
    const peers = APPS().filter((p) => p.segment === a.segment && p.id !== a.id);
    const news = appNews(a);
    const dist = a.histogram || [];
    const tot = dist.reduce((s, v) => s + (v || 0), 0) || 1;
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/apps">Apps</a> · ${esc(a.segment)} · ${a.group === 'Fazz' ? 'Fazz group' : 'Competitor'}</p><h1>${esc(a.name)}</h1><p class="lede">${esc(a.title || '')} · ${esc(a.developer || '')}</p></div><div class="row"><a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener">Google Play ↗</a>${a.ios?.url ? `<a class="btn" href="${esc(a.ios.url)}" target="_blank" rel="noopener">App Store ↗</a>` : ''}</div></div>
    <div class="kpis"><div class="kpi"><div class="v">${a.rating ? a.rating.toFixed(2) : '—'}</div><div class="l">Play rating · ${compact(a.ratingCount)} ratings</div></div><div class="kpi"><div class="v">${a.ios?.rating ? Number(a.ios.rating).toFixed(2) : '—'}</div><div class="l">App Store rating${a.ios ? ' · ' + compact(a.ios.ratingCount) : ''}</div></div><div class="kpi"><div class="v">${esc(a.installs || '—')}</div><div class="l">Play installs</div></div><div class="kpi ${negCls(a.sample?.negativeShare) === 'red' ? 'alert' : negCls(a.sample?.negativeShare) === 'amber' ? 'warn' : 'good'}"><div class="v">${pct(a.sample?.negativeShare)}</div><div class="l">1–2★ in newest ${a.sample?.n || 0} reviews</div></div><div class="kpi"><div class="v">${pct(a.sample?.devReplyRate)}</div><div class="l">Developer reply rate (sample)</div></div><div class="kpi"><div class="v" style="font-size:18px">${esc(fmtD(a.updatedAt))}</div><div class="l">Last Play update · v${esc(a.version || '?')}</div></div></div>
    <div class="split"><div class="stack">
      ${card('All-time rating distribution (Play)', `<div class="bars">${[5, 4, 3, 2, 1].map((k) => `<div class="brow"><span>${k}★</span><div class="btrack"><i style="width:${((dist[k - 1] || 0) / tot) * 100}%"></i></div><span class="num tiny">${compact(dist[k - 1])}</span></div>`).join('')}</div>`, src('Google Play', a.url, a.retrievedAt))}
      ${card('Rating history', h.length >= 2 ? `<div class="row" style="gap:28px">${[['rating', 'Play rating', 3], ['sampleAvg', 'Newest-review average', 2], ['negativeShare', '1–2★ share', 2]].map(([k, l, d]) => `<div><div class="tiny muted">${l}</div>${spark(h, k, 220, 50)}${delta(h, k, d)}</div>`).join('')}</div><p class="tiny muted">${h.length} daily points since ${esc(fmtD(h[0].date))}</p>` : '<p class="small muted" style="margin:0">History starts with the first collection; a point is added every day.</p>')}
      ${card('Recent negative reviews (redacted excerpts)', (a.sample?.negativeExamples || []).map((e) => `<blockquote class="small">“${esc(e.excerpt)}” <span class="tiny muted">— ${e.score}★, ${esc(fmtShort(e.date))}</span></blockquote>`).join('') || '<p class="small muted" style="margin:0">No 1–2★ reviews in the newest sample.</p>', 'Bahasa Indonesia, no reviewer identity kept')}
      ${a.recentChanges || a.ios?.releaseNotes ? card('What changed in the latest release', `${a.recentChanges ? `<p class="small"><b>Android:</b> ${esc(a.recentChanges)}</p>` : ''}${a.ios?.releaseNotes ? `<p class="small"><b>iOS ${esc(a.ios.version || '')}:</b> ${esc(a.ios.releaseNotes)}</p>` : ''}`) : ''}
    </div><div class="stack">
      ${card('Peers in ' + esc(a.segment), `<table class="tbl"><tbody>${peers.map((p) => `<tr class="link" data-href="#/apps/${esc(p.id)}"><td class="small"><b>${esc(p.name)}</b>${p.group === 'Fazz' ? ' <span class="pill accent">Fazz</span>' : ''}</td><td>${ratingCell(p.rating)}</td><td><span class="pill ${negCls(p.sample?.negativeShare)}">${pct(p.sample?.negativeShare)}</span></td></tr>`).join('')}</tbody></table>`)}
      <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>News mentioning ${esc(a.name)}</h2></div>${news.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No headlines in the current collection.</div>'}</section>
      ${C.teamApi?.notesFor ? C.teamApi.notesFor('app:' + a.id) : ''}
    </div></div>`;
  }

  // =====================================================================
  V.status = () => {
    const svc = S.status?.services || [];
    const allInc = svc.flatMap((s) => (s.incidents || []).map((i) => ({ ...i, svc: s.name }))).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 30);
    return `<div class="page-head"><div><p class="eyebrow">Service status · public status pages</p><h1>Partner & competitor reliability</h1><p class="lede">Live status and the last 90 days of published incidents for payment, stablecoin and infrastructure providers. Useful for partner risk, incident communications and competitive context. Providers differ in how granularly they publish, so compare trends rather than absolute counts.</p></div></div>
    <div class="grid g3" style="margin-bottom:16px">${svc.map((s) => `<section class="card"><div class="row" style="justify-content:space-between"><h2>${esc(s.name)}</h2>${indicatorPill(s.indicator)}</div><div class="tiny muted">${esc(s.role || '')}</div><p class="small" style="margin:8px 0">${esc(s.description || '')}${s.degradedCount ? ` · ${s.degradedCount} component(s) not operational` : ''}</p><dl class="mini"><dt>Incidents 30d</dt><dd>${s.stats ? s.stats.incidents30d + (s.stats.capped ? '+' : '') : '—'}</dd><dt>Incidents 90d</dt><dd>${s.stats ? s.stats.incidents90d + (s.stats.capped ? '+' : '') : '—'}</dd><dt>Major / critical 90d</dt><dd>${s.stats?.majorOrCritical90d ?? '—'}</dd><dt>Incident hours 90d</dt><dd>${s.stats?.incidentHours90d ?? '—'}</dd></dl>${s.degraded?.length ? `<p class="tiny muted" style="margin:8px 0 0">Not operational: ${s.degraded.slice(0, 4).map((d) => esc(d.name)).join(', ')}${s.degraded.length > 4 ? '…' : ''}</p>` : ''}<p class="tiny" style="margin:8px 0 0"><a href="${esc(s.url)}" target="_blank" rel="noopener">Status page ↗</a> · ${esc(ago(s.retrievedAt || s.attemptedAt))}</p></section>`).join('')}</div>
    <section class="card flush"><div class="card-h" style="padding:16px 18px 4px"><h2>Latest published incidents</h2><span class="sub">all providers, newest first</span></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Started</th><th>Provider</th><th>Incident</th><th>Impact</th><th>Duration</th><th>Status</th></tr></thead><tbody>${allInc.map((i) => `<tr><td class="small" style="white-space:nowrap">${esc(fmtShort((i.createdAt || '').slice(0, 10)))}</td><td class="small"><b>${esc(i.svc)}</b></td><td class="small"><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.name)}</a>${i.components?.length ? `<div class="tiny muted">${i.components.slice(0, 3).map(esc).join(', ')}</div>` : ''}</td><td><span class="pill ${{ critical: 'red', major: 'red', minor: 'amber' }[i.impact] || ''}">${esc(i.impact || 'none')}</span></td><td class="num small">${i.durationHours != null ? i.durationHours + ' h' : '—'}</td><td class="small">${esc(i.status)}</td></tr>`).join('')}</tbody></table></div><p class="tiny muted" style="margin:8px 16px 16px">${esc(S.status?.method || '')} “+” means the provider's feed returned its maximum of 50 recent incidents.</p></section>`;
  };

  // =====================================================================
  V.research = (q, id) => {
    const items = S.research?.items || [];
    if (id) {
      const r = items.find((x) => x.id === id);
      if (!r) return '<div class="empty">Report not found. <a href="#/research">Back</a></div>';
      const prompt = `Summarise and critique this report for a payments/stablecoin PMO: "${r.title}" by ${r.publisher} (${r.publishedAt}). PDF: ${r.pdfUrl || r.landingUrl}. Focus on implications for Indonesia and Singapore, stablecoin rails, tokenised deposits and agentic payments. Quote the report's own figures and say where you are unsure.`;
      return `<div class="page-head"><div><p class="eyebrow"><a href="#/research">Research library</a> · ${esc(r.publisher)} · ${esc(r.publishedAt || '')}</p><h1>${esc(r.title)}</h1><p class="lede">${(r.topics || []).map((t) => `<span class="pill out" style="margin:1px">${esc(t)}</span>`).join('')} ${(r.regions || []).map((t) => `<span class="pill blue" style="margin:1px">${esc(t)}</span>`).join('')}</p></div><div class="row">${r.pdfUrl ? `<a class="btn primary" href="${esc(r.pdfUrl)}" target="_blank" rel="noopener">Open PDF ↗</a>` : ''}${r.landingUrl ? `<a class="btn" href="${esc(r.landingUrl)}" target="_blank" rel="noopener">Publisher page ↗</a>` : ''}<a class="btn" href="${esc(askAI(prompt))}" target="_blank" rel="noopener">Ask AI ↗</a></div></div>
      <div class="split"><div class="stack">${card('Summary', `<p style="margin:0">${esc(r.summary)}</p>`)}${card('Key findings', `<ul>${(r.keyFindings || []).map((k) => `<li class="small" style="margin:6px 0">${esc(k)}</li>`).join('')}</ul>`)}${r.whyItMatters ? card('Why it matters for the PMO', `<p class="small" style="margin:0">${esc(r.whyItMatters)}</p>`) : ''}</div>
      <div class="stack">${card('Link check', `<ul class="ticks small"><li>Status: <b>${esc(r.linkStatus || 'unverified')}</b></li><li>Checked ${esc(ago(r.linkCheckedAt))}</li>${r.pages ? `<li>${r.pages} pages</li>` : ''}${r.sha256 ? `<li>File fingerprint ${esc(r.sha256)}</li>` : ''}</ul><p class="tiny muted" style="margin:8px 0 0">${esc(S.research?.method || '')}</p>`)}${C.teamApi?.notesFor ? C.teamApi.notesFor('research:' + r.id) : ''}</div></div>`;
    }
    const tp = q.get('topic') || 'all', qs = (q.get('q') || '').toLowerCase();
    const topics = [...new Set(items.flatMap((r) => r.topics || []))].sort();
    const list = items.filter((r) => (tp === 'all' || (r.topics || []).includes(tp)) && (!qs || [r.title, r.publisher, r.summary, (r.keyFindings || []).join(' ')].join(' ').toLowerCase().includes(qs))).sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    return `<div class="page-head"><div><p class="eyebrow">Research library</p><h1>Reports worth reading</h1><p class="lede">Public research on stablecoins, tokenised cash, payments infrastructure, digital assets and Southeast Asia. Every PDF link is checked daily; summaries and key findings are written from the reports' own text.</p></div></div>
    <section class="card flush"><div class="filters"><input type="search" placeholder="Search reports" value="${esc(q.get('q') || '')}" data-qk="q" style="flex:1"><select data-qk="topic" aria-label="Topic"><option value="all">All topics</option>${topics.map((t) => `<option ${tp === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><span class="small muted">${list.length} reports</span></div>
    <div class="reports">${list.map((r) => `<a class="report-card" href="#/research/${esc(r.id)}"><div class="row" style="justify-content:space-between"><span class="tiny muted">${esc(r.publisher)} · ${esc(r.publishedAt || '')}</span><span class="pill ${r.linkStatus === 'live' ? 'green' : r.linkStatus === 'broken' ? 'red' : ''}">${r.pdfUrl ? 'PDF' : 'page'} ${esc(r.linkStatus || '')}</span></div><h3>${esc(r.title)}</h3><p class="small">${esc((r.summary || '').slice(0, 220))}${(r.summary || '').length > 220 ? '…' : ''}</p><div>${(r.topics || []).slice(0, 3).map((t) => `<span class="pill out" style="margin:1px">${esc(t)}</span>`).join('')}${r.userProvided ? ' <span class="pill accent">shared by you</span>' : ''}</div></a>`).join('') || '<div class="empty">No reports match.</div>'}</div></section>`;
  };

  return { relatedNews, appNews, regById };
}
