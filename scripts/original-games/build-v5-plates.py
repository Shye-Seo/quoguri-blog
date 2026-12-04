#!/usr/bin/env python3
"""
v5 시안(1672×941) → 게임 무대 판(1280×720)
================================================

  python3 scripts/original-games/build-v5-plates.py

v5 시안 그대로 1:1 로 쓰기 위해, 시안 그림에서 무대 판과 뷰파인더 바다를 잘라 냅니다.

  · shutter-stage.jpg   셔터: 시안 전체(골목·쿼카·프레임·셔터 단추·HUD 상자)
  · shutter-sea.jpg     셔터: 뷰파인더 안쪽 바다 — 가운데 십자선과 작은 배를 지운 판
  · teahouse-stage.jpg  찻집: 시안 전체
  · packing-stage.png   캐리어: 시안 전체에서 짐칸 안쪽을 투명하게 뚫은 판

HUD 상자는 시안에 그려진 것을 그대로 두고, 코드가 그 위에 같은 모양의 상자를 다시 그려
숫자만 바꿉니다. 그래서 판에는 HUD 가 남아 있어도 됩니다.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / "browser/game-original-v5"
OUT = ROOT / "public/game-assets/original/v5"

S = 1280 / 1672  # 시안 좌표 → 무대 좌표


def sc(v):
    return int(round(v * S))


def load(name):
    return Image.open(SRC / name).convert("RGB")


def resize(im):
    return im.resize((1280, 720), Image.LANCZOS)


# ── 셔터 ─────────────────────────────────────────────────────
# 뷰파인더 안쪽(사진 영역) — 시안 좌표
VF = (51, 201, 1021, 830)
# 가운데 십자선과 작은 배 — 지울 영역
ERASE = [(496, 462, 572, 540), (296, 534, 366, 578)]


def erase_marks(im):
    """십자선·배를 좌우 이웃 픽셀 보간으로 지웁니다(하늘·바다 그라데이션이라 티가 안 납니다)."""
    a = np.asarray(im).astype(float)
    h, w, _ = a.shape
    for (x0, y0, x1, y1) in ERASE:
        for y in range(y0, y1):
            left = a[y, max(0, x0 - 3):x0].mean(axis=0)
            right = a[y, x1:min(w, x1 + 3)].mean(axis=0)
            span = max(1, x1 - x0)
            for x in range(x0, x1):
                t = (x - x0) / span
                a[y, x] = left * (1 - t) + right * t
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def build_shutter():
    im = load("1-shutter.jpg")
    resize(im).save(OUT / "shutter-stage.jpg", quality=90, optimize=True)

    sea = im.crop(VF)
    sea = erase_marks(sea)
    sea.resize((sc(VF[2] - VF[0]), sc(VF[3] - VF[1])), Image.LANCZOS).save(
        OUT / "shutter-sea.jpg", quality=92, optimize=True
    )


# ── 찻집 ─────────────────────────────────────────────────────
def build_teahouse():
    im = load("2-teahouse.jpg")
    resize(im).save(OUT / "teahouse-stage.jpg", quality=90, optimize=True)


# ── 캐리어 ───────────────────────────────────────────────────
# 짐칸 안쪽 — 시안 좌표. 캐리어가 살짝 기울어 있어 사각형이 아니라 사다리꼴입니다.
GRID_QUAD = [(508, 354), (1006, 362), (1028, 664), (482, 692)]

# 니트의 윗단이 짐칸 위 테두리까지 올라와 있어, 뚫으면 테두리에 옷자락이 남습니다.
# 그 띠만 바로 위 테두리 색으로 덮습니다.
KNIT_PATCH = (500, 322, 720, 358, -26)


def patch_knit(im):
    a = np.asarray(im).astype(int)
    x0, y0, x1, y1, dy = KNIT_PATCH
    a[y0:y1, x0:x1] = a[y0 + dy : y1 + dy, x0:x1]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def build_packing():
    im = patch_knit(load("3-packing.jpg"))
    plate = resize(im).convert("RGBA")
    mask = Image.new("L", plate.size, 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(sc(x), sc(y)) for x, y in GRID_QUAD], fill=255)
    alpha = np.asarray(plate.getchannel("A")).astype(np.uint8)
    alpha[np.asarray(mask) > 127] = 0
    plate.putalpha(Image.fromarray(alpha))
    plate.save(OUT / "packing-stage.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build_shutter()
    build_teahouse()
    build_packing()
    for f in sorted(OUT.iterdir()):
        print(f"{f.name:24s} {f.stat().st_size/1024:8.1f} KB")
