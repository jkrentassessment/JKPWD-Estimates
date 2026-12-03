/* JKPWD Estimates — Excel workbook in the compiled-estimate style, with live formulas */
(function (root) {
'use strict';
const E = root.Engine || require('./engine.js');
const FONT = 'Aptos Narrow', thin = { style: 'thin' }, BOX = { top: thin, left: thin, bottom: thin, right: thin };
const RS = '"₹ "#,##0.00', N2 = '#,##0.00', Q = '0.00', Q3 = '0.000';
const letter = i => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? Math.floor(i / 26) : '');
const f = (formula, result) => ({ formula, result: isFinite(result) ? result : 0 });

function sheet(wb, name, widths, landscape, titles) {
  const ws = wb.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  ws.columns = widths.map(width => ({ width }));
  if (titles) ws.pageSetup.printTitlesRow = titles;
  ws.headerFooter.oddFooter = '&R&P of &N';
  return ws;
}
function put(ws, r, vals, o = {}) {
  const row = ws.getRow(r);
  vals.forEach((v, i) => {
    const c = row.getCell(i + 1);
    if (v !== undefined && v !== null) c.value = v;
    c.font = { name: FONT, size: o.size || 11, bold: !!o.bold };
    c.alignment = { vertical: 'top', wrapText: true, horizontal: o.center ? 'center' : undefined };
    if (!o.noBorder) c.border = BOX;
    if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } };
    if (o.fmt && o.fmt[i]) c.numFmt = o.fmt[i];
  });
  if (o.height) row.height = o.height;
  return row;
}
function title(ws, r, text, n, size = 13) {
  ws.mergeCells(r, 1, r, n);
  const c = ws.getCell(r, 1); c.value = text; c.font = { name: FONT, size, bold: true }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const per = ws.columns.slice(0, n).reduce((a, x) => a + (x.width || 9), 0) * 11 / size; ws.getRow(r).height = String(text).split('\n').reduce((a, t) => a + Math.max(1, Math.ceil(t.length / per)), 0) * size * 1.45 + 3;
}
/* row height estimate so wrapped text shows in every spreadsheet program */
const fit = (ws, r, text, chars, min = 15) => { const lines = String(text || '').split('\n').reduce((a, s) => a + Math.max(1, Math.ceil(s.length / chars)), 0); ws.getRow(r).height = Math.min(400, Math.max(min, lines * 14.6)); };
function signatures(ws, r, cols) {
  ['Junior Engineer', 'Assistant Executive Engineer', 'Executive Engineer'].forEach((t, i) => { const c = ws.getCell(r, cols[i]); c.value = t; c.font = { name: FONT, size: 12, bold: true }; });
}
const nameOf = m => m.office ? m.title + '\n' + m.office : m.title;
const HEAD = 'FFDDEBE8', SEC = 'FFF2EEDF';

