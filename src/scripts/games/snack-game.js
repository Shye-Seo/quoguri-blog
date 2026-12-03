/**
 * 몰래 귤까먹기 대작전 — /play/snack/
 * ==========================================================
 * 화면을 누르고 있으면(스페이스바) 귤을 까먹습니다.
 *
 *  · 위쪽 '눈치 게이지'가 차오르고, 칠판의 토끼 선생님이 `!` 경고 뒤에 뒤돌아봐요
 *  · 선생님이 보는 동안 먹고 있으면 걸려서 하트 −1, 하트 3개를 다 잃으면 종료
 *  · 눈치 게이지가 끝까지 차면 선생님이 먼저 의심하고 돌아봐요
 *  · 12개 바구니를 다 비우면 클리어! 남은 귤은 0이 되고, 기록은 브라우저에 남아요
 */
import {
  C,
  TAU,
  clamp,
  rand,
  pick,
  chance,
  easeOutBack,
  easeOutCubic,
  createView,
  toLogical,
  roundRect,
  heart,
  sparkle,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from '../game-kit.js';
import { assetUrl, pixelPanel, pixelText } from '../game-art.js';
import { loadHq, drawHq, drawWoodBand } from './hq-art.js';

const W = 960;
const H = 600;
const DURATION = 78;
const BASKET = 12;
const BEST_KEY = 'quoguri-snack-best-v1';
const SOUND_KEY = 'quoguri-snack-sound-v1';

const hq = {};

const ART_PATHS = {
  bg: 'game-assets/new-games/snack/classroom-bg.jpg',
  basket: 'game-assets/items/prop-basket.png',
  tangerine: 'game-assets/items/item-tangerine.png',
  front: 'game-assets/new-games/snack/teacher-front.png',
  back: 'game-assets/new-games/snack/teacher-back.png',
  note: 'game-assets/items/prop-note.png',
  pencil: 'game-assets/items/prop-pencil.png',
  peel: 'game-assets/items/prop-peel.png',
  book: 'game-assets/items/prop-book.png',
};

const TEACHER = { x: 318, feet: 452, h: 208 };
const QUOKKA = { x: 512, feet: 512, s: 1.0 };
const DESK_TOP = 468;
const GAUGE = { x: 296, y: 108, w: 368, h: 22 };
const BASKET_POS = { x: 808, y: DESK_TOP + 42 };
const PEEL_POS = { x: 316, y: DESK_TOP + 56 };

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
  const names = Object.keys(ART_PATHS);
  const images = await Promise.all(names.map((name) => loadImage(ART_PATHS[name])));
  return Object.fromEntries(names.map((name, index) => [name, images[index]]));
}

