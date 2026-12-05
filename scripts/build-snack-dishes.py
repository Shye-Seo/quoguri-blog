#!/usr/bin/env python3
"""완성 디저트 스프라이트 크롭 — 🍰 간식가게 업그레이드 v2

upgrade-v1/sheet-dishes-12.png 의 12종 완성 디저트를 upgrade-v1/_cells.json 의
crop_box 좌표 그대로 잘라 내고, 배경 #FDF3DC 를 투명하게 지워
public/game-assets/snack-v2/dish-<label>.png 로 저장합니다.

  · 배경 제거: 테두리에서 시작하는 flood fill(부드러운 가장자리 흡수) + 가장자리 알파 램프
  · 김(steam)은 스프라이트 안에 남깁니다 — 계획안 5-2 ③ "김이 스프라이트에 포함된 2프레임"
  · 크롭 박스가 옆 칸으로 넘치는 경우(예: golden-croissant)에는 원본 칸 경계에서 잘라
    이웃 디저트가 섞이지 않게 합니다.

    python3 scripts/build-snack-dishes.py [--preview]
"""
import json
import sys
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEET = ROOT / 'upgrade-v1' / 'sheet-dishes-12.png'
CELLS = ROOT / 'upgrade-v1' / '_cells.json'
OUT = ROOT / 'public' / 'game-assets' / 'snack-v2'
BG = (253, 243, 220)

# 투명 처리 임계값 (RGB 유클리드 거리)
HARD = 14.0   # 이보다 가까우면 완전 투명
SOFT = 34.0   # 이보다 멀면 완전 불투명, 사이는 알파 램프
FILL = 46.0   # flood fill 이 배경으로 삼키는 한계


def dist(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) ** 0.5


def cut_box(cell):
    x, y, w, h = cell['crop_box']
    cx, cy, cw, ch = cell['cell_rect']
    x0, y0 = max(x, cx), max(y, cy)
    x1, y1 = min(x + w, cx + cw), min(y + h, cy + ch)
    return x0, y0, x1 - x0, y1 - y0


def strip_background(img):
    """테두리 flood fill 로 배경을 찾고, 가장자리는 알파 램프로 부드럽게 지웁니다."""
    w, h = img.size
    px = img.load()
    seen = bytearray(w * h)
    queue = deque()

    def push(x, y):
        i = y * w + x
        if seen[i]:
            return
        if dist(px[x, y], BG) <= FILL:
            seen[i] = 1
            queue.append((x, y))

    for x in range(w):
        push(x, 0)
        push(x, h - 1)
    for y in range(h):
        push(0, y)
        push(w - 1, y)

    while queue:
        x, y = queue.popleft()
        if x > 0:
            push(x - 1, y)
        if x < w - 1:
            push(x + 1, y)
        if y > 0:
            push(x, y - 1)
        if y < h - 1:
            push(x, y + 1)

    out = img.convert('RGBA')
    dst = out.load()
    for y in range(h):
        for x in range(w):
            i = y * w + x
            d = dist(px[x, y], BG)
            if seen[i]:
                # 배경 영역: 가까울수록 완전 투명, 가장자리는 살짝 남깁니다
                alpha = 0 if d <= HARD else int(round(255 * min(1.0, (d - HARD) / 26.0) * 0.85))
            else:
                alpha = 255 if d >= SOFT else int(round(255 * max(0.0, (d - HARD) / (SOFT - HARD))))
            r, g, b, _ = dst[x, y]
            dst[x, y] = (r, g, b, alpha)
    return out


def main():
    preview = '--preview' in sys.argv
    data = json.loads(CELLS.read_text())
    sheet = Image.open(SHEET).convert('RGB')
    cards = []
    for cell in data['sheet-dishes-12.png']['cells']:
        x, y, w, h = cut_box(cell)
        tile = sheet.crop((x, y, x + w, y + h))
        tile = strip_background(tile)
        bbox = tile.getbbox()
        if bbox:
            pad = 2
            left = max(0, bbox[0] - pad)
            top = max(0, bbox[1] - pad)
            right = min(tile.width, bbox[2] + pad)
            bottom = min(tile.height, bbox[3] + pad)
            tile = tile.crop((left, top, right, bottom))
        OUT.mkdir(parents=True, exist_ok=True)
        name = f"dish-{cell['label']}.png"
        tile.save(OUT / name)
        print(f"{name:38s} {tile.size[0]}x{tile.size[1]}")
        cards.append((cell['label'], tile.copy()))

    if preview:
        # 검수용 — 체크무늬 위에 12종을 160px 칸으로 늘어놓습니다
        cols, cellw, cellh = 4, 190, 190
        rows = (len(cards) + cols - 1) // cols
        sheet_out = Image.new('RGBA', (cols * cellw, rows * cellh), (255, 255, 255, 255))
        for i in range(0, sheet_out.width, 16):
            for j in range(0, sheet_out.height, 16):
                if (i // 16 + j // 16) % 2 == 0:
                    for yy in range(j, min(j + 16, sheet_out.height)):
                        for xx in range(i, min(i + 16, sheet_out.width)):
                            sheet_out.putpixel((xx, yy), (226, 226, 226, 255))
        for idx, (label, tile) in enumerate(cards):
            scale = min(160 / tile.width, 160 / tile.height)
            thumb = tile.resize((max(1, int(tile.width * scale)), max(1, int(tile.height * scale))), Image.NEAREST)
            cx = (idx % cols) * cellw + cellw // 2
            cy = (idx // cols) * cellh + cellh // 2
            sheet_out.alpha_composite(thumb, (cx - thumb.width // 2, cy - thumb.height // 2))
        target = ROOT / 'upgrade-v1' / 'verify-snack-dishes.png'
        sheet_out.convert('RGB').save(target)
        print('preview →', target)


if __name__ == '__main__':
    main()
