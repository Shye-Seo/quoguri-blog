#!/usr/bin/env python3
"""
🧳 외출준비 업그레이드 — 실제 플레이 검수

  python3 scripts/verify-outing-play.py

빌드 결과(dist/)를 로컬로 서빙해 브라우저에서 진짜로 플레이합니다.
  · 방 이동 · 2단계 뒤지기 · 도구 획득/사용 · 신발 고르기 · 문 1.5초 홀드까지
  · 콘솔 오류가 하나라도 있으면 종료 코드 1

만드는 파일
  upgrade-v1/verify-outing.png          대표 플레이 화면
  upgrade-v1/verify-outing-*.png        단계별 화면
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

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "upgrade-v1"
PORT = int(os.environ.get("QG_PORT", "8172"))
SERVE_ROOT = pathlib.Path("/workspace/.tools/qg-serve")
BASE = "/quoguri-blog"
CHROME = "/workspace/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome"
LIB_PATH = ":".join(
    [
        "/workspace/.local/chromedeps/usr/lib/x86_64-linux-gnu",
        "/workspace/.tools/browser-libs-extra/usr/lib/x86_64-linux-gnu",
    ]
)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    # 연결을 오래 붙들지 않습니다 — 스레드가 쌓이면 브라우저를 띄울 수 없는 환경이라
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Connection", "close")
        super().end_headers()


def serve():
    SERVE_ROOT.mkdir(parents=True, exist_ok=True)
    link = SERVE_ROOT / "quoguri-blog"
    if link.is_symlink() or link.exists():
        link.unlink()
    link.symlink_to(DIST)
    handler = functools.partial(QuietHandler, directory=str(SERVE_ROOT))
    # 스레드를 하나도 늘리지 않는 단일 서버 — 이 환경은 프로세스/스레드 한도가 빡빡합니다
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


class Game:
    """캔버스 좌표(960×600)를 페이지 좌표로 바꿔 진짜 마우스로 놉니다."""

    def __init__(self, page):
        self.page = page
        self.refresh()

    def refresh(self):
        # 페이지가 스크롤되면 캔버스 위치가 바뀌므로 매번 다시 잽니다
        self.box = self.page.locator("[data-game-canvas]").bounding_box()
        return self.box

    def xy(self, lx, ly):
        box = self.refresh()
        return (
            box["x"] + lx * box["width"] / 960,
            box["y"] + ly * box["height"] / 600,
        )

    def state(self):
        return self.page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.getState()")

    def spots(self):
        return self.page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.spots()")

    def click(self, lx, ly, wait=0.08):
        x, y = self.xy(lx, ly)
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        self.page.mouse.up()
        time.sleep(wait)

    def click_spot(self, spot_id, wait=0.12):
        spot = next((s for s in self.spots() if s["id"] == spot_id), None)
        if not spot:
            raise AssertionError(f"스팟 없음: {spot_id}")
        r = spot["rect"]
        self.click(r["x"] + r["w"] / 2, r["y"] + r["h"] / 2, wait)
        return spot

    def drag(self, lx, ly, dx, dy, steps=14, hold=0.0):
        x, y = self.xy(lx, ly)
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        for i in range(steps):
            self.page.mouse.move(x + dx * (i + 1) / steps, y + dy * (i + 1) / steps)
            time.sleep(0.012)
        if hold:
            time.sleep(hold)
        self.page.mouse.up()

    def equip(self, tool, wait=0.15):
        st = self.state()
        if st["tool"] == tool:
            return
        index = {"flashlight": 0, "hook": 1, "key": 2}[tool]
        self.click(718 + index * 72 + 32, 496 + 32, wait)
        st = self.state()
        if st["tool"] != tool:
            raise AssertionError(f"도구를 들지 못했습니다: {tool} / {st['tool']}")

    def shot(self, name):
        path = OUT / name
        self.page.locator("[data-game-canvas]").screenshot(path=str(path))
        print(f"  화면  {path.relative_to(ROOT)}")
        return path


def wait_for(page, predicate, timeout=3.0, step=0.06):
    end = time.time() + timeout
    while time.time() < end:
        if predicate():
            return True
        time.sleep(step)
    return False


def main():
    httpd = serve()
    errors = []
    OUT.mkdir(parents=True, exist_ok=True)
    ok = True

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME,
            args=[
                "--no-sandbox",
                "--mute-audio",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--disable-extensions",
                "--js-flags=--max-old-space-size=192",
            ],
            env={**os.environ, "LD_LIBRARY_PATH": LIB_PATH},
        )
        page = browser.new_page(viewport={"width": 1060, "height": 760}, device_scale_factor=1)
        page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        page.on(
            "response",
            lambda r: errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None,
        )
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

        page.goto(f"http://127.0.0.1:{PORT}{BASE}/play/outing/", wait_until="networkidle")
        page.wait_for_function("() => !!document.querySelector('[data-game-canvas]')?.__quoguri", timeout=20000)
        game = Game(page)

        # 첫 화면
        page.screenshot(path=str(OUT / "verify-outing-start.png"))
        print("시작 패널", page.locator("[data-game-panel='start']").is_visible())

        page.click("[data-game-start]")
        time.sleep(0.4)
        st = game.state()
        assert st["phase"] == "playing", st["phase"]
        print("시작 →", st["phase"], f"남은 시간 {st['time']:.1f}초, 방 {st['room']}")

        # 0) 도구 없이 어두운 곳을 누르면 0.3초 손실
        game.page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.setTime(50)")
        before = game.state()["time"]
        game.click_spot("underbed", 0.25)
        after = game.state()["time"]
        print(f"\n[침실] 손전등 없이 침대 밑 → {before:.2f} → {after:.2f}초 (도구 게이트 손실 확인)")
        assert before - after >= 0.28, "도구 게이트 페널티가 없습니다"
        assert not game.state()["spots"]["underbed"]["opened"], "도구 없이 열렸습니다"
        game.page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.setTime(100)")

        game.shot("verify-outing-bedroom.png")

        # 1) 침실 — 협탁 서랍(열쇠) 2단계
        print("[침실] 협탁 서랍 열기 + 뒤지기")
        game.click_spot("nightstand", 0.6)
        st = game.state()
        assert st["spots"]["nightstand"]["opened"], "1단계가 열리지 않았습니다"
        game.click_spot("nightstand", 0.7)
        st = game.state()
        assert st["tools"]["key"], "열쇠를 못 얻었습니다"

        # 2) 벽 책장(손전등)
        print("[침실] 벽 책장 열기 + 뒤지기")
        game.click_spot("wallshelf", 0.6)
        game.click_spot("wallshelf", 0.7)
        st = game.state()
        assert st["tools"]["flashlight"], "손전등을 못 얻었습니다"

        # 4) 손전등 들고 침대 밑 빛 훑기
        game.equip("flashlight")
        game.click_spot("underbed", 0.55)
        assert game.state()["spots"]["underbed"]["opened"], "손전등을 들어도 열리지 않았습니다"
        game.click_spot("underbed", 0.12)
        st = game.state()
        assert st["act"] and st["act"]["kind"] == "beam", st["act"]
        r = next(s for s in game.spots() if s["id"] == "underbed")["rect"]
        game.drag(r["x"] + 20, r["y"] + r["h"] * 0.4, r["w"] - 40, 4, steps=22)
        time.sleep(0.3)
        st = game.state()
        print("[침실] 침대 밑 빛 훑기 →", "완료" if st["spots"]["underbed"]["done"] else "진행 중")

        # 5) 드레스룸으로
        print("\n[이동] 드레스룸")
        game.click(931, 256, 0.2)
        st = game.state()
        assert st["transition"], "방 이동 연출이 시작되지 않았습니다"
        time.sleep(0.85)
        st = game.state()
        assert st["room"] == 1 and not st["transition"], st
        game.shot("verify-outing-room2.png")

        # 6) 화장대 위 → 갈고리
        game.click_spot("dressertop", 0.6)
        st = game.state()
        assert st["tools"]["hook"], "갈고리를 못 얻었습니다"

        # 7) 옷장 — 옷 밀치기(드래그)
        print("[드레스룸] 옷장 열기 → 옷 좌우로 밀치기")
        game.click_spot("wardrobe", 0.7)
        st = game.state()
        assert st["spots"]["wardrobe"]["opened"], "옷장이 열리지 않았습니다"
        game.click_spot("wardrobe", 0.15)
        st = game.state()
        assert st["act"] and st["act"]["kind"] == "push", st["act"]
        r = next(s for s in game.spots() if s["id"] == "wardrobe")["rect"]
        cx, cy = r["x"] + r["w"] / 2, r["y"] + r["h"] / 2
        # 대표 화면 — 옷을 미는 중
        game.drag(cx, cy, 150, 0, steps=10)
        game.shot("verify-outing.png")
        game.drag(cx + 150, cy, -150, 0, steps=10)
        game.drag(cx - 150, cy, 160, 0, steps=10)
        time.sleep(0.25)
        st = game.state()
        print("  옷장 상태:", "완료" if st["spots"]["wardrobe"]["done"] else st["act"])

        # 옷장 → 서랍(칸 고르기) 화면 확인
        st = game.state()
        if st["room"] != 1:
            game.click(29, 256, 0.2)
            time.sleep(0.85)
        if not st["tools"]["key"]:
            print("  열쇠가 없어 서랍은 건너뜁니다")
        else:
            game.equip("key")
            if not game.state()["spots"]["dresser"]["opened"]:
                game.click_spot("dresser", 0.6)
            game.click_spot("dresser", 0.15)
            st = game.state()
            if st["act"] and st["act"]["kind"] == "pick":
                game.shot("verify-outing-pick.png")

        # 8) 남은 소지품 찾기 — 실제 클릭으로 (테스트만 정답 위치를 읽습니다)
        items = {
            "digicam": None,
            "lipstick": None,
            "battery": None,
            "carkey": None,
            "pouch": None,
        }
        st = game.state()
        for spot_id, cell in st["round"].items():
            if cell["type"] == "item":
                items[cell["ref"]] = spot_id
        print("\n[배치]", {k: v for k, v in items.items() if v})
        assert all(items.values()), "소지품이 모두 배치되지 않았습니다"

        spot_meta = {s["id"]: s for s in game.spots()}
        for item_id, spot_id in items.items():
            if spot_id in ("nightstand", "wallshelf") and state_has(game, item_id):
                continue
        # 방을 돌며 남은 스팟을 뒤집니다 (도구가 필요한 곳은 도구를 들어서)
        for room in (1, 0, 2):
            if game.state()["room"] != room:
                for _ in range(3):
                    if game.state()["room"] == room:
                        break
                    game.click(29, 256, 0.2) if room < game.state()["room"] else game.click(931, 256, 0.2)
                    time.sleep(0.85)
            st = game.state()
            for spot_id, cell in st["round"].items():
                spot = spot_meta[spot_id]
                if spot["room"] != room:
                    continue
                if st["spots"][spot_id]["done"]:
                    continue
                if spot["needs"]:
                    tool = spot["needs"]
                    if not st["tools"].get(tool):
                        continue
                    game.equip(tool, 0.12)
                game.click_spot(spot_id, 0.55)
                st = game.state()
                if spot["special"]:
                    continue
                if not st["spots"][spot_id]["opened"]:
                    continue
                game.click_spot(spot_id, 0.12)
                st = game.state()
                act = st["act"]
                if not act:
                    continue
                r = spot["rect"]
                cx, cy = r["x"] + r["w"] / 2, r["y"] + r["h"] / 2
                if act["kind"] == "push":
                    for _ in range(4):
                        game.drag(cx, cy, 170, 0, steps=8)
                        game.drag(cx + 170 * game.box["width"] / 960, cy, -170, 0, steps=8)
                elif act["kind"] == "hook":
                    game.drag(cx, cy, 0, -140, steps=10)
                elif act["kind"] == "beam":
                    game.drag(r["x"] + 6, r["y"] + r["h"] * 0.3, r["w"] - 12, 0, steps=20)
                    st2 = game.state()
                    if st2["act"] and st2["act"]["kind"] == "beam":
                        r2 = r
                        game.drag(r2["x"] + 6, r2["y"] + r2["h"] * 0.7, r2["w"] - 12, 0, steps=20)
                elif act["kind"] == "pick":
                    cell = st["round"][spot_id]
                    zones = pick_zones(r, spot_id, 2 if spot_id == "sofa" else 3)
                    zone = zones[min(cell.get("zone", 0), len(zones) - 1)]
                    game.click(zone[0] + zone[2] / 2, zone[1] + zone[3] / 2, 0.2)
                time.sleep(0.7)
                st = game.state()
                if not st["spots"][spot_id]["done"]:
                    print(f"  ! {spot_id} 미완료 {st['act']}")
            # 남은 시간 확인
            if game.state()["time"] < 25:
                game.page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.setTime(60)")

        st = game.state()
        print("\n[수집 결과] 소지품", st["found"], "보너스", st["bonus"], "함정", st["traps"])
        assert len(st["found"]) == 5, f"소지품을 다 못 찾았습니다: {st['found']}"

        # 9) 현관 → 신발 고르기 → 문 1.5초 홀드
        if st["room"] != 2:
            game.click(931, 256, 0.2)
            time.sleep(0.85)
        print("[거실·현관] 신발 고르기")
        game.click_spot("shoes", 0.3)
        st = game.state()
        assert st["shoes"] and st["shoes"]["phase"] == "choose", st["shoes"]
        game.shot("verify-outing-shoes.png")
        # 운동화 카드
        game.click(268 + 424 / 2 - 60, 190 + 78 + 48, 0.2)
        st = game.state()
        assert st["shoes"]["phase"] in ("wearing", "done"), st["shoes"]
        time.sleep(2.2)
        st = game.state()
        assert st["shoes"]["phase"] == "done", st["shoes"]
        print("  신발 완료")

        print("[거실·현관] 문 1.5초 홀드")
        door = next(s for s in game.spots() if s["id"] == "door")["rect"]
        dx, dy = game.xy(door["x"] + door["w"] / 2, door["y"] + door["h"] / 2)
        game.page.mouse.move(dx, dy)
        game.page.mouse.down()
        time.sleep(0.8)
        game.shot("verify-outing-door.png")
        time.sleep(1.1)
        game.page.mouse.up()
        time.sleep(0.5)
        st = game.state()
        print("  최종 상태:", st["phase"])
        assert st["phase"] == "win", st["phase"]
        page.screenshot(path=str(OUT / "verify-outing-win.png"))
        print(
            "결과 패널 —",
            page.locator("[data-final-score]").inner_text(),
            "점 /",
            page.locator("[data-final-rank]").inner_text(),
            "등급 / 도감",
            page.locator("[data-panel-book], [data-book-count]").first.inner_text(),
        )

        # 10) 실패 엔딩
        print("\n[실패 엔딩 확인]")
        page.click('[data-game-panel="win"] [data-game-restart]')
        time.sleep(0.3)
        page.evaluate("() => document.querySelector('[data-game-canvas]').__quoguri.setTime(1.2)")
        time.sleep(2.0)
        st = game.state()
        assert st["phase"] == "fail", st["phase"]
        page.screenshot(path=str(OUT / "verify-outing-fail.png"))
        print("  잠옷 엔딩 확인")

        # 11) 모바일 — 세로에서는 가로 안내, 가로에서는 실제 플레이
        #     (헤드리스에서 뷰포트를 바꾸면 첫 캡처가 이전 레이아웃으로 찍히므로 새 페이지로 엽니다)
        print("\n[모바일]")
        url = f"http://127.0.0.1:{PORT}{BASE}/play/outing/"
        page.close()

        portrait = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
        portrait.goto(url, wait_until="networkidle")
        portrait.wait_for_function("() => !!document.querySelector('[data-game-canvas]')?.__quoguri", timeout=20000)
        time.sleep(0.5)
        portrait.screenshot(path=str(OUT / "verify-outing-mobile-portrait.png"))
        portrait.close()

        mobile = browser.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1)
        mobile.goto(url, wait_until="networkidle")
        mobile.wait_for_function("() => !!document.querySelector('[data-game-canvas]')?.__quoguri", timeout=20000)
        mobile.click("[data-game-start]")
        time.sleep(1.0)
        game = Game(mobile)
        box = game.refresh()
        print("  가로 캔버스", {k: round(v) for k, v in box.items()})
        assert box["width"] < 560, f"가로 화면에서 캔버스가 화면 높이에 맞게 줄지 않았습니다: {box}"
        mobile.screenshot(path=str(OUT / "verify-outing-mobile.png"))
        game.click_spot("nightstand", 0.7)
        st = game.state()
        print("  가로 터치 — 협탁 열림:", st["spots"]["nightstand"]["opened"])
        assert st["spots"]["nightstand"]["opened"], "가로 화면에서 탭이 동작하지 않았습니다"
        mobile.close()

        browser.close()

    httpd.shutdown()
    print("\n콘솔 오류:", len(errors))
    for line in errors[:10]:
        print("  ", line)
    ok = not errors
    print("결과:", "통과" if ok else "확인 필요")
    return 0 if ok else 1


def state_has(game, item_id):
    return item_id in game.state()["found"]


def pick_zones(rect, spot_id, count):
    gap = 6
    if spot_id == "sofa":
        w = (rect["w"] - gap * 2) / 2
        return [
            (rect["x"], rect["y"], w, rect["h"]),
            (rect["x"] + w + gap * 2, rect["y"], w, rect["h"]),
        ]
    w = (rect["w"] - gap * (count - 1)) / count
    return [(rect["x"] + i * (w + gap), rect["y"], w, rect["h"]) for i in range(count)]


if __name__ == "__main__":
    sys.exit(main())
