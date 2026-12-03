/**
 * 쿼구리 귤 받기 — /game/tangerine-rush/
 * ==========================================================
 * 60초 동안 쏟아지는 귤을 받는 아케이드입니다.
 *
 *  · 이동 · 점프 · 대시 — 떨어지는 귤을 앞에서 받고, 굴러오는 폭탄은 뛰어넘어요
 *  · 스페셜: 황금귤(피버) · 자석 · 스피드업 · 하트
 *  · 방해: 폭탄 · 썩은 귤 · 돌풍 · 굴러오는 폭탄
 *  · 18초·36초 귤 러시, 46초부터 '꼬마 악마 귤 대왕' 보스
 *  · Web Audio 효과음·음악, 최고 점수는 이 브라우저에만 저장
 */
import {
  C,
  TAU,
  clamp,
  rand,
  chance,
  pick,
  easeOutBack,
  createView,
  toLogical,
  star,
  heart,
  sparkle,
  drawCritter,
  drawTangerine,
  Particles,
  Floaters,
  SoundBoard,
  readNumber,
  writeNumber,
} from './game-kit.js';
import { loadArt, loadItems, drawItem as drawItemSprite, drawCover, drawSprite, drawGroundShadow, pixelPanel, pixelText, pixelStar, FONT_DOT } from './game-art.js';

const W = 960;
const H = 600;
const DURATION = 60;
const GROUND = 546;
const BEST_KEY = 'quoguri-tangerine-best-v1';
const SOUND_KEY = 'quoguri-tangerine-sound-v1';

