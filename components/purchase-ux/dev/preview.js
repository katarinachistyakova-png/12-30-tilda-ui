// Локальная проверка прототипа purchase-ux на ЖИВЫХ страницах 12-30.ru. Ничего не публикует.
// Прототип подмешивается только в браузер Playwright (как будто он вставлен в HEAD сайта).
// Заказы не отправляются: форма заполняется вымышленными данными без телефона и адреса, любые POST,
// кроме служебных (статистика Tilda, расчёт скидок и доставки, определение города), блокируются.
// Запросы аналитики блокируются и считаются: так проверяется, что без согласия она не подключается.
// Запуск: PLAYWRIGHT_PATH=… node preview.js <папка_результатов> [ширины через запятую, по умолчанию 390,320]
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const fs = require('fs'), path = require('path');
const OUT = process.argv[2]; const WIDTHS = (process.argv[3] || '390,320').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const SRC = fs.readFileSync(path.join(__dirname, '..', 'purchase-ux.html'), 'utf8');
const CSS = (SRC.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
const JS = (SRC.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
const SAFE_POST = /stat\.tildaapi|store\.tildaapi\.com\/api\/discounts|delivery\.tildacdn|geoserv\.tildacdn/;
const ANALYTICS = /mc\.yandex|google-analytics|googletagmanager/i;
const BASE = 'https://12-30.ru/catalogy/tproduct/797040197-';
const CARDS = {
  'in-stock': BASE + '682325177403-velotufli-adidas-five-ten-hellcat-pro',
  'sold-out': BASE + '606618881533-velotufli-specialized-torch-30',
  'variant': BASE + '564040065292-kostyum-iz-ekokozhi-atelier-tatitk'
};
const results = []; const check = (c, name, ok, detail) => { results.push({ c, name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + c + ' | ' + name + (ok ? '' : ' | ' + detail)); };
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function session(b, w, mode) {
  const mobile = w < 900; const ctx = await b.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage(); const S = { ctx, page, posts: [], errs: [], analytics: [] };
  await page.route('**/*', (r) => { const q = r.request(), u = q.url();
    if (ANALYTICS.test(u)) { S.analytics.push(u.slice(0, 50)); return r.abort(); }
    if (/stat\.tildaapi|tildastat/i.test(u)) return r.abort();
    if (q.method() === 'POST' && !SAFE_POST.test(u)) { S.posts.push(u.slice(0, 70)); return r.abort(); }
    return r.continue(); });
  page.on('pageerror', (e) => S.errs.push(e.message.slice(0, 120)));
  const goto0 = page.goto.bind(page);
  page.goto = async (url, opts) => { let last; for (let i = 0; i < 3; i++) { try { return await goto0(url, opts); } catch (e) { last = e; if (!/ERR_NETWORK|ERR_CONNECTION|ERR_TIMED_OUT|ERR_INTERNET/.test(e.message)) throw e; await page.waitForTimeout(1500); } } throw last; };
  if (mode === 'after') {
    await page.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.setAttribute('data-s1230-pux-preview', ''); s.textContent = css; document.head.appendChild(s); }); }, CSS);
    // как настоящий код в HEAD: выполняется, когда уже есть <html>; сначала ждём DOMContentLoaded
    await page.addInitScript((js) => { const run = () => (0, eval)(js); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); }, JS);
  }
  return S;
}

const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (cs.display === 'none') return null; return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; }, sel);

// баннер на экране: Tilda показывает его классом t972__banner_show; у скрытого блока коробка может остаться
const bannerVisible = (page) => page.evaluate(() => { const e = document.querySelector('.t972__banner'); if (!e || !e.classList.contains('t972__banner_show')) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0; });

// какой кладём контейнер прокрутки: окно карточки или сама страница товара
const scrollTo = (page, where) => page.evaluate((where) => { const pop = document.querySelector('.t-popup_show'); const y = where === 'end' ? 1e6 : where; if (pop) pop.scrollTop = y; else window.scrollTo(0, y); }, where);

