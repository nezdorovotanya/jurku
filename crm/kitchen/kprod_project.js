/* Проект конструктора ↔ раскладка для производственной модели. Единицы проекта — мм, раскладки — метры (как в конфигураторе). */
(function (root) {
'use strict';
const C = root.KPROD_CORE, K = C.K;
const KDEF = JSON.parse(JSON.stringify(K));
const TALL = ['fridge', 'pantry'];

// правила проекта поверх значений по умолчанию
function applyRules(rules) {
  for (const k of Object.keys(KDEF)) K[k] = KDEF[k];
  for (const [k, v] of Object.entries(rules || {})) if (k in KDEF && Number.isFinite(+v)) K[k] = +v;
  K.SKL = K.NL - 10;
  return K;
}
function planConsts() {
  const KD = (K.D + 20) / 1000, UD = (K.UD + 20) / 1000;
  return { KD, KC: KD + K.cornerFill / 1000, KT: K.topD / 1000, UD, UC: UD + K.cornerFillUp / 1000 };
}
// параметры кухни для производственной модели (как state.kitchen конфигуратора)
function settingsOf(pr) {
  return { handles: pr.handles, finish: pr.finish, color: pr.color, lino: pr.lino, tone: pr.tone, finishUp: pr.finishUp, colorUp: pr.colorUp, linoUp: pr.linoUp,
    uppers: pr.uppers, counter: pr.counter, linoTop: pr.linoTop, splash: pr.splash, plinth: pr.plinth, boxes: pr.boxes, ply: pr.ply, drawers: 'half',
    noUp: pr.noUp || [], extras: { light: !!pr.light, shelves: !!pr.shelves }, tech: {} };
}
// раскладка линий: где начинается каждая линия и в какую сторону идут модули
function runFrames(pr, pc) {
  const A = pr.A / 1000, B = pr.B / 1000, Cc = (pr.C || pr.B) / 1000, leg = pr.layout === 'corner' || pr.layout === 'u', isU = pr.layout === 'u';
  const f = { main: { start: leg ? pc.KC : 0, dir: 1, limit: isU ? A - pc.KC : A, upStart: leg ? pc.UC : 0, upLimit: isU ? A - pc.UC : A } };
  if (leg) f.left = { start: B - pc.KC, dir: -1, limit: 0, upStart: B - pc.UC, upLimit: 0 };
  if (isU) f.right = { start: pc.KC, dir: 1, limit: Cc, upStart: pc.UC, upLimit: Cc };
  return { A, B, C: Cc, leg, isU, f };
}
// раскладывает список модулей подряд от начала линии
function place(list, start, dir) {
  let u = start; const out = [];
  for (const m of list) { const w = m.w / 1000, u0 = dir > 0 ? u : u - w, u1 = u0 + w; out.push(Object.assign({}, m, { u0, u1 })); u = dir > 0 ? u1 : u0; }
  return out;
}
function projectToPlan(pr) {
  applyRules(pr.rules);
  const pc = planConsts(), F = runFrames(pr, pc), P = { A: F.A, B: F.B, leg: F.leg, isU: F.isU, runs: {}, island: null, tower: null, sink: null, hob: null, dropped: [], warn: [] };
  for (const [id, fr] of Object.entries(F.f)) {
    const run = (pr.runs && pr.runs[id]) || { low: [], up: [] };
    const low = place(run.low || [], fr.start, fr.dir), mods = [], talls = [];
    for (const m of low) {
      if (TALL.includes(m.t)) talls.push({ u0: m.u0, kind: m.t });
      else mods.push({ u0: m.u0, u1: m.u1, type: m.t, hingeAt: m.h === 'L' || m.h === 'R' ? m.h : undefined });
      if ((fr.dir > 0 ? m.u1 > fr.limit + 1e-6 : m.u0 < fr.limit - 1e-6) && !P.warn.some(w => w.startsWith(id + ':'))) P.warn.push(`${id}: модули не помещаются на стене — уберите или сузьте`);
    }
    mods.sort((a, b) => a.u0 - b.u0); talls.sort((a, b) => a.u0 - b.u0);
    const ups = place(pr.uppers === 'none' ? [] : (run.up || []).filter(m => m), fr.upStart, fr.dir).filter(m => m.t !== 'gap').map(m => ({ u0: m.u0, u1: m.u1, type: m.t === 'hood' ? 'hood' : 'door', hingeAt: m.h === 'L' || m.h === 'R' ? m.h : undefined })).sort((a, b) => a.u0 - b.u0);
    const all = low.map(m => [m.u0, m.u1]), ext = all.length ? [Math.min(...all.map(x => x[0])), Math.max(...all.map(x => x[1]))] : [fr.start, fr.start];
    const lo = mods.length ? [mods[0].u0, mods[mods.length - 1].u1] : ext;
    let c;   // крайние точки корпусов: у угла — до стены соседней линии
    if (id === 'main') c = [F.leg ? 0 : ext[0], F.isU ? F.A : ext[1]];
    else if (id === 'left') c = [ext[0], F.B - pc.KD];
    else c = [pc.KD, ext[1]];
    const r = { id, c, lo, mods, up: ups, talls, free: id === 'left' ? 'a' : 'b' };
    // столешница — над нижними модулями, не над пеналами
    const tl0 = talls.filter(t => t.u0 < lo[0]), tl1 = talls.filter(t => t.u0 >= lo[1] - 1e-6);
    r.top = [tl0.length ? lo[0] : null, tl1.length ? lo[1] : null];
    P.runs[id] = r;
    for (const m of mods) { if (m.type === 'sink' && !P.sink) P.sink = m; if (m.type === 'hob' && !P.hob) P.hob = m; }
  }
  if (pr.island && pr.island.on && (pr.island.low || []).length) {
    const mods = place(pr.island.low, 0, 1).map(m => ({ u0: m.u0, u1: m.u1, type: m.t, hingeAt: m.h === 'L' || m.h === 'R' ? m.h : undefined }));
    const len = mods[mods.length - 1].u1;
    P.island = { len, x0: (F.A - len) / 2, z0: (pr.island.z0 || 1700) / 1000, style: pr.island.style || 'bar', mods, hob: mods.find(m => m.type === 'hob') || null };
    if (!P.sink) P.sink = mods.find(m => m.type === 'sink') || null;
  }
  return { s: settingsOf(pr), P, plan: pc };
}
function build(pr) { const { s, P, plan } = projectToPlan(pr); const M = root.KPROD_BUILD.buildKitchen(s, P, plan); M.warn.unshift(...P.warn); return M; }

// ссылка «Ссылка на проект» с сайта: https://jurkujurku.com/#p=… → проект конструктора
function decodeLink(text) {
  const m = String(text).match(/#p=([A-Za-z0-9_-]+)/); if (!m) throw new Error('В ссылке нет проекта (#p=…)');
  const js = new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0)));
  const o = JSON.parse(js); const s = o.t === 'kitchen' ? o.s : o.k; if (!s) throw new Error('В ссылке нет кухни');
  return s;
}
function fromSite(s0) {
  const D = root.KPLAN.DEFAULTS.kitchen, s = Object.assign(JSON.parse(JSON.stringify(D)), s0);
  s.tech = Object.assign({}, D.tech, s0.tech || {}); s.extras = Object.assign({}, D.extras, s0.extras || {});
  applyRules({});
  const P = root.KPLAN.kitchenPlan(s), pc = planConsts();
  const layout = P.isU ? 'u' : P.leg ? 'corner' : 'straight';
  const pr = blank();
  Object.assign(pr, { name: 'С сайта ' + new Date().toLocaleDateString('ru-RU'), layout, A: Math.round(P.A * 1000), B: Math.round(P.B * 1000), C: Math.round(P.B * 1000),
    uppers: s.uppers, handles: s.handles || 'grip', finish: s.finish, color: s.color, lino: s.lino, tone: s.tone, finishUp: s.finishUp, colorUp: s.colorUp, linoUp: s.linoUp,
    counter: s.counter, linoTop: s.linoTop, splash: s.splash || 'none', plinth: s.plinth || 'dark', boxes: s.boxes || 'oak', ply: s.ply || 'fk', noUp: s.noUp || [], light: !!(s.extras && s.extras.light), shelves: !!(s.extras && s.extras.shelves) });
  const mmw = (a, b) => Math.round((b - a) * 1000);
  for (const [id, r] of Object.entries(P.runs)) {
    const items = r.mods.map(m => ({ u0: m.u0, x: { t: m.type, w: mmw(m.u0, m.u1), h: m.hingeAt || 'auto' } })).concat(r.talls.map(t => ({ u0: t.u0, x: { t: t.kind, w: 600, h: 'auto' } })));
    items.sort((a, b) => a.u0 - b.u0); if (id === 'left') items.reverse();
    const ups = (r.up || []).filter(m => m.type !== 'open').map(m => ({ u0: m.u0, x: { t: m.type === 'hood' ? 'hood' : 'door', w: mmw(m.u0, m.u1), h: m.hingeAt || 'auto' } })).sort((a, b) => a.u0 - b.u0);
    if (id === 'left') ups.reverse();
    pr.runs[id] = { low: items.map(i => i.x), up: ups.map(i => i.x) };
  }
  if (P.island) pr.island = { on: true, style: P.island.style, z0: Math.round(P.island.z0 * 1000), low: P.island.mods.map(m => ({ t: m.type, w: mmw(m.u0, m.u1), h: m.hingeAt || 'auto' })) };
  const notes = [];
  if (P.tower) notes.push('Колонны с техникой из ссылки не перенесены — добавьте пеналы вручную');
  if (P.dropped && P.dropped.length) notes.push('На сайте не поместилось: ' + P.dropped.join(', '));
  return { pr, notes };
}
function blank() {
  return { v: 1, name: 'Новая кухня', layout: 'straight', A: 3000, B: 2200, C: 2200, uppers: 'std', handles: 'grip', finish: 'paint', color: 'white', lino: '4132', tone: 'one', finishUp: 'paint', colorUp: 'white', linoUp: '4175',
    counter: 'ply', linoTop: '4175', splash: 'none', plinth: 'dark', boxes: 'oak', ply: 'fk', noUp: [], light: false, shelves: false,
    runs: { main: { low: [{ t: 'door', w: 600, h: 'auto' }, { t: 'sink', w: 600, h: 'auto' }, { t: 'drawers', w: 600 }, { t: 'hob', w: 600 }, { t: 'drawers', w: 600 }], up: [{ t: 'door', w: 600, h: 'auto' }, { t: 'door', w: 600, h: 'auto' }, { t: 'door', w: 600, h: 'auto' }, { t: 'hood', w: 600, h: 'auto' }, { t: 'door', w: 600, h: 'auto' }] } },
    island: { on: false, style: 'bar', z0: 1700, low: [] }, rules: {}, grain: 'v', room: { on: false, W: 3600, D: 3200, H: 2700, x: 0, open: [] } };
}
root.KPROJ = { applyRules, planConsts, projectToPlan, build, decodeLink, fromSite, blank, KDEF, TALL };
})(typeof window !== 'undefined' ? window : globalThis);
