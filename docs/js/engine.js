/* JKPWD Estimates — calculation engine (no DOM). */
(function (root) {
'use strict';
const E = {};
const round = (x, d = 2) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };
E.round = round;

/* ---------- lengths: metres by default, also 11'6", 12ft, 230mm, 23cm ---------- */
E.len = function (v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"');
  if (!s) return NaN;
  let m = s.match(/^(\d*\.?\d+)\s*(?:'|ft|feet)\s*-?\s*(?:(\d*\.?\d+)\s*(?:"|in|inch(?:es)?)?)?$/);
  if (m) return (+m[1]) * 0.3048 + (+(m[2] || 0)) * 0.0254;
  m = s.match(/^(\d*\.?\d+)\s*(mm|cm|m|"|in)?$/);
  if (!m) return NaN;
  return +m[1] * ({ mm: 0.001, cm: 0.01, m: 1, '"': 0.0254, in: 0.0254 }[m[2] || 'm']);
};
E.lenList = v => String(v ?? '').split(/[,;+]+/).map(s => s.trim()).filter(Boolean).map(E.len);

/* ---------- non-SOR items analysed from Binder (Analysis of Rates 2022) basic rates ---------- */
E.NS = {
  'NS-1': { d: 'Providing and laying dry stone soling (hard core) 150 mm thick, hand packed, interstices filled with fine sand, watered, rammed and consolidated under floors, complete.', u: 'cum', per: 1,
    rows: [['1236', 1.1], ['0983', 0.15], ['0114', 0.5], ['0125', 0.1], ['0101', 0.02], ['9999', 1.5, 'Sundries', 2.5]] },
  'NS-2': { d: 'Providing and placing hand packed stone filter media behind retaining / breast walls with nallah boulders, complete.', u: 'cum', per: 1,
    rows: [['1156', 1.0], ['0114', 0.6], ['0115', 0.4], ['9999', 1.5, 'Sundries', 2.5]] },
  'NS-3': { d: 'Supplying and stacking at site quarry stone boulders of nominal size 225 mm for filling wire crates, complete.', u: 'cum', per: 1,
    rows: [['1155', 1.0]] },
  'NS-4': { d: 'Supplying at site G.I. wire (adopted at the basic rate of G.I. wire mesh, code 1217) for weaving wire crates, including 5% wastage.', u: 'kg', per: 1,
    rows: [['1217', 1.05]] }
};
E.analyse = function (def, db) {
  const rows = def.rows.map(r => {
    const code = String(r[0]); let desc = r[2], rate = r[3], unit = r[4];
    if (code === '9999') { desc = desc || 'Sundries'; unit = '1 time'; rate = rate ?? 2.5; }
    else if (/^(MR|OM)-/.test(code)) { const m = db.market[code]; desc = desc || (m && m.d); rate = rate ?? (m && m.r); unit = unit || (m && m.u); }
    else if (db.basic[code]) { const b = db.basic[code]; desc = desc || b[1]; rate = rate ?? b[3]; unit = unit || b[2]; }
    return { code, desc: desc || '', unit: unit || '', qty: +r[1] || 0, rate: +rate || 0, amount: (+r[1] || 0) * (+rate || 0) };
  });
  const W = rows.reduce((a, r) => a + r.amount, 0), water = W * 0.01, X = W + water, gst = X * 0.1405, Y = X + gst,
    cpoh = Y * 0.15, Z = Y + cpoh, cess = Z * 0.01, total = Z + cess, per = def.per || 1;
  return { rows, W, water, X, gst, Y, cpoh, Z, cess, total, per, rate: round(Math.round(total / per / 0.05) * 0.05) };
};

/* ---------- row / item helpers ---------- */
const R = (d, n, L, W, T, f) => ({ d, f: f ?? null, n: n ?? null, L: L ?? null, W: W ?? null, T: T ?? null });
E.R = R;
E.rowQty = r => { const has = x => x !== null && x !== '' && x !== undefined, v = [r.f, r.n, r.L, r.W, r.T].filter(has); return [r.n, r.L, r.W, r.T].some(has) ? v.reduce((a, x) => a * (+x || 0), 1) : 0; };
const ded = (d, n, L, W, T) => R('Deduct ' + d, n, L, W, T, -1);
function Builder() {
  const secs = []; let cur;
  const api = {
    secs,
    sec(name) { cur = { name, items: [] }; secs.push(cur); },
    add(t, code, short, rows, extra) {
      rows = rows.filter(r => r && Math.abs(E.rowQty(r)) > 1e-9);
      if (!rows.length) return null;
      const it = Object.assign({ t, code, short, rows }, extra || {}); cur.items.push(it); return it;
    },
    S(code, short, rows, x) { return api.add('S', code, short, rows, x); },
    N(code, short, rows, x) { return api.add('N', code, short, rows, x); },
    M(code, short, rows, x) { return api.add('M', code, short, rows, x); }
  };
  return api;
}

/* ---------- common choices ---------- */
const SOIL = [['1', 'All kinds of soil'], ['2', 'Ordinary rock'], ['3', 'Hard rock (blasting)']];
const EXC = [['man', 'Manual (trenches)'], ['mech', 'Mechanical (excavator)']];
const PCC = [['4.4.8', 'CC 1:5:10'], ['4.4.7', 'CC 1:4:8'], ['4.4.6', 'CC 1:3:6 (40 mm)'], ['4.4.5', 'CC 1:3:6 (20 mm)'], ['4.4.3', 'CC 1:2:4']];
const MIX = [['nom', 'Nominal mix 1:1½:3'], ['m25', 'Design mix M-25'], ['m30', 'Design mix M-30']];
const BRICK = [['6.1.5', 'Cement mortar 1:6'], ['6.1.4', 'Cement mortar 1:4'], ['6.1.1', 'Cement lime mortar 1:1:6']];
const STONE = [['Quarry stone', 'Quarry stone'], ['Nallah stone', 'Nallah stone']];
function excavate(b, p, short, rows, depth) {
  const s = p.soil || '1', deep = depth > 1.5 ? (depth - 1.5) / depth : 0;
  if (p.exc === 'mech') b.S(s === '1' ? '2.9.1' : s === '2' ? '2.9.2' : '2.9.3', short + ' (mechanical)', rows, { exc: 1 });
  else b.S('2.8.' + s + ' [lead ' + (p.exlead || '50') + ' m]', short + ' (manual)', rows, { exc: 1 });
  if (deep > 0) b.S(s === '1' ? '2.10.1' : '2.10.2', 'Extra for additional lift in excavation (below 1.5 m)',
    rows.map(r => Object.assign({}, r, { T: round(r.T * deep, 3), d: r.d + ' - portion below 1.5 m' })));
}
function conc(b, p, member, level, short, rows) {
  const mix = p.mix || 'nom';
  if (mix === 'nom') {
    const code = { footing: '5.1.2', wall: '5.2.2', column: '5.2.2', beam: '5.3.1', slab: '5.3.1' }[member];
    return b.S(code, 'RCC 1:1½:3 ' + short, rows);
  }
  const base = level === 'plinth' ? '5.34.1' : '5.34.2';
  b.S(base, 'RCC M-25 design mix ' + short, rows);
  if (mix === 'm30') b.S('5.35.1', 'Extra for M-30 grade ' + short, rows);
}
const steelRows = list => list.map(([d, vol, kg]) => R(d + ' : concrete cum x steel kg/cum', 1, round(vol, 3), round(kg, 1)));
const steel = (b, level, short, list) => b.S(level === 'plinth' ? '5.22.6' : '5.22A.6', short, steelRows(list));
const vol = rows => rows.reduce((a, r) => a + E.rowQty(r), 0);
const F = (k, label, def, type, x) => Object.assign({ k, label, def, type: type || 'len' }, x || {});
const NUM = (k, label, def, x) => F(k, label, def, 'num', x);
const SEL = (k, label, opts, def, x) => F(k, label, def ?? opts[0][0], 'sel', Object.assign({ opts }, x));
const CHK = (k, label, def, x) => F(k, label, def, 'check', x);
const excFields = [SEL('exc', 'Excavation by', EXC), SEL('soil', 'Soil / strata', SOIL), SEL('exlead', 'Disposal lead (manual excavation)', [['1', '1 m'], ['25', '25 m'], ['50', '50 m']], '50', { show: p => p.exc !== 'mech' })];

/* =====================================================================
   BUILDINGS
   ===================================================================== */
const openFields = [
  NUM('doors', 'Doors per storey (blank = one per room)', '', { opt: 1 }),
  F('dw', 'Door width', '1.0'), F('dh', 'Door height', '2.1'),
  NUM('wins', 'Windows per storey (blank = two per room)', '', { opt: 1 }),
  F('ww', 'Window width', '1.5'), F('wh', 'Window height', '1.35'),
  SEL('shutter', 'Door shutters', [['9.6.5 [35 mm]', 'Panelled, 2nd class kail 35 mm'], ['9.22.1 [35 mm]', 'Flush door, commercial ply 35 mm'], ['9.21.1 [35 mm]', 'Flush door, teak veneer 35 mm'], ['9.6.3 [35 mm]', 'Panelled, 2nd class deodar 35 mm']]),
  SEL('window', 'Windows', [['upvc', 'uPVC sliding with wire mesh + 5 mm glass'], ['9.10.5 [35 mm]', 'Wooden glazed, 2nd class kail 35 mm'], ['9.10.3 [35 mm]', 'Wooden glazed, 2nd class deodar 35 mm']]),
  SEL('frame', 'Wooden frames', [['9.1.6', '2nd class kail wood'], ['9.1.4', '2nd class deodar wood'], ['9.1.8', 'Treated hollock wood']])
];
const finishFields = [
  SEL('floor', 'Room flooring', [['11.52.2', 'Vitrified tiles 600x600'], ['11.50.2', 'Ceramic glazed tiles'], ['11.3.2', 'CC 1:2:4 flooring 40 mm'], ['11.3.3', 'CC 1:2:4 flooring 50 mm']]),
  SEL('iplaster', 'Internal plaster', [['13.1.1', '12 mm CM 1:4'], ['13.1.2', '12 mm CM 1:6']]),
  SEL('ipaint', 'Internal wall finish', [['putty', 'Wall putty + acrylic emulsion'], ['13.50', 'Oil bound washable distemper'], ['13.51', 'Acrylic distemper'], ['none', 'Plaster only']]),
  SEL('epaint', 'External finish', [['13.55', 'Acrylic exterior paint'], ['13.53', 'Water proof cement paint'], ['none', 'Plaster only']]),
  F('dado', 'Dado height in toilets', '2.1'),
  F('pp', 'Plinth protection width (0 = none)', '0.9')
];
const roofFields = [
  SEL('roof', 'Roof type', [['cgi', 'RCC slab + CGI sheet roof on timber truss'], ['flat', 'RCC flat slab with parapet'], ['cgionly', 'CGI sheet roof on timber truss + timber ceiling (no top slab)']]),
  F('rise', 'CGI roof rise (ridge above eaves)', '1.5', 'len', { show: p => p.roof !== 'flat' }),
  F('over', 'Eaves overhang', '0.6', 'len', { show: p => p.roof !== 'flat' }),
  SEL('truss', 'Truss & purlins', [['9.3.1', 'Timber - 2nd class kail'], ['9.3.2', 'Timber - 1st class budloo / fir'], ['10.16.3', 'Tubular steel']], '9.3.1', { show: p => p.roof !== 'flat' }),
  NUM('trkg', 'Steel in roof frame (kg per sqm of plan)', 14, { show: p => p.roof !== 'flat' && p.truss === '10.16.3' }),
  SEL('sheet', 'Sheet gauge', [['12.1.5', '0.63 mm G.S. sheet'], ['12.1.4', '0.80 mm G.S. sheet'], ['12.1.6', '0.50 mm G.S. sheet']], '12.1.5', { show: p => p.roof !== 'flat' }),
  F('parapet', 'Parapet height', '0.9', 'len', { show: p => p.roof === 'flat' })
];
const serviceFields = [
  NUM('toilets', 'Toilets per storey', 1), NUM('toiletA', 'Floor area of one toilet (sqm)', 3.6)
];

/* Roof, openings, finishes — shared by both building types */
function openings(b, p, g) {
  const nd = g.doors, nw = g.wins, S = g.storeys, dw = g.dw, dh = g.dh, ww = g.ww, wh = g.wh;
  b.sec('DOORS, WINDOWS & HARDWARE');
  const frames = [R('Door frames: jambs + head (75 x 100 mm)', nd * S, round(2 * dh + dw + 0.2), 0.075, 0.1)];
  if (p.window !== 'upvc') frames.push(R('Window frames (75 x 100 mm), 3 verticals + 2 horizontals', nw * S, round(3 * wh + 2 * ww + 0.2), 0.075, 0.1));
  b.S(p.frame, 'Wooden frames', frames);
  b.S(p.shutter, 'Door shutters', [R('Doors', nd * S, round(dw - 0.1, 3), round(dh - 0.05, 3))]);
  if (p.window === 'upvc') {
    b.S('9.149D.4', 'uPVC three track sliding windows with SS wire mesh', [R('Windows', nw * S, ww, wh)]);
    b.S('22.3.2', 'Glass panes 5 mm float', [R('Windows - two glazed panels (2/3 of area)', nw * S, ww, wh, null, 0.667)]);
  } else b.S(p.window, 'Wooden glazed window shutters', [R('Windows', nw * S, round(ww - 0.15, 3), round(wh - 0.15, 3))]);
  b.S('9.52', 'Hold fasts', [R('Doors @ 6', nd * S, 6), p.window !== 'upvc' ? R('Windows @ 4', nw * S, 4) : null]);
  b.S('9.54.1', 'M.S. butt hinges 125 mm', [R('Doors @ 3', nd * S, 3), p.window !== 'upvc' ? R('Windows @ 6', nw * S, 6) : null]);
  b.S('9.102.1', 'Aluminium handles 125 mm', [R('Doors @ 2', nd * S, 2), p.window !== 'upvc' ? R('Windows @ 2', nw * S, 2) : null]);
  b.S('9.99.2', 'Aluminium tower bolts 250 mm', [R('Doors @ 1', nd * S, 1), p.window !== 'upvc' ? R('Windows @ 2', nw * S, 2) : null]);
  b.S('9.105', 'Mortice latch and lock', [R('Doors', nd * S, 1)]);
  const wood = [R('Door shutters, both faces (x 1.2 for panelling)', nd * S, dw, dh, null, 2.4), R('Door frames, exposed girth', nd * S, round(2 * dh + dw), 0.3)];
  if (p.window !== 'upvc') wood.push(R('Wooden windows, both faces incl. frames', nw * S, ww, wh, null, 1.8));
  b.S('13.58.1', 'Priming coat on wood work', wood);
  b.S('13.70.1', 'Synthetic enamel paint on wood work', wood);
}
function cgiRoof(b, p, L, B) {
  const o = E.len(p.over), rise = E.len(p.rise), Lr = L + 2 * o, Br = B + 2 * o, slope = Math.sqrt((Br / 2) ** 2 + rise ** 2);
  b.sec('ROOFING (CGI SHEET ON TIMBER TRUSS)');
  const nT = Math.ceil(L / 2.4) + 1, nP = 2 * (Math.ceil(slope / 0.9) + 1);
  const tim = [
    R('Truss tie beams 100 x 150', nT, round(Br), 0.1, 0.15), R('Truss principal rafters 100 x 125', nT * 2, round(slope), 0.1, 0.125),
    R('King post, struts & braces 100 x 100 (length approx. 2.5 x rise + span/4)', nT, round(2.5 * rise + Br / 4), 0.1, 0.1),
    R('Purlins 75 x 100 @ 0.9 m c/c', nP, round(Lr), 0.075, 0.1), R('Ridge piece 50 x 175', 1, round(Lr), 0.05, 0.175),
    R('Wall plates 100 x 75', 2, round(L), 0.1, 0.075)
  ];
  if (p.truss === '10.16.3') b.S('10.16.3', 'Tubular steel trusses & purlins', [R('Plan area incl. overhang x kg/sqm', 1, round(Lr), round(Br), null, +p.trkg || 14)], { frame: 1 });
  else b.S(p.truss || '9.3.1', 'Timber trusses, purlins & wall plates', tim, { frame: 1 });
  b.S(p.sheet, 'Corrugated G.S. sheet roofing', [R('Two slopes', 2, round(Lr), round(slope))]);
  b.S(p.sheet === '12.1.4' ? '12.4.1' : p.sheet === '12.1.6' ? '12.4.3' : '12.4.2', 'G.S. sheet ridge', [R('Ridge', 1, round(Lr))]);
  b.S(p.sheet === '12.1.4' ? '12.7.1' : '12.7.2', 'G.S. sheet eaves gutter', [R('Both eaves', 2, round(Lr))]);
  b.S('13.61', 'Painting on G.S. sheets', [R('Two slopes', 2, round(Lr), round(slope))]);
  b.S(p.sheet, 'G.S. sheet to gable ends', [R('Two gable triangles', 2, round(Br), round(rise), null, 0.5)]);
}
function finishes(b, p, g) {
  const { storeys: S, h, ts, rooms, extLen, extH, nd, nw, dw, dh, ww, wh } = g;
  const nT = Math.min(+p.toilets || 0, rooms.length ? 99 : 0), tA = +p.toiletA || 0, tSide = Math.sqrt(tA), dado = E.len(p.dado);
  b.sec('FLOORING, DADO & EXTERNAL WORKS');
  const fl = rooms.map(r => R(r.name, S * (r.n || 1), r.L, r.B));
  if (nT && tA) fl.push(ded('toilet floors (tiled separately)', S * nT, round(tA), 1));
  b.S(p.floor, 'Flooring in rooms', fl);
  if (p.floor === '11.52.2') b.S('11.56.2', 'Vitrified tile skirting 100 mm', rooms.map(r => R(r.name + ' - perimeter x 0.10', S * (r.n || 1), round(2 * (r.L + r.B)), null, 0.1)));
  if (nT && tA) {
    b.S('11.50.2', 'Ceramic tile flooring in toilets', [R('Toilets', S * nT, round(tA), 1)]);
    b.S('8.31', 'Glazed wall tile dado in toilets', [R('Toilets - perimeter x dado height', S * nT, round(4 * tSide), null, dado), ded('door opening', S * nT, 0.75, null, Math.min(dado, 2.1))]);
    b.S('23.5', 'Water proofing in toilet floors', [R('Toilet floors + 25% upturn', S * nT, round(tA), 1, null, 1.25)]);
  }
  if (g.verA) b.S(p.floor === '11.52.2' ? '11.50.2' : p.floor, 'Verandah flooring', [R('Verandah', S, g.verL, g.verW)]);
  const pp = E.len(p.pp) || 0;
  if (pp) {
    b.S('4.24', 'Plinth protection 50 mm', [R('Around building', 1, round(extLen + 4 * pp), pp)]);
  }
  b.sec('PLASTERING & PAINTING');
  const inner = rooms.map(r => R(r.name + ' - walls (perimeter x height)', S * (r.n || 1), round(2 * (r.L + r.B)), null, h));
  inner.push(ded('doors (both faces)', nd * S, dw, null, dh), ded('door faces on second side', nd * S, dw, null, dh), ded('windows', nw * S, ww, null, wh));
  if (nT && tA) inner.push(R('Toilet partition walls, both faces above dado', S * nT, round(4 * tSide), null, round(Math.max(h - dado, 0))));
  b.S(p.iplaster, 'Internal plaster', inner);
  const ceil = rooms.map(r => R(r.name + ' - ceiling', S * (r.n || 1), r.L, r.B));
  if (p.roof === 'cgionly') ceil.forEach(r => r.n = (S - 1) * (r.n / S));
  b.S('5.23', 'Ceiling plaster 6 mm on RCC', ceil);
  if (p.roof === 'cgionly') b.S('12.34.5', 'Timber plank ceiling (top storey)', rooms.map(r => R(r.name, r.n || 1, r.L, r.B)));
  const ext = [R('External faces incl. plinth', 1, round(extLen), null, round(extH)), ded('windows', nw * S, ww, null, wh)];
  if (p.roof === 'flat') ext.push(R('Parapet - inner face and top', 1, round(extLen), null, round(E.len(p.parapet) + 0.23)));
  b.S('13.4.1', 'External plaster 12 mm CM 1:4 (coarse sand)', ext);
  const allIn = inner.concat(ceil);
  if (p.ipaint === 'putty') { b.S('13.88.2', 'Wall putty 2 mm', allIn); b.S('13.69', 'Acrylic emulsion paint', allIn); }
  else if (p.ipaint !== 'none') b.S(p.ipaint, 'Distemper on walls and ceilings', allIn);
  if (p.epaint !== 'none') b.S(p.epaint, 'External painting', ext);
  if (nT) {
    b.sec('SANITARY FITTINGS (toilets)');
    b.S('18.2.1', 'European W.C. with cistern', [R('Toilets', S * nT, 1)]);
    b.S('18.7.2', 'Wash basin with fittings', [R('Toilets', S * nT, 1)]);
  }
}
function stairs(b, p, S, h, ts) {
  const flights = S - 1 + (p.roof === 'flat' ? 1 : 0); if (flights < 1 || !CHKv(p.stair)) return 0;
  const rise = h + ts, going = rise / 0.17 * 0.27, sw = 1.2, incl = Math.sqrt((going / 2) ** 2 + (rise / 2) ** 2);
  const rows = [
    R('Waist slabs, 2 flights per floor', flights * 2, round(incl), sw, 0.15), R('Steps (half triangle)', flights * Math.round(rise / 0.17), sw, 0.27, 0.085),
    R('Mid landings', flights, round(2 * sw + 0.1), sw, 0.15)
  ];
  b.sec('STAIRCASE');
  conc(b, p, 'slab', 'above', 'in staircase', rows);
  b.S('5.9.7', 'Shuttering - stairs', [R('Flight soffits', flights * 2, round(incl), sw), R('Risers', flights * Math.round(rise / 0.17), sw, 0.17)]);
  b.S('5.9.3', 'Shuttering - landings', [R('Mid landings', flights, round(2 * sw + 0.1), sw)]);
  steel(b, 'above', 'Reinforcement in staircase', [['Staircase', vol(rows), +p.kgStair]]);
  b.S('10.25.2', 'M.S. stair railing (18 kg per m)', [R('Flights (length x kg/m)', flights * 2, round(incl), 18)]);
  return vol(rows);
}
const CHKv = v => v === true || v === 'true' || v === 1 || v === 'on';

const loadBearing = {
  id: 'lb', name: 'Building – Load bearing', icon: 'house', blurb: 'Residential, school, office or health blocks with brick or stone masonry walls and seismic bands.',
  groups: [
    { title: 'Rooms (internal sizes)', fields: [
      F('xs', 'Room lengths along the front', '4.0, 4.0, 4.0', 'list', { help: 'One value per room, comma separated. e.g. 4, 3.5, 4  or  13\', 11\'6"' }),
      F('ys', 'Room widths front to back', '3.6', 'list', { help: 'One value per row of rooms. Two values = two rows.' }),
      F('ver', 'Front verandah width (0 = none)', '2.0'),
      NUM('storeys', 'Number of storeys', 1), ...serviceFields] },
    { title: 'Heights, walls & slab', fields: [
      F('ph', 'Plinth height above ground', '0.6'), F('h', 'Room height (floor to ceiling)', '3.2'),
      F('ts', 'Slab thickness', '0.125'), SEL('twall', 'Wall thickness', [['0.23', '230 mm (9")'], ['0.345', '345 mm (13½")']]),
      SEL('mortar', 'Brick work mortar', BRICK), CHK('band', 'Seismic bands at plinth, sill, lintel and roof level', true), CHK('stair', 'Include RCC staircase', true) ] },
    { title: 'Foundation', fields: [
      ...excFields, F('fd', 'Foundation depth below ground', '0.9'), F('fw', 'Foundation bed width', '0.9'),
      SEL('pcc', 'Foundation bed concrete', PCC), F('pcct', 'Bed concrete thickness', '0.15'),
      SEL('fmat', 'Foundation & plinth masonry', [['brick', 'Brick work (stepped)'], ['stone', 'Random rubble stone masonry']]),
      SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.fmat === 'stone' }) ] },
    { title: 'Roof', fields: roofFields },
    { title: 'Doors & windows', fields: openFields },
    { title: 'Finishes', fields: finishFields },
    { title: 'RCC grade & steel', adv: 1, fields: [SEL('mix', 'Concrete mix', MIX), NUM('kgSlab', 'Steel in slab (kg/cum)', 80), NUM('kgBand', 'Steel in bands & lintels (kg/cum)', 90), NUM('kgStair', 'Steel in stairs (kg/cum)', 100), NUM('kgCol', 'Steel in verandah columns & beam (kg/cum)', 140)] }
  ],
  build(p) {
    const b = Builder();
    const xs = E.lenList(p.xs), ys = E.lenList(p.ys), nx = xs.length, ny = ys.length, t = +p.twall, S = Math.max(1, Math.round(+p.storeys || 1));
    const h = E.len(p.h), ph = E.len(p.ph), ts = E.len(p.ts), v = E.len(p.ver) || 0, fd = E.len(p.fd), fw = E.len(p.fw), pcct = E.len(p.pcct);
    const sx = xs.reduce((a, x) => a + x, 0), sy = ys.reduce((a, x) => a + x, 0), L = sx + (nx + 1) * t, B = sy + (ny + 1) * t;
    const rooms = []; ys.forEach((y, j) => xs.forEach((x, i) => rooms.push({ name: 'Room ' + (j * nx + i + 1) + ' (' + round(x) + ' x ' + round(y) + ')', L: x, B: y })));
    const nr = rooms.length, nd = p.doors === '' || p.doors == null ? nr : +p.doors, nw = p.wins === '' || p.wins == null ? 2 * nr : +p.wins;
    const dw = E.len(p.dw), dh = E.len(p.dh), ww = E.len(p.ww), wh = E.len(p.wh);
    /* centre-line style rows for any strip of width w along all walls */
    const strip = (w, T, pre, trench) => {
      const rows = [R(pre + ' - walls parallel to front', ny + 1, round(L - t + w, 3), w, T)];
      ys.forEach((y, j) => rows.push(R(pre + ' - cross walls, row ' + (j + 1), nx + 1, round(y + t - w, 3), w, T)));
      return rows;
    };
    const wallRows = (T, pre, no = 1) => {
      const rows = [R(pre + ' - walls parallel to front', (ny + 1) * no, round(L, 3), t, T)];
      ys.forEach((y, j) => rows.push(R(pre + ' - cross walls, row ' + (j + 1), (nx + 1) * no, y, t, T)));
      return rows;
    };
    b.sec('EARTH WORK');
    const exr = strip(fw, fd, 'Foundation trench');
    if (v) exr.push(R('Verandah column pits', nx + 1, 1.0, 1.0, fd));
    excavate(b, p, 'Excavation in foundation', exr, fd);

    b.sec('FOUNDATION & PLINTH');
    const pr = strip(fw, pcct, 'Foundation bed');
    if (v) pr.push(R('Under verandah columns', nx + 1, 1.0, 1.0, pcct));
    b.S(p.pcc, 'Concrete bed in foundation', pr);
    const hm = round(fd - pcct, 3); let belowVol;
    let mas;
    if (p.fmat === 'stone') {
      const w1 = Math.max(0.6, t + 0.15), w2 = Math.max(0.45, t);
      mas = strip(w1, hm, 'Footing').concat(strip(w2, ph, 'Plinth wall'));
      b.S('7.1.1 [' + p.stone + ']', 'Random rubble masonry in CM 1:6 (foundation & plinth)', mas);
      belowVol = vol(strip(w1, hm, ''));
    } else {
      const s1 = Math.min(0.3, hm), s2 = round(hm - s1, 3), w1 = Math.max(0.575, t + 0.23), w2 = Math.max(0.46, t + 0.115), wpl = Math.max(0.345, t);
      mas = strip(w1, s1, 'First footing').concat(strip(w2, s2, 'Second footing'), strip(wpl, ph, 'Plinth wall'));
      b.S(p.mortar, 'Brick work in foundation & plinth', mas);
      belowVol = vol(strip(w1, s1, '')) + vol(strip(w2, s2, ''));
    }
    const fill = [R('Trench excavation', 1, round(vol(strip(fw, fd, '')), 3)), ded('foundation bed', 1, round(vol(strip(fw, pcct, '')), 3)), ded('masonry below ground', 1, round(belowVol, 3))];
    const fillT = round(Math.max(ph - 0.15 - 0.1 - 0.05, 0), 3);
    if (fillT) rooms.forEach(r => fill.push(R('Plinth filling - ' + r.name, 1, r.L, r.B, fillT)));
    if (fillT && v) fill.push(R('Plinth filling - verandah', 1, round(L), v, fillT));
    b.S('2.11', 'Filling in trenches and plinth', fill, { fill: 1 });
    const sol = rooms.map(r => R(r.name, 1, r.L, r.B, 0.15)); if (v) sol.push(R('Verandah', 1, round(L), v, 0.15));
    b.N('NS-1', 'Dry stone soling 150 mm under floors', sol);
    b.S('4.4.8', 'CC 1:5:10 sub-base 100 mm under floors', sol.map(r => Object.assign({}, r, { T: 0.1 })));
    if (!CHKv(p.band)) b.S('4.17', 'Damp proof course 40 mm', wallRows(null, 'DPC'));

    /* superstructure */
    const bands = CHKv(p.band), bt = 0.15;
    b.sec('SUPERSTRUCTURE MASONRY');
    const bw = wallRows(h, 'All storeys', S);
    bw.push(ded('doors', nd * S, dw, t, dh), ded('windows', nw * S, ww, t, wh));
    const lintelVol = (nd * S * (dw + 0.3) + nw * S * (ww + 0.3)) * t * bt;
    const wl = (ny + 1) * L + (nx + 1) * sy;
    if (bands) { bw.push(ded('sill (0.10) & lintel (0.15) bands', S, round(wl, 2), t, 0.25)); }
    else bw.push(ded('lintels', 1, round(lintelVol / t / bt, 2), t, bt));
    if (p.roof === 'flat') bw.push(R('Parapet', 1, round(2 * (L + B + v) - 4 * 0.23), 0.23, E.len(p.parapet)));
    b.S(p.mortar, 'Brick work in superstructure', bw);
    b.S('6.4', 'Extra for brick work in superstructure', bw);
    const nT = +p.toilets || 0, tSide = Math.sqrt(+p.toiletA || 0);
    if (nT) {
      const tr = [R('Toilet partition walls (two sides per toilet)', S * nT, round(2 * tSide), null, h), ded('toilet doors', S * nT, 0.75, null, 2.1)];
      b.S('6.15.1', 'Half brick partition walls', tr); b.S('6.16', 'Extra for half brick work in superstructure', tr);
    }

    /* RCC */
    b.sec('RCC WORK');
    const topSlabs = p.roof === 'cgionly' ? S - 1 : S;
    const slab = topSlabs ? [R('Floor / roof slab' + (v ? ' incl. verandah' : ''), topSlabs, round(L), round(B + v), ts)] : [];
    if (topSlabs) conc(b, p, 'slab', 'above', 'in slabs', slab);
    const bandRows = [];
    if (bands) {
      bandRows.push(...wallRows(0.1, 'Plinth band'), ...wallRows(0.1, 'Sill band', S), ...wallRows(bt, 'Lintel band', S));
      if (p.roof === 'cgionly') bandRows.push(...wallRows(bt, 'Roof (eaves) band', 1));
      bandRows.forEach(r => { if (/Sill band|Plinth band/.test(r.d)) r.T = 0.1; });
    } else bandRows.push(R('Lintels over doors', nd * S, round(dw + 0.3), t, bt), R('Lintels over windows', nw * S, round(ww + 0.3), t, bt));
    bandRows.push(R('Chajja over windows (450 projection, 75 thick)', nw * S, round(ww + 0.3), 0.45, 0.075));
    conc(b, p, 'beam', 'above', bands ? 'in seismic bands & chajjas' : 'in lintels & chajjas', bandRows);
    let vcol = 0, vbm = 0;
    if (v) {
      const cr = [R('Verandah columns 230 x 230 (below ground to ceiling, ground storey)', nx + 1, 0.23, 0.23, round(hm + ph + h)), S > 1 ? R('Upper storey columns', (nx + 1) * (S - 1), 0.23, 0.23, round(h + ts)) : null].filter(Boolean);
      conc(b, p, 'column', 'above', 'in verandah columns', cr); vcol = vol(cr);
      const br = [R('Verandah edge beam 230 x 300 (below slab)', Math.max(topSlabs, 1), round(L), 0.23, 0.3)];
      conc(b, p, 'beam', 'above', 'in verandah beam', br); vbm = vol(br);
      b.S('5.9.6', 'Shuttering - columns', [R('Verandah columns', nx + 1, 0.92, null, round(h)), S > 1 ? R('Upper storeys', (nx + 1) * (S - 1), 0.92, null, round(h)) : null]);
    }
    b.sec('CENTERING, SHUTTERING & REINFORCEMENT');
    if (topSlabs) {
      const sh = rooms.map(r => R('Slab soffit - ' + r.name, topSlabs, r.L, r.B)); if (v) sh.push(R('Slab soffit - verandah', topSlabs, round(L), v));
      b.S('5.9.3', 'Shuttering - slabs', sh);
      b.S('5.9.16.1', 'Shuttering - slab edges', [R('Slab perimeter', topSlabs, round(2 * (L + B + v)))]);
    }
    const shb = [];
    if (bands) shb.push(R('Band sides (plinth 0.10, sill 0.10, lintel 0.15 per storey) - both faces', 2, round(wl), null, round(0.1 + S * 0.25 + (p.roof === 'cgionly' ? 0.15 : 0))));
    shb.push(R('Lintel soffits over doors', nd * S, dw, t), R('Lintel soffits over windows', nw * S, ww, t));
    if (v) shb.push(R('Verandah beam (soffit + 2 sides)', Math.max(topSlabs, 1), round(L), 0.83));
    b.S('5.9.5', 'Shuttering - beams, bands & lintels', shb);
    b.S('5.9.15', 'Shuttering - chajjas', [R('Chajjas (soffit)', nw * S, round(ww + 0.3), 0.45)]);
    const st = [];
    if (topSlabs) st.push(['Slabs', vol(slab), +p.kgSlab]);
    st.push(['Bands / lintels / chajjas', vol(bandRows), +p.kgBand]);
    if (v) st.push(['Verandah columns & beam', vcol + vbm, +p.kgCol]);
    steel(b, 'above', 'Reinforcement Fe-500D', st);
    stairs(b, p, S, h, ts);
    openings(b, p, { storeys: S, doors: nd, wins: nw, dw, dh, ww, wh });
    if (p.roof !== 'flat') cgiRoof(b, p, L, B + v);
    else { b.sec('ROOF TREATMENT'); b.S('23.6', 'Water proofing treatment on roof slab', [R('Roof', 1, round(L - 0.46), round(B + v - 0.46))]); }
    finishes(b, p, { storeys: S, h, ts, rooms, extLen: 2 * (L + B + v), extH: ph + S * (h + ts), nd, nw, dw, dh, ww, wh, verA: v * L, verL: round(L), verW: v });
    const plinth = L * (B + v);
    return { sections: b.secs, facts: [['Plinth area per floor', round(plinth) + ' sqm'], ['Total plinth area', round(plinth * S) + ' sqm'], ['Overall size', round(L) + ' x ' + round(B + v) + ' m'], ['Rooms per storey', nr]], area: plinth * S };
  }
};

const framed = {
  id: 'rcc', name: 'Building – RCC framed', icon: 'frame', blurb: 'Columns on isolated footings, plinth and floor beams, slabs and infill brick walls.',
  groups: [
    { title: 'Rooms / bays', fields: [
      F('xs', 'Bay lengths along the front (centre to centre)', '4.2, 4.2, 4.2', 'list', { help: 'Each bay is one room. Comma separated.' }),
      F('ys', 'Bay widths front to back (centre to centre)', '3.9, 3.9', 'list'),
      NUM('storeys', 'Number of storeys', 2), ...serviceFields] },
    { title: 'Heights & members', fields: [
      F('ph', 'Plinth height above ground', '0.6'), F('h', 'Floor to floor height', '3.35'), F('ts', 'Slab thickness', '0.15'),
      F('cb', 'Column width', '0.3'), F('cd', 'Column depth', '0.45'), F('bw', 'Beam width', '0.23'), F('bd', 'Beam total depth (incl. slab)', '0.45'), F('pbd', 'Plinth beam depth', '0.35'),
      SEL('iwall', 'Internal walls', [['full', '230 mm brick'], ['half', '115 mm half brick']]), SEL('mortar', 'Brick work mortar', BRICK), CHK('stair', 'Include RCC staircase', true) ] },
    { title: 'Foundation (isolated footings)', fields: [
      ...excFields, F('fd', 'Founding depth below ground', '1.8'), F('fl', 'Footing length', '1.8'), F('fb', 'Footing breadth', '1.8'), F('ft', 'Footing thickness', '0.45'),
      SEL('pcc', 'Levelling concrete', PCC), F('pcct', 'Levelling concrete thickness', '0.1') ] },
    { title: 'Roof', fields: roofFields },
    { title: 'Doors & windows', fields: openFields },
    { title: 'Finishes', fields: finishFields },
    { title: 'RCC grade & steel', adv: 1, fields: [SEL('mix', 'Concrete mix', MIX, 'm25'), NUM('kgFoot', 'Steel in footings (kg/cum)', 70), NUM('kgCol', 'Steel in columns (kg/cum)', 160), NUM('kgBeam', 'Steel in beams (kg/cum)', 130), NUM('kgSlab', 'Steel in slab (kg/cum)', 80), NUM('kgBand', 'Steel in lintels (kg/cum)', 80), NUM('kgStair', 'Steel in stairs (kg/cum)', 100)] }
  ],
  build(p) {
    const b = Builder();
    const xs = E.lenList(p.xs), ys = E.lenList(p.ys), nx = xs.length, ny = ys.length, S = Math.max(1, Math.round(+p.storeys || 1));
    const h = E.len(p.h), ph = E.len(p.ph), ts = E.len(p.ts), cb = E.len(p.cb), cd = E.len(p.cd), bw = E.len(p.bw), bd = E.len(p.bd), pbd = E.len(p.pbd);
    const fd = E.len(p.fd), fl = E.len(p.fl), fb = E.len(p.fb), ft = E.len(p.ft), pcct = E.len(p.pcct), t = 0.23;
    const sx = xs.reduce((a, x) => a + x, 0), sy = ys.reduce((a, x) => a + x, 0), L = sx + cb, B = sy + cd, nc = (nx + 1) * (ny + 1);
    const rooms = []; ys.forEach((y, j) => xs.forEach((x, i) => rooms.push({ name: 'Room ' + (j * nx + i + 1) + ' (' + round(x) + ' x ' + round(y) + ' bay)', L: round(x - t), B: round(y - t) })));
    const nr = rooms.length, nd = p.doors === '' || p.doors == null ? nr : +p.doors, nw = p.wins === '' || p.wins == null ? 2 * nr : +p.wins;
    const dw = E.len(p.dw), dh = E.len(p.dh), ww = E.len(p.ww), wh = E.len(p.wh);
    /* clear grid lengths between columns */
    const xclr = sx - nx * cb, yclr = sy - ny * cd;
    const beams = (w, d, pre, no = 1) => [R(pre + ' - along front (clear)', (ny + 1) * no, round(xclr), w, d), R(pre + ' - front to back (clear)', (nx + 1) * no, round(yclr), w, d)];
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for footings', [R('Footing pits (0.3 m working space each side)', nc, round(fl + 0.6), round(fb + 0.6), round(fd + pcct)), R('Plinth beam trenches', 1, round(xclr * (ny + 1) + yclr * (nx + 1)), 0.5, 0.3)], fd + pcct);
    b.sec('FOUNDATION & PLINTH');
    const pr = [R('Below footings', nc, round(fl + 0.2), round(fb + 0.2), pcct)];
    b.S(p.pcc, 'Levelling concrete below footings', pr);
    const foot = [R('Footings', nc, fl, fb, ft)]; conc(b, p, 'footing', 'plinth', 'in footings', foot);
    const stub = [R('Column stubs: footing top to plinth', nc, cb, cd, round(fd - ft + ph))]; conc(b, p, 'column', 'plinth', 'in column stubs', stub);
    const pbm = beams(bw, pbd, 'Plinth beams'); conc(b, p, 'beam', 'plinth', 'in plinth beams', pbm);
    const fill = [R('Excavation in pits', nc, round(fl + 0.6), round(fb + 0.6), round(fd + pcct)), ded('levelling concrete', nc, round(fl + 0.2), round(fb + 0.2), pcct), ded('footings', nc, fl, fb, ft), ded('column stubs below ground', nc, cb, cd, round(fd - ft))];
    const fillT = round(Math.max(ph - 0.15 - 0.1 - 0.05, 0), 3);
    if (fillT) rooms.forEach(r => fill.push(R('Plinth filling - ' + r.name, 1, r.L, r.B, fillT)));
    b.S('2.11', 'Filling around footings and in plinth', fill, { fill: 1 });
    const sol = rooms.map(r => R(r.name, 1, r.L, r.B, 0.15));
    b.N('NS-1', 'Dry stone soling 150 mm under floors', sol);
    b.S('4.4.8', 'CC 1:5:10 sub-base 100 mm under floors', sol.map(r => Object.assign({}, r, { T: 0.1 })));
    const pw = beams(t, ph, 'Plinth masonry below plinth beam');
    b.S(p.mortar, 'Brick work in plinth', pw);

    const topSlabs = p.roof === 'cgionly' ? S - 1 : S;
    b.sec('RCC SUPERSTRUCTURE');
    const col = [R('Columns, all storeys (plinth to slab soffit)', nc * S, cb, cd, round(h - ts))]; conc(b, p, 'column', 'above', 'in columns', col);
    const flb = beams(bw, round(bd - ts), 'Floor / roof beams below slab', S); conc(b, p, 'beam', 'above', 'in beams', flb);
    const slab = topSlabs ? [R('Floor / roof slabs', topSlabs, round(L), round(B), ts)] : []; if (topSlabs) conc(b, p, 'slab', 'above', 'in slabs', slab);
    const lin = [R('Lintels over doors', nd * S, round(dw + 0.3), t, 0.15), R('Lintels over windows', nw * S, round(ww + 0.3), t, 0.15), R('Chajja over windows', nw * S, round(ww + 0.3), 0.45, 0.075)];
    conc(b, p, 'beam', 'above', 'in lintels & chajjas', lin);
    b.sec('CENTERING, SHUTTERING & REINFORCEMENT');
    b.S('5.9.1', 'Shuttering - footings', [R('Footing sides', nc, round(2 * (fl + fb)), null, ft)]);
    b.S('5.9.6', 'Shuttering - columns', [R('Stubs', nc, round(2 * (cb + cd)), null, round(fd - ft + ph)), R('Superstructure', nc * S, round(2 * (cb + cd)), null, round(h - ts))]);
    b.S('5.9.5', 'Shuttering - beams & lintels', [
      ...beams(null, round(2 * pbd), 'Plinth beam sides'), ...beams(null, round(bw + 2 * (bd - ts)), 'Floor beams (soffit + sides)', S),
      R('Lintels (soffit + sides) doors', nd * S, round(dw + 0.3), null, 0.53), R('Lintels windows', nw * S, round(ww + 0.3), null, 0.53)]);
    if (topSlabs) {
      b.S('5.9.3', 'Shuttering - slabs', rooms.map(r => R(r.name, topSlabs, r.L, r.B)));
      b.S('5.9.16.1', 'Shuttering - slab edges', [R('Slab perimeter', topSlabs, round(2 * (L + B)))]);
    }
    b.S('5.9.15', 'Shuttering - chajjas', [R('Chajjas', nw * S, round(ww + 0.3), 0.45)]);
    steel(b, 'plinth', 'Reinforcement Fe-500D upto plinth', [['Footings', vol(foot), +p.kgFoot], ['Column stubs', vol(stub), +p.kgCol], ['Plinth beams', vol(pbm), +p.kgBeam]]);
    const st = [['Columns', vol(col), +p.kgCol], ['Beams', vol(flb), +p.kgBeam], ['Lintels & chajjas', vol(lin), +p.kgBand]]; if (topSlabs) st.push(['Slabs', vol(slab), +p.kgSlab]);
    steel(b, 'above', 'Reinforcement Fe-500D above plinth', st);

    b.sec('MASONRY');
    const wallH = round(h - bd), full = p.iwall !== 'half';
    const ext = [R('External walls - front & back', 2 * S, round(xclr), t, wallH), R('External walls - sides', 2 * S, round(yclr), t, wallH), ded('windows', nw * S, ww, t, wh)];
    if (ny > 1 && full) ext.push(R('Internal walls - along front', (ny - 1) * S, round(xclr), t, wallH));
    if (nx > 1 && full) ext.push(R('Internal walls - front to back', (nx - 1) * S, round(yclr), t, wallH));
    ext.push(ded('doors', nd * S, dw, t, dh), ded('lintels', 1, round(vol(lin.slice(0, 2)) / t / 0.15), t, 0.15));
    if (p.roof === 'flat') ext.push(R('Parapet', 1, round(2 * (L + B) - 0.92), 0.23, E.len(p.parapet)));
    b.S(p.mortar, 'Brick work 230 mm in superstructure', ext); b.S('6.4', 'Extra for brick work in superstructure', ext);
    const half = [], nT = +p.toilets || 0, tSide = Math.sqrt(+p.toiletA || 0);
    if (!full) { if (ny > 1) half.push(R('Internal walls - along front', (ny - 1) * S, round(xclr), null, wallH)); if (nx > 1) half.push(R('Internal walls - front to back', (nx - 1) * S, round(yclr), null, wallH)); }
    if (nT) half.push(R('Toilet partition walls', S * nT, round(2 * tSide), null, wallH));
    if (half.length) { b.S('6.15.1', 'Half brick masonry', half); b.S('6.16', 'Extra for half brick work in superstructure', half); }
    stairs(b, p, S, h - ts, ts);
    openings(b, p, { storeys: S, doors: nd, wins: nw, dw, dh, ww, wh });
    if (p.roof !== 'flat') cgiRoof(b, p, L, B);
    else { b.sec('ROOF TREATMENT'); b.S('23.6', 'Water proofing treatment on roof slab', [R('Roof', 1, round(L - 0.46), round(B - 0.46))]); }
    finishes(b, p, { storeys: S, h: round(h - ts), ts, rooms, extLen: 2 * (L + B), extH: ph + S * h, nd, nw, dw, dh, ww, wh });
    const plinth = L * B;
    return { sections: b.secs, facts: [['Plinth area per floor', round(plinth) + ' sqm'], ['Total plinth area', round(plinth * S) + ' sqm'], ['Columns', nc], ['Rooms per storey', nr]], area: plinth * S };
  }
};

/* =====================================================================
   RETAINING / BREAST WALL
   ===================================================================== */
const rwall = {
  id: 'rw', name: 'Retaining / Breast wall', icon: 'wall', blurb: 'Random rubble, dry stone, cement concrete, RCC cantilever or wire crate walls.',
  groups: [
    { title: 'Wall', fields: [
      SEL('type', 'Type of wall', [['rrm', 'Random rubble masonry in CM 1:6'], ['dry', 'Dry random rubble masonry'], ['pcc', 'Plain cement concrete (gravity)'], ['rcc', 'RCC cantilever'], ['crate', 'Wire crate (gabion)']]),
      F('len', 'Length of wall', '30', 'len'), F('H', 'Height above ground', '3.0'), F('fd', 'Foundation depth below ground', '0.9'),
      F('top', 'Top width', '0.6', 'len', { show: p => p.type !== 'rcc' && p.type !== 'crate' }),
      F('base', 'Base width at ground (blank = 0.5 x height)', '', 'len', { opt: 1, show: p => p.type !== 'rcc' && p.type !== 'crate' }),
      F('stem', 'Stem thickness', '0.3', 'len', { show: p => p.type === 'rcc' }), F('bs', 'Base slab width (blank = 0.65 x height)', '', 'len', { opt: 1, show: p => p.type === 'rcc' }), F('bt', 'Base slab thickness', '0.4', 'len', { show: p => p.type === 'rcc' })] },
    { title: 'Materials', fields: [
      SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.type === 'rrm' || p.type === 'dry' }),
      SEL('pccmix', 'Wall concrete', [['4.5.5', 'CC 1:3:6'], ['4.5.3', 'CC 1:2:4']], '4.5.5', { show: p => p.type === 'pcc' }),
      SEL('mix', 'Concrete mix', MIX, 'm25', { show: p => p.type === 'rcc' }), NUM('kg', 'Steel (kg per cum of RCC)', 100, { show: p => p.type === 'rcc' }),
      NUM('wire', 'G.I. wire per sqm of crate (kg)', 1.45, { show: p => p.type === 'crate' }),
      SEL('pcc', 'Foundation bed concrete', [['none', 'None'], ...PCC], '4.4.8'), F('pcct', 'Bed thickness', '0.15') ] },
    { title: 'Details', fields: [...excFields, CHK('coping', 'Cement concrete coping 1:2:4 (100 mm)', true), CHK('weep', 'Weep holes @ 1.5 m both ways', true), F('filt', 'Stone filter behind wall (thickness, 0 = none)', '0.45'), CHK('point', 'Pointing on exposed stone face', true, { show: p => p.type === 'rrm' }), F('joint', 'Expansion joint spacing (0 = none)', '0')] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len), H = E.len(p.H), fd = E.len(p.fd), tp = p.type;
    const pcct = p.pcc === 'none' ? 0 : E.len(p.pcct);
    const top = tp === 'crate' ? 1.0 : E.len(p.top) || 0.6;
    const base = tp === 'crate' ? Math.max(1.0, Math.round(H / 2)) : (p.base ? E.len(p.base) : Math.max(round(0.5 * H, 2), top));
    const bs = p.bs ? E.len(p.bs) : round(0.65 * (H + fd)), bt = E.len(p.bt), stem = E.len(p.stem);
    const fwid = tp === 'rcc' ? bs : round(base + 0.3);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation in foundation', [R('Foundation trench (0.15 m extra each side)', 1, len, round(fwid + 0.3), round(fd + pcct))], fd + pcct);
    b.sec(tp === 'crate' ? 'WIRE CRATE WORK' : 'WALL');
    if (pcct) b.S(p.pcc, 'Concrete bed in foundation', [R('Bed', 1, len, round(fwid + 0.15), pcct)]);
    const avg = round((top + base) / 2, 3);
    let wallBelow = 0;
    if (tp === 'rrm' || tp === 'dry') {
      const fr = [R('Foundation (width ' + round(fwid) + ')', 1, len, fwid, fd)];
      const sr = [R('Superstructure - average width (' + top + ' + ' + round(base) + ')/2', 1, len, avg, H)];
      if (tp === 'rrm') { b.S('7.1.1 [' + p.stone + ']', 'Random rubble masonry CM 1:6 in foundation', fr); b.S('7.2.1 [' + p.stone + ']', 'Random rubble masonry CM 1:6 in superstructure', sr); }
      else b.S('7.3.1 [' + p.stone + ']', 'Dry random rubble masonry with bond stones', fr.concat(sr));
      wallBelow = len * fwid * fd;
    } else if (tp === 'pcc') {
      const rows = [R('Foundation', 1, len, fwid, fd), R('Wall - average width', 1, len, avg, H)];
      b.S(p.pccmix, 'Cement concrete in retaining wall', rows);
      b.S('5.9.2', 'Shuttering - walls', [R('Two faces of wall', 2, len, null, H), R('Foundation sides', 2, len, null, fd), R('End faces', 2, avg, null, H)]);
      wallBelow = len * fwid * fd;
    } else if (tp === 'rcc') {
      const baseR = [R('Base slab', 1, len, bs, bt)], stemR = [R('Stem (base slab top to wall top)', 1, len, stem, round(H + fd - bt))];
      conc(b, p, 'footing', 'plinth', 'in base slab', baseR); conc(b, p, 'wall', 'above', 'in stem', stemR);
      b.S('5.9.1', 'Shuttering - base slab', [R('Edges', 2, len, null, bt), R('Ends', 2, bs, null, bt)]);
      b.S('5.9.2', 'Shuttering - stem', [R('Both faces', 2, len, null, round(H + fd - bt)), R('Ends', 2, stem, null, round(H + fd - bt))]);
      steel(b, 'plinth', 'Reinforcement Fe-500D', [['Base slab', vol(baseR), +p.kg], ['Stem', vol(stemR), +p.kg]]);
      wallBelow = vol(baseR) + len * stem * (fd - bt);
    } else {
      const layers = Math.max(1, Math.ceil((H + fd) - 1e-9)), rows = [], mesh = [];
      for (let i = 0; i < layers; i++) {
        const hh = Math.min(1, round(H + fd - i, 3)), w = round(Math.max(1, base - (base - top) * (layers > 1 ? i / (layers - 1) : 0)) * 2) / 2;
        rows.push(R('Crate course ' + (i + 1), 1, len, w, hh));
        mesh.push(R('Course ' + (i + 1) + ' - top, bottom, two faces per m', 1, len, round(2 * (w + hh))), R('Course ' + (i + 1) + ' - partitions and ends @ 1 m', Math.ceil(len) + 1, w, hh));
      }
      b.S('24.10', 'Making knitted wire crates', mesh);
      b.N('NS-4', 'G.I. wire for crates', mesh.map(r => Object.assign({}, r, { d: r.d + ' x kg/sqm', f: +p.wire })));
      b.N('NS-3', 'Supply of stone boulders for crates', rows);
      b.S('24.5', 'Hand packing stones in wire crates', rows);
      wallBelow = len * base * fd;
    }
    if (CHKv(p.coping) && tp !== 'crate') b.S('4.7.2', 'Cement concrete 1:2:4 coping', [R('Coping', 1, len, round((tp === 'rcc' ? stem : top) + 0.1), 0.1)]);
    const filt = E.len(p.filt) || 0;
    if (filt && tp !== 'crate') b.N('NS-2', 'Hand packed stone filter behind wall', [R('Filter behind wall', 1, len, filt, H)]);
    if (CHKv(p.weep) && tp !== 'crate' && tp !== 'dry') {
      const n = Math.floor(len / 1.5) * Math.max(Math.floor(H / 1.5), 1);
      b.M('MR-22', 'Weep holes with 75 mm PVC pipe', [R('Weep holes (No. x average length)', n, round(tp === 'rcc' ? stem + 0.1 : avg + 0.1))]);
    }
    if (CHKv(p.point) && tp === 'rrm') b.S('13.42.1', 'Flush pointing on stone work', [R('Exposed face', 1, len, null, H)]);
    const j = E.len(p.joint) || 0;
    if (j > 0 && (tp === 'pcc' || tp === 'rcc')) { const nj = Math.max(Math.ceil(len / j) - 1, 0); b.S('5.27', 'Bitumen mix filler in expansion joints', [R('Joints (section x 25 mm)', nj, round(tp === 'rcc' ? stem : avg), H, 0.025)]); }
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling with excavated earth', [R('Excavation', 1, len, round(fwid + 0.3), round(fd + pcct)), pcct ? ded('bed concrete', 1, len, round(fwid + 0.15), pcct) : null, ded('wall below ground', 1, round(wallBelow, 3))], { fill: 1 });
    const face = len * H;
    return { sections: b.secs, facts: [['Length', len + ' m'], ['Height above ground', H + ' m'], ['Face area', round(face) + ' sqm']], per: ['per running metre', len] };
  }
};

/* =====================================================================
   DRAIN
   ===================================================================== */
const drain = {
  id: 'drain', name: 'Drain', icon: 'drain', blurb: 'Open or covered side drains in cement concrete, brick, stone masonry or RCC.',
  groups: [
    { title: 'Section', fields: [
      SEL('type', 'Type of drain', [['pcc', 'Cement concrete walls and bed'], ['brick', 'Brick masonry, plastered'], ['stone', 'Random rubble stone masonry'], ['rcc', 'RCC U-drain']]),
      F('len', 'Length of drain', '100'), F('w', 'Clear inside width', '0.45'), F('d', 'Clear inside depth (average)', '0.6'),
      F('tw', 'Wall thickness', '', 'len', { opt: 1, help: 'Blank = 150 (concrete / RCC), 230 (brick), 350 (stone)' }),
      F('tb', 'Bed thickness', '0.15'), SEL('bed', 'Levelling concrete below drain', [['none', 'None'], ...PCC], '4.4.8'), F('bedt', 'Levelling concrete thickness', '0.1')] },
    { title: 'Materials & cover', fields: [
      SEL('pccmix', 'Concrete for walls and bed', [['4.5.5', 'CC 1:3:6'], ['4.5.3', 'CC 1:2:4']], '4.5.3', { show: p => p.type === 'pcc' }),
      SEL('mortar', 'Brick work mortar', BRICK, '6.1.4', { show: p => p.type === 'brick' }),
      SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.type === 'stone' }),
      SEL('mix', 'RCC mix (RCC drain / cover)', MIX),
      SEL('cover', 'Cover slabs', [['none', 'Open drain'], ['full', 'RCC slabs over full length']]),
      F('tc', 'Cover slab thickness', '0.12', 'len', { show: p => p.cover === 'full' }),
      NUM('kg', 'Steel in RCC (kg/cum)', 80), ...excFields] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len), w = E.len(p.w), d = E.len(p.d), tp = p.type;
    const tw = p.tw ? E.len(p.tw) : { pcc: 0.15, brick: 0.23, stone: 0.35, rcc: 0.15 }[tp];
    const tb = E.len(p.tb), bedt = p.bed === 'none' ? 0 : E.len(p.bedt), ow = round(w + 2 * tw), cover = p.cover === 'full', tc = cover ? E.len(p.tc) : 0;
    const depth = round(d + tb + bedt + tc);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for drain', [R('Drain trench (0.15 m working space each side)', 1, len, round(ow + 0.3), depth)], depth);
    b.sec('DRAIN SECTION');
    if (bedt) b.S(p.bed, 'Levelling concrete below drain', [R('Bed', 1, len, round(ow + 0.1), bedt)]);
    const walls = [R('Side walls', 2, len, tw, d)], bed = [R('Drain bed', 1, len, ow, tb)];
    if (tp === 'pcc') {
      b.S(p.pccmix, 'Cement concrete in drain walls and bed', walls.concat(bed));
      b.S('5.9.2', 'Shuttering - drain walls', [R('Inner faces', 2, len, null, d), R('Outer faces', 2, len, null, round(d + tb))]);
    } else if (tp === 'brick') {
      b.S('4.4.5', 'CC 1:3:6 drain bed', bed); b.S(p.mortar, 'Brick work in drain walls', walls);
      b.S('13.9.2', '20 mm cement plaster 1:4 with neat cement finish', [R('Inner faces', 2, len, null, d), R('Bed', 1, len, w), R('Wall tops', 2, len, tw)]);
    } else if (tp === 'stone') {
      b.S('4.4.5', 'CC 1:3:6 drain bed', bed); b.S('7.1.1 [' + p.stone + ']', 'Random rubble masonry in drain walls', walls);
      b.S('13.42.1', 'Flush pointing on stone work', [R('Inner faces', 2, len, null, d), R('Wall tops', 2, len, tw)]);
    } else {
      conc(b, p, 'wall', 'plinth', 'in drain walls', walls); conc(b, p, 'footing', 'plinth', 'in drain bed', bed);
      b.S('5.9.2', 'Shuttering - drain walls', [R('Inner faces', 2, len, null, d), R('Outer faces', 2, len, null, round(d + tb))]);
    }
    let cv = [];
    if (cover) {
      b.sec('COVER SLABS');
      cv = [R('Cover slabs', 1, len, ow, tc)]; conc(b, p, 'slab', 'plinth', 'in cover slabs', cv);
      b.S('5.9.15', 'Shuttering - cover slabs', [R('Soffit', 1, len, w), R('Edges (units of 0.6 m)', Math.ceil(len / 0.6), round(2 * (ow + 0.6)), null, tc)]);
    }
    const st = []; if (tp === 'rcc') st.push(['Walls & bed', vol(walls) + vol(bed), +p.kg]); if (cover) st.push(['Cover slabs', vol(cv), +p.kg]);
    if (st.length) { if (!cover) b.sec('REINFORCEMENT'); steel(b, 'plinth', 'Reinforcement Fe-500D', st); }
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling at sides of drain', [R('Side space after construction', 2, len, 0.15, round(depth - bedt)), bedt ? R('Beside levelling concrete', 2, len, 0.1, bedt) : null], { fill: 1 });
    return { sections: b.secs, facts: [['Length', len + ' m'], ['Clear section', w + ' x ' + d + ' m'], ['Wall thickness', tw + ' m']], per: ['per running metre', len] };
  }
};

