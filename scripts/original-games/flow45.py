#!/usr/bin/env python3
"""게임 4~5번 끝까지 돌려 보기 — 시작·일시정지·결과 패널·소리 단추 확인"""

import functools
import http.server
import os
import pathlib
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/workspace/work/quoguri-blog-redesign")
DIST = ROOT / "dist"
OUT = ROOT / "browser"
PORT = 8221
SERVE = pathlib.Path("/workspace/browser/tmpcmp/.serve") / f"e{PORT}"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)


class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *a):
        pass


def serve():
    SERVE.mkdir(parents=True, exist_ok=True)
    link = SERVE / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    socketserverable = socketserver.TCPServer
    socketserverable.allow_reuse_address = True
    httpd = socketserverable(("127.0.0.1", PORT), functools.partial(H, directory=str(SERVE)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


STATE = "() => document.querySelector('[data-game-canvas]').__quoguri.getState()"
VISIBLE = "(sel) => { const n = document.querySelector(sel); return n ? !n.hidden && n.offsetParent !== null : false; }"


def main():
    serve()
    problems = []
    msgs = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB},
        )

        # ── 엽서: 시작 → 일시정지 → 78초 끝 → 결과 패널
        page = browser.new_page(viewport={"width": 1280, "height": 950})
        page.on("console", lambda m: msgs.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: msgs.append(f"[pageerror] {e}"))
        page.goto(f"http://127.0.0.1:{PORT}/quoguri-blog/play/postcard/", wait_until="load", timeout=45000)
        page.wait_for_function("() => document.querySelector('[data-game-canvas]').__quoguri", timeout=30000)
        page.locator(".game-canvas-wrap").first.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-postcard-start.png"), timeout=60000)
        page.click("[data-game-start]")
        page.wait_for_timeout(700)
        page.click("[data-game-pause]")
        page.wait_for_timeout(300)
        paused = page.evaluate(STATE)["phase"]
        page.click("[data-game-resume]")
        page.wait_for_timeout(300)
        resumed = page.evaluate(STATE)["phase"]
        print(f"  엽서 일시정지 {paused} → 재개 {resumed}")

        # 엽서 5장 배달 성공 상태를 만들고 마지막 순간으로 보내 결과 패널 확인
        page.evaluate(
            """() => {
              const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
              s.stamps = 5; s.score = 6400; s.perfects = 2; s.oranges = 4; s.t = 77.95;
            }"""
        )
        page.wait_for_timeout(700)
        clear_shown = page.evaluate(VISIBLE, "[data-game-panel='clear']")
        final = page.evaluate(
            "() => ({ score: document.querySelector('[data-final-score]').textContent, rank: document.querySelector('[data-final-rank]').textContent, stamps: document.querySelector('[data-final-stamps]').textContent })"
        )
        print(f"  엽서 성공 패널 {clear_shown} · {final}")
        if not clear_shown:
            problems.append("엽서 성공 패널이 뜨지 않음")
        page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-postcard-result.png"), timeout=60000)
        page.close()

        # ── 마켓: 시작 → 소리 끄기 → 3건 성사 → 결과 패널
        page = browser.new_page(viewport={"width": 1280, "height": 950})
        page.on("console", lambda m: msgs.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: msgs.append(f"[pageerror] {e}"))
        page.goto(f"http://127.0.0.1:{PORT}/quoguri-blog/play/market/", wait_until="load", timeout=45000)
        page.wait_for_function("() => document.querySelector('[data-game-canvas]').__quoguri", timeout=30000)
        page.locator(".game-canvas-wrap").first.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-market-start.png"), timeout=60000)
        page.click("[data-game-start]")
        page.wait_for_function("() => document.querySelector('[data-game-canvas]').__quoguri.getState().step === 'offer'", timeout=20000)
        page.click("[data-game-sound]")
        page.wait_for_timeout(200)
        muted = page.get_attribute("[data-game-sound]", "data-on")
        print(f"  마켓 소리 단추 → data-on={muted}")
        if muted != "false":
            problems.append("소리 끄기가 반영되지 않음")

        # 3건 성사 직전 상태로 만들어 마지막 수락 → 결과 패널
        page.evaluate(
            """() => {
              const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
              s.deals = 2; s.money = 31000; s.ratios = [0.97, 0.9];
            }"""
        )
        page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.accept()")
        page.wait_for_timeout(1600)
        clear_shown = page.evaluate(VISIBLE, "[data-game-panel='clear']")
        final = page.evaluate(
            "() => ({ money: document.querySelector('[data-final-money]').textContent, rank: document.querySelector('[data-final-rank]').textContent })"
        )
        print(f"  마켓 성공 패널 {clear_shown} · {final}")
        if not clear_shown:
            problems.append("마켓 성공 패널이 뜨지 않음")
        page.locator(".game-canvas-wrap").first.screenshot(path=str(OUT / "game-market-result.png"), timeout=60000)
        page.close()
        browser.close()

    noise = [m for m in msgs if "AudioContext encountered an error" in m]
    errors = [m for m in msgs if m not in noise]
    print(f"  콘솔 오류 {len(errors)} · 오디오 경고 {len(noise)}")
    for line in errors[:6]:
        print("   ", line[:160])
    print("\n" + ("✓ 끝까지 정상" if not problems and not errors else "✗ " + ", ".join(problems + errors[:2])))
    return 1 if problems or errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
