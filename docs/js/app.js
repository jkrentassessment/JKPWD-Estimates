/* JKPWD Estimates — user interface */
'use strict';
const E = window.Engine, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, d = 2) => (+x || 0).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (x, d = 2) => x === null || x === undefined || x === '' ? '' : (+(+x).toFixed(d + 1)).toFixed(d);
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

function box(message, { ok = 'OK', cancel, input } = {}) {
  return new Promise(done => {
    const d = document.createElement('dialog'); d.className = 'pop';
    d.innerHTML = `<form method="dialog" class="in"><p></p>${input !== undefined ? '<input aria-label="Value">' : ''}<div class="row pg"><span class="sp"></span>${cancel ? `<button value="no">${cancel}</button>` : ''}<button class="pri" value="yes">${ok}</button></div></form>`;
    d.querySelector('p').textContent = message; const i = d.querySelector('input'); if (i) i.value = input;
    if (i) i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); d.close('yes'); } };
    d.onclose = () => { const yes = d.returnValue === 'yes'; d.remove(); done(input !== undefined ? (yes ? i.value.trim() : null) : yes); };
    document.body.appendChild(d); d.showModal(); (i || d.querySelector('.pri')).focus();
  });
}
const tell = m => box(m);
const ask = (m, ok = 'Continue') => box(m, { ok, cancel: 'Cancel' });

let DB, RAW, AN = null, model = load('jkest.current', null), tab = 'de', formState = {};
const own = { mr: load('jkest.mr', {}), ns: load('jkest.ns', {}) };

const ICON = {
  house: 'M4 22V11l10-8 10 8v11zM11 22v-7h6v7', frame: 'M5 24V4h18v20M5 11h18M5 18h18M14 4v20', wall: 'M4 24h20M7 24l3-20h6l5 20M9 17h10M10 11h8',
  drain: 'M3 7h5v15h12V7h5M8 14c3-2 4 2 6 0s3 2 6 0', fence: 'M3 23h22M5 23V6M14 23V6M23 23V6M5 10h18M5 17h18', culvert: 'M2 8h24M5 8v16M23 8v16M9 24v-7a5 5 0 0 1 10 0v7',
  pipe: 'M2 7h24M14 24a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM14 21a4 4 0 1 0 0-8', lane: 'M8 3L3 25M20 3l5 22M14 4v4M14 12v4M14 20v4', road: 'M3 25L11 3h6l8 22M14 7v3M14 14v3M14 21v3',
  septic: 'M3 9h22v15H3zM8 9V4h4v5M3 15c4-3 7 3 11 0s7 3 11 0', tank: 'M5 6h18v18H5zM5 12h18M9 3h10', roof: 'M2 17L14 5l12 12M7 15v9M21 15v9M10 13l8 0M14 5v19', plus: 'M14 5v18M5 14h18',
  brush: 'M5 5h16v6H5zM21 8h3v7H13v4M11 19h4v6h-4z', tiles: 'M4 4h9v9H4zM15 4h9v9h-9zM4 15h9v9H4zM15 15h9v9h-9z', ceiling: 'M3 6h22M7 6v5M14 6v5M21 6v5M3 11h22M5 23h18', drop: 'M14 4s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z', hammer: 'M5 9l6-5 6 6-5 5zM13 13l10 11', shed: 'M2 12l12-7 12 7M5 11v13M23 11v13M14 6v4', mesh: 'M4 6v18M24 6v18M4 9l20 12M24 9L4 21M4 9h20', stairs: 'M3 24h5v-5h5v-5h5V9h5V4h2', sign: 'M14 4l10 16H4zM14 20v5M14 10v4'
};
const svg = n => `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n]}"/></svg>`;

async function boot() {
  const j = n => fetch('data/' + n + '.json').then(r => { if (!r.ok) throw new Error(n); return r.json(); });
  try {
    const [sor, basic, market, carriage, ra] = await Promise.all(['sor', 'basic', 'market', 'carriage', 'namc_ra'].map(j));
    RAW = { sor, basic, market, carriage, ra }; DB = E.index(RAW);
  } catch (e) {
    $('#app').innerHTML = '<div class="wrap"><main><div class="err">The rate database could not be loaded. Open this site through its web address (GitHub Pages or a local server), not by double-clicking index.html.</div></main></div>'; return;
  }
  Object.assign(DB.market, own.mr);
  try { DB.an = (await analyses()).a; } catch (e) { console.warn(e); }
  addEventListener('hashchange', route); route();
}
let EXTRA = null, extraMeta = {};
const loadExtra = async () => { if (!EXTRA) EXTRA = await fetch('data/extra.json').then(r => { if (!r.ok) throw new Error('extra'); return r.json(); }); return EXTRA; };
/* master database rows: [code, description, unit, rate]; the code is made unique so that Add picks the right row */
const extraList = () => { const seen = {}; extraMeta = {}; return (EXTRA || []).map((x, i) => { let code = x[6] || 'MD' + (i + 1); if (seen[code]) code += '/' + (++seen[code]); else seen[code] = 1; extraMeta[code] = { desc: x[0], n: x[2], lo: x[4], hi: x[5], sor: x[6] }; return [code, x[0] + (x[2] > 1 ? '  [median of ' + x[2] + ' entries; usual range ' + money(x[4]) + ' to ' + money(x[5]) + ']' : ''), x[1], x[3]]; }); };
async function analyses() { if (!AN) AN = await fetch('data/analysis.json').then(r => r.json()); return AN; }

function route() {
  const [page, arg] = location.hash.slice(1).split('-');
  const p = page || 'home';
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.n === (p === 'new' ? 'home' : p)));
  ({ home, ai: aiPage, new: () => arg === 'ai' ? aiPage() : form(arg), est: estimate, db: database, help }[p] || home)();
  scrollTo(0, 0);
}
const page = (inner, pre = '') => $('#app').innerHTML = pre + '<div class="wrap"><main>' + inner + '</main></div>';
const keep = () => { if (model && !save('jkest.current', model) && !keep.told) { keep.told = true; tell('This browser could not store the estimate. Use "Backup file" to keep a copy.'); } };

/* ================= home ================= */
function home() {
  const saved = load('jkest.saved', []);
  page(`<h2>Quick calculators</h2><p>Where you only want to type the sizes. No AI and no key needed.</p><div class="grid">${E.STRUCTURES.filter(s => !s.hidden).map(s => `<a class="tile" href="#new-${s.id}">${svg(s.icon)}<h3>${esc(s.name)}</h3><p>${esc(s.blurb)}</p></a>`).join('')}</div>
  <div class="card"><h2>Saved estimates</h2>${saved.length ? `<div class="tw"><table><tr><th>Name of work</th><th>Type</th><th>Saved on</th><th>Amount (Rs.)</th><th></th></tr>${saved.map((s, i) => `<tr><td>${esc(s.model.title)}</td><td>${esc(E.byId(s.model.id)?.name)}</td><td>${esc(s.at)}</td><td class="n">${money(s.total, 0)}</td><td class="c"><button class="sm" data-open="${i}">Open</button> <button class="sm x" data-del="${i}">Delete</button></td></tr>`).join('')}</table></div>` : '<p>Nothing saved yet. Estimates you save stay in this browser.</p>'}
  <p class="row"><label class="btn" style="flex-direction:row;color:var(--g)">Open a backup file<input type="file" id="imp" accept=".json" class="hide"></label></p></div>`,
    `<div class="hero"><div class="wrap"><h1>Frame <em>any estimate</em></h1><p>Describe the work in your own words. The engine lists the items, takes out the quantities and picks the rates while you watch, from JKSOR 2022 and Binder rate analysis.</p>
    <form id="go" class="gobox"><textarea id="gt" rows="3" aria-label="Describe the work" placeholder="e.g. 40 m breast wall, 2.5 m high, with a side drain along its toe, at Pahalgam">${esc(draft.text)}</textarea><button class="pri">Frame this estimate</button></form></div></div>`);
  $('#go').onsubmit = ev => { ev.preventDefault(); draft.text = $('#gt').value; location.hash = 'ai'; };
  $$('[data-open]').forEach(b => b.onclick = () => { model = structuredClone(saved[+b.dataset.open].model); keep(); tab = 'de'; location.hash = 'est'; });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (await ask('Delete this saved estimate?', 'Delete')) { saved.splice(+b.dataset.del, 1); save('jkest.saved', saved); home(); } });
  $('#imp').onchange = async ev => {
    try { const m = JSON.parse(await ev.target.files[0].text()); if (!m.sections || !m.set || !E.byId(m.id)) throw 0; model = m; keep(); tab = 'de'; location.hash = 'est'; }
    catch (e) { tell('That file is not a JKPWD ESTIMATES backup.'); }
  };
}