/* =====================================================================
   BOUNDARY WALL
   ===================================================================== */
const bwall = {
  id: 'bw', name: 'Boundary wall', icon: 'fence', blurb: 'Brick, half brick, stone or grill-top compound walls with pillars, coping and gate.',
  groups: [
    { title: 'Wall', fields: [
      SEL('type', 'Type', [['brick', '230 mm brick wall with pillars'], ['half', '115 mm half brick wall with pillars'], ['stone', 'Random rubble stone wall'], ['grill', 'Low brick wall with M.S. grill']]),
      F('len', 'Total length (incl. gate openings)', '100'), F('H', 'Wall height above ground', '1.8'),
      F('grh', 'Grill height', '1.0', 'len', { show: p => p.type === 'grill' }), NUM('grkg', 'Grill weight (kg per sqm)', 22, { show: p => p.type === 'grill' }),
      F('sp', 'Pillar spacing (c/c)', '3.0', 'len', { show: p => p.type !== 'stone' }), SEL('ps', 'Pillar size', [['0.345', '345 x 345'], ['0.23', '230 x 230'], ['0.46', '460 x 460']], '0.345', { show: p => p.type !== 'stone' }),
      SEL('mortar', 'Brick work mortar', BRICK, '6.1.5', { show: p => p.type !== 'stone' }), SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.type === 'stone' })] },
    { title: 'Foundation', fields: [...excFields, F('fd', 'Depth below ground', '0.75'), F('fw', 'Foundation width', '0.6'), SEL('pcc', 'Bed concrete', PCC), F('pcct', 'Bed thickness', '0.1')] },
    { title: 'Finish & gate', fields: [SEL('fin', 'Finish', [['plaster', 'Plaster and cement paint'], ['point', 'Pointing'], ['none', 'None']]), CHK('coping', 'CC 1:2:4 coping (75 mm)', true),
      NUM('gates', 'Number of gates', 1), F('gw', 'Gate width', '3.0'), F('gh', 'Gate height', '1.8'), NUM('gkg', 'Gate weight (kg per sqm)', 35)] }
  ],
  build(p) {
    const b = Builder(), tp = p.type, len = E.len(p.len), gates = +p.gates || 0, gw = E.len(p.gw), gh = E.len(p.gh);
    const net = round(len - gates * gw), H = tp === 'grill' ? E.len(p.H) : E.len(p.H), fd = E.len(p.fd), fw = E.len(p.fw), pcct = E.len(p.pcct);
    const sp = E.len(p.sp) || 3, ps = +p.ps || 0.345, np = tp === 'stone' ? gates * 2 : Math.ceil(net / sp) + 1 + gates;
    const t = tp === 'half' ? 0.115 : tp === 'stone' ? 0.45 : 0.23;
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation in foundation', [R('Foundation trench', 1, net, fw, round(fd + pcct)), tp !== 'stone' ? R('Extra at pillars', np, 0.3, fw, round(fd + pcct)) : null], fd + pcct);
    b.sec('FOUNDATION');
    b.S(p.pcc, 'Concrete bed in foundation', [R('Bed', 1, net, fw, pcct), tp !== 'stone' ? R('Extra at pillars', np, 0.3, fw, pcct) : null]);
    let below;
    if (tp === 'stone') {
      const fr = [R('Footing', 1, net, round(fw - 0.1), fd)];
      b.S('7.1.1 [' + p.stone + ']', 'Random rubble masonry in foundation', fr); below = vol(fr);
      b.sec('SUPERSTRUCTURE');
      b.S('7.2.1 [' + p.stone + ']', 'Random rubble masonry in superstructure', [R('Wall', 1, net, t, H)]);
    } else {
      const s1 = Math.min(0.3, fd), fr = [R('Footing course 1', 1, net, round(t + 0.23), s1), R('Footing course 2', 1, net, round(t + 0.115), round(fd - s1)), R('Pillars below ground', np, round(ps + 0.115), round(ps + 0.115), fd)];
      b.S(p.mortar, 'Brick work in foundation', fr); below = vol(fr);
      b.sec('SUPERSTRUCTURE');
      const clear = round(net - np * ps);
      if (tp === 'half') {
        const hr = [R('Wall panels between pillars', 1, clear, null, H)]; b.S('6.15.1', 'Half brick wall', hr); b.S('6.16', 'Extra for half brick work above plinth', hr);
        const pr = [R('Pillars', np, ps, ps, round(H + 0.15))]; b.S(p.mortar, 'Brick pillars', pr); b.S('6.4', 'Extra for brick work in superstructure', pr);
      } else {
        const br = [R('Wall panels between pillars', 1, clear, t, H), R('Pillars', np, ps, ps, round(H + (tp === 'grill' ? E.len(p.grh) : 0.15)))];
        b.S(p.mortar, 'Brick work in wall and pillars', br); b.S('6.4', 'Extra for brick work in superstructure', br);
      }
    }
    if (CHKv(p.coping)) b.S('4.7.2', 'CC 1:2:4 coping', [R('Wall coping', 1, tp === 'stone' ? net : round(net - np * ps), round(t + 0.075), 0.075), tp !== 'stone' ? R('Pillar caps', np, round(ps + 0.1), round(ps + 0.1), 0.1) : null]);
    if (tp === 'grill') b.S('10.25.2', 'M.S. grill panels', [R('Panels (length x height x kg/sqm)', 1, round(net - np * ps), E.len(p.grh), +p.grkg)]);
    b.sec('BACKFILLING & FINISHING');
    b.S('2.11', 'Back filling in foundation', [R('Excavation', 1, net, fw, round(fd + pcct)), ded('bed concrete', 1, net, fw, pcct), ded('masonry below ground', 1, round(below, 3))], { fill: 1 });
    const faces = [R('Both faces of wall', 2, net, null, H), R('Wall top', 1, net, t), tp !== 'stone' ? R('Pillar projections', np, round(4 * ps), null, tp === 'grill' ? E.len(p.grh) : 0.15) : null];
    if (p.fin === 'plaster') { b.S(tp === 'stone' ? '13.4.1' : '13.1.1', 'Cement plaster', faces); b.S('13.53', 'Water proof cement paint', faces); }
    else if (p.fin === 'point') b.S(tp === 'stone' ? '13.42.1' : '13.40.1', 'Flush pointing', faces.slice(0, 1));
    if (gates) {
      b.sec('GATE');
      b.S('10.25.2', 'M.S. gate', [R('Gate (width x height x kg/sqm)', gates, gw, gh, +p.gkg)]);
      b.S('13.70.1', 'Enamel paint on gate and steel work', [R('Gate both faces', gates * 2, gw, gh), tp === 'grill' ? R('Grill both faces', 2, round(net - np * ps), E.len(p.grh)) : null]);
    }
    return { sections: b.secs, facts: [['Wall length (net)', net + ' m'], ['Pillars', tp === 'stone' ? '-' : np], ['Gates', gates]], per: ['per running metre', len] };
  }
};

