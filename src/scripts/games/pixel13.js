/**
 * 신규 게임 1~3번(외출 · 메이크업 · 귤초코) 전용 도구함
 * ==========================================================
 * 1~3번 게임만 쓰는 작은 도우미입니다. (4~6번 게임과 파일을 나눠 둡니다)
 *
 *  · public/game-assets/new-games/<게임>/ 의 픽셀 아트를 불러옵니다
 *  · 팬널·글자·버튼은 game-art.js 의 16비트 판을 그대로 씁니다
 *  · 화면 아래에 잠깐 뜨는 안내 문구, 좌표 판정 같은 잡일
 *
 * 외부 라이브러리 없이 브라우저에서만 돕니다. 서버로 보내는 값은 없습니다.
 */

import { assetUrl, pixelPanel, pixelRect, pixelText } from '../game-art.js';

export { pixelPanel, pixelRect, pixelText, assetUrl };

/** 색 — 세 게임이 같은 팔레트를 씁니다 (concept-1~3 팔레트 기준) */
export const PAL = {
  cream: '#FFF7E8',
  paper: '#FFFCF2',
  sand: '#F3E2C7',
  wood: '#C08B57',
  woodDeep: '#8A5B34',
  cocoa: '#6B4F45',
  ink: '#4A3529',
  inkSoft: '#7A6152',
  mint: '#BFE3D0',
  mintDeep: '#7FB89C',
  mintLine: '#4E7E67',
  peach: '#FFC9A8',
  peachDeep: '#F09A72',
  berry: '#F0869A',
  berryDeep: '#C95D75',
  butter: '#FFD98E',
  gold: '#F6C453',
  goldDeep: '#C99226',
  lilac: '#D9C8F2',
  sky: '#CFEAF3',
  choco: '#7A4A34',
  chocoDeep: '#4E2C1E',
  chocoPink: '#F3A7B6',
  chocoCream: '#F7E7C8',
  white: '#FFFDF7',
  danger: '#E2604F',
  shadow: 'rgba(74, 53, 41, 0.28)',
};

/** public/ 아래 내 게임 폴더의 그림을 한꺼번에 불러옵니다. */
export async function loadImages(folder, names) {
  const out = {};
  await Promise.all(
    names.map(
      (name) =>
        new Promise((resolve) => {
          if (typeof Image === 'undefined') {
            out[name] = null;
            resolve();
            return;
          }
          const image = new Image();
          image.decoding = 'async';
          image.onload = () => {
            out[name] = image;
            resolve();
          };
          image.onerror = () => {
            out[name] = null;
            resolve();
          };
          image.src = assetUrl(`game-assets/new-games/${folder}/${name}.png`);
        })
    )
  );
  return out;
}

/** 배경 그림 주소 (jpg) */
export function bgUrl(folder) {
  return assetUrl(`game-assets/new-games/${folder}/bg.jpg`);
}

/**
 * 스프라이트를 그립니다. anchor: 'bottom'(발끝) | 'center' | 'top'
 * 도트가 뭉개지지 않도록 보간을 끕니다.
 */
export function drawSprite(ctx, image, x, y, height, options = {}) {
  if (!image || !(height > 0)) return false;
  const { anchor = 'bottom', flip = false, alpha = 1, rotate = 0, width = null } = options;
  const w = width ?? image.width * (height / image.height);
  const h = height;
  const top = anchor === 'bottom' ? -h : anchor === 'center' ? -h / 2 : 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x, y);
  if (rotate) ctx.rotate(rotate);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -w / 2, top, w, h);
  ctx.restore();
  return true;
}

