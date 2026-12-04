/**
 * 📸 빈티지 디카 셔터찬스 (shutter) — v5 시안 1:1
 * ==========================================================
 * 시안(`browser/game-original-v5/1-shutter.jpg`)을 무대 판으로 그대로 쓰고,
 * 그 위에 피사체·십자선·HUD 숫자만 얹습니다.
 *
 *  · 뷰파인더 가운데 십자선에 피사체가 들어오면 초점이 차오릅니다
 *  · 초점이 가득 찬 순간 셔터(화면 아무 곳이나, Space)를 누르면 한 장
 *  · 별이 반짝이는 '황금 순간'에 찍으면 ★퍼펙트
 *  · 다섯 피사체를 모두 담으면 오늘의 앨범 완성
 *
 * 그림: public/game-assets/original/v5/ (scripts/original-games/build-v5-plates.py)
 * 공용 도구: ../game-kit.js, ../game-art.js, v5-kit.js
 */

import { SoundBoard, createView, toLogical, clamp } from '../game-kit.js';
import { pixelStar } from '../game-art.js';
import {
  creamCard,
  dotText,
  ensurePixelFont,
  loadImg,
  formatClock,
  hitRect,
  clamp01,
  FONT_DOT,
} from './v5-kit.js';

const W = 1280;
const H = 720;

const STAGE = 'game-assets/original/v5/shutter-stage.jpg';
const SEA = 'game-assets/original/v5/shutter-sea.jpg';

/** 뷰파인더 안 사진 영역 (1280×720 기준) */
const SEA_RECT = { x: 39, y: 154, w: 743, h: 482 };
/** 시안의 십자선 자리 */
const RETICLE = { x: 408, y: 383, r: 58 };
/** 우하단 시안의 둥근 셔터 단추 */
const SHUTTER = { x: 1183, y: 612, r: 74 };
/** 상단 도트 상자 */
const HUD_TIME = { x: 14, y: 11, w: 182, h: 97 };
const HUD_ALBUM = { x: 1129, y: 16, w: 142, h: 95 };

const PLAY_TIME = 75;

const ART = {
  gull: 'game-assets/original/shutter/gull.png',
  boat: 'game-assets/original/shutter/boat.png',
  balloon: 'game-assets/original/shutter/balloon.png',
  butterfly: 'game-assets/original/shutter/butterfly.png',
};

/* ── 피사체 ─────────────────────────────────────────────── */

const seaTop = SEA_RECT.y + 26;
const seaBottom = SEA_RECT.y + SEA_RECT.h - 20;
const seaLeft = SEA_RECT.x + 34;
const seaRight = SEA_RECT.x + SEA_RECT.w - 34;

