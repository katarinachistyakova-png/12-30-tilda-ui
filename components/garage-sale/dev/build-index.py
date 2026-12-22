#!/usr/bin/env python3
"""
Собирает локальную components/garage-sale/index.html из staging/2-garage-sale.html:
добавляет блок «только для локального просмотра» (шрифты, поля body, подвал сайта, адрес каталога через
dev/server.py). Сам staging не меняется — именно он вставляется в Tilda.

    python3 components/garage-sale/dev/build-index.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / "staging" / "2-garage-sale.html").read_text(encoding="utf-8")

HEADER = """
<meta charset="utf-8">
<!-- ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА. Перед вставкой в Tilda удалить: там шрифты
     уже подключены, а отступы body задаёт сама Tilda. Каталог — живой, через
     dev/server.py коллекции (python3 components/collection/dev/server.py), порт 8124. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Oswald:wght@400;500&display=swap" rel="stylesheet">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0; }</style>
<meta name="s1230-dev-catalog" content="/tilda-api/getproductslist/">
<!-- /ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА -->
"""

HOOK_AFTER = "      function hasMore(data, slice) { return data.nextslice && slice < 10; }\n"
HOOK = """      // dev-start — ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА: тот же запрос, но через локальный сервер
      var dev = document.querySelector('meta[name="s1230-dev-catalog"]');
      if (dev) {
        var realUrl = pageUrl;
        pageUrl = function (slice) { return dev.getAttribute('content') + '?' + realUrl(slice).split('?')[1]; };
      }
      // dev-end
"""
assert HOOK_AFTER in src, "не нашёл место для dev-блока"
marker = "</style>\n"
head_end = src.index("-->\n") + 4          # после вступительного комментария
out = src[:head_end] + HEADER + src[head_end:]
out = out.replace(HOOK_AFTER, HOOK_AFTER + HOOK, 1)
# Для приёмки: подвал сайта под выдачей, чтобы видеть, куда ведёт её конец (в Tilda подвал глобальный).
footer = (ROOT.parent / "footer" / "index.html").read_text(encoding="utf-8")
out = out + "\n<!-- ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА: подвал сайта (в Tilda он глобальный, в блок не входит) -->\n" + footer
(ROOT / "index.html").write_text(out, encoding="utf-8")
print("index.html собран:", len(out), "байт")
