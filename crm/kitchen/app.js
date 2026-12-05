/* Юрку · конструктор кухни: интерфейс */
const J = window.KPROJ, X = window.KPROD_EXPORT, CHK = window.KPROD_CHECK.check, COL = window.KCOL, K = window.KPROD_CORE.K;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
const clone = o => JSON.parse(JSON.stringify(o));

const LOW = [['door', 'Дверцы'], ['drawers', 'Ящики'], ['sink', 'Мойка'], ['hob', 'Варочная'], ['oven', 'Духовка'], ['dw', 'Посудомойка'], ['fridge', 'Холодильник'], ['pantry', 'Пенал']];
const UP = [['door', 'Дверцы'], ['hood', 'Над вытяжкой'], ['gap', 'Пусто (окно)']];
const NAME = Object.fromEntries([...LOW, ...UP.slice(1)]);
const RUNS = { main: 'Основная стена', left: 'Левая стена', right: 'Правая стена', island: 'Остров' };
const FIX = { fridge: 600, pantry: 600, dw: 600, oven: 600 };

// ===== режим CRM (jurkujurku.com/crm/kitchen/): вход и проекты — через CRM =====
const CRM = window.KC_MODE === 'crm' ? { api: (window.CRM_API || 'https://api.jurkujurku.com') + '/crm', t: (() => { try { return localStorage.getItem('jurku-crm-token'); } catch (e) { return null; } })(), me: null, kid: null, deal: null, dealInfo: null } : null;
async function crmCall(a, d = {}) {
  let r; try { r = await fetch(CRM.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a, t: CRM.t }, d)) }); } catch (e) { throw new Error('Нет связи с сервером'); }
  const j = await r.json().catch(() => ({ ok: false, error: 'Сервер не ответил' }));
  if (!j.ok) throw new Error(j.error === 'AUTH' ? 'Войдите в CRM заново' : j.error || 'Ошибка'); return j;
}
// скачивание: в приложении Claude — его способом, на сайте — обычной ссылкой
async function saveFile(filename, blob) {
  if (st.dl) return st.dl.save({ filename, data: blob });
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}

// ===== состояние =====
let pr = J.blank(), M = null, chk = { E: [], Wn: [] }, sel = null, curRun = 'main', hist = [], pid = null, view = 'build';
const st = { db: null, uid: null, dl: null, desk: null };

function commit(fn, keepSel) {
  hist.push(JSON.stringify(pr)); if (hist.length > 80) hist.shift();
  fn(); if (!keepSel && sel && !modAt(sel)) sel = null;
  rebuild(); save();
}
$('bUndo').onclick = undo;
function undo() { if (!hist.length) return; pr = JSON.parse(hist.pop()); if (sel && !modAt(sel)) sel = null; rebuild(); save(); }
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); } });

const runList = (run, list) => run === 'island' ? (list === 'low' ? pr.island.low : []) : ((pr.runs[run] = pr.runs[run] || { low: [], up: [] })[list] = pr.runs[run][list] || []);
const modAt = s => s && runList(s.run, s.list)[s.i];
const activeRuns = () => ['main', ...(pr.layout !== 'straight' ? ['left'] : []), ...(pr.layout === 'u' ? ['right'] : []), ...(pr.island.on ? ['island'] : [])];

// ===== сборка модели и проверка =====
let chkTimer = 0;
const roomOf = () => (pr.room = Object.assign({ on: false, W: 3600, D: 3200, H: 2700, x: 0, open: [] }, pr.room || {}));
function rebuild() {
  roomOf();
  try { M = J.build(pr); } catch (e) { console.error(e); M = null; }
  renderAll();
  clearTimeout(chkTimer); chkTimer = setTimeout(() => { try { chk = M ? CHK(M) : { E: ['Модель не собралась'], Wn: [] }; } catch (e) { chk = { E: ['Проверка упала: ' + e.message], Wn: [] }; } status(); if (view === 'parts') renderParts(); }, 250);
}
function renderAll() { status(); renderRoom(); renderPlan(); renderElev(); renderEditor(); if (view === 'parts') renderParts(); if (view === 'rules') renderRules(); if (view === 'three') three(); $('pname').value = pr.name; }
function status() {
  const w = M ? M.warn : [], e = chk.E.length;
  const cabs = M ? M.cabs.filter(c => ['base', 'wall', 'tall'].includes(c.kind)).length : 0, parts = M ? M.cabs.reduce((a, c) => a + c.parts.length, 0) : 0;
  let cutM = ''; try { if (M) cutM = ` · рез фанеры ${String(X.cutStats(X.catalog(M, names())).total.cut).replace('.', ',')} м`; } catch (e) {}
  $('status').innerHTML = `<span>${cabs} корпусов · ${parts} деталей${cutM}</span><span>Проверка: ${e ? `<b class="bad">${e} ошибок</b>` : '<b class="ok">ошибок нет</b>'}</span>` + (w.length ? `<span>${esc(w[0])}${w.length > 1 ? ` (+${w.length - 1})` : ''}</span>` : '') + `<span id="saved" style="margin-left:auto">${esc(saveNote)}</span>`;
}

