/**
 * v5 시안의 HUD 판·단추·우표 칸을 그대로 옮긴 픽셀 UI 도구
 * ==========================================================
 * 게임 4번(제주 엽서 배달부)·5번(빈티지 마켓 흥정왕)은 v5 시안의 화면을
 * 1:1로 따라갑니다. 시안의 판은 흰 반투명 카드가 아니라
 *
 *   · 크림색 바탕(#FCF2DC)
 *   · 진갈색 3px 테두리 + 모서리를 5px 깎은 각
 *   · 안쪽에 한 줄 더 들어간 엷은 황토색 선
 *   · 네 모서리에 분홍 실밥(작은 ㄱ자 두 획)
 *   · 오른쪽 아래로 3px 딱 떨어지는 그림자
 *
 * 입니다. HTML 둥근 흰 박스·점선 오버레이를 쓰지 않고 이 판만 씁니다.
 */

import { pixelText } from './game-art.js';

export const PALETTE = {
  cream: '#FCF2DC',
  creamDeep: '#F3E2C0',
  creamSoft: '#FBEBCB',
  brown: '#4A3529',
  brownSoft: '#7A5A44',
  tan: '#E7CFA4',
  ink: '#3B2A1C',
  pink: '#EFA9A0',
  green: '#A9CB9B',
  greenLine: '#4E7A46',
  greenLight: '#C9E2BC',
  apricot: '#EAA98A',
  apricotLine: '#A85C41',
  apricotLight: '#F7CBB450',
  white: '#FFFDF6',
  gold: '#C98A24',
  red: '#B4553F',
};

/** 모서리를 깎은 픽셀 사각형 경로 */
function chamfer(ctx, x, y, w, h, cut) {
  const c = Math.max(0, Math.min(cut, w / 2, h / 2));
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

/**
 * 시안의 크림색 도트 판.
 * @param {CanvasRenderingContext2D} ctx
 */
export function hudBoard(ctx, x, y, w, h, options = {}) {
  const {
    fill = PALETTE.cream,
    line = PALETTE.brown,
    inner = PALETTE.tan,
    shadow = 'rgba(70, 46, 32, 0.34)',
    stitch = PALETTE.pink,
    cut = 5,
    border = 3,
    drop = 3,
  } = options;

  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);

  ctx.save();
  if (drop) {
    ctx.fillStyle = shadow;
    chamfer(ctx, x + drop, y + drop, w, h, cut);
    ctx.fill();
  }

  chamfer(ctx, x, y, w, h, cut);
  ctx.fillStyle = fill;
  ctx.fill();

  if (inner) {
    ctx.save();
    ctx.strokeStyle = inner;
    ctx.lineWidth = 1.5;
    chamfer(ctx, x + border + 2, y + border + 2, w - (border + 2) * 2, h - (border + 2) * 2, Math.max(2, cut - 2));
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = border;
  chamfer(ctx, x, y, w, h, cut);
  ctx.stroke();

  // 모서리 실밥 — 시안의 분홍 ㄱ자 두 획
  if (stitch) {
    ctx.save();
    ctx.fillStyle = stitch;
    const s = 5;
    const p = border + 3;
    const marks = [
      [x + p, y + p, s, 1],
      [x + p, y + p, 1, s],
      [x + w - p - s, y + p, s, 1],
      [x + w - p - 1, y + p, 1, s],
      [x + p, y + h - p - 1, s, 1],
      [x + p, y + h - p - s, 1, s],
      [x + w - p - s, y + h - p - 1, s, 1],
      [x + w - p - 1, y + h - p - s, 1, s],
    ];
    for (const [mx, my, mw, mh] of marks) ctx.fillRect(Math.round(mx), Math.round(my), mw, mh);
    ctx.restore();
  }

  ctx.restore();
}

/** 판 위의 글자 — 기본은 진한 갈색 */
export function boardText(ctx, text, x, y, options = {}) {
  return pixelText(ctx, text, Math.round(x), Math.round(y), {
    color: PALETTE.ink,
    weight: 700,
    ...options,
  });
}

/** 글자 폭을 재서 오른쪽 정렬·이어붙이기에 씁니다 */
export function textWidth(ctx, text, size, weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Galmuri11", "Paperlogy", system-ui, sans-serif`;
  const width = ctx.measureText(String(text)).width;
  ctx.restore();
  return width;
}

/**
 * 시안의 초록(수락)·살구(거절) 단추.
 * @returns {{x:number,y:number,w:number,h:number}} 클릭 판정용 사각형
 */
export function hudButton(ctx, x, y, w, h, label, options = {}) {
  const { tone = 'green', size = 15, disabled = false, pressed = false, hover = false } = options;
  const green = tone === 'green';
  const face = green ? PALETTE.green : PALETTE.apricot;
  const edge = green ? PALETTE.greenLine : PALETTE.apricotLine;
  const gloss = green ? PALETTE.greenLight : '#F8CDB6';

  const box = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  const lift = pressed ? 2 : 0;

  ctx.save();
  ctx.globalAlpha = disabled ? 0.45 : 1;

  // 그림자
  ctx.fillStyle = 'rgba(74, 53, 41, 0.35)';
  chamfer(ctx, box.x + 2, box.y + 3, box.w, box.h, 5);
  ctx.fill();

  chamfer(ctx, box.x, box.y + lift, box.w, box.h, 5);
  ctx.fillStyle = hover && !disabled ? (green ? '#B6D6A8' : '#F2B99E') : face;
  ctx.fill();

  // 위쪽 하이라이트 한 줄
  ctx.save();
  chamfer(ctx, box.x, box.y + lift, box.w, box.h, 5);
  ctx.clip();
  ctx.fillStyle = gloss;
  ctx.fillRect(box.x + 3, box.y + lift + 3, box.w - 6, 3);
  ctx.restore();

  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.5;
  chamfer(ctx, box.x, box.y + lift, box.w, box.h, 5);
  ctx.stroke();

  boardText(ctx, label, box.x + box.w / 2, box.y + lift + box.h / 2 + size * 0.36, {
    size,
    color: green ? '#22301C' : '#4A2013',
    align: 'center',
  });

  ctx.restore();
  return box;
}

/**
 * 시안의 우표 칸 — 흰 종이에 진갈색 점선 테두리.
 * image 가 없으면 빈 칸(엷은 황토 점선)을 그립니다.
 */
export function stampCard(ctx, x, y, w, h, image, options = {}) {
  const { glow = null, empty = false, rotate = 0, dashed = true } = options;
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);

  ctx.save();
  if (rotate) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(rotate);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }

  if (glow) {
    ctx.save();
    ctx.globalAlpha = glow.alpha;
    ctx.fillStyle = glow.color;
    chamfer(ctx, x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(74, 53, 41, 0.28)';
  ctx.fillRect(x + 2, y + 2, w, h);

  ctx.fillStyle = empty ? PALETTE.creamSoft : PALETTE.white;
  ctx.fillRect(x, y, w, h);

  if (image && !empty) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, x + 2, y + 2, w - 4, h - 4);
    ctx.restore();
  }

  ctx.save();
  if (dashed) {
    ctx.setLineDash([3, 2]);
    ctx.lineDashOffset = 0.5;
    ctx.strokeStyle = empty ? PALETTE.tan : PALETTE.brownSoft;
    ctx.lineWidth = 1.6;
  } else {
    ctx.strokeStyle = empty ? PALETTE.tan : '#8A6A56';
    ctx.lineWidth = 1.5;
  }
  ctx.strokeRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6);
  ctx.restore();

  ctx.restore();
}

