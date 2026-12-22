#!/usr/bin/env python3
"""
ТОЛЬКО ДЛЯ ЛОКАЛЬНОЙ РАЗРАБОТКИ. В Tilda не вставляется.

Tilda отдаёт каталог только страницам с домена 12-30.ru, поэтому локальная страница не может
спросить его напрямую. Этот сервер раздаёт папку проекта и на запрос /tilda-api/getproductslist/
берёт ЖИВОЙ каталог у Tilda на стороне сервера (обычный запрос, без подмены данных).

Запуск из корня проекта:
    python3 components/collection/dev/server.py [порт]     # по умолчанию 8124
"""
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

TILDA = "https://store.tildaapi.com/api/getproductslist/"


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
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
