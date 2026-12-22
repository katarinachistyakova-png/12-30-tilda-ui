#!/usr/bin/env python3
"""
Garage sale использует тот же интерфейс, что /collection (панель фильтров, сортировка, чипы,
адрес, прокрутка). Этот скрипт ОДИН РАЗ собрал staging/2-garage-sale.html из
components/collection/staging/collection.html: переименовал префикс s1230-cl → s1230-gs и заменил
только то, что у страницы своё (заголовок, выбор пола ВСЕ/ЖЕНСКОЕ/МУЖСКОЕ, правило выдачи, ссылка).

Если интерфейс /collection поменяется — запустить снова и проверить diff:
    python3 components/garage-sale/dev/derive-from-collection.py
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
src = (ROOT / "collection" / "staging" / "collection.html").read_text(encoding="utf-8")


def swap(text, old, new, count=1):
    assert text.count(old) >= 1, "не найдено: " + old[:70]
    if count == 1:
        assert text.count(old) == 1, "несколько вхождений: " + old[:70]
    return text.replace(old, new)


def between(text, start, end):
    i = text.index(start)
    j = text.index(end, i)
    return i, j


out = src

# ---------- 1. Вступительный комментарий ----------
i, j = between(out, "<!--", "-->\n")
HEADER = """<!--
  12:30 · Garage sale (garage-sale) — страница /garage-sale

  Витрина вещей с точным разделом Tilda «Garage sale». Своего каталога нет:
  название, цена, фото, наличие и ссылка приходят из живой Tilda Store при каждом
  открытии страницы — тем же запросом, что и выдача на главной и /collection.
  Лера ведёт товары в Tilda: поставила раздел «Garage sale» — вещь появилась здесь.

  Интерфейс фильтров и сортировки — тот же, что на /collection (components/collection/):
  строка «Фильтры … Сначала новые ⌄», панель фильтров (снизу на телефоне, справа на компьютере),
  мультивыбор категорий, кнопка «Показать N вещей», чипы применённых фильтров, «Сбросить всё».
  Код общий: правки интерфейса вносим в /collection и переносим скриптом
  dev/derive-from-collection.py, отдельной версии не ведём.

  Правило выдачи:
    товар в наличии + у него есть раздел ровно «Garage sale» (регистр важен).
    Это условие стоит под любыми фильтрами и не снимается никогда.
  Выбор пола ВСЕ / ЖЕНСКОЕ / МУЖСКОЕ (разделы «Женское» / «Мужское») — над строкой фильтров, как раньше.
  Категории в панели — только те типы вещей, что есть у вещей Garage sale выбранного пола
  (служебные разделы из NON_GARMENT не показываются). Внутри категорий «или», между полом и
  категориями «и».

  Порядок — «Сначала новые»: тем же запросом, каким штатный каталог /catalogy сортирует
  «Порядок: сперва новые» (sort[created]=desc в запросе к Tilda Store). Не по дате редактирования,
  не по UID. Дальше «Сначала дешевле» / «Сначала дороже» — на клиенте, при равных ценах порядок Tilda.

  Адрес: ?gender=women|men&category=<тип>&category=<ещё>&sort=price-asc|price-desc
  (всё необязательно; незнакомые значения игнорируются; одиночный category старых ссылок работает).
  Фильтры сбрасываются, пол остаётся.

  Конец выдачи (без бесконечной прокрутки, подвал сайта достижим): после последнего ряда —
  «Показано 16 вещей» (по выбранному разделу); если фильтры скрыли часть — «Найдено 5 из 16 вещей»;
  кнопка «Смотреть весь каталог» → /catalogy и
  «Вернуться к фильтрам ↑» (наверх, фокус на «Фильтры»). Виден, только когда в выдаче есть вещи.

  Состояния:
    загрузка — серые места под карточки, страница не прыгает;
    пусто    — «Здесь пока ничего нет.» (пол остаётся выбранным); если Garage sale пуст совсем —
               фраза и ссылка в каталог;
    ошибка   — то же, без технических слов. Страница не ломается никогда.

  Tilda отдаёт каталог только страницам на домене сайта (12-30.ru).
  Шапка страницы — отдельный блок T123 (components/home-hero/staging/2-header.html).

  Удаление: удалить блок T123. Глобальные стили сайта не затрагиваются.