async function inspectCard(page) {
  return page.evaluate(() => {
    const wrap = document.querySelector('.t-store__prod-popup__btn-wrapper'); if (!wrap) return null;
    const info = document.querySelector('.t-store__prod-popup__info'); const buy = wrap.querySelector('.t-store__prod-popup__btn'); const ask = wrap.querySelector('.s1230-pq-btn'); const bar = wrap.getBoundingClientRect();
    const pr = document.querySelector('.js-store-prod-price'); const priceCard = pr ? norm(pr.textContent) : '';
    function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
    let content = 0; (info ? info.querySelectorAll('*') : []).forEach((e) => { if (wrap.contains(e)) return; const r = e.getBoundingClientRect(); if (r.height > 0 && r.width > 0 && (e.children.length === 0)) content = Math.max(content, r.bottom); });
    const pt = wrap.querySelector('.s1230-pux-price');
    return { wrapPos: getComputedStyle(wrap).position, barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom), barHeight: Math.round(bar.height), padBottom: getComputedStyle(wrap).paddingBottom, innerH: innerHeight,
      priceCard, priceBar: pt ? norm(pt.textContent) : null, priceBarVisible: !!pt && pt.offsetParent !== null,
      buyText: buy ? norm(buy.textContent.replace(/#rec[^{]*\{[^}]*\}/g, '')) : null, buyDisabled: !!buy && buy.classList.contains('t-store__prod-popup__btn_disabled'), buyW: buy ? Math.round(buy.getBoundingClientRect().width) : 0,
      askText: ask ? norm(ask.textContent) : null, askW: ask ? Math.round(ask.getBoundingClientRect().width) : 0, askColor: ask ? getComputedStyle(ask).color : null, askBorder: ask ? getComputedStyle(ask).borderTopColor : null, buyBg: buy ? getComputedStyle(buy).backgroundColor : null,
      contentBottom: Math.round(content), bodyHasProductPage: !!document.querySelector('[data-product-page]'), popup: !!document.querySelector('.t-popup_show') };
  });
}

async function openCard(page, kind) {
  if (kind === 'popup') { await page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForSelector('.js-product'); await page.waitForTimeout(2200); await page.locator('.js-product a').first().click(); }
  else await page.goto(CARDS[kind], { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.t-store__prod-popup__btn'); await page.waitForTimeout(1500);
  // Tilda дописывает состояние кнопки («Нет в наличии») скриптом уже после появления карточки
  if (kind === 'sold-out') await page.waitForFunction(() => /Нет в наличии/.test((document.querySelector('.js-store-prod-popup-buy-btn-txt') || {}).textContent || ''), null, { timeout: 15000 });
  else await page.waitForFunction(() => { const b = document.querySelector('.t-store__prod-popup__btn'); return b && !b.classList.contains('t-store__prod-popup__btn_disabled'); }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1000);
}

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const M = {};
  // ===== A. Плашка покупки: четыре карточки × ширины × до/после =====
  for (const w of WIDTHS) for (const mode of ['before', 'after']) for (const kind of ['popup', 'in-stock', 'sold-out', 'variant']) {
    if (mode === 'before' && kind !== 'popup' && kind !== 'sold-out') continue;
    const c = `${w}px ${mode} карточка ${kind}`; const S = await session(b, w, mode); const R = M[c] = {};
    await openCard(S.page, kind);
    R.start = await inspectCard(S.page); await S.page.screenshot({ path: `${OUT}/${w}-${mode}-card-${kind}-1-start.png` });
    await scrollTo(S.page, 600); await S.page.waitForTimeout(500); R.mid = await inspectCard(S.page);
    await scrollTo(S.page, 'end'); await S.page.waitForTimeout(700); R.end = await inspectCard(S.page); await S.page.screenshot({ path: `${OUT}/${w}-${mode}-card-${kind}-2-end.png` });
    if (mode === 'after') {
      // безопасная область iPhone: в Chrome env() не задать, поэтому подставляем 34px через переменную компонента
      await S.page.waitForTimeout(500); R.base = await inspectCard(S.page);
      await S.page.evaluate(() => document.documentElement.style.setProperty('--s1230-pux-safe', '34px')); await S.page.waitForTimeout(700); R.safe = await inspectCard(S.page);
      await S.page.screenshot({ path: `${OUT}/${w}-${mode}-card-${kind}-3-safe-area.png` });
      await S.page.evaluate(() => document.documentElement.style.removeProperty('--s1230-pux-safe'));
      if (kind === 'variant') { // цена в карточке меняется — плашка следует за ней
        await scrollTo(S.page, 0);
        await S.page.evaluate(() => { document.querySelector('.js-product-price').textContent = '7 100'; }); await S.page.waitForTimeout(700); R.afterPriceChange = await inspectCard(S.page);
        await S.page.selectOption('.js-product-edition-option-variants', 'M').catch(() => {}); await S.page.waitForTimeout(700); R.afterSelect = await inspectCard(S.page);
      }
    }
    R.errs = S.errs.length; R.posts = S.posts.length; R.errText = S.errs.join(' | '); await S.ctx.close();
  }
  for (const w of WIDTHS) {
    for (const kind of ['popup', 'in-stock', 'sold-out', 'variant']) {
      const A = M[`${w}px after карточка ${kind}`]; const B = M[`${w}px before карточка ${kind}`]; const c = `${w}px карточка ${kind}`;
      const st = A.start, mid = A.mid, end = A.end, sf = A.safe;
      check(c, 'плашка закреплена у нижнего края экрана (старт / середина / конец)', [st, mid, end].every((x) => x && x.wrapPos === 'fixed' && Math.abs(x.barBottom - x.innerH) <= 1), `${st && st.barBottom}/${mid && mid.barBottom}/${end && end.barBottom} при экране ${st && st.innerH}`);
      check(c, 'цена в плашке совпадает с ценой карточки', st.priceBar && st.priceBar.replace(/\s/g, '') === st.priceCard.replace(/\s/g, ''), `плашка «${st.priceBar}», карточка «${st.priceCard}»`);
      check(c, 'плашка не перекрывает контент (последний текст выше плашки)', end.contentBottom <= end.barTop + 1, `низ контента ${end.contentBottom}, верх плашки ${end.barTop}`);
      check(c, 'безопасная область: при env=34px плашка выше на 34px, кнопки не заходят под «домашнюю полосу»', sf && sf.barHeight - A.base.barHeight >= 33 && sf.barBottom === sf.innerH && sf.padBottom === '46px', `высота ${A.base.barHeight}→${sf && sf.barHeight}, padding-bottom ${sf && sf.padBottom}`);
      check(c, 'JS-ошибок нет, заказов не отправлено', A.errs === 0 && A.posts === 0, `${A.errs} ${A.errText}`);
      if (kind === 'sold-out') {
        check(c, 'состояние «Нет в наличии»: штатная неактивная кнопка остаётся в плашке, «Купить» не показывается', st.buyDisabled && /Нет в наличии/.test(st.buyText) && !/^Купить/.test(st.buyText), `${st.buyText} / disabled=${st.buyDisabled}`);
      } else {
        check(c, 'в наличии: «Купить» активна', !st.buyDisabled && /^Купить/.test(st.buyText), `${st.buyText}`);
      }
      check(c, '«Задать вопрос» — второстепенная: уже «Купить», контурная и светлее', st.askW < st.buyW && st.askBorder !== st.buyBg && /rgba\(0, 0, 0, 0\.7/.test(st.askColor), `ширина ${st.askW}/${st.buyW}, цвет ${st.askColor}`);
      if (kind === 'variant') {
        check(c, 'цена в плашке обновляется вместе с карточкой (7 100 после смены) и после выбора варианта', /7\s?100/.test(A.afterPriceChange.priceBar || '') && !!A.afterSelect.priceBar, `${A.afterPriceChange.priceBar} / ${A.afterSelect.priceBar}`);
      }
      if (B) check(c, 'до правки плашки не было (кнопки внутри карточки)', B.start.wrapPos !== 'fixed' && !B.start.priceBar, `${B.start.wrapPos}`);
    }
  }

  // ===== B. Cookie-баннер и согласие =====
  for (const mode of ['before', 'after']) {
    const w = 390; const c = `${w}px ${mode} cookie`;
    // 1. без согласия аналитика не грузится; «Хорошо» — грузится
    let S = await session(b, w, mode); await S.page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded' }); await S.page.waitForSelector('.js-product'); await S.page.waitForTimeout(3500);
    const startAttempts = S.analytics.length; const bh = await rect(S.page, '.t972__widget'); M[c] = { bannerHeight: bh && bh.height };
    await S.page.screenshot({ path: `${OUT}/${w}-${mode}-cookie-1-catalog.png` });
    await S.page.locator('.t972__accept-btn').click({ force: true }); await S.page.waitForTimeout(4500); const acceptAttempts = S.analytics.length; await S.ctx.close();
    check(c, 'без согласия аналитика (Метрика, GA) не запрашивается', startAttempts === 0, startAttempts);
    check(c, 'после «Хорошо» аналитика подключается', acceptAttempts > 0, acceptAttempts);
    // 2. «Я против»: аналитики нет; баннер можно открыть снова через круглую кнопку
    S = await session(b, w, mode); await S.page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded' }); await S.page.waitForSelector('.js-product'); await S.page.waitForTimeout(2500);
    await S.page.locator('.t972__reject-btn').click({ force: true }); await S.page.waitForTimeout(3500);
    const rejectAttempts = S.analytics.length; const cookieFlag = await S.page.evaluate(() => /t_cookiesRejectAll=true/.test(document.cookie));
    check(c, '«Я против»: аналитики нет, отказ запомнен', rejectAttempts === 0 && cookieFlag, `запросов ${rejectAttempts}, флаг ${cookieFlag}`);
    await S.ctx.close();
    if (mode === 'after') {
      // 3. корзина: баннер не мешает оформлению; управление согласием остаётся доступным
      S = await session(b, w, mode); await S.page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded' }); await S.page.waitForSelector('.js-product'); await S.page.waitForTimeout(2500);
      await S.page.locator('.js-product a').first().click(); await S.page.waitForSelector('.t-store__prod-popup__btn'); await S.page.waitForTimeout(1500);
      await S.page.locator('.t-store__prod-popup__btn').first().scrollIntoViewIfNeeded(); await S.page.locator('.t-store__prod-popup__btn').first().click(); await S.page.waitForSelector('.t706__cartwin_showed', { timeout: 15000 }); await S.page.waitForTimeout(1500);
      const gear = await S.page.evaluate(() => { const g = document.querySelector('.t972__widget-button'); if (!g) return null; const r = g.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { visible: r.height > 0, onTop: !!top && !!top.closest('.t972__widget-button') }; });
      check(c, 'в корзине баннер скрыт, а круглая кнопка настроек cookie на экране и нажимается (не под корзиной)', !(await bannerVisible(S.page)) && !!gear && gear.visible && gear.onTop, JSON.stringify(gear));
      await S.page.screenshot({ path: `${OUT}/${w}-after-cookie-2-cart.png` });
      await S.page.locator('.t972__widget-button').click(); await S.page.waitForTimeout(900);
      check(c, 'по нажатию на круглую кнопку баннер с выбором возвращается поверх корзины', await bannerVisible(S.page), '');
      await S.page.screenshot({ path: `${OUT}/${w}-after-cookie-3-cart-banner-reopened.png` });
      await S.page.locator('.t972__reject-btn').click(); await S.page.waitForTimeout(900);
      check(c, 'выбор в вернувшемся баннере работает: баннер закрылся, отказ запомнен, аналитики нет', !(await bannerVisible(S.page)) && S.analytics.length === 0 && (await S.page.evaluate(() => /t_cookiesRejectAll=true/.test(document.cookie))), S.analytics.length);
      await S.ctx.close();
    }
  }

  // ===== C. Форма заказа =====
  const fieldNames = (page) => page.evaluate(() => [...document.querySelectorAll('.t706__cartwin [name]')].map((e) => e.name).sort());
  const formState = {};
  for (const w of [390, 1440]) for (const mode of ['before', 'after']) {
    const c = `${w}px ${mode} форма`; const S = await session(b, w, mode); const page = S.page; const R = formState[c] = {};
    await page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.js-product'); await page.waitForTimeout(2200);
    await page.locator('.js-product a').first().click(); await page.waitForSelector('.t-store__prod-popup__btn');
    await page.locator('.t-store__prod-popup__btn').first().scrollIntoViewIfNeeded(); await page.locator('.t-store__prod-popup__btn').first().click(); await page.waitForSelector('.t706__cartwin_showed', { timeout: 15000 }); await page.waitForTimeout(1800);
    await page.waitForSelector('.t706__cartwin [name="tildadelivery-userinitials"]', { state: 'attached', timeout: 20000 }); await page.waitForTimeout(800);
    R.names = await fieldNames(page);
    R.delivery = await page.evaluate(() => { const w = document.querySelector('.t706__cartwin'); const g = (n) => { const i = w.querySelector('[name="' + n + '"]'); return i ? i.closest('.t-input-group') : null; }; const lab = (n) => { const x = g(n); return x && x.querySelector('.t-input-title') ? x.querySelector('.t-input-title').textContent.replace(/\s+/g, ' ').trim() : null; }; const ph = (n) => { const i = w.querySelector('[name="' + n + '"]'); return i ? i.getAttribute('placeholder') : null; };
      return { options: [...w.querySelectorAll('.t-radio__wrapper-delivery label')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()), pickupFields: [...w.querySelectorAll('[name*="pickup"], [class*="pickup"]')].length, labels: { city: lab('tildadelivery-city'), street: lab('tildadelivery-street'), house: lab('tildadelivery-house'), comment: lab('tildadelivery-comment') }, commentPh: ph('tildadelivery-comment'), streetPh: ph('tildadelivery-street'), recipientPh: ph('tildadelivery-userinitials'), recipientLabelNow: lab('tildadelivery-userinitials') }; });
    R.visible = await page.evaluate(() => [...document.querySelectorAll('.t706__cartwin .t-input-group')].filter((g) => g.offsetParent !== null && g.querySelector('input:not([type=hidden])')).map((g) => (g.querySelector('.t-input-title') || {}).textContent?.replace(/\s+/g, ' ').trim()).filter(Boolean));
    await page.screenshot({ path: `${OUT}/${w}-${mode}-form-1-top.png` });
    await page.evaluate(() => { const x = document.querySelector('.t706__cartwin'); x.scrollTop = x.scrollHeight; }); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${w}-${mode}-form-2-bottom.png` });
    R.submitRect = await rect(page, '.t706__cartwin .t-submit'); R.cookieBtn = await rect(page, '.t972__widget-button');
    await page.evaluate(() => { document.querySelector('.t706__cartwin').scrollTop = 0; });
    R.bannerInCart = await bannerVisible(page);
    // вымышленное имя из одного слова: Tilda принимает; телефон и адрес пустые — отправить заказ нельзя
    await page.locator('.t706__cartwin [name="Name"]').fill('Тест'); await page.waitForTimeout(300);
    R.recipient = await page.evaluate(() => document.querySelector('.t706__cartwin [name="tildadelivery-userinitials"]').value);
    let clickable = true; try { await page.locator('.t706__cartwin .t-submit').first().click({ timeout: 8000 }); } catch (e) { clickable = false; }
    R.clickable = clickable;
    if (clickable) { await page.waitForTimeout(1200); R.errors = await page.evaluate(() => [...document.querySelectorAll('.t706__cartwin .t-input-group')].filter((g) => g.querySelector('.t-input-error') && g.querySelector('.t-input-error').textContent.trim() && g.offsetParent !== null).map((g) => (g.querySelector('.t-input-title') || {}).textContent?.replace(/\s+/g, ' ').trim() || 'согласие')); await page.screenshot({ path: `${OUT}/${w}-${mode}-form-3-validation.png` }); }
    if (mode === 'after') {
      R.texts = await page.evaluate(() => { const win = document.querySelector('.t706__cartwin'); const added = [...win.querySelectorAll('.s1230-pux-hint, .s1230-pux-next, .s1230-pux-link, .s1230-pux-consent')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()); return { added, consent: (win.querySelector('.t-checkbox__control > span') || {}).textContent, links: [...win.querySelectorAll('.t-checkbox__control a')].map((a) => a.getAttribute('href') + '|' + a.getAttribute('target')), comment: (win.querySelector('[name="tildadelivery-comment"]') || {}).placeholder, commentLabel: ((win.querySelector('[name="tildadelivery-comment"]') || document.body).closest('.t-input-group').querySelector('.t-input-title') || {}).textContent, email: ((win.querySelector('[name="Email"]')).closest('.t-input-group').querySelector('.t-input-title') || {}).textContent, tg: ((win.querySelector('[name="Ник в Telegram"]')).closest('.t-input-group').querySelector('.t-input-title') || {}).textContent, emailReq: win.querySelector('[name="Email"]').hasAttribute('data-tilda-req'), tgReq: win.querySelector('[name="Ник в Telegram"]').hasAttribute('data-tilda-req') }; });
      // другой получатель: поле возвращается и больше не перезаписывается именем
      await page.locator('.s1230-pux-link', { hasText: 'другой человек' }).click(); await page.waitForTimeout(300);
      await page.locator('.t706__cartwin [name="tildadelivery-userinitials"]').fill('Мария Петрова'); await page.locator('.t706__cartwin [name="Name"]').fill('Тест Тестов'); await page.waitForTimeout(300);
      R.texts.recipientLabelOpen = await page.evaluate(() => { const i = document.querySelector('[name="tildadelivery-userinitials"]').closest('.t-input-group').querySelector('.t-input-title'); return i ? i.textContent.replace(/\s+/g, ' ').trim() : null; });
      R.otherRecipient = await page.evaluate(() => ({ visible: document.querySelector('[name="tildadelivery-userinitials"]').closest('.t-input-group').offsetParent !== null, value: document.querySelector('[name="tildadelivery-userinitials"]').value }));
      await page.locator('.s1230-pux-link', { hasText: 'промокод' }).click(); await page.waitForTimeout(300);
      R.promoVisible = await page.evaluate(() => document.querySelector('[name="Промокод"]').closest('.t-input-group').offsetParent !== null);
    }
    R.posts = S.posts.length; R.errs = S.errs.length; await S.ctx.close();
  }
  for (const w of [390, 1440]) {
    const B = formState[`${w}px before форма`], A = formState[`${w}px after форма`]; const c = `${w}px форма`;
    check(c, 'видимых полей меньше (до → после)', A.visible.length < B.visible.length, `${B.visible.length} → ${A.visible.length}: ${A.visible.join(' · ')}`);
    check(c, 'набор полей заказа (имена input) не изменился: адрес и данные уходят как раньше', JSON.stringify(A.names) === JSON.stringify(B.names), `до ${B.names.length}, после ${A.names.length}`);
    check(c, 'одно слово в «Имя» принимается, получатель подставляется (требование ФИО Tilda не нарушено)', A.recipient === 'Тест' && Array.isArray(A.errors) && !A.errors.some((x) => /Имя|Получатель/.test(x)), `получатель «${A.recipient}», ошибки ${JSON.stringify(A.errors)}`);
    check(c, 'Tilda по-прежнему требует телефон, улицу, дом и согласие', Array.isArray(A.errors) && ['Телефон', 'Улица', 'Дом', 'согласие'].every((k) => A.errors.some((x) => x.indexOf(k) !== -1)), JSON.stringify(A.errors));
    check(c, 'другого получателя можно указать: поле возвращается и значение не перезаписывается', A.otherRecipient.visible && A.otherRecipient.value === 'Мария Петрова', JSON.stringify(A.otherRecipient));
    check(c, 'промокод раскрывается по ссылке; Email и Telegram необязательны, подписи помечены', A.promoVisible && /по желанию/.test(A.texts.email) && /по желанию/.test(A.texts.tg) && !A.texts.emailReq && !A.texts.tgReq, `${A.texts.email} / ${A.texts.tg}`);
    check(c, 'согласие по-русски со ссылками на действующие документы, в новой вкладке', /Согласен с Политикой конфиденциальности и Согласием на обработку персональных данных/.test(A.texts.consent) && A.texts.links.join() === '/politikakonfidencialnosti|_blank,/consent|_blank', `${A.texts.consent} ${JSON.stringify(A.texts.links)}`);
    const EXPECTED = ['Имя Фамилия', 'Телефон', 'Email (по желанию)', 'Ник в Telegram (по желанию)', 'Город', 'Улица', 'Дом', 'Комментарий'];
    check(c, 'видимые поля после правки — только штатные (без квартиры, подъезда, этажа, без дубля получателя)', JSON.stringify(A.visible) === JSON.stringify(EXPECTED), JSON.stringify(A.visible));
    check(c, 'штатная доставка не менялась: варианты, подписи и подсказки полей города, улицы, дома, комментария те же; поля выбора ПВЗ не добавлялись и не убирались', JSON.stringify(A.delivery.options) === JSON.stringify(B.delivery.options) && JSON.stringify(A.delivery.labels) === JSON.stringify(B.delivery.labels) && A.delivery.commentPh === B.delivery.commentPh && A.delivery.streetPh === B.delivery.streetPh && A.delivery.pickupFields === B.delivery.pickupFields, JSON.stringify({ a: A.delivery, b: B.delivery }));
    check(c, 'подсказка под телефоном — слово в слово «Телефон нужен для связи по заказу»', A.texts.added.includes('Телефон нужен для связи по заказу'), JSON.stringify(A.texts.added));
    check(c, 'подпись получателя без «ФИО» и отчества: «Получатель (имя и фамилия)», подсказка «Иван Иванов»', A.texts.recipientLabelOpen === 'Получатель (имя и фамилия)' && A.delivery.recipientPh === 'Иван Иванов', JSON.stringify({ l: A.texts.recipientLabelOpen, p: A.delivery.recipientPh }));
    const addedAll = A.texts.added.join(' ') + ' ' + A.texts.consent + ' ' + A.delivery.recipientLabelNow;
    check(c, 'в добавленных текстах нет курьера, оплаты, ЮMoney, сроков, доставки, квартиры, подъезда, этажа и обещаний', !/курьер|ЮMoney|ЮKassa|карт[аыо]|оплат|подтверд|дня\b|дней|срок|бесплатн|гарант|доставк|квартир|подъезд|этаж|отчеств|ФИО/i.test(addedAll), addedAll);
    if (w === 390) {
      check(c, 'баннер cookie в корзине скрыт, «Оформить заказ» нажимается без закрытия баннера (до: ' + (B.clickable ? 'нажималась' : 'не нажималась') + ')', !A.bannerInCart && A.clickable, `баннер виден ${A.bannerInCart}, нажимается ${A.clickable}`);
      check(c, 'круглая кнопка настроек cookie не накладывается на «Оформить заказ» (конец корзины)', !!A.cookieBtn && !!A.submitRect && (A.cookieBtn.top >= A.submitRect.bottom || A.cookieBtn.bottom <= A.submitRect.top), `кнопка ${JSON.stringify(A.cookieBtn)}, submit ${JSON.stringify(A.submitRect)}`);
    }
    check(c, 'заказов и платежей не отправлено; ошибок JS нет', A.posts === 0 && B.posts === 0 && A.errs === 0, `POST ${B.posts}/${A.posts}, JS ${A.errs}`);
  }
  await b.close();
  fs.writeFileSync(`${OUT}/preview-results.json`, JSON.stringify({ metrics: M, form: formState, results }, null, 1));
  const f = results.filter((r) => !r.ok).length; console.log(`ИТОГО: ${results.length - f} из ${results.length} проверок пройдено, провалов ${f}`);
})().catch((e) => { console.error('CRASH', e.message, e.stack && e.stack.split('\n')[1]); process.exit(1); });