const SPECIES = [
  {
    id: 'gull',
    name: '갈매기',
    h: 66,
    golden: [0, 1.5],
    init(s) {
      s.x = seaLeft + 120;
      s.y = seaTop + 52;
      s.dir = 1;
    },
    move(s, dt, t) {
      s.x += s.dir * 62 * dt;
      if (s.x > seaRight - 30) s.dir = -1;
      if (s.x < seaLeft + 30) s.dir = 1;
      s.y = seaTop + 60 + Math.sin(t * 2.1) * 16 + Math.sin(t * 0.7) * 8;
      s.flip = s.dir < 0;
      s.tilt = Math.sin(t * 2.1) * 0.05;
    },
  },
  {
    id: 'boat',
    name: '돛단배',
    h: 44,
    golden: [2.4, 1.7],
    init(s) {
      s.x = seaLeft + 60;
      s.y = SEA_RECT.y + 300;
      s.dir = 1;
    },
    move(s, dt, t) {
      s.x += s.dir * 15 * dt;
      if (s.x > seaRight - 40) s.dir = -1;
      if (s.x < seaLeft + 40) s.dir = 1;
      s.y = SEA_RECT.y + 300 + Math.sin(t * 0.9) * 5;
      s.flip = s.dir < 0;
      s.tilt = Math.sin(t * 0.9) * 0.025;
    },
  },
  {
    id: 'balloon',
    name: '빨간 풍선',
    h: 92,
    golden: [1.2, 1.6],
    init(s) {
      s.x = seaLeft + 380;
      s.y = seaBottom - 40;
      s.speed = 46;
    },
    move(s, dt, t) {
      s.y -= s.speed * dt;
      s.x += Math.sin(t * 1.3) * 22 * dt;
      if (s.y < seaTop + 40) {
        s.y = seaBottom - 10;
        s.x = seaLeft + 180 + Math.random() * 360;
      }
      s.tilt = Math.sin(t * 1.7) * 0.06;
    },
  },
  {
    id: 'butterfly',
    name: '나비',
    h: 44,
    golden: [3.1, 1.5],
    init(s) {
      s.cx = SEA_RECT.x + 300;
      s.cy = SEA_RECT.y + 250;
    },
    move(s, dt, t) {
      s.x = s.cx + Math.sin(t * 1.1) * 150 + Math.sin(t * 2.7) * 26;
      s.y = s.cy + Math.cos(t * 1.55) * 78 + Math.sin(t * 3.3) * 8;
      s.tilt = Math.sin(t * 6) * 0.18;
    },
  },
  {
    id: 'fish',
    name: '물고기',
    h: 54,
    golden: [4.2, 1.6],
    init(s) {
      s.homeX = seaLeft + 210;
      s.phase = 0.2;
    },
    move(s, dt, t) {
      // 노을 물빛 위로 한 번씩 솟아오르는 물고기 — 바다에 엎드렸다가 포물선을 그립니다
      s.phase = (s.phase + dt / 3.4) % 1;
      const arc = Math.max(0, Math.sin(s.phase * Math.PI));
      s.x = s.homeX + s.phase * 120;
      s.y = SEA_RECT.y + SEA_RECT.h - 10 - arc * 150;
      s.visible = arc > 0.02;
      s.flip = Math.cos(s.phase * Math.PI) < 0;
      s.tilt = Math.cos(s.phase * Math.PI) * 0.7 - 0.15;
      s.splash = arc < 0.12;
    },
  },
];

function readBest() {
  try {
    return Number(localStorage.getItem('quoguri-shutter-best-v1')) || 0;
  } catch {
    return 0;
  }
}
function writeBest(value) {
  try {
    localStorage.setItem('quoguri-shutter-best-v1', String(value));
  } catch {
    /* 저장할 수 없어도 게임은 계속합니다 */
  }
}

