// CRM юрку — страница https://jurkujurku.com/crm/. Данные и права — на сервере api.jurkujurku.com (jurku-worker, src/crm.js).
'use strict';
const API = (window.CRM_API || 'https://api.jurkujurku.com') + '/crm';
const TK = 'jurku-crm-token';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rub = v => Math.round(Number(v) || 0).toLocaleString('ru-RU') + ' ₽';
const dmy = iso => (iso ? iso.split('-').reverse().join('.') : '');
const when = ms => { if (!ms) return ''; const d = new Date(ms), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' }); };
const isoToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

const STAGE = { new: 'Новая заявка', contact: 'Связались', measure: 'Замер и проект', contractors: 'Подрядчики', approval: 'На согласовании', approved: 'Одобрено', contract: 'Договор подписан', work: 'В работе', done: 'Сдано', lost: 'Отказ' };
const PRE = ['new', 'contact', 'measure', 'contractors', 'lost'], POST = ['approved', 'contract', 'work', 'done'];
const APPROVAL = { none: '', pending: 'На согласовании', approved: 'Одобрено', rejected: 'На доработке' };
const LINK_ST = { request: 'Запросили цену', offer: 'Есть предложение', agreed: 'Договорились', contract: 'Договор подписан', done: 'Работы сданы', paid: 'Оплачено', declined: 'Отказались' };
const CLIENT_KIND = { person: 'Физлицо', ip: 'ИП', ooo: 'Компания' };
const CONTR_KIND = { ooo: 'ООО / АО', ip: 'ИП', self: 'Самозанятый', person: 'Физлицо' };
const PRODUCT = { kitchen: 'Кухня', house: 'Дом', fronts: 'Фасады', other: 'Другое' };
const SOURCE = { site: 'Заявка с сайта', brochure: 'Контакты за фото проекта', manual: 'Создана вручную' };
const ROLE = { owner: 'Владелец', sales: 'Продавец', acc: 'Бухгалтер', tools: 'Инструмент' };
const REQ = {
  person: [['pass', 'Паспорт: серия и номер'], ['pass_by', 'Кем выдан'], ['pass_date', 'Дата выдачи', 'date'], ['addr', 'Адрес регистрации', 'wide'], ['inn', 'ИНН (если есть)', 'inn']],
  self: [['inn', 'ИНН', 'inn'], ['pass', 'Паспорт: серия и номер'], ['addr', 'Адрес регистрации', 'wide'], ['bank', 'Банк'], ['bik', 'БИК', 'bik'], ['rs', 'Счёт получателя', 'rs'], ['ks', 'Корр. счёт', 'ks']],
  ip: [['inn', 'ИНН', 'inn'], ['ogrn', 'ОГРНИП'], ['addr', 'Адрес', 'wide'], ['bank', 'Банк'], ['bik', 'БИК', 'bik'], ['rs', 'Расчётный счёт', 'rs'], ['ks', 'Корр. счёт', 'ks']],
  ooo: [['inn', 'ИНН', 'inn'], ['kpp', 'КПП', 'kpp'], ['ogrn', 'ОГРН'], ['addr', 'Юридический адрес', 'wide'], ['director', 'В лице кого: должность и ФИО в родительном падеже'], ['basis', 'Действует на основании'], ['bank', 'Банк'], ['bik', 'БИК', 'bik'], ['rs', 'Расчётный счёт', 'rs'], ['ks', 'Корр. счёт', 'ks']]
};
// подсказки для бухгалтера: длина ИНН, БИК, счетов
const CHECK = { inn: v => !v || /^(\d{10}|\d{12})$/.test(v) || 'ИНН — 10 цифр у компании, 12 у ИП и физлица', kpp: v => !v || /^\d{9}$/.test(v) || 'КПП — 9 цифр', bik: v => !v || /^\d{9}$/.test(v) || 'БИК — 9 цифр', rs: v => !v || /^\d{20}$/.test(v) || 'Счёт — 20 цифр', ks: v => !v || /^\d{20}$/.test(v) || 'Корр. счёт — 20 цифр' };

const S = { t: null, me: null, team: [], deals: [], contractors: null, company: null, cur: null, f: { tab: 'active', q: '', sales: '' } };
try { S.t = localStorage.getItem(TK); } catch (e) {}

async function call(a, data = {}) {
  let r, j;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);   // кнопка не должна висеть серой, если сервер не ответил
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a, t: S.t }, data)), signal: ctl.signal }); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'Сервер не ответил за 25 секунд. Попробуйте ещё раз.' : 'Сервер недоступен или оборвал запрос. Попробуйте ещё раз через минуту.'); }
  finally { clearTimeout(timer); }
  try { j = await r.json(); } catch (e) { throw new Error(`Сервер вернул ошибку ${r.status}. Попробуйте ещё раз через минуту.`); }
  if (!j.ok) { if (j.error === 'AUTH') { signOut(true); throw new Error('Войдите заново'); } throw new Error(j.error || 'Ошибка'); }
  return j;
}
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', bad ? 'alert' : 'status');
  $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), bad ? 5000 : 2600); setTimeout(() => t.remove(), bad ? 5600 : 3200);
}
async function act(btn, fn) {   // кнопка на время запроса неактивна, ошибка — тостом
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; }
}
function signOut(silent) {
  if (!silent && S.t) call('logout').catch(() => {});
  S.t = null; S.me = null; try { localStorage.removeItem(TK); } catch (e) {}
  renderLogin();
}
const genPassword = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(12)); return [0, 4, 8].map(i => [...r.slice(i, i + 4)].map(x => a[x % a.length]).join('')).join('-'); };