/* =====================================================================
   CULVERTS
   ===================================================================== */
const slabCulvert = {
  id: 'culv', name: 'Slab culvert', icon: 'culvert', blurb: 'RCC deck slab on stone or concrete abutments with wing walls and parapets.',
  groups: [
    { title: 'Opening', fields: [F('span', 'Clear span', '2.0'), F('cw', 'Culvert width (along stream)', '7.5'), F('h', 'Clear height (bed to slab soffit)', '1.5'), NUM('cells', 'Number of vents', 1), F('ds', 'Deck slab thickness', '0.25'), F('bear', 'Bearing on abutment', '0.3')] },
    { title: 'Abutments & wings', fields: [SEL('mat', 'Abutment / pier / wing walls', [['rrm', 'Random rubble masonry CM 1:6'], ['pcc', 'Cement concrete 1:3:6']]), SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.mat === 'rrm' }),
      F('tt', 'Abutment top width', '0.6'), F('tb', 'Abutment base width', '1.0'), F('wl', 'Length of each wing wall (0 = none)', '2.0'), ...excFields, F('fd', 'Foundation depth below bed', '1.0'), F('proj', 'Footing projection each side', '0.15'), SEL('pcc', 'Bed concrete', PCC), F('pcct', 'Bed thickness', '0.15')] },
    { title: 'Deck', fields: [SEL('mix', 'Concrete mix', MIX, 'm25'), NUM('kg', 'Steel in deck slab (kg/cum)', 110), F('par', 'Parapet height', '0.75'), F('wc', 'Wearing coat thickness (CC 1:2:4, 0 = none)', '0.075'), CHK('apron', 'Stone apron / floor protection', true)] }
  ],
  build(p) {
    const b = Builder(), span = E.len(p.span), cw = E.len(p.cw), h = E.len(p.h), n = Math.max(1, Math.round(+p.cells || 1)), ds = E.len(p.ds), bear = E.len(p.bear);
    const tt = E.len(p.tt), tb = E.len(p.tb), wl = E.len(p.wl) || 0, fd = E.len(p.fd), pj = E.len(p.proj), pcct = E.len(p.pcct), pier = n - 1, avg = round((tt + tb) / 2, 3), fw = round(tb + 2 * pj);
    const wavg = round(avg * 0.8, 3), wfw = round(fw * 0.8, 3), deckL = round(n * span + pier * tt + 2 * bear), par = E.len(p.par);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation in foundations', [R('Abutments', 2, cw, round(fw + 0.3), round(fd + pcct)), pier ? R('Piers', pier, cw, round(tt + 2 * pj + 0.3), round(fd + pcct)) : null, wl ? R('Wing walls', 4, wl, round(wfw + 0.3), round(fd + pcct)) : null], fd + pcct);
    b.sec('SUBSTRUCTURE');
    b.S(p.pcc, 'Concrete bed in foundation', [R('Abutments', 2, cw, round(fw + 0.15), pcct), pier ? R('Piers', pier, cw, round(tt + 2 * pj + 0.15), pcct) : null, wl ? R('Wing walls', 4, wl, round(wfw + 0.15), pcct) : null]);
    const fr = [R('Abutment footings', 2, cw, fw, fd), pier ? R('Pier footings', pier, cw, round(tt + 2 * pj), fd) : null, wl ? R('Wing wall footings', 4, wl, wfw, fd) : null].filter(Boolean);
    const sr = [R('Abutments (average width)', 2, cw, avg, h), pier ? R('Piers', pier, cw, tt, h) : null, wl ? R('Wing walls (average width)', 4, wl, wavg, round(h * 0.8)) : null, R('Bearing back-up beside deck', 2, cw, round(Math.max(tt - bear, 0)), ds)].filter(Boolean);
    if (p.mat === 'rrm') { b.S('7.1.1 [' + p.stone + ']', 'Stone masonry in foundation', fr); b.S('7.2.1 [' + p.stone + ']', 'Stone masonry in abutments, piers & wings', sr); b.S('13.42.1', 'Flush pointing', [R('Abutment faces', 2 * n, cw, null, h), wl ? R('Wing wall faces', 4, wl, null, round(h * 0.8)) : null]); }
    else { b.S('4.5.5', 'Cement concrete 1:3:6 in substructure', fr.concat(sr)); b.S('5.9.2', 'Shuttering - walls', [R('Abutments both faces', 4, cw, null, h), pier ? R('Piers', 2 * pier, cw, null, h) : null, wl ? R('Wings both faces', 8, wl, null, round(h * 0.8)) : null, R('Footing sides', 4, cw, null, fd)]); }
    b.sec('DECK SLAB & SUPERSTRUCTURE');
    const deck = [R('Deck slab', 1, deckL, cw, ds)]; conc(b, p, 'slab', 'above', 'in deck slab', deck);
    b.S('5.9.3', 'Shuttering - deck slab', [R('Soffit', n, span, cw)]); b.S('5.9.16.2', 'Shuttering - deck edges', [R('Faces', 2, deckL, null, ds)]);
    steel(b, 'above', 'Reinforcement Fe-500D in deck', [['Deck slab', vol(deck), +p.kg]]);
    if (par) { const pr = [R('Parapets', 2, deckL, 0.23, par)]; b.S('4.5.3', 'CC 1:2:4 parapets', pr); b.S('5.9.2', 'Shuttering - parapets', [R('Faces', 4, deckL, null, par)]); }
    const wc = E.len(p.wc) || 0; if (wc) b.S('4.4.3', 'CC 1:2:4 wearing coat', [R('Over deck', 1, deckL, round(cw - (par ? 0.46 : 0)), wc)]);
    if (CHKv(p.apron)) b.N('NS-1', 'Stone floor / apron protection', [R('Bed between abutments + 1.5 m up and downstream', n, span, round(cw + 3), 0.3)]);
    b.sec('BACKFILLING');
    b.N('NS-2', 'Stone filter behind abutments', [R('Behind abutments', 2, cw, 0.45, h)]);
    b.S('2.11', 'Back filling', [R('Working space in foundations', 4, cw, 0.3, fd), wl ? R('Behind wing walls', 4, wl, 0.6, h) : null], { fill: 1 });
    return { sections: b.secs, facts: [['Vents x span', n + ' x ' + span + ' m'], ['Deck', deckL + ' x ' + cw + ' m']] };
  }
};
const pipeCulvert = {
  id: 'pipe', name: 'Hume pipe culvert', icon: 'pipe', blurb: 'RCC pipe crossing with concrete bedding and stone masonry head walls.',
  groups: [
    { title: 'Pipe', fields: [SEL('dia', 'Pipe diameter (NP2, RCC with collars)', [['20.5.5|0.45', '450 mm'], ['20.5.6|0.5', '500 mm'], ['20.5.7|0.6', '600 mm'], ['20.5.8|0.7', '700 mm'], ['20.5.9|0.8', '800 mm'], ['20.5.10|0.9', '900 mm'], ['20.5.11|1.0', '1000 mm'], ['20.5.13|1.2', '1200 mm']], '20.5.7|0.6'), F('cw', 'Barrel length (across road)', '7.5'), NUM('rows', 'Number of pipe rows', 1), F('cush', 'Earth cushion over pipe', '0.9')] },
    { title: 'Head walls', fields: [F('hl', 'Head wall length', '3.0'), F('hh', 'Head wall height above bed', '1.8'), F('hw', 'Head wall thickness (average)', '0.5'), F('fd', 'Foundation depth', '0.6'), SEL('stone', 'Stone source', STONE), SEL('pcc', 'Bedding concrete', PCC), ...excFields] }
  ],
  build(p) {
    const b = Builder(), [code, ds] = p.dia.split('|'), d = +ds, cw = E.len(p.cw), n = Math.max(1, +p.rows || 1), cush = E.len(p.cush), hl = E.len(p.hl), hh = E.len(p.hh), hw = E.len(p.hw), fd = E.len(p.fd);
    const od = round(d * 1.2, 3), tr = round(n * od + (n + 1) * 0.3), dep = round(od + 0.15 + cush);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for pipe trench and head walls', [R('Pipe trench', 1, cw, tr, dep), R('Head wall foundations', 2, hl, round(hw + 0.45), fd)], dep);
    b.sec('PIPE & BEDDING');
    b.S(p.pcc, 'Concrete bedding and haunching', [R('Bed 150 mm', 1, cw, tr, 0.15), R('Haunching between pipes (approx.)', 1, cw, round(tr - n * od * 0.8), round(od * 0.3)), R('Head wall bed', 2, hl, round(hw + 0.3), 0.15)]);
    b.S(code, 'R.C.C. NP2 pipes laid and jointed', [R('Pipe rows', n, cw)]);
    b.sec('HEAD WALLS');
    b.S('7.1.1 [' + p.stone + ']', 'Stone masonry in head wall foundation', [R('Footings', 2, hl, round(hw + 0.15), round(fd - 0.15))]);
    const sr = [R('Head walls', 2, hl, hw, hh), R('Deduct pipe openings', 2 * n, round(Math.PI * od * od / 4, 3), hw, null, -1)];
    b.S('7.2.1 [' + p.stone + ']', 'Stone masonry in head walls', sr);
    b.S('4.7.2', 'CC 1:2:4 coping', [R('Coping', 2, hl, round(hw + 0.1), 0.1)]);
    b.S('13.42.1', 'Flush pointing', [R('Exposed faces', 2, hl, null, hh)]);
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling over pipes', [R('Trench above bedding', 1, cw, tr, round(dep - 0.15)), ded('pipes', n, cw, round(Math.PI * od * od / 4, 3), null)], { fill: 1 });
    return { sections: b.secs, facts: [['Pipe', Math.round(d * 1000) + ' mm x ' + n + ' row(s)'], ['Barrel length', cw + ' m']] };
  }
};

