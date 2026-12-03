#!/usr/bin/env python3
"""
블로그 미니게임 스크린샷 — 픽셀 소품·아이템 교체 확인용.

  python3 scripts/shoot-games.py            (dist/ 를 로컬로 서빙해 찍습니다)

만드는 파일
  browser/blog-pixel-items-1.png  간식 가게 (재료 병·주문표·접시 위 디저트)
  browser/blog-pixel-items-2.png  귤 받기 (귤·황금귤·폭탄·바구니)
"""
import functools
import http.server
import os
import pathlib
import shutil
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "browser"
PORT = 8111
SERVE_ROOT = pathlib.Path("/tmp/qg-serve")  # dist 를 /quoguri-blog/ 아래로 서빙
BASE = "/quoguri-blog"
CHROME = pathlib.Path("/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome")
# 이 컨테이너에는 크로미움이 쓰는 X/NSS 라이브러리가 따로 풀려 있습니다.
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):  # 조용히
        pass


def serve() -> socketserver.TCPServer:
    # 사이트는 GitHub Pages 프로젝트 주소(/quoguri-blog)를 기준으로 만들었습니다.
    SERVE_ROOT.mkdir(parents=True, exist_ok=True)
    link = SERVE_ROOT / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    handler = functools.partial(QuietHandler, directory=str(SERVE_ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def center(box, x, y, W=960.0, H=600.0):
    """게임 논리 좌표(960×600)를 페이지 좌표로."""
    return box["x"] + x * box["width"] / W, box["y"] + y * box["height"] / H


def run() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    httpd = serve()
    errors: list[str] = []
    shots: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=str(CHROME),
            args=["--no-sandbox", "--font-render-hinting=none"],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = browser.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))

        # ── 1. 간식 가게 ─────────────────────────────────────
        page.goto(f"http://127.0.0.1:{PORT}{BASE}/game/quoguri-snack-shop/", wait_until="load")
        page.wait_for_timeout(1200)
        page.click("[data-game-start]")
        page.wait_for_timeout(1400)

        stage = page.locator(".game-canvas-wrap").first
        box = stage.bounding_box()
        canvas = page.locator("[data-game-canvas]").first

        # 주문표에 적힌 재료를 실제로 눌러 접시 위에 쌓습니다.
        steps = page.evaluate(
            """() => {
                const c = document.querySelector('[data-game-canvas]');
                const s = c.__quoguri.getState();
                return s.ticket ? s.ticket.recipe.steps : [];
            }"""
        )
        jar_slots = [(58, 538), (145, 538), (232, 538), (319, 538), (406, 538), (493, 538)]
        jar_ids = ["tangerine", "cream", "matcha", "strawberry", "butter", "choco"]
        for step in steps:
            if page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().timing !== null"):
                break
            x, y = jar_slots[jar_ids.index(step)]
            px, py = center(box, x, y)
            page.mouse.click(px, py)
            page.wait_for_timeout(420)
        page.wait_for_timeout(600)

        # 타이밍 게이지는 잠깐 접어 두고(포커스가 게임에), 접시·주문표가 잘 보이게
        page.evaluate("() => document.querySelector('[data-game-canvas]').focus()")
        page.wait_for_timeout(200)
        shot1 = OUT / "blog-pixel-items-1.png"
        stage.screenshot(path=str(shot1))
        shots.append(str(shot1))

        # ── 2. 귤 받기 ───────────────────────────────────────
        page.goto(f"http://127.0.0.1:{PORT}{BASE}/game/tangerine-rush/", wait_until="load")
        page.wait_for_timeout(1200)
        page.click("[data-game-start]")
        stage2 = page.locator(".game-canvas-wrap").first
        box2 = stage2.bounding_box()

        # 실제로 조작합니다 — 화면을 끌어 바구니를 움직여 귤을 받습니다.
        page.mouse.move(*center(box2, 480, 470))
        page.mouse.down()

        def state2():
            return page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState()")

        takes = OUT / "takes"
        takes.mkdir(exist_ok=True)
        for old in takes.glob("*.png"):
            old.unlink()

        kinds_seen = set()
        candidates = []  # (장면 점수, 파일, 점수, 콤보, 종류, 개수)
        started = time.time()
        last_take = 0.0
        catching = True
        while time.time() - started < 30:
            st = state2()
            kinds_seen.update(item["kind"] for item in st["items"])
            visible = [item for item in st["items"] if item["y"] > 60]
            variety = len({item["kind"] for item in visible})
            special = sum(1 for item in visible if item["kind"] in ("bomb", "rotten", "magnet", "heart"))
            if time.time() - started > 6 and time.time() - last_take > 0.8:
                last_take = time.time()
                shot = takes / f"take-{len(candidates):02d}.png"
                stage2.screenshot(path=str(shot))
                scene_score = min(len(visible), 7) * 7 + variety * 6 + special * 3
                candidates.append((scene_score, shot, st["score"], st["combo"], variety, len(visible)))
            # 화면 아래쪽에서 가장 가까운 아이템을 따라갑니다.
            if catching:
                catchables = [
                    i for i in st["items"] if i["kind"] in ("tangerine", "golden", "heart", "magnet", "speed", "star")
                ]
                if catchables:
                    target = max(catchables, key=lambda i: i["y"])
                    page.mouse.move(*center(box2, target["x"], 470))
            page.wait_for_timeout(150)
        if catching:
            page.mouse.up()

        best = max(candidates, key=lambda c: c[0]) if candidates else None
        for cand in sorted(candidates, key=lambda c: -c[0])[:6]:
            print(
                f"  후보 {cand[1].name}: 점수 {cand[2]}, 콤보 {cand[3]},"
                f" 종류 {cand[4]}, 개수 {cand[5]}, 장면 {cand[0]}"
            )
        # 검수용: 서로 다른 장면 3장을 남깁니다(아이템 종류가 다양한 순).
        for index, cand in enumerate(sorted(candidates, key=lambda c: -c[0])[:3]):
            shutil.copyfile(cand[1], OUT / f"items-inplay-{index + 1}.png")
        shot2 = OUT / "blog-pixel-items-2.png"
        if best:
            shutil.copyfile(best[1], shot2)
            print(f"\n고른 장면: {best[1].name} (점수 {best[2]}, 콤보 {best[3]}, 장면 점수 {best[0]})")
        shots.append(str(shot2))
        print("\n한 판에 나온 아이템:", ", ".join(sorted(kinds_seen)), "| 시도한 장면:", len(candidates))

        # 마무리: 아이템 8종을 한 줄로 세운 검수 프레임(게임 코드가 그리는 그대로).
        page.evaluate(
            """() => {
                const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
                const kinds = [['tangerine', 20], ['golden', 24], ['rotten', 21], ['bomb', 20],
                               ['magnet', 20], ['speed', 20], ['star', 20], ['heart', 18]];
                s.items.length = 0;
                kinds.forEach(([kind, r], i) => {
                    s.items.push({
                        kind, r, x: 110 + i * 106, y: 250,
                        rot: 0, spin: 0, vx: 0, vy: 0, age: 0, caught: false, flavor: 0.5,
                    });
                });
            }"""
        )
        page.wait_for_timeout(120)
        stage2.screenshot(path=str(OUT / "items-checklist.png"))

        browser.close()

    httpd.shutdown()

    print("찍은 그림:")
    for shot in shots:
        print("  ", pathlib.Path(shot).relative_to(ROOT))
    if errors:
        print("\n콘솔 오류:", len(errors))
        for line in errors[:20]:
            print("  ", line)
        return 1
    print("\n콘솔 오류 0건")
    return 0


if __name__ == "__main__":
    sys.exit(run())
