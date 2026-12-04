/**
 * 빈티지 마켓 흥정왕 — /play/market/
 * ==========================================================
 * v5 시안(`browser/game-original-v5/5-market.jpg`)의 구도를 그대로 씁니다.
 *
 *  · 주황-크림 줄무늬 어닝과 목판 간판 `쿼구리 마켓`
 *  · 베레모+앞치마 쿼카 점원은 카운터 뒤 가운데
 *  · 꽃 원피스에 가방을 든 토끼 손님은 카운터 왼쪽 앞, 뒷모습
 *  · 카운터 위에는 빈티지 소품 네 가지(카메라·책·찻잔·밀짚모자)가 나란히
 *  · HUD 는 좌상단 `흥정 n/3` 한 판, 우하단은 시안 그대로 `₩값` 과 초록 `수락` /
 *    살구 `거절` 만 있는 컴팩트한 크림 판
 *
 * 놀이 방식
 *  · 손님이 물건을 집어 들고 값을 부릅니다 (감정가보다 낮게 시작)
 *  · 수락하면 그 값에 팔고, 거절하면 값이 오르는 대신 인내심이 하나 줄어요
 *  · 인내심이 0인 손님에게 또 거절하면 그냥 돌아가요
 *  · 손님 6명 안에 흥정 3건을 성사시키면 오늘 장사 성공
 */
import {
  clamp,
  rand,
  randInt,
  pick,
  TAU,
  easeOutCubic,
  createView,
  toLogical,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
  lerp,
} from '../game-kit.js';
import { assetUrl, drawCover, drawSprite, drawGroundShadow, pixelText } from '../game-art.js';
import { PALETTE, hudBoard, boardText, hudButton, drawHeart, miniBubble, textWidth } from '../game-pixel-ui.js';

const W = 960;
const H = 600;

/* 시안 좌표 — 카운터 위 소품은 왼쪽부터 카메라·책·찻잔·밀짚모자 */
const COUNTER = { edge: 410, propBottom: 406 };
const SHOP = { x: 476, feet: 432, h: 204 };
const CUSTOMER = { x: 300, feet: 578, h: 330 };
const BOX = { x: 698, y: 458, w: 248, h: 124 };

const GOAL = 3;
const GUESTS = 6;
const BEST_KEY = 'quoguri-market-best-v1';
const SOUND_KEY = 'quoguri-market-sound-v1';

const ART = {
  bg: 'game-assets/original/market/bg.jpg',
  shop: 'game-assets/original/market/quokka-shop.png',
  rabbit: 'game-assets/original/market/rabbit-customer.png',
  camera: 'game-assets/original/market/item-camera.png',
  books: 'game-assets/original/market/item-books.png',
  teacup: 'game-assets/original/market/item-teacup.png',
  hat: 'game-assets/original/market/item-hat.png',
};

/* 카운터 위 네 자리 — 시안에서 소품이 놓인 자리 그대로 */
const PROPS = [
  { key: 'camera', x: 404, h: 50 },
  { key: 'books', x: 480, h: 52 },
  { key: 'teacup', x: 575, h: 54 },
  { key: 'hat', x: 655, h: 56 },
];

const ITEMS = [
  { key: 'camera', name: '빈티지 카메라', fair: 24000 },
  { key: 'books', name: '오래된 시집 세 권', fair: 9000 },
  { key: 'teacup', name: '꽃무늬 찻잔', fair: 12000 },
  { key: 'hat', name: '밀짚모자', fair: 8000 },
];