function initShutter(canvas) {
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const art = {};
  ensurePixelFont();
  const sound = new SoundBoard('quoguri-shutter-sound-v1');

  const ui = {
    overlay: document.querySelector('[data-game-overlay]'),
    panels: [...document.querySelectorAll('[data-game-panel]')],
    start: document.querySelector('[data-game-start]'),
    restart: [...document.querySelectorAll('[data-game-restart]')],
    resume: document.querySelector('[data-game-resume]'),
    pause: document.querySelector('[data-game-pause]'),
    pauseTray: document.querySelector('[data-og-pause]'),
    sound: document.querySelector('[data-game-sound]'),
    live: document.querySelector('[data-game-live]'),
    startBest: [...document.querySelectorAll('[data-start-best]')],
    finalScore: [...document.querySelectorAll('[data-final-score]')],
    finalPerfect: [...document.querySelectorAll('[data-final-perfect]')],
    finalAlbum: [...document.querySelectorAll('[data-final-album]')],
    finalTime: [...document.querySelectorAll('[data-final-time]')],
    finalBest: [...document.querySelectorAll('[data-final-best]')],
    finalRank: [...document.querySelectorAll('[data-final-rank]')],
    albumResult: [...document.querySelectorAll('[data-album-result]')],
  };

  const state = {
    phase: 'title',
    t: 0,
    time: PLAY_TIME,
    score: 0,
    perfect: 0,
    album: new Set(),
    combo: 0,
    focus: 0,
    aiming: null,
    subjects: [],
    shots: 0,
    flash: 0,
    shutterPress: 0,
    toasts: [],
    sparks: [],
    best: readBest(),
    hintTimer: 0,
    lastShot: null,
  };

  const announce = (text) => {
    if (ui.live) ui.live.textContent = text;
  };

  const showPanel = (name) => {
    if (!ui.overlay) return;
    ui.overlay.hidden = !name;
    ui.panels.forEach((panel) => {
      panel.hidden = panel.dataset.gamePanel !== name;
    });
  };

  const syncSound = () => {
    if (!ui.sound) return;
    ui.sound.dataset.on = sound.muted ? 'false' : 'true';
    ui.sound.setAttribute('aria-pressed', sound.muted ? 'false' : 'true');
    ui.sound.setAttribute('aria-label', sound.muted ? '소리 켜기' : '소리 끄기');
  };

  /* ── 준비 ─────────────────────────────────────────────── */

  const loadAll = async () => {
    const [stage, sea] = await Promise.all([loadImg(STAGE), loadImg(SEA)]);
    art.stage = stage;
    art.sea = sea;
    const keys = Object.keys(ART);
    const images = await Promise.all(keys.map((key) => loadImg(ART[key])));
    keys.forEach((key, index) => {
      art[key] = images[index];
    });
  };

  const resetSubjects = () => {
    state.subjects = SPECIES.map((species) => {
      const target = { ...species, x: 0, y: 0, dir: 1, flip: false, tilt: 0, golden: false };
      species.init(target);
      return target;
    });
  };

  const resetRun = () => {
    state.t = 0;
    state.time = PLAY_TIME;
    state.score = 0;
    state.perfect = 0;
    state.album = new Set();
    state.combo = 0;
    state.focus = 0;
    state.aiming = null;
    state.shots = 0;
    state.flash = 0;
    state.toasts = [];
    state.sparks = [];
    state.lastShot = null;
    resetSubjects();
  };

  const startRun = () => {
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.unlock();
    sound.tone(660, 0.08, { gain: 0.06, type: 'sine' });
    announce('노을이 시작됐어요. 십자선에 피사체를 맞추고 초점이 차면 찰칵 하세요.');
    canvas.focus?.({ preventScroll: true });
  };

  const togglePause = (force) => {
    if (state.phase === 'playing') {
      state.phase = 'paused';
      showPanel('pause');
      announce('일시정지했습니다.');
    } else if (state.phase === 'paused' && force !== true) {
      state.phase = 'playing';
      showPanel(null);
      announce('계속합니다.');
    }
  };

  const toggleSound = () => {
    sound.setMuted(!sound.muted);
    syncSound();
    if (!sound.muted) sound.tone(760, 0.08, { gain: 0.06 });
  };

  /* ── 점수 · 결과 ───────────────────────────────────────── */

  const addToast = (text, color = '#fff6e2') => {
    state.toasts.push({ text, color, age: 0, life: 1.25 });
  };

  const addSparks = (x, y, count, color) => {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 120;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        color,
        size: 2 + Math.round(Math.random() * 3),
      });
    }
  };

  const endRun = (cleared) => {
    state.phase = cleared ? 'clear' : 'over';
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    const rank = cleared ? 'S' : state.album.size >= 4 ? 'A' : state.album.size >= 2 ? 'B' : 'C';
    ui.finalScore.forEach((el) => {
      el.textContent = state.score.toLocaleString('ko-KR');
    });
    ui.finalPerfect.forEach((el) => {
      el.textContent = `${state.perfect}장`;
    });
    ui.finalAlbum.forEach((el) => {
      el.textContent = `${state.album.size}/5`;
    });
    ui.finalTime.forEach((el) => {
      el.textContent = `${Math.ceil(state.time)}초`;
    });
    ui.finalBest.forEach((el) => {
      el.textContent = state.best.toLocaleString('ko-KR');
    });
    ui.finalRank.forEach((el) => {
      el.textContent = rank;
    });
    ui.albumResult.forEach((wrap) => {
      wrap.innerHTML = '';
      SPECIES.forEach((species) => {
        const span = document.createElement('span');
        span.textContent = species.name.slice(0, 1);
        span.className = state.album.has(species.id) ? 'is-filled' : '';
        if (state.album.has(species.id)) span.classList.add('is-perfect');
        wrap.appendChild(span);
      });
    });
    showPanel(cleared ? 'clear' : 'over');
    sound.tone(cleared ? 880 : 220, 0.3, { gain: 0.09, type: cleared ? 'sine' : 'triangle' });
    announce(
      cleared
        ? `앨범 완성! ${state.score}점, 퍼펙트 ${state.perfect}장입니다.`
        : `해가 졌습니다. ${state.score}점, 피사체 ${state.album.size}종을 담았어요.`,
    );
  };

  /* ── 셔터 ─────────────────────────────────────────────── */

  const shoot = () => {
    if (state.phase === 'title' || state.phase === 'over' || state.phase === 'clear') {
      startRun();
      return;
    }
    if (state.phase !== 'playing') return;

    state.shots += 1;
    state.flash = 1;
    state.shutterPress = 1;
    sound.noise(0.09, { gain: 0.12, frequency: 1600 });
    sound.tone(1200, 0.05, { gain: 0.05, type: 'square' });

    const target = state.aiming;
    if (!target) {
      state.combo = 0;
      addToast('빈 화면이에요', '#ffd9c6');
      announce('피사체가 십자선에 없어 빈 화면이 찍혔어요.');
      return;
    }

    if (state.focus < 0.999) {
      state.combo = 0;
      addToast('초점이 아직…', '#ffd9c6');
      announce(`${target.name}에 초점이 덜 맞았어요.`);
      return;
    }

    // 초점이 맞았습니다
    const isNew = !state.album.has(target.id);
    state.album.add(target.id);
    state.combo += 1;

    let gain = 150;
    let label = '찰칵!';
    if (target.golden) {
      state.perfect += 1;
      gain = 300;
      label = '★퍼펙트';
      addSparks(target.x, target.y - target.h * 0.6, 16, '#ffe08a');
      sound.tone(880, 0.12, { gain: 0.09, type: 'sine' });
      sound.tone(1320, 0.16, { gain: 0.06, delay: 0.08, type: 'sine' });
    }
    const bonus = Math.min(3, 1 + Math.max(0, state.combo - 1) * 0.25);
    gain = Math.round(gain * bonus);
    state.score += gain;

    addToast(`${label} +${gain}`, target.golden ? '#ffe9a8' : '#fff6e2');
    addSparks(target.x, target.y - target.h * 0.4, 10, '#fff3cf');
    announce(`${target.name} 사진을 담았어요. ${isNew ? '도감에 새로 추가! ' : ''}${state.score}점.`);

    if (isNew) {
      state.hintTimer = 1.4;
    }

    if (state.album.size >= SPECIES.length) {
      state.score += Math.round(state.time * 10);
      endRun(true);
    }
  };

  /* ── 진행 ─────────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      endRun(false);
      return;
    }

    let nearest = null;
    let nearestDist = Infinity;

    state.subjects.forEach((subject) => {
      subject.move(subject, dt, state.t);
      const phase = (state.t + subject.golden[0]) % 5.4;
      subject.golden = phase < subject.golden[1];
      const dx = subject.x - RETICLE.x;
      const dy = subject.y - subject.h * 0.45 - RETICLE.y;
      const dist = Math.hypot(dx, dy);
      subject.inFrame = dist < RETICLE.r;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = subject;
      }
    });

    state.aiming = nearest && nearest.inFrame ? nearest : null;

    if (state.aiming) {
      state.focus = clamp01(state.focus + dt / 0.85);
      if (state.focus >= 1 && !state.focusDone) {
        state.focusDone = true;
        sound.tone(1400, 0.07, { gain: 0.05, type: 'sine' });
      }
    } else {
      state.focus = clamp01(state.focus - dt / 0.55);
      state.focusDone = false;
    }

    state.toasts = state.toasts.filter((toast) => {
      toast.age += dt;
      return toast.age < toast.life;
    });
    state.sparks = state.sparks.filter((spark) => {
      spark.age += dt;
      spark.vy += 260 * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      return spark.age < spark.life;
    });

    state.flash = Math.max(0, state.flash - dt * 6);
    state.shutterPress = Math.max(0, state.shutterPress - dt * 3);
    state.hintTimer = Math.max(0, state.hintTimer - dt);
  };

  const updateIdle = (dt) => {
    state.t += dt;
    state.subjects.forEach((subject) => subject.move(subject, dt, state.t));
    state.flash = Math.max(0, state.flash - dt * 6);
    state.shutterPress = Math.max(0, state.shutterPress - dt * 3);
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  /** 노을 물빛 위로 솟는 물고기 — 물감이 묻은 픽셀 도트로 그립니다 */
  const drawFish = (subject) => {
    const s = subject.h;
    ctx.save();
    ctx.translate(Math.round(subject.x), Math.round(subject.y));
    if (subject.tilt) ctx.rotate(subject.tilt);
    if (subject.flip) ctx.scale(-1, 1);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(58, 38, 26, 0.75)';

    // 꼬리
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, 0);
    ctx.lineTo(-s * 0.92, -s * 0.32);
    ctx.lineTo(-s * 0.74, 0);
    ctx.lineTo(-s * 0.92, s * 0.32);
    ctx.closePath();
    ctx.fillStyle = '#e08a58';
    ctx.fill();
    ctx.stroke();

    // 등지느러미
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, -s * 0.18);
    ctx.lineTo(s * 0.02, -s * 0.48);
    ctx.lineTo(s * 0.22, -s * 0.16);
    ctx.closePath();
    ctx.fillStyle = '#e08a58';
    ctx.fill();
    ctx.stroke();

    // 몸통
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.56, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#9fb6bd';
    ctx.fill();
    ctx.stroke();

    // 배 쪽 밝은 살
    ctx.beginPath();
    ctx.ellipse(s * 0.08, s * 0.06, s * 0.4, s * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e9e2d0';
    ctx.fill();

    // 노을 빛 테두리
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.06, s * 0.5, s * 0.14, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 198, 132, 0.9)';
    ctx.stroke();

    // 눈
    ctx.fillStyle = '#2b2320';
    ctx.beginPath();
    ctx.arc(s * 0.34, -s * 0.05, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (subject.splash) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#fff3d4';
      const splashY = SEA_RECT.y + SEA_RECT.h - 10;
      ctx.fillRect(subject.x - 14, splashY - 4, 4, 4);
      ctx.fillRect(subject.x + 8, splashY - 6, 4, 4);
      ctx.fillRect(subject.x - 2, splashY - 10, 3, 3);
      ctx.restore();
    }
  };

  const drawSubject = (subject) => {
    if (subject.id === 'fish') {
      if (subject.visible !== false) drawFish(subject);
      return;
    }
    const image = art[subject.id];
    if (!image) return;
    const height = subject.h;
    const width = (image.width / image.height) * height;

    ctx.save();
    ctx.translate(subject.x, subject.y);
    if (subject.tilt) ctx.rotate(subject.tilt);
    if (subject.flip) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();

    if (subject.golden && state.phase === 'playing') {
      const twinkle = 0.7 + Math.sin(state.t * 9) * 0.3;
      const size = 10 + Math.sin(state.t * 7) * 2;
      pixelStar(ctx, subject.x + width * 0.22, subject.y - height - 8, size, '#ffe9a0');
      ctx.save();
      ctx.globalAlpha = twinkle * 0.5;
      pixelStar(ctx, subject.x + width * 0.22, subject.y - height - 8, size * 1.7, '#fff6cf');
      ctx.restore();
    }
  };

  const drawReticle = () => {
    const focused = state.focus > 0.01;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fffdf4';
    const arm = 24;
    const gap = 7;
    const thick = 3;
    // 십자선
    ctx.fillRect(RETICLE.x - arm, RETICLE.y - thick / 2, arm - gap, thick);
    ctx.fillRect(RETICLE.x + gap, RETICLE.y - thick / 2, arm - gap, thick);
    ctx.fillRect(RETICLE.x - thick / 2, RETICLE.y - arm, thick, arm - gap);
    ctx.fillRect(RETICLE.x - thick / 2, RETICLE.y + gap, thick, arm - gap);

    if (focused) {
      // 초점 링 — 점선 픽셀 원
      const r = RETICLE.r;
      const dots = 28;
      const filled = Math.round(dots * state.focus);
      for (let i = 0; i < dots; i += 1) {
        const angle = (i / dots) * Math.PI * 2 - Math.PI / 2;
        const x = RETICLE.x + Math.cos(angle) * r;
        const y = RETICLE.y + Math.sin(angle) * r;
        const on = i < filled;
        ctx.globalAlpha = on ? 0.95 : 0.3;
        ctx.fillStyle = on ? (state.focus >= 1 ? '#ffe9a0' : '#fffdf4') : 'rgba(255,253,244,0.55)';
        const size = on ? 4 : 3;
        ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
      }
      if (state.focus >= 1) {
        ctx.globalAlpha = 0.55 + Math.sin(state.t * 8) * 0.2;
        ctx.fillStyle = '#ffe9a0';
        ctx.fillRect(RETICLE.x - 2, RETICLE.y - 2, 4, 4);
      }
    }
    ctx.restore();
  };

  const drawHud = () => {
    // 남은 시간
    creamCard(ctx, HUD_TIME.x, HUD_TIME.y, HUD_TIME.w, HUD_TIME.h, { cut: 13, drop: 2 });
    dotText(ctx, '남은 시간', HUD_TIME.x + HUD_TIME.w / 2, HUD_TIME.y + 40, {
      size: 21,
      align: 'center',
      color: '#5c3220',
    });
    const low = state.time <= 15 && state.phase === 'playing';
    dotText(ctx, formatClock(state.time), HUD_TIME.x + HUD_TIME.w / 2, HUD_TIME.y + 84, {
      size: 42,
      align: 'center',
      color: low ? '#b3402c' : '#4a2418',
    });

    // 도감
    creamCard(ctx, HUD_ALBUM.x, HUD_ALBUM.y, HUD_ALBUM.w, HUD_ALBUM.h, { cut: 12, drop: 2 });
    dotText(ctx, '도감', HUD_ALBUM.x + HUD_ALBUM.w / 2, HUD_ALBUM.y + 38, {
      size: 21,
      align: 'center',
      color: '#5c3220',
    });
    dotText(ctx, `${state.album.size}/5`, HUD_ALBUM.x + HUD_ALBUM.w / 2, HUD_ALBUM.y + 78, {
      size: 34,
      align: 'center',
      color: state.hintTimer > 0 ? '#b87318' : '#4a2418',
    });
  };

  const drawEffects = () => {
    // 셔터 단추 눌림 표시
    if (state.shutterPress > 0) {
      ctx.save();
      ctx.globalAlpha = state.shutterPress * 0.55;
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(SHUTTER.x, SHUTTER.y, SHUTTER.r - 2 + (1 - state.shutterPress) * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 초점이 다 찼을 때 셔터 단추를 살짝 반짝
    if (state.focus >= 1 && state.phase === 'playing') {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(state.t * 6) * 0.2;
      ctx.strokeStyle = '#ffe6a6';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(SHUTTER.x, SHUTTER.y, SHUTTER.r + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    state.sparks.forEach((spark) => {
      const k = 1 - spark.age / spark.life;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = spark.color;
      ctx.fillRect(Math.round(spark.x), Math.round(spark.y), spark.size, spark.size);
      ctx.restore();
    });

    // 토스트
    state.toasts.forEach((toast) => {
      const k = toast.age / toast.life;
      const y = RETICLE.y + 92 - k * 26;
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      dotText(ctx, toast.text, RETICLE.x, y, {
        size: 26,
        align: 'center',
        color: toast.color,
        outline: 'rgba(58, 30, 16, 0.85)',
        outlineWidth: 5,
      });
      ctx.restore();
    });

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.85;
      ctx.fillStyle = '#fffdf6';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };

  const draw = () => {
    view.begin();

    if (art.stage) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(art.stage, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#f3c79d';
      ctx.fillRect(0, 0, W, H);
    }

    // 뷰파인더 안 바다 (피사체를 그릴 바탕)
    if (art.sea) {
      ctx.drawImage(art.sea, SEA_RECT.x, SEA_RECT.y, SEA_RECT.w, SEA_RECT.h);
    }

    state.subjects.forEach(drawSubject);
    drawReticle();
    drawHud();
    drawEffects();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const point = toLogical(canvas, event, W, H);
    if (state.phase === 'playing' || state.phase === 'paused') {
      shoot();
      return;
    }
    if (hitRect(SHUTTER.x - 80, SHUTTER.y - 80, 160, 160, point.x, point.y)) startRun();
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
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
    if (key === ' ' || key === 'Enter') {
      if (state.phase === 'playing') {
        event.preventDefault();
        shoot();
      } else if (['title', 'over', 'clear'].includes(state.phase) && event.target === document.body) {
        event.preventDefault();
        startRun();
      }
    }
  });

  ui.start?.addEventListener('click', startRun);
  ui.restart.forEach((button) => button.addEventListener('click', startRun));
  ui.resume?.addEventListener('click', () => togglePause());
  ui.pause?.addEventListener('click', () => togglePause());
  ui.pauseTray?.addEventListener('click', () => togglePause());
  ui.sound?.addEventListener('click', toggleSound);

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
    shoot,
  };

  ui.startBest.forEach((el) => {
    el.textContent = state.best.toLocaleString('ko-KR');
  });
  syncSound();
  resetSubjects();

  loadAll().then(() => {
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
if (canvas) initShutter(canvas);
