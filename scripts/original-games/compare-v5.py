#!/usr/bin/env python3
"""v5 시안 vs 수정 후 플레이 화면 나란히 비교 이미지

  python3 scripts/original-games/compare-v5.py

만드는 파일
  browser/compare-v5-45.png   위: v5 시안(4·5번) / 아래: 실제 플레이 화면
"""

import pathlib

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
BROWSER = ROOT / "browser"
PAIRS = [
    ("4번 제주 엽서 배달부", BROWSER / "game-original-v5/4-postcard.jpg", BROWSER / "game-postcard-play.png"),
    ("5번 빈티지 마켓 흥정왕", BROWSER / "game-original-v5/5-market.jpg", BROWSER / "game-market-play.png"),
]
OUT = BROWSER / "compare-v5-45.png"
FONT_PATH = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
CELL = (940, 588)
GAP = 18
LABEL = 34
PAD = 20


def fit(path):
    """게임 화면과 같은 방식(cover)으로 잘라 맞춥니다 — 16:9 시안도 같은 비율로 비교되게."""
    image = Image.open(path).convert("RGB")
    scale = max(CELL[0] / image.width, CELL[1] / image.height)
    size = (max(CELL[0], round(image.width * scale)), max(CELL[1], round(image.height * scale)))
    image = image.resize(size, Image.LANCZOS)
    left = (size[0] - CELL[0]) // 2
    top = (size[1] - CELL[1]) // 2
    return image.crop((left, top, left + CELL[0], top + CELL[1]))


def main():
    width = PAD * 2 + CELL[0] * 2 + GAP
    height = PAD * 2 + (LABEL + CELL[1]) * 2 + GAP
    canvas = Image.new("RGB", (width, height), (34, 28, 22))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype(FONT_PATH, 20)
    except Exception:
        font = ImageFont.load_default()

    for index, (title, concept_path, play_path) in enumerate(PAIRS):
        x = PAD + index * (CELL[0] + GAP)
        draw.text((x + 2, PAD - 4), f"v5 시안 · {title}", fill=(255, 224, 170), font=font)
        canvas.paste(fit(concept_path), (x, PAD + LABEL - 12))

        y = PAD + LABEL + CELL[1] + GAP
        label = "수정 후 실제 플레이" if play_path.exists() else "수정 후 실제 플레이 (없음)"
        draw.text((x + 2, y - 16), label, fill=(180, 226, 190), font=font)
        if play_path.exists():
            canvas.paste(fit(play_path), (x, y + LABEL - 14))

    canvas.save(OUT)
    print("saved", OUT, canvas.size)


if __name__ == "__main__":
    main()