// ===== комната и стиль =====
const seg = (key, opts, val) => `<div class="seg" data-k="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${val === v}">${t}</button>`).join('')}</div>`;
const num = (key, val, lab, min = 300, max = 8000) => `<div class="fld"><label for="f-${key}">${lab}</label><input id="f-${key}" type="number" inputmode="numeric" min="${min}" max="${max}" step="10" data-n="${key}" value="${val}"></div>`;
const sel_ = (key, opts, val, lab) => `<div class="fld"><label for="f-${key}">${lab}</label><select id="f-${key}" data-s="${key}">${opts.map(([v, t]) => `<option value="${v}"${val === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
const swatches = (key, list, val) => `<div class="sw" data-sw="${key}">${list.map(o => `<button type="button" title="${esc(o[1])}" aria-label="${esc(o[1])}" data-v="${o[0]}" aria-pressed="${val === o[0]}" style="background:${o[2]}"></button>`).join('')}</div>`;
function roomPanel() {
  const R = roomOf();
  let h = `<h3>Помещение</h3><div class="fld"><label for="f-roomOn">Комната</label><select id="f-roomOn" data-s="room.on"><option value="0"${R.on ? '' : ' selected'}>Не задана</option><option value="1"${R.on ? ' selected' : ''}>Задана</option></select></div>`;
  if (!R.on) return h + '<p class="hint">Задайте размеры комнаты, окна и двери — и поставьте в неё кухню.</p>';
  h += num('room.W', R.W, 'Ширина (стена с кухней), мм', 1000, 15000) + num('room.D', R.D, 'Глубина, мм', 1000, 15000) + num('room.H', R.H, 'Потолок, мм', 2000, 4500)
    + num('room.x', R.x, 'Кухня от левой стены, мм', 0, 15000)
    + `<div class="wpre" id="roomBtns"><button type="button" data-room="left">К левой стене</button><button type="button" data-room="center">По центру</button><button type="button" data-room="right">К правой стене</button><button type="button" data-room="fit">Кухня во всю стену</button></div>`;
  const WALLS = [['back', 'Задняя (с кухней)'], ['left', 'Левая'], ['right', 'Правая'], ['front', 'Передняя']];
  h += `<h3>Окна и двери</h3>` + (R.open.length ? '' : '<p class="hint">Пока нет.</p>') + R.open.map((o, i) => `<div style="border:1px solid var(--line);border-radius:9px;padding:6px 8px;margin:6px 0">
      <div class="fld"><label>${o.type === 'door' ? 'Дверь' : 'Окно'} ${i + 1}</label><select data-o="${i}.wall" aria-label="Стена">${WALLS.map(([v, t]) => `<option value="${v}"${o.wall === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="fld"><label>${['back', 'front'].includes(o.wall) ? 'От левой стены' : 'От задней стены'}</label><input type="number" step="10" data-o="${i}.x" value="${o.x}"></div>
      <div class="fld"><label>Ширина × высота</label><div style="display:flex;gap:4px"><input type="number" step="10" data-o="${i}.w" value="${o.w}" aria-label="Ширина"><input type="number" step="10" data-o="${i}.h" value="${o.h}" aria-label="Высота"></div></div>
      ${o.type === 'door' ? '' : `<div class="fld"><label>Подоконник от пола</label><input type="number" step="10" data-o="${i}.y" value="${o.y}"></div>`}
      <button class="btn" type="button" data-odel="${i}" style="min-height:30px;padding:3px 9px;color:var(--bad)">Удалить</button></div>`).join('')
    + `<div class="row" style="display:flex;gap:6px"><button class="btn" type="button" data-oadd="window" style="flex:1">+ Окно</button><button class="btn" type="button" data-oadd="door" style="flex:1">+ Дверь</button></div>`;
  const warn = roomWarn(); if (warn.length) h += warn.map(w => `<p class="warnline">${esc(w)}</p>`).join('');
  return h;
}
function roomWarn() {
  const R = roomOf(), w = []; if (!R.on) return w;
  const kx1 = R.x + pr.A; if (kx1 > R.W + 1) w.push(`Кухня (${pr.A} мм) не помещается: от левой стены ${R.x} + ${pr.A} > ${R.W}`);
  if (pr.layout !== 'straight' && R.x > 1) w.push('Левая линия кухни не у стены — её корпуса будут стоять в комнате');
  if (pr.layout === 'u' && Math.abs(kx1 - R.W) > 1) w.push('Правая линия кухни не у стены');
  if (pr.layout !== 'straight' && pr.B > R.D) w.push(`Левая линия длиннее глубины комнаты (${pr.B} > ${R.D})`);
  if (pr.island.on && pr.island.z0 + 1000 > R.D) w.push('Остров не помещается в глубину комнаты');
  const top = pr.uppers === 'ceiling' ? K.uTopCeil : K.uTop; if (pr.uppers !== 'none' && top > R.H) w.push(`Верх шкафов ${top} выше потолка ${R.H}`);
  for (const o of R.open) if (o.wall === 'back' && o.type === 'window' && o.y < K.plinth + K.H + 60 && o.x < R.x + pr.A && o.x + o.w > R.x) w.push(`Окно на стене с кухней: подоконник ${o.y} ниже столешницы`);
  return w;
}
function renderRoom() {
  const finishColor = (f, cKey, lKey) => f === 'lino' ? swatches(lKey, COL.LINO, pr[lKey]) : f === 'paint' ? swatches(cKey, COL.PAINTS, pr[cKey]) : '<p class="hint">Цвет — натуральная берёза</p>';
  $('room').innerHTML = `<h3>Комната</h3>${seg('layout', [['straight', 'Прямая'], ['corner', 'Угловая'], ['u', 'П-образная']], pr.layout)}
    ${num('A', pr.A, 'Основная стена, мм')}${pr.layout !== 'straight' ? num('B', pr.B, 'Левая стена, мм') : ''}${pr.layout === 'u' ? num('C', pr.C, 'Правая стена, мм') : ''}
    <div class="fld"><label for="f-isl">Остров</label><select id="f-isl" data-s="island.on"><option value="0"${pr.island.on ? '' : ' selected'}>Нет</option><option value="1"${pr.island.on ? ' selected' : ''}>Есть</option></select></div>
    ${pr.island.on ? sel_('island.style', [['bar', 'Барная стойка'], ['std', 'Шкафы с двух сторон'], ['fall', 'Водопад']], pr.island.style, 'Тип острова') + num('island.z0', pr.island.z0, 'От стены, мм', 900, 6000) : ''}
    ${roomPanel()}
    <h3>Верхние шкафы</h3>${seg('uppers', [['std', 'До 2170'], ['ceiling', 'До потолка'], ['none', 'Нет']], pr.uppers)}
    <h3>Ручки</h3>${seg('handles', [['grip', 'Отверстие'], ['korushka', '«Корюшка»'], ['gap', 'Щель']], pr.handles)}
    <h3>Фасады</h3>${sel_('finish', [['paint', 'Эмаль'], ['lino', 'Линолеум'], ['oil', 'Масло-воск'], ['hpl', 'HPL']], pr.finish, 'Покрытие')}${finishColor(pr.finish, 'color', 'lino')}
    <div class="fld"><label>Волокна</label>${seg('grain', [['v', '↕ Вертик.'], ['h', '↔ Гориз.']], pr.grain || 'v')}</div>
        ${sel_('tone', [['one', 'Как нижние'], ['two', 'Другие']], pr.tone, 'Верхние')}
    ${pr.tone === 'two' ? sel_('finishUp', [['paint', 'Эмаль'], ['lino', 'Линолеум'], ['oil', 'Масло-воск']], pr.finishUp, 'Покрытие верха') + finishColor(pr.finishUp, 'colorUp', 'linoUp') : ''}
    <h3>Столешница и цоколь</h3>${sel_('counter', [['ply', 'Фанера под лаком'], ['lino', 'Фанера + линолеум'], ['hpl', 'HPL 12 мм'], ['stone', 'Кварц 12 мм'], ['steel', 'Нержавейка']], pr.counter, 'Столешница')}
    ${pr.counter === 'lino' ? swatches('linoTop', COL.LINO, pr.linoTop) : ''}
    ${sel_('plinth', [['dark', 'Тёмный'], ['ply', 'Фанера'], ['front', 'Как фасады']], pr.plinth, 'Цоколь')}
    ${sel_('splash', [['none', 'Нет'], ['ply', 'Фанера'], ['hpl', 'HPL'], ['stone', 'Кварц'], ['steel', 'Сталь']], pr.splash, 'Фартук')}
    ${sel_('boxes', [['oak', 'Дуб'], ['smoked', 'Дуб копчёный']], pr.boxes, 'Ящики')}`;
}
$('room').addEventListener('click', e => {
  const b = e.target.closest('button[data-v]'); if (!b) return;
  const sg = b.closest('[data-k]'), sw = b.closest('[data-sw]');
  if (sg) commit(() => { pr[sg.dataset.k] = b.dataset.v; });
  if (sw) commit(() => { pr[sw.dataset.sw] = b.dataset.v; });
});
$('room').addEventListener('click', e => {
  const rb = e.target.closest('[data-room]'), oa = e.target.closest('[data-oadd]'), od = e.target.closest('[data-odel]');
  if (rb) commit(() => { const R = roomOf(), k = rb.dataset.room; if (k === 'left') R.x = 0; if (k === 'right') R.x = Math.max(0, R.W - pr.A); if (k === 'center') R.x = Math.max(0, Math.round((R.W - pr.A) / 2)); if (k === 'fit') { R.x = 0; pr.A = R.W; if (pr.layout !== 'straight') { pr.B = Math.min(pr.B, R.D); pr.C = Math.min(pr.C || pr.B, R.D); } } });
  if (oa) commit(() => { const R = roomOf(); R.open.push(oa.dataset.oadd === 'door' ? { type: 'door', wall: 'front', x: 300, w: 900, h: 2100, y: 0 } : { type: 'window', wall: 'left', x: 800, w: 1200, h: 1400, y: 900 }); });
  if (od) commit(() => { roomOf().open.splice(+od.dataset.odel, 1); });
});
$('room').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.o) { const [i, f] = t.dataset.o.split('.'); const v = f === 'wall' ? t.value : Math.round(+t.value); if (f !== 'wall' && !Number.isFinite(v)) return; commit(() => { roomOf().open[+i][f] = v; }); return; }
  if (t.dataset.n) { const v = Math.round(+t.value); if (!(v > 0)) return; commit(() => setPath(t.dataset.n, v)); }
  if (t.dataset.s) commit(() => setPath(t.dataset.s, t.dataset.s === 'island.on' || t.dataset.s === 'room.on' ? t.value === '1' : t.value));
});
function setPath(path, v) { const ks = path.split('.'); let o = pr; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = v; if (path === 'island.on' && v && !pr.island.low.length) pr.island.low = [{ t: 'drawers', w: 600 }, { t: 'drawers', w: 600 }, { t: 'door', w: 600, h: 'auto' }]; }

// ===== геометрия плана =====
function frames() { const pc = J.planConsts(), A = pr.A, B = pr.B, C = pr.C || pr.B, leg = pr.layout !== 'straight', isU = pr.layout === 'u', KC = pc.KC * 1000, UC = pc.UC * 1000;
  const f = { main: { start: leg ? KC : 0, dir: 1, ups: leg ? UC : 0 } }; if (leg) f.left = { start: B - KC, dir: -1, ups: B - UC }; if (isU) f.right = { start: KC, dir: 1, ups: UC };
  if (pr.island.on) f.island = { start: 0, dir: 1, ups: 0 }; return { f, A, B, C, pc }; }
