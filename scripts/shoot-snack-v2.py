#!/usr/bin/env python3
"""🍰 간식가게 업그레이드 v2 — 실제 플레이 검증 + 스크린샷

검증용 빌드(upgrade-v1/_tmp/dist-snack)를 로컬로 서빙하고 Playwright(크로미움)로 게임을 직접 조작합니다.
  · 반죽 → 토핑 → 앞면 뒤집기 → 뒷면 꺼내기 → 접시 → 서빙 전 과정을 실제 마우스 클릭으로
  · 팬 3개 동시 조리, 탐/버리기, 잘못된 토핑 순서, 도감 모달
  · 스프라이트 12종이 실제로 그려지는지(이미지 로드) 확인

  node_modules/.bin/astro build --outDir upgrade-v1/_tmp/dist-snack   # 공용 dist와 분리한 검증용 빌드
  python3 scripts/shoot-snack-v2.py
"""
import functools
import http.server
import os
import pathlib
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "upgrade-v1" / "_tmp" / "dist-snack"
OUT = ROOT / "upgrade-v1"
SERVE_ROOT = pathlib.Path("/tmp/qg-serve-snack")
PORT = 8123
BASE = "/quoguri-blog"
CHROME = pathlib.Path("/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome")
SHELL = pathlib.Path("/workspace/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell")
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)

VIEW = {"width": 1180, "height": 1200}
DSF = 2


class QuietHandler(http.server.SimpleHTTPRequestHandler):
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
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def center(box, x, y, W=960.0, H=600.0):
    return box["x"] + x * box["width"] / W, box["y"] + y * box["height"] / H


def mouth(page, box, x, y):
    px, py = center(box, x, y)
    page.mouse.click(px, py)


def state(page, expr="s"):
    return page.evaluate(
        """(expr) => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
             return eval(expr); }""",
        expr,
    )


def call(page, fn):
    return page.evaluate(f"() => document.querySelector('[data-game-canvas]').__quoguri.{fn}")


def wait_ready(page, timeout=9.0):
    """다음 손님이 자리에 앉고 주문 카드가 뜰 때까지 기다립니다."""
    waited = 0.0
    while waited < timeout:
        ok = page.evaluate(
            """() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
                 return Boolean(s.order) && s.customer && s.customer.state === 'wait'; }"""
        )
        if ok:
            return True
        page.wait_for_timeout(200)
        waited += 0.2
    return False


def log(line):
    print(line, flush=True)


def canvas_shot(page, path):
    """캔버스에 실제로 그려진 픽셀을 그대로 저장합니다(합성기 지연과 무관)."""
    import base64

    data = page.evaluate("() => document.querySelector('[data-game-canvas]').toDataURL('image/png')")
    path.write_bytes(base64.b64decode(data.split(',', 1)[1]))


def shot(page, locator, path, pad=0):
    """요소 스크린샷은 합성기 프레임이 늦게 잡혀서, 화면 전체를 찍고 잘라냅니다."""
    from PIL import Image

    locator.scroll_into_view_if_needed()
    page.evaluate(
        """() => { const c = document.querySelector('[data-game-canvas]');
             if (!c) return; c.style.transform = 'translateZ(0)'; void c.offsetHeight; c.style.transform = ''; }"""
    )
    page.wait_for_timeout(260)
    rect = locator.evaluate("el => { const r = el.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; }")
    tmp = "/tmp/_shot.png"
    page.screenshot(path=tmp)
    img = Image.open(tmp)
    scale = img.width / page.evaluate("() => window.innerWidth")
    box = (
        max(0, int((rect["x"] - pad) * scale)),
        max(0, int((rect["y"] - pad) * scale)),
        min(img.width, int((rect["x"] + rect["width"] + pad) * scale)),
        min(img.height, int((rect["y"] + rect["height"] + pad) * scale)),
    )
    img.crop(box).save(path)