// ---------- поля форм ----------
const field = (label, name, value, o = {}) => {
  const id = 'f' + Math.random().toString(36).slice(2, 8), dis = o.disabled ? ' disabled' : '', cls = 'fld' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '');
  let inp;
  if (o.type === 'select') inp = `<select id="${id}" name="${name}"${dis}>${o.options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  else if (o.type === 'textarea') inp = `<textarea id="${id}" name="${name}" rows="${o.rows || 3}"${dis} placeholder="${esc(o.ph || '')}">${esc(value)}</textarea>`;
  else inp = `<input id="${id}" name="${name}" type="${o.type || 'text'}" value="${esc(value)}"${dis}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.num ? ' inputmode="decimal"' : ''}${o.check ? ` data-check="${o.check}"` : ''}${o.auto ? ` autocomplete="${o.auto}"` : ''}${o.req ? ' required' : ''}>`;
  return `<div class="${cls}"><label for="${id}">${esc(label)}</label>${inp}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}<em class="warn"></em></div>`;
};
const reqFields = (kind, req, prefix, disabled) => (REQ[kind] || REQ.ooo).map(([k, l, t]) => field(l, prefix + k, (req || {})[k], { disabled, type: t === 'date' ? 'date' : 'text', wide: t === 'wide', check: CHECK[t] ? t : '' })).join('');
// собрать значения: имена вида «c.req.inn» превращаются во вложенные объекты
function collect(root) {
  const o = {};
  for (const el of $$('[name]', root)) {
    if (el.disabled && !el.dataset.keep) continue;
    if (el.type === 'radio' && !el.checked) continue;
    const path = el.name.split('.'); let cur = o;
    path.slice(0, -1).forEach(p => { cur = cur[p] = cur[p] || {}; });
    cur[path[path.length - 1]] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return o;
}
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.check) return;
  const r = CHECK[el.dataset.check](el.value.replace(/\s/g, '')), w = el.parentElement.querySelector('.warn');
  if (w) w.textContent = r === true ? '' : r;
});
const segm = (name, value, opts, disabled) => `<div class="seg" role="radiogroup">${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${v === value ? ' checked' : ''}${disabled ? ' disabled' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;
function modal(html, onReady) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" data-close aria-label="Закрыть">×</button>${html}</div>`;
  document.body.appendChild(m); document.body.classList.add('noscroll');
  const close = () => { m.remove(); document.body.classList.remove('noscroll'); };
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  const f = $('input, select, textarea', m); if (f) setTimeout(() => f.focus(), 30);
  if (onReady) onReady(m, close); return close;
}
const logo = `<svg viewBox="0 0 372 94" aria-label="юрку" role="img"><path d="M73.19 73.19C50.44 73.19 37.44 65.78 34.58 46.8H26.9V70.85H0V2.34H26.9V26.78H34.58C37.44 7.28 50.31 0 73.32 0C99.32 0 112.71 10.01 112.71 36.66C112.71 63.31 99.32 73.19 73.19 73.19ZM73.32 55.25C79.69 55.25 82.16 50.44 82.16 36.66C82.16 22.75 79.56 17.94 73.32 17.94C66.82 17.94 64.35 22.88 64.35 36.66C64.35 50.57 66.82 55.25 73.32 55.25Z"/><path d="M120.905 93.73V2.34H149.505L150.805 12.74C155.355 4.55 162.375 0 173.165 0C189.545 0 199.555 8.58 199.555 36.92C199.555 65.39 189.415 73.19 173.035 73.19C162.895 73.19 155.32 71.85 150.805 66.66V93.73H120.905ZM159.905 56.16C166.535 56.16 169.005 51.09 169.005 37.31C169.005 23.53 166.405 18.85 159.905 18.85C153.275 18.85 150.805 23.79 150.805 37.31C150.805 51.22 153.275 56.16 159.905 56.16Z"/><path d="M210.788 70.85V2.34H240.688V25.22H249.32L258.21 2.34H286.29L273.8 33.41L293.19 70.85H261.34L250.58 45.24H240.688V70.85H210.788Z"/><path d="M302.504 93.6V73.71H305.394C312.674 73.71 313.714 73.06 315.924 68.12L317.484 64.22L293.744 2.34H323.674L333.164 40.22L344.044 2.34H371.434L345.044 72.41C338.674 89.83 334.514 93.6 316.704 93.6H302.504Z"/></svg>`;

// ---------- вход ----------
async function renderLogin() {
  document.body.className = 'out';
  $('#app').innerHTML = `<main class="login"><div class="lbox">${logo}<h1>CRM</h1><p class="mute">Сделки, подрядчики и документы для бухгалтера</p>
    <form id="lf"><div class="fld"><label for="lg">Логин</label><input id="lg" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
    <div class="fld"><label for="pw">Пароль</label><input id="pw" name="password" type="password" autocomplete="current-password" required></div>
    <button class="btn" id="lgo">Войти</button></form>
    <p class="small mute">Логин и пароль выдаёт владелец. Забыли — напишите ему, он задаст новый.</p>
    <button class="link small" id="own">Я владелец: первый вход или новый пароль</button></div></main>`;
  $('#lf').addEventListener('submit', e => { e.preventDefault(); act($('#lgo'), async () => { const v = collect($('#lf')); const r = await call('login', v); start(r); }); });
  $('#own').addEventListener('click', ownerFlow);
  try { const s = await call('status'); if (!s.owner) { $('#own').textContent = 'Первый запуск: создать вход владельца'; $('#own').classList.add('strong'); } } catch (e) {}
}
function ownerFlow() {
  modal(`<h2>Вход владельца</h2><p>Пришлём одноразовый код в Telegram, в чат с ботом @jurkupietari_bot, куда приходят заявки. С ним вы зададите свой логин и пароль.</p>
    <button class="btn" id="oc">Прислать код</button>
    <form id="of" hidden><div class="grid2">${field('Код из Telegram', 'code', '', { auto: 'one-time-code', num: true, req: true })}${field('Ваше имя', 'name', 'Таня')}${field('Логин', 'login', 'tanya', { auto: 'username', req: true })}${field('Новый пароль', 'password', '', { type: 'password', auto: 'new-password', hint: 'От 8 символов', req: true })}</div>
    <button class="btn" id="og">Сохранить и войти</button></form>`, (m, close) => {
    $('#oc', m).addEventListener('click', () => act($('#oc', m), async () => { await call('ownerCode'); toast('Код отправлен в Telegram'); $('#of', m).hidden = false; $('#oc', m).textContent = 'Прислать ещё раз'; $('[name=code]', m).focus(); }));
    $('#of', m).addEventListener('submit', e => { e.preventDefault(); act($('#og', m), async () => { const r = await call('ownerSetup', collect($('#of', m))); close(); start(r); }); });
  });
}
function start(r) { S.t = r.token; try { localStorage.setItem(TK, r.token); } catch (e) {} S.me = r.me; boot(); }

// ---------- кухни из конструктора (crm/kitchen/) в сделке ----------
function kitchensBlock(x) {
  const d = x.deal, ks = x.kitchens || [], site = (d.projects || []).filter(([t]) => t === 'kitchen');
  return `<div class="proj">${ks.map(k => `<a href="kitchen/#k=${k.id}">${esc(k.name)}</a> <span class="mute small">— конструктор кухни, ${esc(k.by || '')}${k.updated ? ', ' + when(k.updated) : ''}</span>`).join('<br>')}
    <div class="actions" style="margin-top:8px"><a class="btn sm ghost" href="kitchen/#deal=${d.id}">Новая кухня в конструкторе</a>${site.map(([, u], i) => `<a class="btn sm ghost" href="kitchen/#deal=${d.id}&import=${encodeURIComponent(u)}">Кухню с сайта${site.length > 1 ? ' ' + (i + 1) : ''} — в конструктор</a>`).join('')}</div></div>`;
}

// ---------- оболочка ----------
const NAV = {
  owner: [['approval', 'Согласование'], ['deals', 'Сделки'], ['kitchen', 'Конструктор кухни'], ['contractors', 'Подрядчики'], ['tools', 'Инструмент'], ['books', 'Бухгалтерия'], ['team', 'Команда'], ['company', 'Компания']],
  tools: [['tools', 'Инструмент'], ['kits', 'Дома'], ['scan', 'Сканер']],
  sales: [['deals', 'Мои сделки'], ['kitchen', 'Конструктор кухни'], ['contractors', 'Подрядчики']],
  acc: [['deals', 'Сделки'], ['books', 'Выгрузки'], ['contractors', 'Подрядчики']]
};
async function boot() {
  if (!S.t) return renderLogin();
  try { const r = await call('me'); S.me = r.me; S.team = r.team; } catch (e) { if (!S.t) return; return renderFatal(e.message); }
  document.body.className = 'in role-' + S.me.role;
  $('#app').innerHTML = `<header class="top"><a class="brand" href="#">${logo}<span>CRM</span></a>
    <nav>${NAV[S.me.role].map(([k, t]) => `<a href="${k === 'kitchen' ? 'kitchen/' : '#' + k}" data-nav="${k}">${t}<b class="badge" data-badge="${k}" hidden></b></a>`).join('')}</nav>
    <div class="who"><a href="#profile" data-nav="profile">${esc(S.me.name)}<small>${ROLE[S.me.role]}</small></a><button class="link" id="out">Выйти</button></div></header>
    <main id="main" tabindex="-1"></main>`;
  $('#out').addEventListener('click', () => signOut());
  route();
}
function renderFatal(msg) { $('#app').innerHTML = `<main class="login"><div class="lbox">${logo}<p>${esc(msg)}</p><button class="btn" onclick="location.reload()">Обновить</button></div></main>`; }
window.addEventListener('hashchange', () => { if (S.me) route(); });
async function route() {
  const h = location.hash.slice(1), [p, id] = h.split('/');
  if (typeof Tools !== 'undefined') Tools.stop();   // камера сканера выключается при любом переходе
  let page = p || (S.me.role === 'owner' ? 'approval' : S.me.role === 'tools' ? 'tools' : 'deals');
  if (S.me.role === 'tools' && !Tools.PAGES.includes(page) && page !== 'profile') page = 'tools';   // «Инструмент» видит только инструмент
  const navOf = { deal: 'deals', new: 'deals', tool: S.me.role === 'tools' ? 'tools' : 'tools', kit: S.me.role === 'tools' ? 'kits' : 'tools', kits: S.me.role === 'tools' ? 'kits' : 'tools', scan: S.me.role === 'tools' ? 'scan' : 'tools' };
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === page || a.dataset.nav === navOf[page]));
  $$('.modal').forEach(m => m.remove()); document.body.classList.remove('noscroll');   // при переходе (и кнопке «Назад») окна закрываются
  const main = $('#main'); main.innerHTML = '<div class="loading">Загружаю…</div>';
  try {
    if (Tools.PAGES.includes(page) && ['owner', 'tools'].includes(S.me.role)) await Tools.page(page, id);
    else if (page === 'deal' && id) await pageDeal(Number(id));
    else if (page === 'new') await pageNew();
    else if (page === 'approval' && S.me.role === 'owner') await pageApproval();
    else if (page === 'contractors') await pageContractors();
    else if (page === 'team' && S.me.role === 'owner') await pageTeam();
    else if (page === 'company' && S.me.role === 'owner') await pageCompany();
    else if (page === 'books' && S.me.role !== 'sales') await pageBooks();
    else if (page === 'profile') pageProfile();
    else await pageDeals();
  } catch (e) { main.innerHTML = `<div class="empty"><p>${esc(e.message)}</p><a class="btn ghost" href="#deals">К сделкам</a></div>`; }
  window.scrollTo(0, 0);
}
async function loadDeals() {
  S.deals = (await call('deals')).deals;
  const pend = S.deals.filter(d => d.approval === 'pending').length, fresh = S.deals.filter(d => d.stage === 'new').length;
  const set = (k, n) => { const b = $(`[data-badge="${k}"]`); if (b) { b.hidden = !n; b.textContent = n; } };
  if (S.me.role === 'owner') set('approval', pend); else if (S.me.role === 'sales') set('deals', fresh);
  return S.deals;
}
// вознаграждение продавца: ставка из «Команды», начисляется с оплат клиента (как в реестре для бухгалтера)
const rewardOf = (price, paid, pct) => ({ pct: pct || 0, total: Math.round((price || 0) * (pct || 0)) / 100, earned: Math.round((paid || 0) * (pct || 0)) / 100 });
const pctTxt = v => String(v || 0).replace('.', ',') + '%';
// две ставки: дома — commission_house, кухни, фасады и прочее — commission
const rateFor = (product, u) => (!u ? 0 : product === 'house' ? u.commission_house || 0 : u.commission || 0);
const pill = d => `<span class="pill st-${d.stage}">${STAGE[d.stage] || d.stage}</span>${d.approval === 'rejected' ? '<span class="pill warnp">На доработке</span>' : ''}`;

