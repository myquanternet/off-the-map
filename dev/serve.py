#!/usr/bin/env python3
"""Serve the game on this computer with the stand-in runtime (dev/mock-claude.js) added to the page.

    python3 dev/serve.py            then open http://localhost:8000/en/  or  /he/
    python3 dev/serve.py 9000       to use another port

Add ?as=u2 to the address to play as a second player in another tab.
Nothing leaves this computer: the AI is a fake with fixed predictions, and the data stays in the browser.
"""
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TAG = '<script src="/dev/mock-claude.js"></script>'


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        path = self.path.split('?')[0].split('#')[0]
        if path in ('/', ''):
            self.send_response(302)
            self.send_header('Location', '/en/')
            self.end_headers()
            return
        if path in ('/en/', '/he/', '/en/index.html', '/he/index.html'):
            page = (ROOT / path.strip('/').split('/')[0] / 'index.html').read_text(encoding='utf-8')
            body = page.replace('<body>', '<body>' + TAG, 1).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f'Off the map, local copy: http://localhost:{port}/en/  (Hebrew: /he/)')
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