/* =====================================================================
   ROADS, LANES, PATHS
   ===================================================================== */
const lane = {
  id: 'lane', name: 'CC lane / Paver path', icon: 'lane', blurb: 'Cement concrete lanes and interlocking paver footpaths on granular base.',
  groups: [
    { title: 'Pavement', fields: [SEL('type', 'Surface', [['cc', 'Cement concrete pavement'], ['paver', '60 mm cement concrete paver blocks']]), F('len', 'Length', '100'), F('w', 'Width', '3.0'),
      CHK('prep', 'Preparation of subgrade', true), F('gsb', 'Granular sub-base thickness (0 = none)', '0.15'), F('soling', 'Stone soling thickness (0 = none)', '0'),
      F('pcct', 'Lean concrete base (1:4:8) thickness (0 = none)', '0.1', 'len', { show: p => p.type === 'cc' }),
      F('top', 'Top concrete thickness', '0.1', 'len', { show: p => p.type === 'cc' }),
      SEL('tmix', 'Top concrete', [['4.4.3', 'CC 1:2:4'], ['5.34.1', 'Design mix M-25'], ['m30', 'Design mix M-30']], '4.4.3', { show: p => p.type === 'cc' }),
      F('joint', 'Joint spacing', '4.0', 'len', { show: p => p.type === 'cc' }),
      CHK('kerb', 'CC 1:2:4 edge kerbs (150 x 300)', false)] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len), w = E.len(p.w), gsb = E.len(p.gsb) || 0, sol = E.len(p.soling) || 0, base = E.len(p.pcct) || 0, top = E.len(p.top);
    b.sec('PREPARATION & BASE');
    if (CHKv(p.prep)) b.S('16.1', 'Preparation of subgrade', [R('Formation', 1, len, w)]);
    if (sol) b.N('NS-1', 'Stone soling', [R('Soling', 1, len, w, sol)]);
    if (gsb) b.S('16.82.1', 'Granular sub-base', [R('GSB', 1, len, w, gsb)]);
    b.sec('PAVEMENT');
    if (p.type === 'cc') {
      if (base) b.S('4.4.7', 'CC 1:4:8 base', [R('Base', 1, len, w, base)]);
      const tr = [R('Wearing slab', 1, len, w, top)];
      if (p.tmix === 'm30') { b.S('5.34.1', 'M-25 design mix pavement', tr); b.S('5.35.1', 'Extra for M-30', tr); } else b.S(p.tmix, 'Concrete wearing slab', tr);
      b.S('5.9.1', 'Shuttering - pavement edges', [R('Side forms', 2, len, null, round(top + base)), R('Transverse joints', Math.max(Math.ceil(len / (E.len(p.joint) || 4)) - 1, 0), w, null, top)]);
    } else b.S('31.70', '60 mm paver blocks', [R('Path', 1, len, w)]);
    if (CHKv(p.kerb)) { b.sec('KERBS'); b.S('4.7.2', 'CC 1:2:4 kerbs', [R('Both edges', 2, len, 0.15, 0.3)]); b.S('5.9.1', 'Shuttering - kerbs', [R('Faces', 4, len, null, 0.3)]); }
    return { sections: b.secs, facts: [['Area', round(len * w) + ' sqm']], per: ['per sqm', len * w] };
  }
};
const road = {
  id: 'road', name: 'Bituminous road', icon: 'road', blurb: 'Sub-grade, GSB, WMM, tack coat, bituminous macadam and surfacing.',
  groups: [
    { title: 'Road', fields: [F('len', 'Length', '1000'), F('w', 'Carriageway width', '3.75'), CHK('prep', 'Preparation of subgrade', false), F('gsb', 'GSB thickness (0 = none)', '0.2'), F('gsbx', 'GSB extra width (total)', '0.5'), F('wmm', 'WMM total thickness (0 = none)', '0.15'), F('wmmx', 'WMM extra width (total)', '0.25')] },
    { title: 'Bituminous layers', fields: [SEL('tack1', 'Prime / tack coat on WMM', [['16.39.1.1', 'Emulsion tack coat on WBM / WMM'], ['16.38.1', 'Hot bitumen tack coat on WBM'], ['none', 'None']]), F('bm', 'Bituminous macadam thickness (0 = none)', '0.05'),
      SEL('surf', 'Surfacing', [['16.64.1', 'Semi dense bituminous concrete'], ['16.41', '2.5 cm premix carpet'], ['16.40.1', '2 cm premix carpet'], ['none', 'None']]), CHK('seal', 'Seal coat over premix carpet', true, { show: p => /^16\.4/.test(p.surf) }), CHK('tack2', 'Tack coat before surfacing', true)] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len), w = E.len(p.w), gsb = E.len(p.gsb) || 0, wmm = E.len(p.wmm) || 0, bm = E.len(p.bm) || 0;
    b.sec('SUB-GRADE & GRANULAR LAYERS');
    if (CHKv(p.prep)) b.S('16.1', 'Preparation of subgrade', [R('Formation', 1, len, round(w + (E.len(p.gsbx) || 0)))]);
    if (gsb) b.S('16.82.1', 'Granular sub-base', [R('GSB', 1, len, round(w + (E.len(p.gsbx) || 0)), gsb)]);
    if (wmm) b.S('16.83', 'Wet mix macadam', [R('WMM', 1, len, round(w + (E.len(p.wmmx) || 0)), wmm)]);
    b.sec('BITUMINOUS WORK');
    const area = [R('Carriageway', 1, len, w)];
    if (p.tack1 !== 'none' && (bm || p.surf !== 'none')) b.S(p.tack1, 'Tack coat on granular surface', area);
    if (bm) b.S('16.63.1A', 'Bituminous macadam', [R('BM', 1, len, w, bm)]);
    if (CHKv(p.tack2) && bm && p.surf !== 'none') b.S('16.39.1.2', 'Tack coat on bituminous surface', area);
    if (p.surf !== 'none') b.S(p.surf, 'Surfacing course', area);
    if (CHKv(p.seal) && /^16\.4/.test(p.surf)) b.S('16.48', 'Seal coat', area);
    return { sections: b.secs, facts: [['Area of carriageway', round(len * w) + ' sqm']], per: ['per km', len / 1000] };
  }
};

