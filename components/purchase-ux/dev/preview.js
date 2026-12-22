// Локальная проверка прототипа purchase-ux на ЖИВЫХ страницах 12-30.ru. Ничего не публикует.
// Прототип подмешивается только в браузер Playwright (как будто он вставлен в HEAD сайта).
// Заказы не отправляются: форма заполняется вымышленным именем, без телефона и адреса, любые POST кроме служебных блокируются.
// Запуск: PLAYWRIGHT_PATH=… node preview.js <папка_результатов> [ширины через запятую]
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const fs = require('fs'), path = require('path');
const OUT = process.argv[2]; const WIDTHS = (process.argv[3] || '390,320,1440').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const SRC = fs.readFileSync(path.join(__dirname, '..', 'purchase-ux.html'), 'utf8');
const CSS = (SRC.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
const JS = (SRC.match(/<script>([\s\S]*?)<\/script>/) || [])[1];
const SAFE_POST = /stat\.tildaapi|store\.tildaapi\.com\/api\/discounts|delivery\.tildacdn|geoserv\.tildacdn/;
const results = []; const check = (c, name, ok, detail) => { results.push({ c, name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); console.log((ok ? 'OK  ' : 'FAIL') + ' ' + c + ' | ' + name + (ok ? '' : ' | ' + detail)); };

async function session(b, w, mode) {
  const mobile = w < 900; const ctx = await b.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage(); const posts = [], errs = [];
  await page.route('**/*', (r) => { const q = r.request(), u = q.url(); if (/mc\.yandex|google-analytics|stat\.tildaapi|tildastat/i.test(u)) return r.abort(); if (q.method() === 'POST' && !SAFE_POST.test(u)) { posts.push(u.slice(0, 70)); return r.abort(); } return r.continue(); });
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  if (mode === 'after') {
    await page.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.setAttribute('data-s1230-pux-preview', ''); s.textContent = css; document.head.appendChild(s); }); }, CSS);
    // как настоящий код в HEAD: выполняется, когда уже есть <html>; сначала ждём DOMContentLoaded
    await page.addInitScript((js) => { const run = () => (0, eval)(js); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); }, JS);
  }
  return { ctx, page, posts, errs };
}
const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), left: Math.round(r.left), width: Math.round(r.width), display: cs.display }; }, sel);

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const metrics = {};
  for (const w of WIDTHS) for (const mode of ['before', 'after']) {
    const c = `${w}px ${mode}`; const { ctx, page, posts, errs } = await session(b, w, mode); const M = metrics[c] = {};
    await page.goto('https://12-30.ru/catalogy', { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForSelector('.js-product'); await page.waitForTimeout(2200);
    // 1. баннер на странице каталога
    const ban = await rect(page, '.t972.t972_widgetview .t972__widget'); M.bannerHeight = ban && ban.height; M.bannerWidth = ban && ban.width;
    await page.screenshot({ path: `${OUT}/${w}-${mode}-1-catalog-banner.png` });
    // 2. карточка
    await page.locator('.js-product a').first().click(); await page.waitForSelector('.t-store__prod-popup__btn'); await page.waitForTimeout(1500);
    const buy0 = await rect(page, '.t-store__prod-popup__btn'); M.buyBottomInitial = buy0 && buy0.bottom; M.viewport = w < 900 ? 844 : 900;
    M.bannerInCard = await page.evaluate(() => { const e = document.querySelector('.t972.t972_widgetview'); return e ? getComputedStyle(e).display : 'none'; });
    await page.screenshot({ path: `${OUT}/${w}-${mode}-2-card.png` });
    await page.evaluate(() => { const p = document.querySelector('.t-popup_show'); p.scrollTop = p.scrollHeight; }); await page.waitForTimeout(600);
    const buy1 = await rect(page, '.t-store__prod-popup__btn'); M.buyBottomScrolled = buy1 && buy1.bottom;
    await page.evaluate(() => { const p = document.querySelector('.t-popup_show'); p.scrollTop = 500; }); await page.waitForTimeout(500);
    const buy2 = await rect(page, '.t-store__prod-popup__btn'); M.buyBottomMiddle = buy2 && buy2.bottom;
    await page.screenshot({ path: `${OUT}/${w}-${mode}-3-card-scrolled.png` });
    await page.evaluate(() => { const p = document.querySelector('.t-popup_show'); p.scrollTop = 0; });
    // 3. корзина
    await page.locator('.t-store__prod-popup__btn').first().scrollIntoViewIfNeeded(); await page.locator('.t-store__prod-popup__btn').first().click(); await page.waitForSelector('.t706__cartwin_showed', { timeout: 15000 }); await page.waitForTimeout(1800);
    M.bannerInCart = await page.evaluate(() => { const e = document.querySelector('.t972.t972_widgetview'); return e ? getComputedStyle(e).display : 'none'; });
    await page.screenshot({ path: `${OUT}/${w}-${mode}-4-cart-top.png` });
    const fieldsVisible = () => page.evaluate(() => [...document.querySelectorAll('.t706__cartwin .t-input-group')].filter((g) => g.offsetParent !== null && g.querySelector('input:not([type=hidden])')).map((g) => (g.querySelector('.t-input-title') || {}).textContent?.replace(/\s+/g, ' ').trim()).filter(Boolean));
    M.visibleFields = await fieldsVisible();
    await page.evaluate(() => { const w = document.querySelector('.t706__cartwin'); w.scrollTop = w.scrollHeight; }); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${w}-${mode}-5-cart-bottom.png` });
    await page.evaluate(() => { const w = document.querySelector('.t706__cartwin'); w.scrollTop = 0; });
    // имя вводим вымышленное; телефон, адрес не заполняем: заказ уйти не может
    await page.locator('.t706__cartwin [name="Name"]').fill('Тест Тестов'); await page.waitForTimeout(400);
    const rec = await page.evaluate(() => document.querySelector('.t706__cartwin [name="tildadelivery-userinitials"]').value); M.recipientAfterTyping = rec;
    let clickOk = true; try { await page.locator('.t706__cartwin .t-submit').first().click({ timeout: 8000 }); } catch (e) { clickOk = false; }
    M.submitClickable = clickOk;
    if (clickOk) { await page.waitForTimeout(1200); M.errorFields = await page.evaluate(() => [...document.querySelectorAll('.t706__cartwin .t-input-group')].filter((g) => g.querySelector('.t-input-error') && g.querySelector('.t-input-error').textContent.trim() && g.offsetParent !== null).map((g) => (g.querySelector('.t-input-title') || {}).textContent?.replace(/\s+/g, ' ').trim() || 'согласие')); await page.screenshot({ path: `${OUT}/${w}-${mode}-6-cart-validation.png` }); }
    M.posts = posts.length; M.jsErrors = errs.length; M.jsErrorText = errs.slice(0, 2).join(' | ');
    if (mode === 'after') {
      M.texts = await page.evaluate(() => { const w = document.querySelector('.t706__cartwin'); const q = (s) => w.querySelector(s); return { consent: (q('.t-checkbox__control > span') || {}).textContent, consentLinks: [...w.querySelectorAll('.t-checkbox__control a')].map((a) => a.getAttribute('href')), comment: (q('[name="tildadelivery-comment"]') || {}).placeholder, next: (q('.s1230-pux-next') || {}).textContent, hint: (q('.s1230-pux-hint') || {}).textContent, links: [...w.querySelectorAll('.s1230-pux-link')].map((x) => x.textContent), emailTitle: (q('[name="Email"]').closest('.t-input-group').querySelector('.t-input-title') || {}).textContent }; });
      // «другой получатель» и «промокод» раскрываются
      await page.locator('.s1230-pux-link', { hasText: 'другой человек' }).click().catch(() => {}); await page.waitForTimeout(300);
      M.recipientRevealed = await page.evaluate(() => { const g = document.querySelector('[name="tildadelivery-userinitials"]').closest('.t-input-group'); return g.offsetParent !== null; });
      await page.locator('.s1230-pux-link', { hasText: 'промокод' }).click().catch(() => {}); await page.waitForTimeout(300);
      M.promoRevealed = await page.evaluate(() => document.querySelector('[name="Промокод"]').closest('.t-input-group').offsetParent !== null);
    }
    await ctx.close();
  }
  // ---- оценка ----
  for (const w of WIDTHS) {
    const B = metrics[`${w}px before`], A = metrics[`${w}px after`]; const mobile = w < 900; const vh = mobile ? 844 : 900;
    if (mobile) {
      check(`${w}px`, 'баннер на телефоне компактнее (высота до → после)', A.bannerHeight < B.bannerHeight * 0.75, `${B.bannerHeight} → ${A.bannerHeight} px`);
      check(`${w}px`, 'баннер скрыт, пока открыта карточка и корзина', A.bannerInCard === 'none' && A.bannerInCart === 'none', `карточка: ${A.bannerInCard}, корзина: ${A.bannerInCart}`);
      check(`${w}px`, 'до правки баннер перекрывал корзину (кнопка «Оформить заказ» не нажималась)', B.submitClickable === false || B.bannerInCart !== 'none', `кликабельна: ${B.submitClickable}`);
      check(`${w}px`, 'после правки «Оформить заказ» нажимается без закрытия баннера', A.submitClickable === true, A.submitClickable);
      check(`${w}px`, '«Купить» видна сразу, без прокрутки (до: ' + B.buyBottomInitial + ', после: ' + A.buyBottomInitial + ')', A.buyBottomInitial <= vh, `низ кнопки ${A.buyBottomInitial} при высоте экрана ${vh}`);
      check(`${w}px`, '«Купить» остаётся у нижнего края при прокрутке (низ: старт / середина / конец)', [A.buyBottomInitial, A.buyBottomMiddle, A.buyBottomScrolled].every((x) => x >= vh - 24 && x <= vh), `${A.buyBottomInitial} / ${A.buyBottomMiddle} / ${A.buyBottomScrolled}, экран ${vh}`);
    }
    check(`${w}px`, 'видимых полей в корзине стало меньше', A.visibleFields.length < B.visibleFields.length, `${B.visibleFields.length} → ${A.visibleFields.length}: ${A.visibleFields.join(' · ')}`);
    check(`${w}px`, 'получатель подставился из имени', A.recipientAfterTyping === 'Тест Тестов', A.recipientAfterTyping);
    check(`${w}px`, 'проверка пустых обязательных полей Tilda работает (без получателя в ошибках)', Array.isArray(A.errorFields) && A.errorFields.some((x) => /Телефон/.test(x)) && A.errorFields.some((x) => /Улица/.test(x)) && !A.errorFields.some((x) => /Получатель/.test(x)), JSON.stringify(A.errorFields));
    check(`${w}px`, 'согласие по-русски, две ссылки', /согласие/.test(A.texts.consent) && A.texts.consentLinks.length === 2, JSON.stringify(A.texts.consentLinks));
    check(`${w}px`, '«другой получатель» и «промокод» раскрываются', A.recipientRevealed && A.promoRevealed, `${A.recipientRevealed}/${A.promoRevealed}`);
    check(`${w}px`, 'под кнопкой текст про оплату и вопросы; подсказка под телефоном', /ЮMoney/.test(A.texts.next) && /телефон/.test(A.texts.hint), A.texts.next);
    check(`${w}px`, 'заказов и платежей не отправлено; ошибок JS нет', A.posts === 0 && B.posts === 0 && A.jsErrors === 0, `POST до/после: ${B.posts}/${A.posts}, JS-ошибок: ${A.jsErrors} ${A.jsErrorText || ''}`);
  }
  await b.close();
  fs.writeFileSync(`${OUT}/preview-results.json`, JSON.stringify({ metrics, results }, null, 1));
  const f = results.filter((r) => !r.ok).length; console.log(`ИТОГО: ${results.length - f} из ${results.length} проверок пройдено, провалов ${f}`);
})().catch((e) => { console.error('CRASH', e.message); process.exit(1); });
