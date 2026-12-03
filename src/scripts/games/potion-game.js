/**
 * 쿼구리의 마법 시약 연구소 — /play/potion/
 * ==========================================================
 * 왼쪽 레시피 힌트 노트를 보고 물약·가루 3가지를 순서대로 솥에 넣는 게임입니다.
 *
 *  · 정답 조합이면 아이돌·요정·사장님 쿼카로 변신 (성공 도감 6종)
 *  · 틀리면 대머리·귤머리 쿼카처럼 웃긴 모습으로 변신 (실패 도감 6종)
 *  · 레시피가 맞으면 점수와 콤보, 틀리면 콤보가 끊기고 시간이 줄어요
 *  · 도감·최고 점수는 이 브라우저에만 저장합니다 (localStorage)
 */
import {
  C,
  TAU,
  clamp,
  rand,
  pick,
  easeOutBack,
  easeOutCubic,
  createView,
  toLogical,
  roundRect,
  star,
  sparkle,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from '../game-kit.js';
import { assetUrl, drawCover, drawItem, pixelPanel, pixelRect, pixelText } from '../game-art.js';
import { loadHq, drawHq } from './hq-art.js';
import { ING, INGREDIENTS, FORMS, FAILS, BOOK, BOOK_BY_ID } from './potion-forms.js';

const W = 960;
const H = 600;
const DURATION = 60;
const BEST_KEY = 'quoguri-potion-best-v1';
const BOOK_KEY = 'quoguri-potion-book-v1';
const SOUND_KEY = 'quoguri-potion-sound-v1';

/* ── 그림 ─────────────────────────────────────────────────── */

const hq = {};

const ART_PATHS = {
  bg: 'game-assets/new-games/potion/lab-bg.jpg',
  cauldron: 'game-assets/new-games/potion/cauldron.png',
  tangerine: 'game-assets/items/item-tangerine.png',
};
INGREDIENTS.forEach((item) => {
  ART_PATHS[item.id] = `game-assets/new-games/potion/${item.file}`;
});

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

/* ── 무대 배치 ────────────────────────────────────────────── */

const CAULDRON = { x: 486, y: 486, h: 268 };
const MOUTH = { cx: 486, cy: 265, rx: 64, ry: 22 };
const RACK_TOP = 500;
const JAR = { size: 74, y: 548 };
const TRAY = { y: 170, size: 68, slots: [376, 458, 540], panel: { x: 330, y: 104, w: 260, h: 114 } };
const NOTE = { x: 22, y: 92, w: 236, h: 336 };
const STAGE = { x: 690, y: 232, w: 252, h: 240 };

function initPotion(canvas) {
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
      over: $('[data-game-panel="over"]'),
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
    book: $('[data-hud-book]'),
    time: $('[data-hud-time]'),
    timeWrap: $('[data-hud-time-wrap]'),
    live: $('[data-game-live]'),
    finalScore: $('[data-final-score]'),
    finalBest: $('[data-final-best]'),
    finalBook: $('[data-final-book]'),
    finalNew: $('[data-final-new]'),
    finalRank: $('[data-final-rank]'),
    startBest: $('[data-start-best]'),
    startBook: $('[data-start-book]'),
    bookCards: $$('[data-book-card]'),
    bookCount: $$('[data-book-count]'),
    bookTotal: $$('[data-book-total]'),
    brewLabel: $('[data-brew-label]'),
    jarButtons: $$('[data-jar]'),
  };

  const art = {};

  const state = {
    phase: 'title',
    time: 0,
    remaining: DURATION,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    combo: 0,
    maxCombo: 0,
    brewed: 0,
    fails: 0,
    level: 1,
    tray: [],
    recipe: FORMS[0],
    form: 'none',
    formT: 0,
    formName: '',
    book: readBook(),
    newIds: [],
    brew: null,
    bubbles: [],
    steamT: 0,
    shake: 0,
    flash: 0,
    flashTone: '255, 236, 210',
    banner: null,
    hover: -1,
    t: 0,
    jars: [],
  };

  function readBook() {
    try {
      const raw = localStorage.getItem(BOOK_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter((id) => BOOK_BY_ID[id]) : [];
    } catch {
      return [];
    }
  }

  function saveBook() {
    try {
      localStorage.setItem(BOOK_KEY, JSON.stringify(state.book));
    } catch {
      /* 저장할 수 없어도 게임은 계속됩니다 */
    }
  }

  /* ── HUD ──────────────────────────────────────────────── */

  const syncHud = () => {
    if (ui.score) ui.score.textContent = state.score.toLocaleString('ko-KR');
    if (ui.combo) ui.combo.textContent = `${state.combo}`;
    if (ui.comboWrap) {
      ui.comboWrap.classList.toggle('is-live', state.combo >= 2);
      ui.comboWrap.classList.toggle('is-hot', state.combo >= 4);
    }
    if (ui.book) ui.book.textContent = `${state.book.length}/${BOOK.length}`;
    if (ui.time) ui.time.textContent = String(Math.max(0, Math.ceil(state.remaining)));
    if (ui.timeWrap) ui.timeWrap.classList.toggle('is-low', state.remaining <= 10);
    ui.bookCount.forEach((node) => {
      node.textContent = String(state.book.length);
    });
    ui.bookTotal.forEach((node) => {
      node.textContent = String(BOOK.length);
    });
    ui.bookCards.forEach((node) => {
      const known = state.book.includes(node.dataset.bookCard);
      node.classList.toggle('is-found', known);
      node.setAttribute('aria-label', known ? '발견한 변신' : '아직 못 본 변신');
    });
    if (ui.brewLabel) ui.brewLabel.textContent = `${state.recipe.name} 만드는 중`;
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

  const pickRecipe = () => {
    const options = FORMS.filter((form) => form.id !== state.recipe?.id || FORMS.length === 1);
    return pick(options.length ? options : FORMS);
  };

  const resetRun = () => {
    state.time = 0;
    state.remaining = DURATION;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.brewed = 0;
    state.fails = 0;
    state.level = 1;
    state.tray = [];
    state.form = 'none';
    state.formT = 0;
    state.formName = '';
    state.newIds = [];
    state.brew = null;
    state.bubbles = [];
    state.shake = 0;
    state.flash = 0;
    state.banner = null;
    particles.reset();
    floaters.reset();
    state.recipe = pickRecipe();
    syncHud();
  };

  const startRun = () => {
    sound.unlock();
    sound.click();
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.startMusic('shop');
    announce('레시피 노트를 보고 물약 세 개를 순서대로 넣어요. 60초!');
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
    if (score >= 1600) return 'S';
    if (score >= 1100) return 'A';
    if (score >= 650) return 'B';
    return 'C';
  };

  const togglePause = (force) => {
    if (state.phase === 'playing' || force) {
      if (state.phase !== 'playing') return;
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
    syncHud();
  };

  /* ── 조합 ─────────────────────────────────────────────── */

  const addIngredient = (id, fromPointer = false) => {
    if (state.phase !== 'playing' || state.brew) return;
    if (state.tray.length >= 3) return;
    const ingredient = ING[id];
    if (!ingredient) return;
    state.tray.push(id);
    sound.pop();
    if (!fromPointer) sound.unlock();
    const slot = TRAY.slots[state.tray.length - 1];
    particles.burst(slot, TRAY.y + 30, {
      count: 10,
      colors: [ingredient.color, C.white, C.butter],
      speed: 130,
      size: 3.4,
      gravity: 120,
      life: 0.6,
    });
    floaters.add(ingredient.short, slot, TRAY.y - 6, { color: ingredient.color, size: 18, life: 0.7 });
    if (state.tray.length === 3) startBrew();
    syncHud();
  };

  const undo = () => {
    if (state.phase !== 'playing' || state.brew || !state.tray.length) return;
    const id = state.tray.pop();
    sound.plop();
    floaters.add('뺐어요', TRAY.slots[state.tray.length], TRAY.y - 6, { color: C.cocoaSoft, size: 16, life: 0.7 });
    if (id) announce(`${ING[id].short}을(를) 뺐어요.`);
    syncHud();
  };

  const startBrew = () => {
    const correct = state.recipe.recipe.every((id, index) => state.tray[index] === id);
    state.brew = { t: 0, correct, done: false };
    sound.plop();
  };

  const finishBrew = () => {
    const correct = state.brew?.correct;
    state.brew = null;
    const cx = CAULDRON.x;
    const cy = CAULDRON.y - CAULDRON.h * 0.72;

    if (correct) {
      const gained = 120 + Math.min(240, state.combo * 25);
      state.score += gained;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.brewed += 1;
      state.level = Math.min(9, 1 + Math.floor(state.brewed / 2));
      state.form = state.recipe.id;
      state.formName = state.recipe.name;
      state.formT = 0;
      discover(state.recipe.id);
      sound.perfect();
      state.flash = 0.55;
      state.flashTone = '255, 236, 196';
      state.shake = 0.5;
      particles.burst(cx, cy, { count: 26, colors: [C.gold, C.white, state.recipe.accent], speed: 320, size: 5, gravity: 260, kind: 'star' });
      particles.confetti(cx, cy + 40, 26);
      floaters.add(`+${gained}`, cx, cy - 70, { color: state.recipe.accent, size: 30, life: 1.2 });
      setBanner(`${state.recipe.name}!`, `+${gained}점`, state.recipe.accent, 1.9);
      announce(`${state.recipe.name} 변신 성공! ${gained}점.`);
      state.recipe = pickRecipe();
    } else {
      const fail = pickFail();
      state.combo = 0;
      state.fails += 1;
      state.remaining = Math.max(0, state.remaining - 3);
      state.score = Math.max(0, state.score - 20);
      state.form = fail.id;
      state.formName = fail.name;
      state.formT = 0;
      discover(fail.id);
      sound.splat();
      state.flash = 0.4;
      state.flashTone = '210, 200, 190';
      state.shake = 0.8;
      particles.burst(cx, cy, { count: 22, colors: ['#9AA36B', '#B9A88E', '#C7B7A8'], speed: 240, size: 5, gravity: 420, kind: 'steam' });
      floaters.add('-3초', cx, cy - 60, { color: '#8C6A5C', size: 24, life: 1.1 });
      setBanner(`${fail.name}...`, '시간 -3초', '#9A8A78', 1.7);
      announce(`조합이 틀렸어요. 대신 ${fail.name}가 됐어요. 3초를 잃었습니다.`);
      state.recipe = pickRecipe();
    }
    state.tray = [];
    syncHud();
  };

  const pickFail = () => {
    const known = FAILS.filter((fail) => !state.book.includes(fail.id));
    return pick(known.length ? known : FAILS);
  };

  const discover = (id) => {
    if (state.book.includes(id)) return;
    state.book.push(id);
    state.newIds.push(id);
    saveBook();
    syncHud();
  };

  const setBanner = (title, sub, accent, life = 1.6) => {
    state.banner = { title, sub, accent, life, age: 0 };
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  // 솥을 가운데 두고 재료 8개를 왼쪽 4 · 오른쪽 4로 나눠 놓습니다.
  const jarRects = () => {
    const leftXs = [72, 162, 252, 342];
    const rightXs = [630, 720, 810, 900];
    return INGREDIENTS.map((item, index) => {
      const cx = index < 4 ? leftXs[index] : rightXs[index - 4];
      return { id: item.id, cx, x: cx - JAR.size / 2, y: JAR.y - JAR.size / 2, w: JAR.size, h: JAR.size };
    });
  };

  const handlePointer = (event) => {
    if (state.phase !== 'playing') return;
    sound.unlock();
    const point = toLogical(canvas, event, W, H);
    const jar = state.jars.find(
      (rect) => point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h
    );
    if (jar) {
      addIngredient(jar.id, true);
      return;
    }
    // 트레이를 누르면 마지막 재료를 뺍니다.
    if (point.y > TRAY.y - 44 && point.y < TRAY.y + 52) {
      undo();
    }
  };

  canvas.addEventListener('pointerdown', handlePointer);
  canvas.addEventListener('pointermove', (event) => {
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    const jar = state.jars.find(
      (rect) => point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h
    );
    state.hover = jar ? INGREDIENTS.findIndex((item) => item.id === jar.id) : -1;
    canvas.style.cursor = jar ? 'pointer' : 'default';
  });

  ui.jarButtons.forEach((button) => {
    button.addEventListener('click', () => {
      sound.unlock();
      if (state.phase !== 'playing') return;
      addIngredient(button.dataset.jar);
    });
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase !== 'playing') {
      if ((key === ' ' || key === 'Enter') && (state.phase === 'title' || state.phase === 'over')) {
        event.preventDefault();
        startRun();
      }
      return;
    }
    if (key >= '1' && key <= '8') {
      event.preventDefault();
      const item = INGREDIENTS[Number(key) - 1];
      if (item) addIngredient(item.id);
      return;
    }
    if (key === 'Backspace' || key === 'Delete' || key === 'z' || key === 'Z') {
      event.preventDefault();
      undo();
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

  /* ── 갱신 ─────────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    state.time += dt;
    state.remaining = Math.max(0, state.remaining - dt);
    state.shake = Math.max(0, state.shake - dt * 1.6);
    state.flash = Math.max(0, state.flash - dt * 1.8);
    if (state.banner) {
      state.banner.age += dt;
      if (state.banner.age >= state.banner.life) state.banner = null;
    }
    if (state.formT < 10) state.formT += dt;

    // 솥의 거품
    state.steamT -= dt;
    if (state.steamT <= 0 && !reduceMotion) {
      state.steamT = 0.09 + rand(0, 0.08);
      state.bubbles.push({
        x: MOUTH.cx + rand(-46, 46),
        y: MOUTH.cy + rand(-2, 8),
        r: rand(2.4, 6.5),
        vy: rand(-52, -20),
        life: rand(0.6, 1.2),
        age: 0,
      });
    }
    state.bubbles = state.bubbles.filter((bubble) => {
      bubble.age += dt;
      bubble.y += bubble.vy * dt;
      bubble.x += Math.sin(bubble.age * 6) * 10 * dt;
      return bubble.age < bubble.life;
    });

    if (state.brew) {
      state.brew.t += dt;
      if (!state.brew.done && state.brew.t > 1.05) {
        state.brew.done = true;
        finishBrew();
      }
    }

    particles.update(dt);
    floaters.update(dt);

    if (state.remaining <= 0) endRun();
    else if (Math.ceil(state.remaining) !== Math.ceil(state.remaining + dt)) syncHud();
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
      state.steamT = 0.14;
      state.bubbles.push({
        x: MOUTH.cx + rand(-46, 46),
        y: MOUTH.cy + rand(-2, 8),
        r: rand(2.4, 6.5),
        vy: rand(-52, -20),
        life: rand(0.6, 1.2),
        age: 0,
      });
    }
  };

  /* ── 그리기: 배경 ─────────────────────────────────────── */

  const drawBackground = () => {
    if (art.bg) {
      drawCover(ctx, art.bg, W, H, { focusY: 0.5 });
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#2E2340');
      grad.addColorStop(1, '#3C2C48');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
    // 아래쪽을 살짝 어둡게 — 재료 선반이 눈에 들어오게
    const shade = ctx.createLinearGradient(0, H - 210, 0, H);
    shade.addColorStop(0, 'rgba(34, 24, 40, 0)');
    shade.addColorStop(1, 'rgba(30, 20, 36, 0.72)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, H - 210, W, 210);
  };

  const brewColor = () => {
    if (!state.tray.length) return '#B77BE0';
    const colors = state.tray.map((id) => ING[id].color);
    if (colors.length === 1) return colors[0];
    return colors[colors.length - 1];
  };

  const brewTone = () => {
    if (!state.tray.length) return { top: '#8A5FC4', deep: '#5A3B86', shine: '#C9A6EC' };
    const last = ING[state.tray[state.tray.length - 1]];
    return { top: last.color, deep: '#4A3364', shine: '#FFF1D6' };
  };

  const drawCauldron = () => {
    const shake = state.shake > 0 ? Math.sin(state.t * 42) * state.shake * 4 : 0;
    const brewing = state.brew && !state.brew.done;
    const bounce = brewing ? Math.sin(state.brew.t * 26) * 3 : Math.sin(state.t * 1.7) * 1.1;
    const tone = brewTone();

    // 화로 불빛
    const glow = ctx.createRadialGradient(CAULDRON.x, CAULDRON.y - 40, 10, CAULDRON.x, CAULDRON.y - 40, 190);
    glow.addColorStop(0, 'rgba(255, 168, 92, 0.3)');
    glow.addColorStop(1, 'rgba(255, 140, 70, 0)');
    ctx.save();
    ctx.fillStyle = glow;
    ctx.fillRect(CAULDRON.x - 200, CAULDRON.y - 240, 400, 290);
    ctx.restore();

    ctx.save();
    ctx.translate(shake, bounce);

    if (art.cauldron) {
      drawItem(ctx, art.cauldron, CAULDRON.x, CAULDRON.y, CAULDRON.h, { anchor: 'bottom' });
    } else {
      ctx.fillStyle = '#2B2530';
      ctx.beginPath();
      ctx.ellipse(CAULDRON.x, CAULDRON.y - 70, 120, 90, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 솥 안쪽 물약 — 솥 그림 위에 직접 그려 색을 바꿉니다
    const level = 0.72 + state.tray.length * 0.06 + (brewing ? Math.sin(state.brew.t * 18) * 0.03 : 0);
    ctx.save();
    ctx.translate(shake, bounce);
    ctx.beginPath();
    ctx.ellipse(MOUTH.cx, MOUTH.cy, MOUTH.rx, MOUTH.ry, 0, 0, TAU);
    ctx.clip();

    // 빈 솥의 어두운 안쪽
    ctx.fillStyle = '#120C18';
    ctx.fillRect(MOUTH.cx - MOUTH.rx, MOUTH.cy - MOUTH.ry, MOUTH.rx * 2, MOUTH.ry * 2);

    const liquid = ctx.createLinearGradient(0, MOUTH.cy - MOUTH.ry, 0, MOUTH.cy + MOUTH.ry);
    liquid.addColorStop(0, tone.top);
    liquid.addColorStop(1, tone.deep);
    ctx.fillStyle = liquid;
    const surfaceY = MOUTH.cy + MOUTH.ry * (1 - level);
    ctx.beginPath();
    ctx.ellipse(MOUTH.cx, surfaceY + MOUTH.ry * level * 0.4, MOUTH.rx, MOUTH.ry * level, 0, 0, TAU);
    ctx.fill();

    // 표면 반짝임
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(MOUTH.cx - 18, surfaceY - 2, 22, 5, -0.16, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 거품 — 솥 위로 올라오는 방울
    ctx.save();
    ctx.translate(shake, bounce);
    for (const bubble of state.bubbles) {
      const fade = 1 - bubble.age / bubble.life;
      ctx.globalAlpha = 0.6 * fade;
      ctx.fillStyle = tone.shine;
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r * (0.7 + fade * 0.5), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.32 * fade;
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.arc(bubble.x - bubble.r * 0.3, bubble.y - bubble.r * 0.3, bubble.r * 0.32, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 조합 중 반짝임
    if (brewing) {
      const p = clamp(state.brew.t / 1.05);
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(state.t * 26) * 0.15;
      ctx.strokeStyle = state.brew.correct ? '#FFE7A8' : '#B9A88E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(MOUTH.cx, MOUTH.cy, MOUTH.rx + easeOutCubic(p) * 90, MOUTH.ry + easeOutCubic(p) * 34, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 3; i += 1) {
        const angle = state.t * 2 + (i * TAU) / 3;
        sparkle(
          ctx,
          MOUTH.cx + Math.cos(angle) * 82,
          MOUTH.cy - 26 + Math.sin(angle) * 18,
          8 + Math.sin(state.t * 8 + i) * 2,
          state.brew.correct ? C.gold : '#D8CBB6'
        );
      }
    }
  };

  const drawRack = () => {
    // 재료 선반 — 화면 아래 띠
    const grad = ctx.createLinearGradient(0, RACK_TOP, 0, H);
    grad.addColorStop(0, '#5B3E33');
    grad.addColorStop(1, '#3B2721');
    ctx.fillStyle = grad;
    ctx.fillRect(0, RACK_TOP, W, H - RACK_TOP);
    ctx.fillStyle = 'rgba(255, 226, 190, 0.22)';
    ctx.fillRect(0, RACK_TOP, W, 3);
    ctx.fillStyle = 'rgba(24, 14, 20, 0.45)';
    ctx.fillRect(0, RACK_TOP + 4, W, 6);

    const hovered = state.hover >= 0 ? state.jars[state.hover] : null;

    state.jars.forEach((rect, index) => {
      const item = ING[rect.id];
      const hover = state.hover === index;
      const lift = hover ? -5 : 0;
      const picked = state.tray.filter((id) => id === rect.id).length;
      ctx.save();
      ctx.translate(rect.cx, JAR.y + lift);

      // 받침 그림자
      ctx.fillStyle = 'rgba(24, 12, 18, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, JAR.size / 2 + 2, 30, 7, 0, 0, TAU);
      ctx.fill();

      if (hover) {
        ctx.fillStyle = 'rgba(255, 236, 190, 0.16)';
        roundRect(ctx, -JAR.size / 2 - 4, -JAR.size / 2 - 4, JAR.size + 8, JAR.size + 8, 10);
        ctx.fill();
      }

      const image = art[rect.id];
      if (image) drawItem(ctx, image, 0, 0, JAR.size - 10);
      else {
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.arc(0, 0, JAR.size * 0.3, 0, TAU);
        ctx.fill();
      }

      // 숫자 키 표시
      ctx.fillStyle = 'rgba(24, 14, 20, 0.72)';
      roundRect(ctx, -12, -JAR.size / 2 - 2, 24, 18, 6);
      ctx.fill();
      pixelText(ctx, item.key, 0, -JAR.size / 2 + 13, { size: 13, color: '#FFEFD4', align: 'center' });

      if (picked) {
        ctx.fillStyle = 'rgba(255, 214, 112, 0.9)';
        ctx.beginPath();
        ctx.arc(JAR.size / 2 - 10, -JAR.size / 2 + 12, 9, 0, TAU);
        ctx.fill();
        pixelText(ctx, String(picked), JAR.size / 2 - 10, -JAR.size / 2 + 17, { size: 14, color: '#5B3E33', align: 'center' });
      }
      ctx.restore();
    });

    if (hovered) {
      const item = ING[hovered.id];
      const label = `${item.label}`;
      const width = label.length * 15 + 30;
      ctx.save();
      ctx.fillStyle = 'rgba(28, 16, 30, 0.9)';
      roundRect(ctx, hovered.cx - width / 2, RACK_TOP - 40, width, 30, 8);
      ctx.fill();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 1.6;
      roundRect(ctx, hovered.cx - width / 2, RACK_TOP - 40, width, 30, 8);
      ctx.stroke();
      pixelText(ctx, label, hovered.cx, RACK_TOP - 19, { size: 15, color: '#FFF6E4', align: 'center' });
      ctx.restore();
    }
  };

  const drawTray = () => {
    ctx.save();
    const box = TRAY.panel;
    ctx.fillStyle = 'rgba(20, 12, 26, 0.72)';
    roundRect(ctx, box.x, box.y, box.w, box.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 190, 0.22)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, box.x, box.y, box.w, box.h, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    pixelText(ctx, '솥에 넣을 순서', TRAY.slots[1], box.y + 22, { size: 13, color: 'rgba(255, 238, 214, 0.9)', align: 'center' });

    TRAY.slots.forEach((x, index) => {
      const filled = state.tray[index];
      const item = filled ? ING[filled] : null;
      const active = state.tray.length === index;
      pixelPanel(ctx, x - TRAY.size / 2, TRAY.y - TRAY.size / 2, TRAY.size, TRAY.size, {
        fill: filled ? 'rgba(255, 249, 236, 0.94)' : 'rgba(46, 34, 54, 0.55)',
        line: active ? '#FFD98E' : 'rgba(255, 226, 190, 0.4)',
        border: active ? 4 : 3,
        radius: 8,
        drop: 3,
        inner: filled ? 'rgba(255, 255, 255, 0.5)' : null,
      });
      if (item) {
        const image = art[item.id];
        if (image) drawItem(ctx, image, x, TRAY.y + 2, TRAY.size - 20);
        else {
          ctx.fillStyle = item.color;
          ctx.beginPath();
          ctx.arc(x, TRAY.y, 20, 0, TAU);
          ctx.fill();
        }
      } else {
        pixelText(ctx, String(index + 1), x, TRAY.y + 9, {
          size: 26,
          color: active ? 'rgba(255, 226, 180, 0.85)' : 'rgba(255, 226, 180, 0.32)',
          align: 'center',
        });
      }
      if (index < 2) {
        pixelText(ctx, '›', x + TRAY.size / 2 + 20, TRAY.y + 8, {
          size: 26,
          color: 'rgba(255, 226, 180, 0.5)',
          align: 'center',
        });
      }
    });
    ctx.restore();
  };

  const drawNote = () => {
    const { x, y, w, h } = NOTE;
    ctx.save();
    // 종이 — 살짝 기울여 붙인 노트
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(-0.018);
    ctx.translate(-w / 2, -h / 2);

    ctx.fillStyle = 'rgba(28, 16, 30, 0.45)';
    roundRect(ctx, 5, 7, w, h, 6);
    ctx.fill();

    const paper = ctx.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, '#FFF6E4');
    paper.addColorStop(1, '#FCEBCE');
    ctx.fillStyle = paper;
    roundRect(ctx, 0, 0, w, h, 6);
    ctx.fill();

    // 모눈 줄
    ctx.strokeStyle = 'rgba(190, 160, 128, 0.35)';
    ctx.lineWidth = 1;
    for (let line = 40; line < h - 8; line += 24) {
      ctx.beginPath();
      ctx.moveTo(10, line);
      ctx.lineTo(w - 10, line);
      ctx.stroke();
    }

    pixelText(ctx, '레시피 힌트', w / 2, 28, { size: 18, color: '#6B4F45', align: 'center' });
    ctx.fillStyle = '#DD6E82';
    ctx.beginPath();
    ctx.arc(w - 26, 22, 5, 0, TAU);
    ctx.fill();

    // 만드는 물약 이름
    const form = state.recipe;
    pixelText(ctx, form.name, w / 2, 56, { size: 16, color: form.accent, align: 'center', weight: 800 });
    ctx.strokeStyle = 'rgba(120, 92, 74, 0.18)';
    ctx.beginPath();
    ctx.moveTo(16, 66);
    ctx.lineTo(w - 16, 66);
    ctx.stroke();

    // 재료 세 단계
    form.recipe.forEach((id, index) => {
      const item = ING[id];
      const rowY = 84 + index * 62;
      const done = state.tray[index] === id;
      const wrong = Boolean(state.tray[index]) && !done;

      ctx.fillStyle = done ? 'rgba(154, 205, 168, 0.4)' : wrong ? 'rgba(230, 150, 150, 0.34)' : 'rgba(255, 255, 255, 0.5)';
      roundRect(ctx, 12, rowY - 20, w - 24, 54, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(107, 79, 69, 0.9)';
      ctx.beginPath();
      ctx.arc(32, rowY + 7, 12, 0, TAU);
      ctx.fill();
      pixelText(ctx, String(index + 1), 32, rowY + 13, { size: 15, color: '#FFF6E4', align: 'center' });

      const image = art[id];
      if (image) drawItem(ctx, image, 66, rowY + 7, 46);
      pixelText(ctx, item.short, 94, rowY + 3, { size: 15, color: '#5B4236' });
      pixelText(ctx, item.kind === 'potion' ? '물약' : '가루', 94, rowY + 21, { size: 12, color: 'rgba(91, 66, 54, 0.66)' });

      if (done) {
        // 픽셀 체크 — Galmuri에 ✓ 글자가 없어 직접 긋습니다
        ctx.save();
        ctx.strokeStyle = '#4E8C64';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w - 38, rowY + 10);
        ctx.lineTo(w - 32, rowY + 16);
        ctx.lineTo(w - 22, rowY);
        ctx.stroke();
        ctx.restore();
      }
    });

    pixelText(ctx, '순서가 달라도 실패예요', w / 2, h - 26, { size: 12, color: 'rgba(107, 79, 69, 0.7)', align: 'center' });
    ctx.restore();
  };

  /* ── 그리기: 변신 무대 ────────────────────────────────── */

  /** '#F26D95' → '242, 109, 149' */
  const hexToRgb = (hex) => {
    const value = String(hex).replace('#', '');
    return `${parseInt(value.slice(0, 2), 16)}, ${parseInt(value.slice(2, 4), 16)}, ${parseInt(value.slice(4, 6), 16)}`;
  };

  const drawStage = () => {
    const { x, y, w, h } = STAGE;
    ctx.save();

    // 무대 판 — 도트 테두리 세 겹
    ctx.fillStyle = 'rgba(16, 8, 20, 0.55)';
    pixelRect(ctx, x + 6, y + 8, w, h, 10);
    ctx.fill();
    pixelRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = '#4E3260';
    ctx.fill();
    pixelRect(ctx, x + 3, y + 3, w - 6, h - 6, 8);
    ctx.fillStyle = '#3A2246';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 214, 150, 0.35)';
    ctx.fillRect(x + 6, y + 4, w - 12, 2);

    // 커튼 — 계단 진 폭
    ctx.save();
    pixelRect(ctx, x + 6, y + 6, w - 12, h - 12, 7);
    ctx.clip();
    const bandW = 22;
    for (let i = 0; i * bandW < w; i += 1) {
      const bx = x + 6 + i * bandW;
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(214, 132, 176, 0.16)';
        ctx.fillRect(bx, y + 6, bandW, h - 12);
      }
    }
    ctx.fillStyle = 'rgba(24, 12, 30, 0.35)';
    ctx.fillRect(x + 6, y + 6, w - 12, 26);
    ctx.restore();

    // 스포트라이트 — 계단 삼각형
    const accent = state.form === 'none' ? '255, 240, 214' : hexToRgb(BOOK_BY_ID[state.form]?.accent ?? '#FFE7B8');
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = `rgb(${accent})`;
    for (let i = 0; i < 10; i += 1) {
      const inset = 26 + i * 5;
      ctx.fillRect(x + w / 2 - inset, y + 14 + i * 3, inset * 2, 3);
    }
    ctx.restore();

    pixelText(ctx, '변신 무대', x + w / 2, y + 26, { size: 14, color: 'rgba(255, 226, 190, 0.8)', align: 'center' });

    const feetY = y + h - 34;
    const cx = x + w / 2;
    const formId = state.form === 'none' ? null : state.form;
    const pop = formId ? clamp(state.formT / 0.5) : 1;
    const scale = formId ? 0.5 + easeOutBack(pop) * 0.5 : 0.92;

    // 무대 그림자
    ctx.fillStyle = 'rgba(16, 8, 20, 0.4)';
    ctx.fillRect(cx - 62, feetY - 2, 124, 10);
    ctx.fillRect(cx - 44, feetY + 8, 88, 5);

    if (formId) {
      drawForm(ctx, cx, feetY, 1.0 * scale, formId, state.t, { flash: 1 - pop });
    } else {
      drawHq(ctx, hq['hero-idle'], cx, feetY, { height: 148, bob: Math.sin(state.t * 2) * 1.2 });
      pixelText(ctx, '??', cx, y + h * 0.42, { size: 34, color: 'rgba(255, 226, 190, 0.5)', align: 'center' });
    }

    // 이름표
    const entry = formId ? BOOK_BY_ID[formId] : null;
    const label = entry ? entry.name : '아직 변신 전';
    const labelW = Math.max(120, label.length * 16 + 28);
    pixelRect(ctx, cx - labelW / 2, y + h - 26, labelW, 30, 7);
    ctx.fillStyle = 'rgba(24, 14, 30, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    pixelText(ctx, label, cx, y + h - 5, {
      size: 15,
      color: entry ? (entry.grade === 'success' ? '#FFD98E' : '#E7D6C6') : 'rgba(255, 226, 190, 0.6)',
      align: 'center',
    });

    ctx.restore();
  };

  let blinkClock = 0;
  let nextBlink = 1.6;
  const blinkValue = () => blinkClock;
  const tickBlink = (dt) => {
    nextBlink -= dt;
    if (nextBlink <= 0) {
      nextBlink = rand(1.8, 4.4);
      blinkClock = 1;
    }
    blinkClock = Math.max(0, blinkClock - dt * 6);
  };

  /** 변신 모습 — 성공 6종 · 실패 6종 (도트 스프라이트 + 소품) */
  function drawForm(g, x, feetY, s, id, t, options = {}) {
    const flash = options.flash ?? 0;
    const progress = clamp(state.formT / 0.45);
    const bounce = Math.sin(state.t * 3) * (id === 'pudding' ? 5 : 1.6);
    const h = 152 * s;
    const pose = (name) => hq[name] || hq['hero-idle'];

    g.save();
    if (flash > 0) g.globalAlpha = 1 - flash * 0.35;

    const drawCostume = (name, ox, oy, width, alpha = 1, rotate = 0) => {
      const image = hq[name];
      if (!image) return;
      const height = (width * image.height) / image.width;
      g.save();
      g.globalAlpha *= alpha;
      g.imageSmoothingEnabled = false;
      g.translate(x + ox * s, feetY + oy * s);
      if (rotate) g.rotate(rotate);
      g.drawImage(image, -width / 2, -height / 2, width, height);
      g.restore();
    };

    if (id === 'fairy') drawCostume('costume-wings', 0, -h * 0.62, h * 1.05, 0.95);
    if (id === 'star' || id === 'rainbow') drawAura(g, x, feetY, s, t, id === 'star' ? '255, 217, 142' : '255, 185, 214');

    const base = { hero: pose('hero-cheer'), bob: bounce, tint: null };

    if (id === 'idol') {
      base.hero = pose('hero-cheer');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
      drawCostume('costume-shades', 0, -h * 0.73, h * 0.36);
      drawCostume('costume-mic', h * 0.32, -h * 0.4, h * 0.22, 1, 0.12);
      for (let i = 0; i < 3; i += 1) {
        const noteT = (t * 0.7 + i * 0.33) % 1;
        g.save();
        g.globalAlpha = 1 - noteT;
        pixelText(g, i % 2 ? '♪' : '♫', x + h * 0.62 + Math.sin(noteT * 6 + i) * 10, feetY - h * 0.86 - noteT * h * 0.6, {
          size: 18,
          color: '#FF9EC0',
          align: 'center',
        });
        g.restore();
      }
    } else if (id === 'fairy') {
      base.hero = pose('hero-cheer');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
      drawCostume('costume-crown-flower', 0, -h * 0.92, h * 0.44);
    } else if (id === 'boss') {
      base.hero = pose('hero-idle');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
      drawCostume('costume-suit', 0, -h * 0.4, h * 0.56);
      drawCostume('costume-glasses', 0, -h * 0.73, h * 0.34);
      drawCostume('costume-briefcase', h * 0.4, -h * 0.04, h * 0.22);
    } else if (id === 'wizard') {
      base.hero = pose('hero-hold');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
      drawCostume('costume-wizard', 0, -h * 1.06, h * 0.46, 1, -0.04);
    } else if (id === 'rainbow') {
      base.hero = pose('hero-cheer');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
    } else if (id === 'star') {
      base.hero = pose('hero-cheer');
      drawHq(g, base.hero, x, feetY + base.bob, { height: h });
      drawCostume('costume-crown-star', 0, -h * 0.95, h * 0.42);
    } else if (id === 'bald') {
      drawHq(g, pose('hero-shock'), x, feetY + base.bob, { height: h });
      sparkle(g, x + 16, feetY - h * 0.95, 9 + Math.sin(t * 6) * 2, '#FFF3D2', t);
    } else if (id === 'tangerine') {
      drawHq(g, pose('hero-shock'), x, feetY + base.bob, { height: h });
      if (art.tangerine) {
        g.save();
        g.imageSmoothingEnabled = false;
        const tw = h * 0.32;
        const th = (tw * art.tangerine.height) / art.tangerine.width;
        g.translate(x, feetY - h * 1.02);
        g.rotate(Math.sin(t * 2) * 0.08);
        g.drawImage(art.tangerine, -tw / 2, -th / 2, tw, th);
        g.restore();
      }
    } else if (id === 'tongue') {
      drawHq(g, pose('hero-smug'), x, feetY + base.bob, { height: h });
    } else if (id === 'pudding') {
      drawHq(g, pose('hero-sit'), x, feetY + Math.abs(bounce) * 0.3, { height: h * 0.9, squashX: 1.06, squashY: 0.94 });
    } else if (id === 'tears') {
      drawHq(g, pose('hero-cry'), x, feetY + base.bob, { height: h });
    } else if (id === 'crackCrown') {
      drawHq(g, pose('hero-cry'), x, feetY + base.bob, { height: h });
      drawCostume('costume-crown-star', 0, -h * 0.93, h * 0.4, 1, 0.22);
    } else {
      drawHq(g, pose('hero-idle'), x, feetY + base.bob, { height: h });
    }

    if (progress < 1) {
      g.globalAlpha = (1 - progress) * 0.8;
      for (let i = 0; i < 6; i += 1) {
        sparkle(g, x + rand(-70, 70), feetY - rand(20, 170), rand(12, 26), '#FFF3D2');
      }
    }
    g.restore();
  }

  /** 변신 빛무리 — 픽셀 링 */
  function drawAura(g, x, feetY, s, t, color) {
    g.save();
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU + t * 0.6;
      const r = (74 + Math.sin(t * 3 + i) * 5) * s;
      const px = x + Math.cos(a) * r;
      const py = feetY - 74 * s + Math.sin(a) * r * 0.55;
      const size = 3 + (i % 2);
      g.fillStyle = `rgba(${color}, ${0.32 + Math.sin(t * 4 + i) * 0.18})`;
      g.fillRect(Math.round(px), Math.round(py), size, size);
    }
    g.restore();
  }

  /* ── 그리기: 전체 ─────────────────────────────────────── */

  const drawBanner = () => {
    if (!state.banner) return;
    const banner = state.banner;
    const t = banner.age / banner.life;
    const pop = t < 0.2 ? easeOutBack(t / 0.2) : 1;
    ctx.save();
    ctx.globalAlpha = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    ctx.translate(W / 2, 210);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(28, 18, 34, 0.78)';
    roundRect(ctx, -190, -34, 380, 68, 14);
    ctx.fill();
    ctx.strokeStyle = banner.accent;
    ctx.lineWidth = 2.5;
    roundRect(ctx, -190, -34, 380, 68, 14);
    ctx.stroke();
    pixelText(ctx, banner.title, 0, -4, { size: 24, color: '#FFF6E4', align: 'center' });
    pixelText(ctx, banner.sub, 0, 22, { size: 15, color: banner.accent, align: 'center' });
    ctx.restore();
  };

  const draw = () => {
    view.begin();
    const shake = state.shake > 0 ? Math.sin(state.t * 40) * state.shake * 3 : 0;
    ctx.save();
    ctx.translate(shake, 0);

    drawBackground();
    drawStage();
    drawCauldron();
    drawTray();
    drawNote();
    drawRack();

    particles.draw(ctx);
    floaters.draw(ctx);

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(${state.flashTone}, ${state.flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();

    drawBanner();
  };

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    tickBlink(dt);
    if (state.phase === 'playing') update(dt);
    else if (state.phase === 'title' || state.phase === 'over' || state.phase === 'paused') updateIdle(dt);
    draw();
    requestAnimationFrame(frame);
  };

  // 자동 점검(스크린샷)에서 상태를 읽고 조작하는 손잡이 — 화면에는 나오지 않습니다.
  canvas.__quoguri = {
    getState: () => state,
    start: startRun,
    pick: (id) => addIngredient(id),
    undo,
  };

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(canvas.parentElement ?? canvas);
  }
  window.addEventListener('resize', () => view.resize());

  state.jars = jarRects();

  loadAll().then(async (images) => {
    Object.assign(art, images);
    Object.assign(hq, await loadHq([
      'hero-idle',
      'hero-hold',
      'hero-cheer',
      'hero-shock',
      'hero-cry',
      'hero-sit',
      'hero-smug',
      'costume-wings',
      'costume-wizard',
      'costume-crown-flower',
      'costume-crown-star',
      'costume-mic',
      'costume-glasses',
      'costume-shades',
      'costume-suit',
      'costume-briefcase',
    ]));
    if (ui.startBest) ui.startBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.startBook) ui.startBook.textContent = `${state.book.length}/${BOOK.length}`;
    syncHud();
    requestAnimationFrame(frame);
  });
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initPotion(canvas);
