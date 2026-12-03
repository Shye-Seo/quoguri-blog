/**
 * 쿼구리 게임 공용 키트
 * ==========================================================
 * 두 게임(간식 가게 · 귤 받기)이 같은 그림체·소리·이펙트를 쓰도록 모아 둔 도구함입니다.
 *
 *  · 색 · 이징 · 난수 같은 작은 도구
 *  · 캔버스에 그리는 도형(별·하트·말풍선)
 *  · 쿼카 캐릭터 렌더러 — 표정·손동작·모자·앞치마를 바꿔 그립니다
 *  · 재료 아이콘(귤·생크림·말차·딸기·버터·초코)과 귤
 *  · 파티클 · 떠오르는 글자
 *  · Web Audio 합성 효과음과 배경 음악(음소거 저장)
 *
 * 외부 라이브러리 없이 브라우저에서만 돕니다. 서버로 보내는 값은 없습니다.
 */

export const TAU = Math.PI * 2;

export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const chance = (probability) => Math.random() < probability;
export const approach = (value, target, step) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutElastic = (t) => {
  const c4 = (2 * Math.PI) / 3;
  return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
};

/** 파스텔 팔레트 — 두 게임이 함께 씁니다 */
export const C = {
  white: '#FFFDF9',
  cream: '#FFF7EA',
  cream2: '#FBE9D2',
  sand: '#F6DDBD',
  peach: '#FFC9A8',
  peachDeep: '#F4A283',
  butter: '#FFD98E',
  butterDeep: '#EFB95D',
  mint: '#C4E6D3',
  mintDeep: '#8FC7AE',
  lilac: '#DCCBF5',
  lilacDeep: '#B29EE0',
  berry: '#F497A4',
  berryDeep: '#DD6E82',
  sky: '#D2ECF5',
  skyDeep: '#A6D6E7',
  cocoa: '#6B4F45',
  cocoaSoft: '#8C6A5C',
  ink: '#473731',
  fur: '#F9EAD1',
  furShade: '#EDD3AE',
  furLine: '#D9B78C',
  belly: '#FFF8E8',
  inner: '#F3C4B2',
  tangerine: '#F89A4B',
  tangerineDeep: '#E2762A',
  gold: '#FFD25E',
  goldDeep: '#E5A83A',
  leaf: '#7FA97A',
  leafDeep: '#5E8A5C',
  rot: '#9DA85E',
};

export const FONT = '"Paperlogy", "Pretendard Variable", Pretendard, system-ui, sans-serif';
export const FONT_BODY = '"Pretendard Variable", Pretendard, system-ui, sans-serif';

/* ── 캔버스 ──────────────────────────────────────────────── */

/** 캔버스를 화면 크기에 맞춰 고해상도로 준비합니다. 논리 좌표는 W×H 그대로 씁니다. */
export function createView(canvas, W, H) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let ready = false;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const cssWidth = rect.width || canvas.parentElement?.clientWidth || W;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssHeight = (cssWidth * H) / W;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    canvas.style.height = `${cssHeight}px`;
    scale = (cssWidth / W) * dpr;
    ready = true;
  };

  const begin = () => {
    if (!ready) resize();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
  };

  return { ctx, resize, begin };
}

/** 포인터 위치를 캔버스 논리 좌표로 바꿉니다. */
export function toLogical(canvas, event, W, H) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

/* ── 도형 ────────────────────────────────────────────────── */

export function roundRect(ctx, x, y, w, h, r = 10) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function star(ctx, x, y, outer, inner = outer * 0.46, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / points;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function heart(ctx, x, y, size) {
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.62, y - s * 1.15, x, y - s * 0.42);
  ctx.bezierCurveTo(x + s * 0.62, y - s * 1.15, x + s * 1.5, y - s * 0.2, x, y + s * 0.9);
  ctx.closePath();
}

