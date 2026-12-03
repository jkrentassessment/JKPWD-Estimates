/* JKPWD Estimates — "describe your work" engine.
   The AI only decides WHAT to measure. Every rate is looked up or analysed by the site; internet prices need quotations. */
(function (root) {
'use strict';
const E = root.Engine || require('./engine.js');
const A = {};

/* ---------- local search over the databases ---------- */
const STOP = new Set('the of and in for to a an with including complete as per or on at by from all is be not shall etc any other work providing fixing laying mm cm'.split(' '));
const SYN = { rcc: ['reinforced', 'cement', 'concrete'], pcc: ['cement', 'concrete'], cc: ['cement', 'concrete'], brickwork: ['brick', 'work'], cgi: ['corrugated', 'sheet'], gi: ['g.i', 'galvanised'], shuttering: ['centering', 'shuttering'], formwork: ['centering', 'shuttering'], rebar: ['reinforcement', 'steel'], tmt: ['thermo', 'mechanically', 'reinforcement'], excavation: ['excavation', 'earth'], plastering: ['plaster'], painting: ['paint', 'painting'], tiles: ['tile'], tiling: ['tile'], doors: ['door'], windows: ['window'], pipes: ['pipe'], roofing: ['roof'] };
const words = t => String(t).toLowerCase().replace(/½/g, '1/2').split(/[^a-z0-9.:\/]+/).map(w => w.replace(/^\.+|\.+$/g, '')).filter(w => w.length > 1 && !STOP.has(w));
const stem = w => w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w;
function index(list, text) {
  const docs = list.map(x => { const m = new Map(); words(text(x)).map(stem).forEach(w => m.set(w, (m.get(w) || 0) + 1)); return m; });
  const df = new Map(); docs.forEach(d => d.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
  return { list, docs, idf: w => Math.log(1 + list.length / (1 + (df.get(w) || 0))) };
}
function find(ix, phrases, n, boost) {
  const total = new Float64Array(ix.list.length);
  phrases.filter(Boolean).forEach(p => {
    const q = []; words(p).forEach(w => (SYN[w] || [w]).forEach(x => q.push(stem(x))));
    if (!q.length) return;
    const max = q.reduce((a, w) => a + ix.idf(w), 0);
    ix.docs.forEach((d, i) => { let s = 0; q.forEach(w => { if (d.has(w)) s += ix.idf(w) * (1 + Math.min(d.get(w) - 1, 2) * 0.1); }); if (s) { s = s / max - Math.min(d.size, 120) / 1500; if (s > total[i]) total[i] = s; else total[i] += s * 0.15; } });
  });
  return ix.list.map((x, i) => [total[i] > 0 && boost ? total[i] + boost(x) : total[i], x]).filter(a => a[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, n).map(a => a[1]);
}
let IX = null;
function indexes(db) {
  if (IX && IX.db === db) return IX;
  const sor = Object.values(db.sor).filter(s => s[3] != null);
  IX = { db, sor: index(sor, s => s[1] + ' ' + (db.heads[String(s[4])] || '')), basic: index(Object.values(db.basic), b => b[1]) };
  return IX;
}
A.search = function (db, phrases, chapters, n = 10) {
  const ch = new Set((chapters || []).map(String));
  return find(indexes(db).sor, phrases, n, s => ch.has(String(s[4])) ? 0.25 : 0);
};
A.searchBasic = (db, phrases, n = 8) => find(indexes(db).basic, phrases, n);

/* ---------- reading the AI's answer ---------- */
A.parseJSON = function (text) {
  const t = String(text || '').replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), z = t.lastIndexOf('}');
  if (a < 0 || z <= a) throw new Error('The answer did not contain the expected data. Please try again.');
  try { return JSON.parse(t.slice(a, z + 1)); }
  catch (e) { try { return JSON.parse(t.slice(a, z + 1).replace(/,\s*([}\]])/g, '$1')); } catch (x) { throw new Error('The answer could not be read (it may have been cut short). Please try again.'); } }
};
const str = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const arr = v => Array.isArray(v) ? v : [];
const numOr = v => { if (v === null || v === undefined || v === '') return null; const x = Number(v); return isFinite(x) && Math.abs(x) < 1e7 ? x : null; };

/* ---------- step 1: plan ---------- */
A.planPrompt = function (db, text, place) {
  return `You are an experienced civil estimator for the Jammu & Kashmir PW(R&B) Department. Frame the list of work items for a detailed estimate of the work below. Decide the items from this description; do not use a fixed template.

WORK: ${text}
LOCATION: ${place || 'Jammu & Kashmir (not specified)'}

Sub heads of the J&K Schedule of Rates 2022: ${Object.entries(db.heads).filter(h => h[0] !== '1').map(h => h[0] + ' ' + h[1]).join('; ')}.

Rules:
- Cover the whole work in construction order, including earth work, shuttering and reinforcement where needed, and finishing.
- Do NOT include carriage of materials (it is added automatically).
- Do NOT give any rates or prices.
- Where sizes are missing, adopt sensible values and list each one under "assumptions".
- "search" holds 2 or 3 phrases worded like a schedule of rates, with material, mix and thickness.
- At most 45 items.

Answer with JSON only, in this shape:
{"title":"name of work","assumptions":["..."],"sections":[{"name":"EARTH WORK","items":[{"id":1,"need":"what the item is, with specification","unit":"cum","chapters":[2],"search":["earth work excavation trenches foundations manual all kinds of soil"],"materials":["only for items unlikely to be in the schedule: main materials to buy"]}]}]}`;
};
A.readPlan = function (j) {
  let id = 0;
  const sections = arr(j.sections).map(s => ({ name: str(s.name, 80).toUpperCase() || 'CIVIL WORKS', items: arr(s.items).map(i => ({ id: ++id, need: str(i.need, 300), unit: str(i.unit, 20), chapters: arr(i.chapters).map(Number).filter(Boolean), search: arr(i.search).map(x => str(x, 200)).slice(0, 4), materials: arr(i.materials).map(x => str(x, 80)).slice(0, 5) })).filter(i => i.need) })).filter(s => s.items.length);
  if (!sections.length) throw new Error('No work items came back. Describe the work in a little more detail and try again.');
  let n = 0; sections.forEach(s => s.items = s.items.filter(() => ++n <= 45));
  return { title: str(j.title, 160), assumptions: arr(j.assumptions).map(a => str(a, 240)).slice(0, 30), sections: sections.filter(s => s.items.length) };
};

/* ---------- step 2: choose codes and measure ---------- */
A.candidates = function (db, item) {
  const q = [item.need, ...item.search];
  return {
    sor: A.search(db, q, item.chapters, 10),
    market: Object.values(db.market).filter(m => { const w = new Set(words(m.d).map(stem)); return words(item.need).map(stem).filter(x => w.has(x)).length >= 2; }).slice(0, 3),
    basic: item.materials.length ? A.searchBasic(db, item.materials, 8) : []
  };
};
A.selectPrompt = function (db, plan, items, text, place, o = {}) {
  const keep = o.keep || 10, cut = o.cut || 230;
  const short = d => d.length <= cut ? d : d.slice(0, Math.floor(cut * 0.47)) + ' … ' + d.slice(-Math.floor(cut * 0.5));
  const blocks = items.map(i => {
    const c = A.candidates(db, i);
    return `ITEM ${i.id}: ${i.need} (expected unit ${i.unit})\n` + c.sor.slice(0, keep).map(s => `  SOR ${s[0]} | ${s[2]} | ${short(s[1])}`).join('\n') +
      (c.market.length ? '\n' + c.market.map(m => `  MARKET ${m.c} | ${m.u} | ${short(m.d)}`).join('\n') : '') +
      (c.basic.length ? '\n' + c.basic.slice(0, keep).map(b => `  BASIC ${b[0]} | ${b[2]} | ${b[1].slice(0, 100)}`).join('\n') : '');
  }).join('\n\n');
  return `You are completing a detailed estimate for J&K PW(R&B).

WORK: ${text}
LOCATION: ${place || 'J&K'}
ADOPTED ASSUMPTIONS: ${plan.assumptions.join('; ')}
ALL ITEMS OF THIS ESTIMATE (for consistent dimensions): ${plan.sections.flatMap(s => s.items.map(i => i.id + '. ' + i.need.slice(0, 70))).join(' | ')}

For EACH item below choose how it is rated and give its measurements.
Choose "use":
 "sor"      - one of the listed SOR codes (preferred). Copy the code exactly, including any [..] part.
 "market"   - one of the listed MARKET codes.
 "analysis" - not in the schedule but can be built from listed BASIC resources: give "analysis":{"unit":"..","per":1,"lines":[{"code":"BASIC code","qty":0}]} (labour and material quantities for "per" units).
 "web"      - a bought-out item that needs a current market price: give "web":{"item":"exact specification","unit":".."}.
Never write rates.
Measurements: "rows" is a list; each row is {"d":"location","f":factor or null,"n":number,"L":length m,"W":width m,"T":height/thickness m}. Quantity = product of the non-null values; use f = -1 for deductions. The product MUST be in the unit of the chosen code (for sqm leave one dimension null; for m give only L; for kg put kg per unit in f; for "each" give only n; if the unit is per 100 sqm or 1000 nos, scale with f).
Check the geometry before answering: trench, bed concrete and excavation widths must include BOTH wall thicknesses (plus working space where needed); two-sided members need n = 2; excavation depth includes the bed thickness; take the same wall and bed sizes in every item. Use the sizes given in WORK exactly: the clear depth of a drain is the height of its walls above the bed.
Set "exc": true on excavation items and "fill": true on items filling back the excavated earth.

${blocks}

Answer with JSON only:
{"items":[{"id":1,"use":"sor","code":"2.8.1 [lead 50 m]","short":"short item name","rows":[{"d":"long walls","f":null,"n":2,"L":10,"W":0.9,"T":0.9}],"exc":true,"fill":false}]}`;
};

const unitKey = u => { const s = String(u || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return ({ m3: 'cum', cubicmetre: 'cum', cum: 'cum', m2: 'sqm', sqm: 'sqm', squaremetre: 'sqm', metre: 'm', meter: 'm', rm: 'm', rmt: 'm', m: 'm', kg: 'kg', kgs: 'kg', no: 'each', nos: 'each', number: 'each', each: 'each' })[s] || s; };
A.assemble = function (db, plan, answers) {
  const by = new Map(); answers.forEach(a => arr(a.items).forEach(x => by.set(+x.id, x)));
  const model = { sections: [], ns: {}, mr: {}, notes: [], assumptions: plan.assumptions }, wanted = [];
  let ns = 0, wr = 0;
  plan.sections.forEach(sec => {
    const out = { name: sec.name, items: [] };
    sec.items.forEach(p => {
      const a = by.get(p.id) || {}, short = str(a.short, 90) || p.need.slice(0, 90);
      let rows = arr(a.rows).slice(0, 60).map(r => E.R(str(r.d, 120), numOr(r.n), numOr(r.L), numOr(r.W), numOr(r.T), numOr(r.f))).filter(r => Math.abs(E.rowQty(r)) > 1e-9);
      const blank = !rows.length; if (blank) rows = [E.R('Quantity to be entered', 0, null, null, null)];
      let it = null, unit = '';
      const code = str(a.code, 60);
      if (a.use === 'sor' && db.sor[code]) { it = { t: 'S', code, short, rows }; unit = db.sor[code][2]; if (a.exc === true || /^2\.(7|8|9)\./.test(code)) it.exc = 1; if (a.fill === true || code === '2.11') it.fill = 1; }
      else if (a.use === 'market' && db.market[code]) { it = { t: 'M', code, short, rows }; unit = db.market[code].u; }
      else if (a.use === 'analysis' && a.analysis) {
        const lines = arr(a.analysis.lines).filter(l => db.basic[str(l.code, 10)] && numOr(l.qty) > 0).slice(0, 30).map(l => [str(l.code, 10), numOr(l.qty)]);
        if (lines.length) { const k = 'AI-' + (++ns); unit = str(a.analysis.unit, 20) || p.unit; model.ns[k] = { d: p.need, u: unit, per: numOr(a.analysis.per) > 0 ? numOr(a.analysis.per) : 1, rows: lines }; it = { t: 'N', code: k, short, rows }; model.notes.push(`${short}: analysed as ${k} on Binder basic rates; the resource quantities were proposed by the AI. Check them.`); }
      }
      if (!it && a.use === 'web') {
        const w = a.web || {}; unit = str(w.unit, 20) || p.unit; const k = 'WR-' + (++wr);
        it = { t: 'C', code: k, short, desc: str(w.item, 300) || p.need, unit, rate: 0, rows }; wanted.push({ it, desc: it.desc, unit, quotes: w.quotes });
      }
      if (!it) { unit = p.unit; it = { t: 'C', code: 'NR-' + p.id, short, desc: p.need, unit, rate: 0, rows }; model.notes.push(`${short}: no matching rate was chosen. Add a rate or replace the item.`); }
      if (blank) model.notes.push(`${short}: quantity not worked out. Enter the measurements.`);
      else if (p.unit && unit && unitKey(p.unit) !== unitKey(unit)) model.notes.push(`${short}: planned in ${p.unit} but the chosen rate is per ${unit}. Check the measurements.`);
      out.items.push(it);
    });
    model.sections.push(out);
  });
  return { model, wanted };
};

/* ---------- internet prices ---------- */
A.pricePrompt = (desc, unit, place) => `Search the internet for the CURRENT price in India (prefer Jammu & Kashmir or north India suppliers) of this item:
${desc}
Price unit required: per ${unit}.
Report only prices you actually found in search results, converted to the required unit. Never estimate or invent a price. If nothing reliable is found, return an empty list.
Answer with JSON only: {"quotes":[{"supplier":"name","spec":"what was quoted","price":0,"gst":"incl" or "ex","url":"https://..."}],"note":"short remark"}`;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
A.readQuotes = function (j, sources) {
  const src = (sources || []).map(s => (s.title || '') + ' ' + host(s.uri)).join(' ').toLowerCase();
  return arr(j.quotes).map(q => {
    const url = /^https?:\/\//i.test(q.url || '') ? String(q.url).slice(0, 500) : '', h = host(url).toLowerCase();
    return { supplier: str(q.supplier, 120) || h || 'Source not named', spec: str(q.spec, 200), price: numOr(q.price), gst: /ex/i.test(q.gst || '') ? 'ex-GST' : 'incl. GST', url, seen: !!h && src.includes(h) };
  }).filter(q => q.price > 0 && q.url).slice(0, 4); // a price with no web address is not accepted
};

/* as many items as fit within the longest request the engine accepts; shorter code lists before fewer items */
A.fit = function (db, plan, items, text, place, max) {
  const make = (n, o) => ({ n, prompt: A.selectPrompt(db, plan, items.slice(0, n), text, place, o) });
  let g = make(items.length);
  if (!max || g.prompt.length <= max) return g;
  for (let n = items.length; n >= Math.min(3, items.length); n--) { g = make(n, { keep: 7, cut: 170 }); if (g.prompt.length <= max) return g; }
  for (let n = Math.min(2, items.length); n >= 1; n--) { g = make(n, { keep: 7, cut: 170 }); if (g.prompt.length <= max) return g; }
  return make(1, { keep: 4, cut: 120 });
};

/* ---------- the whole run ---------- */
A.run = async function ({ db, llm, text, place, web, carriagePct = 10, batch = 12, log = () => {} }) {
  log('Understanding the work and listing the items…');
  const plan = A.readPlan(A.parseJSON((await llm(A.planPrompt(db, text, place), {})).text));
  const items = plan.sections.flatMap(s => s.items);
  log(`${items.length} items planned. Searching the schedule and taking out quantities…`);
  const answers = [];
  for (let i = 0, g; i < items.length; i += g.n) {
    g = A.fit(db, plan, items.slice(i, i + batch), text, place, llm.maxPrompt);
    if (g.n < items.length) log(`Measuring items ${i + 1} to ${i + g.n}…`);
    answers.push(A.parseJSON((await llm(g.prompt, {})).text));
  }
  const { model, wanted } = A.assemble(db, plan, answers);
  if (wanted.length) {
    if (!web) wanted.forEach(w => model.notes.push(`${w.it.short}: needs a market price. Internet search was not used, so enter the rate.`));
    else for (let n = 0, off = ''; n < wanted.length; n++) {
      const w = wanted[n];
      if (off) { model.notes.push(`${w.it.short}: internet price not obtained (${off}). Enter the rate.`); continue; }
      if (n >= 10) { model.notes.push(`${w.it.short}: needs a market price (search limit reached). Enter the rate.`); continue; }
      log(`Searching the internet for: ${w.it.short}…`);
      try {
        const r = await llm(A.pricePrompt(w.desc, w.unit, place), { search: true });
        if (!r.searched) throw new Error('this engine did not search the internet');
        A.applyQuotes(model, w.it, w.desc, w.unit, A.readQuotes(A.parseJSON(r.text), r.sources), r.sources, carriagePct);
      } catch (e) { if (e.noSearch) off = e.message; model.notes.push(`${w.it.short}: internet price not obtained (${e.message}). Enter the rate.`); }
    }
  }
  return { plan, model };
};
A.applyQuotes = function (model, it, desc, unit, quotes, sources, carriagePct) {
  if (!quotes.length) { model.notes.push(`${it.short}: no price found on the internet. Enter the rate.`); return false; }
  const m = E.makeMarket(it.code, desc, unit, quotes.map(q => [q.supplier, q.spec, q.gst, q.price]), carriagePct, 'internet search on ' + new Date().toLocaleDateString('en-GB'));
  m.links = quotes.map(q => q.url).concat((sources || []).map(s => s.uri)).filter(u => /^https?:\/\//i.test(u || '')).filter((u, i, a) => a.indexOf(u) === i).slice(0, 8);
  model.mr[it.code] = m; Object.assign(it, { t: 'M' }); delete it.desc; delete it.unit; delete it.rate;
  const un = quotes.filter(q => !q.seen).length;
  model.notes.push(`${it.short}: rate from ${quotes.length} internet quotation(s)${un ? `, ${un} not matched to a search source` : ''}. Open the links and verify before use.`);
  return true;
};

/* ---------- engines ---------- */
A.GEMINI = 'gemini-3.5-flash-lite';
A.gemini = function (key, model, fetcher, onModel) {
  const f = fetcher || ((...a) => fetch(...a));
  const ask = async (prompt, o = {}, retried) => {
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2 } };
    if (o.search) body.tools = [{ google_search: {} }]; else body.generationConfig.responseMimeType = 'application/json';
    const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j.error && j.error.message) || '';
      // Google retires models: take the replacement it names (or our current default) and try once more
      if (!retried && /no longer available|is not found|has been (shut down|deprecated|retired)/i.test(msg)) {
        const named = (msg.match(/use (?:models\/)?(gemini-[a-z0-9.-]*[a-z0-9])/i) || [])[1], next = named || A.GEMINI;
        if (next !== model) { model = next; if (onModel) onModel(next); return ask(prompt, o, true); }
      }
      if (o.search && [400, 403, 429].includes(r.status)) throw Object.assign(new Error('this key or model has no web search available (Google gives none on the free tier for current models)'), { noSearch: true });
      throw new Error(r.status === 429 ? 'free limit reached; wait a minute or try tomorrow' : msg || 'Gemini returned error ' + r.status);
    }
    const c = (j.candidates || [])[0] || {}, g = c.groundingMetadata || {};
    return { text: ((c.content || {}).parts || []).map(p => p.text || '').join(''), sources: (g.groundingChunks || []).map(x => x.web).filter(Boolean), searched: !!((g.groundingChunks || []).length || (g.webSearchQueries || []).length) };
  };
  return (prompt, o) => ask(prompt, o);
};
A.geminiModels = async function (key, fetcher) {
  const r = await (fetcher || fetch)('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || 'The key was not accepted (error ' + r.status + ')');
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/tts|image|audio|embed|live|robot/.test(m.name)).map(m => m.name.replace(/^models\//, ''));
};
A.openai = function (base, key, model, fetcher) {
  const f = fetcher || ((...a) => fetch(...a));
  return async prompt => {
    const r = await f(base.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ model, temperature: 0.2, messages: [{ role: 'user', content: prompt }] }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || 'The AI service returned error ' + r.status);
    return { text: j.choices?.[0]?.message?.content || '', sources: [], searched: false };
  };
};
/* free AI that needs no key: public anonymous services, tried in turn */
const OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions';
A.FREE = [
  { name: 'OVHcloud gpt-oss-120b', url: OVH, model: 'gpt-oss-120b' },
  { name: 'OVHcloud Qwen 3.5', url: OVH, model: 'Qwen3.5-397B-A17B' },
  { name: 'OVHcloud Llama 3.3 70B', url: OVH, model: 'Meta-Llama-3_3-70B-Instruct' },
  { name: 'Pollinations', url: 'https://text.pollinations.ai/openai/chat/completions', model: 'gpt-oss-20b' }
];
A.free = function (o = {}) {
  const f = o.fetcher || ((...a) => fetch(...a)), sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms))), now = o.now || (() => Date.now()), log = o.log || (() => {});
  const list = (o.providers || A.FREE).map(p => ({ ...p, until: 0, bad: 0 }));
  const llm = async prompt => {
    const end = now() + 300000; let last = 'no service answered';
    while (now() < end) {
      const live = list.filter(p => p.bad < 3);
      if (!live.length) break;
      const p = live.find(x => x.until <= now());
      if (!p) { const wait = Math.max(1000, Math.min(...live.map(x => x.until)) - now()); log(`The free services are rate-limited. Waiting ${Math.ceil(wait / 1000)} seconds…`); await sleep(wait); continue; }
      const stop = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = stop && setTimeout(() => stop.abort(), 120000);
      try {
        const r = await f(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: stop ? stop.signal : undefined, body: JSON.stringify({ model: p.model, temperature: 0.2, max_tokens: 8000, messages: [{ role: 'user', content: prompt }] }) });
        if (r.status === 429 || r.status === 402) { p.until = now() + 62000; last = p.name + ' is rate-limited'; continue; }
        if (!r.ok) throw new Error(p.name + ' answered with error ' + r.status);
        const j = await r.json(), text = (((j.choices || [])[0] || {}).message || {}).content || '';
        A.parseJSON(text); // an answer that cannot be read counts as a failure
        llm.used.add(p.name); p.bad = 0;
        return { text, sources: [], searched: false };
      } catch (e) { p.bad++; p.until = now() + 15000; last = e.message || String(e); log(`${p.name} did not give a usable answer. Trying another…`); }
      finally { if (timer) clearTimeout(timer); }
    }
    throw new Error('the free AI services are not answering just now (' + last + '). Try again in a few minutes, or choose another engine');
  };
  llm.used = new Set();
  llm.maxPrompt = 15500; // the spare service refuses requests over 16,000 characters
  return llm;
};
if (typeof module !== 'undefined') module.exports = A; else root.AIEngine = A;
})(typeof window !== 'undefined' ? window : globalThis);