-->
"""
out = HEADER + out[j + 4:]

# ---------- 2. CSS: заголовок и выбор пола вместо заголовка подборки ----------
i, j = between(out, "  /* Как заголовок подборки на главной", "  /* ---------- Строка «Фильтры")
HEAD_CSS = """  .s1230-cl__head {
    margin: 0 0 24px;
  }

  .s1230-cl__title {
    margin: 0;
    padding: 0;
    font-family: var(--s1230-cl-font-headline);
    font-size: 56px;
    font-weight: 500;
    line-height: 1;
    letter-spacing: 0.01em;
    text-transform: uppercase;
    color: var(--s1230-cl-text);
  }

  .s1230-cl__lead {
    max-width: 640px;
    margin: 16px 0 0;
    padding: 0;
    font-size: 17px;
    line-height: 1.5;
    color: var(--s1230-cl-body);
  }

  /* Выбор пола — текст с тонким подчёркиванием, как переключатели в hero */
  .s1230-cl__tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 32px;
    margin: 0;
  }

  .s1230-cl__tab {
    -webkit-appearance: none;
    appearance: none;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    font-family: var(--s1230-cl-font-headline);
    font-size: 20px;
    font-weight: 500;
    line-height: 1.2;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--s1230-cl-muted);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color 200ms ease;
  }

  .s1230-cl__tab:hover,
  .s1230-cl__tab.is-active {
    color: var(--s1230-cl-text);
  }

  .s1230-cl__tab.is-active {
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 8px;
  }

  .s1230-cl__tab:focus-visible {
    outline: 1px solid var(--s1230-cl-text);
    outline-offset: 4px;
  }

"""
out = out[:i] + HEAD_CSS + out[j:]
out = swap(out, "  .s1230-cl__head[hidden],\n", "  .s1230-cl__head[hidden],\n  .s1230-cl__tabs[hidden],\n")
out = swap(out, "    margin: -12px 0 12px;\n  }\n\n  /* Кнопки Tilda", "    margin: 0 0 12px;\n  }\n\n  /* Кнопки Tilda")

# мобильные правила заголовка
i, j = between(out, "    .s1230-cl__head {\n      margin-bottom: 28px;", "    .s1230-cl__bar {\n      gap: 0 20px;")
out = out[:i] + """    .s1230-cl__head {
      margin-bottom: 16px;
    }

    .s1230-cl__title {
      font-size: 40px;
    }

    .s1230-cl__lead {
      margin-top: 12px;
      font-size: 16px;
    }

    .s1230-cl__tabs {
      gap: 0 24px;
    }

    .s1230-cl__tab {
      font-size: 18px;
    }

""" + out[j:]
out = swap(out, "    .s1230-cl__bar {\n      gap: 0 20px;\n      margin: -8px 0 8px;", "    .s1230-cl__bar {\n      gap: 0 20px;\n      margin: 0 0 8px;")
out = swap(out, "    .s1230-cl__style {\n      font-size: 34px;\n    }", "    .s1230-cl__title {\n      font-size: 34px;\n    }\n\n    .s1230-cl__tabs {\n      column-gap: 16px;\n    }")

# ---------- 3. Разметка ----------
i, j = between(out, "  <!-- Заголовок: выбранные раздел и образ, из адреса -->", "  <!-- Строка управления")
out = out[:i] + """  <header class="s1230-cl__head">
    <h1 class="s1230-cl__title">Garage sale</h1>
    <p class="s1230-cl__lead">Новое не всегда должно быть новым.</p>
  </header>

  <!-- Выбор пола: показывается, когда вещи загрузились -->
  <div class="s1230-cl__tabs" role="group" aria-label="Раздел" hidden>
    <button class="s1230-cl__tab" type="button" data-gender="all">Все</button>
    <button class="s1230-cl__tab" type="button" data-gender="women">Женское</button>
    <button class="s1230-cl__tab" type="button" data-gender="men">Мужское</button>
  </div>

""" + out[j:]
out = swap(out, 'aria-label="Вещи подборки"', 'aria-label="Вещи Garage sale"')
out = swap(out, '<a class="s1230-cl__note-link" href="/">Вернуться на главную →</a>', '<a class="s1230-cl__note-link" href="/catalogy">Смотреть каталог →</a>')

# ---------- 4. Скрипт ----------
out = swap(out, "    var headEl = root.querySelector('.s1230-cl__head');\n    var genderEl = root.querySelector('.s1230-cl__gender');\n    var styleEl = root.querySelector('.s1230-cl__style');\n",
           "    var headEl = root.querySelector('.s1230-cl__head');\n    var tabsEl = root.querySelector('.s1230-cl__tabs');\n")
out = swap(out, "[headEl, barEl, chipsEl, emptyEl, gridEl, endEl, noteEl]", "[headEl, tabsEl, barEl, chipsEl, emptyEl, gridEl, endEl, noteEl]")

i, j = between(out, "    // Значения адреса → точные имена разделов Tilda", "    var EXCLUDED = 'Garage sale';")
out = out[:i] + """    // Значения адреса → точные имена разделов Tilda (регистр важен)
    var CATEGORY = 'Garage sale';   // точное имя раздела в Tilda, регистр важен
    var GENDERS = { women: 'Женское', men: 'Мужское' };
""" + out[j + len("    var EXCLUDED = 'Garage sale';   // у него своя страница\n"):]

out = swap(out, "    var items = [];          // вещи этой подборки — единственный источник для фильтров\n",
           "    var allItems = [];       // Garage sale в наличии — всё, что есть на странице\n    var items = [];          // они же для выбранного пола — единственный источник для фильтров\n    var gender = 'all';      // all | women | men\n")

# readState больше не нужен: пол читаем из адреса мягко
i, j = between(out, "    // Состояние берём из адреса; пустое", "    function showNote(text) {")
out = out[:i] + """    // Пол из адреса: незнакомое значение — «Все»
    function readGender() {
      try {
        var key = String(new URLSearchParams(window.location.search).get('gender') || '').toLowerCase();
        return GENDERS.hasOwnProperty(key) ? key : 'all';
      } catch (e) {
        return 'all';
      }
    }

