#!/usr/bin/env python3
"""
쿼구리 원작 게임 1~3번(셔터·심야찻집·캐리어) 아트 가공
========================================================

  python3 scripts/original-games/build-assets.py

원본(AI 생성, 마젠타 #FF00FF 배경)은 game-asset-src/original/ 에 두고,
실제 배포 파일만 public/game-assets/original/<게임>/ 에 씁니다.

  · 배경은 1280×720 JPEG(q86)로 줄입니다
  · 스프라이트는 마젠타를 지우고, 큰 덩어리(캐릭터 본체)만 남겨
    여백에 딸려 온 소품을 잘라 냅니다
  · 시트는 칸/간격으로 나눠 각각 투명 PNG 로 만듭니다
  · 눈으로 확인하는 대조 시트는 browser/original-contact-<게임>.png 로 만듭니다
"""

from collections import deque
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent.parent
SRC = ROOT / "game-asset-src/original"
OUT = ROOT / "public/game-assets/original"
CONTACT = ROOT / "browser"

COLORS = 44
MARGIN = 4

# 어두운 방 안에서도 윤곽이 살도록 1픽셀 외곽선을 덧그릴 스프라이트
OUTLINE_NAMES = {"guest-bunny", "guest-cat", "guest-bear"}
OUTLINE_COLOR = (64, 38, 24)

# ── 배경 ──────────────────────────────────────────────────────
BACKGROUNDS = [
    ("shutter", "bg-alley.jpg", "bg-alley.jpg"),
    ("teahouse", "bg-teahouse.jpg", "bg-teahouse.jpg"),
    ("packing", "bg-room.jpg", "bg-room.jpg"),
]

# ── 시트 (칸/간격으로 나눔) ────────────────────────────────────
# (게임, 원본, 출력이름, 목표높이, 나누는 방법)
SHEETS = [
    ("shutter", "subjects.jpg", [("gull", 80), ("cat", 110), ("boat", 92), ("balloon", 120), ("butterfly", 72)], "blobs"),
    ("teahouse", "guests.jpg", [("guest-bunny", 190), ("guest-cat", 178), ("guest-bear", 166)], "blobs"),
    ("teahouse", "props.jpg", [("tea-yuja", 66), ("tea-matcha", 66), ("tea-ginger", 66), ("teapot", 88), ("teacup", 50)], "blobs"),
    ("packing", "items.jpg", [
        ("item-knit", 116), ("item-camera", 116), ("item-pillow", 116), ("item-bottle", 116),
        ("item-sunglasses", 116), ("item-hat", 116), ("item-socks", 116), ("item-book", 116),
        ("item-scarf", 116), ("item-pills", 116), ("item-tangerine", 116), ("item-toothbrush", 116),
    ], "grid4x3"),
]

# ── 낱장 스프라이트: (게임, 원본, 출력이름, 목표높이 또는 ("w", 너비)) ──
SINGLES = [
    ("shutter", "quokka-camera.jpg", "quokka-camera.png", 200),
    ("teahouse", "quokka-tea.jpg", "quokka-tea.png", 232),
    ("packing", "quokka-point.jpg", "quokka-point.png", 232),
    ("packing", "case-open.jpg", "case-open.png", ("w", 520)),
]


def is_magenta(r: int, g: int, b: int) -> bool:
    return g < 110 and r > 165 and b > 135 and (r + b) / 2 - g > 95


def despill(r: int, g: int, b: int) -> tuple[int, int, int]:
    if g >= 0.55 * min(r, b):
        return r, g, b
    keep = 0.7
    r = int(r * keep + g * (1 - keep) * 1.15)
    b = int(b * keep + g * (1 - keep) * 1.15)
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


def components(image: Image.Image):
    """투명하지 않은 덩어리들의 (넓이, bbox) 목록"""
    px = image.load()
    width, height = image.size
    seen = [[False] * width for _ in range(height)]
    blobs = []
    for sy in range(height):
        for sx in range(width):
            if seen[sy][sx] or px[sx, sy][3] == 0:
                continue
            queue = deque([(sy, sx)])
            seen[sy][sx] = True
            area = 0
            x0 = x1 = sx
            y0 = y1 = sy
            while queue:
                cy, cx = queue.popleft()
                area += 1
                x0, y0 = min(x0, cx), min(y0, cy)
                x1, y1 = max(x1, cx), max(y1, cy)
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < height and 0 <= nx < width and not seen[ny][nx] and px[nx, ny][3] > 0:
                        seen[ny][nx] = True
                        queue.append((ny, nx))
            blobs.append((area, (x0, y0, x1, y1)))
    return blobs


