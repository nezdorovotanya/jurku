/* Сборка производственной модели кухни из раскладки конфигуратора */
(function (root) {
'use strict';
const C = root.KPROD_CORE, { K, part, hole, pocket, cut, cabinet, hw, confirmat, confPos, carcass, partition, front, drawerBox, r1 } = C;
const mm = v => Math.round(v * 1000 * 10) / 10;

function buildKitchen(s, P, plan) {
  const T = s.tech || {}, kor = s.handles === 'korushka', gapH = s.handles === 'gap';
  const fT = s.finish === 'lino' ? 17 : 15, upFin = s.tone !== 'two' ? s.finish : (s.finishUp || s.finish), fTU = upFin === 'lino' ? 17 : 15;
  const uTop = s.uppers === 'ceiling' ? K.uTopCeil : K.uTop, A = mm(P.A), B = mm(P.B);
  const M = { cabs: [], warn: [], notes: [], plinths: [], tops: [], misc: [], s, P, uTop, fT, fTU, A, B };
  let n = { low: 0, up: 0, tall: 0, isl: 0, misc: 0, Т: 0, Ц: 0, С: 0 };
  const runName = { main: 'Основная линия', left: 'Левая линия', right: 'Правая линия', island: 'Остров', islandB: 'Остров, обратная сторона', tower: 'Колонны с техникой' };
  const H = K.H, D = K.D, t = K.t;
  const handleKind = s.handles || 'grip';
  // ручка: на дверцах — по стороне, противоположной петле; на ящиках — по центру
  const doorHandle = (hinge, edge) => handleKind === 'gap' ? { kind: 'gap', edge } : handleKind === 'korushka' ? { kind: 'korushka', edge } : { kind: 'grip', side: hinge === 'L' ? 'R' : 'L', edge };
  const centerHandle = edge => handleKind === 'gap' ? { kind: 'gap', edge } : handleKind === 'korushka' ? { kind: 'korushka', edge } : { kind: 'grip', side: 'C', edge };
  // зазоры фасада; при щель-ручке фасад короче на 30 мм со стороны ручки
  const fy = (y0, y1, h) => { let a = y0 + K.gap, b = y1 - K.gap; if (h && h.kind === 'gap') { if (h.edge === 'bottom') a += K.slot; else b -= K.slot; } return [r1(a), r1(b)]; };

  function newCab(o) { const c = cabinet(o); M.cabs.push(c); return c; }

  // ---------- нижний модуль ----------
  // cells: ячейки ящиков [{y0, deepH, front:[fy0,fy1] (для фасада ящика) | plank:[py0,py1]}]
  // Ячейки ящиков — одна сетка на всю кухню: нижняя от дна, верхняя от 360 мм; в каждой ящик 200 и внутренний 75
  const POS = ['нижний', 'верхний'];
  function drawerStack(cab, Pc, x0, x1, cells, o) {
    let prevTop = null; const out = [];
    cells.forEach((c, i) => {
      const base = i === 0 ? Pc.inner.y0 : Math.max(prevTop + K.topClr, c.y0);
      const deepB = base + K.runBase, limit = (i < cells.length - 1 ? cells[i + 1].y0 : Pc.inner.y1) - K.topClr;
      const zfDeep = o.plank ? D - 20 - K.t : D - K.frontSet;   // за дверцей 20 мм — место для пальцев в отверстии-ручке
      const nm = `${o.label} ${POS[i] || i + 1}${o.suffix || ''}`;
      const dd = drawerBox(cab, nm, x0, x1, deepB, c.deepH, zfDeep, { kind: 'deep', zMin: Pc.inner.zb });
      let top = deepB + c.deepH;
      if (o.plank) {   // планка-фасад из дуба на коробе ящика за дверцей
        const [py0, py1] = c.plank;
        const pl = part(cab, `${nm}: фасад-планка`, [dd.x0, py0, zfDeep, dd.x1, py1, zfDeep + K.t], 'z', -1, { mat: 'oak15', shop: 'join', role: 'plank' });
        // за дверцей у обоих ящиков выемка-ручка сверху, одинаковая с внутренним ящиком
        { const cx = (dd.x0 + dd.x1) / 2, w = K.trayNotchW, d = K.trayNotchH; cut(pl, [cx - w / 2, py1 - d, zfDeep, cx + w / 2, py1, zfDeep + K.t], `выемка-ручка сверху ${w} × ${d}, внутренние углы R10, кромки скруглить R2`, 'cnc'); }
        pl.notes.push('Крепится к передней стенке короба 4 шурупами 4 × 25 изнутри');
        dd.plank = pl;
      }
      // внутренний ящик над ящиком: на своих направляющих, отодвинут от кромки
      const trayB = top + K.topClr, trayS = trayB + K.runBase, th = Math.min(K.trayH, limit - trayS);
      if (th >= 55) {
        const zfT = o.plank ? zfDeep - 3 : D - K.traySet;
        drawerBox(cab, `Внутренний ящик ${POS[i] || i + 1}${o.plank ? ' за дверцей' : ''}${o.suffix || ''}`, x0, x1, trayS, r1(th), zfT, { kind: 'tray', slot: true, zMin: Pc.inner.zb });
        top = trayS + th;
      } else cab.notes.push(`${nm}: внутренний ящик не помещается по высоте`);
      prevTop = top; out.push(dd);
    });
    return out;
  }
  // проставки 30 мм под направляющие внутренних ящиков за дверцами (две полосы фанеры 15 мм на клею)
  function spacers(cab, Pc, xL, xR, bases, NL) {
    for (const yb of bases) for (const [xa, side] of [[xL, 1], [xR, -1]]) {
      if (xa === null) continue;
      const x0 = side > 0 ? xa : xa - K.spacer, zf = D - 3, zb = Math.max(zf - (NL || K.NL), Pc.inner.zb + 1);
      for (let k = 0; k < 2; k++) {
        const b = [x0 + k * 15, yb, zb, x0 + (k + 1) * 15, yb + 40, zf];
        const sp = part(cab, `Проставка под направляющую (слой ${k + 1})`, b, 'x', side, { role: 'spacer' });
        
      }
    }
  }

  function lowModule(m, run, idx, uOff, opt = {}) {
    const W = mm(m.u1 - m.u0), type = m.type, id = (opt.prefix || 'Н') + (++n[opt.cnt || 'low']);
    const cab = newCab({ id, name: '', run, u0: mm(m.u0) + (uOff || 0), y0: K.plinth, v0: 0, W, H, D, kind: 'base', type });
    const doors = !['drawers', 'hob', 'oven', 'dw'].includes(type) || (kor && type === 'hob');
    if (type === 'dw') {   // посудомойка: корпуса нет, фасад вешается на дверь машины
      cab.kind = 'dw'; cab.name = 'Посудомоечная машина 600, встраиваемая — только фасад';
      const h = centerHandle('top'), [a, b] = fy(0, H, h);
      const f = front(cab, 'Фасад на посудомойку', K.gap, W - K.gap, a, b, D, { T: fT, handle: h, kind: 'dw' });
      f.notes.push('Крепление к двери машины — по шаблону из инструкции посудомойки (отверстия не сверлить заранее)');
      cab.notes.push('Ниша 600 × 820 от пола, без цоколя и рамы. Боковины соседних модулей закрыть пароизоляционной лентой');
      cab.env.push({ name: 'посудомойка', box: [0, 0, 0, W, H, D - 5], appl: true }, { name: 'посудомойка, низ', box: [0, -K.plinth, 0, W, 0, D - K.frameRecess - 10], appl: true });
      cab.notes.push('Лицевая планка цоколя перед машиной — отдельная деталь, подрезать по инструкции машины');
      return cab;
    }
    let Pc;
    if (type === 'oven') {
      cab.name = 'Ниша под духовой шкаф 600';
      Pc = carcass(cab, { W, H, D, top: 'none', back: false });
      const sh = part(cab, 'Полка под духовку', [K.rab + 0 * 1, 105, 0, W - K.rab, 120, D], 'y', 1, { role: 'shelf' });
      sh.box[0] = t; sh.box[3] = W - t;   // между боковинами встык
      for (const z of confPos(0, D)) { confirmat(Pc.L, sh, [0, 112.5, z], [1, 0, 0]); confirmat(Pc.R, sh, [W, 112.5, z], [-1, 0, 0]); }
      const tie = part(cab, 'Стяжка задняя', [t, t, 0, W - t, 105, t], 'z', 1, { role: 'rail' });
      for (const y of [t + 22, 105 - 22]) { confirmat(Pc.L, tie, [0, y, t / 2], [1, 0, 0]); confirmat(Pc.R, tie, [W, y, t / 2], [-1, 0, 0]); }
      const h = null, [a, b] = fy(0, 120, h);
      front(cab, 'Планка под духовкой', K.gap, W - K.gap, a, b, D, { T: fT, kind: 'panel' }).notes.push('Глухая: 2 уголка изнутри к полке');
      cab.notes.push('Ниша 560+ × 600 от полки до низа столешницы, без задней стенки — для вентиляции. Сверить с инструкцией духовки');
      cab.env.push({ name: 'духовка', box: [t + 2, 120, 20, W - t - 2, 715, D], appl: true });
      return cab;
    }
    const sinkHob = type === 'sink' || type === 'hob';
    cab.name = { door: 'Дверцы, за ними внутренние ящики', drawers: 'Два ящика, в каждом внутренний', sink: 'Под мойку', hob: kor ? 'Под варочную: дверцы, за ними внутренние ящики' : 'Под варочную: планка и два ящика' }[type] || type;
    Pc = carcass(cab, { W, H, D, top: sinkHob ? 'vrails' : 'rails', frontRailH: type === 'hob' && !kor ? K.hobPanel : 100, frontRailSet: doors && handleKind === 'grip' ? 25 : 0 });
    if (sinkHob) Pc.inner.y1 = Pc.rf.box[1];   // ящики — ниже передней вертикальной царги
    if (type === 'sink') { cab.notes.push('Задняя стенка — вырезы под трубы по месту. Мойка: вырез в столешнице по шаблону мойки'); cab.env.push({ name: 'чаша мойки', box: [Math.max(t, W / 2 - 240), H - 200, 130, Math.min(W - t, W / 2 + 240), H, 490], appl: true }); }
    if (type === 'hob') cab.env.push({ name: 'корпус варочной', box: [Math.max(t, W / 2 - 280), H - 45, 60, Math.min(W - t, W / 2 + 280), H, 540], appl: true });
    if (doors) {
      const two = W > (kor ? 900 : 650), leaves = two ? [[0, W / 2], [W / 2, W]] : [[0, W]];
      // петли: как в конфигураторе
      const hingeOf = (k, a, b) => {
        if (kor) return two ? 'R' : (m.hingeAt === 'L' ? 'L' : 'R');
        if (two) return k === 0 ? (m.hingeAt === 'R' ? 'R' : 'L') : (m.hingeAt === 'L' ? 'L' : 'R');
        return m.hingeAt || (idx % 2 ? 'R' : 'L');
      };
      const hs = leaves.map(([a, b], k) => hingeOf(k, a, b));
      const needPart = two && (hs[0] === 'R' || hs[1] === 'L' || type !== 'sink');
      const pr = needPart ? partition(cab, Pc, W / 2, { H, D }) : null;
      if (type !== 'sink') {
        // внутренние ящики: по колонне на створку, проставки 30 мм с обеих сторон колонны (петля выступает от опоры на 24,5 мм)
        leaves.forEach(([a, b], k) => {
          const xL = a === 0 ? t : W / 2 + t / 2, xR = b === W ? W - t : W / 2 - t / 2, sL = xL + K.spacer, sR = xR - K.spacer;
          // та же сетка, что у модулей с ящиками; под варочной с «Корюшкой» верхний ящик ниже — над ним вертикальная царга
          const up = Math.min(K.deepH, Math.floor(((Pc.inner.y1 - K.topClr) - K.trayH - K.runBase - K.topClr - (K.split + K.runBase)) / 5) * 5);
          const cells = [{ y0: t, deepH: K.deepH, plank: [t + 5, K.split - 5] }, { y0: K.split, deepH: up, plank: [K.split + 5, Math.min(H - 25, Pc.inner.y1 - 10)] }];
          drawerStack(cab, Pc, sL, sR, cells, { label: 'Ящик за дверцей', suffix: two ? (k ? ', правая створка' : ', левая створка') : '', plank: true });
          { const ds = cab.drawers.filter(d => d.x0 >= sL - 1 && d.x1 <= sR + 1); spacers(cab, Pc, xL, xR, ds.map(d => d.base), Math.max(...ds.map(d => d.NL))); }
        });
      }
      // петли: ближе всего к 100 мм от торцов двери, но планка (±25 мм) не должна попасть на проставку или под царгу
      const busy = cab.parts.filter(p => p.role === 'spacer').map(p => [p.box[1], p.box[4]]).concat(Pc.rf && Pc.rf.tax === 'z' ? [[Pc.rf.box[1], H]] : []);
      const free = y => busy.every(([a, c]) => y + 25 + 2 <= a || y - 25 - 2 >= c);
      const pick = (want, lo, hi) => { for (let d = 0; d <= 120; d++) for (const y of [want - d, want + d]) if (y >= lo && y <= hi && free(y)) return y; return null; };
      leaves.forEach(([a, b], k) => {
        const hg = hs[k], h = doorHandle(hg, 'top'), [y0, y1] = fy(0, H, h);
        const host = hg === 'L' ? (a === 0 ? Pc.L : pr) : (b === W ? Pc.R : pr);
        const yb = pick(y0 + 100, y0 + 50, y0 + 220), yt = pick(y1 - 100, y1 - 220, y1 - 50);
        if (yb == null || yt == null) M.warn.push(`${id}: не нашлось места для петель`);
        front(cab, leaves.length > 1 ? `Дверца ${k ? 'правая' : 'левая'}` : 'Дверца', a + K.gap, b - K.gap, y0, y1, D, { T: fT, hinge: hg, hingeHost: host, handle: h, kind: 'door', korAt: kor && hg === 'L' ? 'R' : 'L', hingeY: [yb ?? y0 + 100, yt ?? y1 - 100] });
      });
    } else if (type === 'drawers' || type === 'hob') {
      const cellsF = type === 'drawers' ? [[0, K.split, K.deepH], [K.split, H, K.deepH]] : [[0, K.hobSplit, K.hobDeep], [K.hobSplit, H - K.hobPanel, K.hobDeep]];
      cellsF.forEach(([a, b], k) => { const h = centerHandle('top'), [y0, y1] = fy(a, b, h); front(cab, `Фасад ящика ${k ? 'верхнего' : 'нижнего'}`, K.gap, W - K.gap, y0, y1, D, { T: fT, handle: h, kind: 'drawer' }); });
      if (type === 'hob') { const h = centerHandle('top'), [y0, y1] = fy(H - K.hobPanel, H, h); const f = front(cab, 'Планка под варочной (глухая)', K.gap, W - K.gap, y0, y1, D, { T: fT, handle: h, kind: 'panel' }); f.notes.push('Глухая: 4 шурупа 3,5 × 25 изнутри через переднюю царгу' + (h && h.kind === 'grip' ? '; отверстие декоративное, как на ящиках' : '')); }
      drawerStack(cab, Pc, t, W - t, cellsF.map(([a, b, dh]) => ({ y0: a === 0 ? 15 : a, deepH: dh })), { label: 'Ящик' });
      cab.notes.push('Фасады ящиков крепятся к передней стенке короба 4 шурупами 4 × 25 изнутри');
    }
    return cab;
  }

  // глухой угловой модуль низа (под соседней линией) и проставка у доборной планки
  function blindLow(run, u0, W, fill, stileX) {
    const cab = newCab({ id: 'Н' + (++n.low), name: 'Угловой глухой (доступа нет)', run, u0, y0: K.plinth, v0: 0, W, H, D, kind: 'base', type: 'blind' });
    const Pc = carcass(cab, { W, H, D, top: 'rails' });
    const xs = stileX, st = part(cab, 'Стойка под доборную планку', [xs, t, D - 80, xs + t, H - t, D], 'x', 1, { role: 'stile' });
    for (const z of [D - 60, D - 20]) confirmat(Pc.bot, st, [xs + t / 2, 0, z], [0, 1, 0]);
    confirmat(Pc.rf, st, [xs + t / 2, H, D - 40], [0, -1, 0]);
    const f = front(cab, 'Доборная планка', fill[0], fill[1], K.gap, H - K.gap, D, { T: fT, kind: 'filler' });
    f.notes.push('Крепится шурупами 3,5 × 25 изнутри через стойку');
    return cab;
  }
  function spacerLow(run, u0, W, fillLocal) {
    const cab = newCab({ id: 'Н' + (++n.low), name: 'Проставка у угла', run, u0, y0: K.plinth, v0: 0, W, H, D, kind: 'base', type: 'spacer' });
    carcass(cab, { W, H, D, top: 'rails', back: false });
    const f = front(cab, 'Доборная планка', fillLocal[0], fillLocal[1], K.gap, H - K.gap, D, { T: fT, kind: 'filler' });
    f.notes.push('Крепится шурупами 3,5 × 25 изнутри через боковину проставки');
    return cab;
  }

  // ---------- навесной модуль ----------
  function wallCab(run, u0, W, Hh, leaves, o = {}) {
    const id = 'В' + (++n.up), Dd = K.UD;
    const cab = newCab({ id, name: o.name || 'Навесной, дверцы', run, u0, y0: K.uY0, v0: 0, W, H: Hh, D: Dd, kind: 'wall', type: o.type || 'door' });
    const Pc = carcass(cab, { W, H: Hh, D: Dd, top: 'panel', backSet: K.backSetUp });
    // полки на полкодержателях Ø5: ряды по 5 отверстий через 32
    const ns = o.blind ? 0 : (Hh > 900 ? 2 : 1), zf = Dd - K.pinSet, zb = K.backSetUp + K.grooveW + K.pinSet;
    for (let k = 1; k <= ns; k++) {
      const ys = r1(Hh * k / (ns + 1));
      const sh = part(cab, 'Полка', [t + 1, ys, K.backSetUp + K.grooveW + 3, W - t - 1, ys + t, Dd - 3], 'y', 1, { role: 'shelf' });
      sh.notes.push('Съёмная, на 4 полкодержателях Ø5');
      for (const dy of [-64, -32, 0, 32, 64]) for (const z of [zf, zb]) { hole(Pc.L, [t, ys + dy - 0.0, z], [-1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); hole(Pc.R, [W - t, ys + dy, z], [1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); }
      hw(cab, 'pin5', 'Полкодержатель Ø5', 4);
    }
    leaves.forEach((lf, k) => {
      const h = doorHandle(lf.hinge, 'bottom'), [y0, y1] = fy(0, Hh, h), host = lf.hinge === 'L' ? Pc.L : Pc.R;
      front(cab, leaves.length > 1 ? `Дверца ${k ? 'правая' : 'левая'}` : 'Дверца', lf.a + K.gap, lf.b - K.gap, y0, y1, Dd, { T: fTU, hinge: o.blind ? null : lf.hinge, hingeHost: host, handle: o.blind ? null : h, kind: 'door', up: true, korAt: kor && lf.hinge === 'L' ? 'R' : 'L' });
    });
    hw(cab, 'Camar806', 'Навес регулируемый Camar 806 (левый + правый)', 1, 'монтаж по инструкции Camar, за задней стенкой (отступ 20 мм)');
    cab.notes.push('Задняя стенка в пазу в 20 мм от задней кромки: за ней навесы и шина. Навесы ставятся при сборке по инструкции Camar');
    if (o.type === 'hood') { cab.name = 'Навесной со встроенной вытяжкой'; cab.notes.push('Вырезы в дне и полке под вытяжку и воздуховод — по шаблону выбранной вытяжки, до сборки'); M.warn.push(`${id}: вырез под вытяжку не задан — нужна модель вытяжки`); }
    return cab;
  }
  function blindWall(run, u0, W, fill, stileX, Hh) {
    const cab = newCab({ id: 'В' + (++n.up), name: 'Навесной угловой глухой', run, u0, y0: K.uY0, v0: 0, W, H: Hh, D: K.UD, kind: 'wall', type: 'blind' });
    const Pc = carcass(cab, { W, H: Hh, D: K.UD, top: 'panel', backSet: K.backSetUp });
    const xs = stileX, st = part(cab, 'Стойка под доборную планку', [xs, t, K.UD - 60, xs + t, Hh - t, K.UD], 'x', 1, { role: 'stile' });
    confirmat(Pc.bot, st, [xs + t / 2, 0, K.UD - 30], [0, 1, 0]); confirmat(Pc.top, st, [xs + t / 2, Hh, K.UD - 30], [0, -1, 0]);
    front(cab, 'Доборная планка', fill[0], fill[1], K.gap, Hh - K.gap, K.UD, { T: fTU, kind: 'filler', up: true });
    hw(cab, 'Camar806', 'Навес регулируемый Camar 806 (левый + правый)', 1);
    return cab;
  }

  // ---------- линии ----------
  const leg = P.leg, isU = P.isU;
  for (const r of Object.values(P.runs)) {
    const id = r.id;
    // нижние
    r.mods.forEach((m, i) => lowModule(m, id, i));
    // угол: глухой модуль на основной линии и проставка на боковой
    const fw = mm(plan.KC - plan.KD);   // ширина доборной планки в углу, 70
    if (id === 'main' && leg) { const W = mm(r.mods.length ? r.mods[0].u0 : plan.KC); blindLow('main', 0, W, [W - fw, W - K.gap], W - fw); }
    if (id === 'main' && isU) { const a = mm(r.mods.length ? r.mods[r.mods.length - 1].u1 : P.A - plan.KC), W = r1(A - a); blindLow('main', a, W, [K.gap, fw], fw - t); }
    if (id === 'left') { const a = mm(r.mods.length ? r.mods[r.mods.length - 1].u1 : 0), b = B - mm(plan.KD) + 20; spacerLow('left', a, r1(b - a), [K.gap, mm(plan.KC - plan.KD)]); }
    if (id === 'right') { const b = mm(r.mods.length ? r.mods[0].u0 : 0.65), a = mm(plan.KD) - 20; spacerLow('right', a, r1(b - a), [r1(b - a) - mm(plan.KC - plan.KD), r1(b - a) - K.gap]); }
    // высокие пеналы в линии
    for (const tl of r.talls) tallCab(id, mm(tl.u0), tl.kind, r.free === 'a' ? 'R' : 'L');
    // верхние
    if (r.up && r.up.length) upperRun(r);
  }

  function upperRun(r) {
    const Hh = uTop - K.uY0, id = r.id, nL = (s.noUp || []).includes('left'), nR = (s.noUp || []).includes('right');
    const korSegs = u => { const ed = []; for (const m of r.mods) { ed.push(m.u0, m.u1); if (m.u1 - m.u0 > 0.9) ed.push((m.u0 + m.u1) / 2); }
      const e = ed.filter(x => x > u.u0 + 0.2 && x < u.u1 - 0.2).sort((p, q) => p - q), pts = [u.u0, ...e, u.u1], sg = [];
      for (let k = 0; k < pts.length - 1; k++) if (pts[k + 1] - pts[k] > 0.01) sg.push([pts[k], pts[k + 1]]);
      return sg.length === 1 && u.u1 - u.u0 > 0.9 ? [[u.u0, (u.u0 + u.u1) / 2], [(u.u0 + u.u1) / 2, u.u1]] : sg; };
    r.up.forEach((m, i) => {
      if (m.type === 'open') return;
      const u0 = mm(m.u0), W = mm(m.u1 - m.u0);
      if (kor) {   // «Корюшка»: петли всегда справа — каждая створка в своём корпусе, иначе петле не на что опереться
        const sg = korSegs(m);
        sg.forEach(([a, b], k) => { const hg = m.hingeAt === 'L' && k === sg.length - 1 ? 'L' : 'R';
          wallCab(id, mm(a), mm(b - a), Hh, [{ a: 0, b: mm(b - a), hinge: hg }], { type: m.type === 'hood' ? 'hood' : 'door' }); });
        return;
      }
      let leaves;
      if (W > 650) { leaves = [{ a: 0, b: W / 2, hinge: m.hingeAt === 'R' ? 'R' : 'L' }, { a: W / 2, b: W, hinge: m.hingeAt === 'L' ? 'L' : 'R' }];
        if (leaves[0].hinge === 'R' || leaves[1].hinge === 'L') { // обе створки в одну сторону: делим на два корпуса
          leaves.forEach(lf => wallCab(id, u0 + lf.a, r1(lf.b - lf.a), Hh, [{ a: 0, b: r1(lf.b - lf.a), hinge: lf.hinge }], { type: m.type }));
          return; } }
      else leaves = [{ a: 0, b: W, hinge: m.hingeAt || (i % 2 ? 'R' : 'L') }];
      wallCab(id, u0, W, Hh, leaves, { type: m.type });
    });
    // глухие углы верха
    const UDm = mm(plan.UD), UCm = mm(plan.UC);
    if (id === 'main' && leg && !nL) blindWall('main', 0, UCm, [UDm, UCm - K.gap], UDm, Hh);
    if (id === 'main' && isU && !nR) blindWall('main', A - UCm, UCm, [K.gap, UCm - UDm], UCm - UDm - t, Hh);
    if (id === 'left') { const a = mm(r.up[r.up.length - 1].u1), b = B - UDm + 20; const c = newCab({ id: 'В' + (++n.up), name: 'Проставка у угла (верх)', run: 'left', u0: a, y0: K.uY0, v0: 0, W: r1(b - a), H: Hh, D: K.UD, kind: 'wall', type: 'spacer' });
      carcass(c, { W: r1(b - a), H: Hh, D: K.UD, top: 'panel', back: false }); front(c, 'Доборная планка', K.gap, UCm - UDm, K.gap, Hh - K.gap, K.UD, { T: fTU, kind: 'filler', up: true }); }
    if (id === 'right') { const b = mm(r.up[0].u0), a = UDm - 20; const c = newCab({ id: 'В' + (++n.up), name: 'Проставка у угла (верх)', run: 'right', u0: a, y0: K.uY0, v0: 0, W: r1(b - a), H: Hh, D: K.UD, kind: 'wall', type: 'spacer' });
      carcass(c, { W: r1(b - a), H: Hh, D: K.UD, top: 'panel', back: false }); front(c, 'Доборная планка', r1(b - a) - (UCm - UDm), r1(b - a) - K.gap, K.gap, Hh - K.gap, K.UD, { T: fTU, kind: 'filler', up: true }); }
  }

  // ---------- пенал (холодильник / кладовая) ----------
  function tallCab(run, u0, kind, hinge, o = {}) {
    const Ht = uTop - K.plinth, W = 600, id = (o.prefix || 'П') + (++n.tall);
    const cab = newCab({ id, name: kind === 'fridge' ? 'Пенал под встроенный холодильник' : 'Пенал-кладовая', run, u0, y0: K.plinth, v0: 0, W, H: Ht, D, kind: 'tall', type: kind });
    const Pc = carcass(cab, { W, H: Ht, D, top: 'panel', back: kind !== 'fridge' });
    const brk = kind === 'fridge' ? [0, H, Ht] : [0, K.pantrySplit, Ht];
    // неподвижная полка: у холодильника — над нишей 1770, у кладовой — на границе фасадов
    const fy0 = kind === 'fridge' ? t + K.fridgeNiche : brk[1] - t / 2;
    const sh = part(cab, 'Полка неподвижная', [t, fy0, kind === 'fridge' ? 0 : K.backSet + K.grooveW, W - t, fy0 + t, D], 'y', 1, { role: 'shelf' });
    for (const z of confPos(sh.box[2], D)) { confirmat(Pc.L, sh, [0, fy0 + t / 2, z], [1, 0, 0]); confirmat(Pc.R, sh, [W, fy0 + t / 2, z], [-1, 0, 0]); }
    for (let k = 0; k < brk.length - 1; k++) {
      const up = k > 0, hg = kor ? 'R' : hinge, h = k === 0 ? doorHandle(hg, 'top') : (k === 1 || kor ? doorHandle(hg, 'bottom') : null);
      const [y0, y1] = fy(brk[k], brk[k + 1], h);
      if (kind === 'fridge') { const f = front(cab, k ? 'Фасад холодильной камеры' : 'Фасад морозильника', K.gap, W - K.gap, y0, y1, D, { T: up ? fTU : fT, handle: h, kind: 'appl', up }); f.notes.push('Крепится к двери холодильника — по шаблону из инструкции (петли Blum не нужны)'); }
      else front(cab, k ? 'Дверца верхняя' : 'Дверца нижняя', K.gap, W - K.gap, y0, y1, D, { T: up ? fTU : fT, hinge: hg, hingeHost: hg === 'L' ? Pc.L : Pc.R, handle: h, kind: 'door', up });
    }
    if (kind === 'fridge') { cab.notes.push('Ниша 560 × 1770 от дна по спецификации — сверить с инструкцией холодильника. Задней стенки нет — вентиляция. Над нишей глухая зона: верхний фасад на двери холодильника её закрывает'); cab.env.push({ name: 'холодильник', box: [t + 2, t, 20, W - t - 2, t + K.fridgeNiche, D - 4], appl: true }); }
    else { // полки кладовой
      const HYs = cab.fronts.flatMap(f => C.hingeYs(f.box[1], f.box[4]));
      for (const [a, b] of [[t, fy0], [fy0 + t, Ht - t]]) { const n2 = Math.max(1, Math.round((b - a) / 350) - 1); for (let k = 1; k <= n2; k++) { const y00 = r1(a + (b - a) * k / (n2 + 1)), ys = [0, 96, -96, 192, -192].map(d => y00 + d).find(y => !HYs.some(h => Math.abs(h - y) < 90) && y > a + 70 && y < b - 70) ?? y00; const pp = part(cab, 'Полка', [t + 1, ys, K.backSet + K.grooveW + 3, W - t - 1, ys + t, D - 3], 'y', 1, { role: 'shelf' }); pp.notes.push('Съёмная, на 4 полкодержателях Ø5');
        for (const dy of [-32, 0, 32]) for (const z of [D - K.pinSet, K.backSet + K.grooveW + K.pinSet]) { hole(Pc.L, [t, ys + dy, z], [-1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); hole(Pc.R, [W - t, ys + dy, z], [1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); }
        hw(cab, 'pin5', 'Полкодержатель Ø5', 4); } } }
    return cab;
  }

  // ---------- колонны с техникой ----------
  if (P.tower) {
    const tw = P.tower, Ht = uTop - K.plinth, sideB = (s.towerSide || 'b') === 'b';
    tw.cols.forEach((c, i) => {
      const u0 = mm(tw.u0) + i * 600, W = 600, hx = (tw.run === 'main' ? sideB : tw.run === 'right') ? 'R' : 'L', hinge = kor ? 'R' : (hx === 'R' ? 'L' : 'R');
      const id = 'К' + (i + 1), cab = newCab({ id, run: tw.run, u0, y0: K.plinth, v0: 0, W, H: Ht, D, kind: 'tall', type: 'tower-' + c.kind });
      if (c.kind === 'fridge') { M.cabs.pop(); n.tall; const cc = tallCab(tw.run, u0, 'fridge', hinge, { prefix: 'К' }); cc.id = id; return; }
      const dwc = c.kind === 'dw';
      if (dwc) { cab.y0 = 0; cab.H = Ht + K.plinth; }
      const HH = cab.H, Pc = carcass(cab, dwc ? { W, H: HH, D, top: 'panel', back: true, bottom: false, backFrom: 820 - K.grooveZ + 1 } : { W, H: HH, D, top: 'panel', back: true });
      const o0 = dwc ? K.plinth : 0;   // отметки фасадов от низа корпуса
      const zone = (y, name) => { const sh = part(cab, name || 'Полка неподвижная', [t, y - t, K.backSet + K.grooveW, W - t, y, D], 'y', 1, { role: 'shelf' }); for (const z of confPos(sh.box[2], D)) { confirmat(Pc.L, sh, [0, y - t / 2, z], [1, 0, 0]); confirmat(Pc.R, sh, [W, y - t / 2, z], [-1, 0, 0]); } return sh; };
      const door = (y0, y1, edge, nm) => { const h = doorHandle(hinge, edge), [a, b] = fy(y0, y1, h); return front(cab, nm, K.gap, W - K.gap, a, b, D, { T: y0 + o0 > 1100 ? fTU : fT, hinge, hingeHost: hinge === 'L' ? Pc.L : Pc.R, handle: h, kind: 'door', up: y0 + o0 > 1100 }); };
      const panel = (y0, y1, nm) => { const [a, b] = fy(y0, y1, null); const f = front(cab, nm, K.gap, W - K.gap, a, b, D, { T: fT, kind: 'panel' }); f.notes.push('Тёмная, NCS S 8502-B; глухая, крепится к полке уголками'); return f; };
      const z82 = 820 - K.plinth + o0, z145 = 1450 - K.plinth + o0, top = HH;
      if (dwc) {
        cab.name = 'Колонна: посудомойка внизу, шкафы выше';
        // низ без дна: машина стоит на полу. Дно корпуса — выше машины
        const h = centerHandle('top'), [a, b] = fy(K.plinth, 820, h);
        const f = front(cab, 'Фасад на посудомойку', K.gap, W - K.gap, a, b, D, { T: fT, handle: h, kind: 'dw' }); f.notes.push('Крепление к двери машины по шаблону');
        cab.env.push({ name: 'посудомойка', box: [t, K.plinth, 0, W - t, 818 - t, D - 5], appl: true }, { name: 'посудомойка, низ', box: [t, 0, 0, W - t, K.plinth, D - K.frameRecess - 10], appl: true });
        cab.notes.push('Корпус без дна: машина стоит на полу. Внизу боковины крепить к полу и соседним колоннам уголками. Задняя стенка — только выше машины');
        const db = zone(z82, 'Полка над посудомойкой'); db.box[2] = 0; pocket(db, [t, z82 - K.grooveZ, K.backSet, W - t, z82, K.backSet + K.grooveW], 'паз под заднюю стенку 6,5 × 7, сквозной'); door(z82, z145, 'bottom', 'Дверца средняя'); zone(z145); door(z145, top, 'bottom', 'Дверца верхняя');
      } else {
        cab.name = c.oven ? 'Колонна с духовкой' : c.micro ? 'Колонна с микроволновкой' : 'Колонна';
        if (s.drawers === 'all' && !kor) { [[0, 360], [360, 720]].forEach(([a, b], k) => { const h = centerHandle('top'), [y0, y1] = fy(a, b, h); front(cab, `Фасад ящика ${k ? 'верхнего' : 'нижнего'}`, K.gap, W - K.gap, y0, y1, D, { T: fT, handle: h, kind: 'drawer' }); });
          drawerStack(cab, Pc, t, W - t, [{ y0: 15, deepH: 200 }, { y0: 360, deepH: 200 }], { label: 'Ящик' }); }
        else { door(0, 720, 'top', 'Дверца нижняя'); zone(360 + t / 2, 'Полка неподвижная'); }
        zone(720 + t / 2 + 0, 'Полка под технику');
        if (c.oven) { cab.env.push({ name: 'духовка', box: [t + 2, 727.5, 20, W - t - 2, 727.5 + 596, D], appl: true }); panel(1316, 1350, 'Планка над духовкой'); }
        else if (c.micro) { cab.env.push({ name: 'микроволновка', box: [t + 2, 727.5, 20, W - t - 2, 727.5 + 380, D], appl: true }); panel(1100, 1350, 'Панель над микроволновкой'); }
        else door(720, 1350, 'bottom', 'Дверца средняя');
        zone(1350 + t / 2); door(1350, top, 'bottom', 'Дверца верхняя');
        if (c.oven || c.micro) cab.notes.push('Ниша техники — сверить с инструкцией. Вырез для вентиляции в задней стенке за техникой — по инструкции');
      }
    });
    M.notes.push('Колонны с техникой: по бокам блока — панели во всю высоту в цвет фасадов');
  }

  // ---------- остров ----------
  if (P.island) {
    const il = P.island;
    il.mods.forEach((m, i) => lowModule(m, 'island', i, 0, { prefix: 'О', cnt: 'isl' }));
    if (il.style === 'std') {
      const I = mm(il.len), nb = Math.max(1, Math.round(il.len / 0.6)), bd = mm(0.9 - plan.KD - 0.02);
      for (let k = 0; k < nb; k++) {
        const u0 = r1(I * k / nb), W = r1(r1(I * (k + 1) / nb) - u0), cab = newCab({ id: 'О' + (++n.isl), name: 'Остров, обратная сторона: дверцы', run: 'islandB', u0, y0: K.plinth, v0: 0, W, H, D: bd, kind: 'base', type: 'door' });
        const Pc = carcass(cab, { W, H, D: bd, top: 'rails' });
        const two = W > 650, lv = two ? [[0, W / 2, 'L'], [W / 2, W, 'R']] : [[0, W, k % 2 ? 'R' : 'L']];
        for (const [a, b, hg] of lv) { const h = doorHandle(hg, 'top'), [y0, y1] = fy(0, H, h); front(cab, 'Дверца', a + K.gap, b - K.gap, y0, y1, bd, { T: fT, hinge: hg, hingeHost: hg === 'L' ? Pc.L : Pc.R, handle: h, kind: 'door' }); }
        const ys = r1(H / 2), sh = part(cab, 'Полка', [t + 1, ys, K.backSet + K.grooveW + 3, W - t - 1, ys + t, bd - 3], 'y', 1, { role: 'shelf' });
        for (const z of [bd - K.pinSet, K.backSet + K.grooveW + K.pinSet]) for (const dy of [-32, 0, 32]) { hole(Pc.L, [t, ys + dy, z], [-1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); hole(Pc.R, [W - t, ys + dy, z], [1, 0, 0], K.pinD, K.pinZ, 'полкодержатель Ø5 × 10'); }
        hw(cab, 'pin5', 'Полкодержатель Ø5', 4);
      }
    }
  }

  // ---------- торцевые панели ----------
  const sideMat = 'frontL';
  function endPanel(run, u, dir, y0, Hp, Dp, up, name) {
    const Tt = up ? fTU : fT, u0 = dir < 0 ? u - Tt : u;
    const cab = newCab({ id: 'Т' + (++n.Т), name: name || 'Торцевая панель', run, u0, y0, v0: 0, W: Tt, H: Hp, D: Dp, kind: 'panel', type: 'end' });
    const p = part(cab, name || 'Торцевая панель', [0, 0, 0, Tt, Hp, Dp], 'x', dir < 0 ? 1 : -1, { mat: up ? 'frontU' : 'frontL', role: 'end' });
    p.notes.push('Крепится к боковине корпуса 4–6 шурупами 4 × 25 изнутри; увеличивает длину на ' + Tt + ' мм');
    return cab;
  }
  for (const r of Object.values(P.runs)) {
    const id = r.id, openA = id === 'left' || (id === 'main' && !leg), openB = id === 'right' || (id === 'main' && !isU);
    const tallA = r.talls.some(tl => tl.u0 < r.lo[0]), tallB = r.talls.some(tl => tl.u0 >= r.lo[1] - 0.01);
    const c0 = mm(r.c[0]), c1 = mm(r.c[1]);
    if (openA) endPanel(id, tallA ? mm(Math.min(...r.talls.map(x => x.u0))) : c0, -1, K.plinth, tallA ? uTop - K.plinth : H, D, false);
    if (openB) endPanel(id, tallB ? mm(Math.max(...r.talls.map(x => x.u0))) + 600 : c1, 1, K.plinth, tallB ? uTop - K.plinth : H, D, false);
    if (r.up && r.up.length && s.uppers !== 'none') {
      const nL = (s.noUp || []).includes('left'), nR = (s.noUp || []).includes('right');
      const ups = M.cabs.filter(c => c.run === id && c.kind === 'wall'), a0 = Math.min(...ups.map(c => c.u0)), a1 = Math.max(...ups.map(c => c.u0 + c.W));
      if ((openA || (id === 'main' && nL)) && !tallA) endPanel(id, a0, -1, K.uY0, uTop - K.uY0, K.UD, true, 'Торцевая панель верха');
      if ((openB || (id === 'main' && nR)) && !tallB) endPanel(id, a1, 1, K.uY0, uTop - K.uY0, K.UD, true, 'Торцевая панель верха');
    }
  }
  if (P.tower) { const tw = P.tower; endPanel(tw.run, mm(tw.u0), -1, 0, uTop, D + 20, false, 'Боковая панель колонн'); endPanel(tw.run, mm(tw.u1), 1, 0, uTop, D + 20, false, 'Боковая панель колонн'); }

  // ---------- цоколь: рама из фанеры 15 мм на регулируемых опорах + лицевая планка ----------
  const FH = K.frameH, FZ = D - K.frameRecess;   // фасадная грань рамы: 485 от стены, планка 15 → 500
  function plinthRun(run, segs, facing, label) {
    segs = segs || [];
    // segs: [[u0,u1,[ribs]]] — участки рамы в координатах линии; facing: [f0,f1] — длина лицевой планки
    // рама из листа 1525: участки не длиннее 1500, стыки — на поперечинах
    const sp = []; for (const [a0, b0, ribs] of segs) { let a = a0; const cand = ribs.filter(x => x > a0 + 50 && x < b0 - 50).sort((p, q) => p - q);
      while (b0 - a > 1500) { const c = cand.filter(x => x - a <= 1500 && x - a >= 300).pop() ?? a + Math.min(1500, (b0 - a) / 2); sp.push([a, c, ribs.filter(x => x > a && x < c)]); a = c; }
      sp.push([a, b0, ribs.filter(x => x > a && x < b0)]); }
    segs = sp;
    segs.forEach(([a, b, ribs], k) => {
      const L = r1(b - a), cab = newCab({ id: 'Ц' + (++n.Ц), name: 'Рама цоколя' + (label ? ', ' + label : ''), run, u0: a, y0: K.footNom, v0: 0, W: L, H: FH, D: FZ, kind: 'plinth', type: 'frame' });
      const rb = part(cab, 'Рама: задний брус', [0, 0, 0, L, FH, t], 'z', 1, { role: 'frail' });
      const rf = part(cab, 'Рама: передний брус', [0, 0, FZ - t, L, FH, FZ], 'z', -1, { role: 'frail' });
      const xs0 = [...new Set([0, ...ribs.map(x => r1(x - a)).filter(x => x > 100 && x < L - 100), L - t])].sort((p, q) => p - q), xs = [];
      for (const x of xs0) if (!xs.length || x - xs[xs.length - 1] >= 100 || x === L - t) { if (x === L - t && xs.length && x - xs[xs.length - 1] < 100) xs.pop(); xs.push(x); }
      xs.forEach((x0, i) => {
        const x = Math.min(Math.max(x0 - (i === 0 || i === xs.length - 1 ? 0 : t / 2), 0), L - t);
        const rib = part(cab, 'Рама: поперечина', [x, 0, t, x + t, FH, FZ - t], 'x', 1, { role: 'rib' });
        for (const [rl, zz] of [[rb, t], [rf, FZ - t]]) for (const y of [20, FH - 20]) { const at = [x + t / 2, y, zz === t ? 0 : FZ], dir = zz === t ? [0, 0, 1] : [0, 0, -1]; confirmat(rl, rib, at, dir); }
        // бобышки под опоры: 60 × 60 × 30 (две полосы фанеры), Ø10 насквозь под футорку М8
        for (const zz of [t, FZ - t - 60]) {
          const bx = x + t <= L - 60 ? x + t : x - 60;
          for (let kk = 0; kk < 2; kk++) { const bo = part(cab, 'Бобышка под опору (слой ' + (kk + 1) + ')', [bx, kk * 15, zz, bx + 60, (kk + 1) * 15, zz + 60], 'y', 1, { role: 'boss' }); hole(bo, [bx + 30, (kk + 1) * 15, zz + 30], [0, -1, 0], 10, 15, 'Ø10 насквозь под футорку М8'); }
          hw(cab, 'foot', 'Опора регулируемая М8 с футоркой, пята Ø30, ход 15–35 мм', 1);
        }
      });
      cab.notes.push('Высота рамы 80 + опора 20 (регулировка 15–35) = 100 мм. Сначала выставить раму по уровню, потом ставить корпуса');
    });
    if (facing) for (const [f0, f1] of (() => { const [a, b] = facing, n = Math.ceil((b - a) / 1500), o = []; for (let i = 0; i < n; i++) o.push([r1(a + (b - a) * i / n), r1(a + (b - a) * (i + 1) / n)]); return o; })()) { const L = r1(f1 - f0); const cab = newCab({ id: 'Ц' + (++n.Ц), name: 'Лицевая планка цоколя' + (label ? ', ' + label : ''), run, u0: f0, y0: 3, v0: 0, W: L, H: 97, D: FZ + t, kind: 'plinth', type: 'facing' });
      const pf = part(cab, 'Цоколь лицевой', [0, 0, FZ, L, 97, FZ + t], 'z', -1, { mat: 'plinth', role: 'facing' });
      pf.notes.push('Высота 97 при опорах на 20 мм — подрезать по месту после выставления рамы (зазор у пола 3 мм). Крепится к переднему брусу рамы шурупами 3,5 × 25 изнутри' + (f1 < facing[1] - 1 ? '. Стык со следующей планкой — подклеить накладку изнутри' : '')); }
  }
  for (const r of Object.values(P.runs)) {
    const cabs = M.cabs.filter(c => c.run === r.id && (c.kind === 'base' || c.kind === 'tall') && !/^К/.test(c.id)).sort((p, q) => p.u0 - q.u0);
    if (!cabs.length) continue;
    const segs = []; let cur = null;
    for (const c of cabs) { if (c.type === 'dw') { if (cur) { segs.push(cur); cur = null; } continue; }
      if (cur && Math.abs(c.u0 - cur[1]) < 1) { cur[1] = c.u0 + c.W; cur[2].push(c.u0); } else { if (cur) segs.push(cur); cur = [c.u0, c.u0 + c.W, []]; } }
    if (cur) segs.push(cur);
    let f0 = Math.min(...cabs.map(c => c.u0)), f1 = Math.max(...cabs.map(c => c.u0 + c.W));
    if (r.id === 'left') f1 = B - 500;   // доходит до лицевой планки основной линии
    if (r.id === 'right') f0 = 500;
    if (r.id === 'main' && leg) f0 = 500; if (r.id === 'main' && isU) f1 = A - 500;
    plinthRun(r.id, segs, [f0, f1], { main: 'основная линия', left: 'левая линия', right: 'правая линия' }[r.id]);
  }
  if (P.tower) { const tw = P.tower, cols = M.cabs.filter(c => c.run === tw.run && c.id && c.id[0] === 'К').sort((p, q) => p.u0 - q.u0), segs = []; let cur = null;
    for (const c of cols) { if (c.type === 'tower-dw') { if (cur) { segs.push(cur); cur = null; } continue; } if (cur && Math.abs(c.u0 - cur[1]) < 1) { cur[1] += 600; cur[2].push(c.u0); } else { if (cur) segs.push(cur); cur = [c.u0, c.u0 + 600, []]; } }
    if (cur) segs.push(cur); plinthRun(tw.run, segs, null, 'колонны');
    // лицевая планка: в обход колонны с посудомойкой (её боковины стоят на полу), перед машиной — отдельная планка между боковинами
    let f0 = mm(tw.u0);
    for (const c of cols) if (c.type === 'tower-dw') { if (c.u0 - f0 > 1) plinthRun(tw.run, [], [f0, c.u0], 'колонны'); plinthRun(tw.run, [], [c.u0 + t, c.u0 + 600 - t], 'перед посудомойкой'); M.cabs[M.cabs.length - 1].parts[0].notes.push('Перед посудомойкой: подрезать по инструкции машины'); f0 = c.u0 + 600; }
    if (mm(tw.u1) - f0 > 1) plinthRun(tw.run, [], [f0, mm(tw.u1)], 'колонны'); }
  if (P.island) { const I = mm(P.island.len), ic = M.cabs.filter(c => c.run === 'island'); plinthRun('island', [[0, I, ic.map(c => c.u0)]], [0, I], 'остров');
    if (P.island.style === 'std') { const ib = M.cabs.filter(c => c.run === 'islandB'); plinthRun('islandB', [[0, I, ib.map(c => c.u0)]], [0, I], 'остров, обратная сторона'); } }

  // ---------- столешницы ----------
  const th = Math.round(({ ply: 15, lino: 17, hpl: 12, stone: 12, steel: 17 }[s.counter] || 30)), plyTop = ['ply', 'lino', 'steel'].includes(s.counter);
  const topName = { ply: 'фанера ФСФ 15 мм под лаком', lino: 'фанера ФСФ 15 мм + линолеум 2 мм', hpl: 'компакт-плита HPL 12 мм — заказ у поставщика', stone: 'кварц/акрил 12 мм — заказ у поставщика', steel: 'фанера ФСФ 15 мм + лист AISI 304 2 мм' }[s.counter];
  function counter(run, a, b, Dt, label, cuts) {
    const L = r1(b - a), cab = newCab({ id: 'С' + (++n.С), name: 'Столешница' + (label ? ', ' + label : ''), run, u0: a, y0: K.plinth + H, v0: 0, W: L, H: th, D: Dt, kind: 'top', type: 'top' });
    const p = part(cab, 'Столешница', [0, 0, 0, L, plyTop ? 15 : th, Dt], 'y', 1, { mat: plyTop ? 'top15' : 'topExt', shop: plyTop ? 'cnc' : 'ext', role: 'top' });
    p.notes.push(topName);
    for (const c of cuts || []) { if (c.ref) { p.notes.push(c.note); cab.env.push({ name: c.note, box: [c.x0 - a, 0, c.z0, c.x1 - a, 15, c.z1], ref: true }); continue; } cut(p, [c.x0 - a, 0, c.z0, c.x1 - a, 15, c.z1], c.note); }
    if (L > 2440) p.notes.push('Длиннее листа ФСФ 2440: стык на опоре корпуса, евростяжки 2–3 шт');
    if (s.counter === 'steel') p.notes.push('Лист стали 2 мм с загибом по кромке — заказ у поставщика по этой детали');
    return cab;
  }
  // в углу одна столешница идёт до стены, другая упирается в неё. Если основная длиннее листа, а боковая помещается целиком —
  // до стены ведём боковую: так обходимся без лишнего стыка
  const KTm = mm(plan.KT), maxTop = plyTop ? 2440 : 3000, mainLen = mm(P.runs.main.c[1]) - mm(P.runs.main.c[0]) + 20;
  const sideThrough = { left: leg && mainLen > maxTop && B + 20 <= maxTop, right: isU && mainLen > maxTop && B + 20 <= maxTop };
  for (const r of Object.values(P.runs)) {
    const id = r.id, c0 = mm(r.c[0]), c1 = mm(r.c[1]);
    let t0 = id === 'right' ? (sideThrough.right ? 0 : KTm) : c0, t1 = id === 'left' ? (sideThrough.left ? B : B - KTm) : c1;
    if (r.top) { if (r.top[0] != null) t0 = mm(r.top[0]); if (r.top[1] != null) t1 = mm(r.top[1]); }   // конструктор: столешница не идёт над пеналами
    if (id === 'main' && sideThrough.left) t0 = KTm; if (id === 'main' && sideThrough.right) t1 = A - KTm;
    const e0 = (r.free === 'a' && !r.talls.length) || (id === 'main' && !leg) ? 20 : 0, e1 = (r.free === 'b' && !r.talls.length && !(id === 'main' && isU)) ? 20 : 0;
    if (t1 - t0 < 50) continue;
    const cuts = [];
    for (const m of r.mods) {
      const cx = mm((m.u0 + m.u1) / 2);
      if (m === P.sink) { const w = Math.min(500, mm(m.u1 - m.u0) - 80); cuts.push({ x0: cx - w / 2, x1: cx + w / 2, z0: 110, z1: 510, note: `Вырез под мойку ${w} × 400, углы R10 — сверить с шаблоном мойки до раскроя` }); }
      if (m === P.hob) cuts.push({ ref: true, x0: cx - 280, x1: cx + 280, z0: 50, z1: 540, note: `Вырез под варочную — по шаблону производителя, центр ${cx - (t0 - e0)} мм от левого торца столешницы` });
    }
    // столешница из листа: не длиннее 2440 (ФСФ 1220 × 2440), стык — на границе модулей и не над вырезами
    const a0 = t0 - e0, b0 = t1 + e1, maxL = plyTop ? 2440 : 3000, joints = r.mods.map(m => mm(m.u0)).concat(r.mods.map(m => mm(m.u1))).filter(x => x > a0 + 300 && x < b0 - 300 && !cuts.some(c => x > c.x0 - 60 && x < c.x1 + 60)).sort((p, q) => p - q);
    const joints2 = r.mods.map(m => mm(m.u0)).concat(r.mods.map(m => mm(m.u1))).filter(x => x > a0 + 300 && x < b0 - 300 && !cuts.some(c => x > c.x0 - 15 && x < c.x1 + 15)).sort((p, q) => p - q);
    const pieces = []; let a = a0; while (b0 - a > maxL) { const j = joints.filter(x => x - a <= maxL && x > a + 300).pop() ?? joints2.filter(x => x - a <= maxL && x > a + 300).pop(); if (j == null) { M.warn.push(`Столешница «${id}»: не найден стык — длина ${b0 - a}`); break; } pieces.push([a, j]); a = j; } pieces.push([a, b0]);
    pieces.forEach(([pa, pb], k) => counter(id, pa, pb, mm(plan.KT), { main: 'основная линия', left: 'левая линия', right: 'правая линия' }[id] + (pieces.length > 1 ? ` (${k + 1} из ${pieces.length})` : ''), cuts.filter(c => c.x0 >= pa && c.x1 <= pb)));
  }
  if (P.island) { const il = P.island, I = mm(il.len), ov = il.style === 'fall' ? 40 : 30;
    const cuts = il.hob ? [{ ref: true, x0: I - mm((il.hob.u0 + il.hob.u1) / 2) - 280, x1: I - mm((il.hob.u0 + il.hob.u1) / 2) + 280, z0: 200, z1: 700, note: 'Вырез под варочную — по шаблону производителя' }] : [];
    counter('islandTop', -ov, I + ov, 940, 'остров', cuts).v0 = -20;
    if (il.style === 'fall') for (const [u, nm] of [[-ov, 'левая'], [I + ov - th, 'правая']]) { const cab = newCab({ id: 'С' + (++n.С), name: 'Боковина острова из столешницы, ' + nm, run: 'islandTop', u0: u, y0: 0, v0: -20, W: th, H: 820, D: 940, kind: 'panel', type: 'fall' }); part(cab, 'Боковина-столешница', [0, 0, 0, plyTop ? 15 : th, 820, 940], 'x', 1, { mat: plyTop ? 'top15' : 'topExt', shop: plyTop ? 'cnc' : 'ext', role: 'end' }); }
    else for (const [u, d] of [[0, -1], [I, 1]]) endPanel('islandTop', u, d, K.plinth, H, il.style === 'bar' ? D + 15 : 896, false, 'Торцевая панель острова').v0 = il.style === 'bar' ? 20 : 2;
    if (il.style === 'bar') { const cab = newCab({ id: 'Т' + (++n.Т), name: 'Панель острова со стороны стульев', run: 'island', u0: 0, y0: K.plinth, v0: -t, W: I, H, D: t, kind: 'panel', type: 'back' });
      const p = part(cab, 'Панель задняя декоративная', [0, 0, 0, I, H, t], 'z', 1, { mat: 'frontL', role: 'end' }); p.notes.push('Крепится к задним царгам и боковинам корпусов острова шурупами изнутри'); }
  }
  // крепёж по количествам
  for (const c of M.cabs) {
    const nh = c.hw.filter(h => h.code === '71B3550').reduce((x, h) => x + h.qty, 0), nd = c.drawers.length, nf = c.fronts.filter(f => f.front && f.front.kind === 'drawer').length;
    hw(c, 'screw3.5x12', 'Шуруп 3,5 × 12 (чашки петель)', nh * 2);
    hw(c, 'euro6.3x10.5', 'Евровинт (малый конфирмат) 6,3 × 10,5, Blum 661.1050.HG — крепление направляющих TANDEM', nd * 6);
    hw(c, 'screw4x25', 'Шуруп 4 × 25 (фасады ящиков и планки к коробам)', nf * 4 + c.drawers.filter(d => d.plank).length * 4);
  }
  for (const id of ['main', 'left', 'right']) { const w = M.cabs.filter(c => c.run === id && c.kind === 'wall'); if (!w.length) continue; const L = Math.min(...w.map(c => c.u0)), R = Math.max(...w.map(c => c.u0 + c.W)); hw(w[0], 'rail806', `Шина навесная стальная, линия «${runName[id]}»: ${r1(R - L - 20)} мм`, 1); }
  // фартук и полки — только в список
  if (s.splash && s.splash !== 'none') M.misc.push(`Фартук: ${{ ply: 'фанера 12 мм под лаком', hpl: 'HPL 12 мм', stone: 'кварц/акрил 12 мм', steel: 'нерж. сталь 1 мм на основании' }[s.splash]}, высота ${1450 - K.plinth - H - th} мм — размеры по месту`);
  if (s.extras && s.extras.shelves && s.uppers === 'none') M.misc.push('Открытые полки над столешницей: 2 ряда (1500 и 1850 от пола), глубина 240 — толщина и крепление по согласованию (в конфигураторе 27 мм)');
  if (s.extras && s.extras.light) M.misc.push('LED-подсветка под верхними шкафами — профиль и блок питания по месту');
  if (P.dropped && P.dropped.length) M.warn.push('Конфигуратор не разместил: ' + P.dropped.join(', '));
  // ===== присадка под направляющие Blum и под крепление проставок =====
  // точки шурупов направляющей от её переднего конца: 37, 261 (если есть место), задний — последний шаг сетки 32 до NL − 40
  const runPts = NL => { const rear = K.runScrew1 + 32 * Math.floor((NL - 40 - K.runScrew1) / 32), pts = [K.runScrew1]; if (K.runScrewMid < rear - 60) pts.push(K.runScrewMid); if (rear - pts[pts.length - 1] >= 60) pts.push(rear); return pts; };
  for (const c of M.cabs) {
    const mounts = c.parts.filter(p => ['side', 'spacer', 'partition'].includes(p.role));
    for (const d of c.drawers || []) {
      const mid = (d.x0 + d.x1) / 2, ys = d.base + K.runScrewY, zRun = d.zf + 3;
      for (const [xf, s] of [[mid - d.LW / 2, -1], [mid + d.LW / 2, 1]]) {
        const z = runPts(d.NL).map(p => zRun - p);
        const m = mounts.find(p => Math.abs((s < 0 ? p.box[3] : p.box[0]) - xf) < 0.6 && p.box[1] <= ys && p.box[4] >= ys && z.every(q => q > p.box[2] + 5 && q < p.box[5] - 5));
        if (!m) { M.warn.push(`${c.id}: не найдена деталь под направляющую «${d.name}» — отверстия не размечены`); continue; }
        const T = m.box[3] - m.box[0], dep = Math.min(K.runPilotZ, T - 3);
        // на перегородке ящики с двух сторон: правый ряд сдвигаем на шаг сетки 32, чтобы отверстия не встретились
        const zz = m.role === 'partition' && s > 0 ? z.map((q, i) => i === z.length - 1 && z.length > 1 ? q + 32 : q - 32) : z;
        const n1 = v => String(v).replace('.', ',');
        for (const q of zz) hole(m, [xf, ys, q], [s, 0, 0], K.runPilotD, dep, `направляющая Blum 560H NL ${d.NL}: Ø${n1(K.runPilotD)} × ${n1(dep)} под малый конфирмат 6,3 × 10,5, ${r1(zRun - q)} от переднего конца направляющей`);
      }
    }
    // проставки: две полосы и боковина — на клею и шкантах, без шурупов; шканты выше направляющей
    const sp = c.parts.filter(p => p.role === 'spacer'), done = new Set();
    for (const a of sp) {
      if (done.has(a)) continue;
      const b2 = sp.find(p => p !== a && !done.has(p) && p.box[1] === a.box[1] && p.box[2] === a.box[2] && (Math.abs(p.box[0] - a.box[3]) < 0.6 || Math.abs(p.box[3] - a.box[0]) < 0.6));
      if (!b2) continue; done.add(a); done.add(b2);
      const wallAt = p => mounts.find(m => m.role !== 'spacer' && (Math.abs(m.box[3] - p.box[0]) < 0.6 || Math.abs(m.box[0] - p.box[3]) < 0.6));
      const outer = wallAt(a) ? a : b2, inner = outer === a ? b2 : a, wall = wallAt(outer);
      if (!wall) continue;
      const s = Math.abs(wall.box[3] - outer.box[0]) < 0.6 ? -1 : 1;   // сверлим из комнаты к стене
      const fIn = s < 0 ? inner.box[3] : inner.box[0], fOut = s < 0 ? outer.box[3] : outer.box[0], fWall = s < 0 ? wall.box[3] : wall.box[0];
      const y = inner.box[1] + 28, z0 = inner.box[2], z1 = inner.box[5], L = z1 - z0, n = L > 400 ? 4 : 3;
      const zA = Array.from({ length: n }, (_, i) => Math.round(z0 + 40 + (L - 80) * i / (n - 1)));
      if (wall.role === 'partition' && s > 0) for (let i = 0; i < zA.length; i++) zA[i] += i === zA.length - 1 ? -25 : 25;   // на перегородке проставки с двух сторон — шканты вразбежку
      // машинная сторона полос — та, что смотрит в комнату
      for (const p of [inner, outer]) p.mface = s < 0 ? 1 : -1;
      // без шурупов: клей + шканты Ø8 × 40 насквозь через обе полосы и на 10 мм в боковину
      for (const z of zA) {
        hole(inner, [fIn, y, z], [s, 0, 0], K.spDowD, 15, `шкант Ø${K.spDowD}: насквозь (через обе полосы в боковину)`);
        hole(outer, [fOut, y, z], [s, 0, 0], K.spDowD, 15, `шкант Ø${K.spDowD}: насквозь (через обе полосы в боковину)`);
        hole(wall, [fWall, y, z], [s, 0, 0], K.spDowD, K.spDowZ, `шкант Ø${K.spDowD} проставки: глухое ${K.spDowZ} мм`);
      }
      hw(c, `ШКАНТ${K.spDowD}x${30 + K.spDowZ}`, `Шкант берёзовый Ø${K.spDowD} × ${30 + K.spDowZ} (проставки под направляющие, на клей)`, n);
      for (const p of [inner, outer]) p.notes = p.notes.filter(n => !/шуруп|шкант|клей/i.test(n));
      outer.notes.push(`Без шурупов: обе полосы и боковину промазать клеем, собрать на ${n} шкантах Ø${K.spDowD} × ${30 + K.spDowZ} (насквозь через полосы, ${K.spDowZ} мм в боковину), зажать струбцинами до высыхания. Концы шкантов на внутренней полосе — заподлицо. Направляющую крепить после высыхания`);
    }
  }
  return M;
}
// ===== мировые координаты (мм): X вдоль основной стены, Y вверх, Z от основной стены в комнату =====
function runXZ(M, run, u, v) {
  const A = M.A, B = M.B, il = M.P.island;
  if (run === 'left') return [v, B - u];
  if (run === 'right') return [A - v, u];
  if (run === 'island') { const x0 = il.x0 * 1000, I = il.len * 1000, zB = il.z0 * 1000 + 580; return [x0 + I - u, zB - v]; }
  if (run === 'islandB') { const x0 = il.x0 * 1000, zB = il.z0 * 1000 + 580; return [x0 + u, zB + v]; }
  if (run === 'islandTop') return [il.x0 * 1000 + u, il.z0 * 1000 + v];
  return [u, v];
}
function worldBox(M, cab, b) {
  const p = runXZ(M, cab.run, cab.u0 + b[0], cab.v0 + b[2]), q = runXZ(M, cab.run, cab.u0 + b[3], cab.v0 + b[5]);
  return [Math.min(p[0], q[0]), cab.y0 + b[1], Math.min(p[1], q[1]), Math.max(p[0], q[0]), cab.y0 + b[4], Math.max(p[1], q[1])];
}
root.KPROD_BUILD = { buildKitchen, worldBox, runXZ };
})(typeof window !== 'undefined' ? window : globalThis);
