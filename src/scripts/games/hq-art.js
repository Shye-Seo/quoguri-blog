/**
 * 16비트 픽셀 아트 도구함 (신규 게임 6종 공용)
 * ==========================================================
 * public/game-assets/hq/ 의 도트 스프라이트를 불러와 그립니다.
 * 원본은 game-asset-src/hq/ 의 마젠타(#FF00FF) 시트이고,
 * scripts/hq/build-hq-assets.py 가 잘라 내 투명 PNG 로 만들어 둡니다.
 *
 *  · 캐릭터·사물은 전부 이 스프라이트로 그리고, 캔버스 도형으로 그리지 않습니다
 *  · 도트가 뭉개지지 않도록 보간을 끄고, 정수 배율에 가깝게 그립니다
 *  · 색을 입힌 사본은 한 번 만들어 캐시합니다 (변신·화장 레이어)
 *  · 반짝임·먼지·하트 같은 픽셀 이펙트를 얹어 손맛을 냅니다
 */

import { assetUrl } from '../game-art.js';

const BASE = 'game-assets/hq/';

/** 자주 쓰는 스프라이트 이름 (파일 이름과 같습니다) */
export const HQ = {
  idle: 'hero-idle',
  walk: 'hero-walk',
  cheer: 'hero-cheer',
  hold: 'hero-hold',
  wink: 'hero-wink',
  shock: 'hero-shock',
  sleep: 'hero-sleep',
  reach: 'hero-reach',
  sit: 'hero-sit',
  jump: 'hero-jump',
  smug: 'hero-smug',
  cry: 'hero-cry',
  pjNote: 'pj-note',
  pjWalk: 'pj-walk',
  pjReach: 'pj-reach',
  pjCheer: 'pj-cheer',
  wood: 'wood',
};

/** 한 번에 불러 올 수 있는 전체 목록 */
export const HQ_FILES = [
  'hero-idle',
  'hero-walk',
  'hero-cheer',
  'hero-hold',
  'hero-wink',
  'hero-shock',
  'hero-sleep',
  'hero-reach',
  'hero-sit',
  'hero-jump',
  'hero-smug',
  'hero-cry',
  'pj-note',
  'pj-walk',
  'pj-reach',
  'pj-cheer',
  'face-neutral',
  'face-joy',
  'face-sad',
  'face-shock',
  'face-wink',
  'face-sleep',
  'face-munch',
  'face-smug',
  'mask-eye-l',
  'mask-eye-r',
  'mask-blush',
  'mask-blush-2',
  'mask-lip',
  'mask-liner',
  'costume-wings',
  'costume-wizard',
  'costume-crown-flower',
  'costume-crown-star',
  'costume-mic',
  'costume-glasses',
  'costume-shades',
  'costume-suit',
  'costume-briefcase',
  'choco-heart-pink',
  'choco-star-pink',
  'choco-round-pink',
  'choco-square-pink',
  'choco-heart-dark',
  'choco-star-dark',
  'choco-round-dark',
  'choco-square-dark',
  'choco-heart-cream',
  'choco-star-cream',
  'choco-round-cream',
  'choco-square-cream',
  'wood',
];

function loadOne(url, cacheBust) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `${assetUrl(BASE + url)}${cacheBust}`;
  });
}

/**
 * 이름 목록의 그림을 한꺼번에 불러옵니다. 없으면 null 로 두고 게임은 계속 돕니다.
 *   const art = await loadHq(['hero-idle', 'hero-cheer']);
 */
export async function loadHq(names = HQ_FILES, cacheBust = '') {
  const list = [...new Set(names)];
  const out = {};
  // 한꺼번에 너무 많이 요청하면 서버가 연결을 끊는 경우가 있어 다섯 장씩 나눠 부릅니다
  for (let i = 0; i < list.length; i += 5) {
    const chunk = list.slice(i, i + 5);
    const images = await Promise.all(chunk.map((name) => loadOne(`${name}.png`, cacheBust)));
    chunk.forEach((name, index) => {
      out[name] = images[index] || null;
    });
  }
  return out;
}

/** 픽셀이 뭉개지지 않게 그리는 기본 설정 */
function crisp(ctx) {
  ctx.imageSmoothingEnabled = false;
}