// ---------- список сделок ----------
const TABS = [['active', 'В работе'], ['new', 'Новые'], ['pending', 'На согласовании'], ['approved', 'Одобренные'], ['done', 'Сданы'], ['lost', 'Отказ'], ['all', 'Все']];
const inTab = (d, t) => t === 'all' ? true : t === 'active' ? !['done', 'lost'].includes(d.stage) : t === 'new' ? d.stage === 'new' : t === 'pending' ? d.approval === 'pending' : t === 'approved' ? d.approval === 'approved' && !['done', 'lost'].includes(d.stage) : d.stage === t;
async function pageDeals() {
  await loadDeals();
  const r = S.me.role, main = $('#main');
  const tabs = r === 'acc' ? [['active', 'В работе'], ['done', 'Сданы'], ['all', 'Все']] : TABS;
  if (!tabs.some(([k]) => k === S.f.tab)) S.f.tab = 'active';
  main.innerHTML = `<div class="head"><h1>${r === 'sales' ? 'Мои сделки' : 'Сделки'}</h1>${r !== 'acc' ? '<a class="btn" href="#new">Новая сделка</a>' : ''}</div>
    ${r === 'acc' ? '<p class="mute lead">Здесь только сделки, которые одобрил владелец. Документы и выгрузки — в карточке сделки и в разделе «Выгрузки».</p>' : ''}
    ${r === 'sales' ? '<p class="mute lead">Заявки с сайта приходят сюда сами. Позвоните клиенту, подберите подрядчиков и отправьте сделку владельцу на согласование.</p>' : ''}
    ${r === 'sales' ? salesSummary() : ''}
    <div class="bar"><div class="chips">${tabs.map(([k, t]) => `<button class="chip${S.f.tab === k ? ' on' : ''}" data-tab="${k}">${t}<i>${S.deals.filter(d => inTab(d, k)).length}</i></button>`).join('')}</div>
    <div class="filters"><input type="search" id="q" placeholder="Клиент, телефон, номер" value="${esc(S.f.q)}" aria-label="Поиск">
    ${r === 'owner' ? `<select id="fs" aria-label="Продавец"><option value="">Все продавцы</option><option value="none"${S.f.sales === 'none' ? ' selected' : ''}>Без продавца</option>${S.team.map(u => `<option value="${u.id}"${String(u.id) === S.f.sales ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}</div></div>
    <div id="list"></div>`;
  const draw = () => {
    const q = S.f.q.toLowerCase().replace(/\s/g, ''), rows = S.deals.filter(d => inTab(d, S.f.tab) && (!q || [d.client, d.phone, d.num, d.title, d.contract_no].join(' ').toLowerCase().replace(/\s/g, '').includes(q))
      && (!S.f.sales || (S.f.sales === 'none' ? !d.sales_id : String(d.sales_id) === S.f.sales)));
    $('#list').innerHTML = rows.length ? `<div class="tbl"><table class="deals"><thead><tr><th>№</th><th>Клиент</th><th>Что делаем</th><th>Этап</th><th class="r">Цена</th>${r === 'sales' ? '<th class="r">Вам</th>' : ''}${r !== 'sales' ? '<th class="r">Оплачено</th><th>Продавец</th>' : ''}<th>Обновлено</th></tr></thead><tbody>
      ${rows.map(d => `<tr data-go="${d.id}" tabindex="0"><td class="num">${d.num}</td><td><b>${esc(d.client || '—')}</b><small>${esc(d.phone || '')}</small></td><td>${PRODUCT[d.product] || ''}<small>${esc(d.title || '')}</small></td><td>${pill(d)}</td><td class="r" data-l="Цена">${d.price ? rub(d.price) : '—'}</td>${r === 'sales' ? `<td class="r rw" data-l="Вам">${d.price && rateFor(d.product, S.me) && d.stage !== 'lost' ? rub(rewardOf(d.price, 0, rateFor(d.product, S.me)).total) : '—'}</td>` : ''}${r !== 'sales' ? `<td class="r" data-l="Оплачено">${d.paid ? rub(d.paid) : '—'}</td><td data-l="Продавец">${esc(d.sales || 'без продавца')}</td>` : ''}<td class="mute upd">${when(d.updated)}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty"><p>${S.deals.length ? 'Ничего не нашлось.' : r === 'acc' ? 'Одобренных сделок пока нет.' : 'Сделок пока нет. Заявки с сайта появятся здесь сами.'}</p></div>`;
  };
  draw();
  main.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { S.f.tab = t.dataset.tab; $$('.chip', main).forEach(c => c.classList.toggle('on', c === t)); draw(); } });
  $('#q').addEventListener('input', e => { S.f.q = e.target.value; draw(); });
  if ($('#fs')) $('#fs').addEventListener('change', e => { S.f.sales = e.target.value; draw(); });
}
document.addEventListener('click', e => { const r = e.target.closest('[data-go]'); if (r && !e.target.closest('a, button, input, select')) location.hash = 'deal/' + r.dataset.go; });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.go) location.hash = 'deal/' + e.target.dataset.go; });

// ---------- согласование (владелец) ----------
async function pageApproval() {
  await loadDeals();
  const p = S.deals.filter(d => d.approval === 'pending'), fresh = S.deals.filter(d => !d.sales_id && !['done', 'lost'].includes(d.stage));
  $('#main').innerHTML = `<div class="head"><h1>Согласование</h1></div>
    <p class="mute lead">Продавцы присылают сюда сделки с ценой и подрядчиками. После одобрения сделка получает номер договора и уходит бухгалтеру.</p>
    ${p.length ? `<div class="cards">${p.map(d => `<a class="card" href="#deal/${d.id}"><div class="ct"><b>№ ${d.num} · ${esc(d.client)}</b><span class="pill st-approval">ждёт решения</span></div>
      <p>${PRODUCT[d.product] || ''}: ${esc(d.title)}</p><div class="kv"><span>Цена клиенту</span><b>${rub(d.price)}</b>${d.calc ? `<span>По конструктору</span><b>${rub(d.calc)}</b>` : ''}<span>Продавец</span><b>${esc(d.sales || '—')}</b></div></a>`).join('')}</div>`
      : '<div class="empty"><p>Нет сделок на согласовании.</p></div>'}
    ${fresh.length ? `<h2 class="sub">Заявки без продавца</h2><p class="mute">Пока в CRM нет активных продавцов, заявки с сайта ждут здесь. Откройте и передайте продавцу.</p><div class="cards">${fresh.map(d => `<a class="card" href="#deal/${d.id}"><div class="ct"><b>№ ${d.num} · ${esc(d.client)}</b>${pill(d)}</div><p>${esc(d.phone || '')} · ${esc(d.title)}</p></a>`).join('')}</div>` : ''}`;
}

// ---------- новая сделка ----------
async function pageNew() {
  if (S.me.role === 'acc') { location.hash = 'deals'; return; }
  const co = S.company || (S.company = (await call('company')).company);
  $('#main').innerHTML = `<div class="head"><h1>Новая сделка</h1><a class="link" href="#deals">← к сделкам</a></div>
    <form id="nf" class="panel"><h2>Клиент</h2>${segm('client.kind', 'person', Object.entries(CLIENT_KIND))}
    <div class="grid2">${field('Имя или название', 'client.name', '', { req: true })}${field('Телефон', 'client.phone', '', { type: 'tel', req: true })}${field('E-mail', 'client.email', '', { type: 'email' })}</div>
    <h2>Что делаем</h2><div class="grid2">${field('Продукт', 'deal.product', 'kitchen', { type: 'select', options: Object.entries(PRODUCT) })}${field('Коротко', 'deal.title', '', { ph: 'Кухня угловая 3 м, фасады шалфей' })}
    ${field('Адрес объекта', 'deal.address', '', { wide: true })}${field('Цена клиенту, ₽', 'deal.price', '', { num: true })}${field('Предоплата, %', 'deal.prepay', co.prepay || 50, { num: true })}${field('Срок', 'deal.due', '', { ph: '8 недель' })}
    ${S.me.role === 'owner' ? field('Продавец', 'deal.sales_id', S.me.id, { type: 'select', options: S.team.map(u => [u.id, u.name]) }) : ''}${field('Заметки', 'deal.note', '', { type: 'textarea', wide: true })}</div>
    <div class="actions"><button class="btn" id="nb">Создать сделку</button></div></form>`;
  $('#nf').addEventListener('submit', e => { e.preventDefault(); act($('#nb'), async () => { const v = collect($('#nf')); const r = await call('dealSave', v); toast('Сделка создана'); location.hash = 'deal/' + r.deal.deal.id; }); });
}

