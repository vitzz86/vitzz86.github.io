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
    } catch { /* public edition */ }
  }
  async function refresh() {
    const { items } = await api('/api/records?limit=2000');
    T.records = items;
    applyWorkspace();
  }

  // Team records replace the example portfolio once the team has any initiatives.
  function applyWorkspace() {
    const inits = recs('initiative');
    S.workspaceSource = inits.length ? 'team' : T.mode === 'team' ? 'team-empty' : 'example';
    if (!inits.length) return;
    const P = S.P;
    P.initiatives = inits.map((r) => ({ ...r.payload, _rid: r.id, _rev: r.revision, updates: recs('update', 'initiative:' + r.payload.id).map((u) => ({ ...u.payload, by: u.createdBy })).sort((a, b) => a.week.localeCompare(b.week)) }));
    P.raid = recs('raid').map((r) => ({ ...r.payload, _rid: r.id }));
    P.decisionsNeeded = recs('decision').filter((r) => (r.payload.status || 'open') === 'open').map((r) => ({ ...r.payload, id: r.id }));
    S.init = Object.fromEntries(P.initiatives.map((i) => [i.id, i]));
  }

  // Seed the shared workspace from the example scenario (admin/editor), so a team can start from it.
  async function seedFromExample() {
    const ex = S.exampleProgram;
    for (const i of ex.initiatives) {
      const { updates, ...payload } = i;
      await api('/api/records', { method: 'POST', body: { kind: 'initiative', ref: 'initiative:' + i.id, payload } });
      for (const u of updates || []) await api('/api/records', { method: 'POST', body: { kind: 'update', ref: 'initiative:' + i.id, payload: u } });
    }
    for (const r of ex.raid) await api('/api/records', { method: 'POST', body: { kind: 'raid', ref: 'initiative:' + r.initiative, payload: r } });
    for (const d of ex.decisionsNeeded) await api('/api/records', { method: 'POST', body: { kind: 'decision', ref: 'initiative:' + d.initiative, payload: { ...d, status: 'open' } } });
    await refresh();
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
    initiative: { title: 'New initiative', fields: [['code', 'text', 'Code, e.g. R6'], ['name', 'text', 'Initiative name'], ['track', 'select', ['rails', 'ai']], ['stage', 'select', ['Proposed', 'Discovery', 'Build', 'Pilot', 'Scale']], ['rag', 'select', ['green', 'amber', 'red', 'grey']], ['owner', 'text', 'Accountable owner'], ['objective', 'textarea', 'Objective'], ['gateName', 'text', 'Next gate name'], ['gateDate', 'date', '']] },
  };
  function openForm(kind, ref, extra = {}) {
    if (T.mode !== 'team') { toast('Available in the team edition (email sign-in)'); return; }
    const f = FORMS[kind];
    const d = document.querySelector('#modal');
    d.innerHTML = `<div class="mh"><h2>${esc(f.title)}</h2><button class="btn sm" data-act="close">Close</button></div><form class="mb" data-form="${kind}" data-ref="${esc(ref || '')}" data-extra='${esc(JSON.stringify(extra))}'>${f.fields.map(([n, t, o]) => `<label class="fld"><span>${esc(n)}</span>${t === 'select' ? `<select name="${n}">${o.map((x) => `<option>${esc(x)}</option>`).join('')}</select>` : t === 'textarea' ? `<textarea name="${n}" rows="3" placeholder="${esc(o)}"></textarea>` : `<input name="${n}" type="${t}" placeholder="${esc(o)}">`}</label>`).join('')}<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary">Save</button></div><p class="tiny muted">Saved as ${esc(T.me.email)} · visible to the workspace · audited</p></form>`;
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
    if (kind === 'initiative') { payload.id = (payload.code || 'x').toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Math.random().toString(36).slice(2, 5); payload.nextGate = { name: payload.gateName, date: payload.gateDate, criteria: [] }; payload.milestones = []; payload.progress = 0; delete payload.gateName; delete payload.gateDate; }
    try {
      await api('/api/records', { method: 'POST', body: { kind, ref: kind === 'initiative' ? 'initiative:' + payload.id : ref, payload } });
      document.querySelector('#modal').open && document.querySelector('#modal').close();
      await refresh(); toast('Saved'); render(true);
    } catch (err) { toast('Could not save: ' + err.message); }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-team]');
    if (!b) return;
    const a = b.dataset.team;
    try {
      if (a === 'form') openForm(b.dataset.kind, b.dataset.ref);
      if (a === 'seed') { b.disabled = true; b.textContent = 'Importing…'; await seedFromExample(); toast('Example imported into the shared workspace'); render(false); }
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
  const endpoint = () => (T.mode === 'team' ? location.origin + '/mcp' : 'https://<your-team-host>/mcp');
  V.connect = () => {
    if (T.mode === 'team' && !T.tokens) api('/api/tokens').then((r) => { T.tokens = r.items; render(true); }).catch(() => {});
    const claudeCmd = `claude mcp add --transport http frontier ${endpoint()} --header "Authorization: Bearer <your-token>"`;
    const json = JSON.stringify({ mcpServers: { frontier: { type: 'http', url: endpoint(), headers: { Authorization: 'Bearer <your-token>' } } } }, null, 2);
    return `<div class="page-head"><div><p class="eyebrow">Agent-ready</p><h1>Connect an AI agent (MCP)</h1><p class="lede">The Control Tower exposes its live intelligence and the shared workspace as a Model Context Protocol server. Any MCP client (Claude, Claude Code, other agents) can search news and regulations, compare apps, read the briefing, and post notes or updates, as the person who owns the token, with every write audited.</p></div></div>
    ${T.mode !== 'team' ? `<div class="decision" style="border-left-color:var(--blue);margin-bottom:16px"><h3>You are viewing the public edition</h3><p class="ask">This GitHub Pages site is read-only and has no server, so it cannot host an MCP endpoint or store shared records. The <b>team edition</b> is the same app running on a Cloudflare Worker with D1 storage and Cloudflare Access sign-in (work email, one-time PIN or SSO). Deployment takes about 15 minutes; see <code>team/README.md</code> in the repository.</p></div>` : ''}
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
    return `<div class="page-head"><div><p class="eyebrow">Team</p><h1>Members & audit</h1><p class="lede">Signed in as <b>${esc(T.me.email)}</b> (${esc(T.me.role)}).</p></div></div>
    <div class="split"><div class="stack">${card('Audit log', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Via</th></tr></thead><tbody>${(T.audit || []).map((a) => `<tr><td class="small">${esc(ago(a.at))}</td><td class="small">${esc(a.actor)}</td><td class="small">${esc(a.action)}</td><td class="small">${esc(a.detail?.kind ? a.detail.kind + (a.detail.ref ? ' · ' + a.detail.ref : '') : a.detail?.label ? 'token · ' + a.detail.label : a.entity || '')}</td><td class="small">${esc(a.via || '')}</td></tr>`).join('') || '<tr><td class="small muted">No activity yet.</td></tr>'}</tbody></table></div>`)}</div>
    <div class="stack">${card('Members', `<table class="tbl"><tbody>${(T.members || []).map((m) => `<tr><td class="small"><b>${esc(m.email)}</b><div class="tiny muted">${m.lastSeenAt ? 'seen ' + esc(ago(m.lastSeenAt)) : 'not signed in yet'}</div></td><td><span class="pill">${esc(m.role)}</span></td><td>${can('admin') && m.email !== T.me.email ? `<button class="btn sm" data-team="member-del" data-email="${esc(m.email)}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table>${can('admin') ? `<div class="row" style="margin-top:10px"><input id="mem-email" type="email" placeholder="name@company.com" style="flex:1"><select id="mem-role"><option>viewer</option><option>editor</option><option>admin</option></select><button class="btn primary sm" data-team="member-add">Add</button></div>` : ''}`)}</div></div>`;
  };

  return { detect, notesFor, openForm, can, setTriageShared, triageMap, applyWorkspace, api, refresh, recs, mode: () => T.mode };
}
