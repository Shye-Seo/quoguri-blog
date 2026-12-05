#!/usr/bin/env python3
"""🍰 간식가게 — 프라이팬 안 조리 스프라이트 빌드

verify-snack.png 에서 "그림판으로 그린 원·타원"으로 지적된 팬 안 효과를 없애기 위해,
팬 안에 들어가는 반죽/앞면/뒷면/완성/황금/탄 빵과 접시, 반죽 통을 도트 스프라이트로 만듭니다.

  · 원본: upgrade-v1/_src/panfood-base.png (시안 팬 안 빵을 16비트 도트로 다시 그린 마스터)
          upgrade-v1/_src/plate-base2.png / doughpot-base.png (마젠타 배경)
  · 같은 실루엣을 팔레트만 갈아 여러 상태를 만듭니다 → 굽는 동안 형태가 흔들리지 않습니다.

    python3 scripts/build-snack-panfood.py [--preview]
"""
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "upgrade-v1" / "_src"
OUT = ROOT / "public" / "game-assets" / "snack-v2"
TMP = ROOT / "upgrade-v1" / "_tmp"

# 어두운 쪽 → 밝은 쪽 6단계 (마지막에서 두 번째가 하이라이트, 첫 칸이 외곽선/그늘)
# 상태별 색 변환 — 원본 스프라이트의 결을 그대로 두고 채도·밝기·색상만 바꿉니다.
STATES = {
    # (채도 배율, 밝기 배율, 색상 이동(0~255), 대비)
    "pan-dough": (0.34, 1.16, 6, 0.84, 1.0, "#A2855C"),
    "pan-front-a": (0.72, 1.16, -1, 0.94, 1.0, "#7B4C22"),
    "pan-front-b": (1.02, 0.99, 0, 1.02, 1.0, "#63380F"),
    "pan-back": (1.06, 0.90, 3, 1.04, 1.0, "#5A320F"),
    "pan-done": (1.04, 1.04, -1, 0.98, 0.86, "#5E320F"),
    "pan-golden": (0.88, 1.10, 4, 0.96, 0.84, "#6B3A10"),
    "pan-burnt": (0.34, 0.27, -6, 1.05, 1.0, "#120E0B"),
}

PLATE_TONES = ["#B49A78", "#D6C2A0", "#E9DBC0", "#F4EAD3", "#FBF5E6", "#FFFCF4"]
POT_TONES = ["#8E744E", "#B99C72", "#D4BE98", "#E9DBBE", "#F6EEDB", "#FFF9EC"]


