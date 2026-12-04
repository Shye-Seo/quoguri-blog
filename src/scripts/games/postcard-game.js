/**
 * 제주 엽서 배달부 — /play/postcard/
 * ==========================================================
 * v5 시안(`browser/game-original-v5/4-postcard.jpg`)의 구도를 그대로 씁니다.
 *
 *  · 배경은 시안 그대로 — 유채꽃 해안도로, 성산일출봉, 돌하르방, `제주` 팻말
 *  · 스쿠터를 모는 쿼카는 시안과 같은 자리·같은 크기
 *  · HUD 는 시안 그대로 세 판뿐 — 좌상단 `남은 거리`, 그 아래 `귤`,
 *    우상단 `엽서 n/5` 우표 칸. 흰 카드·점선 오버레이는 쓰지 않습니다.
 *
 * 놀이 방식
 *  · 우체통이 도로 오른쪽에서 다가오며 머리 위에 '받고 싶은 엽서'를 답니다
 *  · 지금 든 엽서(스쿠터 뒤 배달 상자에 꽂힌 엽서)와 그림이 같을 때
 *    우체통이 코앞일 때 Space·클릭으로 건네면 도장이 찍혀요
 *  · 다르거나 너무 멀면 반송 — 엽서 한 장을 잃어요
 *  · 길가의 귤은 지나가며 주워요 (점수 보너스)
 */