function placed(run, list) { const F = frames().f[run]; if (!F) return []; let u = list === 'up' ? F.ups : F.start; return runList(run, list).map((m, i) => { const u0 = F.dir > 0 ? u : u - m.w, u1 = u0 + m.w; u = F.dir > 0 ? u1 : u0; return { m, i, u0, u1 }; }); }
function toXZ(run, u, v) { const { A, B } = frames(); if (run === 'left') return [v, B - u]; if (run === 'right') return [A - v, u]; if (run === 'island') { const len = runList('island', 'low').reduce((a, m) => a + m.w, 0), x0 = (A - len) / 2, zB = pr.island.z0 + 580; return [x0 + len - u, zB - v]; } return [u, v]; }
function rectXZ(run, u0, u1, v0, v1) { const a = toXZ(run, u0, v0), b = toXZ(run, u1, v1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; }

function renderPlan() {
  const { A, B, C } = frames(), svg = $('plan'), W = svg.clientWidth || 800, H = svg.clientHeight || 400, R = roomOf();
  const depthZ = Math.max(pr.layout !== 'straight' ? B : 700, pr.island.on ? pr.island.z0 + 1000 : 0, 900), pad = 70;
  const bx0 = R.on ? Math.min(0, -R.x) : 0, bx1 = R.on ? Math.max(A, R.W - R.x) : A, bz1 = R.on ? Math.max(depthZ, R.D) : depthZ;
  const sc = Math.min((W - pad * 2) / (bx1 - bx0 + 200), (H - pad * 1.3) / (bz1 + 150)), ox = (W - (bx1 - bx0) * sc) / 2 - bx0 * sc, oy = pad * 0.8;
  const P = (x, z) => [ox + x * sc, oy + z * sc], o = [];
  const wall = (x1, z1, x2, z2) => { const [a, b] = P(x1, z1), [c, d] = P(x2, z2); o.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="currentColor" stroke-width="6" stroke-linecap="square" opacity=".75"/>`); };
  if (R.on) {
    const x0 = -R.x, x1 = R.W - R.x, T = 6;
    wall(x0 - T, -T, x1 + T, -T); wall(x0 - T, -T, x0 - T, R.D + T); wall(x1 + T, -T, x1 + T, R.D + T); wall(x0 - T, R.D + T, x1 + T, R.D + T);
    // проёмы: разрыв в стене + знак окна или двери
    for (const op of R.open) {
      const along = ['back', 'front'].includes(op.wall), zW = op.wall === 'back' ? -T : R.D + T, xW = op.wall === 'left' ? x0 - T : x1 + T;
      const s0 = along ? [x0 + op.x, zW] : [xW, op.x], s1 = along ? [x0 + op.x + op.w, zW] : [xW, op.x + op.w];
      const [a1, b1] = P(...s0), [a2, b2] = P(...s1);
      o.push(`<line x1="${a1}" y1="${b1}" x2="${a2}" y2="${b2}" stroke="var(--bg)" stroke-width="9"/>`);
      if (op.type === 'window') { const off = 3; o.push(`<line x1="${a1 + (along ? 0 : -off)}" y1="${b1 + (along ? -off : 0)}" x2="${a2 + (along ? 0 : -off)}" y2="${b2 + (along ? -off : 0)}" stroke="#4a7fb0" stroke-width="1.5"/><line x1="${a1 + (along ? 0 : off)}" y1="${b1 + (along ? off : 0)}" x2="${a2 + (along ? 0 : off)}" y2="${b2 + (along ? off : 0)}" stroke="#4a7fb0" stroke-width="1.5"/>`); }
      else { const inward = op.wall === 'back' ? 1 : op.wall === 'front' ? -1 : op.wall === 'left' ? 1 : -1, r = op.w * sc;
        if (along) o.push(`<path d="M${a1} ${b1} L${a1} ${b1 + inward * r} A${r} ${r} 0 0 ${inward > 0 ? 0 : 1} ${a2} ${b2}" fill="none" stroke="var(--mut)" stroke-width="1" stroke-dasharray="3 2"/>`);
        else o.push(`<path d="M${a1} ${b1} L${a1 + inward * r} ${b1} A${r} ${r} 0 0 ${inward > 0 ? 1 : 0} ${a2} ${b2}" fill="none" stroke="var(--mut)" stroke-width="1" stroke-dasharray="3 2"/>`); }
    }
    const [la, lb] = P((x0 + x1) / 2, R.D + T); o.push(`<text x="${la}" y="${lb + 16}" text-anchor="middle" font-size="12" fill="var(--mut)">Комната ${R.W} × ${R.D}, потолок ${R.H}</text>`);
    if (R.x > 0) { const [p1, q1] = P(x0, -T), [p2] = P(0, -T); o.push(`<line x1="${p1}" y1="${q1 - 22}" x2="${p2}" y2="${q1 - 22}" stroke="var(--acc)" stroke-width="1"/><text x="${(p1 + p2) / 2}" y="${q1 - 26}" text-anchor="middle" font-size="11" fill="var(--acc)">${R.x}</text>`); }
  } else { wall(0, -6, A, -6); if (pr.layout !== 'straight') wall(-6, -6, -6, B); if (pr.layout === 'u') wall(A + 6, -6, A + 6, C); }
  // заглушки углов и столешницы из модели
  if (M) for (const c of M.cabs) if (c.type === 'blind' || c.type === 'spacer' || c.kind === 'top') { const w = X && window.KPROD_BUILD.worldBox(M, c, [0, 0, 0, c.W, c.H, c.D]); const [a, b] = P(w[0], w[2]); o.push(`<rect x="${a}" y="${b}" width="${(w[3] - w[0]) * sc}" height="${(w[5] - w[2]) * sc}" fill="${c.kind === 'top' ? 'none' : 'var(--line)'}" stroke="var(--mut)" stroke-dasharray="${c.kind === 'top' ? '3 3' : '0'}" stroke-width="1"/>`); }
  for (const run of activeRuns()) {
    for (const list of run === 'island' ? ['low'] : ['up', 'low']) {
      if (list === 'up' && pr.uppers === 'none') continue;
      const D = list === 'up' ? 350 : 580;
      for (const p of placed(run, list)) {
        const [x, z, w, h] = rectXZ(run, p.u0, p.u1, 0, D), [a, b] = P(x, z), on = sel && sel.run === run && sel.list === list && sel.i === p.i;
        if (list === 'up') { o.push(`<g class="mod" data-run="${run}" data-list="up" data-i="${p.i}"><rect class="body" x="${a}" y="${b}" width="${w * sc}" height="${h * sc}" fill="${on ? 'var(--sel)' : 'none'}" stroke="var(--acc)" stroke-dasharray="4 3" stroke-width="${on ? 2.5 : 1}"/></g>`); continue; }
        const tall = J.TALL.includes(p.m.t);
        o.push(`<g class="mod" data-run="${run}" data-list="low" data-i="${p.i}"><rect class="body" x="${a}" y="${b}" width="${w * sc}" height="${h * sc}" fill="${on ? 'var(--sel)' : tall ? 'var(--line)' : 'var(--panel)'}" stroke="var(--ink)" stroke-width="${on ? 2.5 : 1}" opacity=".95"/>
          <text x="${a + w * sc / 2}" y="${b + h * sc / 2}" font-size="${Math.max(9, Math.min(12, w * sc / 6))}" text-anchor="middle" fill="currentColor">${esc(NAME[p.m.t] || p.m.t)}</text><text x="${a + w * sc / 2}" y="${b + h * sc / 2 + 13}" font-size="10" text-anchor="middle" fill="var(--mut)">${p.m.w}</text></g>`);
      }
      // кнопка «+» в конце линии
      const pl = placed(run, list), F = frames().f[run], end = pl.length ? (F.dir > 0 ? pl[pl.length - 1].u1 : pl[pl.length - 1].u0) : (list === 'up' ? F.ups : F.start), u = end + F.dir * 150;
      const [x, z] = toXZ(run, u, list === 'up' ? 175 : 420), [a, b] = P(x, z);
      o.push(`<g class="addb" data-run="${run}" data-list="${list}" role="button" aria-label="Добавить ${list === 'up' ? 'верхний' : 'нижний'} модуль: ${RUNS[run]}"><circle cx="${a}" cy="${b}" r="11" fill="${list === 'up' ? 'var(--panel)' : 'var(--ink)'}" stroke="var(--acc)" stroke-width="1.5"/><text x="${a}" y="${b + 5}" text-anchor="middle" font-size="16" fill="${list === 'up' ? 'var(--acc)' : 'var(--bg)'}">+</text></g>`);
    }
  }
  const [la, lb] = P(A / 2, -6); o.push(`<text x="${la}" y="${lb - 12}" text-anchor="middle" font-size="12" fill="var(--mut)">${A} мм</text>`);
  o.push(`<text x="${W - 12}" y="${H - 10}" text-anchor="end" font-size="11" fill="var(--mut)">сплошные — низ, пунктир — верх</text>`);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = o.join('');
}
$('plan').addEventListener('click', onPick); $('elev').addEventListener('click', onPick);
function onPick(e) {
  const a = e.target.closest('.addb'); if (a) { addModule(a.dataset.run, a.dataset.list); return; }
  const g = e.target.closest('.mod'); if (!g) { sel = null; renderPlan(); renderElev(); renderEditor(); return; }
  sel = { run: g.dataset.run, list: g.dataset.list, i: +g.dataset.i }; curRun = sel.run; renderPlan(); renderElev(); renderEditor();
}
function addModule(run, list) {
  commit(() => { const L = runList(run, list), last = L[L.length - 1]; L.push(list === 'up' ? { t: 'door', w: last ? last.w : 600, h: 'auto' } : { t: last && !J.TALL.includes(last.t) ? last.t : 'door', w: 600, h: 'auto' }); sel = { run, list, i: L.length - 1 }; curRun = run; }, true);
}

// ===== вид спереди из модели =====
function renderElev() {
  const svg = $('elev'), W = svg.clientWidth || 800, H = svg.clientHeight || 350, run = activeRuns().includes(curRun) ? curRun : 'main';
  curRun = run;
  $('runsel').innerHTML = activeRuns().map(r => `<button type="button" data-r="${r}" aria-pressed="${r === run}">${RUNS[r].replace(' стена', '')}</button>`).join('');
  $('elevCap').textContent = `Вид спереди: ${RUNS[run].toLowerCase()}`;
  if (!M) { svg.innerHTML = ''; return; }
  const cabs = M.cabs.filter(c => c.run === run || (run === 'island' && c.run === 'islandTop')), o = [];
  if (!cabs.length) { svg.innerHTML = `<text x="20" y="60" fill="var(--mut)">На этой стене пока нет модулей</text>`; return; }
  const u0 = Math.min(...cabs.map(c => c.u0)), u1 = Math.max(...cabs.map(c => c.u0 + c.W)), yTop = Math.max(...cabs.map(c => c.y0 + c.H), 2200);
  const sc = Math.min((W - 60) / (u1 - u0), (H - 50) / yTop), ox = (W - (u1 - u0) * sc) / 2 - u0 * sc, base = H - 18;
  const X_ = u => ox + u * sc, Y_ = y => base - y * sc, colF = f => f === 'lino' ? COL.hex(COL.LINO, pr.lino) : f === 'paint' ? COL.hex(COL.PAINTS, pr.color) : '#e4cfa3';
  const colU = pr.tone === 'two' ? (pr.finishUp === 'lino' ? COL.hex(COL.LINO, pr.linoUp) : pr.finishUp === 'paint' ? COL.hex(COL.PAINTS, pr.colorUp) : '#e4cfa3') : colF(pr.finish);
  o.push(`<line x1="${X_(u0) - 20}" y1="${base}" x2="${X_(u1) + 20}" y2="${base}" stroke="var(--mut)"/>`);
  for (const c of cabs) for (const p of c.parts) {
    const vis = p.role === 'front' || p.role === 'korushka' || p.role === 'top' || p.role === 'facing' || p.role === 'end' || (p.role === 'side' && c.kind !== 'plinth');
    if (!vis) continue;
    const x0 = c.u0 + p.box[0], x1 = c.u0 + p.box[3], y0 = c.y0 + p.box[1], y1 = c.y0 + p.box[4];
    const fill = p.role === 'front' ? (p.mat === 'frontU' ? colU : colF(pr.finish)) : p.role === 'korushka' ? '#b7844a' : p.role === 'facing' ? (pr.plinth === 'dark' ? '#3a3a38' : pr.plinth === 'ply' ? '#e4cfa3' : colF(pr.finish)) : p.role === 'end' ? colF(pr.finish) : '#e8d4ac';
    o.push(`<rect x="${X_(x0)}" y="${Y_(y1)}" width="${(x1 - x0) * sc}" height="${(y1 - y0) * sc}" fill="${fill}" stroke="#0005" stroke-width=".6"/>`);
    for (const h of p.ops.filter(q => q.k === 'hole' && q.d === K.gripD)) o.push(`<circle cx="${X_(c.u0 + h.p[0])}" cy="${Y_(c.y0 + h.p[1])}" r="${19 * sc}" fill="#c9a06b" stroke="#0004" stroke-width=".5"/>`);
  }
  // кликабельные зоны модулей
  for (const list of run === 'island' ? ['low'] : ['low', 'up']) {
    if (list === 'up' && pr.uppers === 'none') continue;
    for (const p of placed(run, list)) {
      const y0 = list === 'up' ? K.uY0 : 0, y1 = list === 'up' ? (pr.uppers === 'ceiling' ? K.uTopCeil : K.uTop) : (J.TALL.includes(p.m.t) ? (pr.uppers === 'ceiling' ? K.uTopCeil : K.uTop) : K.plinth + K.H);
      const on = sel && sel.run === run && sel.list === list && sel.i === p.i;
      o.push(`<g class="mod" data-run="${run}" data-list="${list}" data-i="${p.i}"><rect class="body" x="${X_(Math.min(p.u0, p.u1))}" y="${Y_(y1)}" width="${Math.abs(p.u1 - p.u0) * sc}" height="${(y1 - y0) * sc}" fill="${on ? '#e8a54a33' : 'transparent'}" stroke="${on ? 'var(--acc)' : 'transparent'}" stroke-width="2.5"/></g>`);
    }
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = o.join('');
}
$('runsel').addEventListener('click', e => { const b = e.target.closest('button[data-r]'); if (b) { curRun = b.dataset.r; renderElev(); } });

// ===== редактор модуля =====
function renderEditor() {
  const m = modAt(sel), ed = $('editor');
  if (!m) { ed.innerHTML = `<h3>Модуль</h3><p class="empty">Нажмите на модуль на плане или на фасаде. «+» в конце стены добавляет новый.</p><p class="hint">Модули стоят вплотную от угла (или от левого края) в порядке списка. Ширина свободная; высоты, глубины и вся присадка — по «Правилам».</p>`; return; }
  const types = sel.list === 'up' ? UP : LOW, fixed = FIX[m.t];
  const L = runList(sel.run, sel.list), used = placed(sel.run, sel.list), endU = used.length ? Math.max(...used.map(p => Math.max(p.u0, p.u1))) : 0;
  ed.innerHTML = `<h3>${esc(RUNS[sel.run])} · ${sel.list === 'up' ? 'верх' : 'низ'} · №${sel.i + 1} из ${L.length}</h3>
    <div class="types" id="edTypes">${types.map(([v, t]) => `<button type="button" data-t="${v}" aria-pressed="${m.t === v}">${t}</button>`).join('')}</div>
    <h3>Ширина, мм</h3><div class="fld" style="grid-template-columns:1fr"><input id="edW" type="number" min="150" max="1200" step="1" value="${m.w}"${fixed ? ' disabled' : ''} aria-label="Ширина модуля, мм"></div>
    ${fixed ? `<p class="hint">У ${esc(NAME[m.t].toLowerCase())} ширина ${fixed} мм — по технике.</p>` : `<div class="wpre" id="edPre">${[300, 350, 400, 450, 500, 600, 700, 800, 900].map(w => `<button type="button" data-w="${w}">${w}</button>`).join('')}</div>`}
    ${['door', 'sink', 'hob', 'pantry'].includes(m.t) || sel.list === 'up' ? `<h3>Петли</h3>${seg('hinge', [['auto', 'Авто'], ['L', 'Слева'], ['R', 'Справа']], m.h || 'auto')}<p class="hint">${pr.handles === 'korushka' ? 'С «Корюшкой» петли всегда справа, кроме последней створки у угла.' : 'Широкие (больше 650) — две створки.'}</p>` : ''}
    <div class="row"><button class="btn" type="button" id="edL" ${sel.i ? '' : 'disabled'}>← Раньше</button><button class="btn" type="button" id="edR" ${sel.i < L.length - 1 ? '' : 'disabled'}>Позже →</button></div>
    <div class="row"><button class="btn" type="button" id="edDup">Копия</button><button class="btn" type="button" id="edDel" style="color:var(--bad)">Удалить</button></div>
    <p class="hint">Занято на стене: ${endU} мм. ${modInfo()}</p>`;
}
function modInfo() {
  if (!M || !sel) return ''; const p = placed(sel.run, sel.list).find(q => q.i === sel.i); if (!p) return '';
  const lo = Math.min(p.u0, p.u1), cabs = M.cabs.filter(c => c.run === sel.run && (sel.list === 'up' ? c.kind === 'wall' : ['base', 'tall', 'dw'].includes(c.kind)) && c.u0 >= lo - 1 && c.u0 < lo + p.m.w - 1);
  return cabs.length ? 'Корпус: ' + cabs.map(c => `${c.id} — ${c.parts.length} деталей`).join(', ') + '.' : '';
}
$('editor').addEventListener('click', e => {
  const m = modAt(sel); if (!m) return; const L = runList(sel.run, sel.list);
  const tb = e.target.closest('[data-t]'); if (tb) return commit(() => { m.t = tb.dataset.t; if (FIX[m.t]) m.w = FIX[m.t]; }, true);
  const wb = e.target.closest('[data-w]'); if (wb) return commit(() => { m.w = +wb.dataset.w; }, true);
  const hb = e.target.closest('[data-k="hinge"] button'); if (hb) return commit(() => { m.h = hb.dataset.v; }, true);
  if (e.target.id === 'edL') return commit(() => { [L[sel.i - 1], L[sel.i]] = [L[sel.i], L[sel.i - 1]]; sel.i--; }, true);
  if (e.target.id === 'edR') return commit(() => { [L[sel.i + 1], L[sel.i]] = [L[sel.i], L[sel.i + 1]]; sel.i++; }, true);
  if (e.target.id === 'edDup') return commit(() => { L.splice(sel.i + 1, 0, clone(m)); sel.i++; }, true);
  if (e.target.id === 'edDel') return commit(() => { L.splice(sel.i, 1); sel = null; }, true);
});
$('editor').addEventListener('change', e => { if (e.target.id === 'edW') { const v = Math.round(+e.target.value); if (v >= 150 && v <= 1200) commit(() => { modAt(sel).w = v; }, true); } });

// ===== детали, фурнитура, проверка =====
function renderParts() {
  if (!M) return; const cat = X.catalog(M, names());
  const rows = cat.groups.map(g => `<tr><td>${g.type}</td><td>${esc(g.p.name)}</td><td>${esc(g.mat)}</td><td class="n">${g.f.L} × ${g.f.W} × ${g.f.T}</td><td class="n">${g.qty}</td><td>${esc(g.codes.slice(0, 8).join(', '))}${g.codes.length > 8 ? '…' : ''}</td><td><button class="btn" type="button" data-show="${esc(g.codes[0])}" style="min-height:30px;padding:3px 9px">3D</button></td></tr>`).join('');
  $('partsTbl').innerHTML = `<table><thead><tr><th>Тип</th><th>Деталь</th><th>Материал</th><th>Размер, мм</th><th>Шт</th><th>Коды</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  const hw = new Map(); for (const c of M.cabs) for (const h of c.hw) hw.set(h.name, (hw.get(h.name) || 0) + h.qty);
  const cs = X.cutStats(cat), n1c = v => String(v).replace('.', ',');
  const cutHtml = `<h3>Резка фанеры на ЧПУ</h3><p style="font-size:22px;font-weight:600;margin:2px 0">${n1c(cs.total.cut)} м реза</p>
    <p class="hint" style="margin:0 0 6px">контур ${n1c(cs.total.outline)} м + вырезы ${n1c(cs.total.inner)} м · ${cs.total.parts} деталей · ${n1c(cs.total.area)} м²<br>сверлений ${cs.total.drill}, в торец ${cs.total.edge} · пазы и четверти ${n1c(cs.total.groove)} м</p>
    <table><tbody>${cs.rows.map(r => `<tr><td>${esc(r.mat)}</td><td class="n">${n1c(r.cut)} м</td><td class="n">${r.parts} шт</td></tr>`).join('')}</tbody></table>
    <p class="hint">Без столярки (ящики, дно ящиков) и покупных столешниц. Общие резы при раскрое не вычитались.</p>`;
  $('checks').innerHTML = cutHtml + `<h3>Проверка</h3>${chk.E.length ? `<ul class="chk">${[...new Set(chk.E)].slice(0, 60).map(e => `<li class="e">${esc(e)}</li>`).join('')}</ul>` : '<p class="hint" style="color:var(--ok)">Ошибок нет: детали не пересекаются, ящики выезжают мимо петель и царг, отверстия внутри деталей и не попадают в пазы.</p>'}
    ${M.warn.length ? `<h3>Предупреждения</h3><ul class="chk">${M.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${chk.Wn.length ? `<h3>Детали больше листа 1525 × 1525</h3><ul class="chk">${chk.Wn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    <h3>Фурнитура</h3><ul class="chk">${[...hw].map(([n, q]) => `<li><span class="pill">${q}</span> ${esc(n)}</li>`).join('')}</ul>`;
}

$('partsTbl').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (b) openIn3D(b.dataset.show); });

// ===== правила =====
const RULES = [
  ['Корпус', [['t', 'Толщина фанеры'], ['rab', 'Четверть, глубина'], ['H', 'Высота нижнего корпуса'], ['D', 'Глубина нижнего корпуса'], ['backT', 'Задняя стенка'], ['grooveW', 'Паз задней стенки, ширина'], ['grooveZ', 'Паз задней стенки, глубина'], ['backSet', 'Паз от задней кромки (низ)'], ['cfD', 'Конфирмат: отверстие в пласть'], ['cfPilot', 'Конфирмат: пилот в торец'], ['cfLen', 'Конфирмат: длина'], ['dowD', 'Шкант, Ø'], ['dowLen', 'Шкант, длина'], ['dowSide', 'Шкант: в «губу» боковины'], ['dowMate', 'Шкант: в торец детали']]],
  ['Навесные и пеналы', [['UD', 'Глубина навесного'], ['uY0', 'Низ навесных от пола'], ['uTop', 'Верх шкафов (стандарт)'], ['uTopCeil', 'Верх шкафов (до потолка)'], ['backSetUp', 'Паз от задней кромки (верх)'], ['pinD', 'Полкодержатель, Ø'], ['pinZ', 'Полкодержатель, глубина'], ['pinSet', 'Ряд полкодержателей от кромки'], ['fridgeNiche', 'Ниша холодильника'], ['pantrySplit', 'Граница дверей пенала']]],
  ['Фасады и ручки', [['gap', 'Зазор по периметру'], ['slot', 'Щель-ручка'], ['hingeEnd', 'Ось петли от торца'], ['gripD', 'Отверстие-ручка, Ø'], ['gripX', 'Отверстие от боковой кромки'], ['gripY', 'Отверстие от верхней кромки'], ['korAxis', '«Корюшка»: ось от кромки'], ['korInset', '«Корюшка»: отступ торцов']]],
  ['Ящики', [['split', 'Граница ящиков по высоте'], ['deepH', 'Высота ящика'], ['trayH', 'Высота внутреннего ящика'], ['hobPanel', 'Планка под варочной'], ['hobSplit', 'Граница ящиков под варочной'], ['hobDeep', 'Ящик под варочной'], ['oakT', 'Стенки короба'], ['botT', 'Дно короба'], ['tongue', 'Шип, толщина'], ['tongueL', 'Шип, длина'], ['tongueOff', 'Шип от наружной стороны'], ['traySet', 'Внутренний ящик от кромки'], ['trayNotchW', 'Выемка-ручка ящиков: ширина'], ['trayNotchH', 'Выемка-ручка ящиков: глубина'], ['spacer', 'Проставки за дверцами'], ['spDowD', 'Проставки: шкант, Ø'], ['spDowZ', 'Проставки: шкант в боковину']]],
  ['Цоколь, угол, столешница', [['plinth', 'Высота цоколя'], ['frameH', 'Рама цоколя'], ['footNom', 'Опора (среднее)'], ['frameRecess', 'Рама отступает от корпуса'], ['cornerFill', 'Доборная планка в углу (низ)'], ['cornerFillUp', 'Доборная планка в углу (верх)'], ['topD', 'Глубина столешницы']]],
  ['Blum — по каталогу', [['tb', 'Петля: отступ чашки TB'], ['cupD', 'Чашка, Ø'], ['cupZ', 'Чашка, глубина'], ['boss', 'Шурупы чашки, шаг'], ['bossOff', 'Шурупы, смещение'], ['pl1', 'Планка: 1-е отверстие'], ['pl2', 'Планка: 2-е отверстие'], ['plZ', 'Планка: глубина'], ['plateH', 'Планка: высота (0 или 3)'], ['NL', 'Направляющая, макс. NL'], ['skw', 'Ширина короба: LW −'], ['recess', 'Дно короба от низа'], ['notchW', 'Выборка сзади, ширина'], ['notchH', 'Выборка сзади, высота'], ['runBase', 'Низ боковин над направляющей'], ['topClr', 'Зазор над коробом'], ['runScrewY', 'Шурупы направляющей: над её низом'], ['runScrew1', 'Шурупы: первый от переднего конца'], ['runScrewMid', 'Шурупы: средний от переднего конца'], ['runPilotD', 'Пилот под шуруп, Ø'], ['runPilotZ', 'Пилот, глубина']]]
];
let blumOpen = false;
function renderRules() {
  const R = pr.rules || {}, val = k => R[k] != null ? R[k] : J.KDEF[k];
  const overlay = 11 + (+val('tb')) - (+val('plateH')), need = (+val('t')) - (+val('gap'));
  $('v-rules').innerHTML = `<p class="hint" style="max-width:900px">Всё, что меняется здесь, сразу меняет детали, присадку и DXF. Изменённые поля подсвечены; ↺ — вернуть. Значения Blum взяты из каталога Blum 2024/25 — меняйте их только при смене фурнитуры.</p>
    ${overlay !== need ? `<p class="warnline">Накладка двери по формуле Blum 11 + TB − планка = ${overlay} мм, а нужно ${need} (толщина − зазор). Подберите TB или высоту планки.</p>` : `<p class="hint">Накладка двери: 11 + ${val('tb')} − ${val('plateH')} = ${overlay} мм = толщина − зазор ✓</p>`}
    <div class="rgrid">${RULES.map(([g, fs]) => `<div class="rbox"><h4>${g}</h4>${fs.map(([k, l]) => `<div class="rf${R[k] != null ? ' ch' : ''}"><label for="r-${k}">${l}</label><input id="r-${k}" type="number" step="0.5" data-r="${k}" value="${val(k)}"${g.startsWith('Blum') && !blumOpen ? ' disabled' : ''}><button type="button" data-reset="${k}" title="Вернуть ${J.KDEF[k]}" aria-label="Вернуть ${l}">${R[k] != null ? '↺' : ''}</button></div>`).join('')}${g.startsWith('Blum') ? `<button class="btn" type="button" id="blumLock" style="margin-top:8px">${blumOpen ? 'Закрыть изменения Blum' : 'Изменить значения Blum'}</button>` + '<p class="src">Источники: каталог Blum 2024/25 (петли CLIP top BLUMOTION, планки 173L8100/173L8130), технические данные TANDEM plus BLUMOTION 560H.</p>' : ''}</div>`).join('')}</div>`;
}
$('v-rules').addEventListener('change', e => { const k = e.target.dataset.r; if (!k) return; const v = +e.target.value; if (!Number.isFinite(v)) return; commit(() => { pr.rules = pr.rules || {}; if (v === J.KDEF[k]) delete pr.rules[k]; else pr.rules[k] = v; }); });
$('v-rules').addEventListener('click', e => { if (e.target.id === 'blumLock') { blumOpen = !blumOpen; renderRules(); return; } const k = e.target.dataset.reset; if (k && pr.rules && pr.rules[k] != null) commit(() => { delete pr.rules[k]; }); });
J.KDEF.plateH = J.KDEF.plateH ?? 3;

// ===== вкладки =====
$('tabs').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; view = b.dataset.v; for (const x of $('tabs').children) x.setAttribute('aria-pressed', x === b); for (const s of document.querySelectorAll('.view')) s.classList.toggle('on', s.id === 'v-' + view); renderAll(); });
addEventListener('resize', () => { renderPlan(); renderElev(); });