/* =====================================================================
   TANKS
   ===================================================================== */
const septic = {
  id: 'septic', name: 'Septic tank & soak pit', icon: 'septic', blurb: 'Brick septic tank with RCC cover, manholes and soak pit.',
  groups: [{ title: 'Tank (inside sizes)', fields: [F('L', 'Length', '2.5'), F('B', 'Breadth', '1.1'), F('D', 'Total depth (liquid + free board)', '1.5'), NUM('tanks', 'Number of tanks', 1), SEL('t', 'Wall thickness', [['0.23', '230 mm'], ['0.345', '345 mm']]), SEL('mortar', 'Brick work mortar', BRICK, '6.1.4'), F('ts', 'Cover slab thickness', '0.1'), SEL('pcc', 'Bed concrete', PCC), F('bed', 'Bed thickness', '0.15'), NUM('mh', 'Manhole openings per tank', 2), NUM('soak', 'Soak pits', 1), SEL('soakt', 'Soak pit', [['20.26', '2.5 m dia x 3.0 m deep'], ['20.27', '1.2 x 1.2 x 1.2 m brickbat filled']]), F('pipe', 'S.W. pipe 100 mm to soak pit', '5'), NUM('kg', 'Steel in cover slab (kg/cum)', 90), ...excFields] }],
  build(p) {
    const b = Builder(), L = E.len(p.L), B = E.len(p.B), D = E.len(p.D), t = +p.t, n = +p.tanks || 1, ts = E.len(p.ts), bed = E.len(p.bed), oL = round(L + 2 * t), oB = round(B + 2 * t), dep = round(D + bed);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for septic tank', [R('Tank pit', n, round(oL + 0.3), round(oB + 0.3), dep)], dep);
    b.sec('TANK');
    b.S(p.pcc, 'Bed concrete', [R('Floor bed', n, round(oL + 0.15), round(oB + 0.15), bed)]);
    const wr = [R('Long walls', 2 * n, oL, t, D), R('Short walls', 2 * n, B, t, D), R('Baffle wall', n, B, 0.23, round(D * 0.6))];
    b.S(p.mortar, 'Brick work in tank walls', wr);
    b.S('13.9.1', '20 mm plaster 1:3 with neat cement finish', [R('Long walls inside', 2 * n, L, null, D), R('Short walls inside', 2 * n, B, null, D), R('Floor', n, L, B), R('Baffle, both faces', 2 * n, B, null, round(D * 0.6))]);
    const sl = [R('Cover slab', n, oL, oB, ts)]; conc(b, p, 'slab', 'plinth', 'in cover slab', sl);
    b.S('5.9.3', 'Shuttering - cover slab', [R('Soffit', n, L, B)]); b.S('5.9.16.1', 'Shuttering - slab edge', [R('Perimeter', n, round(2 * (oL + oB)))]);
    steel(b, 'plinth', 'Reinforcement Fe-500D', [['Cover slab', vol(sl), +p.kg]]);
    b.S('20.16', 'C.I. covers 300 x 300 at inspection openings', [R('Openings', n * (+p.mh || 0), 1)]);
    b.sec('SOAK PIT & CONNECTIONS');
    b.S(p.soakt, 'Soak pit', [R('Soak pits', +p.soak || 0, 1)]);
    b.S('20.1.1', 'S.W. pipe 100 mm', [R('Connection', n, E.len(p.pipe) || 0)]);
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling around tank', [R('Pit', n, round(oL + 0.3), round(oB + 0.3), dep), ded('tank body', n, oL, oB, D), ded('bed', n, round(oL + 0.15), round(oB + 0.15), bed)], { fill: 1 });
    return { sections: b.secs, facts: [['Capacity (approx.)', Math.round(L * B * (D - 0.3) * 1000 * n) + ' litres']] };
  }
};
const tank = {
  id: 'tank', name: 'RCC water tank (sump)', icon: 'tank', blurb: 'Underground or ground level rectangular RCC tank with water proofing.',
  groups: [{ title: 'Tank (inside sizes)', fields: [F('L', 'Length', '4'), F('B', 'Breadth', '3'), F('D', 'Depth', '2'), F('tw', 'Wall thickness', '0.2'), F('tb', 'Base slab thickness', '0.25'), F('ts', 'Roof slab thickness', '0.15'), F('bg', 'Depth below ground (to underside of base)', '1.5'), SEL('mix', 'Concrete mix', MIX, 'm25'), NUM('kg', 'Steel (kg per cum)', 110), SEL('wp', 'Water proofing', [['cryst', 'Crystalline slurry inside'], ['plaster', '20 mm cement plaster with neat cement'], ['both', 'Both']]), SEL('pcc', 'Levelling concrete', PCC), F('pcct', 'Thickness', '0.1'), ...excFields] }],
  build(p) {
    const b = Builder(), L = E.len(p.L), B = E.len(p.B), D = E.len(p.D), tw = E.len(p.tw), tb = E.len(p.tb), ts = E.len(p.ts), bg = E.len(p.bg), pcct = E.len(p.pcct), oL = round(L + 2 * tw), oB = round(B + 2 * tw), dep = round(bg + pcct);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for tank', [R('Tank pit (0.5 m working space)', 1, round(oL + 1), round(oB + 1), dep)], dep);
    b.sec('RCC WORK');
    b.S(p.pcc, 'Levelling concrete', [R('Below base', 1, round(oL + 0.5), round(oB + 0.5), pcct)]);
    const base = [R('Base slab (0.15 m toe all round)', 1, round(oL + 0.3), round(oB + 0.3), tb)], wr = [R('Long walls', 2, oL, tw, D), R('Short walls', 2, B, tw, D)], roof = [R('Roof slab', 1, oL, oB, ts)];
    conc(b, p, 'footing', 'plinth', 'in base slab', base); conc(b, p, 'wall', 'above', 'in walls', wr); conc(b, p, 'slab', 'above', 'in roof slab', roof);
    b.S('5.9.1', 'Shuttering - base edges', [R('Edges', 1, round(2 * (oL + oB + 0.6)), null, tb)]);
    b.S('5.9.2', 'Shuttering - walls', [R('Outer faces', 1, round(2 * (oL + oB)), null, D), R('Inner faces', 1, round(2 * (L + B)), null, D)]);
    b.S('5.9.3', 'Shuttering - roof slab', [R('Soffit', 1, L, B)]); b.S('5.9.16.1', 'Shuttering - roof edge', [R('Perimeter', 1, round(2 * (oL + oB)))]);
    steel(b, 'plinth', 'Reinforcement Fe-500D', [['Base slab', vol(base), +p.kg], ['Walls', vol(wr), +p.kg], ['Roof slab', vol(roof), +p.kg]]);
    b.sec('WATER PROOFING & FITTINGS');
    const vert = [R('Inner walls', 1, round(2 * (L + B)), null, D)], hor = [R('Floor', 1, L, B)];
    if (p.wp !== 'plaster') { b.S('23.19.1', 'Crystalline slurry on vertical surfaces', vert); b.S('23.19.2', 'Crystalline slurry on floor', hor); }
    if (p.wp !== 'cryst') b.S('13.9.1', '20 mm plaster 1:3 with neat cement finish', vert.concat(hor));
    b.S('20.16', 'C.I. cover at access opening', [R('Access', 1, 1)]);
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling around tank', [R('Pit', 1, round(oL + 1), round(oB + 1), dep), ded('tank body below ground', 1, oL, oB, bg), ded('levelling concrete', 1, round(oL + 0.5), round(oB + 0.5), pcct)], { fill: 1 });
    return { sections: b.secs, facts: [['Capacity', Math.round(L * B * (D - 0.2) * 1000) + ' litres (0.2 m free board)']] };
  }
};

