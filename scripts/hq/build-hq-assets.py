#!/usr/bin/env python3
"""
신규 게임 6종 리디자인용 16비트 픽셀 아트 가공.

  python3 scripts/hq/build-hq-assets.py

원본(AI 생성 PNG, 마젠타 #FF00FF 배경)은 game-asset-src/hq/ 에 두고,
배포 파일만 public/game-assets/hq/ 에 씁니다.

  · 시트를 칸으로 나눠 그림 영역만 잘라 냅니다
  · 마젠타 배경을 지우고 테두리 분홍 기운(despill)을 눌러 줍니다
  · 칸마다 정한 높이로 줄이고 40색으로 정리해 16비트 도트 느낌을 살립니다
  · 눈으로 확인할 대조 시트는 browser/hq-contact-<묶음>.png 로 만듭니다

게임 코드는 src/scripts/games/hq-art.js 가 이 파일들을 불러 씁니다.
"""
from collections import deque
from pathlib import Path
import sys

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / "game-asset-src/hq"
OUT = ROOT / "public/game-assets/hq"
CONTACT = ROOT / "browser"

MARGIN = 6
COLORS = 40

# (시트 파일, 묶음, 열, 행, [(이름, 높이), ...])
SHEETS = [
    (
        "hero-sheet.png",
        "hero",
        4,
        3,
        [
            ("hero-idle", 104),
            ("hero-walk", 104),
            ("hero-cheer", 104),
            ("hero-hold", 104),
            ("hero-wink", 104),
            ("hero-shock", 104),
            ("hero-sleep", 104),
            ("hero-reach", 104),
            ("hero-sit", 104),
            ("hero-jump", 104),
            ("hero-smug", 104),
            ("hero-cry", 104),
        ],
    ),
    (
        "outing-pajama-sheet.png",
        "outing",
        2,
        2,
        [
            ("pj-note", 118),
            ("pj-walk", 118),
            ("pj-reach", 118),
            ("pj-cheer", 118),
        ],
    ),
    (
        "choco-sheet.png",
        "choco",
        4,
        3,
        [
            ("choco-heart-pink", 62),
            ("choco-star-pink", 62),
            ("choco-round-pink", 62),
            ("choco-square-pink", 62),
            ("choco-heart-dark", 62),
            ("choco-star-dark", 62),
            ("choco-round-dark", 62),
            ("choco-square-dark", 62),
            ("choco-heart-cream", 62),
            ("choco-star-cream", 62),
            ("choco-round-cream", 62),
            ("choco-square-cream", 62),
        ],
    ),
    (
        "potion-costume-sheet.png",
        "potion",
        3,
        3,
        [
            ("costume-wings", 78),
            ("costume-wizard", 104),
            ("costume-crown-flower", 62),
            ("costume-crown-star", 62),
            ("costume-mic", 92),
            ("costume-glasses", 44),
            ("costume-shades", 44),
            ("costume-suit", 96),
            ("costume-briefcase", 74),
        ],
    ),
    (
        "makeup-face-sheet.png",
        "makeup",
        4,
        2,
        [
            ("face-neutral", 430),
            ("face-joy", 430),
            ("face-sad", 430),
            ("face-shock", 430),
            ("face-wink", 430),
            ("face-sleep", 430),
            ("face-munch", 430),
            ("face-smug", 430),
        ],
    ),
    (
        "makeup-mask-sheet.png",
        "makeup",
        3,
        2,
        [
            ("mask-eye-l", 74),
            ("mask-eye-r", 74),
            ("mask-blush", 86),
            ("mask-blush-2", 86),
            ("mask-lip", 58),
            ("mask-liner", 52),
        ],
    ),
]

# 마젠타 배경 없이 그대로 쓰는 그림
SINGLES = [
    ("wood-texture.png", "texture", "wood", 512, False),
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


def pixelize(image: Image.Image, height: int, colors: int = COLORS) -> Image.Image:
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
    cw = sheet.width / cols
    ch = sheet.height / rows
    cell = sheet.crop((int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch))).convert("RGBA")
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


def contact_sheet(group: str, made: list[tuple[str, Image.Image]]) -> None:
    if not made:
        return
    pad, label_h = 16, 22
    cell_w = max(image.width for _n, image in made) + pad * 2
    cell_h = max(image.height for _n, image in made) + pad * 2 + label_h
    board = Image.new("RGBA", (cell_w * len(made), cell_h * 2), (255, 248, 236, 255))
    draw = ImageDraw.Draw(board)
    draw.rectangle((0, cell_h, board.width, cell_h * 2), fill=(46, 36, 30, 255))
    for index, (name, image) in enumerate(made):
        for band in range(2):
            top = band * cell_h
            x = index * cell_w + (cell_w - image.width) // 2
            y = top + pad + (cell_h - pad * 2 - label_h - image.height) // 2
            board.alpha_composite(image, (x, y))
        draw.text((index * cell_w + pad, cell_h - label_h + 4), name, fill=(70, 70, 70, 255))
    target = CONTACT / f"hq-contact-{group}.png"
    board.save(target)
    print(f"  대조 시트  {target.relative_to(ROOT)}")


def main() -> int:
    problems: list[str] = []
    by_group: dict[str, list[tuple[str, Image.Image]]] = {}
    OUT.mkdir(parents=True, exist_ok=True)
    CONTACT.mkdir(parents=True, exist_ok=True)

    for filename, group, cols, rows, names in SHEETS:
        path = SRC / filename
        if not path.exists():
            problems.append(f"시트 원본 없음: {path.relative_to(ROOT)}")
            continue
        if len(names) != cols * rows:
            problems.append(f"{filename}: 칸 수와 이름 수가 다릅니다")
            continue
        sheet = Image.open(path)
        for index, (name, height) in enumerate(names):
            cell = crop_cell(sheet, index % cols, index // cols, cols, rows)
            sprite = pixelize(cut_out(cell), height)
            target = OUT / f"{name}.png"
            sprite.save(target, optimize=True)
            print(f"  {str(target.relative_to(ROOT)):52} {sprite.width:>4}×{sprite.height:<4} {target.stat().st_size // 1024}KB")
            by_group.setdefault(group, []).append((name, sprite))

    for filename, group, name, height, cut in SINGLES:
        path = SRC / filename
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        image = Image.open(path).convert("RGBA")
        if cut:
            image = cut_out(image)
            # 잘라 낸 뒤 여백을 정리
            bbox = image.getbbox()
            if bbox:
                image = image.crop(bbox)
        sprite = pixelize(image, height)
        suffix = ".png" if cut else ".png"
        target = OUT / f"{name}{suffix}"
        sprite.save(target, optimize=True)
        print(f"  {str(target.relative_to(ROOT)):52} {sprite.width:>4}×{sprite.height:<4} {target.stat().st_size // 1024}KB")
        by_group.setdefault(group, []).append((name, sprite))

    for group, made in by_group.items():
        contact_sheet(group, made)

    if problems:
        print("\n".join(problems))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
