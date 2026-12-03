#!/usr/bin/env python3
"""
쿼구리 블로그 화면 검수 — 빌드 결과(dist/)를 로컬로 서빙해 찍고 콘솔 오류를 셉니다.

  python3 scripts/shoot-play.py             # 홈 상단·글 목록·/play/ 허브·게임 3종
  python3 scripts/shoot-play.py home hub    # 고른 것만

만드는 파일 (프로젝트 기준)
  browser/push-home-top.png     홈 상단 (데스크톱)
  browser/push-home-mobile.png  홈 상단 (390px)
  browser/push-lab.png          글 목록
  browser/push-play-hub.png     /play/ 허브
  browser/push-game-<slug>.png  게임 시작 화면

콘솔 오류나 페이지 예외가 하나라도 있으면 종료 코드 1로 끝납니다.
메모리가 빠듯한 환경이라 화면마다 브라우저를 새로 엽니다.
"""
import functools
import http.server
import os
import pathlib
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "browser"
PORT = int(os.environ.get("QG_PORT", "8166"))
SERVE_ROOT = pathlib.Path("/tmp/qg-play-serve")
BASE = "/quoguri-blog"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)

GAME_KEYS = {"outing", "potion", "snack"}

PAGES = {
    "home": ("/", "push-home-top.png"),
    "game": ("/game/", "push-game-showcase.png"),
    "lab": ("/lab/", "push-lab.png"),
    "hub": ("/play/", "push-play-hub.png"),
    "outing": ("/play/outing/", "push-game-outing.png"),
    "potion": ("/play/potion/", "push-game-potion.png"),
    "snack": ("/play/snack/", "push-game-snack.png"),
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass


def serve() -> socketserver.TCPServer:
    SERVE_ROOT.mkdir(parents=True, exist_ok=True)
    link = SERVE_ROOT / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    handler = functools.partial(QuietHandler, directory=str(SERVE_ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.ThreadingTCPServer.request_queue_size = 64
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def shoot(key: str, *, mobile: bool = False, full: bool = False) -> int:
    path, name = PAGES[key]
    play = key in GAME_KEYS
    if mobile:
        name = name.replace(".png", "-mobile.png")
    if full:
        name = name.replace(".png", "-full.png")
    messages = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=["--no-sandbox", "--mute-audio", "--disable-dev-shm-usage", "--disable-gpu"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = browser.new_page(
            viewport={"width": 390 if mobile else 1320, "height": 844 if mobile else 900},
            device_scale_factor=2,
        )
        page.on("console", lambda m: messages.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: messages.append(f"[pageerror] {e}"))
        page.goto(f"http://127.0.0.1:{PORT}{BASE}{path}", wait_until="load")
        page.wait_for_timeout(1400)
        if play:
            page.wait_for_function(
                "() => { const c = document.querySelector('[data-game-canvas]'); return c && c.__quoguri; }",
                timeout=30000,
            )
            page.wait_for_timeout(1000)
            page.click("[data-game-start]")
            page.wait_for_timeout(2400)
            target = page.locator(".game-canvas-wrap").first
        else:
            target = page
        OUT.mkdir(parents=True, exist_ok=True)
        out = OUT / name
        if full:
            page.screenshot(path=str(out), full_page=True)
        else:
            target.screenshot(path=str(out))
        browser.close()

    errors = [m for m in messages if m.startswith("[error]") or m.startswith("[pageerror]")]
    print(f"  {'✗' if errors else '✓'} {path:<16} {out.relative_to(ROOT)}  오류 {len(errors)}")
    for line in messages[:6]:
        print(f"      {line[:180]}")
    return len(errors)


def main() -> int:
    keys = [arg for arg in sys.argv[1:] if arg in PAGES] or list(PAGES)
    serve()
    print("화면 검수")
    errors = 0
    for key in keys:
        errors += shoot(key)
        if key == "home":
            errors += shoot("home", mobile=True)
            errors += shoot("home", full=True)
    print(f"\n{'✗ 콘솔 오류 ' + str(errors) + '건' if errors else '✓ 콘솔 오류 0건'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