/* =====================================================================
   ROOF REPLACEMENT, CUSTOM
   ===================================================================== */
const reroof = {
  id: 'roof', name: 'CGI roof (new / replacement)', icon: 'roof', blurb: 'Timber truss and corrugated sheet roofing, with dismantling of old roof.',
  groups: [{ title: 'Roof plan', fields: [F('L', 'Building length', '12'), F('B', 'Building width', '6'), F('rise', 'Roof rise', '1.5'), F('over', 'Eaves overhang', '0.6'), SEL('sheet', 'Sheet gauge', [['12.1.5', '0.63 mm'], ['12.1.4', '0.80 mm'], ['12.1.6', '0.50 mm']]), CHK('dis', 'Dismantle existing sheet roofing', true), CHK('timber', 'New trusses & purlins', true), SEL('truss', 'Truss & purlins', [['9.3.1', 'Timber - 2nd class kail'], ['9.3.2', 'Timber - 1st class budloo / fir'], ['10.16.3', 'Tubular steel']]), NUM('trkg', 'Steel in roof frame (kg per sqm of plan)', 14, { show: p => p.truss === '10.16.3' }), CHK('ceil', 'New timber plank ceiling', false)] }],
  build(p) {
    const b = Builder(), L = E.len(p.L), B = E.len(p.B), o = E.len(p.over), rise = E.len(p.rise), slope = Math.sqrt(((B + 2 * o) / 2) ** 2 + rise ** 2);
    if (CHKv(p.dis)) { b.sec('DISMANTLING'); b.S('15.28.1', 'Dismantling G.S. sheet roofing', [R('Two slopes', 2, round(L + 2 * o), round(slope))]); }
    const tmp = Builder(); cgiRoof(tmp, p, L, B);
    const s = tmp.secs[0]; if (!CHKv(p.timber)) s.items = s.items.filter(i => !i.frame);
    b.secs.push(s);
    if (CHKv(p.ceil)) { b.sec('CEILING'); b.S('12.34.5', 'Timber plank ceiling', [R('Ceiling', 1, L, B)]); }
    return { sections: b.secs, facts: [['Sheeted area', round(2 * (L + 2 * o) * slope) + ' sqm']], per: ['per sqm of plan area', L * B] };
  }
};
/* =====================================================================
   REPAIRS & RENOVATION
   ===================================================================== */
const repaint = {
  id: 'paint', name: 'Painting & minor repairs', icon: 'brush', blurb: 'Repainting of rooms, external walls, wood work and CGI roof, with plaster patch repairs.',
  groups: [
    { title: 'Rooms', fields: [NUM('n', 'Number of similar rooms', 4), F('L', 'Room length', '4.5'), F('B', 'Room width', '3.6'), F('H', 'Room height', '3.3'), NUM('doors', 'Doors in all (shutters)', 4), F('dw', 'Door width', '1.0'), F('dh', 'Door height', '2.1'), NUM('wins', 'Windows in all', 8), F('ww', 'Window width', '1.5'), F('wh', 'Window height', '1.35'), CHK('ceil', 'Include ceilings', true)] },
    { title: 'Interior work', fields: [SEL('in', 'Wall finish', [['13.116', 'Oil bound washable distemper'], ['13.106', 'Plastic emulsion paint'], ['13.96.1', 'White washing'], ['none', 'None']]), CHK('scrape', 'Scrape old finish first', true), CHK('putty', 'Wall putty 1 mm', false), NUM('patch', 'Plaster patch repair (% of wall area)', 5)] },
    { title: 'Exterior, wood work & roof', fields: [F('elen', 'External wall length to paint (0 = none)', '30'), F('eh', 'External height', '3.9'), SEL('ex', 'External paint', [['13.119.1', 'Acrylic smooth exterior paint'], ['13.117.2', 'Water proof cement paint']]), CHK('wood', 'Enamel paint on doors and windows', true), F('roofA', 'CGI roof to be painted - sloping length (0 = none)', '0'), F('roofB', 'CGI roof - total sloping width', '9')] }
  ],
  build(p) {
    const b = Builder(), n = +p.n || 0, L = E.len(p.L), B = E.len(p.B), H = E.len(p.H), nd = +p.doors || 0, nw = +p.wins || 0, dw = E.len(p.dw), dh = E.len(p.dh), ww = E.len(p.ww), wh = E.len(p.wh);
    const walls = [R('Walls (perimeter x height)', n, round(2 * (L + B)), null, H), ded('doors', nd, dw, null, dh), ded('windows', nw, ww, null, wh)];
    const all = CHKv(p.ceil) ? walls.concat([R('Ceilings', n, L, B)]) : walls;
    const wallA = Math.max(0, vol(walls)), patch = round(wallA * (+p.patch || 0) / 100);
    const el = E.len(p.elen) || 0, ext = el ? [R('External walls', 1, el, null, E.len(p.eh))] : [];
    b.sec('REPAIRS');
    if (patch) b.S('14.1.2', 'Patch repair to plaster', [R('Patches (' + p.patch + '% of wall area)', null, null, null, null, patch)]);
    if (p.in !== 'none') {
      b.sec('INTERNAL FINISHING');
      if (CHKv(p.scrape)) b.S(p.in === '13.96.1' ? '13.97' : '13.100', 'Scraping old finish', all);
      if (CHKv(p.putty)) b.S('13.88.1', 'Wall putty 1 mm', all);
      b.S(p.in, 'Painting walls' + (CHKv(p.ceil) ? ' and ceilings' : ''), all);
    }
    if (el) { b.sec('EXTERNAL FINISHING'); if (CHKv(p.scrape)) b.S('13.100', 'Scraping old external paint', ext); b.S(p.ex, 'External painting', ext); }
    if (CHKv(p.wood)) { b.sec('WOOD WORK'); b.S('13.107', 'Enamel paint on doors and windows', [R('Door shutters, both faces', nd, dw, null, dh, 2.4), R('Windows, both faces incl. frames', nw, ww, null, wh, 1.8)]); }
    const ra = E.len(p.roofA) || 0;
    if (ra) { b.sec('CGI ROOF'); b.S('13.101', 'Repainting of G.S. sheet roof', [R('Roof surface', 1, ra, E.len(p.roofB))]); }
    return { sections: b.secs, facts: [['Rooms', n], ['Internal area', round(Math.max(0, vol(all))) + ' sqm']] };
  }
};
const flooring = {
  id: 'floor', name: 'Flooring replacement', icon: 'tiles', blurb: 'Dismantling of old floor, concrete base and new tile or cement concrete flooring.',
  groups: [
    { title: 'Area', fields: [NUM('n', 'Number of similar rooms', 2), F('L', 'Room length', '5'), F('B', 'Room width', '4')] },
    { title: 'Work', fields: [SEL('old', 'Existing floor to dismantle', [['15.23.2', 'Tiles, 25 to 40 mm thick'], ['15.23.1', 'Tiles, 10 to 25 mm thick'], ['cc', 'Cement concrete floor'], ['none', 'Nothing to dismantle']]), F('oldt', 'Old concrete thickness', '0.075', 'len', { show: p => p.old === 'cc' }), F('base', 'New base concrete 1:4:8 (0 = none)', '0'),
      SEL('floor', 'New flooring', [['11.52.2', 'Vitrified tiles 600x600'], ['11.50.2', 'Ceramic glazed tiles'], ['11.3.2', 'CC 1:2:4 flooring 40 mm'], ['11.3.3', 'CC 1:2:4 flooring 50 mm'], ['11.60', 'Crazy ceramic tile flooring']]), CHK('skirt', 'Vitrified tile skirting', true, { show: p => p.floor === '11.52.2' })] }
  ],
  build(p) {
    const b = Builder(), n = +p.n || 0, L = E.len(p.L), B = E.len(p.B), base = E.len(p.base) || 0, area = [R('Rooms', n, L, B)];
    b.sec('DISMANTLING & BASE');
    if (p.old === 'cc') b.S('15.2.1', 'Demolishing old concrete floor', [R('Old floor', n, L, B, E.len(p.oldt))]);
    else if (p.old !== 'none') b.S(p.old, 'Dismantling old tile floor', area);
    if (base) b.S('4.4.7', 'CC 1:4:8 base', [R('Base', n, L, B, base)]);
    b.sec('NEW FLOORING');
    b.S(p.floor, 'New flooring', area);
    if (p.floor === '11.52.2' && CHKv(p.skirt)) b.S('11.56.2', 'Vitrified tile skirting 100 mm', [R('Perimeter x 0.10', n, round(2 * (L + B)), null, 0.1)]);
    return { sections: b.secs, facts: [['Floor area', round(n * L * B) + ' sqm']], per: ['per sqm', n * L * B] };
  }
};
const ceiling = {
  id: 'ceil', name: 'Ceiling (Khatamband / false)', icon: 'ceiling', blurb: 'Khatamband, timber plank, gypsum board, POP or grid tile ceiling.',
  groups: [{ title: 'Ceiling', fields: [NUM('n', 'Number of similar rooms', 1), F('L', 'Room length', '5'), F('B', 'Room width', '4'),
    SEL('type', 'Type of ceiling', [['12.71.1', 'Khatamband - Changez Khani'], ['12.71.2', 'Khatamband - Chaar Gul'], ['12.71.3', 'Khatamband - Chaar Phool'], ['12.71.4', 'Khatamband - Pahal Gardan'], ['12.71.5', 'Khatamband - Dawaz-dal-i-girde'], ['12.71.6', 'Khatamband - Paanch Murabah'], ['12.34.5', 'Timber plank ceiling (budloo / fir)'], ['12.62.1', 'Gypsum board on G.I. frame'], ['12.64.3', 'Tile ceiling on G.I. grid (595 x 595)'], ['12.47.2', 'Plaster of Paris tile ceiling with M.S. frame']]),
    SEL('frame', 'Wooden frame', [['9.4.6', 'Budloo / fir wood'], ['9.4.7', 'Treated hollock wood']], '9.4.6', { show: p => /^12\.(71|34)/.test(p.type) })] }],
  build(p) {
    const b = Builder(), n = +p.n || 0, L = E.len(p.L), B = E.len(p.B);
    if (/^12\.(71|34)/.test(p.type)) {
      b.sec('FRAME WORK');
      b.S(p.frame, 'Wooden ceiling frame', [R('Main members 50 x 75 @ 0.6 m c/c', n * (Math.ceil(B / 0.6) + 1), L, 0.05, 0.075), R('Cross members 50 x 75 @ 1.2 m c/c', n * (Math.ceil(L / 1.2) + 1), B, 0.05, 0.075)]);
    }
    b.sec('CEILING');
    b.S(p.type, 'Ceiling', [R('Rooms', n, L, B)]);
    return { sections: b.secs, facts: [['Ceiling area', round(n * L * B) + ' sqm']], per: ['per sqm', n * L * B] };
  }
};
const terrace = {
  id: 'wproof', name: 'Roof terrace treatment', icon: 'drop', blurb: 'Water proofing of flat RCC roofs: liquid membrane, bitumen felt or mud phaska with tiles.',
  groups: [{ title: 'Terrace', fields: [F('L', 'Length', '12'), F('B', 'Width', '9'), F('up', 'Upturn along parapet (0 = none)', '0.3'), F('old', 'Old mud phaska to remove - thickness (0 = none)', '0'),
    SEL('t', 'New treatment', [['23.18', 'Elastomeric liquid membrane (3 coats)'], ['23.8.1', 'Bitumen felt, four courses'], ['12.25.1', 'Mud phaska with brick tiles'], ['12.27', 'Brick tiles in cement mortar']])] }],
  build(p) {
    const b = Builder(), L = E.len(p.L), B = E.len(p.B), up = E.len(p.up) || 0, old = E.len(p.old) || 0;
    if (old) { b.sec('DISMANTLING'); b.S('15.27', 'Removing old mud phaska', [R('Terrace', 1, L, B, old)]); }
    b.sec('WATER PROOFING');
    const rows = [R('Terrace', 1, L, B)];
    if (up && /^23\./.test(p.t)) rows.push(R('Upturn along parapet', 1, round(2 * (L + B)), null, up));
    b.S(p.t, 'Roof treatment', rows);
    return { sections: b.secs, facts: [['Terrace area', round(L * B) + ' sqm']], per: ['per sqm of terrace', L * B] };
  }
};
const dismantle = {
  id: 'dism', name: 'Dismantling works', icon: 'hammer', blurb: 'Demolition of brick work, concrete, R.C.C., plaster, CGI roofing, doors and windows.',
  groups: [{ title: 'Quantities (enter 0 where not needed)', fields: [NUM('bl', 'Brick walls - length (m)', 10), NUM('bh', 'Brick walls - height (m)', 3), NUM('bt', 'Brick walls - thickness (m)', 0.23), NUM('rcc', 'R.C.C. work (cum)', 2), NUM('cc', 'Cement concrete 1:3:6 or richer (cum)', 0), NUM('pl', 'Old plaster (sqm)', 0), NUM('gs', 'G.S. sheet roofing (sqm)', 0), NUM('dr', 'Doors / windows up to 3 sqm (nos)', 4)] }],
  build(p) {
    const b = Builder(), q = k => +p[k] || 0, one = (d, v) => [R(d, null, null, null, null, v)];
    b.sec('DISMANTLING');
    b.S('15.7.4', 'Demolishing brick work in cement mortar', [R('Walls', 1, q('bl'), q('bt'), q('bh'))]);
    b.S('15.3', 'Demolishing R.C.C. work', one('R.C.C. as measured', q('rcc')));
    b.S('15.2.1', 'Demolishing cement concrete', one('Concrete as measured', q('cc')));
    b.S('15.56', 'Dismantling old plaster', one('Plaster as measured', q('pl')));
    b.S('15.28.1', 'Dismantling G.S. sheet roofing', one('Roofing as measured', q('gs')));
    b.S('15.12.1', 'Dismantling doors and windows', [R('Doors and windows', q('dr'))]);
    return { sections: b.secs, facts: [] };
  }
};

