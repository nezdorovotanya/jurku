// Проверки модели (перегородки сверлятся с двух сторон — для них отдельный DXF «сторона Б»): столкновения деталей, фурнитура, отверстия
(function (root) {
const { worldBox } = root.KPROD_BUILD, C = root.KPROD_CORE, { K, AX } = C;
const ov = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]), Math.min(a[3], b[3]), Math.min(a[4], b[4]), Math.min(a[5], b[5])];
const dims = o => [o[3] - o[0], o[4] - o[1], o[5] - o[2]];
const inside = (a, b, e = 0.06) => a[0] >= b[0] - e && a[1] >= b[1] - e && a[2] >= b[2] - e && a[3] <= b[3] + e && a[4] <= b[4] + e && a[5] <= b[5] + e;
function holeBox(op) { const r = op.d / 2, b = [op.p[0] - r, op.p[1] - r, op.p[2] - r, op.p[0] + r, op.p[1] + r, op.p[2] + r]; const i = op.dir.findIndex(v => v); const e = op.p[i] + op.dir[i] * op.depth; b[i] = Math.min(op.p[i], e); b[i + 3] = Math.max(op.p[i], e); return b; }
// остаток бокса после вычитания набора боксов (пазы и четверти обеих деталей)
function sub(b, q) { const o = ov(b, q); if (dims(o).some(v => v <= 0.05)) return [b]; const out = []; let r = b.slice();
  for (let k = 0; k < 3; k++) { if (r[k] < o[k] - 0.05) { const p = r.slice(); p[k + 3] = o[k]; out.push(p); r[k] = o[k]; } if (r[k + 3] > o[k + 3] + 0.05) { const p = r.slice(); p[k] = o[k + 3]; out.push(p); r[k + 3] = o[k + 3]; } }
  return out; }
