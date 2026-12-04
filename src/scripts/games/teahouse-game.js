/**
 * 🍵 쿼구리의 심야 찻집 (teahouse) — v5 시안 1:1
 * ==========================================================
 * 시안(`browser/game-original-v5/2-teahouse.jpg`)을 무대 판으로 그대로 쓰고,
 * 하단 세 장의 찻잎 카드와 손님 머리 위 작은 주문 표시만 직접 그립니다.
 *
 *  · 손님 위 작은 크림 말풍선에 지금 만들어야 할 차가 한 잔씩 뜹니다
 *  · 아래 카드(유자·말차·생강)에서 그 차를 눌러 따르면 한 잔 완성
 *  · 세 잔을 다 채운 손님은 만족하고, 기다리다 지치면 돌아갑니다
 *
 * 그림: public/game-assets/original/v5/ (scripts/original-games/build-v5-plates.py)
 * 공용 도구: ../game-kit.js, ../game-art.js, v5-kit.js
 */

import { SoundBoard, createView, toLogical, clamp } from '../game-kit.js';
import {
  creamCard,
  dotText,
  ensurePixelFont,
  loadImg,
  formatClock,
  hitRect,
  TEA_CREAM,
  FONT_DOT,
} from './v5-kit.js';

const W = 1280;
const H = 720;

const STAGE = 'game-assets/original/v5/teahouse-stage.jpg';
const CUP_ART = 'game-assets/original/teahouse/teacup.png';

const PLAY_TIME = 120;

/** 상단 도트 상자 */
const HUD_ORDER = { x: 31, y: 18, w: 210, h: 66 };
const HUD_TIME = { x: 994, y: 15, w: 266, h: 66 };

/** 하단 시안의 찻잎 카드 세 장 */
const CARDS = [
  { id: 0, name: '유자', x: 343, y: 534, w: 110, h: 170, color: '#e8a02c', leaf: '#5f8a3a' },
  { id: 1, name: '말차', x: 470, y: 534, w: 123, h: 170, color: '#6f9a45', leaf: '#3f6326' },
  { id: 2, name: '생강', x: 596, y: 534, w: 122, h: 170, color: '#c08a52', leaf: '#8a5a2e' },
];

/** 손님 두 자리 — 시안의 토끼(왼쪽)·고양이(오른쪽) 뒷모습 */
const SEATS = [
  { id: 'bunny', name: '토끼', x: 796, headY: 333, bubbleY: 236 },
  { id: 'cat', name: '고양이', x: 1026, headY: 348, bubbleY: 282 },
];

const QUKKA_POT = { x: 545, y: 512 };

const ORDERS = [
  [0],
  [1],
  [2],
  [0, 1],
  [1, 0],
  [0, 2],
  [2, 1],
  [1, 2],
  [2, 0],
  [0, 1, 2],
  [2, 1, 0],
  [1, 2, 0],
];

function readBest() {
  try {
    return Number(localStorage.getItem('quoguri-teahouse-best-v1')) || 0;
  } catch {
    return 0;
  }
}
function writeBest(value) {
  try {
    localStorage.setItem('quoguri-teahouse-best-v1', String(value));
  } catch {
    /* 저장할 수 없어도 게임은 계속합니다 */
  }
}

