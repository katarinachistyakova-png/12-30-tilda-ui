#!/usr/bin/env python3
"""
Собирает локальную components/home-hero/index.html для просмотра главной так, как она стоит на сайте:
глобальная шапка (components/global-header/staging/header.html) + hero с подборкой
(staging/3-hero.html) + подвал (components/footer/index.html). Блок данных блогеров НЕ подключается:
на сайте его пока нет, блок блогеров скрыт. Каталог — живой, через components/collection/dev/server.py.
Сам staging не меняется — именно он вставляется в Tilda.

    python3 components/home-hero/dev/build-index.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # components/home-hero
COMP = ROOT.parent
hero = (ROOT / "staging" / "3-hero.html").read_text(encoding="utf-8")
header = (COMP / "global-header" / "staging" / "header.html").read_text(encoding="utf-8")
footer = (COMP / "footer" / "index.html").read_text(encoding="utf-8")

HEAD = """<!doctype html>
<meta charset="utf-8">
<!-- ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА. Перед вставкой в Tilda удалить: там шрифты уже подключены,
     а отступы body задаёт сама Tilda. Каталог — живой, через components/collection/dev/server.py. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Oswald:wght@400;500&display=swap" rel="stylesheet">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0; }</style>
<meta name="s1230-dev-catalog" content="/tilda-api/getproductslist/">
<!-- /ТОЛЬКО ДЛЯ ЛОКАЛЬНОГО ПРОСМОТРА -->
"""
out = HEAD + "\n<!-- шапка сайта (глобальная) -->\n" + header + "\n<!-- hero и подборка -->\n" + hero + "\n<!-- подвал сайта (глобальный) -->\n" + footer
(ROOT / "index.html").write_text(out, encoding="utf-8")
print("index.html собран:", len(out), "байт")
