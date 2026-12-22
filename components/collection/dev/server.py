#!/usr/bin/env python3
"""
ТОЛЬКО ДЛЯ ЛОКАЛЬНОЙ РАЗРАБОТКИ. В Tilda не вставляется.

Tilda отдаёт каталог только страницам с домена 12-30.ru, поэтому локальная страница не может
спросить его напрямую. Этот сервер раздаёт папку проекта и на запрос /tilda-api/getproductslist/
берёт ЖИВОЙ каталог у Tilda на стороне сервера (обычный запрос, без подмены данных).

Для просмотра ссылки с сайта работают и локально: /collection и /garage-sale открывают локальные
превью, «/» и /homepage — главную, /catalogy — пометку, что штатный каталог Tilda есть только на сайте.

Запуск из корня проекта:
    python3 components/collection/dev/server.py [порт]     # по умолчанию 8124
"""
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

TILDA = "https://store.tildaapi.com/api/getproductslist/"


# адрес сайта → локальное превью (только для просмотра)
ROUTES = {
    "/": "/components/home-hero/index.html",
    "/homepage": "/components/home-hero/index.html",
    "/collection": "/components/collection/index.html",
    "/garage-sale": "/components/garage-sale/index.html",
}
CATALOG_NOTE = (
    "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
    "<body style='font:16px/1.5 Inter,Arial,sans-serif;margin:40px 16px;max-width:520px'>"
    "<p>Здесь штатный каталог Tilda <b>/catalogy</b>: в локальном превью его нет, он есть только на сайте.</p>"
    "<p><a href='javascript:history.back()'>← Назад</a></p></body>"
).encode("utf-8")


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        route, _, query = self.path.partition("?")
        if route.rstrip("/") == "/catalogy" or route.startswith("/catalogy/"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(CATALOG_NOTE)
            return
        if route in ROUTES:
            self.path = ROUTES[route] + ("?" + query if query else "")
        if self.path.startswith("/tilda-api/getproductslist/"):
            query = self.path.split("?", 1)[1] if "?" in self.path else ""
            try:
                with urllib.request.urlopen(TILDA + "?" + query, timeout=30) as r:
                    body, status = r.read(), r.status
            except urllib.error.HTTPError as e:
                body, status = e.read(), e.code
            except Exception as e:  # noqa: BLE001
                body, status = str(e).encode(), 502
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8124
    print(f"http://127.0.0.1:{port}/components/collection/index.html?gender=women&style=casual")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