def merge_boxes(boxes, gap: int):
    """가까이 붙은 상자를 하나로 합칩니다 (손잡이·그림자처럼 떨어진 부품)"""
    boxes = [list(b) for b in boxes]
    merged = True
    while merged:
        merged = False
        for i in range(len(boxes)):
            for j in range(i + 1, len(boxes)):
                a, b = boxes[i], boxes[j]
                if a[0] - gap <= b[2] and b[0] - gap <= a[2] and a[1] - gap <= b[3] and b[1] - gap <= a[3]:
                    boxes[i] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]
                    boxes.pop(j)
                    merged = True
                    break
            if merged:
                break
    return boxes


def groups(image: Image.Image, gap: int):
    blobs = components(image)
    if not blobs:
        return []
    biggest = max(area for area, _ in blobs)
    keep = [box for area, box in blobs if area >= max(160, biggest * 0.002)]
    boxes = merge_boxes(keep, gap)
    boxes.sort(key=lambda b: b[0])
    return boxes


def add_outline(image: Image.Image, color=OUTLINE_COLOR) -> Image.Image:
    """투명 PNG 둘레에 1픽셀 어두운 선을 둘러 배경과 분리합니다."""
    alpha = image.getchannel("A")
    grown = alpha.filter(ImageFilter.MaxFilter(3))
    ring = Image.new("RGBA", image.size, (*color, 0))
    ring.putalpha(grown)
    return Image.alpha_composite(ring, image)


def resample(image: Image.Image, height: int) -> Image.Image:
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
            if a < 118:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    return out


def save_sprite(image: Image.Image, target: Path, size, problems: list[str], name: str):
    if isinstance(size, tuple) and size[0] == "w":
        height = max(1, round(image.height * size[1] / image.width))
        out = resample(image, height)
        if out.width != size[1]:
            out = out.resize((size[1], height), Image.LANCZOS)
    else:
        out = resample(image, int(size))
    if name in OUTLINE_NAMES:
        out = add_outline(out)
    target.parent.mkdir(parents=True, exist_ok=True)
    out.save(target, optimize=True)
    print(f"  {str(target.relative_to(ROOT)):56} {out.width}×{out.height}  {target.stat().st_size // 1024}KB")
    return out


