/* JKPWD Estimates — Excel workbook in the compiled-estimate style, with live formulas */
(function (root) {
'use strict';
const E = root.Engine || require('./engine.js');
const FONT = 'Aptos Narrow', thin = { style: 'thin' }, BOX = { top: thin, left: thin, bottom: thin, right: thin };
const RS = '"₹ "#,##0.00', N2 = '#,##0.00', Q = '0.00', Q3 = '0.000';
const letter = i => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');
const f = (formula, result) => ({ formula, result: isFinite(result) ? result : 0 });

/* Indian digit grouping: 12,34,567.00 */
const INR = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00';
const SCALE = 80, pageOf = ws => Math.floor((595 - 1.15 * 72) / ((ws.pageSetup.scale || SCALE) / 100) * 0.95); /* printable height of A4 landscape, in sheet points */
const HEAD = 'FFDDEBE8', SEC = 'FFF2EEDF', TOT = 'FFF4F8F7';

function sheet(wb, name, widths, titles, work, scale = SCALE) {
  const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: 'landscape', scale, fitToPage: false, horizontalCentered: true, margins: { left: 0.35, right: 0.3, top: 0.5, bottom: 0.65, header: 0.2, footer: 0.25 } }, views: [{ showGridLines: false }] });
  ws.columns = widths.map(width => ({ width }));
  if (titles) ws.pageSetup.printTitlesRow = titles;
  const w = String(work).replace(/\s+/g, ' ').slice(0, 90).replace(/&/g, '&&');
  ws.headerFooter.oddFooter = '&L&8' + w + '&R&8' + name.replace(/&/g, '&&') + '  -  Page &P of &N';
  return ws;
}
/* one table row: every column up to the sheet width gets a border, so the grid has no gaps */
function put(ws, r, vals, o = {}) {
  const row = ws.getRow(r), n = o.cols || ws.columns.length;
  for (let i = 0; i < n; i++) {
    const v = vals[i], c = row.getCell(i + 1);
    if (v !== undefined && v !== null) c.value = v;
    c.font = { name: FONT, size: o.size || 11, bold: !!o.bold };
    c.alignment = { vertical: o.middle ? 'middle' : 'top', wrapText: true, horizontal: o.center ? 'center' : undefined };
    if (!o.noBorder) c.border = BOX;
    if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } };
    if (o.fmt && o.fmt[i]) c.numFmt = o.fmt[i];
  }
  row.height = o.height || 15.5;
  return row;
}
function title(ws, r, text, n, size = 13, o = {}) {
  ws.mergeCells(r, 1, r, n);
  const c = ws.getCell(r, 1); c.value = text; c.font = { name: FONT, size, bold: o.bold !== false }; c.alignment = { horizontal: o.left ? 'left' : 'center', vertical: 'middle', wrapText: true };
  const per = ws.columns.slice(0, n).reduce((a, x) => a + (x.width || 9), 0) * 11 / size; ws.getRow(r).height = textOf(text).split('\n').reduce((a, t) => a + Math.max(1, Math.ceil(t.length / per)), 0) * size * 1.45 + 4;
}
const textOf = t => String(t && t.formula ? t.result : t);
/* row height estimate so wrapped text shows in every spreadsheet program */
const wraps = (s, chars) => { let lines = 1, len = 0; s.split(/\s+/).forEach(w => { const n = w.length; if (len && len + 1 + n > chars) { lines++; len = n; } else len += (len ? 1 : 0) + n; while (len > chars) { lines++; len -= chars; } }); return lines; };
const fit = (ws, r, text, chars, min = 15.5, line = 14.4) => { const lines = String(text || '').split('\n').reduce((a, s) => a + wraps(s, chars), 0); ws.getRow(r).height = Math.min(405, Math.max(min, lines * line + 3)); };
const height = (ws, a, b) => { let h = 0; for (let i = a; i <= b; i++) h += ws.getRow(i).height || 15.5; return h; };
/* start a new page before any block (first row, last row) that would be split; blocks longer than a page are left to flow */
function paginate(ws, blocks, headRow) {
  const PAGE = pageOf(ws), rep = headRow ? ws.getRow(headRow).height || 30 : 0;
  let used = height(ws, 1, blocks.length ? blocks[0][0] - 1 : 1);
  blocks.forEach(([a, b]) => {
    const h = height(ws, a, b);
    if (used + h > PAGE && h <= PAGE - rep) { ws.getRow(a - 1).addPageBreak(); used = rep + h; }
    else { used += h; while (used > PAGE) used -= PAGE - rep; }
  });
}
function signatures(ws, r, cols) {
  [r, r + 1, r + 2].forEach(i => ws.getRow(i).height = 18);
  ['Junior Engineer', 'Assistant Executive Engineer', 'Executive Engineer'].forEach((t, i) => {
    const [a, b] = cols[i]; if (b > a) ws.mergeCells(r + 2, a, r + 2, b);
    const c = ws.getCell(r + 2, a); c.value = t; c.font = { name: FONT, size: 12, bold: true }; c.alignment = { horizontal: 'center' };
    for (let k = a; k <= b; k++) ws.getCell(r + 2, k).border = { top: thin };
  });
  return r + 2;
}
function heading(ws, n, model, what) {
  title(ws, 1, (model.office || 'Public Works (R&B) Department').toUpperCase(), n, 13);
  title(ws, 2, what, n, 15);
}
/* amount in words (Indian system), kept live by formulas that read a hidden list of the numbers 0 to 99 */
const ONES = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const TENS = ',,Twenty,Thirty,Forty,Fifty,Sixty,Seventy,Eighty,Ninety'.split(',');
const two = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
E.words = function (amount) {
  const n = Math.round(amount); if (!(n > 0)) return 'Rupees Zero only';
  const part = (v, label) => v > 0 ? (v < 100 ? two(v) : E.words(v).slice(7, -5)) + label : '';
  return 'Rupees ' + (part(Math.floor(n / 1e7), ' Crore ') + part(Math.floor(n / 1e5) % 100, ' Lakh ') + part(Math.floor(n / 1000) % 100, ' Thousand ') + part(Math.floor(n / 100) % 10, ' Hundred ') + part(n % 100, '')).trim() + ' only';
};
function wordsFormula(wb, cell, amount) {
  const ws = wb.addWorksheet('WORDS', { state: 'veryHidden' });
  for (let i = 0; i < 100; i++) ws.getCell(i + 1, 1).value = two(i);
  ws.getCell('B1').value = f(`ROUND(${cell},0)`, Math.round(amount));
  const n = 'WORDS!$B$1', w = x => `INDEX(WORDS!$A$1:$A$100,${x}+1)`, g = (x, label) => `IF(${x}>0,${w(x)}&"${label}","")`;
  const crore = `INT(${n}/10000000)`;
  return f(`IF(${n}<=0,"Rupees Zero only",IF(${crore}>99,"","Rupees "&TRIM(${g(crore, ' Crore ')}&${g(`MOD(INT(${n}/100000),100)`, ' Lakh ')}&${g(`MOD(INT(${n}/1000),100)`, ' Thousand ')}&${g(`MOD(INT(${n}/100),10)`, ' Hundred ')}&${g(`MOD(${n},100)`, '')})&" only"))`, 0);
}
const textF = (formula, result) => ({ formula, result });

