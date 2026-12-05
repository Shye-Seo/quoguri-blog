#!/usr/bin/env python3
"""🍰 간식가게 캐릭터 스프라이트 — 마젠타 배경을 지워 투명 PNG 로 저장합니다.

upgrade-v1/_src/chars/*.png (시안에서 다시 그린 16비트 픽셀 캐릭터, 마젠타 배경) →
public/game-assets/snack-v2/char-<name>.png

  python3 scripts/build-snack-chars.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / 'upgrade-v1'
OUT = ROOT / 'public' / 'game-assets' / 'snack-v2'

SOURCES = {
    'chef': '_src/chars/chef.png',
    'quokka': '_src/chars/quokka.png',
    'bunny': '_src/chars/bunny.png',
    'cat': '_src/chars/cat.png',
    'bear': '_src/chars/bear.png',
}


def key_magenta(path):
    img = Image.open(path).convert('RGBA')
    a = np.asarray(img).astype(np.float32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    # 마젠타에 가까울수록 투명: R·B 는 높고 G 는 낮음
    mg = np.minimum(r, b) - g
    near = np.clip((mg - 30) / 90.0, 0, 1)
    alpha = (1 - near) * 255
    # 테두리에 남은 마젠타 번짐 제거(despill)
    spill = near > 0.02
    balance = (r + b) / 2
    r = np.where(spill, np.minimum(r, balance * 0.55 + g * 0.45), r)
    b = np.where(spill, np.minimum(b, balance * 0.55 + g * 0.45), b)
    out = np.dstack([r, g, b, alpha]).astype(np.uint8)
    sprite = Image.fromarray(out, 'RGBA')
    # 알파를 살짝 다듬고(가장자리 계단), 1px 침식 + 블러로 잔여 마젠타 제거
    alpha_img = sprite.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    sprite.putalpha(alpha_img.point(lambda v: int(v * 1.08) if v < 250 else 255))
    return sprite


def trim(img, pad=2):
    bbox = img.getbbox()
    if not bbox:
        return img
    x0, y0, x1, y1 = bbox
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(img.width, x1 + pad), min(img.height, y1 + pad)
    return img.crop((x0, y0, x1, y1))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, src in SOURCES.items():
        path = GEN / src
        if not path.exists():
            print('skip', name, path)
            continue
        sprite = trim(key_magenta(path))
        # 캐릭터는 크게 그려지므로 게임에서 쓰기 좋은 크기로 한 번 줄여 둡니다.
        target_h = 520
        w = round(sprite.width * target_h / sprite.height)
        sprite = sprite.resize((w, target_h), Image.LANCZOS)
        sprite.save(OUT / f'char-{name}.png')
        print(f'{name}: {sprite.size}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
