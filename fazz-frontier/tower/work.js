import {isRecentCriticalReview, isUrgentReview} from './programme.js?v=51ac1440a808';
// PMO workspace: Ideas bank and Review tickets.
//   Ideas bank   — ideas from signals, analysis and benchmarking, scored (RICE + strategic fit + regulatory complexity),
//                  backed by evidence and case studies, editable by the team, promotable to an initiative.
//   Review tickets — Fazz apps' 1–2★ Google Play reviews grouped into problem tickets (app × theme) with severity,
//                  owner and status, a review queue, suggested replies, Jira-ready text and a "did the fix work?" check.
// Storage: team edition → shared records (kinds 'idea' and 'ticket', audited); public edition → this browser.

export function registerWork(C, H) {
  const { V, S, esc, fmtD, fmtShort, ago, card, sigRow, store, toast, copy, render, openModal } = C;
  const { hbars, columns, takeaways, section, details, b, list, firstSentence, voiceOf, topTerms, APPS, SVC, pct, negCls } = H;
  const DAY = 864e5;
  const team = () => S.team?.mode === 'team' && C.teamApi?.api;
  const who = () => (team() ? S.team.me.email : 'you (this browser)');
  const today = () => new Date().toISOString().slice(0, 10);
  const age = (d) => (Date.now() - new Date(String(d).length <= 10 ? d + 'T12:00:00' : d)) / DAY;

  // ---------- generic record store (team records or localStorage) ----------
  function makeStore(kind) {
    const key = kind + 's';
    return {
      all() {
        if (team()) return Object.fromEntries((S.team.records || []).filter((r) => r.kind === kind).map((r) => [r.payload.id, { ...r.payload, _rid: r.id, _rev: r.revision, _by: r.updatedBy, _at: r.updatedAt }]));
        return store.get(key, {});
      },
      async save(obj) {
        const clean = Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith('_')));
        clean.updated = today();
        if (team()) {
          const ex = (S.team.records || []).find((r) => r.kind === kind && r.ref === kind + ':' + obj.id);
          if (ex) await C.teamApi.api('/api/records/' + ex.id, { method: 'PATCH', body: { payload: clean, revision: ex.revision } });
          else await C.teamApi.api('/api/records', { method: 'POST', body: { kind, ref: kind + ':' + obj.id, payload: clean } });
          await C.teamApi.refresh();
        } else { const m = store.get(key, {}); m[obj.id] = clean; store.set(key, m); }
      },
    };
  }
  const ideaStore = makeStore('idea'), ticketStore = makeStore('ticket');
  const logEntry = (what) => ({ at: new Date().toISOString(), by: who(), what });

  // =====================================================================
  // IDEAS BANK
  // =====================================================================
  const SEED = () => [...(S.strategy?.ideas || []), ...(S.ideasSeed?.ideas || [])];
  const THEMES = () => S.ideasSeed?.themes || ['Stablecoin rails', 'AI & automation', 'Merchant & consumer', 'Treasury & yield', 'Risk & compliance', 'Risk & resilience'];
  const STATUSES = ['New', 'Assessing', 'Approved', 'Initiative', 'Parked'];
  const ST_CLS = { New: 'blue', Assessing: 'amber', Approved: 'green', Initiative: 'accent', Parked: '' };
  function ideas() {
    const saved = ideaStore.all();
    const seeded = SEED().map((i) => (saved[i.id] ? { ...i, ...saved[i.id], seed: true, edited: true } : i));
    const added = Object.values(saved).filter((i) => !String(i.id).startsWith('__') && !SEED().some((s) => s.id === i.id));
    return [...seeded, ...added].filter((i) => !i.deleted).map(enrich);
  }
  const fitMul = (f) => 0.6 + (f - 1) * 0.2; // 1→0.6 … 5→1.4
  const regDiv = (r) => 1 + (r - 1) * 0.15; // 1→1.0 … 5→1.6
  // Matching an idea's signal pattern against every headline is the costliest step on most pages.
  // Cache the matches per pattern until the headline set changes (S.signals is replaced on refresh).
  let hitCache = new Map(), hitSource = null;
  function signalHits(pattern) {
    if (hitSource !== S.signals) { hitCache = new Map(); hitSource = S.signals; }
    const key = String(pattern || '').trim();
    if (hitCache.has(key)) return hitCache.get(key);
    let re = null; try { re = key.length > 2 ? new RegExp(key, 'i') : null; } catch { re = null; }
    const hits = re ? S.signals.filter((s) => !s.noise && s.age <= 90 && re.test(s.title)) : [];
    hitCache.set(key, hits);
    return hits;
  }
  function enrich(i) {
    const m = i.metrics || {};
    const scored = ['reach','impact','confidence','effort','fit','regRisk'].every(k=>Number.isFinite(m[k])&&m[k]>0);
    const rice = (m.reach * m.impact * m.confidence) / Math.max(0.5, m.effort || 1);
    const score = scored ? rice * fitMul(m.fit || 3) / regDiv(m.regRisk || 1) : null;
    const value = scored ? (m.reach * m.impact * fitMul(m.fit || 3)) / (25 * 1.4) * 100 : null; // 0–100
    const hits = signalHits(i.signals);
    const n30 = hits.filter((s) => s.age <= 30).length, prev = hits.filter((s) => s.age > 30).length / 2;
    const quad = !scored ? 'Unscored' : value >= 45 ? (m.effort <= 5 ? 'Quick win' : 'Big bet') : (m.effort <= 5 ? 'Fill-in' : 'Reconsider');
    return { ...i, score, value, hits, n30, n90: hits.length, trend: (n30 + 1) / (prev + 1), quad };
  }
  const scoreFmt = (x) => (x == null || !Number.isFinite(x) ? 'Unscored' : x >= 10 ? x.toFixed(0) : x.toFixed(1));
  const trendTxt = (i) => (i.trend >= 1.5 ? `<span class="up" title="Signals in the last 30 days vs the 30-day average before">▲ rising</span>` : i.trend <= 0.6 ? '<span class="down">▼ fading</span>' : '<span class="muted">steady</span>');
  const nextId = () => { const nums = ideas().map((i) => +(String(i.id).match(/^I-(\d+)/)?.[1] || 0)); return 'I-' + String(Math.max(0, ...nums) + 1).padStart(2, '0'); };
  const initName = (id) => S.init?.[id] ? `${S.init[id].code} · ${S.init[id].name}` : id;

  // Suggestions: strategic moves from peers this fortnight that no idea covers yet.
  function suggestions(all) {
    const covered = all.filter((i) => (i.signals || '').trim().length > 2).map((i) => { try { return new RegExp(i.signals, 'i'); } catch { return null; } }).filter(Boolean);
    const groups = ['Indonesia competitors', 'Regional & global payments', 'Crypto exchanges', 'Stablecoins & digital assets'];
    const seen = new Set();
    return S.signals.filter((s) => !s.noise && s.age <= 14 && groups.includes(s.group) && (s.events || []).some((e) => ['Product launch', 'Partnership', 'Expansion', 'Licence & approval'].includes(e)) && !covered.some((re) => re.test(s.title)))
      .sort((a, c) => (c.tierKey === 'official') - (a.tierKey === 'official') || c.score - a.score)
      .filter((s) => !seen.has(s.entityClean) && seen.add(s.entityClean)).slice(0, 6);
  }

  // ---------- form (create / edit) ----------
  const opts = (arr, cur) => arr.map((v) => `<option ${String(v) === String(cur) ? 'selected' : ''}>${esc(v)}</option>`).join('');
  function ideaForm(i = {}) {
    const m = i.metrics || {};
    const d = document.querySelector('#modal');
    d.innerHTML = `<div class="mh"><h2>${i.id && !i._new ? 'Edit idea ' + esc(i.id) : 'New idea'}</h2><button class="btn sm" data-act="close">Close</button></div>
    <form class="mb idea-form" data-idea-form="${esc(i.id || '')}" data-new="${i._new || !i.id ? '1' : ''}">
      <label class="fld wide"><span>Title</span><input name="title" required maxlength="160" value="${esc(i.title || '')}" placeholder="What would we build or change?"></label>
      <div class="frow"><label class="fld"><span>Theme</span><select name="theme">${opts(THEMES(), i.theme)}</select></label><label class="fld"><span>Status</span><select name="status">${opts(STATUSES, i.status || 'New')}</select></label><label class="fld"><span>Owner</span><input name="owner" value="${esc(i.owner || '')}" placeholder="Role or email"></label><label class="fld"><span>Origin</span><select name="origin">${opts(['Signals', 'Analysis', 'Benchmark', 'Signals + benchmark', 'Research', 'Team'], i.origin || 'Team')}</select></label></div>
      <label class="fld wide"><span>Problem / opportunity</span><textarea name="problem" rows="3">${esc(i.problem || '')}</textarea></label>
      <label class="fld wide"><span>Proposal</span><textarea name="proposal" rows="3">${esc(i.proposal || '')}</textarea></label>
      <div class="frow"><label class="fld"><span>Who benefits</span><input name="beneficiaries" value="${esc(i.beneficiaries || '')}"></label><label class="fld"><span>Next step</span><input name="next" value="${esc(i.next || '')}"></label></div>
      <div class="frow"><label class="fld"><span>Success metrics (one per line)</span><textarea name="kpis" rows="3">${esc((i.kpis || []).join('\n'))}</textarea></label><label class="fld"><span>Risks (one per line)</span><textarea name="risks" rows="3">${esc((i.risks || []).join('\n'))}</textarea></label></div>
      <fieldset class="scores"><legend>Priority estimates · optional, enter your own assessment</legend>
        <label class="fld"><span>Reach (1–5)</span><select name="reach">${opts(['', 1, 2, 3, 4, 5], m.reach)}</select></label>
        <label class="fld"><span>Impact (1–5)</span><select name="impact">${opts(['', 1, 2, 3, 4, 5], m.impact)}</select></label>
        <label class="fld"><span>Confidence</span><select name="confidence">${opts(['', 0.5, 0.6, 0.7, 0.8, 0.9, 1], m.confidence)}</select></label>
        <label class="fld"><span>Effort (person-months)</span><input name="effort" type="number" min="0.5" max="36" step="0.5" value="${esc(m.effort ?? '')}"></label>
        <label class="fld"><span>Strategic fit (1–5)</span><select name="fit">${opts(['', 1, 2, 3, 4, 5], m.fit)}</select></label>
        <label class="fld"><span>Regulatory complexity (1–5)</span><select name="regRisk">${opts(['', 1, 2, 3, 4, 5], m.regRisk)}</select></label>
      </fieldset>
      <label class="fld wide"><span>Signal keywords — headlines matching these count as live evidence (separate with |)</span><input name="signals" value="${esc(i.signals || '')}" placeholder="e.g. qris|cross-border|remittance"></label>
      <fieldset class="scores"><legend>Related initiatives</legend>${(S.P?.initiatives || []).map((x) => `<label class="chk"><input type="checkbox" name="related" value="${esc(x.id)}" ${(i.related || []).includes(x.id) ? 'checked' : ''}> ${esc(x.code)} ${esc(x.name)}</label>`).join('')}</fieldset>
      ${i._evidence ? `<input type="hidden" name="_evidence" value="${esc(JSON.stringify(i._evidence))}">` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary">Save idea</button></div>
    </form>`;
    d.showModal();
  }
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('form[data-idea-form]'); if (!f) return;
    e.preventDefault();
    const fd = new FormData(f);
    const isNew = !!f.dataset.new;
    const id = isNew ? nextId() : f.dataset.ideaForm;
    const base = isNew ? { id, created: today(), evidence: [], cases: [], log: [] } : (ideas().find((x) => x.id === id) || { id });
    const lines = (k) => String(fd.get(k) || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const num = (k) => String(fd.get(k) || '').trim() ? +fd.get(k) : null;
    const obj = { ...strip(base), title: fd.get('title'), theme: fd.get('theme'), status: fd.get('status'), owner: fd.get('owner'), origin: fd.get('origin'), problem: fd.get('problem'), proposal: fd.get('proposal'), beneficiaries: fd.get('beneficiaries'), next: fd.get('next'), kpis: lines('kpis'), risks: lines('risks'), signals: fd.get('signals'), related: fd.getAll('related'),
      metrics: { reach: num('reach'), impact: num('impact'), confidence: num('confidence'), effort: num('effort'), fit: num('fit'), regRisk: num('regRisk') } };
    if (fd.get('_evidence')) obj.evidence = [...(obj.evidence || []), ...JSON.parse(fd.get('_evidence'))];
    obj.log = [...(base.log || []), logEntry(isNew ? 'created the idea' : 'edited the idea')];
    try { await ideaStore.save(obj); document.querySelector('#modal').close(); toast(isNew ? 'Idea added' : 'Idea saved'); location.hash = '#/ideas/' + id; render(true); } catch (err) { toast('Could not save: ' + err.message); }
  });
  const strip = (i) => Object.fromEntries(Object.entries(i).filter(([k]) => !k.startsWith('_') && !['score', 'value', 'hits', 'n30', 'n90', 'trend', 'quad', 'edited'].includes(k)));

  async function patchIdea(id, patch, what) {
    const i = ideas().find((x) => x.id === id); if (!i) return;
    const obj = { ...strip(i), ...patch, log: [...(i.log || []), logEntry(what)] };
    await ideaStore.save(obj); render(true);
  }
  function charter(i) {
    return [`INITIATIVE CHARTER (draft from Ideas bank ${i.id})`, '', `Name: ${i.title}`, `Track: ${/AI/.test(i.theme) ? 'AI & automation' : 'Digital-asset rails'}`, `Stage: Proposed`, `Accountable owner: ${i.owner || 'TBC'}`, '',
      'Why (problem):', i.problem || '', '', 'Objective (proposal):', i.proposal || '', '', `Who benefits: ${i.beneficiaries || ''}`, '',
      'Success metrics:', ...(i.kpis || []).map((k) => '- ' + k), '', 'Key risks:', ...(i.risks || []).map((k) => '- ' + k), '',
      `First gate (30 days): ${i.next || ''}`, '', `Priority score ${scoreFmt(i.score)} (${i.quad}) — Reach ${i.metrics.reach}, Impact ${i.metrics.impact}, Confidence ${i.metrics.confidence}, Effort ${i.metrics.effort} pm, Fit ${i.metrics.fit}, Regulatory ${i.metrics.regRisk}`, '',
      'Evidence:', ...(i.evidence || []).map((e) => `- ${e.title || e.note || e.kind}${e.url && !e.url.startsWith('#') ? ' — ' + e.url : ''}`), '', 'Case studies:', ...(i.cases || []).map((c) => `- ${c.who}: ${c.title} — ${c.url}`)].join('\n');
  }
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-idea]'); if (!t || t.tagName === 'SELECT') return;
    e.preventDefault();
    const a = t.dataset.idea, id = t.dataset.id;
    const i = id && ideas().find((x) => x.id === id);
    try {
      if (a === 'new') ideaForm({ _new: true });
      if (a === 'edit' && i) ideaForm(i);
      if (a === 'from-signal') { const s = S.signals.find((x) => x.id === id); if (s) ideaForm({ _new: true, title: 'Respond to: ' + s.title.replace(/\s+-\s+[^-]+$/, ''), origin: 'Signals', status: 'New', problem: `${s.entityClean} (${s.group}) — ${s.title.replace(/\s+-\s+[^-]+$/, '')} (${s.date}). What does this mean for Fazz?`, _evidence: [{ kind: 'news', id: s.id, title: s.title.replace(/\s+-\s+[^-]+$/, ''), url: s.sourceUrl, date: s.date, publisher: s.publisher, note: 'Triggering signal' }] }); }
      if (a === 'promote' && i) {
        const draft=C.programmePortfolio().initiatives.find(p=>p.fromIdea===i.id);
        const pid=draft?.id || 'idea-'+i.id.toLowerCase();
        const payload=draft || {id:pid,code:i.code || i.id,name:i.title,track:/AI/.test(i.theme)?'ai':'rails',stage:'Proposed',rag:'grey',owner:i.owner || 'Unassigned',objective:i.proposal,why:i.problem,nextGate:{name:'Charter review',date:new Date(Date.now()+30*DAY).toISOString().slice(0,10),criteria:[i.next].filter(Boolean)},milestones:[],progress:0,keywords:[],updates:[],fromIdea:i.id};
        if(team()){
          if(!C.teamApi.recs('initiative','initiative:'+pid).length)await C.teamApi.api('/api/records',{method:'POST',body:{kind:'initiative',ref:'initiative:'+pid,payload}});
          await C.teamApi.refresh();
        } else { const saved=store.get('initiatives',{}); if(!saved[pid]){saved[pid]=payload;store.set('initiatives',saved);} }
        await patchIdea(id,{status:'Initiative',promotedAt:today()},'created proposed initiative '+pid);
        location.hash='#/initiative/'+pid;render(true);toast(team()?'Shared proposed initiative ready':'Proposed initiative saved in this browser');
      }
      if (a === 'charter' && i) openModal('Initiative charter · ' + i.id, charter(i));
      if (a === 'delete' && i && confirm('Remove idea ' + i.id + '?')) { await ideaStore.save({ ...strip(i), deleted: true, log: [...(i.log || []), logEntry('removed the idea')] }); location.hash = '#/ideas'; }
      if (a === 'add-ev' && i) { const f = t.closest('form'); const fd = new FormData(f); const url = String(fd.get('url') || '').trim(); if (!/^https?:\/\//i.test(url)) return toast('Use an https:// or http:// source link'); const kind = fd.get('type'); const entry = { kind: kind === 'case' ? 'case' : 'web', title: fd.get('title') || url, url, note: fd.get('note') || '', date: today(), publisher: (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })() }; if (kind === 'case') await patchIdea(id, { cases: [...(i.cases || []), { who: fd.get('who') || entry.publisher, title: entry.title, url, date: today(), source: entry.publisher, lesson: entry.note }] }, 'added a case study'); else await patchIdea(id, { evidence: [...(i.evidence || []), entry] }, 'added evidence'); toast('Added'); }
      if (a === 'export-csv') { const rows = [['id', 'title', 'theme', 'status', 'owner', 'priority', 'quadrant', 'reach', 'impact', 'confidence', 'effort_pm', 'fit', 'reg_complexity', 'signals_30d', 'evidence', 'case_studies']].concat(ideas().map((x) => [x.id, x.title, x.theme, x.status, x.owner, scoreFmt(x.score), x.quad, x.metrics.reach, x.metrics.impact, x.metrics.confidence, x.metrics.effort, x.metrics.fit, x.metrics.regRisk, x.n30, (x.evidence || []).length, (x.cases || []).length])); download('ideas-bank.csv', rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); }
      if (a === 'export-json') download('ideas-bank.json', JSON.stringify({ exportedAt: new Date().toISOString(), ideas: ideas().map(strip) }, null, 1), 'application/json');
      if (a === 'import') document.querySelector('#idea-import')?.click();
    } catch (err) { toast('Could not save: ' + err.message); }
  });
  document.addEventListener('change', async (e) => {
    if (e.target.id === 'idea-import' && e.target.files?.[0]) {
      try { const j = JSON.parse(await e.target.files[0].text()); for (const x of j.ideas || []) await ideaStore.save({ ...x, log: [...(x.log || []), logEntry('imported')] }); toast(`Imported ${(j.ideas || []).length} ideas`); render(true); } catch (err) { toast('Import failed: ' + err.message); }
    }
  });
  document.addEventListener('change', async (e) => { const t = e.target.closest('select[data-idea="status"]'); if (t) { try { await patchIdea(t.dataset.id, { status: t.value }, 'changed status to ' + t.value); toast('Status updated'); } catch (err) { toast('Could not save: ' + err.message); } } });
  document.addEventListener('input', (e) => { const t = e.target.closest('input[data-metric]'); if (!t) return; const o = t.closest('.adjust'); const out = o.querySelector(`[data-out="${t.dataset.metric}"]`); if (out) out.textContent = t.value; });
  document.addEventListener('change', async (e) => { const t = e.target.closest('input[data-metric]'); if (!t) return; const i = ideas().find((x) => x.id === t.dataset.id); if (!i) return; try { await patchIdea(i.id, { metrics: { ...i.metrics, [t.dataset.metric]: +t.value } }, `set ${t.dataset.metric} to ${t.value}`); } catch (err) { toast('Could not save: ' + err.message); } });
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

  const EV_LABEL = { news: 'Headline', research: 'Research', voice: 'Customer voice (live)', status: 'Service status (live)', web: 'Link', link: 'In this platform', case: 'Case study' };
  function evidenceRow(e) {
    if (e.kind === 'research') { const r = (S.research?.items || []).find((x) => x.id === e.id); return `<li><span class="pill">${EV_LABEL.research}</span> <a href="#/research/${esc(e.id)}">${esc(r?.title || e.title)}</a> <span class="tiny muted">${esc(r?.publisher || e.publisher || '')}</span>${e.note ? `<div class="tiny muted">${esc(e.note)}</div>` : ''}</li>`; }
    if (e.kind === 'voice') { const a = APPS().find((x) => x.id === e.app), v = voiceOf(e.app); return `<li><span class="pill accent">${EV_LABEL.voice}</span> <a href="#/apps/${esc(e.app)}">${esc(a?.name || e.app)}</a>: ${v ? `${pct(v.negativeShare)} of 2026 reviews are 1–2★; unhappy customers mention ${list(topTerms(v, 'neg', 4), 4)}` : 'not available'}${e.note ? `<div class="tiny muted">${esc(e.note)}</div>` : ''}</li>`; }
    if (e.kind === 'status') { const s = SVC().find((x) => x.id === e.svc); const last = (s?.incidents || []).find((x) => x.environment === 'production'); return `<li><span class="pill accent">${EV_LABEL.status}</span> <a href="#/status/${esc(e.svc)}">${esc(s?.name || e.svc)}</a>: ${s ? `${s.stats?.production90d ?? 0} production incidents in 90 days${last ? `; latest “${esc(last.name)}” (${esc(fmtShort(last.createdAt))})` : ''}` : 'not available'}</li>`; }
    const ext = e.url && !e.url.startsWith('#');
    return `<li><span class="pill">${EV_LABEL[e.kind] || 'Link'}</span> <a href="${esc(e.url || '#')}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${esc(e.title || e.url)}</a> <span class="tiny muted">${esc([e.publisher, e.date && fmtShort(e.date)].filter(Boolean).join(' · '))}</span>${e.note ? `<div class="tiny muted">${esc(e.note)}</div>` : ''}</li>`;
  }

  V.ideas = (q, arg) => {
    if (arg) return ideaDetail(decodeURIComponent(arg), q);
    const all = ideas();
    const th = q.get('theme') || 'all', st = q.get('st') || 'all', sel = q.get('sel') || '', src = q.get('src') || 'all';
    const srcOk = (i) => src === 'all' || (src === 'strategy' ? !!i.playbook : !i.playbook);
    const shown = all.filter((i) => srcOk(i) && (th === 'all' || i.theme === th) && (st === 'all' || i.status === st)).sort((a, c) => c.score - a.score);
    const ranked = [...all].filter((i) => i.status !== 'Parked' && i.score != null).sort((a, c) => c.score - a.score);
    const quick = ranked.filter((i) => i.quad === 'Quick win'), rising = all.filter((i) => i.trend >= 1.5 && i.n30 >= 5);
    const sug = suggestions(all);
    const selI = sel && all.find((i) => i.id === sel);
    const maxS = Math.max(1, ...all.map((i) => i.score));
    const tk = [
      `${b('Pipeline:')} ${all.length} ideas — ${list(STATUSES.map((s) => [s, all.filter((i) => i.status === s).length]).filter((x) => x[1]).map(([s, n]) => `${n} ${s.toLowerCase()}`), 5)}.`,
      ranked.length ? `${b('Top priorities:')} ${list(ranked.slice(0, 3).map((i) => `<a href="#/ideas/${esc(i.id)}">${esc(i.title)}</a> (${scoreFmt(i.score)})`))}.` : '',
      quick.length ? `${b('Quick wins (high value, ≤5 person-months):')} ${list(quick.slice(0, 3).map((i) => `<a href="#/ideas/${esc(i.id)}">${esc(i.id)}</a>`))}.` : '',
      rising.length ? `${b('Market is moving on:')} ${list(rising.slice(0, 3).map((i) => `${esc(i.id)} (${i.n30} matching headlines in 30 days, rising)`))} — evidence is getting stronger.` : '',
      sug.length ? `${b('New this fortnight:')} ${sug.length} competitor moves aren’t covered by any idea yet — see “Suggested from signals”.` : '',
    ];
    const seg = (key, vals, cur, short = (x) => x) => `<div class="seg" role="group"><button data-q="${key}=all" aria-pressed="${cur === 'all'}">All</button>${vals.map((v) => `<button data-q="${key}=${encodeURIComponent(v)}" aria-pressed="${cur === v}">${esc(short(v))}</button>`).join('')}</div>`;
    return `<div class="page-head"><div><p class="eyebrow">PMO workspace · ideas</p><h1>Ideas bank</h1><p class="lede">Every idea in one pipeline: the 16 ideas and baseline check from the <a href="#/strategy">Open Capital Network strategy</a> (each with a full playbook: plan, RACI, risks, permissions, economics and case studies) plus opportunities spotted in market signals and benchmarking. Scored, evidence-backed, editable by the team and promotable to an initiative. (Customer app comments are handled in <a href="#/tickets">Review tickets</a>.)</p></div>
      <div class="row"><button class="btn primary" data-idea="new">+ New idea</button><button class="btn sm" data-idea="export-csv">Export CSV</button><button class="btn sm" data-idea="export-json">Export JSON</button><button class="btn sm" data-idea="import">Import</button><input type="file" id="idea-import" accept="application/json" hidden></div></div>
    ${takeaways(tk)}
    <div class="split hub">${card('Value vs effort · click a bubble', matrix(all, sel) + `<div class="legend">${STATUSES.map((s) => `<span><i class="dot st-${s}"></i>${s}</span>`).join('')}<span>Bubble size = matching headlines (90 days)</span></div>`)}${card('Priority ranking', hbars(ranked.slice(0, 10).map((i) => ({ label: esc(i.id + ' ' + firstSentence(i.title, 48)), value: i.score, display: scoreFmt(i.score), cls: i.quad === 'Quick win' ? 'good' : '', q: 'sel=' + (sel === i.id ? 'all' : i.id), scroll: 'idea-results', on: sel === i.id, tip: i.title, note: i.quad }))), '<span class="tiny muted">RICE × fit ÷ regulatory</span>')}</div>
    <div id="idea-results" class="anchor">${selI ? ideaSummary(selI) : ''}</div>
    ${section('All ideas', `${shown.length} shown`, `<div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap"><div class="seg" role="group">${[['all', 'All sources'], ['strategy', 'Strategy deck'], ['market', 'Market signals']].map(([k, l]) => `<button data-q="src=${k}" aria-pressed="${src === k}">${l}</button>`).join('')}</div>${seg('theme', THEMES(), th)}${seg('st', STATUSES, st)}</div><div class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Idea</th><th>Status</th><th class="num">Priority</th><th>Quadrant</th><th class="num" title="Reach · Impact · Confidence · Effort (person-months) · Fit · Regulatory complexity">R · I · C · E · Fit · Reg</th><th class="num">Signals 30d</th><th class="num">Evidence</th><th>Owner</th></tr></thead><tbody>${shown.map((i, k) => `<tr class="link" data-href="#/ideas/${esc(i.id)}"><td class="small muted">${esc(i.id)}</td><td class="small"><b>${esc(i.title)}</b><div class="tiny muted">${i.playbook ? `<b>${esc(i.job)}</b> · ${esc(i.horizon)} · plan ${(i.playbook.tasks || []).filter((t) => t.status === 'Done').length}/${(i.playbook.tasks || []).length} · ` : ''}${esc(i.theme)} · ${esc(i.origin || '')}${i.related?.length ? ' · relates to ' + i.related.map((r) => esc(S.init?.[r]?.code || r)).join(', ') : ''}</div></td><td><span class="pill ${ST_CLS[i.status] || ''}">${esc(i.status)}</span></td><td class="num"><b>${scoreFmt(i.score)}</b></td><td class="small">${esc(i.quad)}</td><td class="num small">${i.metrics.reach} · ${i.metrics.impact} · ${i.metrics.confidence} · ${i.metrics.effort} · ${i.metrics.fit} · ${i.metrics.regRisk}</td><td class="num small">${i.n30} ${trendTxt(i)}</td><td class="num small">${(i.evidence || []).length} + ${(i.cases || []).length} cases</td><td class="small">${esc(i.owner || '—')}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">No ideas match.</td></tr>'}</tbody></table></div></div>`)}
    ${section('Suggested from signals', 'Competitor and partner moves in the last 14 days that no idea covers yet — turn one into an idea in a click', sug.length ? `<div class="card flush">${sug.map((s) => `<div class="sug">${sigRow(s, { compact: true })}<button class="btn sm" data-idea="from-signal" data-id="${esc(s.id)}">+ Turn into idea</button></div>`).join('')}</div>` : '<div class="empty">Every recent strategic move is already covered by an idea.</div>')}
    ${details('How the priority score works', `<p class="small">${esc(S.ideasSeed?.scoring || '')}</p><ul class="small"><li><b>Reach</b> 1–5: how many customers, merchants or partners it touches.</li><li><b>Impact</b> 1–5: how much it moves revenue, cost, risk or experience for each of them.</li><li><b>Confidence</b> 0.5–1.0: strength of the evidence (headlines, reviews, incidents, research, case studies).</li><li><b>Effort</b>: person-months to a first live version.</li><li><b>Strategic fit</b> 1–5: alignment with Fazz's stablecoin-rails and AI strategy (×0.6 to ×1.4).</li><li><b>Regulatory complexity</b> 1–5: licences and approvals needed (÷1.0 to ÷1.6).</li></ul><p class="small"><b>Quadrants:</b> value = Reach × Impact × Fit (0–100). Quick win = value ≥ 45 and effort ≤ 5; Big bet = value ≥ 45 and effort &gt; 5; Fill-in = lower value, low effort; Reconsider = lower value, high effort.</p><p class="small"><b>Live signals:</b> each idea has keywords; headlines that match them in the last 90 days count as evidence, and the trend compares the last 30 days with the 60 days before.</p>`)}`;
  };
  function matrix(all, sel) {
    const pts = all.filter(i=>i.score != null).map((i) => ({ x: Math.min(14, i.metrics.effort), y: Math.min(100, i.value), r: 6 + Math.min(16, Math.sqrt(i.n90) * 1.6), label: i.id, name: i.title, on: sel === i.id, cls: 'st-' + i.status, q: 'sel=' + (sel === i.id ? 'all' : i.id), scroll: 'idea-results', title: `${i.id} ${i.title} — priority ${scoreFmt(i.score)}, ${i.quad}` }));
    return H.scatter(pts, { xLabel: 'Effort (person-months)', yLabel: 'Value (reach × impact × fit)', xMin: 0, xMax: 14, yMin: 0, yMax: 100, xFmt: (v) => v.toFixed(0), yFmt: (v) => Math.round(v), quads: [{ x: 'l', y: 't', t: '↖ Quick wins' }, { x: 'r', y: 't', t: 'Big bets ↗' }] });
  }
  function ideaSummary(i) {
    return section(`${esc(i.id)} · ${esc(i.title)}`, `<span class="pill ${ST_CLS[i.status] || ''}">${esc(i.status)}</span> ${esc(i.theme)} · priority ${scoreFmt(i.score)} · ${esc(i.quad)} · ${H.chip ? H.chip(esc(i.id), 'sel=all', 'idea-results') : ''}`, `<div class="card"><p class="small"><b>Problem.</b> ${esc(i.problem || '')}</p><p class="small"><b>Proposal.</b> ${esc(i.proposal || '')}</p><p class="small"><b>Evidence:</b> ${(i.evidence || []).length} items, ${(i.cases || []).length} case studies, ${i.n30} matching headlines in 30 days ${trendTxt(i)}.</p><p class="small"><b>Next step.</b> ${esc(i.next || '—')}</p><a class="btn sm primary" href="#/ideas/${esc(i.id)}">Open idea →</a></div>`);
  }
  function ideaDetail(id, q) {
    const i = ideas().find((x) => x.id === id);
    if (!i) return `<div class="empty">Idea not found. <a href="#/ideas">Back to the ideas bank</a></div>`;
    const m = i.metrics;
    const movers = {}; i.hits.forEach((s) => { movers[s.entityClean] = (movers[s.entityClean] || 0) + 1; });
    const moverRows = Object.entries(movers).sort((a, c) => c[1] - a[1]).slice(0, 8);
    const weeks = Array.from({ length: 12 }, (_, k) => { const end = Date.now() - k * 7 * DAY, start = end - 7 * DAY; return { key: 'w' + k, label: new Date(start + DAY).toISOString().slice(5, 10).split('-').reverse().join('/'), parts: [{ v: i.hits.filter((s) => { const t = new Date(s.date + 'T12:00:00').getTime(); return t >= start && t < end; }).length, cls: 'c-fazz', name: 'Matching headlines' }] }; }).reverse();
    const slider = (k, label, min, max, step) => `<label class="fld"><span>${label} <b data-out="${k}">${m[k]}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${m[k]}" data-metric="${k}" data-id="${esc(i.id)}"></label>`;
    const prompt = `I am a PMO manager at an Indonesian fintech (Fazz: stablecoin rails XSGD/XUSD/XIDR, agent and merchant apps). Draft a one-page proposal for this idea, with a pilot plan, risks and a decision request.\n\nIdea: ${i.title}\nProblem: ${i.problem}\nProposal: ${i.proposal}\nSuccess metrics: ${(i.kpis || []).join('; ')}\nEvidence: ${(i.evidence || []).map((e) => e.title || e.note).filter(Boolean).join('; ')}\nCase studies: ${(i.cases || []).map((c) => c.who + ' — ' + c.title).join('; ')}`;
    const P_HEAD = `<div class="page-head"><div><p class="eyebrow"><a href="#/ideas">Ideas bank</a> · ${esc(i.id)} · ${esc(i.theme)}</p><h1>${esc(i.title)}</h1><p class="lede">${esc(i.origin || '')} · owner ${esc(i.owner || 'unassigned')} · created ${esc(fmtShort(i.created))}${i.updated ? ' · updated ' + esc(fmtShort(i.updated)) : ''}${i._by ? ' by ' + esc(i._by) : ''}</p></div>
      <div class="row"><select data-idea="status" data-id="${esc(i.id)}" aria-label="Status">${opts(STATUSES, i.status)}</select><button class="btn sm" data-idea="edit" data-id="${esc(i.id)}">Edit</button>${i.status === 'Initiative' ? `<button class="btn sm" data-idea="charter" data-id="${esc(i.id)}">Charter</button>` : `<button class="btn sm primary" data-idea="promote" data-id="${esc(i.id)}" title="Create an initiative from this idea">Promote to initiative</button>`}<a class="btn sm" href="${esc('https://claude.ai/new?q=' + encodeURIComponent(prompt))}" target="_blank" rel="noopener">Draft one-pager with Claude ↗</a><button class="btn sm" data-idea="delete" data-id="${esc(i.id)}">Remove</button></div></div>
`;
    const P_KPIS = `    <div class="kpis">
      <div class="kpi"><div class="v">${scoreFmt(i.score)}</div><div class="l">Priority score</div></div>
      <div class="kpi ${i.quad === 'Quick win' ? 'good' : ''}"><div class="v" style="font-size:20px">${esc(i.quad)}</div><div class="l">${i.value==null?'Enter priority estimates':`Value ${Math.round(i.value)} · effort ${m.effort} pm`}</div></div>
      <div class="kpi"><div class="v">${m.confidence ?? '—'}</div><div class="l">Confidence</div></div>
      <div class="kpi ${i.trend >= 1.5 ? 'warn' : ''}"><div class="v">${i.n30}</div><div class="l">Matching headlines, 30d<br>${trendTxt(i)}</div></div>
      <div class="kpi"><div class="v">${(i.evidence || []).length + (i.cases || []).length}</div><div class="l">Evidence + case studies</div></div>
    </div>
`;
    const P_GRID1 = `    <div class="grid g2">
      ${card('The idea', `<p class="small"><b>Problem / opportunity.</b> ${esc(i.problem || '—')}</p><p class="small"><b>Proposal.</b> ${esc(i.proposal || '—')}</p><p class="small"><b>Who benefits.</b> ${esc(i.beneficiaries || '—')}</p><p class="small"><b>Next step.</b> ${esc(i.next || '—')}</p>${i.related?.length ? `<p class="small"><b>Related initiatives.</b> ${i.related.map((r) => `<a class="pill accent" href="#/initiative/${esc(r)}">${esc(initName(r))}</a>`).join(' ')}</p>` : ''}`)}
      ${card('Adjust priority', i.score==null ? '<p>Priority is unscored. Use Edit to enter your own estimates; no default commercial assumptions have been supplied.</p>' : `<div class="adjust">${slider('reach', 'Reach', 1, 5, 1)}${slider('impact', 'Impact', 1, 5, 1)}${slider('confidence', 'Confidence', 0.5, 1, 0.1)}${slider('effort', 'Effort (person-months)', 0.5, 24, 0.5)}${slider('fit', 'Strategic fit', 1, 5, 1)}${slider('regRisk', 'Regulatory complexity', 1, 5, 1)}</div><p class="tiny muted" style="margin:6px 0 0">Changes save when you release the slider and are logged below. Score = Reach × Impact × Confidence ÷ Effort × fit ÷ regulatory.</p>`)}
    </div>
`;
    const P_GRID2 = `    <div class="grid g2">${card('Success metrics', `<ul class="small">${(i.kpis || []).map((k) => `<li>${esc(k)}</li>`).join('') || '<li class="muted">Add success metrics via Edit.</li>'}</ul>`)}${card('Risks', `<ul class="small">${(i.risks || []).map((k) => `<li>${esc(k)}</li>`).join('') || '<li class="muted">None recorded.</li>'}</ul>`)}</div>
`;
    const P_EV = `    ${section('Evidence', 'Headlines, research and live platform data behind the idea', `<div class="card"><ul class="plain ev-list">${(i.evidence || []).map(evidenceRow).join('') || '<li class="muted">No evidence yet.</li>'}</ul>${addForm(i, 'evidence')}</div>`)}
`;
    const P_CASES = `    ${section('Case studies', 'What others did, and what Fazz can learn', `<div class="cases">${(i.cases || []).map((c) => `<div class="case"><p class="eyebrow">${esc(c.who)}</p><a href="${esc(c.url)}" target="_blank" rel="noopener"><b>${esc(c.title)}</b></a><p class="tiny muted">${esc([c.source, c.date && fmtShort(c.date)].filter(Boolean).join(' · '))}</p><p class="small"><b>Lesson for Fazz.</b> ${esc(c.lesson || '')}</p></div>`).join('') || '<div class="empty">No case studies yet.</div>'}</div>${addForm(i, 'case')}`)}
`;
    const P_MOVING = `    ${section('Who is already moving', `Live: headlines matching this idea's keywords (<code>${esc(i.signals || '—')}</code>) in the last 90 days`, `<div class="grid g2">${card('Matching headlines per week', columns(weeks))}${card('Companies in those headlines', moverRows.length ? hbars(moverRows.map(([n, c]) => ({ label: esc(n), value: c, href: S.coSet?.has(n) ? '#/company/' + encodeURIComponent(n) : '' }))) : '<p class="small muted">No matching headlines yet.</p>')}</div><div class="card flush" style="margin-top:12px">${i.hits.slice(0, 8).map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No matching headlines.</div>'}</div>`)}
`;
    const P_HIST = `    ${section('History', 'Who changed what', `<div class="card"><ul class="plain small">${[...(i.log || [])].reverse().map((l) => `<li>${esc(fmtShort(l.at))} · <b>${esc(l.by)}</b> ${esc(l.what)}</li>`).join('') || `<li class="muted">Seeded on ${esc(fmtShort(i.created))} from the market signals and research in this platform.</li>`}</ul></div>`)}
`;
    const P_ADJ = `${card('Adjust priority', i.score==null ? '<p>Priority is unscored. Use Edit to enter your own estimates; no default commercial assumptions have been supplied.</p>' : `<div class="adjust">${slider('reach', 'Reach', 1, 5, 1)}${slider('impact', 'Impact', 1, 5, 1)}${slider('confidence', 'Confidence', 0.5, 1, 0.1)}${slider('effort', 'Effort (person-months)', 0.5, 24, 0.5)}${slider('fit', 'Strategic fit', 1, 5, 1)}${slider('regRisk', 'Regulatory complexity', 1, 5, 1)}</div><p class="tiny muted" style="margin:6px 0 0">Changes save when you release the slider and are logged below. Score = Reach × Impact × Confidence ÷ Effort × fit ÷ regulatory.</p>`)}`;
    const notes = C.teamApi?.notesFor ? C.teamApi.notesFor('idea:' + i.id) : '';
    if (i.playbook && C.strategy) {
      const tab = q.get('tab') || 'overview';
      return P_HEAD + P_KPIS + C.strategy.playbook(i, q) + (tab === 'overview' ? `<div class="grid g2">${P_ADJ}${card('Live market signals', `<p class="small">${i.n30} matching headlines in 30 days ${trendTxt(i)} · keywords <code>${esc(i.signals || '—')}</code></p>` + (moverRows.length ? hbars(moverRows.slice(0, 6).map(([n, c]) => ({ label: esc(n), value: c, href: S.coSet?.has(n) ? '#/company/' + encodeURIComponent(n) : '' }))) : ''))}</div>` + P_MOVING : '') + (tab === 'cases' ? P_EV : '') + (tab === 'decisions' ? P_HIST + notes : '');
    }
    return P_HEAD + P_KPIS + P_GRID1 + P_GRID2 + P_EV + P_CASES + P_MOVING + P_HIST + notes;
  }
  const addForm = (i, kind) => `<form class="addev" onsubmit="return false"><input type="hidden" name="type" value="${kind}">${kind === 'case' ? '<input name="who" placeholder="Company">' : ''}<input name="title" placeholder="${kind === 'case' ? 'What they did' : 'Title'}"><input name="url" type="url" placeholder="https://source link" required><input name="note" placeholder="${kind === 'case' ? 'Lesson for Fazz' : 'Why it matters'}"><button class="btn sm" data-idea="add-ev" data-id="${esc(i.id)}">+ Add ${kind === 'case' ? 'case study' : 'evidence'}</button></form>`;

  // =====================================================================
  // REVIEW TICKETS — one ticket per customer comment (Fazz apps, 1–2★ Google Play reviews)
  // =====================================================================
  const REVIEWS = () => S.issues?.items || [];
  const TSTAT = ['New', 'Investigating', 'Waiting on customer', 'Bug filed', 'Resolved', 'Not actionable'];
  const T_CLS = { New: 'blue', Investigating: 'amber', 'Waiting on customer': 'amber', 'Bug filed': 'red', Resolved: 'green', 'Not actionable': '' };
  const OPEN = (s) => !['Resolved', 'Not actionable'].includes(s);
  const TYPES = ['Transaction issue', 'Account & verification', 'Bug / app error', 'Fraud report', 'Support experience', 'Fees & pricing', 'Needs review'];
  const THEME_TYPE = { 'Transactions & balance': 'Transaction issue', 'Login & verification': 'Account & verification', 'Reliability & speed': 'Bug / app error', 'Fraud & security': 'Fraud report', 'Customer support': 'Support experience', 'Fees & pricing': 'Fees & pricing', 'Other / unclear': 'Needs review' };
  const TYPE_ORDER = ['Fraud report', 'Transaction issue', 'Bug / app error', 'Account & verification', 'Support experience', 'Fees & pricing', 'Needs review'];
  const MONEY = /saldo|uang|dana\b|hilang|terpotong|belum masuk|tidak masuk|gak masuk|ga masuk|refund|tarik|transfer|pending/i;
  const REPLY = {
    'Transaction issue': 'Halo Kak, mohon maaf atas kendala transaksi/saldo yang Kakak alami. Agar bisa kami cek, silakan hubungi tim kami lewat menu Bantuan di aplikasi dan sertakan ID transaksi. Terima kasih atas kesabarannya.',
    'Account & verification': 'Halo Kak, mohon maaf atas kendala saat masuk atau verifikasi akun. Pastikan aplikasi sudah versi terbaru, lalu hubungi tim kami lewat menu Bantuan agar akun Kakak bisa kami bantu cek. Terima kasih.',
    'Bug / app error': 'Halo Kak, mohon maaf aplikasinya mengalami error/lambat. Tim teknis kami sedang melakukan pengecekan. Mohon perbarui aplikasi ke versi terbaru; jika kendala berlanjut, hubungi kami lewat menu Bantuan. Terima kasih.',
    'Support experience': 'Halo Kak, mohon maaf atas respon kami yang kurang cepat. Masukan ini kami teruskan ke tim layanan. Silakan hubungi kami kembali lewat menu Bantuan, kami bantu prioritaskan. Terima kasih.',
    'Fees & pricing': 'Halo Kak, terima kasih atas masukannya terkait biaya. Rincian biaya dapat dilihat di halaman transaksi sebelum konfirmasi. Masukan Kakak kami sampaikan ke tim terkait. Terima kasih.',
    'Fraud report': 'Halo Kak, keamanan akun Kakak adalah prioritas kami. Jangan pernah membagikan kode OTP, PIN atau kata sandi kepada siapa pun, termasuk yang mengaku dari tim kami. Silakan laporkan kejadian ini lewat menu Bantuan agar segera kami tindak lanjuti.',
    'Needs review': 'Halo Kak, terima kasih atas ulasannya dan mohon maaf atas pengalaman yang kurang menyenangkan. Boleh ceritakan kendalanya lewat menu Bantuan di aplikasi agar bisa kami bantu? Terima kasih.',
  };
  const tid = (r) => 'RV-' + r.id.slice(0, 6).toUpperCase();
  function autoPri(r, type) {
    if (isRecentCriticalReview({...r,type},today())) return 'P1';
    if (type === 'Fraud report' || (type === 'Transaction issue' && MONEY.test(r.text))) return 'P2';
    if (type === 'Account & verification' || type === 'Bug / app error' || (r.thumbs || 0) >= 5) return 'P2';
    if (type === 'Needs review' && r.text.split(/\s+/).length < 8) return 'P4';
    return 'P3';
  }
  function tickets() {
    const saved = ticketStore.all();
    return REVIEWS().map((r) => {
      const id = tid(r), s = saved[id] || {};
      const type = s.type || THEME_TYPE[r.themes[0]] || 'Needs review';
      const autoP = autoPri(r, type);
      return { ...r, tid: id, type, autoType: THEME_TYPE[r.themes[0]] || 'Needs review', priority: s.priority==='P1'&&!isRecentCriticalReview({...r,type},today())?'P2':s.priority || autoP, autoP, status: s.status || 'New', owner: s.owner || '', bug: s.bug || '', notes: s.notes || [], log: s.log || [], resolvedAt: s.resolvedAt, saved: !!saved[id] };
    });
  }
  const priCls = (p) => (p === 'P1' ? 'red' : p === 'P2' ? 'amber' : '');
  async function patchTicket(t, patch, what) {
    const s = ticketStore.all()[t.tid] || { id: t.tid, review: t.id, app: t.app, created: today() };
    await ticketStore.save({ ...s, ...patch, log: [...(s.log || []), logEntry(what)] });
  }
  const jiraText = (t) => [`[${t.priority}] ${t.appName}: ${t.type.toLowerCase()} — ${t.tid}`, '', `Customer comment (${t.score}★, ${t.date}, Google Play, app version ${t.version || 'not reported'}):`, `"${t.text}"`, '', `Type: ${t.type} · Status: ${t.status}${t.owner ? ' · Owner: ' + t.owner : ''}${t.thumbs ? ` · ${t.thumbs} people found this review helpful` : ''}`, `Similar comments on ${t.appName} in the last 30 days: ${similar(t, 30).length}`, '', 'Steps: reproduce on the reported version, check the customer’s transaction/account logs via support, confirm fix, reply on Google Play.', `Source: ${location.href.split('#')[0]}#/tickets/${t.tid}`].join('\n');
  const similar = (t, days = 90) => tickets().filter((x) => x.tid !== t.tid && x.app === t.app && x.type === t.type && age(x.date) <= days);
  const sel = new Set();

  document.addEventListener('change', async (e) => {
    const t = e.target.closest('[data-tk]'); if (!t || t.tagName === 'BUTTON') return;
    const f = t.dataset.tk;
    if (f === 'pick') { t.checked ? sel.add(t.dataset.id) : sel.delete(t.dataset.id); const bar = document.querySelector('.bulk'); if (bar) { bar.hidden = !sel.size; bar.querySelector('.n').textContent = sel.size; } return; }
    if (f === 'pickall') { document.querySelectorAll('input[data-tk="pick"]').forEach((c) => { c.checked = t.checked; t.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id); }); const bar = document.querySelector('.bulk'); if (bar) { bar.hidden = !sel.size; bar.querySelector('.n').textContent = sel.size; } return; }
    if (f.startsWith('bulk-')) return;
    const tk = tickets().find((x) => x.tid === t.dataset.id); if (!tk) return;
    const v = t.value;
    try {
      if (f === 'status') await patchTicket(tk, { status: v, ...(v === 'Resolved' ? { resolvedAt: today() } : {}) }, 'set status to ' + v);
      if (f === 'priority') await patchTicket(tk, { priority: v }, 'set priority to ' + v);
      if (f === 'type') await patchTicket(tk, { type: v }, 'set type to ' + v);
      if (f === 'owner') await patchTicket(tk, { owner: v }, 'assigned to ' + (v || 'nobody'));
      if (f === 'bug') await patchTicket(tk, { bug: v }, 'linked bug ' + (v || '(removed)'));
      toast('Saved'); render(true);
    } catch (err) { toast('Could not save: ' + err.message); }
  });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button[data-tk]'); if (!t) return;
    e.stopPropagation();
    const tk = t.dataset.id && tickets().find((x) => x.tid === t.dataset.id);
    try {
      if (t.dataset.tk === 'jira' && tk) openModal('Issue text · ' + tk.tid, jiraText(tk));
      if (t.dataset.tk === 'reply') copy(REPLY[t.dataset.type] || REPLY['Needs review']);
      if (t.dataset.tk === 'note' && tk) { const ta = document.querySelector('#tk-note'); if (ta?.value.trim()) { await patchTicket(tk, { notes: [...tk.notes, { at: new Date().toISOString(), by: who(), text: ta.value.trim() }] }, 'added a note'); toast('Note added'); render(true); } }
      if (t.dataset.tk === 'bulk-apply') {
        const st = document.querySelector('[data-tk="bulk-status"]').value, ow = document.querySelector('[data-tk="bulk-owner"]').value.trim();
        if (!st && !ow) return toast('Choose a status or an owner');
        const all = tickets();
        for (const id of sel) { const x = all.find((y) => y.tid === id); if (x) await patchTicket(x, { ...(st ? { status: st } : {}), ...(ow ? { owner: ow } : {}), ...(st === 'Resolved' ? { resolvedAt: today() } : {}) }, 'bulk update: ' + [st && 'status ' + st, ow && 'owner ' + ow].filter(Boolean).join(', ')); }
        toast(`Updated ${sel.size} tickets`); sel.clear(); render(true);
      }
      if (t.dataset.tk === 'csv') { const rows = [['ticket', 'app', 'date', 'stars', 'version', 'type', 'priority', 'status', 'owner', 'bug', 'replied_by_fazz', 'comment']].concat(tickets().map((x) => [x.tid, x.appName, x.date, x.score, x.version, x.type, x.priority, x.status, x.owner, x.bug, x.replied ? 'yes' : 'no', x.text])); download('review-tickets.csv', rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); }
    } catch (err) { toast('Could not save: ' + err.message); }
  }, true);

  V.tickets = (q, arg) => {
    if (!S.issues) return `<div class="empty">Review data not collected yet — it refreshes with customer voice every 6 hours.</div>`;
    if (arg) return ticketDetail(decodeURIComponent(arg), q);
    const all = tickets();
    const app = q.get('app') || 'all', st = q.get('st') || 'open', ty = q.get('ty') || 'all', pr = q.get('pr') || 'all', qs = (q.get('q') || '').toLowerCase(), sort = q.get('sort') || 'priority', lim = +(q.get('n') || 40);
    const apps = [...new Set(REVIEWS().map((r) => r.app))].map((id) => ({ id, name: REVIEWS().find((r) => r.app === id).appName }));
    const inApp = all.filter((t) => app === 'all' || t.app === app);
    const open = inApp.filter((t) => OPEN(t.status));
    let rows = inApp.filter((t) => (st === 'all' || (st === 'open' ? OPEN(t.status) : t.status === st)) && (ty === 'all' || t.type === ty) && (pr === 'all' || t.priority === pr) && (!qs || (t.text + ' ' + t.tid + ' ' + t.owner).toLowerCase().includes(qs)));
    rows = sort === 'newest' ? rows.sort((a, c) => c.date.localeCompare(a.date)) : rows.sort((a, c) => a.priority.localeCompare(c.priority) || c.date.localeCompare(a.date));
    const p1 = open.filter((t) => isUrgentReview(t,today())), unassigned = open.filter((t) => !t.owner), new7 = inApp.filter((t) => age(t.date) <= 7);
    const oldest = open.length ? Math.round(Math.max(...open.map((t) => age(t.date)))) : 0;
    const typeRows = TYPE_ORDER.map((x) => [x, open.filter((t) => t.type === x).length]).filter((x) => x[1]);
    const verRows = {}; open.filter((t) => t.version && age(t.date) <= 30).forEach((t) => { const k = t.appName + ' ' + t.version; verRows[k] = (verRows[k] || 0) + 1; });
    const tk = [
      `${b('Queue:')} ${open.length} open comment tickets${app !== 'all' ? ' for ' + esc(apps.find((a) => a.id === app)?.name || '') : ' across Fazz apps'}; ${new7.length} new in the last 7 days. ${p1.length ? `${p1.length} are P1 (fraud or missing-money reports dated within 30 days) — <a href="#/tickets/${esc(p1[0].tid)}">start with ${esc(p1[0].tid)}</a>.` : 'No P1 tickets open.'}`,
      typeRows.length ? `${b('What they are about:')} ${list(typeRows.slice(0, 3).map(([x, n]) => `${esc(x.toLowerCase())} (${n})`))}.` : '',
      `${b('Ownership:')} ${unassigned.length} open tickets have no owner; the oldest open comment is ${oldest} days old. Fazz has replied publicly to ${pct(REVIEWS().filter((r) => r.replied).length / Math.max(1, REVIEWS().length))} of these reviews — the ticket tracks whether the customer's actual problem was solved.`,
    ];
    const seg = (key, vals, cur) => `<div class="seg" role="group">${vals.map(([v, l]) => `<button data-q="${key}=${encodeURIComponent(v)}" aria-pressed="${cur === v}">${esc(l)}</button>`).join('')}</div>`;
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
    return `<div class="page-head"><div><p class="eyebrow">PMO workspace · customer comments</p><h1>Review tickets</h1><p class="lede">Every 1–2★ Google Play comment on a Fazz app becomes its own ticket. Triage it (type, priority, owner), work it to resolution, and link the bug it reveals. Separate from the Ideas bank, which is about market opportunities.</p></div><div class="row"><button class="btn sm" data-tk="csv">Export CSV</button></div></div>
    <div class="kpis">
      <div class="kpi"><div class="v">${open.length}</div><div class="l">Open tickets</div></div>
      <div class="kpi ${p1.length ? 'warn' : ''}"><div class="v">${p1.length}</div><div class="l">P1 open · last 30 days</div></div>
      <div class="kpi"><div class="v">${unassigned.length}</div><div class="l">Unassigned</div></div>
      <div class="kpi"><div class="v">${new7.length}</div><div class="l">New, last 7 days</div></div>
      <div class="kpi"><div class="v">${oldest}d</div><div class="l">Oldest open</div></div>
      <div class="kpi"><div class="v" style="font-size:17px;padding:6px 0">${esc(ago(S.issues.collectedAt))}</div><div class="l">Comments collected</div></div>
    </div>
    ${takeaways(tk)}
    <div class="row" style="gap:8px;margin:0 0 12px;flex-wrap:wrap">${seg('app', [['all', 'All apps'], ...apps.map((a) => [a.id, a.name])], app)}${seg('st', [['open', 'Open'], ['New', 'New'], ['Bug filed', 'Bug filed'], ['Resolved', 'Resolved'], ['all', 'All']], st)}</div>
    <div class="grid g2">${card('Open tickets by type · click to filter', hbars(typeRows.map(([x, n]) => ({ label: esc(x), value: n, cls: x === 'Fraud report' || x === 'Transaction issue' ? 'bad' : '', on: ty === x, q: 'ty=' + (ty === x ? 'all' : encodeURIComponent(x)), scroll: 'tk-list', tip: 'Show ' + x + ' tickets' }))) || '<p class="small muted">Nothing open.</p>', ty !== 'all' ? H.chip(esc(ty), 'ty=all', 'tk-list') : '')}${card('App versions in open tickets, 30 days', Object.keys(verRows).length ? hbars(Object.entries(verRows).sort((a, c) => c[1] - a[1]).slice(0, 7).map(([k, n]) => ({ label: esc(k), value: n }))) + '<p class="tiny muted" style="margin:6px 0 0">One version dominating new tickets after a release is a regression signal.</p>' : '<p class="small muted">Reviewers did not report versions.</p>')}</div>
    <div id="tk-list" class="jump">${section('Tickets', `${rows.length} match${ty !== 'all' ? ' · ' + H.chip(esc(ty), 'ty=all', 'tk-list') : ''}`, `<div class="filters" style="padding:0 0 10px;display:flex;gap:8px;flex-wrap:wrap"><input type="search" placeholder="Search comments, ticket ID or owner" value="${esc(q.get('q') || '')}" data-qk="q"><select data-qk="pr" aria-label="Priority">${opt('all', 'All priorities', pr)}${['P1', 'P2', 'P3', 'P4'].map((p) => opt(p, p, pr)).join('')}</select><select data-qk="ty" aria-label="Type">${opt('all', 'All types', ty)}${TYPES.map((x) => opt(x, x, ty)).join('')}</select><select data-qk="sort" aria-label="Sort">${opt('priority', 'Sort: priority', sort)}${opt('newest', 'Sort: newest', sort)}</select></div>
      <div class="bulk card" hidden><b class="n">0</b> selected · <select data-tk="bulk-status" aria-label="Set status"><option value="">Set status…</option>${TSTAT.map((x) => `<option>${esc(x)}</option>`).join('')}</select><input data-tk="bulk-owner" placeholder="Assign owner…"><button class="btn sm primary" data-tk="bulk-apply">Apply</button></div>
      <div class="card flush"><div class="tbl-wrap"><table class="tbl tickets"><thead><tr><th><input type="checkbox" data-tk="pickall" aria-label="Select all shown"></th><th>Ticket</th><th>Comment</th><th>Type</th><th>Priority</th><th>Status</th><th>Owner</th></tr></thead><tbody>${rows.slice(0, lim).map((t) => `<tr class="link" data-href="#/tickets/${esc(t.tid)}"><td><input type="checkbox" data-tk="pick" data-id="${esc(t.tid)}" ${sel.has(t.tid) ? 'checked' : ''} aria-label="Select ${esc(t.tid)}"></td><td class="small nowrap"><b>${esc(t.tid)}</b><div class="tiny muted">${esc(t.appName)} · ${esc(fmtShort(t.date))}${t.version ? ' · v' + esc(t.version) : ''}</div><span class="stars s${t.score}">${'★'.repeat(t.score)}${'☆'.repeat(5 - t.score)}</span></td><td class="small cmt">${esc(firstSentence(t.text, 160))}</td><td class="small">${esc(t.type)}</td><td><span class="pill ${priCls(t.priority)}">${esc(t.priority)}</span></td><td><span class="pill ${T_CLS[t.status] || ''}">${esc(t.status)}</span>${t.bug ? `<div class="tiny muted">${esc(t.bug)}</div>` : ''}</td><td class="small">${esc(t.owner || '—')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No tickets match.</td></tr>'}</tbody></table></div>${rows.length > lim ? `<div class="empty">Showing ${lim} of ${rows.length}. <button class="btn sm" data-q="n=${lim + 40}">Show 40 more</button></div>` : ''}</div>`)}</div>
    <p class="tiny muted">${esc(S.issues.method || '')} Type and priority are suggested from the comment text (P1 = fraud or missing-money report dated within 30 days; older reports remain in the queue at P2; P2 = account, verification or app errors, or many “helpful” votes) — adjust them per ticket.</p>`;
  };
  function ticketDetail(id, q) {
    const all = tickets(), t = all.find((x) => x.tid === id);
    if (!t) return `<div class="empty">Ticket not found. <a href="#/tickets">Back to review tickets</a></div>`;
    const queue = all.filter((x) => OPEN(x.status)).sort((a, c) => a.priority.localeCompare(c.priority) || c.date.localeCompare(a.date));
    const k = queue.findIndex((x) => x.tid === t.tid), prev = k > 0 ? queue[k - 1] : null, next = k >= 0 && k < queue.length - 1 ? queue[k + 1] : queue[0] !== t ? queue[0] : null;
    const sim = similar(t, 90), sim30 = sim.filter((x) => age(x.date) <= 30);
    const a = APPS().find((x) => x.id === t.app);
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/tickets">Review tickets</a> · ${esc(t.tid)}</p><h1>${esc(t.appName)}: ${esc(t.type.toLowerCase())}</h1><p class="lede">${t.score}★ Google Play comment from ${esc(fmtD(t.date))}${t.version ? ', app version ' + esc(t.version) : ''}${t.thumbs ? ` · ${t.thumbs} people found it helpful` : ''} · ${t.replied ? `Fazz replied publicly${t.repliedAt ? ' on ' + esc(fmtShort(t.repliedAt)) : ''}` : '<b>no public reply yet</b>'}</p></div>
      <div class="row">${prev ? `<a class="btn sm" href="#/tickets/${esc(prev.tid)}">← ${esc(prev.tid)}</a>` : ''}${next ? `<a class="btn sm" href="#/tickets/${esc(next.tid)}">Next open: ${esc(next.tid)} →</a>` : ''}</div></div>
    <blockquote class="comment ${t.score <= 2 ? 'q-neg' : ''}"><span class="stars s${t.score}">${'★'.repeat(t.score)}${'☆'.repeat(5 - t.score)}</span><p>“${esc(t.text)}”</p><div class="tiny muted">Redacted public review · themes: ${t.themes.map(esc).join(', ')}</div></blockquote>
    <div class="card tk-ctl"><label class="fld"><span>Status</span><select data-tk="status" data-id="${esc(t.tid)}">${TSTAT.map((s) => `<option ${s === t.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label class="fld"><span>Priority ${t.priority !== t.autoP ? `<span class="tiny muted">(suggested ${t.autoP})</span>` : ''}</span><select data-tk="priority" data-id="${esc(t.tid)}">${['P1', 'P2', 'P3', 'P4'].map((s) => `<option ${s === t.priority ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label class="fld"><span>Type ${t.type !== t.autoType ? `<span class="tiny muted">(suggested ${esc(t.autoType)})</span>` : ''}</span><select data-tk="type" data-id="${esc(t.tid)}">${TYPES.map((s) => `<option ${s === t.type ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label><label class="fld"><span>Owner</span><input data-tk="owner" data-id="${esc(t.tid)}" value="${esc(t.owner)}" placeholder="Name, team or email"></label><label class="fld"><span>Linked bug</span><input data-tk="bug" data-id="${esc(t.tid)}" value="${esc(t.bug)}" placeholder="e.g. PAY-1234"></label></div>
    <p class="tiny muted" style="margin:-6px 0 14px">${S.team?.mode === 'team' ? 'Shared with your team and audited.' : 'Saved in this browser — the team edition shares tickets and keeps an audit trail.'}</p>
    <div class="grid g2">${card('Respond', `<p class="small"><b>Suggested reply (${esc(t.type)})</b></p><p class="small muted">${esc(REPLY[t.type] || REPLY['Needs review'])}</p><p class="tiny muted">Template — edit before posting.</p><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-tk="reply" data-type="${esc(t.type)}">Copy reply</button>${a ? `<a class="btn sm" href="${esc(a.url)}" target="_blank" rel="noopener">Open on Google Play ↗</a>` : ''}<button class="btn sm primary" data-tk="jira" data-id="${esc(t.tid)}">Copy as Jira / Linear issue</button></div>`)}${card('Pattern check', `<p class="small">${sim30.length ? `<b>${sim30.length}</b> other ${esc(t.appName)} comments about ${esc(t.type.toLowerCase())} in the last 30 days (${sim.length} in 90 days). If several share a version, file one bug and link these tickets to it.` : `No other ${esc(t.appName)} comments about ${esc(t.type.toLowerCase())} in the last 30 days — likely an individual case.`}</p>${sim.slice(0, 5).map((x) => `<p class="small" style="margin:6px 0 0"><a href="#/tickets/${esc(x.tid)}"><b>${esc(x.tid)}</b></a> <span class="tiny muted">${esc(fmtShort(x.date))}${x.version ? ' · v' + esc(x.version) : ''} · ${esc(x.status)}</span><br>${esc(firstSentence(x.text, 110))}</p>`).join('')}${sim.length > 5 ? `<p class="small"><a href="#/tickets?app=${encodeURIComponent(t.app)}&ty=${encodeURIComponent(t.type)}&st=all">All ${sim.length + 1} →</a></p>` : ''}`)}</div>
    ${section('Notes', 'Investigation, root cause, what was done for the customer', `<div class="card"><ul class="plain small">${t.notes.map((n) => `<li style="margin-bottom:6px"><span class="tiny muted">${esc(fmtShort(n.at))} · ${esc(n.by)}</span><br>${esc(n.text)}</li>`).join('') || '<li class="muted">No notes yet.</li>'}</ul><textarea id="tk-note" rows="3" style="width:100%" placeholder="What you found, what you did, what the customer needs next…"></textarea><div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sm primary" data-tk="note" data-id="${esc(t.tid)}">Add note</button></div></div>`)}
    ${t.log.length ? section('History', '', `<div class="card"><ul class="plain small">${[...t.log].reverse().map((l) => `<li>${esc(fmtShort(l.at))} · <b>${esc(l.by)}</b> ${esc(l.what)}</li>`).join('')}</ul></div>`) : ''}`;
  }

  return { ideas, tickets, patchIdea, logEntry, who, store: ideaStore };
}