// ===== 3D и фото =====
let R3 = null, r3busy = false;
async function three() {
  if (!R3 && !r3busy) { r3busy = true; try { const mod = await import('./render.js'); R3 = await mod.createRenderer($('stage'), { onPick: showPart }); $('stageMsg').remove(); if (/debug/.test(location.search)) window.__r3 = R3; } catch (e) { console.error(e); $('stageMsg').textContent = '3D не загрузился: ' + e.message; } r3busy = false; }
  if (R3 && M) R3.update(M, pr, opts3());
}
const opts3 = () => ({ cam: $('camSeg').querySelector('[aria-pressed=true]').dataset.c, show: $('showSeg').querySelector('[aria-pressed=true]').dataset.s, noFronts: $('xFronts').checked, sun: +$('sunAng').value / 100, sunOn: $('sunOn').value === '1' });
for (const id of ['camSeg', 'showSeg']) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; for (const x of $(id).children) x.setAttribute('aria-pressed', x === b); if (R3) R3.update(M, pr, opts3(), id === 'camSeg'); });
for (const id of ['xFronts', 'sunAng', 'sunOn']) $(id).addEventListener('input', () => R3 && R3.update(M, pr, opts3()));
let photoBlob = null;
let photoRunning = false;
$('bPhoto').onclick = async () => {
  if (!R3) return; const b = $('bPhoto');
  if (photoRunning) { R3.stop(); b.disabled = true; b.textContent = 'Останавливаю…'; return; }
  photoRunning = true; b.textContent = 'Остановить'; $('prog').style.display = 'block'; $('prog').textContent = 'Фото: начинаю…';
  try { const w = +$('phRes').value, q = +$('phQ').value;
    photoBlob = await R3.photo(w, Math.round(w * 9 / 16), q || 48, (f, t) => { $('prog').textContent = t || `Фото: ${Math.round(f * 100)} %`; }, q ? 'pt' : 'raster');
    const img = $('photoOut'); img.src = URL.createObjectURL(photoBlob); img.style.display = 'block'; $('bPhotoSave').hidden = false; $('prog').textContent = 'Готово'; }
  catch (e) { console.error(e); $('prog').textContent = 'Не получилось: ' + e.message; }
  photoRunning = false; b.disabled = false; b.textContent = 'Сделать фото'; setTimeout(() => { $('prog').style.display = 'none'; }, 2500);
};
$('bPhotoSave').onclick = async () => { if (!photoBlob) return; try { await saveFile(`${fileBase()}_фото.png`, photoBlob); } catch (e) { if (e.code !== 'declined') alertDlg('Не сохранилось: ' + (e.message || e.code)); } };

