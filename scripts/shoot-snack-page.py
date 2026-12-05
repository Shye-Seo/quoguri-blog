#!/usr/bin/env python3
"""간식가게 — 페이지 전체(테두리·단추 포함) 스크린샷. 캔버스 밖 UI까지 확인용."""
import functools
import http.server
import os
import pathlib
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / 'upgrade-v1' / '_tmp' / 'dist-snack'
OUT = ROOT / 'upgrade-v1'
SERVE = pathlib.Path('/tmp/qg-serve-snack')
PORT = 8127
BASE = '/quoguri-blog'
CHROME = pathlib.Path('/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome')
SHELL = pathlib.Path('/workspace/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell')
LIB = ':'.join(['/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu', '/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu'])


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    SERVE.mkdir(parents=True, exist_ok=True)
    link = SERVE / 'quoguri-blog'
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(Q, directory=str(SERVE)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    httpd = serve()
    errors = []
    with sync_playwright() as p:
        browser = None
        for attempt in range(4):
            try:
                b = SHELL if attempt % 2 else CHROME
                browser = p.chromium.launch(executable_path=str(b if b.exists() else CHROME),
                                            args=['--no-sandbox', '--font-render-hinting=none', '--disable-gpu',
                                                  '--disable-dev-shm-usage', '--single-process', '--no-zygote'],
                                            env={**os.environ, 'LD_LIBRARY_PATH': LIB})
                break
            except Exception as exc:
                print('retry', attempt, exc, flush=True)
                time.sleep(5)
        page = browser.new_page(viewport={'width': 1280, 'height': 1200}, device_scale_factor=2)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{PORT}{BASE}/game/quoguri-snack-shop/', wait_until='load')
        page.wait_for_timeout(900)
        page.click('[data-game-start]')
        page.wait_for_timeout(2200)
        wrap = page.locator('.game-canvas-wrap').first
        wrap.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        wrap.screenshot(path=str(OUT / 'verify-snack-page.png'))
        print('saved', OUT / 'verify-snack-page.png', flush=True)
        browser.close()
    httpd.shutdown()
    print('errors:', errors or 'none')


if __name__ == '__main__':
    raise SystemExit(main())
