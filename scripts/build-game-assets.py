#!/usr/bin/env python3
"""
게임 아트 가공 — 생성한 픽셀 아트 원본을 웹에 올릴 형태로 다듬습니다.

  python3 scripts/build-game-assets.py

원본(AI 생성 PNG)은 game-asset-src/ 에 두고, 실제 배포 파일만 public/game-assets/ 에 씁니다.

  · sprite-<이름>.png  : 마젠타 배경을 지우고 96px 높이로 줄인 캐릭터 (8~9KB)
  · <bg>.jpg           : 1200×750 배경 (게임 캔버스용)
  · <bg>-thumb.jpg     : 600×375 썸네일 (홈·전시관 카드용)

AI 원본에 글자·숫자·워터마크가 들어가지 않았는지는 눈으로 확인한 뒤 이 스크립트를 돌립니다.
"""
from pathlib import Path
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "game-asset-src"
OUT = ROOT / "public/game-assets"

SPRITES = {
    "chef": "chef.png",
    "quokka": "quokka-customer.png",
    "cat": "customer-cat.png",
    "bunny": "customer-bunny.png",
    "bear": "customer-bear.png",
}

BACKGROUNDS = {
    "shop-bg": "shop-bg.png",
    "orchard-bg": "orchard-bg.png",
}

SPRITE_HEIGHT = 96
BG_SIZE = (1200, 750)
THUMB_SIZE = (600, 375)


def is_magenta(r: int, g: int, b: int) -> bool:
    # 마젠타(#FF00FF)는 빨강·파랑이 크고 초록이 작습니다.
    return r > 110 and b > 110 and g < min(r, b) * 0.72


def despill(r: int, g: int, b: int) -> tuple[int, int, int]:
    """테두리에 남은 분홍 기운을 초록 기준으로 눌러 줍니다."""
    cap = int(max(r, b) * 0.72)
    if g < cap:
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
            r, g, b, a = px[x, y]
            if is_magenta(r, g, b):
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (*despill(r, g, b), 255)
    bbox = image.getbbox()
    return image.crop(bbox) if bbox else image


def shrink(image: Image.Image, height: int) -> Image.Image:
    width = max(1, round(image.width * height / image.height))
    small = image.resize((width, height), Image.LANCZOS)
    # 도트 팔레트로 정리 — 미세한 그레인이 사라지고 파일도 가벼워집니다.
    alpha = small.getchannel("A")
    rgb = small.convert("RGB").quantize(colors=48, method=Image.MEDIANCUT, dither=Image.NONE)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    px = out.load()
    for y in range(height):
        for x in range(width):
            r, g, b, a = px[x, y]
            px[x, y] = (0, 0, 0, 0) if a < 120 else (r, g, b, 255)
    return out


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    problems = []

    for name, src in SPRITES.items():
        path = SRC / src
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        small = shrink(cut_out(Image.open(path)), SPRITE_HEIGHT)
        target = OUT / f"sprite-{name}.png"
        small.save(target, optimize=True)
        print(f"{str(target.relative_to(ROOT)):48} {small.width}×{small.height}  {target.stat().st_size // 1024}KB")

    for name, src in BACKGROUNDS.items():
        path = SRC / src
        if not path.exists():
            problems.append(f"원본 없음: {path.relative_to(ROOT)}")
            continue
        image = Image.open(path).convert("RGB")
        for suffix, size in (("", BG_SIZE), ("-thumb", THUMB_SIZE)):
            target = OUT / f"{name}{suffix}.jpg"
            image.resize(size, Image.LANCZOS).save(target, quality=88, optimize=True, progressive=True)
            print(f"{str(target.relative_to(ROOT)):48} {size[0]}×{size[1]}  {target.stat().st_size // 1024}KB")

    if problems:
        print("\n".join(problems))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
