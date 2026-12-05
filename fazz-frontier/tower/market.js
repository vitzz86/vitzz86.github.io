// Market intelligence features modelled on what leading platforms do (see the PMO research notes):
//   • Business-event tagging + strategic-moves board  (Feedly "Strategic Moves", CB Insights event types)
//   • Unusual-activity (spike) detection against each company's own baseline  (Meltwater spike alerts)
//   • Company profile / battlecard joining news, customer voice and service status  (Klue / Crayon battlecards)
//   • Watchlist + weekly competitor digest you can copy, email or print  (Klue "Compete Bulletin", AlphaSense saved searches)
// Everything is computed in the browser from the public data files; event tags are keyword-based hints.

export function registerMarket(C, H) {
  const { V, S, esc, fmtD, fmtShort, ago, card, sigRow, store, toast, copy, render } = C;
  const { hbars, columns, takeaways, section, details, b, list, firstSentence, GCLS, GSHORT, GORDER, voiceOf, topTerms, APPS, SVC, REGS, pct, compact, negCls } = H;
  const DAY = 864e5;
  const EVENTS = ['Funding & M&A', 'Partnership', 'Product launch', 'Licence & approval', 'Expansion', 'Enforcement & legal', 'Outage & security', 'Leadership', 'Results & metrics'];
  const EV_SHORT = { 'Funding & M&A': 'Funding / M&A', 'Partnership': 'Partner', 'Product launch': 'Launch', 'Licence & approval': 'Licence', 'Expansion': 'Expansion', 'Enforcement & legal': 'Legal', 'Outage & security': 'Outage / security', 'Leadership': 'Leadership', 'Results & metrics': 'Results' };
  const TIER_W = { official: 3, governance: 2, media: 2, discovery: 1 };
  const COV = () => S.news.coverage || [];
  const pool = () => S.signals.filter((s) => !s.noise);
  const covOf = (name) => COV().find((c) => c.name === name);
  const coHref = (name) => '#/company/' + encodeURIComponent(name);
  const coLink = (name) => (S.coSet?.has(name) ? `<a href="${coHref(name)}">${esc(name)}</a>` : esc(name));
  const clean = (t) => String(t || '').replace(/\s+-\s+[^-]+$/, '');
  const ageOf = (iso) => (Date.now() - new Date(iso)) / DAY;

  // ---------- watchlist (team: shared record per member; public: this browser) ----------
  function follows() {
    if (S.team?.mode === 'team') { const r = (S.team.records || []).find((x) => x.kind === 'watchlist' && x.ref === 'user:' + S.team.me.email); return r?.payload?.companies || []; }
    return store.get('follow', []);
  }
  async function setFollows(arr) {
    if (S.team?.mode === 'team' && C.teamApi?.api) {
      const ex = (S.team.records || []).find((x) => x.kind === 'watchlist' && x.ref === 'user:' + S.team.me.email);
      if (ex) await C.teamApi.api('/api/records/' + ex.id, { method: 'PATCH', body: { payload: { companies: arr }, revision: ex.revision } });
      else await C.teamApi.api('/api/records', { method: 'POST', body: { kind: 'watchlist', ref: 'user:' + S.team.me.email, payload: { companies: arr } } });
      await C.teamApi.refresh();
    } else store.set('follow', arr);
  }
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-follow]'); if (!t) return;
    e.preventDefault(); e.stopPropagation();
    const name = t.dataset.follow, cur = follows();
    const next = cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name];
    try { await setFollows(next); toast(cur.includes(name) ? 'Removed from your watchlist' : 'Added to your watchlist'); } catch (err) { toast('Could not save: ' + err.message); }
    render(true);
  }, true);
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'follow-add' || !e.target.value) return;
    await setFollows([...new Set([...follows(), e.target.value])]); toast('Added to your watchlist'); render(true);
  });
  const followBtn = (name) => { const on = follows().includes(name); return `<button type="button" class="btn sm ${on ? '' : 'primary'}" data-follow="${esc(name)}" aria-pressed="${on}">${on ? '★ Following' : '☆ Follow'}</button>`; };

  // ---------- unusual activity: this week vs the company's own 8-week baseline ----------
  function stats(name) {
    const own = pool().filter((s) => s.entityClean === name);
    const n7 = own.filter((s) => s.age <= 7).length, base = own.filter((s) => s.age > 7 && s.age <= 63).length / 8;
    const span = Math.max(0, ...own.map((s) => s.age));
    return { own, n7, n30: own.filter((s) => s.age <= 30).length, base, ratio: (n7 + 1) / (base + 1), span };
  }
  function spikes() {
    return COV().map((c) => ({ name: c.name, group: c.group, ...stats(c.name) }))
      .filter((x) => x.span >= 35 && x.n7 >= 5 && x.ratio >= 2)
      .sort((a, c) => c.ratio - a.ratio)
      .map((x) => { const wk = x.own.filter((s) => s.age <= 7); const ev = topEvents(wk, 2); return { ...x, ev, top: rank(wk)[0] }; });
  }
  const topEvents = (items, n = 3) => EVENTS.map((e) => [e, items.filter((s) => (s.events || []).includes(e)).length]).filter((x) => x[1]).sort((a, c) => c[1] - a[1]).slice(0, n);
  const rank = (items) => [...items].sort((a, c) => (TIER_W[c.tierKey] || 1) - (TIER_W[a.tierKey] || 1) || (c.events?.length ? 1 : 0) - (a.events?.length ? 1 : 0) || c.score - a.score || (c.date || '').localeCompare(a.date || ''));
  const spikeLine = (x) => `${coLink(x.name)} — ${x.n7} headlines this week vs ~${x.base.toFixed(1)} a week normally (${x.ratio.toFixed(1)}×)${x.ev.length ? `, mostly ${list(x.ev.map(([e]) => esc(EV_SHORT[e].toLowerCase())))}` : ''}${x.top ? `: “${esc(firstSentence(clean(x.top.title), 100))}”` : ''}`;
  function spikesCard(max = 6) {
    const sp = spikes().slice(0, max);
    return card('Unusual activity this week', sp.length ? `<ul class="plain spikes">${sp.map((x) => `<li><span class="spk ${GCLS[x.group] || ''}">${x.ratio.toFixed(1)}×</span><span class="small">${spikeLine(x)}</span></li>`).join('')}</ul><p class="tiny muted" style="margin:8px 0 0">Compared with each company's own average over the previous 8 weeks. Only companies with at least 5 headlines this week and 5 weeks of history.</p>` : '<p class="small muted">No company is unusually busy this week compared with its own 8-week average.</p>', '<a href="#/digest">Weekly digest →</a>');
  }

  // ---------- strategic moves board: companies × business events ----------
  function movesBoard({ g = 'all', days = 30, selCo = '', selEv = '', scroll = 'eco-results', rows = 15 } = {}) {
    const items = pool().filter((s) => s.age <= days && (s.events || []).length && S.coSet?.has(s.entityClean) && (g === 'all' || s.group === g));
    const by = {};
    for (const s of items) { const r = (by[s.entityClean] ||= { name: s.entityClean, group: s.group, n: 0, ev: {} }); r.n++; for (const e of s.events) r.ev[e] = (r.ev[e] || 0) + 1; }
    const top = Object.values(by).sort((a, c) => c.n - a.n).slice(0, rows);
    if (!top.length) return '<div class="empty">No tagged business events in this window.</div>';
    const max = Math.max(1, ...top.flatMap((r) => EVENTS.map((e) => r.ev[e] || 0)));
    const totals = EVENTS.map((e) => items.filter((s) => s.events.includes(e)).length);
    return `<div class="tbl-wrap"><table class="tbl moves"><thead><tr><th>Company</th>${EVENTS.map((e, i) => `<th class="num"><button type="button" class="th-btn ${selEv === e && !selCo ? 'on' : ''}" data-q="ev=${selEv === e && !selCo ? 'all' : encodeURIComponent(e)}&co=all" data-scroll="${scroll}" title="${totals[i]} ${esc(e)} headlines — click to list them">${esc(EV_SHORT[e])}</button></th>`).join('')}<th class="num">All</th></tr></thead><tbody>${top.map((r) => `<tr><td class="small"><i class="gdot ${GCLS[r.group] || 'c-media'}"></i><a href="${coHref(r.name)}">${esc(r.name)}</a></td>${EVENTS.map((e) => { const v = r.ev[e] || 0; const on = selCo === r.name && selEv === e; return `<td class="num">${v ? `<button type="button" class="heat ${on ? 'on' : ''}" style="--h:${(0.12 + 0.78 * v / max).toFixed(2)}" data-q="co=${encodeURIComponent(r.name)}&ev=${encodeURIComponent(e)}" data-scroll="${scroll}" title="${v} ${esc(e)} headlines about ${esc(r.name)}">${v}</button>` : '<span class="muted tiny">·</span>'}</td>`; }).join('')}<td class="num small"><b>${r.n}</b></td></tr>`).join('')}</tbody></table></div><p class="tiny muted" style="margin:8px 0 0">Headlines tagged by business event in the last ${days} days. Tags come from keywords in English and Bahasa Indonesia, so read the headline before acting. Click a cell to see the headlines.</p>`;
  }

  // ---------- company profile & battlecard ----------
  function appsFor(name) {
    const n = name.toLowerCase();
    if (name === 'Fazz') return APPS().filter((a) => a.group === 'Fazz' && a.name !== 'Kasir Pintar');
    return APPS().filter((a) => a.name.toLowerCase() === n);
  }
  const svcFor = (name) => SVC().find((s) => s.name.toLowerCase() === name.toLowerCase());

  function battlecard(app) {
    const v = voiceOf(app.id);
    const isFazz = app.group === 'Fazz';
    const peers = APPS().filter((a) => a.segment === app.segment && a.id !== app.id && (isFazz ? a.group !== 'Fazz' : a.group === 'Fazz'));
    const cols = [app, ...peers.slice(0, isFazz ? 4 : 2)];
    const row = (label, f) => `<tr><td class="small">${label}</td>${cols.map((a) => `<td class="small">${f(a, voiceOf(a.id))}</td>`).join('')}</tr>`;
    const table = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${cols.map((a) => `<th><a href="#/apps/${esc(a.id)}">${esc(a.name)}</a>${a.group === 'Fazz' ? ' <span class="pill accent">Fazz</span>' : ''}</th>`).join('')}</tr></thead><tbody>
      ${row('All-time Play rating', (a) => (a.rating ? (+a.rating).toFixed(2) + '★' : '—'))}
      ${row('Ratings · installs', (a) => compact(+a.ratingCount) + ' · ' + esc(a.installs || '—'))}
      ${row('1–2★ share, 2026 reviews', (a, w) => `<span class="pill ${negCls(w?.negativeShare)}">${pct(w?.negativeShare)}</span> <span class="tiny muted">${w ? w.n + ' reviews' : ''}</span>`)}
      ${row('Customers complain about', (a, w) => (w ? list(topTerms(w, 'neg', 4), 4) : '—'))}
      ${row('Customers praise', (a, w) => (w ? list(topTerms(w, 'pos', 3), 3) : '—'))}
      ${row('Replies to reviews', (a, w) => pct(w?.devReplyRate))}
      ${row('Last app update', (a) => esc(fmtShort(a.updatedAt)))}
    </tbody></table></div>`;
    const pts = [];
    const fz = isFazz ? null : peers[0], fv = fz && voiceOf(fz.id);
    if (!isFazz && v && fv) {
      pts.push(v.negativeShare > fv.negativeShare ? `${b('Where they are weaker:')} ${pct(v.negativeShare)} of ${esc(app.name)}'s 2026 reviews are 1–2★ vs ${pct(fv.negativeShare)} for ${esc(fz.name)}. Their unhappy customers mention ${list(topTerms(v, 'neg', 3))} — lead with reliability on exactly those points.` : `${b('Where they are stronger:')} only ${pct(v.negativeShare)} of ${esc(app.name)}'s 2026 reviews are 1–2★ vs ${pct(fv.negativeShare)} for ${esc(fz.name)}. Their customers praise ${list(topTerms(v, 'pos', 3))} — worth studying before the next roadmap review.`);
      if ((+app.rating || 0) && (+fz.rating || 0)) pts.push(`${b('Store rating:')} ${(+app.rating).toFixed(2)}★ vs ${(+fz.rating).toFixed(2)}★ for ${esc(fz.name)} (all-time, Google Play).`);
    } else if (isFazz && v) {
      const avg = peers.map((a) => voiceOf(a.id)?.negativeShare).filter((x) => x != null);
      const m = avg.length ? avg.reduce((s, x) => s + x, 0) / avg.length : null;
      if (m != null) pts.push(`${b('Against its segment:')} ${pct(v.negativeShare)} of ${esc(app.name)}'s 2026 reviews are 1–2★ vs ${pct(m)} on average for ${peers.length} competitors in ${esc(app.segment)}.`);
      pts.push(`${b('Fix first:')} unhappy customers mention ${list(topTerms(v, 'neg', 3))}.`);
    }
    return { table, pts };
  }

  V.company = (q, arg) => {
    const name = decodeURIComponent(arg || '');
    const cov = covOf(name);
    const st = stats(name);
    if (!cov && !st.own.length) return `<div class="empty">We don't track “${esc(name)}”. <a href="#/ecosystem">Back to ecosystem news</a></div>`;
    const group = cov?.group || st.own[0]?.group || 'Industry media';
    const named = pool().filter((s) => s.entityClean !== name && (s.mentions || []).includes(name));
    const selEv = q.get('ev') || '';
    const all = [...st.own, ...named].sort((a, c) => (c.date || '').localeCompare(a.date || ''));
    const recent = all.filter((s) => s.age <= 90);
    const evRows = EVENTS.map((e) => [e, recent.filter((s) => (s.events || []).includes(e)).length]).filter((x) => x[1]);
    const timeline = (selEv ? all.filter((s) => (s.events || []).includes(selEv)) : all).slice(0, 40);
    const moves = rank(recent.filter((s) => (s.events || []).some((e) => e !== 'Results & metrics' && e !== 'Leadership')));
    const apps = appsFor(name), svc = svcFor(name);
    const co = {}; for (const s of st.own) for (const m of s.mentions || []) co[m] = (co[m] || 0) + 1; for (const s of named) co[s.entityClean] = (co[s.entityClean] || 0) + 1;
    const coTop = Object.entries(co).filter(([n]) => n !== name).sort((a, c) => c[1] - a[1]).slice(0, 8);
    const weeks = Array.from({ length: 12 }, (_, k) => { const end = Date.now() - k * 7 * DAY, start = end - 7 * DAY; const its = st.own.filter((s) => { const t = new Date(s.date + 'T12:00:00').getTime(); return t >= start && t < end; }); return { key: 'w' + k, label: new Date(start + DAY).toISOString().slice(5, 10).split('-').reverse().join('/'), parts: [{ v: its.filter((s) => s.events?.length).length, cls: 'c-fazz', name: 'Business events' }, { v: its.filter((s) => !s.events?.length).length, cls: 'c-media', name: 'Other coverage' }] }; }).reverse();
    const activity = st.span < 35 ? 'not enough history yet for a baseline' : st.ratio >= 2 && st.n7 >= 5 ? `<b>unusually busy</b> — ${st.ratio.toFixed(1)}× its usual week` : st.ratio <= 0.5 ? 'quieter than usual' : 'a normal week';
    const v0 = apps[0] && voiceOf(apps[0].id);
    const tk = [
      `${b('This week:')} ${st.n7} headlines about ${esc(name)} (usually ~${st.base.toFixed(1)} a week) — ${activity}. ${st.n30} in the last 30 days, plus ${named.filter((s) => s.age <= 30).length} more that mention it.`,
      evRows.length ? `${b('What it has been doing (90 days):')} ${list(evRows.sort((a, c) => c[1] - a[1]).slice(0, 3).map(([e, n]) => `${esc(e.toLowerCase())} (${n})`))}.${moves[0] ? ` Latest strategic move: “${esc(firstSentence(clean(moves[0].title), 120))}” (${esc(fmtShort(moves[0].date))}).` : ''}` : '',
      apps.length && v0 ? `${b('Customers:')} ${apps.map((a) => `${esc(a.name)} ${(+a.rating).toFixed(2)}★ all-time`).join(', ')}; ${pct(v0.negativeShare)} of 2026 Google Play reviews are 1–2★, mostly about ${list(topTerms(v0, 'neg', 3))}.` : '',
      svc ? `${b('Service status:')} ${(svc.degradedProduction || svc.active?.length) ? `<span class="pill amber">issue now</span> ` : ''}${svc.stats?.production90d ?? 0} production incidents in 90 days (${Math.round(svc.stats?.productionHours90d || 0)} hours). <a href="#/status/${esc(svc.id)}">Details →</a>` : '',
    ];
    const bc = apps.map(battlecard);
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/ecosystem">Ecosystem news</a> · <i class="gdot ${GCLS[group] || 'c-media'}"></i>${esc(group)}</p><h1>${esc(name)}</h1><p class="lede">Everything public we track about ${esc(name)} in one place: news and strategic moves, how its customers feel, and its service status. Tags and comparisons are computed from public sources.</p></div><div class="row">${followBtn(name)}<a class="btn sm" href="#/signals?ent=${encodeURIComponent(name)}&win=120&tri=all">All headlines</a></div></div>
    <div class="kpis">
      <div class="kpi ${st.ratio >= 2 && st.n7 >= 5 && st.span >= 35 ? 'warn' : ''}"><div class="v">${st.n7}</div><div class="l">Headlines this week<br><span class="tiny">usual ~${st.base.toFixed(1)}</span></div></div>
      <div class="kpi"><div class="v">${st.n30}</div><div class="l">Last 30 days</div></div>
      <div class="kpi"><div class="v">${moves.filter((s) => s.age <= 30).length}</div><div class="l">Strategic moves, 30 days</div></div>
      <div class="kpi"><div class="v">${apps.length ? (+apps[0].rating).toFixed(2) + '★' : '—'}</div><div class="l">${apps.length ? 'Google Play rating' : 'No app tracked'}</div></div>
      <div class="kpi"><div class="v">${(cov?.feeds || []).length}</div><div class="l">Sources tracking it</div></div>
    </div>
    ${takeaways(tk)}
    <div class="grid g2">${card('Coverage, last 12 weeks', columns(weeks, { legend: [['c-fazz', 'Business events'], ['c-media', 'Other coverage']] }))}${card('Strategic moves by type, 90 days', evRows.length ? hbars(evRows.map(([e, n]) => ({ label: esc(e), value: n, on: selEv === e, q: 'ev=' + (selEv === e ? 'all' : encodeURIComponent(e)), scroll: 'co-timeline', tip: 'Show ' + e + ' headlines' }))) : '<p class="small muted">No tagged business events in 90 days.</p>', selEv ? H.chip(esc(selEv), 'ev=all', 'co-timeline') : 'click a type')}</div>
    ${moves.length ? section('Latest strategic moves', 'Partnerships, launches, licences, funding, expansion, legal and incidents — strongest sources first', `<div class="card flush">${moves.slice(0, 5).map((s) => sigRow(s, { compact: true })).join('')}</div>`) : ''}
    ${bc.map((x, i) => section(`Battlecard: ${esc(apps[i].name)}${apps[i].group === 'Fazz' ? ' vs its segment' : ' vs Fazz'}`, `${esc(apps[i].segment)} · Google Play, 2026 reviews`, `${x.pts.length ? takeaways(x.pts, 'Talking points') : ''}<div class="card flush">${x.table}</div>`)).join('')}
    ${svc ? section('Service status', `${esc(svc.name)} public status page · checked ${esc(ago(svc.retrievedAt))}`, card('', `<p class="small">${esc(svc.description || svc.status || '')}</p><ul class="plain small">${(svc.incidents || []).filter((i) => i.environment !== 'non-production').slice(0, 5).map((i) => `<li class="row" style="justify-content:space-between;gap:10px"><span>${esc(i.name)} <span class="tiny muted">${esc(i.impact || '')}</span></span><span class="tiny muted">${esc(fmtShort(i.createdAt))} · ${i.durationHours != null ? i.durationHours + ' h' : 'open'}</span></li>`).join('') || '<li class="muted">No recent incidents.</li>'}</ul>`, `<a href="#/status/${esc(svc.id)}">Open status →</a>`)) : ''}
    <div id="co-timeline" class="jump">${section(selEv ? `${esc(selEv)} headlines` : 'News timeline', `${selEv ? H.chip(esc(selEv), 'ev=all', 'co-timeline') + ' · ' : ''}${timeline.length} shown · includes headlines that only mention ${esc(name)}`, `<div class="card flush">${timeline.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No headlines.</div>'}</div>`)}</div>
    <div class="grid g2">${card('Often in the news with', coTop.length ? `<div class="chips">${coTop.map(([n, c]) => `<a class="chip" href="${coHref(n)}">${esc(n)} <span class="tiny muted">${c}</span></a>`).join('')}</div>` : '<p class="small muted">No co-mentions yet.</p>')}${card('Sources tracking ' + esc(name), cov ? `<ul class="plain small">${cov.feeds.map((f) => `<li class="row" style="justify-content:space-between"><span>${esc(f.label)}</span><span class="pill ${f.status === 'retrieved' ? 'green' : f.status === 'retained' ? 'amber' : 'red'}">${f.status === 'retained' ? 'prior snapshot' : esc(f.status)}</span></li>`).join('')}</ul><p class="tiny muted" style="margin:8px 0 0">Industry-media headlines that name ${esc(name)} are credited here too.</p>` : '<p class="small muted">Covered via industry media only.</p>')}</div>`;
  };

  // ---------- weekly digest ----------
  const GROUP_PRI = ['Fazz group', 'Indonesia competitors', 'Crypto exchanges', 'Regional & global payments', 'Stablecoins & digital assets', 'Regulators & policy', 'Infrastructure', 'AI & operations', 'Industry media'];
  function digestData(days) {
    const fl = follows();
    const win = pool().filter((s) => s.age <= days && S.coSet?.has(s.entityClean));
    const pri = (s) => (fl.includes(s.entityClean) ? 0 : 1) * 100 + GROUP_PRI.indexOf(s.group || 'Industry media') * 3 - (TIER_W[s.tierKey] || 1);
    const moves = EVENTS.filter((e) => e !== 'Results & metrics').map((e) => {
      const seen = new Set();
      const its = win.filter((s) => (s.events || []).includes(e)).sort((a, c) => pri(a) - pri(c) || (c.date || '').localeCompare(a.date || '')).filter((s) => !seen.has(s.entityClean) && seen.add(s.entityClean));
      return [e, its.slice(0, 4), win.filter((s) => (s.events || []).includes(e)).length];
    }).filter((x) => x[1].length);
    const watch = fl.map((n) => { const its = rank(win.filter((s) => s.entityClean === n || (s.mentions || []).includes(n))); return { name: n, n: its.length, top: its.slice(0, 2) }; });
    const regs = REGS().filter((r) => r.origin === 'collected' && r.relevance !== 'other' && ageOf(r.firstSeenAt) <= days);
    const inc = SVC().flatMap((s) => (s.incidents || []).filter((i) => i.environment === 'production' && ageOf(i.createdAt) <= days).map((i) => ({ ...i, svc: s }))).sort((a, c) => ({ critical: 0, major: 1, minor: 2 }[a.impact] ?? 3) - ({ critical: 0, major: 1, minor: 2 }[c.impact] ?? 3) || (c.durationHours || 0) - (a.durationHours || 0));
    const fazzApps = APPS().filter((a) => a.group === 'Fazz');
    return { fl, win, moves, watch, regs, inc, fazzApps, sp: spikes() };
  }
  function digestText(d, days) {
    const L = [];
    const h = (t) => L.push('', t.toUpperCase());
    L.push(`FRONTIER WEEKLY DIGEST — ${new Date(Date.now() - days * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`);
    L.push(`${d.win.length} headlines on ${new Set(d.win.map((s) => s.entityClean)).size} tracked companies · public sources only · headlines are leads, open the source before quoting.`);
    if (d.sp.length) { h('Unusual activity'); d.sp.slice(0, 5).forEach((x) => L.push(`- ${x.name}: ${x.n7} headlines vs ~${x.base.toFixed(1)}/week (${x.ratio.toFixed(1)}x)${x.top ? ' — ' + clean(x.top.title) : ''}`)); }
    if (d.watch.length) { h('Your watchlist'); d.watch.forEach((w) => { L.push(`- ${w.name} (${w.n} headlines)`); w.top.forEach((s) => L.push(`    • ${clean(s.title)} — ${s.sourceUrl}`)); }); }
    h('Strategic moves'); d.moves.forEach(([e, its]) => { L.push(`${e}:`); its.forEach((s) => L.push(`- [${s.entityClean}] ${clean(s.title)} (${s.date}) ${s.sourceUrl}`)); });
    if (d.regs.length) { h('New regulation (OJK / BI)'); d.regs.slice(0, 6).forEach((r) => L.push(`- ${r.code}: ${r.titleEn || r.title}${r.relevanceEn ? ' — ' + r.relevanceEn : ''}`)); }
    if (d.inc.length) { h('Provider incidents (production)'); d.inc.slice(0, 6).forEach((i) => L.push(`- ${i.svc.name}: ${i.name} (${i.impact || 'n/a'}, ${i.durationHours != null ? i.durationHours + 'h' : 'open'})`)); }
    h('Fazz apps on Google Play'); d.fazzApps.forEach((a) => { const v = voiceOf(a.id); L.push(`- ${a.name}: ${(+a.rating).toFixed(2)}★ all-time${v ? `, ${Math.round(v.negativeShare * 100)}% of 2026 reviews are 1–2★` : ''}`); });
    L.push('', 'Source: Frontier Control Tower — ' + location.href.split('#')[0] + '#/digest');
    return L.join('\n');
  }
  let lastDigest = '';
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-digest]'); if (!t) return;
    if (t.dataset.digest === 'copy') copy(lastDigest);
    if (t.dataset.digest === 'md') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lastDigest], { type: 'text/markdown' })); a.download = 'frontier-digest-' + new Date().toISOString().slice(0, 10) + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  });

  V.digest = (q) => {
    const days = +(q.get('d') || 7);
    const d = digestData(days);
    lastDigest = digestText(d, days);
    const mail = 'mailto:?subject=' + encodeURIComponent('Frontier weekly digest — ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) + '&body=' + encodeURIComponent(lastDigest.length > 1800 ? lastDigest.slice(0, 1800) + '\n…\nFull digest: ' + location.href : lastDigest);
    const sigs = (its) => its.map((s) => sigRow(s, { compact: true })).join('');
    const options = COV().filter((c) => !d.fl.includes(c.name)).sort((a, c) => GROUP_PRI.indexOf(a.group) - GROUP_PRI.indexOf(c.group) || a.name.localeCompare(c.name));
    const tk = [
      `${b('Volume:')} ${d.win.length} headlines about ${new Set(d.win.map((s) => s.entityClean)).size} tracked companies in the last ${days} days.`,
      d.sp.length ? `${b('Unusually busy:')} ${list(d.sp.slice(0, 3).map((x) => `${coLink(x.name)} (${x.ratio.toFixed(1)}× usual)`))}.` : `${b('No unusual spikes')} — every company is within its normal range.`,
      d.moves.length ? `${b('Strategic moves:')} ${list(d.moves.sort((a, c) => c[2] - a[2]).slice(0, 3).map(([e, , n]) => `${n} ${esc(e.toLowerCase())}`))} headlines.` : '',
      `${b('Regulation & reliability:')} ${d.regs.length} new relevant OJK/BI instruments; ${d.inc.length} production incidents at tracked providers.`,
      d.fl.length ? '' : `${b('Tip:')} follow companies below to put them at the top of every digest.`,
    ];
    return `<div class="page-head"><div><p class="eyebrow">Intelligence · digest</p><h1>Weekly digest</h1><p class="lede">The week's competitive and regulatory picture in one page, ready to paste into email or Slack. Like a competitive-intelligence bulletin: watchlist first, then strategic moves, regulation and incidents.</p></div>
      <div class="row"><div class="seg" role="group" aria-label="Window">${[7, 14, 30].map((n) => `<button data-q="d=${n}" aria-pressed="${days === n}">${n} days</button>`).join('')}</div><button class="btn sm primary" data-digest="copy">Copy text</button><button class="btn sm" data-digest="md">Download .md</button><a class="btn sm" href="${esc(mail)}">Email</a><button class="btn sm" data-act="print">Print / PDF</button></div></div>
    ${takeaways(tk)}
    ${section('Your watchlist', `${d.fl.length ? d.fl.length + ' companies' : 'Nothing followed yet'} · ${S.team?.mode === 'team' ? 'saved to your account' : 'saved in this browser'}`, `<div class="card"><div class="chips">${d.fl.map((n) => `<span class="chip on"><a href="${coHref(n)}">${esc(n)}</a> <button type="button" class="x" data-follow="${esc(n)}" aria-label="Unfollow ${esc(n)}">✕</button></span>`).join('')}<select id="follow-add" aria-label="Add a company to your watchlist"><option value="">+ Add a company…</option>${GROUP_PRI.map((g) => { const os = options.filter((c) => c.group === g); return os.length ? `<optgroup label="${esc(g)}">${os.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></div>${d.watch.length ? `<div class="watch">${d.watch.map((w) => `<div class="w"><div class="row" style="justify-content:space-between"><b><a href="${coHref(w.name)}">${esc(w.name)}</a></b><span class="tiny muted">${w.n} headlines</span></div>${w.top.map((s) => `<p class="small" style="margin:6px 0 0"><a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener">${esc(firstSentence(clean(s.title), 110))}</a> <span class="tiny muted">${esc(fmtShort(s.date))}</span></p>`).join('') || '<p class="small muted">Quiet this week.</p>'}</div>`).join('')}</div>` : ''}</div>`)}
    ${d.sp.length ? section('Unusual activity', 'This week compared with each company’s own 8-week average', `<div class="card"><ul class="plain spikes">${d.sp.slice(0, 8).map((x) => `<li><span class="spk ${GCLS[x.group] || ''}">${x.ratio.toFixed(1)}×</span><span class="small">${spikeLine(x)}</span></li>`).join('')}</ul></div>`) : ''}
    ${section('Strategic moves', 'One headline per company per event type · watchlist and Indonesian companies first · strongest source first', d.moves.map(([e, its, n]) => `<h3 class="seg-h">${esc(e)} <span class="tiny muted">${n} headlines</span></h3><div class="card flush">${sigs(its)}</div>`).join('') || '<div class="empty">No tagged moves in this window.</div>')}
    <div class="grid g2">${card('New regulation (OJK / BI)', d.regs.length ? `<ul class="plain small">${d.regs.slice(0, 6).map((r) => `<li style="margin-bottom:8px"><a href="#/library/${esc(r.id)}"><b>${esc(r.code)}</b></a> ${esc(r.titleEn || r.title)}${r.relevanceEn ? `<div class="tiny muted">${esc(firstSentence(r.relevanceEn, 140))}</div>` : ''}</li>`).join('')}</ul>` : '<p class="small muted">No new relevant instruments in this window.</p>', '<a href="#/library">Library →</a>')}${card('Provider incidents (production)', d.inc.length ? `<ul class="plain small">${d.inc.slice(0, 6).map((i) => `<li class="row" style="justify-content:space-between;gap:8px;margin-bottom:6px"><span><a href="#/status/${esc(i.svc.id)}"><b>${esc(i.svc.name)}</b></a> ${esc(i.name)}</span><span class="pill ${i.impact === 'major' || i.impact === 'critical' ? 'red' : 'amber'}">${esc(i.impact || 'n/a')}</span></li>`).join('')}</ul>` : '<p class="small muted">No production incidents in this window.</p>', '<a href="#/status">Status →</a>')}</div>
    ${details('Preview the plain-text version', `<pre class="digest-pre">${esc(lastDigest)}</pre>`)}`;
  };

  return { movesBoard, spikesCard, spikes, follows, followBtn, EVENTS, EV_SHORT, battlecard, appsFor, svcFor };
}
