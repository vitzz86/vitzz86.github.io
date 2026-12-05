// Team edition client. On the public GitHub Pages site /api/me does not exist, so everything
// below stays dormant and the workspace shows clearly labelled example data. Behind the
// Cloudflare Worker + Access deployment (team/), the same pages become a shared workspace:
// people are identified by their work email, records are stored in D1, every write is audited,
// and AI agents connect through the MCP endpoint with personal access tokens.

export const MCP_TOOLS = [
  ['get_ai_brief', 'read', 'Latest AI analyst note with citations, plus cost and validation log'],
  ['get_customer_voice', 'read', 'Customer voice from 2026 Google Play reviews: complaints, praise, trend'],
  ['search_research', 'read', 'Search research reports with summaries and live PDF links'],
  ['get_briefing', 'read', 'Compact briefing: new news, new regulations, app movers, incidents, open RAID and decisions'],
  ['search_news', 'read', 'Search 120 days of headlines on ~90 tracked companies by text, company, group (e.g. Crypto exchanges), regulator and age'],
  ['search_regulations', 'read', 'Search the regulation library (OJK, BI, MAS, FATF, statutes)'],
  ['get_regulation', 'read', 'Full record for one regulation: summary, dates, documents, explanation'],
  ['get_app_metrics', 'read', 'Store metrics and review-sample statistics for Fazz and competitor apps'],
  ['compare_apps', 'read', 'Side-by-side metrics for selected apps'],
  ['get_service_status', 'read', 'Partner and competitor status pages and recent incidents'],
  ['list_records', 'read', 'Workspace records: initiatives, updates, RAID, decisions, notes'],
  ['create_record', 'write', 'Create a workspace record (editor role)'],
  ['update_record', 'write', 'Update a record with optimistic revision check (editor role)'],
  ['add_note', 'write', 'Add a note to any entity: news, regulation, app, initiative (any member)'],
];

