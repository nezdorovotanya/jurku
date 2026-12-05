/* Выгрузка: DXF для ЧПУ, чертежи (SVG → печать/PDF), XLSX, 3D (GLB), README; всё в ZIP */
(function (root) {
'use strict';
const C = root.KPROD_CORE, B = root.KPROD_BUILD, { K, r1 } = C;

// ===== Коды деталей и группы одинаковых =====
const MAT = (s, names) => ({
  ply15: `Фанера ${s.ply === 'fsf' ? 'ФСФ' : 'ФК'} берёза 15 мм, 2/2`,
  ply6: 'Фанера берёза 6 мм (задние стенки)',
  frontL: 'Фасад: ' + (names.front || 'фанера 15 мм'),
  frontU: 'Фасад верха: ' + (names.frontU || names.front || 'фанера 15 мм'),
  top15: 'Столешница: ' + (names.top || 'фанера ФСФ 15 мм'),
  topExt: 'Столешница — заказ у поставщика: ' + (names.top || ''),
  plinth: 'Цоколь: ' + (names.plinth || 'фанера 15 мм'),
  oak15: `Массив дуба 15 мм${s.boxes === 'smoked' ? ', копчёный' : ''}`,
  ply12: 'Фанера берёза 12 мм (дно ящиков)',
  oakKor: 'Дуб, профиль «Корюшка» 34 × 26'
});
const SHOP = { cnc: 'ЧПУ', join: 'Столярный цех', ext: 'Поставщик' };
function catalog(M, names = {}) {
  const mats = MAT(M.s, names), groups = new Map(), list = [];
  for (const c of M.cabs) c.parts.forEach((p, i) => {
    p.code = `${c.id}-${String(i + 1).padStart(2, '0')}`;
    const f = C.flatOps(p); p.flat = f;
    const ops = f.ops.map(o => [o.k, o.u, o.v, o.d, o.w, o.h, o.depth, o.face, o.edge, o.label].join(',')).sort().join(';');
    const key = [p.mat, p.shop, p.name.replace(/^.*?: /, ''), f.L, f.W, f.T, ops, p.profile].join('|');
    let g = groups.get(key); if (!g) { g = { key, parts: [], p, f, mat: mats[p.mat] || p.mat, shop: p.shop }; groups.set(key, g); list.push(g); }
    g.parts.push(p); p.group = g;
  });
  list.forEach((g, i) => { g.qty = g.parts.length; g.codes = g.parts.map(p => p.code); g.type = (g.shop === 'cnc' ? 'Ч' : g.shop === 'join' ? 'С' : 'П') + String(i + 1).padStart(3, '0'); });
  // номера типов по порядку внутри цеха
  for (const shop of ['cnc', 'join', 'ext']) list.filter(g => g.shop === shop).forEach((g, i) => g.type = (shop === 'cnc' ? 'Ч' : shop === 'join' ? 'С' : 'П') + String(i + 1).padStart(3, '0'));
  return { groups: list, mats };
}

// ===== DXF (R12, кириллица в CP1251) =====
let GRAIN = 'v';
function dxf(g, side = 'A') {
  const f0 = g.f, sB = side === 'B';
  // сторона Б — отдельная программа: деталь перевёрнута вокруг вертикальной оси, x зеркально
  const f = { L: f0.L, W: f0.W, T: f0.T, ops: f0.ops.filter(op => op.face === 'edge' ? !sB : sB ? op.face === 'B' : op.face !== 'B').map(op => !sB ? op : Object.assign({}, op, op.k === 'hole' ? { u: r1(f0.L - op.u), face: 'A' } : { u: r1(f0.L - op.u - op.w), face: 'A' })) }, o = [], L = (...a) => o.push(...a.map(String));
  const lay = new Set(['CONTOUR', 'TEXT']);
  const ent = [];
  const rect = (layer, x, y, w, h) => { lay.add(layer); ent.push(['0', 'POLYLINE', '8', layer, '66', '1', '70', '1', '10', '0', '20', '0', '30', '0'], ...[[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => ['0', 'VERTEX', '8', layer, '10', a, '20', b, '30', '0']), ['0', 'SEQEND', '8', layer]); };
  const circ = (layer, x, y, r) => { lay.add(layer); ent.push(['0', 'CIRCLE', '8', layer, '10', x, '20', y, '30', '0', '40', r]); };
  const text = (x, y, h, s) => ent.push(['0', 'TEXT', '8', 'TEXT', '10', x, '20', y, '30', '0', '40', h, '1', s]);
  const line = (layer, x1, y1, x2, y2) => { lay.add(layer); ent.push(['0', 'LINE', '8', layer, '10', x1, '20', y1, '30', '0', '11', x2, '21', y2, '31', '0']); };
  rect('CONTOUR', 0, 0, f.L, f.W);
  for (const op of f.ops) {
    if (op.k === 'hole') {
      if (op.face === 'edge') { // торцевое — при сборке; показываем стрелкой у кромки
        const ly = `EDGE_D${op.d}_Z${op.depth}_${op.stage === 'asm' ? 'ASM' : 'CNC'}`; const len = Math.min(op.depth, 20);
        const [x2, y2] = op.edge === 'L' ? [op.u + len, op.v] : op.edge === 'R' ? [op.u - len, op.v] : op.edge === 'B' ? [op.u, op.v + len] : [op.u, op.v - len];
        line(ly, op.u, op.v, x2, y2); continue; }
      const ly = `D${String(op.d).replace('.', '_')}_${op.thru ? 'THRU' : 'Z' + String(op.depth).replace('.', '_')}${op.face === 'B' ? '_SIDE_B' : ''}`;
      circ(ly, op.u, op.v, op.d / 2);
    } else rect(op.k === 'cut' ? 'CUT_THRU' : `POCKET_Z${String(op.depth).replace('.', '_')}${op.face === 'B' ? '_SIDE_B' : ''}`, op.u, op.v, op.w, op.h);
  }
  if (/^front/.test(g.p.mat)) { // направление волокон наружного шпона — одно для всех фасадов
    const v = GRAIN === 'v', cx = f.L / 2, cy = f.W / 2, a = Math.min(v ? f.W : f.L, 300) * 0.35, k = Math.min(12, a / 4);
    if (v) { line('TEXT', cx, cy - a, cx, cy + a); line('TEXT', cx, cy + a, cx - k, cy + a - k); line('TEXT', cx, cy + a, cx + k, cy + a - k); line('TEXT', cx, cy - a, cx - k, cy - a + k); line('TEXT', cx, cy - a, cx + k, cy - a + k); }
    else { line('TEXT', cx - a, cy, cx + a, cy); line('TEXT', cx + a, cy, cx + a - k, cy - k); line('TEXT', cx + a, cy, cx + a - k, cy + k); line('TEXT', cx - a, cy, cx - a + k, cy - k); line('TEXT', cx - a, cy, cx - a + k, cy + k); }
    text(5, f.W + 28, 5, `Волокна наружного шпона — вдоль оси ${v ? 'Y (по высоте фасада)' : 'X (по ширине фасада)'}, у всех фасадов одинаково.`);
  }
  text(5, f.W + 8, 6, `${g.type}  ${g.p.name}  ${f.L} x ${f.W} x ${f.T}  — ${g.qty} шт: ${g.codes.join(', ')}`);
  text(5, f.W + 18, 5, sB ? 'СТОРОНА Б: деталь перевернуть вокруг вертикальной оси (левый край ↔ правый), сторона Б вверх. 0,0 — левый нижний угол.' : `Вид со стороны обработки (сторона А). 0,0 — левый нижний угол.${f0.ops.some(op => op.face === 'B') ? ' Есть обработка с другой стороны — файл «_сторона_Б».' : ''}`);
  L('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_1251', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC');
  L('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', lay.size);
  for (const l of lay) L('0', 'LAYER', '2', l, '70', '0', '62', l === 'CONTOUR' ? '7' : l === 'TEXT' ? '8' : l.startsWith('POCKET') ? '3' : l.startsWith('CUT') ? '1' : l.startsWith('EDGE') ? '6' : '5', '6', 'CONTINUOUS');
  L('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'); for (const e of ent) L(...e); L('0', 'ENDSEC', '0', 'EOF');
  return o.map(v => typeof v === 'number' ? String(r1(v)) : v).join('\r\n');
}
// раскрой: детали одного материала на листах, полками; поворот — только у корпусных деталей (у фасадов и столешниц важно направление волокон)
function nestDXF(groups, mat, opts = {}) {
  // большой лист 3050 × 1525: волокна вдоль длинной стороны; для вертикальных волокон фасадов он стоит длинной стороной по Y
  const big = /^front/.test(mat) && GRAIN === 'v' ? [1525, 3050] : [3050, 1525], std = mat === 'top15' ? [2440, 1220] : [1525, 1525], trim = 10, gap = opts.gap || 12, rot = ['ply15', 'ply6', 'plinth'].includes(mat);
  const items = []; for (const g of groups) for (const code of g.codes) items.push({ g, code, L: g.f.L, W: g.f.W });
  const sheets = [], fits = (it, S) => (it.L <= S[0] - 2 * trim && it.W <= S[1] - 2 * trim) || (rot && it.W <= S[0] - 2 * trim && it.L <= S[1] - 2 * trim);
  items.sort((a, b) => Math.max(b.L, b.W) - Math.max(a.L, a.W));
  for (const it of items) {
    const S = fits(it, std) ? std : fits(it, big) ? big : null; if (!S) { it.skip = true; continue; }
    // положение: длинной стороной вдоль листа, если можно повернуть
    let L = it.L, W = it.W, r = false; if (rot && W > L && W <= S[0] - 2 * trim) { L = it.W; W = it.L; r = true; }
    let placed = false;
    for (const sh of sheets.filter(s => s.S === S)) {
      for (const row of sh.rows) if (row.x + L <= S[0] - trim && W <= row.h) { it.x = row.x; it.y = row.y; row.x += L + gap; placed = true; break; }
      if (!placed && sh.y + W <= S[1] - trim) { sh.rows.push({ x: trim + L + gap, y: sh.y, h: W }); it.x = trim; it.y = sh.y; sh.y += W + gap; placed = true; }
      if (placed) { it.sheet = sh; break; }
    }
    if (!placed) { const sh = { S, rows: [{ x: trim + L + gap, y: trim, h: W }], y: trim + W + gap, n: sheets.length }; sheets.push(sh); it.x = trim; it.y = trim; it.sheet = sh; }
    it.r = r; it.PL = L; it.PW = W;
  }
  const ent = [], lay = new Set(['SHEET', 'CONTOUR', 'TEXT']), R = v => String(r1(v));
  const rect = (layer, x, y, w, h) => { lay.add(layer); ent.push(['0', 'POLYLINE', '8', layer, '66', '1', '70', '1', '10', '0', '20', '0', '30', '0'], ...[[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => ['0', 'VERTEX', '8', layer, '10', R(a), '20', R(b), '30', '0']), ['0', 'SEQEND', '8', layer]); };
  const circ = (layer, x, y, rr) => { lay.add(layer); ent.push(['0', 'CIRCLE', '8', layer, '10', R(x), '20', R(y), '30', '0', '40', R(rr)]); };
  const line = (layer, x1, y1, x2, y2) => { lay.add(layer); ent.push(['0', 'LINE', '8', layer, '10', R(x1), '20', R(y1), '30', '0', '11', R(x2), '21', R(y2), '31', '0']); };
  const text = (x, y, h, s) => ent.push(['0', 'TEXT', '8', 'TEXT', '10', R(x), '20', R(y), '30', '0', '40', R(h), '1', s]);
  let ox = 0; const off = new Map(); for (const sh of sheets) { off.set(sh, ox); rect('SHEET', ox, 0, sh.S[0], sh.S[1]); text(ox, sh.S[1] + 30, 25, `Лист ${sh.n + 1}: ${sh.S[0]} x ${sh.S[1]}${/^front/.test(mat) ? ` — волокна листа вдоль ${GRAIN === 'v' ? 'Y' : 'X'}` : mat === 'top15' ? ' — волокна листа вдоль X' : ''}`); ox += sh.S[0] + 300; }
  for (const it of items.filter(i => !i.skip)) {
    const f = it.g.f, x0 = off.get(it.sheet) + it.x, y0 = it.y;
    const P = (u, v) => it.r ? [x0 + v, y0 + f.L - u] : [x0 + u, y0 + v];
    rect('CONTOUR', x0, y0, it.PL, it.PW);
    for (const op of f.ops) {
      if (op.face === 'B') continue;   // сторона Б — отдельной программой по файлу детали
      if (op.k === 'hole') {
        if (op.face === 'edge') { const len = Math.min(op.depth, 20), d = { L: [1, 0], R: [-1, 0], B: [0, 1], T: [0, -1] }[op.edge]; const [a1, b1] = P(op.u, op.v), [a2, b2] = P(op.u + d[0] * len, op.v + d[1] * len); line(`EDGE_D${op.d}_Z${op.depth}_${op.stage === 'asm' ? 'ASM' : 'CNC'}`, a1, b1, a2, b2); continue; }
        const [a1, b1] = P(op.u, op.v); circ(`D${String(op.d).replace('.', '_')}_${op.thru ? 'THRU' : 'Z' + String(op.depth).replace('.', '_')}${op.face === 'B' ? '_SIDE_B' : ''}`, a1, b1, op.d / 2);
      } else { const [a1, b1] = P(op.u, op.v), [a2, b2] = P(op.u + op.w, op.v + op.h); rect(op.k === 'cut' ? 'CUT_THRU' : `POCKET_Z${String(op.depth).replace('.', '_')}${op.face === 'B' ? '_SIDE_B' : ''}`, Math.min(a1, a2), Math.min(b1, b2), Math.abs(a2 - a1), Math.abs(b2 - b1)); }
    }
    text(x0 + 6, y0 + 6, Math.min(14, it.PW / 4), `${it.code} ${it.g.type}${it.r ? ' (повёрнута)' : ''}${f.ops.some(op => op.face === 'B') ? ' + сторона Б' : ''}`);
  }
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_1251', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(lay.size)];
  for (const l of lay) o.push('0', 'LAYER', '2', l, '70', '0', '62', l === 'CONTOUR' ? '7' : l === 'SHEET' ? '8' : l === 'TEXT' ? '8' : l.startsWith('POCKET') ? '3' : l.startsWith('CUT') ? '1' : l.startsWith('EDGE') ? '6' : '5', '6', 'CONTINUOUS');
  o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'); for (const e of ent) o.push(...e); o.push('0', 'ENDSEC', '0', 'EOF');
  return { text: o.join('\r\n'), sheets: sheets.map(s => s.S), skipped: items.filter(i => i.skip).map(i => i.code) };
}
function cp1251(str) { const out = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); out[i] = c < 128 ? c : c >= 0x410 && c <= 0x44F ? c - 0x350 : c === 0x401 ? 0xA8 : c === 0x451 ? 0xB8 : c === 0xD7 ? 0xD7 : c === 0x2014 ? 0x97 : c === 0xAB ? 0xAB : c === 0xBB ? 0xBB : c === 0x2116 ? 0xB9 : c === 0xD8 ? 0xD8 : 63; } return out; }

// ===== SVG-листы А4 (мм) =====
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n1 = v => String(r1(v)).replace('.', ',');
function sheet(title, sub, body, page) {
  return `<svg class="sheet" xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210" font-family="Arial, Helvetica, sans-serif">
<rect x="5" y="5" width="287" height="200" fill="none" stroke="#000" stroke-width="0.35"/>
<text x="10" y="13" font-size="5" font-weight="bold">${esc(title)}</text><text x="10" y="19" font-size="3.2">${esc(sub)}</text>
<text x="287" y="201" font-size="2.6" text-anchor="end">${esc(page || '')}</text>${body}</svg>`;
}
// чертёж детали: слева изображение, справа таблица операций
function partSheet(g, M) {
  const f = g.f, aw = 160, ah = 140, x0 = 14, y0 = 32, sc = Math.min(aw / f.L, ah / f.W, 1), W = f.L * sc, H = f.W * sc;
  const X = u => x0 + 8 + u * sc, Y = v => y0 + 6 + H - v * sc, o = [];
  o.push(`<defs><pattern id="h${g.type}" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.6" stroke="#2a7" stroke-width="0.25"/></pattern></defs>`);
  o.push(`<rect x="${X(0)}" y="${Y(f.W)}" width="${W}" height="${H}" fill="#fbf8f2" stroke="#000" stroke-width="0.5"/>`);
  // группировка операций для таблицы
  const rows = [], key = op => [op.k, op.label, op.d, op.depth, op.face, op.w, op.h, op.thru].join('|'), by = new Map();
  for (const op of f.ops) { const k = key(op); if (!by.has(k)) { by.set(k, { op, pts: [] }); rows.push(by.get(k)); } by.get(k).pts.push(op); }
  rows.forEach((r, i) => {
    const num = i + 1, op = r.op;
    for (const q of r.pts) {
      if (q.k === 'hole') {
        if (q.face === 'edge') { const len = Math.max(3, Math.min(q.depth, 40) * sc); const [dx, dy] = q.edge === 'L' ? [len, 0] : q.edge === 'R' ? [-len, 0] : q.edge === 'B' ? [0, -len] : [0, len]; o.push(`<line x1="${X(q.u)}" y1="${Y(q.v)}" x2="${X(q.u) + dx}" y2="${Y(q.v) + dy}" stroke="#a0a" stroke-width="0.5" stroke-dasharray="1 0.6"/><circle cx="${X(q.u)}" cy="${Y(q.v)}" r="0.6" fill="#a0a"/>`); }
        else o.push(`<circle cx="${X(q.u)}" cy="${Y(q.v)}" r="${Math.max(0.35, q.d / 2 * sc)}" fill="${q.thru ? '#fff' : '#cfe0ff'}" stroke="#036" stroke-width="0.3"/>`);
      } else o.push(`<rect x="${X(q.u)}" y="${Y(q.v + q.h)}" width="${Math.max(0.3, q.w * sc)}" height="${Math.max(0.3, q.h * sc)}" fill="${q.k === 'cut' ? '#fff' : q.face === 'B' ? 'none' : `url(#h${g.type})`}" stroke="${q.k === 'cut' ? '#c00' : q.face === 'B' ? '#e80' : '#2a7'}" stroke-width="0.3"${q.face === 'B' ? ' stroke-dasharray="1 0.7"' : ''}/>`);
    }
    const q = r.pts[0], [lx, ly] = q.k === 'hole' ? [X(q.u), Y(q.v)] : [X(q.u + q.w / 2), Y(q.v + q.h / 2)];
    o.push(`<circle cx="${lx + 2.2}" cy="${ly - 2.2}" r="1.7" fill="#fff" stroke="#000" stroke-width="0.2"/><text x="${lx + 2.2}" y="${ly - 1.3}" font-size="2.4" text-anchor="middle">${num}</text>`);
  });
  // габаритные размеры
  o.push(`<line x1="${X(0)}" y1="${Y(0) + 5}" x2="${X(f.L)}" y2="${Y(0) + 5}" stroke="#000" stroke-width="0.2"/><text x="${X(f.L / 2)}" y="${Y(0) + 9}" font-size="3.4" text-anchor="middle">${n1(f.L)}</text>`);
  o.push(`<line x1="${X(0) - 5}" y1="${Y(0)}" x2="${X(0) - 5}" y2="${Y(f.W)}" stroke="#000" stroke-width="0.2"/><text x="${X(0) - 6.5}" y="${Y(f.W / 2)}" font-size="3.4" text-anchor="middle" transform="rotate(-90 ${X(0) - 6.5} ${Y(f.W / 2)})">${n1(f.W)}</text>`);
  const F = C.frameOf(g.p), nm = v => v[2] > 0.5 ? 'фасад' : v[2] < -0.5 ? 'стена' : v[1] > 0.5 ? 'верх' : v[1] < -0.5 ? 'низ' : v[0] > 0.5 ? 'право' : 'лево';
  const neg = v => v.map(x => -x), side = g.p.role === 'front' || g.p.role === 'plank' ? 'ВИД С ТЫЛЬНОЙ СТОРОНЫ (внутренней)' : g.p.role === 'side' || g.p.role === 'partition' ? 'вид изнутри корпуса' : g.p.mface > 0 && g.p.tax === 'y' ? 'вид сверху' : g.p.tax === 'y' ? 'вид снизу' : 'вид со стороны обработки';
  o.push(`<text x="${X(f.L / 2)}" y="${Y(f.W) - 2}" font-size="2.4" text-anchor="middle" fill="#666">${nm(F.up)}</text><text x="${X(f.L / 2)}" y="${Y(0) + 3.3}" font-size="2.4" text-anchor="middle" fill="#666">${nm(neg(F.up))}</text>`);
  o.push(`<text x="${X(0) - 1.5}" y="${Y(f.W / 2) + 14}" font-size="2.4" text-anchor="end" fill="#666">${nm(neg(F.right))}</text><text x="${X(f.L) + 1.5}" y="${Y(f.W / 2)}" font-size="2.4" fill="#666">${nm(F.right)}</text>`);
  o.push(`<text x="${X(0)}" y="${Y(0) + 15}" font-size="2.8" font-weight="bold">${side}. 0,0 — левый нижний угол, X вправо, Y вверх. Серым — куда смотрит кромка в собранном корпусе.</text>`);
  // таблица
  const tx = 192, lines = [];
  lines.push(['№', 'Операция', 'Ø, размер', 'Глуб.', 'X; Y']);
  rows.forEach((r, i) => { const op = r.op;
    const sz = op.k === 'hole' ? 'Ø' + n1(op.d) : `${n1(op.w)} × ${n1(op.h)}`, dep = op.k === 'cut' || op.thru ? 'скв.' : n1(op.depth) + (op.face === 'edge' ? ' (торец)' : op.face === 'B' ? ' СТОРОНА Б' : '');
    const pts = r.pts.map(q => `${n1(q.u)}; ${n1(q.v)}`);
    lines.push([String(i + 1), op.label + (op.stage === 'asm' ? ' — при сборке' : ''), sz, dep, pts.join(' · ')]); });
  let ty = 34; const tw = 98, out = [];
  const wrap = (s, n) => { const w = []; let cur = ''; for (const part of String(s).split(/(\s+)/)) { if ((cur + part).length > n && cur) { w.push(cur.trim()); cur = part.trimStart(); } else cur += part; } if (cur.trim()) w.push(cur.trim()); return w; };
  let overflow = false;
  lines.forEach((row, i) => {
    const a = wrap(row[1], 30), b = wrap(row[4], 34), hgt = Math.max(a.length, b.length, 1) * 2.9 + 1;
    if (ty + hgt > 150) { overflow = true; return; }
    out.push(`<line x1="${tx}" y1="${ty - 2.3}" x2="${tx + tw}" y2="${ty - 2.3}" stroke="#999" stroke-width="0.15"/>`);
    out.push(`<text x="${tx}" y="${ty}" font-size="2.4" font-weight="${i ? 'normal' : 'bold'}">${esc(row[0])}</text>`);
    a.forEach((s, k) => out.push(`<text x="${tx + 4}" y="${ty + k * 2.9}" font-size="2.4" font-weight="${i ? 'normal' : 'bold'}">${esc(s)}</text>`));
    out.push(`<text x="${tx + 41}" y="${ty}" font-size="2.4" font-weight="${i ? 'normal' : 'bold'}">${esc(row[2])}</text><text x="${tx + 55}" y="${ty}" font-size="2.4" font-weight="${i ? 'normal' : 'bold'}">${esc(row[3])}</text>`);
    b.forEach((s, k) => out.push(`<text x="${tx + 64}" y="${ty + k * 2.9}" font-size="2.4">${esc(s)}</text>`));
    ty += hgt;
  });
  if (overflow) out.push(`<text x="${tx}" y="${ty + 2}" font-size="2.6" fill="#c00">Таблица продолжается в DXF и в списке деталей</text>`);
  const notes = [...new Set(g.parts.flatMap(p => p.notes))];
  const info = [`Материал: ${g.mat}`, `Размер: ${n1(f.L)} × ${n1(f.W)} × ${n1(f.T)} мм`, `Кол-во: ${g.qty} — ${g.codes.join(', ')}`, ...notes];
  let iy = Math.max(ty + 6, 130); out.push(`<line x1="${tx}" y1="${iy - 4}" x2="${tx + tw}" y2="${iy - 4}" stroke="#000" stroke-width="0.2"/>`); info.slice(0, 10).forEach(s => wrap(s, 62).forEach(l => { if (iy < 200) { out.push(`<text x="${tx}" y="${iy}" font-size="2.5">${esc(l)}</text>`); iy += 3.1; } }));
  return sheet(`${g.type} — ${g.p.name.replace(/^.*?: /, g.p.name.includes(':') ? g.p.name.split(':')[0].replace(/ \d+.*$/, '') + ': ' : '')}`, `${SHOP[g.shop]} · ${g.mat}`, o.join('') + out.join(''), g.type);
}
// «Корюшка»: таблица длин с отверстиями, вместо отдельного листа на каждую длину
function korSheet(M) {
  const g = new Map();
  for (const c of M.cabs) for (const p of c.parts) if (p.role === 'korushka') {
    const L = r1(p.box[4] - p.box[1]), ys = p.ops.filter(o => o.k === 'hole').map(o => r1(o.p[1] - p.box[1])).sort((a, b) => a - b), k = L + '|' + ys.join(',');
    if (!g.has(k)) g.set(k, { L, ys, codes: [] }); g.get(k).codes.push(p.code);
  }
  if (!g.size) return [];
  const rows = [...g.values()].sort((a, b) => b.L - a.L), o = [];
  o.push(`<text x="12" y="30" font-size="3" font-weight="bold">Длина</text><text x="40" y="30" font-size="3" font-weight="bold">Кол-во</text><text x="62" y="30" font-size="3" font-weight="bold">Пилоты Ø3 × 14 в ножке, от нижнего торца</text><text x="150" y="30" font-size="3" font-weight="bold">Куда (коды деталей)</text>`);
  let y = 37; for (const r of rows) { o.push(`<text x="12" y="${y}" font-size="3">${n1(r.L)}</text><text x="40" y="${y}" font-size="3">${r.codes.length}</text><text x="62" y="${y}" font-size="3">${r.ys.map(n1).join(' · ')}</text>`); const cl = []; for (let i = 0; i < r.codes.length; i += 9) cl.push(r.codes.slice(i, i + 9).join(', ')); cl.forEach((s, k) => o.push(`<text x="150" y="${y + k * 3.4}" font-size="2.4">${esc(s)}</text>`)); y += Math.max(6, cl.length * 3.4 + 2.6); }
  y += 6;
  ['Сечение 34 × 26 — по листу «Узел 2». Отверстия-пилоты — по оси ножки (12 мм), со стороны, которая прилегает к фасаду.',
   'Рейка ставится у левой кромки двери (ось 21 мм от кромки), у дверей с петлями слева — у правой. Торцы рейки — в 2 мм от торцов двери.',
   'Крепление: клей + шурупы 4 × 30 с тыльной стороны двери (в двери уже есть отверстия Ø4,5 с потаем).',
   `Всего: ${rows.reduce((a, r) => a + r.codes.length, 0)} шт, погонных метров: ${n1(rows.reduce((a, r) => a + r.L * r.codes.length, 0) / 1000)}.`].forEach(s => { o.push(`<text x="12" y="${y}" font-size="2.8">${esc(s)}</text>`); y += 5; });
  return [sheet('«Корюшка»: длины и отверстия', 'Столярный цех · массив дуба, профиль по узлу 2', o.join(''), 'Корюшка')];
}
// лист короба ящика: все детали одного короба на одном листе
function boxSheets(M) {
  const groups = new Map();
  for (const c of M.cabs) for (const d of c.drawers) {
    const P = d.parts, key = [d.W, d.L, d.h, d.kind, d.plank ? (d.plank.box[4] - d.plank.box[1]) : 0].join('|');
    if (!groups.has(key)) groups.set(key, { d, list: [] }); groups.get(key).list.push({ c, d });
  }
  const out = [], all = [...groups.values()].sort((a, b) => b.d.W - a.d.W || b.d.h - a.d.h);
  all.forEach((g, gi) => {
    const d = g.d, P = d.parts, n = g.list.length, code = 'Я' + (gi + 1);
    for (const it of g.list) it.d.boxCode = code;
    const items = [['Передняя стенка', P.f, 1], ['Задняя стенка', P.b, 1], ['Боковина (2 шт: левая и правая зеркально)', P.l, 2], ['Дно', P.bot, 1]];
    if (d.plank) items.push(['Фасад-планка', d.plank, 1]);
    const o = [], cells = [[12, 30], [150, 30], [12, 112], [150, 112], [150, 112]];
    const pos = d.plank ? [[12, 28], [105, 28], [198, 28], [12, 110], [105, 110]] : [[12, 28], [150, 28], [12, 110], [150, 110]];
    const cw = d.plank ? 88 : 132, ch = 66;
    items.forEach(([nm, p, q], i) => {
      const f = C.flatOps(p), [ox, oy] = pos[i], sc = Math.min(cw / f.L, (ch - 14) / f.W, 0.5), X = u => ox + u * sc, Y = v => oy + 10 + (ch - 14) - v * sc;
      o.push(`<text x="${ox}" y="${oy + 4}" font-size="3" font-weight="bold">${esc(nm)}</text><text x="${ox}" y="${oy + 8}" font-size="2.6">${n1(f.L)} × ${n1(f.W)} × ${n1(f.T)} — ${q * n} шт</text>`);
      o.push(`<rect x="${X(0)}" y="${Y(f.W)}" width="${f.L * sc}" height="${f.W * sc}" fill="#f6ead2" stroke="#000" stroke-width="0.35"/>`);
      for (const op of f.ops) { if (op.k === 'hole') continue;
        const col = op.k === 'cut' ? '#c00' : op.face === 'B' ? '#e80' : '#2a7';
        o.push(`<rect x="${X(op.u)}" y="${Y(op.v + op.h)}" width="${Math.max(0.3, op.w * sc)}" height="${Math.max(0.3, op.h * sc)}" fill="${op.k === 'cut' ? '#fff' : 'none'}" stroke="${col}" stroke-width="0.3"${op.face === 'B' ? ' stroke-dasharray="1 0.7"' : ''}/>`); }
      for (const op of f.ops.filter(q => q.k === 'hole')) o.push(`<circle cx="${X(op.u)}" cy="${Y(op.v)}" r="${Math.max(0.4, op.d / 2 * sc)}" fill="none" stroke="#036" stroke-width="0.3"/>`);
      const ops = [...new Set(f.ops.map(op => op.k === 'hole' ? '' : `${op.label}${op.face === 'B' ? ' (с другой стороны — оранжевый)' : ''}: ${n1(op.w)} × ${n1(op.h)}${op.k === 'cut' ? '' : ' × ' + n1(op.depth)}, от угла ${n1(op.u)}; ${n1(op.v)}`).filter(Boolean))];
      let ty = oy + 10 + ch - 10; ops.slice(0, 4).forEach(s => { o.push(`<text x="${ox}" y="${ty}" font-size="2.1">${esc(s.length > 92 ? s.slice(0, 92) + '…' : s)}</text>`); ty += 2.7; });
    });
    const where = [...new Set(g.list.map(it => it.c.id))].join(', ');
    o.push(`<text x="12" y="196" font-size="2.8">Короб: снаружи ${n1(d.W)} × ${n1(d.L)} × ${n1(d.h)} мм, внутри ${n1(d.skw)} (= просвет ${n1(d.LW)} − 42). Направляющие Blum TANDEM plus BLUMOTION 560H, NL ${d.NL} + замки T51.1700. Где: ${esc(where)}</text>`);
    o.push(`<text x="12" y="200.5" font-size="2.6">Сборка на клей: боковины шипами в пазы передней и задней стенки, дно в паз (не клеить). Отверстия под крючки и замки — шаблоном Blum T65.1000.02.${d.kind === 'tray' ? ' Выборка-ручка 60 × 14 в передней стенке.' : ''}</text>`);
    out.push(sheet(`${code} — ${d.kind === 'tray' ? 'внутренний ящик' : d.plank ? 'ящик за дверцей с фасадом-планкой' : 'ящик'}, ${n} шт`, `Столярный цех · дуб 15 мм, дно фанера 12 мм · ${n1(d.W)} × ${n1(d.L)} × ${n1(d.h)}`, o.join(''), code));
  });
  return out;
}
// лист корпуса: вид спереди с фасадами и разрез по середине
function cabSheet(c, M) {
  const o = [], W = c.W, H = c.H, D = c.D;
  const ext = Math.max(...c.parts.map(p => p.box[5])), ymin = Math.min(0, ...c.parts.map(p => p.box[1])), ymax = Math.max(H, ...c.parts.map(p => p.box[4]));
  const sc = Math.min(105 / Math.max(W, 1), 135 / (ymax - ymin), 85 / ext, 0.22), ox = 14, oy = 172, sx = 132;
  const X = x => ox + x * sc, Y = y => oy - (y - ymin) * sc, Z = z => sx + z * sc;
  // вид спереди: корпус и фасады
  for (const p of c.parts.filter(p => p.role === 'side' || p.role === 'bottom' || p.role === 'top' || p.role === 'rail' || p.role === 'partition' || p.role === 'shelf'))
    o.push(`<rect x="${X(p.box[0])}" y="${Y(p.box[4])}" width="${(p.box[3] - p.box[0]) * sc}" height="${(p.box[4] - p.box[1]) * sc}" fill="#eee" stroke="#888" stroke-width="0.2"/>`);
  for (const p of c.parts.filter(p => p.role === 'front' || p.role === 'korushka')) {
    o.push(`<rect x="${X(p.box[0])}" y="${Y(p.box[4])}" width="${(p.box[3] - p.box[0]) * sc}" height="${(p.box[4] - p.box[1]) * sc}" fill="${p.role === 'korushka' ? '#c9a271' : '#dde8f0'}" fill-opacity="0.85" stroke="#000" stroke-width="0.3"/>`);
    if (p.role === 'front') { o.push(`<text x="${X((p.box[0] + p.box[3]) / 2)}" y="${Y((p.box[1] + p.box[4]) / 2)}" font-size="2.6" text-anchor="middle">${esc(p.code)}</text><text x="${X((p.box[0] + p.box[3]) / 2)}" y="${Y((p.box[1] + p.box[4]) / 2) + 3.2}" font-size="2.3" text-anchor="middle">${n1(p.box[3] - p.box[0])} × ${n1(p.box[4] - p.box[1])}</text>`);
      if (p.front && p.front.hinge) { const xe = p.front.hinge === 'L' ? p.box[0] : p.box[3]; for (const y of (p.front.hingeY || C.hingeYs(p.box[1], p.box[4], p.front.hingeTop))) o.push(`<circle cx="${X(xe + (p.front.hinge === 'L' ? 22.5 : -22.5))}" cy="${Y(y)}" r="${17.5 * sc}" fill="none" stroke="#c00" stroke-width="0.25"/>`); }
      for (const h of p.ops.filter(q => q.k === 'hole' && q.d === K.gripD)) o.push(`<circle cx="${X(h.p[0])}" cy="${Y(h.p[1])}" r="${19 * sc}" fill="#fff" stroke="#000" stroke-width="0.25"/>`); }
  }
  o.push(`<text x="${ox}" y="28" font-size="3">Вид спереди (красные — петли)</text>`);
  // разрез по x = середина первой колонны ящиков, иначе по середине корпуса
  const xc = c.drawers.length ? (c.drawers[0].x0 + c.drawers[0].x1) / 2 : W / 2;
  for (const p of c.parts) { if (p.box[0] > xc || p.box[3] < xc) continue; const col = p.role === 'front' ? '#dde8f0' : p.shop === 'join' ? '#f3e2c4' : p.mat === 'ply6' ? '#ccc' : '#eee';
    o.push(`<rect x="${Z(p.box[2])}" y="${Y(p.box[4])}" width="${Math.max(0.2, (p.box[5] - p.box[2]) * sc)}" height="${Math.max(0.2, (p.box[4] - p.box[1]) * sc)}" fill="${col}" stroke="#333" stroke-width="0.2"/>`); }
  for (const e of c.env.filter(e => e.appl)) o.push(`<rect x="${Z(e.box[2])}" y="${Y(e.box[4])}" width="${(e.box[5] - e.box[2]) * sc}" height="${(e.box[4] - e.box[1]) * sc}" fill="none" stroke="#c60" stroke-dasharray="1 1" stroke-width="0.3"/><text x="${Z(e.box[2]) + 1}" y="${Y(e.box[4]) + 3}" font-size="2.3" fill="#c60">${esc(e.name)}</text>`);
  o.push(`<text x="${sx}" y="28" font-size="3">Разрез сбоку (стена слева, фасад справа)</text>`);
  // таблица ящиков
  const dl = c.drawers.map(d => `${d.name}: короб ${n1(d.W)} × ${n1(d.L)} × ${n1(d.h)}, низ боковин ${n1(d.y0)}, линия направляющей ${n1(d.base)} от низа корпуса; передняя плоскость ${n1(D - d.zf)} от кромки`);
  const lines = [`Корпус ${n1(W)} × ${n1(H)} × ${n1(D)} мм (Ш × В × Г без фасада)${c.y0 ? ', низ на отметке ' + c.y0 + ' от пола' : ''}`, ...c.notes, ...dl];
  let ly = 182; for (const l of lines) { if (ly > 201) break; o.push(`<text x="10" y="${ly}" font-size="2.4">${esc(l)}</text>`); ly += 3; }
  const parts = [], seen = new Map();
  for (const p of c.parts) { if (/^d|^plank/.test(p.role)) continue; const k = p.name.replace(/ \(слой \d\)/, ''); if (seen.has(k)) { seen.get(k).n++; seen.get(k).types.add(p.group ? p.group.type : ''); seen.get(k).last = p.code; continue; } const e = { first: p.code, last: p.code, n: 1, name: k, types: new Set([p.group ? p.group.type : '']) }; seen.set(k, e); parts.push(e); }
  const lines2 = parts.map(e => `${e.first}${e.n > 1 ? '…' + e.last.split('-')[1] : ''} ${e.name}${e.n > 1 ? ' (' + e.n + ' шт)' : ''} [${[...e.types].join(', ')}]`).concat(c.drawers.map(d => `${d.boxCode || ''} ${d.name}`));
  let py = 34; const px = 230; o.push(`<text x="${px}" y="30" font-size="2.8" font-weight="bold">Детали</text>`);
  for (const s of lines2) { if (py > 176) { o.push(`<text x="${px}" y="${py}" font-size="2.2">… ещё ${lines2.length - lines2.indexOf(s)} — в списке</text>`); break; } o.push(`<text x="${px}" y="${py}" font-size="2.1">${esc(s.slice(0, 52))}</text>`); py += 2.6; }
  return sheet(`${c.id} — ${c.name}`, `${{ main: 'Основная линия', left: 'Левая линия', right: 'Правая линия', island: 'Остров', islandB: 'Остров, обратная сторона', islandTop: 'Остров' }[c.run] || c.run}, позиция ${n1(c.u0)} мм от начала линии`, o.join(''), c.id);
}
// узлы: шип-паз, подготовка ящика под TANDEM, «Корюшка», петля и планка
function detailSheets(M) {
  const S = [];
  // ящик: два вида с размерами
  const o = [];
  const dimL = (x1, y1, x2, y2, t, side = 1) => { const hz = Math.abs(y1 - y2) < 0.01, dx = hz ? 0 : side * 4, dy = hz ? side * 4 : 0;
    return `<line x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}" stroke="#000" stroke-width="0.2" marker-start="url(#ar)" marker-end="url(#ar)"/><line x1="${x1}" y1="${y1}" x2="${x1 + dx * 1.2}" y2="${y1 + dy * 1.2}" stroke="#000" stroke-width="0.1"/><line x1="${x2}" y1="${y2}" x2="${x2 + dx * 1.2}" y2="${y2 + dy * 1.2}" stroke="#000" stroke-width="0.1"/>` +
      `<text x="${(x1 + x2) / 2 + dx * 1.6}" y="${(y1 + y2) / 2 + dy * 1.6 + (hz ? (side > 0 ? 2.5 : -1) : 1)}" font-size="2.6" text-anchor="middle">${t}</text>`; };
  o.push('<defs><marker id="ar" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3" markerHeight="3" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 z"/></marker></defs>');
  // вид сверху на передний левый угол, масштаб 4:1. Передняя стенка по низу, боковина вверх
  const s1 = 4, ox = 25, oy = 160, P1 = (x, y) => [ox + x * s1, oy - y * s1];
  const rect = (x, y, w, h, fill, st) => { const [a1, b1] = P1(x, y + h); return `<rect x="${a1}" y="${b1}" width="${w * s1}" height="${h * s1}" fill="${fill}" stroke="${st || '#000'}" stroke-width="0.3"/>`; };
  o.push(`<text x="20" y="30" font-size="3.2" font-weight="bold">1. Угол короба, вид сверху, масштаб 4 : 1</text>`);
  o.push(rect(0, 0, 30, 15, '#f3e2c4'));              // передняя стенка (толщина 15 по y)
  o.push(rect(5, 7.5, 5, 7.5, '#e8d2ac'));            // шип в пазу
  o.push(rect(0, 15, 15, 12, '#e8d2ac'));             // боковина над стенкой
  o.push(`<text x="${P1(18, 22)[0]}" y="${P1(18, 22)[1]}" font-size="2.6">боковина (толщина 15)</text><text x="${P1(12, 3)[0]}" y="${P1(12, 3)[1]}" font-size="2.6">передняя стенка</text>`);
  o.push(dimL(...P1(0, 15), ...P1(5, 15), '5', -1), dimL(...P1(5, 15), ...P1(10, 15), '5', -1).replace(/<text[^>]*>5<\/text>/, `<text x="${P1(7.5, 15)[0]}" y="${P1(7.5, 15)[1] - 8}" font-size="2.6" text-anchor="middle">шип 5</text>`));
  o.push(dimL(...P1(30, 15), ...P1(30, 7.5), '7,5', 1), dimL(...P1(30, 7.5), ...P1(30, 0), '7,5', 1));
  o.push(dimL(...P1(0, 0), ...P1(15, 0), '15', 1));
  o.push(`<text x="20" y="178" font-size="2.6">Паз в передней и задней стенке: 5 × 7,5, в 5 мм от торца, сквозной по высоте.</text>`,
    `<text x="20" y="182" font-size="2.6">Шип на боковине: 5 × 7,5 — заплечики по 5 мм снаружи и изнутри.</text>`,
    `<text x="20" y="186" font-size="2.6">Боковина: SKL − 2 × 15 + 2 × 7,5 = SKL − 15 мм. Клей, без шурупов.</text>`);
  // вид сзади на задний правый нижний угол, масштаб 2:1
  const s2 = 2, bx = 165, by = 160, P2 = (x, y) => [bx + x * s2, by - y * s2];
  const r2 = (x, y, w, h, fill, st, dash) => { const [a1, b1] = P2(x, y + h); return `<rect x="${a1}" y="${b1}" width="${w * s2}" height="${h * s2}" fill="${fill}" stroke="${st || '#000'}" stroke-width="0.3"${dash ? ' stroke-dasharray="1 0.6"' : ''}/>`; };
  o.push(`<text x="${bx}" y="30" font-size="3.2" font-weight="bold">2. Задняя стенка, вид сзади, нижний угол, 2 : 1</text>`);
  o.push(r2(0, 0, 60, 55, '#f3e2c4'), r2(0, 0, 35, 13, '#fff', '#c00'), r2(15 - 5, 13, 50, 12.5, 'none', '#2a7', true));
  o.push(`<text x="${P2(36, 4)[0]}" y="${P2(36, 4)[1]}" font-size="2.6">выборка насквозь</text><text x="${P2(26, 27)[0]}" y="${P2(26, 27)[1]}" font-size="2.6" fill="#2a7">паз под дно (с внутренней стороны)</text>`);
  o.push(dimL(...P2(0, 0), ...P2(35, 0), '35', 1), dimL(...P2(0, 0), ...P2(0, 13), '13', -1), dimL(...P2(60, 13), ...P2(60, 25.5), '12,5', 1), dimL(...P2(60, 0), ...P2(60, 13), '13', 1));
  o.push(`<text x="${bx}" y="178" font-size="2.6">Выборка 35 × 13 — в обоих нижних углах задней стенки.</text>`,
    `<text x="${bx}" y="182" font-size="2.6">Крючки направляющих Ø6 × 10 и замки T51.1700 — по шаблону Blum T65.1000.02.</text>`,
    `<text x="${bx}" y="186" font-size="2.6">SKW (внутри) = LW − 42, SKL = 490 (NL 500 − 10). Дно 12 мм: низ дна в 13 мм от низа боковин.</text>`,
    `<text x="${bx}" y="190" font-size="2.6">Фасад крепится к передней стенке 4 шурупами 4 × 25 изнутри.</text>`);
  S.push(sheet('Узел: короб ящика из дуба 15 мм на шип-паз, под Blum TANDEM plus BLUMOTION 560H', 'Столярный цех', o.join(''), 'Узел 1'));
  // Корюшка — сечение по профилю конфигуратора (34 × 26)
  const q = [], k = 4, cx = 80, cy = 150;
  const P = [[-6, 0], [-7, 8, -12, 14], [-17, 20, -17, 26], [-9, 23.5, 0, 19.5], [9, 23.5, 17, 26], [17, 20, 12, 14], [7, 8, 6, 0]];
  let d = `M ${cx - 6 * k} ${cy}`; for (let i = 1; i < P.length; i++) { const p = P[i]; d += ` Q ${cx + p[0] * k} ${cy - p[1] * k} ${cx + p[2] * k} ${cy - p[3] * k}`; } d += ' Z';
  q.push(`<path d="${d}" fill="#c9a271" stroke="#000" stroke-width="0.4"/><line x1="${cx - 17 * k}" y1="${cy}" x2="${cx + 17 * k}" y2="${cy}" stroke="#000" stroke-width="0.6"/>`);
  q.push(`<text x="${cx}" y="${cy + 6}" font-size="2.8" text-anchor="middle">лицо фасада</text><text x="${cx}" y="40" font-size="3" text-anchor="middle">Сечение «Корюшки», масштаб 4:1, размеры в мм</text>`);
  const pts = [['ножка у фасада', '12 (±6)'], ['ширина по перьям', '34 (±17)'], ['высота', '26'], ['выемка между перьями', 'глубина до 19,5'], ['ось рейки от левой кромки двери', '21'], ['торцы рейки от торцов двери', 'по 2 мм']];
  pts.forEach(([a, b], i) => q.push(`<text x="190" y="${60 + i * 6}" font-size="3">${esc(a)}: ${esc(b)}</text>`));
  q.push(`<text x="190" y="${100}" font-size="2.8">Кривые — квадратичные Безье, контрольные точки (x; y от лица):</text>`);
  P.forEach((p, i) => q.push(`<text x="190" y="${106 + i * 4}" font-size="2.6">${i ? `Q (${p[0]}; ${p[1]}) → (${p[2]}; ${p[3]})` : `старт (${p[0]}; ${p[1]})`}</text>`));
  q.push(`<text x="190" y="${140}" font-size="2.8">Крепление: клей + шурупы 4 × 30 с тыльной стороны двери</text><text x="190" y="${144}" font-size="2.8">(отверстия Ø4,5 с потаем уже в двери, в рейке пилот Ø3 × 14).</text>`);
  S.push(sheet('Узел: ручка «Корюшка», дуб', 'Столярный цех: фрезеровать профиль по шаблону, длины — в списке', q.join(''), 'Узел 2'));
  // петля
  const h = [], s3 = 3, hx = 40, hy = 150;
  h.push(`<rect x="${hx}" y="${hy - 15 * s3}" width="${15 * s3}" height="${15 * s3}" fill="#eee" stroke="#000" stroke-width="0.3"/>`);   // боковина (торец)
  h.push(`<rect x="${hx - 2 * s3}" y="${hy}" width="${60 * s3}" height="${15 * s3}" fill="#dde8f0" stroke="#000" stroke-width="0.3"/>`);   // дверь
  h.push(`<text x="${hx}" y="${hy - 47}" font-size="2.8">боковина 15</text><text x="${hx + 60}" y="${hy + 10}" font-size="2.8">дверь (вид сверху)</text>`);
  const lines = ['Петля Blum CLIP top BLUMOTION 110° 71B3550 (накладная, на шурупах)', 'Чашка Ø35 × 13, отступ от кромки двери TB = 5 мм → ось чашки 22,5 мм от кромки', 'Шурупы чашки: 2 отверстия Ø2,5 × 8, ±22,5 от оси чашки, на 9,5 мм дальше от кромки', 'Шурупы 3,5 × 12 (не длиннее 13 мм: фасад 15 мм)', 'Планка Blum 173L8130 (3 мм): отверстия Ø5 × 11,5 на боковине, 37 и 69 мм от передней кромки, на оси чашки', 'Накладка = 11 + TB − высота планки = 11 + 5 − 3 = 13 мм → между дверями 4 мм', 'Оси петель — 100 мм от торцов двери; под вертикальной царгой верхняя — 130 мм', 'Регулировка: в сторону ±2, по высоте ±3 (планка), по глубине +3/−2'];
  lines.forEach((l, i) => h.push(`<text x="130" y="${50 + i * 6}" font-size="3">${esc(l)}</text>`));
  S.push(sheet('Узел: петли и планки Blum', 'ЧПУ сверлит чашки в фасадах и отверстия планок в боковинах', h.join(''), 'Узел 3'));
  return S;
}

// ===== XLSX =====
function crc32(b) { let c, t = crc32.t; if (!t) { t = crc32.t = new Uint32Array(256); for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const enc = s => typeof s === 'string' ? new TextEncoder().encode(s) : s;
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, data0] of files) {
    const data = enc(data0), nm = enc(name), crc = crc32(data), h = new Uint8Array(30 + nm.length), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, nm.length, true); h.set(nm, 30);
    parts.push(h, data);
    const c = new Uint8Array(46 + nm.length), w = new DataView(c.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true); w.setUint16(28, nm.length, true); w.setUint32(42, off, true); c.set(nm, 46);
    central.push(c); off += h.length + data.length;
  }
  const cs = central.reduce((a, c) => a + c.length, 0), e = new Uint8Array(22), ev = new DataView(e.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cs, true); ev.setUint32(16, off, true);
  const all = [...parts, ...central, e], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}
function xlsx(sheets) {   // sheets: [{name, rows:[[...]], widths:[]}]
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const files = [['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEDE6"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs></styleSheet>`]];
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : ' s="2"'; return typeof v === 'number' ? `<c r="${ref}"${st}><v>${v}</v></c>` : v == null || v === '' ? '' : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v)}</t></is></c>`; }).join('')}</row>`).join('');
    const cols = (s.widths || []).map((w, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${w}" customWidth="1"/>`).join('');
    files.push([`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData></worksheet>`]);
  });
  return zip(files);
}

// ===== GLB =====
function glb(M) {
  const meshes = [], mats = [], matIdx = {}, col = { ply15: [0.86, 0.76, 0.6], ply6: [0.8, 0.72, 0.58], frontL: [0.62, 0.7, 0.62], frontU: [0.9, 0.9, 0.86], top15: [0.8, 0.7, 0.55], topExt: [0.85, 0.85, 0.82], plinth: [0.25, 0.25, 0.24], oak15: [0.76, 0.6, 0.4], ply12: [0.82, 0.72, 0.56], oakKor: [0.72, 0.55, 0.34] };
  const bufs = [], acc = [], views = [], nodes = []; let off = 0;
  const push = (arr, target) => { const b = new Uint8Array(arr.buffer.slice(0)); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bufs.push(b); off += b.length; while (off % 4) { bufs.push(new Uint8Array(1)); off++; } return views.length - 1; };
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15, 16, 17, 18, 16, 18, 19, 20, 21, 22, 20, 22, 23]);
  const iv = push(idx, 34963); acc.push({ bufferView: iv, componentType: 5123, count: 36, type: 'SCALAR' }); const iA = 0;
  for (const c of M.cabs) for (const p of c.parts) {
    const w = B.worldBox(M, c, p.box).map(v => v / 1000), [x0, y0, z0, x1, y1, z1] = w;
    const F = [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]]];
    const pos = new Float32Array(72), nor = new Float32Array(72); F.forEach((f, i) => { for (let k = 0; k < 4; k++) { pos.set(f[k], (i * 4 + k) * 3); nor.set(f[4], (i * 4 + k) * 3); } });
    const pv = push(pos, 34962), nv = push(nor, 34962);
    acc.push({ bufferView: pv, componentType: 5126, count: 24, type: 'VEC3', min: [x0, y0, z0], max: [x1, y1, z1] }); const pa = acc.length - 1;
    acc.push({ bufferView: nv, componentType: 5126, count: 24, type: 'VEC3' }); const na = acc.length - 1;
    if (matIdx[p.mat] == null) { matIdx[p.mat] = mats.length; mats.push({ name: p.mat, pbrMetallicRoughness: { baseColorFactor: [...(col[p.mat] || [0.8, 0.8, 0.8]), 1], metallicFactor: 0, roughnessFactor: 0.8 } }); }
    meshes.push({ name: p.code, primitives: [{ attributes: { POSITION: pa, NORMAL: na }, indices: iA, material: matIdx[p.mat] }] });
    nodes.push({ name: `${p.code} ${p.name}`, mesh: meshes.length - 1, extras: { out: { main: [0, 1], left: [1, 0], right: [-1, 0], island: [0, -1], islandB: [0, 1] }[c.run] || [0, 1], up: c.y0 >= 1400 ? 1 : 0, mv: /^d|^plank/.test(p.role) || (p.role === 'front' && p.front && p.front.kind === 'drawer') ? 1 : 0, door: p.role === 'front' && p.front && p.front.kind === 'door' && c.drawers.length ? 1 : 0, code: p.code, cab: c.id, name: p.name, size: `${p.flat ? p.flat.L + ' × ' + p.flat.W + ' × ' + p.flat.T : ''}`, role: p.role, shop: p.shop, type: p.group ? p.group.type : '' } });
  }
  const bin = new Uint8Array(off); let q = 0; for (const b of bufs) { bin.set(b, q); q += b.length; }
  const json = { asset: { version: '2.0', generator: 'jurku kitchen production' }, scene: 0, scenes: [{ nodes: nodes.map((n, i) => i) }], nodes, meshes, materials: mats, accessors: acc, bufferViews: views, buffers: [{ byteLength: bin.length }] };
  let js = enc(JSON.stringify(json)); const pad = (4 - js.length % 4) % 4; js = new Uint8Array([...js, ...Array(pad).fill(32)]);
  const total = 12 + 8 + js.length + 8 + bin.length, out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true); v.setUint32(12, js.length, true); v.setUint32(16, 0x4E4F534A, true); out.set(js, 20);
  v.setUint32(20 + js.length, bin.length, true); v.setUint32(24 + js.length, 0x004E4942, true); out.set(bin, 28 + js.length); return out;
}
function b64(u8) { if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64'); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function viewer(glbBytes, title) {
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)} — 3D</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;font:14px Arial,sans-serif;background:#f4f2ee}#ui{position:absolute;left:12px;top:12px;background:#fff;padding:10px 12px;border-radius:8px;box-shadow:0 1px 6px #0002;max-width:330px}#info{margin-top:8px;font-size:13px;min-height:3em}label{display:block;margin:2px 0}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}<\/script></head><body>
<div id="ui"><b>${esc(title)}</b><div style="font-size:12px;color:#666">Мышь: вращать, колесо: масштаб, правая: сдвиг. Клик по детали — её код и размер.</div>
<label><input type="checkbox" data-k="front" checked> Фасады и ручки</label><label><input type="checkbox" data-k="drawer" checked> Ящики</label><label><input type="checkbox" data-k="top" checked> Столешницы</label><label><input type="checkbox" data-k="wall" checked> Навесные шкафы</label>
<label>Выдвинуть ящики (дверцы с ящиками за ними скрываются) <input type="range" id="ext" min="0" max="400" value="0"></label><div id="info"></div></div>
<script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const r=new THREE.WebGLRenderer({antialias:true});r.setSize(innerWidth,innerHeight);r.setPixelRatio(devicePixelRatio);document.body.appendChild(r.domElement);
const s=new THREE.Scene();s.background=new THREE.Color('#f4f2ee');s.add(new THREE.HemisphereLight(0xffffff,0x999999,2.2));const dl=new THREE.DirectionalLight(0xffffff,1.6);dl.position.set(2,4,5);s.add(dl);
const cam=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,0.01,100);const oc=new OrbitControls(cam,r.domElement);
const b64="${b64(glbBytes)}";const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer;
new GLTFLoader().parse(bin,'',g=>{const root=g.scene;s.add(root);const box=new THREE.Box3().setFromObject(root),c=box.getCenter(new THREE.Vector3()),sz=box.getSize(new THREE.Vector3()).length();
 oc.target.copy(c);cam.position.set(c.x+sz*0.35,c.y+sz*0.35,c.z+sz*0.9);oc.update();
 const edges=[];root.traverse(o=>{if(o.isMesh){o.material=o.material.clone();const e=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry),new THREE.LineBasicMaterial({color:0x555555}));o.add(e);}});
 const groups=k=>{const out=[];root.traverse(o=>{if(!o.isMesh)return;const x=o.userData||{},role=x.role||'',nm=x.name||'';
  if(k==='front'&&(role==='front'||role==='korushka'||role==='plank'))out.push(o);if(k==='drawer'&&/^d|^plank/.test(role))out.push(o);if(k==='top'&&role==='top')out.push(o);if(k==='wall'&&x.up)out.push(o);});return out;};
 document.querySelectorAll('[data-k]').forEach(cb=>cb.onchange=()=>groups(cb.dataset.k).forEach(o=>o.visible=cb.checked));
 const drawers=[],doors=[];root.traverse(o=>{if(!o.isMesh)return;const x=o.userData||{};if(x.mv){x.p0=o.position.clone();drawers.push(o);}if(x.door)doors.push(o);});
 document.getElementById('ext').oninput=e=>{const v=e.target.value/1000;drawers.forEach(o=>{const d=o.userData.out;o.position.set(o.userData.p0.x+d[0]*v,o.userData.p0.y,o.userData.p0.z+d[1]*v);});doors.forEach(o=>o.visible=v<0.001);};
 const rc=new THREE.Raycaster(),m=new THREE.Vector2();let sel=null;r.domElement.addEventListener('click',ev=>{m.set(ev.clientX/innerWidth*2-1,-ev.clientY/innerHeight*2+1);rc.setFromCamera(m,cam);const h=rc.intersectObjects(root.children,true).find(x=>x.object.isMesh&&x.object.visible);
  if(sel)sel.material.emissive.set(0);sel=h&&h.object;if(sel){sel.material.emissive.set(0x553300);const x=sel.userData;document.getElementById('info').innerHTML='<b>'+x.code+'</b> '+x.name+'<br>'+x.size+' мм · '+(x.type||'')+' · корпус '+x.cab;}});
});
addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);});
(function loop(){requestAnimationFrame(loop);r.render(s,cam);})();
<\/script></body></html>`;
}

// ===== Пакет =====
function build(s, P, plan, names = {}, opts = {}) { return fromModel(B.buildKitchen(s, P, plan), names, opts); }
function fromModel(M, names = {}, opts = {}) {
  const s = M.s, cat = catalog(M, names), files = []; GRAIN = names.grain || 'v';
  const title = names.title || 'Кухня';
  const chk = opts.check ? opts.check(M) : null;
  // DXF
  for (const g of cat.groups.filter(g => g.shop === 'cnc')) {
    const folder = g.p.mat === 'ply15' ? '1_Корпуса_фанера15' : g.p.mat === 'ply6' ? '2_Задние_стенки_фанера6' : g.p.mat.startsWith('front') ? '3_Фасады' : g.p.mat === 'top15' ? '4_Столешницы' : '5_Цоколь';
    files.push([`ЧПУ_DXF/${folder}/${g.type}_${g.qty}шт_${g.p.name.replace(/[^\wА-Яа-яЁё]+/g, '_')}_${g.f.L}x${g.f.W}.dxf`, cp1251(dxf(g))]);
    if (g.f.ops.some(op => op.face === 'B')) files.push([`ЧПУ_DXF/${folder}/${g.type}_${g.qty}шт_${g.p.name.replace(/[^\wА-Яа-яЁё]+/g, '_')}_${g.f.L}x${g.f.W}_сторона_Б.dxf`, cp1251(dxf(g, 'B'))]);
  }
  // раскрой по листам: один DXF на материал
  const nestInfo = [];
  for (const mat of [...new Set(cat.groups.filter(g => g.shop === 'cnc').map(g => g.p.mat))]) {
    const r = nestDXF(cat.groups.filter(g => g.shop === 'cnc' && g.p.mat === mat), mat);
    files.push([`ЧПУ_DXF/0_Раскрой_по_листам/${mat}_${r.sheets.length}_лист.dxf`, cp1251(r.text)]); nestInfo.push({ mat: cat.mats[mat] || mat, sheets: r.sheets, skipped: r.skipped });
  }
  // чертежи
  const css = `<style>@page{size:A4 landscape;margin:0}body{margin:0;background:#888}.sheet{display:block;background:#fff;margin:8px auto;page-break-after:always;break-after:page}@media print{body{background:#fff}.sheet{margin:0}}</style>`;
  const page = (t, svgs) => `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${esc(t)}</title>${css}</head><body>${svgs.join('\n')}</body></html>`;
  const cncSheets = cat.groups.filter(g => g.shop === 'cnc').map(g => partSheet(g, M));
  const joinSheets = detailSheets(M).concat(boxSheets(M), korSheet(M));
  const cabSheets = M.cabs.filter(c => ['base', 'wall', 'tall', 'dw'].includes(c.kind)).map(c => cabSheet(c, M));
  files.push(['Чертежи_ЧПУ_корпуса_и_фасады.html', page('Чертежи деталей для ЧПУ', cncSheets)]);
  files.push(['Чертежи_столярка_ящики_и_Корюшка.html', page('Чертежи для столярного цеха', joinSheets)]);
  files.push(['Сборка_по_корпусам.html', page('Сборочные листы', cabSheets)]);
  // таблицы
  const hwAll = new Map(); for (const c of M.cabs) for (const h of c.hw) { const k = h.code + '|' + h.name; hwAll.set(k, (hwAll.get(k) || 0) + h.qty); }
  const nl = s => s;
  const partRows = shop => [['Тип', 'Деталь', 'Материал', 'Длина (X), мм', 'Ширина (Y), мм', 'Толщина, мм', 'Кол-во', 'Коды деталей', 'Обработка', 'Примечания'],
    ...cat.groups.filter(g => g.shop === shop).map(g => [g.type, g.p.name, g.mat, g.f.L, g.f.W, g.f.T, g.qty, g.codes.join(', '), [...new Set(g.f.ops.map(o => o.label + (o.stage === 'asm' ? ' (сборка)' : '')))].join('; '), [...new Set(g.parts.flatMap(p => p.notes))].join(' ')])];
  const sheetsX = [
    { name: 'ЧПУ', rows: partRows('cnc'), widths: [7, 30, 34, 10, 10, 9, 7, 30, 60, 60] },
    { name: 'Столярка', rows: partRows('join'), widths: [7, 34, 28, 10, 10, 9, 7, 30, 50, 60] },
    { name: 'Поставщики', rows: partRows('ext'), widths: [7, 30, 40, 10, 10, 9, 7, 20, 20, 50] },
    { name: 'Фурнитура', rows: [['Артикул', 'Наименование', 'Кол-во'], ...[...hwAll].map(([k, q]) => { const [code, name] = k.split('|'); return [code, name, q]; }), ['', 'Конфирмат 7 × 50 + заглушки в цвет', M.cabs.reduce((a, c) => a + c.parts.reduce((b, p) => b + p.ops.filter(o => o.k === 'hole' && o.d === K.cfD).length, 0), 0)]], widths: [14, 80, 10] },
    { name: 'Корпуса', rows: [['Код', 'Название', 'Линия', 'От начала линии, мм', 'Ш', 'В', 'Г', 'Низ от пола', 'Примечания'], ...M.cabs.map(c => [c.id, c.name, ({ main: 'основная', left: 'левая', right: 'правая', island: 'остров', islandB: 'остров, сзади', islandTop: 'остров' })[c.run] || c.run, c.u0, c.W, c.H, c.D, c.y0, c.notes.join(' ')])], widths: [7, 40, 10, 12, 8, 8, 8, 10, 80] },
    { name: 'Ящики', rows: [['Корпус', 'Ящик', 'Короб', 'Ширина внутри SKW', 'Ширина короба', 'Длина короба', 'Высота боковин', 'Линия направляющей от низа корпуса', 'Направляющие'], ...M.cabs.flatMap(c => c.drawers.map(d => [c.id, d.name, d.boxCode || '', d.skw, d.W, d.L, d.h, d.base, `TANDEM plus BLUMOTION 560H${d.NL}0B (NL ${d.NL}) + T51.1700`]))], widths: [8, 40, 8, 12, 12, 12, 12, 16, 36] },
  ];
  if (chk) sheetsX.push({ name: 'Проверка', rows: [['Результат автоматической проверки'], [chk.E.length ? `Ошибок: ${chk.E.length}` : 'Ошибок нет: детали не пересекаются, ящики проходят мимо петель и царг, отверстия внутри деталей'], ...chk.E.map(e => [e]), ...(chk.Wn.length ? [['Нужен лист 2500 × 1250 или больше:'], ...chk.Wn.map(w => [w])] : [])], widths: [140] });
  files.push(['Список_деталей_и_фурнитура.xlsx', xlsx(sheetsX)]);
  // 3D
  const g3 = glb(M); files.push(['3D/кухня.glb', g3]); files.push(['3D/Открыть_3D_модель.html', viewer(g3, title)]);
  files.push(['README.txt', readme(M, cat, chk, s) + '\r\n\r\n' + cutText(cutStats(cat)) + `\r\n\r\nШКАНТЫ Ø6 × 25 в четвертях корпусов (дно, крышка, царги): в боковинах — глухие Ø6 из дна четверти в «губу», 12,5 мм от внутренней поверхности (слой D6_Z12_5, не насквозь); в торцах деталей — Ø6 × 20 (слой EDGE_D6_Z20_CNC: горизонтальным сверлением на ЧПУ или по кондуктору). Шканты — только для точной сборки, держат конфирматы. Направляющие Blum 560H: на малые конфирматы (евровинт 6,3 × 10,5), отверстия Ø5 × 11,5 (слой D5_Z11_5) — 37 / 261 / задний от переднего конца направляющей (на перегородках правый ряд сдвинут на 32), на 9 мм выше её низа; проверить по первой направляющей. Проставки под направляющие за дверцами — на клею и шкантах Ø8 × 40 (насквозь через обе полосы, 10 мм в боковину), без шурупов.` + `\r\n\r\nВОЛОКНА ФАСАДОВ: у всех фасадов и торцевых панелей — ${GRAIN === 'v' ? 'вертикально (вдоль оси Y в DXF)' : 'горизонтально (вдоль оси X в DXF)'}. Фасады в раскрое не поворачиваются; лист класть волокнами вдоль ${GRAIN === 'v' ? 'Y' : 'X'}.` + '\r\n\r\nРАСКРОЙ: ' + nestInfo.map(n => `${n.mat} — ${n.sheets.length} лист(ов)${n.skipped.length ? ', не поместились: ' + n.skipped.join(', ') : ''}`).join('; ')]);
  return { M, cat, files, zip: () => zip(files), chk, nestInfo };
}
function readme(M, cat, chk, s) {
  const cnc = cat.groups.filter(g => g.shop === 'cnc'), jn = cat.groups.filter(g => g.shop === 'join');
  const L = [];
  L.push('ФАЙЛЫ ДЛЯ ПРОИЗВОДСТВА КУХНИ', '');
  L.push('Что внутри:', '  ЧПУ_DXF/ — по файлу на каждую разную деталь корпусов, фасадов, цоколя и столешниц. В имени: тип, количество, размер.',
    '  Чертежи_ЧПУ_корпуса_и_фасады.html — те же детали на листах А4 с таблицей отверстий (открыть в браузере → Печать → Сохранить как PDF).',
    '  Чертежи_столярка_ящики_и_Корюшка.html — узлы (шип-паз, выборка под TANDEM, «Корюшка», петля) и все детали ящиков и рейки.',
    '  Сборка_по_корпусам.html — каждый корпус: вид спереди с петлями, разрез сбоку с ящиками, список деталей.',
    '  Список_деталей_и_фурнитура.xlsx — ЧПУ, столярка, поставщики, фурнитура, корпуса, ящики, результат проверки.',
    '  3D/Открыть_3D_модель.html — модель в браузере (клик по детали — её код), 3D/кухня.glb — для любых 3D-программ.', '');
  L.push('СЛОИ DXF (для ЧПУ):', '  CONTOUR — контур детали, рез насквозь', '  CUT_THRU — внутренние вырезы и выборки насквозь',
    '  D35_Z13 — сверление Ø35 на 13 мм (чашки петель); D5_Z11_5 — Ø5 на 11,5 (планки петель); D7_THRU — Ø7 насквозь (конфирматы); D5_Z10 — полкодержатели; D38_THRU — отверстия-ручки; D2_5_Z8 — шурупы петель; D4_5_THRU — шурупы «Корюшки»; D10_THRU — футорки опор',
    '  POCKET_Z7 — паз под заднюю стенку 6,5 мм; POCKET_Z7_5 — четверти 15 × 7,5', '  EDGE_..._ASM — отверстия в торец под конфирмат: сверлятся при сборке ступенчатым сверлом через отверстие Ø7',
    '  Все детали показаны со стороны обработки (сторона А), 0,0 — левый нижний угол. Все операции — с одной стороны, переворачивать не нужно.', '');
  L.push('КОНСТРУКЦИЯ:', '  Корпуса — фанера 15 мм, углы на четвертях 15 × 7,5, клей D3 + конфирматы 7 × 50. Задняя стенка 6 мм в пазу 6,5 × 7 (у низа — 10 мм от задней кромки, у навесных — 20 мм: за ней навесы и шина).',
    '  Низ: высота корпуса 720, глубина 560, сверху две царги по 100 мм; под мойкой и варочной — вертикальные царги (не мешают чаше и варочной).',
    '  Цоколь: рама из фанеры 15 (высота 80) на регулируемых опорах М8 (ход 15–35) + лицевая планка 97 мм, подрезать по месту.',
    '  Навесные: глубина 330, низ на 1450. Навесы Camar 806 + шина.',
    '  Фасады: зазор 2 мм по периметру. Петли Blum CLIP top BLUMOTION 71B3550, чашка Ø35 × 13, TB 5 мм; планки 173L8130 (3 мм) → накладка 13 мм.',
    '  Ящики: дуб 15 мм на шип-паз (шип 5 × 7,5), дно фанера 12 мм в пазу 12,5 × 5 на высоте 13 мм. Blum TANDEM plus BLUMOTION 560H, NL 500, короб 490, SKW = LW − 42.',
    '  Внутренние ящики за дверцами — на проставках 30 мм: петля выступает от боковины на 24,5 мм и иначе задевала бы ящик.',
    '  Ящики на одной сетке во всей кухне: нижний от дна, верхний от 360 мм; в каждой ячейке ящик 200 мм и над ним внутренний 75 мм (под варочной с планкой — 128). Короба одного размера собраны в листы Я1, Я2…', '');
  L.push('ПРОВЕРИТЬ НА ПЕРВОМ КОРПУСЕ ДО СЕРИИ:',
    '  • «Корюшка» стоит у той кромки, к которой открывается соседняя дверь (петли всегда справа). Открытая дверь Blum 110° выходит за свою боковину; убедиться, что соседняя дверь открывается до упора и не бьёт по рейке.',
    '  • Ящик за дверцей выдвигается мимо петли (зазор по расчёту ~10 мм).', '');
  L.push('ЧТО Я ИЗМЕНИЛ ПРОТИВ ТЕКСТА «ЗАКАЗ В ПРОИЗВОДСТВО» В КОНФИГУРАТОРЕ И ПОЧЕМУ:',
    '  1. Планка петли 173L8130 (3 мм) вместо 173L8100 (0 мм). С планкой 0 мм накладка минимум 14 мм, а дверь должна закрывать 13 мм боковины 15 мм (зазор 2 мм).',
    '  2. Направляющие NL 500, короб 490 мм. В тексте было NL 450 и короб 470 — так не бывает: короб = NL − 10. В ценах конфигуратора уже стоят 500 мм.',
    '  3. Ширина коробов по формуле Blum: просвет корпуса − 42 (а не модуль − 36 − 42).',
    '  4. Внутренние ящики за дверцами уже на 60 мм (проставки 30 мм с каждой стороны), иначе ящик бьётся о петлю.',
    '  5. Внутренние ящики за фасадом ящика отодвинуты на 25 мм от кромки, планки за дверцами — на 20 мм: иначе в отверстие-ручку не просунуть пальцы.',
    '  6. «Корюшка» крепится шурупами 4 × 30, а не конфирматами: конфирмат 50 мм вышел бы через рейку высотой 26 мм.',
    '  7. На планках внутренних ящиков за дверцами добавлена выборка-ручка 80 × 20 сверху — в конфигураторе за них не взяться.',
    '  8. Фасады встроенного холодильника крепятся к его дверям по инструкции холодильника, без петель Blum.',
    '  9. Под мойкой и варочной — вертикальные царги вместо плоских: плоские попадают под чашу мойки и корпус варочной. Верхняя петля там на 130 мм от верха.',
    '  10. Ниша духовки — без задней стенки и верхних царг: иначе высота ниши 585 мм меньше нужных 600.', '');
  L.push('НЕ ЗАДАНО В ФАЙЛАХ — ДЕЛАЕТСЯ ПО ШАБЛОНУ ИЛИ ПО МЕСТУ:',
    '  • Отверстия под крючки Ø6 × 10 в задней стенке ящика и под замки T51.1700 — шаблон Blum T65.1000.02.',
    '  • Крепление направляющих TANDEM к боковинам — по линии направляющей (лист «Ящики») шурупами 4 × 13, не длиннее: боковина 15 мм.',
    '  • Навесы Camar 806 — по инструкции Camar (официального чертежа с размерами я не нашёл).',
    '  • Вырезы под варочную и вытяжку — по шаблону выбранной техники; вырез под мойку в файле есть, но сверить с шаблоном мойки до раскроя.',
    '  • Фасады посудомойки и холодильника — по шаблону из инструкции техники.', '');
  L.push('ЛИСТЫ: ФК 1525 × 1525 для корпусов и фасадов, ФСФ 1220 × 2440 для столешниц. Детали длиннее 1525 — в листе «Проверка» таблицы (нужен лист 2500 × 1250 или 3050 × 1525).', '');
  L.push(`Деталей для ЧПУ: ${cnc.reduce((a, g) => a + g.qty, 0)} (${cnc.length} разных), столярка: ${jn.reduce((a, g) => a + g.qty, 0)} (${jn.length} разных).`);
  if (chk) L.push(chk.E.length ? `ВНИМАНИЕ: автоматическая проверка нашла ${chk.E.length} ошибок — см. лист «Проверка».` : 'Автоматическая проверка: детали не пересекаются, ящики при выдвижении не задевают петли, царги и проставки, отверстия внутри деталей и не попадают в пазы.');
  if (M.warn.length) L.push('', 'Предупреждения:', ...M.warn.map(w => '  • ' + w));
  if (M.misc.length) L.push('', 'Отдельно:', ...M.misc.map(w => '  • ' + w));
  L.push('', 'Перед раскроем — замер на объекте.');
  return L.join('\r\n');
}

