#!/usr/bin/env python3
"""
🧳 외출준비 업그레이드 아트 가공 (방 3칸 · 함정 소품 · 도구)

  python3 scripts/outing/build-outing-assets.py

원본은 game-asset-src/new-games/outing-extra/ 에 두고 배포 파일만 만듭니다.

  · bg-dressroom.jpg / bg-livingroom.jpg : 1200×750 방 배경 (게임은 cover 로 그림)
  · outing-*.png                         : 마젠타 시트를 칸으로 잘라 만든 소품·도구 (48~64px)

다른 게임(potion · snack)의 파일은 건드리지 않습니다.
"""
from collections import deque
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / "game-asset-src/new-games/outing-extra"
OUT_BG = ROOT / "public/game-assets/new-games/outing"
OUT_PROP = ROOT / "public/game-assets/new-games/outing"

BG_SIZE = (1200, 750)
THUMB_SIZE = (600, 375)
MARGIN = 6
COLORS = 40

BACKGROUNDS = {
    "bg-dressroom": "bg-dressroom.png",
    "bg-livingroom": "bg-livingroom.png",
}

# 칸 나누기 없이 한 장을 그대로 쓰는 소품
SINGLES = [
    ("prop-slippers.png", "outing-slippers", 64),
]

# (시트 파일, 열, 행, [(이름, 높이), ...])
SHEETS = [
    (
        "outing-props-sheet.png",
        4,
        3,
        [
            ("outing-sock", 64),
            ("outing-remote", 64),
            ("outing-chips", 64),
            ("outing-receipt", 64),
            ("outing-dust", 64),
            ("outing-toy", 64),
            ("outing-earring", 64),
            ("outing-scrunchie", 64),
            ("outing-hook", 64),
            ("outing-sneakers", 64),
            ("outing-blanket", 64),
            ("outing-drawer", 64),
        ],
    ),
]


def is_magenta(r: int, g: int, b: int) -> bool:
    return g < 100 and r > 170 and b > 140 and abs(r - b) < 90 and (r + b) / 2 - g > 100


def despill(r: int, g: int, b: int) -> tuple[int, int, int]:
    if g >= 0.5 * min(r, b):
        return r, g, b
    keep = 0.72
    r = int(r * keep + g * (1 - keep) * 1.1)
    b = int(b * keep + g * (1 - keep) * 1.1)
    return min(255, max(0, r)), g, min(255, max(0, b))


def cut_out(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    px = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, _a = px[x, y]
            if is_magenta(r, g, b):
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    return image


def pixelize(image: Image.Image, height: int) -> Image.Image:
    width = max(1, round(image.width * height / image.height))
    small = image.resize((width, height), Image.LANCZOS)
    alpha = small.getchannel("A")
    rgb = small.convert("RGB").quantize(colors=COLORS, method=Image.MEDIANCUT, dither=Image.NONE)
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
    cw = sheet.width / cols
    ch = sheet.height / rows
    cell = sheet.crop(
        (int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch))
    ).convert("RGBA")
    width, height = cell.size
    px = cell.load()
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
                bx0, by0 = min(bx0, cx), min(by0, cy)
                bx1, by1 = max(bx1, cx), max(by1, cy)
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
    minx = max(0, min(box[0] for box in keep) - MARGIN)
    miny = max(0, min(box[1] for box in keep) - MARGIN)
    maxx = min(cell.width - 1, max(box[2] for box in keep) + MARGIN)
    maxy = min(cell.height - 1, max(box[3] for box in keep) + MARGIN)
    return cell.crop((minx, miny, maxx + 1, maxy + 1))


def main() -> int:
    problems: list[str] = []
    OUT_BG.mkdir(parents=True, exist_ok=True)
    OUT_PROP.mkdir(parents=True, exist_ok=True)

    for name, src in BACKGROUNDS.items():
        path = SRC / src
        if not path.exists():
            problems.append(f"배경 원본 없음: {path.relative_to(ROOT)}")
            continue
        image = Image.open(path).convert("RGB")
        # 비율 1.6 으로 가운데를 남기고 자릅니다 (게임 캔버스 960×600 과 같은 비율)
        target_ratio = BG_SIZE[0] / BG_SIZE[1]
        ratio = image.width / image.height
        if ratio > target_ratio:
            new_w = int(image.height * target_ratio)
            left = (image.width - new_w) // 2
            image = image.crop((left, 0, left + new_w, image.height))
        else:
            new_h = int(image.width / target_ratio)
            top = (image.height - new_h) // 2
            image = image.crop((0, top, image.width, top + new_h))
        for suffix, size in (("", BG_SIZE), ("-thumb", THUMB_SIZE)):
            target = OUT_BG / f"{name}{suffix}.jpg"
            image.resize(size, Image.LANCZOS).save(
                target, quality=88, optimize=True, progressive=True
            )
            print(f"{str(target.relative_to(ROOT)):56} {size[0]}×{size[1]}  {target.stat().st_size // 1024}KB")

    for filename, cols, rows, names in SHEETS:
        path = SRC / filename
        if not path.exists():
            problems.append(f"시트 원본 없음: {path.relative_to(ROOT)}")
            continue
        if len(names) != cols * rows:
            problems.append(f"{filename}: 칸 수와 이름 수가 다릅니다")
            continue
        sheet = Image.open(path)
        for index, (name, height) in enumerate(names):
            col = index % cols
            row = index // cols
            cell = crop_cell(sheet, col, row, cols, rows)
            if cell.getbbox() is None:
                problems.append(f"{filename}: {name} 칸이 비어 있습니다")
                continue
            out = pixelize(cut_out(cell).crop(cell.getbbox()), height)
            target = OUT_PROP / f"{name}.png"
            out.save(target, optimize=True)
            print(f"{str(target.relative_to(ROOT)):56} {out.width}×{out.height}  {target.stat().st_size // 1024}KB")

    for filename, name, height in SINGLES:
        path = SRC / filename
        if not path.exists():
            problems.append(f"소품 원본 없음: {path.relative_to(ROOT)}")
            continue
        image = cut_out(Image.open(path))
        bbox = image.getbbox()
        if bbox is None:
            problems.append(f"{filename}: 그림이 비어 있습니다")
            continue
        out = pixelize(image.crop(bbox), height)
        target = OUT_PROP / f"{name}.png"
        out.save(target, optimize=True)
        print(f"{str(target.relative_to(ROOT)):56} {out.width}×{out.height}  {target.stat().st_size // 1024}KB")

    if problems:
        print("\n".join(problems))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
