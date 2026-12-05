/**
 * 쿼구리 게임 아트 도구
 * ==========================================================
 * 두 미니 게임이 같은 방식으로 픽셀 아트를 불러오고 그리도록 모아 둔 도구함입니다.
 *
 *  · public/game-assets/ 의 배경·캐릭터 스프라이트를 미리 불러옵니다
 *  · 배경은 화면에 꽉 차게(cover) 그리고, 캐릭터는 도트가 뭉개지지 않게 확대합니다
 *  · 16비트 느낌의 픽셀 판(모서리 깎은 사각형)·픽셀 글자·작은 이펙트를 그립니다
 *
 * 이미지가 아직 없거나 실패해도 게임은 계속 돌아갑니다(그림만 빠집니다).
 */

const RAW_BASE = import.meta.env?.BASE_URL ?? '/';
const BASE = RAW_BASE.endsWith('/') ? RAW_BASE : `${RAW_BASE}/`;

/** public/ 기준 경로에 배포 base를 붙입니다. */
export function assetUrl(path) {
  return `${BASE}${String(path).replace(/^\/+/, '')}`;
}

export const ART = {
  shopBg: 'game-assets/shop-bg.jpg',
  snackBg: 'game-assets/snack-v2/shop-counter.jpg',
  orchardBg: 'game-assets/orchard-bg.jpg',
  chef: 'game-assets/sprite-chef.png',
  quokka: 'game-assets/sprite-quokka.png',
  cat: 'game-assets/sprite-cat.png',
  bunny: 'game-assets/sprite-bunny.png',
  bear: 'game-assets/sprite-bear.png',
  pan: 'game-assets/snack-v2/pan-empty.png',
  plate: 'game-assets/snack-v2/plate-clean.png',
  charChef: 'game-assets/snack-v2/char-chef.png',
  charQuokka: 'game-assets/snack-v2/char-quokka.png',
  charBunny: 'game-assets/snack-v2/char-bunny.png',
  charCat: 'game-assets/snack-v2/char-cat.png',
  charBear: 'game-assets/snack-v2/char-bear.png',
};

/**
 * 소품·아이템 픽셀 스프라이트 — game-asset-src/items/*.png 의 마젠타 배경을 지운 결과.
 * scripts/build-game-items.py 가 public/game-assets/items/ 로 만들어 둡니다.
 */
export const ITEMS = {
  tangerine: 'game-assets/items/ingredient-tangerine.png',
  cream: 'game-assets/items/ingredient-cream.png',
  matcha: 'game-assets/items/ingredient-matcha.png',
  strawberry: 'game-assets/items/ingredient-strawberry.png',
  butter: 'game-assets/items/ingredient-butter.png',
  choco: 'game-assets/items/ingredient-choco.png',
  'item-tangerine': 'game-assets/items/item-tangerine.png',
  golden: 'game-assets/items/item-golden.png',
  rotten: 'game-assets/items/item-rotten.png',
  bomb: 'game-assets/items/item-bomb.png',
  magnet: 'game-assets/items/item-magnet.png',
  speed: 'game-assets/items/item-speed.png',
  star: 'game-assets/items/item-star.png',
  heart: 'game-assets/items/item-heart.png',
  plate: 'game-assets/items/prop-plate.png',
  cake: 'game-assets/items/prop-cake.png',
  basket: 'game-assets/items/prop-basket.png',
  boss: 'game-assets/items/boss-rotten-king.png',
  note: 'game-assets/items/prop-note.png',
  pencil: 'game-assets/items/prop-pencil.png',
  peel: 'game-assets/items/prop-peel.png',
};

/** 글자 없는 도트 폰트 — game.css에서 불러옵니다. */
export const FONT_DOT = '"Galmuri11", "Paperlogy", system-ui, sans-serif';

function loadOne(url) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = assetUrl(url);
  });
}

/**
 * 필요한 그림을 한꺼번에 불러옵니다.
 *   const art = await loadArt(['shopBg', 'chef', 'cat']);
 */
export async function loadArt(keys) {
  const names = keys ?? Object.keys(ART);
  const images = await Promise.all(names.map((name) => loadOne(ART[name])));
  const out = {};
  names.forEach((name, index) => {
    out[name] = images[index];
  });
  return out;
}

/**
 * 배경을 화면에 꽉 차게 그립니다(비율 유지, 넘치는 부분은 잘라 냄).
 * focusY = 0이면 위쪽, 1이면 아래쪽을 남깁니다.
 */
export function drawCover(ctx, image, W, H, { focusX = 0.5, focusY = 0.5 } = {}) {
  if (!image) return;
  const scale = Math.max(W / image.width, H / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  const x = (W - w) * focusX;
  const y = (H - h) * focusY;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(image, x, y, w, h);
  ctx.restore();
}

/**
 * 캐릭터 스프라이트를 발끝 좌표에 맞춰 그립니다.
 * height = 화면에 그릴 키(px). 도트가 뭉개지지 않도록 보간을 끕니다.
 */
export function drawSprite(ctx, image, x, feetY, height, options = {}) {
  if (!image) return;
  const {
    flip = false,
    alpha = 1,
    squashX = 1,
    squashY = 1,
    rotate = 0,
  } = options;
  const scale = height / image.height;
  const w = image.width * scale;
  const h = image.height * scale;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(feetY));
  if (rotate) ctx.rotate(rotate);
  ctx.scale((flip ? -1 : 1) * squashX, squashY);
  ctx.drawImage(image, -w / 2, -h, w, h);
  ctx.restore();
}

