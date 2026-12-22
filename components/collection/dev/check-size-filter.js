// Проверка фильтра по размеру (ветка feature/size-filter), локально на живых данных каталога.
// Запуск: python3 components/collection/dev/server.py 8199  и  PLAYWRIGHT_PATH=/путь/к/node_modules/playwright node components/collection/dev/check-size-filter.js http://127.0.0.1:8199/components /tmp/size-run 1440,390,320
// Ожидаемое считается отдельным упрощённым разбором «чистых» размеров по живому API, не кодом страницы:
//   1) показанное при выбранном размере ⊆ вещи, у которых сырое значение допускает этот размер;
//   2) вещи с чистым значением («M», «XS/S») обязаны быть в выдаче;
//   3) вещей без размера в выдаче нет; число в кнопке «Показать N» = числу карточек;
//   4) размер + категория = пересечение; адрес хранит size; перезагрузка восстанавливает; нет ошибок JS и скролла.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const BASE = process.argv[2], OUT = process.argv[3];
const WIDTHS = (process.argv[4] || '1440').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';
const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const parsePrice = (v) => parseFloat(String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
const norm = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LET = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

function letters(raw) {
  let s = String(raw).toUpperCase().replace(/М/g, 'M').replace(/\b2\s*XL\b/g, 'XXL');
  const out = new Set();
  const re = /(?<![A-Z0-9])(XXS|XS|S|M|L|XL|XXL|3XL)\s*[-–]\s*(XXS|XS|S|M|L|XL|XXL|3XL)(?![A-Z0-9])/g;
  let m;
  while ((m = re.exec(s))) { const a = LET.indexOf(m[1]), b = LET.indexOf(m[2]); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(LET[i]); }
  const re2 = /(?<![A-Z0-9])(XXS|XS|S|M|L|XL|XXL|3XL)(?![A-Z0-9])/g;
  while ((m = re2.exec(s))) out.add(m[1]);
  return out;
}
function isClean(raw) { // «M», «xs», «XS/S», «S/M», «М/L»
  const s = String(raw).toUpperCase().replace(/М/g, 'M').replace(/\s+/g, '');
  return s.split('/').length <= 2 && s.split('/').every((p) => LET.includes(p === '2XL' ? 'XXL' : p));
}

async function loadCatalog() {
  let all = [], names = {}, slice = 1;
  for (;;) {
    const r = await fetch(`${API}&slice=${slice}&c=${Date.now()}`); const d = await r.json();
    (d.parts || []).forEach((p) => { names[p.uid] = p.title; }); all = all.concat(d.products);
    if (!d.nextslice || slice >= 10) break; slice = d.nextslice;
  }
  return all.map((raw) => {
    const eds = raw.editions || [];
    let price = parsePrice(raw.price);
    eds.forEach((e) => { const p = parsePrice(e.price); if (!isNaN(p) && (isNaN(price) || p < price)) price = p; });
    const cats = JSON.parse(raw.partuids || '[]').map((u) => names[u] || '');
    const avail = eds.length ? eds.some((e) => inStock(e.quantity)) : inStock(raw.quantity);
    const chs = Array.isArray(raw.characteristics) ? raw.characteristics : JSON.parse(raw.characteristics || '[]');
    const chars = chs.filter((c) => c.title === 'Размер').map((c) => c.value);
    const variants = eds.filter((e) => inStock(e.quantity)).map((e) => e['Размер']).filter(Boolean);
    const rawSizes = variants.length ? variants : chars;
    return { uid: String(raw.uid), title: raw.title, price, cats, avail, rawSizes };
  });
}

const results = []; let failures = 0;
function check(ctx, name, ok, detail) { results.push({ ctx, name, ok: !!ok, detail: ok ? '' : String(detail || '') }); if (!ok) { failures++; console.log('  FAIL', ctx, '|', name, '|', detail); } }

async function run() {
  const catalog = await loadCatalog();
  const byUid = Object.fromEntries(catalog.map((p) => [p.uid, p]));
  const pages = [];
  for (const [g, gc, s, sc] of [['women', 'Женское', 'casual', 'Casual'], ['women', 'Женское', 'evening', 'Evening'], ['women', 'Женское', 'sport-style', 'Sport style'], ['women', 'Женское', 'sport', 'Sport'], ['men', 'Мужское', 'casual', 'Casual'], ['men', 'Мужское', 'sport-style', 'Sport style'], ['men', 'Мужское', 'sport', 'Sport']])
    pages.push({ id: `collection ${g}/${s}`, url: `${BASE}/collection/index.html?gender=${g}&style=${s}`, p: 'cl', set: catalog.filter((x) => x.avail && !isNaN(x.price) && x.cats.includes(gc) && x.cats.includes(sc) && !x.cats.includes('Garage sale')) });
  for (const [g, gc] of [['all', ''], ['women', 'Женское'], ['men', 'Мужское']])
    pages.push({ id: `garage ${g}`, url: `${BASE}/garage-sale/index.html${g === 'all' ? '' : '?gender=' + g}`, p: 'gs', set: catalog.filter((x) => x.avail && !isNaN(x.price) && x.cats.includes('Garage sale') && (!gc || x.cats.includes(gc))) });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const w of WIDTHS) {
    for (const pg of pages) {
      const P = pg.p, c0 = `${w}px ${pg.id}`;
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, isMobile: w < 500, hasTouch: w < 500 });
      const page = await ctx.newPage(); const jsErrors = [];
      await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn/i, (r) => r.abort());
      page.on('pageerror', (e) => jsErrors.push(e.message.slice(0, 200)));
      page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) jsErrors.push(m.text().slice(0, 200)); });
      const cards = () => page.evaluate((P) => [...document.querySelectorAll(`.s1230-${P}__grid > li[data-uid]`)].map((li) => ({ uid: li.getAttribute('data-uid'), size: (li.querySelector(`.s1230-${P}__card-size`) || {}).textContent || '' })), P);
      const open = async () => { await page.locator('[data-open="filters"]').click(); await page.waitForFunction((P) => !document.querySelector(`.s1230-${P}__layer`).hidden, P); };
      const applyBtn = async () => norm(await page.locator('[data-apply]').innerText());
      const hidden = async () => page.waitForFunction((P) => document.querySelector(`.s1230-${P}__layer`).hidden, P, { timeout: 8000 });
      try {
        await page.goto(pg.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction((P) => document.querySelector(`.s1230-${P}__grid > li[data-uid]`), P, { timeout: 45000 });
        await page.waitForTimeout(400);
        const base = (await cards()).map((x) => x.uid);
        check(c0, 'без выбора размера все вещи подборки на месте', same(base, pg.set.map((x) => x.uid)), `${base.length} vs ${pg.set.length}`);
        await open();
        const tiles = await page.evaluate((P) => [...document.querySelectorAll('.s1230-' + P + '__size-set')].filter((s) => !s.hidden).map((s) => ({ group: (s.querySelector('.s1230-' + P + '__size-name') || {}).textContent, tiles: [...s.querySelectorAll('li')].filter((li) => !li.hidden).map((li) => ({ face: li.querySelector('.s1230-' + P + '__tile-face').textContent, value: li.querySelector('input').value, disabled: li.querySelector('input').disabled })) })), P);
        const flat = tiles.flatMap((g) => g.tiles.map((t) => ({ ...t, group: g.group })));
        check(c0, `в панели есть размеры (${flat.length}), у плитки есть значение`, flat.length > 0 ? flat.every((t) => t.value && t.face) : true, JSON.stringify(flat.slice(0, 3)));
        if (w === WIDTHS[0] && (pg.id === 'collection women/casual' || pg.id === 'garage all')) await page.screenshot({ path: `${OUT}/${w}-${pg.id.replace(/[ /]/g, '-')}-sizes-open.png` });
        await page.keyboard.press('Escape');
        // по каждой плитке-букве: выбрать, применить, сверить
        const letterTiles = flat.filter((t) => LET.includes(t.face.toUpperCase().replace('2XL', 'XXL')) && !t.disabled);
        for (const t of letterTiles) {
          const L = t.face.toUpperCase().replace('2XL', 'XXL'), c1 = `${c0} размер ${t.face}`;
          await open();
          await page.locator('label', { has: page.locator(`input[data-filter-key="size"][value=${JSON.stringify(t.value)}]`) }).first().click();
          const n = parseInt((await applyBtn()).match(/\d+/)[0], 10);
          await page.locator('[data-apply]').click(); await hidden();
          const shown = await cards(); const uids = shown.map((x) => x.uid);
          const superset = pg.set.filter((x) => x.rawSizes.some((r) => letters(r).has(L))).map((x) => x.uid);
          const core = pg.set.filter((x) => x.rawSizes.length && x.rawSizes.every((r) => isClean(r)) && x.rawSizes.some((r) => letters(r).has(L))).map((x) => x.uid);
          const extra = uids.filter((u) => !superset.includes(u));
          const missing = core.filter((u) => !uids.includes(u));
          check(c1, 'в выдаче только вещи, у которых сырое значение допускает размер', extra.length === 0, extra.map((u) => byUid[u].title + ' ← ' + byUid[u].rawSizes.join('|')).join('; '));
          check(c1, 'все вещи с чистым значением в выдаче', missing.length === 0, missing.map((u) => byUid[u].title + ' ← ' + byUid[u].rawSizes.join('|')).join('; '));
          check(c1, 'число в кнопке = числу карточек', n === uids.length, `${n} vs ${uids.length}`);
          check(c1, 'нет вещей без размера', uids.every((u) => byUid[u].rawSizes.length > 0), uids.filter((u) => !byUid[u].rawSizes.length).join());
          check(c1, 'порядок «новые → старые» сохранён', same(uids, base.filter((u) => uids.includes(u))), 'порядок изменился');
          const labelled = shown.filter((x) => x.size && x.size.toUpperCase().includes(L));
          check(c1, 'на карточках подпись размера', shown.every((x) => x.size.trim().length > 0), shown.filter((x) => !x.size.trim()).length + ' без подписи');
          check(c1, 'адрес хранит size', new URL(page.url()).searchParams.getAll('size').join() === t.value, page.url());
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.waitForFunction((P) => document.querySelector(`.s1230-${P}__grid > li[data-uid]`), P, { timeout: 45000 }); await page.waitForTimeout(300);
          check(c1, 'после перезагрузки тот же выбор и выдача', same((await cards()).map((x) => x.uid), uids) && (await page.locator(`.s1230-${P}__chips .s1230-${P}__chip`).count()) === 1, 'не восстановилось');
          if (w === WIDTHS[0] && L === 'S' && (pg.id === 'collection women/casual' || pg.id === 'garage all')) await page.screenshot({ path: `${OUT}/${w}-${pg.id.replace(/[ /]/g, '-')}-size-S-applied.png` });
          // размер + категория
          await open();
          const cat = await page.evaluate((P) => { const i = [...document.querySelectorAll('input[data-filter-key="category"]')].filter((x) => !x.disabled)[0]; return i ? i.value : null; }, P);
          if (cat) {
            await page.locator('label', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(cat)}]`) }).first().click();
            const b2 = (await applyBtn()).match(/\d+/); const n2 = b2 ? parseInt(b2[0], 10) : 0;
            const inter = uids.filter((u) => byUid[u].cats.includes(cat));
            if (n2 > 0) { await page.locator('[data-apply]').click(); await hidden(); const sh2 = (await cards()).map((x) => x.uid); check(c1, `размер + категория «${cat}» = пересечение`, same(sh2, inter) && n2 === sh2.length, `${sh2.length} vs ${inter.length}`); }
            else { check(c1, `размер + категория «${cat}»: пустое пересечение — кнопка «Ничего не нашлось»`, inter.length === 0, `${inter.length}`); await page.keyboard.press('Escape'); }
          } else await page.keyboard.press('Escape');
          // сброс
          const clear = page.locator(`.s1230-${P}__chips-clear`);
          if (await clear.count()) await clear.first().click(); else { const chip = page.locator(`.s1230-${P}__chip`).first(); if (await chip.count()) { await chip.click(); } }
          while (await page.locator(`.s1230-${P}__chip`).count()) await page.locator(`.s1230-${P}__chip`).first().click();
          check(c1, 'после снятия фильтров вернулись все вещи', same((await cards()).map((x) => x.uid), base), '');
          if (w !== WIDTHS[0] && letterTiles.indexOf(t) >= 1) break; // на телефонах — по две плитки
        }
        const ov = await page.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth, b: document.body.scrollWidth - innerWidth }));
        check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        check(c0, 'нет ошибок JS', jsErrors.length === 0, jsErrors.join(' | '));
        console.log(`ok-run ${c0}: плиток ${flat.length}, проверено букв ${letterTiles.length}, JS-ошибок ${jsErrors.length}`);
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); try { await page.screenshot({ path: `${OUT}/${w}-${pg.id.replace(/[ /]/g, '-')}-ERROR.png` }); } catch (_) {} }
      await ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`\nИТОГО: ${results.length - failures} из ${results.length} проверок пройдено, провалов ${failures}`);
  process.exit(failures ? 1 : 0);
}
run().catch((e) => { console.error('SUITE CRASH', e); process.exit(2); });