// ===== окно детали =====
let matNames = null, matFor = null;
function showPart(info) {
  const v = $('v-three'); if (!R3) return;
  if (info) { v.classList.add('insp'); R3.openInspector($('iView')); }
  $('iEmpty').style.display = info ? 'none' : 'grid';
  if (!info) { $('iCode').textContent = 'Деталь'; $('iName').textContent = 'Нажмите на любую деталь в кухне слева'; $('iInfo').textContent = ''; $('iOps').innerHTML = ''; return; }
  if (matFor !== M) { try { matNames = X.catalog(M, names()).mats; } catch (e) { matNames = {}; } matFor = M; }
  const p = info.part, cnt = new Map();
  for (const op of p.ops) { const k = op.label || op.k; cnt.set(k, (cnt.get(k) || 0) + 1); }
  $('iCode').textContent = info.code; $('iName').textContent = info.name;
  $('iInfo').textContent = `${info.size} · ${matNames[p.mat] || p.mat} · ${p.shop === 'cnc' ? 'ЧПУ' : p.shop === 'join' ? 'столярка' : 'покупное'}`;
  $('iOps').innerHTML = [...cnt].map(([k, n]) => `<li>${esc(k)}${n > 1 ? ` — ${n} шт` : ''}</li>`).join('') || '<li>Без присадки</li>';
  for (const b of $('iViews').children) b.setAttribute('aria-pressed', b.dataset.w === 'iso');
}
$('iClose').onclick = () => { $('v-three').classList.remove('insp'); R3 && R3.select(null); };
$('iViews').addEventListener('click', e => { const b = e.target.closest('button[data-w]'); if (!b || !R3 || !R3.inspector()) return; for (const x of $('iViews').children) x.setAttribute('aria-pressed', x === b); R3.inspector().view(b.dataset.w); });
$('iSpin').addEventListener('change', e => { R3 && R3.inspector() && R3.inspector().spin(e.target.checked); });
async function openIn3D(code) {
  $('tabs').querySelector('button[data-v="three"]').click();
  let info = null;
  for (let i = 0; i < 100 && !info; i++) { if (R3) info = R3.select(code); if (!info) await new Promise(r => setTimeout(r, 100)); if (i === 20 && R3 && $('xFronts').checked) { $('xFronts').checked = false; R3.update(M, pr, opts3()); } }
}

