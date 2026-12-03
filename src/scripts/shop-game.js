/**
 * 쿼구리 간식 가게 — /game/quoguri-snack-shop/
 * ==========================================================
 * 손님의 주문표를 받아 재료를 순서대로 올리고, 불 조절 타이밍을 맞춰 내는
 * 타이쿤 · 타이밍 액션입니다. (슈의 라면가게 같은 조리 게임)
 *
 *  · 주문표: 2~4단계 재료를 순서대로 탭 (숫자 1~6)
 *  · 조리: 게이지가 초록 구간에 왔을 때 스페이스/탭
 *  · 콤보 · 피버 타임 · 단계별 난이도 · 웃긴 실수 반응
 *  · Web Audio 효과음·음악, 최고 점수는 이 브라우저에만 저장
 */
import {
  C,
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
  star,
  heart,
  sparkle,
  drawCritter,
  drawIngredient,
  INGREDIENTS,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from './game-kit.js';
import { loadArt, loadItems, drawItem, drawCover, drawSprite, drawGroundShadow, pixelPanel, pixelRect, pixelText, FONT_DOT } from './game-art.js';

const W = 960;
const H = 600;
const BEST_KEY = 'quoguri-snack-best-v1';
const SOUND_KEY = 'quoguri-snack-sound-v1';

const RECIPES = [
  { name: '귤 생크림 빵', steps: ['tangerine', 'cream'], value: 120 },
  { name: '버터 딸기 스콘', steps: ['butter', 'strawberry'], value: 130 },
  { name: '초코 말차 쿠키', steps: ['choco', 'matcha'], value: 140 },
  { name: '생크림 귤 샌드', steps: ['cream', 'tangerine'], value: 125 },
  { name: '말차 귤 케이크', steps: ['matcha', 'tangerine', 'cream'], value: 175 },
  { name: '딸기 버터 타르트', steps: ['butter', 'strawberry', 'cream'], value: 185 },
  { name: '초코 딸기 컵케이크', steps: ['choco', 'strawberry', 'cream'], value: 195 },
  { name: '귤 초코 브라우니', steps: ['butter', 'choco', 'tangerine'], value: 190 },
  { name: '말차 딸기 케이크', steps: ['matcha', 'strawberry', 'cream', 'tangerine'], value: 250 },
  { name: '초코 버터 귤 파이', steps: ['butter', 'choco', 'tangerine', 'cream'], value: 260 },
];

const CUSTOMERS = [
  { name: '몽실 쿼카', kind: 'quokka', tint: null, hat: null, scarf: null, lines: ['오늘도 왔어요!', '따끈한 거 주세요'] },
  { name: '보라 쿼카', kind: 'quokka', tint: '#F0E4FA', hat: 'bow', scarf: '#E3D2F6', lines: ['디저트 하나요~', '달콤한 걸로!'] },
  { name: '토순이', kind: 'bunny', tint: '#FDF2F4', hat: null, scarf: '#F6B8C2', lines: ['오늘 기분 최고예요', '빵 냄새 좋다!'] },
  { name: '나비', kind: 'cat', tint: '#F7E3C8', hat: null, scarf: '#BFE3CF', lines: ['냐옹, 하나 주세요', '귤 들어간 거!'] },
  { name: '곰돌이', kind: 'bear', tint: '#EED9C4', hat: 'beanie', scarf: '#D8C7F2', lines: ['출근 전에 하나!', '포장 말고요'] },
  { name: '꽃쿼카', kind: 'quokka', tint: '#F6E3CE', hat: 'flower', scarf: null, lines: ['오늘도 화이팅!', '여기 간식 최고'] },
];

function initShop(canvas) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const sound = new SoundBoard(SOUND_KEY);
  const particles = new Particles();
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
    score: $('[data-hud-score]'),
    best: $('[data-hud-best]'),
    combo: $('[data-hud-combo]'),
    comboWrap: $('[data-hud-combo-wrap]'),
    hearts: $$('[data-heart]'),
    feverFill: $('[data-hud-fever-fill]'),
    fever: $('[data-hud-fever]'),
    live: $('[data-game-live]'),
    finalScore: $('[data-final-score]'),
    finalBest: $('[data-final-best]'),
    finalCombo: $('[data-final-combo]'),
    finalServed: $('[data-final-served]'),
    finalRank: $('[data-final-rank]'),
    startBest: $('[data-start-best]'),
    floatCount: $('[data-float-count]'),
  };

  const state = {
    phase: 'title',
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
    feverPulse: 0,
    shake: 0,
    flash: 0,
    customer: null,
    ticket: null,
    timing: null,
    chefMood: null,
    spawnTimer: 0,
    levelBanner: 0,
    banner: null,
    serve: null,
    chefWave: 0,
    idleCustomer: null,
    hoverJar: -1,
    blink: 0,
    plateWobble: 0,
    nextBlink: 2.4,
    sparkleRain: 0,
  };

  /* ── HUD ──────────────────────────────────────────────── */

  const syncHud = () => {
    if (ui.score) ui.score.textContent = state.score.toLocaleString('ko-KR');
    if (ui.best) ui.best.textContent = state.best.toLocaleString('ko-KR');
    if (ui.combo) ui.combo.textContent = String(state.combo);
    if (ui.comboWrap) ui.comboWrap.classList.toggle('is-live', state.combo >= 2);
    if (ui.comboWrap) ui.comboWrap.classList.toggle('is-hot', state.combo >= 5);
    ui.hearts.forEach((node) => node.classList.toggle('is-lost', Number(node.dataset.heart) >= state.hearts));
    const feverRatio = state.feverTime > 0 ? state.feverTime / 8 : state.fever / 100;
    if (ui.feverFill) ui.feverFill.style.width = `${clamp(feverRatio) * 100}%`;
    if (ui.fever) ui.fever.classList.toggle('is-active', state.feverTime > 0);
    if (ui.sound) {
      const on = !sound.muted;
      ui.sound.dataset.on = String(on);
      ui.sound.setAttribute('aria-pressed', String(on));
      ui.sound.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
    }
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

  /* ── 흐름 ─────────────────────────────────────────────── */

  const pickRecipe = (level) => {
    let steps;
    if (level <= 1) steps = 2;
    else if (level === 2) steps = chance(0.35) ? 3 : 2;
    else if (level === 3) steps = 3;
    else if (level === 4) steps = chance(0.5) ? 4 : 3;
    else steps = chance(0.55) ? 4 : 3;
    const pool = RECIPES.filter((recipe) => recipe.steps.length === steps);
    return pick(pool);
  };

  const patienceFor = (level) => Math.max(7.6, 15.5 - (level - 1) * 1.15);

  const resetRun = () => {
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
    state.ticket = null;
    state.timing = null;
    state.serve = null;
    state.chefMood = null;
    state.banner = null;
    state.spawnTimer = 0.55;
    state.time = 0;
    state.levelBanner = 0;
    state.sparkleRain = 0;
    particles.reset();
    floaters.reset();
    syncHud();
  };

  const startRun = () => {
    sound.unlock();
    sound.startMusic('shop');
    sound.setRate(1);
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    announce('영업을 시작합니다. 주문표에 적힌 순서대로 재료를 올려 주세요.');
  };

  const gameOver = () => {
    state.phase = 'over';
    state.timing = null;
    sound.stopMusic();
    sound.plop();
    if (state.score > state.best) {
      state.best = state.score;
      writeNumber(BEST_KEY, state.best);
    }
    const rank =
      state.score >= 5200 ? 'S' : state.score >= 3600 ? 'A' : state.score >= 2200 ? 'B' : state.score >= 900 ? 'C' : 'D';
    if (ui.finalScore) ui.finalScore.textContent = state.score.toLocaleString('ko-KR');
    if (ui.finalBest) ui.finalBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.finalCombo) ui.finalCombo.textContent = String(state.maxCombo);
    if (ui.finalServed) ui.finalServed.textContent = String(state.served);
    if (ui.finalRank) ui.finalRank.textContent = rank;
    syncHud();
    showPanel('over');
    announce(`영업 종료! ${state.score}점, 손님 ${state.served}명을 모셨어요.`);
  };

  const spawnCustomer = () => {
    const base = pick(CUSTOMERS);
    const recipe = pickRecipe(state.level);
    const patience = patienceFor(state.level);
    state.customer = {
      ...base,
      x: 1080,
      expr: 'happy',
      state: 'walk',
      timer: 0,
      bob: 0,
      line: pick(base.lines),
      blink: 0,
    };
    state.ticket = {
      recipe,
      index: 0,
      added: [],
      patience,
      max: patience,
      quality: null,
      resultAt: 0,
    };
    state.timing = null;
    announce(`손님: ${recipe.name} 주문이 들어왔어요.`);
  };

  const chefSay = (expr, time = 1.1) => {
    state.chefMood = { expr, t: time };
  };

  const chefExpr = () => {
    if (state.chefMood) return state.chefMood.expr;
    if (state.feverTime > 0) return 'joy';
    if (state.timing) return 'focus';
    if (state.ticket && state.ticket.patience / state.ticket.max < 0.32) return 'panic';
    return 'happy';
  };

  const addFever = (amount) => {
    if (state.feverTime > 0) return;
    state.fever = clamp(state.fever + amount, 0, 100);
    if (state.fever >= 100) {
      state.fever = 100;
      state.feverTime = 8;
      state.feverPulse = 1;
      sound.fever();
      sound.setRate(1.16);
      state.banner = { text: '피버 타임!', sub: '8초 동안 점수가 두 배', t: 2.2, max: 2.2 };
      announce('피버 타임! 8초 동안 점수가 두 배예요.');
    }
  };

  const chooseIngredient = (id) => {
    if (state.phase !== 'playing' || !state.customer || state.customer.state !== 'wait') return;
    if (!state.ticket || state.timing) return;
    const { recipe, index } = state.ticket;

    if (recipe.steps[index] !== id) {
      state.combo = 0;
      state.ticket.patience = Math.max(0.4, state.ticket.patience - 2.4);
      state.shake = 1;
      state.plateWobble = 1;
      sound.splat();
      chefSay('panic', 0.9);
      const jarIndex = INGREDIENTS.findIndex((item) => item.id === id);
      const jar = jarRects[jarIndex];
      if (jar) {
        particles.burst(jar.x + jar.w / 2, jar.y + 10, {
          count: 12,
          colors: ['#C9A17E', '#E7C9A8', '#B78C63'],
          speed: 210,
          size: 4,
          gravity: 620,
        });
      }
      floaters.add('순서가 바뀌었어요!', PLATE.x, PLATE.y - 96, { color: '#C9624F', size: 21 });
      announce('재료 순서가 달라요. 주문표를 다시 확인해 주세요.');
      return;
    }

    state.ticket.added.push(id);
    state.ticket.index += 1;
    sound.pop();
    particles.burst(500, 400, { count: 8, colors: [C.white, C.butter, C.gold], speed: 130, size: 3.4, gravity: 180 });
    floaters.add('+ 조리', PLATE.x, PLATE.y - 84, { color: C.cocoaSoft, size: 17 });

    if (state.ticket.index >= recipe.steps.length) startTiming();
  };

  const startTiming = () => {
    const speed = 0.82 + (state.level - 1) * 0.08;
    state.timing = {
      pos: chance(0.5) ? 0 : 1,
      dir: chance(0.5) ? 1 : -1,
      speed,
      elapsed: 0,
      result: null,
      delay: 0,
    };
    sound.click();
    announce('불 조절! 초록 구간에서 스페이스를 누르세요.');
  };

  const timingZone = () => {
    const perfect = Math.max(0.042, 0.075 - (state.level - 1) * 0.004);
    return { perfect, good: 0.16 };
  };

  const lockTiming = () => {
    if (!state.timing || state.timing.result) return;
    const { perfect, good } = timingZone();
    const distance = Math.abs(state.timing.pos - 0.5);
    const result = distance <= perfect ? 'perfect' : distance <= good ? 'good' : 'miss';
    state.timing.result = result;
    state.timing.delay = 0;

    if (result === 'perfect') {
      sound.perfect();
      particles.burst(500, 330, {
        count: 22,
        colors: [C.gold, C.butter, C.white],
        speed: 210,
        size: 4.4,
        gravity: 300,
      });
      floaters.add('완벽해요!', PLATE.x, PLATE.y - 110, { color: '#3E9B72', size: 30 });
      state.flash = 0.5;
      chefSay('joy', 1.2);
    } else if (result === 'good') {
      sound.good();
      floaters.add('좋아요!', PLATE.x, PLATE.y - 108, { color: C.cocoa, size: 26 });
      chefSay('happy', 0.8);
    } else {
      sound.miss();
      state.shake = 0.8;
      particles.burst(500, 360, { count: 14, colors: ['#7B6A5A', '#9C8B79', '#C7B7A4'], speed: 150, size: 5, gravity: 120 });
      floaters.add('살짝 탔어요…', PLATE.x, PLATE.y - 108, { color: '#B26A4E', size: 24 });
      chefSay('sad', 1.4);
    }
    announce(
      result === 'perfect'
        ? '완벽한 불 조절!'
        : result === 'good'
          ? '좋은 타이밍이에요.'
          : '조금 탔지만 손님께 내요.'
    );
  };

  const serveDish = (quality) => {
    if (!state.customer || !state.ticket) return;
    const { recipe } = state.ticket;
    const comboMult = 1 + Math.min(state.combo, 40) * 0.04;
    const qualityMult = quality === 'perfect' ? 1.25 : quality === 'good' ? 1 : 0.7;
    const feverMult = state.feverTime > 0 ? 2 : 1;
    const pay = Math.max(40, Math.round((recipe.value * comboMult * qualityMult * feverMult) / 10) * 10);

    state.score += pay;
    state.served += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    if (state.score > state.best) {
      state.best = state.score;
      writeNumber(BEST_KEY, state.best);
    }
    addFever(quality === 'perfect' ? 30 : 20);

    if (state.customer.state === 'wait') state.customer.state = 'eat';
    state.customer.timer = 1.25;
    state.customer.expr = quality === 'miss' ? 'munch' : 'joy';
    state.serve = {
      t: 0,
      fromX: PLATE.x,
      fromY: PLATE.y - 22,
      toX: state.customer.x - 46,
      toY: 486,
      steps: [...recipe.steps],
      quality,
    };
    state.ticket.added = [];
    state.ticket.quality = quality;
    state.timing = null;

    sound.coin();
    setTimeout(() => sound.coin(), 120);
    particles.burst(state.customer.x - 74, 472, {
      count: 10,
      colors: [C.berry, C.white, C.butter],
      speed: 150,
      size: 5,
      gravity: 120,
      kind: 'heart',
    });
    floaters.add(`+${pay.toLocaleString('ko-KR')}`, 604, 344, {
      color: quality === 'perfect' ? '#D9962F' : C.cocoa,
      size: 30,
    });
    if (state.combo >= 2) {
      floaters.add(`${state.combo} 콤보!`, 520, 382, { color: C.lilacDeep, size: 20, life: 0.9 });
    }

    const nextLevel = 1 + Math.floor(state.served / 4);
    if (nextLevel > state.level) {
      state.level = nextLevel;
      state.levelBanner = 2.6;
      particles.confetti(500, 240, 30);
      sound.power();
    }
    syncHud();
    announce(`${pay}원 받았어요. 지금 ${state.score}점, ${state.combo}콤보.`);
  };

  const failCustomer = () => {
    if (!state.customer) return;
    state.hearts -= 1;
    state.combo = 0;
    state.shake = 1.2;
    state.customer.expr = 'sad';
    state.customer.state = 'leave';
    state.customer.timer = 0;
    state.timing = null;
    sound.hurt();
    floaters.add('손님이 나갔어요…', 640, 420, { color: '#C9624F', size: 24, life: 1.5 });
    particles.burst(state.customer.x, 500, { count: 12, colors: ['#C7B7A4', '#9C8B79'], speed: 120, size: 6, gravity: 240 });
    chefSay('sad', 1.4);
    syncHud();
    announce(`손님이 기다리다 나갔어요. 남은 하트 ${state.hearts}개.`);
    if (state.hearts <= 0) {
      window.setTimeout(() => gameOver(), 550);
    }
  };

  /* ── 업데이트 ─────────────────────────────────────────── */

  const update = (dt) => {
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.6);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);
    if (state.levelBanner > 0) state.levelBanner -= dt;
    if (state.banner) {
      state.banner.t -= dt;
      if (state.banner.t <= 0) state.banner = null;
    }
    if (state.chefMood) {
      state.chefMood.t -= dt;
      if (state.chefMood.t <= 0) state.chefMood = null;
    }
    if (state.plateWobble > 0) state.plateWobble = Math.max(0, state.plateWobble - dt * 2.4);
    particles.update(dt);
    floaters.update(dt);

    state.nextBlink -= dt;
    if (state.nextBlink <= 0) {
      state.blink = 1;
      state.nextBlink = rand(2.2, 4.6);
    }
    if (state.blink > 0) state.blink = Math.max(0, state.blink - dt * 4);

    if (state.feverTime > 0) {
      const before = state.feverTime;
      state.feverTime = Math.max(0, state.feverTime - dt);
      if (before > 0 && state.feverTime === 0) {
        sound.setRate(1);
        announce('피버 타임이 끝났어요.');
      }
      if (chance(dt * 26)) {
        particles.add({
          x: rand(0, W),
          y: -10,
          vy: rand(60, 140),
          vx: rand(-20, 20),
          size: rand(3, 7),
          color: pick([C.gold, C.butter, C.white, C.berry]),
          kind: pick(['star', 'confetti', 'dot']),
          life: rand(2, 3.4),
          gravity: 20,
          spin: rand(-4, 4),
        });
      }
    }

    if (state.phase !== 'playing') return;

    const c = state.customer;
    if (c) {
      if (c.state === 'walk') {
        c.x = lerp(c.x, 836, 1 - Math.pow(0.0016, dt));
        c.bob = Math.sin(state.time * 10) * 3;
        if (c.x - 836 < 2) {
          c.x = 836;
          c.state = 'wait';
          c.bob = 0;
        }
      } else if (c.state === 'leave') {
        c.x += dt * 430;
        c.bob = -Math.abs(Math.sin(state.time * 12)) * 6;
        if (c.x > 1120) {
          state.customer = null;
          state.ticket = null;
          state.serve = null;
          state.spawnTimer = 0.5;
        }
      } else if (c.state === 'eat') {
        c.timer -= dt;
        c.bob = Math.sin(state.time * 14) * 2;
        if (c.timer <= 0) {
          c.state = 'leave';
          c.expr = 'joy';
        }
      }
    } else {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.hearts > 0) spawnCustomer();
    }

    if (state.ticket && state.customer && state.customer.state === 'wait') {
      state.ticket.patience -= dt * (state.feverTime > 0 ? 1.1 : 1);
      if (state.ticket.patience <= 0) failCustomer();
    }

    if (state.timing && !state.timing.result) {
      const timing = state.timing;
      timing.pos += timing.dir * timing.speed * dt;
      if (timing.pos > 1) {
        timing.pos = 1;
        timing.dir = -1;
      } else if (timing.pos < 0) {
        timing.pos = 0;
        timing.dir = 1;
      }
      timing.elapsed += dt;
      if (timing.elapsed > 3.1) lockTiming();
    } else if (state.timing && state.timing.result) {
      state.timing.delay += dt;
      if (state.timing.delay > 0.55) {
        const quality = state.timing.result;
        state.timing = null;
        serveDish(quality);
      }
    }

    if (state.serve) state.serve.t = Math.min(1.4, state.serve.t + dt);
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
    if (state.chefMood) {
      state.chefMood.t -= dt;
      if (state.chefMood.t <= 0) state.chefMood = null;
    }
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  const art = { shopBg: null, chef: null, quokka: null, cat: null, bunny: null, bear: null };
  loadArt(['shopBg', 'chef', 'quokka', 'cat', 'bunny', 'bear']).then((loaded) => Object.assign(art, loaded));

  // 재료·접시·빵 스프라이트 (게임에 쓰는 것만 미리 불러옵니다)
  const items = {};
  loadItems(['tangerine', 'cream', 'matcha', 'strawberry', 'butter', 'choco', 'plate', 'cake']).then((loaded) =>
    Object.assign(items, loaded)
  );

  /** 재료 아이콘 — 픽셀 스프라이트를 우선 쓰고, 아직 없으면 예전 도형으로 그립니다. */
  const paintIngredient = (id, x, y, size) => {
    if (drawItem(ctx, items[id], x, y, size)) return;
    drawIngredient(ctx, id, x, y, size);
  };

  /** 무대 배치 — 배경 그림(카운터 윗면 466px)에 맞춘 좌표입니다. */
  const CHEF = { x: 262, feet: 468, height: 214 };
  const PLATE = { x: 636, y: 490 };
  const CUSTOMER_FEET = 578;
  const jarRects = [];

  const spriteFor = (kind) => art[kind] || art.quokka || null;

  const drawBackground = () => {
    if (art.shopBg) {
      drawCover(ctx, art.shopBg, W, H);
    } else {
      const wall = ctx.createLinearGradient(0, 0, 0, H);
      wall.addColorStop(0, '#FFEBD2');
      wall.addColorStop(0.7, '#F7D9BC');
      wall.addColorStop(1, '#E1B58D');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, W, H);
    }

    // 창문에서 들어오는 빛 — 아주 옅게 깔아 공간을 밝힙니다
    ctx.save();
    const shaft = ctx.createLinearGradient(120, 0, 520, 520);
    shaft.addColorStop(0, 'rgba(255, 240, 205, 0.28)');
    shaft.addColorStop(1, 'rgba(255, 240, 205, 0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(300, 0);
    ctx.lineTo(560, 470);
    ctx.lineTo(240, 470);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 비네트 — 가장자리를 살짝 가라앉혀 캐릭터가 떠 보이지 않게
    const vignette = ctx.createRadialGradient(W / 2, H * 0.44, H * 0.42, W / 2, H * 0.5, H * 1.02);
    vignette.addColorStop(0, 'rgba(92, 56, 34, 0)');
    vignette.addColorStop(1, 'rgba(92, 56, 34, 0.2)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
  };

  /** 픽셀 하트 — 감정 말풍선에 씁니다 */
  const pixelHeart = (x, y, size, color = C.berryDeep) => {
    const u = size / 4;
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(x - u * 1.6, y - u * 1.2, u * 1.2, u * 1.2);
    ctx.fillRect(x + u * 0.4, y - u * 1.2, u * 1.2, u * 1.2);
    ctx.fillRect(x - u * 1.8, y - u * 0.2, u * 3.6, u * 1.2);
    ctx.fillRect(x - u * 1.2, y + u, u * 2.4, u * 0.6);
    ctx.fillRect(x - u * 0.4, y + u * 1.6, u * 0.8, u * 0.4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(x - u * 1.2, y - u * 0.9, u * 0.5, u * 0.5);
    ctx.restore();
  };

  /** 감정 표시 — 머리 위에 뜨는 작은 픽셀 말풍선 */
  const drawEmote = (x, y, kind, t) => {
    if (!kind) return;
    const bob = Math.sin(t * 5) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.globalAlpha = 0.96;

    const tones = {
      joy: { fill: '#FFF4F6', line: '#C4576E' },
      focus: { fill: '#FFF8E6', line: '#C08A3E' },
      panic: { fill: '#EAF6FF', line: '#5E8FA8' },
      sad: { fill: '#F1EFEA', line: '#8A7A6C' },
      heart: { fill: '#FFF4F6', line: '#C4576E' },
    };
    const tone = tones[kind] || tones.focus;
    pixelPanel(ctx, -20, -20, 40, 36, { fill: tone.fill, line: tone.line, inner: null, drop: 3, radius: 8, border: 3 });

    if (kind === 'joy') {
      pixelHeart(0, 0, 18);
    } else if (kind === 'panic') {
      ctx.fillStyle = '#7BB7D6';
      ctx.fillRect(-3, -10, 6, 12);
      ctx.fillRect(-4, 2, 8, 6);
      ctx.fillStyle = '#4E8CAC';
      ctx.fillRect(-4, 8, 8, 4);
    } else if (kind === 'sad') {
      ctx.fillStyle = tone.line;
      for (let i = 0; i < 3; i += 1) ctx.fillRect(-9 + i * 8, -1, 4, 4);
    } else {
      ctx.fillStyle = '#D9962F';
      ctx.fillRect(-2.5, -10, 5, 12);
      ctx.fillRect(-2.5, 5, 5, 5);
    }
    ctx.restore();
  };

  /** 재료 선반 — 손님이 오기 전부터 늘 놓여 있는 여섯 병 */
  const drawJars = () => {
    jarRects.length = 0;
    const jarW = 80;
    const jarH = 76;
    const gap = 7;
    const startX = 18;
    const y = 500;

    // 병을 받치는 낮은 나무 선반
    pixelPanel(ctx, startX - 14, y + jarH - 12, jarW * 6 + gap * 5 + 28, 34, {
      fill: '#D9A87B',
      line: '#6B4A34',
      inner: 'rgba(255, 246, 228, 0.4)',
      drop: 5,
      radius: 8,
      border: 3,
    });

    INGREDIENTS.forEach((item, index) => {
      const x = startX + index * (jarW + gap);
      jarRects.push({ x, y, w: jarW, h: jarH, id: item.id });

      const hovered = state.hoverJar === index && state.phase === 'playing';
      const active =
        state.ticket && !state.timing && state.customer?.state === 'wait' && state.ticket.recipe.steps[state.ticket.index] === item.id;
      const lift = hovered ? -6 : 0;

      ctx.save();
      ctx.translate(0, lift);

      // 유리병 — 네모난 도트 병
      pixelPanel(ctx, x, y, jarW, jarH, {
        fill: 'rgba(255, 250, 238, 0.94)',
        line: active ? '#D08A3A' : '#8A6553',
        inner: 'rgba(255, 255, 255, 0.75)',
        drop: 4,
        radius: 10,
        border: active ? 4 : 3,
      });

      // 병 속 재료 — 바닥에 깔린 알갱이
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 5, y + 26, jarW - 10, jarH - 34);
      ctx.clip();
      ctx.fillStyle = item.color;
      ctx.globalAlpha = 0.3;
      ctx.fillRect(x + 5, y + jarH - 22, jarW - 10, 16);
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x + 5, y + jarH - 24, jarW - 10, 2);
      ctx.restore();

      // 뚜껑
      ctx.fillStyle = item.color;
      ctx.fillRect(x + 10, y - 8, jarW - 20, 10);
      ctx.fillStyle = 'rgba(90, 62, 48, 0.45)';
      ctx.fillRect(x + 10, y - 8, jarW - 20, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(x + 13, y - 6, jarW - 26, 3);

      paintIngredient(item.id, x + jarW / 2, y + 34, 36);
      pixelText(ctx, item.label, x + jarW / 2, y + 64, {
        size: 11,
        color: '#5B4238',
        align: 'center',
      });

      // 숫자 키 배지
      ctx.fillStyle = '#FFFDF6';
      ctx.fillRect(x + jarW - 24, y + 6, 17, 15);
      ctx.strokeStyle = 'rgba(120, 88, 66, 0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + jarW - 24, y + 6, 17, 15);
      pixelText(ctx, item.key, x + jarW - 15.5, y + 19, { size: 11, color: '#7A5B49', align: 'center' });

      if (active) {
        const pulse = 0.4 + Math.sin(state.time * 6) * 0.3;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#FFD25E';
        ctx.lineWidth = 4;
        pixelRect(ctx, x - 6, y - 12, jarW + 12, jarH + 18, 12);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    });
  };

  /** 접시 — 픽셀 도트 접시 (스프라이트가 없으면 예전 타원으로 그립니다) */
  const drawPlateBase = (x, y) => {
    ctx.save();
    ctx.fillStyle = 'rgba(92, 60, 40, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 74, 16, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (drawItem(ctx, items.plate, x, y + 18, 64, { anchor: 'bottom' })) return;

    ctx.save();
    ctx.fillStyle = '#6B4F45';
    ctx.beginPath();
    ctx.ellipse(x, y, 74, 19, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 70, 17, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#F2E4D2';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 52, 11, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  /** 조리 중인 한 접시 — 빵 베이스 위에 재료 스프라이트를 층층이 올립니다 */
  const drawDish = (x, y, steps, quality) => {
    drawPlateBase(x, y);

    if (!steps.length) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#C9B79E';
      ctx.fillRect(x - 14, y - 6, 28, 4);
      ctx.restore();
      return;
    }

    // 빵(케이크 시트) 베이스 — 도트 스프라이트, 그림이 없으면 예전 타원
    if (!drawItem(ctx, items.cake, x, y - 8, 44, { anchor: 'bottom' })) {
      ctx.save();
      ctx.fillStyle = '#8A6553';
      ctx.beginPath();
      ctx.ellipse(x, y - 8, 46, 18, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#F5CE96';
      ctx.beginPath();
      ctx.ellipse(x, y - 10, 43, 15, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFE6BF';
      ctx.beginPath();
      ctx.ellipse(x - 6, y - 13, 30, 8, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 재료 층 — 고른 재료 스프라이트를 조금씩 줄이며 쌓아 올립니다
    const stackBase = y - 40;
    steps.forEach((step, index) => {
      const size = 44 - index * 5;
      const layerY = stackBase - index * 11;
      const sway = index % 2 === 0 ? -2 : 2;
      paintIngredient(step, x + sway, layerY, size);
    });

    if (quality === 'perfect') {
      sparkle(ctx, x + 46, y - 62, 11, C.gold, state.time * 2);
      sparkle(ctx, x - 50, y - 44, 8, C.white, -state.time * 1.6);
    } else if (quality === 'miss') {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = 'rgba(110, 98, 86, 0.6)';
      for (let i = 0; i < 3; i += 1) {
        ctx.fillRect(x - 12 + i * 12, y - 74 - i * 12 - Math.sin(state.time * 2 + i) * 5, 9, 9);
      }
      ctx.restore();
    }
  };

  const drawChef = () => {
    const bob = Math.sin(state.time * 2.2) * 2 + (state.phase === 'playing' ? Math.sin(state.time * 8) * 0.9 : 0);
    const expr = state.phase === 'title' ? 'joy' : chefExpr();
    const squashY = state.timing ? 1 + Math.sin(state.time * 11) * 0.018 : 1;

    drawGroundShadow(ctx, CHEF.x, CHEF.feet - 1, 58, 10, 0.2);

    if (art.chef) {
      drawSprite(ctx, art.chef, CHEF.x, CHEF.feet + bob, CHEF.height, {
        squashY,
        flip: false,
        alpha: 1,
      });
    } else {
      drawCritter(ctx, CHEF.x, CHEF.feet, {
        s: 1.2,
        kind: 'quokka',
        expr,
        t: state.time,
        bob,
        blink: state.blink,
        hat: 'chef',
        apron: true,
        arms: state.timing ? 'work' : 'hold',
      });
    }

    // 기분 표시 — 표정 대신 머리 위 말풍선으로 알려 줍니다
    const mood = chefExpr();
    if (mood === 'joy') drawEmote(CHEF.x + 66, CHEF.feet - CHEF.height - 4, 'joy', state.time);
    else if (mood === 'panic') drawEmote(CHEF.x + 66, CHEF.feet - CHEF.height - 4, 'panic', state.time);
    else if (mood === 'sad') drawEmote(CHEF.x + 66, CHEF.feet - CHEF.height - 4, 'sad', state.time);
    else if (state.timing) drawEmote(CHEF.x + 66, CHEF.feet - CHEF.height - 4, 'focus', state.time);
  };

  const drawCustomer = () => {
    const c = state.customer;
    if (!c) return;
    const sprite = spriteFor(c.kind);
    const impatient = c.state === 'wait' && state.ticket && state.ticket.patience / state.ticket.max < 0.3;
    const bounce = c.state === 'walk' || c.state === 'leave' ? Math.abs(Math.sin(state.time * 9)) * 7 : 0;
    const hop = c.state === 'eat' ? Math.abs(Math.sin(state.time * 12)) * 4 : 0;
    const idle = c.state === 'wait' ? Math.sin(state.time * 3.2) * 1.6 : 0;
    const height = 168;

    drawGroundShadow(ctx, c.x, CUSTOMER_FEET - 2, 46, 9, 0.22);

    if (sprite) {
      const jitter = impatient ? Math.sin(state.time * 26) * 1.6 : 0;
      drawSprite(ctx, sprite, c.x + jitter, CUSTOMER_FEET - bounce - hop + idle, height, {
        flip: true,
        squashY: c.state === 'eat' ? 1 + Math.sin(state.time * 12) * 0.03 : 1,
      });
    } else {
      drawCritter(ctx, c.x, CUSTOMER_FEET - bounce - hop, {
        s: 0.94,
        kind: c.kind,
        tint: c.tint,
        hat: c.hat,
        scarf: c.scarf,
        expr: impatient ? 'panic' : c.expr,
        t: state.time,
        face: -1,
        bob: c.bob,
        blink: c.blink,
      });
    }

    if (c.state === 'wait' && state.ticket) {
      const ratio = state.ticket.patience / state.ticket.max;
      const text = ratio < 0.3 ? '아직이요…?' : c.line;
      ctx.save();
      ctx.font = `700 13px ${FONT_DOT}`;
      const bw = Math.max(104, ctx.measureText(text).width + 34);
      const bx = clamp(c.x - bw / 2, 620, 954 - bw);
      const by = 358;
      pixelPanel(ctx, bx, by, bw, 42, {
        fill: ratio < 0.3 ? '#FFF0EC' : '#FFFDF6',
        line: ratio < 0.3 ? '#C4576E' : '#8A6553',
        inner: 'rgba(255, 255, 255, 0.7)',
        drop: 4,
        radius: 10,
        border: 3,
      });
      ctx.fillStyle = ratio < 0.3 ? '#FFF0EC' : '#FFFDF6';
      ctx.beginPath();
      ctx.moveTo(c.x - 9, by + 41);
      ctx.lineTo(c.x, by + 52);
      ctx.lineTo(c.x + 9, by + 41);
      ctx.closePath();
      ctx.fill();
      pixelText(ctx, text, bx + bw / 2, by + 27, {
        size: 13,
        color: ratio < 0.3 ? '#A8455C' : '#5B4238',
        align: 'center',
      });
      ctx.restore();

      if (ratio < 0.3) drawEmote(c.x + 52, 330, 'panic', state.time);
    }

    if (c.state === 'eat') {
      drawEmote(c.x + 46, 396, 'heart', state.time + 0.4);
      ctx.save();
      ctx.fillStyle = 'rgba(92, 66, 50, 0.75)';
      for (let i = 0; i < 4; i += 1) {
        const dx = -30 + i * 18 + Math.sin(state.time * 6 + i) * 3;
        ctx.fillRect(c.x + dx, 420 - Math.abs(Math.sin(state.time * 6 + i)) * 12, 4, 4);
      }
      ctx.restore();
    }
  };

  const drawTicket = () => {
    if (!state.ticket || !state.customer) return;
    const { recipe, index, patience, max, quality } = state.ticket;
    const x = 682;
    const y = 58;
    const w = 250;
    const h = 206;

    ctx.save();
    // 줄과 집게
    ctx.strokeStyle = 'rgba(120, 84, 60, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, 0);
    ctx.lineTo(x + w / 2, y + 4);
    ctx.stroke();
    ctx.fillStyle = '#C99A6E';
    ctx.fillRect(x + w / 2 - 10, 4, 20, 12);

    pixelPanel(ctx, x, y, w, h, {
      fill: '#FFFDF6',
      line: '#6B4F45',
      inner: 'rgba(255, 255, 255, 0.7)',
      drop: 6,
      radius: 10,
      border: 3,
    });

    // 머리 띠
    ctx.save();
    pixelRect(ctx, x + 3, y + 3, w - 6, 40, 8);
    ctx.clip();
    ctx.fillStyle = '#FFDFC6';
    ctx.fillRect(x + 3, y + 3, w - 6, 40);
    ctx.restore();
    pixelText(ctx, '주문표', x + 16, y + 28, { size: 14, color: '#B4653F' });
    pixelText(ctx, `${state.customer.name} · Lv.${state.level}`, x + w - 14, y + 27, {
      size: 10,
      color: '#A08268',
      align: 'right',
    });

    pixelText(ctx, recipe.name, x + w / 2, y + 68, { size: 16, color: '#4A3529', align: 'center' });

    // 재료 단계 — 도트 상자 네 칸
    const stepCount = recipe.steps.length;
    const slot = 46;
    const totalWidth = stepCount * slot;
    const startSlot = x + w / 2 - totalWidth / 2 + slot / 2;
    for (let i = 0; i < stepCount; i += 1) {
      const cx = startSlot + i * slot;
      const cy = y + 104;
      const done = i < index;
      const now = i === index && !state.timing;

      ctx.save();
      if (now) {
        ctx.translate(0, Math.sin(state.time * 7) * -2);
      }
      pixelPanel(ctx, cx - 18, cy - 18, 36, 36, {
        fill: done ? '#E4F3E8' : now ? '#FFF1D2' : '#F4ECDF',
        line: done ? '#4E9B78' : now ? '#D08A3A' : '#B9A48D',
        inner: null,
        drop: now ? 3 : 2,
        radius: 6,
        border: 3,
      });
      ctx.globalAlpha = done ? 0.55 : 1;
      paintIngredient(recipe.steps[i], cx, cy + 1, 26);
      ctx.restore();

      if (done) {
        ctx.fillStyle = '#4E9B78';
        ctx.fillRect(cx + 8, cy - 18, 13, 13);
        ctx.fillStyle = '#FFFDF7';
        ctx.fillRect(cx + 11, cy - 13, 3, 3);
        ctx.fillRect(cx + 14, cy - 11, 3, 3);
        ctx.fillRect(cx + 17, cy - 15, 3, 6);
      }
      if (i < stepCount - 1) {
        ctx.fillStyle = 'rgba(150, 120, 96, 0.45)';
        ctx.fillRect(cx + 21, cy - 1, slot - 42, 3);
      }
    }

    pixelText(ctx, '받을 금액', x + 18, y + 158, { size: 11, color: '#9A7A62' });
    pixelText(ctx, `${recipe.value}냥`, x + w - 18, y + 161, { size: 18, color: '#C08A3E', align: 'right' });

    if (quality) {
      const label = quality === 'perfect' ? '완벽한 조리!' : quality === 'good' ? '좋은 조리' : '조금 탐';
      const tone = quality === 'perfect' ? '#3E9B72' : quality === 'good' ? '#B07F42' : '#B26A4E';
      pixelText(ctx, label, x + w / 2, y + 188, { size: 12, color: tone, align: 'center' });
    } else {
      pixelText(ctx, '재료를 순서대로 올려 주세요', x + w / 2, y + 188, { size: 10, color: '#A08A76', align: 'center' });
    }
    ctx.restore();

    // 기다리는 마음 — 칸칸이 줄어드는 게이지
    const ratio = clamp(patience / max);
    const barX = x + 12;
    const barY = y + h + 14;
    const barW = w - 24;
    const blocks = 12;
    const tone = ratio > 0.55 ? '#7FBFA0' : ratio > 0.28 ? '#E8B76A' : '#D9737F';

    pixelPanel(ctx, barX - 6, barY - 20, barW + 12, 40, {
      fill: 'rgba(255, 253, 246, 0.94)',
      line: '#8A6553',
      inner: 'rgba(255, 255, 255, 0.6)',
      drop: 3,
      radius: 7,
      border: 2,
    });
    pixelText(ctx, '기다리는 마음', barX + 2, barY - 6, { size: 9, color: '#8A7264' });
    if (ratio < 0.3) {
      pixelText(ctx, '빨리요…!', barX + barW - 2, barY - 6, { size: 10, color: '#C4576E', align: 'right' });
    }
    const blockW = (barW - (blocks - 1) * 3) / blocks;
    for (let i = 0; i < blocks; i += 1) {
      const filled = i < Math.ceil(ratio * blocks);
      ctx.fillStyle = filled ? tone : 'rgba(190, 168, 148, 0.32)';
      ctx.fillRect(barX + i * (blockW + 3), barY + 2, blockW, 7);
    }
    ctx.textAlign = 'left';
  };

  const drawTiming = () => {
    if (!state.timing) return;
    const x = 366;
    const y = 210;
    const w = 330;
    const h = 104;
    const { perfect, good } = timingZone();

    ctx.save();
    pixelPanel(ctx, x, y, w, h, {
      fill: 'rgba(255, 253, 246, 0.97)',
      line: '#6B4F45',
      inner: 'rgba(255, 255, 255, 0.8)',
      drop: 7,
      radius: 12,
      border: 4,
    });

    pixelText(ctx, '불 조절', x + 18, y + 30, { size: 15, color: '#4A3529' });
    pixelText(ctx, '초록 칸에서 멈춰 주세요', x + 18, y + 48, { size: 10, color: '#9A7A62' });

    const trackX = x + 20;
    const trackY = y + 58;
    const trackW = w - 40;
    const trackH = 22;

    // 홈
    ctx.fillStyle = '#6B4F45';
    ctx.fillRect(trackX - 3, trackY - 3, trackW + 6, trackH + 6);
    ctx.fillStyle = '#F6EBDD';
    ctx.fillRect(trackX, trackY, trackW, trackH);

    // 구간 — 노랑(좋음) · 초록(완벽)
    ctx.fillStyle = 'rgba(240, 198, 106, 0.85)';
    ctx.fillRect(trackX + (0.5 - good) * trackW, trackY, good * 2 * trackW, trackH);
    ctx.fillStyle = 'rgba(112, 191, 154, 0.95)';
    ctx.fillRect(trackX + (0.5 - perfect) * trackW, trackY, perfect * 2 * trackW, trackH);

    // 눈금
    ctx.fillStyle = 'rgba(120, 92, 70, 0.3)';
    for (let i = 1; i < 10; i += 1) {
      ctx.fillRect(trackX + (trackW / 10) * i, trackY + 14, 2, 8);
    }

    // 바늘
    const nx = trackX + state.timing.pos * trackW;
    const needleTone = state.timing.result === 'miss' ? '#C4576E' : state.timing.result ? '#3E9B72' : '#4A3529';
    ctx.fillStyle = needleTone;
    ctx.fillRect(nx - 3, trackY - 8, 6, trackH + 16);
    ctx.fillRect(nx - 7, trackY - 13, 14, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(nx - 1, trackY - 6, 2, trackH + 12);

    pixelText(ctx, '완벽', trackX + trackW / 2, y + h - 6, { size: 9, color: '#8A7264', align: 'center' });

    if (!state.timing.result) {
      ctx.globalAlpha = 0.55 + Math.sin(state.time * 8) * 0.35;
      pixelText(ctx, 'SPACE · 탭', x + w - 18, y + 30, { size: 11, color: '#C08A3E', align: 'right' });
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  const drawServe = () => {
    if (!state.serve) return;
    const serve = state.serve;
    const t = clamp(serve.t / 1.0);
    if (t >= 1) return;
    const arc = Math.sin(t * Math.PI) * 96;
    const x = lerp(serve.fromX, serve.toX, easeOutCubic(t));
    const y = lerp(serve.fromY, serve.toY, easeOutCubic(t)) - arc;
    const scale = lerp(1, 0.62, t);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawDish(0, 0, serve.steps, serve.quality);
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
      ctx.translate(W / 2, 128);
      ctx.scale(pop, pop);
      pixelPanel(ctx, -184, -40, 368, 78, {
        fill: '#FFF8E6',
        line: '#8A6553',
        inner: 'rgba(255, 255, 255, 0.8)',
        drop: 6,
        radius: 14,
        border: 4,
      });
      pixelText(ctx, banner.text, 0, 4, { size: 26, color: '#C08A3E', align: 'center', outline: '#FFFDF7', outlineWidth: 5 });
      if (banner.sub) {
        pixelText(ctx, banner.sub, 0, 28, { size: 12, color: '#7A5B49', align: 'center' });
      }
      ctx.restore();
      ctx.textAlign = 'left';
      return;
    }

    if (state.levelBanner > 0) {
      const t = clamp(state.levelBanner / 2.6);
      const alpha = t > 0.8 ? (1 - t) / 0.2 : Math.min(1, t / 0.3);
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      const w = 330;
      const x = W / 2 - w / 2;
      const y = 96;
      pixelPanel(ctx, x, y, w, 54, {
        fill: 'rgba(255, 253, 246, 0.95)',
        line: '#8A6553',
        inner: 'rgba(255, 255, 255, 0.75)',
        drop: 5,
        radius: 12,
        border: 3,
      });
      pixelText(ctx, `Lv.${state.level} · 손님이 늘었어요!`, W / 2, y + 35, { size: 15, color: '#4A3529', align: 'center' });
      ctx.restore();
      ctx.textAlign = 'left';
    }

    if (state.feverTime > 0) {
      const pulse = 0.5 + Math.sin(state.time * 8) * 0.2;
      ctx.save();
      const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.95);
      grad.addColorStop(0, 'rgba(255, 214, 140, 0)');
      grad.addColorStop(1, `rgba(255, 186, 112, ${0.16 + pulse * 0.1})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };

  const draw = () => {
    view.begin();
    ctx.save();
    const shake = state.shake * 6 * (reduceMotion ? 0.25 : 1);
    if (shake > 0.2) ctx.translate(rand(-shake, shake), rand(-shake, shake));

    drawBackground();
    drawChef();
    if (state.phase === 'title') {
      drawJars();
      drawDish(PLATE.x, PLATE.y, ['tangerine', 'cream'], 'perfect');
      if (art.cat) drawSprite(ctx, art.cat, 836, CUSTOMER_FEET, 168, { flip: true });
    } else {
      drawJars();
      drawDish(PLATE.x, PLATE.y + Math.sin(state.plateWobble * 12) * state.plateWobble * 5, state.ticket?.added ?? [], state.ticket?.quality);
      drawCustomer();
    }
    drawServe();
    drawTicket();
    drawTiming();
    particles.draw(ctx);
    floaters.draw(ctx);
    drawBanners();

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.5;
      ctx.fillStyle = '#FFF3D2';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    ctx.restore();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      showPanel('pause');
      sound.stopMusic();
    } else if (state.phase === 'paused' && force !== true) {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('shop');
      sound.setRate(state.feverTime > 0 ? 1.16 : 1);
    }
  };

  const toggleSound = () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    if (!sound.muted && state.phase === 'playing') sound.startMusic('shop');
    syncHud();
  };

  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(canvas, event, W, H);
    state.hoverJar = jarRects.findIndex(
      (jar) => point.x >= jar.x && point.x <= jar.x + jar.w && point.y >= jar.y - 8 && point.y <= jar.y + jar.h
    );
    canvas.style.cursor = state.hoverJar >= 0 || state.timing ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    if (state.phase !== 'playing') return;
    if (state.timing) {
      lockTiming();
      return;
    }
    const point = toLogical(canvas, event, W, H);
    const index = jarRects.findIndex(
      (jar) => point.x >= jar.x && point.x <= jar.x + jar.w && point.y >= jar.y - 12 && point.y <= jar.y + jar.h
    );
    if (index >= 0) chooseIngredient(jarRects[index].id);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key;
    if (key === ' ' || key === 'Enter') {
      if (state.phase === 'title' || state.phase === 'over') {
        event.preventDefault();
        startRun();
        return;
      }
      if (state.phase === 'playing') {
        event.preventDefault();
        if (state.timing) lockTiming();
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
    if (key === 'm' || key === 'M') {
      toggleSound();
      return;
    }
    if (state.phase === 'playing' && !state.timing) {
      const index = Number(key) - 1;
      if (index >= 0 && index < INGREDIENTS.length) chooseIngredient(INGREDIENTS[index].id);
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

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas.parentElement ?? canvas);
  }
  window.addEventListener('resize', () => view.resize());

  if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
  syncHud();

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (state.phase === 'playing') update(dt);
    else if (state.phase === 'title' || state.phase === 'over') updateIdle(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // 자동 점검(스크린샷·회귀 확인)에서만 읽는 상태 손잡이 — 화면에는 나오지 않습니다.
  canvas.__quoguri = { getState: () => state };
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initShop(canvas);
