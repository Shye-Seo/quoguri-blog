#!/usr/bin/env python3
"""시약연구소 1:1 교정용 에셋 추출기

upgrade-v1/potion-upgrade.png (승혜 님이 컨펌한 최종 아트 시안)을 게임 배경으로 그대로 쓰기 위해
동적 요소(변신 쿼카, 시약 병, 노트 내용, HUD 글자·하트, 게이지 목표 구간)만 지우고
public/game-assets/potion-hq/ 에 배경·소품을 저장합니다.

  · lab-bg.jpg      — 1672×941 시안에서 위 요소를 지운 배경
  · heart.png       — 시안의 하트(살아 있음)
  · heart-empty.png — 시안의 하트(잃음)
  · sparkle-*.png   — 시안의 반짝이(휘젓기 링·무대 연출용)

사용:  python3 scripts/build-potion-hq.py
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'upgrade-v1/potion-upgrade.png'
OUT = ROOT / 'public/game-assets/potion-hq'

# ── 시안 위 좌표 (1672×941) ─────────────────────────────────
NOTE_INNER = (177, 176, 532, 540)       # 노트 점선 테두리 안쪽
SCORE_TEXT = (32, 28, 244, 122)         # 점수 카드 글자 자리
HEARTS_ROW = (1306, 34, 1652, 103)      # 하트 줄(하트만 골라 지움)

GAUGE_ZONE = (790, 640, 850, 684)       # 시안에 그려진 초록 목표 구간
GAUGE_EDGE = 28

# 변신 쿼카 실루엣(여백 포함) — 지우고 벨벳/발판으로 채웁니다
QUOKKA_POLY = [
    (1148, 266), (1172, 238), (1216, 222), (1258, 226), (1300, 220), (1348, 232),
    (1368, 268), (1368, 300), (1364, 340), (1388, 360), (1400, 390), (1402, 420),
    (1388, 440), (1388, 520), (1386, 580), (1378, 612), (1350, 640), (1300, 644),
    (1230, 644), (1180, 634), (1160, 610), (1152, 580), (1148, 540), (1140, 498),
    (1146, 456), (1154, 418), (1146, 352), (1144, 306),
]

# 시약 병 8개의 자리 — 병만 지우고 나무 선반은 남깁니다
BOTTLE_BOXES = [
    (196, 708, 320, 902), (352, 708, 482, 902), (496, 708, 626, 902), (640, 708, 760, 902),
    (798, 708, 920, 902), (954, 708, 1076, 902), (1108, 708, 1234, 902), (1254, 708, 1370, 902),
]

SPARKLE_SOURCES = [
    (936, 144, 990, 198),   # 금색 큰 반짝이
    (1094, 296, 1146, 348), # 분홍 반짝이
    (596, 174, 642, 220),   # 작은 금색
    (700, 108, 746, 154),
]
SPARKLE_SPOTS = [
    (1180, 300), (1332, 352), (1218, 432), (1352, 268), (1166, 508), (1348, 470),
    (1238, 552), (1300, 380),
]


def paper_mask(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0].astype(int), rgb[..., 1].astype(int), rgb[..., 2].astype(int)
    return (r > 180) & (r < 250) & (g > 135) & (g < 205) & (b > 90) & (b < 175) & ((r - b) > 45)


def fill_paper(rgb: np.ndarray) -> np.ndarray:
    """노트 안쪽을 시안 종이와 같은 톤·결로 다시 채웁니다."""
    x0, y0, x1, y1 = NOTE_INNER
    region = rgb[y0:y1, x0:x1]
    mask = ~paper_mask(region)
    base = np.median(region[~mask].reshape(-1, 3), axis=0) + np.array([3.0, 6.0, 7.0])
    h, w = region.shape[:2]
    # 위·아래로 살짝 어두워지는 결 (시안 종이와 같은 톤 변화)
    curve = -np.concatenate([
        np.linspace(4, 0, h // 2, endpoint=False),
        np.linspace(0, 14, h - h // 2),
    ]).reshape(-1, 1, 1)
    coarse = np.random.normal(0, 1, (h // 24 + 2, w // 24 + 2))
    coarse = cv2.GaussianBlur(coarse, (0, 0), 2.5)
    coarse = cv2.resize(coarse, (w, h), interpolation=cv2.INTER_CUBIC)
    coarse = coarse / (np.abs(coarse).max() + 1e-6) * 3.5
    fine = np.random.normal(0, 4.6, (h, w))
    out = base.reshape(1, 1, 3) + curve + (coarse + fine)[..., None]
    for _ in range(120):
        sx, sy = np.random.randint(2, w - 2), np.random.randint(2, h - 2)
        size = np.random.randint(1, 3)
        out[sy:sy + size, sx:sx + size] -= np.random.uniform(5, 14)
    result = rgb.copy()
    result[y0:y1, x0:x1] = np.clip(out, 0, 255).astype(np.uint8)
    return result


def boundary_fill(rgb: np.ndarray, mask: np.ndarray, patch: int = 9, smooth: int = 21, noise_sigma: float = 4.5, clamp_ref: float = 0.0) -> np.ndarray:
    """마스크 안쪽을 좌우 바깥 영역 중앙값 사이 보간 + 블록 노이즈로 채웁니다."""
    h, w = mask.shape
    out = rgb.astype(np.float32).copy()
    noise = np.random.normal(0, noise_sigma, (h // 2 + 2, w // 2 + 2, 1))
    noise = np.repeat(np.repeat(noise, 2, axis=0), 2, axis=1)[:h, :w]

    lefts = np.zeros((h, 3), np.float32)
    rights = np.zeros((h, 3), np.float32)
    spans = np.zeros((h, 2), np.int32)
    for y in range(h):
        row = mask[y]
        if not row.any():
            continue
        idx = np.where(row)[0]
        a, b = int(idx.min()), int(idx.max())
        spans[y] = (a, b)
        lw = rgb[y, max(0, a - patch - 5):max(0, a - 5)]
        rw = rgb[y, b + 6:min(w, b + 6 + patch)]
        lefts[y] = np.median(lw.reshape(-1, 3), axis=0) if len(lw) else lefts[max(y - 1, 0)]
        rights[y] = np.median(rw.reshape(-1, 3), axis=0) if len(rw) else rights[max(y - 1, 0)]

    # 세로 방향 중앙값으로 다듬어 반짝이가 만든 가로 줄을 없앱니다
    k = max(3, smooth | 1)
    for channel in range(3):
        col = np.clip(lefts[:, channel], 0, 255).astype(np.uint8).reshape(-1, 1)
        lefts[:, channel] = cv2.medianBlur(col, k).ravel().astype(np.float32)
        col = np.clip(rights[:, channel], 0, 255).astype(np.uint8).reshape(-1, 1)
        rights[:, channel] = cv2.medianBlur(col, k).ravel().astype(np.float32)

    if clamp_ref:
        ref = np.median(rgb[~mask].reshape(-1, 3), axis=0)
        lefts = np.clip(lefts, ref - clamp_ref, ref + clamp_ref)
        rights = np.clip(rights, ref - clamp_ref, ref + clamp_ref)

    for y in range(h):
        row = mask[y]
        if not row.any():
            continue
        x = 0
        while x < w:
            if not row[x]:
                x += 1
                continue
            start = x
            while x < w and row[x]:
                x += 1
            end = x
            t = np.linspace(0, 1, end - start, dtype=np.float32)[:, None]
            out[y, start:end] = lefts[y][None, :] * (1 - t) + rights[y][None, :] * t + noise[y, start:end]
    return np.clip(out, 0, 255).astype(np.uint8)


def gradient_fill(rgb: np.ndarray, mask: np.ndarray, y0: int, y1: int, noise_sigma: float = 4.0) -> np.ndarray:
    """좌우 깨끗한 벨벳 띠의 색을 행마다 재고, 그 값에 직선을 맞춰 세로 그라데이션으로 채웁니다."""
    out = rgb.astype(np.float32).copy()
    strips = [(1098, 1136), (1404, 1444)]
    rows = list(range(y0, y1))
    samples = []
    for y in rows:
        parts = [rgb[y, a:b] for a, b in strips if b <= rgb.shape[1]]
        pixels = np.concatenate(parts, axis=0)
        lum = pixels.mean(axis=1)
        keep = pixels[lum < 120]
        if len(keep) < 8:
            keep = pixels
        samples.append(np.median(keep, axis=0))
    samples = np.array(samples, dtype=np.float32)
    ys = np.array(rows, dtype=np.float32)
    design = np.stack([ys, np.ones_like(ys)], axis=1)
    coeff, *_ = np.linalg.lstsq(design, samples, rcond=None)
    line = design @ coeff
    noise = np.random.normal(0, noise_sigma, (y1 - y0, rgb.shape[1], 1))
    for index, y in enumerate(rows):
        row = mask[y]
        if not row.any():
            continue
        out[y, row] = np.clip(line[index][None, :] + noise[index, row], 0, 255)
    return np.clip(out, 0, 255).astype(np.uint8)


def cushion_shade(rgb: np.ndarray, mask: np.ndarray, y0: int, y1: int) -> np.ndarray:
    """방석 윗면에 돔 모양 음영과 천 결을 아주 옅게 얹습니다."""
    out = rgb.astype(np.float32).copy()
    h, w = mask.shape
    cx, cy = 1312.0, 604.0
    rx, ry = 250.0, 78.0
    coarse = np.random.normal(0, 1, (h // 8 + 2, w // 8 + 2))
    coarse = cv2.GaussianBlur(coarse, (0, 0), 2.0)
    coarse = cv2.resize(coarse, (w, h), interpolation=cv2.INTER_CUBIC)
    coarse = coarse / (np.abs(coarse).max() + 1e-6)
    for y in range(y0, min(y1, h)):
        row = mask[y]
        if not row.any():
            continue
        xs = np.where(row)[0]
        nx = (xs - cx) / rx
        ny = (y - cy) / ry
        dome = 1.06 - 0.22 * np.clip(nx ** 2 + ny ** 2, 0, 1.6)
        factor = dome * (1.0 + coarse[y, xs] * 0.05)
        out[y, xs] = np.clip(out[y, xs] * factor[:, None], 0, 255)
    return out.astype(np.uint8)


def mirror_tile_fill(rgb: np.ndarray, mask: np.ndarray, y0: int, y1: int, gap: int = 3) -> np.ndarray:
    """마스크 안쪽을 오른쪽의 깨끗한 결을 좌우 반전해 이어 붙여 채웁니다(발판 결 유지)."""
    out = rgb.copy()
    h, w = mask.shape
    for y in range(y0, min(y1, h)):
        row = mask[y]
        if not row.any():
            continue
        idx = np.where(row)[0]
        start, end = int(idx.min()), int(idx.max()) + 1
        src_start = end + gap
        src = rgb[y, src_start:min(w, src_start + 220)]
        if len(src) < 12:
            continue
        need = end - start
        pattern = np.concatenate([src, src[::-1]])
        while len(pattern) < need:
            pattern = np.concatenate([pattern, pattern[::-1]])
        patch = pattern[:need][::-1]  # 이음매가 바깥쪽에서 안쪽으로 자연스럽게
        out[y, start:end] = patch
    return out


def sparkle_alpha(tile: np.ndarray, thr: int = 58, span: float = 46.0) -> np.ndarray:
    lum = tile.astype(np.float32).mean(axis=2)
    base = np.median(lum)
    a = np.clip((lum - base - thr) / span, 0, 1)
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.0)


def cut_on_cream(src: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """크림 카드 위에 그려진 소품(하트)을 배경만 투명하게 잘라 냅니다."""
    crop = np.array(src.crop(box)).astype(np.float32)
    border = np.concatenate([crop[0:3, :, :3].reshape(-1, 3), crop[-3:, :, :3].reshape(-1, 3)])
    cream = np.median(border, axis=0)
    dist = np.abs(crop[..., :3] - cream).max(axis=2)
    alpha = np.clip((dist - 18) / 40.0, 0, 1)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.7)
    out = np.dstack([crop[..., :3], alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def heart_boxes(rgb: np.ndarray) -> list[tuple[int, int, int, int]]:
    x0, y0, x1, y1 = HEARTS_ROW
    row = rgb[y0:y1, x0:x1]
    cream = np.median(row[0:4, :, :].reshape(-1, 3), axis=0)
    diff = np.abs(row.astype(int) - cream).max(axis=2) > 34
    diff = cv2.morphologyEx(diff.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(diff, 8)
    boxes = []
    for i in range(1, count):
        x, y, w, h, area = stats[i]
        if area < 900 or w > 70 or h > 66:
            continue
        boxes.append((x0 + x, y0 + y, x0 + x + w, y0 + y + h))
    boxes.sort()
    return boxes


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rgb = np.array(Image.open(SRC).convert('RGB'))

    # ── ① 레시피 노트 안쪽을 빈 종이로 ──────────────────────
    rgb = fill_paper(rgb)

    # ── ② 변신 무대의 쿼카 지우기 ───────────────────────────
    mask = np.zeros(rgb.shape[:2], np.uint8)
    cv2.fillPoly(mask, [np.array(QUOKKA_POLY, np.int32)], 255)
    mask = cv2.dilate(mask, np.ones((13, 13), np.uint8), 1)
    limit = np.zeros_like(mask)
    cv2.rectangle(limit, (1112, 206), (1432, 648), 255, -1)
    mask = cv2.bitwise_and(mask, limit)
    stage_before = rgb.copy()
    velvet = mask.copy()
    velvet[572:, :] = 0
    cushion = mask.copy()
    cushion[:572, :] = 0
    rgb = gradient_fill(rgb, velvet.astype(bool), 206, 572, noise_sigma=3.6)
    rgb = boundary_fill(rgb, cushion.astype(bool), patch=9, smooth=31, noise_sigma=3.6, clamp_ref=26.0)
    rgb = cushion_shade(rgb, cushion.astype(bool), 572, 648)
    # 마스크 가장자리를 부드럽게 풀어 이음매를 지웁니다
    feather = cv2.GaussianBlur(mask.astype(np.float32) / 255.0, (0, 0), 3.2)[..., None]
    rgb = np.clip(stage_before.astype(np.float32) * (1 - feather) + rgb.astype(np.float32) * feather, 0, 255).astype(np.uint8)

    # 지운 자리에 시안의 반짝이를 다시 흩뿌립니다
    for index, (sx, sy) in enumerate(SPARKLE_SPOTS):
        bx0, by0, bx1, by1 = SPARKLE_SOURCES[index % len(SPARKLE_SOURCES)]
        tile = rgb[by0:by1, bx0:bx1].astype(np.float32)
        alpha = sparkle_alpha(rgb[by0:by1, bx0:bx1])
        th, tw = tile.shape[:2]
        tx, ty = sx - tw // 2, sy - th // 2
        patch = rgb[ty:ty + th, tx:tx + tw].astype(np.float32)
        result = patch * (1 - alpha[..., None]) + tile * alpha[..., None]
        rgb[ty:ty + th, tx:tx + tw] = np.clip(result, 0, 255).astype(np.uint8)

    # ── ③ 선반의 시약 병 지우기 ─────────────────────────────
    band = rgb[688:908, 176:1392].astype(np.float32)
    lum = band.mean(axis=2)
    mx = band.max(axis=2)
    mn = band.min(axis=2)
    sat = mx - mn
    bottle = ((lum > 78) | (sat > 70)).astype(np.uint8)
    bottle = cv2.morphologyEx(bottle, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    bottle = cv2.dilate(bottle, np.ones((9, 9), np.uint8), 1)
    h, w = bottle.shape
    out = rgb[688:908, 176:1392].astype(np.float32).copy()
    noise = np.random.normal(0, 3.2, (h // 2 + 2, w // 2 + 2, 1))
    noise = np.repeat(np.repeat(noise, 2, axis=0), 2, axis=1)[:h, :w]
    for y in range(h):
        row = bottle[y].astype(bool)
        if not row.any():
            continue
        clean = band[y][~row]
        if len(clean) < 20:
            continue
        base = np.median(clean, axis=0)
        out[y, row] = base[None, :] * 1.0 + noise[y, row]
    rgb[688:908, 176:1392] = np.clip(out, 0, 255).astype(np.uint8)
    # 병이 있던 자리 그림자 — 선반 판 위에 아주 옅게
    shade = np.linspace(0.90, 0.82, 34, dtype=np.float32).reshape(-1, 1, 1)
    rgb[872:906, 176:1392] = np.clip(rgb[872:906, 176:1392].astype(np.float32) * shade, 0, 255).astype(np.uint8)

    # ── ④ HUD 글자·하트 줄 지우기 ───────────────────────────
    cream = np.median(rgb[40:118, 150:176].reshape(-1, 3), axis=0)
    heart_cream = np.median(np.concatenate([rgb[50:80, 1434:1442], rgb[50:80, 1499:1509]], axis=1).reshape(-1, 3), axis=0)
    tx0, ty0, tx1, ty1 = SCORE_TEXT
    h, w = ty1 - ty0, tx1 - tx0
    tile = np.clip(cream.reshape(1, 1, 3) + np.random.normal(0, 1.6, (h, w, 1)), 0, 255)
    rgb[ty0:ty1, tx0:tx1] = tile.astype(np.uint8)

    hx0, hy0, hx1, hy1 = 1306, 37, 1652, 92
    patch = np.clip(
        heart_cream.reshape(1, 1, 3) + np.random.normal(0, 1.4, (hy1 - hy0, hx1 - hx0, 1)), 0, 255
    )
    rgb[hy0:hy1, hx0:hx1] = patch.astype(np.uint8)

    # ── ⑤ 게이지 목표 구간 지우기 ───────────────────────────
    gx0, gy0, gx1, gy1 = GAUGE_ZONE
    zone_w = gx1 - gx0
    source = rgb[gy0:gy1, gx0 - zone_w - 14:gx0 - 14].astype(np.float32)
    rgb[gy0:gy1, gx0:gx1] = np.clip(source, 0, 255).astype(np.uint8)
    # 이음매만 부드럽게
    for feather in range(3):
        alpha = (feather + 1) / 4.0
        x = gx0 + feather
        rgb[gy0:gy1, x] = np.clip(rgb[gy0:gy1, x].astype(np.float32) * (1 - alpha) + rgb[gy0:gy1, x - 1].astype(np.float32) * alpha, 0, 255).astype(np.uint8)

    Image.fromarray(rgb).save(OUT / 'lab-bg.jpg', quality=94, subsampling=0)
    print('lab-bg.jpg', Image.open(OUT / 'lab-bg.jpg').size, (OUT / 'lab-bg.jpg').stat().st_size)

    # ── 소품 잘라 두기 ─────────────────────────────────────
    src = Image.open(SRC).convert('RGBA')
    cut_on_cream(src, (1298, 32, 1370, 96)).save(OUT / 'heart.png')
    cut_on_cream(src, (1569, 32, 1641, 96)).save(OUT / 'heart-empty.png')
    for (bx0, by0, bx1, by1), name in zip(
        SPARKLE_SOURCES[:2], ['sparkle-gold', 'sparkle-pink']
    ):
        crop = np.array(src.crop((bx0, by0, bx1, by1)))
        crop[..., 3] = (sparkle_alpha(crop[..., :3]) * 255).astype(np.uint8)
        Image.fromarray(crop, 'RGBA').save(OUT / f'{name}.png')


if __name__ == '__main__':
    main()