/* ================= input form ================= */
function form(id) {
  const s = E.byId(id); if (!s) return home();
  if (!formState[id]) formState[id] = model && model.id === id ? { p: Object.assign(E.defaults(s), model.params), title: model.title, office: model.office } : { p: E.defaults(s), title: '', office: '' };
  const st = formState[id], p = st.p;
  const field = f => {
    const v = p[f.k];
    if (f.type === 'check') return `<label class="chk" data-f="${f.k}"><input type="checkbox" name="${f.k}" ${v === true || v === 'true' ? 'checked' : ''}> ${esc(f.label)}</label>`;
    if (f.type === 'sel') return `<label data-f="${f.k}">${esc(f.label)}<select name="${f.k}">${f.opts.map(o => `<option value="${esc(o[0])}" ${String(v) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    return `<label data-f="${f.k}">${esc(f.label)}${f.type === 'len' ? ' (m)' : f.type === 'list' ? ' (m)' : ''}<input name="${f.k}" value="${esc(v)}" ${f.type === 'num' ? 'inputmode="decimal"' : ''}>${f.help ? `<small>${esc(f.help)}</small>` : ''}</label>`;
  };
  page(`<p><a href="#home">← All structures</a></p><h2>${esc(s.name)}</h2><p class="note">Sizes are in metres. You can also type feet and inches (12'6") or millimetres (230mm). Default values are only a starting point; change them to match your drawing and site.</p>
  <form id="frm" novalidate>
  <div class="card"><h3>Name of work</h3><div class="fields"><label>Name of work<input name="_title" value="${esc(st.title)}" placeholder="e.g. Construction of ${esc(s.name.toLowerCase())} at …"></label><label>Division / office<input name="_office" value="${esc(st.office)}" placeholder="e.g. PW(R&B) Division …"></label></div></div>
  ${s.groups.map(g => g.adv ? `<details class="card"><summary><b>${esc(g.title)}</b> (optional)</summary><div class="fields pg">${g.fields.map(field).join('')}</div></details>` : `<div class="card"><h3>${esc(g.title)}</h3><div class="fields">${g.fields.map(field).join('')}</div></div>`).join('')}
  <div id="msg"></div><p class="row"><button class="pri" type="submit">Generate estimate from these sizes</button><button type="button" id="rdy">Ready items - I will enter the measurements</button><button type="button" id="rst">Reset values</button></p></form>`);
  const f = $('#frm');
  const read = () => {
    s.groups.forEach(g => g.fields.forEach(x => { const el = f.elements[x.k]; if (el) p[x.k] = x.type === 'check' ? el.checked : el.value; }));
    st.title = f.elements._title.value; st.office = f.elements._office.value;
  };
  const vis = () => s.groups.forEach(g => g.fields.forEach(x => { if (x.show) $(`[data-f="${x.k}"]`, f).classList.toggle('hide', !x.show(p)); }));
  f.oninput = f.onchange = () => { read(); vis(); }; vis();
  $('#rst').onclick = () => { delete formState[id]; if (model && model.id === id) formState[id] = { p: E.defaults(s), title: model.title, office: model.office }; form(id); };
  const make = async blank => {
    read();
    if (!blank) { const bad = E.validate(s, p); if (bad.length) { $('#msg').innerHTML = `<div class="err">Please check: ${bad.map(esc).join(', ')}.</div>`; return; } }
    if (model && model.edited && !await ask('The current estimate has changes you made by hand. Generating again replaces it (saved copies are kept). Continue?')) return;
    const set = model ? structuredClone(model.set) : E.settings();
    if (model && model.id !== id) Object.assign(set, { elec: 0, phe: 0, lumps: [] });
    const q = structuredClone(p); if (blank) { const d = E.defaults(s); E.validate(s, q).length && s.groups.forEach(g => g.fields.forEach(x => { if (!E.validate({ groups: [{ fields: [x] }] }, q).length) return; q[x.k] = d[x.k]; })); }
    let m; try { m = blank ? E.generateBlank(id, q, DB, set) : E.generate(id, q, DB, set); } catch (e) { console.error(e); $('#msg').innerHTML = '<div class="err">These sizes could not be worked out. Please check the values.</div>'; return; }
    m.title = st.title.trim() || s.name + ' estimate'; m.office = st.office.trim(); model = m; keep(); tab = 'de'; location.hash = 'est';
  };
  f.onsubmit = ev => { ev.preventDefault(); make(false); };
  $('#rdy').onclick = () => make(true);
}

/* ================= estimate ================= */
function estimate() {
  if (!model) return page('<div class="card"><h2>No estimate yet</h2><p><a href="#home">Choose a structure</a> to start.</p></div>');
  if (!model.ns) model.ns = {}; if (!model.mr) model.mr = {};
  model.set.basis = E.basis(); if (!['de', 'ra', 'set'].includes(tab)) tab = 'de';
  const c = E.compute(model, DB), s = E.byId(model.id);
  const warn = [];
  const neg = c.sections.flatMap(x => x.items).filter(x => x.qty < 0 || (x.norate && x.qty));
  if (neg.length) warn.push('Check item ' + neg.map(x => x.sno).join(', ') + ': negative quantity or no rate.');
  if (c.missing.length) warn.push('Not found in the database: ' + c.missing.join(', '));
  page(`<div class="row noprint"><h2 class="sp">${esc(model.title)}</h2>
   <a class="btn" href="#new-${model.id}">${model.id === 'ai' ? 'Change description' : 'Edit sizes'}</a><button id="sv">Save</button><button id="bk">Backup file</button><button id="pr">Print / PDF</button><button class="pri" id="xl">Download Excel</button></div>
   <p class="noprint ref">${esc(s.name)}${model.office ? ' · ' + esc(model.office) : ''}</p>
   <div class="total"><div><span>Grand total</span><b>Rs. ${money(c.grand, 0)}</b></div><div><span>In lacs</span><b>${money(c.grand / 1e5)}</b></div>
   ${model.area ? `<div class="f"><span>Per sqm of plinth area</span><b>Rs. ${money(c.grand / model.area, 0)}</b></div>` : ''}${model.per && model.per[1] ? `<div class="f"><span>Cost ${esc(model.per[0])}</span><b>Rs. ${money(c.grand / model.per[1], 0)}</b></div>` : ''}
   ${model.facts.map(x => `<div class="f"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('')}</div>
   ${warn.map(w => `<div class="err">${esc(w)}</div>`).join('')}
   ${(model.notes || []).length || (model.assumptions || []).length ? `<details class="card noprint" ${(model.notes || []).length ? 'open' : ''}><summary><b>Check before use</b> · ${(model.notes || []).length} points to verify, ${(model.assumptions || []).length} assumptions made</summary>${(model.notes || []).length ? `<ul>${model.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}${(model.assumptions || []).length ? `<p><b>Assumptions</b></p><ul>${model.assumptions.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</details>` : ''}
   <div class="tabs noprint">${[['de', 'Detailed estimate'], ['ra', 'Rate analysis (non-SOR)'], ['set', 'Settings: factors, carriage, extras']].map(t => `<button data-t="${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
   <div id="body"></div>`);
  $$('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; estimate(); });
  const bd = $('#body'); bd.onclick = bd.onchange = null;
  ({ de: vDE, ra: vRA, set: vSet }[tab])(c);
  $('#sv').onclick = async () => { const l = load('jkest.saved', []); const i = l.findIndex(x => x.model.title === model.title && x.model.id === model.id); const rec = { at: new Date().toLocaleDateString('en-GB'), total: c.grand, model }; if (i >= 0) { if (!await ask('Replace the saved estimate with the same name?', 'Replace')) return; l[i] = rec; } else l.unshift(rec); tell(save('jkest.saved', l) ? 'Saved in this browser.' : 'Storage is full. Use "Backup file" instead.'); };
  $('#bk').onclick = () => download(new Blob([JSON.stringify(model)], { type: 'application/json' }), fname() + ' backup.json');
  $('#pr').onclick = () => { const b = $('#body'); const old = tab; b.className = 'printall'; b.innerHTML = '<section></section><section></section>'; const [x, y] = $$('section', b); x.innerHTML = printDE(c); const ra = raHTML(c); if (ra) y.innerHTML = ra; else y.remove(); addEventListener('afterprint', () => { tab = old; estimate(); }, { once: true }); print(); };
  $('#xl').onclick = async ev => { const b = ev.target; b.disabled = true; b.textContent = 'Preparing…'; try { await window.exportExcel(model, DB, fname()); } catch (e) { console.error(e); tell('The Excel file could not be made: ' + e.message); } b.disabled = false; b.textContent = 'Download Excel'; };
}
const fname = () => (model.title.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Estimate');
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
window.download = download;
const SIGN = '<div class="sign"><span>Junior Engineer</span><span>Assistant Executive Engineer</span><span>Executive Engineer</span></div>';
const head = t => `<h2>${t}</h2><p class="sub">${esc(model.title)}${model.office ? '<br>' + esc(model.office) : ''}</p>`;
const letter = i => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');
const totalsHTML = c => `<div class="tw"><table><tr><th>Total of detailed estimate</th><th>Amount (Rs.)</th></tr>${c.abstract.map((a, i) => `<tr><td>${i ? esc(a[0]) : 'Total of items above'}</td><td class="n">${money(a[1])}</td></tr>`).join('')}${c.abstract.length > 1 ? `<tr class="t"><td>Sub total</td><td class="n">${money(c.sub)}</td></tr>` : ''}<tr><td>Add contingencies @ ${esc(model.set.cont)}%</td><td class="n">${money(c.cont)}</td></tr><tr class="t"><td>GRAND TOTAL (Rs. ${money(c.grand / 1e5)} lacs)</td><td class="n">${money(c.grand)}</td></tr></table></div>`;
const mRow = r => `<td class="n">${r.f ?? ''}</td><td class="n">${r.n ?? ''}</td><td class="n">${r.L == null ? '' : num(r.L, 3)}</td><td class="n">${r.W == null ? '' : num(r.W, 3)}</td><td class="n">${r.T == null ? '' : num(r.T, 3)}</td><td class="n">${num(E.rowQty(r))}</td>`;
const printDE = c => `<div class="card doc">${head('DETAILED ESTIMATE')}<table><tr><th>S.No</th><th>Description</th><th>Unit</th><th>Fact</th><th>No</th><th>Length</th><th>Width</th><th>Thickness</th><th>Qty</th><th>Rate</th><th>Factor</th><th>Amount</th><th>SOR Ref.</th></tr>
 ${c.sections.filter(s => s.items.length).map((s, i) => `<tr class="h"><td colspan="13">${letter(i)}. ${esc(s.name)}</td></tr>` + s.items.map(x => `<tr><td class="c">${x.sno}</td><td colspan="11"><b>${esc(x.desc)}</b></td><td>${esc(x.ref)}</td></tr>` + x.rows.map(r => `<tr><td></td><td>${esc(r.d)}</td><td>${esc(x.unit)}</td>${mRow(r)}<td></td><td></td><td></td><td></td></tr>`).join('') + `<tr class="t"><td></td><td>Total</td><td>${esc(x.unit)}</td><td colspan="5"></td><td class="n">${num(x.qty)}</td><td class="n">${money(x.rate)}</td><td class="n">${num(x.factor, 4)}</td><td class="n">${money(x.amount)}</td><td></td></tr>`).join('')).join('')}
 </table>${totalsHTML(c)}${SIGN}</div>`;
function vDE(c) {
  const cell = (k, v, cls = 'num') => `<td class="${cls}"><input data-k="${k}" value="${esc(v ?? '')}" ${k === 'd' ? 'class="d"' : 'inputmode="decimal"'} aria-label="${k}"></td>`;
  $('#body').innerHTML = (model.blank ? `<p class="note"><b>Ready items.</b> The usual items for this work are listed below with empty measurement lines. Type No, Length, Width and Thickness in the yellow cells; remove items you do not need, and add lines or items if required.</p>` : '') + `<p class="note">Yellow cells can be changed. Quantity = Fact × No × Length × Width × Thickness (blank cells are ignored; Fact −1 deducts). Carriage items are worked out automatically from the materials in each item.</p>` +
    c.sections.map((s, si) => `<div class="row"><h3 class="sec sp">${letter(si)}. ${esc(s.name)}</h3>${s.auto ? '' : `<button class="sm" data-add="${si}">+ Add item</button>`}</div>` + s.items.map((x, ii) => `<div class="item" data-s="${si}" data-i="${ii}"><header><b class="no">${x.sno}</b><div class="sp"><b>${esc(x.short)}</b> <span class="ref">${esc(x.ref)}</span><p class="ds cl" title="Show full description">${esc(x.desc)}</p></div>${s.auto ? '' : `${x.t === 'N' || x.t === 'M' ? '<button class="sm" data-an>Analysis</button>' : ''}<button class="sm x" data-rm>Remove</button>`}</header>
     <div class="tw"><table class="m"><tr><th>Measurement</th><th>Fact</th><th>No</th><th>Length</th><th>Width</th><th>Thickness</th><th>Qty</th>${s.auto ? '' : '<th></th>'}</tr>
     ${x.rows.map((r, ri) => s.auto ? `<tr><td class="p">${esc(r.d)}</td>${mRow(r)}</tr>` : `<tr data-r="${ri}">${cell('d', r.d, '')}${cell('f', r.f)}${cell('n', r.n)}${cell('L', r.L)}${cell('W', r.W)}${cell('T', r.T)}<td class="n p q">${num(E.rowQty(r))}</td><td class="c p"><button class="sm x" data-rr aria-label="Remove line">×</button></td></tr>`).join('')}</table></div>
     <div class="foot">${s.auto ? '' : '<button class="sm" data-ar>+ Line</button>'}<span>Total <b>${num(x.qty)}</b> ${esc(x.unit)}</span><span>Rate ${s.auto ? '<b>' + money(x.rate) + '</b>' : `<input data-rate value="${x.overridden ? esc(x.src.ov) : ''}" placeholder="${money(x.rate)}" inputmode="decimal" aria-label="Rate">`}</span><span>× ${num(x.factor, 4)}</span><span class="sp"></span><span>Amount <b>Rs. ${money(x.amount)}</b></span></div></div>`).join('')).join('') +
    `<p class="row"><button id="addsec">+ Add section</button></p>` + totalsHTML(c);
  const redo = () => { model.edited = true; keep(); const y = scrollY; estimate(); scrollTo(0, y); };
  const ref = el => { const it = el.closest('.item'); return [model.sections[+it.dataset.s], +it.dataset.i]; };
  const b = $('#body');
  b.onclick = ev => {
    const t = ev.target;
    if (t.classList.contains('ds')) return t.classList.toggle('cl');
    if (t.dataset.add !== undefined) return picker(it => { model.sections[+t.dataset.add].items.push(it); redo(); });
    if (t.id === 'addsec') { box('Section heading', { ok: 'Add', cancel: 'Cancel', input: 'ADDITIONAL ITEMS' }).then(n => { if (n) { model.sections.push({ name: n.toUpperCase(), items: [] }); redo(); } }); return; }
    if (!t.closest('.item')) return;
    const [sec, i] = ref(t), it = sec && sec.items[i];
    if (t.hasAttribute('data-rm')) { ask('Remove this item?', 'Remove').then(y => { if (y) { sec.items.splice(i, 1); redo(); } }); }
    else if (t.hasAttribute('data-ar')) { it.rows.push(E.R('', 1, null, null, null)); redo(); }
    else if (t.hasAttribute('data-rr')) { it.rows.splice(+t.closest('tr').dataset.r, 1); redo(); }
    else if (t.hasAttribute('data-an')) showAnalysis(it.t, it.code);
  };
  b.onchange = ev => {
    const t = ev.target; if (!t.closest('.item')) return;
    const [sec, i] = ref(t), it = sec.items[i], v = t.value.trim();
    if (t.hasAttribute('data-rate')) { if (v && !(+v >= 0)) return tell('Type the rate as a number.'); it.ov = v === '' ? null : +v; }
    else {
      const r = it.rows[+t.closest('tr').dataset.r], k = t.dataset.k;
      if (k === 'd') r.d = v;
      else if (v === '') r[k] = null;
      else { let x = Number(v); if (!isFinite(x) && 'LWT'.includes(k)) x = +E.len(v).toFixed(4); if (!isFinite(x)) { tell('That is not a number.'); t.value = r[k] ?? ''; return; } r[k] = x; }
    }
    redo();
  };
}

const anTable = a => `<div class="tw"><table><tr><th>Code</th><th>Description</th><th>Unit</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${a.rows.map(r => `<tr><td>${esc(r.code)}</td><td>${esc(r.desc)}</td><td>${esc(r.unit)}</td><td class="n">${r.qty}</td><td class="n">${money(r.rate)}</td><td class="n">${money(r.amount)}</td></tr>`).join('')}
 ${[['Total (W)', a.W], ['Add 1% water charges on W', a.water], ['Total (X)', a.X], ['Add GST on X (factor 0.1405)', a.gst], ['Total (Y)', a.Y], ['Add 15% CPOH on Y', a.cpoh], ['Total (Z)', a.Z], ['Add cess @ 1% on Z', a.cess], ['Cost of ' + a.per + ' unit(s)', a.total]].map(x => `<tr class="t"><td></td><td colspan="4">${x[0]}</td><td class="n">${money(x[1])}</td></tr>`).join('')}
 <tr class="t"><td></td><td colspan="4">Rate per unit - Say</td><td class="n">${money(a.rate)}</td></tr></table></div>`;
/* only non-SOR items are analysed here; scheduled items carry their JKSOR rate */
function raHTML(c) {
  const items = c.sections.flatMap(s => s.items), uniq = t => [...new Set(items.filter(x => x.t === t).map(x => x.code))];
  const own = items.filter(x => x.t === 'C');
  const out = uniq('N').map(k => { const d = model.ns[k] || E.NS[k]; return `<div class="card"><h3>${esc(k)}: ${esc(d.d)}</h3><p class="ref">Analysed on Binder basic rates · unit ${esc(d.u)}</p>${anTable(E.analyse(d, dbFor()))}</div>`; }).join('') +
    uniq('M').map(k => marketCard(model.mr[k] || DB.market[k])).join('') +
    (own.length ? `<div class="card"><h3>Non-SOR items still without an analysis</h3><ul>${own.map(x => `<li>${esc(x.sno)}. ${esc(x.desc)} (${esc(x.unit)}): ${x.rate ? 'rate entered Rs. ' + money(x.rate) : 'rate not entered'}</li>`).join('')}</ul><p>Add a market rate or your own analysis in the Rate database, then add that item to the estimate.</p></div>` : '');
  return out;
}
function vRA(c) { $('#body').innerHTML = raHTML(c) || '<div class="card"><p>This estimate has no non-SOR items. All items carry JKSOR 2022 rates.</p></div>'; }

function liveHTML(code, set) {
  const l = E.sorLive(code, DB, set), s = DB.sor[code];
  if (!l) return '<p>The analysis of this item could not be read reliably from the Binder, so the published rate is used.</p>';
  const rows = l.rows.map(r => r.head !== undefined ? `<tr class="h"><td></td><td colspan="5">${esc(r.head)}</td></tr>` : `<tr><td>${r.sub ? `<button class="sm" data-sub="${esc(r.sub)}">${esc(r.sub)}</button>` : esc(r.code)}</td><td>${esc(r.desc)}</td><td>${esc(r.unit)}</td><td class="n">${r.qty}</td><td class="n">${money(r.rate)}${r.changed ? ' *' : ''}</td><td class="n">${money(r.amount)}</td></tr>`).join('');
  let foot;
  if (l.full) {
    const water = l.W * .01, X = l.W + water, g = X * .1405, Y = X + g, cp = Y * .15, Z = Y + cp, cs = Z * .01;
    foot = [['Total (W)', l.W], ['Add 1% water charges on W', water], ['Total (X)', X], ['Add GST on X (factor 0.1405)', g], ['Total (Y)', Y], ['Add 15% CPOH on Y', cp], ['Total (Z)', Z], ['Add cess @ 1% on Z', cs], ['Cost of ' + l.per + ' unit(s)', Z + cs]];
  } else foot = [['Total of lines', l.W], [l.kind === 'cost' ? 'No additions (cost item, e.g. mortar)' : 'Additions as in the Binder (water, GST, CPOH, cess on the applicable lines), overall factor ' + l.mark.toFixed(4), l.W * (l.mark - 1)], ['Cost of ' + l.per + ' unit(s)', l.W * l.mark]];
  const short = !l.full && l.kind !== 'cost' && l.mark > 1.36;
  return `<div class="tw"><table><tr><th>Code</th><th>Description</th><th>Unit</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${rows}${foot.map(x => `<tr class="t"><td></td><td colspan="4">${x[0]}</td><td class="n">${money(x[1])}</td></tr>`).join('')}<tr class="t"><td></td><td colspan="4">Rate per ${esc(s ? s[2] : '')}${l.changed ? ' at changed basic rates' : ''}</td><td class="n">${money(l.rate)}</td></tr></table></div>
  ${short ? '<p class="note">Some lines of this analysis may not have been read. Check the printed page.</p>' : ''}<p class="ref">JKSOR 2022 published: Rs. ${money(l.pub)} · Binder PDF page ${l.v.p}${l.changed ? ' · * changed from the Binder figure' : ''}</p>`;
}
document.addEventListener('click', ev => { const k = ev.target.dataset && ev.target.dataset.sub; if (k) showAnalysis('S', k); });

const dbFor = () => Object.assign({}, model ? E.priced(DB, model.set) : DB, { market: Object.assign({}, DB.market, model ? model.mr : {}) });
const marketCard = m => `<div class="card"><h3>${esc(m.c)}: ${esc(m.d)}</h3><p class="ref">Market rate · ${esc(m.src || '')}</p><div class="tw"><table><tr><th>Source / supplier</th><th>Specification quoted</th><th>Price basis</th><th>Quoted (Rs.)</th><th>Weight</th><th>Amount incl. GST</th></tr>${m.q.map(q => `<tr><td>${esc(q[0])}</td><td>${esc(q[1])}</td><td>${esc(q[2])}</td><td class="n">${money(q[3])}</td><td class="n">${num(q[4], 4)}</td><td class="n">${money(q[5])}</td></tr>`).join('')}${m.s.map(s => `<tr><td colspan="5">${esc(s[0])}</td><td class="n">${money(s[1])}</td></tr>`).join('')}<tr class="t"><td colspan="5">Rate per ${esc(m.u)} - Say</td><td class="n">${money(m.r)}</td></tr></table></div>${(m.links || []).filter(u => /^https?:\/\//i.test(u)).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">Source ${i + 1}: ${esc(u.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 60))}</a><br>`).join('')}</div>`;

function vSet() {
  const s = model.set, inp = (k, l, v, h) => `<label>${l}<input data-k="${k}" value="${esc(v)}" inputmode="decimal">${h ? `<small>${h}</small>` : ''}</label>`;
  $('#body').innerHTML = `<div class="card"><h3>Factors and percentages</h3><div class="fields">${inp('factorS', 'Factor on JKSOR rates', s.factorS, 'For example 1.0345. Use the factor applicable to your station.')}${inp('factorN', 'Factor on Non-SOR and market rates', s.factorN)}${inp('cont', 'Contingencies %', s.cont)}${inp('elec', 'Electrical works, % of civil works', s.elec, '0 = leave out')}${inp('phe', 'Sanitary & water supply, % of civil works', s.phe, '0 = leave out')}</div></div>
  <div class="card"><h3>Carriage leads (km)</h3><div class="fields">${E.LEADS.map(l => inp('lead.' + l[0], l[1], s.leads[l[0]], '0 = no carriage · JKSOR ' + l[2])).join('')}</div><p class="note">Set the leads from your approved quarry and source distances.</p></div>
  <div class="card"><h3>Lump sum provisions</h3>${s.lumps.map((l, i) => `<div class="row pg"><input style="max-width:520px" data-ln="${i}" value="${esc(l.name)}" placeholder="Description"><input style="max-width:160px" data-la="${i}" value="${esc(l.amt)}" placeholder="Amount Rs." inputmode="decimal"><button class="sm x" data-lx="${i}">Remove</button></div>`).join('')}<button id="addl">+ Add lump sum</button></div>
  <div class="card"><h3>Name of work</h3><div class="fields"><label>Name of work<input data-k="title" value="${esc(model.title)}"></label><label>Division / office<input data-k="office" value="${esc(model.office)}"></label></div></div>`;
  const redo = () => { keep(); const y = scrollY; estimate(); scrollTo(0, y); };
  const b = $('#body');
  b.onchange = ev => {
    const t = ev.target, k = t.dataset.k, v = t.value.trim();
    if (k === 'title' || k === 'office') model[k] = v || (k === 'title' ? 'Estimate' : '');
    else if (t.dataset.ln !== undefined) s.lumps[+t.dataset.ln].name = v;
    else if (t.dataset.la !== undefined) s.lumps[+t.dataset.la].amt = +v || 0;
    else { if (!(+v >= 0) || v === '') { tell('Type a number (0 or more).'); return redo(); } if (k.startsWith('lead.')) s.leads[k.slice(5)] = +v; else s[k] = +v; }
    redo();
  };
  b.onclick = ev => { if (ev.target.id === 'addl') { s.lumps.push({ name: '', amt: 0 }); redo(); } else if (ev.target.dataset.lx !== undefined) { s.lumps.splice(+ev.target.dataset.lx, 1); redo(); } };
}

/* ================= dialogs ================= */
const dlg = () => $('#dlg');
function open(title, html) { const d = dlg(); d.innerHTML = `<header><h3 class="sp">${esc(title)}</h3><button id="cls">Close</button></header><div class="in">${html}</div>`; $('#cls').onclick = () => d.close(); d.onclick = null; d.oninput = null; if (!d.open) d.showModal(); return d; }
async function showAnalysis(t, code) {
  if (t === 'N') { const d = (model && model.ns[code]) || E.NS[code] || own.ns[code]; return open(code + ' rate analysis', `<p>${esc(d.d)}</p>` + anTable(E.analyse(d, dbFor()))); }
  const sd = DB.sor[code]; if (!sd) return open('Analysis of rate ' + code, '<p>This item is not in the schedule list.</p>');
  const plain = E.sorLive(code, DB, null);
  open('Analysis of rate ' + code, `<p>${esc(sd[1])}</p>${liveHTML(code, model ? model.set : null)}<p class="note">Read automatically from the Binder. For a disputed figure, check the printed page.</p>${plain ? '<button class="dk" id="mk">Copy as my own analysis</button>' : ''}`);
  if (plain) $('#mk').onclick = () => nsEditor(null, { d: sd[1], u: sd[2], per: plain.per, rows: plain.v.r.filter(r => r[0] !== '#').map(r => [r[0] || 'item', r[3], r[1], r[4], r[2]]) });
}

const SRC = {
  S: { name: 'JKSOR 2022', list: () => RAW.sor.items.map(i => [i[0], i[1], i[2], i[3]]) },
  N: { name: 'Non-SOR analyses', list: () => Object.entries(Object.assign({}, E.NS, own.ns)).map(([k, d]) => [k, d.d, d.u, E.analyse(d, DB).rate]).concat(RAW.ra.map(r => ['Sample ' + r.c, r.d, r.u, r.r])) },
  M: { name: 'Market rates', list: () => Object.values(DB.market).map(m => [m.c, m.d, m.u, E.round(m.r)]) },
  B: { name: 'Binder basic rates', list: () => RAW.basic.map(b => [b[0], b[1], b[2], b[3]]) },
  X: { name: 'Master database (extra items)', list: extraList },
  C: { name: 'Carriage', list: () => RAW.carriage.map(c => [c[0], c[1] + (c[0].startsWith('1.1') ? ' (mechanical, 5 km rate)' : ' (manual, first 50 m)'), c[3], c[2][c[0].startsWith('1.1') ? 4 : 0]]) }
};
function search(list, q, ch) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(x => (!ch || x[0].split('.')[0] === ch) && words.every(w => (x[0] + ' ' + x[1]).toLowerCase().includes(w) ));
}
const SRC_NAME = { S: 'JKSOR 2022', N: 'Non-SOR analysis', M: 'Market rate', B: 'Binder basic rate', X: 'Portal non-SOR', C: 'Carriage' };
/* the master database: every source in one list; each row is [code, description, unit, rate, source] */
const master = () => Object.keys(SRC).flatMap(k => SRC[k].list().map(x => [x[0], x[1], x[2], x[3], k]));
function browser(root, onPick) {
  root.innerHTML = `<div class="row pg"><input id="q" style="max-width:420px" placeholder="Search words or code, e.g. random rubble 1:6" aria-label="Search"><select id="sk" style="max-width:240px" aria-label="Source"><option value="">All sources</option>${Object.entries(SRC_NAME).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><select id="ch" style="max-width:300px" aria-label="Sub head"><option value="">All sub heads</option>${Object.entries(DB.heads).filter(h => h[0] !== '1').map(h => `<option value="${h[0]}">${h[0]}. ${esc(h[1])}</option>`).join('')}</select><span id="cnt" class="ref"></span></div><div class="tw"><table><thead><tr><th>Code</th><th>Description</th><th>Unit</th><th>Rate (Rs.)</th><th>Source</th><th></th></tr></thead><tbody></tbody></table></div><p class="pg"><button id="more" class="sm">Show more</button></p>`;
  let list = master(), n = 60;
  const draw = () => {
    const r = search(list, $('#q', root).value, $('#ch', root).value).filter(x => !$('#sk', root).value || x[4] === $('#sk', root).value);
    $('#cnt', root).textContent = r.length + ' items' + (EXTRA ? '' : ' (loading the portal items...)');
    $('tbody', root).innerHTML = r.slice(0, n).map(x => { const key = x[4] + '|' + esc(x[0]); return `<tr><td><b>${esc(x[0])}</b></td><td>${esc(x[1])}</td><td>${esc(x[2])}</td><td class="n">${x[3] == null ? 'NA' : money(x[3])}</td><td>${SRC_NAME[x[4]]}</td><td class="c">${onPick ? `<button class="sm dk" data-p="${key}">Add</button>` : 'SNM'.includes(x[4]) ? `<button class="sm" data-v="${key}">Details</button>` : ''}</td></tr>`; }).join('');
    $('#more', root).classList.toggle('hide', r.length <= n);
  };
  if (!EXTRA) loadExtra().then(() => { list = master(); draw(); }).catch(() => { $('#cnt', root).textContent += ' - the portal items could not be loaded'; });
  const again = () => { n = 60; draw(); };
  $('#q', root).oninput = again; $('#ch', root).onchange = again; $('#sk', root).onchange = again;
  $('#more', root).onclick = () => { n += 120; draw(); };
  $('tbody', root).onclick = ev => {
    const key = ev.target.dataset.p || ev.target.dataset.v; if (!key) return;
    const i = key.indexOf('|'), sk = key.slice(0, i), code = key.slice(i + 1), v = code;
    if (ev.target.dataset.p) return onPick(code, list.find(x => x[4] === sk && x[0] === code), sk);
    if (v.startsWith('Sample ')) { const r = RAW.ra.find(x => 'Sample ' + x.c === v); open(v, `<p>${esc(r.d)}</p><div class="tw"><table><tr><th>Code</th><th>Component</th><th>Unit</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${r.rows.map(x => `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td><td>${esc(x[2])}</td><td class="n">${x[3]}</td><td class="n">${money(x[4])}</td><td class="n">${money(x[3] * x[4])}</td></tr>`).join('')}<tr class="t"><td></td><td colspan="4">Rate adopted (after additions)</td><td class="n">${money(r.r)}</td></tr></table></div>`); }
    else if (sk === 'M') open(v, marketCard(DB.market[v])); else showAnalysis(sk, v);
  };
  draw();
}
function picker(done) {
  const d = open('Add an item', '<p class="note">One master database: SOR 2022, Binder basic rates, non-SOR analyses, market rates, carriage and the portal non-SOR items. Use the Source box to narrow the search.</p><div id="pk"></div>');
  browser($('#pk', d), (code, x, k) => {
      let it = { t: k, code, short: x[1].slice(0, 88), rows: [E.R('', 1, null, null, null)] };
      if (k === 'N') { if (code.startsWith('Sample ')) it = Object.assign(it, { t: 'C', desc: x[1], unit: x[2], rate: x[3] }); else if (own.ns[code]) model.ns[code] = structuredClone(own.ns[code]); }
      if (k === 'M' && own.mr[code]) model.mr[code] = structuredClone(own.mr[code]);
      if (k === 'C') it = Object.assign(it, { t: 'C', desc: x[1], unit: x[2], rate: x[3] });
      if (k === 'X') { const m = extraMeta[code]; it = Object.assign(it, { t: 'C', desc: m.desc, unit: x[2], rate: x[3], short: m.desc.slice(0, 88), ref: m.sor ? 'Master database, ' + m.sor : 'Master database: median of ' + m.n + ' entries' }); if (m.n > 1) tell('The rate is the median of ' + m.n + ' entries made on the portal (usual range ' + money(m.lo) + ' to ' + money(m.hi) + '). It is a reference, not an approved rate. Check it before adopting.'); }
      if (k === 'S') { const s = DB.sor[code]; const [main, ...sub] = s[1].split(' — '), tail = sub.join(' — '); it.short = s[1].length <= 90 ? s[1] : tail ? main.slice(0, 48) + '… ' + tail.slice(-48) : s[1].slice(0, 88) + '…'; if (/^2\.(7|8|9)\./.test(code)) it.exc = 1; if (code === '2.11') it.fill = 1; }
      if (x[3] == null) tell('This item has no scheduled rate (NA). Type a rate for it in the estimate.');
      d.close(); done(it);
  });
}
const nextCode = (obj, pre) => { let i = 1; while (obj[pre + i]) i++; return pre + i; };
function nsEditor(code, init) {
  const def = structuredClone(init || (code && own.ns[code]) || { d: '', u: 'cum', per: 1, rows: [] });
  const d = open(code ? 'Edit ' + code : 'New non-SOR rate analysis', `<div class="fields"><label style="grid-column:1/-1">Description of item<textarea id="nd" rows="2">${esc(def.d)}</textarea></label><label>Unit<input id="nu" value="${esc(def.u)}"></label><label>Analysis is for how many units<input id="np" value="${def.per}" inputmode="decimal"></label></div>
    <div class="row pg"><input id="nb" style="max-width:420px" placeholder="Add from Binder basic rates: type a name or code" aria-label="Find basic rate"><button class="sm" id="nm">+ Own line</button></div><div id="found"></div><div id="nt"></div><p class="row"><button class="pri" id="ns">Save analysis</button></p>`);
  const paint = () => {
    const a = E.analyse(def, DB);
    $('#nt').innerHTML = `<div class="tw"><table class="m"><tr><th>Code</th><th>Description</th><th>Unit</th><th>Qty</th><th>Rate</th><th></th></tr>${a.rows.map((r, i) => `<tr data-r="${i}"><td class="p">${esc(r.code)}</td><td><input class="d" data-k="2" value="${esc(r.desc)}"></td><td class="num"><input data-k="4" value="${esc(r.unit)}"></td><td class="num"><input data-k="1" value="${r.qty}"></td><td class="num"><input data-k="3" value="${r.rate}"></td><td class="c p"><button class="sm x" data-x>×</button></td></tr>`).join('')}</table></div>
    <p>Water 1%, GST factor 0.1405, CPOH 15% and cess 1% are added as in the Binder.</p>${anTable(a)}`;
  };
  const read = () => { def.d = $('#nd').value; def.u = $('#nu').value; def.per = +$('#np').value || 1; };
  d.onchange = ev => {
    read(); const tr = ev.target.closest('tr[data-r]');
    if (tr) { const r = def.rows[+tr.dataset.r], k = +ev.target.dataset.k; r[k] = k === 1 || k === 3 ? +ev.target.value || 0 : ev.target.value; setTimeout(paint, 150); }
    else if (ev.target.id === 'np') paint();
  };
  d.oninput = ev => { if (ev.target.id !== 'nb') return; const q = ev.target.value; $('#found').innerHTML = q.length < 2 ? '' : search(SRC.B.list(), q).slice(0, 8).map(x => `<button class="sm" data-b="${x[0]}">${x[0]} · ${esc(x[1].slice(0, 60))} · ${money(x[3])}/${esc(x[2])}</button> `).join(''); };
  d.onclick = ev => {
    const t = ev.target;
    if (t.dataset.b) { read(); const b = DB.basic[t.dataset.b]; def.rows.push([b[0], 1, b[1], b[3], b[2]]); paint(); }
    else if (t.id === 'nm') { read(); def.rows.push(['item', 1, '', 0, '']); paint(); }
    else if (t.hasAttribute('data-x')) { read(); def.rows.splice(+t.closest('tr').dataset.r, 1); paint(); }
    else if (t.id === 'ns') { read(); if (!def.d.trim() || !def.rows.length) return tell('Add a description and at least one line.'); const k = code || nextCode(own.ns, 'ON-'); own.ns[k] = def; save('jkest.ns', own.ns); if (model && model.ns[k]) { model.ns[k] = structuredClone(def); keep(); } d.close(); tell('Saved as ' + k + '. Add it from "Non-SOR analyses" in any estimate.'); if (location.hash.startsWith('#db')) database(); }
  };
  paint();
}
function mrEditor() {
  const d = open('Add a market rate', `<div class="fields"><label style="grid-column:1/-1">Item and specification<textarea id="md" rows="2"></textarea></label><label>Unit<input id="mu" value="each"></label><label>Carriage, unloading & fixing %<input id="mc" value="5" inputmode="decimal"></label></div>
  ${[1, 2, 3].map(i => `<div class="row pg"><input style="max-width:320px" id="s${i}" placeholder="Supplier ${i}"><input style="max-width:150px" id="p${i}" placeholder="Quoted price" inputmode="decimal"><select style="max-width:170px" id="g${i}"><option>incl. GST</option><option value="ex-GST">ex-GST (add 18%)</option></select></div>`).join('')}
  <p>Rate = average of quotations + carriage % + 15% CPOH and 1% cess, as in a standard market rate analysis.</p><button class="pri" id="ms">Save market rate</button>`);
  $('#ms').onclick = () => {
    const q = [1, 2, 3].filter(i => +$('#p' + i).value > 0).map(i => [$('#s' + i).value || 'Quotation ' + i, '', $('#g' + i).value, +$('#p' + i).value]);
    const desc = $('#md').value.trim(), cp = +$('#mc').value || 0; if (!desc || !q.length) return tell('Add the item and at least one quoted price.');
    const k = nextCode(own.mr, 'OM-');
    own.mr[k] = E.makeMarket(k, desc, $('#mu').value, q, cp, 'added by you on ' + new Date().toLocaleDateString('en-GB'));
    DB.market[k] = own.mr[k]; save('jkest.mr', own.mr); d.close(); database();
  };
}

/* ================= database ================= */
function database() {
  page(`<h2>Master database</h2><p>One list for everything: JKSOR 2022 (${RAW.sor.items.length}), Binder basic rates (${RAW.basic.length}), non-SOR analyses, market rates (${Object.keys(DB.market).length}), carriage, and about 40,000 portal non-SOR items. Use the Source box to narrow it down. SOR rates are checked against your combined master file; portal items show the median of the entries made on the portal and are references, not approved rates.</p>
  <p class="row"><button class="dk" id="am">+ Add market rate</button><button class="dk" id="an">+ New rate analysis</button>${Object.keys(own.ns).map(k => `<button class="sm" data-e="${k}">Edit ${k}</button>`).join('')}<button class="sm" id="ex">Export my rates</button><label class="btn sm" style="color:var(--g)">Import<input type="file" id="im" accept=".json" class="hide"></label></p><div id="br"></div>`);
  browser($('#br'));
  if ($('#am')) $('#am').onclick = mrEditor;
  if ($('#an')) $('#an').onclick = () => nsEditor();
  $$('[data-e]').forEach(b => b.onclick = () => nsEditor(b.dataset.e));
  if ($('#ex')) $('#ex').onclick = () => download(new Blob([JSON.stringify(own)], { type: 'application/json' }), 'JKPWD ESTIMATES my rates.json');
  if ($('#im')) $('#im').onchange = async ev => { try { const o = JSON.parse(await ev.target.files[0].text()); if (!o.mr || !o.ns) throw 0; Object.assign(own.mr, o.mr); Object.assign(own.ns, o.ns); Object.assign(DB.market, o.mr); save('jkest.mr', own.mr); save('jkest.ns', own.ns); database(); } catch (e) { tell('That file is not a rates export.'); } };
}
function help() {
  page(`<div class="card"><h2>How an estimate is built</h2><ol><li>Describe the work (an AI engine frames the items and measurements), or use a quick calculator.</li><li>The site writes the measurement lines (No × Length × Width × Thickness) for each item.</li><li>Scheduled items take JKSOR 2022 rates. Non-scheduled items are analysed on Binder basic rates (water 1%, GST 0.1405, CPOH 15%, cess 1%) or take a market rate.</li><li>Material quantities from the Binder analyses give the carriage items.</li><li>Check the detailed estimate and the non-SOR rate analysis, set factor and leads, then download the Excel workbook.</li></ol></div>
  <div class="card"><h2>The describe-your-work engine</h2><ul><li>The AI reads your description, lists the items and proposes measurements. The site searches the schedule; the AI may only choose among the codes found, or build an analysis from Binder basic rates, or mark an item as bought-out.</li><li>All amounts and rates are calculated by the site from the database. The AI can still choose a wrong item or quantity, so read "Check before use" and every measurement line.</li><li>Internet prices are taken only with a web address, and only when the engine can search. Open each link and confirm unit and GST.</li><li>Your key is sent only to the service you choose. It is kept in this browser only if you tick "Remember".</li></ul></div>
  <div class="card"><h2>What the figures assume</h2><ul><li><b>Quantities are thumb-rule or AI take-offs, not a structural design.</b> Foundation sizes, sections and steel (kg per cum) must come from the approved design.</li><li>Load-bearing buildings assume rooms in a regular grid; use the detailed estimate to add or deduct anything irregular.</li><li>Electrical and PHE work is added as a percentage or lump sum unless you add the items.</li><li>Toilet fittings include only a W.C. and a wash basin per toilet; add pipes, taps and drainage as needed.</li><li>Rates of items that already include carriage for all leads (such as GSB and WMM) get no separate carriage.</li><li>The factor on JKSOR rates starts at 1.0000.</li></ul></div>`);
}

/* ================= describe your work ================= */
const AI = window.AIEngine;
const draft = { text: '', title: '', office: '', place: '' };
const cfg = Object.assign({ provider: 'free', gmodel: AI.GEMINI, web: false, base: 'https://openrouter.ai/api/v1', omodel: 'openrouter/free', remember: false, keys: {} }, load('jkest.engine', {}));
// settings saved before Google closed gemini-2.5-flash to new keys
if (cfg.gmodel === 'gemini-2.5-flash') { cfg.gmodel = AI.GEMINI; cfg.web = false; }
const storeCfg = () => save('jkest.engine', Object.assign({}, cfg, { keys: cfg.remember ? cfg.keys : {} }));
function engine() {
  const p = cfg.provider, key = cfg.keys[p] || '';
  if (p === 'free') return { name: 'free AI (no key)', ready: true, searches: false, batch: 5, llm: log => AI.free({ log }) };
  if (p === 'gemini') return { name: 'Google Gemini ' + cfg.gmodel, ready: !!key, searches: !!key && cfg.web, why: 'Paste your free Gemini key first.', llm: log => AI.gemini(key, cfg.gmodel, null, m => { cfg.gmodel = m; storeCfg(); const el = $('[data-c=gmodel]'); if (el) el.value = m; log(`Google has retired that model. Switched to ${m}.`); }) };
  if (p === 'openai') return { name: cfg.omodel, ready: !!key && !!cfg.base && !!cfg.omodel, searches: false, why: 'Fill in the service address, model and key first.', llm: () => AI.openai(cfg.base, key, cfg.omodel) };
  return { name: p === 'app' ? 'Gemini app' : 'copy and paste', ready: true, searches: false, manual: true };
}
let busy = false;
function aiPage() {
  if (model && model.id === 'ai' && !draft.text) Object.assign(draft, { text: model.params.text, place: model.params.place, title: model.title, office: model.office });
  const opts = [['free', 'Free AI: no key, nothing to set up'], ['app', 'My Gemini app (uses your subscription): copy and paste'], ['gemini', 'Gemini API key: automatic, can search the internet'], ['openai', 'Other AI service with your own key (OpenRouter, Groq and the like)'], ['manual', 'Copy and paste with any free AI chat']];
  if (!opts.some(o => o[0] === cfg.provider)) cfg.provider = opts[0][0];
  const p = cfg.provider, inp = (k, l, v, x = '') => `<label>${l}<input data-c="${k}" value="${esc(v)}" ${x}></label>`;
  page(`<h2>Describe the work</h2><p>There is no fixed template here. The engine decides the items from your words, the site searches the schedule, and every amount is calculated from database rates.</p>
  <div class="card"><label>The work, with whatever sizes you know<textarea id="at" rows="5" placeholder="e.g. Two room health sub-centre, rooms 4.5 x 3.6 m, verandah 2 m, CGI roof on steel truss, one toilet with septic tank, 30 m approach path in paver blocks">${esc(draft.text)}</textarea></label>
  <div class="fields pg"><label>Name of work (optional)<input id="an1" value="${esc(draft.title)}"></label><label>Division / office<input id="an2" value="${esc(draft.office)}"></label><label>Location (used for prices)<input id="an3" value="${esc(draft.place)}" placeholder="e.g. Anantnag"></label></div></div>
  <div class="card"><h3>Engine</h3><div class="fields"><label>AI service<select data-c="provider">${opts.map(o => `<option value="${o[0]}" ${p === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
  ${p === 'gemini' ? inp('key', 'Gemini API key', cfg.keys.gemini || '', 'type="password" autocomplete="off"') + `<label>Model<input data-c="gmodel" value="${esc(cfg.gmodel)}" list="gm"><datalist id="gm"></datalist></label>` : ''}
  ${p === 'openai' ? inp('base', 'Service address', cfg.base) + inp('omodel', 'Model', cfg.omodel) + inp('key', 'API key', cfg.keys.openai || '', 'type="password" autocomplete="off"') : ''}</div>
  ${p === 'gemini' ? `<p class="row pg"><label class="chk"><input type="checkbox" data-c="web" ${cfg.web ? 'checked' : ''}> Search the internet for bought-out items</label><button type="button" class="sm" id="lm">Test key and list models</button></p><p class="note">Get a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a>. The free tier has daily limits, and Google may use free-tier text to improve its products, so leave out anything confidential. As of December 2026 Google gives no free web search with its current models, so leave the search box unticked unless your key has paid or credit billing. Bought-out items are then left for you to price.</p>` : ''}
  ${p === 'openai' ? '<p class="note">These services frame the estimate but this site does not use their web search, so bought-out items are left for you to price.</p>' : ''}
  ${p === 'app' ? '<p class="note">Uses the Gemini you already pay for, with no key. Press "Frame the estimate", copy each request into Gemini and paste its answer back (two rounds). Ask it to search the web for prices of bought-out items, and check every link it gives.</p>' : ''}
  ${p === 'gemini' ? '<p class="note">With Google AI Pro or Ultra you can claim monthly Google Cloud credits in AI Studio and use them on a paid API key. The subscription alone does not pay for API calls. Never share your key.</p>' : ''}
  ${p === 'free' ? '<p class="note">Uses public free AI services (OVHcloud, with Pollinations as a spare). No account or key. They allow only a few requests a minute, so a large work can take several minutes, and they may stop or change without notice. They do not search the internet: bought-out items are left for you to price. Your description is sent to these services, so leave out anything confidential.</p>' : ''}
  ${p === 'manual' ? '<p class="note">The site writes a request, you paste it into a free AI chat, then paste the answer back. Two rounds. If that chat can search the web, it can return price quotations too.</p>' : ''}
  ${p === 'gemini' || p === 'openai' ? `<label class="chk"><input type="checkbox" data-c="remember" ${cfg.remember ? 'checked' : ''}> Remember the key in this browser</label>` : ''}</div>
  <div id="log" aria-live="polite"></div><p class="row"><button class="pri" id="gen" ${busy ? 'disabled' : ''}>Frame the estimate</button></p><div id="manual"></div>`);
  const read = () => Object.assign(draft, { text: $('#at').value, title: $('#an1').value, office: $('#an2').value, place: $('#an3').value });
  ['#at', '#an1', '#an2', '#an3'].forEach(i => $(i).oninput = read);
  $$('[data-c]').forEach(el => el.onchange = () => {
    const k = el.dataset.c;
    if (k === 'key') cfg.keys[cfg.provider] = el.value.trim(); else cfg[k] = el.type === 'checkbox' ? el.checked : el.value.trim();
    storeCfg(); if (k === 'provider') { read(); aiPage(); }
  });
  if ($('#lm')) $('#lm').onclick = async () => { try { const l = await AI.geminiModels(cfg.keys.gemini || ''); $('#gm').innerHTML = l.map(m => `<option value="${esc(m)}">`).join(''); if (!l.includes(cfg.gmodel) && l.length) { cfg.gmodel = l.find(m => m === AI.GEMINI) || l.find(m => /flash/.test(m)) || l[0]; $('[data-c=gmodel]').value = cfg.gmodel; storeCfg(); } tell(`The key works. ${l.length} models are available. Selected: ${cfg.gmodel}.`); } catch (e) { tell(e.message === 'Failed to fetch' ? 'Google could not be reached from here.' : e.message); } };
  $('#gen').onclick = async () => {
    read(); const say = (m, bad) => { const l = $('#log'); if (l) l.insertAdjacentHTML('beforeend', `<div class="${bad ? 'err' : 'note'}">${esc(m)}</div>`); };
    $('#log').innerHTML = '';
    if (draft.text.trim().length < 12) return say('Describe the work first, in a sentence or more.', true);
    const eng = engine();
    if (eng.manual) return manual(say);
    if (!eng.ready) return say(eng.why, true);
    if (model && model.edited && !await ask('The current estimate has changes you made by hand. A new one replaces it (saved copies are kept). Continue?')) return;
    busy = true; $('#gen').disabled = true;
    try {
      const llm = eng.llm(say);
      const out = await AI.run({ db: DB, batch: eng.batch || 12, llm, text: draft.text.trim(), place: draft.place.trim(), web: eng.searches, log: say });
      adopt(out, llm.used && llm.used.size ? 'Free AI: ' + [...llm.used].join(', ') : eng.name);
    } catch (e) { console.error(e); say('Could not finish: ' + (e.message === 'Failed to fetch' ? 'the AI service could not be reached. Check your connection and the address.' : e.message), true); }
    busy = false; if ($('#gen')) $('#gen').disabled = false;
  };
}
function adopt(out, name) {
  const set = model ? structuredClone(model.set) : E.settings(); Object.assign(set, { elec: 0, phe: 0, lumps: [] });
  model = Object.assign({ id: 'ai', params: { text: draft.text.trim(), place: draft.place.trim(), engine: name }, facts: [['Framed by', name]], area: null, per: null, set }, out.model);
  model.title = draft.title.trim() || out.plan.title || 'Estimate'; model.office = draft.office.trim();
  keep(); tab = 'de'; location.hash = 'est';
}
function manual(say) {
  const box = $('#manual'), text = draft.text.trim(), place = draft.place.trim(); let plan = null;
  const fail = e => { $('#log').innerHTML = ''; say(e.message, true); };
  const step = (n, prompt, next) => {
    box.innerHTML = `<div class="card"><h3>Round ${n} of 2</h3><label>1. Copy this request into a free AI chat<textarea id="mq" rows="7" readonly>${esc(prompt)}</textarea></label><p class="row pg"><button class="sm" id="cp">Copy request</button>${cfg.provider === 'app' ? '<a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">Open Gemini</a>' : ''}</p><label>2. Paste its whole answer here<textarea id="ma" rows="7"></textarea></label><p class="row pg"><button class="dk" id="mn">${n === 1 ? 'Continue' : 'Build the estimate'}</button></p></div>`;
    $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(prompt); $('#cp').textContent = 'Copied'; } catch (e) { $('#mq').select(); $('#cp').textContent = 'Selected: now copy it'; } };
    $('#mn').onclick = () => { try { next(AI.parseJSON($('#ma').value)); $('#log').innerHTML = ''; } catch (e) { fail(e); } };
    box.scrollIntoView({ behavior: 'smooth' });
  };
  step(1, AI.planPrompt(DB, text, place), j => {
    plan = AI.readPlan(j); const items = plan.sections.flatMap(s => s.items);
    step(2, AI.selectPrompt(DB, plan, items, text, place) + '\n\nFor items with "use":"web", if you can search the web also give inside "web": "quotes":[{"supplier":"","spec":"","price":0,"gst":"incl or ex","url":"https://..."}] with only prices you actually found.', ans => {
      const out = AI.assemble(DB, plan, [ans]);
      out.wanted.forEach(w => { const q = AI.readQuotes({ quotes: w.quotes }, []); if (q.length) AI.applyQuotes(out.model, w.it, w.desc, w.unit, q, [], 10); else out.model.notes.push(`${w.it.short}: needs a market price. Enter the rate.`); });
      adopt({ plan, model: out.model }, cfg.provider === 'app' ? 'Gemini app' : 'copy and paste');
    });
  });
}
boot();
