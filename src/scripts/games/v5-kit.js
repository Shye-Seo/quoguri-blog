/**
 * v5 시안 게임 공용 도구
 * ==========================================================
 * v5 시안(크림 도트 상자 · 진갈색 테두리 · 하트 장식)을 캔버스에 그대로 그리기 위한
 * 작은 도구함입니다. 셔터찬스 · 심야 찻집 · 캐리어가 같이 씁니다.
 *
 *  · creamCard  : 시안의 크림색 도트 상자(모서리 깎인 팔각형 + 띠 + 하트)
 *  · dotText    : Galmuri11 픽셀 글자
 *  · heartDot   : 상자 모서리 장식
 *  · loadImg    : 배포 base 를 붙여 그림 불러오기
 */

import { assetUrl } from '../game-art.js';

export const FONT_DOT = '"Galmuri11", "Paperlogy", system-ui, sans-serif';

/** 시안에서 뽑은 색 */
export const CREAM = {
  line: '#48291a',
  band: '#fceac6',
  fillTop: '#f9e6bc',
  fillBottom: '#f1d9a7',
  inner: '#e3b87c',
  text: '#4a2418',
  heart: '#f0b7a3',
  glow: 'rgba(255, 255, 255, 0.55)',
};

/** 찻집 상자는 한 톤 어둡고 테두리가 얇습니다 */
export const TEA_CREAM = {
  line: '#3b2218',
  band: '#f2dfba',
  fillTop: '#f0dab3',
  fillBottom: '#ead2a6',
  inner: '#c9a06e',
  text: '#5a2c25',
  heart: '#e8b48f',
  glow: 'rgba(255, 255, 255, 0.4)',
};

let fontPromise = null;

/**
 * 캔버스용 Galmuri11 을 배포 base 에 맞춰 직접 등록합니다.
 * (CSS 의 url('/fonts/...') 는 하위 경로 배포에서 404 가 나 캔버스 글자가 폴백으로 떨어집니다)
 */
export function ensurePixelFont() {
  if (fontPromise) return fontPromise;
  if (typeof FontFace === 'undefined' || !document.fonts) {
    fontPromise = Promise.resolve(false);
    return fontPromise;
  }
  const faces = [
    ['fonts/Galmuri11.woff2', '400'],
    ['fonts/Galmuri11-Bold.woff2', '700'],
  ];
  fontPromise = Promise.all(
    faces.map(([path, weight]) =>
      new FontFace('Galmuri11', `url(${assetUrl(path)}) format('woff2')`, { weight, style: 'normal' })
        .load()
        .then((face) => {
          document.fonts.add(face);
          return true;
        })
        .catch(() => false),
    ),
  );
  return fontPromise;
}

export function loadImg(path) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = assetUrl(path);
  });
}

/** 모서리를 깎은 팔각형 경로 — 시안 상자의 모양 */
export function octPath(ctx, x, y, w, h, cut = 10) {
  const c = Math.min(cut, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/** 작은 픽셀 하트 */
export function heartDot(ctx, x, y, size, color = CREAM.heart, alpha = 1) {
  const u = Math.max(1, Math.round(size / 5));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, u * 2, u);
  ctx.fillRect(x + u * 3, y, u * 2, u);
  ctx.fillRect(x, y + u, u * 5, u * 2);
  ctx.fillRect(x + u, y + u * 3, u * 3, u);
  ctx.fillRect(x + u * 2, y + u * 4, u, u);
  ctx.restore();
}

/**
 * 시안의 크림 도트 상자.
 *  · 바깥 진갈색 선 → 크림 띠 → 얇은 안쪽 선 → 살짝 그라데이션 도는 속
 *  · 아래 양 모서리에 작은 하트, 위 모서리에 반짝임
 */
export function creamCard(ctx, x, y, w, h, options = {}) {
  const {
    palette = CREAM,
    cut = 12,
    border = 3,
    drop = 0,
    hearts = true,
    sparkle = true,
    alpha = 1,
  } = options;

  ctx.save();
  ctx.globalAlpha *= alpha;

  if (drop) {
    ctx.fillStyle = 'rgba(48, 26, 14, 0.22)';
    octPath(ctx, x, y + drop, w, h, cut);
    ctx.fill();
  }

  // 바깥 진갈색 테두리
  octPath(ctx, x, y, w, h, cut);
  ctx.fillStyle = palette.line;
  ctx.fill();

  // 크림 띠
  octPath(ctx, x + border, y + border, w - border * 2, h - border * 2, cut - border);
  ctx.fillStyle = palette.band;
  ctx.fill();

  // 얇은 안쪽 선
  octPath(ctx, x + border + 5, y + border + 5, w - (border + 5) * 2, h - (border + 5) * 2, Math.max(2, cut - 7));
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.inner;
  ctx.stroke();

  // 속 (살짝 위가 밝게)
  const innerX = x + border + 7;
  const innerY = y + border + 7;
  const innerW = w - (border + 7) * 2;
  const innerH = h - (border + 7) * 2;
  const grad = ctx.createLinearGradient(0, innerY, 0, innerY + innerH);
  grad.addColorStop(0, palette.fillTop);
  grad.addColorStop(1, palette.fillBottom);
  octPath(ctx, innerX, innerY, innerW, innerH, Math.max(2, cut - 9));
  ctx.fillStyle = grad;
  ctx.fill();

  // 위쪽 빛
  ctx.save();
  octPath(ctx, innerX, innerY, innerW, innerH, Math.max(2, cut - 9));
  ctx.clip();
  ctx.fillStyle = palette.glow;
  ctx.fillRect(innerX, innerY, innerW, 2);
  ctx.restore();

  if (sparkle) {
    ctx.fillStyle = palette.inner;
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillRect(x + cut + 4, y + border + 2, 5, 1);
    ctx.fillRect(x + w - cut - 9, y + border + 2, 5, 1);
    ctx.globalAlpha = alpha;
  }

  if (hearts) {
    heartDot(ctx, x + border + 4, y + h - border - 12, 8, palette.heart, alpha * 0.95);
    heartDot(ctx, x + w - border - 15, y + h - border - 12, 8, palette.heart, alpha * 0.95);
  }

  ctx.restore();
}

/** 픽셀 글자 — 시안처럼 또렷하게 */
export function dotText(ctx, text, x, y, options = {}) {
  const {
    size = 24,
    color = CREAM.text,
    align = 'left',
    weight = 700,
    outline = null,
    outlineWidth = 4,
    alpha = 1,
  } = options;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${FONT_DOT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outlineWidth;
    ctx.strokeStyle = outline;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** 글자 폭(px) */
export function textWidth(ctx, text, size, weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_DOT}`;
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** 사각형 안에 점이 있는지 */
export function hitRect(x, y, w, h, px, py) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** 캐러밍 가속 */
export function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

/** 사다리꼴(짐칸) 안의 비율 좌표 → 화면 좌표 (bilinear) */
export function quadPoint(quad, u, v) {
  const [tl, tr, br, bl] = quad;
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
  const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
  return { x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v };
}
