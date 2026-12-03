#!/usr/bin/env python3
"""
게임 소품·아이템 스프라이트 가공 — 생성한 픽셀 아트 시트를 잘라 투명 PNG로 만듭니다.

  python3 scripts/build-game-items.py

원본(game-asset-src/items/sheet-*.png)은 마젠타(#FF00FF) 배경 위에 만든
16비트 픽셀 아트 시트입니다. 이 스크립트가 하는 일:

  · 시트를 칸(cols × rows)으로 나눠 칸마다 그림 영역만 잘라 냅니다
  · 마젠타 배경을 투명하게 지우고, 테두리에 남은 분홍 기운(despill)을 눌러 줍니다
  · 칸마다 정한 높이로 줄이고 색을 32색으로 정리해 도트 느낌을 살립니다
  · public/game-assets/items/ 에 저장하고, 눈으로 확인할 대조 시트를 함께 만듭니다

대조 시트: browser/items-contact.png (투명도·윤곽선 확인용)
"""
from collections import deque
from pathlib import Path
import sys

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(__file__).resolve().parent.parent / "game-asset-src" / "items"
OUT = ROOT / "public/game-assets/items"
CONTACT = ROOT / "browser/items-contact.png"

# 칸 순서대로 읽어 왼쪽→오른쪽, 위→아래로 이름을 붙입니다.
SHEETS = [
    {
        "file": "sheet-ingredients-1.png",
        "cols": 3,
        "rows": 2,
        "names": [
            ("ingredient-tangerine", 112),
            ("ingredient-cream", 112),
            ("ingredient-matcha", 112),
            ("ingredient-strawberry", 112),
            ("ingredient-butter", 112),
            ("ingredient-choco", 112),
        ],
    },
    {
        "file": "sheet-items-2.png",
        "cols": 4,
        "rows": 2,
        "names": [
            ("item-tangerine", 112),
            ("item-golden", 112),
            ("item-rotten", 112),
            ("item-bomb", 128),
            ("item-magnet", 104),
            ("item-speed", 104),
            ("item-star", 112),
            ("item-heart", 104),
        ],
    },
    {
        "file": "sheet-props-3.png",
        "cols": 3,
        "rows": 1,
        "names": [
            ("prop-plate", 56),
            ("prop-cake", 64),
            ("prop-basket", 128),
        ],
    },
]

CELL_MARGIN = 6


def is_magenta(r: int, g: int, b: int) -> bool:
    """마젠타(#FF00FF) 판별 — 초록이 아주 낮고 빨강·파랑이 둘 다 높은 색만 지웁니다.

    분홍 하트(250, 110, 172)처럼 초록이 100을 넘는 분홍은 그림으로 남겨야 하므로
    'g < 100' 조건을 함께 봅니다.
    """
    return (
        g < 100
        and r > 170
        and b > 140
        and abs(r - b) < 90
        and (r + b) / 2 - g > 100
    )


def despill(r: int, g: int, b: int) -> tuple[int, int, int]:
    """테두리에 남은 분홍 기운을 초록 기준으로 눌러 줍니다(분홍 그림은 건드리지 않음)."""
    if g >= 0.5 * min(r, b):
        return r, g, b
    keep = 0.72
    r = int(r * keep + g * (1 - keep) * 1.1)
    b = int(b * keep + g * (1 - keep) * 1.1)
    return min(255, max(0, r)), g, min(255, max(0, b))