E.workbook = function (ExcelJS, model, DB) {
  const c = E.compute(model, DB), st = model.set;
  const wb = new ExcelJS.Workbook(); wb.creator = 'JKPWD ESTIMATES'; wb.calcProperties.fullCalcOnLoad = true;
  const secs = c.sections.filter(s => s.items.length), items = secs.flatMap(s => s.items);
  const dbm = Object.assign({}, DB, { market: Object.assign({}, DB.market, model.mr) });
  const de = sheet(wb, 'DETAILED ESTIMATE', [7.4, 3, 58, 7.3, 9.6, 7.4, 12.4, 11.4, 14.1, 14, 15, 11.8, 23, 24], '3:3', model.title, 63);
  const used = t => [...new Set(items.filter(x => x.t === t).map(x => x.code))];
  const rateRef = {};

  /* ---- MARKET RATE ANALYSIS ---- */
  let ra = null, rr = 1; const raBlocks = []; /* one sheet for every non-SOR analysis */
  const raSheet = () => { if (!ra) { ra = sheet(wb, 'RATE ANALYSIS NON-SOR', [34, 58, 13, 13, 13, 18], null, model.title); heading(ra, 6, model, 'RATE ANALYSIS OF NON-SOR ITEMS'); title(ra, 3, 'Name of work: ' + model.title, 6, 12); rr = 5; } return ra; };
  const nsCodes = used('N');
  const mrCodes = new Set(used('M'));
  nsCodes.forEach(k => (model.ns[k] || E.NS[k]).rows.forEach(r => { if (dbm.market[r[0]]) mrCodes.add(r[0]); }));
  if (mrCodes.size) {
    const ms = raSheet();
    let r = rr;
    mrCodes.forEach(code => {
      const m = dbm.market[code]; if (!m) return;
      const first = r;
      ms.mergeCells(r, 1, r, 6); put(ms, r, [code + ': ' + m.d], { bold: true, fill: SEC }); fit(ms, r, code + ': ' + m.d, 130); r++;
      put(ms, r++, ['Source / supplier', 'Specification quoted', 'Price basis', 'Quoted (Rs.)', 'Weight', 'Amount incl. GST (Rs.)'], { bold: true, fill: HEAD, center: true, height: 30 });
      const a = r; let sum = 0;
      m.q.forEach(q => {
        const p = +q[3], w = +q[4], x = +q[5], k = Math.abs(p * w * 1.18 - x) < 0.02 ? '*1.18' : Math.abs(p * w - x) < 0.02 ? '' : null;
        put(ms, r, [q[0], q[1], q[2], p, w, k === null ? x : f(`ROUND(D${r}*E${r}${k},2)`, x)], { fmt: [, , , N2, '0.0000', N2] }); fit(ms, r, q[0].length > q[1].length ? q[0] : q[1], 40); sum += x; r++;
      });
      const line = (label, val, bold) => { ms.mergeCells(r, 1, r, 5); put(ms, r, [label, , , , , val], { fmt: [, , , , , N2], bold }); return r++; };
      let prev = line(m.s[0][0], f(`SUM(F${a}:F${r - 1})`, sum)), pv = sum, subRow, subV;
      const pct = ((m.s[1] || [''])[0].match(/@\s*([\d.]+)%/) || [])[1];
      if (pct) {
        const add = pv * pct / 100, ar = line(m.s[1][0], f(`ROUND(F${prev}*${pct}/100,2)`, add));
        subV = pv + add; subRow = line('Sub-total', f(`F${prev}+F${ar}`, subV));
        let total = subV, tr = subRow;
        if (m.s[3] && /CPOH/.test(m.s[3][0])) { const x = subV * (1.15 * 1.01 - 1), xr = line(m.s[3][0], f(`ROUND(F${subRow}*(1.15*1.01-1),2)`, x)); total = subV + x; tr = null; const say = Math.round(total / 0.05) * 0.05; rateRef['M' + code] = line('Rate per ' + m.u + ' - Say (Rs.)', Math.abs(say - m.r) < 0.011 ? f(`ROUND((F${subRow}+F${xr})/0.05,0)*0.05`, m.r) : E.round(m.r), true); }
        else rateRef['M' + code] = line('Rate per ' + m.u + ' - Say (Rs.)', Math.abs(total - m.r) < 0.011 ? f(`F${tr}`, m.r) : E.round(m.r), true);
      } else rateRef['M' + code] = line('Rate per ' + m.u + ' - Say (Rs.)', E.round(m.r), true);
      raBlocks.push([first, r - 1]); r++;
    });
    rr = r;
  }

  /* ---- analyses on Binder basic rates ---- */
  if (nsCodes.length) {
    const rs = raSheet();
    let r = rr;
    nsCodes.forEach(code => {
      const def = model.ns[code] || E.NS[code], a = E.analyse(def, dbm);
      const first = r;
      rs.mergeCells(r, 1, r, 6); put(rs, r, [code + ': ' + def.d + '   Unit: ' + def.u], { bold: true, fill: SEC }); fit(rs, r, def.d + code, 105); r++;
      put(rs, r++, ['Code', 'Description', 'Unit', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)'], { bold: true, fill: HEAD, center: true });
      const s = r;
      a.rows.forEach(x => {
        const mk = rateRef['M' + x.code];
        put(rs, r, [x.code, x.desc, x.unit, x.qty, mk ? f(`'RATE ANALYSIS NON-SOR'!F${mk}`, x.rate) : x.rate, f(`D${r}*E${r}`, x.amount)], { fmt: [, , , '0.####', N2, N2] }); fit(rs, r, x.desc, 62); r++;
      });
      const line = (label, formula, val, bold) => { rs.mergeCells(r, 2, r, 5); put(rs, r, [, label, , , , f(formula, val)], { fmt: [, , , , , N2], bold }); return r++; };
      const W = line('Total (W)', `SUM(F${s}:F${r - 1})`, a.W, true), w = line('Add 1% water charges on W', `F${W}*1%`, a.water), X = line('Total (X)', `F${W}+F${w}`, a.X, true),
        g = line('Add GST on X (factor 0.1405)', `F${X}*0.1405`, a.gst), Y = line('Total (Y)', `F${X}+F${g}`, a.Y, true), cp = line('Add 15% CPOH on Y', `F${Y}*15%`, a.cpoh),
        Z = line('Total (Z)', `F${Y}+F${cp}`, a.Z, true), cs = line('Add cess @ 1% on Z', `F${Z}*1%`, a.cess), T = line('Cost of ' + a.per + ' unit(s)', `F${Z}+F${cs}`, a.total, true);
      rateRef['N' + code] = line('Rate per ' + def.u + ' - Say (Rs.)', `ROUND(F${T}/${a.per}/0.05,0)*0.05`, a.rate, true);
      raBlocks.push([first, r - 1]); r++;
    });
    rr = r;
  }

  if (ra) {
    const end = signatures(ra, rr + 1, [[1, 1], [2, 2], [4, 6]]);
    raBlocks.push([rr, end]); paginate(ra, raBlocks); ra.pageSetup.printArea = 'A1:F' + end;
  }

  /* ---- DETAILED ESTIMATE: same layout as the NAMC compiled estimate ---- */
  const BODY = { bold: true, size: 14, center: true, middle: true };
  const YEL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
  de.views = [{ showGridLines: false, state: 'frozen', ySplit: 3, zoomScale: 70 }];
  const top = (r, text, h) => {
    de.mergeCells(r, 1, r, 11); const x = de.getCell(r, 1); x.value = text; x.font = { name: FONT, size: 14, bold: true }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let k = 1; k <= 11; k++) de.getCell(r, k).border = BOX;
    de.getRow(r).height = h;
  };
  top(1, 'Detailed Estimate for ', 31.2); top(2, model.title, 39.75); fit(de, 2, model.title, 150, 39.75, 19.5);
  [[1, 'Factor on JKSOR rates', +st.factorS], [2, 'Factor on Non-SOR rates', +st.factorN]].forEach(([r, t, v]) => {
    const a = de.getCell(r, 12), b = de.getCell(r, 13);
    a.value = t; a.font = { name: FONT, size: 9, bold: true }; b.value = v; b.numFmt = '0.0000'; b.font = { name: FONT, size: 13, bold: true };
    [a, b].forEach(x => { x.fill = YEL; x.border = BOX; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
  });
  put(de, 3, ['Sno.', , 'Description', 'Unit', 'Fact ', 'No ', 'Length', 'Width', 'Thickness', 'Qty', 'Rate ', 'Factor', 'Amount', 'Remarks / SOR Ref.'], Object.assign({}, BODY, { height: 36 }));
  const fmtM = [, , , , '0.####', '0.###', Q3, Q3, '0.####', Q];
  let r = 4; const at = {}, totals = [], blocks = [], secTotals = [];
  const blank = (h = 18) => { put(de, r, [], Object.assign({}, BODY, { height: h })); r++; };
  const lines = (t, chars) => String(t || '').split('\n').reduce((n, x) => n + wraps(x, chars), 0);
  secs.forEach((s, si) => {
    let first = r; secTotals[si] = [];
    put(de, r, [, , letter(si) + '.  ' + s.name], Object.assign({}, BODY, { height: 21.75 }));
    de.getCell(r, 3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }; fit(de, r, s.name, 48, 21.75, 19); r++;
    blank();
    s.items.forEach((x, xi) => {
      if (xi) first = r;
      put(de, r, [f(`IF(E${r}="-",(COUNTIF($E$4:E${r},"-")),"")`, x.sno), , x.desc, x.unit, '-', , , , , , , , , x.ref], BODY);
      de.getCell(r, 3).alignment = { horizontal: 'justify', vertical: 'middle', wrapText: true };
      de.getCell(r, 5).font = { name: FONT, size: 10, bold: true }; de.getCell(r, 14).font = { name: FONT, size: 12, bold: true };
      de.getRow(r).height = Math.min(405, Math.max(40, lines(x.desc, 42) * 19.2 + 6, lines(x.ref, 19) * 16 + 6)); r++;
      const s0 = r;
      x.rows.forEach(m => {
        let I = m.T, E_ = m.f;
        if (m.link === 'surplus') {
          const ex = items.filter(y => y.src && y.src.exc).map(y => 'J' + at[y.sno]), fl = items.filter(y => y.src && y.src.fill).map(y => 'J' + at[y.sno]);
          I = f((ex.join('+') || '0') + (fl.length ? '-(' + fl.join('+') + ')' : ''), c.surplus);
        } else if (m.link) I = f('J' + at[m.link], m.T);
        const q = E.rowQty(m);
        put(de, r, [, , m.d, x.unit, E_, m.n, m.L, m.W, I, f(`PRODUCT(E${r}:I${r})`, q)], Object.assign({}, BODY, { fmt: fmtM }));
        de.getCell(r, 3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true }; de.getCell(r, 3).font = { name: FONT, size: 13, bold: true };
        de.getRow(r).height = Math.max(25, lines(m.d, 46) * 17.5 + 6); r++;
      });
      blank();
      let K = x.rate;
      const key = x.t + x.code;
      if (!x.overridden && rateRef[key]) K = f(`'RATE ANALYSIS NON-SOR'!F${rateRef[key]}`, x.rate);
      const Lf = x.t === 'S' || x.t === 'B' || x.t === 'K' ? '$M$1' : '$M$2';
      put(de, r, [, , 'Total', x.unit, , , , , 'Total', f(`SUM(J${s0}:J${r - 2})`, x.qty), K, f(Lf, x.factor), f(`J${r}*K${r}*L${r}`, x.amount), x.overridden ? 'Rate entered by hand' : ''],
        Object.assign({}, BODY, { height: 22, fmt: [, , , , , , , , , Q, N2, '0.0000', INR] }));
      at[x.sno] = r; totals.push('M' + r); secTotals[si].push('M' + r); r++;
      blank(); blocks.push([first, r - 1]);
    });
  });
  const sumList = (list, pre = '') => { const out = []; for (let i = 0; i < list.length; i += 25) out.push('SUM(' + list.slice(i, i + 25).map(x => pre + x).join(',') + ')'); return out.join('+') || '0'; };
  const foot = r;
  const line2 = (label, value, fmt) => { put(de, r, [, , , , , , , label, , , , , value], Object.assign({}, BODY, { height: 22, fmt: [, , , , , , , , , , , , fmt] })); de.mergeCells(r, 8, r, 11); return r++; };
  const civ = line2('Total Cost of Civil Works (Rs.)', f(sumList(totals), c.civil), INR);
  line2('Say (Rs. in Lacs)', f(`ROUND(M${civ}/100000,2)`, E.round(c.civil / 1e5)), '0.00');
  r += 2;
  put(de, r, [, , 'Junior Engineer', , , , 'Assistant Executive Engineer', , , , 'Executive Engineer'], { bold: true, size: 14, center: true, middle: true, noBorder: true, height: 24 });
  de.mergeCells(r, 7, r, 9); de.mergeCells(r, 11, r, 13);
  const end = r; blocks.push([foot, end]);
  paginate(de, blocks, 3);
  de.pageSetup.printArea = 'A1:N' + end;

  /* ---- ABSTRACT: items by section, additions, contingencies, grand total in figures and words ---- */
  const ab = sheet(wb, 'ABSTRACT', [8, 46, 34, 24], '3:3', model.title, 100);
  ab.views = [{ showGridLines: false }];
  const abTop = (r, text, h) => { ab.mergeCells(r, 1, r, 4); const x = ab.getCell(r, 1); x.value = text; x.font = { name: FONT, size: 14, bold: true }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; for (let k = 1; k <= 4; k++) ab.getCell(r, k).border = BOX; ab.getRow(r).height = h; };
  abTop(1, 'Abstract of Cost for ', 28); abTop(2, model.title, 36); fit(ab, 2, model.title, 88, 36, 19.5);
  const AB = { bold: true, size: 13, middle: true };
  put(ab, 3, ['S.No', 'Description of work', , 'Amount (Rs.)'], Object.assign({}, AB, { center: true, height: 30 })); ab.mergeCells(3, 2, 3, 3);
  let q = 4; const s1 = q;
  secs.forEach((s, si) => {
    put(ab, q, [letter(si) + '.', s.name, , f(sumList(secTotals[si], "'DETAILED ESTIMATE'!"), s.items.reduce((a, x) => a + x.amount, 0))], Object.assign({}, AB, { height: 22, fmt: [, , , INR] }));
    ab.mergeCells(q, 2, q, 3); ab.getCell(q, 1).alignment = { horizontal: 'center', vertical: 'middle' }; ab.getCell(q, 2).alignment = { vertical: 'middle', wrapText: true }; fit(ab, q, s.name, 76, 22, 17); q++;
  });
  const arow = (label, value, bold, fill) => { put(ab, q, [, label, , value], { bold, size: 13, middle: true, fill, height: 22, fmt: [, , , INR] }); ab.mergeCells(q, 2, q, 3); ab.getCell(q, 2).alignment = { horizontal: 'right', vertical: 'middle', wrapText: true }; fit(ab, q, label, 76, 22, 17); return q++; };
  const abCiv = arow('Total of civil works (Rs.)', f(`SUM(D${s1}:D${q - 1})`, c.civil), true);
  const adds = [abCiv];
  c.abstract.slice(1).forEach(a => adds.push(arow(a[0] + ' (Rs.)', a[2] ? f(`D${abCiv}*${a[2]}%`, a[1]) : a[1])));
  const subT = adds.length > 1 ? arow('Sub total (Rs.)', f(adds.map(x => 'D' + x).join('+'), c.sub), true) : abCiv;
  const cont = arow(`Add contingencies @ ${+st.cont}% (Rs.)`, f(`D${subT}*${+st.cont}%`, c.cont));
  const gr = arow('GRAND TOTAL (Rs.)', f(`D${subT}+D${cont}`, c.grand), true, HEAD);
  arow('Say (Rs. in Lacs)', f(`ROUND(D${gr}/100000,2)`, E.round(c.grand / 1e5)), true, HEAD);
  const words = wordsFormula(wb, `'ABSTRACT'!D${gr}`, c.grand); words.result = E.words(c.grand);
  put(ab, q, [words], { bold: true, size: 13, middle: true, height: 24 }); ab.mergeCells(q, 1, q, 4); q++;
  q += 2; ab.getRow(q).height = 24;
  [['Junior Engineer', 1, 2, 'left'], ['Assistant Executive Engineer', 3, 3, 'center'], ['Executive Engineer', 4, 4, 'right']].forEach(([t, c1, c2, al]) => { if (c2 > c1) ab.mergeCells(q, c1, q, c2); const x = ab.getCell(q, c1); x.value = t; x.font = { name: FONT, size: 13, bold: true }; x.alignment = { horizontal: al, vertical: 'middle' }; });
  ab.pageSetup.printArea = 'A1:D' + q; ab.pageSetup.fitToPage = true; ab.pageSetup.fitToWidth = 1; ab.pageSetup.fitToHeight = 1;
  /* the estimate opens first, then its abstract, then the analysis */
  de.orderNo = 0; ab.orderNo = 1; if (ra) ra.orderNo = 2; wb.getWorksheet('WORDS').orderNo = 3;
  return wb;
};

root.exportExcel = async function (model, DB, name) {
  if (!root.ExcelJS) await new Promise((ok, no) => { const add = (src, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); };
    const cdn = () => add('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', () => no(new Error('Excel library did not load')));
    add('vendor/exceljs.min.js', cdn); });
  const buf = await E.workbook(root.ExcelJS, model, DB).xlsx.writeBuffer();
  await root.download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + '.xlsx');
};
})(typeof window !== 'undefined' ? window : globalThis);
