// Проверка «конца выдачи» на главной, /collection и /garage-sale (локально, живой каталог).
// Запуск: python3 components/collection/dev/server.py 8124
//   PLAYWRIGHT_PATH=/путь/к/node_modules/playwright node components/collection/dev/check-end-of-listing.js http://127.0.0.1:8124/components /tmp/end-run 1440,390,320
// Ожидаемое считается отдельно по живому API Tilda, не кодом страницы.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const BASE = process.argv[2], OUT = process.argv[3];
let VH = 900;
const WIDTHS = (process.argv[4] || '1440,390,320').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';
const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const parsePrice = (v) => parseFloat(String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
const norm = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LOOKS = { women: ['casual', 'evening', 'sport-style', 'sport'], men: ['casual', 'sport-style', 'sport'] };
const LABEL = { casual: 'Casual', evening: 'Evening', 'sport-style': 'Sport style', sport: 'Sport' };
const CAT = { casual: 'Casual', evening: 'Evening', 'sport-style': 'Sport style', sport: 'Sport' };
const GCAT = { women: 'Женское', men: 'Мужское' };
const GLABEL = { women: 'Women', men: 'Men' };
const PR = new Intl.PluralRules('ru');
const noun = (n) => ({ one: 'вещь', few: 'вещи', many: 'вещей', other: 'вещи' })[PR.select(n)];
const nounGen = (n) => ({ one: 'вещи', few: 'вещей', many: 'вещей', other: 'вещи' })[PR.select(n)];
const labelNom = (n) => n + ' ' + noun(n);       // «21 вещь»
const labelGen = (n) => n + ' ' + nounGen(n);    // «из 21 вещи»
const centerX = (g) => g.left + g.width / 2;
const itemsLabel = (n) => { const a = n % 10, b = n % 100; return n + ' ' + ((b > 10 && b < 15) ? 'вещей' : a === 1 ? 'вещь' : (a > 1 && a < 5) ? 'вещи' : 'вещей'); };
const itemsOf = (n) => { const a = n % 10, b = n % 100; return n + ' ' + ((b > 10 && b < 15) ? 'вещей' : a === 1 ? 'вещи' : 'вещей'); };

async function loadCatalog() {
  let all = [], names = {}, slice = 1;
  for (;;) {
    const r = await fetch(`${API}&slice=${slice}&c=${Date.now()}`); const d = await r.json();
    (d.parts || []).forEach((p) => { names[p.uid] = p.title; }); all = all.concat(d.products);
    if (!d.nextslice || slice >= 10) break; slice = d.nextslice;
  }
  return all.map((raw) => {
    const eds = raw.editions || []; let price = parsePrice(raw.price);
    eds.forEach((e) => { const p = parsePrice(e.price); if (!isNaN(p) && (isNaN(price) || p < price)) price = p; });
    const cats = JSON.parse(raw.partuids || '[]').map((u) => names[u] || '');
    return { uid: String(raw.uid), price, cats, avail: eds.length ? eds.some((e) => inStock(e.quantity)) : inStock(raw.quantity) };
  });
}
const results = []; let failures = 0;
function check(ctx, name, ok, detail) { results.push({ ctx, name, ok: !!ok, detail: ok ? '' : String(detail || '') }); if (!ok) { failures++; console.log('  FAIL', ctx, '|', name, '|', detail); } }

async function run() {
  const catalog = await loadCatalog();
  const curated = (g, s) => catalog.filter((p) => p.avail && !isNaN(p.price) && p.cats.includes(GCAT[g]) && p.cats.includes(CAT[s]) && !p.cats.includes('Garage sale'));
  const garage = (g) => catalog.filter((p) => p.avail && !isNaN(p.price) && p.cats.includes('Garage sale') && (!g || p.cats.includes(GCAT[g])));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const mk = async (w) => {
    VH = w < 500 ? 844 : 900;
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); const errs = [];
    await page.route(/mc\.yandex|google-analytics|googletagmanager|tildastat|stat\.tildacdn/i, (r) => r.abort());
    page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
    return { ctx, page, errs };
  };
  const geometry = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, width: r.width, height: r.height, visible: !e.hidden && r.height > 0 }; }, sel);
  const overflow = (page) => page.evaluate(() => ({ d: document.documentElement.scrollWidth - innerWidth, b: document.body.scrollWidth - innerWidth }));

  for (const w of WIDTHS) {
    // ================= COLLECTION =================
    for (const [g, styles] of Object.entries(LOOKS)) for (const s of styles) {
      const c0 = `${w}px collection ${g}/${s}`; const exp = curated(g, s);
      const { ctx, page, errs } = await mk(w);
      try {
        await page.goto(`${BASE}/collection/index.html?gender=${g}&style=${s}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => document.querySelector('.s1230-cl__grid > li[data-uid]'), null, { timeout: 45000 }); await page.waitForTimeout(500);
        const cards = await page.locator('.s1230-cl__grid > li[data-uid]').count();
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(700);
        check(c0, 'нет бесконечной прокрутки: число карточек не изменилось после прокрутки', (await page.locator('.s1230-cl__grid > li[data-uid]').count()) === cards && cards === exp.length, `${cards} vs ${exp.length}`);
        const end = await geometry(page, '.s1230-cl__end'); const last = await page.evaluate(() => { const l = [...document.querySelectorAll('.s1230-cl__grid > li[data-uid]')].pop().getBoundingClientRect(); return l.bottom + scrollY; });
        const foot = await geometry(page, '.s1230-footer');
        check(c0, 'блок конца выдачи виден, ниже последней карточки и выше подвала', end && end.visible && end.top >= last && (!foot || foot.top >= end.bottom - 1), JSON.stringify({ end, last, foot: foot && foot.top }));
        check(c0, `счётчик «Показано ${labelNom(exp.length)}»; подписи про фильтры нет`, norm(await page.locator('.s1230-cl__end-count').innerText()) === 'Показано ' + labelNom(exp.length) && (await page.locator('.s1230-cl__end-count-note').count()) === 0 && !/Остальные скрыты/.test(await page.locator('.s1230-cl__end').innerText()), norm(await page.locator('.s1230-cl__end-count').innerText()));
        const btn = await page.locator('.s1230-cl__end-btn'); const bg = await geometry(page, '.s1230-cl__end-btn');
        check(c0, 'кнопка «Смотреть весь каталог» → /catalogy', norm(await btn.innerText()).toLowerCase() === 'смотреть весь каталог' && (await btn.getAttribute('href')) === '/catalogy', await btn.getAttribute('href'));
        check(c0, 'кнопка не меньше 48px по высоте' + (w < 500 ? ', на телефоне во всю ширину' : ''), bg.height >= 47.5 && (w >= 500 || bg.width >= (await page.evaluate(() => document.querySelector('.s1230-cl__end').getBoundingClientRect().width)) - 1), JSON.stringify(bg));
        // навигация WOMEN / MEN + образы раздела: только непустые, активные подчёркнуты, ссылки верные
        const gKeys = Object.keys(LOOKS).filter((gk) => LOOKS[gk].some((x) => curated(gk, x).length > 0));
        const wantGenders = gKeys.map((gk) => { const ks = LOOKS[gk].filter((x) => curated(gk, x).length > 0); const target = ks.includes(s) ? s : ks[0]; return { t: GLABEL[gk], cur: gk === g, h: gk === g ? null : `/collection?gender=${gk}&style=${target}` }; });
        const wantLooks = LOOKS[g].filter((x) => curated(g, x).length > 0).map((x) => ({ t: LABEL[x], cur: x === s, h: x === s ? null : `/collection?gender=${g}&style=${x}` }));
        const nav = await page.evaluate(() => { const rd = (sel) => [...document.querySelectorAll(sel + ' > li > *')].map((e) => ({ t: e.textContent.trim(), cur: e.hasAttribute('aria-current'), h: e.getAttribute('href'), tag: e.tagName.toLowerCase(), line: getComputedStyle(e).textDecorationLine, color: getComputedStyle(e).color })); return { genders: rd('.s1230-cl__end-genders'), looks: rd('.s1230-cl__end-looks-list') }; });
        const simple = (a) => a.map((x) => ({ t: x.t, cur: x.cur, h: x.h }));
        check(c0, `навигация: разделы ${wantGenders.map((x) => x.t).join(' / ')}, активный — ${GLABEL[g]}, ссылки верные`, same(simple(nav.genders), wantGenders), JSON.stringify(nav.genders));
        check(c0, `образы раздела ${GLABEL[g]}: ${wantLooks.map((x) => x.t).join(', ')}; активный — ${LABEL[s]}; пустые не показаны`, same(simple(nav.looks), wantLooks), JSON.stringify(nav.looks));
        check(c0, 'активные раздел и образ подчёркнуты, остальные не подчёркнуты и приглушены', [...nav.genders, ...nav.looks].every((x) => x.cur ? x.line.includes('underline') && x.tag === 'span' : !x.line.includes('underline') && x.tag === 'a' && x.color !== nav.genders.find((y) => y.cur).color), JSON.stringify([...nav.genders, ...nav.looks].map((x) => [x.t, x.cur, x.line, x.color])));
        check(c0, 'в навигации нет Garage sale и пустых подборок', !(await page.locator('.s1230-cl__end-nav').innerText()).match(/garage|men\s+evening/i), '');
        const order = await page.evaluate(() => [...document.querySelector('.s1230-cl__end').querySelectorAll(':scope > p, :scope > a, :scope > button, :scope > nav')].map((e) => e.className.replace('s1230-cl__', '')));
        check(c0, 'порядок: счётчик → каталог → навигация → к фильтрам', same(order, ['end-count', 'end-btn', 'end-nav', 'end-up']), JSON.stringify(order));
        { const bt = await geometry(page, '.s1230-cl__end-btn'), up = await geometry(page, '.s1230-cl__end-up'); check(c0, '«Вернуться к фильтрам» на отдельной строке ниже кнопки каталога', up.top >= bt.bottom, JSON.stringify({ btn: bt.bottom, up: up.top })); }
        const tap = await page.evaluate(() => [...document.querySelectorAll('.s1230-cl__end a, .s1230-cl__end button, .s1230-cl__end [aria-current]')].map((e) => Math.round(e.getBoundingClientRect().height)));
        check(c0, 'все цели нажатия не ниже 44px', tap.every((h) => h >= 44), tap.join());
        { const E = await geometry(page, '.s1230-cl__end'); const cn = await geometry(page, '.s1230-cl__end-count'), gn = await geometry(page, '.s1230-cl__end-genders'), lk = await geometry(page, '.s1230-cl__end-looks-list'), up = await geometry(page, '.s1230-cl__end-up');
          if (w >= 900) check(c0, 'на компьютере кнопка, счётчик, WOMEN/MEN, образы и «Вернуться» по центру блока', [bg, cn, up].every((v) => Math.abs(centerX(v) - centerX(E)) <= 2) && (!gn.visible || Math.abs(centerX(gn) - centerX(E)) <= 2) && (!lk.visible || Math.abs(centerX(lk) - centerX(E)) <= 2), JSON.stringify({ E: centerX(E), btn: centerX(bg), cnt: centerX(cn), up: centerX(up), looks: centerX(lk) }));
          else check(c0, 'на телефоне кнопка во всю ширину блока', Math.abs(bg.width - E.width) <= 1 && Math.abs(bg.left - E.left) <= 1, JSON.stringify({ btn: bg, E })); }
        const ov = await overflow(page); check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        if (g === 'women' && s === 'casual' || (w === WIDTHS[0] && g === 'men' && s === 'sport')) { await page.locator('.s1230-cl__end').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/${w}-collection-${g}-${s}-end.png` }); }
        // с фильтром: «Показано K из N»
        await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('[data-open="filters"]').click(); await page.waitForFunction(() => !document.querySelector('.s1230-cl__layer').hidden);
        const cat = await page.evaluate(() => { const i = document.querySelector('input[data-filter-key="category"]'); return i ? i.value : null; });
        await page.locator('label', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(cat)}]`) }).first().click();
        const k = exp.filter((p) => p.cats.includes(cat)).length;
        await page.locator('[data-apply]').click(); await page.waitForFunction(() => document.querySelector('.s1230-cl__layer').hidden);
        const txtMain = norm(await page.locator('.s1230-cl__end-count').innerText()), txtNote = (await page.locator('.s1230-cl__end-count-note').count()) === 0 && !/Остальные скрыты/.test(await page.locator('.s1230-cl__end').innerText()) ? '' : 'ПОДПИСЬ ЕСТЬ';
        const wantMain = k < exp.length ? `Найдено ${k} из ${labelGen(exp.length)}` : `Показано ${labelNom(k)}`, wantNote = '';
        check(c0, `с фильтром «${cat}»: «${wantMain}», без лишней подписи`, txtMain === wantMain && txtNote === wantNote && (await page.locator('.s1230-cl__grid > li[data-uid]').count()) === k, txtMain + ' | ' + txtNote);
        // «Вернуться к фильтрам»
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
        const y0 = await page.evaluate(() => scrollY);
        await page.locator('[data-to-filters]').click(); await page.waitForTimeout(1500);
        const back = await page.evaluate(() => ({ y: scrollY, headTop: document.querySelector('.s1230-cl__head').getBoundingClientRect().top, focus: document.activeElement && document.activeElement.getAttribute('data-open'), bar: document.querySelector('.s1230-cl__bar').getBoundingClientRect().top }));
        check(c0, '«Вернуться к фильтрам»: страница поднялась, заголовок и строка фильтров на экране, фокус на «Фильтры»', back.y < y0 && Math.abs(back.headTop) <= 4 && back.bar > 0 && back.bar < VH && back.focus === 'filters', JSON.stringify({ y0, ...back }));
        check(c0, 'нет ошибок JS', errs.length === 0, errs.join(' | '));
        console.log(`ok-run ${c0}`);
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); try { await page.screenshot({ path: `${OUT}/${w}-collection-${g}-${s}-ERROR.png` }); } catch (_) {} }
      await ctx.close();
    }
    {
      const c0 = `${w}px collection недопустимый адрес`; const { ctx, page, errs } = await mk(w);
      await page.goto(`${BASE}/collection/index.html?gender=men&style=evening`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
      check(c0, 'в состоянии «Подборка не найдена» блока конца выдачи нет', !(await geometry(page, '.s1230-cl__end')).visible, ''); check(c0, 'нет ошибок JS', errs.length === 0, errs.join()); await ctx.close();
    }

    // ================= COLLECTION: переключение WOMEN / MEN и образов кликами =================
    {
      const c0 = `${w}px collection навигация кликами`; const { ctx, page, errs } = await mk(w);
      try {
        const ready = async () => { await page.waitForFunction(() => document.querySelector('.s1230-cl__grid > li[data-uid]'), null, { timeout: 45000 }); await page.waitForTimeout(400); };
        const state = async () => page.evaluate(() => ({ u: location.search, title: document.querySelector('.s1230-cl__title').innerText.replace(/\s+/g, ' ').trim().toLowerCase(), g: [...document.querySelectorAll('.s1230-cl__end-genders [aria-current]')].map((e) => e.textContent.trim()), l: [...document.querySelectorAll('.s1230-cl__end-looks-list [aria-current]')].map((e) => e.textContent.trim()) }));
        const flow = [['women', 'casual', 'MEN', 'men', 'casual'], ['men', 'sport', 'WOMEN', 'women', 'sport'], ['men', 'casual', 'WOMEN', 'women', 'casual'], ['women', 'evening', 'MEN', 'men', 'casual']];
        for (const [g, s, click, tg, ts] of flow) {
          await page.goto(`${BASE}/collection/index.html?gender=${g}&style=${s}`, { waitUntil: 'domcontentloaded' }); await ready();
          await page.locator('.s1230-cl__end-gender', { hasText: new RegExp('^' + click + '$', 'i') }).click(); await ready();
          const st = await state(); const exp = curated(tg, ts);
          const n = await page.locator('.s1230-cl__grid > li[data-uid]').count();
          check(c0, `${g}/${s} → клик ${click}: открылась подборка ${tg}/${ts}${g === 'women' && s === 'evening' ? ' (у Men нет Evening → первый образ)' : ' (образ сохранён)'}`, st.u === `?gender=${tg}&style=${ts}` && st.g.join() === GLABEL[tg] && st.l.join() === LABEL[ts] && n === exp.length && st.title.includes(tg) , JSON.stringify(st) + ' cards ' + n + '/' + exp.length);
        }
        // клик по образу
        await page.goto(`${BASE}/collection/index.html?gender=women&style=casual`, { waitUntil: 'domcontentloaded' }); await ready();
        await page.locator('.s1230-cl__end-look', { hasText: /^sport style$/i }).click(); await ready();
        const st2 = await state(); check(c0, 'women/casual → клик SPORT STYLE: открылась women/sport-style, активны WOMEN и SPORT STYLE', st2.u === '?gender=women&style=sport-style' && st2.g.join() === 'Women' && st2.l.join() === 'Sport style' && (await page.locator('.s1230-cl__grid > li[data-uid]').count()) === curated('women', 'sport-style').length, JSON.stringify(st2));
        check(c0, 'нет ошибок JS', errs.length === 0, errs.join(' | '));
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); }
      await ctx.close();
    }
    // ================= GARAGE SALE =================
    for (const g of ['all', 'women', 'men']) {
      const c0 = `${w}px garage ${g}`; const exp = garage(g === 'all' ? '' : g);
      const { ctx, page, errs } = await mk(w);
      try {
        await page.goto(`${BASE}/garage-sale/index.html${g === 'all' ? '' : '?gender=' + g}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => document.querySelector('.s1230-gs__grid > li[data-uid]'), null, { timeout: 45000 }); await page.waitForTimeout(500);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(600);
        const end = await geometry(page, '.s1230-gs__end'); const last = await page.evaluate(() => { const l = [...document.querySelectorAll('.s1230-gs__grid > li[data-uid]')].pop().getBoundingClientRect(); return l.bottom + scrollY; }); const foot = await geometry(page, '.s1230-footer');
        check(c0, 'блок конца выдачи виден, ниже последней карточки и выше подвала', end && end.visible && end.top >= last && (!foot || foot.top >= end.bottom - 1), JSON.stringify({ end, last }));
        const parts = await page.evaluate(() => [...document.querySelector('.s1230-gs__end').querySelectorAll(':scope > p, :scope > a, :scope > button, :scope > nav')].map((e) => e.tagName.toLowerCase() + '.' + e.className.replace('s1230-gs__', '')));
        check(c0, 'счётчик, «Смотреть весь каталог», «Вернуться к фильтрам»; образов нет', same(parts, ['p.end-count', 'a.end-btn', 'button.end-up']), JSON.stringify(parts));
        check(c0, `счётчик «Показано ${labelNom(exp.length)}» (по выбранному разделу), подписи про фильтры нет`, norm(await page.locator('.s1230-gs__end-count').innerText()) === 'Показано ' + labelNom(exp.length) && (await page.locator('.s1230-gs__end-count-note').count()) === 0, norm(await page.locator('.s1230-gs__end-count').innerText()));
        const btn = page.locator('.s1230-gs__end-btn'); const bg = await geometry(page, '.s1230-gs__end-btn');
        check(c0, 'кнопка → /catalogy, не ниже 48px' + (w < 500 ? ', во всю ширину' : ''), norm(await btn.innerText()).toLowerCase() === 'смотреть весь каталог' && (await btn.getAttribute('href')) === '/catalogy' && bg.height >= 47.5, JSON.stringify(bg));
        { const bt = await geometry(page, '.s1230-gs__end-btn'), up = await geometry(page, '.s1230-gs__end-up'), cn = await geometry(page, '.s1230-gs__end-count'), E = await geometry(page, '.s1230-gs__end'); check(c0, '«Вернуться к фильтрам» на отдельной строке ниже кнопки каталога', up.top >= bt.bottom, JSON.stringify({ btn: bt.bottom, up: up.top }));
          if (w >= 900) check(c0, 'на компьютере счётчик, кнопка и «Вернуться» по центру блока', [bt, up, cn].every((v) => Math.abs(centerX(v) - centerX(E)) <= 2), JSON.stringify({ E: centerX(E), b: centerX(bt), u: centerX(up), c: centerX(cn) }));
          else check(c0, 'на телефоне кнопка во всю ширину блока', Math.abs(bt.width - E.width) <= 1, JSON.stringify({ bt, E })); }
        { await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('[data-open="filters"]').click(); await page.waitForFunction(() => !document.querySelector('.s1230-gs__layer').hidden);
          const cat = await page.evaluate(() => { const i = document.querySelector('input[data-filter-key="category"]'); return i ? i.value : null; });
          if (cat) { await page.locator('label', { has: page.locator(`input[data-filter-key="category"][value=${JSON.stringify(cat)}]`) }).first().click(); const k = exp.filter((p) => p.cats.includes(cat)).length;
            await page.locator('[data-apply]').click(); await page.waitForFunction(() => document.querySelector('.s1230-gs__layer').hidden);
            const m = norm(await page.locator('.s1230-gs__end-count').innerText()), nt = (await page.locator('.s1230-gs__end-count-note').count()) === 0 && !/Остальные скрыты/.test(await page.locator('.s1230-gs__end').innerText()) ? '' : 'ПОДПИСЬ ЕСТЬ';
            const wm = k < exp.length ? `Найдено ${k} из ${labelGen(exp.length)}` : `Показано ${labelNom(k)}`, wn = '';
            check(c0, `с фильтром «${cat}»: «${wm}», без лишней подписи`, m === wm && nt === wn && (await page.locator('.s1230-gs__grid > li[data-uid]').count()) === k, m + ' | ' + nt);
            while (await page.locator('.s1230-gs__chip').count()) await page.locator('.s1230-gs__chip').first().click(); } }
        const ov = await overflow(page); check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        if (g === 'all' || (w === WIDTHS[0] && g === 'men')) { await page.locator('.s1230-gs__end').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/${w}-garage-${g}-end.png` }); }
        // смена раздела: блок остаётся на месте и не прыгает
        await page.locator('.s1230-gs__tab[data-gender="men"]').click().catch(() => {}); await page.waitForTimeout(400);
        const n = await page.locator('.s1230-gs__grid > li[data-uid]').count();
        check(c0, 'после смены раздела блок виден и после последней карточки', n > 0 && (await geometry(page, '.s1230-gs__end')).visible, '');
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
        await page.locator('[data-to-filters]').click(); await page.waitForTimeout(1500);
        const back = await page.evaluate(() => ({ headTop: document.querySelector('.s1230-gs__head').getBoundingClientRect().top, focus: document.activeElement && document.activeElement.getAttribute('data-open'), bar: document.querySelector('.s1230-gs__bar').getBoundingClientRect().top }));
        check(c0, '«Вернуться к фильтрам»: заголовок и строка фильтров на экране, фокус на «Фильтры»', Math.abs(back.headTop) <= 4 && back.bar > 0 && back.bar < VH && back.focus === 'filters', JSON.stringify(back));
        check(c0, 'нет ошибок JS', errs.length === 0, errs.join(' | '));
        console.log(`ok-run ${c0}`);
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); try { await page.screenshot({ path: `${OUT}/${w}-garage-${g}-ERROR.png` }); } catch (_) {} }
      await ctx.close();
    }
    // ================= ГЛАВНАЯ =================
    {
      const c0 = `${w}px главная`; const { ctx, page, errs } = await mk(w);
      try {
        await page.goto(`${BASE}/home-hero/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => document.querySelector('.s1230-hh__grid > li[data-uid]'), null, { timeout: 45000 }); await page.waitForTimeout(600);
        const FLOW = [['women', 'casual'], ['women', 'evening'], ['women', 'sport-style'], ['women', 'sport'], ['men', 'casual'], ['men', 'sport-style'], ['men', 'sport']];
        for (const [g, s] of FLOW) {
          const c1 = `${w}px главная ${g}/${s}`;
          if (g === 'men' && s === 'casual') await page.locator('.s1230-hh__section', { hasText: /^men$/i }).first().click();
          else if (!(g === 'women' && s === 'casual')) await page.locator(`.s1230-hh__state[data-look="${s}"]`).first().click();
          await page.waitForFunction(([gg, ss]) => { const c = document.querySelector('.s1230-hh__catalog'); return c && c.getAttribute('data-gender') === gg && c.getAttribute('data-style') === ss && document.querySelector('.s1230-hh__grid > li[data-uid]'); }, [g, s], { timeout: 15000 }); await page.waitForTimeout(300);
          const n = await page.locator('.s1230-hh__grid > li[data-uid]').count();
          const more = page.locator('.s1230-hh__more-btn'); const href = await more.getAttribute('href'); const top = await page.locator('.s1230-hh__catalog-all').getAttribute('href');
          const mg = await geometry(page, '.s1230-hh__more'); const lastC = await page.evaluate(() => { const l = [...document.querySelectorAll('.s1230-hh__grid > li[data-uid]')].pop().getBoundingClientRect(); return l.bottom + scrollY; });
          const bgm = await geometry(page, '.s1230-hh__more-btn');
          check(c1, `после ${Math.min(8, curated(g, s).length)} вещей — кнопка «Смотреть все вещи», ниже последней карточки`, n === Math.min(8, curated(g, s).length) && mg.visible && mg.top >= lastC && norm(await more.innerText()).toLowerCase() === 'смотреть все вещи', JSON.stringify({ n, mg, lastC }));
          check(c1, 'кнопка ведёт в выбранную подборку (та же ссылка, что «Смотреть все →»)', href === `/collection?gender=${g}&style=${s}` && href === top, `${href} | ${top}`);
          { const wrap = await page.evaluate(() => { const r = document.querySelector('.s1230-hh__grid').getBoundingClientRect(); return { left: r.left, width: r.width }; });
            check(c1, 'кнопка не ниже 48px; ' + (w < 500 ? 'на телефоне во всю ширину сетки' : 'на компьютере по центру сетки'), bgm.height >= 47.5 && (w < 500 ? Math.abs(bgm.width - wrap.width) <= 1 : Math.abs(centerX(bgm) - centerX(wrap)) <= 2), JSON.stringify({ bgm, wrap })); }
          if (w === WIDTHS[0] ? (s === 'casual' && g === 'women') : (s === 'casual' && g === 'women')) { await page.locator('.s1230-hh__more').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/${w}-home-${g}-${s}-end.png` }); }
        }
        const ov = await overflow(page); check(c0, 'нет горизонтального скролла', ov.d <= 0 && ov.b <= 0, JSON.stringify(ov));
        check(c0, 'нет ошибок JS', errs.length === 0, errs.join(' | '));
        console.log(`ok-run ${c0}`);
      } catch (e) { check(c0, 'выполнение сценария', false, e.message.slice(0, 300)); try { await page.screenshot({ path: `${OUT}/${w}-home-ERROR.png` }); } catch (_) {} }
      await ctx.close();
    }
  }
  await browser.close();
  // ---------- Склонение «вещь»: функции из самих файлов против Intl.PluralRules('ru') для 0…1000 ----------
  {
    const root = process.env.REPO_ROOT || process.cwd();
    for (const f of ['components/collection/staging/collection.html', 'components/garage-sale/staging/2-garage-sale.html']) {
      const src = fs.readFileSync(`${root}/${f}`, 'utf8');
      const fn = (name) => { const m = src.match(new RegExp('function ' + name + '\\(n\\) \\{[\\s\\S]*?\\n    \\}')); return m ? new Function(m[0] + '; return ' + name + ';')() : null; };
      const label = fn('itemsLabel'), of = fn('itemsOf');
      const bad = [];
      for (let n = 0; n <= 1000; n++) { if (label && label(n) !== labelNom(n)) bad.push('label ' + label(n) + ' ≠ ' + labelNom(n)); if (of && of(n) !== labelGen(n)) bad.push('of ' + of(n) + ' ≠ ' + labelGen(n)); }
      check(f.split('/')[1], 'склонение «вещь» для 0…1000: «N вещь/вещи/вещей» и «из N вещи/вещей»', !!label && !!of && bad.length === 0, (label ? '' : 'itemsLabel не найден; ') + (of ? '' : 'itemsOf не найден; ') + bad.slice(0, 4).join('; '));
    }
    console.log('склонения:', [0, 1, 2, 4, 5, 11, 12, 14, 20, 21, 22, 25, 78, 101, 111, 121].map(labelNom).join(', '), '| из:', [1, 2, 21, 22, 78].map(labelGen).join(', '));
  }
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1));
  console.log(`\nИТОГО: ${results.length - failures} из ${results.length} проверок пройдено, провалов ${failures}`);
  process.exit(failures ? 1 : 0);
}
run().catch((e) => { console.error('SUITE CRASH', e); process.exit(2); });