def case_frame(sheet: Image.Image, box, name: str):
    """캐리어 원본에서 '짐 넣는 아래 칸(크림색 안감)'만 찾아 그 둘레로 잘라 냅니다.
    가로로 눕힌 채 큰 케이스를 화면에 올리면 세로로 너무 길어서, 뚜껑을 덜어 내고
    실제로 짐을 담는 칸 중심으로 보여 줍니다. 격자 좌표 비율을 함께 찍어 줍니다."""
    x0, y0, x1, y1 = box
    region = sheet.crop(box)
    px = region.load()
    seed = (region.width // 2, int(region.height * 0.62))
    sr, sg, sb, _sa = px[seed]
    print(f"  · {name}: 안감 기준색 {sr},{sg},{sb} (씨앗 {seed})")

    def near(x: int, y: int) -> bool:
        if x < 0 or y < 0 or x >= region.width or y >= region.height:
            return False
        r, g, b, a = px[x, y]
        return a > 0 and abs(r - sr) + abs(g - sg) + abs(b - sb) < 30

    seen = set()
    queue = deque([seed])
    seen.add(seed)
    ix0, iy0, ix1, iy1 = seed[0], seed[1], seed[0], seed[1]
    while queue:
        cx, cy = queue.popleft()
        ix0, iy0 = min(ix0, cx), min(iy0, cy)
        ix1, iy1 = max(ix1, cx), max(iy1, cy)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if (nx, ny) not in seen and near(nx, ny):
                seen.add((nx, ny))
                queue.append((nx, ny))
    area = len(seen)
    inner = (ix0, iy0, ix1, iy1)
    print(f"  · {name}: 안감 {inner} (넓이 {area})")
    pad_x = int((ix1 - ix0) * 0.085)
    pad_top = int((iy1 - iy0) * 0.13)
    pad_bottom = int((iy1 - iy0) * 0.20)
    cx0 = max(0, x0 + ix0 - pad_x)
    cy0 = max(0, y0 + iy0 - pad_top)
    cx1 = min(sheet.width, x0 + ix1 + pad_x)
    cy1 = min(sheet.height, y0 + iy1 + pad_bottom)
    crop_w = cx1 - cx0
    crop_h = cy1 - cy0
    grid = (pad_x / crop_w, pad_top / crop_h,
            (ix1 - ix0) / crop_w, (iy1 - iy0) / crop_h)
    print(f"  · {name}: 잘라 낼 상자 {cx0},{cy0}→{cx1},{cy1}  격자 비율 "
          f"x {grid[0]:.4f} y {grid[1]:.4f} w {grid[2]:.4f} h {grid[3]:.4f}")
    return (cx0, cy0, cx1, cy1)


def main() -> int:
    problems: list[str] = []
    made: dict[str, list[tuple[str, Image.Image]]] = {"shutter": [], "teahouse": [], "packing": []}

    # 배경
    for game, src, name in BACKGROUNDS:
        path = SRC / game / src
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        image = Image.open(path).convert("RGB").resize((1280, 720), Image.LANCZOS)
        target = OUT / game / name
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, quality=86, optimize=True, progressive=True)
        print(f"  {str(target.relative_to(ROOT)):56} 1280×720  {target.stat().st_size // 1024}KB")
        made[game].append((name, image.resize((240, 135), Image.LANCZOS).convert("RGBA")))

    # 시트
    for game, src, items, mode in SHEETS:
        path = SRC / game / src
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        sheet = cut_out(Image.open(path))
        if mode == "grid4x3":
            cols, rows = 4, 3
            cw, ch = sheet.width / cols, sheet.height / rows
            for index, (name, size) in enumerate(items):
                col, row = index % cols, index // cols
                cell = sheet.crop((int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch)))
                box = cell.getbbox()
                if not box:
                    problems.append(f"{src}: {name} 칸이 비었습니다")
                    continue
                cell = cell.crop(box)
                out = save_sprite(cell, OUT / game / f"{name}.png", int(size), problems, name)
                made[game].append((name, out))
        else:
            boxes = groups(sheet, gap=max(12, sheet.width // 90))
            if len(boxes) != len(items):
                print(f"  ! {src}: 덩어리 {len(boxes)}개 (기대 {len(items)}개) — 큰 것부터 맞춰 자릅니다")
                boxes.sort(key=lambda b: (b[2] - b[0]) * (b[3] - b[1]), reverse=True)
                boxes = sorted(boxes[: len(items)], key=lambda b: b[0])
            for (name, size), box in zip(items, boxes):
                cell = sheet.crop((max(0, box[0] - MARGIN), max(0, box[1] - MARGIN), box[2] + MARGIN + 1, box[3] + MARGIN + 1))
                out = save_sprite(cell, OUT / game / f"{name}.png", int(size), problems, name)
                made[game].append((name, out))

    # 낱장
    for game, src, name, size in SINGLES:
        path = SRC / game / src
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        sheet = cut_out(Image.open(path))
        boxes = groups(sheet, gap=max(16, sheet.width // 60))
        if not boxes:
            problems.append(f"{src}: 그려진 부분이 없습니다")
            continue
        # 가장 큰 덩어리(캐릭터 본체)만 남깁니다 — 옆에 딸려 온 소품 제거
        boxes.sort(key=lambda b: (b[2] - b[0]) * (b[3] - b[1]), reverse=True)
        box = boxes[0]
        print(f"  · {src}: 덩어리 {len(boxes)}개 중 본체 {box} 사용")
        if name.startswith("case"):
            box = case_frame(sheet, box, name)
            cell = sheet.crop(box)
            out = save_sprite(cell, OUT / game / name, size, problems, name)
            made[game].append((name, out))
            continue
        cell = sheet.crop((max(0, box[0] - MARGIN), max(0, box[1] - MARGIN), min(sheet.width, box[2] + MARGIN + 1), min(sheet.height, box[3] + MARGIN + 1)))
        out = save_sprite(cell, OUT / game / name, size, problems, name)
        made[game].append((name, out))

    # 대조 시트
    for game, entries in made.items():
        if not entries:
            continue
        pad, label_h = 14, 20
        cell_w = max(image.width for _n, image in entries) + pad * 2
        cell_h = max(image.height for _n, image in entries) + pad * 2 + label_h
        board = Image.new("RGBA", (cell_w * len(entries), cell_h * 2), (255, 248, 236, 255))
        draw = ImageDraw.Draw(board)
        draw.rectangle((0, cell_h, board.width, cell_h * 2), fill=(33, 28, 26, 255))
        for index, (name, image) in enumerate(entries):
            for band in range(2):
                top = band * cell_h
                x = index * cell_w + (cell_w - image.width) // 2
                y = top + pad + (cell_h - pad * 2 - label_h - image.height) // 2
                board.alpha_composite(image, (x, y))
            draw.text((index * cell_w + pad, cell_h - label_h + 4), name, fill=(90, 76, 62, 255))
        target = CONTACT / f"original-contact-{game}.png"
        board.save(target)
        print(f"  대조 시트 {target.relative_to(ROOT)}")

    if problems:
        print("\n".join(problems))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
