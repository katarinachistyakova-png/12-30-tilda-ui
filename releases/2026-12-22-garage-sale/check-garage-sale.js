// Проверка /garage-sale: node suite.js <BASE_URL_WITHOUT_QUERY> <OUT_DIR> <widths e.g. 1440,390,320>
// Ожидаемое считается отдельно по живому API Tilda (не кодом страницы).
// Для запуска нужен Playwright: PLAYWRIGHT_PATH=/path/to/node_modules/playwright (по умолчанию require('playwright')).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');

const BASE = process.argv[2];
const OUT = process.argv[3];
const WIDTHS = (process.argv[4] || '1440,390,320').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';
const GENDER_CAT = { all: '', women: 'Женское', men: 'Мужское' };
const GENDER_LABEL = { all: 'Все', women: 'Женское', men: 'Мужское' };
// Разделы, которые не про тип вещи (в фильтре «Категория» их быть не должно)
const SERVICE = ['Garage sale', 'Женское', 'Мужское', 'Casual', 'Evening', 'Sport style', 'Sport', 'Одежда', 'Новинки', 'Home', 'Кроссовки'];

const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const parsePrice = (v) => parseFloat(String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
const norm = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function loadCatalog() {
  let all = [], names = {}, order = {}, slice = 1;
  for (;;) {
    const r = await fetch(`${API}&slice=${slice}&c=${Date.now()}`);
    const d = await r.json();
    (d.parts || []).forEach((p) => { names[p.uid] = p.title; order[p.title] = parseFloat(p.sort) || 0; });
    all = all.concat(d.products);
    if (!d.nextslice || slice >= 10) break;
    slice = d.nextslice;
  }
  const items = all.map((raw) => {
    const eds = raw.editions || [];
    let price = parsePrice(raw.price);
    eds.forEach((e) => { const p = parsePrice(e.price); if (!isNaN(p) && (isNaN(price) || p < price)) price = p; });
    const cats = JSON.parse(raw.partuids || '[]').map((u) => names[u] || '');
    const avail = eds.length ? eds.some((e) => inStock(e.quantity)) : inStock(raw.quantity);
    return { uid: String(raw.uid), title: raw.title, price, cats, avail };
  });
  return { items, order };
}

const results = [];
let failures = 0;
function check(ctx, name, ok, detail) {
  results.push({ ctx, name, ok: !!ok, detail: ok ? '' : String(detail || '') });
  if (!ok) { failures++; console.log('  FAIL', ctx, '|', name, '|', detail); }
}
function stableSort(list, dir) { return list.map((p, i) => [p, i]).sort((a, b) => (a[0].price - b[0].price) * dir || a[1] - b[1]).map((x) => x[0]); }

async function cards(page) {
  return page.evaluate(() => [...document.querySelectorAll('.s1230-gs__grid > li[data-uid]')].map((li) => ({
    uid: li.getAttribute('data-uid'),
    name: (li.querySelector('.s1230-gs__card-name') || {}).textContent || '',
    price: (li.querySelector('.s1230-gs__card-price') || {}).textContent || ''
  })));
}
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('.s1230-gs__grid > li[data-uid]') || (document.querySelector('.s1230-gs__note') && !document.querySelector('.s1230-gs__note').hidden), null, { timeout: 45000 });
  await page.waitForTimeout(400);
}
async function layerHidden(page) { await page.waitForFunction(() => document.querySelector('.s1230-gs__layer').hidden, null, { timeout: 8000 }); }