def cut_out(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    px = image.load()
    width, height = image.size
    for y in range(height):
        for x in range(width):
            r, g, b, _a = px[x, y]
            if is_magenta(r, g, b):
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    return image


def pixelize(image: Image.Image, height: int, colors: int = 48) -> Image.Image:
    """도트 팔레트로 줄입니다 — 그레인이 사라지고 외곽선이 또렷해집니다."""
    width = max(1, round(image.width * height / image.height))
    small = image.resize((width, height), Image.LANCZOS)
    alpha = small.getchannel("A")
    rgb = small.convert("RGB").quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    px = out.load()
    for y in range(height):
        for x in range(width):
            r, g, b, a = px[x, y]
            if a < 110:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    return out


def crop_cell(sheet: Image.Image, col: int, row: int, cols: int, rows: int) -> Image.Image:
    """칸 안에서 그림이 있는 부분만 잘라 냅니다(반짝임 같은 작은 점도 같은 칸에 남습니다)."""
    cw = sheet.width / cols
    ch = sheet.height / rows
    left = int(col * cw)
    top = int(row * ch)
    right = int((col + 1) * cw)
    bottom = int((row + 1) * ch)
    cell = sheet.crop((left, top, right, bottom)).convert("RGBA")

    # 마젠타가 아닌 픽셀을 덩어리로 묶어, 그림의 몸통과 가까운 반짝임만 남깁니다.
    # (배경과 그림 사이에 남은 실오라기 같은 점은 버립니다)
    px = cell.load()
    width, height = cell.size
    mask = [[not is_magenta(*px[x, y][:3]) for x in range(width)] for y in range(height)]
    seen = [[False] * width for _ in range(height)]
    blobs = []
    for sy in range(height):
        for sx in range(width):
            if not mask[sy][sx] or seen[sy][sx]:
                continue
            queue = deque([(sy, sx)])
            seen[sy][sx] = True
            area = 0
            bx0, by0, bx1, by1 = sx, sy, sx, sy
            while queue:
                cy, cx = queue.popleft()
                area += 1
                if cx < bx0:
                    bx0 = cx
                if cy < by0:
                    by0 = cy
                if cx > bx1:
                    bx1 = cx
                if cy > by1:
                    by1 = cy
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < height and 0 <= nx < width and mask[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        queue.append((ny, nx))
            blobs.append((area, (bx0, by0, bx1, by1)))

    if not blobs:
        return cell
    largest = max(area for area, _box in blobs)
    keep = [box for area, box in blobs if area >= max(120, largest * 0.004)]
    minx = min(box[0] for box in keep)
    miny = min(box[1] for box in keep)
    maxx = max(box[2] for box in keep)
    maxy = max(box[3] for box in keep)
    minx = max(0, minx - CELL_MARGIN)
    miny = max(0, miny - CELL_MARGIN)
    maxx = min(cell.width - 1, maxx + CELL_MARGIN)
    maxy = min(cell.height - 1, maxy + CELL_MARGIN)
    return cell.crop((minx, miny, maxx + 1, maxy + 1))


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    CONTACT.parent.mkdir(parents=True, exist_ok=True)
    problems = []
    made = []

    for sheet_def in SHEETS:
        path = SRC / sheet_def["file"]
        if not path.exists():
            problems.append(f"원본 없음: {path}")
            continue
        sheet = Image.open(path)
        cols, rows = sheet_def["cols"], sheet_def["rows"]
        names = sheet_def["names"]
        if len(names) != cols * rows:
            problems.append(f"{path.name}: 칸 수({cols * rows})와 이름 수({len(names)})가 다릅니다")
            continue

        for index, (name, height) in enumerate(names):
            col = index % cols
            row = index // cols
            cell = crop_cell(sheet, col, row, cols, rows)
            sprite = pixelize(cut_out(cell), height)
            target = OUT / f"{name}.png"
            sprite.save(target, optimize=True)
            made.append((name, sprite, target))
            print(f"{str(target.relative_to(ROOT)):52} {sprite.width:>4}×{sprite.height:<4} {target.stat().st_size // 1024:>3}KB")

    # 눈으로 확인할 대조 시트 — 밝은 바탕/어두운 바탕에 나란히 놓습니다.
    if made:
        pad = 16
        label_h = 22
        cell_w = max(image.width for _n, image, _t in made) + pad * 2
        cell_h = max(image.height for _n, image, _t in made) + pad * 2 + label_h
        board = Image.new("RGBA", (cell_w * len(made), cell_h * 2), (255, 255, 255, 255))
        draw = ImageDraw.Draw(board)
        draw.rectangle((0, cell_h, board.width, cell_h * 2), fill=(46, 36, 30, 255))
        for index, (name, image, _target) in enumerate(made):
            for band in range(2):
                top = band * cell_h
                x = index * cell_w + (cell_w - image.width) // 2
                y = top + pad + (cell_h - pad * 2 - label_h - image.height) // 2
                board.alpha_composite(image, (x, y))
            draw.text((index * cell_w + pad, cell_h - label_h + 2), name, fill=(60, 60, 60, 255))
        board.save(CONTACT)
        print(f"\n대조 시트: {CONTACT.relative_to(ROOT)}")

    if problems:
        print("\n".join(problems))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
