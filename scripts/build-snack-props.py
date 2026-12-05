#!/usr/bin/env python3
"""🍰 간식가게 소품 에셋 — 시안(snack-upgrade.png)에서 그대로 잘라 냅니다.

  · pan-empty.png   무쇠 프라이팬(빈 팬) — 시안의 세 번째 팬
  · plate-empty.png 흰 접시(음식 없이) — 시안의 접시에서 요리를 지우고 안쪽을 채움
  · shop-counter.jpg 시안과 같은 비율의 카운터 배경 — 배경 원본의 카운터 윗면을 넓혀
                     시안처럼 팬이 올라앉을 깊이를 만듭니다

  python3 scripts/build-snack-props.py [--preview]
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
DESIGN = ROOT / 'upgrade-v1' / 'snack-upgrade.png'
BG = ROOT / 'public' / 'game-assets' / 'shop-bg.jpg'
OUT = ROOT / 'public' / 'game-assets' / 'snack-v2'


def luminance(a):
    return a[:, :, 0] * 0.3 + a[:, :, 1] * 0.59 + a[:, :, 2] * 0.11


def saturation(a):
    mx = a.max(axis=2)
    mn = a.min(axis=2)
    return (mx - mn) / np.maximum(mx, 1)


def flood_outside(body):
    """테두리에서 번지는 배경 영역을 찾습니다."""
    h, w = body.shape
    outside = np.zeros((h, w), bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not body[y, x] and not outside[y, x]:
                outside[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not body[y, x] and not outside[y, x]:
                outside[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not body[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                dq.append((ny, nx))
    return ~outside


def largest_blob(mask):
    """가장 큰 덩어리만 남깁니다(게이지 바 같은 딴 섬 제거)."""
    h, w = mask.shape
    seen = np.zeros((h, w), bool)
    best = []
    for y0 in range(h):
        for x0 in range(w):
            if not mask[y0, x0] or seen[y0, x0]:
                continue
            dq = deque([(y0, x0)])
            seen[y0, x0] = True
            blob = []
            while dq:
                y, x = dq.popleft()
                blob.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        dq.append((ny, nx))
            if len(blob) > len(best):
                best = blob
    out = np.zeros((h, w), bool)
    for y, x in best:
        out[y, x] = True
    return out


def cut(img, box, *, thr=120, sat_lim=0.52, l_lim=180, grow=3, blur=0.9, sat_max=None):
    crop = img.crop(box)
    a = np.asarray(crop).astype(np.float32)
    l = luminance(a)
    s = saturation(a)
    if sat_max is not None:
        # 나무(채도 0.7~0.85)와 무쇠(채도 0.35~0.55)를 채도로 갈라냅니다.
        body = (s < sat_max) & (l < l_lim)
    else:
        body = (l < thr) | ((s < sat_lim) & (l < l_lim))
    # 가장 큰 덩어리만 남긴 뒤, 그 안쪽 구멍(테두리 하이라이트·바닥 반사)을 채웁니다.
    mask = flood_outside(largest_blob(body))
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(grow))
    m = m.filter(ImageFilter.GaussianBlur(blur))
    alpha = np.asarray(m).astype(np.uint8)
    rgba = np.dstack([np.asarray(crop).astype(np.uint8), alpha])
    return Image.fromarray(rgba, 'RGBA')


def build_pan(img):
    # 시안의 빈 팬(가장 오른쪽) — 아래 게이지 바는 가장 큰 덩어리만 남겨 자동으로 빠집니다.
    pan = cut(img, (948, 720, 1180, 908), l_lim=205, sat_max=0.60, grow=3, blur=0.9)
    bbox = pan.getbbox()
    pan = pan.crop(bbox)
    pan.save(OUT / 'pan-empty.png')
    return pan.size


def build_plate(img):
    """빈 접시 — 시안 접시의 테두리를 그대로 쓰고, 요리가 있던 안쪽만 크림색으로 덮습니다."""
    crop = img.crop((1178, 775, 1428, 884))
    a = np.asarray(crop).astype(np.float32)
    l = luminance(a)
    s = saturation(a)
    plate = (l > 168) & (s < 0.46)
    mask = flood_outside(largest_blob(plate))
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2, (y1 - y0) / 2

    base = np.asarray(crop).astype(np.uint8).copy()
    well = Image.new('L', (crop.width, crop.height), 0)
    wd = ImageDraw.Draw(well)
    wd.ellipse((cx - rx * 0.70, cy - ry * 0.58, cx + rx * 0.70, cy + ry * 0.74), fill=255)
    well = np.asarray(well).astype(np.float32) / 255.0
    well = well[:, :, None]

    # 안쪽 홈 — 위는 살짝 그늘, 아래는 밝은 크림
    grad = np.zeros((crop.height, crop.width, 3), np.float32)
    for y in range(crop.height):
        t = np.clip((y - (cy - ry)) / max(1, 2 * ry), 0, 1)
        grad[y, :, 0] = 226 + 26 * t
        grad[y, :, 1] = 208 + 30 * t
        grad[y, :, 2] = 176 + 36 * t
    filled = base.astype(np.float32) * (1 - well) + grad * well
    # 접시 안에 남은 요리(주황색) 자국도 같은 홈 색으로 지웁니다.
    inside = Image.new('L', (crop.width, crop.height), 0)
    ImageDraw.Draw(inside).ellipse((cx - rx * 0.94, cy - ry * 0.9, cx + rx * 0.94, cy + ry * 0.9), fill=255)
    inside = np.asarray(inside).astype(np.float32)[:, :, None] / 255.0
    warm = ((s > 0.42) & (a[:, :, 0] > 130))[:, :, None]
    fix = np.clip(inside * warm, 0, 1)
    filled = filled * (1 - fix) + grad * fix
    # 접시 테두리 안쪽에 얇은 그림자
    shade = Image.new('L', (crop.width, crop.height), 0)
    sd = ImageDraw.Draw(shade)
    sd.arc(
        (cx - rx * 0.70, cy - ry * 0.58, cx + rx * 0.70, cy + ry * 0.74),
        175,
        365,
        fill=90,
        width=3,
    )
    shade = np.asarray(shade.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32) / 255.0
    filled *= (1 - shade[:, :, None] * 0.22)

    # 접시는 타원이므로, 실루엣은 타원으로 잡고 색만 원본 테두리/새 홈을 씁니다.
    ellipse = Image.new('L', (crop.width, crop.height), 0)
    ed = ImageDraw.Draw(ellipse)
    ed.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    alpha = np.asarray(ellipse.filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)
    out = np.dstack([np.clip(filled, 0, 255).astype(np.uint8), np.clip(alpha, 0, 255).astype(np.uint8)])
    sprite = Image.fromarray(out, 'RGBA').crop((x0 - 1, y0 - 1, x1 + 2, y1 + 2))
    # 게임에서 쓰는 크기(150px 폭)로 미리 줄여 둡니다
    w = 150
    sprite = sprite.resize((w, round(sprite.height * w / sprite.width)), Image.LANCZOS)
    sprite.save(OUT / 'plate-empty.png')
    return sprite.size


def build_counter():
    """배경의 카운터 윗면을 시안처럼 넓혀 960×600 배경을 다시 만듭니다."""
    src = Image.open(BG).convert('RGB').resize((960, 600), Image.LANCZOS)
    surface_top = 474          # 카운터 윗면이 시작하는 줄
    surface_end = 562          # 윗면이 끝나고 앞쪽 모서리로 넘어가는 줄
    lip_end = 576
    out = Image.new('RGB', (960, 600))
    # ① 벽·진열장 — 그대로
    out.paste(src.crop((0, 0, 960, surface_top)), (0, 0))
    # ② 카운터 윗면 — 원본 476~509(33줄)을 88줄로 늘립니다
    # 카운터 윗면 — 나무 결을 늘이지 않고 '거울 반복'으로 이어 붙입니다(픽셀 결 유지).
    need = surface_end - surface_top
    strip = src.crop((0, 476, 960, 509))
    band = Image.new('RGB', (960, need))
    made = 0
    flip = False
    while made < need:
        piece = strip.transpose(Image.FLIP_TOP_BOTTOM) if flip else strip
        h = min(piece.height, need - made)
        band.paste(piece.crop((0, 0, 960, h)), (0, made))
        made += h
        flip = not flip
    out.paste(band, (0, surface_top))
    # ③ 앞쪽 모서리 — 원본 510~537
    lip = src.crop((0, 510, 960, 537)).resize((960, lip_end - surface_end), Image.NEAREST)
    out.paste(lip, (0, surface_end))
    # ④ 카운터 앞판 — 나무 결이 있는 널판
    front = Image.new('RGB', (960, 600 - lip_end), (140, 76, 30))
    fd = ImageDraw.Draw(front)
    for y in range(front.height):
        t = y / max(1, front.height - 1)
        r = int(152 - 34 * t)
        g = int(80 - 24 * t)
        b = int(30 + 4 * t)
        fd.line([(0, y), (front.width, y)], fill=(r, g, b))
    # 시안과 같은 결 — 아주 옅은 세로 결만
    for x in range(0, 960, 220):
        fd.line([(x, 3), (x, front.height)], fill=(136, 70, 30))
    fd.line([(0, 0), (960, 0)], fill=(214, 142, 68))
    fd.line([(0, 1), (960, 1)], fill=(196, 124, 56))
    fd.line([(0, front.height - 1), (960, front.height - 1)], fill=(150, 70, 36))
    out.paste(front, (0, lip_end))
    out.save(OUT / 'shop-counter.jpg', quality=94)
    return out.size


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    img = Image.open(DESIGN).convert('RGB')
    print('pan  ', build_pan(img))
    print('plate', build_plate(img))
    print('bg   ', build_counter())
    if '--preview' in sys.argv:
        bg = Image.open(OUT / 'shop-counter.jpg').convert('RGBA')
        pan = Image.open(OUT / 'pan-empty.png')
        plate = Image.open(OUT / 'plate-empty.png')
        prev = bg.copy()
        prev.alpha_composite(pan.resize((168, round(pan.height * 168 / pan.width))), (240, 470))
        prev.alpha_composite(plate.resize((160, round(plate.height * 160 / plate.width))), (700, 500))
        prev.convert('RGB').save(ROOT / 'upgrade-v1' / '_props_preview.png')
        print('preview upgrade-v1/_props_preview.png')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
