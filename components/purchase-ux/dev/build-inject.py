#!/usr/bin/env python3
"""Собирает dev/inject.js из purchase-ux.html: один скрипт, который можно вставить в консоль браузера
на странице https://12-30.ru/ и посмотреть прототип на живых данных. Только в этой вкладке, сайт не меняется;
после перезагрузки страницы всё возвращается как было."""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'purchase-ux.html'), encoding='utf-8').read()
css = re.search(r'<style>([\s\S]*?)</style>', src).group(1)
js = re.search(r'<script>([\s\S]*?)</script>', src).group(1)
out = ("// 12:30 purchase-ux: ПРЕВЬЮ в этой вкладке. Вставьте в консоль на https://12-30.ru/catalogy (режим телефона, 390 px).\n"
       "// Сайт и настройки Tilda не меняются; обновите страницу — всё вернётся как было.\n"
       "(function () {\n  if (document.getElementById('s1230-pux-preview-style')) return;\n"
       "  var style = document.createElement('style');\n  style.id = 's1230-pux-preview-style';\n"
       "  style.textContent = " + json.dumps(css, ensure_ascii=False) + ";\n  document.head.appendChild(style);\n})();\n" + js.strip('\n') + "\n")
open(os.path.join(here, 'inject.js'), 'w', encoding='utf-8').write(out)
print('inject.js', len(out), 'знаков')
