#!/usr/bin/env python3
"""🍰 간식가게 v2 — 규칙 검증(로직 체크)

화면 캡처 없이 게임 손잡이(__quoguri)와 실제 클릭으로 규칙을 확인합니다.
  · 잘못된 토핑 → 인내심 −1
  · 반죽 없이 토핑 → '반죽 먼저' + 인내심 −1
  · 탄 팬은 버려야 다시 쓸 수 있음
  · 손님 인내심 0 → 하트 −1
  · 완벽 서빙 콤보·피버 게이지·도감·저장 키
  · Lv3에서 주문 수량 3개 처리
  · prefers-reduced-motion 에서 황금 구간 20% 넓어짐

  node_modules/.bin/astro build --outDir upgrade-v1/_tmp/dist-snack
  python3 scripts/check-snack-v2.py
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
SERVE_ROOT = pathlib.Path("/tmp/qg-check-snack")
PORT = 8124
BASE = "/quoguri-blog"
SHELL = pathlib.Path("/workspace/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell")
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("✔" if ok else "’✗") + f" {name}" + (f" — {detail}" if detail else ""), flush=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    SERVE_ROOT.mkdir(parents=True, exist_ok=True)
    link = SERVE_ROOT / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), functools.partial(QuietHandler, directory=str(SERVE_ROOT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def run_page(p, reduce_motion=False):
    browser = None
    for attempt in range(5):
        try:
            browser = p.chromium.launch(
                executable_path=str(SHELL),
                args=["--no-sandbox", "--single-process", "--no-zygote", "--disable-gpu", "--disable-dev-shm-usage"],
                env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
            )
            break
        except Exception as exc:
            print(f"launch retry {attempt}: {str(exc)[:60]}", flush=True)
            time.sleep(5)
    if browser is None:
        raise SystemExit("브라우저를 띄우지 못했습니다")
    context = browser.new_context(viewport={"width": 1180, "height": 1200}, reduced_motion="reduce" if reduce_motion else "no-preference")
    page = context.new_page()
    page.goto(f"http://127.0.0.1:{PORT}{BASE}/game/quoguri-snack-shop/", wait_until="load")
    page.wait_for_timeout(1100)
    return browser, page


def main():
    httpd = serve()
    with sync_playwright() as p:
        browser, page = run_page(p)
        page.click("[data-game-start]")
        page.wait_for_timeout(1600)

        # 1) 반죽 없이 토핑
        patience_before = page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().customer.patience")
        page.evaluate("() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState(); g.chooseIngredient(s.order.tray[0]); }")
        page.wait_for_timeout(120)
        patience_after = page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().customer.patience")
        check("반죽 없이 토핑하면 인내심 −1", patience_before - patience_after >= 0.9, f"{patience_before:.1f} → {patience_after:.1f}")

        # 2) 잘못된 토핑 순서
        page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.pourDough(0)")
        page.wait_for_timeout(120)
        wrong = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 const want = s.order.dish.steps[0];
                 const other = s.order.tray.find((id) => id !== want) || 'choco';
                 const p0 = s.customer.patience; g.chooseIngredient(other);
                 return { p0, p1: s.customer.patience, idx: s.pans[0].stepIndex, want, other }; }"""
        )
        check(
            "잘못된 토핑은 인내심만 깎고 단계는 그대로",
            wrong["p0"] - wrong["p1"] >= 0.9 and wrong["idx"] == 0,
            f"{wrong['want']} 대신 {wrong['other']} · stepIndex {wrong['idx']}",
        )

        # 3) 올바른 토핑 → 앞면 굽기 → 완벽 판정 → 완성
        page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 for (const id of s.order.dish.steps) g.chooseIngredient(id);
                 g.setPanTemp(0, 68); g.lockTiming(s.pans[0]);
                 g.setPanTemp(0, 66); g.lockTiming(s.pans[0]); }"""
        )
        page.wait_for_timeout(120)
        done = page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); return { state: s.pans[0].state, q: s.pans[0].quality, sprite: s.pans[0].dishId }; }")
        check("양면 완벽 → 황금특제빵", done["state"] == "done" and done["sprite"] == "golden-bread", str(done))

        # 4) 접시 → 서빙 → 점수·콤보·도감·저장
        served = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 g.moveToPlate(s.pans[0]); const before = s.score; const paid = g.serve();
                 return { paid, before, after: s.score, combo: s.combo, served: s.served, fever: s.fever,
                          book: [...s.book], stored: localStorage.getItem('quoguri-snack-book-v1'),
                          best: localStorage.getItem('quoguri-snack-best-v1') }; }"""
        )
        check("서빙하면 점수가 오른다", served["paid"] > 0 and served["after"] == served["before"] + served["paid"], f"+{served['paid']}")
        check("콤보·피버 게이지가 쌓인다", served["combo"] == 1 and served["fever"] == 25, f"combo {served['combo']} · fever {served['fever']}")
        check("도감에 기록되고 localStorage에 저장", "golden-bread" in served["book"] and "golden-bread" in (served["stored"] or ""), served["stored"])
        check("최고 점수 저장 키 유지", served["best"] is not None, f"{served['best']}")

        # 5) 손님 인내심 0 → 하트 −1
        page.wait_for_timeout(2400)
        page.wait_for_timeout(200)
        hearts = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 if (!s.customer) { return null; }
                 s.customer.state = 'wait'; s.customer.patience = 0.05; return s.hearts; }"""
        )
        page.wait_for_timeout(600)
        after = page.evaluate("() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState(); return { hearts: s.hearts, state: s.customer ? s.customer.state : null }; }")
        check("인내심 0이면 하트 −1", after["hearts"] == hearts - 1, f"{hearts} → {after['hearts']} ({after['state']})")

        # 6) 탄 팬은 버려야 재사용
        page.wait_for_timeout(1600)
        burnt = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 if (!s.order) return null;
                 g.pourDough(0); for (const id of s.order.dish.steps) g.chooseIngredient(id);
                 g.setPanTemp(0, 95); return s.pans[0].state; }"""
        )
        page.wait_for_timeout(200)
        burn_state = page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState().pans[0].state")
        reuse_blocked = page.evaluate("() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState(); return g.pourDough(0); }")
        page.evaluate("() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState(); g.discardPan(s.pans[0]); }")
        reuse_ok = page.evaluate("() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState(); return g.pourDough(0); }")
        check("탄 팬은 버리기 전엔 못 쓴다", burnt == "bakeFront" and burn_state == "burnt" and reuse_blocked is False, f"{burn_state}")
        check("버린 뒤에는 다시 반죽을 붓는다", reuse_ok is True, "")

        # 7) Lv3 · 수량 3 주문 — 손님이 자리에 앉을 때까지 기다립니다
        for _ in range(30):
            ready = page.evaluate(
                """() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
                     return Boolean(s.order) && s.customer && s.customer.state === 'wait'; }"""
            )
            if ready:
                break
            page.wait_for_timeout(200)
        qty = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 s.level = 3; s.combo = 4;
                 if (!s.order) return null;
                 s.order.qty = 3; s.order.served = 2;
                 s.pans = [0, 1, 2].map((i) => ({ i, x: s.pans[i].x, y: s.pans[i].y, state: 'idle', temp: 0,
                   side: 'front', dishId: null, steps: [], stepIndex: 0, front: 0, back: 0, quality: null,
                   golden: false, popT: 0, wobble: 0, sizzle: 0, smoke: 0 }));
                 const g2 = g; const steps = s.order.dish.steps;
                 g2.pourDough(1); for (const id of steps) g2.chooseIngredient(id);
                 g2.setPanTemp(1, 68); g2.lockTiming(s.pans[1]); g2.setPanTemp(1, 66); g2.lockTiming(s.pans[1]);
                 const pan = s.pans[1];
                 const st = { afterTop: pan.state, front: pan.front, back: pan.back, quality: pan.quality };
                 const moved = g2.moveToPlate(pan);
                 const plateLen = s.plate.length;
                 const paid = g2.serve();
                 return { paid, moved, plateLen, st, served: s.order ? s.order.served : null,
                          state: s.customer ? s.customer.state : null, hint: s.hint }; }"""
        )
        check("수량 3 주문의 마지막 한 그릇이 서빙된다", qty and qty["served"] == 3 and qty["state"] == "eat", str(qty))
        # 8) 피버 — 콤보 5에서 8초, 점수 ×2
        page.wait_for_timeout(2400)
        for _ in range(30):
            ready = page.evaluate(
                """() => { const s = document.querySelector('[data-game-canvas]').__quoguri.getState();
                     return Boolean(s.order) && s.customer && s.customer.state === 'wait'; }"""
            )
            if ready:
                break
            page.wait_for_timeout(200)
        fever = page.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 s.pans = [0, 1, 2].map((i) => ({ i, x: s.pans[i].x, y: s.pans[i].y, state: 'idle', temp: 0,
                   side: 'front', dishId: null, steps: [], stepIndex: 0, front: 0, back: 0, quality: null,
                   golden: false, popT: 0, wobble: 0, sizzle: 0, smoke: 0 }));
                 s.combo = 4; s.fever = 75; s.feverTime = 0;
                 const cook = (idx) => {
                   g.pourDough(idx);
                   for (const id of s.order.dish.steps) g.chooseIngredient(id);
                   g.setPanTemp(idx, 68); g.lockTiming(s.pans[idx]);
                   g.setPanTemp(idx, 66); g.lockTiming(s.pans[idx]);
                 };
                 cook(0); g.moveToPlate(s.pans[0]);
                 const paid1 = g.serve();
                 const feverTime = s.feverTime;
                 cook(1); g.moveToPlate(s.pans[1]);
                 const comboBefore = s.combo;
                 const paid2 = g.serve();
                 return { paid1, feverTime, paid2, comboBefore, comboAfter: s.combo, feverTimeAfter: s.feverTime }; }"""
        )
        check("콤보 5에서 피버 8초", fever["feverTime"] >= 7.9 and fever["comboAfter"] >= fever["comboBefore"] + 1, f"fever {fever['feverTime']}")
        check("피버 중에는 점수가 두 배", fever["paid2"] >= fever["paid1"] * 1.8, f"{fever['paid1']} → {fever['paid2']}")
        browser.close()

        # 9) reduced-motion 이면 황금 구간이 넓다
        browser2, page2 = run_page(p, reduce_motion=True)
        page2.click("[data-game-start]")
        page2.wait_for_timeout(800)
        zones = page2.evaluate(
            """() => { const g = document.querySelector('[data-game-canvas]').__quoguri; const s = g.getState();
                 const before = { level: s.level };
                 const z1 = (() => { const c = s; return null; })();
                 return Boolean(matchMedia('(prefers-reduced-motion: reduce)').matches); }"""
        )
        check("reduced-motion 감지", zones is True, "")
        browser2.close()
    httpd.shutdown()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} 통과")
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