/** 작은 인내심 하트 */
export function drawHeart(ctx, x, y, size, filled = true) {
  const u = size / 2;
  ctx.save();
  ctx.fillStyle = filled ? '#E5807A' : 'rgba(150, 120, 100, 0.3)';
  // 픽셀 하트 (2x2 블록 조합)
  const s = Math.max(1, Math.round(u * 0.5));
  ctx.fillRect(x - 2 * s, y - s, 2 * s, s);
  ctx.fillRect(x + s, y - s, 2 * s, s);
  ctx.fillRect(x - 3 * s, y, 6 * s, s);
  ctx.fillRect(x - 3 * s + s, y + s, 4 * s, s);
  ctx.fillRect(x - 3 * s + 2 * s, y + 2 * s, 2 * s, s);
  if (filled) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(x - 2 * s, y - s, s, s);
  }
  ctx.restore();
}

/**
 * 시안 톤의 작은 말풍선 — 손님 한마디를 최소한으로만 보여 줄 때 씁니다.
 * lines 는 이미 줄바꿈된 문자열 배열.
 */
export function miniBubble(ctx, x, y, w, h, lines, options = {}) {
  const { tailX = x + w / 2, alpha = 1, size = 11, align = 'center' } = options;
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);

  ctx.save();
  ctx.globalAlpha = alpha;

  // 꼬리
  ctx.fillStyle = PALETTE.brown;
  ctx.beginPath();
  ctx.moveTo(tailX - 7, y + h - 2);
  ctx.lineTo(tailX + 7, y + h - 2);
  ctx.lineTo(tailX, y + h + 12);
  ctx.closePath();
  ctx.fill();

  hudBoard(ctx, x, y, w, h, { cut: 4, border: 2.5, drop: 2, stitch: null });

  lines.slice(0, 2).forEach((line, index) => {
    boardText(ctx, line, align === 'center' ? x + w / 2 : x + 10, y + 20 + index * 16, {
      size,
      color: PALETTE.brownSoft,
      align,
    });
  });

  ctx.restore();
}

/** 재질감용 — 판 위에 아주 옅은 도트 노이즈 (캐시) */
export function dotTexture(ctx, x, y, w, h, seed = 7, alpha = 0.05) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.brown;
  let s = seed;
  for (let i = 0; i < (w * h) / 90; i += 1) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const px = x + 3 + ((s / 2147483648) * (w - 6)) | 0;
    s = (s * 1103515245 + 12345) % 2147483648;
    const py = y + 3 + ((s / 2147483648) * (h - 6)) | 0;
    ctx.fillRect(px, py, 1, 1);
  }
  ctx.restore();
}