E.workbook = function (ExcelJS, model, DB) {
  const c = E.compute(model, DB), st = model.set;
  const wb = new ExcelJS.Workbook(); wb.creator = 'JKPWD ESTIMATES'; wb.calcProperties.fullCalcOnLoad = true;
  const secs = c.sections.filter(s => s.items.length), items = secs.flatMap(s => s.items);
  const dbm = Object.assign({}, DB, { market: Object.assign({}, DB.market, model.mr) });
  const de = sheet(wb, 'DETAILED ESTIMATE', [7.4, 3, 58, 7.3, 9.6, 7.4, 12.4, 11.4, 14.1, 14, 15, 11.8, 23, 24], true, '3:3');
  const used = t => [...new Set(items.filter(x => x.t === t).map(x => x.code))];
  const rateRef = {};

  /* ---- MARKET RATE ANALYSIS ---- */
  let ra = null, rr = 1; /* one sheet for every non-SOR analysis */
  const raSheet = () => { if (!ra) { ra = sheet(wb, 'RATE ANALYSIS NON-SOR', [34, 56, 14, 14, 13, 18], true); title(ra, 1, 'RATE ANALYSIS OF NON-SOR ITEMS', 6, 14); title(ra, 2, model.title, 6, 12); rr = 4; } return ra; };
  const nsCodes = used('N');
  const mrCodes = new Set(used('M'));
  nsCodes.forEach(k => (model.ns[k] || E.NS[k]).rows.forEach(r => { if (dbm.market[r[0]]) mrCodes.add(r[0]); }));
  if (mrCodes.size) {
    const ms = raSheet();
    let r = rr;
    mrCodes.forEach(code => {
      const m = dbm.market[code]; if (!m) return;
      ms.mergeCells(r, 1, r, 6); put(ms, r, [code + ': ' + m.d], { bold: true, fill: SEC }); fit(ms, r, code + ': ' + m.d, 130); r++;
      put(ms, r++, ['Source / supplier', 'Specification quoted', 'Price basis', 'Quoted (Rs.)', 'Weight', 'Amount incl. GST (Rs.)'], { bold: true, fill: HEAD, center: true });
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
      r++;
    });
    rr = r;
  }

  /* ---- analyses on Binder basic rates ---- */
  if (nsCodes.length) {
    const rs = raSheet();
    let r = rr;
    nsCodes.forEach(code => {
      const def = model.ns[code] || E.NS[code], a = E.analyse(def, dbm);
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
      r++;
    });
  }

  /* ---- DETAILED ESTIMATE ---- */
  title(de, 1, 'Detailed Estimate for', 9, 14);
  const lab = (a, t, v) => { const x = de.getCell(a); x.value = t; x.font = { name: FONT, bold: true }; x.alignment = { horizontal: 'right', wrapText: true }; };
  de.mergeCells('J1:L1'); lab('J1', 'Factor on JKSOR rates'); de.mergeCells('J2:L2'); lab('J2', 'Factor on Non-SOR rates');
  [['M1', +st.factorS], ['M2', +st.factorN]].forEach(([a, v]) => { const x = de.getCell(a); x.value = v; x.numFmt = '0.0000'; x.font = { name: FONT, bold: true }; x.border = BOX; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }; });
  title(de, 2, nameOf(model), 9, 12);
  put(de, 3, ['Sno.', '', 'Description', 'Unit', 'Fact', 'No', 'Length', 'Width', 'Thickness', 'Qty', 'Rate', 'Factor', 'Amount', 'Remarks / SOR Ref.'], { bold: true, center: true, fill: HEAD });
  const fmtM = [, , , , '0.####', '0.###', Q3, Q3, '0.####', Q];
  let r = 4; const at = {}, totals = [];
  secs.forEach((s, si) => {
    de.mergeCells(r, 3, r, 14); put(de, r, [letter(si) + '.', , s.name], { bold: true, fill: SEC }); r++;
    s.items.forEach(x => {
      const hr = r;
      de.mergeCells(r, 2, r, 3);
      put(de, r, [f(`IF(E${r}="-",(COUNTIF($E$4:E${r},"-")),"")`, x.sno), x.desc, , x.unit, '-', , , , , , , , , x.ref], { bold: false });
      fit(de, r, x.desc, 66); r++;
      const s0 = r;
      x.rows.forEach(m => {
        let I = m.T, E_ = m.f;
        if (m.link === 'surplus') {
          const ex = items.filter(y => y.src && y.src.exc).map(y => 'J' + at[y.sno]), fl = items.filter(y => y.src && y.src.fill).map(y => 'J' + at[y.sno]);
          I = f((ex.join('+') || '0') + (fl.length ? '-(' + fl.join('+') + ')' : ''), c.surplus);
        } else if (m.link) I = f('J' + at[m.link], m.T);
        const q = E.rowQty(m);
        put(de, r, [, , m.d, x.unit, E_, m.n, m.L, m.W, I, f(`PRODUCT(E${r}:I${r})`, q)], { fmt: fmtM }); fit(de, r, m.d, 58); r++;
      });
      put(de, r++, [, , , , , , , , , , , , , ]);
      let K = x.rate;
      const key = x.t + x.code;
      if (!x.overridden && rateRef[key]) K = f(`'RATE ANALYSIS NON-SOR'!F${rateRef[key]}`, x.rate);
      const Lf = x.t === 'S' || x.t === 'B' || x.t === 'K' ? '$M$1' : '$M$2';
      put(de, r, [, , 'Total', x.unit, , , , , 'Total', f(`SUM(J${s0}:J${r - 1})`, x.qty), K, f(Lf, x.factor), f(`J${r}*K${r}*L${r}`, x.amount), x.overridden ? 'Rate entered by hand' : ''], { bold: true, fmt: [, , , , , , , , , Q, N2, '0.0000', N2] });
      at[x.sno] = r; totals.push('M' + r); r++;
    });
  });
  const sumList = list => { const out = []; for (let i = 0; i < list.length; i += 25) out.push('SUM(' + list.slice(i, i + 25).join(',') + ')'); return out.join('+') || '0'; };
  const tl = (label, value, bold) => { de.mergeCells(r, 3, r, 12); put(de, r, [, , label, , , , , , , , , , value], { bold, fmt: [, , , , , , , , , , , , N2] }); return r++; };
  const civ = tl('Total of items above (Rs.)', f(sumList(totals), c.civil), true);
  const adds = [civ];
  c.abstract.slice(1).forEach(a => adds.push(tl(a[0] + ' (Rs.)', a[2] ? f(`M${civ}*${a[2]}%`, a[1]) : a[1])));
  const subT = adds.length > 1 ? tl('Sub total (Rs.)', f(adds.map(x => 'M' + x).join('+'), c.sub), true) : civ;
  const cont = tl(`Add contingencies @ ${+st.cont}% (Rs.)`, f(`M${subT}*${+st.cont}%`, c.cont));
  const gr = tl('GRAND TOTAL (Rs.)', f(`M${subT}+M${cont}`, c.grand), true);
  tl('Say (Rs. in Lacs)', f(`ROUND(M${gr}/100000,2)`, E.round(c.grand / 1e5)), true);
  signatures(de, r + 4, [3, 9, 13]);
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
