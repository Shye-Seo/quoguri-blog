#!/usr/bin/env python3
"""
원작 게임 한 장면만 빠르게 확인하는 도구 (자원이 빠듯할 때)

  python3 scripts/original-games/verify.py packing hint
  python3 scripts/original-games/verify.py shutter play
  python3 scripts/original-games/verify.py teahouse play
"""

import functools
import http.server
import os
import pathlib
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "browser"
PORT = int(os.environ.get("QG_PORT_OG", "8168"))
SERVE_ROOT = pathlib.Path("/tmp/qg-original-serve2")
BASE = "/quoguri-blog"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)
GAMES = {"shutter": "/play/shutter/", "teahouse": "/play/teahouse/", "packing": "/play/packing/"}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass


def serve():
    SERVE_ROOT.mkdir(parents=True, exist_ok=True)
    link = SERVE_ROOT / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(QuietHandler, directory=str(SERVE_ROOT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


def main() -> int:
    game = sys.argv[1] if len(sys.argv) > 1 else "shutter"
    scene = sys.argv[2] if len(sys.argv) > 2 else "play"
    if game not in GAMES:
        print("게임 이름: shutter / teahouse / packing")
        return 1
    serve()
    messages = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("console", lambda m: messages.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: messages.append(f"[pageerror] {e}"))
        for attempt in range(4):
            try:
                page.goto(f"http://127.0.0.1:{PORT}{BASE}{GAMES[game]}", wait_until="load", timeout=45000)
                break
            except Exception as exc:
                print("재시도", str(exc)[:70])
                time.sleep(8)
        page.wait_for_function("() => document.querySelector('[data-game-canvas]')?.__quoguri", timeout=30000)
        page.wait_for_timeout(600)
        page.click("[data-game-start]")
        page.wait_for_timeout(1200)

        box = page.locator(".game-canvas-wrap").first
        if game == "packing" and scene == "hint":
            page.click("[data-og-hint]")
            page.wait_for_timeout(700)
        elif game == "packing" and scene == "rotate":
            page.click("[data-og-rotate]")
            page.wait_for_timeout(500)
        elif game == "teahouse":
            page.wait_for_timeout(9000)
        elif game == "shutter":
            for _ in range(3):
                rect = box.bounding_box()
                pos = page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); const t = s.target; return t ? { x: t.x, y: t.y } : null; }")
                if not pos:
                    page.wait_for_timeout(600)
                    continue
                for _step in range(22):
                    rect = box.bounding_box()
                    pos = page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); const t = s.target; return t ? { x: t.x, y: t.y } : null; }")
                    if not pos:
                        break
                    page.mouse.move(rect["x"] + (pos["x"] / 960) * rect["width"], rect["y"] + (pos["y"] / 600) * rect["height"])
                    page.wait_for_timeout(80)
                page.click("[data-og-shutter]")
                page.wait_for_timeout(1100)

        page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / f"original-{game}-{scene}.png"), timeout=60000)
        if scene == "play":
            page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); s.time = 0.05; }")
            page.wait_for_timeout(1200)
            page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / f"original-{game}-result.png"), timeout=60000)
        errors = [m for m in messages if m.startswith("[error]") or m.startswith("[pageerror]")]
        print(f"{'✗' if errors else '✓'} {game} {scene} · 오류 {len(errors)}")
        for line in messages[:5]:
            print("   ", line[:150])
        browser.close()
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