function initTeahouse(canvas) {
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const art = {};
  ensurePixelFont();
  const sound = new SoundBoard('quoguri-teahouse-sound-v1');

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
    finalServed: [...document.querySelectorAll('[data-final-served]')],
    finalLost: [...document.querySelectorAll('[data-final-lost]')],
    finalCombo: [...document.querySelectorAll('[data-final-combo]')],
    finalRank: [...document.querySelectorAll('[data-final-rank]')],
    finalBest: [...document.querySelectorAll('[data-final-best]')],
  };

  const state = {
    phase: 'title',
    t: 0,
    time: PLAY_TIME,
    score: 0,
    served: 0,
    lost: 0,
    combo: 0,
    bestCombo: 0,
    guests: [],
    cups: [],
    steam: [],
    floaters: [],
    hearts: [],
    pressed: null,
    pressAge: 0,
    wrongCard: null,
    wrongAge: 0,
    best: readBest(),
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
    art.stage = await loadImg(STAGE);
    art.cup = await loadImg(CUP_ART);
  };

  const makeOrder = (guest) => {
    const others = state.guests.filter((item) => item !== guest).map((item) => item.order.join(''));
    const pool = ORDERS.filter((order) => {
      const key = order.join('');
      if (others.includes(key)) return false;
      if (state.served > 8 && order.length === 1) return false;
      return true;
    });
    const picked = pool.length ? pool[Math.floor(Math.random() * pool.length)] : ORDERS[0];
    return [...picked];
  };

  const newOrder = (guest, delay = 0) => {
    guest.order = makeOrder(guest);
    guest.step = 0;
    guest.maxPatience = 16 + guest.order.length * 6;
    guest.patience = guest.maxPatience;
    guest.state = 'waiting';
    guest.delay = delay;
    guest.happy = 0;
    guest.sad = 0;
    guest.pop = 0;
  };

  const resetRun = () => {
    state.t = 0;
    state.time = PLAY_TIME;
    state.score = 0;
    state.served = 0;
    state.lost = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.cups = [];
    state.steam = [];
    state.floaters = [];
    state.hearts = [];
    state.pressed = null;
    state.wrongCard = null;
    state.guests = SEATS.map((seat) => {
      const guest = { ...seat, order: [], step: 0, patience: 1, maxPatience: 1, state: 'waiting', delay: 0, happy: 0, sad: 0, pop: 0 };
      newOrder(guest, 0.3 + Math.random() * 0.6);
      return guest;
    });
  };

  const startRun = () => {
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.unlock();
    sound.tone(520, 0.1, { gain: 0.07 });
    sound.tone(660, 0.14, { gain: 0.06, delay: 0.1 });
    announce('찻집 문을 열었습니다. 손님 위 말풍선의 차를 아래 카드에서 골라 주세요.');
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

  const endRun = () => {
    state.phase = 'over';
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    const rank = state.served >= 22 ? 'S' : state.served >= 16 ? 'A' : state.served >= 10 ? 'B' : 'C';
    ui.finalScore.forEach((el) => {
      el.textContent = state.score.toLocaleString('ko-KR');
    });
    ui.finalServed.forEach((el) => {
      el.textContent = `${state.served}잔`;
    });
    ui.finalLost.forEach((el) => {
      el.textContent = `${state.lost}명`;
    });
    ui.finalCombo.forEach((el) => {
      el.textContent = String(state.bestCombo);
    });
    ui.finalRank.forEach((el) => {
      el.textContent = rank;
    });
    ui.finalBest.forEach((el) => {
      el.textContent = state.best.toLocaleString('ko-KR');
    });
    showPanel('over');
    sound.tone(260, 0.32, { gain: 0.08, type: 'triangle' });
    announce(`영업 종료. ${state.score}점, ${state.served}잔을 드렸어요.`);
  };

  /* ── 한 잔 따르기 ─────────────────────────────────────── */

  const addSteam = (x, y, count = 8) => {
    for (let i = 0; i < count; i += 1) {
      state.steam.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 6,
        vy: -26 - Math.random() * 30,
        vx: (Math.random() - 0.5) * 12,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
        size: 3 + Math.random() * 4,
      });
    }
  };

  const floatText = (text, x, y, color = '#ffe9c0', size = 24) => {
    state.floaters.push({ text, x, y, color, size, age: 0, life: 1.15 });
  };

  const serveTea = (card) => {
    const waiting = state.guests.filter((guest) => guest.state === 'waiting' && guest.delay <= 0);
    const target = waiting.find((guest) => guest.order[guest.step] === card.id);

    state.pressed = card.id;
    state.pressAge = 0.18;

    if (!target) {
      state.combo = 0;
      state.wrongCard = card.id;
      state.wrongAge = 0.5;
      sound.tone(190, 0.16, { type: 'triangle', gain: 0.06 });
      floatText('지금 주문 아님', card.x + card.w / 2, card.y - 12, '#ffc9b3', 20);
      announce(`${card.name} 차는 지금 주문에 없어요.`);
      return;
    }

    const position = { x: card.x + card.w / 2, y: card.y - 8 };
    state.steam.length = 0;
    addSteam(position.x, position.y, 7);
    state.cups.push({
      fromX: QUKKA_POT.x,
      fromY: QUKKA_POT.y,
      toX: target.x,
      toY: target.bubbleY + 34,
      age: 0,
      life: 0.55,
      order: [...target.order],
      step: target.step,
    });

    target.step += 1;
    target.pop = 1;
    state.served += 1;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const multiplier = Math.min(3, 1 + Math.max(0, state.combo - 1) * 0.3);
    const gain = Math.round(60 * multiplier);
    state.score += gain;
    sound.tone(700 + target.step * 60, 0.09, { gain: 0.07, type: 'sine' });

    if (target.step >= target.order.length) {
      // 한 손님 주문 완성
      const ratio = clamp(target.patience / target.maxPatience);
      const bonus = Math.round((120 + 90 * ratio) * multiplier);
      state.score += bonus;
      target.state = 'done';
      target.delay = 1.1;
      target.happy = 1;
      for (let i = 0; i < 7; i += 1) {
        state.hearts.push({
          x: target.x + (Math.random() - 0.5) * 60,
          y: target.bubbleY + 20 + Math.random() * 10,
          vy: -34 - Math.random() * 26,
          age: 0,
          life: 1.1 + Math.random() * 0.4,
          size: 7 + Math.random() * 5,
        });
      }
      floatText(`+${bonus}`, target.x, target.bubbleY - 30, '#ffe6a2', 28);
      sound.tone(880, 0.12, { gain: 0.08, type: 'sine' });
      sound.tone(1180, 0.16, { gain: 0.05, delay: 0.09, type: 'sine' });
      announce(`${target.name} 손님 주문 완성! ${state.score}점.`);
    } else {
      floatText(`+${gain}`, target.x, target.bubbleY - 20, '#ffe9c0', 22);
      announce(`${target.name} 손님께 ${card.name} 차를 드렸어요.`);
    }
  };

  /* ── 진행 ─────────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      endRun();
      return;
    }

    state.guests.forEach((guest) => {
      guest.pop = Math.max(0, guest.pop - dt * 3);
      if (guest.delay > 0) {
        guest.delay -= dt;
        if (guest.delay <= 0 && guest.state === 'done') {
          newOrder(guest, 0);
        }
        return;
      }
      if (guest.state !== 'waiting') return;
      guest.patience -= dt;
      if (guest.patience <= 0) {
        guest.state = 'lost';
        guest.sad = 1;
        guest.delay = 1.2;
        state.lost += 1;
        state.combo = 0;
        floatText('차가 식었어요', guest.x, guest.bubbleY - 12, '#ffc2b0', 21);
        sound.tone(220, 0.22, { type: 'triangle', gain: 0.06 });
        announce(`${guest.name} 손님이 기다리다 자리를 떴어요.`);
      }
    });

    state.cups = state.cups.filter((cup) => {
      cup.age += dt;
      return cup.age < cup.life;
    });
    state.steam = state.steam.filter((puff) => {
      puff.age += dt;
      puff.y += puff.vy * dt;
      puff.x += puff.vx * dt;
      return puff.age < puff.life;
    });
    state.hearts = state.hearts.filter((heart) => {
      heart.age += dt;
      heart.y += heart.vy * dt;
      return heart.age < heart.life;
    });
    state.floaters = state.floaters.filter((item) => {
      item.age += dt;
      item.y -= 18 * dt;
      return item.age < item.life;
    });
    state.pressAge = Math.max(0, state.pressAge - dt);
    state.wrongAge = Math.max(0, state.wrongAge - dt);
  };

  const updateIdle = (dt) => {
    state.t += dt;
    state.steam = state.steam.filter((puff) => {
      puff.age += dt;
      puff.y += puff.vy * dt;
      puff.x += puff.vx * dt;
      return puff.age < puff.life;
    });
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  const drawTeaIcon = (tea, x, y, size, alpha = 1, highlight = false) => {
    const s = size;
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (highlight) {
      ctx.fillStyle = 'rgba(255, 232, 170, 0.9)';
      ctx.beginPath();
      ctx.arc(x, y, s * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tea === 0) {
      // 유자 — 주황 열매 + 잎
      ctx.fillStyle = '#c8801f';
      ctx.beginPath();
      ctx.arc(x, y + s * 0.05, s * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2b03c';
      ctx.beginPath();
      ctx.arc(x - s * 0.03, y, s * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 236, 176, 0.85)';
      ctx.fillRect(x - s * 0.24, y - s * 0.22, s * 0.12, s * 0.1);
      ctx.fillStyle = '#5f8a3a';
      ctx.fillRect(x + s * 0.18, y - s * 0.46, s * 0.26, s * 0.12);
      ctx.fillRect(x + s * 0.34, y - s * 0.38, s * 0.1, s * 0.12);
    } else if (tea === 1) {
      // 말차 — 검은 사발에 초록 가루
      ctx.fillStyle = '#4a3a34';
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.08, s * 0.46, s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b5548';
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.02, s * 0.4, s * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7fa64f';
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.02, s * 0.3, s * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9cc267';
      ctx.fillRect(x - s * 0.14, y - s * 0.1, s * 0.16, s * 0.07);
    } else {
      // 생강 — 울퉁불퉁한 뿌리
      ctx.fillStyle = '#a97038';
      ctx.fillRect(x - s * 0.3, y - s * 0.16, s * 0.6, s * 0.34);
      ctx.fillRect(x - s * 0.12, y - s * 0.34, s * 0.26, s * 0.24);
      ctx.fillRect(x + s * 0.2, y - s * 0.24, s * 0.2, s * 0.2);
      ctx.fillStyle = '#d9a45f';
      ctx.fillRect(x - s * 0.24, y - s * 0.1, s * 0.44, s * 0.16);
      ctx.fillRect(x - s * 0.06, y - s * 0.28, s * 0.16, s * 0.12);
      ctx.fillStyle = '#f0cd92';
      ctx.fillRect(x - s * 0.2, y - s * 0.06, s * 0.2, s * 0.08);
    }
    ctx.restore();
  };

  const drawBubble = (guest) => {
    if (guest.state === 'done') {
      if (guest.happy > 0) {
        ctx.save();
        ctx.globalAlpha = guest.happy;
        dotText(ctx, '맛있어요', guest.x, guest.bubbleY + 4, {
          size: 21,
          align: 'center',
          color: '#ffe9b4',
          outline: 'rgba(46, 26, 16, 0.85)',
          outlineWidth: 5,
        });
        ctx.restore();
      }
      return;
    }
    if (guest.delay > 0 && guest.state !== 'waiting') return;

    const order = guest.order;
    const iconCount = order.length;
    const w = 36 + iconCount * 32;
    const h = 64;
    const x = guest.x - w / 2;
    const y = guest.bubbleY;

    ctx.save();
    ctx.globalAlpha = 0.96;
    creamCard(ctx, x, y, w, h, { palette: TEA_CREAM, cut: 9, border: 2, drop: 2, hearts: false, sparkle: false });
    ctx.restore();

    // 말풍선 꼬리
    ctx.save();
    ctx.fillStyle = TEA_CREAM.line;
    ctx.beginPath();
    ctx.moveTo(guest.x - 7, y + h - 2);
    ctx.lineTo(guest.x + 7, y + h - 2);
    ctx.lineTo(guest.x, y + h + 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = TEA_CREAM.fillBottom;
    ctx.beginPath();
    ctx.moveTo(guest.x - 4, y + h - 3);
    ctx.lineTo(guest.x + 4, y + h - 3);
    ctx.lineTo(guest.x, y + h + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    order.forEach((tea, index) => {
      const cx = x + 26 + index * 32;
      const cy = y + 26;
      const done = index < guest.step;
      const current = index === guest.step;
      drawTeaIcon(tea, cx, cy, 26, done ? 0.28 : 1, current);
      if (current) {
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(state.t * 6) * 0.35;
        ctx.strokeStyle = '#f5d79a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 남은 인내 — 아래 얇은 막대
    const ratio = clamp(guest.patience / guest.maxPatience);
    const barX = x + 10;
    const barW = w - 20;
    ctx.fillStyle = 'rgba(58, 34, 20, 0.55)';
    ctx.fillRect(barX, y + h - 12, barW, 5);
    ctx.fillStyle = ratio > 0.5 ? '#9ecf7a' : ratio > 0.25 ? '#f0c46a' : '#e08a6a';
    ctx.fillRect(barX, y + h - 12, Math.max(0, barW * ratio), 5);
  };

  const drawCardHighlight = (card) => {
    const pressed = state.pressed === card.id && state.pressAge > 0;
    const wrong = state.wrongCard === card.id && state.wrongAge > 0;
    if (!pressed && !wrong) return;
    ctx.save();
    ctx.globalAlpha = pressed ? 0.9 : 0.7;
    ctx.strokeStyle = wrong ? '#e08a6a' : '#fff0c0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const x = card.x - 2;
    const y = card.y - 2;
    const w = card.w + 4;
    const h = card.h + 4;
    ctx.moveTo(x + 10, y);
    ctx.lineTo(x + w - 10, y);
    ctx.lineTo(x + w, y + 10);
    ctx.lineTo(x + w, y + h - 10);
    ctx.lineTo(x + w - 10, y + h);
    ctx.lineTo(x + 10, y + h);
    ctx.lineTo(x, y + h - 10);
    ctx.lineTo(x, y + 10);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  const drawEffects = () => {
    state.cups.forEach((cup) => {
      const k = Math.min(1, cup.age / cup.life);
      const x = cup.fromX + (cup.toX - cup.fromX) * k;
      const y = cup.fromY + (cup.toY - cup.fromY) * k - Math.sin(k * Math.PI) * 60;
      ctx.save();
      ctx.globalAlpha = 1 - k * 0.2;
      if (art.cup) {
        const height = 34;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(art.cup, x - 17, y - height, 34, height);
      } else {
        ctx.fillStyle = '#e8d6ac';
        ctx.fillRect(x - 10, y - 16, 20, 14);
      }
      ctx.restore();
    });

    state.steam.forEach((puff) => {
      const k = 1 - puff.age / puff.life;
      ctx.save();
      ctx.globalAlpha = k * 0.55;
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size * (0.6 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    state.hearts.forEach((heart) => {
      const k = 1 - heart.age / heart.life;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = '#f2a0a0';
      ctx.fillRect(heart.x, heart.y, heart.size, heart.size);
      ctx.fillRect(heart.x - heart.size * 0.7, heart.y + heart.size * 0.3, heart.size * 2.4, heart.size * 0.7);
      ctx.restore();
    });

    state.floaters.forEach((item) => {
      const k = item.age / item.life;
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      dotText(ctx, item.text, item.x, item.y, {
        size: item.size,
        align: 'center',
        color: item.color,
        outline: 'rgba(44, 24, 14, 0.85)',
        outlineWidth: 5,
      });
      ctx.restore();
    });
  };

  const drawHud = () => {
    // 주문 잔 수
    creamCard(ctx, HUD_ORDER.x, HUD_ORDER.y, HUD_ORDER.w, HUD_ORDER.h, {
      palette: TEA_CREAM,
      cut: 10,
      border: 2,
      drop: 2,
      hearts: false,
      sparkle: false,
    });
    // 시안의 작은 갈색 별
    ctx.save();
    ctx.translate(HUD_ORDER.x + 30, HUD_ORDER.y + HUD_ORDER.h / 2);
    ctx.fillStyle = '#b07a58';
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(angle) * 10;
      const py = Math.sin(angle) * 10;
      ctx.beginPath();
      ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d4028';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    dotText(ctx, `주문 ${state.served}잔`, HUD_ORDER.x + 50, HUD_ORDER.y + 43, {
      size: 27,
      color: TEA_CREAM.text,
    });

    // 남은 시간
    creamCard(ctx, HUD_TIME.x, HUD_TIME.y, HUD_TIME.w, HUD_TIME.h, {
      palette: TEA_CREAM,
      cut: 10,
      border: 2,
      drop: 2,
      hearts: false,
      sparkle: false,
    });
    ctx.save();
    ctx.fillStyle = '#a98bb8';
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(HUD_TIME.x + 30 + Math.cos(angle) * 8, HUD_TIME.y + 33 + Math.sin(angle) * 8, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8a6a9a';
    ctx.beginPath();
    ctx.arc(HUD_TIME.x + 30, HUD_TIME.y + 33, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const low = state.time <= 20 && state.phase === 'playing';
    dotText(ctx, `남은 시간 ${formatClock(state.time)}`, HUD_TIME.x + 52, HUD_TIME.y + 43, {
      size: 27,
      color: low ? '#b3402c' : TEA_CREAM.text,
    });
  };

  const draw = () => {
    view.begin();
    if (art.stage) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(art.stage, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#2a1b14';
      ctx.fillRect(0, 0, W, H);
    }

    CARDS.forEach(drawCardHighlight);
    state.guests.forEach(drawBubble);
    drawEffects();
    drawHud();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const cardAt = (x, y) => CARDS.find((card) => hitRect(card.x - 6, card.y - 6, card.w + 12, card.h + 12, x, y));

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    const card = cardAt(point.x, point.y);
    if (card) serveTea(card);
  });

  // 숫자 키 1·2·3 으로도 카드를 고를 수 있습니다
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
    if ((key === ' ' || key === 'Enter') && ['title', 'over'].includes(state.phase) && event.target === document.body) {
      event.preventDefault();
      startRun();
      return;
    }
    if (state.phase !== 'playing') return;
    if (key === '1' || key === '2' || key === '3') {
      event.preventDefault();
      serveTea(CARDS[Number(key) - 1]);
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
    serve: (index) => serveTea(CARDS[index] ?? CARDS[0]),
  };

  ui.startBest.forEach((el) => {
    el.textContent = state.best.toLocaleString('ko-KR');
  });
  syncSound();
  resetRun();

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
if (canvas) initTeahouse(canvas);