/**
 * 스프라이트를 그립니다.
 *   x, y          기준점 (anchor 로 위·가운데·아래를 고름)
 *   height        화면에 그릴 키
 *   flip          좌우 반전
 *   alpha, rotate, squashX, squashY
 *   anchor        'bottom' | 'center' | 'top'
 */
export function drawHq(ctx, image, x, y, options = {}) {
  if (!image) return false;
  const {
    height = image.height,
    anchor = 'bottom',
    flip = false,
    alpha = 1,
    rotate = 0,
    squashX = 1,
    squashY = 1,
  } = options;
  const w = image.width * (height / image.height) * squashX;
  const h = height * squashY;
  const top = anchor === 'bottom' ? -h : anchor === 'center' ? -h / 2 : 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  crisp(ctx);
  ctx.translate(x, y);
  if (rotate) ctx.rotate(rotate);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -w / 2, top, w, h);
  ctx.restore();
  return true;
}

/** 가운데 정렬 (편의 함수) */
export function drawHqCenter(ctx, image, x, y, height, options = {}) {
  return drawHq(ctx, image, x, y, { ...options, height, anchor: 'center' });
}

/* ── 색 입힌 사본 ────────────────────────────────────────── */

const tintCache = new Map();

/**
 * 스프라이트에 색을 곱해 입힌 사본을 돌려줍니다(캐시).
 *   색을 옅게 입히고 싶으면 amount 를 0.2~0.6 으로.
 */
export function tinted(image, color, amount = 0.55) {
  if (!image || typeof document === 'undefined') return image;
  const key = `${image.src}|${color}|${amount}`;
  const cached = tintCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d');
  crisp(g);
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = amount;
  g.fillStyle = color;
  g.fillRect(0, 0, canvas.width, canvas.height);
  tintCache.set(key, canvas);
  return canvas;
}

/** 흑백 실루엣(그림자·빈 칸 표현) */
export function silhouette(image, color = 'rgba(60, 34, 30, 0.35)') {
  if (!image || typeof document === 'undefined') return image;
  const key = `${image.src}|sil|${color}`;
  const cached = tintCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, canvas.width, canvas.height);
  tintCache.set(key, canvas);
  return canvas;
}

/* ── 픽셀 이펙트 ─────────────────────────────────────────── */

/** 정수 픽셀 단위로 찍는 작은 사각 점 */
function pixelDot(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), size, size);
  ctx.restore();
}

/**
 * 반짝임·먼지·하트 같은 픽셀 이펙트.
 * game-kit 의 Particles 와 별개로, 6종 게임이 같은 손맛을 내도록 모아 둡니다.
 */
export class PixelFx {
  constructor(limit = 220) {
    this.items = [];
    this.limit = limit;
  }

  reset() {
    this.items.length = 0;
  }

  add(item) {
    if (this.items.length >= this.limit) this.items.shift();
    this.items.push({ age: 0, life: 0.6, vx: 0, vy: 0, gravity: 0, size: 3, color: '#FFF3C4', kind: 'dot', ...item });
  }