export function softShadow(ctx, x, y, rx, ry, alpha = 0.14) {
  const gradient = ctx.createRadialGradient(x, y, ry * 0.2, x, y, rx);
  gradient.addColorStop(0, `rgba(93, 66, 52, ${alpha})`);
  gradient.addColorStop(1, 'rgba(93, 66, 52, 0)');
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 별 모양 반짝임 — 가운데가 밝은 네 갈래 별 */
export function sparkle(ctx, x, y, size, color = C.gold, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  gradient.addColorStop(0.45, color);
  gradient.addColorStop(1, 'rgba(255, 210, 94, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.16, -size * 0.16, size, 0);
  ctx.quadraticCurveTo(size * 0.16, size * 0.16, 0, size);
  ctx.quadraticCurveTo(-size * 0.16, size * 0.16, -size, 0);
  ctx.quadraticCurveTo(-size * 0.16, -size * 0.16, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 말풍선 — 꼬리 방향(dx, dy)은 꼬리 끝 좌표 */
export function speechBubble(ctx, x, y, w, h, tailX, tailY, { fill = C.white, line = 'rgba(120, 92, 74, 0.16)' } = {}) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(120, 88, 66, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, h / 2.6);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();
  const baseX = clamp(tailX, x + 18, x + w - 18);
  ctx.beginPath();
  ctx.moveTo(baseX - 11, y + h - 1);
  ctx.quadraticCurveTo(baseX - 3, y + h + 2, tailX, tailY);
  ctx.quadraticCurveTo(baseX + 5, y + h - 2, baseX + 11, y + h - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ── 쿼카 캐릭터 ────────────────────────────────────────── */

const FUR = {
  base: '#F9EAD1',
  shade: '#EDD3AE',
  line: '#D9B78C',
  belly: '#FFF8E8',
  inner: '#F3C4B2',
  muzzle: '#FFFAEE',
  nose: '#7A564A',
  eye: '#4A3831',
  brow: '#BE9370',
};

function drawEye(ctx, cx, cy, rx, ry, expr, blink) {
  const openRy = ry * (1 - clamp(blink, 0, 1) * 0.92);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expr === 'joy' || expr === 'munch' || expr === 'laugh' || expr === 'sleepy') {
    ctx.strokeStyle = FUR.eye;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    if (expr === 'sleepy') ctx.arc(cx, cy - 1, rx, Math.PI * 0.15, Math.PI * 0.85);
    else ctx.arc(cx, cy + 2.5, rx, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    return;
  }

  if (expr === 'dizzy') {
    ctx.strokeStyle = FUR.eye;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.62, cy - ry * 0.5);
    ctx.lineTo(cx + rx * 0.62, cy + ry * 0.5);
    ctx.moveTo(cx + rx * 0.62, cy - ry * 0.5);
    ctx.lineTo(cx - rx * 0.62, cy + ry * 0.5);
    ctx.stroke();
    return;
  }

  if (openRy < ry * 0.2) {
    ctx.strokeStyle = FUR.eye;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.quadraticCurveTo(cx, cy + ry * 0.42, cx + rx, cy);
    ctx.stroke();
    return;
  }

  const wide = expr === 'wide' || expr === 'panic';
  ctx.fillStyle = FUR.eye;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * (wide ? 1.06 : 1), openRy * (wide ? 1.1 : 1), 0, 0, TAU);
  ctx.fill();

  if (expr === 'focus') {
    // 반쯤 감은 눈 — 위쪽을 살색으로 덮습니다
    ctx.fillStyle = FUR.base;
    ctx.beginPath();
    ctx.ellipse(cx, cy - openRy * 0.96, rx * 1.3, openRy * 0.68, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = FUR.eye;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.05, cy - openRy * 0.2);
    ctx.lineTo(cx + rx * 1.05, cy - openRy * 0.28);
    ctx.stroke();
  }

  // 반짝임 두 점
  ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
  ctx.beginPath();
  ctx.arc(cx + rx * 0.3, cy - openRy * 0.34, rx * 0.38, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - rx * 0.32, cy + openRy * 0.32, rx * 0.2, 0, TAU);
  ctx.fill();

  if (expr === 'sad') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx - rx * 0.1, cy + openRy * 0.55, rx * 0.9, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }
}

function drawMouth(ctx, y, expr) {
  ctx.strokeStyle = FUR.eye;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';

  if (expr === 'joy' || expr === 'laugh') {
    ctx.fillStyle = '#8C4A44';
    ctx.beginPath();
    ctx.moveTo(-10, y - 2);
    ctx.quadraticCurveTo(0, y + 12, 10, y - 2);
    ctx.quadraticCurveTo(0, y + 1, -10, y - 2);
    ctx.fill();
    ctx.fillStyle = '#F09AA0';
    ctx.beginPath();
    ctx.ellipse(0, y + 5.5, 5, 3, 0, 0, TAU);
    ctx.fill();
    return;
  }
  if (expr === 'munch') {
    ctx.beginPath();
    ctx.arc(0, y + 1, 6, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    return;
  }
  if (expr === 'sad') {
    ctx.beginPath();
    ctx.moveTo(-8, y + 3);
    ctx.quadraticCurveTo(0, y - 3, 8, y + 3);
    ctx.stroke();
    return;
  }
  if (expr === 'panic') {
    ctx.fillStyle = '#8C4A44';
    ctx.beginPath();
    ctx.ellipse(0, y + 3, 5.4, 6.4, 0, 0, TAU);
    ctx.fill();
    return;
  }
  if (expr === 'focus') {
    ctx.beginPath();
    ctx.moveTo(-7, y);
    ctx.lineTo(7, y);
    ctx.stroke();
    return;
  }
  // 기본 미소 — 쿼카 특유의 작은 'ㅅ' 입
  ctx.beginPath();
  ctx.moveTo(-9, y - 2);
  ctx.quadraticCurveTo(-4.5, y + 4, 0, y - 0.5);
  ctx.quadraticCurveTo(4.5, y + 4, 9, y - 2);
  ctx.stroke();
}

function drawBrows(ctx, expr) {
  if (!['panic', 'sad', 'focus', 'wide'].includes(expr)) return;
  ctx.strokeStyle = FUR.brow;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = side * 19;
    ctx.beginPath();
    if (expr === 'panic' || expr === 'wide') {
      ctx.moveTo(x - 7 * side, -134);
      ctx.lineTo(x + 5 * side, -139);
    } else if (expr === 'sad') {
      ctx.moveTo(x - 7 * side, -140);
      ctx.lineTo(x + 5 * side, -133);
    } else {
      ctx.moveTo(x - 6, -136);
      ctx.lineTo(x + 6, -136);
    }
    ctx.stroke();
  }
}

function drawEars(ctx, kind, fur, inner) {
  ctx.fillStyle = fur;
  ctx.strokeStyle = FUR.line;
  ctx.lineWidth = 2;

  if (kind === 'bunny') {
    for (const side of [-1, 1]) {
      const x = side * 18;
      ctx.save();
      ctx.translate(x, -142);
      ctx.rotate(side * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, -36, 12, 38, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.ellipse(0, -36, 6, 28, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = fur;
    }
    return;
  }
  if (kind === 'cat') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 22, -142);
      ctx.lineTo(side * 40, -172);
      ctx.lineTo(side * 50, -138);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }
  const earSize = kind === 'bear' ? 17 : 14;
  const earY = kind === 'bear' ? -141 : -143;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 38, earY, earSize, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(side * 38, earY - 1, earSize * 0.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = fur;
  }
}

function drawHat(ctx, hat, t) {
  ctx.save();
  ctx.translate(0, -172);
  ctx.rotate(Math.sin(t * 1.6) * 0.015);
  if (hat === 'chef') {
    ctx.fillStyle = '#FFFDF6';
    ctx.strokeStyle = 'rgba(206, 180, 146, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-17, -10, 15, 0, TAU);
    ctx.arc(17, -10, 15, 0, TAU);
    ctx.arc(0, -20, 18, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF6';
    roundRect(ctx, -27, 0, 54, 15, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 162, 131, 0.5)';
    roundRect(ctx, -27, 9, 54, 4, 2);
    ctx.fill();
  } else if (hat === 'beanie') {
    ctx.fillStyle = C.mint;
    ctx.beginPath();
    ctx.arc(0, -2, 36, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = C.mintDeep;
    roundRect(ctx, -38, -8, 76, 13, 6);
    ctx.fill();
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.arc(0, -34, 8, 0, TAU);
    ctx.fill();
  } else if (hat === 'bow') {
    ctx.fillStyle = C.berry;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 17, -8, 15, 10, side * 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = C.berryDeep;
    ctx.beginPath();
    ctx.arc(0, -8, 6, 0, TAU);
    ctx.fill();
  } else if (hat === 'flower') {
    ctx.fillStyle = C.white;
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * 9, -10 + Math.sin(angle) * 9, 7, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = C.butterDeep;
    ctx.beginPath();
    ctx.arc(0, -10, 6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawArm(ctx, fromX, fromY, toX, toY, fur, paw = true) {
  ctx.strokeStyle = fur;
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo((fromX + toX) / 2, (fromY + toY) / 2 - 6, toX, toY);
  ctx.stroke();
  if (paw) {
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.arc(toX, toY, 7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 183, 140, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(toX, toY + 1, 3.4, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  }
}

/**
 * 쿼카(또는 토끼·고양이·곰)를 그립니다.
 * x, y = 발끝 가운데. s = 배율(1이면 키 약 175px).
 */
export function drawCritter(ctx, x, y, options = {}) {
  const o = {
    s: 1,
    kind: 'quokka',
    face: 1,
    expr: 'happy',
    t: 0,
    blink: 0,
    hat: null,
    apron: false,
    scarf: null,
    arms: 'rest',
    tint: null,
    shake: 0,
    squash: 1,
    tilt: 0,
    bob: 0,
    ...options,
  };
  const s = o.s;
  const fur = o.tint || FUR.base;
  const shade = o.tint ? 'rgba(150, 110, 84, 0.16)' : FUR.shade;
  const innerEar = o.tint ? 'rgba(255, 255, 255, 0.55)' : FUR.inner;

  softShadow(ctx, x, y + 3 * s, 44 * s, 8 * s, 0.16);

  ctx.save();
  ctx.translate(x + o.shake, y + o.bob);
  ctx.rotate(o.tilt);
  ctx.scale(s * o.face * (1 + (1 - o.squash) * 0.3), s * o.squash);

  const bodyBob = Math.sin(o.t * 2.1) * 0.8;

  // 다리
  ctx.fillStyle = shade;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 17, -6, 13, 7.5, 0, 0, TAU);
    ctx.fill();
  }

  // 몸통
  const bodyGradient = ctx.createLinearGradient(0, -96, 0, -8);
  bodyGradient.addColorStop(0, fur);
  bodyGradient.addColorStop(1, o.tint ? fur : '#F3DFC0');
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.ellipse(0, -52 + bodyBob, 38, 45, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = FUR.belly;
  ctx.beginPath();
  ctx.ellipse(0, -46 + bodyBob, 23, 27, 0, 0, TAU);
  ctx.fill();

  // 팔 (몸 뒤쪽)
  if (o.arms === 'up') {
    drawArm(ctx, -28, -66, -42, -104, fur);
    drawArm(ctx, 28, -66, 42, -104, fur);
  } else if (o.arms === 'cheer') {
    drawArm(ctx, -28, -66, -52, -108, fur);
    drawArm(ctx, 28, -66, 52, -108, fur);
  } else if (o.arms === 'work') {
    drawArm(ctx, -26, -64, -6, -86, fur);
    drawArm(ctx, 26, -64, 46, -84, fur);
  } else if (o.arms === 'reach') {
    drawArm(ctx, -28, -62, -46, -40, fur);
    drawArm(ctx, 28, -62, 50, -66, fur);
  } else if (o.arms === 'hold') {
    drawArm(ctx, -28, -64, -22, -88, fur);
    drawArm(ctx, 28, -64, 22, -88, fur);
  } else {
    drawArm(ctx, -28, -64, -38, -38, fur);
    drawArm(ctx, 28, -64, 38, -38, fur);
  }

  // 앞치마
  if (o.apron) {
    ctx.fillStyle = C.white;
    ctx.strokeStyle = 'rgba(220, 190, 160, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-20, -78 + bodyBob);
    ctx.quadraticCurveTo(0, -84 + bodyBob, 20, -78 + bodyBob);
    ctx.lineTo(24, -30 + bodyBob);
    ctx.quadraticCurveTo(0, -20 + bodyBob, -24, -30 + bodyBob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 162, 131, 0.35)';
    roundRect(ctx, -13, -50 + bodyBob, 26, 12, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 162, 131, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -74 + bodyBob);
    ctx.lineTo(-21, -44 + bodyBob);
    ctx.moveTo(18, -74 + bodyBob);
    ctx.lineTo(21, -44 + bodyBob);
    ctx.stroke();
  }

  if (o.scarf) {
    ctx.fillStyle = o.scarf;
    ctx.beginPath();
    ctx.moveTo(-20, -84);
    ctx.quadraticCurveTo(0, -74, 20, -84);
    ctx.quadraticCurveTo(12, -70, 4, -72);
    ctx.lineTo(-4, -72);
    ctx.quadraticCurveTo(-12, -70, -20, -84);
    ctx.fill();
  }

  // 머리
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, -112 + bodyBob, 52, 46, 0, 0, TAU);
  ctx.fill();

  drawEars(ctx, o.kind, fur, innerEar);

  // 얼굴 그늘
  ctx.fillStyle = 'rgba(237, 211, 174, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -96 + bodyBob, 34, 18, 0, 0.1, Math.PI - 0.1);
  ctx.fill();

  drawBrows(ctx, o.expr);

  const blink = o.blink;
  drawEye(ctx, -19, -116 + bodyBob, 7.4, 9, o.expr, blink);
  drawEye(ctx, 19, -116 + bodyBob, 7.4, 9, o.expr, blink);

  // 코·입
  ctx.fillStyle = FUR.muzzle;
  ctx.beginPath();
  ctx.ellipse(0, -98 + bodyBob, 19, 13, 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = FUR.nose;
  ctx.beginPath();
  ctx.ellipse(0, -105 + bodyBob, 4.6, 3.6, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -97 + bodyBob);
  drawMouth(ctx, 0, o.expr);
  ctx.restore();

  // 볼
  ctx.fillStyle = `rgba(244, 151, 164, ${o.expr === 'panic' ? 0.5 : 0.34})`;
  ctx.beginPath();
  ctx.ellipse(-34, -104 + bodyBob, 9, 6, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(34, -104 + bodyBob, 9, 6, 0, 0, TAU);
  ctx.fill();

  // 땀방울
  if (o.expr === 'panic') {
    ctx.fillStyle = 'rgba(150, 210, 235, 0.9)';
    ctx.beginPath();
    ctx.moveTo(40, -132);
    ctx.quadraticCurveTo(48, -122, 40, -118);
    ctx.quadraticCurveTo(32, -122, 40, -132);
    ctx.fill();
  }

  if (o.hat) drawHat(ctx, o.hat, o.t);

  ctx.restore();
}

/* ── 재료 아이콘 ────────────────────────────────────────── */

export const INGREDIENTS = [
  { id: 'tangerine', label: '귤', key: '1', color: '#F89A4B' },
  { id: 'cream', label: '생크림', key: '2', color: '#F6EAFF' },
  { id: 'matcha', label: '말차', key: '3', color: '#9DBB87' },
  { id: 'strawberry', label: '딸기', key: '4', color: '#E86A7B' },
  { id: 'butter', label: '버터', key: '5', color: '#FFD98E' },
  { id: 'choco', label: '초코', key: '6', color: '#8B5E4A' },
];

export function drawTangerine(ctx, x, y, r, opts = {}) {
  const { gold = false, rotten = false, rotation = 0, leaf = true } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  const tone = rotten
    ? { line: '#57612F', base: '#A8B269', light: '#C6CE8C', dark: '#87914F', shine: 'rgba(245, 250, 210, 0.45)' }
    : gold
      ? { line: '#A2741A', base: '#FFD25E', light: '#FFE9A6', dark: '#E5A83A', shine: 'rgba(255, 253, 230, 0.8)' }
      : { line: '#8C4A22', base: '#F58A31', light: '#FFB96E', dark: '#D96A1F', shine: 'rgba(255, 246, 226, 0.7)' };

  if (gold) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
    glow.addColorStop(0, 'rgba(255, 226, 140, 0.9)');
    glow.addColorStop(1, 'rgba(255, 210, 94, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 알맹이 — 겹겹의 단색으로 도트 느낌을 냅니다
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = tone.base;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.fillStyle = tone.dark;
  ctx.beginPath();
  ctx.arc(0, r * 0.5, r * 0.96, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tone.light;
  ctx.beginPath();
  ctx.arc(-r * 0.26, -r * 0.3, r * 0.44, 0, TAU);
  ctx.fill();

  // 껍질 결
  ctx.strokeStyle = rotten ? 'rgba(70, 80, 40, 0.35)' : 'rgba(150, 74, 26, 0.25)';
  ctx.lineWidth = Math.max(1, r * 0.07);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * TAU + 0.4;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * r * 0.3, Math.sin(angle) * r * 0.3, r * 0.66, angle + 0.8, angle + 1.8);
    ctx.stroke();
  }

  if (rotten) {
    ctx.fillStyle = 'rgba(96, 108, 52, 0.85)';
    ctx.beginPath();
    ctx.arc(r * 0.36, r * 0.2, r * 0.24, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.42, r * 0.38, r * 0.17, 0, TAU);
    ctx.fill();
  }

  ctx.fillStyle = tone.shine;
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.46, r * 0.2, r * 0.11, -0.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 테두리
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.strokeStyle = tone.line;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();

  if (leaf) {
    ctx.fillStyle = rotten ? '#7A8A4E' : C.leaf;
    ctx.strokeStyle = rotten ? '#57612F' : C.leafDeep;
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.beginPath();
    ctx.ellipse(r * 0.22, -r * 0.92, r * 0.44, r * 0.18, -0.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = rotten ? '#65743F' : '#5E8A5C';
    ctx.lineWidth = Math.max(1.2, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.lineTo(0, -r * 1.02);
    ctx.stroke();
  }

  ctx.restore();
}

/** 재료 아이콘 — 접시 위·주문표·재료 병에 함께 씁니다 (단색 도트 스타일) */
export function drawIngredient(ctx, id, x, y, size = 40) {
  const s = size / 40;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (id === 'tangerine') {
    drawTangerine(ctx, 0, 3, 16, { leaf: true });
  } else if (id === 'cream') {
    // 생크림 — 세 단으로 쌓은 휘핑크림
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = '#B89BC8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 13, 15, 6, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-1, 5, 11, 5.4, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(1, -3, 7.6, 5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.quadraticCurveTo(0, -14, 4, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 그늘
    ctx.fillStyle = 'rgba(214, 196, 228, 0.55)';
    ctx.beginPath();
    ctx.ellipse(6, 12, 8, 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(-3, 3, 2.6, 0, TAU);
    ctx.fill();
  } else if (id === 'matcha') {
    // 말차 — 가루가 수복한 작은 사발
    ctx.fillStyle = '#9DBB87';
    ctx.strokeStyle = '#4F6B42';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.quadraticCurveTo(-12, -12, 0, -14);
    ctx.quadraticCurveTo(12, -12, 15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#B7CC9E';
    ctx.beginPath();
    ctx.ellipse(-4, -10, 8, 5, -0.3, 0, TAU);
    ctx.fill();
    // 사발
    ctx.fillStyle = '#E8D7BE';
    ctx.strokeStyle = '#8A6A4C';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-17, 1);
    ctx.lineTo(17, 1);
    ctx.quadraticCurveTo(13, 16, 0, 16);
    ctx.quadraticCurveTo(-13, 16, -17, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C9B491';
    ctx.fillRect(-12, 6, 24, 3);
  } else if (id === 'strawberry') {
    ctx.fillStyle = '#E4576C';
    ctx.strokeStyle = '#9C2F44';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 17);
    ctx.bezierCurveTo(-17, 8, -17, -7, 0, -9);
    ctx.bezierCurveTo(17, -7, 17, 8, 0, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 226, 226, 0.85)';
    for (const [dx, dy] of [[-6, 1], [4, 4], [-2, 9], [7, -3], [-8, -4]]) {
      ctx.fillRect(dx, dy, 2, 3);
    }
    ctx.fillStyle = '#7FA97A';
    ctx.strokeStyle = '#5E8A5C';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i += 1) {
      const angle = -Math.PI / 2 + (i - 2) * 0.5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(angle) * 6, -9 + Math.sin(angle) * 3, 6, 2.8, angle, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  } else if (id === 'butter') {
    ctx.fillStyle = '#FFD98E';
    ctx.strokeStyle = '#C08A3E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-15, 13);
    ctx.lineTo(-12, -8);
    ctx.lineTo(6, -8);
    ctx.lineTo(16, 3);
    ctx.lineTo(12, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFEFC2';
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(6, -8);
    ctx.lineTo(16, 3);
    ctx.lineTo(-1, 3);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'choco') {
    ctx.fillStyle = '#7A4E3B';
    ctx.strokeStyle = '#4A2C20';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.rect(-14, -6, 28, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#96604A';
    ctx.fillRect(-11, -3, 22, 6);
    ctx.fillStyle = 'rgba(60, 34, 24, 0.55)';
    ctx.fillRect(-1.5, -6, 3, 22);
    ctx.fillRect(-14, 7, 28, 3);
  }
  ctx.restore();
}

/* ── 파티클 ─────────────────────────────────────────────── */

export class Particles {
  constructor(limit = 320) {
    this.items = [];
    this.limit = limit;
  }

  reset() {
    this.items.length = 0;
  }

  add(particle) {
    if (this.items.length >= this.limit) this.items.shift();
    this.items.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 0.99,
      life: 0.8,
      age: 0,
      size: 4,
      color: C.gold,
      kind: 'dot',
      rotation: 0,
      spin: 0,
      alpha: 1,
      ...particle,
    });
  }

  burst(x, y, options = {}) {
    const {
      count = 12,
      colors = [C.gold, C.peach, C.white],
      speed = 180,
      size = 4,
      kind = 'dot',
      gravity = 320,
      life = 0.75,
      spread = TAU,
      angle = -Math.PI / 2,
    } = options;
    for (let i = 0; i < count; i += 1) {
      const a = angle + rand(-spread / 2, spread / 2);
      const v = speed * rand(0.35, 1);
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity,
        size: size * rand(0.6, 1.3),
        color: pick(colors),
        kind,
        life: life * rand(0.7, 1.25),
        rotation: rand(0, TAU),
        spin: rand(-6, 6),
      });
    }
  }

  confetti(x, y, count = 18) {
    for (let i = 0; i < count; i += 1) {
      this.add({
        x: x + rand(-30, 30),
        y: y + rand(-16, 16),
        vx: rand(-190, 190),
        vy: rand(-380, -150),
        gravity: 720,
        size: rand(4, 8),
        color: pick([C.berry, C.butter, C.mint, C.lilac, C.peach]),
        kind: 'confetti',
        life: rand(0.9, 1.5),
        rotation: rand(0, TAU),
        spin: rand(-10, 10),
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
      p.vx *= 1 - (1 - p.drag) * dt * 60;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const t = p.age / p.life;
      const fade = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = clamp(fade) * p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.kind === 'star') {
        star(ctx, 0, 0, p.size, p.size * 0.44, 5);
        ctx.fill();
      } else if (p.kind === 'heart') {
        heart(ctx, 0, 0, p.size * 1.5);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.4, p.size * 0.3);
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 + t * 2.2), 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.24, p.size, p.size * 0.48);
      } else if (p.kind === 'steam') {
        ctx.globalAlpha *= 0.35 * (1 - t);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 + t * 1.4), 0, TAU);
        ctx.fill();
      } else if (p.kind === 'coin') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 248, 214, 0.7)';
        ctx.beginPath();
        ctx.arc(-p.size * 0.25, -p.size * 0.25, p.size * 0.35, 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

/* ── 떠오르는 글자 ───────────────────────────────────────── */

export class Floaters {
  constructor() {
    this.items = [];
  }

  reset() {
    this.items.length = 0;
  }

  add(text, x, y, options = {}) {
    this.items.push({
      text,
      x,
      y,
      vy: -48,
      life: 1.1,
      age: 0,
      size: 22,
      color: C.cocoa,
      weight: 800,
      stroke: 'rgba(255, 253, 247, 0.92)',
      ...options,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      item.age += dt;
      item.y += item.vy * dt;
      item.vy *= 1 - dt * 1.6;
      if (item.age >= item.life) this.items.splice(i, 1);
    }
  }

  draw(ctx) {
    for (const item of this.items) {
      const t = item.age / item.life;
      const pop = t < 0.18 ? easeOutBack(t / 0.18) : 1;
      ctx.save();
      ctx.globalAlpha = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      ctx.translate(item.x, item.y);
      ctx.scale(pop, pop);
      ctx.font = `${item.weight} ${item.size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, item.size * 0.16);
      ctx.strokeStyle = item.stroke;
      ctx.strokeText(item.text, 0, 0);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, 0, 0);
      ctx.restore();
    }
  }
}

/* ── 소리 ────────────────────────────────────────────────── */

const NOTE = (name) => {
  const table = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
  const match = /^([A-G]#?)(\d)$/.exec(name);
  if (!match) return 440;
  const semitone = table[match[1]] + (Number(match[2]) - 4) * 12;
  return 440 * Math.pow(2, semitone / 12);
};

const TRACKS = {
  shop: {
    bpm: 112,
    lead: ['C5', 'E5', 'G5', 'E5', 'A5', 'G5', 'E5', 'D5', 'C5', 'E5', 'G5', 'C6', 'A5', 'G5', 'E5', 'D5'],
    bass: ['C3', 'G3', 'A3', 'F3', 'C3', 'G3', 'F3', 'G3'],
    wave: 'triangle',
  },
  tangerine: {
    bpm: 132,
    lead: ['G4', 'B4', 'D5', 'B4', 'E5', 'D5', 'B4', 'A4', 'G4', 'B4', 'D5', 'G5', 'E5', 'D5', 'B4', 'A4'],
    bass: ['G2', 'D3', 'E3', 'C3', 'G2', 'D3', 'C3', 'D3'],
    wave: 'square',
  },
};

export class SoundBoard {
  constructor(storageKey = 'quoguri-game-sound-v1') {
    this.storageKey = storageKey;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.track = null;
    this.timer = 0;
    this.step = 0;
    this.nextTime = 0;
    this.rate = 1;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(storageKey) === 'off';
    } catch {
      this.muted = false;
    }
  }

  ensure() {
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  setMuted(muted) {
    this.muted = muted;
    try {
      localStorage.setItem(this.storageKey, muted ? 'off' : 'on');
    } catch {
      /* 저장할 수 없어도 재생은 계속합니다 */
    }
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.55, this.ctx.currentTime + 0.08);
    }
  }

  tone(freq, duration, options = {}) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const {
      type = 'sine',
      gain = 0.14,
      attack = 0.006,
      delay = 0,
      slideTo = null,
      destination = null,
    } = options;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(destination || this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  noise(duration = 0.18, options = {}) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const { gain = 0.09, frequency = 1200, q = 0.8, delay = 0 } = options;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.value = gain;
    source.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    source.start(ctx.currentTime + delay);
  }

  /* 게임에서 쓰는 효과음 — 두 게임이 같은 이름으로 부릅니다 */
  click() {
    this.tone(660, 0.08, { type: 'triangle', gain: 0.09 });
  }

  pop() {
    this.tone(520, 0.09, { type: 'sine', gain: 0.1, slideTo: 880 });
  }

  plop() {
    this.tone(300, 0.14, { type: 'sine', gain: 0.12, slideTo: 160 });
  }

  perfect() {
    ['C5', 'E5', 'G5', 'C6'].forEach((note, index) =>
      this.tone(NOTE(note), 0.24, { type: 'triangle', gain: 0.1, delay: index * 0.055 })
    );
  }

  good() {
    this.tone(NOTE('E5'), 0.16, { type: 'triangle', gain: 0.09 });
    this.tone(NOTE('G5'), 0.2, { type: 'triangle', gain: 0.08, delay: 0.07 });
  }

  miss() {
    this.tone(220, 0.2, { type: 'sawtooth', gain: 0.06, slideTo: 140 });
    this.noise(0.14, { gain: 0.05, frequency: 520 });
  }

  splat() {
    this.noise(0.2, { gain: 0.11, frequency: 340, q: 0.6 });
    this.tone(150, 0.22, { type: 'sine', gain: 0.1, slideTo: 90 });
  }

  coin() {
    this.tone(NOTE('B5'), 0.09, { type: 'square', gain: 0.05 });
    this.tone(NOTE('E6'), 0.16, { type: 'square', gain: 0.045, delay: 0.07 });
  }

  catchIt(step = 0) {
    const notes = ['C5', 'E5', 'G5', 'A5', 'C6', 'D6'];
    this.tone(NOTE(notes[Math.min(step, notes.length - 1)]), 0.1, { type: 'triangle', gain: 0.08 });
  }

  hurt() {
    this.tone(180, 0.32, { type: 'sawtooth', gain: 0.1, slideTo: 70 });
    this.noise(0.25, { gain: 0.1, frequency: 260 });
  }

  fever() {
    ['G4', 'B4', 'D5', 'G5', 'B5', 'D6'].forEach((note, index) =>
      this.tone(NOTE(note), 0.3, { type: 'triangle', gain: 0.09, delay: index * 0.06 })
    );
  }

  power() {
    this.tone(320, 0.18, { type: 'square', gain: 0.06, slideTo: 900 });
  }

  jump() {
    this.tone(280, 0.16, { type: 'triangle', gain: 0.08, slideTo: 620 });
  }

  dash() {
    this.noise(0.16, { gain: 0.08, frequency: 1600 });
  }

  bossHurt() {
    this.tone(140, 0.3, { type: 'sawtooth', gain: 0.09, slideTo: 60 });
    this.noise(0.28, { gain: 0.1, frequency: 420 });
  }

  startMusic(name = 'shop') {
    const ctx = this.ensure();
    if (!ctx || this.track === name) return;
    this.stopMusic();
    this.track = name;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 45);
  }

  schedule() {
    if (!this.ctx || !this.track || this.muted) return;
    const track = TRACKS[this.track];
    const stepDuration = 60 / (track.bpm * this.rate) / 2;
    while (this.nextTime < this.ctx.currentTime + 0.16) {
      const step = this.step % track.lead.length;
      const note = track.lead[step];
      if (note) {
        this.tone(NOTE(note), stepDuration * 1.7, {
          type: track.wave,
          gain: this.track === 'shop' ? 0.028 : 0.02,
          attack: 0.01,
          delay: Math.max(0, this.nextTime - this.ctx.currentTime),
          destination: this.musicGain,
        });
      }
      if (step % 2 === 0) {
        const bass = track.bass[(this.step / 2) % track.bass.length | 0];
        this.tone(NOTE(bass), stepDuration * 1.9, {
          type: 'triangle',
          gain: 0.05,
          attack: 0.01,
          delay: Math.max(0, this.nextTime - this.ctx.currentTime),
          destination: this.musicGain,
        });
      }
      if (this.track === 'tangerine' && step % 2 === 1) {
        this.noise(0.03, { gain: 0.012, frequency: 8000, q: 1.4 });
      }
      this.nextTime += stepDuration;
      this.step += 1;
    }
  }

  setRate(rate) {
    this.rate = rate;
  }

  stopMusic() {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
    this.track = null;
  }

  stopAll() {
    this.stopMusic();
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
}

/* ── 잡동사니 ────────────────────────────────────────────── */

export function readNumber(key, fallback = 0) {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function writeNumber(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* 기록을 저장하지 못해도 게임은 계속됩니다 */
  }
}

/** 하트 세 개를 그립니다 (HUD가 아니라 캔버스 오버레이용) */
export function drawHearts(ctx, x, y, hearts, max = 3, size = 22) {
  for (let i = 0; i < max; i += 1) {
    ctx.save();
    ctx.translate(x + i * (size + 6), y);
    if (i < hearts) {
      ctx.fillStyle = C.berry;
      heart(ctx, 0, 0, size);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-size * 0.18, -size * 0.12, size * 0.16, size * 0.1, -0.5, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(120, 92, 74, 0.28)';
      ctx.lineWidth = 2;
      heart(ctx, 0, 0, size);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** 종이 질감 — 아주 옅은 점을 흩뿌립니다 */
export function paperSpeckle(ctx, W, H, count = 90, alpha = 0.05) {
  ctx.save();
  ctx.fillStyle = `rgba(120, 88, 66, ${alpha})`;
  for (let i = 0; i < count; i += 1) {
    const x = (i * 97.13) % W;
    const y = (i * 53.77) % H;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.restore();
}

/** 위쪽이 둥근 사각형 — 간판·카드에 씁니다 */
export function topRoundRect(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}
