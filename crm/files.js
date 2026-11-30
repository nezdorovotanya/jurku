// Файлы для бухгалтера, которые собираются прямо в браузере: ZIP, Excel (.xlsx), документы для Word (.doc),
// файл обмена с банком и 1С (1CClientBankExchange, кодировка Windows-1251). Ничего не уходит на сторонние сервисы.
'use strict';
const Files = (() => {
  // ---------- ZIP (без сжатия — Excel, Word и Windows открывают такие архивы) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const enc = new TextEncoder();
  const bytes = x => (x instanceof Uint8Array ? x : enc.encode(String(x)));
  function zip(files) {   // files: [[имя, строка | Uint8Array]]
    const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF, dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    const parts = [], central = []; let off = 0;
    for (const [name, data] of files) {
      const nb = enc.encode(name), db = bytes(data), crc = crc32(db);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true);
      h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, db);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, db.length, true); c.setUint32(24, db.length, true);
      c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + db.length;
    }
    const csize = central.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }

  // ---------- Excel ----------
  const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const serial = iso => { const [y, m, d] = iso.split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
  // sheet: { name, cols: [{ h: заголовок, w: ширина, t: 'money' | 'date' | 'num' | 'pct' | текст }], rows: [[...]], total: [индексы колонок для суммы] }
  function sheetXml(sh) {
    const st = { money: 2, date: 3, num: 4, pct: 4 };
    const cell = (v, c, r, s) => {
      const ref = col(c) + r;
      if (v === null || v === undefined || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
      if (typeof v === 'object' && v.f) return `<c r="${ref}" s="${s || 0}"><f>${xesc(v.f)}</f></c>`;
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${s || 0}"><v>${v}</v></c>`;
      return `<c r="${ref}" s="${s || 0}" t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
    };
    const rows = [`<row r="1">${sh.cols.map((c, i) => cell(c.h, i, 1, 1)).join('')}</row>`];
    sh.rows.forEach((row, ri) => {
      rows.push(`<row r="${ri + 2}">${sh.cols.map((c, i) => { let v = row[i]; if (c.t === 'date') v = v ? serial(v) : ''; return cell(v, i, ri + 2, st[c.t] || 0); }).join('')}</row>`);
    });
    const last = sh.rows.length + 1;
    if (sh.total && sh.rows.length) {
      const r = last + 1;
      rows.push(`<row r="${r}">${sh.cols.map((c, i) => i === 0 ? cell('Итого', i, r, 5) : sh.total.includes(i) ? cell({ f: `SUM(${col(i)}2:${col(i)}${last})` }, i, r, 6) : cell('', i, r, 5)).join('')}</row>`);
    }
    const cols = sh.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 14}" customWidth="1"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${cols}</cols><sheetData>${rows.join('')}</sheetData>${sh.rows.length ? `<autoFilter ref="A1:${col(sh.cols.length - 1)}${last}"/>` : ''}
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  function xlsx(sheets) {
    const names = [], used = new Set();
    for (const s of sheets) { let n = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (used.has(n)) n = n.slice(0, 29) + '_' + used.size; used.add(n); names.push(n); }
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
      ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>CRM юрку</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xesc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => s.rows.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xesc(names[i])}'!$A$1:$${col(s.cols.length - 1)}$${s.rows.length + 1}</definedName>` : '').join('')}</definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEFEDE8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
    ];
    const z = zip(files);
    return new Blob([z], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- Windows-1251 для файла банка и 1С ----------
  const CP = { 0x401: 0xA8, 0x451: 0xB8, 0x2116: 0xB9, 0xAB: 0xAB, 0xBB: 0xBB, 0x2014: 0x97, 0x2013: 0x96, 0xA0: 0x20, 0x201C: 0x22, 0x201D: 0x22, 0x201E: 0x22 };
  function cp1251(text) {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      out[i] = c < 0x80 ? c : c >= 0x410 && c <= 0x44F ? c - 0x350 : CP[c] !== undefined ? CP[c] : 0x3F;
    }
    return out;
  }

  // ---------- деньги ----------
  const money = v => (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rub = v => Math.round(Number(v) || 0).toLocaleString('ru-RU') + ' ₽';
  function words(n) {   // сумма прописью: «Восемьсот тридцать тысяч рублей 00 копеек»
    n = Math.round((Number(n) || 0) * 100); const r = Math.floor(n / 100), k = n % 100;
    const ones = [['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'], ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']];
    const teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    const hund = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
    const forms = (x, f) => { const a = x % 100, b = x % 10; return a > 10 && a < 20 ? f[2] : b === 1 ? f[0] : b >= 2 && b <= 4 ? f[1] : f[2]; };
    const triad = (x, fem) => { const w = [hund[Math.floor(x / 100)]], t = x % 100; if (t >= 10 && t < 20) w.push(teens[t - 10]); else { w.push(tens[Math.floor(t / 10)]); w.push(ones[fem ? 1 : 0][t % 10]); } return w.filter(Boolean).join(' '); };
    const groups = [[null, false], [['тысяча', 'тысячи', 'тысяч'], true], [['миллион', 'миллиона', 'миллионов'], false], [['миллиард', 'миллиарда', 'миллиардов'], false]];
    let x = r, i = 0; const parts = [];
    if (x === 0) parts.push('ноль');
    while (x > 0 && i < groups.length) { const t = x % 1000; if (t) parts.unshift(triad(t, groups[i][1]) + (groups[i][0] ? ' ' + forms(t, groups[i][0]) : '')); x = Math.floor(x / 1000); i++; }
    const s = parts.join(' ').replace(/\s+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1) + ' ' + forms(r, ['рубль', 'рубля', 'рублей']) + ' ' + String(k).padStart(2, '0') + ' ' + forms(k, ['копейка', 'копейки', 'копеек']);
  }
  const dmy = iso => (iso ? iso.split('-').reverse().join('.') : '');
  const longDate = iso => { if (!iso) return '«___» __________ 20__ г.'; const [y, m, d] = iso.split('-').map(Number); return `«${String(d).padStart(2, '0')}» ${['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][m - 1]} ${y} г.`; };

  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  const safe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return { zip, xlsx, cp1251, money, rub, words, dmy, longDate, download, safe, crc32 };
})();

// ---------- документы: договоры, счета, акты (Word открывает их и даёт править) ----------
const Docs = (() => {
  const { money, words, dmy, longDate } = Files;
  const h = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const KIND = { person: 'физическое лицо', ip: 'индивидуальный предприниматель', ooo: 'юридическое лицо', self: 'самозанятый (плательщик НПД)' };
  const PRODUCT = { kitchen: 'изготовление и монтаж кухни из берёзовой фанеры', house: 'строительство одноэтажного дома', fronts: 'изготовление и установка новых фасадов для кухни', other: 'выполнение работ' };
  const vatRate = co => (co.vat && co.vat !== 'none' ? Number(co.vat) : 0);
  const vatOf = (sum, co) => { const r = vatRate(co); return r ? Math.round(sum * r / (100 + r) * 100) / 100 : 0; };
  const vatText = (sum, co) => (vatRate(co) ? `в том числе НДС ${vatRate(co)}% — ${money(vatOf(sum, co))} руб.` : 'НДС не облагается (упрощённая система налогообложения)');
  const page = (title, body) => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${h(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page{size:21cm 29.7cm;margin:2cm 1.5cm 2cm 2.5cm}body{font-family:'Times New Roman',serif;font-size:12pt;line-height:1.35}h1{font-size:14pt;text-align:center;margin:0 0 6pt}h2{font-size:12pt;margin:12pt 0 4pt}p{margin:0 0 6pt;text-align:justify}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #000;padding:3pt 5pt;font-size:11pt;vertical-align:top;text-align:left}th{background:#eee}.nb td{border:none;padding:2pt 4pt}.r{text-align:right}.c{text-align:center}.small{font-size:10pt}.sign td{border:none;width:50%;padding-top:18pt;text-align:left}p.l{text-align:left}</style></head><body>${body}</body></html>`;
  // строка реквизитов стороны
  function party(p, kind) {
    const q = p.req || {};
    if (kind === 'person') return [`${p.name}`, q.pass && `паспорт ${q.pass}${q.pass_by ? ', выдан ' + q.pass_by : ''}${q.pass_date ? ' ' + dmy(q.pass_date) : ''}`, q.addr && `адрес регистрации: ${q.addr}`, q.inn && `ИНН ${q.inn}`, p.phone && `тел. ${p.phone}`].filter(Boolean).join(', ');
    return [p.name, q.inn && `ИНН ${q.inn}`, q.kpp && `КПП ${q.kpp}`, q.ogrn && `${kind === 'ip' ? 'ОГРНИП' : 'ОГРН'} ${q.ogrn}`, q.addr && `адрес: ${q.addr}`,
      q.rs && `р/с ${q.rs}`, q.bank && `в ${q.bank}`, q.bik && `БИК ${q.bik}`, q.ks && `к/с ${q.ks}`, p.phone && `тел. ${p.phone}`].filter(Boolean).join(', ');
  }
  const companyParty = co => ({ name: co.name || co.short || 'ООО «юрку»', phone: co.phone, req: co });
  const coName = co => co.short || co.name || 'ООО «юрку»';
  function preamble(co, other, kind, otherRole, coRole) {
    const who = kind === 'person' || kind === 'self' ? `${h(other.name)}${kind === 'self' ? ', применяющий(ая) специальный налоговый режим «Налог на профессиональный доход»' : ''}`
      : kind === 'ip' ? `индивидуальный предприниматель ${h(other.name)}` : `${h(other.name)}, в лице ${h(other.req.director || '____________')}, действующего на основании ${h(other.req.basis || 'Устава')}`;
    return `<p>${h(co.name || coName(co))}, в лице ${h(co.face || ('генерального директора ' + (co.director || '____________')))}, действующего на основании ${h(co.basis || 'Устава')}, именуемое в дальнейшем «${coRole}», с одной стороны, и ${who}, именуем${kind === 'ooo' ? 'ое' : 'ый(ая)'} в дальнейшем «${otherRole}», с другой стороны, заключили настоящий договор о нижеследующем.</p>`;
  }
  const signs = (a, aName, b, bName) => `<table class="sign"><tr><td><b>${a}</b><br>${h(aName)}<br><br>_______________ / ____________</td><td><b>${b}</b><br>${h(bName)}<br><br>_______________ / ____________</td></tr></table>`;

  function clientContract(x, co) {
    const d = x.deal, c = x.client, price = d.price, pre = Math.round(price * (d.prepay || 0) / 100 * 100) / 100;
    const what = `${PRODUCT[d.product] || PRODUCT.other}: ${d.title}`;
    return page('Договор ' + d.contract_no, `<h1>ДОГОВОР ПОДРЯДА № ${h(d.contract_no)}</h1>
<table class="nb"><tr><td>г. ${h(co.city || 'Санкт-Петербург')}</td><td class="r">${longDate(d.contract_date)}</td></tr></table>
${preamble(co, c, c.kind, 'Заказчик', 'Подрядчик')}
<h2>1. Предмет договора</h2>
<p>1.1. Подрядчик обязуется выполнить по заданию Заказчика работы: ${h(what)} (далее — «Работы»), а Заказчик обязуется принять и оплатить Работы.</p>
<p>1.2. Адрес выполнения Работ: ${h(d.address)}.</p>
<p>1.3. Состав, размеры, материалы и цвета определяются проектом, согласованным Сторонами (Приложение № 1), который является неотъемлемой частью договора.</p>
<h2>2. Цена и порядок расчётов</h2>
<p>2.1. Цена Работ составляет ${money(price)} (${h(words(price))}), ${vatText(price, co)}. Цена включает материалы, изготовление, доставку и монтаж, если иное не указано в проекте.</p>
<p>2.2. Заказчик вносит предоплату ${d.prepay || 0}% — ${money(pre)} руб. в течение 3 (трёх) рабочих дней после подписания договора на основании счёта Подрядчика.</p>
<p>2.3. Оставшуюся сумму ${money(price - pre)} руб. Заказчик оплачивает в течение 5 (пяти) рабочих дней после подписания акта сдачи-приёмки Работ.</p>
<p>2.4. Оплата производится безналичным переводом на расчётный счёт Подрядчика. Датой оплаты считается дата поступления денег на счёт Подрядчика.</p>
<h2>3. Сроки</h2>
<p>3.1. Срок выполнения Работ: ${h(d.due || '________')} с даты поступления предоплаты и предоставления Заказчиком доступа на объект.</p>
<p>3.2. Подрядчик вправе выполнить Работы досрочно. Срок продлевается на время задержки оплаты или доступа на объект по вине Заказчика.</p>
<h2>4. Права и обязанности сторон</h2>
<p>4.1. Подрядчик обязуется выполнить Работы качественно, в соответствии с проектом и в срок, соблюдать на объекте правила безопасности и вывезти строительный мусор после монтажа.</p>
<p>4.2. Заказчик обязуется обеспечить доступ на объект, готовность помещения (стены, полы, коммуникации) к началу монтажа, принять и оплатить Работы.</p>
<p>4.3. Изменения проекта после начала изготовления согласуются Сторонами письменно и могут изменить цену и срок.</p>
<h2>5. Сдача и приёмка</h2>
<p>5.1. По окончании Работ Подрядчик передаёт Заказчику акт сдачи-приёмки. Заказчик в течение 3 (трёх) рабочих дней подписывает акт или направляет мотивированный отказ с перечнем недостатков.</p>
<p>5.2. Если в этот срок Заказчик не подписал акт и не направил мотивированный отказ, Работы считаются принятыми.</p>
<h2>6. Гарантия</h2>
<p>6.1. Гарантийный срок на Работы — ${h(co.warranty || '24')} месяцев с даты подписания акта. Гарантия не распространяется на повреждения от неправильной эксплуатации, воды, огня и механических воздействий.</p>
<h2>7. Ответственность</h2>
<p>7.1. За нарушение срока выполнения Работ по вине Подрядчика Заказчик вправе требовать неустойку в размере, установленном законодательством Российской Федерации.</p>
<p>7.2. За просрочку оплаты Подрядчик вправе требовать пени 0,1% от неоплаченной суммы за каждый день просрочки, но не более 10% от цены договора.</p>
<p>7.3. Стороны освобождаются от ответственности за неисполнение обязательств вследствие обстоятельств непреодолимой силы.</p>
<h2>8. Прочие условия</h2>
<p>8.1. Договор вступает в силу с момента подписания и действует до полного исполнения обязательств.</p>
<p>8.2. Споры решаются переговорами, при недостижении согласия — в суде по законодательству Российской Федерации.</p>
<p>8.3. Договор составлен в двух экземплярах, по одному для каждой Стороны. Сканы и фото подписанных документов, переданные по электронной почте или в мессенджерах, имеют силу до обмена оригиналами.</p>
<h2>9. Реквизиты и подписи сторон</h2>
<table><tr><th style="width:50%">Подрядчик</th><th>Заказчик</th></tr><tr><td>${h(party(companyParty(co), 'ooo'))}${co.email ? ', ' + h(co.email) : ''}</td><td>${h(party(c, c.kind))}${c.email ? ', ' + h(c.email) : ''}</td></tr></table>
${signs('Подрядчик', coName(co), 'Заказчик', c.name)}`);
  }
  function invoice(x, co, n, label, sum) {
    const d = x.deal, c = x.client;
    return page('Счёт ' + n, `<table><tr><td colspan="2" rowspan="2" style="width:60%">${h(co.bank || '')}<br><span class="small">Банк получателя</span></td><td>БИК</td><td>${h(co.bik || '')}</td></tr><tr><td>Сч. №</td><td>${h(co.ks || '')}</td></tr>
<tr><td>ИНН ${h(co.inn || '')}</td><td>КПП ${h(co.kpp || '')}</td><td rowspan="2">Сч. №</td><td rowspan="2">${h(co.rs || '')}</td></tr><tr><td colspan="2">${h(co.name || coName(co))}<br><span class="small">Получатель</span></td></tr></table>
<h1 style="margin-top:14pt;text-align:left">Счёт на оплату № ${h(n)} от ${longDate(x.deal.contract_date)}</h1>
<p><b>Поставщик (исполнитель):</b> ${h(party(companyParty(co), 'ooo'))}</p>
<p><b>Покупатель (заказчик):</b> ${h(party(c, c.kind))}</p>
<p><b>Основание:</b> договор подряда № ${h(d.contract_no)} от ${dmy(d.contract_date)}</p>
<table><tr><th>№</th><th>Наименование</th><th>Кол-во</th><th>Ед.</th><th>Цена, руб.</th><th>Сумма, руб.</th></tr>
<tr><td class="c">1</td><td>${h(label)}</td><td class="c">1</td><td class="c">усл.</td><td class="r">${money(sum)}</td><td class="r">${money(sum)}</td></tr></table>
<table class="nb" style="margin-top:6pt"><tr><td class="r"><b>Итого:</b></td><td class="r" style="width:22%"><b>${money(sum)}</b></td></tr>
<tr><td class="r">${vatRate(co) ? `В том числе НДС ${vatRate(co)}%:` : 'Без налога (НДС):'}</td><td class="r">${vatRate(co) ? money(vatOf(sum, co)) : '—'}</td></tr>
<tr><td class="r"><b>Всего к оплате:</b></td><td class="r"><b>${money(sum)}</b></td></tr></table>
<p class="l">Всего наименований 1, на сумму ${money(sum)} руб.<br><b>${h(words(sum))}</b></p>
<p class="small">Оплата этого счёта означает согласие с условиями договора № ${h(d.contract_no)}. В назначении платежа укажите номер счёта.</p>
<table class="sign"><tr><td>Руководитель _______________ / ${h(co.director || '')}</td><td>Бухгалтер _______________ / ____________</td></tr></table>`);
  }
  function act(x, co) {
    const d = x.deal, c = x.client;
    return page('Акт ' + d.contract_no, `<h1>АКТ № ${h(d.contract_no)}-А<br>сдачи-приёмки выполненных работ</h1>
<table class="nb"><tr><td>г. ${h(co.city || 'Санкт-Петербург')}</td><td class="r">«___» __________ 20__ г.</td></tr></table>
<p>Подрядчик: ${h(party(companyParty(co), 'ooo'))}.</p><p>Заказчик: ${h(party(c, c.kind))}.</p>
<p>Стороны составили настоящий акт о том, что по договору подряда № ${h(d.contract_no)} от ${dmy(d.contract_date)} Подрядчик выполнил, а Заказчик принял следующие Работы:</p>
<table><tr><th>№</th><th>Наименование работ</th><th>Кол-во</th><th>Ед.</th><th>Цена, руб.</th><th>Сумма, руб.</th></tr>
<tr><td class="c">1</td><td>${h((PRODUCT[d.product] || PRODUCT.other) + ': ' + d.title)}, по адресу: ${h(d.address)}</td><td class="c">1</td><td class="c">усл.</td><td class="r">${money(d.price)}</td><td class="r">${money(d.price)}</td></tr></table>
<p style="margin-top:6pt">Итого: ${money(d.price)} руб. (${h(words(d.price))}), ${vatText(d.price, co)}.</p>
<p>Работы выполнены полностью и в срок. Заказчик претензий по объёму, качеству и срокам выполнения работ не имеет.</p>
${signs('Подрядчик', coName(co), 'Заказчик', c.name)}`);
  }
  function contractorContract(x, l, co) {
    const d = x.deal, k = l.contractor, kind = k.kind || 'ooo';
    const tax = kind === 'self' ? '<p>2.3. Исполнитель является плательщиком налога на профессиональный доход и после каждой оплаты передаёт Заказчику чек, сформированный в приложении «Мой налог». Без чека оплата не производится.</p>'
      : kind === 'person' ? '<p>2.3. Заказчик как налоговый агент удерживает из вознаграждения налог на доходы физических лиц и уплачивает страховые взносы в порядке, установленном законодательством.</p>' : '<p>2.3. ' + 'Цена указана с учётом всех налогов, которые Исполнитель обязан уплатить в связи с выполнением договора.</p>';
    return page('Договор ' + l.contract_no, `<h1>ДОГОВОР ПОДРЯДА № ${h(l.contract_no || '')}</h1>
<table class="nb"><tr><td>г. ${h(co.city || 'Санкт-Петербург')}</td><td class="r">${longDate(l.contract_date || d.contract_date)}</td></tr></table>
${preamble(co, k, kind, 'Исполнитель', 'Заказчик')}
<h2>1. Предмет договора</h2>
<p>1.1. Исполнитель обязуется по заданию Заказчика выполнить работы (оказать услуги): ${h(l.work)} (далее — «Работы»), а Заказчик обязуется принять и оплатить их.</p>
<p>1.2. Работы выполняются для объекта по адресу: ${h(d.address)} (договор Заказчика № ${h(d.contract_no)}). Требования к Работам передаёт Заказчик: чертежи, спецификации, сроки.</p>
<h2>2. Цена и оплата</h2>
<p>2.1. Цена Работ: ${money(l.amount)} (${h(words(l.amount))}).</p>
<p>2.2. Оплата — безналичным переводом в течение 5 (пяти) рабочих дней после подписания акта, если Стороны не согласовали аванс письменно.</p>
${tax}
<h2>3. Сроки и приёмка</h2>
<p>3.1. Сроки выполнения Работ согласуются Сторонами в переписке и графике объекта и подтверждаются Заказчиком.</p>
<p>3.2. Приёмка оформляется актом. Заказчик подписывает акт или направляет мотивированный отказ в течение 3 (трёх) рабочих дней.</p>
<h2>4. Качество и ответственность</h2>
<p>4.1. Исполнитель выполняет Работы лично или своими силами, качественно, по документации Заказчика, и устраняет недостатки за свой счёт в течение гарантийного срока 12 месяцев с подписания акта.</p>
<p>4.2. Исполнитель не вправе передавать сведения о клиентах и объектах Заказчика третьим лицам и не вправе напрямую предлагать клиентам Заказчика свои работы в обход Заказчика.</p>
<p>4.3. За просрочку Работ по вине Исполнителя Заказчик вправе требовать неустойку 0,1% от цены Работ за каждый день просрочки.</p>
<h2>5. Прочие условия</h2>
<p>5.1. Договор действует до полного исполнения обязательств. Споры решаются переговорами, затем в суде по месту нахождения Заказчика.</p>
<h2>6. Реквизиты и подписи</h2>
<table><tr><th style="width:50%">Заказчик</th><th>Исполнитель</th></tr><tr><td>${h(party(companyParty(co), 'ooo'))}</td><td>${h(party(k, kind === 'self' ? 'person' : kind))}${kind === 'self' && k.req.inn ? '' : ''}</td></tr></table>
${signs('Заказчик', coName(co), 'Исполнитель', k.name)}`);
  }
  function contractorAct(x, l, co) {
    const d = x.deal, k = l.contractor, kind = k.kind || 'ooo';
    return page('Акт ' + l.contract_no, `<h1>АКТ № ${h(l.contract_no || '')}-А<br>сдачи-приёмки выполненных работ (оказанных услуг)</h1>
<table class="nb"><tr><td>г. ${h(co.city || 'Санкт-Петербург')}</td><td class="r">«___» __________ 20__ г.</td></tr></table>
<p>Заказчик: ${h(party(companyParty(co), 'ooo'))}.</p><p>Исполнитель: ${h(party(k, kind === 'self' ? 'person' : kind))}.</p>
<p>По договору № ${h(l.contract_no || '')} от ${dmy(l.contract_date || d.contract_date)} Исполнитель выполнил, а Заказчик принял:</p>
<table><tr><th>№</th><th>Наименование</th><th>Сумма, руб.</th></tr><tr><td class="c">1</td><td>${h(l.work)}, объект: ${h(d.address)}</td><td class="r">${money(l.amount)}</td></tr></table>
<p style="margin-top:6pt">Итого: ${money(l.amount)} руб. (${h(words(l.amount))}).${kind === 'self' ? ' Исполнитель — плательщик НПД, чек прилагается.' : ''}</p>
<p>Работы выполнены полностью, в срок и надлежащего качества. Стороны претензий друг к другу не имеют.</p>
${signs('Заказчик', coName(co), 'Исполнитель', k.name)}`);
  }
  function card(x, co, staff) {
    const d = x.deal, c = x.client, paidIn = x.payments.filter(p => p.dir === 'in').reduce((s, p) => s + p.amount, 0);
    const row = (a, b) => `<tr><td style="width:38%">${h(a)}</td><td>${b}</td></tr>`;
    const q = c.req || {};
    return page('Карточка сделки ' + d.num, `<h1>Карточка сделки № ${d.num}</h1>
<table>${row('Договор с клиентом', `№ ${h(d.contract_no)} от ${dmy(d.contract_date)}`)}${row('Что делаем', h((PRODUCT[d.product] || '') + ': ' + d.title))}${row('Адрес объекта', h(d.address))}
${row('Сумма договора', `${money(d.price)} руб., ${vatText(d.price, co)}`)}${row('Предоплата', `${d.prepay || 0}% — ${money(d.price * (d.prepay || 0) / 100)} руб.`)}${row('Срок', h(d.due))}
${row('Оплачено клиентом', `${money(paidIn)} руб., остаток ${money(d.price - paidIn)} руб.`)}${row('Продавец', h((x.sales || {}).name || '—'))}${row('Одобрено владельцем', d.approved_at ? new Date(d.approved_at).toLocaleDateString('ru-RU') : '—')}</table>
<h2>Клиент — ${h(KIND[c.kind] || '')}</h2>
<table>${row('Наименование / ФИО', h(c.name))}${row('Телефон, e-mail', h([c.phone, c.email].filter(Boolean).join(', ')))}
${c.kind === 'person' ? row('Паспорт', h([q.pass, q.pass_by, dmy(q.pass_date)].filter(Boolean).join(', '))) + row('Адрес регистрации', h(q.addr)) + row('ИНН', h(q.inn))
  : row('ИНН / КПП', h([q.inn, q.kpp].filter(Boolean).join(' / '))) + row(c.kind === 'ip' ? 'ОГРНИП' : 'ОГРН', h(q.ogrn)) + row('Адрес', h(q.addr)) + (c.kind === 'ooo' ? row('Подписант', h([q.director, q.basis && 'на основании ' + q.basis].filter(Boolean).join(', '))) : '') + row('Банк', h([q.bank, q.bik && 'БИК ' + q.bik, q.rs && 'р/с ' + q.rs, q.ks && 'к/с ' + q.ks].filter(Boolean).join(', ')))}</table>
<h2>Подрядчики по сделке</h2>
<table><tr><th>Подрядчик</th><th>Работа</th><th>Договор</th><th>Сумма</th><th>Оплачено</th></tr>${x.links.map(l => { const p = x.payments.filter(y => y.link_id === l.id).reduce((s, y) => s + y.amount, 0); const r = l.contractor.req || {};
  return `<tr><td>${h(l.contractor.name)}<br><span class="small">${h(KIND[l.contractor.kind] || '')}${r.inn ? ', ИНН ' + h(r.inn) : ''}</span></td><td>${h(l.work)}</td><td>${h(l.contract_no || '')} ${dmy(l.contract_date)}</td><td class="r">${money(l.amount)}</td><td class="r">${money(p)}</td></tr>`; }).join('') || '<tr><td colspan="5">нет</td></tr>'}</table>
<h2>Платежи</h2>
<table><tr><th>Дата</th><th>Кто платит</th><th>Документ</th><th>Сумма</th></tr>${x.payments.map(p => `<tr><td>${dmy(p.date)}</td><td>${p.dir === 'in' ? 'Клиент → нам' : 'Мы → ' + h((x.links.find(l => l.id === p.link_id) || { contractor: {} }).contractor.name || 'подрядчику')}</td><td>${h(p.doc || '')}</td><td class="r">${money(p.amount)}</td></tr>`).join('') || '<tr><td colspan="4">пока нет</td></tr>'}</table>`);
  }
  // пакет документов по сделке
  function pack(x, co) {
    const d = x.deal, base = `Сделка ${d.num} — ${Files.safe(x.client.name)} (${Files.safe(d.contract_no)})/`;
    const pre = Math.round(d.price * (d.prepay || 0) / 100 * 100) / 100;
    const f = [[base + '00 Карточка сделки.doc', card(x, co)], [base + '01 Договор с клиентом.doc', clientContract(x, co)]];
    if (pre > 0) f.push([base + '02 Счёт на предоплату.doc', invoice(x, co, d.contract_no + '-1', `Предоплата ${d.prepay}% по договору подряда № ${d.contract_no} от ${dmy(d.contract_date)}`, pre)]);
    if (d.price - pre > 0.005) f.push([base + `0${pre > 0 ? 3 : 2} Счёт на окончательный расчёт.doc`, invoice(x, co, d.contract_no + '-' + (pre > 0 ? 2 : 1), `${pre > 0 ? 'Окончательный расчёт' : 'Оплата'} по договору подряда № ${d.contract_no} от ${dmy(d.contract_date)}`, Math.round((d.price - pre) * 100) / 100)]);
    f.push([base + '04 Акт с клиентом.doc', act(x, co)]);
    x.links.filter(l => l.status !== 'declined').forEach((l, i) => {
      const nm = Files.safe(l.contractor.name);
      f.push([base + `Подрядчики/${i + 1} ${nm} — договор.doc`, contractorContract(x, l, co)], [base + `Подрядчики/${i + 1} ${nm} — акт.doc`, contractorAct(x, l, co)]);
    });
    return f;
  }
  return { pack, clientContract, invoice, act, contractorContract, contractorAct, card, vatOf, vatRate, KIND, PRODUCT };
})();