const PERSONAS = [
  {
    id: 'bargain',
    label: '발품꾼',
    open: [0.44, 0.58],
    raise: [0.05, 0.09],
    patience: [3, 3],
    hello: ['조금만 깎아 주세요.', '다른 데선 더 싸게 팔던데요.'],
    nope: ['조금만 더요…', '아이고, 이건 너무해요.', '한 번만 더 봐 주세요.'],
    give: ['그럼 다음에 올게요.'],
    win: ['좋아요, 이걸로 살게요!'],
  },
  {
    id: 'fan',
    label: '빈티지 마니아',
    open: [0.74, 0.86],
    raise: [0.04, 0.07],
    patience: [2, 2],
    hello: ['이거 진짜 갖고 싶었어요!', '이 물건, 오래 찾았어요.'],
    nope: ['조금만 더 맞춰 주세요!', '이 정도면 괜찮잖아요?'],
    give: ['아쉽지만 그만할게요.'],
    win: ['네! 이거 살게요.'],
  },
  {
    id: 'calm',
    label: '느긋한 손님',
    open: [0.52, 0.64],
    raise: [0.07, 0.11],
    patience: [4, 4],
    hello: ['구경 좀 하다가 불러 봐요.', '서두르지 않아도 돼요.'],
    nope: ['음, 조금 아쉽네요.', '더 생각해 보시죠.', '조금만 올려 주세요.'],
    give: ['오늘은 여기까지 할게요.'],
    win: ['좋습니다, 그 값에 받을게요.'],
  },
  {
    id: 'rush',
    label: '바쁜 손님',
    open: [0.6, 0.72],
    raise: [0.06, 0.12],
    patience: [1, 2],
    hello: ['얼른 정해 주세요.', '버스 시간이 없어요.'],
    nope: ['빨리요!', '그 값이면 다른 데 갈래요.'],
    give: ['시간 없어요, 안녕히!'],
    win: ['됐어요, 이걸로 주세요.'],
  },
];

const won = (value) => `₩${Math.round(value).toLocaleString('ko-KR')}`;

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