async function run() {
  const { items: catalog, order } = await loadCatalog();
  const garage = catalog.filter((p) => p.avail && !isNaN(p.price) && p.cats.includes('Garage sale'));
  const forGender = (g) => garage.filter((p) => !GENDER_CAT[g] || p.cats.includes(GENDER_CAT[g]));
  const optionsFor = (g) => {
    const seen = [];
    forGender(g).forEach((p) => p.cats.forEach((c) => { if (c && !SERVICE.includes(c) && !seen.includes(c)) seen.push(c); }));
    return seen.sort((a, b) => (order[a] || 0) - (order[b] || 0));
  };
  console.log('catalog:', catalog.length, '| Garage sale в наличии:', garage.length, '| женское', forGender('women').length, '| мужское', forGender('men').length, '| BASE =', BASE);
  const notGarage = catalog.filter((p) => !p.cats.includes('Garage sale'));
  const soldGarage = catalog.filter((p) => p.cats.includes('Garage sale') && !p.avail);
  console.log('посторонних товаров (без Garage sale):', notGarage.length, '| Garage sale, но нет в наличии:', soldGarage.length);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const w of WIDTHS) {
    const mk = async () => {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const jsErrors = [];
      await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn|counter\.yadro/i, (r) => r.abort());
      page.on('pageerror', (e) => jsErrors.push('pageerror: ' + e.message.slice(0, 200)));
      page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) jsErrors.push('console: ' + m.text().slice(0, 200)); });
      return { ctx, page, jsErrors };
    };

    // ---------- по каждому разделу: Все / Женское / Мужское ----------
    for (const g of ['all', 'women', 'men']) {
      const c0 = `${w}px ${GENDER_LABEL[g]}`;
      const exp = forGender(g);
      const { ctx, page, jsErrors } = await mk();
      try {
        await page.goto(g === 'all' ? BASE : `${BASE}?gender=${g}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await ready(page);
        check(c0, 'заголовок Garage sale и подпись', norm(await page.locator('.s1230-gs__title').innerText()).toLowerCase() === 'garage sale' && (await page.locator('.s1230-gs__lead').innerText()).includes('Новое не всегда'), '');
        let list = await cards(page);
        check(c0, `состав и порядок «новые → старые» (${exp.length})`, same(list.map((c) => c.uid), exp.map((p) => p.uid)), `page ${list.length} vs api ${exp.length}`);
        check(c0, 'только Garage sale: ни одного постороннего товара', list.every((c) => { const p = catalog.find((x) => x.uid === c.uid); return p && p.cats.includes('Garage sale'); }), list.filter((c) => { const p = catalog.find((x) => x.uid === c.uid); return !(p && p.cats.includes('Garage sale')); }).map((c) => c.name).join('; '));
        check(c0, 'нет проданных (нет в наличии) вещей', list.every((c) => { const p = catalog.find((x) => x.uid === c.uid); return p && p.avail; }), list.filter((c) => { const p = catalog.find((x) => x.uid === c.uid); return !(p && p.avail); }).map((c) => c.name).join('; '));
        if (g !== 'all') check(c0, `все вещи из раздела «${GENDER_CAT[g]}»`, list.every((c) => catalog.find((x) => x.uid === c.uid).cats.includes(GENDER_CAT[g])), '');
        check(c0, 'ни одна проданная Garage sale-вещь не показана', !list.some((c) => soldGarage.some((p) => p.uid === c.uid)), '');
        const wrong = list.filter((c) => { const e = exp.find((p) => p.uid === c.uid); return !e || norm(c.price) !== fmt(e.price); });
        check(c0, 'цены всех карточек', wrong.length === 0, wrong.slice(0, 3).map((c) => c.name + ' → ' + c.price).join('; '));
        check(c0, 'нет «N ₽» с 1–2 цифрами', !list.some((c) => /^\D*\d{1,2}\s*₽/.test(norm(c.price))), '');
        const ov = await page.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth, b: document.body.scrollWidth - innerWidth }));
        check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        const tabs = await page.evaluate(() => [...document.querySelectorAll('.s1230-gs__tab')].map((b) => ({ t: b.textContent.trim(), a: b.getAttribute('aria-pressed') })));
        check(c0, 'вкладки «Все / Женское / Мужское», активна нужная', same(tabs.map((x) => x.t), ['Все', 'Женское', 'Мужское']) && tabs.filter((x) => x.a === 'true').map((x) => x.t).join() === GENDER_LABEL[g], JSON.stringify(tabs));
        const sortText = norm(await page.locator('[data-open="sort"]').innerText());
        check(c0, 'кнопка сортировки показывает «Сначала новые» и шеврон', sortText.includes('Сначала новые') && (await page.locator('[data-open="sort"] svg').count()) > 0, sortText);
        if (w === WIDTHS[0] || g === 'all') await page.screenshot({ path: `${OUT}/${w}-${g}-1-closed.png` });

        // фильтры: категории и числа
        const opts = optionsFor(g);
        const canFilter = await page.locator('[data-open="filters"]').isVisible();
        check(c0, `кнопка «Фильтры» есть, если категорий больше одной (${opts.length})`, canFilter === (opts.length > 1), `visible=${canFilter}`);
        if (canFilter) {
          await page.locator('[data-open="filters"]').click();
          await page.waitForFunction(() => !document.querySelector('.s1230-gs__layer').hidden);
          const dom = await page.evaluate(() => [...document.querySelectorAll('input[data-filter-key="category"]')].map((i) => ({ v: i.value, n: (i.closest('label').querySelector('.s1230-gs__row-count') || {}).textContent })));
          check(c0, 'список категорий и порядок = как в Tilda', same(dom.map((o) => o.v), opts), JSON.stringify(dom.map((o) => o.v)) + ' vs ' + JSON.stringify(opts));
          const bad = dom.filter((o) => String(exp.filter((p) => p.cats.includes(o.v)).length) !== String(o.n).trim());
          check(c0, 'числа у категорий = числу вещей раздела', bad.length === 0, bad.slice(0, 3).map((o) => o.v + ':' + o.n).join('; '));
          const picked = opts.slice(0, 2);
          const label = (v) => page.locator('label.s1230-gs__row', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(v)}]`) });
          for (const v of picked) await label(v).click();
          const union = exp.filter((p) => picked.some((v) => p.cats.includes(v)));
          const btn = norm(await page.locator('[data-apply]').innerText());
          check(c0, `мультивыбор: кнопка «${btn}» = ${union.length}`, parseInt((btn.match(/\d+/) || [])[0], 10) === union.length, btn);
          if (w === WIDTHS[0] || g === 'all') await page.screenshot({ path: `${OUT}/${w}-${g}-2-filters-2-selected.png` });
          await page.locator('[data-apply]').click();
          await layerHidden(page);
          list = await cards(page);
          check(c0, 'мультивыбор: выдача = объединение двух категорий', same(list.map((c) => c.uid), union.map((p) => p.uid)), `${list.length} vs ${union.length}`);
          const q = new URL(page.url()).searchParams;
          check(c0, 'адрес хранит раздел и обе категории', (q.get('gender') || 'all') === g && same(q.getAll('category'), picked), page.url());
          check(c0, 'два чипа применённых фильтров', (await page.locator('.s1230-gs__chips .s1230-gs__chip').count()) === 2, '');
          if (w === WIDTHS[0] || g === 'all') await page.screenshot({ path: `${OUT}/${w}-${g}-3-applied.png` });

          const chooseSort = async (id) => {
            await page.locator('[data-open="sort"]').click();
            await page.waitForFunction(() => !document.querySelector('.s1230-gs__layer').hidden);
            await page.locator('label.s1230-gs__row', { has: page.locator(`input[value="${id}"]`) }).click();
            await layerHidden(page);
          };
          await chooseSort('price-asc');
          list = await cards(page);
          check(c0, 'сортировка «дешевле» поверх фильтра', same(list.map((c) => c.uid), stableSort(union, 1).map((p) => p.uid)), 'порядок не совпал');
          check(c0, 'sort=price-asc в адресе, подпись «Сначала дешевле»', new URL(page.url()).searchParams.get('sort') === 'price-asc' && norm(await page.locator('[data-open="sort"]').innerText()).includes('Сначала дешевле'), page.url());
          await chooseSort('price-desc');
          list = await cards(page);
          check(c0, 'сортировка «дороже» поверх фильтра', same(list.map((c) => c.uid), stableSort(union, -1).map((p) => p.uid)), 'порядок не совпал');
          await page.reload({ waitUntil: 'domcontentloaded' });
          await ready(page);
          list = await cards(page);
          const q2 = new URL(page.url()).searchParams;
          check(c0, 'после перезагрузки: те же вещи, раздел, чипы и сортировка', same(list.map((c) => c.uid), stableSort(union, -1).map((p) => p.uid)) && (q2.get('gender') || 'all') === g && q2.get('sort') === 'price-desc' && (await page.locator('.s1230-gs__chips .s1230-gs__chip').count()) === 2 && norm(await page.locator('[data-open="sort"]').innerText()).includes('Сначала дороже'), page.url());
          await chooseSort('new');
          check(c0, '«Сначала новые» убирает sort из адреса', !new URL(page.url()).searchParams.has('sort'), page.url());
          await page.locator('.s1230-gs__chips-clear').click();
          list = await cards(page);
          check(c0, '«Сбросить всё» возвращает все вещи раздела, раздел остаётся', same(list.map((c) => c.uid), exp.map((p) => p.uid)) && !new URL(page.url()).searchParams.has('category') && (new URL(page.url()).searchParams.get('gender') || 'all') === g, `${list.length} vs ${exp.length}`);
          await page.locator('[data-open="filters"]').click();
          await page.waitForFunction(() => !document.querySelector('.s1230-gs__layer').hidden);
          for (const v of picked) await label(v).click();
          await page.locator('[data-apply]').click();
          await layerHidden(page);
          await page.locator('.s1230-gs__chip').first().click();
          list = await cards(page);
          const one = exp.filter((p) => p.cats.includes(picked[1]));
          check(c0, 'снять один чип', same(list.map((c) => c.uid), one.map((p) => p.uid)), `${list.length} vs ${one.length}`);
          await page.locator('.s1230-gs__chip').first().click();
          list = await cards(page);
          check(c0, 'снять последний чип — все вещи раздела, чипов нет', same(list.map((c) => c.uid), exp.map((p) => p.uid)) && (await page.locator('.s1230-gs__chips').isHidden()), `${list.length} vs ${exp.length}`);
        }
        const ov2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(c0, 'нет горизонтального скролла после действий', ov2 <= 0, ov2);
        check(c0, 'нет ошибок JS', jsErrors.length === 0, jsErrors.join(' | '));
        console.log(`ok-run ${c0}: ${exp.length} вещей, JS-ошибок ${jsErrors.length}`);
      } catch (e) {
        check(c0, 'выполнение сценария', false, e.message.slice(0, 300));
        try { await page.screenshot({ path: `${OUT}/${w}-${g}-ERROR.png` }); } catch (_) {}
      }
      await ctx.close();
    }

    // ---------- переключение вкладок кликами + выбор категорий при смене раздела ----------
    {
      const c0 = `${w}px переключение разделов`;
      const { ctx, page, jsErrors } = await mk();
      try {
        await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await ready(page);
        const tab = (g) => page.locator(`.s1230-gs__tab[data-gender="${g}"]`);
        for (const g of ['women', 'men', 'all', 'men', 'women', 'all']) {
          await tab(g).click();
          const list = await cards(page);
          const exp = forGender(g);
          const q = new URL(page.url()).searchParams;
          check(c0, `клик «${GENDER_LABEL[g]}»: состав, адрес, активная вкладка`, same(list.map((c) => c.uid), exp.map((p) => p.uid)) && (q.get('gender') || 'all') === g && (await tab(g).getAttribute('aria-pressed')) === 'true', `${list.length} vs ${exp.length}; ${page.url()}`);
        }
        // выбор в «Все», затем смена раздела: выбор остаётся только там, где такая категория есть
        const optAll = optionsFor('all');
        const optMen = optionsFor('men');
        const pickedAll = optAll.filter((o) => !optMen.includes(o)).slice(0, 1).concat(optAll.filter((o) => optMen.includes(o)).slice(0, 1));
        if (pickedAll.length === 2) {
          await page.locator('[data-open="filters"]').click();
          await page.waitForFunction(() => !document.querySelector('.s1230-gs__layer').hidden);
          for (const v of pickedAll) await page.locator('label.s1230-gs__row', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(v)}]`) }).click();
          await page.locator('[data-apply]').click();
          await layerHidden(page);
          await tab('men').click();
          const keep = pickedAll.filter((v) => optMen.includes(v));
          const exp = forGender('men').filter((p) => !keep.length || keep.some((v) => p.cats.includes(v)));
          const list = await cards(page);
          check(c0, `смена раздела с выбором: остаются только категории, которые есть у раздела (${keep.join(', ') || '—'})`, same(list.map((c) => c.uid), exp.map((p) => p.uid)) && same(new URL(page.url()).searchParams.getAll('category'), keep), `${list.length} vs ${exp.length}; ${page.url()}`);
        }
        check(c0, 'нет ошибок JS', jsErrors.length === 0, jsErrors.join(' | '));
        const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(c0, 'нет горизонтального скролла', ov <= 0, ov);
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); }
      await ctx.close();
      // незнакомое значение раздела в адресе
      const o = await mk();
      try {
        await o.page.goto(`${BASE}?gender=xyz&category=Nonexistent&sort=bogus`, { waitUntil: 'domcontentloaded' });
        await ready(o.page);
        const list = await cards(o.page);
        check(`${w}px чужие значения в адресе`, 'незнакомые gender, category и sort игнорируются', same(list.map((c) => c.uid), forGender('all').map((p) => p.uid)), `${list.length}`);
      } catch (e) { check(`${w}px чужие значения в адресе`, 'выполнение сценария', false, e.message.slice(0, 200)); }
      await o.ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`\nИТОГО: ${results.length - failures} из ${results.length} проверок пройдено, провалов ${failures}`);
  process.exit(failures ? 1 : 0);
}
run().catch((e) => { console.error('SUITE CRASH', e); process.exit(2); });