function initRush(canvas) {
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
    time: $('[data-hud-time]'),
    hearts: $$('[data-heart]'),
    feverFill: $('[data-hud-fever-fill]'),
    fever: $('[data-hud-fever]'),
    live: $('[data-game-live]'),
    finalScore: $('[data-final-score]'),
    finalBest: $('[data-final-best]'),
    finalCombo: $('[data-final-combo]'),
    finalCaught: $('[data-final-caught]'),
    finalRank: $('[data-final-rank]'),
    startBest: $('[data-start-best]'),
    pads: $$('[data-pad]'),
  };

  const state = {
    phase: 'title',
    time: 0,
    remaining: DURATION,
    score: 0,
    best: readNumber(BEST_KEY, 0),
    combo: 0,
    maxCombo: 0,
    caught: 0,
    hearts: 3,
    fever: 0,
    feverTime: 0,
    rush: 0,
    gust: 0,
    gustWarn: 0,
    gustDir: 1,
    elapsed: 0,
    spawnTimer: 0.6,
    rollerTimer: 9,
    boss: null,
    bossSpawned: false,
    bossWarned: false,
    bossDefeated: false,
    items: [],
    clouds: [
      { x: 120, y: 96, s: 1.1, v: 9 },
      { x: 430, y: 66, s: 0.8, v: 6 },
      { x: 700, y: 120, s: 1.35, v: 12 },
      { x: 880, y: 74, s: 0.9, v: 7 },
    ],
    shake: 0,
    flash: 0,
    flashTone: '255, 240, 220',
    banner: null,
    lastMiss: 0,
    resets: 0,
    magnet: 0,
    speedy: 0,
    blink: 0,
    nextBlink: 2,
    player: {
      x: W / 2,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      dash: 0,
      dashCd: 0,
      invuln: 0,
      hurt: 0,
      catchPop: 0,
    },
    keys: { left: false, right: false },
    padDir: 0,
    pointerTarget: null,
  };

  /* ── HUD ──────────────────────────────────────────────── */

  const multiplier = () => 1 + Math.min(4, Math.floor(state.combo / 5));

  const syncHud = () => {
    if (ui.score) ui.score.textContent = state.score.toLocaleString('ko-KR');
    if (ui.combo) ui.combo.textContent = state.combo >= 2 ? `${state.combo}` : '0';
    if (ui.comboWrap) ui.comboWrap.classList.toggle('is-live', state.combo >= 2);
    if (ui.comboWrap) ui.comboWrap.classList.toggle('is-hot', state.combo >= 10);
    if (ui.time) ui.time.textContent = String(Math.max(0, Math.ceil(state.remaining)));
    ui.hearts.forEach((node) => node.classList.toggle('is-lost', Number(node.dataset.heart) >= state.hearts));
    const feverRatio = state.feverTime > 0 ? state.feverTime / 8 : state.fever / 100;
    if (ui.feverFill) ui.feverFill.style.width = `${clamp(feverRatio) * 100}%`;
    if (ui.fever) {
      ui.fever.classList.toggle('is-active', state.feverTime > 0);
      ui.fever.dataset.ready = String(state.fever >= 100 || state.feverTime > 0);
    }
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
    state.time = 0;
    state.remaining = DURATION;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.caught = 0;
    state.hearts = 3;
    state.fever = 0;
    state.feverTime = 0;
    state.rush = 0;
    state.gust = 0;
    state.gustWarn = 0;
    state.elapsed = 0;
    state.spawnTimer = 0.5;
    state.rollerTimer = 10;
    state.boss = null;
    state.bossSpawned = false;
    state.bossWarned = false;
    state.bossDefeated = false;
    state.items = [];
    state.shake = 0;
    state.flash = 0;
    state.banner = null;
    state.magnet = 0;
    state.speedy = 0;
    state.player = {
      x: W / 2,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      dash: 0,
      dashCd: 0,
      invuln: 0,
      hurt: 0,
      catchPop: 0,
    };
    state.pointerTarget = null;
    state.padDir = 0;
    particles.reset();
    floaters.reset();
    syncHud();
  };

  const startRun = () => {
    sound.unlock();
    sound.startMusic('tangerine');
    sound.setRate(1);
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    state.banner = { text: '귤이 쏟아져요!', sub: '바구니로 받아 주세요', t: 2, tone: '#E58A3C' };
    announce('시작! 60초 동안 귤을 받아 주세요.');
  };

  const endRun = () => {
    if (state.phase !== 'playing') return;
    state.phase = 'over';
    sound.stopMusic();
    sound.plop();
    if (state.score > state.best) {
      state.best = state.score;
      writeNumber(BEST_KEY, state.best);
    }
    const rank =
      state.score >= 4200 ? 'S' : state.score >= 2800 ? 'A' : state.score >= 1600 ? 'B' : state.score >= 800 ? 'C' : 'D';
    if (ui.finalScore) ui.finalScore.textContent = state.score.toLocaleString('ko-KR');
    if (ui.finalBest) ui.finalBest.textContent = state.best.toLocaleString('ko-KR');
    if (ui.finalCombo) ui.finalCombo.textContent = String(state.maxCombo);
    if (ui.finalCaught) ui.finalCaught.textContent = String(state.caught);
    if (ui.finalRank) ui.finalRank.textContent = rank;
    syncHud();
    showPanel('over');
    announce(`끝! ${state.score}점, 귤 ${state.caught}개를 받았어요.`);
  };

  const setBanner = (text, sub, tone = '#E58A3C', time = 1.8) => {
    state.banner = { text, sub, tone, t: time, max: time };
  };

  /* ── 아이템 ───────────────────────────────────────────── */

  const bossActive = () => Boolean(state.boss && state.boss.hp > 0);

  const rollKind = () => {
    const t = state.elapsed;
    const r = Math.random();
    if (state.rush > 0) {
      if (r < 0.8) return 'tangerine';
      if (r < 0.92) return 'golden';
      return 'heart';
    }
    if (bossActive()) {
      if (r < 0.62) return 'tangerine';
      if (r < 0.7) return 'golden';
      if (r < 0.76) return 'magnet';
      if (r < 0.82) return 'bomb';
      if (r < 0.9) return 'rotten';
      return 'heart';
    }
    if (t < 7) {
      if (r < 0.78) return 'tangerine';
      if (r < 0.88) return 'golden';
      return 'rotten';
    }
    const bombP = Math.min(0.2, 0.055 + t * 0.0025);
    if (r < 0.58) return 'tangerine';
    if (r < 0.66) return 'golden';
    if (r < 0.72) return 'magnet';
    if (r < 0.77) return 'speed';
    if (r < 0.81) return 'heart';
    if (r < 0.81 + bombP) return 'bomb';
    return 'rotten';
  };

  const spawnItem = (kind = null, options = {}) => {
    const type = kind || rollKind();
    const r = type === 'golden' ? 24 : type === 'bomb' ? 20 : type === 'rotten' ? 21 : type === 'heart' ? 18 : 20;
    const item = {
      kind: type,
      x: options.x ?? rand(90, W - 90),
      y: options.y ?? -40,
      vx: options.vx ?? rand(-30, 30),
      vy: options.vy ?? rand(80, 140),
      r,
      rot: rand(0, TAU),
      spin: rand(-1.6, 1.6),
      age: 0,
      caught: false,
      flavor: Math.random(),
    };
    state.items.push(item);
    return item;
  };

  const spawnRoller = (side = chance(0.5) ? -1 : 1) => {
    state.items.push({
      kind: 'roller',
      x: side < 0 ? -40 : W + 40,
      y: GROUND - 14,
      vx: side * rand(170, 235),
      vy: 0,
      r: 22,
      rot: 0,
      spin: side * 4,
      age: 0,
      caught: false,
    });
  };

  /* ── 점수 ─────────────────────────────────────────────── */

  const addCombo = () => {
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    if (state.combo > 0 && state.combo % 5 === 0) {
      floaters.add(`×${multiplier()} 배수!`, state.player.x, GROUND - 210, {
        color: C.lilacDeep,
        size: 22,
        life: 0.9,
      });
      sound.catchIt(Math.min(5, state.combo / 5));
    }
  };

  const breakCombo = () => {
    if (state.combo >= 5) floaters.add('콤보 끊김', state.player.x, GROUND - 200, { color: '#C9624F', size: 17, life: 0.8 });
    state.combo = 0;
  };

  const addFever = (amount) => {
    if (state.feverTime > 0) return;
    state.fever = clamp(state.fever + amount, 0, 100);
    if (state.fever >= 100) {
      state.fever = 100;
      state.feverTime = 8;
      sound.fever();
      sound.setRate(1.18);
      setBanner('피버 타임!', '8초 동안 점수 두 배', '#E0932F', 2);
      announce('피버 타임! 점수가 두 배예요.');
      particles.confetti(state.player.x, GROUND - 180, 30);
    }
    syncHud();
  };

  const damage = (reason) => {
    const p = state.player;
    if (p.invuln > 0) return;
    p.invuln = 1.5;
    p.hurt = 0.6;
    state.hearts -= 1;
    state.shake = 1;
    state.flash = 0.7;
    state.flashTone = '255, 150, 130';
    breakCombo();
    sound.hurt();
    floaters.add(reason, p.x, GROUND - 190, { color: '#C9624F', size: 24, life: 1.1 });
    particles.burst(p.x, GROUND - 80, { count: 16, colors: ['#F6B7A2', '#E86A7B', '#FFD98E'], speed: 260, size: 5, gravity: 420 });
    syncHud();
    announce(`앗! ${reason} 남은 하트 ${state.hearts}개.`);
    if (state.hearts <= 0) window.setTimeout(() => endRun(), 420);
  };

  const catchItem = (item) => {
    const p = state.player;
    item.caught = true;
    p.catchPop = 1;
    const cx = p.x;
    const cy = GROUND - p.y - 86;

    if (item.kind === 'tangerine' || item.kind === 'golden') {
      const base = item.kind === 'golden' ? 60 : 10;
      const feverMult = state.feverTime > 0 ? 2 : 1;
      const gained = Math.round(base * multiplier() * feverMult * (state.speedy > 0 && item.kind === 'tangerine' ? 1.5 : 1));
      state.score += gained;
      state.caught += item.kind === 'tangerine' ? 1 : 0;
      addCombo();
      sound.catchIt(Math.min(5, Math.floor(state.combo / 3)));
      particles.burst(item.x, item.y, {
        count: item.kind === 'golden' ? 16 : 7,
        colors: item.kind === 'golden' ? [C.gold, C.white, C.butter] : ['#F89A4B', '#FFC47E', C.leaf],
        speed: item.kind === 'golden' ? 230 : 140,
        size: item.kind === 'golden' ? 4.4 : 3.4,
        gravity: 260,
        kind: item.kind === 'golden' ? 'star' : 'dot',
      });
      if (item.kind === 'golden') {
        addFever(34);
        floaters.add(`+${gained}`, item.x + rand(-26, 26), item.y - 44 - rand(0, 16), { color: '#D9962F', size: 26 });
        state.flash = 0.3;
        state.flashTone = '255, 226, 150';
      } else {
        floaters.add(`+${gained}`, item.x + rand(-30, 30), item.y - 34 - rand(0, 18), { color: '#A6672C', size: 19 });
      }
      if (state.feverTime > 0) {
        particles.add({ x: item.x, y: item.y, vx: rand(-60, 60), vy: rand(-80, -20), size: 6, color: pick([C.berry, C.lilac, C.gold]), kind: 'confetti', life: 0.8, gravity: 200, spin: 6 });
      }
    } else if (item.kind === 'magnet') {
      state.magnet = 7;
      sound.power();
      floaters.add('자석 7초!', cx, cy - 30, { color: '#7A6BC0', size: 22 });
      particles.burst(item.x, item.y, { count: 12, colors: ['#C9BEF6', '#FFF7EA', '#8C7BD6'], speed: 180, size: 4, gravity: 120 });
    } else if (item.kind === 'speed') {
      state.speedy = 8;
      sound.power();
      floaters.add('스피드업!', cx, cy - 30, { color: '#D97B9C', size: 22 });
      particles.burst(item.x, item.y, { count: 14, colors: ['#FFD98E', '#F6B7A2', '#FFF7EA'], speed: 240, size: 4, gravity: 120, kind: 'star' });
    } else if (item.kind === 'heart') {
      if (state.hearts < 3) {
        state.hearts += 1;
        floaters.add('하트 회복!', cx, cy - 30, { color: '#DD6E82', size: 22 });
        syncHud();
      } else {
        state.score += 80;
        floaters.add('+80', item.x, item.y, { color: C.berryDeep, size: 22 });
      }
      sound.perfect();
      particles.burst(item.x, item.y, { count: 12, colors: [C.berry, C.white, '#F6B7C2'], speed: 160, size: 5, gravity: 100, kind: 'heart' });
    } else if (item.kind === 'star') {
      // 보스가 떨어뜨리는 황금별 — 맞히면 보스 체력이 줄어요
      state.score += 90;
      sound.bossHurt();
      particles.burst(item.x, item.y, { count: 20, colors: [C.gold, C.white, C.berry], speed: 260, size: 5, gravity: 200, kind: 'star' });
      floaters.add('명중!', item.x + rand(-16, 16), item.y - 38, { color: '#D9962F', size: 24 });
      if (state.boss) {
        state.boss.hp -= 1;
        state.boss.flash = 0.35;
        state.boss.hurtT = 0.4;
        if (state.boss.hp <= 0) defeatBoss();
      }
      addCombo();
    }
    syncHud();
  };

  const defeatBoss = () => {
    if (!state.boss) return;
    const boss = state.boss;
    state.boss = null;
    state.bossDefeated = true;
    state.score += 600;
    state.shake = 1.2;
    state.flash = 0.8;
    state.flashTone = '255, 236, 180';
    particles.confetti(boss.x, boss.y, 60);
    particles.burst(boss.x, boss.y, { count: 26, colors: ['#F89A4B', C.gold, C.white], speed: 420, size: 6, gravity: 320 });
    floaters.add('보스 격파! +600', W / 2, 210, { color: '#C08A3E', size: 36, life: 2 });
    setBanner('꼬마 악마 귤 대왕 격파!', '+600 보너스', '#C08A3E', 2.2);
    sound.fever();
    announce('보스를 물리쳤어요! 600점 보너스.');
    for (let i = 0; i < 10; i += 1) {
      const item = spawnItem('tangerine', { x: rand(140, W - 140), y: rand(-60, 40) });
      item.vy = rand(90, 150);
    }
    syncHud();
  };

  const hurtByItem = (item, reason) => {
    item.caught = true;
    damage(reason);
    state.flash = 0.55;
    particles.burst(item.x, item.y, { count: 18, colors: ['#5C5148', '#8C7A66', '#F6B7A2'], speed: 300, size: 5, gravity: 400 });
    sound.splat();
  };

  /* ── 업데이트 ─────────────────────────────────────────── */

  const update = (dt) => {
    state.time += dt;
    state.elapsed += dt;
    state.remaining = Math.max(0, DURATION - state.elapsed);
    const p = state.player;

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.9);
    if (state.banner) {
      state.banner.t -= dt;
      if (state.banner.t <= 0) state.banner = null;
    }
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hurt > 0) p.hurt = Math.max(0, p.hurt - dt);
    if (p.catchPop > 0) p.catchPop = Math.max(0, p.catchPop - dt * 4);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.dash > 0) p.dash = Math.max(0, p.dash - dt);
    if (state.magnet > 0) state.magnet = Math.max(0, state.magnet - dt);
    if (state.speedy > 0) state.speedy = Math.max(0, state.speedy - dt);

    state.nextBlink -= dt;
    if (state.nextBlink <= 0) {
      state.blink = 1;
      state.nextBlink = rand(2, 4.2);
    }
    if (state.blink > 0) state.blink = Math.max(0, state.blink - dt * 4);

    if (state.feverTime > 0) {
      state.feverTime = Math.max(0, state.feverTime - dt);
      if (state.feverTime === 0) {
        sound.setRate(1);
        announce('피버 타임이 끝났어요.');
      }
      syncHud();
    }

    // 구름
    for (const cloud of state.clouds) {
      cloud.x += cloud.v * dt;
      if (cloud.x > W + 140) cloud.x = -140;
    }

    // 이동
    let dir = 0;
    if (state.keys.left || state.padDir < 0) dir -= 1;
    if (state.keys.right || state.padDir > 0) dir += 1;
    if (state.pointerTarget !== null) {
      const diff = state.pointerTarget - p.x;
      if (Math.abs(diff) > 8) dir = Math.sign(diff);
    }
    const maxSpeed = p.dash > 0 ? 680 : 380;
    const accel = p.onGround ? 2400 : 1500;
    if (p.dash > 0) {
      p.vx = p.facing * 680;
    } else if (dir !== 0) {
      p.vx += dir * accel * dt;
      p.vx = clamp(p.vx, -maxSpeed, maxSpeed);
      p.facing = Math.sign(dir);
    } else {
      p.vx *= Math.pow(0.0009, dt);
      if (Math.abs(p.vx) < 6) p.vx = 0;
    }
    p.x = clamp(p.x + p.vx * dt, 64, W - 64);
    if (p.x <= 64 || p.x >= W - 64) p.vx = 0;

    // 점프
    if (!p.onGround || p.y > 0) {
      p.vy -= 1900 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        if (!p.onGround) {
          p.onGround = true;
          p.catchPop = 0.6;
          particles.burst(p.x, GROUND, { count: 6, colors: ['#D9E5C8', '#BFD3B0', C.white], speed: 90, size: 3.4, gravity: 200, spread: Math.PI });
        }
      }
    }

    // 돌풍 준비
    if (state.gust > 0) {
      state.gust = Math.max(0, state.gust - dt);
      if (chance(dt * 30)) {
        particles.add({
          x: state.gustDir > 0 ? -10 : W + 10,
          y: rand(120, GROUND - 40),
          vx: state.gustDir * rand(320, 520),
          vy: rand(-30, 30),
          size: rand(2, 5),
          color: pick(['#F6C89A', '#FFF1DA', '#C9B39B']),
          kind: 'dot',
          life: rand(0.7, 1.3),
          gravity: 0,
        });
      }
    } else if (state.gustWarn > 0) {
      state.gustWarn = Math.max(0, state.gustWarn - dt);
      if (state.gustWarn === 0) {
        state.gust = 2.6;
        state.gustDir = chance(0.5) ? 1 : -1;
        sound.noise(0.4, { gain: 0.08, frequency: 900 });
        setBanner('돌풍!', '귤이 옆으로 밀려요', '#8C7BB0', 1.2);
      }
    } else if (state.elapsed > 10 && chance(dt * 0.06)) {
      state.gustWarn = 1.1;
      announce('돌풍이 옵니다!');
    }

    // 러시
    if (!state.bossSpawned && (state.elapsed > 17.5 && state.elapsed < 23.5 || state.elapsed > 35.5 && state.elapsed < 41.5)) {
      if (state.rush <= 0) {
        state.rush = 0.1;
        sound.power();
        setBanner('귤 러시!', '지금 많이 떨어져요', '#E0932F', 1.6);
        announce('귤 러시! 귤이 쏟아져요.');
      }
    }
    if (state.rush > 0) {
      state.rush += dt;
      if (state.rush > 6) state.rush = 0;
    }

    // 스폰
    const intervalBase = state.speedy > 0 ? 0.5 : 0.72;
    const interval = state.rush > 0 ? 0.16 : bossActive() ? 0.95 : Math.max(0.42, intervalBase - state.elapsed * 0.004);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = interval;
      if (!(bossActive() && chance(0.35))) spawnItem();
    }

    // 굴러오는 폭탄
    if (state.elapsed > 12 && !state.bossSpawned) {
      state.rollerTimer -= dt;
      if (state.rollerTimer <= 0) {
        state.rollerTimer = rand(7.5, 11) - Math.min(3, state.elapsed * 0.04);
        spawnRoller();
        announce('굴러오는 폭탄! 뛰어넘으세요.');
      }
    }

    // 보스 등장 예고
    if (!state.bossSpawned && !state.bossWarned && state.elapsed >= 43.2) {
      state.bossWarned = true;
      setBanner('꼬마 악마 귤 대왕이 온다!', '황금별을 받아 물리쳐요', '#8E3B5A', 2.2);
      announce('곧 꼬마 악마 귤 대왕이 내려와요. 황금별을 받아 물리치세요.');
      sound.hurt();
    }

    // 보스 등장
    if (!state.bossSpawned && state.elapsed >= 45) {
      state.bossSpawned = true;
      state.boss = {
        x: W / 2,
        y: -170,
        hp: 7,
        maxHp: 7,
        t: 0,
        attack: 1.6,
        flash: 0,
        hurtT: 0,
        expr: 'angry',
      };
      state.shake = 0.8;
      announce('꼬마 악마 귤 대왕 등장! 황금별을 받아 대왕을 물리치세요.');
    }

    if (state.boss) {
      const boss = state.boss;
      boss.t += dt;
      boss.y = Math.min(282, boss.y + 210 * dt);
      boss.x = W / 2 + Math.sin(boss.t * 0.7) * 250;
      boss.flash = Math.max(0, boss.flash - dt);
      boss.hurtT = Math.max(0, boss.hurtT - dt);
      boss.attack -= dt;
      if (boss.attack <= 0) {
        boss.attack = rand(0.8, 1.25);
        const pattern = Math.random();
        if (pattern < 0.4) {
          for (let i = 0; i < 3; i += 1) {
            spawnItem('bomb', { x: boss.x + (i - 1) * 86, y: boss.y + 62, vy: rand(150, 190) });
          }
        } else if (pattern < 0.68) {
          for (let i = 0; i < 4; i += 1) {
            spawnItem('rotten', { x: boss.x + rand(-120, 120), y: boss.y + 54, vy: rand(130, 180) });
          }
        } else {
          for (let i = 0; i < 2; i += 1) {
            spawnItem('star', { x: boss.x + rand(-80, 80), y: boss.y + 70, vy: rand(90, 130) });
          }
        }
      }
    }

    // 아이템
    for (let i = state.items.length - 1; i >= 0; i -= 1) {
      const item = state.items[i];
      item.age += dt;
      item.rot += item.spin * dt;

      if (item.kind === 'roller') {
        item.x += item.vx * dt;
        if (item.x < -70 || item.x > W + 70) {
          state.items.splice(i, 1);
          continue;
        }
        if (
          p.onGround && p.y < 18
          && Math.abs(item.x - p.x) < 34 + item.r * 0.6
          && Math.abs(item.y - (GROUND - 20)) < 40
          && p.invuln <= 0
        ) {
          state.items.splice(i, 1);
          damage('폭탄에 부딪혔어요!');
          particles.burst(item.x, item.y, { count: 18, colors: ['#5C5148', '#8C7A66', '#F6B7A2'], speed: 300, size: 5, gravity: 400 });
        }
        continue;
      }

      const speedFactor = state.speedy > 0 ? 1.35 : 1;
      item.vy += 260 * dt * speedFactor;
      if (state.gust > 0) item.vx += state.gustDir * 520 * dt;
      if (state.magnet > 0 && ['tangerine', 'golden', 'heart', 'magnet', 'speed', 'star'].includes(item.kind)) {
        const targetX = p.x;
        const targetY = GROUND - p.y - 80;
        const dx = targetX - item.x;
        const dy = targetY - item.y;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < 260) {
          item.vx += (dx / distance) * 760 * dt;
          item.vy += (dy / distance) * 300 * dt;
        }
      }
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      if (item.x < 20 || item.x > W - 20) {
        item.x = clamp(item.x, 20, W - 20);
        item.vx *= -0.4;
      }

      const basketY = GROUND - p.y - 84;
      const basketHalf = 62;
      const catchable = ['tangerine', 'golden', 'magnet', 'speed', 'heart', 'star', 'bomb', 'rotten'];
      if (
        catchable.includes(item.kind)
        && item.y + item.r > basketY - 4
        && item.y - item.r < basketY + 34
        && Math.abs(item.x - p.x) < basketHalf + item.r * 0.45
        && !item.caught
      ) {
        if (item.kind === 'bomb') {
          hurtByItem(item, '폭탄을 받아 버렸어요!');
        } else if (item.kind === 'rotten') {
          item.caught = true;
          state.score = Math.max(0, state.score - 30);
          breakCombo();
          sound.splat();
          floaters.add('-30', item.x, item.y, { color: '#7A8A4E', size: 22 });
          particles.burst(item.x, item.y, { count: 12, colors: ['#9DA85E', '#C2CB8E', '#7A8A4E'], speed: 180, size: 5, gravity: 300 });
          state.flash = 0.25;
          state.flashTone = '190, 200, 130';
          syncHud();
        } else {
          catchItem(item);
        }
        if (item.caught) {
          state.items.splice(i, 1);
          continue;
        }
      }

      if (item.y - item.r > H + 20) {
        state.items.splice(i, 1);
        continue;
      }

      if (item.y > GROUND - 6 && item.vy > 0 && catchable.includes(item.kind) && !item.caught) {
        const wasGood = ['tangerine', 'golden'].includes(item.kind);
        if (wasGood) {
          particles.burst(item.x, GROUND - 8, { count: 7, colors: ['#F89A4B', '#D9C08A', C.leaf], speed: 110, size: 3.6, gravity: 300, spread: Math.PI });
          if (!state.lastMiss || state.time - state.lastMiss > 0.9) {
            state.lastMiss = state.time;
            floaters.add('놓쳤어요', item.x, GROUND - 40, { color: 'rgba(120, 92, 74, 0.8)', size: 15, life: 0.6 });
          }
        } else {
          particles.burst(item.x, GROUND - 8, { count: 8, colors: ['#B9A98F', '#D9CBB4'], speed: 120, size: 4, gravity: 300, spread: Math.PI });
        }
        state.items.splice(i, 1);
      }
    }

    particles.update(dt);
    floaters.update(dt);

    if (state.remaining <= 0) {
      endRun();
      return;
    }
    if (Math.random() < dt * 2) syncHud();
  };

  const updateIdle = (dt) => {
    state.time += dt;
    particles.update(dt);
    floaters.update(dt);
    for (const cloud of state.clouds) {
      cloud.x += cloud.v * dt * 0.5;
      if (cloud.x > W + 140) cloud.x = -140;
    }
    state.nextBlink -= dt;
    if (state.nextBlink <= 0) {
      state.blink = 1;
      state.nextBlink = rand(2, 4.2);
    }
    if (state.blink > 0) state.blink = Math.max(0, state.blink - dt * 4);
    state.player.x = W / 2 + Math.sin(state.time * 0.5) * 120;
    state.player.facing = Math.cos(state.time * 0.5) > 0 ? 1 : -1;
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  const art = { orchardBg: null, quokka: null };
  loadArt(['orchardBg', 'quokka']).then((loaded) => Object.assign(art, loaded));

  // 귤·황금귤·썩은 귤·폭탄·자석·별·하트·바구니·꼬마 악마 귤 대왕 픽셀 스프라이트
  const items = {};
  loadItems(['item-tangerine', 'golden', 'rotten', 'bomb', 'magnet', 'speed', 'star', 'heart', 'basket', 'boss']).then(
    (loaded) => Object.assign(items, loaded)
  );

  /** 과수원 배경 — 그림 한 장 위에 캐릭터와 아이템을 얹습니다. */
  const drawBackdrop = () => {
    if (art.orchardBg) {
      drawCover(ctx, art.orchardBg, W, H, { focusY: 0.44 });
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
      sky.addColorStop(0, '#FFD7A6');
      sky.addColorStop(0.55, '#F9B7AE');
      sky.addColorStop(1, '#C9DFAF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
    }

    // 노을 빛 — 오른쪽 위를 살짝 더 밝힙니다
    ctx.save();
    const glow = ctx.createRadialGradient(742, 150, 40, 742, 150, 360);
    glow.addColorStop(0, 'rgba(255, 244, 206, 0.32)');
    glow.addColorStop(1, 'rgba(255, 244, 206, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const vignette = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.46, W / 2, H * 0.52, H * 1.02);
    vignette.addColorStop(0, 'rgba(96, 58, 34, 0)');
    vignette.addColorStop(1, 'rgba(96, 58, 34, 0.22)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  /** 플레이어 앞쪽에 지나가는 풀잎 — 화면에 깊이를 줍니다. */
  const drawForeground = () => {
    ctx.save();
    ctx.fillStyle = 'rgba(94, 132, 74, 0.5)';
    for (let i = 0; i < 26; i += 1) {
      const x = (i * 71.7) % (W + 40) - 20;
      const h = 12 + ((i * 37) % 14);
      ctx.fillRect(x, H - h, 4, h);
      ctx.fillRect(x + 5, H - h + 4, 3, h - 4);
      ctx.fillRect(x - 4, H - h + 7, 3, h - 7);
    }
    ctx.restore();
  };

  const drawBasket = (x, y, tilt) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    const pop = 1 + state.player.catchPop * 0.06;
    ctx.scale(pop * 0.86, pop * 0.86);

    // 라탄 바구니 — 픽셀 스프라이트. 그림이 없으면 예전 도트 바구니로 그립니다.
    const basketDrawn = drawItemSprite(ctx, items.basket, 0, 34, 80, { anchor: 'bottom' });

    if (!basketDrawn) {
      // 바구니 몸통 — 픽셀 도트
      ctx.fillStyle = '#8A5A32';
      ctx.beginPath();
      ctx.moveTo(-54, -12);
      ctx.lineTo(54, -12);
      ctx.lineTo(42, 24);
      ctx.quadraticCurveTo(0, 34, -42, 24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#DCAA72';
      ctx.beginPath();
      ctx.moveTo(-50, -10);
      ctx.lineTo(50, -10);
      ctx.lineTo(39, 22);
      ctx.quadraticCurveTo(0, 31, -39, 22);
      ctx.closePath();
      ctx.fill();

      // 엮은 결
      ctx.strokeStyle = 'rgba(140, 92, 52, 0.5)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 19 - 3, -8);
        ctx.lineTo(i * 15, 25);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-45 + i * 4, -1 + i * 9);
        ctx.quadraticCurveTo(0, 7 + i * 9, 45 - i * 4, -1 + i * 9);
        ctx.stroke();
      }

      // 테두리
      ctx.fillStyle = '#F2CB93';
      ctx.fillRect(-58, -18, 116, 12);
      ctx.fillStyle = '#8A5A32';
      ctx.fillRect(-58, -18, 116, 4);
      ctx.fillRect(-58, -9, 116, 3);
    }

    // 담긴 귤 — 바구니 아가리 위로 고개를 내밉니다
    const shown = Math.min(5, 1 + Math.floor(state.caught / 4));
    for (let i = 0; i < shown; i += 1) {
      const cx = -28 + i * 14;
      const cy = -24 - (i === 2 ? 4 : 0);
      if (!drawItemSprite(ctx, items['item-tangerine'], cx, cy, 22)) {
        drawTangerine(ctx, cx, cy, 8, { leaf: i === 1 });
      }
    }
    ctx.restore();
  };

  const drawPlayer = () => {
    const p = state.player;
    const feet = GROUND - p.y;
    const bob = p.onGround ? Math.sin(state.time * 9) * 1.4 : 0;
    const blink = p.invuln > 0 && Math.floor(state.time * 14) % 2 === 0;

    drawGroundShadow(ctx, p.x, GROUND + 4, 44 - p.y * 0.03, 8, 0.22);

    const squashY = p.onGround ? 1 : p.vy > 0 ? 0.94 : 1.05;
    if (art.quokka) {
      drawSprite(ctx, art.quokka, p.x, feet + bob, 172, {
        flip: p.facing < 0,
        squashY,
        alpha: blink ? 0.55 : 1,
      });
    } else {
      drawCritter(ctx, p.x, feet, {
        s: 0.98,
        kind: 'quokka',
        expr: p.hurt > 0 ? 'panic' : state.feverTime > 0 ? 'joy' : p.onGround ? (state.combo >= 10 ? 'joy' : 'happy') : 'focus',
        t: state.time,
        face: p.facing,
        bob,
        blink: state.blink,
        scarf: '#9FC9AE',
        arms: 'hold',
        squash: squashY,
      });
    }

    drawBasket(p.x + p.facing * 4, feet - 60, p.vx * 0.00035);

    if (p.dash > 0) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#FFF6E4';
      for (let i = 0; i < 3; i += 1) {
        ctx.fillRect(p.x - p.facing * (52 + i * 22), feet - 100 + i * 20, 34, 4);
      }
      ctx.restore();
    }

    if (state.feverTime > 0) {
      const t = state.time * 4;
      pixelStar(ctx, p.x - 56, feet - 150 + Math.sin(t) * 6, 12, '#FFD25E');
      pixelStar(ctx, p.x + 58, feet - 128 + Math.cos(t * 1.2) * 6, 10, '#FFF0BE');
    }
  };

  /** 종류별 픽셀 스프라이트와 충돌 반지름 대비 그리는 높이 */
  const SPRITE_BY_KIND = {
    tangerine: { key: 'item-tangerine', scale: 2.3 },
    golden: { key: 'golden', scale: 2.3 },
    rotten: { key: 'rotten', scale: 2.3 },
    bomb: { key: 'bomb', scale: 2.9 },
    roller: { key: 'bomb', scale: 2.9 },
    magnet: { key: 'magnet', scale: 2.5 },
    speed: { key: 'speed', scale: 2.6 },
    heart: { key: 'heart', scale: 2.5 },
    star: { key: 'star', scale: 2.7 },
  };

  const drawItem = (item) => {
    const sprite = SPRITE_BY_KIND[item.kind];
    const image = sprite ? items[sprite.key] : null;
    if (!image) {
      drawItemShapes(item);
      return;
    }

    // 빛무리 — 반짝이는 아이템 뒤에 깔아 한눈에 눈에 띄게
    if (item.kind === 'golden' || item.kind === 'star') {
      ctx.save();
      ctx.translate(item.x, item.y);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, item.r * 2.1);
      glow.addColorStop(0, 'rgba(255, 236, 168, 0.92)');
      glow.addColorStop(1, 'rgba(255, 210, 94, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, item.r * 2.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    drawItemSprite(ctx, image, item.x, item.y, item.r * sprite.scale, { rotate: item.rot });

    if (item.kind === 'golden') sparkle(ctx, item.x + item.r * 0.7, item.y - item.r * 0.8, 9, C.gold, state.time * 3);
    if (item.kind === 'bomb') {
      // 도화선 불꽃 — 스프라이트 위에 작은 빛을 더해 팔딱이게
      const r = item.r;
      const pulse = 2.4 + Math.sin(state.time * 18) * 1.2;
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.rot);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#FFD25E';
      ctx.beginPath();
      ctx.arc(r * 0.52, -r * 1.02, pulse, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  };

  /** 스프라이트를 못 불러왔을 때의 예전 도형 아이템 */
  const drawItemShapes = (item) => {
    ctx.save();
    ctx.translate(item.x, item.y);

    if (item.kind === 'tangerine' || item.kind === 'golden' || item.kind === 'rotten') {
      drawTangerine(ctx, 0, 0, item.r, {
        gold: item.kind === 'golden',
        rotten: item.kind === 'rotten',
        rotation: item.rot,
      });
      if (item.kind === 'golden') {
        sparkle(ctx, item.r * 0.7, -item.r * 0.8, 9, C.gold, state.time * 3);
      }
    } else if (item.kind === 'bomb' || item.kind === 'roller') {
      const r = item.r;
      const bomb = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r);
      bomb.addColorStop(0, '#6E655C');
      bomb.addColorStop(1, '#3B342E');
      ctx.fillStyle = bomb;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.26, r * 0.16, -0.6, 0, TAU);
      ctx.fill();
      // 도화선
      ctx.strokeStyle = '#B98B6A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 0.75);
      ctx.quadraticCurveTo(r * 0.9, -r * 1.2, r * 0.6, -r * 1.5);
      ctx.stroke();
      const sparkSize = 4 + Math.sin(state.time * 18) * 1.6;
      ctx.fillStyle = '#FFD25E';
      ctx.beginPath();
      ctx.arc(r * 0.6, -r * 1.5, sparkSize, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 140, 80, 0.7)';
      ctx.beginPath();
      ctx.arc(r * 0.6, -r * 1.5, sparkSize * 0.6, 0, TAU);
      ctx.fill();
      // 눈
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.05, r * 0.14, 0, TAU);
      ctx.arc(r * 0.28, -r * 0.05, r * 0.14, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#2E2823';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.46, 0.2, Math.PI - 0.2);
      ctx.stroke();
      if (item.kind === 'roller') {
        ctx.strokeStyle = 'rgba(120, 100, 80, 0.6)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.5 + i * 0.18), 0, TAU);
          ctx.stroke();
        }
      }
    } else if (item.kind === 'magnet') {
      ctx.fillStyle = '#F4F0FF';
      ctx.strokeStyle = '#6B4F45';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#C4576E';
      ctx.lineWidth = 8;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 2, 9, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = '#5C7FBF';
      ctx.beginPath();
      ctx.moveTo(-9, 2);
      ctx.lineTo(-9, 10);
      ctx.moveTo(9, 2);
      ctx.lineTo(9, 10);
      ctx.stroke();
      ctx.fillStyle = '#3E3A44';
      ctx.fillRect(-13, 10, 8, 4);
      ctx.fillRect(5, 10, 8, 4);
    } else if (item.kind === 'speed') {
      ctx.fillStyle = '#FBE3EC';
      ctx.strokeStyle = '#6B4F45';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E58AA8';
      ctx.beginPath();
      ctx.moveTo(2, -14);
      ctx.lineTo(-8, 2);
      ctx.lineTo(-1, 2);
      ctx.lineTo(-4, 14);
      ctx.lineTo(9, -4);
      ctx.lineTo(2, -4);
      ctx.closePath();
      ctx.fill();
    } else if (item.kind === 'heart') {
      ctx.fillStyle = C.berry;
      heart(ctx, 0, 0, 34);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.ellipse(-6, -5, 5, 3.4, -0.5, 0, TAU);
      ctx.fill();
    } else if (item.kind === 'star') {
      ctx.save();
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      glow.addColorStop(0, 'rgba(255, 236, 168, 0.95)');
      glow.addColorStop(1, 'rgba(255, 210, 94, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.fill();
      star(ctx, 0, 0, 20, 9, 5, state.time * 2);
      ctx.fillStyle = C.gold;
      ctx.fill();
      ctx.strokeStyle = '#E5A83A';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };

  const drawBoss = () => {
    const boss = state.boss;
    if (!boss) return;
    const x = boss.x;
    const y = boss.y;
    const r = 86;
    const sprite = items.boss;
    const spriteH = 250;
    ctx.save();
    ctx.translate(x, y + (sprite ? Math.sin(boss.t * 1.9) * 7 : 0));
    ctx.rotate(Math.sin(boss.t * 1.2) * 0.035);

    // 그림자와 빛무리 — 꼬마 악마 귤 대왕의 살구빛 몸과 자주 뿔에 맞춘 따뜻한 톤
    const glow = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.8);
    glow.addColorStop(0, 'rgba(244, 164, 116, 0.38)');
    glow.addColorStop(0.55, 'rgba(190, 96, 124, 0.24)');
    glow.addColorStop(1, 'rgba(190, 96, 124, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, TAU);
    ctx.fill();

    if (sprite) {
      // 16비트 도트 스프라이트 — 배경과 같은 화풍으로 그린 꼬마 악마 귤 대왕
      ctx.save();
      if (boss.hurtT > 0) ctx.filter = 'brightness(1.45) saturate(0.6)';
      drawItemSprite(ctx, sprite, 0, 0, spriteH, { anchor: 'center' });
      ctx.restore();
    } else {
    // 스프라이트를 못 불러왔을 때의 예전 도형 그림입니다.
    // 팔
    ctx.strokeStyle = '#93A05A';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const swing = Math.sin(boss.t * 2.2 + side) * 10;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.76, 6);
      ctx.quadraticCurveTo(side * (r * 1.12), 34 + swing, side * (r * 1.02), 72 + swing);
      ctx.stroke();
      ctx.fillStyle = '#9DA85E';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(side * (r * 1.02) + i * 7, 76 + swing, 6, 0, TAU);
        ctx.fill();
      }
    }

    // 몸통 — 썩은 귤
    const body = ctx.createRadialGradient(-r * 0.32, -r * 0.4, r * 0.18, 0, 0, r);
    body.addColorStop(0, boss.hurtT > 0 ? '#DCD39A' : '#C6CD8A');
    body.addColorStop(0.62, '#A3B066');
    body.addColorStop(1, '#7E8A46');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(84, 94, 46, 0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 껍질 결
    ctx.strokeStyle = 'rgba(110, 122, 60, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * TAU + 0.3;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * r * 0.36, Math.sin(angle) * r * 0.36, r * 0.68, angle + 0.5, angle + 1.7);
      ctx.stroke();
    }

    // 썩은 반점
    ctx.fillStyle = 'rgba(104, 116, 56, 0.85)';
    for (const [px, py, pr] of [[-38, 26, 15], [34, -36, 11], [48, 34, 9], [-27, -46, 8]]) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(70, 82, 38, 0.5)';
    ctx.beginPath();
    ctx.arc(-42, 30, 6, 0, TAU);
    ctx.fill();

    // 이파리 왕관
    for (let i = -2; i <= 2; i += 1) {
      ctx.save();
      ctx.translate(i * 22, -r + 10);
      ctx.rotate(i * 0.3 + Math.sin(boss.t * 2 + i) * 0.04);
      ctx.fillStyle = i % 2 === 0 ? '#7FA97A' : '#8FB486';
      ctx.beginPath();
      ctx.ellipse(0, -22, 12, 28, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 104, 70, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -42);
      ctx.stroke();
      ctx.restore();
    }

    // 눈
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.ellipse(side * 30, -14, 21, 19, side * 0.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(104, 116, 56, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const look = Math.sin(boss.t * 2.4) * 3;
      ctx.fillStyle = '#3E3A30';
      ctx.beginPath();
      ctx.arc(side * 28 + look, -10, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.arc(side * 25 + look, -14, 2.8, 0, TAU);
      ctx.fill();
    }
    // 눈썹
    ctx.strokeStyle = '#5C6634';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, -40);
    ctx.lineTo(-16, -28);
    ctx.moveTo(48, -40);
    ctx.lineTo(16, -28);
    ctx.stroke();

    // 입과 이
    ctx.fillStyle = '#5B3A32';
    ctx.beginPath();
    ctx.moveTo(-27, 22);
    ctx.quadraticCurveTo(0, 48, 27, 22);
    ctx.quadraticCurveTo(0, 34, -27, 22);
    ctx.fill();
    ctx.fillStyle = '#FFF7E4';
    for (const tx of [-15, 0, 15]) {
      ctx.beginPath();
      ctx.moveTo(tx - 5, 24);
      ctx.lineTo(tx + 5, 24);
      ctx.lineTo(tx, 33);
      ctx.closePath();
      ctx.fill();
    }
    }

    // 파리 두 마리
    for (let i = 0; i < 2; i += 1) {
      const angle = boss.t * 2.4 + i * Math.PI;
      const fx = Math.cos(angle) * (r * 1.25);
      const fy = Math.sin(angle * 1.3) * (r * 0.9) - 18;
      ctx.fillStyle = 'rgba(60, 54, 44, 0.75)';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx - 3, fy - 3);
      ctx.lineTo(fx - 6, fy - 7);
      ctx.moveTo(fx + 3, fy - 3);
      ctx.lineTo(fx + 6, fy - 7);
      ctx.stroke();
    }
    ctx.restore();

    // 체력 바 — 보스 위쪽에 단단한 판으로
    const barW = 300;
    const barX = W / 2 - barW / 2;
    const barY = 118;
    ctx.save();
    pixelPanel(ctx, barX - 20, barY - 30, barW + 40, 64, {
      fill: 'rgba(255, 250, 238, 0.96)',
      line: '#6B5734',
      inner: 'rgba(255, 255, 255, 0.7)',
      drop: 5,
      radius: 10,
      border: 3,
    });
    pixelText(ctx, '꼬마 악마 귤 대왕', barX - 2, barY - 10, { size: 12, color: '#8A3A56' });
    pixelText(ctx, `황금별 ${boss.hp}`, barX + barW + 2, barY - 10, {
      size: 11,
      color: '#7A6A34',
      align: 'right',
    });

    const ratio = clamp(boss.hp / boss.maxHp);
    ctx.fillStyle = '#6B5734';
    ctx.fillRect(barX - 3, barY - 1, barW + 6, 20);
    ctx.fillStyle = 'rgba(226, 205, 178, 0.9)';
    ctx.fillRect(barX, barY + 2, barW, 14);
    const blocks = 20;
    const bw = (barW - (blocks - 1) * 3) / blocks;
    for (let i = 0; i < blocks; i += 1) {
      if (i >= Math.ceil(ratio * blocks)) break;
      ctx.fillStyle = i % 2 === 0 ? '#C6D07A' : '#AEBE68';
      ctx.fillRect(barX + i * (bw + 3), barY + 2, bw, 14);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  };

  const drawEffectsBadges = () => {
    const badges = [];
    if (state.magnet > 0) badges.push({ label: '자석', t: state.magnet, fill: '#EFE8FB', line: '#7A63B8' });
    if (state.speedy > 0) badges.push({ label: '스피드', t: state.speedy, fill: '#FDE9F0', line: '#C4577E' });
    if (state.feverTime > 0) badges.push({ label: '피버', t: state.feverTime, fill: '#FFF0D6', line: '#C08A3E' });
    badges.forEach((badge, index) => {
      const x = 24 + index * 104;
      const y = 74;
      pixelPanel(ctx, x, y, 96, 32, {
        fill: badge.fill,
        line: badge.line,
        inner: 'rgba(255, 255, 255, 0.7)',
        drop: 3,
        radius: 8,
        border: 2,
      });
      pixelText(ctx, badge.label, x + 12, y + 22, { size: 11, color: badge.line });
      pixelText(ctx, `${badge.t.toFixed(1)}s`, x + 84, y + 22, { size: 10, color: 'rgba(90, 66, 50, 0.75)', align: 'right' });
    });
  };

  const drawComboMeter = () => {
    if (state.combo < 2) return;
    const p = state.player;
    const mult = multiplier();
    const x = p.x;
    const y = GROUND - p.y - 196;
    const tone = mult >= 4 ? '#C4576E' : mult >= 2 ? '#C08A3E' : '#4A3529';

    // 위로 갈수록 작아지는 콤보 배지
    ctx.save();
    ctx.textAlign = 'center';
    pixelText(ctx, String(state.combo), x, y, { size: 34, color: tone, align: 'center', outline: '#FFFDF7', outlineWidth: 7 });
    pixelText(ctx, `COMBO ×${mult}`, x, y + 24, {
      size: 14,
      color: mult >= 2 ? '#B07F42' : 'rgba(90, 66, 50, 0.8)',
      align: 'center',
      outline: '#FFFDF7',
      outlineWidth: 6,
    });
    ctx.restore();
  };

  const drawBanner = () => {
    const banner = state.banner;
    if (!banner) return;
    const t = 1 - banner.t / banner.max;
    const pop = t < 0.25 ? easeOutBack(t / 0.25) : 1;
    const alpha = t > 0.8 ? (1 - t) / 0.2 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.translate(W / 2, 252);
    ctx.scale(pop, pop);
    pixelPanel(ctx, -190, -44, 380, 78, {
      fill: 'rgba(255, 250, 236, 0.96)',
      line: '#8A6553',
      inner: 'rgba(255, 255, 255, 0.75)',
      drop: 6,
      radius: 12,
      border: 4,
    });
    pixelText(ctx, banner.text, 0, 2, { size: 28, color: banner.tone, align: 'center', outline: '#FFFDF7', outlineWidth: 6 });
    if (banner.sub) {
      pixelText(ctx, banner.sub, 0, 26, { size: 12, color: '#7A5B49', align: 'center' });
    }
    ctx.restore();
    ctx.textAlign = 'left';
  };

  const drawGust = () => {
    if (state.gust <= 0) return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.9)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i += 1) {
      const y = 120 + i * 32 + Math.sin(state.time * 6 + i) * 6;
      const offset = (state.time * 620 * state.gustDir + i * 90) % (W + 240);
      const x = state.gustDir > 0 ? offset - 120 : W + 120 - offset;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 26 * state.gustDir, y - 6, x + 58 * state.gustDir, y);
      ctx.stroke();
    }
    ctx.restore();
  };

  const draw = () => {
    view.begin();
    ctx.save();
    const shake = state.shake * 7 * (reduceMotion ? 0.25 : 1);
    if (shake > 0.3) ctx.translate(rand(-shake, shake), rand(-shake, shake));

    drawBackdrop();

    // 떨어지는 아이템 그림자
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#5D4234';
    for (const item of state.items) {
      if (item.kind === 'roller') continue;
      ctx.beginPath();
      ctx.ellipse(item.x, GROUND + 6, item.r * 0.7, 4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    drawBoss();
    for (const item of state.items) drawItem(item);
    drawPlayer();
    drawForeground();
    drawGust();
    drawEffectsBadges();
    drawComboMeter();
    particles.draw(ctx);
    floaters.draw(ctx);
    drawBanner();

    if (state.feverTime > 0) {
      ctx.save();
      const pulse = 0.5 + Math.sin(state.time * 8) * 0.2;
      const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.95);
      vignette.addColorStop(0, 'rgba(255, 214, 140, 0)');
      vignette.addColorStop(1, `rgba(255, 180, 110, ${0.18 + pulse * 0.08})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.55;
      ctx.fillStyle = `rgb(${state.flashTone})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    ctx.restore();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const jump = () => {
    const p = state.player;
    if (state.phase !== 'playing' || !p.onGround) return;
    p.vy = 620;
    p.y = 0.1;
    p.onGround = false;
    sound.jump();
    particles.burst(p.x, GROUND, { count: 7, colors: ['#E4D6BE', '#FFF7EA'], speed: 110, size: 3.6, gravity: 240, spread: Math.PI });
  };

  const dash = () => {
    const p = state.player;
    if (state.phase !== 'playing' || p.dashCd > 0) return;
    p.dash = 0.16;
    p.dashCd = 0.9;
    p.invuln = Math.max(p.invuln, 0.34);
    sound.dash();
    particles.burst(p.x - p.facing * 30, GROUND - p.y - 60, {
      count: 10,
      colors: ['#FFF7EA', '#F6D9B6', C.butter],
      speed: 200,
      size: 4,
      gravity: 60,
    });
  };

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      showPanel('pause');
      sound.stopMusic();
    } else if (state.phase === 'paused' && force !== true) {
      state.phase = 'playing';
      showPanel(null);
      sound.startMusic('tangerine');
      sound.setRate(state.feverTime > 0 ? 1.18 : 1);
    }
  };

  const toggleSound = () => {
    sound.unlock();
    sound.setMuted(!sound.muted);
    if (!sound.muted && state.phase === 'playing') sound.startMusic('tangerine');
    syncHud();
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      state.keys.left = true;
      event.preventDefault();
    }
    if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      state.keys.right = true;
      event.preventDefault();
    }
    if (event.repeat) return;
    if (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'W') {
      if (state.phase === 'title' || state.phase === 'over') {
        event.preventDefault();
        startRun();
        return;
      }
      if (state.phase === 'playing') {
        event.preventDefault();
        jump();
        state.keys.up = true;
      }
    }
    if (key === 'Shift' || key === 'x' || key === 'X') {
      if (state.phase === 'playing') dash();
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      if (state.phase === 'playing' || state.phase === 'paused') {
        event.preventDefault();
        togglePause();
      }
    }
    if (key === 'm' || key === 'M') toggleSound();
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') state.keys.left = false;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') state.keys.right = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    sound.unlock();
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    if (point.y > 120 && point.y < GROUND - 40) {
      state.pointerTarget = point.x;
    } else if (point.y <= 120) {
      jump();
    } else {
      state.pointerTarget = point.x;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (state.pointerTarget === null || state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    state.pointerTarget = point.x;
  });
  canvas.addEventListener('pointerup', () => {
    state.pointerTarget = null;
  });
  canvas.addEventListener('pointercancel', () => {
    state.pointerTarget = null;
  });
  canvas.addEventListener('pointerleave', () => {
    state.pointerTarget = null;
  });

  ui.pads.forEach((button) => {
    const action = button.dataset.pad;
    const press = (event) => {
      event.preventDefault();
      sound.unlock();
      if (state.phase !== 'playing') return;
      if (action === 'left') state.padDir = -1;
      else if (action === 'right') state.padDir = 1;
      else if (action === 'jump') jump();
      else if (action === 'dash') dash();
    };
    const release = (event) => {
      event.preventDefault();
      if (action === 'left' || action === 'right') state.padDir = 0;
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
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
if (canvas) initRush(canvas);
