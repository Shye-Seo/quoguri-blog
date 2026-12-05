/**
 * 쿼구리의 마법 시약 연구소 v3 — /play/potion/
 * ==========================================================
 * upgrade-v1/potion-upgrade.png (승혜 님이 컨펌한 최종 아트 시안)을 배경 그대로 쓰고,
 * 그 위에 값이 바뀌는 것(변신 쿼카 · 시약 병 · 노트 글씨 · 점수 · 하트 · 게이지 · 휘젓기 링)만 얹습니다.
 *
 *  · 배경 = public/game-assets/potion-hq/lab-bg.jpg (시안에서 동적 요소만 지운 1672×941)
 *  · 무대 아치·벨벳 커튼·돌 화로·풍로 게이지 판·나무 선반은 시안 그림 그대로
 *  · 결과 리본은 솥을 가리지 않도록 무대 위쪽 벨벳 위에만 띄웁니다
 *
 * 한 판의 흐름
 *   ① 노트의 성질을 읽고 선반에서 시약 3개를 순서대로 넣는다
 *   ② 풍로 불을 40~70 사이로 3초 유지한다 (80을 넘으면 거품이 넘쳐 스택)
 *   ③ 솥 위 납작한 별 링을 3바퀴 젓는다
 *   ④ 판정 — 대성공 / 성공 / 덜 익은 변신 / 실패(또는 제빵사 보너스)
 *
 *  · 도감·최고 점수는 예전 키 그대로 이 브라우저에만 저장합니다
 */