import {
  clamp,
  rand,
  randInt,
  pick,
  TAU,
  easeOutCubic,
  createView,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from '../game-kit.js';
import { assetUrl, drawCover, drawSprite, drawGroundShadow, pixelText } from '../game-art.js';
import { PALETTE, hudBoard, boardText, stampCard, textWidth } from '../game-pixel-ui.js';

const W = 960;
const H = 600;
const RUN_TIME = 78;
const TOTAL_KM = 2.4;
const WORLD = 190; // 세계가 흘러가는 속도(px/s)
const FLIGHT = 0.34; // 엽서가 날아가는 시간

/* 시안 좌표(960×600) — 스쿠터를 모는 쿼카는 시안 그림에 그대로 들어 있어 움직이지 않습니다.
   무대 판 위에서 움직이는 것은 우체통·귤·갈매기뿐입니다. */
const RIDER = { x: 470, feet: 530 };

/* 시안 그림 속 스쿠터 실루엣 — 우체통이 스쿠터 뒤로 지나갈 때 이 안쪽을 다시 덮어 그립니다 */
const RIDER_HULL = [
  [344, 322], [436, 312], [468, 296], [492, 270], [548, 286], [574, 318],
  [592, 352], [596, 470], [590, 528], [560, 544], [470, 548], [392, 542],
  [356, 520], [344, 430],
];
const DELIVER_X = 640; // 우체통을 건네는 자리(스쿠터 바로 앞 도로)
const BOX = { baseY: 584, h: 140 };
const WIN = 80; // 건넬 수 있는 판정 폭(±)
const PERFECT_WIN = 30; // 한가운데 판정 폭(±)

/* 스쿠터 뒤 배달 상자 위에 꽂힌 엽서 자리 */
const HELD = { x: 356, y: 344, w: 44, h: 68 };

/* 시안 그림 속 초록 배달 상자 실루엣 — 꽂힌 엽서의 아래쪽을 이 안쪽 그림으로 덮습니다 */
const CRATE_HULL = [
  [350, 399], [404, 388], [434, 381], [437, 452], [352, 454],
];

const BEST_KEY = 'quoguri-postcard-best-v1';
const SOUND_KEY = 'quoguri-postcard-sound-v1';

const TAG_NAME = { rapeseed: '유채꽃', hallasan: '한라산', dolhareubang: '돌하르방' };

const ART = {
  bg: 'game-assets/original/postcard/stage.jpg',
  mailbox: 'game-assets/original/postcard/mailbox.png',
  tangerine: 'game-assets/original/postcard/tangerine.png',
  seagull: 'game-assets/original/postcard/seagull.png',
  rapeseed: 'game-assets/original/postcard/postcard-rapeseed.png',
  hallasan: 'game-assets/original/postcard/postcard-hallasan.png',
  dolhareubang: 'game-assets/original/postcard/postcard-dolhareubang.png',
};

/* 우체통이 배달 지점을 지나는 시각(전체 시간 대비 비율) */
const BOX_TIMES = [0.13, 0.28, 0.43, 0.57, 0.71, 0.86];

/* 손에 든 엽서 순서(deck)와 우체통이 원하는 엽서(boxes).
   boxes 안에 deck 순서가 그대로 들어 있어, 함정 우체통 하나만 잘 피하면 5장 모두 배달됩니다. */
const SCHEDULES = [
  { deck: ['rapeseed', 'hallasan', 'dolhareubang', 'hallasan', 'rapeseed'], boxes: ['rapeseed', 'hallasan', 'hallasan', 'dolhareubang', 'hallasan', 'rapeseed'] },
  { deck: ['hallasan', 'dolhareubang', 'rapeseed', 'hallasan', 'dolhareubang'], boxes: ['hallasan', 'rapeseed', 'dolhareubang', 'rapeseed', 'hallasan', 'dolhareubang'] },
  { deck: ['dolhareubang', 'hallasan', 'rapeseed', 'dolhareubang', 'hallasan'], boxes: ['rapeseed', 'dolhareubang', 'hallasan', 'rapeseed', 'dolhareubang', 'hallasan'] },
  { deck: ['rapeseed', 'dolhareubang', 'hallasan', 'rapeseed', 'dolhareubang'], boxes: ['rapeseed', 'dolhareubang', 'dolhareubang', 'hallasan', 'rapeseed', 'dolhareubang'] },
];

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

function initPostcard(canvas) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const sound = new SoundBoard(SOUND_KEY);
  const particles = new Particles(360);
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
    pads: $$('[data-pad="throw"]'),
  };

  const art = {};

  const state = {
    phase: 'title',
    t: 0,
    remain: TOTAL_KM,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    stamps: 0,
    perfects: 0,
    oranges: 0,
    cards: [...SCHEDULES[0].deck],
    stampsCards: [],
    plan: [],
    boxes: [],
    fruits: [],
    flights: [],
    gulls: [],
    streaks: [],
    nextFruitAt: 5,
    busy: false,
    matchNow: false,
    windowBox: null,
    flash: 0,
    dustAt: 0,
    sway: 0,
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
    const schedule = pick(SCHEDULES);
    state.t = 0;
    state.remain = TOTAL_KM;
    state.score = 0;
    state.stamps = 0;
    state.perfects = 0;
    state.oranges = 0;
    state.cards = [...schedule.deck];
    state.stampsCards = [];
    state.plan = schedule.boxes.map((tag, index) => ({
      id: index,
      tag,
      at: BOX_TIMES[index] * RUN_TIME - (1080 - DELIVER_X) / WORLD,
      spawned: false,
    }));
    state.boxes = [];
    state.fruits = [];
    state.flights = [];
    state.streaks = [];
    state.gulls = [0, 1].map(() => ({
      x: rand(120, 900),
      y: rand(70, 180),
      speed: rand(12, 26),
      scale: rand(0.42, 0.66),
      phase: rand(0, TAU),
    }));
    state.nextFruitAt = 5.2;
    state.busy = false;
    state.matchNow = false;
    state.windowBox = null;
    state.flash = 0;
    state.dustAt = 0;
    state.sway = 0;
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
    announce('엽서 배달을 시작해요. 우체통이 원하는 엽서와 지금 든 엽서가 같을 때만 건네세요.');
  };

  const rankOf = () => {
    if (state.stamps >= 5) return 'S';
    if (state.stamps === 4) return 'A';
    if (state.stamps === 3) return 'B';
    return 'C';
  };

  const finish = () => {
    state.phase = state.stamps >= 3 ? 'clear' : 'fail';
    state.busy = false;
    sound.stopMusic();
    state.best = Math.max(state.best, state.score);
    writeNumber(BEST_KEY, state.best);
    const panel = state.phase === 'clear' ? ui.panels.clear : ui.panels.fail;
    if (panel) {
      const setText = (selector, value) => {
        const node = panel.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('[data-final-score]', state.score.toLocaleString('ko-KR'));
      setText('[data-final-stamps]', `${state.stamps} / 5`);
      setText('[data-final-perfect]', String(state.perfects));
      setText('[data-final-orange]', `${state.oranges}개`);
      setText('[data-final-best]', state.best.toLocaleString('ko-KR'));
      setText('[data-final-rank]', rankOf());
    }
    if (state.phase === 'clear') {
      sound.perfect();
      const comment = ui.panels.clear?.querySelector('[data-final-comment]');
      if (comment) {
        comment.textContent =
          state.stamps === 5
            ? '엽서 다섯 장을 모두 배달했어요. 우체국장님이 오늘의 배달왕으로 뽑았습니다.'
            : '배달 완료! 못 넣은 엽서는 내일 다시 배달하면 돼요.';
      }
      announce(`도착했어요. 엽서 ${state.stamps}장을 배달했고 ${state.score}점입니다.`);
    } else {
      announce(`해가 졌어요. 엽서 ${state.stamps}장을 배달했고 ${state.score}점입니다.`);
    }
    showPanel(state.phase);
  };

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      showPanel('pause');
      sound.stopMusic();
    } else if (state.phase === 'paused' && !force) {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('shop');
    }
  };

  const toggleSound = () => {
    sound.setMuted(!sound.muted);
  };

  /* ── 엽서 건네기 ───────────────────────────────────────── */

  const nearestBox = () => {
    let best = null;
    let gap = Infinity;
    for (const box of state.boxes) {
      if (box.state !== 'live') continue;
      const distance = Math.abs(box.predicted - DELIVER_X);
      if (distance <= WIN && distance < gap) {
        gap = distance;
        best = box;
      }
    }
    return best;
  };

  const throwCard = () => {
    if (state.phase === 'title') {
      startRun();
      return;
    }
    if (state.phase !== 'playing' || state.busy) return;

    const card = state.cards[0];
    if (!card) {
      floaters.add('엽서를 다 건넸어요', RIDER.x - 40, RIDER.feet - 240, { color: PALETTE.brownSoft, size: 16 });
      sound.plop();
      return;
    }

    const box = nearestBox();
    state.cards.shift();
    state.busy = true;

    if (!box) {
      sound.miss();
      state.flights.push({
        card,
        box: null,
        match: false,
        perfect: false,
        target: { x: 1120, y: 200 },
        t: 0,
        dur: FLIGHT * 1.3,
        arc: 120,
        spin: -2.2,
      });
      floaters.add('우체통이 멀어요', RIDER.x + 40, RIDER.feet - 240, { color: PALETTE.red, size: 15 });
      announce('우체통이 아직 멀어서 엽서를 놓쳤어요.');
      return;
    }

    const perfect = Math.abs(box.predicted - DELIVER_X) <= PERFECT_WIN;
    box.state = 'target';
    state.flights.push({ card, box, match: box.tag === card, perfect, t: 0, dur: FLIGHT, arc: 74, spin: 0.9 });
    sound.dash();
  };

  const resolveFlight = (flight) => {
    const { box, match, perfect, card } = flight;
    state.busy = false;
    if (!box) return;

    const x = box.x;
    const y = BOX.baseY - BOX.h * 0.78;
    box.state = match ? 'done' : 'bounced';
    box.doneAt = state.t;

    if (match) {
      state.stamps += 1;
      if (perfect) state.perfects += 1;
      state.score += 1000 + (perfect ? 400 : 0);
      state.stampsCards = [...state.stampsCards, card];
      particles.burst(x, y, {
        count: perfect ? 24 : 14,
        colors: ['#FFD25E', '#A9CB9B', '#FFFDF6', '#F7E3B0'],
        speed: perfect ? 230 : 170,
        size: 4,
        gravity: 240,
        life: 0.8,
      });
      floaters.add(perfect ? '완벽 배달 +1,400' : '배달 성공 +1,000', x, y - 30, {
        color: perfect ? PALETTE.gold : '#3E8C6A',
        size: perfect ? 18 : 16,
      });
      if (perfect) sound.perfect();
      else {
        sound.good();
        sound.coin();
      }
      announce(`엽서 ${state.stamps}장 배달. 남은 거리 ${state.remain.toFixed(1)}킬로미터.`);
    } else {
      particles.burst(x, y, { count: 10, colors: ['#D8C3AE', '#B49A86', '#FFF7EA'], speed: 140, size: 4, gravity: 300, life: 0.6 });
      floaters.add('반송!', x, y - 26, { color: PALETTE.red, size: 17 });
      sound.miss();
      announce(`${TAG_NAME[box.tag]} 우체통에 다른 엽서를 넣어 반송됐어요.`);
    }
    state.flash = match ? 0.18 : 0.08;
  };

  /* ── 업데이트 ──────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    const progress = clamp(state.t / RUN_TIME);
    state.remain = Math.max(0, TOTAL_KM * (1 - progress));

    for (const plan of state.plan) {
      if (!plan.spawned && state.t >= plan.at) {
        plan.spawned = true;
        state.boxes.push({
          id: plan.id,
          tag: plan.tag,
          x: 1080,
          state: 'live',
          predicted: 1080,
          bob: rand(0, TAU),
        });
      }
    }

    for (const box of state.boxes) {
      box.x -= WORLD * dt;
      box.predicted = box.x - WORLD * FLIGHT;
      if (box.state === 'live' && box.x < DELIVER_X - 140) box.state = 'passed';
    }
    state.boxes = state.boxes.filter((box) => box.x > -150);

    state.windowBox = nearestBox();
    state.matchNow = Boolean(state.windowBox && state.windowBox.tag === state.cards[0]);

    if (state.t >= state.nextFruitAt) {
      const count = randInt(1, 3);
      for (let i = 0; i < count; i += 1) {
        state.fruits.push({ x: 1040 + i * 52, y: rand(548, 578), phase: rand(0, TAU), dead: false });
      }
      state.nextFruitAt = state.t + rand(4.6, 7.2);
    }
    for (const fruit of state.fruits) {
      fruit.x -= WORLD * dt * 1.02;
      if (!fruit.dead && fruit.x < RIDER.x + 110 && fruit.x > RIDER.x - 40 && Math.abs(fruit.y - 560) < 60) {
        fruit.dead = true;
        state.oranges += 1;
        state.score += 150;
        sound.coin();
        floaters.add('+150', fruit.x, fruit.y - 24, { color: '#C4762A', size: 15, life: 0.8 });
        particles.burst(fruit.x, fruit.y, { count: 7, colors: ['#FFC078', '#FFD25E', '#FFF7EA'], speed: 110, size: 4, gravity: 200, life: 0.5 });
      }
    }
    state.fruits = state.fruits.filter((fruit) => !fruit.dead && fruit.x > -60);

    for (const flight of state.flights) {
      flight.t += dt;
      if (flight.t >= flight.dur) {
        resolveFlight(flight);
        flight.done = true;
      }
    }
    state.flights = state.flights.filter((flight) => !flight.done);

    for (const gull of state.gulls) {
      gull.x -= gull.speed * dt;
      if (gull.x < -70) {
        gull.x = rand(980, 1120);
        gull.y = rand(70, 180);
        gull.speed = rand(12, 26);
      }
    }

    state.dustAt -= dt;
    if (state.dustAt <= 0 && !reduceMotion) {
      state.dustAt = 0.1;
      particles.add({
        x: RIDER.x - 96,
        y: RIDER.feet - 12,
        vx: -rand(40, 100),
        vy: -rand(6, 34),
        gravity: 40,
        drag: 0.9,
        size: rand(3, 6),
        color: 'rgba(226, 210, 184, 0.75)',
        kind: 'dot',
        life: rand(0.32, 0.55),
        alpha: 0.6,
      });
    }
    if (!reduceMotion && Math.random() < dt * 10) {
      state.streaks.push({ x: 1000, y: rand(500, 566), len: rand(24, 56), alpha: rand(0.1, 0.24) });
    }
    for (const streak of state.streaks) {
      streak.x -= WORLD * 1.5 * dt;
      streak.alpha -= dt * 0.25;
    }
    state.streaks = state.streaks.filter((streak) => streak.x > -80 && streak.alpha > 0);

    state.flash = Math.max(0, state.flash - dt * 2.4);
    state.sway += dt;

    particles.update(dt);
    floaters.update(dt);

    if (state.t >= RUN_TIME) finish();
  };

  const updateIdle = (dt) => {
    state.sway += dt;
    for (const gull of state.gulls) {
      gull.x -= gull.speed * dt * 0.5;
      if (gull.x < -70) gull.x = rand(980, 1120);
    }
    particles.update(dt);
    floaters.update(dt);
    state.flash = Math.max(0, state.flash - dt * 2.4);
  };

  /* ── 그리기 ────────────────────────────────────────────── */

  let uiK = 1;
  const measureUi = () => {
    const width = canvas.getBoundingClientRect().width || W;
    uiK = width > 0 && width < 620 ? 1.34 : 1;
  };

  const drawGulls = () => {
    for (const gull of state.gulls) {
      const flap = Math.sin(state.t * 4 + gull.phase) * 0.14;
      drawSprite(ctx, art.seagull, gull.x, gull.y, 34 * gull.scale, { flip: true, rotate: flap });
    }
  };

  /** 시안의 HUD 세 판 */
  const drawHud = () => {
    /* 좌상단 — 남은 거리 */
    ctx.save();
    if (uiK !== 1) ctx.scale(uiK, uiK);

    hudBoard(ctx, 8, 14, 152, 86);
    boardText(ctx, '남은 거리', 24, 40, { size: 13, color: PALETTE.brownSoft });
    boardText(ctx, state.remain.toFixed(1), 24, 80, { size: 29 });
    const numWidth = textWidth(ctx, state.remain.toFixed(1), 29);
    boardText(ctx, 'km', 24 + numWidth + 3, 80, { size: 16, color: PALETTE.brownSoft });

    /* 좌상단 — 귤 */
    hudBoard(ctx, 8, 108, 144, 64);
    if (art.tangerine) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const th = 32;
      const tw = (art.tangerine.width / art.tangerine.height) * th;
      ctx.drawImage(art.tangerine, 22, 124, tw, th);
      ctx.restore();
    }
    boardText(ctx, `× ${state.oranges}`, 62, 152, { size: 22 });
    ctx.restore();

    /* 우상단 — 엽서 n/5 우표 칸 */
    const boxW = 222;
    const boxH = 98;
    ctx.save();
    if (uiK !== 1) {
      ctx.translate(W, 0);
      ctx.scale(uiK, uiK);
      ctx.translate(-W, 0);
    }
    const bx = W - 12 - boxW;
    hudBoard(ctx, bx, 12, boxW, boxH);

    const countText = `엽서 ${state.stamps}/5`;
    boardText(ctx, countText, bx + boxW / 2, 40, { size: 15, align: 'center' });

    const slotW = 34;
    const slotH = 44;
    const gap = 6;
    const rowW = slotW * 5 + gap * 4;
    const startX = bx + (boxW - rowW) / 2;
    for (let index = 0; index < 5; index += 1) {
      const tag = state.stampsCards[index];
      const isNew = index === state.stampsCards.length - 1 && state.flash > 0.05;
      stampCard(ctx, startX + index * (slotW + gap), 48, slotW, slotH, tag ? art[tag] : null, {
        empty: !tag,
        glow: isNew ? { color: 'rgba(169, 203, 155, 0.65)', alpha: 0.9 } : null,
      });
    }
    ctx.restore();
  };

  /** 스쿠터 뒤 배달 상자에 꽂힌 '지금 든 엽서' */
  const drawHeldCards = () => {
    const held = state.cards[0];
    const next = state.cards[1];
    const scale = uiK !== 1 ? 1.22 : 1;
    const w = HELD.w * scale;
    const h = HELD.h * scale;
    const x = HELD.x;
    const y = HELD.y - (h - HELD.h);

    ctx.save();

    // 다음 엽서는 살짝 뒤로 비스듬히
    if (next && art[next]) {
      stampCard(ctx, x + 16, y + 4, w, h, art[next], { rotate: 0.26, dashed: false });
    }

    if (held && art[held]) {
      const glow = state.matchNow
        ? { color: 'rgba(169, 203, 155, 0.85)', alpha: 0.55 + Math.sin(state.t * 9) * 0.25 }
        : null;
      stampCard(ctx, x, y, w, h, art[held], { rotate: -0.07, glow, dashed: false });
    } else {
      stampCard(ctx, x, y, w, h, null, { empty: true, rotate: -0.07, dashed: false });
    }

    ctx.restore();
  };

  /** 꽂힌 엽서의 아래쪽을 시안 속 배달 상자 그림으로 덮어 '꽂힌' 모양을 만듭니다 */
  const drawCrateMask = () => {
    if (!art.bg) return;
    ctx.save();
    ctx.beginPath();
    CRATE_HULL.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.clip();
    drawCover(ctx, art.bg, W, H, { focusY: 0.5 });
    ctx.restore();
  };

  const drawBoxes = () => {
    for (const box of state.boxes) {
      const bob = Math.sin(state.t * 3 + box.bob) * 1.2;
      const live = box.state === 'live';
      const inWin = Math.abs(box.predicted - DELIVER_X) <= WIN;

      drawGroundShadow(ctx, box.x, BOX.baseY - 6, 34, 7, 0.18);

      if (inWin && live) {
        ctx.save();
        ctx.globalAlpha = 0.22 + Math.sin(state.t * 8) * 0.1;
        ctx.fillStyle = box.tag === state.cards[0] ? '#8FD3AE' : '#FFD98A';
        ctx.beginPath();
        ctx.ellipse(box.x, BOX.baseY - 50, 62, 78, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = box.state === 'bounced' ? 0.6 : 1;
      drawSprite(ctx, art.mailbox, box.x, BOX.baseY + bob, BOX.h);
      ctx.restore();

      if (box.state === 'done') continue;

      // 머리 위 '받고 싶은 엽서'
      const tagW = 34 * (uiK !== 1 ? 1.22 : 1);
      const tagH = 44 * (uiK !== 1 ? 1.22 : 1);
      const tagX = box.x - tagW / 2;
      const tagY = BOX.baseY + bob - BOX.h - tagH - 8;
      const matched = box.tag === state.cards[0];
      stampCard(ctx, tagX, tagY, tagW, tagH, art[box.tag], {
        glow: inWin ? { color: matched ? 'rgba(120, 200, 160, 0.8)' : 'rgba(255, 214, 130, 0.8)', alpha: 0.9 } : null,
      });

      if (inWin && matched) {
        const label = '건네!';
        const lw = textWidth(ctx, label, 12) + 12;
        const chipX = tagX - lw - 5;
        ctx.save();
        ctx.globalAlpha = 0.94;
        hudBoard(ctx, chipX, tagY + 12, lw, 19, { cut: 3, border: 2, drop: 1, stitch: null, fill: '#F4FBEF' });
        boardText(ctx, label, chipX + lw / 2, tagY + 26, { size: 12, color: '#2F7D5F', align: 'center' });
        ctx.restore();
      }
    }
  };

  const drawFruits = () => {
    for (const fruit of state.fruits) {
      const bob = Math.sin(state.t * 3.4 + fruit.phase) * 4;
      drawGroundShadow(ctx, fruit.x, fruit.y + 18, 14, 4, 0.14);
      drawSprite(ctx, art.tangerine, fruit.x, fruit.y + bob + 18, 34);
    }
  };

  /** 시안 그림 속 스쿠터 실루엣 안쪽을 무대 판으로 다시 채웁니다 (우체통이 뒤로 지나감) */
  const drawRiderMask = () => {
    if (!art.bg) return;
    ctx.save();
    ctx.beginPath();
    RIDER_HULL.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.clip();
    drawCover(ctx, art.bg, W, H, { focusY: 0.5 });
    ctx.restore();
  };

  const drawStreaks = () => {
    ctx.save();
    for (const streak of state.streaks) {
      ctx.globalAlpha = clamp(streak.alpha);
      ctx.strokeStyle = '#FFF6DF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.lineTo(streak.x + streak.len, streak.y + 3);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawFlights = () => {
    for (const flight of state.flights) {
      const p = clamp(flight.t / flight.dur);
      const ease = easeOutCubic(p);
      const target = flight.box ? { x: flight.box.x, y: BOX.baseY - BOX.h * 0.78 } : flight.target;
      const x0 = HELD.x + HELD.w / 2;
      const y0 = HELD.y;
      const x = x0 + (target.x - x0) * ease;
      const y = y0 + (target.y - y0) * ease - Math.sin(p * Math.PI) * flight.arc;
      const card = art[flight.card];
      if (!card) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(flight.spin * p * 1.2);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1;
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(-13, -18, 26, 36);
      ctx.drawImage(card, -12, -17, 24, 34);
      ctx.restore();
    }
  };

  const drawFlash = () => {
    if (state.flash <= 0) return;
    ctx.save();
    ctx.globalAlpha = state.flash * 0.35;
    ctx.fillStyle = '#FFF6D8';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  const draw = () => {
    measureUi();
    view.begin();
    drawCover(ctx, art.bg, W, H, { focusY: 0.5 });
    drawGulls();
    drawStreaks();
    drawFruits();
    drawBoxes();
    drawRiderMask();
    drawHeldCards();
    drawCrateMask();
    drawFlights();
    particles.draw(ctx);
    floaters.draw(ctx);
    drawHud();
    drawFlash();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.focus?.({ preventScroll: true });
    throwCard();
  });

  ui.pads.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      throwCard();
    });
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === ' ' || key === 'Enter') {
      if (state.phase === 'title' || state.phase === 'clear' || state.phase === 'fail') {
        event.preventDefault();
        startRun();
        return;
      }
      if (state.phase === 'playing') {
        event.preventDefault();
        throwCard();
      }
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
    throw: throwCard,
  };

  showPanel('start');

  loadAll().then((images) => {
    Object.assign(art, images);
    state.gulls = [0, 1].map(() => ({
      x: rand(120, 900),
      y: rand(70, 180),
      speed: rand(12, 26),
      scale: rand(0.42, 0.66),
      phase: rand(0, TAU),
    }));
    if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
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
if (canvas) initPostcard(canvas);