// ===== экспорт =====
function names() {
  const fin = (f, c, l) => f === 'oil' ? 'фанера 15 мм, масло-воск' : f === 'lino' ? 'фанера 15 мм + линолеум ' + ((COL.LINO.find(o => o[0] === l) || COL.LINO[0]).slice(0, 2).join(' ')) : f === 'hpl' ? 'фанера 15 мм, HPL' : 'фанера 15 мм, эмаль ' + (COL.PAINTS.find(o => o[0] === c) || COL.PAINTS[0])[1].toLowerCase();
  return { title: pr.name, grain: pr.grain || 'v', front: fin(pr.finish, pr.color, pr.lino), frontU: pr.tone === 'two' ? fin(pr.finishUp, pr.colorUp, pr.linoUp) : fin(pr.finish, pr.color, pr.lino), plinth: { dark: 'тёмная эмаль', ply: 'фанера под лаком', front: 'как фасады' }[pr.plinth], top: { ply: 'фанера ФСФ 15 под лаком', lino: 'фанера ФСФ 15 + линолеум', hpl: 'HPL 12', stone: 'кварц 12', steel: 'нержавейка на ФСФ 15' }[pr.counter] };
}
const fileBase = () => (pr.name || 'кухня').replace(/[^\wА-Яа-яЁё -]+/g, '').trim().replace(/\s+/g, '_') || 'кухня';
$('bExport').onclick = async () => {
  if (!M) return; const b = $('bExport'); b.disabled = true; b.textContent = 'Собираю…';
  try {
    const R = X.fromModel(J.build(pr), names(), { check: CHK }), data = R.zip();
    await saveFile(`${fileBase()}_для_ЧПУ.zip`, new Blob([data])).catch(e => { if (e.code !== 'declined') alertDlg('Не сохранилось: ' + (e.message || e.code)); });
    if (R.chk && R.chk.E.length) alertDlg(`В файлах ${R.chk.E.length} ошибок проверки — список во вкладке «Детали» и в README.`);
  } catch (e) { console.error(e); alertDlg('Ошибка сборки: ' + e.message); }
  b.disabled = false; b.textContent = 'Скачать для ЧПУ';
};

