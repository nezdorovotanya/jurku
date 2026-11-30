// Учёт инструмента: наклейки с QR, сканер с камеры телефона, комплекты для домов.
// QR на наклейке — ссылка https://jurkujurku.com/crm/#tool/T0001: обычная камера телефона откроет карточку инструмента.
'use strict';
const Tools = (() => {
  const ST = { stock: 'На складе', issued: 'Выдан', site: 'На объекте', repair: 'В ремонте', lost: 'Потерян', sold: 'Продан', client: 'Передан клиенту' };
  const ST_CLS = { stock: 'okp', issued: 'st-new', site: 'warnp', repair: 'warnp', lost: 'st-lost', sold: 'st-done', client: 'st-done' };
  const URL0 = 'https://jurkujurku.com/crm/#tool/';
  const T = { tools: [], kits: [], holders: [], sel: new Set(), f: { st: 'active', kit: '', q: '' }, stream: null, timer: null };
  const owner = () => S.me && S.me.role === 'owner';
  const row = a => ({ id: a[0], code: a[1], name: a[2], status: a[3], kit_id: a[4] || 0, holder: a[5] || '', gift: !!a[6] });
  async function load() { const r = await call('toolsAll'); T.tools = r.tools.map(row); T.kits = r.kits; T.holders = r.holders || []; return T; }
  const kitName = id => (T.kits.find(k => k.id === id) || {}).name || '';
  const where = t => t.status === 'issued' ? esc(t.holder) : t.status === 'site' ? esc(kitName(t.kit_id)) + (t.holder ? ' · ' + esc(t.holder) : '') : t.status === 'client' ? esc(t.holder || kitName(t.kit_id)) : t.kit_id ? '<span class="mute">' + esc(kitName(t.kit_id)) + '</span>' : '';
  const pillT = t => `<span class="pill ${ST_CLS[t.status] || ''}">${ST[t.status] || t.status}</span>${t.gift ? '<span class="pill gift">новый для клиента</span>' : ''}`;
  const scripts = {};
  const loadScript = src => scripts[src] || (scripts[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; no(new Error('Не загрузился ' + src)); }; document.head.appendChild(s); }));
  async function qrSvg(code) {
    await loadScript('vendor/qrcode.min.js');
    const q = qrcode(0, 'M'); q.addData(URL0 + code); q.make();
    const n = q.getModuleCount(); let p = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c},${r}h1v1h-1z`;
    return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
  }
  const kitOptions = (sel, open = true) => `<option value="">— без дома —</option>${T.kits.filter(k => !open || !k.closed || k.id === sel).map(k => `<option value="${k.id}"${k.id === sel ? ' selected' : ''}>${esc(k.name)}${k.closed ? ' (закрыт)' : ''}</option>`).join('')}`;

  // ---------- действие с инструментом: выдать, на склад, на объект… ----------
  function moveModal(ids, st, after) {
    const list = T.tools.filter(t => ids.includes(t.id)), gift = list.filter(t => t.gift);
    if ((st === 'issued' || st === 'site') && gift.length) return toast(`Новый набор для клиента не выдаём бригаде: ${gift.map(t => t.code).join(', ')}`, true);
    const need = { issued: field('Кому выдаёте', 'holder', '', { req: true, ph: 'Имя бригадира или рабочего' }) + `<datalist id="hl">${T.holders.map(h => `<option value="${esc(h)}">`).join('')}</datalist>`,
      site: field('Дом', 'kit_id', list.length === 1 ? list[0].kit_id : '', { type: 'select', options: [['', '— выберите —'], ...T.kits.filter(k => !k.closed).map(k => [k.id, k.name])] }) + field('У кого на объекте (необязательно)', 'holder', ''),
      sold: field('Цена продажи, ₽ (необязательно)', 'price', '', { num: true }), client: field('Кому (клиент)', 'holder', '') }[st] || '';
    modal(`<h2>${ST[st]}: ${list.length === 1 ? esc(list[0].code + ' · ' + list[0].name) : list.length + ' шт.'}</h2><form id="mf">${need}${field('Комментарий', 'note', '', { ph: st === 'repair' ? 'Что сломалось, куда отдали' : '' })}
      <div class="actions"><button class="btn" id="mok">Готово</button></div></form>`, (m, close) => {
      const h = $('[name=holder]', m); if (h && st === 'issued') h.setAttribute('list', 'hl');
      $('#mf', m).addEventListener('submit', e => { e.preventDefault(); act($('#mok', m), async () => {
        const v = collect($('#mf', m)); const r = await call('toolMove', Object.assign({ ids, status: st }, v));
        for (const a of r.tools) { const t = row(a), i = T.tools.findIndex(y => y.id === t.id); if (i >= 0) T.tools[i] = t; }
        if (v.holder && st === 'issued' && !T.holders.includes(v.holder)) T.holders.unshift(v.holder);
        close(); toast(`${ST[st]}: ${r.tools.length} шт.`); if (after) after();
      }); });
    });
  }
  const actionsFor = t => {
    const a = [];
    if (t.status !== 'issued' && !t.gift) a.push(['issued', 'Выдать']);
    if (t.status !== 'stock') a.push(['stock', t.status === 'issued' ? 'Вернули на склад' : 'На склад']);
    if (t.status !== 'site' && !t.gift) a.push(['site', 'На объект']);
    if (t.status !== 'repair') a.push(['repair', 'В ремонт']);
    if (t.status !== 'lost') a.push(['lost', 'Потерян']);
    if (owner() && t.status !== 'sold') a.push(['sold', 'Продан']);
    if (owner() && t.status !== 'client') a.push(['client', 'Передан клиенту']);
    return a;
  };

  // ---------- добавить: по одному или списком ----------
  function addModal(preset = {}, after) {
    const o = owner();
    modal(`<h2>${preset.gift ? 'Новый набор для клиента' : 'Добавить инструмент'}</h2>${segm('mode', 'one', [['one', 'Один вид'], ['list', 'Списком']])}
      <form id="af"><div id="aone" class="grid2">${field('Название', 'name', '', { req: true, ph: 'Шуруповёрт аккумуляторный' })}${field('Марка', 'brand', preset.gift ? 'Festool' : '', { ph: 'DeWalt, Festool' })}${field('Модель', 'model', '')}
        ${field('Сколько штук', 'qty', 1, { num: true, hint: 'Каждый получит свой код и наклейку' })}${field('Серийный номер (если одна штука)', 'serial', '')}</div>
      <div id="alist" hidden>${field('Список: одна строка — один вид, количество после «×»', 'list', '', { type: 'textarea', rows: 8, wide: true, ph: 'DeWalt шуруповёрт DCD791 × 2\nDeWalt аккумулятор 5 Ач × 4\nFestool погружная пила TS 55' })}</div>
      <div class="grid2">${field('Дом (комплект)', 'kit_id', preset.kit_id || '', { type: 'select', options: [['', '— без дома —'], ...T.kits.filter(k => !k.closed).map(k => [k.id, k.name])] })}${field('Дата покупки', 'bought', isoToday(), { type: 'date' })}
        ${o ? field('Цена за штуку, ₽', 'price', '', { num: true }) : ''}${field('Заметки', 'note', '')}</div>
      <label class="check"><input type="checkbox" name="gift"${preset.gift ? ' checked' : ''}> Новый набор для клиента — не выдавать бригаде, после дома передать клиенту</label>
      <div class="actions"><button class="btn" id="asv">Добавить и получить коды</button></div></form>`, (m, close) => {
      $$('[name=mode]', m).forEach(r => r.addEventListener('change', () => { const l = r.value === 'list'; $('#aone', m).hidden = l; $('#alist', m).hidden = !l; $('[name=name]', m).required = !l; }));
      $('#af', m).addEventListener('submit', e => { e.preventDefault(); act($('#asv', m), async () => {
        const v = collect($('#af', m)), base = { kit_id: v.kit_id, bought: v.bought, price: v.price, note: v.note, gift: !!v.gift };
        const items = $('[name=mode]:checked', m).value === 'list'
          ? (v.list || '').split('\n').map(s => s.trim()).filter(Boolean).map(s => { const mm = s.match(/^(.*?)\s*(?:[×xх*]\s*(\d{1,2}))?\s*(?:шт\.?)?$/i); const nm = (mm ? mm[1] : s).trim(), w = nm.split(/\s+/)[0];
              return { name: nm, brand: /^(dewalt|festool|makita|bosch|metabo|milwaukee|hikoki|ryobi)$/i.test(w) ? w : '', qty: mm && mm[2] ? Number(mm[2]) : 1 }; })
          : [{ name: v.name, brand: v.brand, model: v.model, serial: v.serial, qty: v.qty }];
        if (!items.length) throw new Error('Список пустой');
        let codes = [];
        for (const it of items) codes = codes.concat((await call('toolSave', { tool: Object.assign({}, base, it) })).codes);
        await load(); close();
        modal(`<h2>Добавлено: ${codes.length} шт.</h2><p>Коды ${esc(codes[0])}${codes.length > 1 ? '–' + esc(codes[codes.length - 1]) : ''}. Напечатайте наклейки и приклейте на инструмент.</p>
          <div class="actions"><button class="btn" id="apr">Печать наклеек</button><button class="btn ghost" data-close>Позже</button></div>`, (m2, c2) => $('#apr', m2).addEventListener('click', () => { c2(); labels(T.tools.filter(t => codes.includes(t.code))); }));
        if (after) after();
      }); });
    });
  }

  // ---------- наклейки: A4, 3 × 8 = 24 шт., 70 × 37 мм ----------
  function labels(list) {
    if (!list.length) return toast('Нечего печатать', true);
    modal(`<h2>Наклейки: ${list.length} шт.</h2><p>Лист A4 на 24 наклейки 70 × 37 мм (3 × 8). Для инструмента лучше полиэстеровые — не боятся воды и масла. В окне печати выберите масштаб 100% и без полей.</p>
      ${field('Начать с наклейки №', 'start', 1, { num: true, hint: 'Если лист уже начат: 1 — левая верхняя, слева направо' })}
      <div class="actions"><button class="btn" id="lp">Печать</button></div>`, (m, close) => $('#lp', m).addEventListener('click', () => act($('#lp', m), async () => {
      const start = Math.min(24, Math.max(1, Math.round(Number($('[name=start]', m).value) || 1))) - 1, cells = Array(start).fill(null).concat(list);
      const svgs = await Promise.all(list.map(t => qrSvg(t.code)));
      let i = 0, html = '';
      for (let p = 0; p < cells.length; p += 24) html += `<div class="lsheet">${cells.slice(p, p + 24).map(t => t ? `<div class="lab">${svgs[i++]}<div><b>${esc(t.code)}</b><span>${esc(t.name)}</span><i>юрку${t.gift ? ' · для клиента' : ''}</i></div></div>` : '<div class="lab"></div>').join('')}</div>`;
      let pr = $('#print'); if (!pr) { pr = document.createElement('div'); pr.id = 'print'; document.body.appendChild(pr); }
      pr.innerHTML = html; close(); document.body.classList.add('printing');
      const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done); setTimeout(() => window.print(), 50); setTimeout(done, 60000);
    })));
  }

  // ---------- список ----------
  const ACTIVE = ['stock', 'issued', 'site', 'repair'];
  const inF = t => (T.f.st === 'active' ? ACTIVE.includes(t.status) : !T.f.st || t.status === T.f.st) && (!T.f.kit || (T.f.kit === 'none' ? !t.kit_id : String(t.kit_id) === T.f.kit))
    && (!T.f.q || (t.code + ' ' + t.name + ' ' + t.holder).toLowerCase().includes(T.f.q.toLowerCase()));
  async function pageTools() {
    await load(); T.sel.clear();
    const main = $('#main'), cnt = k => T.tools.filter(t => k === 'active' ? ACTIVE.includes(t.status) : !k || t.status === k).length;
    main.innerHTML = `<div class="head"><h1>Инструмент</h1><div class="hb"><a class="btn ghost" href="#kits">Дома</a><a class="btn ghost" href="#scan">Сканер</a><button class="btn" id="tadd">Добавить</button></div></div>
      <p class="mute lead">На каждом инструменте — наклейка с QR. Наведите камеру телефона на наклейку: откроется карточка, где можно выдать, вернуть или отправить на объект.</p>
      <div class="bar"><div class="chips">${[['active', 'В работе'], ...Object.entries(ST), ['', 'Все']].filter(([k]) => k === 'active' || k === '' || cnt(k)).map(([k, t]) => `<button class="chip${T.f.st === k ? ' on' : ''}" data-st="${k}">${t}<i>${cnt(k)}</i></button>`).join('')}</div>
      <div class="filters"><input type="search" id="tq" placeholder="Код, название, у кого" value="${esc(T.f.q)}" aria-label="Поиск"><select id="tk" aria-label="Дом"><option value="">Все дома</option><option value="none"${T.f.kit === 'none' ? ' selected' : ''}>Без дома</option>${T.kits.map(k => `<option value="${k.id}"${String(k.id) === T.f.kit ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div></div>
      <div class="selbar" id="sb" hidden><b id="sn"></b><select id="sa" aria-label="Действие"></select><button class="btn sm" id="sgo">Применить</button><button class="btn sm ghost" id="slab">Наклейки</button><button class="link small" id="sclr">Снять выбор</button></div>
      <div id="tl"></div>`;
    const draw = () => {
      const rows = T.tools.filter(inF);
      $('#tl').innerHTML = rows.length ? `<div class="tbl"><table class="tools"><thead><tr><th><input type="checkbox" id="tall" aria-label="Выбрать все"></th><th>Код</th><th>Инструмент</th><th>Где сейчас</th></tr></thead><tbody>
        ${rows.map(t => `<tr data-tool="${esc(t.code)}"><td class="cb"><input type="checkbox" data-sel="${t.id}"${T.sel.has(t.id) ? ' checked' : ''} aria-label="Выбрать ${esc(t.code)}"></td><td class="num">${esc(t.code)}</td><td><b>${esc(t.name)}</b></td><td>${pillT(t)} ${where(t)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small"><button class="link" id="lall">Наклейки для всех в списке (${rows.length})</button></p>`
        : `<div class="empty"><p>${T.tools.length ? 'Ничего не нашлось.' : 'Инструмента пока нет. Нажмите «Добавить» — можно сразу списком весь комплект.'}</p></div>`;
      const all = $('#tall'); if (all) all.addEventListener('change', () => { rows.forEach(t => all.checked ? T.sel.add(t.id) : T.sel.delete(t.id)); draw(); });
      const la = $('#lall'); if (la) la.addEventListener('click', () => labels(rows));
      syncBar();
    };
    const syncBar = () => {
      const n = T.sel.size, sel = T.tools.filter(t => T.sel.has(t.id)); $('#sb').hidden = !n; $('#sn').textContent = `Выбрано: ${n}`;
      const acts = [['issued', 'Выдать'], ['stock', 'На склад'], ['site', 'На объект'], ['repair', 'В ремонт'], ['lost', 'Потерян'], ...(owner() ? [['sold', 'Продан'], ['client', 'Передан клиенту']] : [])];
      $('#sa').innerHTML = acts.map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
      $('#slab').textContent = `Наклейки (${sel.length})`;
    };
    draw();
    main.addEventListener('click', e => {
      const c = e.target.closest('[data-st]'); if (c) { T.f.st = c.dataset.st; $$('[data-st]', main).forEach(x => x.classList.toggle('on', x === c)); draw(); return; }
      const r = e.target.closest('tr[data-tool]'); if (r && !e.target.closest('input, .cb')) location.hash = 'tool/' + r.dataset.tool;
    });
    main.addEventListener('change', e => { const s = e.target.dataset && e.target.dataset.sel; if (s) { e.target.checked ? T.sel.add(Number(s)) : T.sel.delete(Number(s)); syncBar(); } });
    $('#tq').addEventListener('input', e => { T.f.q = e.target.value; draw(); });
    $('#tk').addEventListener('change', e => { T.f.kit = e.target.value; draw(); });
    $('#tadd').addEventListener('click', () => addModal({}, () => pageTools()));
    $('#sgo').addEventListener('click', () => moveModal([...T.sel], $('#sa').value, () => { T.sel.clear(); draw(); }));
    $('#slab').addEventListener('click', () => labels(T.tools.filter(t => T.sel.has(t.id))));
    $('#sclr').addEventListener('click', () => { T.sel.clear(); draw(); });
  }

  // ---------- карточка ----------
  async function pageTool(code) {
    if (!T.tools.length) await load();
    const r = await call('tool', { code }), t = r.tool, o = owner(), lite = row([t.id, t.code, t.name, t.status, t.kit_id, t.holder, t.gift]);
    const i = T.tools.findIndex(y => y.id === t.id); if (i >= 0) T.tools[i] = lite; else T.tools.push(lite);
    $('#main').innerHTML = `<div class="head deal-h"><div><a class="link small" href="#tools">← к инструменту</a><h1>${esc(t.code)} · ${esc(t.name)}</h1><p>${pillT(lite)} ${where(lite)}</p></div></div>
      <div class="dgrid tool"><div class="dmain">
        <section class="panel"><h2>Что сделать</h2>${lite.gift ? '<p class="note warnbox small">Это новый набор для клиента: бригаде не выдаём, после дома передаём клиенту.</p>' : ''}
          <div class="tact">${actionsFor(lite).map(([k, l]) => `<button class="btn${k === 'issued' || (k === 'stock' && t.status === 'issued') ? '' : ' ghost'}" data-mv="${k}">${l}</button>`).join('')}</div></section>
        <form id="tf" class="panel"><h2>Данные</h2><div class="grid2">${field('Название', 'name', t.name, { req: true })}${field('Марка', 'brand', t.brand)}${field('Модель', 'model', t.model)}${field('Серийный номер', 'serial', t.serial)}
          ${field('Дом (комплект)', 'kit_id', t.kit_id || '', { type: 'select', options: [['', '— без дома —'], ...T.kits.map(k => [k.id, k.name + (k.closed ? ' (закрыт)' : '')])] })}${field('Дата покупки', 'bought', t.bought, { type: 'date' })}
          ${o ? field('Цена покупки, ₽', 'price', t.price || '', { num: true }) : ''}${o && t.sold_price ? `<div class="fld"><label>Продан за</label><p>${rub(t.sold_price)}</p></div>` : ''}${field('Заметки', 'note', t.note, { type: 'textarea', wide: true })}</div>
          <label class="check"><input type="checkbox" name="gift"${t.gift ? ' checked' : ''}> Новый набор для клиента</label>
          <div class="actions"><button class="btn" id="tsv">Сохранить</button>${o ? '<button class="link small" type="button" id="tdel">Удалить (добавлен по ошибке)</button>' : ''}</div></form></div>
      <aside class="dside"><div class="panel qrbox"><div id="qr"></div><p><b>${esc(t.code)}</b></p><button class="btn sm ghost" id="tlab">Печать наклейки</button></div>
        <div class="panel hist"><h3>История</h3><ol>${r.log.map(g => `<li><span class="mute small">${when(g.at)} · ${esc(g.name || '—')}</span>${esc(g.text)}</li>`).join('')}</ol></div></aside></div>`;
    qrSvg(t.code).then(s => { const q = $('#qr'); if (q) q.innerHTML = s; }).catch(() => {});
    $$('[data-mv]').forEach(b => b.addEventListener('click', () => moveModal([t.id], b.dataset.mv, () => pageTool(t.code))));
    $('#tlab').addEventListener('click', () => labels([lite]));
    $('#tf').addEventListener('submit', e => { e.preventDefault(); act($('#tsv'), async () => { const v = collect($('#tf')); v.gift = !!v.gift; await call('toolSave', { tool: Object.assign({ id: t.id }, v) }); await load(); toast('Сохранено'); pageTool(t.code); }); });
    const del = $('#tdel'); if (del) del.addEventListener('click', () => { if (confirm(`Удалить ${t.code} совсем? История тоже удалится.`)) act(del, async () => { await call('toolDel', { id: t.id }); await load(); location.hash = 'tools'; }); });
  }

  // ---------- дома и комплекты ----------
  async function pageKits() {
    await load();
    const main = $('#main'), c = (k, st) => T.tools.filter(t => t.kit_id === k.id && (!st || t.status === st)).length;
    main.innerHTML = `<div class="head"><h1>Дома и комплекты</h1><button class="btn" id="knew">Новый дом</button></div>
      <p class="mute lead">На каждый дом — новый комплект DeWalt и Festool. После дома почти всё продаём, а клиенту отдаём новый небольшой набор Festool.</p>
      ${T.kits.length ? `<div class="cards">${T.kits.map(k => `<a class="card${k.closed ? ' off' : ''}" href="#kit/${k.id}"><div class="ct"><b>${esc(k.name)}</b>${k.closed ? '<span class="pill st-done">закрыт</span>' : ''}</div>
        <p>${[k.deal_num ? 'Сделка № ' + k.deal_num : '', esc(k.address || '')].filter(Boolean).join(' · ')}</p><div class="kv"><span>Всего</span><b>${c(k)}</b><span>На объекте</span><b>${c(k, 'site')}</b><span>Выдано</span><b>${c(k, 'issued')}</b><span>На складе</span><b>${c(k, 'stock')}</b>${c(k, 'sold') ? `<span>Продано</span><b>${c(k, 'sold')}</b>` : ''}</div></a>`).join('')}</div>`
        : '<div class="empty"><p>Домов пока нет. Нажмите «Новый дом» и добавьте в него комплект.</p></div>'}`;
    $('#knew').addEventListener('click', () => kitModal());
  }
  async function kitModal(k) {
    const houses = (await call('toolHouses')).houses; k = k || {};
    modal(`<h2>${k.id ? esc(k.name) : 'Новый дом'}</h2><form id="kf2"><div class="grid2">${field('Сделка (дом)', 'deal_id', k.deal_id || '', { type: 'select', wide: true, options: [['', '— без сделки —'], ...houses.map(h => [h.id, `№ ${h.num} · ${h.title || ''}${h.address ? ' · ' + h.address : ''}`])] })}
      ${field('Название', 'name', k.name || '', { req: true, ph: 'Дом в Агалатово' })}${field('Адрес', 'address', k.address || '', { hint: 'Подставится из сделки, если пусто' })}${field('Заметки', 'note', k.note || '', { wide: true })}</div>
      <div class="actions"><button class="btn" id="kok">Сохранить</button></div></form>`, (m, close) => {
      const sel = $('[name=deal_id]', m), nm = $('[name=name]', m);
      sel.addEventListener('change', () => { const h = houses.find(x => String(x.id) === sel.value); if (h && !nm.value) nm.value = `Дом № ${h.num}`; });
      $('#kf2', m).addEventListener('submit', e => { e.preventDefault(); act($('#kok', m), async () => { const r = await call('kitSave', { k: Object.assign({ id: k.id, closed: k.closed }, collect($('#kf2', m))) }); T.kits = r.kits; close(); toast('Сохранено'); route(); }); });
    });
  }
  async function pageKit(id) {
    await load();
    const k = T.kits.find(x => x.id === id); if (!k) throw new Error('Нет такого дома');
    const list = T.tools.filter(t => t.kit_id === id), used = list.filter(t => !t.gift), gift = list.filter(t => t.gift), o = owner();
    const tbl = (rows, title) => `<section class="panel"><div class="ph"><h2>${title}</h2><span class="mute">${rows.length} шт.</span></div>${rows.length ? `<div class="tbl"><table class="tools"><thead><tr><th></th><th>Код</th><th>Инструмент</th><th>Где сейчас</th></tr></thead><tbody>
      ${rows.map(t => `<tr data-tool="${esc(t.code)}"><td class="cb"><input type="checkbox" data-sel="${t.id}" aria-label="Выбрать ${esc(t.code)}"></td><td class="num">${esc(t.code)}</td><td><b>${esc(t.name)}</b></td><td>${pillT(t)} ${where(t)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">Пока пусто.</p>'}</section>`;
    $('#main').innerHTML = `<div class="head deal-h"><div><a class="link small" href="#kits">← к домам</a><h1>${esc(k.name)}</h1><p class="mute">${[k.deal_num ? 'Сделка № ' + k.deal_num : '', esc(k.address || '')].filter(Boolean).join(' · ')}${k.closed ? ' <span class="pill st-done">закрыт</span>' : ''}</p></div>
      <div class="hb"><a class="btn ghost" href="#scan/${id}">Проверить сканером</a><button class="btn ghost" id="kedit">Изменить</button></div></div>
      ${k.note ? `<p>${esc(k.note)}</p>` : ''}
      <div class="actions" style="margin:0 0 16px"><button class="btn" id="kadd">Добавить инструмент</button><button class="btn ghost" id="kgift">Новый набор для клиента</button><button class="btn ghost" id="klab">Наклейки для дома (${list.length})</button>${o && !k.closed ? '<button class="btn ghost" id="kclose">Закрыть дом</button>' : ''}</div>
      <div class="selbar" id="sb" hidden><b id="sn"></b><select id="sa" aria-label="Действие">${[['issued', 'Выдать'], ['stock', 'На склад'], ['site', 'На объект'], ['repair', 'В ремонт'], ['lost', 'Потерян'], ...(o ? [['sold', 'Продан'], ['client', 'Передан клиенту']] : [])].map(([a, t]) => `<option value="${a}">${t}</option>`).join('')}</select><button class="btn sm" id="sgo">Применить</button></div>
      ${tbl(used, 'Комплект для работы')}${tbl(gift, 'Новый набор для клиента')}`;
    const sel = new Set(), sync = () => { $('#sb').hidden = !sel.size; $('#sn').textContent = 'Выбрано: ' + sel.size; };
    $('#main').addEventListener('change', e => { const s = e.target.dataset && e.target.dataset.sel; if (s) { e.target.checked ? sel.add(Number(s)) : sel.delete(Number(s)); sync(); } });
    $('#main').addEventListener('click', e => { const r = e.target.closest('tr[data-tool]'); if (r && !e.target.closest('input, .cb')) location.hash = 'tool/' + r.dataset.tool; });
    $('#sgo').addEventListener('click', () => moveModal([...sel], $('#sa').value, () => pageKit(id)));
    $('#kadd').addEventListener('click', () => addModal({ kit_id: id }, () => pageKit(id)));
    $('#kgift').addEventListener('click', () => addModal({ kit_id: id, gift: true }, () => pageKit(id)));
    $('#klab').addEventListener('click', () => labels(list));
    $('#kedit').addEventListener('click', () => kitModal(k));
    const kc = $('#kclose'); if (kc) kc.addEventListener('click', () => closeKit(k, used, gift));
  }
  // закрыть дом: использованный комплект продаём, новый набор — клиенту
  function closeKit(k, used, gift) {
    const live = used.filter(t => !['sold', 'client', 'lost'].includes(t.status)), g = gift.filter(t => t.status !== 'client');
    modal(`<h2>Закрыть: ${esc(k.name)}</h2><p>Отметьте, что продали, и укажите цену, если знаете. Новый набор Festool уйдёт клиенту.</p>
      <form id="cf2"><div class="tbl"><table class="closet"><thead><tr><th>Инструмент</th><th>Что делаем</th><th class="r">Цена, ₽</th></tr></thead><tbody>
      ${live.map(t => `<tr><td><b>${esc(t.code)}</b> ${esc(t.name)}</td><td><select name="a${t.id}"><option value="sold">Продан</option><option value="stock">Вернуть на склад</option><option value="keep">Оставить как есть</option></select></td><td><input name="p${t.id}" inputmode="decimal" class="r sm" aria-label="Цена"></td></tr>`).join('')}
      ${g.map(t => `<tr><td><b>${esc(t.code)}</b> ${esc(t.name)} <span class="pill gift">новый</span></td><td><select name="a${t.id}"><option value="client">Передан клиенту</option><option value="keep">Оставить как есть</option></select></td><td></td></tr>`).join('')}
      </tbody></table></div>${field('Клиент (для набора)', 'client', '', { ph: 'Имя клиента' })}
      <div class="actions"><button class="btn" id="cok">Закрыть дом</button></div></form>`, (m, close) => $('#cf2', m).addEventListener('submit', e => { e.preventDefault(); act($('#cok', m), async () => {
      const v = collect($('#cf2', m)), groups = { stock: [], client: [] };
      for (const t of [...live, ...g]) { const a = v['a' + t.id]; if (a === 'sold') await call('toolMove', { ids: [t.id], status: 'sold', price: v['p' + t.id] }); else if (groups[a]) groups[a].push(t.id); }
      if (groups.stock.length) await call('toolMove', { ids: groups.stock, status: 'stock', note: 'После дома ' + k.name });
      if (groups.client.length) await call('toolMove', { ids: groups.client, status: 'client', holder: v.client || k.name });
      const r = await call('kitSave', { k: { id: k.id, name: k.name, deal_id: k.deal_id, address: k.address, note: k.note, closed: true } }); T.kits = r.kits;
      close(); toast('Дом закрыт'); pageKit(k.id);
    }); }));
  }

  // ---------- сканер ----------
  const parse = s => { const m = /(?:#tool\/|^)\s*(T\d{4,6})\b/i.exec(String(s).trim()); return m ? m[1].toUpperCase() : null; };
  function stop() { if (T.timer) clearInterval(T.timer); T.timer = null; if (T.stream) T.stream.getTracks().forEach(t => t.stop()); T.stream = null; }
  async function pageScan(kitId) {
    await load();
    const st = { mode: kitId ? 'check' : 'card', kit: kitId || '', batch: [], seen: new Set(), last: '', lastAt: 0 };
    $('#main').innerHTML = `<div class="head"><h1>Сканер</h1></div>
      ${segm('smode', st.mode, [['card', 'Открыть карточку'], ['batch', 'Пакетом'], ['check', 'Проверка дома']])}
      <div class="scan"><video id="cam" playsinline muted autoplay></video><div class="aim"></div><p class="mute small" id="cmsg">Включаю камеру…</p></div>
      <button class="btn ghost sm" id="camon" hidden>Включить камеру</button>
      <form id="man" class="addrow scanman"><input name="code" placeholder="Код вручную: T0001" autocapitalize="characters" aria-label="Код вручную"><button class="btn sm">Найти</button></form>
      <div id="sout"></div>`;
    const out = $('#sout'), msg = t => { const c = $('#cmsg'); if (c) c.textContent = t; };
    const drawOut = () => {
      if (st.mode === 'card') { out.innerHTML = '<p class="mute">Наведите камеру на QR — откроется карточка инструмента.</p>'; return; }
      if (st.mode === 'batch') {
        const list = st.batch.map(id => T.tools.find(t => t.id === id)).filter(Boolean);
        out.innerHTML = `<section class="panel"><div class="ph"><h2>Отсканировано: ${list.length}</h2>${list.length ? '<button class="link small" id="bclr">Очистить</button>' : ''}</div>
          ${list.length ? `<ul class="slist">${list.map(t => `<li><b>${esc(t.code)}</b> ${esc(t.name)} ${pillT(t)}<button class="x" data-rm="${t.id}" aria-label="Убрать">×</button></li>`).join('')}</ul>
          <div class="actions">${[['issued', 'Выдать'], ['stock', 'Вернули на склад'], ['site', 'На объект'], ['repair', 'В ремонт']].map(([k, l]) => `<button class="btn${k === 'issued' ? '' : ' ghost'} sm" data-bmv="${k}">${l}</button>`).join('')}</div>` : '<p class="mute">Сканируйте наклейки по очереди — список соберётся здесь.</p>'}</section>`;
        $$('[data-rm]', out).forEach(b => b.addEventListener('click', () => { st.batch = st.batch.filter(i => i !== Number(b.dataset.rm)); st.seen.clear(); drawOut(); }));
        $$('[data-bmv]', out).forEach(b => b.addEventListener('click', () => moveModal(st.batch.slice(), b.dataset.bmv, () => { st.batch = []; st.seen.clear(); drawOut(); })));
        const bc = $('#bclr', out); if (bc) bc.addEventListener('click', () => { st.batch = []; st.seen.clear(); drawOut(); });
        return;
      }
      const kits = T.kits.filter(k => !k.closed), exp = T.tools.filter(t => String(t.kit_id) === String(st.kit) && !['sold', 'client', 'lost'].includes(t.status));
      const found = exp.filter(t => st.seen.has(t.code)), miss = exp.filter(t => !st.seen.has(t.code));
      out.innerHTML = `<section class="panel">${field('Какой дом проверяем', 'ckit', st.kit, { type: 'select', options: [['', '— выберите —'], ...kits.map(k => [k.id, k.name])] })}
        ${st.kit ? `<div class="kv big"><span>Нашли</span><b class="okc">${found.length} из ${exp.length}</b><span>Не хватает</span><b class="${miss.length ? 'neg' : 'okc'}">${miss.length}</b></div>
        ${miss.length ? `<h3>Не хватает</h3><ul class="slist">${miss.map(t => `<li><a href="#tool/${esc(t.code)}"><b>${esc(t.code)}</b> ${esc(t.name)}</a> ${pillT(t)} ${where(t)}</li>`).join('')}</ul>` : `<p class="okc"><b>Все на месте.</b></p>`}
        ${found.length ? `<h3>Нашли</h3><ul class="slist">${found.map(t => `<li>✓ <b>${esc(t.code)}</b> ${esc(t.name)}</li>`).join('')}</ul>` : ''}` : ''}</section>`;
      const ck = $('[name=ckit]', out); ck.addEventListener('change', () => { st.kit = ck.value; st.seen.clear(); drawOut(); });
    };
    const hit = code => {
      const now = Date.now(); if (code === st.last && now - st.lastAt < 2500) return; st.last = code; st.lastAt = now;
      const t = T.tools.find(x => x.code === code);
      if (navigator.vibrate) navigator.vibrate(60);
      if (st.mode === 'card') { stop(); location.hash = 'tool/' + code; return; }
      if (!t) { toast(`${code}: такого инструмента нет в списке`, true); return; }
      if (st.mode === 'batch') { if (!st.batch.includes(t.id)) { st.batch.push(t.id); toast(`${t.code} · ${t.name}`); } }
      else { if (!st.kit) { toast('Сначала выберите дом', true); return; } if (String(t.kit_id) !== String(st.kit)) toast(`${t.code} — из другого дома: ${kitName(t.kit_id) || 'без дома'}`, true); else { st.seen.add(t.code); toast(`✓ ${t.code} · ${t.name}`); } }
      drawOut();
    };
    $$('[name=smode]').forEach(r => r.addEventListener('change', () => { st.mode = r.value; st.seen.clear(); drawOut(); }));
    $('#man').addEventListener('submit', e => { e.preventDefault(); const c = parse($('[name=code]', e.target).value); if (!c) return toast('Код вида T0001', true); $('[name=code]', e.target).value = ''; hit(c); });
    drawOut();
    const start = async () => {
      stop(); $('#camon').hidden = true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Камера недоступна в этом браузере — введите код вручную.'); return; }
      try { T.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
      catch (e) { msg('Нет доступа к камере. Разрешите камеру для jurkujurku.com в настройках браузера или введите код вручную.'); $('#camon').hidden = false; return; }
      const v = $('#cam'); if (!v) return stop(); v.srcObject = T.stream; try { await v.play(); } catch (e) {}
      let det = null;
      if ('BarcodeDetector' in window) { try { const f = await BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {} }
      if (!det) await loadScript('vendor/jsqr.min.js');
      msg('Наведите на QR-наклейку'); const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }); let busy = false;
      T.timer = setInterval(async () => {
        if (busy || !v.videoWidth) return; busy = true;
        try {
          let raw = null;
          if (det) { const r = await det.detect(v); raw = r[0] && r[0].rawValue; }
          else { const sc = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * sc); cv.height = Math.round(v.videoHeight * sc); cx.drawImage(v, 0, 0, cv.width, cv.height);
            const r = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' }); raw = r && r.data; }
          const code = raw && parse(raw); if (code) hit(code);
        } catch (e) {} finally { busy = false; }
      }, 220);
    };
    $('#camon').addEventListener('click', start);
    start();
  }

  // ---------- маршруты ----------
  const PAGES = ['tools', 'tool', 'kits', 'kit', 'scan'];
  async function page(p, id) {
    if (!PAGES.includes(p)) return false;
    if (p === 'tools') await pageTools(); else if (p === 'tool') await pageTool(id); else if (p === 'kits') await pageKits();
    else if (p === 'kit') await pageKit(Number(id)); else await pageScan(id ? Number(id) : null);
    return true;
  }
  return { page, stop, labels, qrSvg, parse, PAGES };
})();
