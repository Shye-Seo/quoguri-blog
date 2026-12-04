#!/usr/bin/env python3
"""
4번 시안 → 게임 무대 판 (제주 엽서 배달부)
=========================================

  python3 scripts/original-games/build-postcard-stage.py

v5 시안(`browser/game-original-v5/4-postcard.jpg`)을 게임이 그대로 쓰는 판으로 만듭니다.
1~3번 게임이 쓰는 `build-v5-plates.py` 와 같은 방식입니다.

  · 시안 전체를 1280×720 으로 줄입니다 (스쿠터·쿼카·성산일출봉·돌하르방 그대로)
  · 시안에 박혀 있는 HUD 판 세 개(남은 거리·귤·엽서)는 지웁니다.
    하늘 그라데이션이라 좌우 이웃 픽셀을 이어 붙이면 티가 나지 않습니다.
    게임은 같은 자리에 같은 모양의 판을 다시 그려 숫자만 바꿉니다.

결과: public/game-assets/original/postcard/stage.jpg (1280×720, q88)
"""

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / "browser/game-original-v5/4-postcard.jpg"
OUT = ROOT / "public/game-assets/original/postcard/stage.jpg"

# 시안 좌표(960×600 기준)에서 지울 HUD 판 — 게임이 다시 그리는 자리
BOXES = [
    (8, 14, 160, 100),    # 남은 거리
    (8, 108, 152, 172),   # 귤
    (726, 12, 948, 110),  # 엽서 3/5
]
S = 960 / 1280  # 960 기준 좌표 → 1280 판 좌표


def erase_rect(a: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> None:
    """가로 방향으로 좌우 이웃 픽셀을 보간해 채웁니다."""
    height, width, _ = a.shape
    x0 = max(0, min(width - 1, x0))
    x1 = max(x0 + 1, min(width, x1))
    y0 = max(0, min(height - 1, y0))
    y1 = max(y0 + 1, min(height, y1))
    for y in range(y0, y1):
        left = a[y, max(0, x0 - 2):x0].mean(axis=0)
        right = a[y, x1:min(width, x1 + 2)].mean(axis=0)
        span = x1 - x0
        for i, x in enumerate(range(x0, x1)):
            t = (i + 0.5) / span
            a[y, x] = left * (1 - t) + right * t


def main() -> None:
    image = Image.open(SRC).convert("RGB").resize((1280, 720), Image.LANCZOS)
    a = np.asarray(image).astype(float)
    for (x0, y0, x1, y1) in BOXES:
        erase_rect(a, int(x0 / S), int(y0 / S), int(x1 / S), int(y1 / S))
    result = Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    result.save(OUT, quality=88, optimize=True, progressive=True)
    print("saved", OUT, result.size)


if __name__ == "__main__":
    main()
