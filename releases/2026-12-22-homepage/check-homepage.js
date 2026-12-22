// Проверка главной (hero + подборка): node suite.js <URL> <OUT_DIR> <widths e.g. 1440,390,320> [bloggers=hidden|visible]
// Ожидаемое считается отдельно по живому API Tilda (не кодом страницы).
// Нужен Playwright: PLAYWRIGHT_PATH=/путь/к/node_modules/playwright
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');

const URL_ = process.argv[2];
const OUT = process.argv[3];
const WIDTHS = (process.argv[4] || '1440,390,320').split(',').map(Number);
const BLOGGERS = process.argv[5] || 'hidden';
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';
// порядок кликов: женское (по умолчанию casual) → образы; мужское → образы
const FLOW = [
  ['women', 'casual', 'Женское', 'Casual'], ['women', 'evening', 'Женское', 'Evening'],
  ['women', 'sport-style', 'Женское', 'Sport style'], ['women', 'sport', 'Женское', 'Sport'],
  ['men', 'casual', 'Мужское', 'Casual'], ['men', 'sport-style', 'Мужское', 'Sport style'], ['men', 'sport', 'Мужское', 'Sport']
];
const CARDS = 8;

const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const parsePrice = (v) => parseFloat(String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
const norm = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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

async function run() {
  const catalog = await loadCatalog();
  const expFor = (gc, sc) => catalog.filter((p) => p.avail && !isNaN(p.price) && p.cats.includes(gc) && p.cats.includes(sc) && !p.cats.includes('Garage sale')).slice(0, CARDS);
  console.log('catalog:', catalog.length, '| URL =', URL_, '| bloggers expected:', BLOGGERS);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const jsErrors = [];
    await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn|counter\.yadro/i, (r) => r.abort());
    page.on('pageerror', (e) => jsErrors.push('pageerror: ' + e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) jsErrors.push('console: ' + m.text().slice(0, 200)); });
    const c0 = `${w}px главная`;
    try {
      await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => document.querySelector('.s1230-hh__grid > li[data-uid]'), null, { timeout: 45000 });
      await page.waitForTimeout(500);
      const title = norm(await page.locator('.s1230-hh__title').first().innerText());
      check(c0, 'заголовок «СВОБОДА МЕНЯТЬСЯ» на месте', title.toLowerCase() === 'свобода меняться', title);
      check(c0, 'в тексте страницы нет запрещённых слов («Люди 12:30»)', !/люди 12:30/i.test(await page.locator('body').innerText()), '');
      const cards = async () => page.evaluate(() => [...document.querySelectorAll('.s1230-hh__grid > li[data-uid]')].map((li) => ({
        uid: li.getAttribute('data-uid'), name: (li.querySelector('.s1230-hh__card-name') || {}).textContent || '', price: (li.querySelector('.s1230-hh__card-price') || {}).textContent || ''
      })));
      for (const [g, s, gc, sc] of FLOW) {
        const c1 = `${w}px ${g}/${s}`;
        if (g === 'men' && s === 'casual') { await page.locator('.s1230-hh__section', { hasText: /^men$/i }).first().click(); }
        else if (s !== 'casual' || g === 'women') {
          if (!(g === 'women' && s === 'casual')) await page.locator(`.s1230-hh__state[data-look="${s}"]`).first().click();
        }
        await page.waitForFunction(([gg, ss]) => { const c = document.querySelector('.s1230-hh__catalog'); return c && c.getAttribute('data-gender') === gg && c.getAttribute('data-style') === ss && document.querySelector('.s1230-hh__grid > li[data-uid]'); }, [g, s], { timeout: 15000 });
        await page.waitForTimeout(250);
        const exp = expFor(gc, sc);
        const list = await cards();
        check(c1, `8 последних вещей: состав и порядок «новые → старые» (${exp.length})`, same(list.map((c) => c.uid), exp.map((p) => p.uid)), `page ${list.map((c) => c.uid).join()} | api ${exp.map((p) => p.uid).join()}`);
        const wrong = list.filter((c) => { const e = exp.find((p) => p.uid === c.uid); return !e || norm(c.price) !== fmt(e.price); });
        check(c1, 'цены карточек', wrong.length === 0, wrong.slice(0, 3).map((c) => c.name + ' → ' + c.price).join('; '));
        check(c1, 'нет «N ₽» с 1–2 цифрами', !list.some((c) => /^\D*\d{1,2}\s*₽/.test(norm(c.price))), '');
        const href = await page.locator('.s1230-hh__catalog-all').getAttribute('href');
        check(c1, '«Смотреть все →» ведёт на нужную подборку', href === `/collection?gender=${g}&style=${s}`, href);
        const hd = norm(await page.locator('.s1230-hh__catalog-title').innerText()).toLowerCase();
        check(c1, 'заголовок подборки', hd.includes(g) && hd.includes(s.replace('-', ' ')), hd);
        if ((s === 'casual' && w === WIDTHS[0]) || (g === 'women' && s === 'evening' && w === WIDTHS[0])) await page.screenshot({ path: `${OUT}/${w}-${g}-${s}.png`, fullPage: false });
      }
      const bl = await page.evaluate(() => {
        const b = document.querySelector('.s1230-hh__bloggers');
        return { exists: !!b, shown: !!b && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().height > 0, people: document.querySelectorAll('.s1230-hh__person').length, story: document.querySelectorAll('.s1230-hh__story').length };
      });
      if (BLOGGERS === 'hidden') check(c0, 'блок блогеров скрыт, вставки с историей нет (данных нет)', bl.exists && !bl.shown && bl.people === 0 && bl.story === 0, JSON.stringify(bl));
      else check(c0, 'блок блогеров показан, 2 человека', bl.shown && bl.people === 2, JSON.stringify(bl));
      const ov = await page.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth, b: document.body.scrollWidth - innerWidth }));
      check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
      check(c0, 'нет ошибок JS', jsErrors.length === 0, jsErrors.join(' | '));
      console.log(`ok-run ${c0}: JS-ошибок ${jsErrors.length}`);
    } catch (e) {
      check(c0, 'выполнение сценария', false, e.message.slice(0, 300));
      try { await page.screenshot({ path: `${OUT}/${w}-ERROR.png` }); } catch (_) {}
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`\nИТОГО: ${results.length - failures} из ${results.length} проверок пройдено, провалов ${failures}`);
  process.exit(failures ? 1 : 0);
}
run().catch((e) => { console.error('SUITE CRASH', e); process.exit(2); });