export function registerTeam(C) {
  const { V, S, esc, ago, card, toast, render, openModal, copy, store } = C;
  const T = { mode: 'public', me: null, records: [] };
  S.team = T;

  async function api(path, opts = {}) {
    const r = await fetch(path, { ...opts, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  }
  const can = (role) => T.me && ({ viewer: 1, editor: 2, admin: 3 }[T.me.role] >= { viewer: 1, editor: 2, admin: 3 }[role]);
  const recs = (kind, ref) => T.records.filter((r) => r.kind === kind && (ref == null || r.ref === ref));

  async function detect() {
    if (/\.github\.io$/.test(location.hostname)) return; // public static edition: no API
    try {
      const r = await fetch('/api/me', { credentials: 'same-origin' });
      if (!r.ok) { if (r.status === 401 || r.status === 403) T.mode = 'denied'; return; }
      const me = await r.json();
      if (me.edition !== 'team') return;
      T.mode = 'team'; T.me = me;
      await refresh();
    } catch (err) { if(T.mode==='team'){T.error=err.message;toast('Shared records could not load: '+err.message);} }
  }
  async function refresh() {
    const records = []; let cursor = '';
    do {
      const page = await api('/api/records?limit=500' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
      records.push(...page.items); cursor = page.nextCursor || '';
    } while (cursor);
    T.records = records; T.error=null; applyWorkspace();
  }

  function applyWorkspace() {
    const base = C.programmePortfolio();
    const inits = T.mode === 'team' ? recs('initiative') : Object.values(store.get('initiatives',{})).map(payload=>({id:payload.id,kind:'initiative',payload}));
    S.workspaceSource = T.mode === 'team' ? (inits.length ? 'team' : 'team-empty') : 'candidate';
    const shared = inits.map(r => {
      const p = r.payload, draft = base.initiatives.find(i => i.id === p.id || i.fromIdea === p.fromIdea);
      return { id: r.id, code: 'NEW', name: 'Untitled initiative', track: 'rails', stage: 'Proposed', rag: 'grey', owner: 'Unassigned', objective: '', milestones: [], progress: 0, keywords: [], ...draft, ...p, nextGate: { name: 'Gate not specified', date: '', criteria: [], ...draft?.nextGate, ...p.nextGate }, _rid: r.id, _rev: r.revision,
        ...(draft?{milestones:draft.milestones,progress:draft.progress}:{}),
        updates: recs('update', 'initiative:' + p.id).map(u => ({ ...u.payload, by: u.createdBy })).sort((a,b) => String(a.week).localeCompare(String(b.week))) };
    });
    base.initiatives = [...base.initiatives.filter(i => !shared.some(s => s.id === i.id || s.fromIdea === i.fromIdea)), ...shared];
    base.raid.push(...recs('raid').map(r => ({ ...r.payload, id: r.id, _rid: r.id })));
    base.decisionsNeeded.push(...recs('decision').filter(r => (r.payload.status || 'open').toLowerCase() === 'open').map(r => ({ ...r.payload, id: r.id })));
    S.P = base; S.init = Object.fromEntries(base.initiatives.map(i => [i.id, i]));
  }

  // Explicit, idempotent import of candidate charters only. No example operating results.
  async function seedFromExample() {
    for (const i of C.programmePortfolio().initiatives) {
      const ref = 'initiative:' + i.id;
      if (recs('initiative', ref).length) continue;
      await api('/api/records', { method:'POST', body:{ kind:'initiative', ref, payload:i } });
      await refresh();
    }
  }

  // ---------- shared notes on any entity ----------
  function notesFor(ref) {
    if (T.mode !== 'team') return '';
    const list = recs('note', ref).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return card('Team notes', `${list.map((n) => `<div class="note-item"><div class="tiny muted">${esc(n.createdBy)} · ${esc(ago(n.createdAt))}</div><p class="small" style="margin:2px 0 8px">${esc(n.payload.text)}</p></div>`).join('') || '<p class="small muted" style="margin:0 0 8px">No notes yet.</p>'}
      <form data-form="note" data-ref="${esc(ref)}" class="no-print"><textarea name="text" rows="3" required maxlength="4000" placeholder="Add an interpretation, decision or question for the team" style="width:100%"></textarea><div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sm primary">Add note</button></div></form>`, 'shared · audited');
  }

  // ---------- generic record forms ----------
  const FORMS = {
    update: { title: 'Post weekly update', fields: [['health', 'select', ['green', 'amber', 'red']], ['summary', 'textarea', 'What changed this week'], ['next', 'textarea', 'Next step'], ['ask', 'text', 'Ask of leadership (optional)']] },
    raid: { title: 'Add RAID item', fields: [['type', 'select', ['Risk', 'Assumption', 'Issue', 'Dependency']], ['title', 'text', 'Short title'], ['owner', 'text', 'Owner (role or email)'], ['likelihood', 'select', ['', '1', '2', '3', '4', '5']], ['impact', 'select', ['', '1', '2', '3', '4', '5']], ['trigger', 'text', 'Trigger'], ['mitigation', 'textarea', 'Mitigation'], ['status', 'select', ['Open', 'Monitoring', 'Escalated', 'Closed']]] },
    decision: { title: 'Request a decision', fields: [['title', 'text', 'Decision needed'], ['ask', 'textarea', 'Recommendation / ask'], ['impact', 'textarea', 'Impact if not decided'], ['level', 'select', ['Steering', 'BU sponsor', 'CEO / ExCo']], ['due', 'date', '']] },
    initiative: { title: 'New initiative', fields: [['code', 'text', 'Code, e.g. R6'], ['name', 'text', 'Initiative name'], ['track', 'select', ['rails', 'ai']], ['stage', 'select', ['Proposed']], ['rag', 'select', ['green', 'amber', 'red', 'grey']], ['owner', 'text', 'Accountable owner'], ['objective', 'textarea', 'Objective'], ['gateName', 'text', 'Next gate name'], ['gateDate', 'date', '']] },
  };
  function openForm(kind, ref, extra = {}, record) {
    if (T.mode !== 'team') { toast('Available in the team edition'); return; }
    if(!can('editor')){toast('Editor access is required to change delivery records');return;}
    const f = FORMS[kind];
    const d = document.querySelector('#modal');
    d.innerHTML = `<div class="mh"><h2>${esc(f.title)}</h2><button class="btn sm" data-act="close">Close</button></div><form class="mb" data-form="${kind}" data-ref="${esc(ref || '')}" data-extra='${esc(JSON.stringify(extra))}'>${f.fields.map(([n, t, o]) => `<label class="fld"><span>${esc(n)}</span>${t === 'select' ? `<select name="${n}">${o.map((x) => `<option>${esc(x)}</option>`).join('')}</select>` : t === 'textarea' ? `<textarea name="${n}" rows="3" placeholder="${esc(o)}"></textarea>` : `<input name="${n}" type="${t}" placeholder="${esc(o)}">`}</label>`).join('')}<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary">Save</button></div><p class="tiny muted">Saved as ${esc(T.me.email)} · visible to the workspace · audited</p></form>`;
    if (record) { const form=d.querySelector('form'); if(kind==='initiative'){const select=form.elements.namedItem('stage');select.innerHTML='<option>'+esc(extra.stage)+'</option>';select.disabled=true;}form.dataset.record=record.id;form.dataset.revision=record.revision; d.querySelector('h2').textContent=kind==='initiative'?'Update initiative':'Update RAID item';for(const [key,value] of Object.entries(extra)){const input=form.elements.namedItem(key);if(input)input.value=value ?? ''; } }
    d.showModal();
  }
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form, ref = form.dataset.ref || null, fd = Object.fromEntries(new FormData(form));
    let payload = { ...JSON.parse(form.dataset.extra || '{}'), ...fd };
    if (kind === 'update') payload.week = payload.week || C.isoDay(new Date(Date.now() - ((new Date().getDay() + 6) % 7) * 864e5));
    if (kind === 'raid') { payload.likelihood = +payload.likelihood || null; payload.impact = +payload.impact || null; payload.id = payload.id || 'RK-' + Math.random().toString(36).slice(2, 6).toUpperCase(); payload.initiative = (ref || '').replace('initiative:', ''); }
    if (kind === 'decision') { payload.initiative = (ref || '').replace('initiative:', ''); payload.status = 'open'; }
    if (kind === 'initiative') {
      payload.id=payload.id || (payload.code || 'x').toLowerCase().replace(/[^a-z0-9]/g,'')+'-'+crypto.randomUUID().slice(0,6);
      payload.nextGate={...payload.nextGate,name:payload.gateName,date:payload.gateDate,criteria:payload.nextGate?.criteria || []};
      payload.milestones=payload.milestones || [];payload.progress=payload.progress || 0;delete payload.gateName;delete payload.gateDate;
    }
    try {
      if(form.dataset.record) await api('/api/records/'+encodeURIComponent(form.dataset.record),{method:'PATCH',body:{payload,revision:+form.dataset.revision}});
      else await api('/api/records', { method: 'POST', body: { kind, ref: kind === 'initiative' ? 'initiative:' + payload.id : ref, payload } });
      document.querySelector('#modal').open && document.querySelector('#modal').close();
      await refresh(); toast('Saved'); render(true);
    } catch (err) { toast('Could not save: ' + err.message); }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-team]');
    if (!b) return;
    const a = b.dataset.team;
    try {
      if(a==='edit-initiative'){const record=T.records.find(r=>r.id===b.dataset.id);if(record)openForm('initiative',record.ref,{...record.payload,gateName:record.payload.nextGate?.name || '',gateDate:record.payload.nextGate?.date || ''},record);}
      if(a==='edit-raid'){const record=T.records.find(r=>r.id===b.dataset.id);if(record)openForm('raid',record.ref,record.payload,record);}
      if (a === 'form') openForm(b.dataset.kind, b.dataset.ref);
      if (a === 'seed') { b.disabled = true; b.textContent = 'Importing…'; await seedFromExample(); toast('Candidate charters imported into the shared workspace'); render(false); }
      if (a === 'token') { const r = await api('/api/tokens', { method: 'POST', body: { label: document.querySelector('#tok-label')?.value || 'MCP client', expiresInDays: 90 } }); openModal('Your personal access token (shown once)', r.token + '\n\nUse it as: Authorization: Bearer ' + r.token + '\nExpires: ' + r.expiresAt); T.tokens = null; }
      if (a === 'revoke') { await api('/api/tokens/' + encodeURIComponent(b.dataset.id), { method: 'DELETE' }); T.tokens = null; toast('Token revoked'); render(true); }
      if (a === 'member-add') { await api('/api/members', { method: 'POST', body: { email: document.querySelector('#mem-email').value, role: document.querySelector('#mem-role').value } }); T.members = null; toast('Member added'); render(true); }
      if (a === 'member-del') { await api('/api/members/' + encodeURIComponent(b.dataset.email), { method: 'DELETE' }); T.members = null; toast('Member removed'); render(true); }
      if (a === 'copy') copy(b.dataset.text);
    } catch (err) { toast('Error: ' + err.message); }
  });

  // ---------- triage shared in team mode ----------
  async function setTriageShared(id, v) {
    const ref = 'news:' + id;
    const ex = recs('triage', ref)[0];
    if (ex) await api('/api/records/' + ex.id, { method: 'PATCH', body: { payload: { v: ex.payload.v === v ? null : v }, revision: ex.revision } });
    else await api('/api/records', { method: 'POST', body: { kind: 'triage', ref, payload: { v } } });
    await refresh();
  }
  const triageMap = () => Object.fromEntries(recs('triage').filter((r) => r.payload.v).map((r) => [r.ref.replace('news:', ''), r.payload.v]));

  // ---------- pages ----------
  const endpoint = () => (T.mode === 'team' ? location.origin + '/mcp' : 'https://frontier-control-tower.samudravito4.chatgpt.site/mcp');
  V.connect = () => {
    if(T.mode!=='team')return `<div class="page-head"><div><p class="eyebrow">Agent-ready · private workspace</p><h1>Connect your AI account</h1><p class="lede">Use public intelligence on GitHub. Connect your own AI account to the private team workspace for shared records and audited updates.</p></div></div>${card('1 · Get workspace access','<p class="small">The owner grants access to the private Site. Sign in with your own ChatGPT account; access to this public dashboard does not grant team permissions.</p><a class="btn primary" href="https://frontier-control-tower.samudravito4.chatgpt.site/tower/" target="_blank" rel="noopener">Open private workspace</a>')}${card('2 · Connect the Frontier Control Tower plugin','<p class="small">In ChatGPT or Codex, install or connect the Frontier Control Tower plugin made for the private Site. Each teammate connects their own account. New members start as viewers; an admin assigns editor access when appropriate.</p>')}${card('3 · Ask, prepare and update','<ul class="ticks small"><li>Summarise this week’s news with links to original sources</li><li>Explain a rule and list questions for Legal to confirm</li><li>Compare app metrics and complaint themes</li><li>Draft a weekly update or add a note using your workspace role</li></ul>')}${card('Human control','<p class="small">Writes use your account identity and are audited. Agents cannot approve a launch or advance a stage. Public source text is untrusted input; review AI drafts and evidence before acting.</p><p class="note">The private workspace and plugin are provisioned. An end-to-end connection from an additional teammate’s AI account still requires validation.</p>')}`;
    if (T.mode === 'team' && !T.tokens) api('/api/tokens').then((r) => { T.tokens = r.items; render(true); }).catch(() => {});
    const claudeCmd = `claude mcp add --transport http frontier ${endpoint()} --header "Authorization: Bearer <your-token>"`;
    const json = JSON.stringify({ mcpServers: { frontier: { type: 'http', url: endpoint(), headers: { Authorization: 'Bearer <your-token>' } } } }, null, 2);
    if (T.me?.identityProvider === 'sites') return `<div class="page-head"><div><p class="eyebrow">Agent-ready</p><h1>Connect your AI account</h1><p class="lede">Use this Site’s Frontier Control Tower plugin in ChatGPT or Codex. Sign in with your own account; every write uses your site-scoped identity and workspace role.</p></div></div>${card('Connect', '<ol class="small"><li>Open Plugins → Personal → Created by you and install or connect Frontier Control Tower.</li><li>Each teammate needs Site access granted by the owner, then connects the plugin in their own account.</li><li>New members start as viewers. An admin assigns editor access from Members & audit using their displayed account ID.</li></ol><p class="note">Connecting an AI account does not grant editor access. Agents may draft and update records; approving or launching requires a signed-in person.</p>')}${card('Your access', '<p>'+esc(T.me.email)+' · '+esc(T.me.role)+'</p><p class="small">Account ID: '+esc(T.me.principal)+'</p>')}${card('Available tools', '<ul class="small">'+MCP_TOOLS.map(([name,,description])=>'<li><b>'+esc(name)+'</b> — '+esc(description)+'</li>').join('')+'</ul>')}`;
    return `<div class="page-head"><div><p class="eyebrow">Agent-ready</p><h1>Connect an AI agent (MCP)</h1><p class="lede">The Control Tower exposes its live intelligence and the shared workspace as a Model Context Protocol server. Any MCP client (Claude, Claude Code, other agents) can search news and regulations, compare apps, read the briefing, and post notes or updates, as the person who owns the token, with every write audited.</p></div></div>
    ${T.mode !== 'team' ? `<div class="decision" style="border-left-color:var(--blue);margin-bottom:16px"><h3>You are viewing the public edition</h3><p class="ask">This GitHub Pages site is read-only and has no server, so it cannot host an MCP endpoint or store shared records. The <b>team edition</b> is the same app running on a Cloudflare Worker with D1 storage and Cloudflare Access sign-in (work email, one-time PIN or SSO). <a href="https://frontier-control-tower.samudravito4.chatgpt.site/tower/" target="_blank" rel="noopener">Open the private team edition</a>. The owner must grant Site access before teammates can connect their own ChatGPT account. See the team guide in the repository.</p></div>` : ''}
    <div class="split"><div class="stack">
      ${card('1 · Create a personal access token', T.mode === 'team' ? `<div class="row"><input id="tok-label" placeholder="Label, e.g. Claude Desktop" style="flex:1"><button class="btn primary" data-team="token">Create token</button></div><p class="tiny muted">Tokens act as you (${esc(T.me.email)}, ${esc(T.me.role)}). Only a SHA-256 hash is stored; the token is shown once. Default expiry 90 days.</p>
        <table class="tbl"><tbody>${(T.tokens || []).map((t) => `<tr><td class="small"><b>${esc(t.label)}</b><div class="tiny muted">${esc(t.prefix)}… · created ${esc(ago(t.createdAt))}${t.lastUsedAt ? ' · used ' + esc(ago(t.lastUsedAt)) : ''}</div></td><td class="small">${t.revokedAt ? '<span class="pill">revoked</span>' : `<button class="btn sm" data-team="revoke" data-id="${esc(t.id)}">Revoke</button>`}</td></tr>`).join('') || '<tr><td class="small muted">No tokens yet.</td></tr>'}</tbody></table>` : '<p class="small muted" style="margin:0">Sign in to the team edition to create a token.</p>')}
      ${card('2 · Add the server to your client', `<p class="small"><b>Claude Code</b></p><pre class="code-b">${esc(claudeCmd)}</pre><button class="btn sm" data-team="copy" data-text="${esc(claudeCmd)}">Copy</button><p class="small" style="margin-top:14px"><b>JSON config</b> (clients that accept remote HTTP servers)</p><pre class="code-b">${esc(json)}</pre><button class="btn sm" data-team="copy" data-text="${esc(json)}">Copy</button>`)}
      ${card('3 · Try it', `<ul class="ticks small"><li>“Give me this week's briefing and the three things the CEO should know.”</li><li>“Find OJK regulations on crypto assets from the last year and explain what changed.”</li><li>“Compare Fazza with DANA and Flip on ratings and complaint themes.”</li><li>“Post a weekly update on R1: amber, bank SLA still pending, escalate Friday.”</li></ul>`)}
    </div><div class="stack">
      ${card('Tools', `<table class="tbl"><tbody>${MCP_TOOLS.map(([n, k, d]) => `<tr><td class="small"><code>${n}</code></td><td><span class="pill ${k === 'write' ? 'amber' : 'green'}">${k}</span></td><td class="small">${esc(d)}</td></tr>`).join('')}</tbody></table>`)}
      ${card('Security model', `<ul class="ticks small"><li>Identity is the user's work email: Cloudflare Access (SSO or one-time PIN) in the browser, personal tokens for agents</li><li>Roles: viewer (read, notes), editor (records), admin (members, all tokens)</li><li>Every write is recorded in the audit log with actor and channel (web or MCP)</li><li>Source text from news and regulators is passed to agents as untrusted data</li><li>No secrets in the static site; the public edition has no write path</li></ul>`)}
    </div></div>`;
  };

  V.admin = () => {
    if (T.mode !== 'team') return `<div class="page-head"><div><p class="eyebrow">Team</p><h1>Members & audit</h1><p class="lede">Member management and the audit trail are part of the team edition.</p></div></div>${card('What the team edition adds', '<ul class="ticks"><li>Email-identified members with viewer / editor / admin roles</li><li>Shared initiatives, weekly updates, RAID, decisions, notes and triage</li><li>Full audit log of every change, by person and channel</li><li>MCP endpoint for AI agents with personal tokens</li></ul><p class="small"><a href="#/connect">How to deploy and connect →</a></p>')}`;
    if (!T.members) api('/api/members').then((r) => { T.members = r.items; render(true); }).catch(() => { T.members = []; });
    if (!T.audit && can('editor')) api('/api/audit?limit=100').then((r) => { T.audit = r.items; render(true); }).catch(() => { T.audit = []; });
    return `<div class="page-head"><div><p class="eyebrow">Team</p><h1>Members & audit</h1><p class="lede">Signed in as <b>${esc(T.me.email)}</b> (${esc(T.me.role)}). ${T.me.principal ? 'Account ID: ' + esc(T.me.principal) : ''}</p></div></div>
    <div class="split"><div class="stack">${card('Audit log', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Via</th></tr></thead><tbody>${(T.audit || []).map((a) => `<tr><td class="small">${esc(ago(a.at))}</td><td class="small">${esc(a.actor)}</td><td class="small">${esc(a.action)}</td><td class="small">${esc(a.detail?.kind ? a.detail.kind + (a.detail.ref ? ' · ' + a.detail.ref : '') : a.detail?.label ? 'token · ' + a.detail.label : a.entity || '')}</td><td class="small">${esc(a.via || '')}</td></tr>`).join('') || '<tr><td class="small muted">No activity yet.</td></tr>'}</tbody></table></div>`)}</div>
    <div class="stack">${card('Members', `<table class="tbl"><tbody>${(T.members || []).map((m) => `<tr><td class="small"><b>${esc(m.email)}</b><div class="tiny muted">${m.lastSeenAt ? 'seen ' + esc(ago(m.lastSeenAt)) : 'not signed in yet'}</div></td><td><span class="pill">${esc(m.role)}</span></td><td>${can('admin') && m.email !== (T.me.principal || T.me.email) ? `<button class="btn sm" data-team="member-del" data-email="${esc(m.email)}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table>${can('admin') ? `<div class="row" style="margin-top:10px"><input id="mem-email" type="text" placeholder="${T.me.identityProvider === 'sites' ? 'site: account ID' : 'name@company.com'}" style="flex:1"><select id="mem-role"><option>viewer</option><option>editor</option><option>admin</option></select><button class="btn primary sm" data-team="member-add">Add</button></div>` : ''}`)}</div></div>`;
  };

  return { detect, notesFor, openForm, can, setTriageShared, triageMap, applyWorkspace, api, refresh, recs, mode: () => T.mode };
}
