// 12:30 purchase-ux: ПРЕВЬЮ в этой вкладке. Вставьте в консоль на https://12-30.ru/catalogy (режим телефона, 390 px).
// Сайт и настройки Tilda не меняются; обновите страницу — всё вернётся как было.
(function () {
  if (document.getElementById('s1230-pux-preview-style')) return;
  var style = document.createElement('style');
  style.id = 's1230-pux-preview-style';
  style.textContent = "\n  /* ---------- 1. Cookie-баннер на телефоне ---------- */\n  @media (max-width: 640px) {\n    .t972.t972_widgetview .t972__banner {\n      padding: 14px 16px 16px;\n    }\n\n    .t972.t972_widgetview .t972__text {\n      margin: 0;\n      font-size: 12px;\n      line-height: 1.4;\n    }\n\n    .t972.t972_widgetview .t972__buttons {\n      margin-top: 12px;\n    }\n\n    .t972.t972_widgetview .t972__buttons-wrap {\n      display: flex;\n      flex-direction: row;\n      gap: 8px;\n    }\n\n    .t972.t972_widgetview .t972__buttons-wrap .t-btn {\n      flex: 1 1 0;\n      min-width: 0;\n      min-height: 40px;\n      margin: 0;\n    }\n\n    .t972.t972_widgetview .t972__widget-button {\n      margin-top: 8px;\n    }\n  }\n\n  /* Пока открыта корзина, баннер не закрывает «Оформить заказ». Круглая кнопка настроек остаётся на экране;\n     нажатие на неё (s1230-pux-consent-open) возвращает баннер поверх корзины.\n     (Окно карточки вещи у Tilda и так выше баннера по z-index, там он ничего не закрывает.) */\n  html.s1230-pux-cart:not(.s1230-pux-consent-open) .t972.t972_widgetview .t972__banner {\n    display: none !important;   /* !important: Tilda задаёт вид баннера правилами с #id блока */\n  }\n\n  /* ---------- 2. Плашка покупки на карточке (телефон) ----------\n     Окно карточки Tilda анимируется через transform, а он «запирает» fixed-потомков внутри окна;\n     transform и переход снимает скрипт (freeCardWindow), пока карточка открыта. */\n  @media (max-width: 640px) {\n    .t-store__prod-popup__btn-wrapper {\n      position: fixed;\n      left: 0;\n      right: 0;\n      bottom: 0;\n      z-index: 20;\n      display: flex;\n      flex-wrap: nowrap;\n      align-items: stretch;\n      gap: 8px;\n      box-sizing: border-box;\n      margin: 0;\n      padding: 12px 20px calc(12px + var(--s1230-pux-safe, env(safe-area-inset-bottom, 0px)));\n      background: #ffffff;\n      box-shadow: 0 -1px 0 rgba(0, 0, 0, 0.14);\n    }\n\n    /* Снизу у карточки отступ, равный высоте плашки: текст не прячется под ней */\n    .t-store__prod-popup__info {\n      padding-bottom: calc(var(--s1230-pux-bar-h, 88px) + 16px);\n    }\n\n    .s1230-pux-price {\n      flex: 0 0 auto;\n      align-self: center;\n      margin: 0;\n      font-family: var(--t-headline-font, 'Oswald', Arial, sans-serif);\n      font-size: 20px;\n      font-weight: 500;\n      line-height: 1.1;\n      white-space: nowrap;\n      color: #000000;\n    }\n\n    /* «Купить» (или «Нет в наличии») занимает всё свободное место; перебиваем правило компонента\n       «Задать вопрос» (components/product-question), которое делит строку поровну */\n    .t-store__prod-popup__btn-wrapper.t-store__prod-popup__btn-wrapper a.t-store__prod-popup__btn {\n      flex: 1 1 0;\n      min-width: 0;\n      max-width: none;\n      margin: 0;\n    }\n\n    /* «Задать вопрос» — второстепенное: контурная, спокойнее и уже «Купить» */\n    .t-store__prod-popup__btn-wrapper.t-store__prod-popup__btn-wrapper .s1230-pq-btn {\n      flex: 0 0 auto;\n      min-width: 0;\n      max-width: none;\n      padding-left: 12px;\n      padding-right: 12px;\n      border-color: rgba(0, 0, 0, 0.28);\n      font-size: 13px;\n      font-weight: 500;\n      color: rgba(0, 0, 0, 0.72);\n    }\n  }\n\n  @media (max-width: 359px) {\n    .s1230-pux-price {\n      font-size: 17px;\n    }\n\n    /* На самых узких экранах подпись «Задать вопрос» переносится на две строки: второстепенная кнопка\n       остаётся уже основной, даже когда у основной длинная подпись «Нет в наличии» */\n    .t-store__prod-popup__btn-wrapper.t-store__prod-popup__btn-wrapper .s1230-pq-btn {\n      max-width: 78px;\n      padding-left: 8px;\n      padding-right: 8px;\n      font-size: 12px;\n      line-height: 1.15;\n      white-space: normal;\n    }\n  }\n\n  /* На компьютере плашки нет */\n  @media (min-width: 641px) {\n    .s1230-pux-price {\n      display: none;\n    }\n  }\n\n  /* ---------- 3. Форма заказа ---------- */\n  .s1230-pux-hidden {\n    display: none !important;\n  }\n\n  .s1230-pux-link {\n    -webkit-appearance: none;\n    appearance: none;\n    display: inline-flex;\n    align-items: center;\n    min-height: 44px;\n    margin: 0;\n    padding: 0;\n    border: 0;\n    background: none;\n    font: inherit;\n    font-size: 14px;\n    color: rgba(0, 0, 0, 0.68);\n    text-decoration: underline;\n    text-decoration-thickness: 1px;\n    text-underline-offset: 4px;\n    cursor: pointer;\n    -webkit-tap-highlight-color: transparent;\n  }\n\n  .s1230-pux-link:hover {\n    color: #000000;\n  }\n\n  .s1230-pux-link:focus-visible {\n    outline: 1px solid #000000;\n    outline-offset: 3px;\n  }\n\n  .s1230-pux-hint {\n    margin: -8px 0 16px;\n    padding: 0;\n    font-family: var(--t-text-font, 'Inter', Arial, sans-serif);\n    font-size: 13px;\n    line-height: 1.4;\n    color: rgba(0, 0, 0, 0.6);\n  }\n\n  .s1230-pux-next {\n    margin: 12px 0 0;\n    padding: 0;\n    font-family: var(--t-text-font, 'Inter', Arial, sans-serif);\n    font-size: 13px;\n    line-height: 1.45;\n    text-align: center;\n    color: rgba(0, 0, 0, 0.6);\n  }\n\n  .s1230-pux-next a,\n  .s1230-pux-consent a {\n    color: inherit;\n    text-decoration: underline;\n    text-underline-offset: 3px;\n  }\n";
  document.head.appendChild(style);
})();
  (function () {
    /* ===== НАСТРОЙКА (тексты черновые, подтверждает Катарина) ===== */
    var RECIPIENT_FULL_NAME = false;   // true: курьеру нужен ФИО целиком — поле получателя остаётся на виду
    var TEXT = {
      linkOtherRecipient: 'Заказ получит другой человек',
      linkPromo: 'Есть промокод?',
      phoneHint: 'Телефон нужен для связи по заказу.',
      optional: ' (по желанию)',
      commentLabelNoApt: 'Квартира, подъезд, комментарий курьеру',   // пока в Tilda нет поля «Квартира/офис»
      commentLabelWithApt: 'Комментарий курьеру',                     // когда поле включено в настройках доставки
      commentPlaceholder: 'Например: кв. 12, 3 подъезд, домофон 12',
      consentHtml: 'Согласен с <a href="/politikakonfidencialnosti" target="_blank" rel="noopener">Политикой конфиденциальности</a> ' +
        'и <a href="/consent" target="_blank" rel="noopener">Согласием на обработку персональных данных</a>',
      nextHtml: 'Вопросы по заказу — в <a href="https://t.me/Manager12_30" target="_blank" rel="noopener noreferrer">Telegram</a>.',
      paymentNote: ''                    // например «Оплата банковской картой (ЮMoney)» — только после подтверждения
    };
    /* =============================================================== */

    var ROOT = document.documentElement;
    var DONE = 'data-s1230-pux';
    var MOBILE = '(max-width: 640px)';

    function isMobile() {
      return !!(window.matchMedia && window.matchMedia(MOBILE).matches);
    }

    // ---------- Cookie-баннер и плашка покупки ----------
    function cartOpen() {
      return !!document.querySelector('.t706__cartwin_showed');
    }

    function cardOpen() {
      return !!document.querySelector('.t-popup_show .t-store__prod-popup__btn-wrapper, [data-product-page] .t-store__prod-popup__btn-wrapper');
    }

    function banner() {
      return document.querySelector('.t972.t972_widgetview .t972__banner');
    }

    function syncModal() {
      var open = cartOpen();
      ROOT.classList.toggle('s1230-pux-cart', open);
      // выбор по кругу настроек действует, пока баннер на экране и корзина открыта
      if (ROOT.classList.contains('s1230-pux-consent-open')) {
        var b = banner();
        if (!open || !b || !b.classList.contains('t972__banner_show')) ROOT.classList.remove('s1230-pux-consent-open');
      }
    }

    // Нажали круг настроек cookie, пока открыта корзина: показываем баннер поверх корзины.
    // Если Tilda считает баннер открытым (первый визит, выбор ещё не сделан), а скрыли его мы,
    // её переключатель закрыл бы его «насовсем»: гасим этот клик и просто показываем баннер.
    document.addEventListener('click', function (event) {
      if (!event.target.closest || !event.target.closest('.t972__widget-button')) return;
      if (!ROOT.classList.contains('s1230-pux-cart')) return;
      var b = banner();
      var hiddenByUs = !!b && b.classList.contains('t972__banner_show') && !ROOT.classList.contains('s1230-pux-consent-open');
      ROOT.classList.add('s1230-pux-consent-open');
      if (hiddenByUs) { event.stopPropagation(); event.preventDefault(); }
    }, true);

    // Окно карточки: transform снимаем, иначе fixed-плашка привязывается к окну, а не к экрану
    function freeCardWindow() {
      if (!isMobile()) return;
      var box = document.querySelector('.t-popup_show .t-popup__container');
      if (box && box.getAttribute('data-s1230-pux-free') !== '1') {
        box.style.setProperty('transition', 'none', 'important');
        box.style.setProperty('transform', 'none', 'important');
        box.setAttribute('data-s1230-pux-free', '1');
      }
    }

    // ---------- Плашка покупки: цена из карточки ----------
    function priceText(scope) {
      var box = scope && scope.querySelector('.js-store-prod-price');
      if (!box) return '';
      var value = box.querySelector('.js-product-price');
      var currency = box.querySelector('.t-store__prod-popup__price-currency');
      var v = value ? value.textContent.replace(/\s+/g, ' ').trim() : '';
      return v ? v + (currency ? ' ' + currency.textContent.trim() : '') : '';
    }

    var priceObserver = null;
    function syncBar() {
      var wrapper = document.querySelector('.t-store__prod-popup__btn-wrapper');
      var bar = 0;
      if (wrapper && isMobile() && cardOpen() && !cartOpen()) {
        var scope = wrapper.closest('.js-store-product') || wrapper.closest('.t-store__prod-popup__info') || document;
        var tag = wrapper.querySelector('.s1230-pux-price');
        if (!tag) {
          tag = document.createElement('span');
          tag.className = 's1230-pux-price';
          tag.setAttribute('aria-label', 'Цена');
          wrapper.insertBefore(tag, wrapper.firstChild);
        }
        var text = priceText(scope);
        if (tag.textContent !== text) tag.textContent = text;
        tag.hidden = !text;
        // цена в карточке меняется при выборе варианта: следим за её узлом
        var source = scope.querySelector('.js-store-prod-price');
        if (source && window.MutationObserver && priceObserver && priceObserver.__node !== source) { priceObserver.disconnect(); priceObserver = null; }
        if (source && window.MutationObserver && !priceObserver) {
          priceObserver = new MutationObserver(function () { schedule(); });
          priceObserver.__node = source;
          priceObserver.observe(source, { childList: true, characterData: true, subtree: true, attributes: true });
        }
        bar = Math.round(wrapper.getBoundingClientRect().height);
      }
      var current = ROOT.style.getPropertyValue('--s1230-pux-bar-h');
      var next = bar ? bar + 'px' : '0px';
      if (current !== next) ROOT.style.setProperty('--s1230-pux-bar-h', next);
    }

    // ---------- Форма заказа ----------
    function group(win, name) {
      var input = win.querySelector('[name="' + name + '"]');
      return input ? input.closest('.t-input-group') : null;
    }

    function setLabel(grp, text) {
      var title = grp && grp.querySelector('.t-input-title');
      if (title) title.textContent = text;
    }

    function makeLink(text, onClick) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 's1230-pux-link';
      button.textContent = text;
      button.addEventListener('click', onClick);
      return button;
    }

    function fire(input) {
      var event;
      try { event = new Event('input', { bubbles: true }); } catch (e) { event = document.createEvent('Event'); event.initEvent('input', true, true); }
      input.dispatchEvent(event);
    }

    // Правки, которым не нужны поля доставки: применяются сразу, как только есть форма
    function enhanceBasics(win) {
      if (win.getAttribute(DONE + '-basic') || !win.querySelector('[name="Name"]')) return;
      win.setAttribute(DONE + '-basic', '1');

      // Промокод — под ссылкой
      var promoGroup = group(win, 'Промокод');
      var promoInput = win.querySelector('[name="Промокод"]');
      if (promoGroup && promoInput && !promoInput.value) {
        promoGroup.classList.add('s1230-pux-hidden');
        var promo = makeLink(TEXT.linkPromo, function () {
          promoGroup.classList.remove('s1230-pux-hidden');
          promo.parentNode.removeChild(promo);
          promoInput.focus();
        });
        promoGroup.parentNode.insertBefore(promo, promoGroup);
      }

      // Необязательные поля помечены
      [group(win, 'Email'), group(win, 'Ник в Telegram')].forEach(function (grp) {
        var title = grp && grp.querySelector('.t-input-title');
        if (title && title.textContent.indexOf(TEXT.optional) === -1) title.textContent = title.textContent.trim() + TEXT.optional;
      });

      // Зачем телефон
      var phoneInput = win.querySelector('[name="tildaspec-phone-part[]"], input[type="tel"]');
      var phoneGroup = phoneInput ? phoneInput.closest('.t-input-group') : null;
      if (phoneGroup && TEXT.phoneHint) {
        var hint = document.createElement('p');
        hint.className = 's1230-pux-hint';
        hint.textContent = TEXT.phoneHint;
        phoneGroup.parentNode.insertBefore(hint, phoneGroup.nextSibling);
      }

      // Согласие: слова сайта со ссылками (чекбокс и проверка Tilda остаются)
      var consent = win.querySelector('.t-checkbox__control > span');
      if (consent) {
        consent.className = (consent.className + ' s1230-pux-consent').trim();
        consent.innerHTML = TEXT.consentHtml;
      }

      // Под кнопкой: только контакт для вопросов (и оплата, если текст подтверждён)
      var submit = win.querySelector('.t-form__submit');
      if (submit) {
        var next = document.createElement('p');
        next.className = 's1230-pux-next';
        next.innerHTML = (TEXT.paymentNote ? TEXT.paymentNote + '. ' : '') + TEXT.nextHtml;
        submit.parentNode.insertBefore(next, submit.nextSibling);
      }
    }

    // Правки доставки: поля собирает Tilda уже при открытии корзины, поэтому ждём их
    function enhanceDelivery(win) {
      if (win.getAttribute(DONE + '-delivery')) return;
      var nameInput = win.querySelector('[name="Name"]');
      var recipientGroup = group(win, 'tildadelivery-userinitials');
      var recipientInput = win.querySelector('[name="tildadelivery-userinitials"]');
      if (!nameInput || !recipientInput || !recipientGroup) return;
      win.setAttribute(DONE + '-delivery', '1');

      // Получатель берётся из «Имя Фамилия», пока покупатель сам не открыл поле
      if (!RECIPIENT_FULL_NAME) {
        var customRecipient = false;
        var syncRecipient = function () {
          if (customRecipient) return;
          if (recipientInput.value !== nameInput.value) {
            recipientInput.value = nameInput.value;
            fire(recipientInput);
          }
        };
        recipientGroup.classList.add('s1230-pux-hidden');
        var other = makeLink(TEXT.linkOtherRecipient, function () {
          customRecipient = true;
          recipientGroup.classList.remove('s1230-pux-hidden');
          other.parentNode.removeChild(other);
          recipientInput.focus();
        });
        recipientGroup.parentNode.insertBefore(other, recipientGroup);
        nameInput.addEventListener('input', syncRecipient);
        nameInput.addEventListener('change', syncRecipient);
        // страховка: перед отправкой и перед проверкой Tilda значения совпадают
        win.addEventListener('click', function (event) {
          if (event.target.closest && event.target.closest('.t-submit')) syncRecipient();
        }, true);
        syncRecipient();
      }

      // Квартира: своё поле Tilda (aptoffice), если включено; иначе подпись комментария
      var hasApt = !!win.querySelector('[name="tildadelivery-aptoffice"]');
      setLabel(group(win, 'tildadelivery-comment'), hasApt ? TEXT.commentLabelWithApt : TEXT.commentLabelNoApt);
      var commentInput = win.querySelector('[name="tildadelivery-comment"]');
      if (commentInput && !hasApt) commentInput.setAttribute('placeholder', TEXT.commentPlaceholder);
    }

    function enhanceCart(win) {
      enhanceBasics(win);
      enhanceDelivery(win);
    }

    function scan() {
      syncModal();
      freeCardWindow();
      syncBar();
      var win = document.querySelector('.t706__cartwin');
      if (win) enhanceCart(win);
    }

    // Tilda собирает корзину и карточку уже после загрузки страницы — следим за DOM, один наблюдатель
    var scheduled = false;
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      (window.requestAnimationFrame || window.setTimeout)(function () { scheduled = false; scan(); });
    }

    function start() {
      if (ROOT.getAttribute('data-s1230-pux-init')) return;
      ROOT.setAttribute('data-s1230-pux-init', '1');
      scan();
      if (window.MutationObserver) {
        new MutationObserver(schedule).observe(document.body, {
          childList: true, subtree: true, attributes: true, attributeFilter: ['class']
        });
      }
      window.addEventListener('resize', schedule);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  })();
