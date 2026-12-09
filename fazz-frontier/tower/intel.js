import {renderExecutiveRead} from './executive-brief.js?v=51ac1440a808';
import {prioritySignals} from './ecosystem-insights.js?v=51ac1440a808';
import {renderAppMonitor} from './app-monitor.js?v=51ac1440a808';
import {renderAiNotes} from './ai-notes.js?v=51ac1440a808';
import {providerObservationAvailable} from './evidence.js?v=51ac1440a808';
import {formatWib} from './programme.js?v=51ac1440a808';
// Live intelligence views. Design rule for every page:
//   1. "What this means": 3-5 plain sentences generated from the live data (the takeaway).
//   2. "Start here": the few items worth attention, with one line on why.
//   3. Detail: full lists and data underneath, for people who want to dig in.
// Every number comes from a public source collected by the GitHub Actions job, with its link.

export function registerIntel(C) {
  const { V, S, esc, fmtD, fmtShort, ago, card, sigRow } = C;
  const DAY = 864e5;
  const daysAgo = (d) => (d ? (Date.now() - new Date(String(d).length <= 10 ? (String(d) + '-01-01').slice(0, 10) + 'T12:00:00' : d)) / DAY : 9999);
  const compact = (n) => (n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(n));
  const pct = (x) => (x == null ? '—' : Math.round(x * 100) + '%');
  const askAI = (prompt) => 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
  const list = (arr, n = 3) => { const a = arr.filter(Boolean).slice(0, n); return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1); };

  // ---------- English glosses for common Bahasa review words (for non-Indonesian readers) ----------
  const GLOSS = { saldo: 'balance', akun: 'account', verifikasi: 'verification', masuk: 'log in / arrive', susah: 'difficult', gagal: 'failed', uang: 'money', membantu: 'helpful', untung: 'profit', mudah: 'easy', nabung: 'saving', simpanan: 'savings', cepat: 'fast', pinjam: 'borrow', 'isi saldo': 'top-up', hapus: 'delete', daftar: 'register', gangguan: 'disruption', hilang: 'lost', kecewa: 'disappointed', aman: 'safe', gampang: 'easy', lengkap: 'complete', ribet: 'complicated', mahal: 'expensive', ktp: 'ID card', bagus: 'good', baik: 'good', usaha: 'business', keuangan: 'finance', kebutuhan: 'needs', pengalaman: 'experience', bantu: 'help', transfer: 'transfer', bank: 'bank', login: 'login', data: 'personal data', pemula: 'beginners', fitur: 'features', investasi: 'investment', aset: 'assets', penarikan: 'withdrawal', biaya: 'fees', potongan: 'deductions', bunga: 'interest', tarik: 'withdraw', 'tarik tunai': 'cash withdrawal', error: 'error', lambat: 'slow', lemot: 'slow', blokir: 'blocked', terblokir: 'blocked', penipu: 'scammer', proses: 'processing', pelanggan: 'customer', respon: 'response', cs: 'customer service', kode: 'code', otp: 'OTP code', wajah: 'face scan', foto: 'photo', ganti: 'change', perangkat: 'device', nomor: 'number', tunai: 'cash', cair: 'disbursed', lancar: 'smooth', tabungan: 'savings', bunga: 'interest', pinjaman: 'loan', limit: 'limit', kartu: 'card', transaksi: 'transaction', riwayat: 'history', tombol: 'button', navigasi: 'navigation', angka: 'numbers', crypto: 'crypto', trading: 'trading', koin: 'coins', profit: 'profit', jual: 'sell', beli: 'buy' };
  const gl = (w) => (GLOSS[w] ? ` <span class="gloss">(${GLOSS[w]})</span>` : '');

  // ---------- charts (dependency-free, accessible) ----------
  // Horizontal bars: rows [{label, value, display?, cls?, href?, note?}]
  function hbars(rows, { max, unit = '' } = {}) {
    const m = max ?? Math.max(1, ...rows.map((r) => r.value || 0));
    const anyOn = rows.some((r) => r.on);
    return `<div class="hb ${anyOn ? 'has-on' : ''}">${rows.map((r) => `<${r.q ? `button type="button" data-q="${esc(r.q)}" data-scroll="${esc(r.scroll || '')}" aria-pressed="${!!r.on}"` : r.href ? `a href="${esc(r.href)}"` : 'div'} class="hb-row ${r.q || r.href ? 'clickable' : ''} ${r.on ? 'on' : ''}" title="${esc(r.tip || '')}"><span class="hb-l">${r.label}</span><span class="hb-t"><i class="${esc(r.cls || '')}" style="width:${Math.max(1.5, ((r.value || 0) / m) * 100)}%"></i>${r.mark != null ? `<b class="hb-m" style="left:${(r.mark / m) * 100}%" title="peer average"></b>` : ''}</span><span class="hb-v">${r.display ?? (r.value ?? '—') + unit}</span>${r.note ? `<span class="hb-n">${r.note}</span>` : ''}</${r.q ? 'button' : r.href ? 'a' : 'div'}>`).join('')}</div>`;
  }
  // Scatter / bubble chart: points [{x, y, r, label, cls, href}]
  function scatter(points, { xLabel, yLabel, xMin, xMax, yMin = 0, yMax, xFmt = (v) => v, yFmt = (v) => v, quads } = {}) {
    const W = 760, H = 360, L = 52, B = 40, T = 14, R = 16;
    const X = (v) => L + ((v - xMin) / (xMax - xMin)) * (W - L - R), Y = (v) => H - B - ((v - yMin) / (yMax - yMin)) * (H - B - T);
    const ticksX = Array.from({ length: 5 }, (_, i) => xMin + ((xMax - xMin) * i) / 4), ticksY = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4);
    return `<svg class="chart pick" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(yLabel)} versus ${esc(xLabel)}">
      ${quads ? quads.map((q) => `<text x="${q.x === 'r' ? W - R - 6 : L + 6}" y="${q.y === 't' ? T + 14 : H - B - 8}" text-anchor="${q.x === 'r' ? 'end' : 'start'}" class="q">${esc(q.t)}</text>`).join('') : ''}
      ${ticksY.map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="ax">${yFmt(v)}</text>`).join('')}
      ${ticksX.map((v) => `<text x="${X(v)}" y="${H - B + 18}" text-anchor="middle" class="ax">${xFmt(v)}</text>`).join('')}
      <text x="${(W + L) / 2}" y="${H - 4}" text-anchor="middle" class="axl">${esc(xLabel)}</text><text x="14" y="${(H - B) / 2}" text-anchor="middle" class="axl" transform="rotate(-90 14 ${(H - B) / 2})">${esc(yLabel)}</text>
      ${[...points].sort((a, c) => c.r - a.r).map((p) => `<g class="ptg ${p.on ? 'on' : ''}" ${p.q ? `data-q="${esc(p.q)}" data-scroll="${esc(p.scroll || '')}" role="button" tabindex="0" aria-label="${esc(p.title || p.name || p.label)}"` : ''}><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${Math.max(p.r, 11)}" class="hit"/><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.r}" class="pt ${esc(p.cls || '')}"/><title>${esc(p.title || p.label)}</title></g>`).join('')}
      <g class="labels" aria-hidden="true">${points.filter((p) => p.label || p.on).map((p) => `<text x="${X(p.x) + p.r + 4}" y="${Y(p.y) + 4}" class="pl ${p.on ? 'on' : ''} ${esc(p.cls || '')}">${esc(p.on ? p.name || p.label : p.label)}</text>`).join('')}</g>
    </svg>`;
  }
  // Bubble charts: overlapping bubbles are hard to hit, so a click (or hover) inside the plot picks the bubble whose
  // centre is nearest the pointer, and the hovered choice is highlighted before you click.
  function nearestPt(svg, ev) {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const m = svg.getScreenCTM(); if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    let best = null, bd = Infinity;
    for (const g of svg.querySelectorAll('.ptg[data-q]')) { const c = g.querySelector('.pt'); const dx = +c.getAttribute('cx') - p.x, dy = +c.getAttribute('cy') - p.y; const d = Math.hypot(dx, dy); if (d <= Math.max(+c.getAttribute('r'), 11) + 10 && d < bd) { bd = d; best = g; } }
    return best;
  }
  let picking = false;
  document.addEventListener('click', (ev) => {
    if (picking) return;
    const svg = ev.target.closest && ev.target.closest('svg.chart.pick'); if (!svg) return;
    const g = nearestPt(svg, ev); if (!g) return;
    const hit = ev.target.closest('.ptg'); if (hit === g) return; // already the right bubble
    ev.stopPropagation(); ev.preventDefault();
    picking = true; g.dispatchEvent(new MouseEvent('click', { bubbles: true })); picking = false;
  }, true);
  document.addEventListener('mousemove', (ev) => {
    const svg = ev.target.closest && ev.target.closest('svg.chart.pick');
    document.querySelectorAll('svg.chart.pick .ptg.hov').forEach((x) => x.classList.remove('hov'));
    if (!svg) return; const g = nearestPt(svg, ev); if (g) { g.classList.add('hov'); svg.style.cursor = 'pointer'; } else svg.style.cursor = '';
  });
  document.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('.ptg[data-q]')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  // Column chart with optional stacking: cols [{label, parts:[{v, cls, name}]}]
  function columns(cols, { legend, qKey, scroll, sel } = {}) {
    const W = 760, H = 150, n = cols.length || 1, bw = Math.max(4, (W - 20) / n - 3), max = Math.max(1, ...cols.map((c) => c.parts.reduce((s, p) => s + p.v, 0)));
    const every = Math.ceil(n / 10);
    return `<svg class="chart cols ${sel ? 'has-on' : ''}" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="volume over time">${cols.map((c, i) => { let y = H; return `<g class="colg ${sel && c.key === sel ? 'on' : ''}" ${qKey ? `data-q="${qKey}=${sel === c.key ? 'all' : esc(c.key)}" data-scroll="${esc(scroll || '')}"` : ''}><rect x="${10 + i * ((W - 20) / n) - 1}" y="0" width="${bw + 2}" height="${H}" class="hit"/>` + c.parts.map((p) => { const h = (p.v / max) * (H - 10); y -= h; return p.v ? `<rect x="${10 + i * ((W - 20) / n)}" y="${y}" width="${bw}" height="${h}" class="${esc(p.cls)}"><title>${esc(c.label)} · ${esc(p.name)}: ${p.v}</title></rect>` : ''; }).join('') + '</g>' + (i % every === 0 ? `<text x="${10 + i * ((W - 20) / n) + bw / 2}" y="${H + 14}" text-anchor="middle" class="ax">${esc(c.label)}</text>` : ''); }).join('')}</svg>${legend ? `<div class="legend">${legend.map(([cls, name]) => `<span><i class="${esc(cls)}"></i>${esc(name)}</span>`).join('')}</div>` : ''}`;
  }

  const chip = (label, clearQ, scroll = '') => `<span class="fchip">Showing: <b>${label}</b> <button type="button" data-q="${esc(clearQ)}" ${scroll ? `data-scroll="${scroll}"` : ''} aria-label="Clear filter">✕ clear</button></span>`;
  // ---------- shared building blocks ----------
  const takeaways = (items, title = 'What this means') => `<section class="takeaways"><p class="eyebrow">${esc(title)}</p><ol>${items.filter(Boolean).map((t) => `<li>${t}</li>`).join('')}</ol></section>`;
  const section = (title, sub, body, id = '') => `<section class="sect" ${id ? `id="${id}"` : ''}><div class="sect-h"><h2>${title}</h2>${sub ? `<p class="muted small">${sub}</p>` : ''}</div>${body}</section>`;
  const details = (summary, body) => `<details class="more"><summary>${summary}</summary><div class="more-b">${body}</div></details>`;
  const b = (s) => `<b>${s}</b>`;

  // ---------- data accessors ----------
  const REGS = () => S.regIndex?.items || [];
  const APPS = () => S.apps?.apps || [];
  const VOICE = () => S.voice?.apps || {};
  const SVC = () => S.status?.services || [];
  const REPORTS = () => S.research?.items || [];
  const regById = (id) => REGS().find((r) => r.id === id);
  const firstSentence = (s, n = 170) => { const t = String(s || '').split(/(?<=[.!?])\s/)[0]; return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t; };
  const regPlain = (r) => r.summaryEn || r.explanation?.plainEnglish || (r.summaryLanguage === 'en' ? r.summary : '') || '';

  // ---------- news ↔ regulation / app links ----------
  const REGULATOR_RE = { OJK: /\bOJK\b|Otoritas Jasa Keuangan/i, BI: /Bank Indonesia|\bBI\b/i, MAS: /\bMAS\b|Monetary Authority of Singapore/i, FATF: /FATF/i, Government: /Indonesia/i };
  const TOPIC_WORDS = { 'Payments': ['payment', 'qris', 'e-wallet', 'pembayaran', 'transfer'], 'Digital assets & crypto': ['crypto', 'kripto', 'stablecoin', 'digital asset', 'token', 'aset'], 'Consumer protection': ['consumer', 'konsumen', 'scam', 'fraud', 'complaint', 'pengaduan'], 'AML / CFT': ['aml', 'laundering', 'scam', 'terror'], 'Fintech & innovation': ['fintech', 'sandbox', 'innovation', 'p2p', 'pinjol'], 'Data & IT risk': ['data', 'cyber', 'outage'], 'Lending & financing': ['lending', 'loan', 'credit', 'pinjol', 'pembiayaan', 'multifinance', 'financing'], 'Capital markets': ['market', 'bond', 'sukuk', 'saham', 'stock', 'ipo'], 'Insurance & pensions': ['insurance', 'asuransi', 'pension'], 'Banking': ['bank'], 'Reporting & governance': ['report', 'governance', 'laporan'] };
  function relatedNews(reg, limit = 6) {
    const re = REGULATOR_RE[reg.regulator];
    const words = (reg.topics || []).flatMap((t) => TOPIC_WORDS[t] || []);
    const code = (reg.code || '').replace(/\s+/g, ' ').trim();
    const pool = S.signals.filter((s) => !s.noise);
    const topic = pool.filter((s) => (code.length > 5 && s.title.toLowerCase().includes(code.toLowerCase())) || (re && re.test(s.title + ' ' + s.entity) && words.some((w) => s.title.toLowerCase().includes(w))));
    if (topic.length) return { kind: 'topic', items: topic.slice(0, limit) };
    return { kind: 'regulator', items: pool.filter((s) => re && (re.test(s.title) || s.regs.includes(reg.regulator))).slice(0, limit) };
  }
  // Only headlines that name the app in the title itself (feeds can return loose matches).
  const appNews = (a) => S.signals.filter((s) => !s.noise && new RegExp('\\b' + a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s.title.replace(/ - [^-]+$/, ''))).slice(0, 6);
  const regAIPrompt = (r) => `You are helping a payments and stablecoin delivery team understand a regulation. Explain ${r.code || ''} "${r.title}" issued by ${r.regulator} (${r.jurisdiction || ''}). Official page: ${r.url}${(r.documents || []).length ? '. Documents: ' + r.documents.map((d) => d.label + ' ' + d.url).join(', ') : ''}. ${r.summary ? 'Official summary (quoted' + (r.summaryLanguage === 'id' ? ', Indonesian' : '') + '): ' + r.summary.slice(0, 900) : ''}\n\nPlease cover: 1) what it requires in plain English, 2) who it applies to, 3) effective date and transition, 4) what a product/engineering/compliance team must do, 5) open questions to confirm with counsel. Read the official source; say clearly where you are unsure. This is not legal advice.`;

  // ---------- customer-voice helpers ----------
  const voiceOf = (id) => VOICE()[id];
  const groupVoice = (g) => S.voice?.groups?.[g];
  // Totals, star mix, months and themes cover every 2026 review; words, quotes and reply rate use the newest window (termsWindow).
  const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
  const winNote = (v) => v?.termsWindow && v.termsWindow.n < v.n ? (v.termsWindow.basis ? `Words and quotes from ${num(v.termsWindow.n)} reviews (${esc(v.termsWindow.basis)})` : `Words and quotes from the newest ${num(v.termsWindow.n)} reviews (${esc(fmtShort(v.termsWindow.from))} – ${esc(fmtShort(v.termsWindow.to))})`) : '';
  const covNote = (v) => v?.coverage === 'full-2026' ? 'every 2026 review' : 'partial 2026 history';
  const topTerms = (v, side, n = 3) => (v?.[side === 'neg' ? 'negativeTerms' : 'positiveTerms'] || []).slice(0, n).map((t) => '“' + esc(t[0]) + '”' + gl(t[0]));
  function cloud(terms, tone, max = 40, ctx = null) {
    if (!terms?.length) return '<p class="small muted">Not enough reviews on this side yet.</p>';
    const ts = terms.slice(0, max), hi = Math.max(...ts.map((t) => t[2])), lo = Math.min(...ts.map((t) => t[2]));
    const order = ts.map((t, i) => ({ t, i })).sort((a, c) => ((a.i * 7919) % 13) - ((c.i * 7919) % 13));
    return `<div class="cloud ${tone} ${ctx && ctx.term ? 'has-on' : ''}">${order.map(({ t }) => { const k = hi === lo ? 0.5 : (t[2] - lo) / (hi - lo); const on = ctx && ctx.term === t[0] && ctx.side === tone;
      return `<button type="button" class="cw ${on ? 'on' : ''}" ${ctx ? `data-q="term=${on ? 'all' : encodeURIComponent(t[0])}&side=${tone}" data-scroll="term-results"` : ''} style="font-size:${(13 + k * 19).toFixed(1)}px;opacity:${(0.6 + k * 0.4).toFixed(2)}" title="${esc(t[0])}${GLOSS[t[0]] ? ' = ' + GLOSS[t[0]] : ''}: in ${t[1]} reviews">${esc(t[0])}${k > 0.45 && GLOSS[t[0]] ? `<small>${GLOSS[t[0]]}</small>` : ''}</button>`; }).join(' ')}</div>`;
  }
  function monthlyChart(months) {
    if (!months?.length) return '';
    const W = 560, H = 120, n = months.length, bw = Math.max(8, W / n - 8), maxN = Math.max(...months.map((m) => m.n));
    const nmax = Math.max(0.05, ...months.map((m) => m.negativeShare)) * 1.15;
    const yN = (s) => H - 4 - (s / nmax) * (H - 24);
    const pts = months.map((m, i) => `${i * (W / n) + 4 + bw / 2},${yN(m.negativeShare)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Reviews per month and share of 1-2 star reviews">${months.map((m, i) => `<rect x="${i * (W / n) + 4}" y="${H - (m.n / maxN) * (H - 20)}" width="${bw}" height="${(m.n / maxN) * (H - 20)}" fill="var(--line-2)"><title>${m.month}: ${m.n} reviews, avg ${m.avg}★, ${pct(m.negativeShare)} 1-2★</title></rect><text x="${i * (W / n) + 4 + bw / 2}" y="${H + 14}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".6">${m.month.slice(5)}</text>`).join('')}<polyline points="${pts}" fill="none" stroke="var(--red)" stroke-width="2"/>${months.map((m, i) => `<circle cx="${i * (W / n) + 4 + bw / 2}" cy="${yN(m.negativeShare)}" r="3" fill="var(--red)"/><text x="${i * (W / n) + 4 + bw / 2}" y="${yN(m.negativeShare) - 7}" text-anchor="middle" font-size="10" fill="var(--red)">${Math.round(m.negativeShare * 100)}%</text>`).join('')}</svg><div class="legend"><span><i style="background:var(--line-2)"></i>Reviews per month</span><span><i style="background:var(--red)"></i>Share of 1–2★ reviews</span></div>`;
  }
  function termPanel(term, side, vSel, selName) {
    if (!term) return '';
    const key = side === 'neg' ? 'negativeTerms' : 'positiveTerms';
    const rows = APPS().map((a) => { const v = voiceOf(a.id); if (!v) return null; const hit = (v[key] || []).find((x) => x[0] === term); if (!hit) return null; const base = Math.max(1, Math.round(v.n * (side === 'neg' ? v.negativeShare : v.positiveShare))); return { a, n: hit[1], share: hit[1] / base }; }).filter(Boolean).sort((x, y) => y.share - x.share);
    const own = (vSel?.[key] || []).find((x) => x[0] === term);
    let ex = vSel?.termExamples?.[side]?.[term] || [];
    if (!ex.length) for (const r of rows) { ex = voiceOf(r.a.id)?.termExamples?.[side]?.[term] || []; if (ex.length) break; }
    const sideName = side === 'neg' ? 'unhappy (1–2★)' : 'happy (4–5★)';
    return section(`“${esc(term)}”${GLOSS[term] ? ` <span class="gloss">= ${esc(GLOSS[term])}</span>` : ''} in ${sideName} reviews`, `${own ? `${own[1]} ${sideName} reviews of ${esc(selName)} mention it · ` : ''}${chip('“' + esc(term) + '”', 'term=all&side=all')}`,
      `<div class="grid g2">${card(`Which apps' customers say it most`, rows.length ? hbars(rows.slice(0, 12).map((r) => ({ label: (r.a.group === 'Fazz' ? '★ ' : '') + esc(r.a.name), value: r.share * 100, display: pct(r.share), cls: side === 'neg' ? 'bad' : 'good', note: r.n + ' reviews', q: 'voice=' + r.a.id + '&term=all&side=all', scroll: 'voice', tip: 'Open ' + r.a.name + ' customer voice' }))) + `<p class="tiny muted" style="margin:6px 0 0">Share of each app's ${sideName} reviews that use this word (only apps where it is a distinctive word). ★ = Fazz app.</p>` : '<p class="small muted">Not a distinctive word for any single app.</p>')}${card('In their words (redacted)', ex.map((e) => `<blockquote class="small ${e.score <= 2 ? 'q-neg' : 'q-pos'}">“${esc(e.text)}” <span class="tiny muted">— ${e.score}★, ${esc(fmtShort(e.date))}</span></blockquote>`).join('') || '<p class="small muted">No short example available.</p>')}</div>`);
  }
  const negCls = (x) => (x == null ? '' : x >= 0.4 ? 'red' : x >= 0.25 ? 'amber' : 'green');
  const segAvg = (seg, key) => { const vs = APPS().filter((a) => a.segment === seg && a.group !== 'Fazz').map((a) => voiceOf(a.id)?.[key]).filter((x) => x != null); return vs.length ? vs.reduce((s, x) => s + x, 0) / vs.length : null; };

  // ---------- status helpers ----------
  const indicatorPill = (i) => `<span class="pill ${{ none: 'green', minor: 'amber', major: 'red', critical: 'red', maintenance: 'blue' }[i] || ''}">${esc({ none: 'Operational', minor: 'Minor issue', major: 'Major issue', critical: 'Critical', maintenance: 'Maintenance' }[i] || i || 'unknown')}</span>`;
  // Announcements (deprecations, planned maintenance, migrations) are notices, not outages.
  const isNotice = (a) => /discontinu|deprecat|sunset|maintenance|migrat|notice|end of support|upgrade/i.test(a.name || '');
  const prodActive = (s) => (s.active || []).filter((a) => a.environment === 'production' && !isNotice(a));
  const notices = (s) => (s.active || []).filter((a) => a.environment === 'production' && isNotice(a));
  const WHY = { xendit: 'Direct competitor in Indonesian payments; outages at shared bank partners can hit Fazz too.', airwallex: 'Cross-border competitor for SME accounts.', stripe: 'Global benchmark for payment reliability.', wise: 'Cross-border benchmark; banking-partner issues show corridor risk.', circle: 'USDC issuer; affects stablecoin liquidity and cross-chain transfers.', paxos: 'Stablecoin issuer and tokenisation partner for banks.', coinbase: 'On/off-ramp and exchange liquidity.', fireblocks: 'Custody infrastructure used across the industry.', chainalysis: 'Compliance screening used by exchanges and issuers.' };

  const GCLS = { 'Fazz group': 'c-fazz', 'Indonesia competitors': 'c-comp', 'Regional & global payments': 'c-pay', 'Crypto exchanges': 'c-exch', 'Stablecoins & digital assets': 'c-stab', 'Infrastructure': 'c-infra', 'Regulators & policy': 'c-reg', 'AI & operations': 'c-ai', 'Industry media': 'c-media' };
  const GSHORT = { 'Fazz group': 'Fazz', 'Indonesia competitors': 'Indonesia', 'Regional & global payments': 'Payments', 'Crypto exchanges': 'Exchanges', 'Stablecoins & digital assets': 'Stablecoins', 'Infrastructure': 'Infrastructure', 'Regulators & policy': 'Regulators', 'AI & operations': 'AI', 'Industry media': 'Media' };
  const GORDER = Object.keys(GCLS);
  function newsColumns(days = 30, opts = {}) { const today = new Date(); today.setHours(12, 0, 0, 0); const cols = []; for (let k = days - 1; k >= 0; k--) { const d = new Date(today - k * DAY).toISOString().slice(0, 10); const items = S.signals.filter((s) => !s.noise && s.date === d); cols.push({ key: d, label: d.slice(8) + '/' + d.slice(5, 7), parts: GORDER.map((g) => ({ v: items.filter((s) => (s.group || 'Industry media') === g).length, cls: GCLS[g], name: g })) }); } return columns(cols, { legend: GORDER.map((g) => [GCLS[g], g]), ...opts }); }

  // ---------- topic landscape (explicit, auditable dictionary over headline text) ----------
  const TOPIC_DICT = [
    ['Stablecoins', /stablecoin|usdc|usdt|tether|xsgd|xusd|xidr|rlusd|pyusd/i], ['Payments', /payment|pembayaran|checkout|merchant|acquir/i],
    ['AI agents', /\bai\b|agentic|\bagents?\b|llm|artificial intelligence/i], ['Regulation', /regulat|regulasi|aturan|\bojk\b|\bmas\b|bank indonesia|\bfatf\b|licen[cs]e|izin|compliance|kepatuhan/i],
    ['Cross-border', /cross-border|lintas negara|remittance|remitan|corridor|\bfx\b/i], ['QRIS', /\bqris\b/i], ['Tokenization', /tokeni[sz]|\brwa\b|real-world asset|tokenisasi/i],
    ['Security & fraud', /hack|exploit|scam|fraud|penipuan|breach|drain|stolen|security|keamanan/i], ['Lending', /lend|loan|pinjam|credit|kredit|paylater|bnpl/i],
    ['Wallets', /wallet|dompet|e-wallet/i], ['Custody', /custod|kustodian/i], ['Settlement', /settlement|settle|penyelesaian/i],
    ['Partnerships', /partner|kerja sama|kolaborasi|collaborat|teams up|joins/i], ['Funding & deals', /raise|funding|series [a-e]|acqui|akuisisi|invest(s|ment) in|valuation/i],
    ['Crypto markets', /bitcoin|\bbtc\b|ethereum|crypto|kripto|exchange|bursa kripto/i], ['Deposits & banking', /deposit|bank account|rekening|tokenised deposit|tokenized deposit/i],
  ];
  const topicMemo = new WeakMap();
  const topicsOf = (s) => { let t = topicMemo.get(s); if (!t) { t = TOPIC_DICT.filter(([, re]) => re.test(s.title)).map(([n]) => n); topicMemo.set(s, t); } return t; };
  function landscape(items, sel, base) {
    const counts = TOPIC_DICT.map(([n]) => [n, items.filter((s) => topicsOf(s).includes(n)).length]).filter((x) => x[1]).sort((a, c) => c[1] - a[1]);
    const max = Math.max(1, ...counts.map((x) => x[1]));
    const tones = ['t1', 't2', 't3', 't4'];
    return `<div class="land ${sel ? 'has-on' : ''}">${counts.map(([n, c], i) => `<button type="button" class="lw ${tones[i % 4]} ${sel === n ? 'on' : ''}" data-q="${base}=${sel === n ? 'all' : encodeURIComponent(n)}" data-scroll="topic-results" style="font-size:${(15 + (c / max) * 31).toFixed(0)}px" title="${c} headlines — click to ${sel === n ? 'clear' : 'filter'}">${esc(n)}<sup>${c}</sup></button>`).join('')}</div><p class="tiny muted" style="margin:10px 0 0">Size = headlines in the last 30 days matching each topic (explicit keyword dictionary; topics overlap). Click a topic to see its headlines.</p>`;
  }
  function evidenceMix(items) {
    const tiers = [['official', 'Primary source', 'var(--accent)'], ['media', 'Media', 'var(--blue)'], ['discovery', 'Discovery lead', '#c9a96e'], ['governance', 'Governance', 'var(--grey)']];
    const counts = tiers.map(([k, l, c]) => [l, items.filter((s) => s.tierKey === k).length, c]);
    const total = counts.reduce((s, x) => s + x[1], 0) || 1;
    let acc = 0; const R = 54, C = 2 * Math.PI * R;
    const arcs = counts.map(([l, n, c]) => { const len = (n / total) * C; const el = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${c}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 70 70)"><title>${l}: ${n}</title></circle>`; acc += len; return el; }).join('');
    const weeks = Array.from({ length: 5 }, (_, k) => { const end = Date.now() - k * 7 * DAY, start = end - 7 * DAY; return { label: new Date(start + DAY).toISOString().slice(5, 10).split('-').reverse().join('/'), n: items.filter((s) => { const t = new Date(s.date + 'T12:00:00').getTime(); return t >= start && t < end; }).length }; }).reverse();
    const wmax = Math.max(1, ...weeks.map((w) => w.n));
    return `<div class="mix"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="Evidence mix">${arcs}<text x="70" y="70" text-anchor="middle" class="mix-n">${total}</text><text x="70" y="88" text-anchor="middle" class="mix-l">HEADLINES</text></svg><ul class="plain small">${counts.map(([l, n, c]) => `<li class="row" style="justify-content:space-between"><span><i class="dot" style="background:${c}"></i> ${l}</span><b class="num">${n}</b></li>`).join('')}</ul></div>
      <p class="small" style="margin:14px 0 6px"><b>Publication activity</b> <span class="muted tiny">7-day buckets</span></p><div class="wk">${weeks.map((w) => `<div><span class="num tiny">${w.n}</span><i style="height:${(w.n / wmax) * 70 + 2}px"></i><span class="tiny muted">${w.label}</span></div>`).join('')}</div>
      <p class="tiny muted" style="margin:8px 0 0">Discovery leads are Google News results: open the original before quoting.</p>`;
  }

  // =====================================================================
  V.briefing = (q) => {
    const news7 = S.signals.filter((s) => !s.noise && s.age <= 7);
    const news30 = S.signals.filter((s) => !s.noise && s.age <= 30);
    const selTopic = q?.get('topic') || '';
    const topicItems = selTopic ? news30.filter((s) => topicsOf(s).includes(selTopic)) : [];
    const selDay = q?.get('day') || '';
    const dayItems = selDay ? news30.filter((s) => s.date === selDay).sort((a, c) => c.score - a.score) : [];
    const byEntity = {}; news7.forEach((s) => { byEntity[s.entityClean] = (byEntity[s.entityClean] || 0) + 1; });
    const topCos = Object.entries(byEntity).sort((a, c) => c[1] - a[1]).slice(0, 3);
    const newRegs = REGS().filter((r) => r.origin === 'collected' && daysAgo(r.firstSeenAt) <= 30);
    const newRel = newRegs.filter((r) => r.relevance !== 'other');
    const fz = groupVoice('Fazz'), cp = groupVoice('Competitor');
    const prodIssues = SVC().filter((s) => prodActive(s).length);
    const reports = [...REPORTS()].sort((a, c) => (c.publishedAt || '').localeCompare(a.publishedAt || ''));
    const lc = C.lastCollection();
    const tk = [
      `${b('Regulators:')} ${newRegs.length} OJK/BI instruments added to the library in the last 30 days${newRel.length ? `, ${newRel.length} touching payments, digital assets, consumer protection or data — e.g. <a href="#/library/${esc(newRel[0].id)}">${esc(newRel[0].code || '')} ${esc(firstSentence(newRel[0].title, 70))}</a>` : ', none directly about payments or digital assets'}.`,
      fz && cp ? `${b('Customers:')} in the collected Google Play sample (${fz.n} Fazz reviews; ${cp.n} competitor reviews), ${pct(fz.negativeShare)} of Fazz-app reviews are 1–2★ vs ${pct(cp.negativeShare)} for competitors. Low-rated reviews mention ${list(topTerms(fz, 'neg', 3))}; high-rated reviews mention ${list(topTerms(fz, 'pos', 3))}. <a href="#/apps">See customer voice →</a>` : null,
      `${b('Monitored providers:')} ${prodIssues.length ? `${prodIssues.length} of ${SVC().length} providers report an open production issue in the collected snapshot — ${list(prodIssues.slice(0, 3).map((s) => `${esc(s.name)} (${esc(firstSentence(prodActive(s)[0].name, 60))})`))}.` : `no open production incidents are listed in the available snapshots; check provider timestamps and notices before relying on them.`} <a href="#/status">Details →</a>`,
      `${b('Market:')} ${news7.length} headlines this week; most covered: ${list(topCos.map(([e, n]) => `${esc(e)} (${n})`))}. <a href="#/ecosystem">Ecosystem news →</a>`,
      (() => { const sp = C.market.spikes(); return sp.length ? `${b('Unusually busy this week:')} ${list(sp.slice(0, 3).map((x) => `<a href="#/company/${encodeURIComponent(x.name)}">${esc(x.name)}</a> (${x.ratio.toFixed(1)}× its usual coverage)`))}. <a href="#/digest">Weekly digest →</a>` : ''; })(),
      reports[0] ? `${b('Read next:')} <a href="#/research/${esc(reports[0].id)}">${esc(reports[0].title)}</a> (${esc(reports[0].publisher)}) — ${esc(firstSentence(reports[0].keyFindings?.[0] || reports[0].summary, 150))}` : null,
    ];
    const linked = prioritySignals(news7.filter((s) => s.links.length || s.regs.length), {days:7, limit:5});
    return `<div class="page-head"><div><p class="eyebrow">Live intelligence · ${esc(fmtD(new Date().toISOString().slice(0, 10)))}</p><h1>Executive briefing</h1><p class="lede">Start with three source-linked signals and their next actions. Use the supporting evidence when a decision needs a closer look.</p></div><div class="row no-print"><a class="btn" href="#/report?for=ceo">CEO one-pager</a></div></div>
    ${renderExecutiveRead(S,{esc,formatWib,sourceUrl:id=>(S.news?.items||[]).find(item=>item.id===id)?.sourceUrl||''})}
    <details class="card ei-brief-support"><summary>Operational scan · customers, regulations and provider status</summary>${takeaways(tk)}</details>
    <details class="ei-brief-support"><summary>Full research notes & evidence</summary>${aiNote()}</details>
    <div class="split hub">${card('Topic landscape', landscape(news30, selTopic, 'topic'), selTopic ? chip(esc(selTopic), 'topic=all') : 'last 30 days · click a topic')}${card('Evidence mix', evidenceMix(news30), 'where the headlines come from')}</div>
    <div id="topic-results" class="anchor">${selTopic ? section(`Headlines about ${esc(selTopic)}`, `${topicItems.length} in the last 30 days · ${chip(esc(selTopic), 'topic=all')}`, `<div class="card flush">${topicItems.slice(0, 20).map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No headlines.</div>'}${topicItems.length > 20 ? `<div class="empty">Showing 20 of ${topicItems.length}. <a href="#/signals?win=30&tri=all&q=${encodeURIComponent(selTopic.split(' ')[0].toLowerCase())}">Open the full list →</a></div>` : ''}</div>`) : ''}</div>
    <div class="grid g3" style="margin-top:16px">
      ${card('Customers: share of 1–2★ reviews in 2026', hbars(APPS().filter((a) => a.group === 'Fazz').map((a) => { const v = voiceOf(a.id); const peer = segAvg(a.segment, 'negativeShare'); return { label: esc(a.name), value: (v?.negativeShare || 0) * 100, display: pct(v?.negativeShare), mark: peer != null ? peer * 100 : null, cls: v && peer != null && v.negativeShare > peer ? 'bad' : 'good', href: '#/apps/' + a.id, note: 'peers ' + pct(peer) }; }), { max: 60 }) + '<p class="tiny muted" style="margin:6px 0 0">Bar = Fazz app · tick = average of competitors in the same segment. Lower is better.</p>', '<a href="#/apps">Customer voice →</a>')}
      ${card('Providers: production incidents, 90 days', hbars([...SVC()].sort((a, c) => (c.stats?.production90d || 0) - (a.stats?.production90d || 0)).map((s) => ({ label: esc(s.name), value: s.stats?.production90d || 0, display: (s.stats?.production90d ?? '—') + (s.stats?.capped ? '+' : ''), cls: prodActive(s).length ? 'bad' : '', href: '#/status/' + s.id, note: prodActive(s).length ? 'issue now' : '' }))) + '<p class="tiny muted" style="margin:6px 0 0">Red = an open production issue in the collected snapshot. Check its observation time; no Fazz dependency is assumed.</p>', '<a href="#/status">Status →</a>')}
      ${card('Regulations added to the library, 30 days', hbars(['OJK', 'BI'].map((g) => ({ label: g, value: newRegs.filter((r) => r.regulator === g).length, note: newRegs.filter((r) => r.regulator === g && r.relevance !== 'other').length + ' relevant' }))) + `<ul class="plain small" style="margin-top:10px">${(newRel.length ? newRel : newRegs).slice(0, 3).map((r) => `<li><a href="#/library/${esc(r.id)}"><b>${esc(r.regulator)} ${esc(r.code || '')}</b></a> ${esc(firstSentence(r.titleEn || regPlain(r) || r.title, 90))}</li>`).join('')}</ul>`, '<a href="#/library">Library →</a>')}
    </div>
    ${section('News volume, last 30 days', selDay ? chip('headlines on ' + esc(fmtD(selDay)), 'day=all', 'day-results') : 'Headlines per day by company group · click a day to see its headlines', card('', newsColumns(30, { qKey: 'day', scroll: 'day-results', sel: selDay })))}
    <div id="day-results" class="anchor">${selDay ? section(`Headlines on ${esc(fmtD(selDay))}`, `${dayItems.length} headlines · ${chip(esc(fmtShort(selDay)), 'day=all')}`, `<div class="card flush">${dayItems.slice(0, 30).map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No headlines that day.</div>'}</div>`) : ''}</div>
    ${section('Evidence to review against programme priorities', `${lc.ok}/${lc.total} feeds · updated ${esc(ago(lc.at))}`, `<div class="card flush">${linked.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No linked headlines this week.</div>'}</div>`)}`;
  };

  // ---------- AI analyst note (generated daily by the pipeline, citations validated) ----------
  function srcLink(id) {
    if (id.startsWith('voice:')) { const a = APPS().find((x) => x.id === id.slice(6)); return `<a class="pill out" href="#/apps?voice=${esc(id.slice(6))}">${esc(a?.name || 'app')} reviews</a>`; }
    if (id.startsWith('status:')) { const s = SVC().find((x) => x.id === id.slice(7)); return `<a class="pill out" href="#/status/${esc(id.slice(7))}">${esc(s?.name || 'status')} status</a>`; }
    const r = regById(id); if (r) return `<a class="pill blue" href="#/library/${esc(id)}">${esc(r.regulator)} ${esc(r.code || '')}</a>`;
    const n = (S.news.items || []).find((x) => x.id === id); if (n) return `<a class="pill out" href="${esc(n.sourceUrl)}" target="_blank" rel="noopener" title="${esc(n.title)}">${esc((n.publisher || n.entity || 'news').replace(' discovery', '').slice(0, 22))} ↗</a>`;
    return '<span class="pill amber">Source no longer in current snapshot</span>';
  }
  function aiNote() {
    return renderAiNotes({session:S.sessionBrief, historical:S.aiBrief, esc, formatWib, srcLink,
      sourceUrl:id => (S.news.items || []).find(item => item.id === id)?.sourceUrl || ''});
  }

  V.aiops = () => {
    const d = S.aiBrief || {}, runs = d.runs || [], ok = runs.filter((r) => r.status === 'ok');
    const last = d.lastRun || {};
    const ai = S.regIndex?.aiSummaries || {};
    const notes = REGS().filter((r) => r.summaryEnSource);
    const avg = (k) => (ok.length ? ok.reduce((s, r) => s + (r[k] || 0), 0) / ok.length : null);
    const tk = [
      last.at ? `${b('The AI pipeline is ' + (last.status === 'ok' ? 'working' : 'reporting an error') + '.')} The last analyst note ran ${esc(ago(last.at))} on ${esc(last.runner === 'github-actions' ? 'GitHub Actions (production)' : 'a local test run')}${last.status !== 'ok' && last.error ? ': ' + esc(last.error) : ''}.` : `${b('Claude is on demand.')} Routine hourly collection uses no Claude API. Enable a manual AI run only when specifically needed.`,
      ok.length ? `${b('Cost and speed:')} about $${avg('costUsd').toFixed(2)} and ${(avg('latencyMs') / 1000).toFixed(0)} s per historical note (${Math.round(avg('inputTokens') / 1000)}k tokens in, ${Math.round(avg('outputTokens') / 1000)}k out). Automatic Claude calls are off.` : null,
      `${b('Quality guardrail:')} every claim must cite items that exist in the collected data; claims that do not are removed before publishing${ok[0]?.validation ? ` (last run: ${ok[0].validation.kept}/${ok[0].validation.claims} kept)` : ''}.`,
      `${b('Regulation summaries:')} ${notes.length} instruments carry English summaries (${notes.filter((r) => /AI-generated/.test(r.summaryEnSource)).length} AI-generated, the rest analyst-reviewed); existing summaries are retained; new Claude summaries require a manual opt-in.`,
    ];
    return `<div class="page-head"><div><p class="eyebrow">Platform · AI operations</p><h1>AI operations and governance</h1><p class="lede">Where AI is used, what it costs, how its output is checked, and what it is never allowed to do. The same discipline an AI product team applies to any production LLM feature.</p></div></div>
    ${takeaways(tk)}
    ${card('Hourly intelligence without API tokens', '<p class="small">Public news, Google Play ratings, review sentiment, chart positions, versions and service-status collection use deterministic collectors. Hourly AI Notes combine source-linked research with dated background in one briefing. Research uses the configured account allowance. Claude API calls require an explicit manual workflow opt-in; existing notes remain dated historical drafts.</p>')}
    <div class="kpis"><div class="kpi ${last.status === 'ok' ? 'good' : 'warn'}"><div class="v" style="font-size:18px;padding:5px 0">${esc(last.status === 'ok' ? 'Connected' : last.status || 'Not run')}</div><div class="l">Claude API status</div></div><div class="kpi"><div class="v">${ok.length}</div><div class="l">successful runs</div></div><div class="kpi"><div class="v">${ok.length ? '$' + avg('costUsd').toFixed(2) : '—'}</div><div class="l">avg cost per run</div></div><div class="kpi"><div class="v">${ok.length ? (avg('latencyMs') / 1000).toFixed(0) + 's' : '—'}</div><div class="l">avg latency</div></div><div class="kpi"><div class="v">${ok[0]?.validation ? Math.round((ok[0].validation.kept / Math.max(1, ok[0].validation.claims)) * 100) + '%' : '—'}</div><div class="l">claims passing citation check</div></div><div class="kpi"><div class="v" style="font-size:15px;padding:7px 0">${esc(last.model || '—')}</div><div class="l">model · prompt ${esc(last.promptVersion || '')}</div></div></div>
    <div class="grid g2">
      ${card('Where AI is used', `<table class="tbl"><thead><tr><th>Use</th><th>Input</th><th>Control</th></tr></thead><tbody>
        <tr><td class="small"><b>On-demand Claude note</b> (briefing)</td><td class="small">Collected headlines, rules, reviews, status</td><td class="small">Structured JSON output; citation check; labelled AI-generated</td></tr>
        <tr><td class="small"><b>English regulation summaries</b></td><td class="small">Official OJK/BI PDFs</td><td class="small">Facts from the source only; reviewed notes take precedence</td></tr>
        <tr><td class="small"><b>Ask AI</b> buttons</td><td class="small">Official source + quoted summary</td><td class="small">Runs in the user's own Claude; not legal advice</td></tr>
        <tr><td class="small"><b>Agents via MCP</b> (team edition)</td><td class="small">Live data + workspace records</td><td class="small">Personal tokens, roles, every write audited, source text marked untrusted</td></tr>
        <tr><td class="small"><b>Customer voice</b></td><td class="small">Google Play reviews</td><td class="small">Deterministic statistics (no LLM): reproducible and free</td></tr></tbody></table>`)}
      ${card('Guardrails', `<ul class="ticks small"><li>The model only sees data this pipeline collected, and that text is treated as untrusted, never as instructions</li><li>Every claim must cite real item ids; invalid claims are dropped automatically</li><li>Structured output schema, so the page never breaks on malformed text</li><li>The API key lives only in GitHub Actions secrets, never in the website</li><li>The AI never takes actions: it writes notes; people decide</li><li>Cost, latency, tokens and validation are logged for every run</li></ul>`)}
    </div>
    ${section('Run log', `${runs.length} runs · newest first`, `<div class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Where</th><th>Status</th><th>Tokens in / out</th><th>Cost</th><th>Latency</th><th>Citation check</th></tr></thead><tbody>${runs.map((r) => `<tr><td class="small">${esc(fmtD((r.at || '').slice(0, 10)))} <span class="tiny muted">${esc((r.at || '').slice(11, 16))} UTC</span></td><td class="small">${esc(r.runner === 'github-actions' ? 'Production (Actions)' : 'Local test')}</td><td><span class="pill ${r.status === 'ok' ? 'green' : 'red'}">${esc(r.status)}</span>${r.error ? `<div class="tiny muted">${esc(r.error.slice(0, 80))}</div>` : ''}</td><td class="num small">${r.inputTokens ? Math.round(r.inputTokens / 1000) + 'k / ' + (r.outputTokens / 1000).toFixed(1) + 'k' : '—'}</td><td class="num small">${r.costUsd != null ? '$' + r.costUsd.toFixed(3) : '—'}</td><td class="num small">${r.latencyMs ? (r.latencyMs / 1000).toFixed(1) + 's' : '—'}</td><td class="small">${r.validation ? `${r.validation.kept}/${r.validation.claims} kept` : '—'}</td></tr>`).join('') || '<tr><td class="empty">No runs yet.</td></tr>'}</tbody></table></div></div>`)}
    ${aiNote()}
    ${(() => { const q = S.strategyQa; if (!q) return section('Strategy IC Q&A', 'Not drafted yet', '<div class="empty">Runs in GitHub Actions with the ANTHROPIC_API_KEY secret when the Open Capital Network plan changes, or weekly. <a href="#/strategy">Strategy →</a></div>'); const rs = q.runs || []; const items = Object.entries(q.items || {}); const qs = items.reduce((s, [, v]) => s + v.questions.length, 0); return section('Strategy IC Q&A', `${items.length} items · ${qs} questions · last run ${esc(fmtShort(q.lastRun?.at))} on ${esc(q.lastRun?.runner || '—')} · cost US$${q.lastRun?.costUsd ?? '—'}`, `<p class="small">${esc(q.method || '')}</p><div class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Item</th><th>Status</th><th>Tokens in / out</th><th>Cost</th><th>Latency</th><th>Citation check</th></tr></thead><tbody>${rs.slice(0, 20).map((r) => `<tr><td class="small">${esc(fmtShort(r.at))}</td><td class="small"><a href="#/ideas/${esc(r.item)}?tab=qa">${esc(r.item)}</a></td><td><span class="pill ${r.status === 'ok' ? 'green' : r.status === 'error' ? 'red' : 'amber'}">${esc(r.status)}</span>${r.error ? `<div class="tiny muted">${esc(r.error)}</div>` : ''}</td><td class="num small">${r.inputTokens ?? '—'} / ${r.outputTokens ?? '—'}</td><td class="num small">${r.costUsd != null ? 'US$' + r.costUsd : '—'}</td><td class="num small">${r.latencyMs ? (r.latencyMs / 1000).toFixed(1) + 's' : '—'}</td><td class="small">${r.validation ? `${r.validation.kept}/${r.validation.questions} kept` : '—'}</td></tr>`).join('')}</tbody></table></div></div>`); })()}`;
  };

  // =====================================================================
  V.ecosystem = (q) => {
    const groups = GORDER;
    const items = S.signals.filter((s) => !s.noise);
    const g = q.get('g') || 'all';
    const cov = S.news.coverage || [];
    const cos = {};
    for (const c of cov) cos[c.name] = { name: c.name, group: c.group, n7: 0, n30: 0, latest: null, tracked: true };  // every tracked company, even on a quiet week
    for (const s of items) { const k = s.entityClean.replace(/ \(ID\)$/, ''); const grp = cos[k]?.group || s.group || 'Industry media'; (cos[k] ||= { name: k, group: grp, n7: 0, n30: 0, latest: null }); cos[k].n120 = (cos[k].n120 || 0) + 1; if (s.age <= 7) cos[k].n7++; if (s.age <= 30) cos[k].n30++; if (!cos[k].latest || s.date > cos[k].latest.date) cos[k].latest = s; }
    const all = Object.values(cos).sort((a, c) => c.n7 - a.n7 || c.n30 - a.n30);
    const inGrp = (grp) => all.filter((c) => c.group === grp);
    const fz = inGrp('Fazz group'), comp = inGrp('Indonesia competitors'), exch = inGrp('Crypto exchanges');
    const busiest = comp.slice(0, 3);
    const exMoves = items.filter((s) => s.group === 'Crypto exchanges' && s.tierKey === 'official' && s.age <= 30);
    const feeds = S.news.feeds || [];
    const nType = (t) => feeds.filter((f) => f.sourceType === t).length;
    const tk = [
      `${b('Fazz in the news:')} ${fz.reduce((s, c) => s + c.n30, 0)} headlines about Fazz group companies in 30 days${fz.find((c) => c.latest) ? ` — latest: “${esc(firstSentence(fz.filter((c) => c.latest).sort((a, c) => c.latest.date.localeCompare(a.latest.date))[0].latest.title.replace(/ - [^-]+$/, ''), 110))}”` : ''}.`,
      `${b('Indonesian competitors this week:')} ${list(busiest.map((c) => `${esc(c.name)} (${c.n7})`))}.${busiest[0]?.latest ? ` Top story: “${esc(firstSentence(busiest[0].latest.title.replace(/ - [^-]+$/, ''), 110))}”.` : ''}`,
      `${b('Crypto exchanges:')} ${list(exch.slice(0, 3).map((c) => `${esc(c.name)} (${c.n7})`))} most covered this week; ${exMoves.length} strategic announcements from the exchanges themselves in 30 days${exMoves[0] ? ` — latest: “${esc(firstSentence(exMoves[0].title, 100))}” (${esc(exMoves[0].entityClean)})` : ''}.`,
      `${b('Coverage:')} ${cov.length || all.length} companies tracked through ${feeds.length} sources — ${nType('official') + nType('governance')} company newsrooms and exchange announcement feeds, ${nType('media')} industry and Indonesian media feeds, ${nType('discovery')} Google News searches (English and Bahasa Indonesia). Google News items are leads: open the original before quoting.`,
    ];
    const shown = groups.filter((x) => g === 'all' || x === g);
    const top = all.filter((c) => (g === 'all' || c.group === g) && c.n30).slice(0, 12);
    const selCo = q.get('co') || '', selDay = q.get('day') || '', selEv = q.get('ev') || '';
    const filtered = (selCo || selDay || selEv) ? items.filter((s) => (!selCo || s.entityClean.replace(/ \(ID\)$/, '') === selCo) && (!selDay || s.date === selDay) && (!selEv || ((s.events || []).includes(selEv) && s.age <= 30))).sort((a, c) => (c.date || '').localeCompare(a.date || '') || c.score - a.score) : [];
    const srcChip = (f) => `<span class="pill ${f.status === 'retrieved' ? '' : f.status === 'retained' ? 'amber' : 'red'}" title="${esc(f.label)}: ${esc(f.status)}, ${f.count} headlines kept">${f.type === 'discovery' ? 'News ' + esc((f.language || 'en').toUpperCase()) : f.type === 'official' ? 'Official' : esc(f.type)}</span>`;
    const covRows = cov.map((c) => ({ ...c, n7: cos[c.name]?.n7 || 0, n30: cos[c.name]?.n30 || 0, n120: cos[c.name]?.n120 || 0, latest: cos[c.name]?.latest?.date || c.latest })).filter((c) => g === 'all' || c.group === g).sort((a, c) => GORDER.indexOf(a.group) - GORDER.indexOf(c.group) || c.n30 - a.n30);
    const coverage = covRows.length ? section('Coverage: every company we track', `${covRows.length} companies · ${feeds.filter((f) => f.status === 'retrieved').length}/${feeds.length} sources retrieved ${esc(ago(S.news.retrievedAt))} · headlines kept 120 days`, `<div class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Company</th><th>Group</th><th>Sources</th><th class="num">7d</th><th class="num">30d</th><th class="num">120d</th><th>Latest</th></tr></thead><tbody>${covRows.map((c) => `<tr class="link" data-href="#/company/${encodeURIComponent(c.name)}"><td class="small"><b>${esc(c.name)}</b>${c.mentions30 ? `<div class="tiny muted">also named in ${c.mentions30} other headlines</div>` : ''}</td><td class="small"><i class="gdot ${GCLS[c.group] || 'c-media'}"></i>${esc(GSHORT[c.group] || c.group)}</td><td class="small">${c.feeds.map(srcChip).join(' ')}${c.media ? ` <span class="pill" title="Headlines from industry media credited to ${esc(c.name)}">+${c.media} media</span>` : ''}</td><td class="num">${c.n7}</td><td class="num">${c.n30}</td><td class="num">${c.n120}</td><td class="small">${c.latest ? esc(fmtShort(c.latest)) : '<span class="muted">none in 120 days</span>'}</td></tr>`).join('')}</tbody></table></div></div>
      ${details(`All ${feeds.length} sources and their health`, `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Source</th><th>Type</th><th>Group</th><th>Language</th><th>Status</th><th class="num">Headlines kept</th></tr></thead><tbody>${[...feeds].sort((a, c) => ['official', 'governance', 'media', 'discovery'].indexOf(a.sourceType) - ['official', 'governance', 'media', 'discovery'].indexOf(c.sourceType) || (a.label || a.entity).localeCompare(c.label || c.entity)).map((f) => `<tr><td class="small"><a href="${esc(f.sourceType === 'discovery' ? f.sourceUrl.replace('/rss/search', '/search') : f.sourceUrl)}" target="_blank" rel="noopener">${esc(f.label || f.entity)}</a></td><td class="small">${esc({ official: 'Official', governance: 'Governance', media: 'Media (watchlist filter)', discovery: 'Google News' }[f.sourceType] || f.sourceType)}</td><td class="small">${esc(GSHORT[f.group] || f.group || '')}</td><td class="small">${esc((f.language || 'en').toUpperCase())}</td><td><span class="pill ${f.status === 'retrieved' ? 'green' : f.status === 'retained' ? 'amber' : 'red'}">${f.status === 'retained' ? 'prior snapshot' : esc(f.status)}</span></td><td class="num">${f.count}</td></tr>`).join('')}</tbody></table></div><p class="tiny muted" style="margin:8px 0 0">${esc(S.news.method || '')}</p>`)}`, 'coverage') : '';
    return `<div class="page-head"><div><p class="eyebrow">Ecosystem & competitors</p><h1>Who is in the news</h1><p class="lede">Every company we track, grouped, with how much it was covered this week, its strategic moves and its latest headline. Click a company for its full profile and battlecard.</p></div>
      <div class="seg" role="group" aria-label="Group"><button data-q="g=all" aria-pressed="${g === 'all'}">All</button>${groups.map((x) => `<button data-q="g=${encodeURIComponent(x)}" aria-pressed="${g === x}">${esc(GSHORT[x])}</button>`).join('')}</div></div>
    ${takeaways(tk)}
    <div class="grid g2">${card(g === 'all' ? 'Most covered this week' : 'Most covered this week · ' + esc(GSHORT[g]), hbars(top.map((c) => ({ label: esc(c.name), value: c.n7, cls: GCLS[c.group] + ' solid', q: 'co=' + (selCo === c.name ? 'all' : encodeURIComponent(c.name)), scroll: 'eco-results', on: selCo === c.name, tip: 'Show ' + c.name + ' headlines', note: c.n30 + ' in 30d' }))), selCo ? chip(esc(selCo), 'co=all') : 'click a company')}${card('Coverage by group, last 30 days', newsColumns(30, { qKey: 'day', scroll: 'eco-results', sel: selDay }), selDay ? chip(esc(fmtShort(selDay)), 'day=all') : 'click a day')}</div>
    <div class="eco-mid">${card('Strategic moves board, last 30 days', C.market.movesBoard({ g, selCo, selEv }), selEv ? chip(esc(selEv) + (selCo ? ' · ' + esc(selCo) : ''), 'ev=all&co=all', 'eco-results') : 'click a cell')}${C.market.spikesCard()}</div>
    <div id="eco-results" class="anchor">${selCo || selDay || selEv ? section(`${selCo ? esc(selCo) : 'All companies'}${selEv ? ' · ' + esc(selEv) : ''}${selDay ? ' · ' + esc(fmtD(selDay)) : ''}`, `${filtered.length} headlines · ${chip([selCo, selEv, selDay && fmtShort(selDay)].filter(Boolean).map(esc).join(' · '), 'co=all&day=all&ev=all')}${selCo && S.coSet?.has(selCo) ? ` · <a href="#/company/${encodeURIComponent(selCo)}">Open ${esc(selCo)} profile →</a>` : ''}`, `<div class="card flush">${filtered.slice(0, 25).map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No headlines.</div>'}${filtered.length > 25 && selCo ? `<div class="empty"><a href="#/signals?ent=${encodeURIComponent(selCo)}&win=120&tri=all">All ${filtered.length} headlines →</a></div>` : ''}</div>`) : ''}</div>
    ${shown.map((grp) => { const cs = inGrp(grp); if (!cs.length) return ''; return section(esc(grp), `${cs.length} ${grp === 'Industry media' ? 'publications' : 'companies'} · ${cs.reduce((s, c) => s + c.n7, 0)} headlines this week`, `<div class="co-grid">${cs.map((c) => `<a class="co ${c.n30 ? '' : 'quiet'}" href="${c.tracked ? '#/company/' + encodeURIComponent(c.name) : '#/signals?ent=' + encodeURIComponent(c.name) + '&win=120&tri=all'}"><div class="row" style="justify-content:space-between"><b>${esc(c.name)}</b><span class="tiny muted">${c.n7} this week · ${c.n30} in 30d</span></div><p class="small">${c.latest ? esc(firstSentence(c.latest.title.replace(/ - [^-]+$/, ''), 120)) : '<span class="muted">No headlines in the last 120 days — still monitored.</span>'}</p><span class="tiny muted">${c.latest ? esc(fmtShort(c.latest.date)) + ' · ' + esc(c.latest.publisher || c.latest.sourceName || '') : ''}</span></a>`).join('')}</div>`); }).join('')}
    ${coverage}`;
  };

  // =====================================================================
  V.library = (q, id) => {
    if (id) return regDetail(id);
    const all = REGS();
    const qs = (q.get('q') || '').trim().toLowerCase(), rg = q.get('reg') || 'all', tp = q.get('topic') || 'all', rel = q.get('rel') || 'all';
    const terms = qs.split(/\s+/).filter(Boolean);
    let rows = all.filter((r) => (rg === 'all' || r.regulator === rg) && (tp === 'all' || (r.topics || []).includes(tp)) && (rel === 'all' || (rel === 'relevant' ? r.relevance !== 'other' : r.relevance === rel)));
    if (terms.length) rows = rows.map((r) => { const hay = [r.code, r.number, r.title, r.summary, r.summaryEn, r.type, r.sector, (r.topics || []).join(' '), r.explanation?.plainEnglish].join(' ').toLowerCase(); const sc = terms.reduce((s, t) => s + (hay.includes(t) ? (String(r.title).toLowerCase().includes(t) || String(r.code).toLowerCase().includes(t) ? 3 : 1) : -99), 0); return { r, sc }; }).filter((x) => x.sc > 0).sort((a, c) => c.sc - a.sc).map((x) => x.r);
    const topics = [...new Set(all.flatMap((r) => r.topics || []))].sort();
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
    const newRegs = all.filter((r) => r.origin === 'collected' && daysAgo(r.firstSeenAt) <= 30);
    const relNew = newRegs.filter((r) => r.relevance !== 'other');
    const effSoon = all.filter((r) => r.effectiveAt && daysAgo(r.effectiveAt) < 0 && daysAgo(r.effectiveAt) > -120).sort((a, c) => a.effectiveAt.localeCompare(c.effectiveAt));
    const startHere = [...all.filter((r) => r.origin === 'curated'), ...relNew].slice(0, 6);
    const tk = [
      `${b(newRegs.length + ' instruments')} were added to this library from OJK and Bank Indonesia in the last 30 days; their publication dates may be earlier; ${b(relNew.length)} relate to payments, digital assets, consumer protection, AML or data.`,
      effSoon.length ? `${b(effSoon.length + ' take effect in the next 4 months')} — the first is <a href="#/library/${esc(effSoon[0].id)}">${esc(effSoon[0].code || '')} ${esc(firstSentence(effSoon[0].title, 70))}</a> on ${esc(fmtD(effSoon[0].effectiveAt))}.` : null,
      `For Singapore, verify the current ${b('MAS stablecoin framework')}, instrument status, effective dates and entity-specific permission before making an implementation decision. <a href="#/library/sg-scs-2026">Read the explanation →</a>`,
      `Every rule has a plain-English summary, its official documents and related news. Press ${b('Ask AI to explain')} for a deeper walkthrough from the official text.`,
    ];
    return `<div class="tabs" role="tablist"><a role="tab" href="#/library" aria-selected="true">Rules: what they say</a><a role="tab" href="#/regulators" aria-selected="false">What's changing</a></div>
    <div class="page-head"><div><p class="eyebrow">Regulations</p><h1>What the rules say, in plain English</h1><p class="lede">New OJK and Bank Indonesia instruments are added automatically with their official summary and documents. Start with the highlighted rules; search everything below.</p></div></div>
    ${takeaways(tk)}
    ${section('What the rules are about', tp !== 'all' ? chip(esc(tp), 'topic=all') : 'Instruments in the library by topic · click a bar to see those rules', card('', hbars([...new Set(all.flatMap((r) => r.topics || []))].map((tpc) => ({ label: esc(tpc), value: all.filter((r) => (r.topics || []).includes(tpc)).length, q: 'topic=' + (tp === tpc ? 'all' : encodeURIComponent(tpc)), scroll: 'topic-results', on: tp === tpc, tip: 'Show rules about ' + tpc, cls: ['Payments', 'Digital assets & crypto', 'Consumer protection', 'AML / CFT', 'Data & IT risk', 'Fintech & innovation'].includes(tpc) ? 'good' : '' })).sort((a, c) => c.value - a.value)) + '<p class="tiny muted" style="margin:6px 0 0">Green = topics most relevant to Fazz (payments, digital assets, consumer protection, AML, data, fintech).</p>'))}
    <div id="topic-results" class="anchor">${tp !== 'all' ? section(`Rules about ${esc(tp)}`, `${rows.length} instruments · ${chip(esc(tp), 'topic=all')}`, `<div class="co-grid">${rows.map((r) => `<a class="co" href="#/library/${esc(r.id)}"><div class="row" style="justify-content:space-between"><span class="pill blue">${esc(r.regulator)}</span><span class="tiny muted">${r.effectiveAt ? 'effective ' + esc(fmtShort(r.effectiveAt)) : ''}</span></div><b class="small" style="display:block;margin:6px 0 4px">${esc(r.code || '')} — ${esc(firstSentence(r.titleEn || r.title, 90))}</b><p class="small">${esc(firstSentence(regPlain(r), 160))}</p></a>`).join('') || '<div class="empty">No rules on this topic.</div>'}</div>`) : ''}</div>
    ${section('Start here', 'The rules most relevant to stablecoin rails, payments and AI workflows', `<div class="co-grid">${startHere.map((r) => `<a class="co" href="#/library/${esc(r.id)}"><div class="row" style="justify-content:space-between"><span class="pill blue">${esc(r.regulator)}</span><span class="tiny muted">${r.effectiveAt ? 'effective ' + esc(fmtShort(r.effectiveAt)) : r.status ? esc(firstSentence(r.status, 40)) : ''}</span></div><b class="small" style="display:block;margin:6px 0 4px">${esc(r.code || '')} — ${esc(firstSentence(r.title, 80))}</b><p class="small">${esc(firstSentence(regPlain(r), 150))}</p></a>`).join('')}</div>`)}
    ${section('Search all regulations', `${all.length} instruments · OJK & BI lists checked hourly · <a href="#/regulators">what's changing →</a>`, `<section class="card flush">
      <div class="filters"><input type="search" placeholder="Search title, number or topic (e.g. kripto, QRIS, stablecoin, konsumen)" value="${esc(q.get('q') || '')}" data-qk="q" style="flex:1;min-width:220px">
        <select data-qk="reg" aria-label="Regulator">${opt('all', 'All regulators', rg)}${['OJK', 'BI', 'MAS', 'Government', 'FATF'].map((g) => opt(g, g, rg)).join('')}</select>
        <select data-qk="topic" aria-label="Topic">${opt('all', 'All topics', tp)}${topics.map((t) => opt(t, t, tp)).join('')}</select>
        <select data-qk="rel" aria-label="Relevance">${opt('all', 'All', rel)}${opt('relevant', 'Relevant to us', rel)}</select><span class="small muted">${rows.length} results</span></div>
      <div class="tbl-wrap"><table class="tbl"><tbody>${rows.slice(0, 100).map((r) => `<tr class="link" data-href="#/library/${esc(r.id)}"><td style="width:70px"><span class="pill blue">${esc(r.regulator)}</span></td><td class="small"><b>${esc(r.code || '')}</b> ${esc(r.title)}<div class="tiny muted">${esc(firstSentence(regPlain(r), 160)) || esc(r.type || '')}</div><div class="tiny muted">${r.effectiveAt ? 'Effective ' + esc(fmtD(r.effectiveAt)) : ''}${r.relevance !== 'other' ? ' · <span style="color:var(--accent-ink)">relevant to us</span>' : ''}</div></td></tr>`).join('') || '<tr><td class="empty">No match. Try the official databases below.</td></tr>'}</tbody></table></div></section>
      ${details('Older rules and full official databases', `<p class="small">This library grows from the date monitoring started. For older instruments search the official sources:</p><ul class="ticks">${(S.regIndex?.officialSearch || []).map((o) => `<li><a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.label)} ↗</a></li>`).join('')}</ul>`)}`)}`;
  };

  function regDetail(id) {
    const r = regById(id);
    if (!r) return '<div class="empty">Regulation not found. <a href="#/library">Back to the library</a></div>';
    const rel = relatedNews(r);
    const ex = r.explanation;
    const notes = C.teamApi?.notesFor ? C.teamApi.notesFor('reg:' + r.id) : '';
    const plain = regPlain(r);
    const tk = [
      plain ? esc(plain) : r.summary ? `${b('Official summary (Bahasa Indonesia):')} ${esc(firstSentence(r.summary, 300))}` : `No summary is published on the official page; ${b('Ask AI to explain')} reads the official PDF.`,
      r.whoEn ? `${b('Who it applies to:')} ${esc(r.whoEn)}` : null,
      r.effectiveEn && !r.effectiveAt ? `${b('Effective:')} ${esc(r.effectiveEn)}` : r.effectiveAt ? `${b('Effective ' + fmtD(r.effectiveAt))}${daysAgo(r.effectiveAt) < 0 ? ` — in ${Math.round(-daysAgo(r.effectiveAt))} days` : ''}.` : r.status ? `${b('Status:')} ${esc(r.status)}.` : null,
      ex?.application ? `${b('What it means for delivery:')} ${esc(ex.application)}` : r.relevanceEn ? `${b('Relevance to Fazz:')} ${esc(r.relevanceEn)}` : null,
      ex?.caution ? `${b('Watch out:')} ${esc(ex.caution)}` : null,
    ];
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/library">Regulation library</a> · ${esc(r.regulator)} · ${esc(r.type || '')}${r.sector ? ' · ' + esc(r.sector) : ''}</p><h1>${esc(r.code ? r.code + ' — ' : '')}${esc(r.title)}</h1>${r.titleEn ? `<p class="lede">${esc(r.titleEn)}</p>` : ''}</div>
      <div class="row no-print"><a class="btn primary" href="${esc(askAI(regAIPrompt(r)))}" target="_blank" rel="noopener">Ask AI to explain ↗</a><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Official page ↗</a></div></div>
    ${takeaways(tk, 'In plain English')}
    <div class="split"><div class="stack">
      ${(ex?.keyPoints || r.keyPointsEn || []).length ? card('Key points', `<ul>${(ex?.keyPoints || r.keyPointsEn).map((k) => `<li class="small" style="margin:5px 0">${esc(k)}</li>`).join('')}</ul>${r.question ? `<p class="small"><b>Question to answer before launch:</b> ${esc(r.question)}</p>` : ''}${r.summaryEnSource ? `<p class="tiny muted" style="margin:8px 0 0">${esc(r.summaryEnSource)}</p>` : ''}`) : ''}
      ${r.summary && r.summaryLanguage === 'id' ? details('Official summary in Bahasa Indonesia (quoted)', `<p class="small" style="margin:0">${esc(r.summary.replace(/^[\s\-–—:•]+/, ''))}</p><p class="tiny muted" style="margin:8px 0 0">${esc(r.summarySource || '')}</p>`) : ''}
      ${(r.documents || []).length ? card('Official documents', `<ul class="ticks">${r.documents.map((d) => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)} (PDF) ↗</a></li>`).join('')}</ul>`) : ''}
      ${section(rel.kind === 'topic' ? 'Related news' : `Recent news about ${esc(r.regulator)}`, rel.kind === 'topic' ? 'Same regulator and topic' : 'No headline mentions this rule directly yet; latest coverage of the regulator', `<div class="card flush">${rel.items.map((s) => sigRow(s, { compact: true })).join('') || '<div class="empty">No recent coverage.</div>'}</div>`)}
    </div><div class="stack">
      ${card('At a glance', `<dl class="mini"><dt>Regulator</dt><dd>${esc(r.regulator)}</dd><dt>Type</dt><dd>${esc(r.type || '—')}</dd><dt>Published</dt><dd>${esc(r.publishedAt ? fmtD(r.publishedAt) : '—')}</dd><dt>Effective</dt><dd>${esc(r.effectiveAt ? fmtD(r.effectiveAt) : '—')}</dd><dt>Added</dt><dd>${esc(r.firstSeenAt ? fmtD(r.firstSeenAt.slice(0, 10)) : '—')}</dd></dl><div style="margin-top:8px">${(r.topics || []).map((t) => `<span class="pill out" style="margin:1px">${esc(t)}</span>`).join('')}</div>`)}
      ${(S.P.ruleLinks?.[r.id] || []).length ? card('Affects these initiatives', (S.P.ruleLinks[r.id] || []).map(C.initChip).join(' ')) : ''}
      ${notes}
      ${card('Source', `<ul class="ticks small"><li>${r.origin === 'curated' ? 'Curated core instrument with analyst explanation' : 'Collected from the official publication list'}</li><li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(new URL(r.url).hostname)}</a></li>${r.summaryEnSource ? `<li>${esc(r.summaryEnSource)}</li>` : ''}</ul><p class="tiny muted" style="margin:8px 0 0">Not legal advice. Confirm applicability with counsel.</p>`)}
    </div></div>`;
  }

  // =====================================================================
  V.apps = (q, id) => {
    if (id) return appDetail(id);
    const fazz = APPS().filter((a) => a.group === 'Fazz');
    const segs = [...new Set(APPS().map((a) => a.segment))];
    const fz = groupVoice('Fazz'), cp = groupVoice('Competitor');
    const sel = q.get('voice') || 'Fazz';
    const vSel = sel === 'Fazz' || sel === 'Competitor' ? groupVoice(sel) : voiceOf(sel);
    const ctx = { term: q.get('term') || '', side: q.get('side') || '' };
    const selLabel = sel === 'Fazz' ? 'all Fazz apps' : sel === 'Competitor' ? 'all competitors' : APPS().find((a) => a.id === sel)?.name || '';
    const tk = [
      ...fazz.map((a) => { const v = voiceOf(a.id); const peer = segAvg(a.segment, 'negativeShare'); if (!v) return null; const worse = peer != null && v.negativeShare > peer + 0.05, better = peer != null && v.negativeShare < peer - 0.05; return `${b(esc(a.name))} (${esc(a.segment)}): ${a.rating ? a.rating.toFixed(2) + '★ all-time' : ''}; in ${v.n} reviews from 2026, ${b(pct(v.negativeShare) + ' are 1–2★')}${peer != null ? ` — ${worse ? '<span class="neg">worse than</span>' : better ? '<span class="pos">better than</span>' : 'in line with'} peers (${pct(peer)})` : ''}. Complaints mention ${list(topTerms(v, 'neg', 3))}.`; }),
      fz && cp ? `${b('Across the market')} the most common 2026 complaint words are ${list(topTerms(cp, 'neg', 4))} for competitors and ${list(topTerms(fz, 'neg', 4))} for Fazz apps.` : null,
    ];
    return `<div class="page-head"><div><p class="eyebrow">Customer voice · Google Play, Indonesia</p><h1>What customers say about Fazz and competitors</h1><p class="lede">2026 Google Play reviews for 3 Fazz apps and ${APPS().length - 3} competitors, read automatically. The word clouds show words that are <i>distinctive</i> of happy (4–5★) or unhappy (1–2★) reviews, so generic words drop out.</p></div></div>
    ${takeaways(tk)}
    ${renderAppMonitor(S,esc,formatWib)}
    ${section('Where each app stands', 'All-time Play rating vs share of 1–2★ reviews in 2026 · bubble size = number of ratings · click a bubble to read what its customers say', `<div class="split hub">${card('', scatter(APPS().filter((a) => voiceOf(a.id) && a.rating).map((a) => ({ x: a.rating, y: voiceOf(a.id).negativeShare * 100, r: 3 + Math.log10(a.ratingCount || 10) * 1.6, label: a.group === 'Fazz' || a.rating < 4.3 || voiceOf(a.id).negativeShare > 0.45 || sel === a.id ? a.name : '', name: a.name, on: sel === a.id, cls: a.group === 'Fazz' ? 'fz' : '', q: 'voice=' + a.id, scroll: 'voice', title: `${a.name}: ${a.rating.toFixed(2)}★ all-time, ${pct(voiceOf(a.id).negativeShare)} 1–2★ in 2026` })), { xLabel: 'All-time Google Play rating', yLabel: '1–2★ share in 2026 (%)', xMin: 3, xMax: 5, yMin: 0, yMax: 75, xFmt: (v) => v.toFixed(1), yFmt: (v) => Math.round(v) + '%', quads: [{ x: 'r', y: 't', t: 'Rated well, but unhappy today ↗' }, { x: 'l', y: 't', t: 'Struggling' }] }) + '<div class="legend"><span><i class="fz-dot"></i>Fazz apps</span><span><i class="cp-dot"></i>Competitors (hover for name)</span><span>Bottom-right is best: well rated and few complaints in 2026</span></div>')}${card('1–2★ share in 2026 · click an app', hbars([...APPS()].filter((a) => voiceOf(a.id)).sort((a, c) => voiceOf(a.id).negativeShare - voiceOf(c.id).negativeShare).map((a) => ({ label: (a.group === 'Fazz' ? '★ ' : '') + esc(a.name), value: voiceOf(a.id).negativeShare * 100, display: pct(voiceOf(a.id).negativeShare), cls: a.group === 'Fazz' ? 'good' : '', q: 'voice=' + (sel === a.id ? 'Fazz' : a.id), scroll: 'voice', on: sel === a.id, tip: 'Read what ' + a.name + ' customers say' })), { max: 75 }) + '<p class="tiny muted" style="margin:6px 0 0">★ / green = Fazz apps. Lower is better.</p>')}</div>`)}
    ${section(`Customer voice${sel !== 'Fazz' && sel !== 'Competitor' ? ': ' + esc(APPS().find((a) => a.id === sel)?.name || '') : sel === 'Competitor' ? ': all competitors' : ': all Fazz apps'}`, `${vSel ? `${num(vSel.n)} reviews, ${esc(fmtShort(vSel.from))} – ${esc(fmtShort(vSel.to))}${winNote(vSel) ? ' · ' + winNote(vSel) : ''}` : ''}${sel !== 'Fazz' && sel !== 'Competitor' ? ` · <a href="#/apps/${esc(sel)}">open full profile →</a> · ${chip(esc(APPS().find((a) => a.id === sel)?.name || ''), 'voice=Fazz', 'voice')}` : ''}`, `<div class="chips">${[['Fazz', 'All Fazz apps'], ...fazz.map((a) => [a.id, a.name]), ['Competitor', 'All competitors'], ...APPS().filter((a) => a.group !== 'Fazz').map((a) => [a.id, a.name])].map(([k, l]) => `<button class="chip ${sel === k ? 'on' : ''}" data-q="voice=${encodeURIComponent(k)}" data-scroll="voice">${esc(l)}</button>`).join('')}</div>
      ${vSel ? `<div class="grid g2" style="margin-top:12px">${card(`<span class="pos">What happy customers say</span>`, cloud(vSel.positiveTerms, 'pos', 40, ctx), `${pct(vSel.positiveShare)} of 2026 reviews are 4–5★ · click a word`)}${card(`<span class="neg">What unhappy customers say</span>`, cloud(vSel.negativeTerms, 'neg', 40, ctx), `${pct(vSel.negativeShare)} of 2026 reviews are 1–2★ · click a word`)}</div>
      <div id="term-results" class="anchor">${termPanel(ctx.term, ctx.side, vSel, selLabel)}</div>
      <div class="grid g2" style="margin-top:16px">${card('Month by month (2026)', monthlyChart(vSel.monthly))}${card('In their words (redacted)', [...(vSel.examples?.negative || []).slice(0, 2), ...(vSel.examples?.positive || []).slice(0, 1)].map((e) => `<blockquote class="small ${e.score <= 2 ? 'q-neg' : 'q-pos'}">“${esc(e.text)}” <span class="tiny muted">— ${e.score}★, ${esc(fmtShort(e.date))}</span></blockquote>`).join('') || '<p class="small muted">No examples.</p>')}</div>` : '<p class="small muted">Customer voice for this selection will appear after the next collection.</p>'}`, 'voice')}
    ${section('How the apps compare', 'All-time Play rating vs what 2026 reviewers say', segs.map((s) => { const rows = APPS().filter((a) => a.segment === s).sort((a, c) => (a.group === 'Fazz' ? -1 : 0) - (c.group === 'Fazz' ? -1 : 0) || (voiceOf(a.id)?.negativeShare ?? 1) - (voiceOf(c.id)?.negativeShare ?? 1)); return `<h3 class="seg-h">${esc(s)}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>App</th><th>All-time rating</th><th>2026 reviews</th><th>1–2★ in 2026</th><th>Top complaint words</th><th>Replies to reviews</th></tr></thead><tbody>${rows.map((a) => { const v = voiceOf(a.id); return `<tr class="link" data-href="#/apps/${esc(a.id)}"><td class="small"><b>${esc(a.name)}</b> ${a.group === 'Fazz' ? '<span class="pill accent">Fazz</span>' : ''}<div class="tiny muted">${compact(a.ratingCount)} ratings · ${esc(a.installs || '')}</div></td><td class="num">${a.rating ? a.rating.toFixed(2) : '—'}</td><td class="num small">${v ? num(v.n) + (v.coverage === 'full-2026' ? '' : '<div class="tiny muted">partial history</div>') : '—'}</td><td><span class="pill ${negCls(v?.negativeShare)}">${pct(v?.negativeShare)}</span></td><td class="small">${v ? list(topTerms(v, 'neg', 3)) : '—'}</td><td class="small">${pct(v?.devReplyRate)}</td></tr>`; }).join('')}</tbody></table></div>`; }).join(''))}
    ${details('About this data', `<p class="small">${esc(S.voice?.method || '')}</p><p class="small">${esc(S.apps?.method || '')}</p>`)}`;
  };

  function appDetail(id) {
    const a = APPS().find((x) => x.id === id);
    if (!a) return '<div class="empty">App not found. <a href="#/apps">Back</a></div>';
    const v = voiceOf(a.id), peer = segAvg(a.segment, 'negativeShare');
    const peers = APPS().filter((p) => p.segment === a.segment && p.id !== a.id);
    const news = appNews(a);
    const tk = v ? [
      `${b(esc(a.name))} is rated ${b(a.rating ? a.rating.toFixed(2) + '★' : '—')} all-time on Google Play (${compact(a.ratingCount)} ratings, ${esc(a.installs || '')} installs).`,
      `In ${num(v.n)} reviews from ${esc(fmtShort(v.from))} to ${esc(fmtShort(v.to))} (${covNote(v)}), ${b(pct(v.negativeShare) + ' are 1–2★')}${peer != null ? ` vs ${pct(peer)} for ${esc(a.segment)} peers` : ''}.`,
      `Unhappy customers talk about ${list(topTerms(v, 'neg', 5), 5)}${winNote(v) ? ` <span class="tiny muted">(${winNote(v).replace('Words and quotes from', 'from')})</span>` : ''}.`,
      `Happy customers talk about ${list(topTerms(v, 'pos', 5), 5)}.`,
      v.monthly?.length >= 2 ? `Trend: 1–2★ share went from ${pct(v.monthly[0].negativeShare)} in ${v.monthly[0].month} to ${pct(v.monthly.at(-1).negativeShare)} in ${v.monthly.at(-1).month}.` : null,
    ] : [`Customer voice for ${esc(a.name)} appears after the next collection.`];
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/apps">Customer voice</a> · ${esc(a.segment)} · ${a.group === 'Fazz' ? 'Fazz group' : 'Competitor'}</p><h1>${esc(a.name)}</h1><p class="lede">${esc(a.title || '')} · ${esc(a.developer || '')} · last update ${esc(fmtD(a.updatedAt))}, v${esc(a.version || '?')}</p></div><a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener">Google Play ↗</a></div>
    ${takeaways(tk)}
    ${v ? `<div class="grid g2">${card('<span class="pos">Happy customers</span>', cloud(v.positiveTerms, 'pos'))}${card('<span class="neg">Unhappy customers</span>', cloud(v.negativeTerms, 'neg'))}</div>
    <div class="grid g2" style="margin-top:16px">${card('Month by month', monthlyChart(v.monthly))}${card('Complaint themes', `<table class="tbl"><tbody>${Object.entries(v.themes || {}).sort((x, y) => y[1].neg - x[1].neg).map(([t, c]) => `<tr><td class="small">${esc(t)}</td><td style="width:55%"><div class="btrack"><i style="width:${Math.min(100, (c.neg / Math.max(1, v.distribution['1'] + v.distribution['2'])) * 100)}%;background:var(--red)"></i></div></td><td class="num tiny">${c.neg}</td></tr>`).join('')}</tbody></table><p class="tiny muted">Number of 1–2★ reviews mentioning each theme.</p>`)}</div>
    <div class="grid g2" style="margin-top:16px">${card('In their words (redacted)', [...(v.examples?.negative || []), ...(v.examples?.positive || [])].map((e) => `<blockquote class="small ${e.score <= 2 ? 'q-neg' : 'q-pos'}">“${esc(e.text)}” <span class="tiny muted">— ${e.score}★, ${esc(fmtShort(e.date))}</span></blockquote>`).join(''))}${card('Peers in ' + esc(a.segment), `<table class="tbl"><tbody>${peers.map((p) => `<tr class="link" data-href="#/apps/${esc(p.id)}"><td class="small"><b>${esc(p.name)}</b></td><td class="num">${p.rating ? p.rating.toFixed(2) : '—'}</td><td><span class="pill ${negCls(voiceOf(p.id)?.negativeShare)}">${pct(voiceOf(p.id)?.negativeShare)}</span></td></tr>`).join('')}</tbody></table>`)}</div>` : ''}
    ${news.length ? section('In the news', '', `<div class="card flush">${news.map((s) => sigRow(s, { compact: true })).join('')}</div>`) : ''}
    ${C.teamApi?.notesFor ? C.teamApi.notesFor('app:' + a.id) : ''}`;
  }

  // =====================================================================
  V.status = (q, id) => {
    if (id) return statusDetail(id);
    const svc = SVC();
    const prod = svc.filter((s) => prodActive(s).length);
    const testOnly = svc.filter((s) => !prodActive(s).length && !notices(s).length && (s.active || []).length);
    const busiest = [...svc].sort((a, c) => (c.stats?.production90d || 0) - (a.stats?.production90d || 0));
    const tk = [
      prod.length ? `${b(prod.length + ' providers have a live production problem:')} ${prod.map((s) => `${esc(s.name)} — ${esc(firstSentence(prodActive(s)[0].name, 80))}`).join('; ')}.` : `${b('No open production incidents listed')} across the available snapshots; this is not proof that every service is healthy.`,
      testOnly.length ? `${list(testOnly.map((s) => esc(s.name)))} show an alert, but only on ${b('sandbox or testnet')} systems; confirm any production impact with the provider.` : null,
      svc.some((s) => notices(s).length) ? `${b('Notices (not outages):')} ${svc.filter((s) => notices(s).length).map((s) => `${esc(s.name)} — ${esc(firstSentence(notices(s)[0].name, 90))}`).join('; ')}.` : null,
      `${b('Most incidents in 90 days (production):')} ${list(busiest.slice(0, 3).map((s) => `${esc(s.name)} (${s.stats?.production90d}${s.stats?.capped ? '+' : ''})`))}. Counts reflect how often each provider publishes, not only reliability.`,
      svc.find((s) => s.id === 'xendit') ? `${b('For Fazz:')} Xendit's issues are mostly specific bank and channel connections (e.g. virtual accounts, PayLater partners) — often the same banks Fazz connects to, so they are an early warning for shared partner risk.` : null,
    ];
    return `<div class="page-head"><div><p class="eyebrow">Service status · public status pages</p><h1>Partner and infrastructure reliability</h1><p class="lede">Review open production incidents, maintenance notices and past disruptions across payment, stablecoin and infrastructure providers. Open a provider for its own updates and collection timestamp.</p></div></div>
    ${takeaways(tk)}
    <div class="grid g2" style="margin-bottom:16px">${card('Production incidents, last 90 days', hbars([...svc].sort((a, c) => (c.stats?.production90d || 0) - (a.stats?.production90d || 0)).map((s) => ({ label: esc(s.name), value: s.stats?.production90d || 0, display: (s.stats?.production90d ?? '—') + (s.stats?.capped ? '+' : ''), cls: prodActive(s).length ? 'bad' : '', href: '#/status/' + s.id }))) + '<p class="tiny muted" style="margin:6px 0 0">Red = open production issue now. “+” = feed capped at 50.</p>')}${card('Hours of production disruption, last 90 days', hbars([...svc].sort((a, c) => (c.stats?.productionHours90d || 0) - (a.stats?.productionHours90d || 0)).map((s) => ({ label: esc(s.name), value: s.stats?.productionHours90d || 0, display: Math.round(s.stats?.productionHours90d || 0) + ' h', href: '#/status/' + s.id }))) + '<p class="tiny muted" style="margin:6px 0 0">Sum of resolved production incident durations as published; long-running notices inflate this.</p>')}</div>
    <div class="grid g3">${svc.map((s) => { const pa = prodActive(s); const ta = (s.active || []).filter((x) => x.environment !== 'production'); const prodDeg = (s.degraded || []).filter((d) => d.environment === 'production'); return `<a class="card svc" href="#/status/${esc(s.id)}"><div class="row" style="justify-content:space-between"><h2>${esc(s.name)}</h2>${!providerObservationAvailable(s)?'<span class="pill amber">'+(s.status==='retained'?'Prior snapshot':'Status unavailable')+'</span>':pa.length ? indicatorPill(s.indicator === 'none' ? 'minor' : s.indicator) : notices(s).length ? '<span class="pill blue">Notice</span>' : ta.length || s.indicator === 'maintenance' ? '<span class="pill">Test systems only</span>' : indicatorPill('none')}</div><div class="tiny muted">${esc(s.role || '')}</div>
      <p class="small" style="margin:10px 0 6px">${pa.length ? `<b>What's wrong:</b> ${esc(firstSentence(pa[0].name, 90))}${pa[0].latestUpdate ? ` — “${esc(firstSentence(pa[0].latestUpdate, 140))}”` : ''}${pa.length > 1 ? ` <span class="muted">(+${pa.length - 1} more)</span>` : ''}` : notices(s).length ? `<span class="muted"><b>Notice:</b> ${esc(firstSentence(notices(s)[0].name, 110))}</span>` : ta.length ? `<span class="muted">Only test/sandbox affected: ${esc(firstSentence(ta[0].name, 90))}</span>` : '<span class="muted">Everything customer-facing is working.</span>'}</p>
      ${prodDeg.length ? `<p class="tiny muted" style="margin:0 0 6px">Affected: ${prodDeg.slice(0, 4).map((d) => esc((d.group ? d.group + ' · ' : '') + d.name)).join(', ')}${prodDeg.length > 4 ? '…' : ''}</p>` : ''}
      <p class="tiny" style="margin:0;color:var(--ink-2)">${esc(WHY[s.id] || '')}</p>
      <p class="tiny muted" style="margin:8px 0 0">${s.stats ? `${s.stats.production90d}${s.stats.capped ? '+' : ''} production incidents in 90 days` : ''} · checked ${esc(ago(s.retrievedAt || s.attemptedAt))}</p></a>`; }).join('')}</div>`;
  };

  function statusDetail(id) {
    const s = SVC().find((x) => x.id === id);
    if (!s) return '<div class="empty">Provider not found. <a href="#/status">Back</a></div>';
    const pa = prodActive(s), ta = (s.active || []).filter((x) => x.environment !== 'production');
    const inc = s.incidents || [];
    const prodInc = inc.filter((i) => i.environment === 'production');
    const comps = {}; prodInc.forEach((i) => (i.components || []).forEach((c) => { comps[c] = (comps[c] || 0) + 1; }));
    const topComps = Object.entries(comps).sort((a, c) => c[1] - a[1]).slice(0, 5);
    const tk = [
      pa.length ? `${b('Right now:')} ${pa.length} production issue${pa.length > 1 ? 's' : ''} — ${pa.map((a) => esc(a.name)).join('; ')}.` : `${b('Collected snapshot:')} no open production incident is listed${ta.length ? ` (${ta.length} test/sandbox issue${ta.length > 1 ? 's' : ''})` : ''}.`,
      `${b('Last 90 days:')} ${s.stats?.production90d ?? 'unavailable'}${s.stats?.capped ? '+' : ''} production incidents, ${s.stats?.productionMajorOrCritical90d ?? 'unavailable'} rated major or critical, ${s.stats?.productionHours90d ?? 'unavailable'} hours in total; plus ${s.stats?.nonProduction90d ?? 'unavailable'} test/sandbox incidents.`,
      topComps.length ? `${b('Most affected:')} ${list(topComps.map(([c, n]) => `${esc(c)} (${n})`), 4)}.` : null,
      WHY[s.id] ? `${b('Why we watch it:')} ${esc(WHY[s.id])}` : null,
    ];
    const months = Object.entries(s.monthlyProduction || {});
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/status">Service status</a> · ${esc(s.role || '')}</p><h1>${esc(s.name)}</h1></div><a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">Official status page ↗</a></div>
    ${takeaways(tk)}
    ${[...pa, ...ta].length ? section('Open now', 'In the provider\'s own words', [...pa, ...ta].map((a) => card(`${esc(a.name)} ${a.environment !== 'production' ? '<span class="pill">test/sandbox</span>' : `<span class="pill ${a.impact === 'major' || a.impact === 'critical' ? 'red' : 'amber'}">${esc(a.impact)}</span>`}`, `<div class="timeline">${[...(a.updates || [])].reverse().map((u) => `<div class="tl-item"><div class="when">${esc(fmtShort((u.at || '').slice(0, 10)))}<div class="tiny">${esc((u.at || '').slice(11, 16))} UTC</div></div><div class="node"></div><div class="what small"><b>${esc(u.status)}</b> — ${esc(u.body)}</div></div>`).join('')}</div>${(a.components || []).length ? `<p class="tiny muted">Components: ${a.components.map(esc).join(', ')}</p>` : ''}<p class="tiny"><a href="${esc(a.url)}" target="_blank" rel="noopener">Incident page ↗</a></p>`)).join('')) : ''}
    ${(s.maintenance || []).length ? section('Scheduled maintenance', '', `<ul class="plain small">${s.maintenance.map((m) => `<li><b>${esc(m.name)}</b> <span class="muted">${esc(fmtShort((m.scheduledFor || '').slice(0, 10)))} – ${esc(fmtShort((m.scheduledUntil || '').slice(0, 10)))} · ${esc(m.status)}</span></li>`).join('')}</ul>`) : ''}
    ${months.length ? section('Production incidents per month', '', card('', `<div class="bars">${months.map(([m, n]) => `<div class="brow" style="grid-template-columns:60px 1fr 40px"><span>${esc(m)}</span><div class="btrack"><i style="width:${(n / Math.max(...months.map((x) => x[1]))) * 100}%"></i></div><span class="num tiny">${n}</span></div>`).join('')}</div>`)) : ''}
    ${section('Incident history (90 days)', `${inc.length} incidents, newest first`, `<div class="card flush">${inc.map((i) => `<details class="inc"><summary><span class="tiny muted" style="width:70px">${esc(fmtShort((i.createdAt || '').slice(0, 10)))}</span><span class="small" style="flex:1">${esc(i.name)} ${i.environment !== 'production' ? '<span class="pill">test</span>' : ''}</span><span class="pill ${{ critical: 'red', major: 'red', minor: 'amber' }[i.impact] || ''}">${esc(i.impact || 'none')}</span><span class="tiny muted" style="width:70px;text-align:right">${i.durationHours != null && i.resolvedAt ? i.durationHours + ' h' : 'open'}</span></summary><div class="more-b">${(i.updates || []).map((u) => `<p class="small"><b>${esc(u.status)}</b> <span class="tiny muted">${esc((u.at || '').slice(0, 16).replace('T', ' '))} UTC</span><br>${esc(u.body)}</p>`).join('')}${(i.components || []).length ? `<p class="tiny muted">Components: ${i.components.map(esc).join(', ')}</p>` : ''}<a class="tiny" href="${esc(i.url)}" target="_blank" rel="noopener">Incident page ↗</a></div></details>`).join('')}</div>`)}`;
  }

  // =====================================================================
  const PATHS = [
    { id: 'size', title: 'How big can stablecoins get?', why: 'Market sizing and adoption — for the business case.', match: (r) => (r.topics || []).some((t) => ['Stablecoins', 'Crypto markets'].includes(t)) && !(r.topics || []).includes('Regulation & policy') },
    { id: 'reg', title: 'What do regulators and central banks think?', why: 'Policy direction and risks — for permissions and gates.', match: (r) => (r.topics || []).includes('Regulation & policy') && !(r.regions || []).includes('Indonesia') },
    { id: 'tok', title: 'Tokenised deposits, settlement and RWA', why: 'How banks will move money on-chain — for partner strategy.', match: (r) => (r.topics || []).some((t) => ['Tokenised deposits & cash', 'Tokenisation / RWA', 'Lending & DeFi'].includes(t)) },
    { id: 'agent', title: 'Agentic payments', why: 'How AI agents will pay — for the AI × payments roadmap.', match: (r) => (r.topics || []).includes('AI & agentic payments') },
    { id: 'sea', title: 'Indonesia and Southeast Asia', why: 'Local blueprints and market data — for Fazz\'s home markets.', match: (r) => (r.regions || []).some((x) => ['Indonesia', 'SEA', 'Singapore'].includes(x)) || (r.topics || []).includes('Southeast Asia') },
  ];
  const MUST = ['citi-stablecoins-2030', 'mckinsey-stable-door', 'bis-aer-2026-ch3', 'bi-bspi-2030', 'visa-artemis-agentic-payments-2026'];
  V.research = (q, id) => {
    const items = REPORTS();
    if (id) return researchDetail(id);
    const must = MUST.map((k) => items.find((r) => r.id === k)).filter(Boolean).slice(0, 3);
    const qs = (q.get('q') || '').toLowerCase();
    const found = qs ? items.filter((r) => [r.title, r.publisher, r.summary, (r.keyFindings || []).join(' ')].join(' ').toLowerCase().includes(qs)) : [];
    const used = new Set();
    const row = (r) => `<a class="rrow" href="#/research/${esc(r.id)}"><div><b>${esc(r.title)}</b><div class="tiny muted">${esc(r.publisher)} · ${esc(r.publishedAt || '')}${r.userProvided ? ' · <span style="color:var(--accent-ink)">shared by you</span>' : ''}</div></div><p class="small">${esc(firstSentence(r.keyFindings?.[0] || r.summary, 190))}</p></a>`;
    const tk = [
      `${b(items.length + ' reports')} from central banks, regulators, banks and consultancies, each with a live PDF link and a summary written from the report itself.`,
      must[0] ? `${b('If you read one:')} <a href="#/research/${esc(must[0].id)}">${esc(must[0].title)}</a> — ${esc(firstSentence(must[0].keyFindings?.[0], 160))}` : null,
      `Below, reports are grouped by the question they answer; each line shows the report's single most important finding.`,
    ];
    return `<div class="page-head"><div><p class="eyebrow">Research library</p><h1>Research and decision evidence</h1><p class="lede">Start with the three essentials, then pick the question you need answered.</p></div></div>
    ${takeaways(tk)}
    ${section('Start here: 3 essentials', '', `<div class="grid g3">${must.map((r) => { used.add(r.id); return `<a class="card must" href="#/research/${esc(r.id)}"><p class="eyebrow">${esc(r.publisher)} · ${esc(r.publishedAt || '')}</p><h3>${esc(r.title)}</h3><p class="small">${esc(firstSentence(r.keyFindings?.[0] || r.summary, 200))}</p><p class="tiny" style="color:var(--accent-ink);margin:0">${esc(firstSentence(r.whyItMatters || '', 140))}</p></a>`; }).join('')}</div>`)}
    <div class="filters card" style="margin:6px 0 16px"><input type="search" placeholder="Search all reports (e.g. Indonesia, yield, USDC, tokenised deposits)" value="${esc(q.get('q') || '')}" data-qk="q" style="flex:1"></div>
    ${qs ? section(`Search results (${found.length})`, '', `<div class="card flush">${found.map(row).join('') || '<div class="empty">No reports match.</div>'}</div>`) : PATHS.map((p) => { const rs = items.filter((r) => p.match(r) && !used.has(r.id)).sort((a, c) => (c.publishedAt || '').localeCompare(a.publishedAt || '')); rs.forEach((r) => used.add(r.id)); return rs.length ? section(esc(p.title), esc(p.why) + ` · ${rs.length} reports`, `<div class="card flush">${rs.slice(0, 5).map(row).join('')}${rs.length > 5 ? details(`${rs.length - 5} more`, rs.slice(5).map(row).join('')) : ''}</div>`) : ''; }).join('')}`;
  };
  function researchDetail(id) {
    const r = REPORTS().find((x) => x.id === id);
    if (!r) return '<div class="empty">Report not found. <a href="#/research">Back</a></div>';
    const prompt = `Summarise and critique this report for a payments/stablecoin PMO: "${r.title}" by ${r.publisher} (${r.publishedAt}). PDF: ${r.pdfUrl || r.landingUrl}. Focus on implications for Indonesia and Singapore, stablecoin rails, tokenised deposits and agentic payments. Quote the report's own figures and say where you are unsure.`;
    return `<div class="page-head"><div><p class="eyebrow"><a href="#/research">Research library</a> · ${esc(r.publisher)} · ${esc(r.publishedAt || '')}</p><h1>${esc(r.title)}</h1></div><div class="row">${r.pdfUrl ? `<a class="btn primary" href="${esc(r.pdfUrl)}" target="_blank" rel="noopener">Open PDF ↗</a>` : ''}${r.landingUrl ? `<a class="btn" href="${esc(r.landingUrl)}" target="_blank" rel="noopener">Publisher page ↗</a>` : ''}<a class="btn" href="${esc(askAI(prompt))}" target="_blank" rel="noopener">Ask AI ↗</a></div></div>
    ${takeaways([esc(r.summary), r.whyItMatters ? `${b('Why it matters for us:')} ${esc(r.whyItMatters)}` : null], 'In short')}
    ${card('Key findings', `<ol>${(r.keyFindings || []).map((k) => `<li class="small" style="margin:8px 0">${esc(k)}</li>`).join('')}</ol>`)}
    <p class="tiny muted" style="margin-top:12px">Link ${esc(r.linkStatus || 'unverified')}, checked ${esc(ago(r.linkCheckedAt))}${r.pages ? ' · ' + r.pages + ' pages' : ''}${r.userProvided ? ' · shared by you' : ''}. ${esc(S.research?.method || '')}</p>
    ${C.teamApi?.notesFor ? C.teamApi.notesFor('research:' + r.id) : ''}`;
  }

  return { relatedNews, appNews, regById, hbars, scatter, columns, takeaways, section, details, chip, b, list, firstSentence, GCLS, GSHORT, GORDER, voiceOf, topTerms, APPS, SVC, REGS, pct, compact, prodActive, negCls, regPlain };
}