function left(b, qs) { let L = [b]; for (const q of qs) { L = L.flatMap(x => sub(x, q)); if (!L.length) return null; } L = L.filter(x => dims(x).every(v => v > 0.05)); return L.length ? L : null; }
function check(M) {
  const E = [], Wn = [], all = [];
  for (const c of M.cabs) for (const p of c.parts) all.push({ c, p, w: worldBox(M, c, p.box), cuts: p.ops.filter(o => o.k !== 'hole').map(o => worldBox(M, c, o.box)) });
  // 1. столкновения деталей
  all.sort((a, b) => a.w[0] - b.w[0]);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (b.w[0] >= a.w[3] - 0.05) break;
    const o = ov(a.w, b.w), d = dims(o); if (d.some(v => v <= 0.05)) continue;
    if (!left(o, a.cuts.concat(b.cuts))) continue;
    E.push(`Пересечение: ${a.c.id} «${a.p.name}» и ${b.c.id} «${b.p.name}» на ${d.map(v => v.toFixed(1)).join('×')} мм`);
  }
  // 2. фурнитура и техника (габариты) против деталей
  for (const c of M.cabs) for (const e of c.env) {
    if (e.ref) continue;
    const ew = worldBox(M, c, e.box);
    for (const a of all) { if (e.run && a.c === c && /направляющ|ящик/i.test(a.p.name)) continue;
      if (e.run && a.c === c && (a.p.role === 'side' || a.p.role === 'spacer' || a.p.role === 'partition' || a.p.role === 'bottom')) continue;
      if (/^петля/.test(e.name) && a.c === c && (a.p.role === 'side' || a.p.role === 'partition' || a.p.role === 'front')) continue;
      const o = ov(ew, a.w), d = dims(o); if (d.every(v => v > 0.5)) E.push(`${c.id}: «${e.name}» задевает «${a.p.name}» (${a.c.id}) на ${d.map(v => v.toFixed(1)).join('×')}`); }
  }
  // 3. ящики: при выдвижении проходят мимо петель, царг, проставок
  for (const c of M.cabs) for (const dr of c.drawers) {
    const own = new Set(Object.values(dr.parts).map(p => p.uid)); if (dr.plank) own.add(dr.plank.uid);
    const sweep = [dr.x0, dr.y0, dr.z0, dr.x1, dr.y1, dr.zf + dr.NL + 20];
    for (const p of c.parts) { if (own.has(p.uid) || p.role === 'front' || p.role === 'korushka' || /^Внутр|^Ящик/.test(p.name)) continue;
      const o = ov(sweep, p.box), d = dims(o); if (d.every(v => v > 0.05)) E.push(`${c.id}: «${dr.name}» при выдвижении задевает «${p.name}» ${d.map(v => v.toFixed(1)).join('×')}`); }
    for (const e of c.env) { if (e.run || e.appl) continue; const o = ov(sweep, e.box), d = dims(o); if (d.every(v => v > 0.05)) E.push(`${c.id}: «${dr.name}» при выдвижении задевает «${e.name}»`); }
    // зазор над коробом до того, что выше
    const above = c.drawers.filter(o => o !== dr && o.x0 < dr.x1 && o.x1 > dr.x0 && o.base >= dr.y1 - 0.01).map(o => o.base);
    const lim = Math.min(...above, c.parts.filter(p => (p.role === 'rail' || p.role === 'top') && p.box[1] > dr.y1).map(p => p.box[1]).concat([c.H]).reduce((a, b) => Math.min(a, b), 1e9));
    if (lim - dr.y1 < K.topClr - 0.01) E.push(`${c.id}: над «${dr.name}» ${(lim - dr.y1).toFixed(1)} мм, нужно не меньше 7`);
    // глубина: задняя стенка короба не дальше задней стенки корпуса
    const back = c.parts.find(p => p.role === 'back'); if (back && dr.zf - dr.NL - 3 < back.box[5] - 0.01) E.push(`${c.id}: «${dr.name}» не хватает глубины для NL ${dr.NL}`);
    if (dr.LW - K.skw !== dr.skw) E.push(`${c.id}: «${dr.name}» SKW ≠ LW − 42`);
  }
  // 4. отверстия: внутри детали, глубина, не задевают пазы и другие отверстия
  for (const a of all) {
    const p = a.p, T = C.thick(p), ti = AX[p.tax];
    const hs = p.ops.filter(o => o.k === 'hole'), pk = p.ops.filter(o => o.k !== 'hole');
    for (const h of hs) {
      const hb = holeBox(h);
      if (!inside(hb, p.box, 0.06)) E.push(`${a.c.id} «${p.name}»: ${h.label} выходит за деталь (${hb.map(v => v.toFixed(1))} / ${p.box})`);
      const along = h.dir[ti] !== 0;
      if (along && h.depth > T + 0.01) E.push(`${a.c.id} «${p.name}»: ${h.label} глубже детали`);
      if (along && h.depth < T - 0.01 && T - h.depth < 2) E.push(`${a.c.id} «${p.name}»: ${h.label} — остаётся ${(T - h.depth).toFixed(1)} мм`);
      for (const q of pk) { const o = ov(hb, q.box), d = dims(o); if (d.every(v => v > 0.3)) E.push(`${a.c.id} «${p.name}»: ${h.label} попадает в «${q.label}»`); }
      // край отверстия до кромки детали (для отверстий в пласть)
      if (along) { const dist = []; for (let k = 0; k < 3; k++) if (k !== ti) dist.push(h.p[k] - h.d / 2 - p.box[k], p.box[k + 3] - h.p[k] - h.d / 2); const m = Math.min(...dist); if (m < 2) E.push(`${a.c.id} «${p.name}»: ${h.label} — до кромки ${m.toFixed(1)} мм`); }
      else { // в торец: ось в середине толщины, стенки ≥ 2 мм
        const r = h.d / 2, w1 = h.p[ti] - r - p.box[ti], w2 = p.box[ti + 3] - h.p[ti] - r; if (Math.min(w1, w2) < 2) E.push(`${a.c.id} «${p.name}»: ${h.label} — стенка ${Math.min(w1, w2).toFixed(1)} мм`); }
    }
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const A = hs[i], B = hs[j]; if (A.dir.join() !== B.dir.join()) { const o = ov(holeBox(A), holeBox(B)), d = dims(o); if (d.every(v => v > 0.3)) E.push(`${a.c.id} «${p.name}»: пересекаются «${A.label}» и «${B.label}»`); continue; }
      const dd = Math.hypot(...[0, 1, 2].map(k => A.dir[k] ? 0 : A.p[k] - B.p[k])) - A.d / 2 - B.d / 2;
      if (dd < 2) E.push(`${a.c.id} «${p.name}»: «${A.label}» и «${B.label}» ближе 2 мм (${dd.toFixed(1)})`);
    }
  }
  // 6. отверстие-ручка: за ним 20 мм свободно для пальцев
  for (const a of all) if (a.p.role === 'front') for (const h of a.p.ops.filter(o => o.k === 'hole' && o.d === K.gripD && a.p.front.kind !== 'panel')) {
    const zb = a.p.box[2], fb = worldBox(M, a.c, [h.p[0] - 22, h.p[1] - 22, zb - 20, h.p[0] + 22, h.p[1] + 22, zb]);
    for (const b of all) { if (b === a) continue; const o = ov(fb, b.w), d = dims(o); if (d.every(v => v > 0.3)) E.push(`${a.c.id} «${a.p.name}»: за отверстием-ручкой «${b.p.name}» — пальцам нет места`); }
  }
  // 7. размер листа: ФК 1525 × 1525; больше — лист 2500 × 1250
  for (const a of all) { const sz = C.size(a.p).filter((v, i) => i !== AX[a.p.tax]).sort((p, q) => q - p); if (a.p.shop !== 'cnc') continue;
    const lim = a.p.mat === 'top15' ? [2440, 1220] : [1525, 1525]; if (sz[0] > lim[0] || sz[1] > lim[1]) { if (sz[0] > 3050 || sz[1] > 1525) E.push(`${a.c.id} «${a.p.name}» ${sz.join('×')} больше листа 3050 × 1525`); else Wn.push(`${a.c.id} «${a.p.name}» ${sz.join('×')}`); } }
  // 8. все операции — со стороны обработки (кроме сквозных и торцевых)
  for (const a of all) if (a.p.shop !== 'join' && a.p.role !== 'partition') for (const op of C.flatOps(a.p).ops) if (op.face === 'B') E.push(`${a.c.id} «${a.p.name}»: «${op.label}» с обратной стороны — чертёж был бы зеркальным`);
  // 5. фасады не перекрывают друг друга, зазор между соседними ≥ 3 мм
  const fr = all.filter(a => a.p.role === 'front');
  for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) { const o = ov(fr[i].w, fr[j].w), d = dims(o); if (d.every(v => v > 0.05)) E.push(`Фасады перекрываются: ${fr[i].c.id} «${fr[i].p.name}» и ${fr[j].c.id} «${fr[j].p.name}»`); }
  return { E, Wn };
}
root.KPROD_CHECK = { check };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = { check: globalThis.KPROD_CHECK && globalThis.KPROD_CHECK.check };
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) { const { make } = require('./run.js'); const M = make(); const r = check(M); console.log(r.E.length + ' ошибок'); console.log([...new Set(r.E)].slice(0, 60).join('\n')); }