""" + out[j:]

out = swap(out, "      barEl.hidden = true;\n      chipsEl.hidden = true;\n      emptyEl.hidden = true;\n      noteText.textContent = text;",
           "      barEl.hidden = true;\n      tabsEl.hidden = true;\n      chipsEl.hidden = true;\n      emptyEl.hidden = true;\n      noteText.textContent = text;")

# адрес: пол пишем и читаем
out = swap(out, "    // ---------- Адрес: gender и style заданы, остальное необязательно ----------", "    // ---------- Адрес: всё необязательно ----------")
out = swap(out, "        params.delete('sort');\n        FILTER_DEFS.forEach(function (def) { params.delete(def.key); });\n",
           "        params.delete('sort');\n        params.delete('gender');\n        FILTER_DEFS.forEach(function (def) { params.delete(def.key); });\n        if (gender !== 'all') params.set('gender', gender);\n")

# конец скрипта: инициализация
i, j = between(out, "    var state = readState();", "  })();\n</script>")
out = out[:i] + """    // Пол сменился: пересобираем вещи и варианты, то, чего в новом поле нет, из выбора уходит
    function setGender(next) {
      gender = next;
      var name = GENDERS[gender];
      items = allItems.filter(function (item) { return !name || item.categories.indexOf(name) !== -1; });
      optionCache = {};
    }

    function syncTabs() {
      [].forEach.call(tabsEl.querySelectorAll('[data-gender]'), function (button) {
        var on = button.getAttribute('data-gender') === gender;
        button.classList.toggle('is-active', on);
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    // Что показывать в строке управления для текущих вещей: одна вещь и один тип — выбирать не из чего
    function syncControls() {
      var canFilter = FILTER_DEFS.some(function (def) { return optionsOf(def).length > 1; });
      filtersBtn.hidden = !canFilter;
      sortBtn.hidden = items.length < 2;
      if (!canFilter) applied = emptyFilters();
      barEl.hidden = !canFilter && items.length < 2;
    }

    tabsEl.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('[data-gender]') : null;
      if (!button || !tabsEl.contains(button)) return;
      var next = button.getAttribute('data-gender');
      if (next === gender) return;
      setGender(next);
      FILTER_DEFS.forEach(function (def) {
        var known = optionsOf(def).map(function (option) { return option.value; });
        applied[def.key] = applied[def.key].filter(function (value) { return known.indexOf(value) !== -1; });
      });
      syncControls();
      syncTabs();
      writeUrl();
      render();
    });

    showStubs();

    loadProducts().then(function (products) {
      // в наличии + раздел Garage sale; пол и фильтры — поверх этого
      allItems = products.filter(function (item) {
        return item.available && !isNaN(item.price) && item.categories.indexOf(CATEGORY) !== -1;
      });
      if (!allItems.length) {
        showNote('Сейчас здесь пусто. Загляните в каталог — там тоже есть что посмотреть.');
        return;
      }
      setGender(readGender());
      readFilters();
      tabsEl.hidden = false;
      syncControls();
      syncTabs();
      render();
      restoreScroll();
    }).catch(function () {
      showNote('Вещи не загрузились. Обновите страницу или откройте каталог.');
    });
""" + out[j:]

# ---------- 5. Конец выдачи: у Garage sale только каталог и возврат к фильтрам ----------
# Навигация по образам (WOMEN / MEN, CASUAL…) есть только у /collection. Счётчик общий.
out, n_html = re.subn(r"    <!-- only-collection-start -->\n.*?    <!-- only-collection-end -->\n", "", out, flags=re.S)
out, n_css = re.subn(r"  /\* only-collection-start \*/\n.*?  /\* only-collection-end \*/\n\n?", "", out, flags=re.S)
assert n_html == 1 and n_css == 2, (n_html, n_css)
i, j = between(out, "    // only-collection-start\n", "    // only-collection-end\n")
out = out[:i] + "    function renderEnd(shown) {\n      endEl.hidden = !shown;\n      if (shown) renderEndCount(shown);\n    }\n" + out[j + len("    // only-collection-end\n"):]
out = swap(out, "    var allProducts = [];    // весь каталог: по нему видно, в каких других образах есть вещи\n", "")
out = swap(out, "  .s1230-cl__end-nav[hidden],\n", "")
out = swap(out, "    .s1230-cl__end-gender,\n    .s1230-cl__end-look,\n", "")

out = out.replace("s1230-cl", "s1230-gs")
(ROOT / "garage-sale" / "staging" / "2-garage-sale.html").write_text(out, encoding="utf-8")
print("2-garage-sale.html собран:", len(out), "байт")