/* =====================================================================
   STEEL, FENCING, STEPS, ROAD SAFETY
   ===================================================================== */
const shed = {
  id: 'shed', name: 'Steel shed (CGI roof)', icon: 'shed', blurb: 'Parking, store or work shed: footings, steel columns, tubular trusses, CGI sheets and floor.',
  groups: [
    { title: 'Shed', fields: [F('L', 'Length', '12'), F('B', 'Width (span)', '6'), F('H', 'Eaves height', '3.0'), F('rise', 'Roof rise', '1.2'), F('over', 'Eaves overhang', '0.45'), F('sp', 'Column spacing along length', '3.0')] },
    { title: 'Steel & sheets', fields: [NUM('col', 'Column section weight (kg per m)', 14.9), NUM('trkg', 'Trusses & purlins (kg per sqm of plan)', 14), SEL('sheet', 'Sheet gauge', [['12.1.5', '0.63 mm G.S. sheet'], ['12.1.4', '0.80 mm G.S. sheet'], ['12.1.6', '0.50 mm G.S. sheet']]), F('side', 'Side sheeting height on 3 sides (0 = none)', '0')] },
    { title: 'Foundation & floor', fields: [...excFields, F('fs', 'Footing size (square)', '0.9'), F('ft', 'Footing thickness', '0.3'), F('fd', 'Foundation depth', '1.0'), NUM('kg', 'Steel in footings and pedestals (kg/cum)', 80), F('floor', 'CC 1:2:4 floor thickness (0 = none)', '0.1')] }
  ],
  build(p) {
    const b = Builder(), L = E.len(p.L), B = E.len(p.B), H = E.len(p.H), rise = E.len(p.rise), o = E.len(p.over), sp = E.len(p.sp), fs = E.len(p.fs), ft = E.len(p.ft), fd = E.len(p.fd), side = E.len(p.side) || 0, fl = E.len(p.floor) || 0;
    const nc = 2 * (Math.ceil(L / sp - 1e-9) + 1), Lr = L + 2 * o, slope = Math.sqrt((B / 2 + o) ** 2 + (rise * (B / 2 + o) / (B / 2)) ** 2), ped = Math.max(fd - 0.1 - ft, 0) + 0.15;
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for column footings', [R('Footing pits', nc, round(fs + 0.3), round(fs + 0.3), fd)], fd);
    b.sec('FOOTINGS');
    b.S('4.4.7', 'CC 1:4:8 bed', [R('Below footings', nc, round(fs + 0.15), round(fs + 0.15), 0.1)]);
    const foot = [R('Footings', nc, fs, fs, ft)], pr = [R('Pedestals', nc, 0.3, 0.3, round(ped))];
    conc(b, p, 'footing', 'plinth', 'in footings', foot); conc(b, p, 'column', 'plinth', 'in pedestals', pr);
    b.S('5.9.1', 'Shuttering - footings', [R('Sides', nc, round(4 * fs), null, ft)]);
    b.S('5.9.6', 'Shuttering - columns', [R('Pedestals', nc, 1.2, null, round(ped))]);
    steel(b, 'plinth', 'Reinforcement Fe-500D', [['Footings and pedestals', vol(foot) + vol(pr), +p.kg]]);
    b.sec('STEEL WORK & ROOFING');
    b.S('10.2.2', 'Structural steel columns and base plates', [R('Columns x kg/m', nc, H, null, null, +p.col), R('Base plates 250 x 250 x 10', nc, null, null, null, 4.9)]);
    b.S('10.16.3', 'Tubular steel trusses and purlins', [R('Plan area incl. overhang x kg/sqm', 1, round(Lr), round(B + 2 * o), null, +p.trkg)]);
    b.S(p.sheet, 'Corrugated G.S. sheet roofing', [R('Two slopes', 2, round(Lr), round(slope))]);
    b.S(p.sheet === '12.1.4' ? '12.4.1' : p.sheet === '12.1.6' ? '12.4.3' : '12.4.2', 'G.S. sheet ridge', [R('Ridge', 1, round(Lr))]);
    b.S(p.sheet === '12.1.4' ? '12.7.1' : '12.7.2', 'G.S. sheet eaves gutter', [R('Both eaves', 2, round(Lr))]);
    if (side) b.S(p.sheet, 'G.S. sheet side cladding', [R('Back wall', 1, L, null, side), R('Two ends', 2, B, null, side)]);
    b.S('13.61', 'Painting on G.S. sheets', [R('Roof', 2, round(Lr), round(slope)), side ? R('Cladding', 1, round(L + 2 * B), null, side) : null]);
    if (fl) { b.sec('FLOOR'); b.N('NS-1', 'Stone soling under floor', [R('Floor', 1, L, B, 0.15)]); b.S('4.4.7', 'CC 1:4:8 under floor', [R('Floor', 1, L, B, 0.075)]); b.S('4.4.3', 'CC 1:2:4 floor', [R('Floor', 1, L, B, fl)]); }
    b.sec('BACKFILLING');
    b.S('2.11', 'Back filling around footings', [R('Pits', nc, round(fs + 0.3), round(fs + 0.3), fd), ded('bed', nc, round(fs + 0.15), round(fs + 0.15), 0.1), ded('footings', nc, fs, fs, ft), ded('pedestals', nc, 0.3, 0.3, round(Math.max(ped - 0.15, 0)))], { fill: 1 });
    return { sections: b.secs, facts: [['Plan area', round(L * B) + ' sqm'], ['Columns', nc]], per: ['per sqm of plan area', L * B] };
  }
};
const fence = {
  id: 'fence', name: 'Fencing (chain link / barbed wire)', icon: 'mesh', blurb: 'Angle iron posts in concrete with chain link fabric or barbed wire.',
  groups: [
    { title: 'Fence', fields: [F('len', 'Length of fencing', '100'), SEL('type', 'Type', [['16.25.1', 'G.I. chain link 50 mm mesh, 4 mm wire'], ['16.25.2', 'PVC coated chain link 50 mm mesh'], ['16.26', 'G.I. chain link 25 mm mesh, 3 mm wire'], ['barbed', 'Barbed wire only']]), F('H', 'Fence height above ground', '1.8'), F('sp', 'Post spacing', '2.5'),
      NUM('lines', 'Barbed wire lines (horizontal)', 3), NUM('pkg', 'Post angle weight (kg per m, 65x65x6 = 5.8)', 5.8)] },
    { title: 'Foundation', fields: [...excFields, F('pit', 'Pit size (square)', '0.45'), F('pd', 'Pit depth', '0.6')] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len), H = E.len(p.H), sp = E.len(p.sp), pit = E.len(p.pit), pd = E.len(p.pd), np = Math.ceil(len / sp - 1e-9) + 1, struts = (Math.floor(np / 15) + 2) * 2, lines = +p.lines || 0;
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for post pits', [R('Posts', np, pit, pit, pd), R('Struts', struts, pit, pit, pd)], pd);
    b.sec('POSTS');
    b.S('4.4.5', 'CC 1:3:6 post blocks', [R('Posts', np, pit, pit, pd), R('Struts', struts, pit, pit, pd)]);
    b.S('10.2.2', 'Angle iron posts and struts', [R('Posts (height + embedment) x kg/m', np, round(H + pd), null, null, +p.pkg), R('Struts x kg/m', struts, round(1.2 * H + pd), null, null, +p.pkg)]);
    b.S('13.70.1', 'Enamel paint on posts and struts', [R('Posts (girth 0.26)', np, 0.26, null, H), R('Struts (girth 0.26)', struts, 0.26, null, round(1.2 * H))]);
    b.sec('FENCING');
    if (p.type !== 'barbed') b.S(p.type, 'Chain link fabric', [R('Fabric', 1, len, null, H)]);
    if (lines) b.S('16.22.1', 'Barbed wire fencing', [R('Horizontal lines (total length of wire)', lines, len)]);
    return { sections: b.secs, facts: [['Length', len + ' m'], ['Posts', np], ['Struts', struts]], per: ['per running metre', len] };
  }
};
const steps = {
  id: 'steps', name: 'Steps / approach stairs', icon: 'stairs', blurb: 'Cement concrete steps on ground with soling, shuttering and tubular steel railing.',
  groups: [{ title: 'Flight', fields: [NUM('n', 'Number of steps', 20), F('w', 'Width', '1.5'), F('tr', 'Tread', '0.3'), F('ri', 'Riser', '0.15'), F('waist', 'Concrete slab below steps', '0.1'), F('land', 'Total length of landings (0 = none)', '1.5'), F('sol', 'Stone soling thickness (0 = none)', '0.15')] },
    { title: 'Railing & excavation', fields: [NUM('rails', 'Sides with railing (0, 1 or 2)', 2), NUM('rkg', 'Railing weight (kg per m)', 9), ...excFields] }],
  build(p) {
    const b = Builder(), n = +p.n || 0, w = E.len(p.w), tr = E.len(p.tr), ri = E.len(p.ri), t = E.len(p.waist), land = E.len(p.land) || 0, sol = E.len(p.sol) || 0;
    const slope = round(n * Math.sqrt(tr * tr + ri * ri)), total = round(slope + land);
    b.sec('EARTH WORK');
    excavate(b, p, 'Excavation for steps', [R('Bed of flight and landings', 1, total, round(w + 0.15), round(t + sol))], t + sol);
    b.sec('STEPS');
    if (sol) b.N('NS-1', 'Stone soling under steps', [R('Bed', 1, total, w, sol)]);
    const conc1 = [R('Slab below steps', 1, slope, w, t), R('Step wedges (half of tread x riser)', n, w, tr, ri, 0.5), land ? R('Landings', 1, land, w, t) : null].filter(Boolean);
    b.S('4.7.2', 'CC 1:2:4 in steps and landings', conc1);
    b.S('4.6.2', 'Shuttering - steps', [R('Risers', n, w, null, ri), R('Sides of slab', 2, total, null, round(t + ri / 2))]);
    const rails = +p.rails || 0;
    if (rails) { b.sec('RAILING'); b.S('10.26.2', 'Tubular steel railing', [R('Railing x kg/m', rails, total, null, null, +p.rkg)]); b.S('13.70.1', 'Enamel paint on railing', [R('Railing (length x 1 m)', rails, total, null, 1, 0.5)]); }
    return { sections: b.secs, facts: [['Total rise', round(n * ri) + ' m'], ['Length on slope', total + ' m']], per: ['per step', n] };
  }
};
const safety = {
  id: 'safety', name: 'Road parapets & markings', icon: 'sign', blurb: 'Roadside parapet blocks, road marking lines and retro reflective sign boards.',
  groups: [
    { title: 'Parapets', fields: [F('len', 'Road length needing parapets (0 = none)', '100'), F('bl', 'Length of each parapet block', '1.5'), F('gap', 'Gap between blocks', '1.5'), F('h', 'Height above ground', '0.6'), F('t', 'Thickness', '0.45'), F('fd', 'Foundation depth', '0.45'), SEL('mat', 'Material', [['stone', 'Random rubble masonry'], ['cc', 'Cement concrete 1:3:6']]), SEL('stone', 'Stone source', STONE, 'Quarry stone', { show: p => p.mat === 'stone' }), ...excFields] },
    { title: 'Markings & signs', fields: [F('mlen', 'Road length to mark (0 = none)', '1000'), NUM('mlines', 'Number of lines', 3), F('mw', 'Line width', '0.1'), NUM('tri', 'Triangular warning sign boards', 4), NUM('circ', 'Circular regulatory sign boards', 2)] }
  ],
  build(p) {
    const b = Builder(), len = E.len(p.len) || 0, bl = E.len(p.bl), gap = E.len(p.gap), h = E.len(p.h), t = E.len(p.t), fd = E.len(p.fd), nb = len ? Math.floor((len + gap) / (bl + gap) + 1e-9) : 0;
    if (nb) {
      b.sec('EARTH WORK');
      excavate(b, p, 'Excavation for parapet blocks', [R('Blocks', nb, round(bl + 0.15), round(t + 0.15), fd)], fd);
      b.sec('PARAPETS');
      const rows = [R('Blocks incl. foundation', nb, bl, t, round(h + fd))];
      if (p.mat === 'stone') { b.S('7.1.1 [' + p.stone + ']', 'Stone masonry in parapet foundation', [R('Below ground', nb, bl, t, fd)]); b.S('7.2.1 [' + p.stone + ']', 'Stone masonry in parapets', [R('Above ground', nb, bl, t, h)]); b.S('13.42.1', 'Flush pointing', [R('Faces', 2 * nb, bl, null, h)]); }
      else { b.S('4.5.5', 'CC 1:3:6 parapet blocks', rows); b.S('5.9.2', 'Shuttering - parapets', [R('Faces', 2 * nb, bl, null, round(h + fd)), R('Ends', 2 * nb, t, null, round(h + fd))]); }
      b.S('13.117.1', 'Painting parapets', [R('Faces', 2 * nb, bl, null, h), R('Top', nb, bl, t), R('Ends', 2 * nb, t, null, h)]);
      b.S('2.11', 'Back filling', [R('Working space', nb, round(bl + 0.15), round(t + 0.15), fd), ded('blocks below ground', nb, bl, t, fd)], { fill: 1 });
    }
    const ml = E.len(p.mlen) || 0;
    b.sec('MARKINGS & SIGNS');
    if (ml) b.S('16.56.1', 'Road marking paint', [R('Lines', +p.mlines || 0, ml, E.len(p.mw))]);
    b.S('16.66.2', 'Triangular retro reflective sign boards', [R('Boards', +p.tri || 0)]);
    b.S('16.66.1', 'Circular retro reflective sign boards', [R('Boards', +p.circ || 0)]);
    return { sections: b.secs, facts: [['Parapet blocks', nb]] };
  }
};