PAN_Y = 502
TRAY_Y = 494 + 20


def tray_x(index, count):
    # 재료 트레이 — 카운터 왼쪽 나무판 위 40px 타일 + 8px 간격
    return 96 + index * 48 + 20


def main():
    httpd = serve()
    errors = []

    with sync_playwright() as p:
        browser = None
        for attempt in range(4):
            try:
                binary = SHELL if attempt % 2 else CHROME
                browser = p.chromium.launch(
                    executable_path=str(binary if binary.exists() else CHROME),
                    args=[
                        "--no-sandbox",
                        "--font-render-hinting=none",
                        "--disable-gpu",
                        "--disable-dev-shm-usage",
                        "--single-process",
                        "--no-zygote",
                    ],
                    env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
                )
                break
            except Exception as exc:  # 메모리가 빡빡하면 크로미움이 늦게 뜹니다
                print(f"launch retry {attempt}: {exc}", flush=True)
                time.sleep(6)
        if browser is None:
            raise SystemExit("브라우저를 띄우지 못했습니다")
        page = browser.new_page(viewport=VIEW, device_scale_factor=DSF)
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))

        resp = page.goto(f"http://127.0.0.1:{PORT}{BASE}/game/quoguri-snack-shop/", wait_until="load")
        page.wait_for_timeout(1200)
        print("HTTP", resp.status if resp else "?", page.url, flush=True)
        stage = page.locator(".game-canvas-wrap").first
        canvas_loc = page.locator("[data-game-canvas]").first
        box = canvas_loc.bounding_box()

        # 시작 화면
        canvas_shot(page, OUT / "verify-snack-0-start.png")
        shot(page, page.locator('[data-game-panel="start"]'), OUT / "verify-snack-5-start-panel.png")
        page.click("[data-game-start]")
        page.wait_for_timeout(1700)

        # ── 1. 주문 확인 ────────────────────────────────────
        order = state(page, "s.order")
        log(f"첫 주문: {order['dish']['name']} / 재료 {order['dish']['steps']} / 수량 {order['qty']}")
        log(f"도감 초기: {state(page, 's.book.length')}/12")

        # ── 2. 반죽 → 토핑 → 앞뒤 굽기 → 서빙 (실제 클릭) ─────
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(300)
        log(f"반죽 후 팬1 상태: {state(page, 's.pans[0].state')}")

        steps = state(page, "s.order.dish.steps")
        tray = state(page, "s.order.tray")
        for idx, step_id in enumerate(steps):
            tile = tray.index(step_id)
            mouth(page, box, tray_x(tile, len(tray)), TRAY_Y)
            page.wait_for_timeout(220)
        log(f"토핑 후 팬1 상태: {state(page, 's.pans[0].state')} / stepIndex {state(page, 's.pans[0].stepIndex')}")

        # 앞면 — 황금 구간(62~78)으로 맞추고 실제 클릭
        call(page, "setPanTemp(0, 68)")
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(120)
        log(f"뒤집기 뒤 상태: {state(page, 's.pans[0].state')} / 앞면 판정 {state(page, 's.pans[0].front')}")

        # 뒷면 — 황금 구간(60~75)에서 꺼내기
        call(page, "setPanTemp(0, 66)")
        page.wait_for_timeout(40)
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(200)
        log(
            f"꺼내기 뒤 상태: {state(page, 's.pans[0].state')} / 품질 {state(page, 's.pans[0].quality')} / 스프라이트 {state(page, 's.pans[0].dishId')}"
        )

        canvas_shot(page, OUT / "verify-snack-1-done.png")

        # 접시로 → 서빙
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(320)
        log(f"접시 위 요리 수: {state(page, 's.plate.length')}")
        mouth(page, box, 792, 516)
        page.wait_for_timeout(500)
        log(
            f"서빙 뒤 점수 {state(page, 's.score')} / 콤보 {state(page, 's.combo')} / 모신 손님 {state(page, 's.served')} / 주문 진행 {state(page, 's.order ? s.order.served : -1')}"
        )

        # ── 3. 품질 낮은 요리 (덜 익음) ───────────────────────
        wait_ready(page)
        log(f"다음 손님: {state(page, 's.customer ? s.customer.name : null')} / 주문 {state(page, 's.order ? s.order.dish.name : null')}")
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(200)
        steps2 = state(page, "s.order.dish.steps")
        tray2 = state(page, "s.order.tray")
        for step_id in steps2:
            tile = tray2.index(step_id)
            mouth(page, box, tray_x(tile, len(tray2)), TRAY_Y)
            page.wait_for_timeout(200)
        call(page, "setPanTemp(0, 35)")  # 너무 이름
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(80)
        call(page, "setPanTemp(0, 66)")
        page.wait_for_timeout(40)
        mouth(page, box, 320, PAN_Y)
        page.wait_for_timeout(200)
        log(f"덜 익은 요리 품질: {state(page, 's.pans[0].quality')} / 앞 {state(page, 's.pans[0].front')} 뒤 {state(page, 's.pans[0].back')}")

        # ── 4. 탄 팬 → 버리기 ────────────────────────────────
        mouth(page, box, 320, PAN_Y)  # 접시로
        page.wait_for_timeout(260)
        mouth(page, box, 792, 516)  # 서빙
        wait_ready(page)
        mouth(page, box, 320, PAN_Y)  # 반죽
        page.wait_for_timeout(200)
        steps3 = state(page, "s.order.dish.steps")
        tray3 = state(page, "s.order.tray")
        for step_id in steps3:
            tile = tray3.index(step_id)
            mouth(page, box, tray_x(tile, len(tray3)), TRAY_Y)
            page.wait_for_timeout(180)
        call(page, "setPanTemp(0, 95)")  # 90 넘으면 탐
        page.wait_for_timeout(160)
        log(f"태운 뒤 팬 상태: {state(page, 's.pans[0].state')}")
        canvas_shot(page, OUT / "verify-snack-2-burnt.png")
        mouth(page, box, 320, PAN_Y)  # 버리기
        page.wait_for_timeout(200)
        log(f"버린 뒤 팬 상태: {state(page, 's.pans[0].state')}")

        # ── 5. 팬 3개 동시 조리 (Lv3) ───────────────────────
        page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); s.level = 3; }")
        page.wait_for_timeout(200)
        log(f"팬 수(Lv3): {state(page, '[0,1,2].filter(i => s.pans[i].i < Math.min(3, s.level)).length')}")

        # 세 팬에 반죽 + 토핑
        for pan_index, x in enumerate([320, 476, 622]):
            mouth(page, box, x, PAN_Y)
            page.wait_for_timeout(150)
            steps_n = state(page, "s.order.dish.steps")
            tray_n = state(page, "s.order.tray")
            for step_id in steps_n:
                tile = tray_n.index(step_id)
                mouth(page, box, tray_x(tile, len(tray_n)), TRAY_Y)
                page.wait_for_timeout(120)
            page.wait_for_timeout(120)
        log(
            f"세 팬 상태: {[state(page, f's.pans[{i}].state') for i in range(3)]}"
        )
        call(page, "setPanTemp(1, 30)")
        call(page, "setPanTemp(2, 84)")
        page.wait_for_timeout(160)
        canvas_shot(page, OUT / "verify-snack-3-pans.png")

        # ── 7. 메인 스크린샷 — 팬 둘은 굽는 중, 하나는 완성 ──────
        page.evaluate(
            """() => {
                const g = document.querySelector('[data-game-canvas]').__quoguri;
                const s = g.getState();
                s.level = 3;
                s.combo = 4;
                s.pans = [0, 1, 2].map((i) => ({
                    i, x: s.pans[i].x, y: s.pans[i].y, state: 'idle', temp: 0, side: 'front',
                    dishId: null, steps: [], stepIndex: 0, front: 0, back: 0, quality: null, golden: false,
                    popT: 0, wobble: 0, sizzle: 0, smoke: 0,
                }));
                if (s.customer) { s.customer.patience = s.customer.max * 0.72; }
            }"""
        )
        page.wait_for_timeout(150)
        box = canvas_loc.bounding_box()
        log(f"hero 시작 팬 상태: {[state(page, f's.pans[{i}].state') for i in range(3)]}")
        steps_h = state(page, "s.order ? s.order.dish.steps : []")
        for pan_index in (0, 1, 2):
            mouth(page, box, [320, 476, 622][pan_index], PAN_Y)
            page.wait_for_timeout(90)
            for step_id in steps_h:
                tray_h = state(page, "s.order.tray")
                mouth(page, box, tray_x(tray_h.index(step_id), len(tray_h)), TRAY_Y)
                page.wait_for_timeout(80)
        call(page, "setPanTemp(0, 56)")
        call(page, "setPanTemp(1, 70)")
        mouth(page, box, 476, PAN_Y)  # 팬 2 앞면 뒤집기
        page.wait_for_timeout(60)
        call(page, "setPanTemp(1, 34)")
        # 팬 3은 양면 완벽으로 완성
        call(page, "setPanTemp(2, 68)")
        mouth(page, box, 622, PAN_Y)
        page.wait_for_timeout(60)
        call(page, "setPanTemp(2, 66)")
        mouth(page, box, 622, PAN_Y)
        page.evaluate(
            """() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
                 s.hint = '노란 구간에서 팬을 눌러 뒤집어요'; s.hintT = 4; s.combo = 4; }"""
        )
        log(f"hero 직전 팬: {[(state(page, f's.pans[{i}].state'), round(state(page, f's.pans[{i}].temp'))) for i in range(3)]}")
        canvas_shot(page, OUT / "verify-snack.png")

        # ── 8. 도감 모달(마지막 — 오버레이가 캔버스 합성을 가려서 나중에) ────────────────────────────────────
        mouth(page, box, 68, 588)  # 화면 아래 도감 버튼
        page.wait_for_timeout(700)
        loaded = page.evaluate(
            """() => [...document.querySelectorAll('.snack-book__art img')].map(i => i.naturalWidth > 0)"""
        )
        owned = page.evaluate("""() => document.querySelectorAll('.snack-book__card.is-owned').length""")
        log(f"도감 모달 이미지 로드 {sum(loaded)}/{len(loaded)} · 획득 칸 {owned}")
        shot(page, page.locator(".game-panel--book"), OUT / "verify-snack-4-book.png")
        page.click("[data-game-book-close]")
        page.wait_for_timeout(400)

        # ── 9. 스프라이트 12종이 실제로 그려지는지 ─────────────
        sprite_info = page.evaluate(
            """async () => {
                const ids = ['tangerine-cream-bread','butter-strawberry-scone','matcha-tangerine-cake','choco-matcha-cookie',
                  'cream-tangerine-sandwich','strawberry-butter-tart','golden-croissant','macaron-set','caramel-pudding',
                  'maple-pancake-stack','golden-bread','burnt-bread'];
                const base = document.querySelector('meta[name=astro-base]')?.content ?? '/quoguri-blog/';
                const out = [];
                for (const id of ids) {
                    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null);
                        i.src = base + 'game-assets/snack-v2/dish-' + id + '.png'; });
                    out.push([id, img ? img.naturalWidth + 'x' + img.naturalHeight : 'FAIL']);
                }
                return out;
            }"""
        )
        for row in sprite_info:
            log(f"스프라이트 {row[0]}: {row[1]}")

        browser.close()
    httpd.shutdown()

    print("\n콘솔 에러:", errors if errors else "없음")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