/** 사각형 안에 점이 있는지 */
export function inRect(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** 원형 판정 */
export function inCircle(x, y, cx, cy, r) {
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const TAU = Math.PI * 2;

/** 화면 아래쪽에 잠깐 뜨는 안내 문구 (겹치면 위로 쌓입니다) */
export class HintStack {
  constructor(limit = 3) {
    this.items = [];
    this.limit = limit;
  }

  reset() {
    this.items.length = 0;
  }

  push(text, ttl = 2.6) {
    if (!text) return;
    if (this.items.some((item) => item.text === text && item.age < 0.4)) return;
    this.items.push({ text, age: 0, ttl });
    if (this.items.length > this.limit) this.items.shift();
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      this.items[i].age += dt;
      if (this.items[i].age >= this.items[i].ttl) this.items.splice(i, 1);
    }
  }

  draw(ctx, cx, y, { size = 15, maxWidth = 720 } = {}) {
    let row = 0;
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      const fadeIn = clamp01(item.age / 0.14);
      const fadeOut = clamp01((item.ttl - item.age) / 0.4);
      ctx.save();
      ctx.font = `700 ${size}px "Galmuri11", "Paperlogy", system-ui, sans-serif`;
      const textWidth = Math.min(maxWidth - 44, ctx.measureText(item.text).width);
      const w = textWidth + 40;
      const h = size + 22;
      const lift = easeOut(fadeIn) * 6;
      const yRow = y - row * (h + 6) + (1 - fadeOut) * 6 - lift;
      ctx.globalAlpha = Math.min(fadeIn, fadeOut);
      pixelPanel(ctx, cx - w / 2, yRow - h, w, h, {
        fill: 'rgba(255, 252, 242, 0.95)',
        line: PAL.cocoa,
        radius: 7,
        border: 3,
        drop: 3,
      });
      pixelText(ctx, item.text, cx, yRow - h / 2 + size * 0.38, {
        size,
        color: PAL.ink,
        align: 'center',
      });
      ctx.restore();
      row += 1;
    }
  }
}

/** 누르기 좋은 픽셀 단추 — 그리기만 하고, 판정은 rect 로 합니다 */
export function pixelButton(ctx, rect, label, options = {}) {
  const {
    active = false,
    disabled = false,
    fill = PAL.paper,
    activeFill = PAL.butter,
    line = PAL.cocoa,
    size = 15,
    color = PAL.ink,
    drop = 4,
    icon = null,
  } = options;
  const { x, y, w, h } = rect;
  ctx.save();
  if (disabled) ctx.globalAlpha *= 0.45;
  pixelPanel(ctx, x, y, w, h, {
    fill: active ? activeFill : fill,
    line,
    radius: 7,
    border: 3,
    drop,
    inner: active ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.5)',
  });
  if (label) {
    pixelText(ctx, label, x + w / 2 + (icon ? 8 : 0), y + h / 2 + size * 0.36, {
      size,
      color: disabled ? PAL.inkSoft : color,
      align: 'center',
    });
  }
  ctx.restore();
}

/** 진행 막대 — 둥근 트랙 + 픽셀 채움 */
export function progressBar(ctx, x, y, w, h, ratio, options = {}) {
  const { fill = PAL.berry, track = 'rgba(74, 53, 41, 0.14)', line = PAL.cocoa, radius = h / 2 } = options;
  ctx.save();
  pixelRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = track;
  ctx.fill();
  const inner = Math.max(0, Math.min(1, ratio)) * (w - 6);
  if (inner > 2) {
    pixelRect(ctx, x + 3, y + 3, inner, h - 6, Math.max(2, radius - 3));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 5, y + 4, Math.max(0, inner - 4), Math.max(1, (h - 6) * 0.28));
  }
  pixelRect(ctx, x, y, w, h, radius);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.restore();
}

/** 화면 전체를 살짝 어둡게 (연출용) */
export function dim(ctx, W, H, alpha = 0.35) {
  ctx.save();
  ctx.fillStyle = `rgba(28, 20, 16, ${alpha})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** 부드러운 빛무리 — 손전등·스포트라이트에 씁니다 */
export function glow(ctx, x, y, radius, color = '255, 244, 214', alpha = 0.5) {
  const gradient = ctx.createRadialGradient(x, y, radius * 0.05, x, y, radius);
  gradient.addColorStop(0, `rgba(${color}, ${alpha})`);
  gradient.addColorStop(0.55, `rgba(${color}, ${alpha * 0.42})`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}