import {
  TAU,
  clamp,
  rand,
  randInt,
  pick,
  chance,
  easeOutBack,
  createView,
  toLogical,
  star,
  sparkle,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from '../game-kit.js';
import { assetUrl, pixelPanel, pixelRect, pixelText, FONT_DOT } from '../game-art.js';
import {
  POTIONS,
  ING,
  potionImage,
  FORMS,
  BOOK,
  BOOK_BY_ID,
  mapBookId,
  tierFor,
  hintRow,
  mismatchLine,
  HINT_TIERS,
} from './potion-forms.js';

const W = 960;
const H = 540;
const BEST_KEY = 'quoguri-potion-best-v1';
const BOOK_KEY = 'quoguri-potion-book-v1';
const RECIPE_KEY = 'quoguri-potion-recipes-v1';
const SOUND_KEY = 'quoguri-potion-sound-v1';

const MAX_HEARTS = 5;
const HOLD_GOAL = 3;       // 불 세기 유지 목표(초)
const HOLD_LOW = 40;
const HOLD_HIGH = 70;
const OVERFLOW = 80;
const STIR_TURNS = 3;

/* ── 시안 좌표 → 화면 좌표 ─────────────────────────────────
 * 시안 원본은 1672×941. 화면은 960×540(16:9)이라 배율만 곱하면 1:1로 겹칩니다.
 */
const SX = W / 1672;
const SY = H / 941;
const dx = (value) => value * SX;
const dy = (value) => value * SY;

const L = {
  scoreLabelX: dx(58),
  scoreValueX: dx(236),
  scoreRow1: dy(78),
  scoreRow2: dy(118),
  heartSlots: [dx(1306), dx(1374), dx(1443), dx(1510), dx(1577)],
  heartTop: dy(40),
  note: { x: dx(153), y: dy(150), w: dx(386), h: dy(417) },
  noteInner: { x: dx(177), y: dy(176), w: dx(355), h: dy(364) },
  pot: { cx: dx(815), cy: dy(302), rx: dx(132), ry: dy(34), fireY: dy(552) },
  gauge: { x: dx(585), y: dy(612), w: dx(420), h: dy(98), barX: dx(671), barY: dy(649), barW: dx(263), barH: dy(26) },
  gaugePips: { x: dx(679), y: dy(680), w: dx(247), h: dy(9) },
  ring: { cx: dx(815), cy: dy(186), rx: dx(172), ry: dy(82) },
  stage: {
    x: dx(1040), y: dy(88), w: dx(560), h: dy(620),
    cx: dx(1312), feetY: dy(624), spriteH: dy(356),
    ribbon: { x: dx(1152), y: dy(176), w: dx(320), h: dy(70) },
  },
  shelf: {
    // 선반 나무 앞면(디자인 x 105~1440) 안에서 좌우 여백이 같아지는 구간
    baseline: dy(892), jarH: dy(174), x0: dx(188), x1: dx(1360),
    gapRatio: 0.12, // 이웃 병과 반드시 비워 두는 시각 간격 비율
    badgeY: dy(906), badgeW: dx(40), badgeH: dy(26),
  },
};

const POT = {
  cx: L.pot.cx,
  cy: L.pot.cy,
  rx: L.pot.rx,
  ry: L.pot.ry,
};

/* ── 그림 ─────────────────────────────────────────────────── */

const art = {
  bg: null,
  heart: null,
  heartEmpty: null,
  sparkles: {},
  potions: {},
  potionBox: {},   // 병 PNG 의 실제 불투명 바운딩 박스(투명 크롭 여백 제외)
  quokkas: {},
  silhouettes: {},
};

function loadImage(path) {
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

/** 그림자를 만들기 위한 단색 실루엣(한 번만 만들어 둡니다) */
function makeSilhouette(image, color = '#3B2A1E') {
  if (!image || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * PNG 의 투명 여백을 뺀 실제 그림 영역을 잽니다.
 * 병마다 크롭 여백이 달라도 이 상자 중심을 슬롯 중심에 맞추면
 * 눈으로 보는 병 중심이 정확히 등간격이 됩니다.
 */
function measureContentBox(image) {
  if (!image || typeof document === 'undefined' || !image.width || !image.height) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const local = canvas.getContext('2d', { willReadFrequently: true });
    if (!local) return null;
    local.drawImage(image, 0, 0);
    const { data } = local.getImageData(0, 0, canvas.width, canvas.height);
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (data[(y * canvas.width + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  } catch {
    return null;
  }
}

const HQ = 'game-assets/potion-hq';

async function loadAll() {
  const [bg, heart, heartEmpty, sparkleGold, sparklePink, ...rest] = await Promise.all([
    loadImage(`${HQ}/lab-bg.jpg`),
    loadImage(`${HQ}/heart.png`),
    loadImage(`${HQ}/heart-empty.png`),
    loadImage(`${HQ}/sparkle-gold.png`),
    loadImage(`${HQ}/sparkle-pink.png`),
    ...POTIONS.map((item) => loadImage(potionImage(item.id))),
    ...BOOK.map((entry) => loadImage(entry.sprite)),
  ]);
  art.bg = bg;
  art.heart = heart;
  art.heartEmpty = heartEmpty;
  art.sparkles.gold = sparkleGold;
  art.sparkles.pink = sparklePink;
  POTIONS.forEach((item, index) => {
    art.potions[item.id] = rest[index] ?? null;
    art.potionBox[item.id] = measureContentBox(rest[index] ?? null);
    art.silhouettes[item.id] = makeSilhouette(rest[index] ?? null);
  });
  BOOK.forEach((entry, index) => {
    art.quokkas[entry.id] = rest[POTIONS.length + index] ?? null;
  });
}

/* ── 작은 그리기 도구 ────────────────────────────────────── */

/** 픽셀 글꼴로 실제 폭을 재어 줄을 나눕니다 (띄어쓰기 우선) */
const wrapToWidth = (text, maxWidth, size, weight = 700) => {
  if (!text) return [];
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_DOT}`;
  const measure = (value) => ctx.measureText(value).width;
  const lines = [];
  let line = '';
  for (const token of String(text).split(' ')) {
    const next = line ? `${line} ${token}` : token;
    if (measure(next) <= maxWidth) {
      line = next;
      continue;
    }
    if (line) {
      lines.push(line);
      line = '';
    }
    if (measure(token) <= maxWidth) {
      line = token;
      continue;
    }
    let chunk = '';
    for (const char of token) {
      if (measure(chunk + char) <= maxWidth) chunk += char;
      else {
        lines.push(chunk);
        chunk = char;
      }
    }
    line = chunk;
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
};

const hexToRgb = (hex) => {
  const value = String(hex).replace('#', '');
  return `${parseInt(value.slice(0, 2), 16)}, ${parseInt(value.slice(2, 4), 16)}, ${parseInt(value.slice(4, 6), 16)}`;
};

const mixColor = (list) => {
  if (!list.length) return '#9A6FD8';
  let r = 0;
  let g = 0;
  let b = 0;
  list.forEach((hex) => {
    const value = String(hex).replace('#', '');
    r += parseInt(value.slice(0, 2), 16);
    g += parseInt(value.slice(2, 4), 16);
    b += parseInt(value.slice(4, 6), 16);
  });
  const n = list.length;
  const toHex = (v) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

/** 색을 밝게(amount>0) 또는 어둡게(amount<0) */
const shade = (hex, amount) => {
  const value = String(hex).replace('#', '');
  const mix = (index) => {
    const channel = parseInt(value.slice(index * 2, index * 2 + 2), 16);
    const target = amount > 0 ? 255 : 0;
    return Math.round(channel + (target - channel) * Math.abs(amount)).toString(16).padStart(2, '0');
  };
  return `#${mix(0)}${mix(1)}${mix(2)}`;
};

/** 시안의 크림 도트 카드 결 — 리본·뱃지 같은 작은 UI에만 씁니다 */
const dotCard = (x, y, w, h, options = {}) => {
  const {
    fill = '#F5DCB6',
    line = '#6B4A33',
    inner = 'rgba(255, 251, 236, 0.55)',
    radius = 6,
    border = 3,
    drop = 3,
  } = options;
  pixelPanel(ctx, x, y, w, h, { fill, line, inner, radius, border, drop, shadow: 'rgba(28, 16, 20, 0.4)' });
};

/* ── 게임 ────────────────────────────────────────────────── */

let ctx;
let view;

function initPotion(canvas) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  view = createView(canvas, W, H);
  ctx = view.ctx;
  const sound = new SoundBoard(SOUND_KEY);
  const particles = new Particles(360);
  const floaters = new Floaters();

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const ui = {
    overlay: $('[data-game-overlay]'),
    panels: {
      start: $('[data-game-panel="start"]'),
      over: $('[data-game-panel="over"]'),
      pause: $('[data-game-panel="pause"]'),
    },
    start: $('[data-game-start]'),
    restart: $$('[data-game-restart]'),
    resume: $('[data-game-resume]'),
    sound: $('[data-game-sound]'),
    pause: $('[data-game-pause]'),
    live: $('[data-game-live]'),
    finalScore: $('[data-final-score]'),
    finalBest: $('[data-final-best]'),
    finalBook: $('[data-final-book]'),
    finalNew: $('[data-final-new]'),
    finalRank: $('[data-final-rank]'),
    startBest: $('[data-start-best]'),
    startBook: $('[data-start-book]'),
    bookCards: $$('[data-book-card]'),
    bookRecipe: $$('[data-book-recipe]'),
    bookCount: $$('[data-book-count]'),
    bookTotal: $$('[data-book-total]'),
  };

  const state = {
    phase: 'title',
    step: 'pick',
    round: 0,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    combo: 0,
    maxCombo: 0,
    hearts: MAX_HEARTS,
    made: 0,
    book: readBook(),
    recipes: readRecipes(),
    newIds: [],
    order: null,
    tray: [],
    jars: [],
    hintRect: null,
    hintUsed: false,
    revealed: false,
    heat: 12,
    heatTarget: 12,
    dragging: false,
    hold: 0,
    overflow: 0,
    overflowT: 0,
    gust: 0,
    stir: { active: false, prev: null, total: 0, accuracy: 100, lastDir: 0, cool: 0, auto: false },
    result: null,
    resultT: 0,
    formId: null,
    formT: 0,
    bubbles: [],
    steamT: 0,
    shake: 0,
    flash: 0,
    flashTone: '255, 236, 210',
    banner: null,
    hover: -1,
    t: 0,
  };

  /* ── 저장 ─────────────────────────────────────────────── */

  function readBook() {
    try {
      const raw = localStorage.getItem(BOOK_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];
      const out = [];
      list.forEach((id) => {
        const mapped = mapBookId(id);
        if (mapped && !out.includes(mapped)) out.push(mapped);
      });
      return out;
    } catch {
      return [];
    }
  }

  function readRecipes() {
    try {
      const raw = localStorage.getItem(RECIPE_KEY);
      const map = raw ? JSON.parse(raw) : {};
      if (!map || typeof map !== 'object') return {};
      const out = {};
      Object.entries(map).forEach(([id, recipe]) => {
        const mapped = mapBookId(id);
        if (mapped && Array.isArray(recipe) && recipe.length === 3) out[mapped] = recipe.filter((item) => ING[item]);
      });
      return out;
    } catch {
      return {};
    }
  }

  function saveBook() {
    try {
      localStorage.setItem(BOOK_KEY, JSON.stringify(state.book));
      localStorage.setItem(RECIPE_KEY, JSON.stringify(state.recipes));
    } catch {
      /* 저장할 수 없어도 게임은 계속됩니다 */
    }
  }

  /* ── HUD·도감 ─────────────────────────────────────────── */

  const syncBook = () => {
    ui.bookCount.forEach((node) => {
      node.textContent = String(state.book.length);
    });
    ui.bookTotal.forEach((node) => {
      node.textContent = String(BOOK.length);
    });
    ui.bookCards.forEach((node) => {
      const id = node.dataset.bookCard;
      const known = state.book.includes(id);
      node.classList.toggle('is-found', known);
      const recipe = state.recipes[id];
      node.querySelectorAll('[data-book-recipe]').forEach((line) => {
        line.textContent = known && recipe ? recipe.map((item) => ING[item]?.short ?? item).join(' → ') : '';
      });
      node.setAttribute('aria-label', known ? '발견한 변신' : '아직 못 본 변신');
    });
  };

  const syncSound = () => {
    if (!ui.sound) return;
    const on = !sound.muted;
    ui.sound.dataset.on = String(on);
    ui.sound.setAttribute('aria-pressed', String(on));
    ui.sound.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
  };

  const announce = (text) => {
    if (ui.live) ui.live.textContent = text;
  };

  const showPanel = (name) => {
    if (!ui.overlay) return;
    ui.overlay.hidden = !name;
    Object.entries(ui.panels).forEach(([key, node]) => {
      if (node) node.hidden = key !== name;
    });
  };

  /* ── 한 판 ────────────────────────────────────────────── */

  const buildShelf = (form, count) => {
    const correct = form.recipe;
    const others = POTIONS.filter((item) => !correct.includes(item.id)).map((item) => item.id);
    const near = others.filter((id) => correct.some((want) => ING[want].dir === ING[id].dir));
    const far = others.filter((id) => !correct.some((want) => ING[want].dir === ING[id].dir));
    const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
    const extras = [...shuffle(near), ...shuffle(far)].slice(0, Math.max(0, count - 3));
    const list = shuffle([...correct, ...extras]);
    // 선반 유효 폭을 병 수로 똑같이 나눠 씁니다 — 중심 간격(step)이 모든 병에서 동일
    const step = (L.shelf.x1 - L.shelf.x0) / list.length;
    return list.map((id, index) => ({
      id,
      step,
      slotW: step,
      cx: L.shelf.x0 + step * (index + 0.5), // 병 그림의 불투명 영역 중심이 놓이는 곳
      x: L.shelf.x0 + step * index,
      w: step,
      used: false,
    }));
  };

  const startOrder = () => {
    state.round += 1;
    const tier = tierFor(state.round);
    const options = FORMS.filter((form) => form.id !== state.order?.form.id);
    const form = pick(options.length ? options : FORMS);
    state.order = { form, tier };
    state.tray = [];
    state.jars = buildShelf(form, randInt(8, 10));
    state.hintUsed = false;
    state.revealed = false;
    state.heat = 12;
    state.heatTarget = 12;
    state.hold = 0;
    state.overflow = 0;
    state.overflowT = 0;
    state.dragging = false;
    state.stir = { active: false, prev: null, total: 0, accuracy: 100, lastDir: 0, cool: 0, auto: false };
    state.result = null;
    state.resultT = 0;
    state.banner = null;
    state.step = 'pick';
    state.bubbles = [];
    announce(`새 의뢰 — ${form.order}. 노트의 성질을 보고 시약 세 개를 순서대로 넣어요.`);
  };

  const resetRun = () => {
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hearts = MAX_HEARTS;
    state.made = 0;
    state.round = 0;
    state.newIds = [];
    state.formId = null;
    state.formT = 0;
    state.banner = null;
    state.shake = 0;
    state.flash = 0;
    state.order = null;
    particles.reset();
    floaters.reset();
  };

  const startRun = () => {
    sound.unlock();
    sound.click();
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    startOrder();
    sound.startMusic('shop');
    syncBook();
  };

  const endRun = () => {
    state.phase = 'over';
    sound.stopMusic();
    state.best = Math.max(state.best, state.score);
    writeNumber(BEST_KEY, state.best);
    saveBook();
    if (ui.finalScore) ui.finalScore.textContent = state.score.toLocaleString('ko-KR');
    if (ui.finalBest) ui.finalBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.finalBook) ui.finalBook.textContent = `${state.book.length}/${BOOK.length}`;
    if (ui.finalNew) ui.finalNew.textContent = state.newIds.length ? `${state.newIds.length}종` : '없음';
    if (ui.finalRank) ui.finalRank.textContent = rankOf(state.score);
    if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.startBook) ui.startBook.textContent = `${state.book.length}/${BOOK.length}`;
    showPanel('over');
    announce(`끝! ${state.score}점, 도감 ${state.book.length}종을 모았어요.`);
  };

  const rankOf = (score) => {
    if (score >= 3000) return 'S';
    if (score >= 1800) return 'A';
    if (score >= 900) return 'B';
    return 'C';
  };

  const togglePause = (force) => {
    if (state.phase === 'playing' && (force || !force)) {
      state.phase = 'paused';
      showPanel('pause');
      sound.stopMusic();
    } else if (state.phase === 'paused') {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('shop');
    }
  };

  const toggleSound = () => {
    sound.setMuted(!sound.muted);
    syncSound();
  };

  /* ── ① 시약 넣기 ──────────────────────────────────────── */

  const addIngredient = (id, fromPointer = false) => {
    if (state.phase !== 'playing' || state.step !== 'pick') return;
    if (state.tray.length >= 3) return;
    const jar = state.jars.find((item) => item.id === id);
    if (!jar || jar.used) return;
    if (!fromPointer) sound.unlock();
    state.tray.push(id);
    jar.used = true;
    sound.pop();
    const ingredient = ING[id];
    floaters.add(`${ingredient.short} 투입`, POT.cx, POT.cy - 34, { color: ingredient.color, size: 17, life: 0.9 });
    particles.burst(POT.cx + rand(-24, 24), POT.cy - 6, {
      count: 12,
      colors: [ingredient.color, '#FFF3D6', '#C9A6EC'],
      speed: 150,
      size: 3.2,
      gravity: 220,
      life: 0.6,
    });
    if (state.tray.length === 3) {
      state.step = 'fire';
      state.heat = 14;
      state.heatTarget = 14;
      state.hold = 0;
      state.overflow = 0;
      state.overflowT = 0;
      sound.plop();
      announce('재료가 다 들어갔어요. 풍로를 좌우로 끌어 불을 40~70에 맞춰 3초 유지해요.');
    }
  };

  const undoLast = () => {
    if (state.phase !== 'playing' || state.step !== 'pick' || !state.tray.length) return;
    const id = state.tray.pop();
    const jar = state.jars.find((item) => item.id === id);
    if (jar) jar.used = false;
    sound.plop();
    floaters.add('뺐어요', POT.cx, POT.cy - 30, { color: '#B9A88E', size: 16, life: 0.7 });
    announce(`${ING[id].short}을(를) 뺐어요.`);
  };

  const useHint = () => {
    if (state.phase !== 'playing' || state.step !== 'pick' || state.revealed) return;
    state.revealed = true;
    state.hintUsed = true;
    sound.click();
    announce('쪽지를 펼쳤어요. 숨은 성질 한 줄이 열렸고, 이번 의뢰 점수는 60%만 들어요.');
  };

  /* ── ② 불 세기 ────────────────────────────────────────── */

  const gaugeBar = () => ({ x: L.gauge.barX, y: L.gauge.barY, w: L.gauge.barW, h: L.gauge.barH });

  const heatFromX = (x) => {
    const bar = gaugeBar();
    return clamp(((x - bar.x) / bar.w) * 100, 0, 100);
  };

  const failFire = () => {
    sound.hurt();
    state.shake = 0.7;
    state.step = 'result';
    resolveRound(false, 0);
  };

  const startStir = () => {
    state.step = 'stir';
    state.stir = { active: false, prev: null, total: 0, accuracy: 100, lastDir: 0, cool: 0, auto: false };
    state.hold = HOLD_GOAL;
    sound.perfect();
    floaters.add('불 유지 성공!', POT.cx, POT.cy - 56, { color: '#7FC8A9', size: 20, life: 1.2 });
    announce('불이 잘 잡혔어요. 솥 위 별을 세 바퀴 둥글게 저어요.');
  };

  /* ── ③ 휘젓기 ─────────────────────────────────────────── */

  /** 링은 정원이 아니라 솥 아가리를 감싸는 납작한 타원입니다 */
  const ringAngle = (x, y) => {
    const nx = (x - L.ring.cx) / L.ring.rx;
    const ny = (y - L.ring.cy) / L.ring.ry;
    return Math.atan2(ny, nx);
  };

  const ringDistance = (x, y) => {
    const nx = (x - L.ring.cx) / L.ring.rx;
    const ny = (y - L.ring.cy) / L.ring.ry;
    return Math.hypot(nx, ny);
  };

  const stirPoint = (x, y) => {
    if (state.step !== 'stir') return;
    if (!state.stir.active) {
      state.stir.active = true;
      state.stir.prev = ringAngle(x, y);
      return;
    }
    const angle = ringAngle(x, y);
    let delta = angle - state.stir.prev;
    while (delta > Math.PI) delta -= TAU;
    while (delta < -Math.PI) delta += TAU;
    state.stir.prev = angle;
    const dist = ringDistance(x, y);
    const magnitude = Math.abs(delta);
    if (magnitude > 0.0005) {
      state.stir.total += magnitude;
      const dir = Math.sign(delta);
      if (state.stir.lastDir && dir !== state.stir.lastDir && magnitude > 0.08 && state.stir.cool <= 0) {
        state.stir.accuracy = Math.max(40, state.stir.accuracy - 8);
        state.stir.cool = 0.3;
      }
      if (magnitude > 0.55) state.stir.accuracy = Math.max(40, state.stir.accuracy - 3);
      if (dist < 0.4 || dist > 1.9) state.stir.accuracy = Math.max(40, state.stir.accuracy - 1);
      state.stir.lastDir = dir;
      if (!reduceMotion && Math.random() < 0.35) {
        const a = ringAngle(x, y);
        particles.burst(L.ring.cx + Math.cos(a) * L.ring.rx, L.ring.cy + Math.sin(a) * L.ring.ry, {
          count: 1,
          colors: ['#FFE7A8', '#C9A6EC', '#FFF6E4'],
          speed: 60,
          size: 2.6,
          gravity: 40,
          life: 0.5,
        });
      }
    }
  };

  /* ── ④ 판정 ───────────────────────────────────────────── */

  const resolveRound = (fireOk, accuracy) => {
    const form = state.order.form;
    const correct = state.tray.length === 3 && form.recipe.every((id, index) => state.tray[index] === id);
    let kind;
    let targetId;
    let title;
    let feedback = '';

    if (!correct) {
      const allEdible = state.tray.length === 3 && state.tray.every((id) => ING[id]?.edible);
      if (allEdible) {
        kind = 'bonus';
        targetId = 'baker';
        title = '제빵사 보너스!';
      } else {
        kind = 'fail';
        targetId = chance(0.55) ? 'devil' : 'tangerine-head';
        title = '실패...';
      }
      feedback = mismatchLine(form, state.tray);
    } else if (!fireOk) {
      kind = 'half';
      targetId = 'half-risen';
      title = '덜 익은 변신';
      feedback = '조합은 맞았어. 불이 넘쳐서 반만 변했어.';
    } else if (accuracy >= 90) {
      kind = 'grand';
      targetId = form.id;
      title = '대성공!';
    } else {
      kind = 'success';
      targetId = form.id;
      title = accuracy >= 65 ? '성공!' : '아슬아슬 성공';
    }

    const base = 120 + Math.min(240, state.combo * 25);
    let gained = 0;
    if (kind === 'grand') gained = Math.round(base * 2 * (state.hintUsed ? 0.6 : 1));
    else if (kind === 'success') gained = Math.round(base * (accuracy >= 65 ? 1 : 0.85) * (state.hintUsed ? 0.6 : 1));
    else if (kind === 'bonus') gained = 90;

    state.score += gained;
    if (kind === 'grand' || kind === 'success' || kind === 'bonus') {
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
    } else {
      state.combo = 0;
      state.hearts = Math.max(0, state.hearts - 1);
    }
    if (kind === 'grand' || kind === 'success' || kind === 'bonus') state.made += 1;

    state.formId = targetId;
    state.formT = 0;
    state.result = { kind, targetId, title, gained, feedback };
    state.resultT = 0;
    state.step = 'result';
    state.banner = {
      title,
      sub: `${BOOK_BY_ID[targetId]?.name ?? ''} · ${gained > 0 ? `+${gained.toLocaleString('ko-KR')}점` : '하트 -1'}`,
      accent: BOOK_BY_ID[targetId]?.accent ?? '#E8B03C',
      life: 3.2,
      age: 0,
    };
    discover(targetId, form, correct);

    const cx = L.stage.cx;
    const cy = L.stage.feetY - L.stage.spriteH * 0.45;
    if (kind === 'grand') {
      sound.perfect();
      state.flash = 0.5;
      state.flashTone = '255, 236, 196';
      state.shake = 0.4;
      particles.burst(cx, cy, { count: 30, colors: ['#FFD98E', '#FFF6E4', BOOK_BY_ID[targetId]?.accent ?? '#E8B03C'], speed: 300, size: 5, gravity: 260, kind: 'star' });
      particles.confetti(cx, cy + 60, 24);
    } else if (kind === 'success' || kind === 'bonus') {
      sound.good();
      particles.burst(cx, cy, { count: 18, colors: ['#FFE7A8', '#FFF6E4', BOOK_BY_ID[targetId]?.accent ?? '#E8B03C'], speed: 220, size: 4, gravity: 240, kind: 'star' });
    } else {
      sound.splat();
      state.shake = 0.7;
      state.flash = 0.32;
      state.flashTone = '206, 198, 186';
      particles.burst(POT.cx, POT.cy, { count: 20, colors: ['#9AA36B', '#B9A88E', '#C7B7A8'], speed: 220, size: 5, gravity: 420, kind: 'steam' });
    }

    announce(`${title} ${gained ? `+${gained}점. ` : ''}${feedback}`);
  };

  const discover = (id, form, correct) => {
    if (!BOOK_BY_ID[id]) return;
    if (!state.book.includes(id)) {
      state.book.push(id);
      state.newIds.push(id);
    }
    if (correct && !state.recipes[id]) state.recipes[id] = [...state.order.form.recipe];
    saveBook();
    syncBook();
  };

  const nextRound = () => {
    if (state.hearts <= 0) {
      endRun();
      return;
    }
    startOrder();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const jarAt = (point) => state.jars.find((jar) => {
    const h = L.shelf.jarH;
    return point.x >= jar.x && point.x <= jar.x + jar.w && point.y >= L.shelf.baseline - h && point.y <= L.shelf.baseline + dy(16);
  });

  const inRect = (point, rect, pad = 0) =>
    point.x >= rect.x - pad && point.x <= rect.x + rect.w + pad && point.y >= rect.y - pad && point.y <= rect.y + rect.h + pad;

  const onDown = (event) => {
    sound.unlock();
    const point = toLogical(canvas, event, W, H);

    if (state.phase === 'over' || state.phase === 'title') return;
    if (state.phase !== 'playing') return;

    if (state.step === 'pick') {
      if (state.hintRect && inRect(point, state.hintRect)) {
        useHint();
        return;
      }
      const jar = jarAt(point);
      if (jar) {
        addIngredient(jar.id, true);
        return;
      }
      if (point.y > L.note.y && point.y < L.note.y + L.note.h && point.x > L.note.x && point.x < L.note.x + L.note.w) {
        undoLast();
      }
      return;
    }

    if (state.step === 'fire') {
      if (inRect(point, L.gauge, 14)) {
        state.dragging = true;
        state.heatTarget = heatFromX(point.x);
        return;
      }
    }

    if (state.step === 'stir') {
      state.stir.auto = false;
      stirPoint(point.x, point.y);
      return;
    }

    if (state.step === 'result') {
      if (state.resultT > 0.8) nextRound();
    }
  };

  const onMove = (event) => {
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    if (state.step === 'pick') {
      const jar = jarAt(point);
      const onHint = state.hintRect && inRect(point, state.hintRect);
      state.hover = jar ? state.jars.indexOf(jar) : onHint ? -2 : -1;
      canvas.style.cursor = jar || onHint ? 'pointer' : 'default';
      return;
    }
    if (state.step === 'fire' && state.dragging) {
      state.heatTarget = heatFromX(point.x);
      return;
    }
    if (state.step === 'stir') {
      if (event.buttons === 0 && event.pointerType === 'mouse') return;
      stirPoint(point.x, point.y);
    }
  };

  const onUp = () => {
    state.dragging = false;
    if (state.step === 'stir') state.stir.active = false;
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => {
    state.hover = -1;
    state.dragging = false;
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase === 'title' || state.phase === 'over') {
      if (key === ' ' || key === 'Enter') {
        event.preventDefault();
        startRun();
      }
      return;
    }
    if (state.phase === 'paused') {
      if (key === 'p' || key === 'P' || key === 'Escape' || key === ' ') {
        event.preventDefault();
        togglePause();
      }
      return;
    }
    if (state.phase !== 'playing') return;

    if ((key >= '1' && key <= '9') || key === '0') {
      const index = key === '0' ? 9 : Number(key) - 1;
      const jar = state.jars[index];
      if (jar) {
        event.preventDefault();
        addIngredient(jar.id);
      }
      return;
    }
    if (key === 'z' || key === 'Z' || key === 'Backspace') {
      event.preventDefault();
      undoLast();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      event.preventDefault();
      togglePause();
      return;
    }
    if (key === 'm' || key === 'M') {
      toggleSound();
      return;
    }
    if (state.step === 'fire' && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      event.preventDefault();
      state.dragging = true;
      state.heatTarget = clamp(state.heatTarget + (key === 'ArrowRight' ? 5 : -5), 0, 100);
      return;
    }
    if (state.step === 'stir' && (key === 'ArrowLeft' || key === 'ArrowRight' || key === ' ')) {
      event.preventDefault();
      state.stir.auto = true;
      return;
    }
    if (state.step === 'result' && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      nextRound();
    }
  });

  if (ui.start) ui.start.addEventListener('click', startRun);
  ui.restart.forEach((button) => button.addEventListener('click', startRun));
  if (ui.resume) ui.resume.addEventListener('click', () => togglePause());
  if (ui.sound) ui.sound.addEventListener('click', toggleSound);
  if (ui.pause) ui.pause.addEventListener('click', () => togglePause());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') togglePause(true);
  });

  /* ── 갱신 ─────────────────────────────────────────────── */

  const updateFire = (dt) => {
    const target = state.dragging ? state.heatTarget : Math.max(8, state.heatTarget - 26 * dt);
    state.gust = Math.sin(state.t * 1.15) * 0.6 + Math.sin(state.t * 2.7 + 1.4) * 0.4;
    state.heat = clamp(state.heat + (target - state.heat) * Math.min(1, dt * 4.2) + state.gust * 6 * dt, 0, 100);

    if (state.heat >= HOLD_LOW && state.heat <= HOLD_HIGH) {
      state.hold = Math.min(HOLD_GOAL, state.hold + dt);
    } else {
      state.hold = Math.max(0, state.hold - dt * 1.5);
    }
    if (state.heat < 20) state.hold = 0;

    if (state.heat >= OVERFLOW) {
      state.overflowT += dt;
      if (state.overflowT >= 0.55) {
        state.overflowT = 0;
        state.overflow += 1;
        state.shake = 0.35;
        sound.hurt();
        floaters.add('넘침!', POT.cx, POT.cy - 46, { color: '#C4553F', size: 18, life: 0.8 });
        if (state.overflow >= 2) {
          failFire();
          return;
        }
      }
    } else {
      state.overflowT = Math.max(0, state.overflowT - dt);
    }

    if (state.hold >= HOLD_GOAL) startStir();
  };

  const updateStir = (dt) => {
    state.stir.cool = Math.max(0, state.stir.cool - dt);
    if (state.stir.auto) state.stir.total += TAU * 1.15 * dt;
    const progress = state.stir.total / (TAU * STIR_TURNS);
    if (progress >= 1) {
      sound.perfect();
      resolveRound(true, state.stir.accuracy);
    }
  };

  const update = (dt) => {
    state.t += dt;
    state.shake = Math.max(0, state.shake - dt * 1.6);
    state.flash = Math.max(0, state.flash - dt * 1.8);
    if (state.formT < 10) state.formT += dt;
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age >= state.banner.life) state.banner = null;
    }

    const heatPower = state.step === 'fire' ? state.heat / 100 : state.step === 'pick' ? 0.08 : 0.55;
    state.steamT -= dt;
    if (state.steamT <= 0 && !reduceMotion) {
      state.steamT = 0.09 + rand(0, 0.09);
      state.bubbles.push({
        x: POT.cx + rand(-POT.rx * 0.72, POT.rx * 0.72),
        y: POT.cy + rand(-4, 6),
        r: rand(2, 5),
        vy: rand(-40, -14) * (0.6 + heatPower),
        life: rand(0.6, 1.2),
        age: 0,
      });
    }
    state.bubbles = state.bubbles.filter((bubble) => {
      bubble.age += dt;
      bubble.y += bubble.vy * dt;
      bubble.x += Math.sin(bubble.age * 7) * 12 * dt;
      return bubble.age < bubble.life;
    });

    if (state.step === 'fire') updateFire(dt);
    else if (state.step === 'stir') updateStir(dt);
    else if (state.step === 'result') {
      state.resultT += dt;
      if (state.resultT > 3.4) nextRound();
    }

    particles.update(dt);
    floaters.update(dt);
  };

  const updateIdle = (dt) => {
    state.t += dt;
    if (state.formT < 10) state.formT += dt;
    particles.update(dt);
    floaters.update(dt);
    state.bubbles = state.bubbles.filter((bubble) => {
      bubble.age += dt;
      bubble.y += bubble.vy * dt;
      return bubble.age < bubble.life;
    });
    state.steamT -= dt;
    if (state.steamT <= 0 && !reduceMotion) {
      state.steamT = 0.2;
      state.bubbles.push({
        x: POT.cx + rand(-34, 34),
        y: POT.cy,
        r: rand(2, 4),
        vy: rand(-30, -10),
        life: rand(0.7, 1.3),
        age: 0,
      });
    }
  };

  /* ── 그리기: 배경 ─────────────────────────────────────── */

  const drawBackground = () => {
    if (art.bg) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(art.bg, 0, 0, W, H);
      ctx.restore();
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#33204A');
      grad.addColorStop(1, '#402848');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
  };

  /* ── 그리기: HUD (시안 카드 위에 값만) ────────────────── */

  const drawHud = () => {
    // 점수 카드 — 시안 카드 안쪽에 값만 얹습니다
    pixelText(ctx, '점수', L.scoreLabelX, L.scoreRow1, { size: 18, color: '#8A6247' });
    pixelText(ctx, state.score.toLocaleString('ko-KR'), L.scoreValueX, L.scoreRow1, {
      size: 20,
      color: '#3F2A1E',
      align: 'right',
    });
    pixelText(ctx, '연속', L.scoreLabelX, L.scoreRow2, { size: 18, color: '#8A6247' });
    const comboTone = state.combo >= 3 ? '#C25A1E' : '#3F2A1E';
    pixelText(ctx, String(state.combo), L.scoreValueX, L.scoreRow2, { size: 20, color: comboTone, align: 'right' });
    if (state.combo >= 3 && art.sparkles.gold) {
      const tw = 0.65 + Math.sin(state.t * 7) * 0.3;
      ctx.save();
      ctx.globalAlpha = tw;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art.sparkles.gold, L.scoreValueX - dx(64), L.scoreRow2 - dy(46), dx(34), dy(34));
      ctx.restore();
    }

    // 하트 카드 — 시안 카드 폭에 하트 다섯 개가 딱 맞습니다
    L.heartSlots.forEach((slotX, index) => {
      const alive = index < state.hearts;
      const image = alive ? art.heart : art.heartEmpty;
      if (!image) return;
      const pop = state.hearts === index + 1 && state.step === 'result' ? 1 + Math.sin(state.t * 12) * 0.1 : 1;
      const w = dx(72) * pop;
      const h = dy(64) * pop;
      const cx = slotX + dx(28);
      const cy = L.heartTop + dy(24);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, cx - w / 2, cy - h / 2, w, h);
      ctx.restore();
    });
  };

  /* ── 그리기: 레시피 노트 ──────────────────────────────── */

  const drawNote = () => {
    const inner = L.noteInner;
    const form = state.order?.form;
    const left = inner.x + dx(20);
    const right = inner.x + inner.w - dx(18);
    state.hintRect = null;

    if (!form) {
      pixelText(ctx, '레시피 노트', left, inner.y + dy(46), { size: 17, color: '#5B3B26' });
      ['실험을 시작하면', '성질 힌트가 적혀요'].forEach((line, index) => {
        pixelText(ctx, line, inner.x + inner.w / 2, inner.y + dy(180) + index * 26, {
          size: 13,
          color: 'rgba(91, 59, 38, 0.66)',
          align: 'center',
        });
      });
      return;
    }

    // 제목 + 난이도
    pixelText(ctx, '레시피 노트', left, inner.y + dy(52), { size: 16, color: '#5B3B26' });
    const tierInfo = HINT_TIERS.find((item) => item.tier === state.order.tier) ?? HINT_TIERS[0];
    pixelText(ctx, `난이도 ${tierInfo.label}`, right, inner.y + dy(50), {
      size: 10.5,
      color: 'rgba(91, 59, 38, 0.6)',
      align: 'right',
    });

    // 의뢰 이름
    pixelText(ctx, `의뢰 · ${form.order}`, left, inner.y + dy(76), { size: 11.5, color: '#9B5A22' });

    // 성질 힌트 3줄
    const rowTop = inner.y + dy(88);
    const rowH = dy(72);
    const slotS = dx(46);
    for (let i = 0; i < 3; i += 1) {
      const top = rowTop + i * rowH;
      const hint = hintRow(form, i, state.order.tier, state.revealed);
      const picked = state.tray[i];
      const active = state.step === 'pick' && state.tray.length === i;

      if (active) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 250, 232, 0.3)';
        pixelRect(ctx, left - dx(12), top - dy(2), right - left + dx(24), rowH - dy(6), 4);
        ctx.fill();
        ctx.restore();
      }

      // 단계 번호
      ctx.save();
      ctx.fillStyle = active ? '#8A5A2E' : '#76512F';
      ctx.beginPath();
      ctx.arc(left + dx(9), top + dy(33), dx(13), 0, TAU);
      ctx.fill();
      pixelText(ctx, String(i + 1), left + dx(9), top + dy(38), { size: 11, color: '#FBEFD6', align: 'center' });
      ctx.restore();

      // 힌트 글씨
      const textX = left + dx(28);
      const slotX = right - slotS;
      const textW = slotX - textX - dx(10);
      if (hint.kind === 'silhouette') {
        const image = art.silhouettes[hint.ingredient.id];
        if (image) {
          ctx.save();
          ctx.globalAlpha = 0.8;
          ctx.imageSmoothingEnabled = false;
          const h = dy(54);
          const w = (image.width * h) / image.height;
          ctx.drawImage(image, textX + textW / 2 - w / 2, top + dy(37) - h / 2, w, h);
          ctx.restore();
        }
      } else {
        const lines = wrapToWidth(hint.text, textW, 10.5, 700).slice(0, 2);
        lines.forEach((line, index) => {
          pixelText(ctx, line, textX, top + dy(34) + index * dy(19), {
            size: 10.5,
            color: hint.kind === 'dir' ? 'rgba(91, 59, 38, 0.62)' : '#5B3B26',
          });
        });
      }

      // 내가 넣은 시약
      const slotY = top + dy(14);
      ctx.save();
      pixelRect(ctx, slotX, slotY, slotS, slotS, 4);
      ctx.fillStyle = picked ? 'rgba(255, 252, 240, 0.72)' : 'rgba(120, 84, 52, 0.09)';
      ctx.fill();
      ctx.setLineDash(picked ? [] : [3, 3]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(107, 69, 39, 0.5)';
      ctx.stroke();
      ctx.restore();
      if (picked && art.potions[picked]) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const h = slotS - dx(10);
        const w = (art.potions[picked].width * h) / art.potions[picked].height;
        ctx.drawImage(art.potions[picked], slotX + slotS / 2 - w / 2, slotY + slotS / 2 - h / 2, w, h);
        ctx.restore();
      }
      if (state.step === 'result') {
        const ok = form.recipe[i] === picked;
        ctx.save();
        ctx.strokeStyle = ok ? '#3E8C5A' : '#C4553F';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        if (ok) {
          ctx.beginPath();
          ctx.moveTo(slotX + slotS - 12, slotY + 8);
          ctx.lineTo(slotX + slotS - 7, slotY + 14);
          ctx.lineTo(slotX + slotS + 5, slotY);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(slotX + slotS - 11, slotY);
          ctx.lineTo(slotX + slotS + 1, slotY + 12);
          ctx.moveTo(slotX + slotS + 1, slotY);
          ctx.lineTo(slotX + slotS - 11, slotY + 12);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (i < 2) {
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(120, 80, 50, 0.2)';
        ctx.beginPath();
        ctx.moveTo(left - dx(8), top + rowH - dy(4));
        ctx.lineTo(right, top + rowH - dy(4));
        ctx.stroke();
        ctx.restore();
      }
    }

    // 아래칸 — 힌트 쪽지 / 결과 피드백
    const footTop = inner.y + dy(310);
    if (state.step === 'result' && state.result) {
      const accent = BOOK_BY_ID[state.result.targetId]?.accent ?? '#6B4A33';
      const entry = BOOK_BY_ID[state.result.targetId];
      const headline = state.result.kind === 'grand' || state.result.kind === 'success'
        ? `${state.result.title} ${entry?.name ?? ''}`
        : (entry?.name ?? state.result.title);
      pixelText(ctx, headline, left, footTop + dy(10), { size: 11, color: shade(accent, -0.55), weight: 800 });
      const lines = wrapToWidth(state.result.feedback || entry?.line || '', right - left, 9.5, 700).slice(0, 2);
      lines.forEach((line, index) => {
        pixelText(ctx, line, left, footTop + dy(28) + index * dy(18), { size: 9.5, color: '#5B3B26' });
      });
      return;
    }

    const tag = { x: left - dx(4), y: footTop + dy(2), w: right - left + dx(8), h: dy(48) };
    state.hintRect = state.revealed ? null : tag;
    const hovered = state.hover === -2;
    dotCard(tag.x, tag.y, tag.w, tag.h, {
      fill: state.revealed ? '#E7D3B4' : hovered ? '#FFF3D2' : '#F7E3BE',
      line: '#8A5A2E',
      radius: 4,
      border: 2,
      drop: 2,
    });
    pixelText(ctx, state.revealed ? '쪽지를 펼쳤어요 · 숨은 성질 한 줄' : '쪽지 힌트 열기 · 이번 점수 60%', tag.x + tag.w / 2, tag.y + dy(30), {
      size: 10,
      color: state.revealed ? 'rgba(91, 59, 38, 0.66)' : '#5B3B26',
      align: 'center',
    });
  };

  /* ── 그리기: 풍로 게이지 ─────────────────────────────── */

  const drawGauge = () => {
    const bar = gaugeBar();
    const active = state.step === 'fire';
    const lit = (bar.w * state.heat) / 100;

    ctx.save();
    pixelRect(ctx, bar.x - 1, bar.y - 1, bar.w + 2, bar.h + 2, 2);
    ctx.clip();

    // 식은 구간은 불씨를 덮어 어둡게
    if (lit < bar.w) {
      ctx.fillStyle = active ? 'rgba(16, 6, 4, 0.58)' : 'rgba(16, 6, 4, 0.68)';
      ctx.fillRect(bar.x + lit, bar.y, bar.w - lit, bar.h);
    }

    // 목표 구간 40~70 — 불씨 위에 또렷한 초록 띠
    const zx = bar.x + (bar.w * HOLD_LOW) / 100;
    const zw = (bar.w * (HOLD_HIGH - HOLD_LOW)) / 100;
    const zoneGrad = ctx.createLinearGradient(0, bar.y, 0, bar.y + bar.h);
    zoneGrad.addColorStop(0, active ? '#7FBF87' : '#6BA475');
    zoneGrad.addColorStop(1, active ? '#3F8455' : '#356B47');
    ctx.fillStyle = zoneGrad;
    ctx.fillRect(zx, bar.y, zw, bar.h);
    // 도트 디더 — 시안의 불씨 바탕과 결을 맞춥니다
    ctx.fillStyle = active ? 'rgba(178, 232, 178, 0.4)' : 'rgba(150, 205, 155, 0.26)';
    for (let yy = Math.round(bar.y) + 1; yy < bar.y + bar.h - 1; yy += 4) {
      for (let xx = Math.round(zx) + ((yy / 4) % 2 ? 2 : 0); xx < zx + zw - 1; xx += 4) {
        ctx.fillRect(xx, yy, 1, 1);
      }
    }
    ctx.fillStyle = active ? 'rgba(214, 248, 214, 0.5)' : 'rgba(214, 248, 214, 0.26)';
    ctx.fillRect(zx, bar.y, zw, 1);
    ctx.fillRect(zx, bar.y, 1, bar.h);
    ctx.fillRect(zx + zw - 1, bar.y, 1, bar.h);
    ctx.restore();

    // 목표 구간 표식(마름모)
    ctx.save();
    ctx.globalAlpha = active ? 0.95 : 0.55;
    ctx.fillStyle = '#0E5A32';
    const midX = zx + zw / 2;
    const midY = bar.y + bar.h / 2;
    const r = 3.4;
    ctx.beginPath();
    ctx.moveTo(midX, midY - r);
    ctx.lineTo(midX + r, midY);
    ctx.lineTo(midX, midY + r);
    ctx.lineTo(midX - r, midY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 현재 불 세기 바늘
    const mx = bar.x + lit;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 8, 4, 0.7)';
    ctx.fillRect(mx - 2, bar.y - 1, 4, bar.h + 2);
    ctx.fillStyle = '#FFF3D2';
    ctx.fillRect(mx - 1, bar.y - 1, 2, bar.h + 2);
    ctx.restore();

    // 3초 유지 게이지 — 게이지 판 안쪽 아래
    const pip = L.gaugePips;
    const pipW = (pip.w - 10) / HOLD_GOAL;
    for (let i = 0; i < HOLD_GOAL; i += 1) {
      const filled = state.hold >= i + 1;
      const partial = !filled && state.hold > i;
      ctx.fillStyle = filled ? '#63D492' : partial ? 'rgba(99, 212, 146, 0.5)' : 'rgba(255, 226, 190, 0.14)';
      ctx.fillRect(pip.x + (pipW + 5) * i, pip.y, pipW, pip.h);
    }

    if (state.overflow > 0) {
      pixelText(ctx, `넘침 ${state.overflow}/2`, dx(908), dy(636), {
        size: 9.5,
        color: '#FFB08E',
        align: 'right',
        outline: 'rgba(30, 10, 6, 0.8)',
      });
    }
  };

  /* ── 그리기: 휘젓기 링 (납작한 타원) ──────────────────── */

  const drawRing = () => {
    const { cx, cy, rx, ry } = L.ring;
    const active = state.step === 'stir';
    const progress = clamp(state.stir.total / (TAU * STIR_TURNS), 0, 1);

    ctx.save();
    // 시안에 그려진 점선 링은 배경 그대로 두고, 지나온 구간만 은은하게 밝힙니다
    if (active && progress > 0.001) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + progress * TAU);
      ctx.strokeStyle = 'rgba(255, 226, 160, 0.22)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 248, 214, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    if (active) {
      const turn = (state.stir.total / TAU) % 1;
      const a = turn * TAU - Math.PI / 2;
      const hx = cx + Math.cos(a) * rx;
      const hy = cy + Math.sin(a) * ry;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 232, 168, 0.35)';
      ctx.beginPath();
      ctx.arc(hx, hy, 8, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(226, 196, 250, 0.95)';
      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFF6E4';
      ctx.beginPath();
      ctx.arc(hx - 1.2, hy - 1.2, 1.4, 0, TAU);
      ctx.fill();
      pixelText(ctx, `${Math.min(STIR_TURNS, state.stir.total / TAU).toFixed(1)} / ${STIR_TURNS}바퀴`, cx, cy + 4, {
        size: 12,
        color: '#FFEFC0',
        align: 'center',
        outline: 'rgba(38, 16, 8, 0.82)',
      });
    } else if (state.step === 'pick' || state.step === 'fire') {
      ctx.save();
      ctx.globalAlpha = 0.55;
      pixelText(ctx, '솥 위 별을 세 바퀴', cx, cy + 4, {
        size: 10,
        color: 'rgba(255, 236, 190, 0.55)',
        align: 'center',
        outline: 'rgba(38, 16, 8, 0.5)',
      });
      ctx.restore();
    }
    ctx.restore();
  };

  /* ── 그리기: 솥 위 연출 ──────────────────────────────── */

  const liquidColor = () => (state.tray.length ? mixColor(state.tray.map((id) => ING[id].color)) : '#B26BE8');

  const drawPotEffects = () => {
    const base = liquidColor();
    const heatPower = state.step === 'fire' ? state.heat / 100 : state.step === 'pick' ? 0.1 : 0.55;

    // 물약 색 — 시안 액체 위에 얇게만 얹습니다
    ctx.save();
    ctx.globalAlpha = state.tray.length ? 0.26 : 0.12;
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.ellipse(POT.cx, POT.cy, POT.rx * 0.94, POT.ry * 0.86, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 거품
    ctx.save();
    for (const bubble of state.bubbles) {
      const fade = 1 - bubble.age / bubble.life;
      ctx.globalAlpha = 0.5 * fade;
      ctx.fillStyle = '#F6E6FF';
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r * (0.7 + fade * 0.5), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 화로 불빛 — 솥 발치가 달아오릅니다
    const glow = ctx.createRadialGradient(POT.cx, L.pot.fireY, 6, POT.cx, L.pot.fireY, dx(210));
    glow.addColorStop(0, `rgba(255, 168, 92, ${0.16 + heatPower * 0.34})`);
    glow.addColorStop(1, 'rgba(255, 140, 70, 0)');
    ctx.save();
    ctx.fillStyle = glow;
    ctx.fillRect(POT.cx - dx(220), L.pot.fireY - dy(180), dx(440), dy(230));
    ctx.restore();

    // 달궈지면 불티가 올라옵니다
    if ((state.step === 'fire' || state.step === 'stir') && !reduceMotion && Math.random() < heatPower * 0.5) {
      particles.burst(POT.cx + rand(-16, 16), L.pot.fireY, {
        count: 1,
        colors: ['#FFC46B', '#FF8A4A', '#FFE9A8'],
        speed: 42,
        size: 2,
        gravity: -30,
        life: 0.7,
        kind: 'star',
      });
    }
  };

  /* ── 그리기: 변신 무대 ────────────────────────────────── */

  const drawStage = () => {
    const image = state.formId ? art.quokkas[state.formId] : null;
    const entry = state.formId ? BOOK_BY_ID[state.formId] : null;
    const { cx, feetY, spriteH } = L.stage;

    if (!image) {
      // 아직 변신 전 — 발판 위에 옅은 별빛만
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(state.t * 1.6) * 0.12;
      for (let i = 0; i < 3; i += 1) {
        const a = state.t * 0.5 + (i * TAU) / 3;
        const px = cx + Math.cos(a) * dx(54);
        const py = feetY - dy(120) + Math.sin(a) * dy(26);
        star(ctx, px, py, 3, 1.4, 4, a);
        ctx.fillStyle = 'rgba(255, 232, 180, 0.55)';
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const pop = clamp(state.formT / 0.45);
    const scale = 0.7 + easeOutBack(pop) * 0.3;
    const bob = Math.sin(state.t * 2.2) * dy(3);
    const h = spriteH * scale;
    const w = (image.width * h) / image.height;
    const accent = entry?.accent ?? '#FFD98E';

    // 발밑 그림자
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#180B12';
    ctx.beginPath();
    ctx.ellipse(cx, feetY, w * 0.3, dy(16), 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 뒤에서 비치는 무대 조명
    const glow = ctx.createRadialGradient(cx, feetY - h * 0.5, dx(12), cx, feetY - h * 0.5, h * 0.78);
    glow.addColorStop(0, `rgba(${hexToRgb(accent)}, 0.3)`);
    glow.addColorStop(1, `rgba(${hexToRgb(accent)}, 0)`);
    ctx.save();
    ctx.fillStyle = glow;
    ctx.fillRect(cx - h * 0.8, feetY - h * 1.5, h * 1.6, h * 1.6);
    ctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, Math.round(cx - w / 2), Math.round(feetY - h + bob), Math.round(w), Math.round(h));
    ctx.restore();

    if (state.result?.kind === 'grand') {
      for (let i = 0; i < 6; i += 1) {
        const a = state.t * 1.2 + (i * TAU) / 6;
        const px = cx + Math.cos(a) * w * 0.52;
        const py = feetY - h * 0.55 + Math.sin(a) * h * 0.24;
        if (art.sparkles.gold) {
          const s = dx(30) + Math.sin(state.t * 5 + i) * dx(4);
          ctx.save();
          ctx.globalAlpha = 0.75 + Math.sin(state.t * 4 + i) * 0.2;
          ctx.drawImage(art.sparkles.gold, px - s / 2, py - s / 2, s, s);
          ctx.restore();
        } else {
          sparkle(ctx, px, py, 6, '#FFF3C4');
        }
      }
    }
  };

  /* ── 그리기: 시약 선반 ────────────────────────────────── */

  /**
   * 병 하나의 그리기 상자 — 실제 그림(불투명 박스)을 슬롯 안에 맞춰 줄입니다.
   *  · 폭: 슬롯 간격에서 gapRatio 만큼을 비운 값이 상한 (이웃 병과 절대 붙지 않음)
   *  · 높이: L.shelf.jarH 가 상한
   *  · 비율은 그대로 두고 줄이기만 해서 병 모양이 휘지 않습니다
   *  · 바닥은 어느 병이나 선반 baseline 에 맞춰 섭니다
   */
  const jarFrame = (jar) => {
    const image = art.potions[jar.id];
    const box = art.potionBox[jar.id];
    const slot = jar.step || (L.shelf.x1 - L.shelf.x0) / Math.max(1, state.jars.length);
    const maxW = Math.min(slot * (1 - L.shelf.gapRatio), L.shelf.jarH * 0.66);
    const maxH = L.shelf.jarH;
    if (!image) return { w: maxW * 0.72, h: maxH, sx: 0, sy: 0, sw: 1, sh: 1 };
    const sx = box?.x ?? 0;
    const sy = box?.y ?? 0;
    const sw = box?.w ?? image.width;
    const sh = box?.h ?? image.height;
    const scale = Math.min(maxW / sw, maxH / sh);
    return { w: sw * scale, h: sh * scale, sx, sy, sw, sh };
  };

  const drawShelf = () => {
    const baseY = L.shelf.baseline;
    state.jars.forEach((jar, index) => {
      const item = ING[jar.id];
      const hovered = state.hover === index && state.step === 'pick';
      const lift = hovered ? -dy(6) : 0;
      const cx = jar.cx; // 슬롯 중심 = 병 그림의 불투명 영역 중심 = 뱃지 중심
      const y = baseY + lift;
      const image = art.potions[jar.id];
      const frame = jarFrame(jar);
      const footR = Math.max(dx(30), frame.w * 0.5);

      // 발밑 그림자
      ctx.save();
      ctx.globalAlpha = jar.used ? 0.18 : 0.38;
      ctx.fillStyle = '#120806';
      ctx.beginPath();
      ctx.ellipse(cx, baseY - dy(2), footR, dy(9), 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = jar.used ? 0.3 : 1;
      ctx.imageSmoothingEnabled = false;
      if (image) {
        ctx.drawImage(image, frame.sx, frame.sy, frame.sw, frame.sh, cx - frame.w / 2, y - frame.h, frame.w, frame.h);
      }
      ctx.restore();

      if (hovered) {
        ctx.save();
        ctx.globalAlpha = 0.4 + Math.sin(state.t * 6) * 0.15;
        ctx.strokeStyle = '#FFE7A8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, y - dy(8), footR + dx(4), dy(12), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // 선반 앞면의 뱃지 — 병 그림과 겹치지 않습니다
      const bw = L.shelf.badgeW;
      const bh = L.shelf.badgeH;
      const bx = cx - bw / 2;
      const by = L.shelf.badgeY;
      ctx.save();
      pixelRect(ctx, bx, by, bw, bh, 3);
      ctx.fillStyle = jar.used ? 'rgba(28, 16, 12, 0.78)' : 'rgba(247, 226, 192, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = jar.used ? 'rgba(120, 190, 140, 0.6)' : 'rgba(107, 74, 51, 0.85)';
      ctx.stroke();
      ctx.restore();
      if (jar.used) {
        pixelText(ctx, '투입', cx, by + bh / 2 + 3.4, { size: 8, color: '#8FE0AC', align: 'center' });
      } else {
        // 뱃지 숫자 = 키보드 단축키 (1~9, 열 번째는 0 — 아래 도구줄 안내와 같은 규칙)
        pixelText(ctx, String(index === 9 ? 0 : index + 1), cx, by + bh / 2 + 3.6, {
          size: 10,
          color: '#3F2A1E',
          align: 'center',
        });
      }

      if (hovered) {
        const label = item.name;
        const width = dx(label.length * 26 + 30);
        const tipX = clamp(cx - width / 2, dx(10), W - width - dx(10));
        const tipY = y - frame.h - dy(34);
        dotCard(tipX, tipY, width, dy(34), { fill: '#FFF6E4', line: '#6B4A33', radius: 4, border: 2, drop: 2 });
        pixelText(ctx, label, tipX + width / 2, tipY + dy(24), { size: 11, color: '#3F2A1E', align: 'center' });
      }
    });
  };

  /* ── 그리기: 결과 리본 (무대 위쪽, 솥을 가리지 않음) ──── */

  const drawBanner = () => {
    if (!state.banner) return;
    const banner = state.banner;
    const t = banner.age / banner.life;
    const pop = t < 0.16 ? easeOutBack(t / 0.16) : 1;
    const rect = L.stage.ribbon;
    const cx = rect.x + rect.w / 2;

    ctx.save();
    ctx.globalAlpha = t > 0.82 ? 1 - (t - 0.82) / 0.18 : 1;
    ctx.translate(cx, rect.y + rect.h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-cx, -(rect.y + rect.h / 2));

    dotCard(rect.x, rect.y, rect.w, rect.h, { fill: '#FFF3D8', line: '#6B4A33', radius: 6, border: 3, drop: 4 });
    pixelText(ctx, banner.title, cx, rect.y + dy(34), {
      size: 19,
      color: '#3F2A1E',
      align: 'center',
      weight: 800,
    });
    pixelText(ctx, banner.sub, cx, rect.y + dy(56), {
      size: 11.5,
      color: '#6B4A33',
      align: 'center',
    });
    // 리본 끝 장식
    ctx.fillStyle = banner.accent;
    ctx.fillRect(rect.x + dx(10), rect.y + rect.h - dy(9), rect.w - dx(20), dy(3));
    ctx.restore();
  };

  const draw = () => {
    view.begin();
    const shake = state.shake > 0 && !reduceMotion ? Math.sin(state.t * 44) * state.shake * 4 : 0;
    ctx.save();
    ctx.translate(shake, 0);

    drawBackground();
    drawStage();
    drawPotEffects();
    drawGauge();
    drawRing();
    drawNote();
    drawShelf();

    particles.draw(ctx);
    floaters.draw(ctx);

    if (state.flash > 0 && !reduceMotion) {
      ctx.fillStyle = `rgba(${state.flashTone}, ${state.flash * 0.42})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();

    drawHud();
    drawBanner();
  };

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (state.phase === 'playing') update(dt);
    else updateIdle(dt);
    draw();
    requestAnimationFrame(frame);
  };

  /* ── 자동 점검용 손잡이 (화면에는 나오지 않음) ─────────── */

  canvas.__quoguri = {
    getState: () => state,
    start: startRun,
    pick: (id) => addIngredient(id),
    undo: undoLast,
    hint: useHint,
    heat: (value) => {
      state.dragging = true;
      state.heatTarget = clamp(value, 0, 100);
      state.heat = clamp(value, 0, 100);
    },
    release: () => {
      state.dragging = false;
    },
    stir: (turns = STIR_TURNS, accuracy = 100) => {
      if (state.step !== 'stir') return;
      state.stir.total = TAU * turns;
      state.stir.accuracy = accuracy;
      resolveRound(true, accuracy);
    },
    next: nextRound,
  };

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas.parentElement ?? canvas);
  }
  window.addEventListener('resize', () => view.resize());

  syncSound();
  syncBook();

  loadAll().then(() => {
    if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.startBook) ui.startBook.textContent = `${state.book.length}/${BOOK.length}`;
    syncBook();
    requestAnimationFrame(frame);
  });
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initPotion(canvas);
