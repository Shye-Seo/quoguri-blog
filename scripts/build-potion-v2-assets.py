#!/usr/bin/env python3
"""시약연구소 v2 스프라이트 추출기

upgrade-v1/_cells.json 의 crop_box 대로 upgrade-v1/sheet-potions-16.png(시약 16종)와
upgrade-v1/sheet-quokkas-12.png(일체형 변신 쿼카 12종)를 잘라 내고,
#FDF3DC 배경만 투명으로 바꿔 public/game-assets/potion-v2/ 에 PNG 로 저장합니다.

  · 배경은 그림 가장자리에서 이어진 부분만 지웁니다(유리병 안의 크림색 하이라이트는 남김)
  · 경계는 24px 폭으로 부드럽게 알파를 깎아 16비트 도트 가장자리가 거칠지 않게 합니다
  · 각 컷은 3px 투명 여백을 둬서 게임에서 잘리지 않게 합니다

사용:  python3 scripts/build-potion-v2-assets.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'upgrade-v1'
OUT = ROOT / 'public/game-assets/potion-v2'
BG = np.array([253, 243, 220], dtype=np.int16)  # #FDF3DC
PAD = 3


def cut(sheet: Image.Image, box: list[int]) -> Image.Image:
    x, y, w, h = box
    crop = sheet.crop((x, y, x + w, y + h)).convert('RGB')
    arr = np.asarray(crop).astype(np.int16)
    dist = np.max(np.abs(arr - BG), axis=2)

    near = dist <= 30           # 배경과 거의 같은 색
    labels, count = ndimage.label(near)
    border_labels = set(np.unique(np.concatenate([
        labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1],
    ])))
    border_labels.discard(0)
    outside = np.isin(labels, list(border_labels)) if border_labels else np.zeros_like(near)

    alpha = np.full(dist.shape, 1.0, dtype=np.float32)
    ramp = np.clip((dist - 14) / 26.0, 0.0, 1.0) ** 0.85
    ramp[ramp < 0.16] = 0.0
    alpha[outside] = ramp[outside]

    # 크림색 배경이 섞인 반투명 가장자리에서 배경색을 빼 냅니다 (흰 테두리 방지)
    a = alpha[..., None]
    rgb = (arr.astype(np.float32) - (1.0 - a) * BG.astype(np.float32)) / np.maximum(a, 0.2)
    rgb = np.clip(rgb, 0, 255)

    rgba = np.dstack([rgb.astype(np.uint8), (alpha * 255).astype(np.uint8)])
    image = Image.fromarray(rgba, 'RGBA')
    if PAD:
        canvas = Image.new('RGBA', (image.width + PAD * 2, image.height + PAD * 2), (0, 0, 0, 0))
        canvas.paste(image, (PAD, PAD))
        image = canvas
    return image


def main() -> None:
    cells = json.loads((SRC / '_cells.json').read_text())
    OUT.mkdir(parents=True, exist_ok=True)

    jobs = [
        ('sheet-potions-16.png', 'potion', cells['sheet-potions-16.png']['cells']),
        ('sheet-quokkas-12.png', 'quokka', cells['sheet-quokkas-12.png']['cells']),
    ]
    for sheet_name, prefix, list_ in jobs:
        sheet = Image.open(SRC / sheet_name).convert('RGB')
        for cell in list_:
            image = cut(sheet, cell['crop_box'])
            path = OUT / f'{prefix}-{cell["label"]}.png'
            image.save(path, optimize=True)
            print(f'{path.relative_to(ROOT)}  {image.width}x{image.height}')


if __name__ == '__main__':
    main()