  /** 반짝 — 네 갈래 별 모양 점 */
  sparkle(x, y, options = {}) {
    const { count = 8, radius = 26, colors = ['#FFF3C4', '#FFD98E', '#FFFFFF'], speed = 90 } = options;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed * (0.5 + Math.random() * 0.7);
      this.add({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 20,
        gravity: 40,
        drag: 0.9,
        size: 3 + Math.round(Math.random() * 2),
        color: colors[i % colors.length],
        kind: 'star',
        life: 0.45 + Math.random() * 0.3,
        origin: { x, y, radius },
      });
    }
  }

  /** 퍼프 — 먼지·연기 */
  puff(x, y, options = {}) {
    const { count = 6, color = '#F3E2C7' } = options;
    for (let i = 0; i < count; i += 1) {
      this.add({
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 70,
        vy: -20 - Math.random() * 40,
        gravity: -10,
        drag: 0.9,
        size: 3 + Math.round(Math.random() * 3),
        color,
        kind: 'puff',
        life: 0.4 + Math.random() * 0.3,
      });
    }
  }

  /** 콤보·성공 순간의 위로 솟는 하트 */
  hearts(x, y, options = {}) {
    const { count = 5, colors = ['#F4869A', '#FFB3C4', '#FFF3F6'] } = options;
    for (let i = 0; i < count; i += 1) {
      this.add({
        x: x + (Math.random() - 0.5) * 40,
        y,
        vx: (Math.random() - 0.5) * 40,
        vy: -60 - Math.random() * 50,
        gravity: 20,
        drag: 0.94,
        size: 3 + Math.round(Math.random() * 2),
        color: colors[i % colors.length],
        kind: 'heart',
        life: 0.7 + Math.random() * 0.4,
      });
    }
  }

  /** 떨어지는 부스러기 */
  crumbs(x, y, options = {}) {
    const { count = 6, color = '#C98B58' } = options;
    for (let i = 0; i < count; i += 1) {
      this.add({
        x: x + (Math.random() - 0.5) * 26,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -30 - Math.random() * 40,
        gravity: 420,
        drag: 0.99,
        size: 2 + Math.round(Math.random() * 2),
        color,
        kind: 'dot',
        life: 0.5 + Math.random() * 0.4,
      });
    }
  }

  /** 실패·놀람 표시 */
  shock(x, y, options = {}) {
    const { count = 6, color = '#E2604F' } = options;
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI / 2 + (i - (count - 1) / 2) * 0.35;
      this.add({
        x,
        y,
        vx: Math.cos(angle) * 120,
        vy: Math.sin(angle) * 120,
        gravity: 220,
        drag: 0.94,
        size: 3,
        color,
        kind: 'dot',
        life: 0.4,
      });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - (1 - (p.drag ?? 0.99)) * dt * 60;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const t = 1 - p.age / p.life;
      const size = Math.max(1, Math.round(p.size));
      if (p.kind === 'star') {
        const s = size;
        pixelDot(ctx, p.x, p.y, s, p.color, t);
        pixelDot(ctx, p.x - s, p.y, s, p.color, t * 0.8);
        pixelDot(ctx, p.x + s, p.y, s, p.color, t * 0.8);
        pixelDot(ctx, p.x, p.y - s, s, p.color, t * 0.8);
        pixelDot(ctx, p.x, p.y + s, s, p.color, t * 0.8);
      } else if (p.kind === 'heart') {
        const s = size;
        pixelDot(ctx, p.x - s, p.y, s, p.color, t);
        pixelDot(ctx, p.x + s, p.y, s, p.color, t);
        pixelDot(ctx, p.x - s, p.y - s, s, p.color, t);
        pixelDot(ctx, p.x, p.y - s, s, p.color, t);
        pixelDot(ctx, p.x + s, p.y - s, s, p.color, t);
        pixelDot(ctx, p.x, p.y + s, s, p.color, t);
      } else {
        pixelDot(ctx, p.x, p.y, size, p.color, t);
      }
    }
  }
}

/* ── 배경·판 ─────────────────────────────────────────────── */

/**
 * 배경 그림을 화면에 꽉 차게(cover) 그립니다.
 */
export function drawHqCover(ctx, image, W, H, { focusX = 0.5, focusY = 0.5 } = {}) {
  if (!image) return;
  const scale = Math.max(W / image.width, H / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(image, (W - w) * focusX, (H - h) * focusY, w, h);
  ctx.restore();
}

/** 나무 결 텍스처를 타일처럼 깔아 하단 판을 만듭니다 */
export function drawWoodBand(ctx, image, x, y, w, h, { tone = 'rgba(80, 44, 28, 0.28)' } = {}) {
  ctx.save();
  if (image) {
    ctx.imageSmoothingEnabled = false;
    const tileH = Math.min(h, image.height);
    const scale = tileH / image.height;
    const tileW = image.width * scale;
    for (let px = x; px < x + w; px += tileW) {
      ctx.drawImage(image, 0, 0, image.width, image.height, px, y, tileW + 1, h);
    }
  } else {
    ctx.fillStyle = '#8A5B34';
    ctx.fillRect(x, y, w, h);
  }
  ctx.fillStyle = tone;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(52, 28, 18, 0.55)';
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = 'rgba(255, 226, 180, 0.28)';
  ctx.fillRect(x, y + 3, w, 2);
  ctx.restore();
}

/** 별 모양 픽셀 (점수·등급 표시용) */
export function pixelStar(ctx, x, y, size, color) {
  const s = Math.max(1, Math.round(size / 3));
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(px - s * 2, py - s, s * 5, s * 2);
  ctx.fillRect(px - s, py - s * 2, s * 3, s * 5);
  ctx.fillRect(px - s * 3, py + s, s, s);
  ctx.fillRect(px + s * 2, py + s, s, s);
  ctx.restore();
}