// ===== диалоги =====
const dlg = $('dlg');
function alertDlg(text) { dlg.innerHTML = `<p>${esc(text)}</p><div class="dlg-row"><button class="btn main" type="button" data-x>Понятно</button></div>`; dlg.showModal(); }
dlg.addEventListener('click', e => { if (e.target.closest('[data-x]')) dlg.close(); });
$('bImport').onclick = () => {
  dlg.innerHTML = `<h2>Импорт с сайта</h2><p class="hint">На jurkujurku.com нажмите «Ссылка на проект» и вставьте её сюда. Кухня откроется новым проектом: стены, модули, цвета, ручки.</p><textarea id="impT" placeholder="https://jurkujurku.com/#p=…"></textarea><p class="warnline" id="impE"></p><div class="dlg-row"><button class="btn" type="button" data-x>Отмена</button><button class="btn main" type="button" id="impGo">Открыть</button></div>`;
  dlg.showModal();
  $('impGo').onclick = () => { try { const { pr: p, notes } = J.fromSite(J.decodeLink($('impT').value)); hist.push(JSON.stringify(pr)); pr = p; pid = null; sel = null; rebuild(); save(); dlg.close(); if (notes.length) alertDlg(notes.join(' ')); } catch (e) { $('impE').textContent = e.message; } };
};
$('bProjects').onclick = async () => {
  const list = await listProjects().catch(e => { alertDlg(e.message); return null; }); if (!list) return;
  dlg.innerHTML = `<h2>Проекты</h2><ul class="plist">${list.map(p => `<li><span>${esc(p.name)}<br><span class="mut">${new Date(p.updated).toLocaleString('ru-RU')}${p.sub ? ' · ' + esc(p.sub) : ''}</span></span><button class="btn" type="button" data-open="${esc(p.id)}">Открыть</button><button class="btn" type="button" data-del="${esc(p.id)}" aria-label="Удалить ${esc(p.name)}">✕</button></li>`).join('') || '<li class="hint">Пока пусто</li>'}</ul>
    <div class="dlg-row"><button class="btn" type="button" data-x>Закрыть</button><button class="btn" type="button" id="pDup">Копия текущего</button><button class="btn main" type="button" id="pNew">Новая кухня</button></div>`;
  dlg.showModal();
  if (CRM && CRM.me) {   // привязка текущей кухни к сделке
    const row = document.createElement('div'); row.className = 'fld'; row.style.margin = '10px 0'; row.innerHTML = '<label for="pDeal">Сделка</label><select id="pDeal"><option value="">Загружаю…</option></select>';
    dlg.querySelector('.dlg-row').before(row);
    crmCall('deals').then(r => { $('pDeal').innerHTML = '<option value="">Без сделки</option>' + r.deals.filter(d => d.product === 'kitchen' || d.id === CRM.deal).map(d => `<option value="${d.id}"${d.id === CRM.deal ? ' selected' : ''}>№ ${esc(d.num)} · ${esc(d.client || '—')}${d.title ? ' · ' + esc(d.title) : ''}</option>`).join(''); }).catch(e => { $('pDeal').innerHTML = `<option value="">${esc(e.message)}</option>`; });
    $('pDeal').onchange = e => { CRM.deal = e.target.value ? +e.target.value : null; save(); };
  }
  dlg.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => { const p = await loadProject(b.dataset.open).catch(e => { alertDlg(e.message); return null; }); if (p) { pr = p; pid = b.dataset.open; hist = []; sel = null; rebuild(); dlg.close(); } });
  dlg.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (b.dataset.armed) { await delProject(b.dataset.del); $('bProjects').click(); } else { b.dataset.armed = 1; b.textContent = 'Точно?'; } });
  $('pNew').onclick = () => { if (CRM) { CRM.kid = null; CRM.deal = null; CRM.dealInfo = null; history.replaceState(null, '', '#'); crmHead(); } pr = J.blank(); pid = null; hist = []; sel = null; rebuild(); save(); dlg.close(); };
  $('pDup').onclick = () => { if (CRM) CRM.kid = null; pr = clone(pr); pr.name += ' (копия)'; pid = null; rebuild(); save(); dlg.close(); };
};
$('pname').addEventListener('change', e => commit(() => { pr.name = e.target.value.trim() || 'Кухня'; }));

