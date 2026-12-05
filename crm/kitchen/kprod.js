/* Производственная модель кухни: из раскладки конфигуратора (kitchenPlan) — корпуса, детали, присадка, фурнитура.
   Единицы — миллиметры. Координаты корпуса: x — вдоль линии (слева направо, если смотреть на фасад), y — вверх от низа корпуса,
   z — от задней кромки (стены) к фасаду. Каждая деталь — прямоугольный брусок в этих координатах; операции (отверстия, пазы,
   четверти, вырезы) тоже заданы в координатах корпуса, а на чертёж детали проецируются автоматически — так левая и правая
   боковины, лицевая и тыльная сторона фасада не путаются. */
(function (root) {
'use strict';

// ===== Константы конструкции =====
const K = {
  t: 15,            // фанера корпуса и фасадов
  rab: 7.5,         // четверть: глубина в толщину боковины (15 × 7,5)
  H: 720, D: 560,   // нижний корпус: высота без цоколя, глубина без фасада
  plinth: 100,      // цоколь
  backT: 6, grooveW: 6.5, grooveZ: 7,   // задняя стенка 6 мм в пазу 6,5 × 7
  backSet: 10,      // паз под заднюю стенку — 10 мм от задней кромки (низ, пеналы)
  backSetUp: 20,    // у навесных — 20 мм: за задней стенкой место под навесы и шину
  UD: 330, uY0: 1450,
  gap: 2,           // зазор фасада по периметру (между фасадами 4 мм)
  slot: 30,         // щель-ручка: фасад короче на 30 мм
  trayNotchW: 100, trayNotchH: 25,   // выемка-ручка сверху: у внутренних ящиков, а за дверцами — и у планки большого ящика
  // Blum CLIP top BLUMOTION 110° 71B3550 (накладная, на шурупах) + планка крестообразная 37/32
  tb: 5, cupD: 35, cupZ: 13, cupC: 22.5, boss: 45, bossOff: 9.5, bossD: 2.5, bossZ: 8,
  pl1: 37, pl2: 69, plD: 5, plZ: 11.5,
  hingeEnd: 100,    // ось петли от торца двери
  // конфирмат 7 × 50
  cfD: 7, cfPilot: 5, cfLen: 50,
  // Blum TANDEM plus BLUMOTION 560H5000B, NL 500
  NL: 500, SKL: 490, skw: 42, recess: 13, notchW: 35, notchH: 13, runBase: 15, topClr: 7,
  // крепление направляющей малыми конфирматами (евровинт 6,3 × 10,5): ряд над низом направляющей, первый — 37 от её переднего конца, дальше по сетке 32 мм
  runScrewY: 9, runScrew1: 37, runScrewMid: 261, runPilotD: 5, runPilotZ: 11.5,
  // шканты в четвертях корпуса: только для точной сборки, держат конфирматы
  dowD: 6, dowSide: 5, dowMate: 20, dowLen: 25,
  // проставки под направляющие за дверцами: клей + шканты, без шурупов
  spDowD: 8, spDowZ: 10,
  frontSet: 2,      // короб ящика за плоскостью корпуса
  traySet: 25,      // внутренний ящик отодвинут от кромки корпуса: за отверстием-ручкой место для пальцев
  spacer: 30,       // проставки под направляющие внутренних ящиков за дверцами: петля выступает от боковины на 24,5 мм
  oakT: 15, botT: 12, botGroove: 12.5, botGrooveZ: 5,
  tongue: 5, tongueL: 7.5, tongueOff: 5,   // шип-паз: шип 5 мм, длина 7,5, в 5 мм от наружной стороны
  // ручки
  gripD: 38, gripX: 70, gripY: 60,
  korW: 34, korH: 26, korAxis: 21, korInset: 2, korScrewD: 4.5, korCsk: 9,
  // полки
  pinD: 5, pinZ: 10, pinSet: 37,
  // цоколь: рама из фанеры 15 на регулируемых опорах
  frameH: 80, footNom: 20, frameRecess: 75,
  // сетка ящиков и высоты
  split: 360, deepH: 200, trayH: 75, hobPanel: 160, hobSplit: 280, hobDeep: 128,
  uTop: 2170, uTopCeil: 2550, fridgeNiche: 1770, pantrySplit: 1350,
  // угол и столешница
  cornerFill: 70, cornerFillUp: 50, topD: 600, topOver: 20
};

// ===== Векторы =====
const AX = { x: 0, y: 1, z: 2 };
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (ax, s = 1) => { const v = [0, 0, 0]; v[AX[ax]] = s; return v; };
const r1 = v => Math.round(v * 10) / 10;

// ===== Деталь =====
let PID = 0;
function part(cab, name, box, tax, mface, o = {}) {
  const p = { uid: ++PID, cab, name, box: box.map(r1), tax, mface, mat: o.mat || 'ply15', shop: o.shop || 'cnc', ops: [], notes: o.notes || [], qty: 1, role: o.role || '', finish: o.finish || null, grain: o.grain || null, color: o.color || null, profile: o.profile || null, front: o.front || null };
  cab.parts.push(p); return p;
}
const size = p => [p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2]];
const thick = p => size(p)[AX[p.tax]];
// отверстие: p — точка входа на поверхности детали, dir — направление сверления (внутрь детали)
function hole(pt, at, dir, d, depth, label, stage = 'cnc') { pt.ops.push({ k: 'hole', p: at.map(r1), dir, d, depth, label, stage }); }
function pocket(pt, box, label, stage = 'cnc') { pt.ops.push({ k: 'pocket', box: box.map(r1), label, stage }); }
function cut(pt, box, label, stage = 'cnc') { pt.ops.push({ k: 'cut', box: box.map(r1), label, stage }); }

// вид детали со стороны обработки: n — наружу от этой стороны; верх — +y, у горизонтальных деталей — к стене (−z)
function frameOf(p) {
  const n = unit(p.tax, p.mface), f = n.map(v => -v);
  const up = p.tax === 'y' ? [0, 0, -1] : [0, 1, 0];
  const right = vcross(f, up);
  const corners = []; for (const x of [p.box[0], p.box[3]]) for (const y of [p.box[1], p.box[4]]) for (const z of [p.box[2], p.box[5]]) corners.push([x, y, z]);
  const us = corners.map(c => vdot(c, right)), vs = corners.map(c => vdot(c, up));
  const u0 = Math.min(...us), v0 = Math.min(...vs);
  return { n, right, up, u0, v0, L: Math.max(...us) - u0, W: Math.max(...vs) - v0, uv: c => [r1(vdot(c, right) - u0), r1(vdot(c, up) - v0)] };
}
// операции детали на плоскости чертежа
function flatOps(p) {
  const F = frameOf(p), T = thick(p), out = [];
  for (const op of p.ops) {
    if (op.k === 'hole') {
      const [u, v] = F.uv(op.p), dn = vdot(op.dir, F.n);
      const face = dn < -0.5 ? 'A' : dn > 0.5 ? 'B' : 'edge';
      // насквозь: дошло до другой стороны или до дна четверти/паза
      const ex = op.p.map((v, k) => v + op.dir[k] * op.depth), onFloor = p.ops.some(q => q.k !== 'hole' && ex.every((v, k) => v >= q.box[k] - 0.06 && v <= q.box[k + 3] + 0.06));
      const thru = face !== 'edge' && (op.depth >= T - 0.01 || onFloor);
      let edge = null;
      if (face === 'edge') { const du = vdot(op.dir, F.right), dv = vdot(op.dir, F.up); edge = du > 0.5 ? 'L' : du < -0.5 ? 'R' : dv > 0.5 ? 'B' : 'T'; }
      // по толщине: от стороны обработки
      const ti = AX[p.tax], zf = face === 'edge' ? r1(p.mface > 0 ? p.box[ti + 3] - op.p[ti] : op.p[ti] - p.box[ti]) : 0;   // для торцевых: от стороны обработки до оси
      // глухое из пласти, начатое ниже поверхности (из дна четверти): глубина для станка — от поверхности стороны
      let dep = op.depth;
      if (!thru && face !== 'edge') { const surf = (face === 'A') === (p.mface > 0) ? p.box[ti + 3] : p.box[ti]; dep = r1(Math.abs(surf - op.p[ti]) + op.depth); }
      out.push({ k: 'hole', u, v, d: op.d, depth: thru ? T : dep, thru, face: thru ? 'A' : face, edge, zf, label: op.label, stage: op.stage });
    } else {
      const a = F.uv([op.box[0], op.box[1], op.box[2]]), b = F.uv([op.box[3], op.box[4], op.box[5]]);
      const i = AX[p.tax], lo = op.box[i], hi = op.box[i + 3], pl = p.box[i], ph = p.box[i + 3];
      const depth = r1(hi - lo), fromA = p.mface > 0 ? Math.abs(hi - ph) < 0.05 : Math.abs(lo - pl) < 0.05;
      out.push({ k: op.k, u: Math.min(a[0], b[0]), v: Math.min(a[1], b[1]), w: r1(Math.abs(a[0] - b[0])), h: r1(Math.abs(a[1] - b[1])), depth: op.k === 'cut' ? T : depth, face: op.k === 'cut' ? 'A' : fromA ? 'A' : 'B', label: op.label, stage: op.stage });
    }
  }
  return { L: r1(F.L), W: r1(F.W), T: r1(T), ops: out };
}

// ===== Корпус =====
let CID = 0;
function cabinet(o) { return Object.assign({ cid: ++CID, parts: [], hw: [], env: [], notes: [], fronts: [], drawers: [] }, o); }
function hw(cab, code, name, qty, note) { if (qty > 0) cab.hw.push({ code, name, qty, note: note || '' }); }

// Конфирмат: отверстие Ø7 насквозь в боковине (ЧПУ) + пилот Ø5 в торце сопрягаемой детали (при сборке ступенчатым сверлом)
function confirmat(side, mate, at, dir) {
  const ia = dir.findIndex(v => v !== 0), s = dir[ia];
  const lip = s > 0 ? mate.box[ia] - side.box[ia] : side.box[ia + 3] - mate.box[ia + 3];   // сколько сверлим в боковине до торца детали
  hole(side, at, dir, K.cfD, r1(lip), 'конфирмат Ø7 насквозь, зенковка Ø10 снаружи при сборке');
  const e = at.slice(); e[ia] = s > 0 ? mate.box[ia] : mate.box[ia + 3];
  hole(mate, e, dir, K.cfPilot, r1(K.cfLen - lip + 3), 'конфирмат: пилот Ø5 в торец', 'asm');
}
// шкант в четверти: в боковине — глухое Ø6 из четверти в «губу» 7,5 мм (не насквозь), в детали — в торец
function dowel(side, mate, at, dir) {
  const ia = dir.findIndex(v => v !== 0), s = dir[ia], e = at.slice(); e[ia] = s > 0 ? mate.box[ia] : mate.box[ia + 3];
  const lip = s > 0 ? mate.box[ia] - side.box[ia] : side.box[ia + 3] - mate.box[ia + 3];
  const dep = Math.min(K.dowSide, r1(lip - 2));
  if (dep < 2) return;
  hole(side, e, dir.map(v => -v), K.dowD, dep, `шкант Ø${K.dowD}: глухое ${dep} мм из четверти, не насквозь`);
  hole(mate, e, dir, K.dowD, K.dowMate, `шкант Ø${K.dowD} × ${K.dowLen}: в торец ${K.dowMate} мм`);
  hw(side.cab, `ШКАНТ${K.dowD}x${K.dowLen}`, `Шкант берёзовый Ø${K.dowD} × ${K.dowLen} (сборка корпусов в четверть)`, 1);
}
const confPos = (a, b, edge = 50, step = 250) => { const L = b - a, n = Math.max(2, Math.ceil((L - 2 * edge) / step) + 1), out = []; for (let i = 0; i < n; i++) out.push(r1(a + edge + (L - 2 * edge) * i / (n - 1))); return out; };

// Короб: боковины с четвертями сверху и снизу, дно и крышка (или царги) в четвертях, задняя стенка в пазу.
// top: 'panel' — крышка; 'rails' — две плоские царги по 100 мм в четверти; 'vrails' — вертикальные царги (под мойку, варочную); 'none'
function carcass(cab, o) {
  const { W, H, D } = o, t = K.t, r = K.rab, bs = o.backSet ?? K.backSet, g0 = bs, g1 = bs + K.grooveW;   // паз от задней кромки
  const top = o.top || 'panel', back = o.back !== false, tr = top === 'panel' || top === 'rails';
  const P = {};
  P.L = part(cab, 'Боковина левая', [0, 0, 0, t, H, D], 'x', 1, { role: 'side' });
  P.R = part(cab, 'Боковина правая', [W - t, 0, 0, W, H, D], 'x', -1, { role: 'side' });
  const hasBot = o.bottom !== false;
  if (hasBot) P.bot = part(cab, 'Дно', [r, 0, 0, W - r, t, D], 'y', 1, { role: 'bottom' });
  for (const [s, k] of [[P.L, 1], [P.R, -1]]) {
    const xi = k > 0 ? t : W - t, xr = k > 0 ? [r, t] : [W - t, W - r];
    if (hasBot) pocket(s, [xr[0], 0, 0, xr[1], t, D], 'четверть 15 × 7,5 под дно');
    if (tr) pocket(s, [xr[0], H - t, 0, xr[1], H, D], top === 'panel' ? 'четверть 15 × 7,5 под крышку' : 'четверть 15 × 7,5 под царги');
    if (back) pocket(s, [k > 0 ? t - K.grooveZ : W - t, 0, g0, k > 0 ? t : W - t + K.grooveZ, H, g1], 'паз под заднюю стенку 6,5 × 7, сквозной');
  }
  if (back && hasBot) pocket(P.bot, [r, t - K.grooveZ, g0, W - r, t, g1], 'паз под заднюю стенку 6,5 × 7, сквозной');
  // у узких деталей пилоты с двух сторон встретились бы — справа сдвигаем на 12 мм
  const joinX = (mate, ys, zs) => { const st = (mate.box[3] - mate.box[0]) < 2 * K.cfLen ? 12 : 0; for (const y of ys) for (const z of zs) { confirmat(P.L, mate, [0, y, z], [1, 0, 0]); confirmat(P.R, mate, [W, y, z + (z + st < mate.box[5] - 8 ? st : -st)], [-1, 0, 0]); }
    // шканты — посередине между конфирматами
    const mids = zs.length > 1 ? zs.slice(1).map((z, i) => [ys[0], (z + zs[i]) / 2]) : ys.length > 1 ? ys.slice(1).map((y, i) => [(y + ys[i]) / 2, zs[0]]) : [];
    for (const [y, z] of mids) { dowel(P.L, mate, [0, y, r1(z)], [1, 0, 0]); dowel(P.R, mate, [W, y, r1(z)], [-1, 0, 0]); }
  };
  if (hasBot) joinX(P.bot, [t / 2], confPos(0, D));
  let ceil = H - t;   // низ того, что стоит сверху
  if (top === 'panel') {
    P.top = part(cab, 'Крышка', [r, H - t, 0, W - r, H, D], 'y', -1, { role: 'top' });
    if (back) pocket(P.top, [r, H - t, g0, W - r, H - t + K.grooveZ, g1], 'паз под заднюю стенку 6,5 × 7, сквозной');
    joinX(P.top, [H - t / 2], confPos(0, D));
  } else if (top === 'rails') {
    P.rf = part(cab, 'Царга передняя', [r, H - t, D - 100, W - r, H, D], 'y', -1, { role: 'rail' });
    P.rb = part(cab, 'Царга задняя', [r, H - t, 0, W - r, H, 100], 'y', -1, { role: 'rail' });
    if (back) pocket(P.rb, [r, H - t, g0, W - r, H - t + K.grooveZ, g1], 'паз под заднюю стенку 6,5 × 7, сквозной');
    joinX(P.rf, [H - t / 2], [D - 75, D - 25]); joinX(P.rb, [H - t / 2], [g1 + 18, 80]);
  } else if (top === 'vrails') {
    // вертикальные царги во всю высоту зоны 100 мм: спереди у кромки, сзади — перед задней стенкой
    const zb0 = back ? g1 : 0;
    const rs = o.frontRailSet || 0;   // отступ передней царги от кромки: за отверстием-ручкой дверцы нужно место для пальцев
    // концы царг заходят в пазы-четверти боковин 7,5 мм (открыты сверху), как дно и плоские царги
    P.rf = part(cab, 'Царга передняя вертикальная', [r, H - (o.frontRailH || 100), D - t - rs, W - r, H, D - rs], 'z', -1, { role: 'rail' });
    P.rb = part(cab, 'Царга задняя вертикальная', [r, H - 100, zb0, W - r, H, zb0 + t], 'z', 1, { role: 'rail' });
    for (const [sd, k] of [[P.L, 1], [P.R, -1]]) for (const rl of [P.rf, P.rb]) {
      const xr = k > 0 ? [r, t] : [W - t, W - r];
      pocket(sd, [xr[0], rl.box[1], rl.box[2], xr[1], H, rl.box[5]], `паз-четверть ${t} × ${String(r).replace(".", ",")} под вертикальную царгу, открыт сверху`);
    }
    for (const rl of [P.rf, P.rb]) { const y0 = rl.box[1], z = (rl.box[2] + rl.box[5]) / 2; joinX(rl, [y0 + 25, H - 25].filter((v, i, a) => i === 0 || v - a[0] > 40), [z]); }
    ceil = H;
  }
  if (back) {
    const yb = o.backFrom != null ? o.backFrom : t - K.grooveZ + 1, yt = top === 'panel' || top === 'rails' ? H - t + K.grooveZ - 1 : H - 1;
    P.back = part(cab, 'Задняя стенка', [t - K.grooveZ + 1, yb, g0 + 0.25, W - t + K.grooveZ - 1, yt, g0 + 0.25 + K.backT], 'z', 1, { mat: 'ply6', role: 'back' });
    if (top === 'vrails') P.back.notes.push('Сверху свободна: держится пазами боковин и дна, вверху прижата задней царгой');
  }
  P.inner = { x0: t, x1: W - t, y0: t, y1: ceil, zb: back ? g1 : 0, zf: D };
  return P;
}
// перегородка по центру (для двух колонн внутренних ящиков и петель «Корюшки»)
function partition(cab, P, x, o) {
  const t = K.t, H = o.H, D = o.D, y0 = t, y1 = H - t, zb = P.inner.zb;
  const pr = part(cab, 'Перегородка', [x - t / 2, y0, zb, x + t / 2, y1, D], 'x', 1, { role: 'partition' });
  // снизу через дно, сверху через царги: конфирматы снизу и сверху
  for (const z of confPos(zb, D, 50, 200)) confirmat(P.bot, pr, [x, 0, z], [0, 1, 0]);
  for (const rl of [P.rf, P.rb].filter(Boolean)) if (rl.tax === 'y') confirmat(rl, pr, [x, H, (rl.box[2] + rl.box[5]) / 2], [0, -1, 0]);
  return pr;
}

// ===== Фасады и петли =====
const hingeCount = h => h > 2000 ? 5 : h > 1500 ? 4 : h > 900 ? 3 : 2;
function hingeYs(y0, y1, topOff) { const n = hingeCount(y1 - y0), a = y0 + K.hingeEnd, b = y1 - (topOff || K.hingeEnd); return Array.from({ length: n }, (_, i) => r1(a + (b - a) * i / (n - 1))); }
// фасад: x0..x1, y0..y1 — уже с зазорами; z — плоскость кромки корпуса. o: {kind, hinge:'L'|'R'|null, handle:{kind, side:'L'|'R'|'C', edge:'top'|'bottom'}, up, T}
function front(cab, name, x0, x1, y0, y1, zc, o = {}) {
  const T = o.T || K.t, f = part(cab, name, [x0, y0, zc, x1, y1, zc + T], 'z', -1, { mat: o.up ? 'frontU' : 'frontL', role: 'front', front: o });
  if (o.hinge) {
    const xe = o.hinge === 'L' ? x0 : x1, s = o.hinge === 'L' ? 1 : -1, xc = xe + s * K.cupC, xb = xc + s * K.bossOff;
    const HY = o.hingeY ? o.hingeY.map(r1) : hingeYs(y0, y1, o.hingeTop);
    for (const y of HY) {
      hole(f, [xc, y, zc], [0, 0, 1], K.cupD, K.cupZ, 'чашка петли Ø35 × 13');
      for (const dy of [-K.boss / 2, K.boss / 2]) hole(f, [xb, y + dy, zc], [0, 0, 1], K.bossD, K.bossZ, 'шуруп петли: пилот Ø2,5 × 8');
      // планка на боковине (или перегородке)
      const host = o.hingeHost; if (host) {
        const xs = s > 0 ? host.box[3] : host.box[0];   // внутренняя сторона опоры
        for (const zz of [zc - K.pl1, zc - K.pl2]) hole(host, [xs, y, zz], [-s, 0, 0], K.plD, K.plZ, 'планка петли: Ø5 × 11,5');
        cab.env.push({ name: 'петля и планка', box: s > 0 ? [xs, y - 25, zc - 75, xs + 24.5, y + 25, zc] : [xs - 24.5, y - 25, zc - 75, xs, y + 25, zc] });
      }
    }
    hw(cab, '71B3550', 'Петля Blum CLIP top BLUMOTION 110°, накладная, на шурупах', HY.length);
    hw(cab, '173L8130', 'Планка Blum CLIP крестообразная 37/32, 3 мм, с евровинтами', HY.length);
  }
  const h = o.handle;
  if (h && h.kind === 'grip') {
    const x = h.side === 'C' ? (x0 + x1) / 2 : h.side === 'L' ? x0 + K.gripX : x1 - K.gripX, y = h.edge === 'bottom' ? y0 + K.gripY : y1 - K.gripY;
    hole(f, [x, y, zc], [0, 0, 1], K.gripD, T, 'отверстие-ручка Ø38 насквозь, кромка с лица — радиус 2');
  }
  if (h && h.kind === 'korushka') {
    // рейка у левой кромки с лица: ось 21 мм; крепление — клей и шурупы с тыльной стороны
    const L = r1(y1 - y0 - 2 * K.korInset), x = o.korAt === 'R' ? x1 - K.korAxis : x0 + K.korAxis, ys = [y0 + K.korInset + 60, y1 - K.korInset - 60]; if (L > 900) ys.splice(1, 0, (y0 + y1) / 2);
    for (const y of ys) hole(f, [x, y, zc], [0, 0, 1], K.korScrewD, T, 'шуруп рейки «Корюшка»: Ø4,5 насквозь, потай Ø9 с тыльной стороны');
    const kr = part(cab, '«Корюшка», рейка дуб 34 × 26', [x - K.korW / 2, y0 + K.korInset, zc + T, x + K.korW / 2, y1 - K.korInset, zc + T + K.korH], 'z', -1, { mat: 'oakKor', shop: 'join', role: 'korushka', profile: 'korushka' });
    for (const y of ys) hole(kr, [x, y, zc + T], [0, 0, 1], 3, 14, 'пилот Ø3 × 14 под шуруп 4 × 30');
    hw(cab, 'screw4x30', 'Шуруп 4 × 30 потай (рейка «Корюшка»)', ys.length);
  }
  cab.fronts.push(f); return f;
}

// ===== Ящики: короб из дуба 15 мм, шип-паз, дно фанера 12 мм =====
// SKW — внутренняя ширина, h — высота боковин; xL — внутренняя грань левой опоры; yb — низ боковин; zf — передняя плоскость короба
function drawerBox(cab, name, LWx0, LWx1, yb, h, zf, o = {}) {
  // длина направляющей: самая длинная из ряда Blum, что помещается до задней стенки (NL + 3 ≤ глубина), но не длиннее заданной в правилах
  const room = o.zMin != null ? zf - o.zMin : 1e9, NL = [550, 500, 450, 400, 350, 300, 270].filter(n => n <= K.NL).find(n => n + 3 <= room) || 270;
  const t = K.oakT, LW = LWx1 - LWx0, skw = LW - K.skw, W = skw + 2 * t, x0 = r1((LWx0 + LWx1) / 2 - W / 2), x1 = r1(x0 + W), L = NL - 10, z0 = zf - L;
  const y0 = yb, y1 = yb + h, gb = yb + K.recess, gt = gb + K.botGroove;   // паз под дно: от низа 13 мм
  const P = { W: r1(W), L, h, skw: r1(skw) }, jo = { mat: 'oak15', shop: 'join' };
  P.f = part(cab, name + ': передняя стенка', [x0, y0, zf - t, x1, y1, zf], 'z', -1, Object.assign({ role: 'dfront' }, jo));
  P.b = part(cab, name + ': задняя стенка', [x0, y0, z0, x1, y1, z0 + t], 'z', 1, Object.assign({ role: 'dback' }, jo));
  P.l = part(cab, name + ': боковина левая', [x0, y0, z0 + t - K.tongueL, x0 + t, y1, zf - t + K.tongueL], 'x', 1, Object.assign({ role: 'dside' }, jo));
  P.r = part(cab, name + ': боковина правая', [x1 - t, y0, z0 + t - K.tongueL, x1, y1, zf - t + K.tongueL], 'x', -1, Object.assign({ role: 'dside' }, jo));
  const ig = K.botGrooveZ;
  P.bot = part(cab, name + ': дно', [x0 + t - ig + 1, gb + 0.25, z0 + t - ig + 1, x1 - t + ig - 1, gb + 0.25 + K.botT, zf - t + ig - 1], 'y', 1, { mat: 'ply12', shop: 'join', role: 'dbottom' });
  // пазы под шипы боковин: в передней и задней стенке, ширина 5, глубина 7,5, в 5 мм от торца
  for (const [pp, zi, s] of [[P.f, zf - t, 1], [P.b, z0 + t, -1]]) {
    for (const [xa, xb] of [[x0 + K.tongueOff, x0 + K.tongueOff + K.tongue], [x1 - K.tongueOff - K.tongue, x1 - K.tongueOff]])
      pocket(pp, s > 0 ? [xa, y0, zi, xb, y1, zi + K.tongueL] : [xa, y0, zi - K.tongueL, xb, y1, zi], 'паз под шип 5 × 7,5, сквозной по высоте');
    pocket(pp, s > 0 ? [x0 + t - ig, gb, zi, x1 - t + ig, gt, zi + ig] : [x0 + t - ig, gb, zi - ig, x1 - t + ig, gt, zi], 'паз под дно 12,5 × 5');
  }
  // шипы на боковинах: снять по 5 мм снаружи и внутри на длину 7,5 (заплечики)
  for (const [pp, xo, s] of [[P.l, x0, 1], [P.r, x1, -1]]) {
    for (const [za, zb] of [[z0 + t - K.tongueL, z0 + t], [zf - t, zf - t + K.tongueL]]) {
      const xin = s > 0 ? [x0 + K.tongueOff + K.tongue, x0 + t] : [x1 - t, x1 - K.tongueOff - K.tongue], xout = s > 0 ? [x0, x0 + K.tongueOff] : [x1 - K.tongueOff, x1];
      pocket(pp, [xin[0], y0, za, xin[1], y1, zb], 'заплечик шипа: 5 × 7,5 с внутренней стороны');
      pocket(pp, [xout[0], y0, za, xout[1], y1, zb], 'заплечик шипа: 5 × 7,5 с наружной стороны');
    }
    pocket(pp, s > 0 ? [x0 + t - ig, gb, z0 + t, x0 + t, gt, zf - t] : [x1 - t, gb, z0 + t, x1 - t + ig, gt, zf - t], 'паз под дно 12,5 × 5, от шипа до шипа');
  }
  // выборка в задней стенке под направляющую: 35 × 13 в обоих нижних углах, насквозь
  for (const [xa, xb] of [[x0, x0 + K.notchW], [x1 - K.notchW, x1]]) cut(P.b, [xa, y0, z0, xb, y0 + K.notchH, z0 + t], 'выборка под направляющую 35 × 13');
  P.b.notes.push('Отверстия под крючки направляющих Ø6 × 10 — по шаблону Blum T65.1000.02 (сзади, над выборками)');
  P.bot.notes.push('Замки Blum T51.1700 — снизу у передних углов, отверстия по шаблону Blum T65.1000.02');
  if (o.slot) {   // внутренний ящик: выемка-ручка сверху в передней стенке, открыта вверх
    const cx = (x0 + x1) / 2, w = K.trayNotchW, d = Math.min(K.trayNotchH, h - 30);
    cut(P.f, [cx - w / 2, y1 - d, zf - t, cx + w / 2, y1, zf], `выемка-ручка сверху ${w} × ${d}, внутренние углы R10, кромки скруглить R2`);
  }
  hw(cab, `560H${NL}0B`, `Направляющие Blum TANDEM plus BLUMOTION 560H, NL ${NL}, полного выдвижения (пара)`, 1);
  hw(cab, 'T51.1700', 'Замки Blum T51.1700 для TANDEM (пара)', 1);
  const dr = { name, NL, x0, x1, y0, y1, z0, zf, W: P.W, L, h, skw: P.skw, LW: r1(LW), base: r1(yb - K.runBase), parts: P, kind: o.kind || 'deep', ext: o.ext };
  cab.drawers.push(dr);
  // направляющая: занимает 15 мм под коробом от линии установки
  cab.env.push({ name: 'направляющая ' + name, box: [LWx0, yb - K.runBase, zf - NL - 3, LWx0 + 12, yb, zf + 3], run: true }, { name: 'направляющая ' + name, box: [LWx1 - 12, yb - K.runBase, zf - NL - 3, LWx1, yb, zf + 3], run: true });
  return dr;
}

root.KPROD_CORE = { K, part, hole, pocket, cut, frameOf, flatOps, size, thick, cabinet, hw, confirmat, confPos, carcass, partition, front, hingeYs, hingeCount, drawerBox, r1, vdot, vcross, unit, AX };
})(typeof window !== 'undefined' ? window : globalThis);
