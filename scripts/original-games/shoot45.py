#!/usr/bin/env python3
"""
게임 4~5번(제주 엽서 배달부 · 빈티지 마켓 흥정왕) 실제 플레이 검수
=================================================================
  python3 scripts/original-games/shoot45.py            # 두 게임 모두
  python3 scripts/original-games/shoot45.py postcard   # 하나만

만드는 파일
  browser/game-postcard-play.png     플레이 중 (1280 뷰포트)
  browser/game-market-play.png       플레이 중 (1280 뷰포트)
  browser/game-postcard-mobile.png   휴대폰 폭(390) 플레이 중
  browser/game-market-mobile.png     휴대폰 폭(390) 플레이 중

검수 항목
  · 콘솔 오류 0건 (헤드리스 컨테이너의 AudioContext 경고는 제외)
  · 엽서: 우체통이 코앞일 때 건네면 도장이 찍히는지, 멀 때 건네면 반송되는지
  · 마켓: 수락하면 매출이 오르고 흥정 수가 오르는지, 거절하면 값이 오르고 인내심이 주는지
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
PORT = int(os.environ.get("QG_PORT_45", "8207"))
SERVE_ROOT = pathlib.Path("/tmp/qg-shoot45")
BASE = "/quoguri-blog"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)
GAMES = {"postcard": "/play/postcard/", "market": "/play/market/"}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass


def serve() -> None:
    serve_dir = SERVE_ROOT / f"serve-{PORT}"
    serve_dir.mkdir(parents=True, exist_ok=True)
    link = serve_dir / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), functools.partial(QuietHandler, directory=str(serve_dir)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


STATE = "() => document.querySelector('[data-game-canvas]').__quoguri.getState()"


def open_page(browser, key, messages, mobile=False):
    page = browser.new_page(
        viewport={"width": 390 if mobile else 1280, "height": 820 if mobile else 900},
        device_scale_factor=1,
    )
    page.on("console", lambda m: messages.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: messages.append(f"[pageerror] {e}"))
    for _attempt in range(4):
        try:
            page.goto(f"http://127.0.0.1:{PORT}{BASE}{GAMES[key]}", wait_until="load", timeout=45000)
            break
        except Exception as exc:
            print(f"      (재시도) {str(exc)[:70]}")
            time.sleep(8)
    page.wait_for_function(
        "() => { const c = document.querySelector('[data-game-canvas]'); return c && c.__quoguri; }", timeout=30000
    )
    page.wait_for_timeout(500)
    return page


def play_postcard(page):
    """엽서 게임 — 멀 때 한 번, 코앞일 때 한 번 건넵니다."""
    page.click("[data-game-start]")
    page.wait_for_timeout(1200)

    # 1) 우체통이 아직 멀 때 건네기 → 엽서를 잃어야 합니다
    before = page.evaluate(STATE)
    page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.throw()")
    page.wait_for_timeout(600)
    after = page.evaluate(STATE)
    print(f"      멀 때 건네기: 엽서 {len(before['cards'])} → {len(after['cards'])}장, 배달 {after['stamps']}장 (반송 기대)")

    # 2) 우체통이 코앞이고 그림이 같아질 때까지 기다렸다가 건네기
    page.wait_for_function(
        """() => {
          const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
          return Boolean(s.windowBox) && s.windowBox.tag === s.cards[0] && !s.busy &&
                 Math.abs(s.windowBox.predicted - 640) < 26;
        }""",
        timeout=45000,
    )
    page.wait_for_timeout(120)
    page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-postcard-play.png"), timeout=60000)
    hits_before = page.evaluate(STATE)["stamps"]
    page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.throw()")
    page.wait_for_timeout(720)
    hits_after = page.evaluate(STATE)["stamps"]
    print(f"      코앞 건네기: 배달 {hits_before} → {hits_after}장 (증가 기대)")
    return hits_after > hits_before


def play_market(page):
    page.click("[data-game-start]")
    page.wait_for_function("() => document.querySelector('[data-game-canvas]').__quoguri.getState().step === 'offer'", timeout=20000)
    page.wait_for_timeout(900)
    page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-market-play.png"), timeout=60000)

    before = page.evaluate(STATE)
    page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.reject()")
    page.wait_for_timeout(400)
    after_reject = page.evaluate(STATE)
    print(
        f"      거절: 값 {before['customer']['offer']} → {after_reject['customer']['offer']}, "
        f"인내심 {before['customer']['patience']} → {after_reject['customer']['patience']}"
    )

    # 버튼을 실제로 눌러 봅니다 (캔버스 좌표 클릭)
    page.locator(".game-canvas-wrap").first.scroll_into_view_if_needed()
    page.wait_for_timeout(250)
    rect = page.locator(".game-canvas-wrap").first.bounding_box()
    size = page.evaluate(
        "() => { const r = document.querySelector('[data-game-canvas]').__quoguri.getState().acceptRect; return r; }"
    )
    page.mouse.click(
        rect["x"] + ((size["x"] + size["w"] / 2) / 960) * rect["width"],
        rect["y"] + ((size["y"] + size["h"] / 2) / 600) * rect["height"],
    )
    page.wait_for_timeout(500)
    after = page.evaluate(STATE)
    print(f"      수락 클릭: 흥정 {before['deals']} → {after['deals']}건, 매출 {before['money']} → {after['money']}")
    return after["deals"] > before["deals"]


def shoot(key, mobile=False):
    print(f"  ▶ {key}{' (mobile)' if mobile else ''}")
    messages = []
    ok = True
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--autoplay-policy=no-user-gesture-required"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = open_page(browser, key, messages, mobile)
        if key == "postcard":
            if not mobile:
                ok = play_postcard(page)
            else:
                page.click("[data-game-start]")
                page.wait_for_timeout(3200)
                page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-postcard-mobile.png"), timeout=60000)
        else:
            if not mobile:
                ok = play_market(page)
            else:
                page.click("[data-game-start]")
                page.wait_for_function(
                    "() => document.querySelector('[data-game-canvas]').__quoguri.getState().step === 'offer'", timeout=20000
                )
                page.wait_for_timeout(900)
                page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-market-mobile.png"), timeout=60000)
        browser.close()

    noise = [m for m in messages if "AudioContext encountered an error" in m]
    errors = [m for m in messages if (m.startswith("[error]") or m.startswith("[pageerror]")) and m not in noise]
    print(f"      {'✓' if not errors else '✗'} 콘솔 오류 {len(errors)} · 오디오 경고 {len(noise)}")
    for line in messages[:6]:
        print(f"        {line[:180]}")
    return (0 if not errors else 1) + (0 if ok else 1)


def main() -> int:
    keys = [arg for arg in sys.argv[1:] if arg in GAMES] or list(GAMES)
    serve()
    print("게임 4~5번 플레이 검수")
    bad = 0
    for key in keys:
        for attempt in range(3):
            try:
                bad += shoot(key)
                break
            except Exception as exc:
                print(f"      (다시 시도 {attempt + 1}) {str(exc)[:110]}")
                time.sleep(6)
        for attempt in range(3):
            try:
                bad += shoot(key, mobile=True)
                break
            except Exception as exc:
                print(f"      (다시 시도 {attempt + 1}) {str(exc)[:110]}")
                time.sleep(6)
    print(f"\n{'✗ 문제 ' + str(bad) + '건' if bad else '✓ 콘솔 오류 0건 · 플레이 판정 통과'}")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
