/**
 * 쿼구리 간식 가게 — /game/quoguri-snack-shop/  (업그레이드 v2)
 * ==========================================================
 * upgrade-v1/upgrade-plan.md §5 + snack-upgrade.png 시안을 1:1로 옮긴 조리 게임입니다.
 *
 *  · ① 반죽 붓기 → ② 주문 재료 토핑 → ③ 앞면 굽기(황금 구간 뒤집기)
 *    ④ 뒷면 굽기(황금 구간 꺼내기) → ⑤ 접시에 담아 손님에게
 *  · 팬은 Lv1 1개 → Lv2 2개 → Lv3 3개. 팬마다 온도가 따로 올라가서 번갈아 뒤집어야 합니다.
 *  · 완성 요리는 upgrade-v1/sheet-dishes-12.png 에서 잘라 낸 스프라이트 12종(scripts/build-snack-dishes.py).
 *    재료를 층층이 쌓던 예전 drawDish() 는 없앴습니다.
 *  · 손님 6종 성격 · 콤보 5 피버(8초 점수 ×2, 불 느려짐) · 도감 12종(localStorage)
 *
 *  화면은 960×600 고정. 크림색 도트 카드(#FFF9EC / #6B4F45 3px) + Galmuri11.
 */
import {
  TAU,
  clamp,
  lerp,
  rand,
  pick,
  chance,
  easeOutCubic,
  easeOutBack,
  createView,
  toLogical,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from './game-kit.js';
import {
  assetUrl,
  loadArt,
  loadItems,
  drawItem,
  drawSprite,
  pixelPanel,
  pixelRect,
  pixelText,
  pixelStar,
  pixelBall,
} from './game-art.js';

const W = 960;
const H = 600;
const BEST_KEY = 'quoguri-snack-best-v1';
const SOUND_KEY = 'quoguri-snack-sound-v1';
const BOOK_KEY = 'quoguri-snack-book-v1';

/* ── 메뉴 12종 ─────────────────────────────────────────────
 * sprite = sheet-dishes-12.png 에서 잘라 낸 파일 이름.
 * steps  = 주문 카드에 적히는 재료 순서. 토핑은 이 순서대로 올려야 합니다.
 */
const MENU = [
  {
    id: 'tangerine-cream-bread',
    name: '귤 생크림 빵',
    steps: ['tangerine', 'cream'],
    value: 140,
    hint: '새콤달콤한 귤과 부드러운 생크림!',
  },
  {
    id: 'butter-strawberry-scone',
    name: '버터 딸기 스콘',
    steps: ['butter', 'strawberry'],
    value: 145,
    hint: '고소한 버터에 딸기 한 조각!',
  },
  {
    id: 'choco-matcha-cookie',
    name: '초코 말차 쿠키',
    steps: ['choco', 'matcha'],
    value: 150,
    hint: '쌉싸름한 말차와 진한 초코!',
  },
  {
    id: 'cream-tangerine-sandwich',
    name: '생크림 귤 샌드위치',
    steps: ['cream', 'tangerine'],
    value: 135,
    hint: '생크림 먼저, 귤은 그다음!',
  },
  {
    id: 'matcha-tangerine-cake',
    name: '말차 귤 케이크',
    steps: ['matcha', 'tangerine', 'cream'],
    value: 210,
    hint: '말차 시트 사이로 귤이 콕콕!',
  },
  {
    id: 'strawberry-butter-tart',
    name: '딸기 버터 타르트',
    steps: ['strawberry', 'butter', 'cream'],
    value: 220,
    hint: '바삭한 타르트에 딸기 듬뿍!',
  },
  {
    id: 'golden-croissant',
    name: '크루아상',
    steps: ['butter'],
    value: 130,
    hint: '버터 향 가득, 겉바속촉!',
  },
  {
    id: 'macaron-set',
    name: '마카롱 세트',
    steps: ['strawberry', 'cream'],
    value: 165,
    hint: '딸기맛 마카롱 하나 더!',
  },
  {
    id: 'caramel-pudding',
    name: '카라멜 푸딩',
    steps: ['cream', 'butter'],
    value: 160,
    hint: '달콤한 카라멜에 부드러운 생크림!',
  },
  {
    id: 'maple-pancake-stack',
    name: '팬케이크',
    steps: ['butter', 'choco'],
    value: 175,
    hint: '초코 시럽 듬뿍 팬케이크!',
  },
  {
    id: 'golden-bread',
    name: '황금특제빵',
    steps: [],
    value: 260,
    hint: '겉은 노릇, 속은 촉촉!',
    secret: true,
  },
  {
    id: 'burnt-bread',
    name: '탄 빵',
    steps: [],
    value: 0,
    hint: '아… 이건 버려야 해요.',
    secret: true,
  },
];

const MENU_BY_ID = Object.fromEntries(MENU.map((dish) => [dish.id, dish]));
const ORDERABLE = MENU.filter((dish) => !dish.secret);

const INGREDIENT_INFO = {
  tangerine: { label: '귤', color: '#F89A4B', dark: '#D8702A' },
  cream: { label: '생크림', color: '#FFF3DE', dark: '#E3C9A6' },
  matcha: { label: '말차', color: '#9DBB87', dark: '#6E8F5C' },
  strawberry: { label: '딸기', color: '#E86A7B', dark: '#B94B5C' },
  butter: { label: '버터', color: '#FFD98E', dark: '#D9A63E' },
  choco: { label: '초코', color: '#8B5E4A', dark: '#5D3A2B' },
};

/* ── 손님 6종 성격 ─────────────────────────────────────────
 * patience : 인내심 배수 (보라 20% 짧음 · 곰돌이 김)
 * tip      : 팁 배수 (곰돌이 적음)
 */
const CUSTOMERS = [
  {
    id: 'mongshil',
    name: '몽실 쿼카',
    kind: 'quokka',
    mark: '#F6C9A8',
    patience: 1,
    tip: 1,
    lines: ['오늘도 왔어요!', '따끈한 거 주세요'],
    trait: '기본 손님',
  },
  {
    id: 'bora',
    name: '보라 쿼카',
    kind: 'quokka',
    mark: '#C9A8E8',
    patience: 0.8,
    tip: 1,
    lines: ['빨리요, 바빠요!', '디저트 하나요~'],
    trait: '인내심이 20% 짧아요',
  },
  {
    id: 'tosuni',
    name: '토순이',
    kind: 'bunny',
    mark: '#F6B8C2',
    patience: 1,
    tip: 1.15,
    lines: ['덤으로 하나 더!', '빵 냄새 좋다!'],
    trait: '서빙하면 팁을 더 줘요',
  },
  {
    id: 'navi',
    name: '나비',
    kind: 'cat',
    mark: '#8FC7AE',
    patience: 1,
    tip: 1,
    lines: ['냐옹, 탄 건 싫어요', '귤 들어간 거!'],
    trait: '살짝 탄 것도 싫어해요',
  },
  {
    id: 'gomdori',
    name: '곰돌이',
    kind: 'bear',
    mark: '#C7B2E8',
    patience: 1.35,
    tip: 0.85,
    lines: ['천천히 주세요', '포장 말고요'],
    trait: '인내심은 길지만 팁이 적어요',
  },
  {
    id: 'kkot',
    name: '꽃쿼카',
    kind: 'quokka',
    mark: '#F2A7C3',
    patience: 1,
    tip: 1.05,
    lines: ['오늘도 화이팅!', '여기 간식 최고'],
    trait: '완벽 서빙이면 콤보 +2',
  },
];

/* ── 무대 좌표 (960×600) ───────────────────────────────────
 * 배경 shop-bg.jpg 의 카운터 윗면(y≈466)에 팬을 놓고, 그 아래 앞면에 게이지를 답니다.
 */
/* ── 화면 배치 ──────────────────────────────────────────────
 * 시안(snack-upgrade.png)의 비율을 960×600으로 옮긴 값입니다.
 *   · 카운터 윗면 y 474~562, 앞쪽 모서리 562~576, 앞판 576~600
 *   · 카운터 윗선(474)이 손님·셰프의 허리를 가리는 경계입니다.
 */
const COUNTER = { back: 474, surface: 562, lip: 576 };

const LAYOUT = {
  score: { x: 16, y: 16, w: 132, h: 168 },
  hearts: { x: 30, y: 198, gap: 28, size: 16 },
  order: { x: 600, y: 14, w: 324, h: 242 },
  patience: { x: 606, y: 268, w: 110, h: 12 },
  book: { x: 16, y: 578, w: 104, h: 20 },
  toast: { x: 372, y: 36 },
  chef: { x: 302, feet: 493, height: 288 },
  dough: { x: 50, y: 516, w: 74, h: 58 },
  tray: { x: 96, y: 494 },
  pans: [
    { x: 288, y: 500 },
    { x: 446, y: 497 },
    { x: 592, y: 495 },
  ],
  gauge: { w: 98, h: 10, y: 540 },
  plate: { x: 742, y: 518 },
  customer: { x: 808, feet: 520, height: 240 },
};

/** 무쇠 팬 스프라이트(snack-v2/pan-empty.png) — 213×147, 앵커(0.448, 0.42) */
const PAN_ART = { w: 146, ax: 0.448, ay: 0.42 };
// 팬을 비스듬히 내려다보는 시점 — 요리를 세로로 살짝 눌러 팬 안에 앉힙니다
const FOOD_FLATTEN = 0.86;
const TILE = { w: 40, h: 40, gap: 8 };

/* ── 작은 도구 ────────────────────────────────────────────── */

const loadImage = (src) =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

const dishSpritePath = (id) => assetUrl(`game-assets/snack-v2/dish-${id}.png`);

const loadDishSprites = () =>
  Promise.all(MENU.map((dish) => loadImage(dishSpritePath(dish.id)))).then((images) =>
    Object.fromEntries(MENU.map((dish, index) => [dish.id, images[index]]))
  );

const readBook = () => {
  try {
    const raw = localStorage.getItem(BOOK_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((id) => MENU_BY_ID[id]) : [];
  } catch {
    return [];
  }
};

const writeBook = (list) => {
  try {
    localStorage.setItem(BOOK_KEY, JSON.stringify(list));
  } catch {
    /* 저장할 수 없어도 게임은 계속됩니다 */
  }
};

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/* ── 게임 ─────────────────────────────────────────────────── */

function initShop(canvas) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const sound = new SoundBoard(SOUND_KEY);
  const particles = new Particles(380);
  const floaters = new Floaters();

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const ui = {
    overlay: $('[data-game-overlay]'),
    panels: {
      start: $('[data-game-panel="start"]'),
      over: $('[data-game-panel="over"]'),
      pause: $('[data-game-panel="pause"]'),
      book: $('[data-game-panel="book"]'),
    },
    start: $('[data-game-start]'),
    restart: $$('[data-game-restart]'),
    resume: $('[data-game-resume]'),
    sound: $('[data-game-sound]'),
    pause: $('[data-game-pause]'),
    score: $('[data-hud-score]'),
    combo: $('[data-hud-combo]'),
    comboWrap: $('[data-hud-combo-wrap]'),
    hearts: $$('[data-heart]'),
    heartsWrap: $('[data-hearts-wrap]'),
    live: $('[data-game-live]'),
    finalScore: $('[data-final-score]'),
    finalBest: $('[data-final-best]'),
    finalCombo: $('[data-final-combo]'),
    finalServed: $('[data-final-served]'),
    finalRank: $('[data-final-rank]'),
    finalBook: $('[data-final-book]'),
    startBest: $('[data-start-best]'),
    bookGrid: $('[data-book-grid]'),
    bookCount: $$('[data-book-count]'),
    bookOpen: $$('[data-game-book]'),
    bookClose: $$('[data-game-book-close]'),
  };

  const state = {
    phase: 'title',
    prevPhase: null,
    time: 0,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    combo: 0,
    maxCombo: 0,
    hearts: 3,
    served: 0,
    level: 1,
    fever: 0,
    feverTime: 0,
    shake: 0,
    flash: 0,
    customer: null,
    order: null,
    pans: [],
    plate: [],
    flying: [],
    banner: null,
    hint: '',
    hintT: 0,
    toast: null,
    spawnTimer: 0,
    hoverPan: -1,
    hoverTile: -1,
    hoverDough: false,
    hoverPlate: false,
    hoverBook: false,
    book: readBook(),
    bookNew: [],
    sizzleT: 0,
    blink: 0,
    nextBlink: 2,
    chefMood: null,
    levelBanner: 0,
    stats: { perfect: 0, golden: 0, burnt: 0 },
  };

  /* ── HUD(HTML 쪽 값) ──────────────────────────────────── */

  const syncHud = () => {
    if (ui.score) ui.score.textContent = state.score.toLocaleString('ko-KR');
    if (ui.combo) ui.combo.textContent = String(state.combo);
    if (ui.comboWrap) {
      ui.comboWrap.classList.toggle('is-live', state.combo >= 2);
      ui.comboWrap.classList.toggle('is-hot', state.combo >= 5);
    }
    ui.hearts.forEach((node) => node.classList.toggle('is-lost', Number(node.dataset.heart) >= state.hearts));
    if (ui.heartsWrap) ui.heartsWrap.setAttribute('aria-label', `남은 하트 ${state.hearts}개`);
    if (ui.sound) {
      const on = !sound.muted;
      ui.sound.dataset.on = String(on);
      ui.sound.setAttribute('aria-pressed', String(on));
      ui.sound.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
    }
    const count = `${state.book.length}/${MENU.length}`;
    ui.bookCount.forEach((node) => {
      node.textContent = count;
    });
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

  /* ── 도감 ─────────────────────────────────────────────── */

  const renderBook = () => {
    if (!ui.bookGrid) return;
    ui.bookGrid.innerHTML = MENU.map((dish) => {
      const owned = state.book.includes(dish.id);
      const fresh = state.bookNew.includes(dish.id);
      const steps =
        dish.id === 'burnt-bread'
          ? '태워 버린 빵'
          : dish.id === 'golden-bread'
            ? '완벽한 양면 굽기'
            : dish.steps.map((id) => INGREDIENT_INFO[id]?.label ?? '').join(' + ');
      return `
        <li class="snack-book__card${owned ? ' is-owned' : ''}${fresh ? ' is-new' : ''}">
          <span class="snack-book__art">
            <img src="${dishSpritePath(dish.id)}" alt="" width="72" height="72" loading="lazy" decoding="async" />
          </span>
          <span class="snack-book__name">${owned ? dish.name : '???'}</span>
          <span class="snack-book__meta">${owned ? steps : '아직 못 만들어요'}</span>
        </li>`;
    }).join('');
  };

  const openBook = () => {
    if (state.phase === 'book') return;
    state.prevPhase = state.phase;
    state.phase = 'book';
    if (state.prevPhase === 'playing') sound.stopMusic();
    renderBook();
    showPanel('book');
    announce(`도감이에요. ${MENU.length}종 중 ${state.book.length}종을 모았어요.`);
  };

  const closeBook = () => {
    if (state.phase !== 'book') return;
    const back = state.prevPhase ?? 'title';
    state.phase = back;
    if (back === 'playing') {
      showPanel(null);
      sound.startMusic('shop');
      sound.setRate(state.feverTime > 0 ? 1.16 : 1);
    } else if (back === 'over' || back === 'paused') {
      showPanel(back);
    } else {
      state.phase = 'title';
      showPanel('start');
    }
    announce('도감을 닫았어요.');
  };

  const rememberDish = (id) => {
    if (!MENU_BY_ID[id]) return;
    if (state.book.includes(id)) return;
    state.book.push(id);
    state.bookNew.push(id);
    writeBook(state.book);
    syncHud();
    floaters.add('도감 +1', W / 2, 246, { color: '#C08A3E', size: 18 });
  };

  /* ── 팬 ───────────────────────────────────────────────── */

  const panCount = () => Math.min(3, state.level);

  const makePan = (i) => ({
    i,
    x: LAYOUT.pans[i].x,
    y: LAYOUT.pans[i].y,
    state: 'idle',
    temp: 0,
    side: 'front',
    dishId: null,
    steps: [],
    stepIndex: 0,
    front: 0,
    back: 0,
    quality: null,
    golden: false,
    popT: 0,
    wobble: 0,
    flipT: 0,
    sizzle: 0,
    smoke: 0,
  });

  const resetPans = () => {
    state.pans = [0, 1, 2].map(makePan);
  };

  const bakeTime = () => 2.6 * (state.feverTime > 0 ? 1.18 : 1) * (reduceMotion ? 1.08 : 1);

  const goldenZone = (side) => {
    const base = state.level <= 1 ? 16 : state.level === 2 ? 13 : 11;
    const w = base * (reduceMotion ? 1.2 : 1);
    const center = side === 'front' ? 70 : 67.5;
    return { lo: center - w / 2, hi: center + w / 2 };
  };

  const sideScore = (result) => (result === 'perfect' ? 2 : result === 'slight' || result === 'under' ? 1 : 0);

  const floaterAt = (text, x, y, color, size = 22) => floaters.add(text, x, y, { color, size });
  /** 판정 문구는 상단 한 줄 토스트로만 — 팬 위에서 글자가 겹치지 않게 */
  const toastFor = (text, color, life = 1.15) => {
    state.toast = { text, color, t: life };
  };

  const setHint = (text, life = 2.4) => {
    state.hint = text;
    state.hintT = life;
  };

  const chefSay = (expr, time = 1.1) => {
    state.chefMood = { expr, t: time };
  };

  /* ── 주문 ─────────────────────────────────────────────── */

  const pickDish = (level) => {
    const size = level <= 1 ? (chance(0.4) ? 2 : 1) : level === 2 ? 2 : chance(0.5) ? 3 : 2;
    const pool = ORDERABLE.filter((dish) => dish.steps.length === size);
    return pick(pool.length ? pool : ORDERABLE);
  };

  const pickQty = (level) => {
    if (level <= 1) return 1;
    if (level === 2) return chance(0.4) ? 2 : 1;
    if (level === 3) return chance(0.35) ? 3 : 2;
    return chance(0.6) ? 3 : 2;
  };

  const spawnCustomer = () => {
    const base = pick(CUSTOMERS);
    const dish = pickDish(state.level);
    const qty = Math.min(panCount(), pickQty(state.level));
    const patience = Math.max(10, (11.5 + qty * 4.6 - (state.level - 1) * 0.9) * base.patience);
    state.customer = {
      ...base,
      x: 1070,
      state: 'walk',
      timer: 0,
      blink: 0,
      expr: 'happy',
      patience,
      max: patience,
      line: pick(base.lines),
    };
    state.order = {
      dish,
      qty,
      served: 0,
      tray: shuffle(dish.steps),
    };
    state.plate = [];
    setHint(`${base.name}: ${dish.name}${qty > 1 ? ` ${qty}개` : ''} 주문이에요!`, 2.6);
    announce(`${base.name} 손님이 ${dish.name}${qty > 1 ? ` ${qty}개를` : '을'} 주문했어요. ${base.trait}.`);
  };

  /* ── 흐름 ─────────────────────────────────────────────── */

  const resetRun = () => {
    state.time = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hearts = 3;
    state.served = 0;
    state.level = 1;
    state.fever = 0;
    state.feverTime = 0;
    state.shake = 0;
    state.flash = 0;
    state.customer = null;
    state.order = null;
    state.plate = [];
    state.flying = [];
    state.banner = null;
    state.spawnTimer = 0.6;
    state.bookNew = [];
    state.stats = { perfect: 0, golden: 0, burnt: 0 };
    state.hoverPan = -1;
    state.hoverTile = -1;
    state.levelBanner = 0;
    resetPans();
    particles.reset();
    floaters.reset();
    syncHud();
  };

  const startRun = () => {
    sound.unlock();
    sound.click();
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.startMusic('shop');
    sound.setRate(1);
    setHint('빈 팬을 눌러 반죽을 부어요', 3.2);
    announce('영업을 시작해요. 빈 팬을 눌러 반죽을 붓고, 주문 재료를 순서대로 올린 뒤 노란 구간에서 뒤집어요.');
  };

  const rankOf = (score) => {
    if (score >= 5000) return 'S';
    if (score >= 3400) return 'A';
    if (score >= 2000) return 'B';
    if (score >= 900) return 'C';
    return 'D';
  };

  const gameOver = () => {
    state.phase = 'over';
    sound.stopMusic();
    sound.plop();
    if (state.score > state.best) {
      state.best = state.score;
      writeNumber(BEST_KEY, state.best);
    }
    if (ui.finalScore) ui.finalScore.textContent = state.score.toLocaleString('ko-KR');
    if (ui.finalBest) ui.finalBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.finalCombo) ui.finalCombo.textContent = String(state.maxCombo);
    if (ui.finalServed) ui.finalServed.textContent = String(state.served);
    if (ui.finalRank) ui.finalRank.textContent = rankOf(state.score);
    if (ui.finalBook) ui.finalBook.textContent = `${state.book.length}/${MENU.length}`;
    syncHud();
    showPanel('over');
    announce(`영업 종료! ${state.score}점, 손님 ${state.served}명을 모셨어요.`);
  };

  const pause = () => {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    showPanel('pause');
    sound.stopMusic();
  };

  const resume = () => {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    showPanel(null);
    sound.startMusic('shop');
    sound.setRate(state.feverTime > 0 ? 1.16 : 1);
  };

  const togglePause = () => {
    if (state.phase === 'playing') pause();
    else if (state.phase === 'paused') resume();
  };

  const toggleSound = () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    if (!sound.muted && state.phase === 'playing') sound.startMusic('shop');
    syncHud();
  };

  /* ── 반죽 · 토핑 ──────────────────────────────────────── */

  const activeDoughPan = () => state.pans.find((pan) => pan.i < panCount() && pan.state === 'dough');

  const startFront = (pan) => {
    pan.state = 'bakeFront';
    pan.side = 'front';
    pan.temp = 0;
    pan.wobble = 1;
    setHint('노란 구간에서 팬을 눌러 뒤집어요', 2.4);
    announce('앞면을 굽고 있어요. 노란 구간에서 팬을 누르면 뒤집혀요.');
  };

  const pourDough = (index) => {
    if (state.phase !== 'playing' || !state.order) return false;
    const pan =
      index >= 0 ? state.pans[index] : state.pans.find((item) => item.i < panCount() && item.state === 'idle');
    if (!pan || pan.i >= panCount()) return false;
    if (pan.state === 'burnt') {
      setHint('탄 팬은 먼저 버려야 해요', 2);
      chefSay('panic', 0.8);
      return false;
    }
    if (pan.state !== 'idle') {
      if (pan.state === 'dough') setHint('토핑을 올려 주세요', 1.6);
      return false;
    }
    pan.state = 'dough';
    pan.dishId = state.order.dish.id;
    pan.steps = [...state.order.dish.steps];
    pan.stepIndex = 0;
    pan.front = 0;
    pan.back = 0;
    pan.quality = null;
    pan.golden = false;
    pan.temp = 0;
    pan.wobble = 1;
    pan.flipT = 0;
    pan.popT = 0;
    sound.plop();
    particles.burst(pan.x, pan.y - 4, {
      count: 6,
      colors: ['#F6E4BE', '#FFF3DC', '#E2C79A'],
      speed: 80,
      size: 3,
      kind: 'confetti',
      gravity: 420,
      life: 0.45,
    });
    if (pan.steps.length === 0) startFront(pan);
    else setHint('주문 재료를 순서대로 올려요', 2);
    return true;
  };

  /** 토핑 타일 선택 — 테스트와 키보드가 같은 함수를 부릅니다. */
  const chooseIngredient = (id) => {
    if (state.phase !== 'playing' || !state.order) return false;
    const pan = activeDoughPan();
    if (!pan) {
      if (state.order.dish.steps.length) {
        if (state.customer?.state === 'wait') {
          state.customer.patience = Math.max(0.2, state.customer.patience - 1);
        }
        setHint('반죽 먼저! 빈 팬을 눌러요', 1.8);
        chefSay('panic', 0.7);
        sound.splat();
      }
      return false;
    }
    const want = pan.steps[pan.stepIndex];
    if (id !== want) {
      if (state.customer?.state === 'wait') {
        state.customer.patience = Math.max(0.2, state.customer.patience - 1);
      }
      pan.wobble = 0.6;
      state.shake = 0.7;
      sound.splat();
      toastFor('순서가 달라요!', '#C2554C');
      setHint('주문 카드의 순서를 확인해요', 1.8);
      announce('토핑 순서가 달라요. 주문 카드를 확인해 주세요.');
      return false;
    }

    pan.stepIndex += 1;
    pan.wobble = 0.5;
    sound.pop();
    const info = INGREDIENT_INFO[id];
    particles.burst(pan.x + rand(-12, 12), pan.y - 10, {
      count: 5,
      colors: [info.color, '#FFF6E4'],
      speed: 100,
      size: 3.2,
      kind: 'confetti',
      gravity: 320,
      life: 0.45,
    });
    if (pan.stepIndex >= pan.steps.length) startFront(pan);
    return true;
  };

  /* ── 굽기 판정 ───────────────────────────────────────── */

  const burnPan = (pan) => {
    if (pan.state !== 'bakeFront' && pan.state !== 'bakeBack') return;
    pan.state = 'burnt';
    pan.temp = 100;
    pan.smoke = 1;
    pan.wobble = 1;
    state.combo = 0;
    syncHud();
    rememberDish('burnt-bread');
    state.stats.burnt += 1;
    sound.miss();
    sound.noise(0.3, { gain: 0.07, frequency: 700 });
    state.shake = 1;
    chefSay('panic', 1.2);
    toastFor('탔어요!', '#8C4A22', 1.4);
    setHint('탄 팬을 눌러 버리면 다시 쓸 수 있어요', 2.6);
    announce('빵이 탔어요. 탄 팬을 눌러 버려야 다시 쓸 수 있어요.');
    for (let i = 0; i < 7; i += 1) {
      particles.add({
        x: pan.x + rand(-24, 24),
        y: pan.y - rand(4, 22),
        vx: rand(-26, 26),
        vy: rand(-80, -30),
        gravity: -18,
        size: rand(2.4, 4.2),
        kind: 'confetti',
        color: pick(['#5E534C', '#7A6E66', '#423A34']),
        life: rand(0.7, 1.2),
        drag: 0.96,
      });
    }
  };

  const finishDish = (pan) => {
    if (sideScore(pan.front) <= 0 || sideScore(pan.back) <= 0) {
      pan.state = 'bakeBack';
      burnPan(pan);
      return;
    }
    const bothPerfect = sideScore(pan.front) === 2 && sideScore(pan.back) === 2;
    pan.state = 'done';
    pan.popT = 0;
    if (bothPerfect) {
      pan.dishId = 'golden-bread';
      pan.quality = 'perfect';
      pan.golden = true;
      rememberDish('golden-bread');
      state.stats.golden += 1;
      state.stats.perfect += 1;
      sound.perfect();
      chefSay('joy', 1.3);
      toastFor('황금특제빵!', '#D9962F', 1.8);
      particles.burst(pan.x, pan.y - 22, {
        count: 9,
        colors: ['#FFD25E', '#FFE9A6', '#FFFDF7'],
        speed: 130,
        size: 3.4,
        gravity: 70,
        kind: 'star',
      });
      state.flash = 0.5;
    } else {
      pan.quality = 'slight';
      rememberDish(pan.dishId);
      sound.good();
      chefSay('sad', 1);
      toastFor('살짝 탔지만 완성!', '#B26A4E', 1.4);
    }
    setHint('완성! 팬을 눌러 접시에 담아요', 2.4);
    announce(bothPerfect ? '완벽한 양면 굽기! 황금특제빵이 나왔어요.' : '요리가 완성됐어요. 팬을 눌러 접시에 담아요.');
  };

  /** 팬을 눌렀을 때의 판정 — 앞면이면 뒤집기, 뒷면이면 꺼내기. */
  const lockTiming = (pan) => {
    if (!pan || (pan.state !== 'bakeFront' && pan.state !== 'bakeBack')) return null;
    const zone = goldenZone(pan.side);
    const temp = pan.temp;
    let result;
    if (temp >= zone.lo && temp <= zone.hi) result = 'perfect';
    else if (temp < zone.lo - 24) result = 'under';
    else result = 'slight';

    if (pan.side === 'front') {
      pan.front = result;
      sound.noise(0.12, { gain: 0.06, frequency: 2600 });
      sound.tone(result === 'perfect' ? 620 : 420, 0.1, { type: 'triangle', gain: 0.08, slideTo: 760 });
      pan.side = 'back';
      pan.state = 'bakeBack';
      pan.temp = 0;
      pan.wobble = 1;
      pan.flipT = 0.26;
      if (result === 'perfect') {
        toastFor('앞면 완벽!', '#3E9B72');
        particles.burst(pan.x, pan.y - 16, {
          count: 7,
          colors: ['#FFD25E', '#FFF3D2'],
          speed: 110,
          size: 3,
          kind: 'star',
          gravity: 200,
        });
      } else {
        toastFor(result === 'under' ? '덜 익었어요…' : '살짝 탔어요…', '#B26A4E');
      }
      setHint('뒷면도 노란 구간에서 꺼내요', 2.2);
      announce(`${result === 'perfect' ? '앞면을 완벽하게 구웠어요.' : '앞면이 조금 아쉬워요.'} 이제 뒷면을 구워요.`);
      return result;
    }

    pan.back = result;
    sound.click();
    if (result === 'perfect') toastFor('뒷면 완벽!', '#3E9B72');
    else toastFor(result === 'under' ? '덜 익었어요…' : '살짝 탔어요…', '#B26A4E');
    finishDish(pan);
    return result;
  };

  /* ── 접시 · 서빙 ──────────────────────────────────────── */

  const discardPan = (pan) => {
    if (!pan || pan.state !== 'burnt') return false;
    sound.plop();
    particles.burst(pan.x, pan.y - 8, {
      count: 8,
      colors: ['#6E625B', '#8A7E76'],
      speed: 120,
      size: 4,
      kind: 'confetti',
      gravity: 260,
    });
    toastFor('버렸어요', '#8C6A5C');
    state.pans[pan.i] = makePan(pan.i);
    return true;
  };

  const moveToPlate = (pan) => {
    if (!pan || pan.state !== 'done') return false;
    if (state.plate.length >= 3) {
      setHint('접시가 가득 찼어요. 먼저 손님에게 내요', 2);
      return false;
    }
    state.plate.push({ dishId: pan.dishId, quality: pan.quality, golden: Boolean(pan.golden) });
    state.flying.push({
      dishId: pan.dishId,
      fromX: pan.x,
      fromY: pan.y - 46,
      toX: LAYOUT.plate.x + (state.plate.length - 1) * 30,
      toY: LAYOUT.plate.y,
      t: 0,
      dur: 0.36,
    });
    sound.click();
    state.pans[pan.i] = makePan(pan.i);
    setHint('접시를 눌러 손님에게 내요', 1.8);
    return true;
  };

  const addFever = (amount) => {
    if (state.feverTime > 0) return;
    state.fever = clamp(state.fever + amount, 0, 100);
    if (state.fever >= 100) {
      state.fever = 0;
      state.feverTime = 8;
      sound.fever();
      sound.setRate(1.16);
      state.banner = { text: '피버 타임!', sub: '8초 동안 점수 두 배 · 불이 천천히 올라요', t: 2.4, max: 2.4 };
      announce('피버 타임! 8초 동안 점수가 두 배예요.');
    }
  };

  const serve = () => {
    if (state.phase !== 'playing' || !state.order) return 0;
    const customer = state.customer;
    if (!customer || customer.state !== 'wait') {
      setHint('아직 손님이 자리에 없어요', 1.4);
      return 0;
    }
    if (!state.plate.length) {
      setHint('접시가 비었어요. 먼저 요리를 완성해요', 1.6);
      return 0;
    }
    const order = state.order;
    let paid = 0;
    let count = 0;
    const dishes = [...state.plate];
    state.plate = [];
    dishes.forEach((dish) => {
      if (order.served >= order.qty) {
        floaterAt('아까워요…', customer.x - 40, 430, '#8C6A5C', 16);
        return;
      }
      order.served += 1;
      count += 1;
      const qualityMult = dish.quality === 'perfect' ? 1.25 : 0.7;
      const goldenMult = dish.golden ? 1.2 : 1;
      const comboMult = 1 + Math.min(state.combo, 40) * 0.04;
      const feverMult = state.feverTime > 0 ? 2 : 1;
      const tipMult = customer.patience / customer.max >= 0.5 ? customer.tip : 1;
      const base = order.dish.value ?? 140;
      const pay = Math.max(
        40,
        Math.round((base * qualityMult * goldenMult * comboMult * feverMult * tipMult) / 10) * 10
      );
      state.score += pay;
      paid += pay;
      state.served += 1;
      state.combo += 1;
      if (dish.quality === 'perfect' && customer.id === 'kkot') state.combo += 2;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      if (state.score > state.best) {
        state.best = state.score;
        writeNumber(BEST_KEY, state.best);
      }
      if (dish.quality === 'perfect') {
        state.stats.perfect += 1;
        addFever(25);
        particles.burst(customer.x, customer.feet - 120, {
          count: 12,
          colors: ['#F497A4', '#FFFDF7', '#FFD25E'],
          speed: 130,
          size: 4.4,
          gravity: 120,
          kind: 'heart',
        });
      } else {
        addFever(12);
        if (customer.id === 'navi') {
          customer.patience = Math.max(0.1, customer.patience - 2);
          floaterAt('나비: 살짝 탔잖아…', customer.x - 30, customer.feet - 210, '#B26A4E', 15);
        }
      }
      floaters.add(`+${pay.toLocaleString('ko-KR')}`, customer.x - 20, customer.feet - 150, {
        color: dish.quality === 'perfect' ? '#D9962F' : '#8C6A5C',
        size: 26,
      });
      state.flying.push({
        dishId: dish.dishId,
        fromX: LAYOUT.plate.x,
        fromY: LAYOUT.plate.y - 20,
        toX: customer.x - 24,
        toY: customer.feet - 122,
        t: 0,
        dur: 0.3,
      });
    });

    if (count === 0) {
      setHint('이미 주문만큼 냈어요. 다음 손님을 기다려요', 1.8);
      return 0;
    }

    sound.coin();
    window.setTimeout(() => sound.coin(), 110);
    if (state.combo >= 2) floaterAt(`${state.combo} 콤보!`, customer.x - 40, customer.feet - 182, '#8A6BC4', 18);
    syncHud();

    if (order.served >= order.qty) {
      customer.state = 'eat';
      customer.timer = 1.15;
      customer.expr = 'joy';
      customer.patience = customer.max;
      const nextLevel = Math.min(5, 1 + Math.floor(state.served / 4));
      if (nextLevel > state.level) {
        state.level = nextLevel;
        state.levelBanner = 2.4;
        sound.power();
        particles.confetti(W / 2, 260, 26);
        announce(`Lv.${state.level}! 팬 ${panCount()}개를 쓸 수 있어요.`);
      }
    }
    announce(`${paid.toLocaleString('ko-KR')}냥 받았어요. 지금 ${state.score.toLocaleString('ko-KR')}점.`);
    return paid;
  };

  const finishOrder = () => {
    state.customer.state = 'leave';
    state.customer.timer = 0;
    state.order = null;
    state.spawnTimer = 0.7;
    state.plate = [];
    state.pans.forEach((pan, index) => {
      if (pan.state !== 'idle') state.pans[index] = makePan(index);
    });
  };

  const failCustomer = () => {
    const customer = state.customer;
    if (!customer) return;
    state.hearts -= 1;
    state.combo = 0;
    state.shake = 1.2;
    customer.expr = 'sad';
    customer.state = 'leave';
    customer.timer = 0;
    sound.hurt();
    chefSay('sad', 1.4);
    toastFor('손님이 나갔어요…', '#C2554C', 1.5);
    announce(`손님이 기다리다 나갔어요. 남은 하트 ${state.hearts}개.`);
    state.order = null;
    state.plate = [];
    state.pans.forEach((pan, index) => {
      if (pan.state !== 'idle') state.pans[index] = makePan(index);
    });
    state.spawnTimer = 1.1;
    syncHud();
    if (state.hearts <= 0) window.setTimeout(gameOver, 650);
  };

  /* ── 업데이트 ─────────────────────────────────────────── */

  const updatePans = (dt) => {
    state.pans.forEach((pan) => {
      if (pan.i >= panCount()) return;
      pan.wobble = Math.max(0, pan.wobble - dt * 2.4);
      pan.popT += dt;
      if (pan.flipT > 0) pan.flipT = Math.max(0, pan.flipT - dt);
      if (pan.state === 'bakeFront' || pan.state === 'bakeBack') {
        pan.temp = Math.min(100, pan.temp + (dt / bakeTime()) * 100);
        if (pan.temp >= 90) burnPan(pan);
      }
    });
  };

  const update = (dt) => {
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);
    if (state.banner) {
      state.banner.t -= dt;
      if (state.banner.t <= 0) state.banner = null;
    }
    if (state.levelBanner > 0) state.levelBanner -= dt;
    if (state.hintT > 0) state.hintT -= dt;
    if (state.toast) {
      state.toast.t -= dt;
      if (state.toast.t <= 0) state.toast = null;
    }
    if (state.chefMood) {
      state.chefMood.t -= dt;
      if (state.chefMood.t <= 0) state.chefMood = null;
    }
    state.nextBlink -= dt;
    if (state.nextBlink <= 0) {
      state.blink = 1;
      state.nextBlink = rand(2.2, 4.6);
    }
    if (state.blink > 0) state.blink = Math.max(0, state.blink - dt * 4);

    particles.update(dt);
    floaters.update(dt);
    state.flying.forEach((fly) => {
      fly.t += dt / fly.dur;
    });
    state.flying = state.flying.filter((fly) => fly.t < 1);

    if (state.feverTime > 0) {
      const before = state.feverTime;
      state.feverTime = Math.max(0, state.feverTime - dt);
      if (before > 0 && state.feverTime === 0) {
        sound.setRate(1);
        setHint('피버 타임이 끝났어요', 2);
      }
      if (chance(dt * 18)) {
        particles.add({
          x: rand(0, W),
          y: -10,
          vy: rand(70, 150),
          vx: rand(-24, 24),
          size: rand(3, 6),
          color: pick(['#FFD25E', '#FFE9A6', '#FFFDF7', '#F497A4']),
          kind: pick(['star', 'confetti', 'dot']),
          life: rand(2, 3.2),
          gravity: 20,
          spin: rand(-4, 4),
        });
      }
    }

    if (state.phase !== 'playing') return;

    updatePans(dt);

    const customer = state.customer;
    if (customer) {
      if (customer.state === 'walk') {
        customer.x = lerp(customer.x, LAYOUT.customer.x, 1 - Math.pow(0.0018, dt));
        if (Math.abs(customer.x - LAYOUT.customer.x) < 2) {
          customer.x = LAYOUT.customer.x;
          customer.state = 'wait';
          announce(`${customer.name} 손님이 기다리고 있어요. ${customer.trait}.`);
        }
      } else if (customer.state === 'wait') {
        customer.patience -= dt;
        if (customer.patience <= 0) failCustomer();
      } else if (customer.state === 'eat') {
        customer.timer -= dt;
        if (customer.timer <= 0) finishOrder();
      } else if (customer.state === 'leave') {
        customer.x += dt * 420;
        if (customer.x > 1140) state.customer = null;
      }
    } else {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.hearts > 0) spawnCustomer();
    }
  };

  const updateIdle = (dt) => {
    state.time += dt;
    particles.update(dt);
    floaters.update(dt);
    state.nextBlink -= dt;
    if (state.nextBlink <= 0) {
      state.blink = 1;
      state.nextBlink = rand(2.2, 4.6);
    }
    if (state.blink > 0) state.blink = Math.max(0, state.blink - dt * 4);
  };

  /* ── 그림 ─────────────────────────────────────────────── */

  const art = {
    snackBg: null,
    pan: null,
    plate: null,
    pot: null,
    charChef: null,
    charQuokka: null,
    charBunny: null,
    charCat: null,
    charBear: null,
  };
  const CHAR_ART = { quokka: 'charQuokka', bunny: 'charBunny', cat: 'charCat', bear: 'charBear' };
  const dishes = {};
  const items = {};
  // 팬 안 요리(반죽·앞면·뒷면·완성·황금·탄)와 반죽 통 — scripts/build-snack-panfood.py 가 만든 도트 스프라이트
  const panFood = {};
  const panFoodFiles = {
    dough: 'pan-dough',
    frontA: 'pan-front-a',
    frontB: 'pan-front-b',
    back: 'pan-back',
    done: 'pan-done',
    golden: 'pan-golden',
    burnt: 'pan-burnt',
  };
  Object.entries(panFoodFiles).forEach(([key, file]) => {
    loadImage(assetUrl(`game-assets/snack-v2/${file}.png`)).then((image) => {
      panFood[key] = image;
    });
  });
  loadImage(assetUrl('game-assets/snack-v2/dough-pot.png')).then((image) => {
    art.pot = image;
  });

  loadArt(['snackBg', 'pan', 'plate', 'charChef', 'charQuokka', 'charBunny', 'charCat', 'charBear']).then((loaded) => Object.assign(art, loaded));
  loadItems(['tangerine', 'cream', 'matcha', 'strawberry', 'butter', 'choco']).then((loaded) =>
    Object.assign(items, loaded)
  );
  loadDishSprites().then((loaded) => Object.assign(dishes, loaded));

  const dishImage = (id) => dishes[id] ?? null;

  const paintIngredient = (id, x, y, size) => {
    if (drawItem(ctx, items[id], x, y, size)) return;
    pixelBall(ctx, x, y, size * 0.34, {
      light: INGREDIENT_INFO[id]?.color ?? '#FFD98E',
      dark: INGREDIENT_INFO[id]?.dark ?? '#D9A63E',
      line: '#7A4A2A',
    });
  };

  /** 요리 스프라이트 — 원본(약 300px)을 작게 줄여 그립니다. 줄일 때는 보간을 켭니다. */
  const drawDishSprite = (id, x, y, height, options = {}) => {
    const image = dishImage(id);
    if (!image) {
      ctx.save();
      ctx.fillStyle = '#E9CFA8';
      ctx.beginPath();
      ctx.ellipse(x, y, height * 0.42, height * 0.22, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      return false;
    }
    const { anchor = 'center', alpha = 1 } = options;
    const width = image.width * (height / image.height);
    const top = anchor === 'bottom' ? -height : -height / 2;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, x - width / 2, y + top, width, height);
    ctx.restore();
    return true;
  };

  /** 크림색 도트 카드 — 시안의 점 박힌 카드 + 안쪽 점선 테두리 */
  const creamCard = (x, y, w, h, opts = {}) => {
    const { fill = '#FFF9EC', line = '#6B4F45', radius = 6, border = 3, drop = 6, dashed = true } = opts;
    pixelPanel(ctx, x, y, w, h, { fill, line, radius, border, drop, inner: null });
    ctx.save();
    pixelRect(ctx, x + border, y + border, w - border * 2, h - border * 2, Math.max(2, radius - 2));
    ctx.clip();
    ctx.fillStyle = 'rgba(150, 118, 90, 0.16)';
    const step = 9;
    let row = 0;
    for (let gy = y + 5; gy < y + h; gy += step) {
      for (let gx = x + 5 + (row % 2 === 0 ? 0 : 4); gx < x + w; gx += step) {
        ctx.fillRect(gx, gy, 1.6, 1.6);
      }
      row += 1;
    }
    if (dashed) {
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(150, 116, 86, 0.42)';
      pixelRect(ctx, x + 8, y + 8, w - 16, h - 16, 3);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  };

  const drawBackground = () => {
    if (art.snackBg) {
      ctx.drawImage(art.snackBg, 0, 0, W, H);
    } else {
      const wall = ctx.createLinearGradient(0, 0, 0, H);
      wall.addColorStop(0, '#FFEBD2');
      wall.addColorStop(0.7, '#F7D9BC');
      wall.addColorStop(1, '#E1B58D');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, W, H);
    }
  };

  /** 카운터 앞판 다시 그리기 — 카운터 뒤(안쪽)에 선 셰프·손님의 허리를 가립니다. */
  const drawCounterMask = () => {
    if (art.snackBg) {
      ctx.drawImage(
        art.snackBg,
        0,
        COUNTER.back,
        W,
        H - COUNTER.back,
        0,
        COUNTER.back,
        W,
        H - COUNTER.back
      );
      return;
    }
    ctx.fillStyle = '#8A4B33';
    ctx.fillRect(0, COUNTER.back, W, H - COUNTER.back);
  };

  const drawPixelHeart = (x, y, size, color, outline = 'rgba(107, 79, 69, 0.55)') => {
    const u = size / 4;
    const shape = (ox, oy, uu, tone) => {
      ctx.fillStyle = tone;
      ctx.fillRect(ox - uu * 1.6, oy - uu * 1.2, uu * 1.2, uu * 1.2);
      ctx.fillRect(ox + uu * 0.4, oy - uu * 1.2, uu * 1.2, uu * 1.2);
      ctx.fillRect(ox - uu * 1.9, oy - uu * 0.2, uu * 3.8, uu * 1.3);
      ctx.fillRect(ox - uu * 1.3, oy + uu * 1.1, uu * 2.6, uu * 0.7);
      ctx.fillRect(ox - uu * 0.4, oy + uu * 1.8, uu * 0.8, uu * 0.4);
    };
    ctx.save();
    // 외곽선
    shape(x, y, u * 1.16, outline);
    shape(x, y, u, color);
    // 하이라이트
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x - u * 1.1, y - u * 0.7, u * 0.7, u * 0.7);
    ctx.restore();
  };

  const drawScoreCard = () => {
    const card = LAYOUT.score;
    creamCard(card.x, card.y, card.w, card.h);
    pixelText(ctx, '점수', card.x + 16, card.y + 40, { size: 13, color: '#8C6A5C' });
    pixelText(ctx, state.score.toLocaleString('ko-KR'), card.x + card.w - 15, card.y + 74, {
      size: state.score >= 10000 ? 21 : 25,
      color: '#4A3529',
      align: 'right',
    });
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(140, 106, 92, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(card.x + 14, card.y + 96);
    ctx.lineTo(card.x + card.w - 14, card.y + 96);
    ctx.stroke();
    ctx.restore();
    pixelText(ctx, '콤보', card.x + 16, card.y + 126, { size: 13, color: '#8C6A5C' });
    pixelText(ctx, String(state.combo).padStart(3, '0'), card.x + card.w - 15, card.y + 158, {
      size: 25,
      color: state.combo >= 5 ? '#C87A2A' : '#4A3529',
      align: 'right',
    });

    // 하트는 카드 밖으로 — 카드 아래 한 줄로 넓게 떨어뜨려 담백하게
    const hearts = LAYOUT.hearts;
    // 하트는 카드 밖 — 창가 꽃무늬에 묻히지 않게 얇은 크림 태그 위에 얹습니다.
    pixelPanel(ctx, hearts.x - 12, hearts.y - 13, hearts.gap * 2 + 40, 28, {
      fill: 'rgba(255, 249, 236, 0.94)',
      line: 'rgba(107, 79, 69, 0.8)',
      radius: 5,
      border: 2,
      drop: 2,
      inner: null,
    });
    for (let i = 0; i < 3; i += 1) {
      const hx = hearts.x + 6 + i * hearts.gap;
      if (i < state.hearts) {
        drawPixelHeart(hx, hearts.y, hearts.size, '#E2607A');
      } else {
        drawPixelHeart(hx, hearts.y, hearts.size, 'rgba(140, 108, 88, 0.35)');
      }
    }

    if (state.feverTime > 0) {
      const ratio = clamp(state.feverTime / 8);
      creamCard(card.x, card.y + card.h + 56, 132, 26, { fill: '#FFF1DC', dashed: false, drop: 3 });
      pixelText(ctx, 'FEVER ×2', card.x + 10, card.y + card.h + 73, { size: 11.5, color: '#C8742A' });
      ctx.fillStyle = 'rgba(200, 116, 42, 0.85)';
      ctx.fillRect(card.x + 72, card.y + card.h + 67, 50 * ratio, 6);
    }
  };

  const orderProgress = () => {
    const order = state.order;
    if (!order || !order.dish.steps.length) return 0;
    const pans = state.pans.filter((pan) => pan.i < panCount() && pan.dishId === order.dish.id);
    return pans.reduce((best, pan) => {
      const value = pan.state === 'dough' ? pan.stepIndex : pan.state === 'idle' ? 0 : order.dish.steps.length;
      return Math.max(best, value);
    }, 0);
  };

  const drawOrderCard = () => {
    const card = LAYOUT.order;
    creamCard(card.x, card.y, card.w, card.h);
    const customer = state.customer;
    const order = state.order;
    const name = customer?.name ?? '기다리는 중';
    pixelText(ctx, `주문 · ${name}`, card.x + card.w / 2, card.y + 40, { size: 16, color: '#4A3529', align: 'center' });

    if (!order) {
      pixelText(ctx, '다음 손님을 기다려요', card.x + card.w / 2, card.y + 120, {
        size: 14,
        color: '#9A806E',
        align: 'center',
      });
      return;
    }
    pixelText(ctx, order.dish.name, card.x + card.w / 2, card.y + 86, { size: 23, color: '#B4653F', align: 'center' });

    const steps = order.dish.steps;
    const tile = 62;
    const gap = 16;
    const total = steps.length ? steps.length * tile + (steps.length - 1) * gap : tile;
    const startX = card.x + card.w / 2 - total / 2 + tile / 2;
    const added = orderProgress();
    steps.forEach((id, index) => {
      const cx = startX + index * (tile + gap);
      const cy = card.y + 140;
      const done = index < added;
      pixelPanel(ctx, cx - tile / 2, cy - tile / 2, tile, tile, {
        fill: done ? '#EAF5EC' : '#FFF6E4',
        line: done ? '#4E9B78' : '#B08A6A',
        radius: 6,
        border: 3,
        drop: 3,
        inner: null,
      });
      ctx.save();
      ctx.globalAlpha = done ? 0.5 : 1;
      paintIngredient(id, cx, cy + 2, 44);
      ctx.restore();
      pixelText(ctx, String(index + 1), cx - tile / 2 + 8, cy - tile / 2 + 16, { size: 11, color: '#A08268' });
      if (done) {
        ctx.save();
        ctx.strokeStyle = '#4E9B78';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy + 6);
        ctx.lineTo(cx + 16, cy + 13);
        ctx.lineTo(cx + 27, cy - 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    pixelText(ctx, `★ ${order.dish.hint}`, card.x + card.w / 2, card.y + 208, {
      size: 11.5,
      color: '#8C6A5C',
      align: 'center',
    });

    if (order.qty > 1) {
      pixelText(ctx, `${order.served}/${order.qty}`, card.x + card.w - 18, card.y + 40, {
        size: 15,
        color: '#C08A3E',
        align: 'right',
      });
    }
    if (!steps.length) {
      pixelText(ctx, '양면을 모두 완벽하게 구워요', card.x + card.w / 2, card.y + 140, {
        size: 12.5,
        color: '#9A806E',
        align: 'center',
      });
    }
  };

  /** 재료 트레이 — 카운터 왼쪽 나무판 위에 한 줄로 놓인 재료 타일 */
  const traySlots = () => {
    const order = state.order;
    if (!order || !order.tray.length) return [];
    const total = order.tray.length * TILE.w + (order.tray.length - 1) * TILE.gap;
    const startX = LAYOUT.tray.x;
    return order.tray.map((id, index) => ({
      id,
      x: startX + index * (TILE.w + TILE.gap),
      y: LAYOUT.tray.y,
      w: total,
    }));
  };

  const drawTray = () => {
    const slots = traySlots();
    const waiting = Boolean(activeDoughPan());
    slots.forEach((slot, index) => {
      const hovered = state.hoverTile === index;
      const lift = hovered ? 3 : 0;
      ctx.save();
      ctx.fillStyle = 'rgba(96, 54, 26, 0.2)';
      ctx.beginPath();
      ctx.ellipse(slot.x + TILE.w / 2, slot.y + TILE.h + 3 - lift, TILE.w * 0.52, 4.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      pixelPanel(ctx, slot.x, slot.y - lift, TILE.w, TILE.h, {
        fill: hovered ? '#FFF1D6' : '#FBEFD6',
        line: hovered ? '#D08A3A' : '#B08A62',
        radius: 5,
        border: hovered ? 3 : 2,
        drop: 2,
        inner: null,
      });
      paintIngredient(slot.id, slot.x + TILE.w / 2, slot.y + TILE.h / 2 + 1 - lift, 30);
      if (waiting) {
        ctx.save();
        ctx.globalAlpha = 0.3 + Math.sin(state.time * 6 + index) * 0.16;
        ctx.strokeStyle = '#FFE08A';
        ctx.lineWidth = 2;
        pixelRect(ctx, slot.x - 3, slot.y - 3 - lift, TILE.w + 6, TILE.h + 6, 7);
        ctx.stroke();
        ctx.restore();
      }
    });
  };

  const drawBookButton = () => {
    const btn = LAYOUT.book;
    const lift = state.hoverBook ? 1 : 0;
    pixelPanel(ctx, btn.x, btn.y - lift, btn.w, btn.h, {
      fill: state.hoverBook ? '#FFF3DC' : '#FFF9EC',
      line: '#6B4F45',
      radius: 4,
      border: 2,
      drop: 2,
      inner: null,
    });
    pixelText(ctx, `도감 ${state.book.length}/${MENU.length}`, btn.x + btn.w / 2, btn.y + 14 - lift, {
      size: 11,
      color: '#6B4F45',
      align: 'center',
    });
  };

  /** 팬 크기 — 시안에서 잘라 낸 스프라이트(213×147)를 146폭으로 그립니다 */
  const panMetrics = () => {
    const image = art.pan;
    const w = PAN_ART.w;
    const h = image ? (w * image.height) / image.width : w * 0.69;
    return {
      w,
      h,
      ax: w * PAN_ART.ax,
      ay: h * PAN_ART.ay,
      // 팬 안쪽 바닥(밝은 원)의 중심·반지름 — pan-empty.png 실측
      cx: w * 0.516,
      cy: h * 0.352,
      rx: w * 0.362,
      ry: h * 0.168,
    };
  };

  /** 지금 팬에 들어 있는 요리 스프라이트 */
  const panFoodSprite = (pan) => {
    if (pan.state === 'dough') return panFood.dough;
    if (pan.state === 'bakeFront') return panFood.frontA;
    if (pan.state === 'bakeBack') return panFood.back;
    if (pan.state === 'done') return pan.golden ? panFood.golden : panFood.done;
    if (pan.state === 'burnt') return panFood.burnt;
    return null;
  };

  /* ── 김·연기 — 동그라미 대신 픽셀 덩어리로 그립니다 ───────── */

  const PUFF = [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 1, 1, 1, 0],
    [0, 0, 1, 0, 0],
  ];

  const drawPuff = (x, y, unit, color, alpha) => {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    for (let r = 0; r < PUFF.length; r += 1) {
      for (let c = 0; c < PUFF[r].length; c += 1) {
        if (PUFF[r][c]) {
          ctx.fillRect(Math.round(x + (c - 2) * unit), Math.round(y + (r - 2.5) * unit), Math.ceil(unit), Math.ceil(unit));
        }
      }
    }
    ctx.restore();
  };

  const drawSteam = (cx, baseY, spread, t, strength) => {
    if (strength <= 0.02) return;
    for (let i = 0; i < 5; i += 1) {
      const phase = (t * 0.4 + i / 5) % 1;
      const alpha = Math.sin(phase * Math.PI) * 0.95 * strength;
      const y = baseY - 6 - phase * 30;
      const x = cx + Math.sin(phase * 5.2 + i * 2.4) * spread * 0.3 + (i - 2) * spread * 0.22;
      drawPuff(x + 1.2, y + 1.6, 2.0 + phase * 1.4, '#E8DCC4', alpha * 0.3);
      drawPuff(x, y, 2.0 + phase * 1.4, '#FFFFFF', alpha * 0.92);
    }
  };

  const drawSmoke = (cx, baseY, spread, t) => {
    for (let i = 0; i < 3; i += 1) {
      const phase = (t * 0.3 + i / 3) % 1;
      const alpha = Math.sin(phase * Math.PI) * 0.4;
      const y = baseY - 4 - phase * 34;
      const x = cx + Math.sin(phase * 4.4 + i * 1.9) * spread * 0.32 + (i - 1) * spread * 0.3;
      drawPuff(x, y, 2.4 + phase * 1.6, '#7C7168', alpha * 0.85);
    }
  };

  /** 팬 한 개 — 시안의 무쇠 프라이팬 + 그 안의 도트 요리 */
  const drawPan = (pan, active) => {
    const { x, y } = pan;
    const m = panMetrics();
    const wob = Math.sin(pan.popT * 14) * pan.wobble * 2;
    const ox = x - m.ax;
    const oy = y - m.ay + wob;

    ctx.save();
    if (!active) ctx.globalAlpha = 0.32;

    // 카운터에 닿는 그림자
    ctx.save();
    ctx.globalAlpha *= 0.85;
    ctx.fillStyle = 'rgba(96, 54, 26, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 24, m.w * 0.42, m.w * 0.095, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (art.pan) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(art.pan, ox, oy, m.w, m.h);
      ctx.restore();
    }

    // ── 팬 안 요리 — 반죽·앞면·뒷면·완성·탄 빵 모두 도트 스프라이트 ──
    const cx = ox + m.cx;
    const cy = oy + m.cy;
    const heat = clamp(pan.temp / 100);
    const sprite = panFoodSprite(pan);

    if (sprite) {
      const fw = m.w * 0.62;
      const fh = fw * (sprite.height / sprite.width) * FOOD_FLATTEN;
      const base = cy + m.ry * 0.52;
      const flip = pan.flipT > 0 ? clamp(pan.flipT / 0.26) : 0;
      const squash = flip > 0 ? Math.fround(Math.abs(Math.cos((1 - flip) * Math.PI))) : 1;
      const pop = pan.state === 'done' ? 1 + Math.sin(pan.popT * 6) * 0.015 : 1;
      ctx.save();
      ctx.translate(cx, base);
      ctx.scale(pop, pop * Math.max(0.22, squash));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sprite, -fw / 2, -fh, fw, fh);
      // 익어 갈수록 노릇해지는 결 — 같은 실루엣의 진한 앞면을 겹쳐 바릅니다
      if (pan.state === 'bakeFront' && panFood.frontB) {
        const mix = clamp((pan.temp - 18) / 52);
        if (mix > 0) {
          ctx.globalAlpha = mix;
          ctx.drawImage(panFood.frontB, -fw / 2, -fh, fw, fh);
        }
      }
      ctx.restore();
    }

    // 올린 재료 — 반죽 위에 살짝 박혀 있게
    if (sprite && (pan.state === 'dough' || pan.state === 'bakeFront') && pan.stepIndex > 0) {
      const fw = m.w * 0.62;
      const fh = fw * (sprite.height / sprite.width) * FOOD_FLATTEN;
      const top = cy + m.ry * 0.52 - fh;
      const n = pan.steps.length;
      const spread = Math.min(26, fw * 0.3);
      pan.steps.slice(0, pan.stepIndex).forEach((id, index) => {
        const tx = cx + (index - (n - 1) / 2) * spread;
        const ty = top + fh * (0.48 + (index % 2) * 0.1);
        paintIngredient(id, tx, ty, 19);
      });
    }

    // 김 — 굽는 동안 은은하게, 완성되면 잔잔하게
    if (pan.state === 'bakeFront' || pan.state === 'bakeBack') {
      drawSteam(cx, cy - m.ry * 1.15, m.w * 0.62, state.time + pan.i * 1.7, 0.45 + heat * 0.55);
    } else if (pan.state === 'done') {
      drawSteam(cx, cy - m.ry * 1.15, m.w * 0.56, state.time + pan.i, 0.6);
    } else if (pan.state === 'burnt') {
      drawSmoke(cx, cy - m.ry * 1.05, m.w * 0.5, state.time + pan.i * 1.3);
    }

    // 황금 구간에 들어오면 팬 테두리 쪽에 작은 반짝이
    if (pan.state === 'bakeFront' || pan.state === 'bakeBack') {
      const zone = goldenZone(pan.side);
      if (pan.temp >= zone.lo && pan.temp <= zone.hi) {
        const tw = 0.5 + Math.sin(state.time * 9) * 0.5;
        pixelStar(ctx, cx - m.w * 0.34, cy + m.ry * 0.62, 5 + tw * 3, '#FFE9A6');
        pixelStar(ctx, cx + m.w * 0.35, cy + m.ry * 0.5, 4 + (1 - tw) * 2.4, '#FFF6D2');
      }
    }

    if (pan.state === 'done') {
      const tw = 0.55 + Math.sin(state.time * 5 + pan.i) * 0.45;
      ctx.save();
      ctx.globalAlpha = 0.75 + tw * 0.25;
      pixelStar(ctx, cx - m.w * 0.33, cy - m.ry * 0.9, 7 + tw * 3, '#FFE9A6');
      pixelStar(ctx, cx + m.w * 0.34, cy - m.ry * 0.4, 5 + tw * 2, '#FFF6D2');
      ctx.restore();
    }

    // 잠긴 팬 안내
    if (!active) {
      pixelText(ctx, `Lv.${pan.i + 1}`, x, y - m.w * 0.02, {
        size: 12,
        color: '#6B4F45',
        align: 'center',
        outline: 'rgba(255, 249, 236, 0.9)',
        outlineWidth: 4,
      });
    }
    ctx.restore();
  };

  const drawPans = () => {
    state.pans.forEach((pan, index) => {
      drawPan(pan, index < panCount());
      if (index >= panCount()) return;
      drawGauge(pan);
    });
  };

  /** 팬 아래 굽기 게이지 — 시안처럼 민트 알약 바 + 지금 온도 */
  const drawGauge = (pan) => {
    const g = LAYOUT.gauge;
    const x = pan.x - g.w / 2;
    const y = g.y;
    const baking = pan.state === 'bakeFront' || pan.state === 'bakeBack';
    const zone = goldenZone(pan.side);
    const label =
      pan.state === 'idle'
        ? '반죽'
        : pan.state === 'dough'
          ? '토핑'
          : pan.state === 'bakeFront'
            ? '뒤집기'
            : pan.state === 'bakeBack'
              ? '꺼내기'
              : pan.state === 'done'
                ? '접시로'
                : '버리기';

    // 알약 바탕 — 크림색 얇은 판
    ctx.save();
    pixelRect(ctx, x, y, g.w, g.h, g.h / 2);
    ctx.fillStyle = '#F6E7C8';
    ctx.fill();
    ctx.beginPath();
    pixelRect(ctx, x, y, g.w, g.h, g.h / 2);
    ctx.clip();
    ctx.fillStyle = baking ? 'rgba(140, 205, 164, 0.98)' : 'rgba(140, 205, 164, 0.72)';
    ctx.fillRect(x + (zone.lo / 100) * g.w, y, ((zone.hi - zone.lo) / 100) * g.w, g.h);
    ctx.fillStyle = 'rgba(206, 108, 82, 0.34)';
    ctx.fillRect(x + 0.9 * g.w, y, g.w * 0.1, g.h);
    if (baking) {
      const w = clamp(pan.temp / 100) * g.w;
      ctx.fillStyle = 'rgba(226, 122, 48, 0.26)';
      ctx.fillRect(x, y, w, g.h);
      ctx.fillStyle = '#FFFCF2';
      ctx.fillRect(x + w - 1.6, y - 1, 2.4, g.h + 2);
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(107, 79, 69, 0.62)';
    ctx.lineWidth = 1.2;
    pixelRect(ctx, x, y, g.w, g.h, g.h / 2);
    ctx.stroke();
    ctx.restore();

    // 상태 글자 — 게이지와 겹치지 않게 바로 아래에
    pixelText(ctx, label, pan.x, y + g.h + 11, {
      size: 9.5,
      color: pan.state === 'burnt' ? '#B23A34' : baking ? '#5B3A2A' : '#7A5B49',
      align: 'center',
      outline: 'rgba(255, 249, 236, 0.9)',
      outlineWidth: 2.2,
    });
  };

  /** 대상 위에 뜨는 픽셀 사각 브래킷 — 동그라미 대신 쓰는 선택 표시 */
  const pixelBrackets = (cx, cy, w, h, color = 'rgba(255, 224, 138, 0.9)') => {
    const u = 4;
    const x0 = Math.round(cx - w / 2);
    const x1 = Math.round(cx + w / 2);
    const y0 = Math.round(cy - h / 2);
    const y1 = Math.round(cy + h / 2);
    ctx.save();
    ctx.fillStyle = color;
    [
      [x0, y0],
      [x1 - u * 2, y0],
      [x0, y1 - u * 2],
      [x1 - u * 2, y1 - u * 2],
    ].forEach(([x, y]) => {
      ctx.fillRect(x, y, u * 2, u);
      ctx.fillRect(x, y, u, u * 2);
    });
    ctx.restore();
  };

  /** 반죽 통 — 도트 스프라이트(scripts/build-snack-panfood.py) */
  const drawDoughPot = () => {
    const pot = LAYOUT.dough;
    const lift = state.hoverDough ? 2 : 0;
    const idle = state.pans.some((pan) => pan.i < panCount() && pan.state === 'idle');
    const baseY = pot.y + pot.h / 2 - lift;

    ctx.save();
    ctx.globalAlpha = idle ? 1 : 0.6;

    // 그림자
    ctx.save();
    ctx.globalAlpha *= 0.8;
    ctx.fillStyle = 'rgba(96, 54, 26, 0.26)';
    ctx.beginPath();
    ctx.ellipse(pot.x + 2, baseY + 1, pot.w * 0.42, 5.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (art.pot) {
      const w = pot.w * 0.94;
      const h = (w * art.pot.height) / art.pot.width;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(art.pot, pot.x - w / 2, baseY - h + 2, w, h);
      ctx.restore();
    }
    ctx.restore();

    if (state.hoverDough && idle) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(state.time * 6) * 0.3;
      pixelBrackets(pot.x, baseY - pot.h * 0.42, pot.w * 0.96, pot.h * 0.9, '#FFE08A');
      ctx.restore();
    }
  };

  /** 셰프 머리 위 말풍선 — 도트 테두리 + 꼬리 + 표정 아이콘 */
  const drawEmote = (x, y, kind) => {
    const bob = Math.sin(state.time * 5) * 2;
    const tones = {
      joy: { fill: '#FFF6F3', line: '#B8556B', icon: '#DE5E77' },
      focus: { fill: '#FFF9EA', line: '#BE8A3C', icon: '#D9962F' },
      panic: { fill: '#EDF6FF', line: '#59879E', icon: '#6FA9C6' },
      sad: { fill: '#F6F2EB', line: '#8A7263', icon: '#9A8577' },
    };
    const tone = tones[kind] ?? tones.focus;
    const w = 36;
    const h = 28;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y + bob));

    // 몸통 — 모서리 2px 만 깎은 도트 사각
    ctx.fillStyle = tone.line;
    ctx.fillRect(-w / 2 + 2, -h / 2, w - 4, h);
    ctx.fillRect(-w / 2, -h / 2 + 2, w, h - 4);
    ctx.fillStyle = tone.fill;
    ctx.fillRect(-w / 2 + 3, -h / 2 + 1, w - 6, h - 2);
    ctx.fillRect(-w / 2 + 1, -h / 2 + 3, w - 2, h - 6);

    // 꼬리 (왼쪽 아래로)
    ctx.fillStyle = tone.line;
    ctx.fillRect(-12, h / 2 - 1, 9, 3);
    ctx.fillRect(-14, h / 2 + 2, 6, 3);
    ctx.fillRect(-16, h / 2 + 5, 3, 3);
    ctx.fillStyle = tone.fill;
    ctx.fillRect(-11, h / 2 - 1, 7, 2);
    ctx.fillRect(-13, h / 2 + 2, 4, 2);

    // 표정 아이콘
    if (kind === 'joy') {
      drawPixelHeart(0, -2, 14, tone.icon, tone.line);
    } else if (kind === 'panic') {
      ctx.fillStyle = tone.icon;
      ctx.fillRect(-2, -9, 5, 10);
      ctx.fillRect(-2, 3, 5, 4);
    } else if (kind === 'sad') {
      ctx.fillStyle = tone.icon;
      for (let i = 0; i < 3; i += 1) ctx.fillRect(-8 + i * 6, -2, 3, 3);
    } else {
      ctx.fillStyle = tone.icon;
      ctx.fillRect(-2, -9, 4, 9);
      ctx.fillRect(-2, 2, 4, 4);
    }
    ctx.restore();
  };

  const drawChef = () => {
    const chef = LAYOUT.chef;
    const bob = Math.sin(state.time * 2.2) * 2;
    const working = state.pans.some((pan) => pan.state === 'bakeFront' || pan.state === 'bakeBack');
    const squashY = working && !reduceMotion ? 1 + Math.sin(state.time * 9) * 0.014 : 1;
    if (art.charChef) {
      drawSprite(ctx, art.charChef, chef.x, chef.feet + bob, chef.height, { squashY });
    } else {
      ctx.fillStyle = 'rgba(255, 253, 247, 0.7)';
      ctx.fillRect(chef.x - 60, chef.feet - chef.height, 120, chef.height);
    }
    const mood = state.chefMood?.expr ?? (state.feverTime > 0 ? 'joy' : working ? 'focus' : 'joy');
    drawEmote(chef.x + 92, chef.feet - chef.height + 6, mood);
  };

  const drawCustomer = () => {
    const customer = state.customer;
    if (!customer) return;
    const sprite = art[CHAR_ART[customer.kind]] ?? art.charQuokka;
    const height = LAYOUT.customer.height;
    const ratio = customer.patience / customer.max;
    const bounce =
      customer.state === 'walk' || customer.state === 'leave' ? Math.abs(Math.sin(state.time * 9)) * 7 : 0;
    const hop = customer.state === 'eat' ? Math.abs(Math.sin(state.time * 12)) * 4 : 0;
    const ugly = customer.state === 'wait' && ratio < 0.3;
    const jitter = ugly && !reduceMotion ? Math.sin(state.time * 26) * 1.6 : 0;

    if (sprite) {
      drawSprite(ctx, sprite, customer.x + jitter, LAYOUT.customer.feet - bounce - hop, height, {
        flip: true,
        squashY: customer.state === 'eat' ? 1 + Math.sin(state.time * 12) * 0.03 : 1,
      });
    } else {
      ctx.fillStyle = 'rgba(255, 253, 247, 0.6)';
      ctx.fillRect(customer.x - 36, LAYOUT.customer.feet - height, 72, height);
    }

  };

  /** 주문 카드 아래 고정 인내심 게이지 — 초록 → 노랑 → 빨강 */
  const drawPatienceBar = () => {
    const customer = state.customer;
    const bar = LAYOUT.patience;
    if (!customer || (customer.state !== 'wait' && customer.state !== 'walk')) return;
    const ratio = clamp(customer.patience / customer.max);
    const x = bar.x;
    const y = bar.y;
    drawPixelHeart(x - 4, y + bar.h / 2, 20, '#DD5E74');
    ctx.save();
    ctx.fillStyle = 'rgba(255, 249, 236, 0.9)';
    pixelRect(ctx, x + 12, y, bar.w, bar.h, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.rect(x + 12, y, bar.w, bar.h);
    ctx.clip();
    const tone =
      ratio > 0.55
        ? ctx.createLinearGradient(x, 0, x + bar.w, 0)
        : ctx.createLinearGradient(x, 0, x + bar.w, 0);
    tone.addColorStop(0, ratio > 0.55 ? '#8FD0A8' : ratio > 0.28 ? '#EBC079' : '#DE8691');
    tone.addColorStop(1, ratio > 0.55 ? '#C9E8B0' : ratio > 0.28 ? '#F3D08A' : '#E7A2AA');
    ctx.fillStyle = tone;
    pixelRect(ctx, x + 12, y, bar.w * ratio, bar.h, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillRect(x + 12, y + 1, bar.w * ratio, 2);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(107, 79, 69, 0.8)';
    ctx.lineWidth = 1.6;
    pixelRect(ctx, x + 12, y, bar.w, bar.h, 3);
    ctx.stroke();
    ctx.restore();
    if (ratio < 0.3) {
      pixelText(ctx, '빨리요…!', x + bar.w + 26, y + 24, { size: 10, color: '#C4576E', align: 'center' });
    }
  };

  /** 접시 — 크림색 도자기 접시 스프라이트 위에 완성 요리를 얹습니다 */
  const drawPlate = () => {
    const { x, y } = LAYOUT.plate;
    const image = art.plate;
    const w = 158;
    const h = image ? (w * image.height) / image.width : w * 0.4;

    // 접시 그림자
    ctx.save();
    ctx.globalAlpha = state.plate.length ? 0.9 : 0.7;
    ctx.fillStyle = 'rgba(96, 54, 26, 0.14)';
    ctx.beginPath();
    ctx.ellipse(x + 1, y + h * 0.30, w * 0.38, h * 0.18, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (image) {
      ctx.globalAlpha = state.plate.length ? 1 : 0.95;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();

    if (state.hoverPlate) {
      ctx.save();
      ctx.globalAlpha = 0.45 + Math.sin(state.time * 6) * 0.28;
      pixelBrackets(x, y, w * 0.86, h * 1.4, '#FFD25E');
      ctx.restore();
    }

    if (state.plate.length) {
      const count = state.plate.length;
      state.plate.forEach((dish, index) => {
        const offset = (index - (count - 1) / 2) * 30;
        drawDishSprite(dish.dishId, x + offset, y + 4, 58);
        if (dish.golden) pixelStar(ctx, x + offset - 22, y - 26, 8, '#FFE9A6');
      });
    }

    state.flying.forEach((fly) => {
      const t = clamp(fly.t);
      const arc = Math.sin(t * Math.PI) * 44;
      const fx = lerp(fly.fromX, fly.toX, easeOutCubic(t));
      const fy = lerp(fly.fromY, fly.toY, easeOutCubic(t)) - arc;
      drawDishSprite(fly.dishId, fx, fy, lerp(60, 52, t), { alpha: 1 - t * 0.15 });
    });
  };

  /** 상단 힌트 토스트 — 카드 사이 빈 벽에 한 줄만 (겹침 없음) */
  const drawHint = () => {
    const verdict = state.toast && state.toast.t > 0 ? state.toast : null;
    const hint = state.hintT > 0 && state.hint ? state.hint : '';
    const text = verdict ? verdict.text : hint;
    if (!text) return;
    const alpha = verdict ? clamp(state.toast.t / 0.25) : clamp(state.hintT / 0.45);
    const pillW = Math.min(392, ctx.measureText ? 0 : 0) || 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${verdict ? 17 : 13}px "Galmuri11", "Paperlogy", system-ui, sans-serif`;
    const width = Math.min(384, Math.max(168, ctx.measureText(text).width + 44));
    const cx = LAYOUT.toast.x;
    const cy = LAYOUT.toast.y;
    pixelPanel(ctx, cx - width / 2, cy - 17, width, 34, {
      fill: '#FFF9EC',
      line: '#6B4F45',
      radius: 6,
      border: 2,
      drop: 4,
      inner: null,
    });
    pixelText(ctx, text, cx, cy + (verdict ? 6 : 5), {
      size: verdict ? 17 : 13,
      color: verdict ? verdict.color : '#5B4238',
      align: 'center',
    });
    ctx.restore();
  };

  const drawBanners = () => {
    if (state.banner) {
      const banner = state.banner;
      const t = 1 - banner.t / banner.max;
      const pop = t < 0.2 ? easeOutBack(t / 0.2) : 1;
      const alpha = t > 0.82 ? (1 - t) / 0.18 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      ctx.translate(W / 2, 290);
      ctx.scale(pop, pop);
      creamCard(-176, -44, 352, 84, { fill: '#FFF8EA' });
      pixelText(ctx, banner.text, 0, 2, {
        size: 26,
        color: '#C8742A',
        align: 'center',
        outline: '#FFFDF7',
        outlineWidth: 5,
      });
      if (banner.sub) pixelText(ctx, banner.sub, 0, 26, { size: 11.5, color: '#7A5B49', align: 'center' });
      ctx.restore();
    }

    if (state.levelBanner > 0) {
      const t = clamp(state.levelBanner / 2.4);
      const alpha = t > 0.8 ? (1 - t) / 0.2 : Math.min(1, t / 0.3);
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      const w = 320;
      creamCard(W / 2 - w / 2, 340, w, 50, { fill: '#FFF9EC', dashed: false });
      pixelText(ctx, `Lv.${state.level} · 팬 ${panCount()}개 오픈!`, W / 2, 372, {
        size: 15,
        color: '#4A3529',
        align: 'center',
      });
      ctx.restore();
    }
  };

  const draw = () => {
    view.begin();
    ctx.save();
    const shake = state.shake * 6 * (reduceMotion ? 0.2 : 1);
    if (shake > 0.2) ctx.translate(rand(-shake, shake), rand(-shake, shake));

    drawBackground();
    // 카운터 뒤(안쪽)에 선 셰프·손님 → 카운터 앞판으로 허리를 가립니다
    drawChef();
    drawCustomer();
    drawCounterMask();
    // 카운터 위 소품
    drawPans();
    drawDoughPot();
    drawTray();
    drawPlate();

    if (state.feverTime > 0) {
      const pulse = 0.5 + Math.sin(state.time * 8) * 0.2;
      const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.95);
      grad.addColorStop(0, 'rgba(255, 214, 140, 0)');
      grad.addColorStop(1, `rgba(255, 186, 112, ${0.12 + pulse * 0.1})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    particles.draw(ctx);
    floaters.draw(ctx);

    drawScoreCard();
    drawOrderCard();
    drawPatienceBar();
    drawBookButton();
    drawHint();
    drawBanners();

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.45;
      ctx.fillStyle = '#FFF3D2';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    ctx.restore();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const hitRect = (point, rect, pad = 0) =>
    point.x >= rect.x - pad &&
    point.x <= rect.x + rect.w + pad &&
    point.y >= rect.y - pad &&
    point.y <= rect.y + rect.h + pad;

  const hitPan = (point) => {
    for (let i = 0; i < panCount(); i += 1) {
      const pan = state.pans[i];
      if (!pan) continue;
      if (Math.abs(point.x - pan.x) <= 66 && point.y >= pan.y - 46 && point.y <= pan.y + 34) return i;
    }
    return -1;
  };

  const hitTile = (point) => {
    const slots = traySlots();
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (point.x >= slot.x && point.x <= slot.x + TILE.w && point.y >= slot.y && point.y <= slot.y + TILE.h) return i;
    }
    return -1;
  };

  const hitDough = (point) => {
    const pot = LAYOUT.dough;
    return (
      point.x >= pot.x - pot.w * 0.5 &&
      point.x <= pot.x + pot.w * 0.5 &&
      point.y >= pot.y - pot.h * 0.5 &&
      point.y <= pot.y + pot.h * 0.6
    );
  };

  const hitPlate = (point) => {
    const nearPlate = (point.x - LAYOUT.plate.x) ** 2 / (80 * 80) + (point.y - LAYOUT.plate.y) ** 2 / (44 * 44) <= 1;
    const customer = state.customer;
    const nearCustomer =
      Boolean(customer) &&
      point.x >= LAYOUT.customer.x - 62 &&
      point.x <= LAYOUT.customer.x + 62 &&
      point.y >= LAYOUT.customer.feet - 200 &&
      point.y <= LAYOUT.customer.feet;
    return nearPlate || nearCustomer;
  };

  const panAction = (index) => {
    const pan = state.pans[index];
    if (!pan) return;
    switch (pan.state) {
      case 'idle':
        pourDough(index);
        break;
      case 'dough':
        setHint('오른쪽 토핑을 순서대로 눌러요', 1.6);
        break;
      case 'bakeFront':
      case 'bakeBack':
        lockTiming(pan);
        break;
      case 'done':
        moveToPlate(pan);
        break;
      case 'burnt':
        discardPan(pan);
        break;
      default:
        break;
    }
  };

  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(canvas, event, W, H);
    state.hoverPan = hitPan(point);
    state.hoverTile = hitTile(point);
    state.hoverDough = hitDough(point);
    state.hoverBook = hitRect(point, LAYOUT.book);
    state.hoverPlate = hitPlate(point);
    const active =
      state.hoverPan >= 0 ||
      state.hoverTile >= 0 ||
      state.hoverDough ||
      state.hoverBook ||
      (state.plate.length > 0 && state.hoverPlate);
    canvas.style.cursor = state.phase === 'playing' && active ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);

    if (hitRect(point, LAYOUT.book, 2)) {
      openBook();
      return;
    }
    if (hitDough(point)) {
      pourDough(-1);
      return;
    }
    const panIndex = hitPan(point);
    if (panIndex >= 0) {
      panAction(panIndex);
      return;
    }
    const tile = hitTile(point);
    if (tile >= 0 && state.order) {
      chooseIngredient(state.order.tray[tile]);
      return;
    }
    if (hitPlate(point)) serve();
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key;
    if (state.phase === 'book') {
      if (key === 'Escape' || key === 'Enter' || key === 'b') {
        event.preventDefault();
        closeBook();
      }
      return;
    }
    if (key === ' ' || key === 'Enter') {
      if (state.phase === 'title' || state.phase === 'over') {
        event.preventDefault();
        startRun();
        return;
      }
      if (state.phase === 'playing') {
        event.preventDefault();
        if (key === 'Enter') {
          serve();
          return;
        }
        const urgent = state.pans
          .filter((pan) => pan.i < panCount() && (pan.state === 'bakeFront' || pan.state === 'bakeBack'))
          .sort((a, b) => b.temp - a.temp)[0];
        if (urgent) lockTiming(urgent);
        else pourDough(-1);
        return;
      }
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      if (state.phase === 'playing' || state.phase === 'paused') {
        event.preventDefault();
        togglePause();
      }
      return;
    }
    if (key === 'b' || key === 'B') {
      openBook();
      return;
    }
    if (key === 'm' || key === 'M') {
      toggleSound();
      return;
    }
    if (state.phase !== 'playing') return;
    if (key >= '1' && key <= '3') {
      event.preventDefault();
      panAction(Number(key) - 1);
      return;
    }
    const lower = key.toLowerCase();
    if (['a', 's', 'd'].includes(lower) && state.order) {
      const index = ['a', 's', 'd'].indexOf(lower);
      if (state.order.tray[index]) chooseIngredient(state.order.tray[index]);
    }
  });

  if (ui.start) ui.start.addEventListener('click', startRun);
  ui.restart.forEach((button) => button.addEventListener('click', startRun));
  if (ui.resume) ui.resume.addEventListener('click', resume);
  if (ui.sound) ui.sound.addEventListener('click', toggleSound);
  if (ui.pause) ui.pause.addEventListener('click', pause);
  ui.bookOpen.forEach((button) => button.addEventListener('click', openBook));
  ui.bookClose.forEach((button) => button.addEventListener('click', closeBook));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') pause();
  });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas.parentElement ?? canvas);
  }
  window.addEventListener('resize', () => view.resize());
  window.addEventListener('load', () => view.resize());
  document.fonts?.ready?.then(() => view.resize()).catch(() => {});
  window.setTimeout(() => view.resize(), 260);
  window.setTimeout(() => view.resize(), 900);

  if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
  resetPans();
  syncHud();
  renderBook();

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (state.phase === 'playing') update(dt);
    else updateIdle(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // 자동 점검(스크린샷·회귀 확인)에서만 쓰는 손잡이 — 화면에는 나오지 않습니다.
  canvas.__quoguri = {
    getState: () => state,
    start: startRun,
    pourDough,
    chooseIngredient,
    lockTiming,
    serve,
    panAction,
    moveToPlate,
    discardPan,
    openBook,
    closeBook,
    setPanTemp: (index, temp) => {
      const pan = state.pans[index];
      if (pan && (pan.state === 'bakeFront' || pan.state === 'bakeBack')) pan.temp = temp;
    },
  };
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initShop(canvas);
