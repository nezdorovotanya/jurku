/* Раскладка кухни конфигуратора сайта — для импорта по ссылке */
(function (root) {
const KD = 0.58, KC = 0.65, KT = 0.60, UD = 0.35, UC = 0.40;   // глубина низа с фасадом, угловая зона, глубина столешницы, верх, угол верха
const drawerRatio = s => s.handles === 'korushka' ? 0 : ({ none: 0, half: 0.5, all: 1 })[s.drawers] ?? 0.5;   // «Корюшка» стоит только вертикально, на дверцах: с ней все фасады — дверцы, ящики внутри
const kDrawerMod = (m, kor) => m.type === 'drawers' || (m.type === 'hob' && !kor);
function kSplit(sp, maxB = Infinity, fMax = 900) {
  const L = Math.round(sp * 1000); let best = null;   // нестандартный модуль с дверцей — не шире 650 (одна створка)
  const pick = (cost, a, b, f, f2) => { if (!best || cost < best.cost) best = { cost, a, b, f, f2 }; };
  for (let b = 0; b * 800 <= L && b <= maxB; b++) for (let a = 0; a * 600 + b * 800 <= L; a++) {
    const f = L - a * 600 - b * 800, n = a + b, base = (a && b ? 3 : 0) + b * 0.15 + (!a && n > 1 ? 0.5 : 0);
    if (f <= 2 && n) pick(base, a, b, 0, 0);
    else if (f >= 350 && f <= fMax) pick(10 + base + (f < 400 ? 2 : 0) + (f > 800 ? 0.3 : 0), a, b, f / 1000, 0);
    else if (f >= 700 && f <= 1300) pick(20 + base, a, b, Math.round(f / 2) / 1000, (f - Math.round(f / 2)) / 1000);   // два нестандартных
  }
  if (!best) return { n: 1, std: [], f: sp, f2: 0, rest: 0 };
  return { n: best.a + best.b + (best.f ? 1 : 0) + (best.f2 ? 1 : 0), std: [...Array(best.a).fill(0.6), ...Array(best.b).fill(0.8)], f: best.f, f2: best.f2, rest: sp - best.a * 0.6 - best.b * 0.8 - best.f - best.f2 };
}
function kUpLeaves(P, kor) {
  let n = 0;
  for (const r of Object.values(P.runs)) for (const u of r.up || []) { if (u.type === 'open') continue;
    if (!kor) { n += u.u1 - u.u0 > 0.65 ? 2 : 1; continue; }
    const ed = []; for (const m of r.mods) { ed.push(m.u0, m.u1); if (m.u1 - m.u0 > 0.9) ed.push((m.u0 + m.u1) / 2); }
    const e = ed.filter(x => x > u.u0 + 0.2 && x < u.u1 - 0.2), pts = [u.u0, ...e.sort((p, q) => p - q), u.u1]; let segs = 0;
    for (let k = 0; k < pts.length - 1; k++) if (pts[k + 1] - pts[k] > 0.01) segs++;
    n += segs === 1 && u.u1 - u.u0 > 0.9 ? 2 : segs; }
  return n;
}
function kWidths(mods, sp, x0, endOnly, kor) {
  const n = mods.length; if (!n || !sp) return;
  const tech = m => ['sink', 'hob', 'oven', 'dw'].includes(m.type), ti = mods.map((m, i) => tech(m) ? i : -1).filter(i => i >= 0);
  const W = Array(n).fill(null); let fi = -1;
  let fj = -1;
  if (sp.f) {
    const ends = [0, n - 1].filter((i, k, a) => a.indexOf(i) === k && !tech(mods[i]));
    const pool = ends.length ? ends : mods.map((m, i) => i).filter(i => !tech(mods[i]));
    const far = i => ti.length ? Math.min(...ti.map(t => Math.abs(t - i))) : (endOnly ? i : n - i);
    const best = (pl, wide) => pl.length ? pl.reduce((x, y) => (wide ? (kDrawerMod(mods[y], kor) - kDrawerMod(mods[x], kor)) * 100 : 0) + far(y) - far(x) > 0 ? y : x) : -1;
    const eigN = sp.std.filter(w => w === 0.8).length, drN = mods.filter(m => kDrawerMod(m, kor)).length;
    fi = best(pool, sp.f > 0.65 && drN > eigN);
    if (fi < 0) { const order = ['hob', 'sink', 'dw', 'oven']; fi = mods.map((m, i) => i).sort((x, y) => order.indexOf(mods[x].type) - order.indexOf(mods[y].type))[0]; }   // вся линия — техника: нестандартный под варочную, потом под мойку; духовке и посудомойке — 600
    // если нестандартный занял модуль с ящиками, а модулей по 800 больше, чем осталось ящичных, — ставим его на модуль с дверцей
    if (kDrawerMod(mods[fi], kor) && drN - 1 < eigN) { const alt = mods.map((m, i) => i).filter(i => !kDrawerMod(mods[i], kor) && mods[i].type !== 'dw' && mods[i].type !== 'oven'); if (alt.length) fi = alt.reduce((x, y) => far(y) > far(x) ? y : x); }
    W[fi] = sp.f;
    if (sp.f2) { const rest = mods.map((m, i) => i).filter(i => i !== fi && !tech(mods[i])), p2 = rest.filter(i => i === 0 || i === n - 1); fj = best(p2.length ? p2 : rest, false); if (fj < 0) fj = fi === 0 ? n - 1 : 0; W[fj] = sp.f2; }
  }
  // 800 мм — только модулю с ящиками; где дверцы, там 600 (посудомойка и духовка — тоже 600)
  const six = sp.std.filter(w => w === 0.6), eig = sp.std.filter(w => w === 0.8), dr = i => kDrawerMod(mods[i], kor);
  const put = (i, w) => { W[i] = w; };
  mods.forEach((m, i) => { if (W[i] === null && dr(i) && eig.length) put(i, eig.pop()); });
  mods.forEach((m, i) => { if (W[i] === null && six.length) put(i, six.pop()); });
  mods.forEach((m, i) => { if (W[i] === null) put(i, eig.length ? eig.pop() : six.pop()); });
  W[fi >= 0 ? fi : n - 1] += sp.rest || 0;   // доли миллиметра — в нестандартный или последний модуль
  let u = x0; mods.forEach((m, i) => { m.u0 = u; u += W[i]; m.u1 = u; });
}
function kitchenPlan(s) {
  const A = s.lenA / 100, B = s.lenB / 100, I = s.island / 100, L = s.layout, isC = L === 'corner', isU = L === 'u', isI = L === 'island', leg = isC || isU, T = s.tech || {};
  // линии: rot 0 — основная; 'L' — левая (u от дальнего конца к углу); 'R' — правая (u от угла)
  const runs = { main: { id: 'main', len: A, lo: [leg ? KC : 0, isU ? A - KC : A], c: [0, A], free: isU ? null : 'b' } };
  if (leg) runs.left = { id: 'left', len: B, lo: [0, B - KC], c: [0, B - KD], free: 'a' };
  if (isU) runs.right = { id: 'right', len: B, lo: [KC, B], c: [KD, B], free: 'b' };
  for (const k in runs) runs[k].talls = [];
  // высокие колонны ставим в свободный конец той линии, где после них остаётся больше низа
  const dropped = [];
  const inTower = s.techPlace === 'tower';
  for (const kind of [T.fridge && !inTower && 'fridge', s.extras.pantry && 'pantry'].filter(Boolean)) {
    const cand = Object.values(runs).filter(r => r.free).map(r => [r.lo[1] - r.lo[0] - 0.6, r]).sort((a, b) => b[0] - a[0])[0];
    if (!cand || cand[0] < (cand[1].id === 'main' ? 1.15 : 0.55)) { dropped.push(kind); continue; }
    const r = cand[1];
    if (r.free === 'a') { r.talls.push({ u0: r.lo[0], kind }); r.lo[0] += 0.6; r.c[0] += 0.6; } else { r.lo[1] -= 0.6; r.c[1] -= 0.6; r.talls.push({ u0: r.lo[1], kind }); }
  }
  // модули низа. Два прохода: если модулей по 800 вышло больше, чем модулей с ящиками, раскладываем заново с этим пределом
  const kor = s.handles === 'korushka', right = s.sink === 'right', ratio = drawerRatio(s), mid = a => a[Math.floor((a.length - 1) / 2)];
  let sink = null, hob = null, noDw = false;
  const layLow = cap => {
    noDw = false;
    // ширины берём стандартные — 600 и 800 мм, остаток уходит в один нестандартный модуль у края линии (так проще производство)
    for (const r of Object.values(runs)) { const sp = r.lo[1] - r.lo[0]; const c = cap[r.id] || {}; r.split = sp > 0.3 ? kSplit(sp, c.b ?? Infinity, c.f) : null; const n = r.split ? r.split.n : 0, w = n ? sp / n : 0; r.mods = Array.from({ length: n }, (_, i) => ({ u0: r.lo[0] + i * w, u1: r.lo[0] + (i + 1) * w, type: 'free' })); }
    // мойка и варочная: на основной линии, мойка с выбранной стороны; если основная линия в один модуль — варочная уходит на боковую
    const M = runs.main.mods, n = M.length;
    // Мойка и огонь не стоят рядом: между ними рабочая поверхность, как заведено со времён франкфуртской кухни (хранение → мойка → подготовка → плита).
    // В угловой и П-образной мойка на основной линии, варочная на боковой; с островом при короткой стене варочная уходит на остров.
    let si = n >= 5 ? 1 : 0, hi = n >= 5 ? n - 2 : n - 1; hob = null;
    const side = isU ? (right ? runs.left : runs.right) : runs.left;
    if (side && side.mods.length) { hob = mid(side.mods); si = n >= 3 ? 1 : 0; }
    if (right) { si = n - 1 - si; hi = n - 1 - hi; }
    sink = M[si];
    if (!hob && isI && n < 4) hob = 'island';
    if (!hob && n > 1) hob = M[hi];
    if (sink) sink.type = 'sink';
    if (hob && hob !== 'island') hob.type = T.oven && !inTower ? 'oven' : 'hob';
    if (T.dw && sink && !inTower) { const d = [M[si + (right ? 1 : -1)], M[si + (right ? -1 : 1)]].find(m => m && m.type === 'free'); if (d) d.type = 'dw'; else noDw = true; }
    // остальные — дверцы или ящики
    let k = 0;
    const fill = mods => { for (const m of mods) if (m.type === 'free') { m.type = ratio && Math.floor((k + 1) * ratio) > Math.floor(k * ratio) ? 'drawers' : 'door'; k++; } };
    for (const r of Object.values(runs)) fill(r.mods);
    if (ratio === 1) for (const m of [sink, hob]) if (m && m !== 'island' && m.type !== 'oven') m.type = 'drawers';   // «все с двумя ящиками» — значит действительно все, и под мойкой, и под варочной
  };
  const cap = {}; layLow(cap);
  for (let pass = 0; pass < 4; pass++) {   // пока 800 стоит на дверце или широкий нестандартный модуль — на дверце, ужимаем и раскладываем заново
    let changed = false;
    for (const r of Object.values(runs)) if (r.split) {
      const M2 = r.mods, d = M2.filter(m => kDrawerMod(m, kor)).length, b = r.split.std.filter(w => w === 0.8).length, c = cap[r.id] || (cap[r.id] = {});
      const endDr = [M2[0], M2[M2.length - 1]].some(m => m.type === 'drawers') && M2.filter(m => m.type === 'drawers').length > b;
      if (b > d && (c.b ?? Infinity) > d) { c.b = d; changed = true; }
      if ((r.split.f > 0.65 || r.split.f2 > 0.65) && !endDr && c.f !== 650 && r.lo[1] - r.lo[0] > 1.0) { c.f = 650; changed = true; }   // короткая линия до 1 м — один модуль, пусть и шире
    }
    if (!changed) break; layLow(cap);
  }
  if (noDw) dropped.push('dw');
  for (const r of Object.values(runs)) kWidths(r.mods, r.split, r.lo[0], false, kor);
  // духовке и посудомойке нужен ровно 600: добираем разницу у соседа; если линия слишком короткая — техника не помещается
  for (const r of Object.values(runs)) { const M = r.mods;
    M.forEach((m, i) => { if (m.type !== 'dw' && m.type !== 'oven') return; const w = m.u1 - m.u0, dw = w - 0.6; if (Math.abs(dw) < 0.002) return;
      const ok = n => { const nw = n.u1 - n.u0 + dw, door = n.type === 'door' || n.type === 'sink' || (kor && n.type === 'hob'), std = Math.abs(nw - 0.6) < 0.002 || (!door && Math.abs(nw - 0.8) < 0.002);
        return n.type !== 'dw' && n.type !== 'oven' && nw >= 0.349 && (std || nw <= (door ? 0.651 : 0.901)); };
      const nb = [M[i + 1], M[i - 1]].find(n => n && ok(n));
      if (nb) { if (nb === M[i + 1]) { m.u1 -= dw; nb.u0 -= dw; } else { m.u0 += dw; nb.u1 += dw; } return; }
      if (w < 0.6) { dropped.push(m.type); m.type = m.type === 'oven' ? 'hob' : 'door'; } }); }
  // у угла дверца открывается от угла (петли на дальней стороне), иначе она встаёт поперёк соседней линии
  const cornerA = r => r.id === 'right' || (r.id === 'main' && leg), cornerB = r => r.id === 'left' || (r.id === 'main' && isU);
  // у «Корюшки» петли всегда справа (рейка слева) — так рейки не упираются друг в друга; угловой модуль боковой линии в анимации не открываем:
  // его дверца и ящики встретились бы с соседним модулем основной линии, как и в жизни
  for (const r of Object.values(runs)) { const M = r.mods; if (!M.length) continue;
    if (!kor) { if (cornerA(r)) M[0].hingeAt = 'R'; if (cornerB(r)) M[M.length - 1].hingeAt = 'L'; }
  }
  // у угла открываем только одну сторону: модули, чьи дверцы и ящики заходят в зону соседней линии, в анимации остаются закрытыми
  const reach = KD + 0.6;   // дверца 600 мм на петлях или ящик с фасадом заходят в проход на столько от стены
  if (runs.left) for (const m of runs.left.mods) if (B - m.u1 < reach - 0.02) m.still = true;   // левая линия: u от дальнего конца к углу
  if (isU) { for (const m of runs.main.mods) if (m.u1 > A - reach + 0.02) m.still = true;
    if (A - 2 * KD < 2 * 0.6 + 0.05) for (const m of runs.right.mods) m.still = true; }   // узкая П: обе стороны сразу не открываются
  // верхние: те же вертикальные линии, что у низа; у угла первый шкаф шире
  for (const r of Object.values(runs)) {
    r.up = []; if (s.uppers === 'none' || (s.noUp || []).includes(r.id)) continue;
    const cut = r.mods.map(m => m.u0).slice(1), nL = (s.noUp || []).includes('left'), nR = (s.noUp || []).includes('right'), a = r.id === 'main' ? (leg && !nL ? UC : 0) : r.id === 'right' ? UC : r.lo[0], b = r.id === 'main' ? (isU && !nR ? A - UC : isU ? A : r.lo[1]) : r.id === 'left' ? B - UC : r.lo[1];
    const raw = [a, ...cut.filter(u => u > a + 0.25 && u < b - 0.25), b], pts = [a];
    for (let i = 1; i < raw.length; i++) { const w = raw[i] - raw[i - 1], k = Math.ceil(w / 0.95 - 0.01); for (let j = 1; j <= k; j++) pts.push(raw[i - 1] + w * j / k); }   // шкаф шире 950 мм делим на равные
    for (let i = 0; i < pts.length - 1; i++) { const u0 = pts[i], u1 = pts[i + 1], over = hob && hob !== 'island' && r.mods.includes(hob) && hob.u0 < u1 - 0.05 && hob.u1 > u0 + 0.05; r.up.push({ u0, u1, type: over && T.hood ? 'hood' : 'door' }); }
    r.uc = r.id === 'main' ? [0, r.c[1]] : r.id === 'left' ? [r.c[0], B - UD] : [UD, r.c[1]];
    const U = r.up.filter(u => u.type !== 'open'); if (U.length) { if (!kor) { if (r.id === 'right' || (r.id === 'main' && leg && !nL)) U[0].hingeAt = 'R'; if (r.id === 'left' || (r.id === 'main' && isU && !nR)) U[U.length - 1].hingeAt = 'L'; } if (r.id === 'left') U[U.length - 1].still = true; if (r.id === 'main' && isU && !nR) U[U.length - 1].still = true; }
  }
  // каждый шкаф закрыт дверцей, ящиком или техникой: открытых шкафов среди верхних нет, полки бывают только на стене без верхних шкафов
  // остров
  let island = null;
  let isp = null;
  if (isI) { const dCap = n => Math.floor(n * ratio + 1e-9); let cb = Infinity, cf; isp = kSplit(I, cb);
    for (let t = 0; t < 4; t++) { const c = dCap(isp.n), b = isp.std.filter(w => w === 0.8).length, isDr = i => Math.floor((i + 1) * ratio + 1e-9) > Math.floor(i * ratio + 1e-9), wide = (isp.f > 0.65 || isp.f2 > 0.65) && !((isDr(0) || isDr(isp.n - 1)) && c > b); let ch = false; if (b > c && cb > c) { cb = c; ch = true; } if (wide && cf !== 650) { cf = 650; ch = true; } if (!ch) break; isp = kSplit(I, cb, cf); }
    const ni = isp.n, w = I / ni, st = s.islandStyle || 'bar'; let kk = 0;
    island = { x0: (A - I) / 2, len: I, z0: 1.7, style: st, mods: Array.from({ length: ni }, (_, i) => ({ u0: i * w, u1: (i + 1) * w, type: ratio && Math.floor((++kk) * ratio) > Math.floor((kk - 1) * ratio) ? 'drawers' : 'door' })) }; }
  if (island) kWidths(island.mods, isp, 0, true, kor);
  if (hob === 'island') { hob = mid(island.mods); hob.type = T.oven && !inTower ? 'oven' : ratio === 1 ? 'drawers' : 'hob'; island.hob = hob; }
  // проход до острова 1,1 м: дверцы острова и кухни, открытые разом, встретились бы — в анимации дверцы острова не открываем, ящики открываются
  if (island) for (const m of island.mods) if (m.type === 'door' || (kor && m.type === 'hob')) m.still = true;
  // колонны с техникой рядом с кухней: холодильник, духовка с микроволновкой, посудомоечная машина на удобной высоте
  let tower = null;
  if (inTower) {
    const cols = [T.oven && { kind: 'cook', oven: true }, T.micro && { kind: 'cook', micro: true }, T.dw && { kind: 'dw' }, { kind: 'fridge' }].filter(Boolean);   // последняя колонна — всегда холодильник   // от кухни наружу; духовка и микроволновка в разных колоннах
    { const w = cols.length * 0.6, sideB = (s.towerSide || 'b') === 'b';
      // справа: за правым концом основной линии (в П-образной — за правой боковой); слева: за левым концом (в угловой и П-образной — за левой боковой)
      const gp = 0.04 + (Number(s.towerGap) || 0) / 100, run = sideB ? (isU ? 'right' : 'main') : (leg ? 'left' : 'main'), u0 = run === 'main' ? (sideB ? A + gp : -w - gp) : run === 'left' ? -w - gp : B + gp;   // зазор 40 мм: колонны стоят отдельно
      if (!sideB) cols.reverse();   // холодильник дальше всего от рабочей зоны
      tower = { run, u0, u1: u0 + w, cols }; }
  }
  return { A, B, I, L, leg, isU, isI, runs, island, sink, hob, dropped, tower };
}
const DEFAULTS = {
  kitchen: { layout: 'corner', finishUp: 'paint', lino: '4132', linoUp: '4175', linoTop: '4175', techPlace: 'run', towerSide: 'b', towerGap: 0, inside: 'birch', boxes: 'oak', lenA: 300, lenB: 220, island: 180, ply: 'fk', uppers: 'std', finish: 'paint', color: 'sage', drawers: 'half', counter: 'ply', hardware: 'blum', tone: 'one', colorUp: 'white', handles: 'grip', splash: 'none', plinth: 'dark', sink: 'left', islandStyle: 'bar',
    extras: { light: true, pantry: false, shelves: true, connect: false }, tech: { oven: false, dw: false, hood: false, fridge: false, micro: false } },
};
root.KPLAN={kitchenPlan,DEFAULTS,KD,KC,KT,UD,UC};

})(typeof window !== 'undefined' ? window : globalThis);
