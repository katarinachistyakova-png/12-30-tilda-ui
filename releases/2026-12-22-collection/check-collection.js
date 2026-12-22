// Проверка /collection (нужен Playwright: PLAYWRIGHT_PATH=/путь/к/node_modules/playwright): node check-collection.js <BASE_URL_WITHOUT_QUERY> <OUT_DIR> <viewports e.g. 1440,390,320> [states=all|csv]
// Ожидаемое считается отдельно по живому API Tilda (не кодом страницы).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');

const BASE = process.argv[2];
const OUT = process.argv[3];
const WIDTHS = (process.argv[4] || '1440,390,320').split(',').map(Number);
const ONLY = process.argv[5] && process.argv[5] !== 'all' ? process.argv[5].split(',') : null;
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';
const STATES = [
  ['women', 'casual', 'Женское', 'Casual'], ['women', 'evening', 'Женское', 'Evening'],
  ['women', 'sport-style', 'Женское', 'Sport style'], ['women', 'sport', 'Женское', 'Sport'],
  ['men', 'casual', 'Мужское', 'Casual'], ['men', 'sport-style', 'Мужское', 'Sport style'], ['men', 'sport', 'Мужское', 'Sport']
];
const NON_GARMENT_NOTE = 'категории сверяются с API независимо';
const COSTUME_UID = '564040065292';

const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const parsePrice = (v) => parseFloat(String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
const norm = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

async function loadCatalog() {
  let all = [], names = {}, slice = 1;
  for (;;) {
    const r = await fetch(`${API}&slice=${slice}&c=${Date.now()}`);
    const d = await r.json();
    (d.parts || []).forEach((p) => { names[p.uid] = p.title; });
    all = all.concat(d.products);
    if (!d.nextslice || slice >= 10) break;
    slice = d.nextslice;
  }
  return all.map((raw) => {
    const eds = raw.editions || [];
    let price = parsePrice(raw.price);
    eds.forEach((e) => { const p = parsePrice(e.price); if (!isNaN(p) && (isNaN(price) || p < price)) price = p; });
    const cats = JSON.parse(raw.partuids || '[]').map((u) => names[u] || '');
    const avail = eds.length ? eds.some((e) => inStock(e.quantity)) : inStock(raw.quantity);
    return { uid: String(raw.uid), title: raw.title, price, cats, avail };
  });
}

const results = [];
let failures = 0;
function check(ctx, name, ok, detail) {
  results.push({ ctx, name, ok: !!ok, detail: ok ? '' : String(detail || '') });
  if (!ok) { failures++; console.log('  FAIL', ctx, '|', name, '|', detail); }
}

function expectedFor(catalog, gc, sc) {
  return catalog.filter((p) => p.avail && !isNaN(p.price) && p.cats.includes(gc) && p.cats.includes(sc) && !p.cats.includes('Garage sale'));
}
function stableSort(list, dir) { return list.map((p, i) => [p, i]).sort((a, b) => (a[0].price - b[0].price) * dir || a[1] - b[1]).map((x) => x[0]); }

async function cards(page) {
  return page.evaluate(() => [...document.querySelectorAll('.s1230-cl__grid > li[data-uid]')].map((li) => ({
    uid: li.getAttribute('data-uid'),
    name: (li.querySelector('.s1230-cl__card-name') || {}).textContent || '',
    price: (li.querySelector('.s1230-cl__card-price') || {}).textContent || ''
  })));
}
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('.s1230-cl__grid > li[data-uid]') || (document.querySelector('.s1230-cl__note') && !document.querySelector('.s1230-cl__note').hidden), null, { timeout: 45000 });
  await page.waitForTimeout(400);
}
async function layerHidden(page) { await page.waitForFunction(() => document.querySelector('.s1230-cl__layer').hidden, null, { timeout: 8000 }); }