function initSnack(canvas) {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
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
      over: $('[data-game-panel="over"]'),
      clear: $('[data-game-panel="clear"]'),
      pause: $('[data-game-panel="pause"]'),
    },
    start: $('[data-game-start]'),
    restart: $$('[data-game-restart]'),
    resume: $('[data-game-resume]'),
    sound: $('[data-game-sound]'),
    pause: $('[data-game-pause]'),
    score: $('[data-hud-score]'),
    combo: $('[data-hud-combo]'),
    comboWrap: $('[data-hud-combo-wrap]'),
    time: $('[data-hud-time]'),
    timeWrap: $('[data-hud-time-wrap]'),
    basket: $('[data-hud-basket]'),
    hearts: $$('[data-heart]'),
    heartsWrap: $('[data-hearts-wrap]'),
    live: $('[data-game-live]'),
    startBest: $('[data-start-best]'),
    eatPad: $$('[data-pad="eat"]'),
  };

  const art = {};

  const state = {
    phase: 'title',
    t: 0,
    remaining: DURATION,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    combo: 0,
    maxCombo: 0,
    left: BASKET,
    hearts: 3,
    eaten: 0,
    eat: 0,
    holding: false,
    nervous: 0.08,
    teacher: { phase: 'write', timer: 3.2, turn: 0, scold: 0, blink: 0 },
    level: 1,
    peels: [],
    shake: 0,
    flash: 0,
    flashTone: '255, 180, 160',
    banner: null,
    caughtTimer: 0,
    safeStreak: 0,
    crumbT: 0,
    munchT: 0,
    eyeT: 0,
  };

  /* ── HUD ──────────────────────────────────────────────── */

  const syncHud = () => {
    if (ui.score) ui.score.textContent = state.score.toLocaleString('ko-KR');
    if (ui.combo) ui.combo.textContent = `${state.combo}`;
    if (ui.comboWrap) {
      ui.comboWrap.classList.toggle('is-live', state.combo >= 2);
      ui.comboWrap.classList.toggle('is-hot', state.combo >= 5);
    }
    if (ui.time) ui.time.textContent = String(Math.max(0, Math.ceil(state.remaining)));
    if (ui.timeWrap) ui.timeWrap.classList.toggle('is-low', state.remaining <= 12);
    if (ui.basket) ui.basket.textContent = `${state.left}`;
    ui.hearts.forEach((node) => node.classList.toggle('is-lost', Number(node.dataset.heart) >= state.hearts));
    if (ui.heartsWrap) ui.heartsWrap.setAttribute('aria-label', `남은 하트 ${state.hearts}개`);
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

  const resetRun = () => {
    state.t = 0;
    state.remaining = DURATION;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.left = BASKET;
    state.hearts = 3;
    state.eaten = 0;
    state.eat = 0;
    state.holding = false;
    state.nervous = 0.08;
    state.teacher = { phase: 'write', timer: 3.2, turn: 0, scold: 0, blink: 0 };
    state.level = 1;
    state.peels = [];
    state.shake = 0;
    state.flash = 0;
    state.banner = null;
    state.caughtTimer = 0;
    state.safeStreak = 0;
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
    sound.startMusic('tangerine');
    announce('눌러서 귤을 까먹어요. 선생님이 ! 를 띄우면 바로 손을 떼요!');
  };

  const finishClear = () => {
    state.phase = 'clear';
    state.holding = false;
    sound.stopMusic();
    const bonus = 300 + Math.round(state.remaining) * 6;
    state.score += bonus;
    state.best = Math.max(state.best, state.score);
    writeNumber(BEST_KEY, state.best);
    if (ui.panels.clear) {
      const setText = (selector, value) => {
        const node = ui.panels.clear.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('[data-final-score]', state.score.toLocaleString('ko-KR'));
      setText('[data-final-time]', `${Math.ceil(state.remaining)}초`);
      setText('[data-final-best]', state.best.toLocaleString('ko-KR'));
      setText('[data-final-rank]', rankOf(state.score));
      setText('[data-final-eaten]', `${state.eaten}개`);
    }
    sound.perfect();
    showPanel('clear');
    announce(`바구니를 다 비웠어요! ${state.score}점. 남은 시간 ${Math.ceil(state.remaining)}초.`);
  };

  const finishFail = () => {
    state.phase = 'over';
    state.holding = false;
    sound.stopMusic();
    state.best = Math.max(state.best, state.score);
    writeNumber(BEST_KEY, state.best);
    if (ui.panels.over) {
      const setText = (selector, value) => {
        const node = ui.panels.over.querySelector(selector);
        if (node) node.textContent = value;
      };
      setText('[data-final-score]', state.score.toLocaleString('ko-KR'));
      setText('[data-final-best]', state.best.toLocaleString('ko-KR'));
      setText('[data-final-eaten]', `${state.eaten}개`);
      setText('[data-final-left]', `${state.left}개`);
      setText('[data-final-rank]', rankOf(state.score));
    }
    showPanel('over');
    announce(`종이 울렸어요. ${state.score}점, 귤 ${state.eaten}개를 먹었어요.`);
  };

  const rankOf = (score) => {
    if (score >= 2600) return 'S';
    if (score >= 1900) return 'A';
    if (score >= 1300) return 'B';
    return 'C';
  };

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      state.holding = false;
      showPanel('pause');
      sound.stopMusic();
    } else if (state.phase === 'paused' && !force) {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('tangerine');
    }
  };

  const toggleSound = () => {
    sound.setMuted(!sound.muted);
    syncHud();
  };

  const setBanner = (title, sub, accent, life = 1.4) => {
    state.banner = { title, sub, accent, life, age: 0 };
  };

  /* ── 선생님 ───────────────────────────────────────────── */

  const writeTime = () => Math.max(1.7, 3.4 - (state.level - 1) * 0.45);
  const warnTime = () => Math.max(0.5, 0.95 - (state.level - 1) * 0.1);
  const watchTime = () => 1.6 + (state.level - 1) * 0.06;

  const startWarn = (forced = false) => {
    const teacher = state.teacher;
    teacher.phase = 'warn';
    teacher.timer = forced ? 0.42 : warnTime();
    teacher.forced = forced;
    sound.tone(NOTE('E6'), 0.1, { type: 'square', gain: 0.06 });
    sound.tone(NOTE('A6'), 0.14, { type: 'square', gain: 0.055, delay: 0.1 });
    if (forced) {
      floaters.add('어라?', TEACHER.x, TEACHER.feet - TEACHER.h - 34, { color: '#D9603F', size: 22, life: 1 });
    }
  };

  const startWatch = () => {
    const teacher = state.teacher;
    teacher.phase = 'watch';
    teacher.timer = watchTime();
    teacher.turn = 0;
    state.caughtTimer = 0;
    if (state.holding) {
      // 경고를 못 보고 계속 먹고 있었다면 바로 걸립니다.
      getCaught('딱 걸렸어요!');
    }
  };

  const startWrite = () => {
    const teacher = state.teacher;
    teacher.phase = 'write';
    teacher.timer = writeTime();
    teacher.turn = 0;
  };

  const getCaught = (reason) => {
    if (state.phase !== 'playing') return;
    state.hearts -= 1;
    state.combo = 0;
    state.eat = Math.max(0, state.eat - 0.35);
    state.nervous = Math.min(0.5, state.nervous + 0.2);
    state.holding = false;
    state.shake = 1;
    state.flash = 0.7;
    state.flashTone = '255, 150, 140';
    state.teacher.scold = 2.2;
    state.teacher.phase = 'watch';
    state.teacher.timer = 2.2;
    state.teacher.turn = 1;
    sound.hurt();
    floaters.add('들켰다!', QUOKKA.x, QUOKKA.feet - 190, { color: '#C2554C', size: 26, life: 1.4 });
    announce(`${reason} 하트가 ${state.hearts}개 남았어요.`);
    syncHud();
    if (state.hearts <= 0) window.setTimeout(finishFail, 700);
    else {
      setBanner('선생님이 봤어요!', '하트 −1 · 잠깐 얌전히', '#C2554C', 1.5);
      window.setTimeout(() => {
        if (state.phase === 'playing' && state.teacher.phase === 'watch') startWrite();
      }, 1200);
    }
  };

  const NOTE = (name) => {
    const table = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
    const match = /^([A-G]#?)(\d)$/.exec(name);
    if (!match) return 440;
    const semitone = table[match[1]] + (Number(match[2]) - 4) * 12;
    return 440 * Math.pow(2, semitone / 12);
  };

  /* ── 먹기 ─────────────────────────────────────────────── */

  const setHolding = (value) => {
    if (state.phase !== 'playing') return;
    state.holding = value;
    if (value) sound.unlock();
  };

  const eatOne = () => {
    state.eat = 0;
    state.left -= 1;
    state.eaten += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const gained = 100 + Math.min(150, (state.combo - 1) * 25);
    state.score += gained;
    state.level = 1 + Math.floor(state.eaten / 4);
    state.peels.push({ x: PEEL_POS.x + rand(-12, 12), y: PEEL_POS.y + rand(-4, 6), r: rand(-0.5, 0.5) });
    sound.catchIt(Math.min(5, state.combo - 1));
    floaters.add(`+${gained}`, QUOKKA.x + rand(-20, 20), QUOKKA.feet - 210, { color: '#C08A3E', size: 24 });
    particles.burst(QUOKKA.x + 18, QUOKKA.feet - 150, {
      count: 9,
      colors: ['#F89A4B', '#FFC47E', '#7FA97A'],
      speed: 150,
      size: 3.4,
      gravity: 420,
      life: 0.6,
    });
    if (state.eaten === 4 || state.eaten === 8) {
      setBanner(`선생님이 조금 더 예민해졌어요`, `${state.eaten}개 비움 · 속도가 올라가요`, '#C08A3E', 1.5);
    }
    syncHud();
    if (state.left <= 0) finishClear();
  };

  /* ── 갱신 ─────────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    state.remaining = Math.max(0, state.remaining - dt);
    state.shake = Math.max(0, state.shake - dt * 1.8);
    state.flash = Math.max(0, state.flash - dt * 1.8);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age >= state.banner.life) state.banner = null;
    }

    const teacher = state.teacher;
    teacher.timer -= dt;
    teacher.blink = Math.max(0, teacher.blink - dt * 4);
    teacher.scold = Math.max(0, teacher.scold - dt);

    if (teacher.phase === 'write' && teacher.timer <= 0) startWarn();
    else if (teacher.phase === 'warn' && teacher.timer <= 0) startWatch();
    else if (teacher.phase === 'watch') {
      teacher.turn = clamp(teacher.turn + dt * 5, 0, 1);
      if (teacher.timer <= 0) startWrite();
    } else if (teacher.phase === 'write') {
      teacher.turn = clamp(teacher.turn - dt * 5, 0, 1);
    }
    if (teacher.phase === 'warn') teacher.turn = clamp(teacher.turn - dt * 5, 0, 1);

    const eating = state.holding && state.left > 0 && state.phase === 'playing';

    if (eating) {
      state.eat = Math.min(1, state.eat + dt / 1.45);
      state.nervous = Math.min(1, state.nervous + dt * 0.4);
      state.munchT -= dt;
      if (state.munchT <= 0) {
        state.munchT = 0.22;
        sound.tone(rand(300, 380), 0.07, { type: 'triangle', gain: 0.05, slideTo: rand(200, 260) });
        particles.add({
          x: QUOKKA.x + rand(-16, 24),
          y: QUOKKA.feet - 148,
          vx: rand(-60, 60),
          vy: rand(-90, -30),
          gravity: 320,
          size: rand(2, 4),
          color: pick(['#F89A4B', '#FFD9A8', '#E2762A']),
          life: 0.5,
        });
      }
      if (state.eat >= 1) eatOne();
    } else {
      state.nervous = Math.max(0.04, state.nervous - dt * 0.24);
    }

    // 눈치 게이지가 끝까지 차면 선생님이 먼저 돌아봅니다.
    if (state.nervous >= 1 && teacher.phase === 'write') {
      state.nervous = 0.45;
      startWarn(true);
      announce('눈치 게이지가 가득 찼어요! 선생님이 고개를 돌립니다.');
    }

    // 선생님이 보는 중에 먹으면 걸립니다
    if (teacher.phase === 'watch' && state.holding && teacher.scold <= 0) {
      state.caughtTimer += dt;
      if (state.caughtTimer > 0.22) getCaught('선생님이 보고 있었어요!');
    } else {
      state.caughtTimer = 0;
    }

    // 부스러기
    state.crumbT -= dt;
    if (state.crumbT <= 0) {
      state.crumbT = rand(0.5, 1.2);
      if (state.peels.length) {
        particles.add({
          x: pick(state.peels).x + rand(-8, 8),
          y: pick(state.peels).y - 6,
          vx: rand(-10, 10),
          vy: rand(-26, -10),
          gravity: 40,
          size: rand(1.4, 2.6),
          color: '#D9B78C',
          life: 1.4,
        });
      }
    }

    particles.update(dt);
    floaters.update(dt);

    if (state.remaining <= 0) finishFail();
    else if (Math.ceil(state.remaining) !== Math.ceil(state.remaining + dt)) syncHud();
  };

  const updateIdle = (dt) => {
    state.t += dt;
    state.teacher.blink = Math.max(0, state.teacher.blink - dt * 3);
    if (state.teacher.blink <= 0 && chance(dt * 0.6)) state.teacher.blink = 1;
    particles.update(dt);
    floaters.update(dt);
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  const drawBackground = () => {
    if (art.bg) {
      ctx.drawImage(art.bg, 0, 0, W, H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#F6E3C6');
      grad.addColorStop(1, '#D9B98C');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
    // 아래쪽을 살짝 어둡게
    const shade = ctx.createLinearGradient(0, H - 190, 0, H);
    shade.addColorStop(0, 'rgba(60, 40, 30, 0)');
    shade.addColorStop(1, 'rgba(48, 30, 22, 0.34)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, H - 190, W, 190);
  };

  const drawBlackboard = () => {
    ctx.save();
    ctx.globalAlpha = 0.82;
    pixelText(ctx, '오늘의 수업', 520, 182, { size: 22, color: 'rgba(246, 250, 238, 0.92)', align: 'center' });
    pixelText(ctx, '몰래 먹기 금지!', 520, 218, { size: 17, color: 'rgba(240, 246, 230, 0.8)', align: 'center' });
    ctx.strokeStyle = 'rgba(238, 246, 226, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(470, 228);
    ctx.lineTo(570, 232);
    ctx.stroke();
    // 낙서: 귤 하나와 금지 표시
    if (art.tangerine) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(610, 200);
      ctx.rotate(0.2);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(art.tangerine, -15, -16, 30, 32);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(240, 150, 140, 0.75)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(596, 186);
    ctx.lineTo(626, 214);
    ctx.moveTo(625, 185);
    ctx.lineTo(596, 215);
    ctx.stroke();
    ctx.restore();
  };

  const drawTeacher = () => {
    const teacher = state.teacher;
    const flip = Math.cos(clamp(teacher.turn) * Math.PI);
    const showFront = teacher.turn > 0.5;
    const image = showFront ? art.front : art.back;
    const bob = Math.sin(state.t * 1.6) * 1.2;

    // 의심/노려보기 표시
    if (teacher.phase === 'watch' || teacher.phase === 'warn') {
      const alertY = TEACHER.feet - TEACHER.h - 26 + bob;
      const pulse = 1 + Math.sin(state.t * 10) * 0.06;
      ctx.save();
      ctx.translate(TEACHER.x, alertY);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = teacher.phase === 'warn' ? '#F2A03C' : '#D9483F';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 253, 247, 0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#FFFDF7';
      roundRect(ctx, -3.4, -13, 6.8, 14, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 8, 3.4, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 시선 표시 (보는 중일 때만)
      if (teacher.phase === 'watch') {
        ctx.save();
        ctx.globalAlpha = 0.14 + Math.sin(state.t * 8) * 0.04;
        ctx.fillStyle = '#E06A5A';
        ctx.beginPath();
        ctx.moveTo(TEACHER.x - 26, TEACHER.feet - 150);
        ctx.lineTo(QUOKKA.x - 120, QUOKKA.feet + 10);
        ctx.lineTo(QUOKKA.x + 120, QUOKKA.feet + 10);
        ctx.lineTo(TEACHER.x + 26, TEACHER.feet - 150);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    if (image) {
      const scale = TEACHER.h / image.height;
      const width = image.width * scale;
      ctx.translate(TEACHER.x, TEACHER.feet + bob);
      ctx.scale(Math.max(0.04, Math.abs(flip)) || 1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, -width / 2, -TEACHER.h, width, TEACHER.h);
    } else {
      // 그림을 못 불러왔을 때 — 자리만 표시하고 게임은 계속 돕니다
      ctx.fillStyle = 'rgba(255, 253, 247, 0.75)';
      ctx.fillRect(TEACHER.x - 34, TEACHER.feet - TEACHER.h, 68, TEACHER.h);
      ctx.fillStyle = 'rgba(74, 53, 41, 0.35)';
      ctx.fillRect(TEACHER.x - 34, TEACHER.feet - 6, 68, 7);
      void showFront;
    }
    ctx.restore();

    // 잔소리 말풍선
    if (teacher.scold > 0) {
      const bubbleW = 190;
      const bx = TEACHER.x - bubbleW / 2;
      const by = TEACHER.feet - TEACHER.h - 96;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
      roundRect(ctx, bx, by, bubbleW, 56, 14);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(TEACHER.x - 10, by + 54);
      ctx.lineTo(TEACHER.x + 6, by + 78);
      ctx.lineTo(TEACHER.x + 14, by + 54);
      ctx.closePath();
      ctx.fill();
      pixelText(ctx, '쿼카! 수업 시간에!', TEACHER.x, by + 34, { size: 17, color: '#B84A42', align: 'center' });
      ctx.restore();
    }
  };

  const drawDesk = () => {
    // 책상 면 — 나무 결 텍스처를 타일처럼
    drawWoodBand(ctx, hq.wood, 0, DESK_TOP, W, H - DESK_TOP, { tone: 'rgba(92, 52, 28, 0.42)' });
    // 앞쪽으로 갈수록 어둡게 — 계단 그늘
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = `rgba(40, 20, 10, ${0.05 + i * 0.055})`;
      ctx.fillRect(0, H - 75 + i * 15, W, 15);
    }
    ctx.save();
    for (let i = 0; i < 7; i += 1) {
      const y = DESK_TOP + 22 + i * 18;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(W * 0.3, y - 5, W * 0.6, y + 6, W, y - 2);
      ctx.stroke();
    }
    ctx.restore();

    // 열공 노트 (왼쪽) — 도트 스프라이트
    const noteX = 60;
    const noteY = DESK_TOP + 14;
    if (art.note) {
      const nh = 98;
      const nw = (nh * art.note.width) / art.note.height;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art.note, noteX, noteY, nw, nh);
      ctx.restore();
    } else {
    ctx.save();
    ctx.fillStyle = 'rgba(30, 18, 12, 0.3)';
    ctx.fillRect(noteX + 6, noteY + 8, 156, 96);
    ctx.fillStyle = '#8A6A44';
    ctx.fillRect(noteX - 3, noteY - 3, 156, 96);
    ctx.fillStyle = '#FFFCF3';
    ctx.fillRect(noteX, noteY, 150, 90);
    ctx.fillStyle = 'rgba(200, 120, 110, 0.7)';
    ctx.fillRect(noteX + 12, noteY + 6, 3, 78);
    ctx.fillStyle = 'rgba(160, 130, 100, 0.45)';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(noteX + 22, noteY + 42 + i * 12, 116, 2);
    }
    pixelText(ctx, '오늘의 수업', noteX + 22, noteY + 26, { size: 14, color: '#7A6A58' });
    ctx.fillStyle = 'rgba(160, 130, 100, 0.45)';
    ctx.fillRect(noteX + 22, noteY + 32, 76, 2);
    // 스프링
    ctx.fillStyle = '#C9B79A';
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(noteX + 4, noteY + 10 + i * 16, 5, 7);
    }
    ctx.restore();
    }

    // 연필 — 도트 스프라이트
    const penX = 246;
    const penY = DESK_TOP + 58;
    if (art.pencil) {
      const ph = 58;
      const pw = (ph * art.pencil.width) / art.pencil.height;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art.pencil, penX, penY, pw, ph);
      ctx.restore();
    } else {
    ctx.save();
    ctx.fillStyle = 'rgba(30, 18, 12, 0.28)';
    ctx.fillRect(penX + 4, penY + 6, 96, 14);
    ctx.fillStyle = '#F2C14E';
    ctx.fillRect(penX, penY, 74, 14);
    ctx.fillStyle = '#FFDE8A';
    ctx.fillRect(penX, penY, 74, 4);
    ctx.fillStyle = '#E8CDA8';
    ctx.fillRect(penX + 74, penY + 2, 14, 10);
    ctx.fillStyle = '#4A3529';
    ctx.fillRect(penX + 86, penY + 4, 8, 6);
    ctx.fillStyle = '#F0869A';
    ctx.fillRect(penX - 10, penY, 10, 14);
    ctx.restore();
    }

    // 귤 껍질 더미 — 도트 스프라이트
    state.peels.forEach((peel, index) => {
      ctx.save();
      ctx.translate(peel.x + Math.sin(state.t * 2 + index) * 0.6, peel.y);
      ctx.rotate(peel.r);
      if (art.peel) {
        const sh = 26;
        const sw = (sh * art.peel.width) / art.peel.height;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(art.peel, -sw / 2, -sh / 2, sw, sh);
      } else {
        ctx.fillStyle = 'rgba(30, 18, 12, 0.22)';
        ctx.fillRect(-12, 2, 24, 4);
        ctx.fillStyle = index % 2 ? '#F8B45E' : '#F29A42';
        ctx.fillRect(-13, -4, 26, 5);
        ctx.fillRect(-10, -7, 20, 3);
        ctx.fillStyle = '#FFF3D8';
        ctx.fillRect(-9, -7, 12, 2);
        ctx.fillStyle = 'rgba(214, 140, 60, 0.8)';
        ctx.fillRect(-13, -1, 26, 2);
      }
      ctx.restore();
    });

    // 귤 바구니
    drawBasket(BASKET_POS.x, BASKET_POS.y, state.left);
  };

  const drawBasket = (x, y, count) => {
    ctx.save();
    ctx.translate(x, y);

    // 바구니 안쪽 그늘
    ctx.fillStyle = 'rgba(30, 18, 12, 0.28)';
    ctx.fillRect(-78, 24, 156, 10);

    // 귤 쌓기 — 도트 스프라이트
    const layout = [];
    let remaining = Math.max(0, Math.min(12, count));
    for (let row = 0; row < 4 && remaining > 0; row += 1) {
      const inRow = Math.min(4 - Math.max(0, row - 1), remaining);
      for (let i = 0; i < inRow; i += 1) {
        layout.push({ x: (i - (inRow - 1) / 2) * 28, y: -4 - row * 18 });
      }
      remaining -= inRow;
    }
    if (art.tangerine) {
      ctx.imageSmoothingEnabled = false;
      layout.forEach((spot, index) => {
        const size = 30;
        const h = (size * art.tangerine.height) / art.tangerine.width;
        ctx.drawImage(art.tangerine, spot.x - size / 2, spot.y - h / 2 + Math.sin(state.t * 1.4 + index) * 1.2, size, h);
      });
    }

    // 바구니 몸통 — 스프라이트
    if (art.basket) {
      const bw = 168;
      const bh = (bw * art.basket.height) / art.basket.width;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(art.basket, -bw / 2, -bh * 0.42, bw, bh);
    }

    // 남은 개수 — 픽셀 배지
    pixelPanel(ctx, -28, 56, 56, 30, {
      fill: 'rgba(255, 250, 238, 0.96)',
      line: '#5E3A20',
      inner: 'rgba(255, 255, 255, 0.6)',
      drop: 3,
      radius: 7,
      border: 2,
    });
    pixelText(ctx, `${count}개`, 0, 78, { size: 16, color: '#5E3A20', align: 'center' });
    ctx.restore();
  };

  const drawQuokka = () => {
    const eating = state.holding && state.left > 0;
    const scared = state.teacher.phase === 'watch' && state.teacher.scold > 0;
    const bob = Math.sin(state.t * (eating ? 9 : 2)) * (eating ? 1.8 : 0.9);
    const squashY = eating ? 1 + Math.sin(state.t * 9) * 0.02 : 1;
    const pose = scared ? hq['hero-shock'] : eating ? hq['hero-hold'] : hq['hero-idle'];

    // 발밑 그림자
    ctx.save();
    ctx.fillStyle = 'rgba(36, 20, 12, 0.2)';
    ctx.fillRect(Math.round(QUOKKA.x - 34), Math.round(QUOKKA.feet - 5), 68, 7);
    ctx.restore();

    drawHq(ctx, pose, QUOKKA.x, QUOKKA.feet + bob, { height: 168 * QUOKKA.s, squashY });

    if (!eating) {
      drawBookInPaws(ctx, QUOKKA.x, QUOKKA.feet, QUOKKA.s, state.t);
    } else {
      drawEatingTangerine(ctx, QUOKKA.x, QUOKKA.feet, QUOKKA.s, state.t, state.eat);
      // 볼록해진 볼 — 픽셀 점
      ctx.save();
      ctx.fillStyle = 'rgba(244, 151, 164, 0.55)';
      for (const side of [-1, 1]) {
        ctx.fillRect(Math.round(QUOKKA.x + side * 26 * QUOKKA.s) - 5, Math.round(QUOKKA.feet - 126 * QUOKKA.s), 10, 7);
      }
      ctx.restore();
    }

    // 땀방울 (눈치 게이지가 높을 때) — 픽셀 방울
    if (state.nervous > 0.65) {
      const drip = (state.t * 1.6) % 1;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#8FC7E8';
      const dx = Math.round(QUOKKA.x + 44 * QUOKKA.s);
      const dy = Math.round(QUOKKA.feet - 170 * QUOKKA.s + drip * 20);
      ctx.fillRect(dx, dy, 5, 5);
      ctx.fillRect(dx + 1, dy + 5, 3, 4);
      ctx.restore();
    }
  };

  const drawBookInPaws = (g, x, feet, s, t) => {
    g.save();
    g.translate(Math.round(x), Math.round(feet - 96 * s + Math.sin(t * 1.4) * 1.2));
    if (art.book) {
      // 펼친 교과서 — 도트 스프라이트
      const bh = 62 * s;
      const bw = (bh * art.book.width) / art.book.height;
      g.imageSmoothingEnabled = false;
      g.drawImage(art.book, -bw / 2, -bh * 0.52, bw, bh);
      g.restore();
      return;
    }
    // 펼친 책 — 스프라이트를 못 불러왔을 때의 픽셀 블록
    g.fillStyle = 'rgba(40, 24, 14, 0.25)';
    g.fillRect(Math.round(-50 * s), Math.round(6 * s), Math.round(104 * s), Math.round(24 * s));
    g.fillStyle = '#FFFCF3';
    g.fillRect(Math.round(-52 * s), 0, Math.round(104 * s), Math.round(26 * s));
    g.fillStyle = '#F1E4CE';
    g.fillRect(Math.round(-52 * s), Math.round(23 * s), Math.round(104 * s), Math.round(3 * s));
    g.fillStyle = 'rgba(160, 130, 100, 0.55)';
    g.fillRect(-1, 0, 2, Math.round(26 * s));
    g.fillStyle = 'rgba(160, 130, 100, 0.42)';
    for (let i = 0; i < 3; i += 1) {
      const ly = Math.round((5 + i * 6) * s);
      g.fillRect(Math.round(-44 * s), ly, Math.round(36 * s), 2);
      g.fillRect(Math.round(8 * s), ly, Math.round(36 * s), 2);
    }
    g.restore();
  };

  const drawEatingTangerine = (g, x, feet, s, t, progress) => {
    // 쿼구리 스프라이트가 이미 귤을 들고 있으므로 부스러기와 소리만 얹습니다
    void progress;
    g.save();
    const phase = (t * 1.6) % 1;
    g.globalAlpha = 0.9 * (1 - phase);
    pixelText(g, '냠', x + 54 * s + phase * 10, feet - 158 * s - phase * 16, { size: 16, color: '#B4622C' });
    g.globalAlpha = 1;
    // 귤 부스러기 — 픽셀 점
    g.fillStyle = '#F6A63C';
    for (let i = 0; i < 3; i += 1) {
      const t2 = (t * 2.2 + i * 0.33) % 1;
      g.globalAlpha = 0.85 * (1 - t2);
      g.fillRect(Math.round(x + 30 * s + i * 5 + t2 * 6), Math.round(feet - 108 * s + t2 * 26), 3, 3);
    }
    g.restore();
  };

  const drawGauge = () => {
    const ratio = clamp(state.nervous);
    const hot = ratio > 0.72;
    ctx.save();
    ctx.fillStyle = 'rgba(38, 24, 20, 0.62)';
    pixelPanel(ctx, GAUGE.x - 16, GAUGE.y - 30, GAUGE.w + 32, GAUGE.h + 46, {
      fill: 'rgba(38, 24, 20, 0.62)',
      line: 'rgba(255, 226, 190, 0.28)',
      radius: 7,
      border: 2,
      drop: 3,
    });

    pixelText(ctx, '눈치 게이지', GAUGE.x, GAUGE.y - 12, { size: 13, color: 'rgba(255, 240, 220, 0.9)' });
    const status = state.teacher.phase === 'watch' ? '선생님이 보는 중!' : hot ? '위험해요' : '아직 괜찮아요';
    pixelText(ctx, status, GAUGE.x + GAUGE.w, GAUGE.y - 12, {
      size: 13,
      color: state.teacher.phase === 'watch' ? '#FF9C8E' : hot ? '#FFC46B' : 'rgba(255, 240, 220, 0.72)',
      align: 'right',
    });

    ctx.fillStyle = 'rgba(24, 14, 12, 0.62)';
    ctx.fillRect(GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h);

    const cells = 24;
    const cellW = Math.floor((GAUGE.w - 8) / cells);
    const filled = Math.round(ratio * cells);
    for (let i = 0; i < cells; i += 1) {
      const t = i / (cells - 1);
      const color = t < 0.5 ? '#8FCFA8' : t < 0.8 ? '#F2C14E' : '#E2604F';
      ctx.fillStyle = i < filled ? color : 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(GAUGE.x + 4 + i * cellW, GAUGE.y + 3, cellW - 1, GAUGE.h - 6);
      if (i < filled) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(GAUGE.x + 4 + i * cellW, GAUGE.y + 3, cellW - 1, 3);
      }
    }
    ctx.strokeStyle = 'rgba(255, 240, 220, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(GAUGE.x + 1, GAUGE.y + 1, GAUGE.w - 2, GAUGE.h - 2);

    if (hot) {
      ctx.globalAlpha = 0.4 + Math.sin(state.t * 12) * 0.25;
      ctx.strokeStyle = '#FF8E7C';
      ctx.lineWidth = 3;
      ctx.strokeRect(GAUGE.x - 4, GAUGE.y - 4, GAUGE.w + 8, GAUGE.h + 8);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  const drawBanner = () => {
    if (!state.banner) return;
    const banner = state.banner;
    const t = banner.age / banner.life;
    const pop = t < 0.2 ? easeOutBack(t / 0.2) : 1;
    ctx.save();
    ctx.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    ctx.translate(W / 2, 548);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(38, 22, 18, 0.8)';
    roundRect(ctx, -196, -32, 392, 64, 14);
    ctx.fill();
    ctx.strokeStyle = banner.accent;
    ctx.lineWidth = 2.4;
    roundRect(ctx, -196, -32, 392, 64, 14);
    ctx.stroke();
    pixelText(ctx, banner.title, 0, -3, { size: 21, color: '#FFF6E4', align: 'center' });
    pixelText(ctx, banner.sub, 0, 21, { size: 14, color: banner.accent, align: 'center' });
    ctx.restore();
  };

  const draw = () => {
    view.begin();
    const shake = state.shake > 0 ? Math.sin(state.t * 40) * state.shake * 5 : 0;
    ctx.save();
    ctx.translate(shake, 0);

    drawBackground();
    drawBlackboard();
    drawTeacher();
    drawQuokka();
    drawDesk();
    drawGauge();

    particles.draw(ctx);
    floaters.draw(ctx);

    // 손을 떼야 한다는 안내 — 경고 중 화면 테두리
    if (state.teacher.phase === 'warn') {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(state.t * 14) * 0.2;
      ctx.strokeStyle = '#FFB347';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
      ctx.restore();
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(${state.flashTone}, ${state.flash * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();

    drawBanner();

    if (state.phase === 'title') {
      ctx.save();
      ctx.fillStyle = 'rgba(40, 24, 18, 0.18)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (state.phase !== 'playing') return;
    setHolding(true);
    canvas.setPointerCapture?.(event.pointerId);
  });
  const release = () => setHolding(false);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', release);
  window.addEventListener('pointerup', release);

  ui.eatPad.forEach((button) => {
    const press = (event) => {
      event.preventDefault();
      setHolding(true);
    };
    const up = (event) => {
      event.preventDefault();
      setHolding(false);
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('pointercancel', up);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase !== 'playing') {
      if ((key === ' ' || key === 'Enter') && (state.phase === 'title' || state.phase === 'over' || state.phase === 'clear')) {
        event.preventDefault();
        startRun();
      }
      return;
    }
    if (key === ' ' || key === 'ArrowDown' || key === 's' || key === 'S') {
      event.preventDefault();
      setHolding(true);
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      event.preventDefault();
      togglePause();
    }
    if (key === 'm' || key === 'M') toggleSound();
  });

  window.addEventListener('keyup', (event) => {
    if (event.key === ' ' || event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
      setHolding(false);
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

  canvas.__quoguri = {
    getState: () => state,
    start: startRun,
    hold: (value) => setHolding(Boolean(value)),
  };

  if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');

  loadAll().then(async (images) => {
    Object.assign(hq, await loadHq(['hero-idle', 'hero-hold', 'hero-shock', 'wood']));
    Object.assign(art, images);
    syncHud();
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
if (canvas) initSnack(canvas);