// ===== длина реза по фанере (детали ЧПУ): контур + внутренние вырезы; отдельно — сверление и пазы =====
const PLY = ['ply15', 'ply6', 'frontL', 'frontU', 'top15', 'plinth'];
function cutStats(cat) {
  const by = new Map(), tot = { parts: 0, outline: 0, inner: 0, drill: 0, edge: 0, groove: 0, area: 0 };
  for (const g of cat.groups) {
    if (g.shop !== 'cnc' || !PLY.includes(g.p.mat)) continue;
    const f = g.f, q = g.qty; let inner = 0, drill = 0, edge = 0, groove = 0;
    for (const op of f.ops) {
      if (op.k === 'cut') inner += 2 * (op.w + op.h);
      else if (op.k === 'pocket') groove += Math.max(op.w, op.h);
      else if (op.k === 'hole') { if (op.face === 'edge') edge++; else if (op.thru && op.d >= 12) inner += Math.PI * op.d; else drill++; }
    }
    const r = by.get(g.p.mat) || { mat: g.mat, parts: 0, outline: 0, inner: 0, drill: 0, edge: 0, groove: 0, area: 0 };
    const add = { parts: q, outline: 2 * (f.L + f.W) * q / 1000, inner: inner * q / 1000, drill: drill * q, edge: edge * q, groove: groove * q / 1000, area: f.L * f.W * q / 1e6 };
    for (const k in add) { r[k] += add[k]; tot[k] += add[k]; }
    by.set(g.p.mat, r);
  }
  const round = o => { for (const k of ['outline', 'inner', 'groove', 'area']) o[k] = Math.round(o[k] * 100) / 100; o.cut = Math.round((o.outline + o.inner) * 100) / 100; return o; };
  return { rows: [...by.values()].map(round), total: round(tot) };
}
function cutText(cs) {
  const n = v => String(v).replace('.', ',');
  return ['РЕЗКА ФАНЕРЫ НА ЧПУ (без столярки и покупных столешниц):', ...cs.rows.map(r => `  ${r.mat}: ${r.parts} дет., ${n(r.area)} м² — рез ${n(r.cut)} м (контур ${n(r.outline)} + вырезы ${n(r.inner)}), сверлений ${r.drill}, в торец ${r.edge}, пазы и четверти ${n(r.groove)} м`),
    `  ИТОГО: ${cs.total.parts} дет., ${n(cs.total.area)} м² — РЕЗ ${n(cs.total.cut)} м (контур ${n(cs.total.outline)} + вырезы ${n(cs.total.inner)}), сверлений ${cs.total.drill}, в торец ${cs.total.edge}, пазы и четверти ${n(cs.total.groove)} м`,
    '  Рез — по контуру деталей и сквозным вырезам (мойка, отверстия-ручки); общие резы при раскрое не вычитались.'].join('\r\n');
}
root.KPROD_EXPORT = { cutStats, cutText, nestDXF, build, fromModel, catalog, dxf, partSheet, cabSheet, xlsx, zip, glb, cp1251 };
})(typeof window !== 'undefined' ? window : globalThis);