async function run() {
  const catalog = await loadCatalog();
  console.log('catalog:', catalog.length, 'products; BASE =', BASE);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  for (const w of WIDTHS) {
    for (const [g, s, gc, sc] of STATES) {
      const label = `${g}/${s}`;
      if (ONLY && !ONLY.includes(label)) continue;
      const ctx0 = `${w}px ${label}`;
      const exp = expectedFor(catalog, gc, sc);
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const jsErrors = [];
      await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn|top-fwz1|counter\.yadro/i, (r) => r.abort());
      page.on('pageerror', (e) => jsErrors.push('pageerror: ' + e.message.slice(0, 200)));
      page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) jsErrors.push('console: ' + m.text().slice(0, 200)); });
      const url = `${BASE}?gender=${g}&style=${s}`;
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await ready(page);

        // --- подборка ---
        const heading = norm(await page.locator('.s1230-cl__title').innerText());
        check(ctx0, 'заголовок', heading.toLowerCase() === `${g} ${s}`.replace('-', ' '), heading);
        let list = await cards(page);
        check(ctx0, `состав и порядок «новые → старые» (${exp.length})`, JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(exp.map((p) => p.uid)), `page ${list.length} vs api ${exp.length}`);
        const wrongPrice = list.filter((c) => { const e = exp.find((p) => p.uid === c.uid); return !e || norm(c.price) !== fmt(e.price); });
        check(ctx0, 'цены всех карточек', wrongPrice.length === 0, wrongPrice.slice(0, 3).map((c) => c.name + ' → ' + c.price).join('; '));
        check(ctx0, 'нет «N ₽» с 1–2 цифрами', !list.some((c) => /^\D*\d{1,2}\s*₽/.test(norm(c.price))), list.filter((c) => /^\D*\d{1,2}\s*₽/.test(norm(c.price))).map((c) => c.name + ' ' + c.price).join('; '));
        if (exp.some((p) => p.uid === COSTUME_UID)) {
          const c = list.find((x) => x.uid === COSTUME_UID);
          check(ctx0, 'костюм Atelier tatitk = 6 800 ₽', c && norm(c.price) === '6 800 ₽', c ? c.price : 'карточки нет');
        }
        const ov = await page.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth, b: document.body.scrollWidth - innerWidth }));
        check(ctx0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        const sortText = norm(await page.locator('[data-open="sort"]').innerText());
        check(ctx0, 'кнопка сортировки показывает «Сначала новые» и шеврон', sortText.includes('Сначала новые') && (await page.locator('[data-open="sort"] svg').count()) > 0, sortText);
        const filtersText = norm(await page.locator('[data-open="filters"]').innerText());
        check(ctx0, 'кнопка «Фильтры» и счётчик вещей', filtersText.toLowerCase().includes('фильтры') && /\d/.test(norm(await page.locator('.s1230-cl__bar').innerText())), filtersText);
        if (w === WIDTHS[0] || s === 'casual') await page.screenshot({ path: `${OUT}/${w}-${g}-${s}-1-closed.png` });

        // --- панель фильтров: категории и счётчики ---
        await page.locator('[data-open="filters"]').click();
        await page.waitForFunction(() => !document.querySelector('.s1230-cl__layer').hidden);
        const opts = await page.evaluate(() => [...document.querySelectorAll('input[data-filter-key="category"]')].map((i) => ({ v: i.value, n: (i.closest('label').querySelector('.s1230-cl__row-count') || {}).textContent })));
        check(ctx0, 'есть категории для выбора', opts.length >= 2, opts.length);
        const badCounts = opts.filter((o) => String(exp.filter((p) => p.cats.includes(o.v)).length) !== String(o.n).trim());
        check(ctx0, 'числа у категорий = числу вещей', badCounts.length === 0, badCounts.slice(0, 3).map((o) => o.v + ':' + o.n).join('; '));
        const picked = opts.slice(0, 2).map((o) => o.v);
        const label = (v) => page.locator('label.s1230-cl__row', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(v)}]`) });
        for (const v of picked) await label(v).click();
        const expUnion = exp.filter((p) => picked.some((v) => p.cats.includes(v)));
        const btn = norm(await page.locator('[data-apply]').innerText());
        check(ctx0, `мультивыбор: кнопка «${btn}» = ${expUnion.length}`, parseInt((btn.match(/\d+/) || [])[0], 10) === expUnion.length, btn);
        if (w === WIDTHS[0] || s === 'casual') await page.screenshot({ path: `${OUT}/${w}-${g}-${s}-2-filters-2-selected.png` });
        await page.locator('[data-apply]').click();
        await layerHidden(page);
        list = await cards(page);
        check(ctx0, 'мультивыбор: выдача = объединение двух категорий', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(expUnion.map((p) => p.uid)), `${list.length} vs ${expUnion.length}`);
        const q1 = new URL(page.url()).searchParams;
        check(ctx0, 'адрес хранит gender, style и обе категории', q1.get('gender') === g && q1.get('style') === s && JSON.stringify(q1.getAll('category')) === JSON.stringify(picked), page.url());
        const chips = await page.locator('.s1230-cl__chips .s1230-cl__chip').count();
        check(ctx0, 'два чипа применённых фильтров', chips === 2, chips);
        if (w === WIDTHS[0] || s === 'casual') await page.screenshot({ path: `${OUT}/${w}-${g}-${s}-3-applied.png` });

        // --- сортировка по цене поверх фильтра ---
        const chooseSort = async (id) => {
          await page.locator('[data-open="sort"]').click();
          await page.waitForFunction(() => !document.querySelector('.s1230-cl__layer').hidden);
          if (id === 'price-asc' && (w === WIDTHS[0] || s === 'casual')) await page.screenshot({ path: `${OUT}/${w}-${g}-${s}-4-sort-open.png` });
          await page.locator('label.s1230-cl__row', { has: page.locator(`input[value="${id}"]`) }).click();
          await layerHidden(page);
        };
        await chooseSort('price-asc');
        list = await cards(page);
        check(ctx0, 'сортировка «дешевле»', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(stableSort(expUnion, 1).map((p) => p.uid)), 'порядок не совпал');
        check(ctx0, 'sort=price-asc в адресе, кнопка показывает «Сначала дешевле»', new URL(page.url()).searchParams.get('sort') === 'price-asc' && norm(await page.locator('[data-open="sort"]').innerText()).includes('Сначала дешевле'), page.url());
        await chooseSort('price-desc');
        list = await cards(page);
        check(ctx0, 'сортировка «дороже»', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(stableSort(expUnion, -1).map((p) => p.uid)), 'порядок не совпал');

        // --- перезагрузка: состояние восстанавливается из адреса ---
        await page.reload({ waitUntil: 'domcontentloaded' });
        await ready(page);
        list = await cards(page);
        const q2 = new URL(page.url()).searchParams;
        check(ctx0, 'после перезагрузки: те же вещи в том же порядке', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(stableSort(expUnion, -1).map((p) => p.uid)), `${list.length} vs ${expUnion.length}`);
        check(ctx0, 'после перезагрузки: чипы, сортировка и адрес на месте', (await page.locator('.s1230-cl__chips .s1230-cl__chip').count()) === 2 && q2.get('sort') === 'price-desc' && norm(await page.locator('[data-open="sort"]').innerText()).includes('Сначала дороже'), page.url());

        // --- вернуть «Сначала новые», снять чип, сбросить всё ---
        await chooseSort('new');
        check(ctx0, '«Сначала новые» убирает sort из адреса', !new URL(page.url()).searchParams.has('sort'), page.url());
        // «Сбросить всё» (есть при двух и более чипах) возвращает всю подборку
        await page.locator('.s1230-cl__chips-clear').click();
        list = await cards(page);
        check(ctx0, '«Сбросить всё» возвращает подборку', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(exp.map((p) => p.uid)) && !new URL(page.url()).searchParams.has('category') && new URL(page.url()).searchParams.get('style') === s, `${list.length} vs ${exp.length}`);
        // снова две категории → снять чипы по одному
        await page.locator('[data-open="filters"]').click();
        await page.waitForFunction(() => !document.querySelector('.s1230-cl__layer').hidden);
        for (const v of picked) await label(v).click();
        await page.locator('[data-apply]').click();
        await layerHidden(page);
        await page.locator('.s1230-cl__chip').first().click();
        list = await cards(page);
        const expOne = exp.filter((p) => p.cats.includes(picked[1]));
        check(ctx0, 'снять один чип', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(expOne.map((p) => p.uid)) && new URL(page.url()).searchParams.getAll('category').join() === picked[1], `${list.length} vs ${expOne.length}`);
        await page.locator('.s1230-cl__chip').first().click();
        list = await cards(page);
        check(ctx0, 'снять последний чип — вся подборка, чипов нет', JSON.stringify(list.map((c) => c.uid)) === JSON.stringify(exp.map((p) => p.uid)) && (await page.locator('.s1230-cl__chips').isHidden()), `${list.length} vs ${exp.length}`);
        const ov2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(ctx0, 'нет горизонтального скролла после действий', ov2 <= 0, ov2);
        check(ctx0, 'нет ошибок JS', jsErrors.length === 0, jsErrors.join(' | '));
        console.log(`ok-run ${ctx0}: ${exp.length} вещей, JS-ошибок ${jsErrors.length}`);
      } catch (e) {
        check(ctx0, 'выполнение сценария', false, e.message.slice(0, 300));
        try { await page.screenshot({ path: `${OUT}/${w}-${g}-${s}-ERROR.png` }); } catch (_) {}
      }
      await ctx.close();
    }
    // недопустимые адреса
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn/i, (r) => r.abort());
    for (const q of ['?gender=men&style=evening', '', '?gender=women']) {
      await page.goto(BASE + q, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => { const n = document.querySelector('.s1230-cl__note'); return n && !n.hidden; }, null, { timeout: 20000 }).catch(() => {});
      const txt = norm(await page.locator('.s1230-cl__note').innerText().catch(() => ''));
      check(`${w}px ${q || '(пусто)'}`, 'недопустимый адрес → «Подборка не найдена.»', txt.includes('Подборка не найдена'), txt);
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  const total = results.length;
  console.log(`\nИТОГО: ${total - failures} из ${total} проверок пройдено, провалов ${failures}`);
  process.exit(failures ? 1 : 0);
}
run().catch((e) => { console.error('SUITE CRASH', e); process.exit(2); });
