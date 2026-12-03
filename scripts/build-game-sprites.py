#!/usr/bin/env python3
"""
게임 소품 스프라이트 가공 — 새로 뽑은 16비트 픽셀 아트를 투명 PNG로 만듭니다.

  python3 scripts/build-game-sprites.py

원본은 `images` CLI 로 만든 마젠타(#FF00FF) 배경 PNG 이고,
game-asset-src/extras/ 에 둡니다(game-asset-src/ 는 커밋하지 않습니다).
이 스크립트가 하는 일은 build-game-items.py 와 같습니다.

  · 마젠타 배경을 투명하게 지우고 테두리 분홍 기운(despill)을 눌러 줍니다
  · 그림 영역만 잘라 낸 뒤 목표 높이로 줄이고 48색으로 정리해 도트 느낌을 살립니다
  · public/game-assets/items/ 에 저장하고, 눈으로 확인할 대조 시트를 만듭니다

대조 시트: browser/sprites-contact.png
"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "game-asset-src" / "extras"
OUT = ROOT / "public/game-assets/items"
CONTACT = ROOT / "browser/sprites-contact.png"

# (원본 파일, 출력 이름, 목표 높이)
SPRITES = [
    ("boss-rotten-king.png", "boss-rotten-king.png", 250),
    ("prop-plate-flat.png", "prop-plate.png", 96),
    ("prop-note-flat.png", "prop-note.png", 118),
    ("prop-pencil-flat.png", "prop-pencil.png", 58),
    ("prop-peel.png", "prop-peel.png", 46),
    ("prop-book.png", "prop-book.png", 84),
]


def is_magenta(r: int, g: int, b: int) -> bool:
    """마젠타(#FF00FF) 판별 — 초록이 아주 낮고 빨강·파랑이 둘 다 높은 색만 지웁니다."""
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
    width, height = image.size
    for y in range(height):
        for x in range(width):
            r, g, b, _a = px[x, y]
            if is_magenta(r, g, b):
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    bbox = image.getbbox()
    return image.crop(bbox) if bbox else image


def shrink(image: Image.Image, height: int, colors: int = 48) -> Image.Image:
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


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    CONTACT.parent.mkdir(parents=True, exist_ok=True)
    made = []
    problems = []
    for source, name, height in SPRITES:
        path = SRC / source
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        sprite = shrink(cut_out(Image.open(path)), height)
        target = OUT / name
        sprite.save(target, optimize=True)
        made.append((name, sprite))
        print(f"{str(target.relative_to(ROOT)):52} {sprite.width:>4}×{sprite.height:<4} {target.stat().st_size // 1024:>3}KB")

    if made:
        pad = 18
        label_h = 20
        cell_w = max(image.width for _n, image in made) + pad * 2
        cell_h = max(image.height for _n, image in made) + pad * 2 + label_h
        board = Image.new("RGBA", (cell_w * len(made), cell_h * 2), (255, 255, 255, 255))
        draw = ImageDraw.Draw(board)
        draw.rectangle((0, cell_h, board.width, cell_h * 2), fill=(46, 36, 30, 255))
        for index, (name, image) in enumerate(made):
            for band in range(2):
                x = index * cell_w + (cell_w - image.width) // 2
                y = band * cell_h + pad + (cell_h - pad * 2 - label_h - image.height) // 2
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