def hex2rgb(s):
    s = s.lstrip("#")
    return np.array([int(s[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


BAYER4 = (
    np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) / 16.0
)


def bayer(h, w, lo=0.0, hi=1.0):
    tile = np.tile(BAYER4, (h // 4 + 1, w // 4 + 1))
    return lo + tile[:h, :w] * (hi - lo)


def quantize_tone(value, tones, dither):
    n = len(tones) - 1
    v = np.clip(value, 0, 1) * n
    base = np.floor(v)
    frac = v - base
    return np.clip(base + (frac > dither), 0, n).astype(np.int16)


def shift(mask, oy, ox):
    h, w = mask.shape
    out = np.zeros_like(mask)
    ys0, ys1 = max(0, oy), min(h, h + oy)
    xs0, xs1 = max(0, ox), min(w, w + ox)
    out[ys0:ys1, xs0:xs1] = mask[ys0 - oy : ys1 - oy, xs0 - ox : xs1 - ox]
    return out


def key_cream(img, tol=26.0):
    """테두리에서 시작하는 flood fill 로 크림색 배경을 지웁니다."""
    a = np.array(img.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    seen = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if dist[y, x] <= tol and not seen[y, x]:
                seen[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if dist[y, x] <= tol and not seen[y, x]:
                seen[y, x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not seen[ny, nx] and dist[ny, nx] <= tol:
                seen[ny, nx] = True
                q.append((nx, ny))
    alpha = np.where(seen, 0.0, 255.0)
    # 가장자리 알파 램프 — 배경에 붙은 픽셀은 살짝 투명
    edge = np.zeros((h, w), dtype=bool)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        edge |= np.roll(seen, (dy, dx), (0, 1))
    ramp = np.clip((dist - tol) / 14.0, 0, 1) * 255.0
    alpha = np.where(edge & ~seen, np.minimum(alpha, ramp), alpha)
    return a, alpha.astype(np.uint8)


def key_magenta(img):
    a = np.array(img.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    mag = np.array([255, 0, 255], dtype=np.float32)
    dist = np.sqrt(((a - mag) ** 2).sum(axis=2))
    # 마젠타 기운(초록이 낮고 빨강·파랑이 높음)도 함께 제거
    magentaish = (a[:, :, 0] > 170) & (a[:, :, 2] > 170) & (a[:, :, 1] < 120)
    alpha = np.where(magentaish | (dist < 120), 0.0, 255.0)
    ramp = np.clip((dist - 120) / 90.0, 0, 1) * 255.0
    near = np.zeros((h, w), dtype=bool)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        near |= np.roll(alpha == 0, (dy, dx), (0, 1))
    alpha = np.where(near & (alpha > 0), np.minimum(alpha, ramp), alpha)
    return a, alpha.astype(np.uint8)


def trim(rgb, alpha, pad=2):
    ys, xs = np.where(alpha > 8)
    y0, y1 = max(0, ys.min() - pad), min(rgb.shape[0], ys.max() + 1 + pad)
    x0, x1 = max(0, xs.min() - pad), min(rgb.shape[1], xs.max() + 1 + pad)
    return rgb[y0:y1, x0:x1], alpha[y0:y1, x0:x1]


def resize(rgb, alpha, width):
    h, w = alpha.shape
    height = max(1, round(h * width / w))
    # premultiplied 로 줄여 어두운 테두리 번짐을 막습니다
    pm = np.dstack([rgb * (alpha[..., None] / 255.0), alpha[..., None]])
    small = np.array(Image.fromarray(pm.astype(np.uint8)).resize((width, height), Image.LANCZOS)).astype(np.float32)
    a = small[:, :, 3]
    out = np.zeros((height, width, 3), dtype=np.float32)
    nz = a > 0
    out[nz] = small[nz, :3] / np.clip(a[nz, None] / 255.0, 0.02, 1)
    return out, a


def save(name, rgb, alpha):
    rgba = np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(OUT / f"{name}.png")
    return Image.fromarray(rgba, "RGBA")


def harden(alpha, threshold=150):
    """축소하며 생긴 반투명 테두리를 잘라 내고 알파를 0/255로 만듭니다."""
    a = (alpha > threshold).astype(np.uint8) * 255
    # 1px 침식 — 배경색이 섞인 겉테두리 제거
    core = a.copy()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        core &= np.roll(a, (dy, dx), (0, 1))
    return core


def tone_map(rgb, alpha, tones):
    """밝기 순위대로 팔레트에 매핑 — 접시·반죽 통처럼 새로 그린 소품용."""
    mask = alpha > 120
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    qs = np.quantile(lum[mask], [0.05, 0.2, 0.4, 0.62, 0.84])
    pal = np.array([hex2rgb(c) for c in tones])
    out = rgb.copy()
    idx = np.digitize(lum, qs)
    for i in range(len(pal)):
        out[mask & (idx == i)] = pal[i]
    edge = np.zeros_like(mask)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            edge |= np.roll(alpha <= 8, (dy, dx), (0, 1))
    out[mask & edge] = pal[0]
    return out


def shift_state(rgb, alpha, sat, val, hue, contrast, gamma=1.0):
    """원본 스프라이트의 결을 유지한 채 채도·밝기·색상·대비만 바꿉니다."""
    mask = alpha > 0
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("HSV")
    hsv = np.array(img).astype(np.float32)
    hsv[:, :, 0] = (hsv[:, :, 0] + hue) % 256
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * sat, 0, 255)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * val, 0, 255)
    back = np.array(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")).astype(np.float32)
    lum = (0.299 * back[:, :, 0] + 0.587 * back[:, :, 1] + 0.114 * back[:, :, 2])
    mean = lum[mask].mean()
    out = (back - mean) * contrast + mean
    out = np.clip(out, 0, 255)
    if gamma != 1.0:
        out = 255.0 * np.power(out / 255.0, gamma)
    # 상태별 외곽선 색 — 팔레트 없이 원본 외곽선을 살짝 진하게
    return out


def build_patties():
    rgb, alpha = key_cream(Image.open(SRC / "panfood-base.png"), tol=24.0)
    rgb, alpha = trim(rgb, alpha)
    rgb, alpha = resize(rgb, alpha, 216)
    alpha = harden(alpha, 140)
    made = {}
    for name, (sat, val, hue, contrast, gamma, line) in STATES.items():
        out = shift_state(rgb, alpha, sat, val, hue, contrast, gamma)
        out = outline_pass(out, alpha, line)
        if name == "pan-burnt":
            out = add_cracks(out, alpha)
        made[name] = save(name, out, alpha)
    return made


def outline_pass(rgb, alpha, color):
    """실루엣 겉테두리 1px 를 상태별 진한 갈색으로 — 팬 위에서 윤곽이 또렷하게."""
    core = alpha > 0
    inner = shift(core, 1, 0) & shift(core, -1, 0) & shift(core, 0, 1) & shift(core, 0, -1)
    rgb[core & ~inner] = np.array(hex2rgb(color))
    return rgb


def add_cracks(rgb, alpha):
    h, w = alpha.shape
    chars = np.array(hex2rgb("#0B0806"))
    ash = np.array(hex2rgb("#6E625A"))
    rng = np.random.default_rng(11)
    ys, xs = np.where(alpha > 0)
    for i in range(ys.size):
        if rng.random() > 0.06:
            continue
        py, px = ys[i], xs[i]
        rgb[py, px] = rgb[py, px] * 0.4 + ash * 0.6
    cracks = [(int(w * 0.20), int(h * 0.42), 26, 9), (int(w * 0.46), int(h * 0.30), 30, 7),
              (int(w * 0.32), int(h * 0.60), 22, 6), (int(w * 0.62), int(h * 0.52), 18, 5)]
    for x0, y0, length, drop in cracks:
        for t in range(length):
            px, py = x0 + t, y0 + int(t * drop / length)
            if 0 <= px < w - 1 and 0 <= py < h and alpha[py, px] > 0:
                rgb[py, px] = chars
                if py + 1 < h and alpha[py + 1, px] > 0:
                    rgb[py + 1, px] = chars
    return rgb


def build_plate():
    """빈 접시 — 크림색 도자기 접시. 색을 손으로 정해 찍어(디더는 경계에만) 도트 느낌을 살립니다."""
    w, h = 300, 120
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = 149.0, 58.0
    e_out = ((xx - cx) / 147.0) ** 2 + ((yy - cy) / 50.0) ** 2
    e_rim = ((xx - cx) / 127.0) ** 2 + ((yy - cy + 1.0) / 39.0) ** 2
    e_well = ((xx - cx) / 110.0) ** 2 + ((yy - cy + 3.0) / 32.0) ** 2
    inside = e_out < 1.0
    well = e_well < 1.0
    rim = inside & ~well

    rgb = np.zeros((h, w, 3), dtype=np.float32)
    rgb[:] = hex2rgb('#F4E8CE')           # 접시 테두리 기본
    rgb[rim & (yy < cy)] = hex2rgb('#FBF3E1')   # 위쪽 테두리는 밝게

    # 안쪽 오목한 면 — 위쪽에 그늘, 아래쪽에 반사광 (경계만 디더)
    dith = bayer(h, w, 0.28, 0.72)
    jitter = (np.sin(xx * 12.9898 + yy * 0.7) * 43758.5453) % 1.0 * 3.2
    shade = np.clip((yy - jitter - (cy - 16)) / 34.0, 0, 1)
    well_cols = [hex2rgb('#F9F0DA'), hex2rgb('#EFE2C4'), hex2rgb('#DFCDA8')]
    idx = np.digitize(shade, [0.62, 0.28])
    for i, col in enumerate(well_cols):
        rgb[well & (idx == i)] = col

    # 테두리와 오목면 경계 — 2px 그늘 (디더로 부드럽게)
    ring = np.zeros_like(well)
    for _ in range(2):
        grown = np.zeros_like(ring)
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                grown |= shift(ring | well, oy, ox)
        ring = grown
    band = ring & ~well
    rgb[band] = hex2rgb('#D9C49E')
    rgb[band & (dith > 0.5)] = hex2rgb('#E8D8B6')

    # 바깥 테두리 2px — 살짝 진한 크림 + 아래쪽 두께 그늘
    outer = inside & (e_out > 0.80)
    rgb[outer] = hex2rgb('#D3BC94')
    rgb[outer & (yy > cy)] = hex2rgb('#C0A47A')

    # 외곽선
    line = hex2rgb('#A98A60')
    dil = np.zeros_like(inside)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            dil |= shift(inside, oy, ox)
    rgb[dil & ~inside] = line

    alpha = np.where(dil, 255, 0).astype(np.uint8)
    save("plate-clean", rgb, alpha)


def build_pot():
    rgb, alpha = key_magenta(Image.open(SRC / "doughpot-base.png"))
    rgb, alpha = trim(rgb, alpha, pad=1)
    rgb, alpha = resize(rgb, alpha, 176)
    alpha = harden(alpha, 140)
    save("dough-pot", tone_map(rgb, alpha, POT_TONES), alpha)


def preview(patties):
    TMP.mkdir(parents=True, exist_ok=True)
    pan = Image.open(OUT / "pan-empty.png").convert("RGBA")
    pan = pan.resize((146, round(pan.height * 146 / pan.width)), Image.LANCZOS)
    cells = []
    for name, img in patties.items():
        cell = Image.new("RGBA", (196, 150), (222, 198, 160, 255))
        cell.alpha_composite(pan, (25, 42))
        pw = 104
        ph = round(img.height * pw / img.width)
        cell.alpha_composite(img.resize((pw, ph), Image.LANCZOS), (25 + (146 - pw) // 2, 42 + round(pan.height * 0.43) - ph // 2 + 8))
        cells.append(cell)
    sheet = Image.new("RGBA", (196 * len(cells), 150))
    for i, c in enumerate(cells):
        sheet.alpha_composite(c, (i * 196, 0))
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(TMP / "preview-panfood.png")

    aux = Image.new("RGBA", (520, 190), (222, 198, 160, 255))
    plate = Image.open(OUT / "plate-clean.png")
    pot = Image.open(OUT / "dough-pot.png")
    aux.alpha_composite(plate.resize((150, round(plate.height * 150 / plate.width)), Image.LANCZOS), (20, 40))
    aux.alpha_composite(pot.resize((74, round(pot.height * 74 / pot.width)), Image.LANCZOS), (330, 40))
    aux.resize((aux.width * 2, aux.height * 2), Image.NEAREST).save(TMP / "preview-aux.png")
    print("preview ok")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    patties = build_patties()
    build_plate()
    build_pot()
    if "--preview" in sys.argv:
        preview(patties)


if __name__ == "__main__":
    main()