// ---------- карточка сделки ----------
async function pageDeal(id) {
  const [r] = await Promise.all([call('deal', { id }), S.contractors ? null : loadContractors(), S.company || S.me.role === 'sales' ? null : call('company').then(x => { S.company = x.company; }),
    S.me.role === 'owner' ? call('me').then(x => { S.team = x.team; }) : null]);   // владелец мог только что добавить продавца
  S.cur = r.deal; drawDeal();
}
async function loadContractors() { S.contractors = (await call('contractors')).contractors; return S.contractors; }
const allowedStages = x => {
  const d = x.deal, r = S.me.role;
  if (r === 'owner') return Object.keys(STAGE).filter(s => s !== 'approval' && (d.approval === 'approved' || !POST.includes(s)));
  if (d.approval === 'approved') return POST;
  if (r === 'sales' && d.approval !== 'pending') return PRE;
  return [];
};
function contractorOptions(sel) {
  const groups = {}; for (const c of S.contractors || []) (groups[c.info.cat || 'Без категории'] = groups[c.info.cat || 'Без категории'] || []).push(c);
  return `<option value="">— выберите —</option>` + Object.keys(groups).sort((a, b) => a.localeCompare(b, 'ru')).map(g => `<optgroup label="${esc(g)}">${groups[g].map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
}
function drawDeal() {
  const x = S.cur, d = x.deal, c = x.client, can = x.can, r = S.me.role, main = $('#main');
  const paidIn = x.payments.filter(p => p.dir === 'in').reduce((s, p) => s + p.amount, 0), linksSum = x.links.filter(l => l.status !== 'declined').reduce((s, l) => s + l.amount, 0);
  const st = allowedStages(x), approved = d.approval === 'approved';
  const projects = (d.projects || []).map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${PRODUCT[t] || 'Проект'} в конструкторе</a>${r === 'owner' ? ` · <a href="${esc(u.replace('jurkujurku.com/#', 'jurkujurku.com/kabinet/#'))}" target="_blank" rel="noopener">в версии владельца</a>` : ''}`).join('<br>');
  main.innerHTML = `<div class="head deal-h"><div><a class="link small" href="#deals">← к сделкам</a><h1>№ ${d.num} · ${esc(c.name || 'Без имени')}</h1>
      <p class="mute">${pill(d)} ${SOURCE[d.source] || ''}${d.order_id ? ' № ' + esc(d.order_id) : ''} · создана ${when(d.created)}${x.sales ? ' · продавец ' + esc(x.sales.name) : ''}</p></div></div>
    <div class="dgrid"><div class="dmain">
    ${d.approval === 'rejected' && d.approval_note ? `<div class="note warnbox"><b>Владелец вернул на доработку:</b> ${esc(d.approval_note)}</div>` : ''}
    <form id="df" class="panel"><h2>Клиент</h2>
      ${segm('client.kind', c.kind, Object.entries(CLIENT_KIND), !can.req)}
      <div class="grid2">${field(c.kind === 'ooo' ? 'Название' : c.kind === 'ip' ? 'ИП: ФИО' : 'ФИО', 'client.name', c.name, { disabled: !can.req })}${field('Телефон', 'client.phone', c.phone, { type: 'tel', disabled: !can.req })}${field('E-mail', 'client.email', c.email, { type: 'email', disabled: !can.req })}</div>
      <details class="req"${approved || c.kind !== 'person' ? ' open' : ''}><summary>Реквизиты для договора</summary><div class="grid2" id="creq">${reqFields(c.kind, c.req, 'client.req.', !can.req)}</div></details>
      <h2>Сделка</h2><div class="grid2">
      ${field('Продукт', 'deal.product', d.product, { type: 'select', options: Object.entries(PRODUCT), disabled: !can.edit })}${field('Что делаем', 'deal.title', d.title, { disabled: !can.edit, ph: 'Кухня угловая 3 м, фасады шалфей' })}
      ${field('Адрес объекта', 'deal.address', d.address, { wide: true, disabled: !can.edit })}
      ${field('Цена клиенту, ₽', 'deal.price', d.price || '', { num: true, disabled: !can.edit, hint: d.calc ? 'По конструктору ' + rub(d.calc) : '' })}${field('Предоплата, %', 'deal.prepay', d.prepay, { num: true, disabled: !can.edit })}${field('Срок', 'deal.due', d.due, { disabled: !can.edit, ph: '8 недель' })}
      ${approved ? field('Договор №', 'deal.contract_no', d.contract_no, { disabled: !can.contract }) + field('Дата договора', 'deal.contract_date', d.contract_date, { type: 'date', disabled: !can.contract }) : ''}
      ${field('Заметки', 'deal.note', d.note, { type: 'textarea', wide: true, rows: 4, disabled: !can.edit })}</div>
      ${projects ? `<p class="proj">${projects}</p>` : ''}
      ${r === 'owner' || r === 'sales' ? kitchensBlock(x) : ''}
      ${can.edit || can.req || can.contract ? '<div class="actions sticky"><button class="btn" id="ds">Сохранить</button><span class="mute small" id="dirty"></span></div>' : ''}</form>

    <section class="panel"><div class="ph"><h2>Подрядчики</h2><span class="mute">${x.links.length ? 'итого ' + rub(linksSum) : ''}</span></div>
      ${x.links.length ? `<div class="tbl"><table class="links"><thead><tr><th>Подрядчик</th><th>Работа</th><th class="r">Сумма, ₽</th><th>Статус</th>${approved ? '<th>Договор</th>' : ''}<th></th></tr></thead><tbody>
      ${x.links.map(l => { const paid = x.payments.filter(p => p.link_id === l.id).reduce((s, p) => s + p.amount, 0);
        return `<tr data-link="${l.id}"><td>${can.links ? `<select name="contractor_id">${contractorOptions(l.contractor_id)}</select>` : `<b>${esc(l.contractor.name)}</b>`}<small><a href="#" data-ccard="${l.contractor_id}">${esc(l.contractor.info.phone || 'карточка')}</a></small></td>
        <td>${can.links ? `<input name="work" value="${esc(l.work)}">` : esc(l.work)}</td><td class="r">${can.links ? `<input name="amount" value="${l.amount || ''}" inputmode="decimal" class="r">` : rub(l.amount)}${paid ? `<small>оплачено ${rub(paid)}</small>` : ''}</td>
        <td>${can.links || can.linkStatus ? `<select name="status">${Object.entries(LINK_ST).map(([k, t]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${t}</option>`).join('')}</select>` : LINK_ST[l.status] || ''}</td>
        ${approved ? `<td>${can.contract ? `<input name="contract_no" value="${esc(l.contract_no || '')}" class="sm"><input name="contract_date" type="date" value="${esc(l.contract_date || '')}" class="sm">` : esc(l.contract_no || '') + '<small>' + dmy(l.contract_date) + '</small>'}</td>` : ''}
        <td class="ra">${can.links || can.linkStatus || can.contract ? '<button class="btn sm ghost" data-lsave hidden>Сохранить</button>' : ''}${can.links ? '<button class="x" data-ldel title="Убрать">×</button>' : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mute">Подрядчиков пока нет.</p>'}
      ${can.links ? `<form id="lf" class="addrow"><select name="contractor_id" required aria-label="Подрядчик">${contractorOptions()}</select><input name="work" placeholder="Работа: раскрой, монтаж, сваи…" required><input name="amount" placeholder="Сумма, ₽" inputmode="decimal" class="r">
        <select name="status" aria-label="Статус">${Object.entries(LINK_ST).slice(0, 4).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button class="btn sm" id="la">Добавить</button></form>
        <button class="link small" data-cnew>Нет в списке? Добавить нового подрядчика</button>` : ''}</section>

    ${approved ? `<section class="panel"><div class="ph"><h2>Платежи</h2><span class="mute">клиент оплатил ${rub(paidIn)} из ${rub(d.price)}${d.price - paidIn > 0.5 ? ', осталось ' + rub(d.price - paidIn) : ''}</span></div>
      ${x.payments.length ? `<div class="tbl"><table><thead><tr><th>Дата</th><th>Кто кому</th><th>Документ</th><th class="r">Сумма</th><th></th></tr></thead><tbody>${x.payments.map(p => `<tr><td>${dmy(p.date)}</td><td>${p.dir === 'in' ? 'Клиент → нам' : 'Мы → ' + esc((x.links.find(l => l.id === p.link_id) || { contractor: { name: 'подрядчику' } }).contractor.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</td><td>${esc(p.doc || '')}</td><td class="r">${rub(p.amount)}</td><td class="ra">${can.pay ? `<button class="x" data-pdel="${p.id}" title="Удалить">×</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute">Платежей пока нет.</p>'}
      ${can.pay ? `<form id="pf" class="addrow"><select name="dir" aria-label="Направление"><option value="in">От клиента</option>${x.links.length ? '<option value="out">Подрядчику</option>' : ''}</select>
        <select name="link_id" hidden aria-label="Подрядчик">${x.links.map(l => `<option value="${l.id}">${esc(l.contractor.name)} — ${esc(l.work)}</option>`).join('')}</select>
        <input name="amount" placeholder="Сумма, ₽" inputmode="decimal" class="r" required><input name="date" type="date" value="${isoToday()}" aria-label="Дата"><input name="doc" placeholder="Документ: п/п № 15"><input name="note" placeholder="Примечание"><button class="btn sm" id="pa">Записать</button></form>` : ''}</section>` : ''}

    ${approved && (r === 'owner' || r === 'acc') ? `<section class="panel"><div class="ph"><h2>Документы</h2></div>
      <p>Договор с клиентом, счета на предоплату и окончательный расчёт, акт, договоры и акты с подрядчиками, карточка сделки для бухгалтера. Файлы открываются в Word, их можно поправить перед печатью.</p>
      <div class="actions"><button class="btn" data-pack>Скачать все документы (ZIP)</button><button class="btn ghost" data-dxlsx>Сделка в Excel</button></div>
      <p class="small mute">Договоры — шаблоны. Перед первым использованием покажите их юристу и при необходимости поправьте текст.</p></section>` : ''}
    </div>

    <aside class="dside">
      <div class="panel"><h3>Этап</h3>${st.length ? `<select id="stg" aria-label="Этап">${[...new Set([d.stage, ...st])].map(s => `<option value="${s}"${s === d.stage ? ' selected' : ''}>${STAGE[s]}</option>`).join('')}</select>` : `<p>${pill(d)}</p>`}
        ${can.assign ? `<h3>Продавец</h3><select id="asg" aria-label="Продавец"><option value="">— без продавца —</option>${S.team.map(u => `<option value="${u.id}"${u.id === d.sales_id ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}</div>
      ${rewardBox(x, paidIn)}
      ${approvalBox(x, linksSum)}
      <div class="panel hist"><h3>История и комментарии</h3><form id="cf"><textarea name="text" rows="2" placeholder="Комментарий: о чём договорились, что дальше" required></textarea><button class="btn sm ghost">Добавить</button></form>
        <ol>${x.log.slice().reverse().map(g => `<li><span class="mute small">${when(g.at)} · ${esc(g.name || 'Сайт')}</span>${esc(g.text)}</li>`).join('')}</ol></div>
    </aside></div>`;

  const df = $('#df');
  // смена типа клиента — другие реквизиты
  $$('[name="client.kind"]', df).forEach(el => el.addEventListener('change', () => { const req = collect($('#creq')).client?.req || {}; $('#creq').innerHTML = reqFields(el.value, Object.assign({}, c.req, req), 'client.req.', !can.req); }));
  if ($('#ds')) {
    df.addEventListener('input', () => { $('#dirty').textContent = 'Есть несохранённые изменения'; });
    df.addEventListener('submit', e => { e.preventDefault(); act($('#ds'), async () => { const v = collect(df); const res = await call('dealSave', { id: d.id, client: v.client || {}, deal: v.deal || {} }); S.cur = res.deal; drawDeal(); toast('Сохранено'); }); });
  }
  if ($('#stg')) $('#stg').addEventListener('change', e => act(e.target, async () => { S.cur = (await call('stage', { id: d.id, stage: e.target.value })).deal; drawDeal(); toast('Этап: ' + STAGE[e.target.value]); }));
  if ($('#asg')) $('#asg').addEventListener('change', e => act(e.target, async () => { S.cur = (await call('assign', { id: d.id, sales_id: e.target.value })).deal; drawDeal(); toast('Сделка передана'); }));
  $('#cf').addEventListener('submit', e => { e.preventDefault(); act($('#cf button'), async () => { S.cur = (await call('comment', { id: d.id, text: $('#cf textarea').value })).deal; drawDeal(); }); });
  // подрядчики
  for (const tr of $$('tr[data-link]', main)) {
    const id = Number(tr.dataset.link), b = $('[data-lsave]', tr);
    tr.addEventListener('input', () => { if (b) b.hidden = false; });
    tr.addEventListener('change', () => { if (b) b.hidden = false; });
    if (b) b.addEventListener('click', () => act(b, async () => { const l = x.links.find(y => y.id === id), v = collect(tr);
      S.cur = (await call('linkSave', Object.assign({ deal_id: d.id, id, contractor_id: l.contractor_id, work: l.work, amount: l.amount, status: l.status, note: l.note }, v))).deal; drawDeal(); toast('Сохранено'); }));
    const del = $('[data-ldel]', tr); if (del) del.addEventListener('click', () => { if (confirm('Убрать подрядчика из сделки?')) act(del, async () => { S.cur = (await call('linkDel', { id })).deal; drawDeal(); }); });
  }
  if ($('#lf')) $('#lf').addEventListener('submit', e => { e.preventDefault(); act($('#la'), async () => { S.cur = (await call('linkSave', Object.assign({ deal_id: d.id }, collect($('#lf'))))).deal; drawDeal(); toast('Подрядчик добавлен'); }); });
  $$('[data-cnew]', main).forEach(b => b.addEventListener('click', () => contractorModal(null, c2 => { const sel = $('#lf [name=contractor_id]'); if (sel) { sel.innerHTML = contractorOptions(c2.id); } })));
  $$('[data-ccard]', main).forEach(a => a.addEventListener('click', e => { e.preventDefault(); contractorModal((S.contractors || []).find(k => k.id === Number(a.dataset.ccard))); }));
  // платежи
  if ($('#pf')) {
    const pf = $('#pf'), dir = $('[name=dir]', pf), li = $('[name=link_id]', pf);
    dir.addEventListener('change', () => { li.hidden = dir.value !== 'out'; });
    pf.addEventListener('submit', e => { e.preventDefault(); act($('#pa'), async () => { const v = collect(pf); if (v.dir !== 'out') delete v.link_id; S.cur = (await call('paymentSave', Object.assign({ deal_id: d.id }, v))).deal; drawDeal(); toast('Платёж записан'); }); });
  }
  $$('[data-pdel]', main).forEach(b => b.addEventListener('click', () => { if (confirm('Удалить платёж?')) act(b, async () => { S.cur = (await call('paymentDel', { id: Number(b.dataset.pdel) })).deal; drawDeal(); }); }));
  // согласование
  const sb = $('#sub'); if (sb) sb.addEventListener('click', () => act(sb, async () => {
    if ($('#dirty') && $('#dirty').textContent) { const v = collect(df); S.cur = (await call('dealSave', { id: d.id, client: v.client || {}, deal: v.deal || {} })).deal; }
    S.cur = (await call('submit', { id: d.id, note: $('#subn') ? $('#subn').value : '' })).deal; drawDeal(); toast('Отправлено владельцу'); }));
  $$('[data-decide]', main).forEach(b => b.addEventListener('click', () => act(b, async () => { S.cur = (await call('decide', { id: d.id, ok: b.dataset.decide === '1', note: $('#decn').value })).deal; drawDeal(); toast(S.cur.deal.approval === 'approved' ? 'Одобрено. Договор № ' + S.cur.deal.contract_no : 'Вернули продавцу'); })));
  const ro = $('#reopen'); if (ro) ro.addEventListener('click', () => { const n = prompt('Почему снимаете одобрение? Продавец увидит этот текст.'); if (n !== null) act(ro, async () => { S.cur = (await call('reopen', { id: d.id, note: n })).deal; drawDeal(); }); });
  // документы
  const pk = $('[data-pack]', main); if (pk) pk.addEventListener('click', () => act(pk, async () => { const co = S.company || (S.company = (await call('company')).company); warnCompany(co);
    Files.download(Files.zip(Docs.pack(x, co)), `Сделка ${d.num} ${Files.safe(c.name)} — документы.zip`); }));
  const dx = $('[data-dxlsx]', main); if (dx) dx.addEventListener('click', () => act(dx, async () => { const co = S.company || (S.company = (await call('company')).company);
    Files.download(Books.registers([x], co, null, null, S.team), `Сделка ${d.num} ${Files.safe(c.name)}.xlsx`); }));
}
function approvalBox(x, linksSum) {
  const d = x.deal, can = x.can, r = S.me.role;
  if (d.approval === 'approved') return `<div class="panel ok"><h3>Одобрено</h3><p>${d.approved_at ? new Date(d.approved_at).toLocaleDateString('ru-RU') : ''}${d.approval_note ? ' · ' + esc(d.approval_note) : ''}</p><p>Договор № <b>${esc(d.contract_no)}</b> от ${dmy(d.contract_date)}</p>${r === 'owner' ? '<button class="link small" id="reopen">Снять одобрение и вернуть продавцу</button>' : ''}</div>`;
  if (d.approval === 'pending') {
    if (!can.decide) return `<div class="panel wait"><h3>На согласовании</h3><p>Ждём решения владельца. Пока сделку менять нельзя.</p></div>`;
    const cost = d.cost || 0, m1 = cost ? d.price - cost : null, rw = rewardOf(d.price, 0, x.sales && x.sales.role === 'sales' ? rateFor(d.product, x.sales) : 0);
    return `<div class="panel wait"><h3>Ваше решение</h3><div class="kv"><span>Цена клиенту</span><b>${rub(d.price)}</b>${d.calc ? `<span>По конструктору</span><b>${rub(d.calc)}</b>` : ''}${d.calc && d.price < d.calc ? `<span>Скидка</span><b>${Math.round((1 - d.price / d.calc) * 100)}%</b>` : ''}
      ${cost ? `<span>Себестоимость по конструктору</span><b>${rub(cost)}</b><span>Маржа</span><b class="${m1 < 0 ? 'neg' : ''}">${rub(m1)} · ${Math.round(m1 / Math.max(1, d.price) * 100)}%</b>` : ''}<span>Подрядчики по сделке</span><b>${rub(linksSum)}</b>${!cost ? `<span>Цена минус подрядчики</span><b>${rub(d.price - linksSum)}</b>` : ''}${rw.pct ? `<span>Вознаграждение продавца, ${pctTxt(rw.pct)}</span><b>${rub(rw.total)}</b>${cost ? `<span>Маржа после вознаграждения</span><b class="${m1 - rw.total < 0 ? 'neg' : ''}">${rub(m1 - rw.total)}</b>` : ''}` : ''}</div>
      <textarea id="decn" rows="2" placeholder="Комментарий продавцу (обязателен, если возвращаете)"></textarea>
      <div class="actions"><button class="btn" data-decide="1">Одобрить</button><button class="btn ghost" data-decide="0">Вернуть на доработку</button></div></div>`;
  }
  if (can.submit) return `<div class="panel"><h3>Согласование</h3><p class="small">Когда клиент согласен с ценой и подрядчики найдены — отправьте сделку владельцу. После одобрения она уйдёт бухгалтеру.</p>
    <textarea id="subn" rows="2" placeholder="Комментарий для владельца"></textarea><button class="btn" id="sub">Отправить на согласование</button></div>`;
  return '';
}
function rewardBox(x, paidIn) {
  const d = x.deal, s = x.sales, r = S.me.role;
  if (!s || s.role !== 'sales' || d.stage === 'lost') return '';
  const rw = rewardOf(d.price, paidIn, rateFor(d.product, s)), approved = d.approval === 'approved', kind = d.product === 'house' ? 'за дома' : 'за кухни';
  if (r === 'sales') {
    if (!rw.pct) return `<div class="panel reward"><h3>Ваше вознаграждение</h3><p class="small">Ставка ${kind} пока не задана — её ставит владелец в разделе «Команда».</p></div>`;
    return `<div class="panel reward"><h3>Ваше вознаграждение</h3><p class="big">${d.price ? rub(rw.total) : '—'}</p>
      <p class="small mute">${pctTxt(rw.pct)} ${kind} от цены сделки${d.price ? ' ' + rub(d.price) : ''}. Начисляется с каждой оплаты клиента.${approved ? '' : ' Сумма окончательная, когда владелец одобрит цену.'}</p>
      ${approved ? `<div class="kv"><span>Уже начислено</span><b>${rub(rw.earned)}</b><span>Ещё начислится</span><b>${rub(Math.max(0, rw.total - rw.earned))}</b></div>` : ''}</div>`;
  }
  if (!rw.pct || !d.price) return '';
  return `<div class="panel reward"><h3>Вознаграждение продавца</h3><div class="kv"><span>${esc(s.name)}, ${pctTxt(rw.pct)}</span><b>${rub(rw.total)}</b>${approved ? `<span>Начислено по оплатам</span><b>${rub(rw.earned)}</b>` : ''}</div></div>`;
}
function salesSummary() {
  const pk = S.me.commission || 0, ph = S.me.commission_house || 0;
  if (!pk && !ph) return '<p class="note small">Ставка вашего вознаграждения пока не задана — её ставит владелец.</p>';
  const live = S.deals.filter(d => d.stage !== 'lost'), exp = live.filter(d => d.stage !== 'done').reduce((a, d) => a + rewardOf(d.price, 0, rateFor(d.product, S.me)).total, 0), got = live.reduce((a, d) => a + rewardOf(0, d.paid, rateFor(d.product, S.me)).earned, 0);
  return `<div class="rsum"><div><span>Ваша ставка: кухни · дома</span><b>${pctTxt(pk)} · ${pctTxt(ph)}</b></div><div><span>По сделкам в работе</span><b>${rub(exp)}</b></div><div><span>Уже начислено по оплатам клиентов</span><b>${rub(got)}</b></div></div>`;
}
function warnCompany(co) { if (!co.inn || !co.rs) toast('Реквизиты компании не заполнены: владелец вносит их в разделе «Компания». Документы будут с пустыми полями.', true); }

// ---------- подрядчики ----------
async function pageContractors() {
  await loadContractors();
  const main = $('#main'), cats = [...new Set(S.contractors.map(c => c.info.cat || 'Без категории'))].sort((a, b) => a.localeCompare(b, 'ru'));
  main.innerHTML = `<div class="head"><h1>Подрядчики</h1><button class="btn" data-cnew>Добавить подрядчика</button></div>
    <p class="mute lead">Общий список для всех продавцов. Реквизиты нужны бухгалтеру для договоров и оплаты — заполняйте их, когда договорились о работе.</p>
    <div class="bar"><div class="filters"><input type="search" id="cq" placeholder="Название, что делает, телефон" aria-label="Поиск"><select id="cc" aria-label="Категория"><option value="">Все категории</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div></div><div id="clist"></div>`;
  const draw = () => {
    const q = $('#cq').value.toLowerCase(), cat = $('#cc').value;
    const rows = S.contractors.filter(c => (!cat || (c.info.cat || 'Без категории') === cat) && (!q || [c.name, c.info.what, c.info.phone, c.info.cat, c.req.inn].join(' ').toLowerCase().includes(q)));
    $('#clist').innerHTML = rows.length ? `<div class="tbl"><table class="contr"><thead><tr><th>Название</th><th>Категория</th><th>Что делает</th><th>Телефон</th><th>Реквизиты</th></tr></thead><tbody>${rows.map(c => `<tr data-cid="${c.id}" tabindex="0"><td><b>${esc(c.name)}</b><small>${CONTR_KIND[c.kind] || ''}</small></td><td>${esc(c.info.cat || '')}</td><td class="clip">${esc(c.info.what || '')}</td><td class="ph">${esc(c.info.phone || '')}</td><td>${c.req.inn ? '<span class="pill okp">есть</span>' : '<span class="mute">нет</span>'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p>Ничего не нашлось.</p></div>';
  };
  draw(); $('#cq').addEventListener('input', draw); $('#cc').addEventListener('change', draw);
  main.addEventListener('click', e => { const t = e.target.closest('[data-cid]'); if (t) contractorModal(S.contractors.find(c => c.id === Number(t.dataset.cid)), draw); if (e.target.closest('[data-cnew]')) contractorModal(null, draw); });
  main.addEventListener('keydown', e => { const t = e.target.closest('[data-cid]'); if (t && e.key === 'Enter') contractorModal(S.contractors.find(c => c.id === Number(t.dataset.cid)), draw); });
}
function contractorModal(c, after) {
  c = c || { kind: 'ooo', name: '', info: {}, req: {} };
  const i = c.info || {};
  modal(`<h2>${c.id ? esc(c.name) : 'Новый подрядчик'}</h2><form id="kf">${segm('kind', c.kind, Object.entries(CONTR_KIND))}
    <div class="grid2">${field('Название или ФИО', 'name', c.name, { req: true })}${field('Категория', 'info.cat', i.cat, { ph: 'Монтаж кухонь, сваи, электрика…' })}${field('Что делает', 'info.what', i.what, { wide: true })}
    ${field('Телефон', 'info.phone', i.phone, { type: 'tel' })}${field('E-mail', 'info.email', i.email, { type: 'email' })}${field('Контактное лицо', 'info.contact', i.contact)}${field('Сайт', 'info.site', i.site)}
    ${field('Адрес офиса или склада', 'info.office', i.office, { wide: true })}${field('Заметки: проверено, цены, сроки', 'info.note', i.note, { type: 'textarea', wide: true })}</div>
    <h3>Реквизиты для договора и оплаты</h3><div class="grid2" id="kreq">${reqFields(c.kind === 'person' ? 'person' : c.kind, c.req, 'req.')}</div>
    ${i.site ? `<p class="small"><a href="${esc(i.site)}" target="_blank" rel="noopener">${esc(i.site)}</a></p>` : ''}
    <div class="actions"><button class="btn" id="ks">Сохранить</button></div></form>`, (m, close) => {
    $$('[name=kind]', m).forEach(el => el.addEventListener('change', () => { const cur = collect($('#kreq', m)).req || {}; $('#kreq', m).innerHTML = reqFields(el.value === 'person' ? 'person' : el.value, Object.assign({}, c.req, cur), 'req.'); }));
    $('#kf', m).addEventListener('submit', e => { e.preventDefault(); act($('#ks', m), async () => {
      const v = collect($('#kf', m)), r = await call('contractorSave', { c: Object.assign({ id: c.id }, v) });
      const k = S.contractors.findIndex(y => y.id === r.contractor.id); if (k >= 0) S.contractors[k] = r.contractor; else S.contractors.push(r.contractor);
      close(); toast('Подрядчик сохранён'); if (after) after(r.contractor);
    }); });
  });
}

// ---------- команда (владелец) ----------
async function pageTeam() {
  const users = (await call('users')).users, main = $('#main');
  main.innerHTML = `<div class="head"><h1>Команда</h1><button class="btn" id="un">Добавить сотрудника</button></div>
    <p class="mute lead">Логины и пароли для продавцов, бухгалтера и того, кто ведёт инструмент. Продавец видит только свои сделки, бухгалтер — только одобренные, «Инструмент» — только инструмент и дома. Себестоимость и маржу видите только вы.</p>
    <div class="tbl"><table class="team"><thead><tr><th>Имя</th><th>Логин</th><th>Роль</th><th class="r">Вознаграждение</th><th>Telegram</th><th class="r">Сделок</th><th></th></tr></thead><tbody>
    ${users.map(u => `<tr class="${u.active ? '' : 'off'}"><td><b>${esc(u.name)}</b>${u.phone ? `<small>${esc(u.phone)}</small>` : ''}</td><td data-l="Логин">${esc(u.login)}</td><td>${ROLE[u.role]}${u.active ? '' : ' · <span class="mute">отключён</span>'}</td><td class="r">${u.role === 'sales' ? `кухни ${pctTxt(u.commission)} · дома ${pctTxt(u.commission_house)}` : ''}</td><td data-l="Telegram:">${u.tg ? 'подключён' : '<span class="mute">нет</span>'}</td><td class="r"${u.role !== 'acc' ? ' data-l="Сделок:"' : ''}>${u.role !== 'acc' ? u.deals : ''}</td><td class="ra">${u.role !== 'owner' ? `<button class="btn sm ghost" data-ue="${u.id}">Изменить</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="small mute">Свой пароль владелец меняет в профиле. Если забыли — на странице входа «Я владелец», код придёт в Telegram.</p>`;
  $('#un').addEventListener('click', () => userModal(null));
  $$('[data-ue]', main).forEach(b => b.addEventListener('click', () => userModal(users.find(u => u.id === Number(b.dataset.ue)))));
}
function userModal(u) {
  const isNew = !u; u = u || { role: 'sales', name: '', login: '', phone: '', commission: 0, commission_house: 0, active: 1 };
  const pw = isNew ? genPassword() : '';
  modal(`<h2>${isNew ? 'Новый сотрудник' : esc(u.name)}</h2><form id="uf">${segm('role', u.role, [['sales', 'Продавец'], ['acc', 'Бухгалтер'], ['tools', 'Инструмент']])}
    <div class="grid2">${field('Имя и фамилия', 'name', u.name, { req: true })}${field('Телефон', 'phone', u.phone, { type: 'tel' })}${field('Логин', 'login', u.login, { req: true, hint: 'Латиница и цифры, например ivan', auto: 'off' })}
    ${field(isNew ? 'Пароль' : 'Новый пароль', 'password', pw, { hint: isNew ? 'Придумали за вас — можно поменять' : 'Оставьте пустым, чтобы не менять', auto: 'new-password' })}
    <div class="fld" data-sales><label for="ucm">Вознаграждение за кухни и фасады, %</label><input id="ucm" name="commission" value="${u.commission || 0}" inputmode="decimal"><small>От оплат клиента</small></div><div class="fld" data-sales><label for="uch">Вознаграждение за дома, %</label><input id="uch" name="commission_house" value="${u.commission_house ?? u.commission ?? 0}" inputmode="decimal"><small>От оплат клиента</small></div></div>
    ${!isNew ? `<label class="check"><input type="checkbox" name="active"${u.active ? ' checked' : ''}> Доступ включён</label>` : ''}
    <div class="actions"><button class="btn" id="us">${isNew ? 'Создать вход' : 'Сохранить'}</button><button class="btn ghost" type="button" id="ug">Новый пароль</button></div></form>`, (m, close) => {
    const sync = () => { $$('[data-sales]', m).forEach(f => { f.hidden = $('[name=role]:checked', m).value !== 'sales'; }); }; sync(); $$('[name=role]', m).forEach(r => r.addEventListener('change', sync));
    $('#ug', m).addEventListener('click', () => { $('[name=password]', m).value = genPassword(); });
    $('#uf', m).addEventListener('submit', e => { e.preventDefault(); act($('#us', m), async () => {
      const v = collect($('#uf', m)); if (!isNew && !v.password) delete v.password;
      await call('userSave', { u: Object.assign({ id: u.id }, v) });
      S.team = (await call('me')).team;
      close();
      if (v.password) modal(`<h2>Передайте сотруднику</h2><p>Пароль больше нигде не показывается — скопируйте его сейчас.</p><pre class="cred" id="cr">Вход в CRM юрку: ${location.origin}/crm/\nЛогин: ${esc(v.login)}\nПароль: ${esc(v.password)}</pre>
        <div class="actions"><button class="btn" id="cp">Скопировать</button><button class="btn ghost" data-close>Готово</button></div>`, m2 => $('#cp', m2).addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#cr', m2).textContent); toast('Скопировано'); } catch (x) { toast('Выделите текст и скопируйте вручную', true); } }));
      else toast('Сохранено');
      pageTeam();
    }); });
  });
}

// ---------- реквизиты компании (владелец) ----------
async function pageCompany() {
  const co = S.company = (await call('company')).company, main = $('#main');
  main.innerHTML = `<div class="head"><h1>Компания</h1></div><p class="mute lead">Эти реквизиты попадают в договоры, счета, акты и в файл платёжек для банка.</p>
    <form id="cof" class="panel"><div class="grid2">${field('Полное название', 'name', co.name, { wide: true, ph: 'Общество с ограниченной ответственностью «юрку»' })}${field('Краткое название', 'short', co.short, { ph: 'ООО «юрку»' })}
    ${field('ИНН', 'inn', co.inn, { check: 'inn' })}${field('КПП', 'kpp', co.kpp, { check: 'kpp' })}${field('ОГРН', 'ogrn', co.ogrn)}${field('Юридический адрес', 'addr', co.addr, { wide: true })}
    ${field('Должность руководителя', 'director_pos', co.director_pos)}${field('ФИО руководителя', 'director', co.director, { ph: 'Вальц Татьяна Андреевна' })}${field('В договорах: «в лице кого»', 'face', co.face, { ph: 'генерального директора Вальц Татьяны Андреевны', hint: 'Родительный падеж, как в шапке договора' })}${field('Действует на основании', 'basis', co.basis)}
    ${field('Банк', 'bank', co.bank)}${field('БИК', 'bik', co.bik, { check: 'bik' })}${field('Расчётный счёт', 'rs', co.rs, { check: 'rs' })}${field('Корр. счёт', 'ks', co.ks, { check: 'ks' })}
    ${field('Телефон', 'phone', co.phone)}${field('E-mail', 'email', co.email)}${field('Город в договорах', 'city', co.city)}</div>
    <h2>Условия по умолчанию</h2><div class="grid2">${field('НДС в документах', 'vat', co.vat, { type: 'select', options: [['none', 'Без НДС (УСН)'], ['5', 'НДС 5% (УСН, выручка больше 20 млн ₽)'], ['7', 'НДС 7% (УСН)'], ['22', 'НДС 22% (ОСНО)']] })}
    ${field('Буква в номере договора', 'prefix', co.prefix, { hint: 'Номер будет «' + (co.prefix || 'Ю') + '-' + new Date().getFullYear() + '-001»' })}${field('Предоплата по умолчанию, %', 'prepay', co.prepay, { num: true })}${field('Гарантия, месяцев', 'warranty', co.warranty, { num: true })}</div>
    <div class="actions"><button class="btn" id="cos">Сохранить</button></div></form>`;
  $('#cof').addEventListener('submit', e => { e.preventDefault(); act($('#cos'), async () => { S.company = (await call('companySave', { company: collect($('#cof')) })).company; toast('Реквизиты сохранены'); }); });
}

// ---------- профиль ----------
function pageProfile() {
  const me = S.me;
  $('#main').innerHTML = `<div class="head"><h1>${esc(me.name)}</h1></div><p class="mute lead">${ROLE[me.role]} · логин ${esc(me.login)}</p>
    ${me.role === 'tools' ? '' : `<section class="panel"><h2>Уведомления в Telegram</h2>${me.tg ? `<p>Подключены: ${me.role === 'sales' ? 'новые заявки и решения владельца' : me.role === 'acc' ? 'одобренные сделки' : 'сделки на согласование'} приходят в бота @jurkupietari_bot.</p><button class="btn ghost" id="tgo">Отключить</button>`
      : `<p>${me.role === 'sales' ? 'Новые заявки и решения владельца' : me.role === 'acc' ? 'Новые одобренные сделки' : 'Сделки на согласование'} будут приходить в Telegram, в бота @jurkupietari_bot.</p><button class="btn" id="tgl">Подключить Telegram</button><p class="small mute" id="tgh"></p>`}</section>`}
    <section class="panel"><h2>Сменить пароль</h2><form id="pwf" class="grid2">${field('Старый пароль', 'old', '', { type: 'password', auto: 'current-password', req: true })}${field('Новый пароль', 'password', '', { type: 'password', auto: 'new-password', req: true, hint: 'От 8 символов' })}<div class="actions"><button class="btn" id="pws">Сменить</button></div></form></section>`;
  if ($('#tgl')) $('#tgl').addEventListener('click', () => act($('#tgl'), async () => { const r = await call('tgLink'); $('#tgh').innerHTML = `Если Telegram не открылся: <a href="${esc(r.url)}" target="_blank" rel="noopener">откройте ссылку</a> и нажмите «Запустить». Ссылка действует сутки.`; window.open(r.url, '_blank'); }));
  if ($('#tgo')) $('#tgo').addEventListener('click', () => act($('#tgo'), async () => { await call('tgOff'); S.me.tg = false; pageProfile(); }));
  $('#pwf').addEventListener('submit', e => { e.preventDefault(); act($('#pws'), async () => { await call('password', collect($('#pwf'))); $('#pwf').reset(); toast('Пароль изменён. На других устройствах войдите заново.'); }); });
}

// ---------- бухгалтерия: Excel, документы, файл для банка ----------
const Books = {
  inPeriod: (iso, from, to) => !!iso && (!from || iso >= from) && (!to || iso <= to),
  registers(deals, co, from, to, team) {
    const P = (iso) => Books.inPeriod(iso, from, to), vat = s => Docs.vatOf(s, co), byId = Object.fromEntries((team || []).map(u => [u.id, u]));
    const kindRu = { person: 'Физлицо', ip: 'ИП', ooo: 'Юрлицо', self: 'Самозанятый' };
    const cdeals = deals.filter(x => P(x.deal.contract_date));
    const s1 = { name: 'Договоры с клиентами', total: [10, 11, 13, 14], cols: [{ h: 'Сделка №', w: 9, t: 'num' }, { h: 'Договор №', w: 14 }, { h: 'Дата договора', w: 12, t: 'date' }, { h: 'Клиент', w: 30 }, { h: 'Вид', w: 10 }, { h: 'ИНН', w: 14 }, { h: 'КПП', w: 11 }, { h: 'Телефон', w: 16 }, { h: 'Что делаем', w: 36 }, { h: 'Адрес объекта', w: 34 }, { h: 'Сумма договора', w: 15, t: 'money' }, { h: 'В т.ч. НДС', w: 12, t: 'money' }, { h: 'Предоплата, %', w: 11, t: 'num' }, { h: 'Оплачено всего', w: 15, t: 'money' }, { h: 'Остаток', w: 14, t: 'money' }, { h: 'Этап', w: 16 }, { h: 'Продавец', w: 20 }],
      rows: cdeals.map(x => { const d = x.deal, c = x.client, paid = x.payments.filter(p => p.dir === 'in').reduce((s, p) => s + p.amount, 0);
        return [d.num, d.contract_no, d.contract_date, c.name, kindRu[c.kind], c.req.inn || '', c.req.kpp || '', c.phone, `${PRODUCT[d.product] || ''}: ${d.title}`, d.address, d.price, vat(d.price), d.prepay, paid, Math.round((d.price - paid) * 100) / 100, STAGE[d.stage], (x.sales || {}).name || '']; }) };
    const pin = []; for (const x of deals) for (const p of x.payments) if (p.dir === 'in' && P(p.date)) pin.push([p.date, p.doc || '', x.deal.contract_no, x.client.name, x.client.req.inn || '', p.amount, vat(p.amount), x.deal.num, p.note || '']);
    pin.sort((a, b) => a[0].localeCompare(b[0]));
    const s2 = { name: 'Поступления от клиентов', total: [5, 6], cols: [{ h: 'Дата', w: 12, t: 'date' }, { h: 'Документ', w: 16 }, { h: 'Договор №', w: 14 }, { h: 'Клиент', w: 30 }, { h: 'ИНН', w: 14 }, { h: 'Сумма', w: 15, t: 'money' }, { h: 'В т.ч. НДС', w: 12, t: 'money' }, { h: 'Сделка №', w: 9, t: 'num' }, { h: 'Примечание', w: 30 }], rows: pin };
    const lrows = []; for (const x of deals) for (const l of x.links) if (l.status !== 'declined' && P(l.contract_date || x.deal.contract_date)) { const k = l.contractor, paid = x.payments.filter(p => p.link_id === l.id).reduce((s, p) => s + p.amount, 0);
      lrows.push([l.contract_no || '', l.contract_date || x.deal.contract_date, k.name, kindRu[k.kind] || '', k.req.inn || '', k.req.kpp || '', l.work, l.amount, paid, Math.round((l.amount - paid) * 100) / 100, LINK_ST[l.status] || '', x.deal.num, x.deal.contract_no, x.deal.address]); }
    const s3 = { name: 'Договоры с подрядчиками', total: [7, 8, 9], cols: [{ h: 'Договор №', w: 17 }, { h: 'Дата', w: 12, t: 'date' }, { h: 'Подрядчик', w: 30 }, { h: 'Вид', w: 12 }, { h: 'ИНН', w: 14 }, { h: 'КПП', w: 11 }, { h: 'Работа', w: 34 }, { h: 'Сумма', w: 14, t: 'money' }, { h: 'Оплачено', w: 14, t: 'money' }, { h: 'Остаток', w: 14, t: 'money' }, { h: 'Статус', w: 16 }, { h: 'Сделка №', w: 9, t: 'num' }, { h: 'Договор с клиентом', w: 14 }, { h: 'Адрес объекта', w: 30 }], rows: lrows };
    const pout = []; for (const x of deals) for (const p of x.payments) if (p.dir === 'out' && P(p.date)) { const l = x.links.find(y => y.id === p.link_id) || { contractor: { req: {} } }; pout.push([p.date, p.doc || '', l.contractor.name || '', kindRu[l.contractor.kind] || '', l.contractor.req.inn || '', l.contract_no || '', p.amount, x.deal.num, l.work || '', p.note || '']); }
    pout.sort((a, b) => a[0].localeCompare(b[0]));
    const s4 = { name: 'Выплаты подрядчикам', total: [6], cols: [{ h: 'Дата', w: 12, t: 'date' }, { h: 'Документ', w: 16 }, { h: 'Подрядчик', w: 30 }, { h: 'Вид', w: 12 }, { h: 'ИНН', w: 14 }, { h: 'Договор №', w: 17 }, { h: 'Сумма', w: 14, t: 'money' }, { h: 'Сделка №', w: 9, t: 'num' }, { h: 'Работа', w: 30 }, { h: 'Примечание', w: 24 }], rows: pout };
    const com = []; for (const x of deals) { const u = x.sales && byId[x.sales.id]; const rate = rateFor(x.deal.product, u); if (!u || u.role !== 'sales' || !rate) continue; const got = x.payments.filter(p => p.dir === 'in' && P(p.date)).reduce((s, p) => s + p.amount, 0); if (got) com.push([u.name, x.deal.num, x.deal.contract_no, x.client.name, PRODUCT[x.deal.product] || '', got, rate, Math.round(got * rate) / 100]); }
    const s5 = { name: 'Вознаграждение продавцов', total: [5, 7], cols: [{ h: 'Продавец', w: 24 }, { h: 'Сделка №', w: 9, t: 'num' }, { h: 'Договор №', w: 14 }, { h: 'Клиент', w: 30 }, { h: 'Продукт', w: 10 }, { h: 'Поступило за период', w: 18, t: 'money' }, { h: 'Ставка, %', w: 10, t: 'num' }, { h: 'Вознаграждение', w: 16, t: 'money' }], rows: com };
    const seen = new Set(), cp = [];
    const addCp = (role, kind, name, req, phone, email) => { const key = role + (req.inn || name); if (seen.has(key)) return; seen.add(key); cp.push([role, kindRu[kind] || '', name, req.inn || '', req.kpp || '', req.ogrn || '', req.addr || '', req.director || '', req.bank || '', req.bik || '', req.rs || '', req.ks || '', phone || '', email || '']); };
    for (const x of deals) { addCp('Покупатель', x.client.kind, x.client.name, x.client.req, x.client.phone, x.client.email); for (const l of x.links) if (l.status !== 'declined') addCp('Поставщик', l.contractor.kind, l.contractor.name, l.contractor.req, l.contractor.info.phone, l.contractor.info.email); }
    const s6 = { name: 'Контрагенты', cols: [{ h: 'Роль', w: 12 }, { h: 'Вид', w: 12 }, { h: 'Наименование', w: 32 }, { h: 'ИНН', w: 14 }, { h: 'КПП', w: 11 }, { h: 'ОГРН', w: 16 }, { h: 'Адрес', w: 36 }, { h: 'Подписант', w: 24 }, { h: 'Банк', w: 24 }, { h: 'БИК', w: 11 }, { h: 'Расчётный счёт', w: 22 }, { h: 'Корр. счёт', w: 22 }, { h: 'Телефон', w: 16 }, { h: 'E-mail', w: 20 }], rows: cp };
    return Files.xlsx([s1, s2, s3, s4, s5, s6]);
  },
  // файл обмена с банком и 1С: платёжные поручения подрядчикам
  bankFile(rows, co) {
    const n = v => (Math.round(v * 100) / 100).toFixed(2), d = new Date(), date = d.toLocaleDateString('ru-RU'), time = d.toLocaleTimeString('ru-RU');
    const L = ['1CClientBankExchange', 'ВерсияФормата=1.03', 'Кодировка=Windows', 'Отправитель=CRM юрку', 'Получатель=', `ДатаСоздания=${date}`, `ВремяСоздания=${time}`, `ДатаНачала=${date}`, `ДатаКонца=${date}`, `РасчСчет=${co.rs || ''}`, 'Документ=Платежное поручение'];
    rows.forEach((r, i) => {
      const k = r.l.contractor, q = k.req || {}, vr = Docs.vatRate(co);
      const purpose = `Оплата по договору № ${r.l.contract_no || ''} от ${Files.dmy(r.l.contract_date || r.x.deal.contract_date)} за ${(r.l.work || 'работы').charAt(0).toLowerCase() + (r.l.work || 'работы').slice(1)}. ${k.kind === 'ooo' && vr ? '' : 'Без налога (НДС)'}`.replace(/\s+/g, ' ').trim().slice(0, 210);
      L.push('СекцияДокумент=Платежное поручение', `Номер=${i + 1}`, `Дата=${date}`, `Сумма=${n(r.amount)}`,
        `ПлательщикСчет=${co.rs || ''}`, `Плательщик=ИНН ${co.inn || ''} ${co.short || co.name || ''}`, `ПлательщикИНН=${co.inn || ''}`, `ПлательщикКПП=${co.kpp || ''}`, `Плательщик1=${co.short || co.name || ''}`,
        `ПлательщикРасчСчет=${co.rs || ''}`, `ПлательщикБанк1=${co.bank || ''}`, 'ПлательщикБанк2=', `ПлательщикБИК=${co.bik || ''}`, `ПлательщикКорсчет=${co.ks || ''}`,
        `ПолучательСчет=${q.rs || ''}`, `Получатель=ИНН ${q.inn || ''} ${k.name}`, `ПолучательИНН=${q.inn || ''}`, `ПолучательКПП=${k.kind === 'ooo' ? q.kpp || '' : ''}`, `Получатель1=${k.name}`,
        `ПолучательРасчСчет=${q.rs || ''}`, `ПолучательБанк1=${q.bank || ''}`, 'ПолучательБанк2=', `ПолучательБИК=${q.bik || ''}`, `ПолучательКорсчет=${q.ks || ''}`,
        'ВидОплаты=01', 'Очередность=5', `НазначениеПлатежа=${purpose}`, 'КонецДокумента');
    });
    L.push('КонецФайла');
    return new Blob([Files.cp1251(L.join('\r\n') + '\r\n')], { type: 'text/plain;charset=windows-1251' });
  }
};
async function pageBooks() {
  const r = await call('export'), co = S.company = r.company, deals = r.deals, team = r.team, main = $('#main');
  const t = new Date(), y = t.getFullYear(), m = t.getMonth(), iso = (yy, mm, dd) => new Date(Date.UTC(yy, mm, dd)).toISOString().slice(0, 10);
  const Q = { 'Этот месяц': [iso(y, m, 1), iso(y, m + 1, 0)], 'Прошлый месяц': [iso(y, m - 1, 1), iso(y, m, 0)], 'Квартал': [iso(y, Math.floor(m / 3) * 3, 1), iso(y, Math.floor(m / 3) * 3 + 3, 0)], 'Год': [iso(y, 0, 1), iso(y, 11, 31)], 'Всё время': ['', ''] };
  const open = []; for (const x of deals) for (const l of x.links) { if (l.status === 'declined') continue; const paid = x.payments.filter(p => p.link_id === l.id).reduce((s, p) => s + p.amount, 0), rest = Math.round((l.amount - paid) * 100) / 100; if (rest > 0.005) open.push({ x, l, rest }); }
  main.innerHTML = `<div class="head"><h1>${S.me.role === 'acc' ? 'Выгрузки' : 'Бухгалтерия'}</h1></div>
    <p class="mute lead">Всё по сделкам, которые одобрил владелец: договоры, оплаты клиентов и подрядчиков. Файлы собираются у вас в браузере.</p>
    ${!co.inn || !co.rs ? '<div class="note warnbox">Реквизиты компании не заполнены — в документах и в файле для банка будут пустые поля. ' + (S.me.role === 'owner' ? '<a href="#company">Заполнить</a>' : 'Попросите владельца заполнить раздел «Компания».') + '</div>' : ''}
    <section class="panel"><h2>Период</h2><div class="chips">${Object.keys(Q).map((k, i) => `<button class="chip${i === 0 ? ' on' : ''}" data-q="${k}">${k}</button>`).join('')}</div>
      <div class="grid2 narrow">${field('С', 'from', Q['Этот месяц'][0], { type: 'date' })}${field('По', 'to', Q['Этот месяц'][1], { type: 'date' })}</div><p class="mute small" id="psum"></p></section>
    <section class="panel"><h2>Реестры в Excel</h2><p>Договоры с клиентами, поступления от клиентов, договоры с подрядчиками, выплаты подрядчикам, вознаграждение продавцов и справочник контрагентов с реквизитами — шесть листов в одном файле.</p>
      <div class="actions"><button class="btn" id="bx">Скачать реестры (.xlsx)</button></div></section>
    <section class="panel"><h2>Документы за период</h2><p>По каждой сделке с договором в этом периоде: договор, счета, акт, договоры и акты с подрядчиками, карточка сделки. Всё в одном архиве, по папкам.</p>
      <div class="actions"><button class="btn" id="bz">Скачать документы (ZIP)</button></div><div id="bdl"></div></section>
    <section class="panel"><h2>Платёжки подрядчикам для банка и 1С</h2><p>Неоплаченные остатки по договорам с подрядчиками. Отметьте нужные — получится файл в формате обмена 1С с банком (1CClientBankExchange): его загружают в интернет-банк или в 1С:Бухгалтерию.</p>
      ${open.length ? `<div class="tbl"><table><thead><tr><th></th><th>Подрядчик</th><th>Договор</th><th>Работа</th><th class="r">К оплате, ₽</th><th>Реквизиты</th></tr></thead><tbody>${open.map((o, i) => { const q = o.l.contractor.req, okq = q.inn && q.rs && q.bik;
        return `<tr><td><input type="checkbox" data-pay="${i}"${okq ? '' : ' disabled'} aria-label="Выбрать"></td><td><b>${esc(o.l.contractor.name)}</b><small>сделка № ${o.x.deal.num}</small></td><td>${esc(o.l.contract_no || '')}</td><td>${esc(o.l.work)}</td><td class="r"><input class="r sm" data-amt="${i}" value="${o.rest}" inputmode="decimal" aria-label="Сумма"></td><td>${okq ? '<span class="pill okp">есть</span>' : '<span class="pill warnp">нет ИНН, счёта или БИК</span>'}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="actions"><button class="btn" id="bb">Скачать файл для банка (.txt)</button></div>` : '<p class="mute">Неоплаченных подрядчиков нет.</p>'}</section>`;
  const period = () => [$('[name=from]', main).value, $('[name=to]', main).value];
  const sum = () => { const [f, to] = period(), n = deals.filter(x => Books.inPeriod(x.deal.contract_date, f, to)); $('#psum').textContent = `Договоров с клиентами в периоде: ${n.length} на ${rub(n.reduce((s, x) => s + x.deal.price, 0))}.`;
    $('#bdl').innerHTML = n.length ? `<ul class="dl">${n.map(x => `<li><button class="link" data-one="${x.deal.id}">№ ${x.deal.num} · ${esc(x.client.name)} · договор ${esc(x.deal.contract_no)}</button></li>`).join('')}</ul>` : ''; };
  sum();
  main.addEventListener('click', e => { const q = e.target.closest('[data-q]'); if (q) { $$('[data-q]', main).forEach(c => c.classList.toggle('on', c === q)); [$('[name=from]', main).value, $('[name=to]', main).value] = Q[q.dataset.q]; sum(); }
    const one = e.target.closest('[data-one]'); if (one) { const x = deals.find(y => y.deal.id === Number(one.dataset.one)); Files.download(Files.zip(Docs.pack(x, co)), `Сделка ${x.deal.num} ${Files.safe(x.client.name)} — документы.zip`); } });
  $$('[type=date]', main).forEach(i => i.addEventListener('change', () => { $$('[data-q]', main).forEach(c => c.classList.remove('on')); sum(); }));
  const label = () => { const [f, to] = period(); return f || to ? `${Files.dmy(f) || 'начало'}–${Files.dmy(to) || 'сейчас'}` : 'всё время'; };
  $('#bx').addEventListener('click', () => { const [f, to] = period(); Files.download(Books.registers(deals, co, f, to, team), `юрку реестры ${label()}.xlsx`); });
  $('#bz').addEventListener('click', () => { const [f, to] = period(), n = deals.filter(x => Books.inPeriod(x.deal.contract_date, f, to)); if (!n.length) return toast('В этом периоде нет договоров', true); warnCompany(co);
    Files.download(Files.zip(n.flatMap(x => Docs.pack(x, co))), `юрку документы ${label()}.zip`); });
  const bb = $('#bb'); if (bb) bb.addEventListener('click', () => {
    const rows = $$('[data-pay]:checked', main).map(c => { const i = Number(c.dataset.pay), a = Number(String($(`[data-amt="${i}"]`, main).value).replace(/\s/g, '').replace(',', '.')); return Object.assign({}, open[i], { amount: a > 0 ? a : open[i].rest }); });
    if (!rows.length) return toast('Отметьте хотя бы одну строку', true); if (!co.inn || !co.rs) return toast('Сначала нужны реквизиты компании: ИНН и расчётный счёт', true);
    Files.download(Books.bankFile(rows, co), `kl_to_1c ${isoToday()}.txt`); });
}

boot();