// ===== хранение: в аккаунте (db), запасной вариант — браузер =====
let saveNote = '', saveTimer = 0;
const projCol = () => st.db.doc(`data/users/${st.uid}/kitchen`).collection('projects');
const within = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let saving = Promise.resolve();
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saving = saving.then(doSave, doSave); }, 900); }
async function doSave() {
  if (CRM) return crmSave();
  if (!pid) pid = newId(); const rec = { name: pr.name, updated: Date.now(), json: JSON.stringify(pr) };
  try { localStorage.setItem('kc-last', pid); localStorage.setItem('kc-' + pid, rec.json); const idx = JSON.parse(localStorage.getItem('kc-index') || '{}'); idx[pid] = { name: rec.name, updated: rec.updated }; localStorage.setItem('kc-index', JSON.stringify(idx)); } catch (e) {}
  if (st.db && st.uid) { try { await projCol().doc(pid).set(rec); saveNote = 'Сохранено в аккаунте'; } catch (e) { saveNote = 'Сохранено только на этом компьютере'; } }
  else saveNote = 'Сохранено на этом компьютере';
  const s = $('saved'); if (s) s.textContent = saveNote;
}
async function listProjects() {
  if (CRM) return (await crmCall('kitchens')).kitchens.map(k => ({ id: k.id, name: k.name, updated: k.updated, sub: [k.deal_num ? `сделка № ${k.deal_num}${k.client ? ' · ' + k.client : ''}` : 'без сделки', k.by].filter(Boolean).join(' · ') }));
  const out = new Map();
  try { const idx = JSON.parse(localStorage.getItem('kc-index') || '{}'); for (const [id, v] of Object.entries(idx)) out.set(id, Object.assign({ id }, v)); } catch (e) {}
  if (st.db && st.uid) { try { const snap = await within(projCol().get()); for (const d of snap.docs || []) { const v = d.data ? d.data() : d; out.set(d.id, { id: d.id, name: v.name, updated: v.updated }); } } catch (e) {} }
  return [...out.values()].sort((a, b) => b.updated - a.updated);
}
async function loadProject(id) {
  if (CRM) { const k = (await crmCall('kitchenGet', { id })).kitchen; CRM.kid = k.id; CRM.deal = k.deal_id; CRM.dealInfo = k.deal_num ? { num: k.deal_num, client: k.client } : null; history.replaceState(null, '', '#k=' + k.id); crmHead(); return JSON.parse(k.json); }
  if (st.db && st.uid) { try { const d = await within(projCol().doc(id).get()); const v = d && d.exists ? d.data() : null; if (v && v.json) return JSON.parse(v.json); } catch (e) {} }
  try { const j = localStorage.getItem('kc-' + id); if (j) return JSON.parse(j); } catch (e) {}
  return null;
}
async function delProject(id) {
  if (CRM) { await crmCall('kitchenDel', { id }); if (CRM.kid === +id) { CRM.kid = null; history.replaceState(null, '', '#'); } return; }
  try { localStorage.removeItem('kc-' + id); const idx = JSON.parse(localStorage.getItem('kc-index') || '{}'); delete idx[id]; localStorage.setItem('kc-index', JSON.stringify(idx)); } catch (e) {}
  if (st.db && st.uid) { try { await projCol().doc(id).delete(); } catch (e) {} }
}

async function crmSave() {
  try { localStorage.setItem('kc-crm-draft', JSON.stringify(pr)); } catch (e) {}
  if (!CRM.me) { saveNote = 'Не сохранено: нет входа в CRM'; }
  else try {
    const k = (await crmCall('kitchenSave', { id: CRM.kid || undefined, name: pr.name, json: JSON.stringify(pr), deal_id: CRM.deal || undefined })).kitchen;
    if (CRM.kid !== k.id) { CRM.kid = k.id; history.replaceState(null, '', '#k=' + k.id); }
    CRM.dealInfo = k.deal_num ? { num: k.deal_num, client: k.client } : null; crmHead();
    saveNote = 'Сохранено в CRM' + (k.deal_num ? ` · сделка № ${k.deal_num}` : '');
  } catch (e) { saveNote = 'Не сохранилось: ' + e.message; }
  const s = $('saved'); if (s) s.textContent = saveNote;
}
function crmHead() {
  if (!CRM) return; let el = $('crmDeal');
  if (!el) { el = document.createElement('span'); el.id = 'crmDeal'; el.className = 'hint'; el.style.margin = '0'; $('pname').after(el); }
  el.innerHTML = CRM.deal ? `<a href="../#deal/${CRM.deal}" style="color:inherit">сделка${CRM.dealInfo ? ' № ' + esc(CRM.dealInfo.num) + (CRM.dealInfo.client ? ' · ' + esc(CRM.dealInfo.client) : '') : ''}</a>` : 'без сделки';
}
async function crmStart() {
  const bar = document.querySelector('.bar'), back = document.createElement('a'); back.className = 'btn'; back.href = '../'; back.textContent = '← CRM'; bar.prepend(back);
  $('bInstall').remove();
  if (!CRM.t) return crmLogin();
  try { CRM.me = (await crmCall('me')).me; } catch (e) { return crmLogin(e.message); }
  if (!['owner', 'sales'].includes(CRM.me.role)) { alertDlg('Конструктор доступен владельцу и продавцам.'); return; }
  if (CRM.me.role === 'sales') {   // продавцу — проект, 3D, фото и список деталей; файлы для ЧПУ и правила производства — у владельца
    $('bExport').remove(); const rb = $('tabs').querySelector('[data-v="rules"]'); if (rb) rb.remove();
  }
  const h = new URLSearchParams(location.hash.slice(1));
  try {
    if (h.get('k')) { const p = await loadProject(+h.get('k')); if (p) { pr = p; pid = null; hist = []; } }
    else if (h.get('deal')) {
      CRM.deal = +h.get('deal'); const dd = (await crmCall('deal', { id: CRM.deal })).deal; CRM.dealInfo = { num: dd.deal.num, client: dd.client.name };
      pr = J.blank(); pr.name = 'Кухня' + (dd.client.name ? ' — ' + dd.client.name : '');
      if (h.get('import')) { try { const r = J.fromSite(J.decodeLink(h.get('import'))); pr = r.pr; pr.name = 'Кухня' + (dd.client.name ? ' — ' + dd.client.name : ' с сайта'); if (r.notes.length) alertDlg(r.notes.join(' ')); } catch (e) { alertDlg('Не получилось открыть проект с сайта: ' + e.message); } }
      hist = []; rebuild(); await crmSave();
    }
  } catch (e) { alertDlg(e.message); }
  crmHead(); rebuild();
}
function crmLogin(msg) {
  dlg.innerHTML = `<h2>Нужен вход в CRM</h2><p>${esc(msg || 'Конструктор открывается из CRM: войдите там под своим логином и вернитесь сюда.')}</p><div class="dlg-row"><a class="btn main" href="../">Войти в CRM</a></div>`;
  dlg.showModal();
}

// ===== старт =====
(function start() {
  if (CRM) { rebuild(); crmStart(); return; }
  try { const last = localStorage.getItem('kc-last'), j = last && localStorage.getItem('kc-' + last); if (j) { pr = JSON.parse(j); pid = last; } } catch (e) {}
  rebuild();
})();
(async () => {
  const c = window.claude; if (!c || !c.use) return;
  c.use('downloads').then(d => { st.dl = d; }).catch(() => {});
  c.use('desktop').then(async d => {
    st.desk = d; if (!d) return;
    try { const r = d.app?.dock?.setIcon?.(icon()); r && r.catch && r.catch(() => {}); } catch (e) {}
    if (!d.fs && d.install) { const s = await d.install.state().catch(() => 'unavailable'); const b = $('bInstall'); if (s === 'available' || (s === 'installed' && d.install.open)) { b.hidden = false; b.textContent = s === 'installed' ? 'Открыть приложение' : 'На Mac'; b.title = s === 'installed' ? 'Открыть установленное приложение' : 'Установить как приложение для Mac'; b.onclick = () => d.install[s === 'installed' ? 'open' : 'request']().catch(() => {}); } }
  }).catch(() => {});
  try { const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (db && user) { st.db = db; st.uid = await user.id(); if (!st.uid) { st.db = null; return; } if (!localStorage.getItem('kc-last')) { const l = await listProjects(); if (l.length) { const p = await loadProject(l[0].id); if (p) { pr = p; pid = l[0].id; rebuild(); } } } } } catch (e) {}
})();
function icon() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#2a2723'; g.beginPath(); g.roundRect(8, 8, 240, 240, 52); g.fill();
  const lay = ['#e9d4a8', '#d6b885', '#e9d4a8', '#caa671', '#e9d4a8'];
  for (let i = 0; i < 5; i++) { g.fillStyle = lay[i]; g.fillRect(52, 70 + i * 6, 152, 6); }
  g.fillStyle = '#f2eee6'; g.fillRect(52, 100, 74, 92); g.fillRect(130, 100, 74, 92);
  g.fillStyle = '#c9a06b'; for (const x of [89, 167]) { g.beginPath(); g.arc(x, 118, 8, 0, 7); g.fill(); }
  return cv.toDataURL('image/png');
}
