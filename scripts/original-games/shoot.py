#!/usr/bin/env python3
"""
원작 게임 1~3번 화면 검수 — 빌드 결과(dist/)를 로컬로 서빙해 찍고 콘솔 오류를 셉니다.

  python3 scripts/original-games/shoot.py            # 셔터·찻집·캐리어
  python3 scripts/original-games/shoot.py shutter    # 하나만

만드는 파일
  browser/original-<게임>-start.png     시작 화면
  browser/original-<게임>-play.png      플레이 중
  browser/original-<게임>-mobile.png    휴대폰 폭(390) 플레이 중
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
PORT = int(os.environ.get("QG_PORT_OG", "8167"))
SERVE_ROOT = pathlib.Path("/tmp/qg-original-serve")
BASE = "/quoguri-blog"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)

GAMES = {
    "shutter": "/play/shutter/",
    "teahouse": "/play/teahouse/",
    "packing": "/play/packing/",
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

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
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def act_shutter(page):
    """뷰파인더를 피사체로 끌고 가 초점을 채운 뒤 찰칵 (세 번)"""
    box = page.locator(".game-canvas-wrap").first
    for _ in range(3):
        rect = box.bounding_box()
        state = page.evaluate("() => { const c = document.querySelector('[data-game-canvas]'); const s = c.__quoguri.getState(); const t = s.target; return t ? { x: t.x, y: t.y } : null; }")
        if not state:
            page.wait_for_timeout(700)
            continue
        # 피사체를 계속 따라가며 초점을 채웁니다 (사람이 마우스로 쫓는 것과 같게)
        for _step in range(24):
            rect = box.bounding_box()
            pos = page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); const t = s.target; return t ? { x: t.x, y: t.y } : null; }")
            if not pos:
                break
            page.mouse.move(rect["x"] + (pos["x"] / 960) * rect["width"], rect["y"] + (pos["y"] / 600) * rect["height"])
            page.wait_for_timeout(80)
        page.click("[data-og-shutter]")
        page.wait_for_timeout(1200)


def act_teahouse(page):
    """손님 셋이 주문표를 들고 기다리는 장면 (서빙은 따로 확인)"""
    page.wait_for_timeout(10000)
    result = page.evaluate(
        """() => {
          const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
          return { guests: s.guests.length, waiting: s.guests.filter(g => g.state === 'waiting').length };
        }"""
    )
    print(f"      손님 {result['guests']}명 · 기다리는 중 {result['waiting']}명")
    # 한 잔 서빙이 실제로 점수를 올리는지 확인 (화면에는 기다리는 손님을 남겨 둡니다)
    order = page.evaluate(
        "() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); const g = s.guests.filter(g => g.state === 'waiting').pop(); return g ? g.order.slice() : []; }"
    )
    if order:
        for idx in order:
            page.evaluate(f"() => document.querySelector('[data-game-canvas]').__quoguri.addIngredient({idx})")
            page.wait_for_timeout(120)
        before = page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().score")
        page.click("[data-og-serve]")
        page.wait_for_timeout(900)
        after = page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().score")
        print(f"      서빙 점수 {before} → {after}")


def act_packing(page):
    """첫 조각을 집어 격자 왼쪽 위로 끌어 놓기"""
    box = page.locator(".game-canvas-wrap").first
    rect = box.bounding_box()
    state = page.evaluate(
        "() => { const c = document.querySelector('[data-game-canvas]'); const s = c.__quoguri.getState(); const p = s.tray; if (!p) return null; return { tray: s.trayRect || { x: 700, y: 470, w: 180, h: 90 }, cells: p.cells }; }"
    )
    if not state:
        return
    tray = state["tray"]
    page.mouse.move(rect["x"] + (tray["x"] / 960) * rect["width"], rect["y"] + (tray["y"] / 600) * rect["height"])
    page.mouse.down()
    page.mouse.move(rect["x"] + (0.22 * rect["width"]), rect["y"] + (0.32 * rect["height"]), steps=12)
    page.wait_for_timeout(300)
    page.mouse.up()
    page.wait_for_timeout(500)

    # 정답 보기 화면도 한 장 남깁니다
    page.click("[data-og-hint]")
    page.wait_for_timeout(500)
    page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "original-packing-hint.png"), timeout=60000)
    page.wait_for_timeout(2400)


ACTIONS = {"shutter": act_shutter, "teahouse": act_teahouse, "packing": act_packing}


def open_page(browser, key: str, mobile: bool, messages: list[str]):
    page = browser.new_page(
        viewport={"width": 390 if mobile else 1280, "height": 820 if mobile else 900},
        device_scale_factor=1,
    )
    page.on("console", lambda m: messages.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: messages.append(f"[pageerror] {e}"))
    for attempt in range(4):
        try:
            page.goto(f"http://127.0.0.1:{PORT}{BASE}{GAMES[key]}", wait_until="load", timeout=45000)
            return page
        except Exception as exc:  # 자원이 빠듯해 잠깐 실패하면 쉬었다 다시
            print(f"      (재시도 {attempt + 1}) {str(exc)[:80]}")
            time.sleep(12)
    raise RuntimeError(f"{key} 페이지를 열지 못했습니다")


def shoot(key: str, mobile: bool = False, action: bool = True) -> int:
    messages: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = open_page(browser, key, mobile, messages)
        page.wait_for_timeout(1200)
        target = page.locator(".game-canvas-wrap").first
        if not mobile:
            target.screenshot(path=str(OUT / f"original-{key}-start.png"), timeout=60000)
        page.wait_for_function(
            "() => { const c = document.querySelector('[data-game-canvas]'); return c && c.__quoguri; }",
            timeout=30000,
        )
        page.wait_for_timeout(600)
        page.click("[data-game-start]")
        page.wait_for_timeout(1600)
        if action:
            ACTIONS[key](page)
            page.wait_for_timeout(600)
        name = f"original-{key}-play{' -mobile' if mobile else ''}.png".replace(" -", "-")
        target.screenshot(path=str(OUT / name), timeout=60000)
        if not mobile:
            # 결과 패널 확인 — 남은 시간을 거의 0으로 만들어 종료 화면을 띄웁니다
            page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); s.time = 0.05; }")
            page.wait_for_timeout(1100)
            page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / f"original-{key}-result.png"), timeout=60000)
        browser.close()

    # 헤드리스 컨테이너에는 사운드 장치가 없어 WebAudio가 경고를 띄웁니다.
    # 코드 오류가 아니라 환경 제약이라 따로 세고, 판정에서는 뺍니다.
    audio_noise = [m for m in messages if "AudioContext encountered an error" in m]
    errors = [
        m
        for m in messages
        if (m.startswith("[error]") or m.startswith("[pageerror]")) and m not in audio_noise
    ]
    print(f"  {'✗' if errors else '✓'} {GAMES[key]:<16} 오류 {len(errors)} · 오디오장치 경고 {len(audio_noise)}")
    for line in messages[:8]:
        print(f"      {line[:200]}")
    return len(errors)


def main() -> int:
    keys = [arg for arg in sys.argv[1:] if arg in GAMES] or list(GAMES)
    serve()
    print("원작 게임 화면 검수")
    errors = 0
    for key in keys:
        for _attempt in range(3):
            try:
                errors += shoot(key)
                break
            except Exception as exc:
                print(f"      (다시 시도) {str(exc)[:90]}")
                time.sleep(10)
        for _attempt in range(3):
            try:
                errors += shoot(key, mobile=True)
                break
            except Exception as exc:
                print(f"      (다시 시도) {str(exc)[:90]}")
                time.sleep(10)
    print(f"\n{'✗ 콘솔 오류 ' + str(errors) + '건' if errors else '✓ 콘솔 오류 0건'}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
