// Проверка страниц и корзины после включения редиректа. Заказ не отправляется: форму пустой не отправляем, любые POST кроме служебных блокируются.
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const SAFE_POST = /stat\.tildaapi|store\.tildaapi\.com\/api\/discounts|delivery\.tildacdn|geoserv\.tildacdn/;
const entries = [
  ['главная', 'http://12-30.ru/', '.s1230-hh__catalog', null],
  ['каталог', 'http://12-30.ru/catalogy', '.js-product', null],
  ['collection + query', 'http://12-30.ru/collection?gender=women&style=casual&category=%D0%9E%D0%B1%D1%83%D0%B2%D1%8C&sort=price-asc', '.s1230-cl__grid li[data-uid]', (u) => u.search.includes('sort=price-asc') && u.search.includes('category=%D0%9E%D0%B1%D1%83%D0%B2%D1%8C')],
  ['garage-sale + query', 'http://12-30.ru/garage-sale?gender=men', '.s1230-gs__grid li[data-uid]', (u) => u.search.includes('gender=men')],
  ['карточка', 'http://12-30.ru/catalogy/tproduct/797040197-682325177403-velotufli-adidas-five-ten-hellcat-pro', '.t-store__prod-popup__btn', null],
  ['карточка (future_mainpage)', 'http://12-30.ru/future_mainpage/tproduct/796529895-152963402533-bomber-iz-shersti-uteplennii12storeez', '.t-store__prod-popup__btn', null],
  ['форма продажи', 'http://12-30.ru/applicationform', 'form', null]
];
(async () => { const b = await chromium.launch({ channel: 'chrome', headless: true }); let bad = 0;
  for (const [mobile, w, h] of [[false, 1440, 900], [true, 390, 844]]) {
    for (const [name, url, sel, qcheck] of entries) {
      const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile }); const p = await c.newPage(); const errs = [], mixed = []; const chain = [];
      await p.route('**/*', (r) => { const q = r.request(), u = q.url(); if (/mc\.yandex|google-analytics|stat\.tildaapi|tildastat/i.test(u)) return r.abort(); if (q.method() === 'POST' && !SAFE_POST.test(u)) return r.abort(); return r.continue(); });
      p.on('pageerror', (e) => errs.push(e.message.slice(0, 100))); p.on('console', (m) => { if (/mixed content/i.test(m.text())) mixed.push(1); });
      p.on('response', (r) => { if ([301, 302, 307, 308].includes(r.status()) && r.request().isNavigationRequest()) chain.push(r.status()); });
      const resp = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => null); await p.waitForTimeout(2500);
      const u = new URL(p.url()); let found = false; try { await p.waitForSelector(sel, { timeout: 30000 }); found = true; } catch (e) {}
      const pathOk = u.pathname === new URL(url).pathname; const qOk = u.search === new URL(url).search || (qcheck ? qcheck(u) : false);
      const ok = found && u.protocol === 'https:' && pathOk && qOk && errs.length === 0 && mixed.length === 0; if (!ok) bad++;
      console.log((ok ? 'OK ' : 'BAD') + ' ' + (mobile ? 'mobile ' : 'desktop') + ' ' + name.padEnd(26) + ' → ' + u.protocol + '//' + u.host + u.pathname.slice(0, 40) + (u.search ? '?…' + u.search.length + ' симв.' : '') + ' | редиректов в цепочке: ' + chain.length + ' | элемент: ' + found + ' | JS-ошибок: ' + errs.length + ' | mixed: ' + mixed.length);
      await c.close(); } }
  // корзина: каталог → карточка → «Купить» → корзина → клик по пустой форме (клиентская проверка, без отправки)
  for (const [mobile, w, h] of [[false, 1440, 900], [true, 390, 844]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile }); const p = await c.newPage(); const posts = [];
    await p.route('**/*', (r) => { const q = r.request(), u = q.url(); if (/mc\.yandex|google-analytics|stat\.tildaapi|tildastat/i.test(u)) return r.abort(); if (q.method() === 'POST' && !SAFE_POST.test(u)) { posts.push(u.slice(0, 70)); return r.abort(); } return r.continue(); });
    await p.goto('http://12-30.ru/catalogy', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.js-product'); await p.waitForTimeout(1500);
    await p.locator('.js-product a').first().click(); await p.waitForSelector('.t-store__prod-popup__btn'); await p.locator('.t-store__prod-popup__btn').first().click(); await p.waitForTimeout(2000);
    const inCart = await p.evaluate(() => document.querySelectorAll('.t706__product').length);
    await p.locator('.t706__cartwin .t-submit').first().click(); await p.waitForTimeout(1200);
    const errs = await p.evaluate(() => [...document.querySelectorAll('.t706__cartwin .t-input-error')].filter((e) => e.textContent.trim()).length);
    const deliv = await p.evaluate(() => /Доставка/.test((document.querySelector('.t706__cartwin') || {}).textContent || '') && /300/.test((document.querySelector('.t706__cartwin') || {}).textContent || ''));
    const ok = p.url().startsWith('https://') && inCart === 1 && errs >= 5 && deliv && posts.length === 0; if (!ok) bad++;
    console.log((ok ? 'OK ' : 'BAD') + ' ' + (mobile ? 'mobile ' : 'desktop') + ' корзина: url ' + p.url().slice(0, 30) + ' | товаров в корзине ' + inCart + ' | ошибок валидации пустой формы ' + errs + ' | доставка 300 р. в итогах ' + deliv + ' | заблокировано POST (заказ) ' + posts.length);
    await c.close(); }
  await b.close(); console.log('ПРОБЛЕМ: ' + bad); })();