const custom = {
  id: 'custom', name: 'Frame any estimate', icon: 'plus', blurb: 'Start blank and pick any JKSOR, analysed or market item, with your own measurements.',
  groups: [{ title: 'Start', fields: [F('sec', 'First section heading', 'CIVIL WORKS', 'text')] }],
  build(p) { return { sections: [{ name: p.sec || 'CIVIL WORKS', items: [] }], facts: [] }; }
};

const aiWork = { id: 'ai', name: 'Described work (AI framed)', hidden: true, icon: 'plus', blurb: '', groups: [{ title: 'Description given', fields: [{ k: 'text', label: 'Work described', type: 'text', def: '' }, { k: 'place', label: 'Location', type: 'text', def: '' }, { k: 'engine', label: 'Engine used', type: 'text', def: '' }] }], build: () => ({ sections: [], facts: [] }) };
E.STRUCTURES = [loadBearing, framed, rwall, drain, bwall, slabCulvert, pipeCulvert, lane, road, safety, septic, tank, shed, reroof, repaint, flooring, ceiling, terrace, fence, steps, dismantle, custom, aiWork];
E.byId = id => E.STRUCTURES.find(s => s.id === id);
E.defaults = s => { const p = {}; s.groups.forEach(g => g.fields.forEach(f => p[f.k] = f.def)); return p; };
E.validate = function (s, p) {
  const bad = [];
  s.groups.forEach(g => g.fields.forEach(f => {
    if (f.show && !f.show(p)) return; const v = p[f.k];
    if (f.opt && (v === '' || v == null)) return;
    if (f.type === 'len') { const x = E.len(v); if (!isFinite(x) || x < 0) bad.push(f.label); else if (x === 0 && !/0 = none/.test(f.label)) bad.push(f.label + ' cannot be zero'); }
    if (f.type === 'num' && !(isFinite(+v) && +v >= 0 && v !== '')) bad.push(f.label);
    if (f.type === 'list') { const a = E.lenList(v); if (!a.length || a.some(x => !(x > 0)) || a.length > 30) bad.push(f.label); }
  }));
  return bad;
};

/* ---------- project defaults ---------- */
E.LEADS = [['brick', 'Bricks', '1.1.8', 25], ['sand', 'Sand', '1.1.5', 40], ['agg', 'Stone aggregate below 40 mm', '1.1.5', 15], ['agg40', 'Stone aggregate 40 mm and above', '1.1.6', 7], ['stone', 'Building / soling stone', '1.1.7', 7], ['cement', 'Cement', '1.1.10', 0], ['steel', 'Steel', '1.1.11', 0], ['earth', 'Surplus excavated earth', '1.1.2', 5]];
E.settings = () => ({ basis: E.basis(), factorS: 1, factorN: 1, cont: 1.54, elec: 0, phe: 0, lumps: [], leads: Object.fromEntries(E.LEADS.map(l => [l[0], l[3]])) });

E.carriageRate = function (code, km, db) {
  const c = db.carriage[code]; if (!c || !(km > 0)) return 0;
  const r = c[2]; let v = r[Math.max(0, Math.min(5, Math.ceil(km)) - 1)];
  if (km > 5) v += (Math.min(km, 10) - 5) * r[5];
  if (km > 10) v += (Math.min(km, 20) - 10) * r[6];
  if (km > 20) v += (km - 20) * r[7];
  return round(v, 2);
};

/* ---------- live rate basis: current basic rates re-price the Binder analyses ---------- */
const CHAIN = 1.01 * 1.1405 * 1.15 * 1.01;
E.CHAIN = CHAIN;
E.basis = () => ({ Labour: 0, Material: 0, Plant: 0, br: {} });
E.basisActive = st => { const b = st && st.basis; return !!b && (!!+b.Labour || !!+b.Material || !!+b.Plant || Object.keys(b.br || {}).length > 0); };
E.nowRate = function (code, db, st) {
  const x = db.basic[code]; if (!x) return null;
  const b = st && st.basis; if (!b) return x[3];
  if (b.br && b.br[code] != null) return +b.br[code];
  return round(x[3] * (1 + (+b[x[4]] || 0) / 100));
};
E.priced = function (db, st) {
  if (!E.basisActive(st)) return db;
  const basic = {};
  for (const k in db.basic) { const x = db.basic[k].slice(); x[3] = E.nowRate(k, db, st); basic[k] = x; }
  return Object.assign({}, db, { basic });
};
/* re-analyse one scheduled item: published rate + effect of changed basic rates, carried through the Binder additions */
E.sorLive = function (code, db, st, depth = 0) {
  const s = db.sor[code], pub = s ? s[3] : null, base = code.split(' ')[0], list = db.an && db.an[base];
  if (!list || !list.length) return null;
  const gap = v => v.s == null || pub == null ? 1e12 : Math.abs(v.s - pub);
  const v = list.slice().sort((a, b) => gap(a) - gap(b))[0];
  if (!(v.q > 0)) return null;
  /* what the printed figures imply: divisor (q may be quoted per quintal while the rate is per kg) and mark-up over the lines */
  const printed = v.r.reduce((a, r) => a + (r[0] === '#' ? 0 : r[5] || 0), 0);
  if (!(printed > 0) || !(v.s > 0)) return null;
  let per = 0, mark = 0, kind = '';
  for (const f of [1, 100, 10, 1000, 0.1, 0.01]) {
    const k = v.s * v.q * f / printed;
    if (Math.abs(k / CHAIN - 1) < 0.002) { per = v.q * f; mark = CHAIN; kind = 'full'; break; }
    if (Math.abs(k - 1) < 0.002) { per = v.q * f; mark = 1; kind = 'cost'; break; }
  }
  if (!kind) for (const f of [1, 100, 10, 1000]) { const k = v.s * v.q * f / printed; if (k > 0.9 && k < 1.42) { per = v.q * f; mark = k; kind = 'approx'; break; } }
  if (!kind) return null;
  let sum = 0, changed = 0, W = 0;
  const rows = v.r.map(r => {
    if (r[0] === '#') return { head: r[1] };
    const o = { code: r[0], desc: r[1], unit: r[2], qty: r[3], was: r[4], rate: r[4], amount: r[5] || 0 };
    const b = db.basic[r[0]], ref = !r[0] && /rate/i.test(r[1]) && (String(r[1]).match(/item\s*(?:number|no)?\.?\s*(\d+(?:\.\d+)+)/i) || [])[1];
    if (b && b[3] > 0) {
      const now = E.nowRate(r[0], db, st);
      if (Math.abs(now - b[3]) > 1e-9) { const k = now / b[3]; o.rate = round(r[4] * k); const d = (r[5] || 0) * (k - 1); o.amount = (r[5] || 0) + d; sum += d; o.changed = true; changed++; }
    } else {
      const code = ref || (r[0] && !b && db.sor[r[0]] ? r[0] : '');
      if (code && code !== base && depth < 3) {
        o.sub = code; const sub = E.sorLive(code, db, st, depth + 1);
        if (sub && sub.delta) { const d = (+r[3] || 0) * sub.delta; o.rate = round(r[4] + sub.delta); o.amount = (r[5] || 0) + d; sum += d; o.changed = true; changed++; }
      }
    }
    W += o.amount; return o;
  });
  const delta = sum * mark / per, ref = pub != null ? pub : v.s;
  const rate = !changed ? ref : round(Math.round((ref + delta) / 0.05) * 0.05);
  return { v, rows, pub: ref, delta: changed ? rate - ref : 0, rate, changed, kind, full: kind === 'full', mark, W, per };
};
/* market rate framed from quotations: average + carriage % + 15% CPOH and 1% cess */
E.makeMarket = function (code, desc, unit, quotes, carriagePct, src) {
  const n = quotes.length, w = 1 / n;
  const q = quotes.map(x => [x[0], x[1] || '', x[2] === 'ex-GST' ? 'ex-GST' : 'incl. GST', +x[3], round(w, 6), round(+x[3] * w * (x[2] === 'ex-GST' ? 1.18 : 1))]);
  const avg = quotes.reduce((a, x) => a + (+x[3]) * w * (x[2] === 'ex-GST' ? 1.18 : 1), 0), car = avg * carriagePct / 100, sub = avg + car, add = sub * (1.15 * 1.01 - 1);
  return { c: code, d: desc, u: unit, r: round(Math.round((sub + add) / 0.05) * 0.05), q, cp: carriagePct, s: [['Average of quotations (incl. GST)', round(avg)], ['Add carriage, unloading & fixing @ ' + carriagePct + '%', round(car)], ['Sub-total', round(sub)], ['Add 15% CPOH and 1% cess (x 1.15 x 1.01)', round(add)]], src };
};

/* ---------- resolve an item against the databases ---------- */
E.info = function (it, db, model) {
  const st = model && model.set;
  if (it.t === 'S') {
    const s = db.sor[it.code]; if (!s) return null;
    const out = { desc: s[1], unit: s[2], rate: s[3], ref: 'JKSOR-2022  ' + it.code, mat: s[6] || null };
    if (E.basisActive(st)) { const l = E.sorLive(it.code, db, st); if (l && l.changed) { out.rate = l.rate; out.ref += ' (re-analysed at current rates)'; out.live = true; } else if (!l) out.ref += ' (published rate; no analysis)'; }
    return out;
  }
  if (it.t === 'N') {
    const def = (model && model.ns && model.ns[it.code]) || E.NS[it.code]; if (!def) return null;
    const a = E.analyse(def, E.priced(db, st)), mat = {};
    a.rows.forEach(r => { const k = db.basic[r.code] && db.basic[r.code][6]; if (k) mat[k[0]] = (mat[k[0]] || 0) + r.qty * k[1] / a.per; });
    return { desc: def.d, unit: def.u, rate: a.rate, ref: 'Non-SOR (Rate Analysis ' + it.code + ')', mat };
  }
  if (it.t === 'M') { const m = (model && model.mr && model.mr[it.code]) || db.market[it.code]; return m ? { desc: m.d, unit: m.u, rate: round(m.r), ref: 'Non-SOR (Market rate ' + it.code + ')', mat: null } : null; }
  if (it.t === 'B') { const x = db.basic[it.code]; return x ? { desc: x[1], unit: x[2], rate: E.nowRate(it.code, db, st), ref: 'Binder basic rate ' + it.code, mat: null } : null; }
  if (it.t === 'C') return { desc: it.desc, unit: it.unit, rate: it.rate, ref: it.ref || 'Own rate', mat: null };
  return null;
};

const SHORT = u => String(u || '').toLowerCase().replace(/^metre$|^meter$/, 'm').replace(/^kg\.?$/, 'kg');

E.compute = function (model, db) {
  const st = model.set; let sno = 0; const missing = [];
  const sections = model.sections.map(sec => ({
    name: sec.name, items: sec.items.map(it => {
      const inf = E.info(it, db, model); if (!inf) { missing.push(it.code); }
      const i = inf || { desc: it.short, unit: '', rate: 0, ref: it.code + ' (not found)' };
      const qty = it.rows.reduce((a, r) => a + E.rowQty(r), 0);
      const rate = it.ov != null && it.ov !== '' ? +it.ov : (i.rate || 0);
      const factor = it.t === 'S' || it.t === 'B' ? +st.factorS : +st.factorN;
      return { src: it, sno: ++sno, t: it.t, code: it.code, short: it.short || i.desc.slice(0, 70), desc: i.desc, unit: SHORT(i.unit), ref: i.ref, rows: it.rows, qty, rate, factor, amount: qty * rate * factor, mat: i.mat, overridden: it.ov != null && it.ov !== '', norate: !rate };
    })
  }));
  /* carriage from material consumption in the Binder analyses */
  const all = sections.flatMap(s => s.items), totals = {}, car = [];
  all.forEach(x => { if (x.mat) for (const k in x.mat) totals[k] = (totals[k] || 0) + x.mat[k] * x.qty; });
  const exQty = all.filter(x => x.src.exc).reduce((a, x) => a + x.qty, 0), fillQty = all.filter(x => x.src.fill).reduce((a, x) => a + x.qty, 0);
  const surplus = exQty - fillQty;
  E.LEADS.forEach(([k, label, code]) => {
    const km = +st.leads[k] || 0; if (!km) return;
    const c = db.carriage[code]; if (!c) return;
    const per1000 = c[3] === '1000 nos', unit = k === 'brick' ? 'nos' : (k === 'cement' || k === 'steel') ? 'tonne' : 'cum';
    const rows = [];
    if (k === 'earth') { if (surplus > 0.005) rows.push({ d: 'Excavation less filling', f: null, n: null, L: null, W: null, T: round(surplus, 4), link: 'surplus' }); }
    else all.forEach(x => { const co = x.mat && x.mat[k]; if (co && x.qty > 0) rows.push({ d: x.short + ' @ ' + round(co, 4) + ' ' + unit + '/' + x.unit, f: co, n: 1, L: null, W: null, T: x.qty, link: x.sno }); });
    if (!rows.length) return;
    const qty = rows.reduce((a, r) => a + E.rowQty(r), 0);
    const base = E.carriageRate(code, km, db), rate = per1000 ? round(base / 1000, 2) : base;
    car.push({ src: null, sno: ++sno, t: 'K', code, short: 'Carriage of ' + label.toLowerCase() + ' (' + km + ' km)', desc: 'Carriage of ' + label.toLowerCase() + ' by mechanical transport including loading, unloading and stacking for a lead of ' + km + ' km.' + (per1000 ? ' (Rate per number = rate per 1000 nos / 1000.)' : ''), unit, ref: 'JKSOR-2022  ' + code, rows, qty, rate, factor: +st.factorS, amount: qty * rate * (+st.factorS), carKey: k });
  });
  if (car.length) sections.push({ name: 'CARRIAGE OF MATERIALS', items: car, auto: true });
  const civil = sections.reduce((a, s) => a + s.items.reduce((b, x) => b + x.amount, 0), 0);
  const abstract = [['Civil Works - vide ABSTRACT', civil]];
  if (+st.elec) abstract.push(['Electrical works @ ' + st.elec + '% of civil works', civil * st.elec / 100, +st.elec]);
  if (+st.phe) abstract.push(['Sanitary, water supply & drainage (PHE) @ ' + st.phe + '% of civil works', civil * st.phe / 100, +st.phe]);
  (st.lumps || []).forEach(l => { if (l.name && +l.amt) abstract.push([l.name + ' (lump sum)', +l.amt]); });
  const sub = abstract.reduce((a, x) => a + x[1], 0), cont = sub * (+st.cont || 0) / 100;
  return { sections, totals, surplus, civil, abstract, sub, cont, grand: sub + cont, missing };
};

E.generate = function (id, params, db, settings) {
  const s = E.byId(id), out = s.build(params);
  return { id, params, facts: out.facts, mr: {}, area: out.area || null, per: out.per || null, sections: out.sections.filter(x => x.items.length || id === 'custom'), set: settings || E.settings(), ns: {} };
};
/* "Ready items": the usual items of this kind of work with the measurement lines left empty (deduction lines keep Fact -1) */
E.generateBlank = function (id, params, db, settings) {
  const m = E.generate(id, params, db, settings);
  m.sections.forEach(sec => sec.items.forEach(it => { it.rows = it.rows.map(r => ({ d: r.d, f: r.f === -1 ? -1 : null, n: null, L: null, W: null, T: null })); }));
  m.facts = []; m.area = null; m.per = null; m.blank = true;
  return m;
};
E.index = function (raw) {
  const sor = {}; raw.sor.items.forEach(i => sor[i[0]] = i);
  const basic = {}; raw.basic.forEach(b => { if (!basic[b[0]]) basic[b[0]] = b; });
  const market = {}; raw.market.forEach(m => market[m.c] = m);
  const carriage = {}; raw.carriage.forEach(c => carriage[c[0]] = c);
  return { sor, basic, market, carriage, heads: raw.sor.heads };
};
if (typeof module !== 'undefined') module.exports = E; else root.Engine = E;
})(typeof window !== 'undefined' ? window : this);