async function loadAll() {
  const names = Object.keys(ART);
  const images = await Promise.all(names.map((name) => loadImage(ART[name])));
  return Object.fromEntries(names.map((name, index) => [name, images[index]]));
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function initMarket(canvas) {
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const sound = new SoundBoard(SOUND_KEY);
  const particles = new Particles(320);
  const floaters = new Floaters();

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const ui = {
    overlay: $('[data-game-overlay]'),
    panels: {
      start: $('[data-game-panel="start"]'),
      pause: $('[data-game-panel="pause"]'),
      clear: $('[data-game-panel="clear"]'),
      fail: $('[data-game-panel="fail"]'),
    },
    start: $('[data-game-start]'),
    restart: $$('[data-game-restart]'),
    resume: $('[data-game-resume]'),
    sound: $('[data-game-sound]'),
    pause: $('[data-game-pause]'),
    live: $('[data-game-live]'),
    startBest: $('[data-start-best]'),
    accept: $$('[data-action="accept"]'),
    reject: $$('[data-action="reject"]'),
    hud: $('[data-game-hud]'),
  };

  const art = {};

  const state = {
    phase: 'title',
    step: 'idle',
    t: 0,
    stepT: 0,
    deals: 0,
    money: 0,
    perfects: 0,
    ratios: [],
    guestsLeft: GUESTS,
    best: readNumber(BEST_KEY, 0),
    deck: [],
    item: null,
    sold: [],
    customer: null,
    bubble: null,
    buttonHover: null,
    flash: 0,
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

  /* ── 흐름 ──────────────────────────────────────────────── */

  const resetRun = () => {
    state.step = 'idle';
    state.t = 0;
    state.stepT = 0;
    state.deals = 0;
    state.money = 0;
    state.perfects = 0;
    state.ratios = [];
    state.guestsLeft = GUESTS;
    state.deck = shuffled(ITEMS);
    state.item = null;
    state.sold = [];
    state.customer = null;
    state.bubble = null;
    state.flash = 0;
    particles.reset();
    floaters.reset();
  };

  const startRun = () => {
    sound.unlock();
    sound.click();
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.startMusic('shop');
    openRound();
  };

  const openRound = () => {
    if (state.deals >= GOAL) {
      finish(true);
      return;
    }
    if (state.guestsLeft <= 0) {
      finish(false);
      return;
    }
    if (state.deck.length === 0) state.deck = shuffled(ITEMS);
    const item = state.deck.shift();
    const persona = pick(PERSONAS);
    const openRatio = rand(persona.open[0], persona.open[1]);
    const fair = item.fair;
    const offer = Math.max(1000, Math.round((fair * openRatio) / 100) * 100);
    const patience = randInt(persona.patience[0], persona.patience[1]);

    state.item = item;
    state.sold = [];
    state.customer = {
      persona,
      x: -140,
      fair,
      offer,
      patience,
      maxPatience: patience,
      hop: 0,
      enterT: 0,
      leaveT: 0,
    };
    state.step = 'enter';
    state.stepT = 0;
    state.bubble = null;
    syncControls();
    sound.tone(880, 0.16, { type: 'sine', gain: 0.06 });
    sound.tone(1320, 0.22, { type: 'sine', gain: 0.045, delay: 0.1 });
  };

  const syncControls = () => {
    const live = state.phase === 'playing' && state.step === 'offer';
    ui.accept.forEach((button) => {
      button.disabled = !live;
    });
    ui.reject.forEach((button) => {
      button.disabled = !live;
    });
    if (ui.sound) {
      ui.sound.dataset.on = sound.muted ? 'false' : 'true';
      ui.sound.setAttribute('aria-pressed', sound.muted ? 'false' : 'true');
      ui.sound.setAttribute('aria-label', sound.muted ? '소리 켜기' : '소리 끄기');
    }
  };

  const beginOffer = () => {
    state.step = 'offer';
    state.stepT = 0;
    state.bubble = { text: pick(state.customer.persona.hello), life: 2.9, age: 0 };
    syncControls();
    announce(
      `${state.customer.persona.label} 손님이 ${won(state.customer.offer)}을 불렀어요. 감정가는 ${won(state.customer.fair)}입니다.`,
    );
  };

  const accept = () => {
    if (state.phase !== 'playing' || state.step !== 'offer') return;
    const customer = state.customer;
    const ratio = customer.offer / customer.fair;
    state.deals += 1;
    state.money += customer.offer;
    state.ratios.push(ratio);
    state.step = 'deal';
    state.stepT = 0;
    customer.hop = 1;
    state.bubble = { text: pick(customer.persona.win), life: 2.2, age: 0 };
    state.sold.push({ key: state.item.key, t: 0 });

    const prop = PROPS.find((entry) => entry.key === state.item.key) ?? PROPS[0];
    for (let i = 0; i < 10; i += 1) {
      particles.add({
        x: prop.x + rand(-16, 16),
        y: COUNTER.propBottom - 20 + rand(-10, 10),
        vx: rand(-90, 40),
        vy: -rand(110, 210),
        gravity: 560,
        drag: 0.995,
        size: rand(3, 6),
        color: i % 3 === 0 ? '#FFE9A8' : '#FFD25E',
        kind: 'coin',
        life: rand(0.8, 1.15),
      });
    }
    particles.burst(prop.x, COUNTER.propBottom - 30, {
      count: 12,
      colors: ['#FFD25E', '#FFF3C4', '#A9CB9B'],
      speed: 160,
      size: 4,
      gravity: 240,
      life: 0.65,
    });

    floaters.add(`+${won(customer.offer)}`, prop.x, COUNTER.propBottom - 76, {
      color: ratio >= 0.95 ? PALETTE.gold : '#3E8C6A',
      size: 18,
    });
    if (ratio >= 0.95) {
      state.perfects += 1;
      floaters.add('완벽한 흥정', prop.x, COUNTER.propBottom - 100, { color: PALETTE.gold, size: 15, life: 1.3 });
      sound.perfect();
    } else {
      sound.good();
      sound.coin();
    }
    syncControls();
    announce(`흥정 성공. ${state.deals}건, 매출 ${won(state.money)}.`);
  };

  const reject = () => {
    if (state.phase !== 'playing' || state.step !== 'offer') return;
    const customer = state.customer;
    if (customer.patience <= 0) {
      walkOut();
      return;
    }
    customer.patience -= 1;
    const stepAmount = Math.max(
      100,
      Math.round((customer.fair * rand(customer.persona.raise[0], customer.persona.raise[1])) / 100) * 100,
    );
    const before = customer.offer;
    customer.offer = Math.min(Math.round((customer.fair * 1.05) / 100) * 100, customer.offer + stepAmount);
    state.bubble = {
      text: customer.patience === 0 ? '더는 안 돼요. 이게 마지막이에요.' : pick(customer.persona.nope),
      life: 2.4,
      age: 0,
    };
    state.flash = 0.05;
    const prop = PROPS.find((entry) => entry.key === state.item.key) ?? PROPS[0];
    floaters.add(`+${won(customer.offer - before)}`, prop.x + 26, COUNTER.propBottom - 70, {
      color: PALETTE.red,
      size: 15,
      life: 0.9,
    });
    sound.pop();
    announce(`손님이 ${won(customer.offer)}까지 올렸어요. 인내심이 ${customer.patience} 남았습니다.`);
  };

  const walkOut = () => {
    state.step = 'walk';
    state.stepT = 0;
    state.bubble = { text: pick(state.customer.persona.give), life: 2.2, age: 0 };
    sound.miss();
    syncControls();
    announce('손님이 그냥 돌아갔어요.');
  };

  const advanceRound = () => {
    state.guestsLeft -= 1;
    state.customer = null;
    state.item = null;
    state.sold = [];
    if (state.deals >= GOAL) {
      finish(true);
      return;
    }
    if (state.guestsLeft <= 0) {
      finish(false);
      return;
    }
    openRound();
  };

  const rankOf = () => {
    if (state.deals < GOAL) return 'C';
    const ratio = state.ratios.reduce((sum, value) => sum + value, 0) / Math.max(1, state.ratios.length);
    if (ratio >= 0.95) return 'S';
    if (ratio >= 0.85) return 'A';
    if (ratio >= 0.75) return 'B';
    return 'C';
  };

  const finish = (win) => {
    state.phase = win ? 'clear' : 'fail';
    state.step = 'done';
    syncControls();
    sound.stopMusic();
    state.best = Math.max(state.best, state.money);
    writeNumber(BEST_KEY, state.best);
    const ratio = state.ratios.length
      ? Math.round((state.ratios.reduce((sum, value) => sum + value, 0) / state.ratios.length) * 100)
      : 0;
    const panel = win ? ui.panels.clear : ui.panels.fail;
    if (panel) {
      const setText = (selector, value) => {
        const node = panel.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('[data-final-money]', won(state.money));
      setText('[data-final-deals]', `${state.deals} / ${GOAL}`);
      setText('[data-final-ratio]', `${ratio}%`);
      setText('[data-final-perfect]', String(state.perfects));
      setText('[data-final-rank]', rankOf());
      setText('[data-final-best]', won(state.best));
    }
    if (win) {
      sound.perfect();
      const comment = ui.panels.clear?.querySelector('[data-final-comment]');
      if (comment) {
        comment.textContent =
          rankOf() === 'S'
            ? '감정가도 지키고 손님도 웃었어요. 오늘의 흥정왕!'
            : rankOf() === 'A'
              ? '값을 잘 지켰어요. 손님도 만족하고 돌아갔어요.'
              : '세 건을 성사시켰어요. 다음엔 값을 조금 더 붙여 봐요.';
      }
      announce(`흥정 3건 성사! 오늘 매출 ${won(state.money)}입니다.`);
    } else {
      announce(`손님이 모두 돌아갔어요. 오늘 매출 ${won(state.money)}입니다.`);
    }
    showPanel(state.phase);
  };

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      showPanel('pause');
      sound.stopMusic();
      syncControls();
    } else if (state.phase === 'paused' && !force) {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('shop');
      syncControls();
    }
  };

  const toggleSound = () => {
    sound.setMuted(!sound.muted);
    syncControls();
  };

  /* ── 업데이트 ──────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    state.stepT += dt;

    const customer = state.customer;
    if (customer) {
      if (state.step === 'enter') {
        customer.enterT = Math.min(1, customer.enterT + dt / 0.7);
        customer.x = lerp(-140, CUSTOMER.x, easeOutCubic(customer.enterT));
        if (customer.enterT >= 1) beginOffer();
      } else if (state.step === 'deal') {
        customer.hop = Math.max(0, customer.hop - dt * 1.6);
        if (state.stepT > 1.2) advanceRound();
      } else if (state.step === 'walk') {
        customer.leaveT = Math.min(1, customer.leaveT + dt / 0.85);
        customer.x = lerp(CUSTOMER.x, -180, easeOutCubic(customer.leaveT));
        if (state.stepT > 1.25) advanceRound();
      }
    }

    for (const sold of state.sold) sold.t += dt;

    if (state.bubble) {
      state.bubble.age += dt;
      // 흥정 중에는 손님 한마디를 계속 띄워 둡니다.
      if (state.step !== 'offer' && state.bubble.age >= state.bubble.life) state.bubble = null;
    }
    state.flash = Math.max(0, state.flash - dt * 2);

    particles.update(dt);
    floaters.update(dt);
  };

  const updateIdle = (dt) => {
    state.t += dt;
    if (state.bubble) {
      state.bubble.age += dt;
      if (state.bubble.age >= state.bubble.life) state.bubble = null;
    }
    particles.update(dt);
    floaters.update(dt);
  };

  /* ── 그리기 ────────────────────────────────────────────── */

  let uiK = 1;
  const measureUi = () => {
    const width = canvas.getBoundingClientRect().width || W;
    uiK = width > 0 && width < 620 ? 1.22 : 1;
  };

  /** 시안의 목판 간판 글씨 */
  const drawSign = () => {
    boardText(ctx, '쿼구리 마켓', 514, 140, {
      size: 27,
      color: '#6B4A2E',
      outline: 'rgba(255, 244, 224, 0.5)',
      outlineWidth: 3,
      align: 'center',
    });
  };

  const isSold = (key) => state.sold.some((entry) => entry.key === key && entry.t > 0.55);

  /** 카운터 위 소품 네 가지 */
  const drawProps = () => {
    for (const prop of PROPS) {
      const image = art[prop.key];
      if (!image) continue;
      if (isSold(prop.key)) continue;

      const chosen = state.item?.key === prop.key && (state.step === 'offer' || state.step === 'deal');
      const lift = chosen ? 5 + Math.sin(state.t * 3.4) * 2.2 : 0;
      const pop = chosen ? 1.04 : 1;
      const h = prop.h * pop;

      if (chosen) {
        ctx.save();
        ctx.globalAlpha = 0.4 + Math.sin(state.t * 4) * 0.16;
        ctx.fillStyle = '#FFE7B0';
        ctx.beginPath();
        ctx.ellipse(prop.x, COUNTER.propBottom + 1, h * 0.72, 8, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const w = (image.width / image.height) * h;
      ctx.drawImage(image, prop.x - w / 2, COUNTER.propBottom - h - lift, w, h);
      ctx.restore();

      if (chosen) {
        // 어느 물건인지 가리키는 작은 화살표
        const bob = Math.sin(state.t * 5) * 2.2;
        ctx.save();
        ctx.fillStyle = '#C98A24';
        const ay = COUNTER.propBottom - h - lift - 16 + bob;
        ctx.beginPath();
        ctx.moveTo(prop.x - 6, ay);
        ctx.lineTo(prop.x + 6, ay);
        ctx.lineTo(prop.x, ay + 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  };

  /** 팔린 물건이 손님 가방으로 날아가는 연출 */
  const drawSold = () => {
    for (const sold of state.sold) {
      const image = art[sold.key];
      if (!image) continue;
      const prop = PROPS.find((entry) => entry.key === sold.key) ?? PROPS[0];
      const p = clamp(sold.t / 0.65);
      if (p >= 1) continue;
      const ease = easeOutCubic(p);
      const x = lerp(prop.x, CUSTOMER.x + 34, ease);
      const y = lerp(COUNTER.propBottom - prop.h / 2, CUSTOMER.feet - 118, ease) - Math.sin(p * Math.PI) * 60;
      ctx.save();
      ctx.globalAlpha = 1 - p * 0.15;
      ctx.imageSmoothingEnabled = false;
      const h = prop.h * (1 - p * 0.25);
      const w = (image.width / image.height) * h;
      ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
      ctx.restore();
    }
  };

  const drawShop = () => {
    const bob = Math.sin(state.t * 2.1) * 1.4;
    const hop = state.step === 'deal' ? Math.abs(Math.sin(state.stepT * 9)) * 7 : 0;
    ctx.save();
    // 카운터 뒤에 서 있으므로 카운터 앞선 아래는 잘라 냅니다.
    ctx.beginPath();
    ctx.rect(0, 0, W, COUNTER.edge);
    ctx.clip();
    drawSprite(ctx, art.shop, SHOP.x, SHOP.feet + bob - hop, SHOP.h);
    ctx.restore();
  };

  const drawCustomer = () => {
    const customer = state.customer;
    if (!customer) return;
    const walking = state.step === 'enter' || state.step === 'walk';
    const bob = walking ? Math.abs(Math.sin(state.stepT * 11)) * 5 : Math.sin(state.t * 1.7) * 1.2;
    const hop = customer.hop > 0 ? Math.sin(customer.hop * Math.PI) * 14 : 0;
    drawGroundShadow(ctx, customer.x, CUSTOMER.feet - 2, 52, 10, 0.16);
    drawSprite(ctx, art.rabbit, customer.x, CUSTOMER.feet - bob - hop, CUSTOMER.h);
  };

/** 손님 한마디 — 시안의 구도를 깨지 않게 아주 작은 말풍선으로만 */
  const drawBubble = () => {
    const bubble = state.bubble;
    const customer = state.customer;
    if (!bubble || !customer) return;
    const pop = clamp(bubble.age / 0.16);
    if (pop <= 0) return;

    const size = 11;
    const lines = wrapText(bubble.text, 118, size).slice(0, 2);
    const w = Math.min(142, Math.max(92, ...lines.map((line) => textWidth(ctx, line, size) + 20)));
    const h = 12 + lines.length * 15;
    const x = clamp(customer.x - 24, 12, W - w - 12);
    const y = CUSTOMER.feet - CUSTOMER.h - 40 - h;

    miniBubble(ctx, x, y, w, h, lines, {
      tailX: customer.x + 22,
      alpha: 0.82 + pop * 0.18,
      size,
      align: 'center',
    });
  };

  /** 좌상단 `흥정 n/3` 판 (시안 그대로 한 장) */
  const drawHud = () => {
    ctx.save();
    if (uiK !== 1) ctx.scale(uiK, uiK);
    hudBoard(ctx, 10, 12, 168, 76);
    boardText(ctx, '흥정', 30, 58, { size: 21, color: PALETTE.ink });
    const left = textWidth(ctx, '흥정', 21);
    boardText(ctx, `${state.deals}/${GOAL}`, 34 + left, 58, { size: 21, color: PALETTE.brownSoft });
    ctx.restore();
  };

  /** 우하단 `₩값 + 수락/거절` 판 (시안 그대로) */
  const drawPriceBox = () => {
    const live = state.phase === 'playing' && state.step === 'offer';
    const customer = state.customer;
    const scale = uiK;
    const w = BOX.w;
    const h = BOX.h;
    const x = W - 14 - w;
    const y = H - 16 - h;

    ctx.save();
    if (scale !== 1) {
      ctx.translate(W, H);
      ctx.scale(scale, scale);
      ctx.translate(-W, -H);
    }

    ctx.globalAlpha = live || state.step === 'deal' ? 1 : 0.9;
    hudBoard(ctx, x, y, w, h);

    if (customer && state.item) {
      // 윗줄 — 물건 이름, 오른쪽에 인내심 하트
      boardText(ctx, state.item.name, x + 14, y + 20, { size: 10, color: PALETTE.brownSoft });
      for (let i = 0; i < 4; i += 1) {
        if (i >= customer.maxPatience) break;
        drawHeart(ctx, x + w - 24 - (customer.maxPatience - 1 - i) * 14, y + 15, 9, i < customer.patience);
      }

      // 값과 감정가
      boardText(ctx, won(customer.offer), x + 14, y + 56, { size: 26, color: '#3B2A1C' });
      const fairText = `감정가 ${won(customer.fair)}`;
      boardText(ctx, fairText, x + w - 16 - textWidth(ctx, fairText, 9), y + 54, { size: 9, color: '#9A8070' });
    } else {
      boardText(ctx, '다음 손님을 기다려요', x + w / 2, y + 58, { size: 11, color: PALETTE.brownSoft, align: 'center' });
    }

    const btnY = y + h - 42;
    const gap = 8;
    const btnW = (w - 28 - gap) / 2;
    state.acceptRect = hudButton(ctx, x + 14, btnY, btnW, 30, '수락', {
      tone: 'green',
      size: 14,
      disabled: !live,
      pressed: state.pressed === 'accept',
      hover: state.buttonHover === 'accept',
    });
    state.rejectRect = hudButton(ctx, x + 14 + btnW + gap, btnY, btnW, 30, '거절', {
      tone: 'apricot',
      size: 14,
      disabled: !live,
      pressed: state.pressed === 'reject',
      hover: state.buttonHover === 'reject',
    });

    ctx.restore();
  };

  const drawFlash = () => {
    if (state.flash <= 0) return;
    ctx.save();
    ctx.globalAlpha = state.flash * 0.45;
    ctx.fillStyle = '#FFE7C6';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  const draw = () => {
    measureUi();
    view.begin();
    drawCover(ctx, art.bg, W, H, { focusY: 0.5 });
    drawSign();
    drawShop();
    drawProps();
    drawSold();
    drawCustomer();
    drawBubble();
    particles.draw(ctx);
    floaters.draw(ctx);
    drawHud();
    drawPriceBox();
    drawFlash();
  };

  /* ── 글자 줄바꿈 ────────────────────────────────────────── */

  function wrapText(text, maxWidth, size) {
    ctx.save();
    ctx.font = `700 ${size}px "Galmuri11", "Paperlogy", system-ui, sans-serif`;
    const words = String(text).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  /* ── 입력 ─────────────────────────────────────────────── */

  const hitTest = (event) => {
    const point = toLogical(canvas, event, W, H);
    // 버튼은 uiK 로 확대되므로 같은 배율로 되돌려 비교합니다.
    const scale = uiK;
    const px = scale === 1 ? point.x : W - (W - point.x) / scale;
    const py = scale === 1 ? point.y : H - (H - point.y) / scale;
    const inside = (rect) =>
      rect && px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
    return { point, insideAccept: inside(state.acceptRect), insideReject: inside(state.rejectRect) };
  };

  canvas.addEventListener('pointermove', (event) => {
    const { insideAccept, insideReject } = hitTest(event);
    const next = insideAccept ? 'accept' : insideReject ? 'reject' : null;
    if (next !== state.buttonHover) {
      state.buttonHover = next;
      canvas.style.cursor = next ? 'pointer' : 'default';
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus?.({ preventScroll: true });
    if (state.phase === 'title') {
      startRun();
      return;
    }
    if (state.phase !== 'playing' || state.step !== 'offer') return;
    const { insideAccept, insideReject } = hitTest(event);
    if (insideAccept) {
      event.preventDefault();
      state.pressed = 'accept';
      accept();
      window.setTimeout(() => {
        state.pressed = null;
      }, 110);
    } else if (insideReject) {
      event.preventDefault();
      state.pressed = 'reject';
      reject();
      window.setTimeout(() => {
        state.pressed = null;
      }, 110);
    }
  });

  ui.accept.forEach((button) => button.addEventListener('click', accept));
  ui.reject.forEach((button) => button.addEventListener('click', reject));

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase === 'playing' && state.step === 'offer' && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      accept();
      return;
    }
    if (state.phase === 'playing' && state.step === 'offer' && (key === 'x' || key === 'X')) {
      event.preventDefault();
      reject();
      return;
    }
    if ((state.phase === 'title' || state.phase === 'clear' || state.phase === 'fail') && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      startRun();
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      event.preventDefault();
      togglePause();
    }
    if (key === 'm' || key === 'M') toggleSound();
  });

  if (ui.start) ui.start.addEventListener('click', startRun);
  ui.restart.forEach((button) => button.addEventListener('click', startRun));
  if (ui.resume) ui.resume.addEventListener('click', () => togglePause());
  if (ui.sound) ui.sound.addEventListener('click', toggleSound);
  if (ui.pause) ui.pause.addEventListener('click', () => togglePause());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.phase === 'playing') togglePause(true);
  });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas.parentElement ?? canvas);
  }
  window.addEventListener('resize', () => view.resize());

  canvas.__quoguri = {
    getState: () => state,
    start: startRun,
    accept,
    reject,
  };

  showPanel('start');
  syncControls();
  if (ui.startBest) ui.startBest.textContent = won(state.best);

  loadAll().then((images) => {
    Object.assign(art, images);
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
  });
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initMarket(canvas);