/* ── 소품·아이템 스프라이트 ─────────────────────────────── */

const itemImages = {};

/**
 * 아이템 스프라이트를 한꺼번에 불러옵니다. 불러온 그림은 두 게임이 함께 씁니다.
 *   const items = await loadItems(['tangerine', 'plate']);
 * 실패한 그림은 비어 있고, 게임 쪽에서 도형으로 대신 그립니다.
 */
export async function loadItems(keys) {
  const names = keys ?? Object.keys(ITEMS);
  const loaded = await Promise.all(names.map((name) => loadOne(ITEMS[name])));
  names.forEach((name, index) => {
    if (loaded[index]) itemImages[name] = loaded[index];
  });
  return itemImages;
}

/** 이미 불러온 아이템 그림(없으면 null) */
export function itemImage(key) {
  return itemImages[key] ?? null;
}

/**
 * 아이템 스프라이트를 그립니다. height = 화면에 그릴 높이(px), 도트는 보간하지 않습니다.
 * anchor: 'center'(기본) | 'bottom' | 'top' — 세로 기준점만 바꿉니다(가로는 늘 가운데).
 * 그렸으면 true, 그림이 없으면 false 를 돌려줍니다.
 */
export function drawItem(ctx, image, x, y, height, options = {}) {
  if (!image || !(height > 0)) return false;
  const { anchor = 'center', rotate = 0, flip = false, alpha = 1 } = options;
  const width = image.width * (height / image.height);
  const top = anchor === 'bottom' ? -height : anchor === 'top' ? 0 : -height / 2;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x, y);
  if (rotate) ctx.rotate(rotate);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -width / 2, top, width, height);
  ctx.restore();
  return true;
}

/** 키로 바로 그리기 — 그림이 아직 없으면 false */
export function drawItemKey(ctx, key, x, y, height, options) {
  return drawItem(ctx, itemImages[key], x, y, height, options);
}

/** 캐릭터 아래에 깔리는 픽셀 그림자 */
export function drawGroundShadow(ctx, x, y, rx, ry = 6, alpha = 0.18) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#5B4236';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 모서리를 깎은 픽셀 사각형 경로 (r = 깎는 크기) */
export function pixelRect(ctx, x, y, w, h, r = 8) {
  const c = Math.min(r, w / 2, h / 2);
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
 * 16비트 느낌의 판 — 두꺼운 테두리, 안쪽 밝은 선, 아래쪽 그림자.
 * fill을 비우면 테두리만 그립니다.
 */
export function pixelPanel(ctx, x, y, w, h, options = {}) {
  const {
    fill = '#FFF9EC',
    line = '#6B4F45',
    inner = 'rgba(255, 255, 255, 0.55)',
    shadow = 'rgba(58, 38, 26, 0.28)',
    radius = 8,
    border = 3,
    drop = 4,
  } = options;
  ctx.save();
  if (drop) {
    ctx.fillStyle = shadow;
    pixelRect(ctx, x + drop, y + drop, w, h, radius);
    ctx.fill();
  }
  pixelRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = border;
  ctx.strokeStyle = line;
  ctx.stroke();
  if (inner) {
    ctx.save();
    pixelRect(ctx, x + border + 1, y + border + 1, w - border * 2 - 2, h - border * 2 - 2, Math.max(2, radius - 3));
    ctx.clip();
    ctx.fillStyle = inner;
    ctx.fillRect(x + border, y + border, w - border * 2, 3);
    ctx.restore();
  }
  ctx.restore();
}

/** 픽셀 글자 — 외곽선을 두르고 채웁니다. */
export function pixelText(ctx, text, x, y, options = {}) {
  const { size = 16, color = '#4A3529', outline = null, outlineWidth = 3, align = 'left', weight = 700, alpha = 1 } = options;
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

/** 작은 픽셀 별 — 반짝임·콤보 표시에 씁니다. */
export function pixelStar(ctx, x, y, size, color = '#FFD25E') {
  const u = size / 2;
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x - u * 0.34, y - u, u * 0.68, u * 2);
  ctx.fillRect(x - u, y - u * 0.34, u * 2, u * 0.68);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(x - u * 0.17, y - u * 0.5, u * 0.34, u * 0.34);
  ctx.restore();
}

/** 동그란 픽셀 구슬 — 귤·재료 아이콘 공통 바탕 */
export function pixelBall(ctx, x, y, r, { light = '#FFC078', dark = '#E2762A', line = '#8C4A22' } = {}) {
  ctx.save();
  ctx.fillStyle = line;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(x - r * 0.18, y - r * 0.2, r * 0.76, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.arc(x - r * 0.34, y - r * 0.36, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
