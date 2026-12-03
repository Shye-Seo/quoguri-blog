/**
 * 🧳 쿼구리의 외출준비 (outing)
 * ==========================================================
 * 100초 안에 방을 뒤져 소지품 5가지를 모두 찾아 현관으로 나가는 게임입니다.
 *
 *  · 침대 밑은 어두워서 손전등이 있어야 보입니다
 *  · 화장대 서랍은 잠겨 있어 열쇠가 있어야 열립니다
 *  · 도구는 아래쪽 도구 칸에서 골라 든 뒤에 씁니다
 *  · 시간 안에 못 나가면 잠옷 바람 엔딩
 *
 * 그림: public/game-assets/new-games/outing/ (scripts/new-games-1-3/build-assets.py)
 * 공용 도구: ../game-kit.js, ../game-art.js, ./pixel13.js
 */

import { SoundBoard, Particles, Floaters, clamp, rand, randInt, chance } from '../game-kit.js';
import {
  drawSprite,
  loadImages,
  bgUrl,
  pixelPanel,
  pixelText,
  pixelRect,
  HintStack,
  pixelButton,
  dim,
  glow,
  inRect,
  PAL,
} from './pixel13.js';
import { loadHq, drawHq, PixelFx } from './hq-art.js';

const W = 960;
const H = 600;

const ITEM_ORDER = [
  { id: 'digicam', key: 'item-digicam', label: '빈티지 디카', icon: 'cam' },
  { id: 'lipstick', key: 'item-lipstick', label: '립스틱', icon: 'lip' },
  { id: 'battery', key: 'item-battery', label: '보조배터리', icon: 'bat' },
  { id: 'carkey', key: 'item-carkey', label: '차키', icon: 'car' },
  { id: 'pouch', key: 'item-pouch', label: '파우치', icon: 'pouch' },
];

/** 방 안의 눌러 볼 곳 — 좌표는 960×600 기준 */
const SPOTS = [
  {
    id: 'bed',
    label: '침대 위',
    rect: { x: 132, y: 296, w: 168, h: 86 },
    standX: 252,
    reward: 'digicam',
    found: '침대 위에서 빈티지 디카를 찾았어!',
  },
  {
    id: 'underbed',
    label: '침대 밑',
    rect: { x: 196, y: 416, w: 142, h: 52 },
    standX: 268,
    dark: true,
    needs: 'flashlight',
    reward: 'key',
    found: '손전등을 비추니 열쇠가 반짝여! 서랍을 열 수 있겠어.',
  },
  {
    id: 'vanity',
    label: '화장대 위',
    rect: { x: 638, y: 246, w: 118, h: 84 },
    standX: 700,
    reward: 'lipstick',
    found: '화장대 위에서 립스틱을 챙겼어.',
  },
  {
    id: 'drawer',
    label: '화장대 서랍',
    rect: { x: 652, y: 356, w: 100, h: 70 },
    standX: 706,
    needs: 'key',
    lockedText: '서랍이 잠겨 있어. 열쇠가 필요해.',
    reward: 'battery',
    found: '서랍을 열어 보조배터리를 찾았어!',
  },
  {
    id: 'sofa',
    label: '소파 쿠션',
    rect: { x: 802, y: 336, w: 132, h: 88 },
    standX: 790,
    reward: 'pouch',
    found: '쿠션 밑에서 파우치가 나왔어.',
  },
  {
    id: 'nightstand',
    label: '협탁 서랍',
    rect: { x: 2, y: 342, w: 70, h: 98 },
    standX: 96,
    reward: 'carkey',
    found: '협탁 서랍 속에서 차키를 찾았어!',
  },
  {
    id: 'shelf',
    label: '책장 위칸',
    rect: { x: 768, y: 186, w: 104, h: 66 },
    standX: 764,
    reward: 'flashlight',
    found: '책장 위칸에 손전등이 있어! 이제 침대 밑을 볼 수 있겠어.',
  },
  {
    id: 'plant',
    label: '화분',
    rect: { x: 888, y: 226, w: 64, h: 80 },
    standX: 880,
    empty: ['화분엔 흙만 있어. 손이 시커매졌어.', '여긴 아냐. 삽질 그만!'],
  },
  {
    id: 'rug',
    label: '러그 밑',
    rect: { x: 430, y: 488, w: 224, h: 72 },
    standX: 540,
    empty: ['러그를 들췄지만 먼지만 폴폴.', '여긴 아무것도 없어. 러그는 예쁘기만 하네.'],
  },
  {
    id: 'wallshelf',
    label: '벽 책장',
    rect: { x: 198, y: 158, w: 116, h: 104 },
    standX: 300,
    empty: ['책이랑 화분뿐이야.', '여긴 말랑이 책이랑 화분뿐.'],
  },
  {
    id: 'window',
    label: '창밖',
    rect: { x: 336, y: 96, w: 288, h: 232 },
    standX: 470,
    empty: ['창밖은 맑음. 나가기 좋은 날이야!', '날씨는 좋아. 문제는 내가 아직 못 나간다는 것.'],
  },
];

const TIME_LIMIT = 100;
const SEARCH_TIME = 0.5;

export async function mountOutingGame(root) {
  const canvas = root.querySelector('[data-game-canvas]');
  if (!canvas) return;
  const overlay = root.querySelector('[data-game-overlay]');
  const live = root.querySelector('[data-game-live]');
  const panels = {
    start: root.querySelector('[data-game-panel="start"]'),
    pause: root.querySelector('[data-game-panel="pause"]'),
    win: root.querySelector('[data-game-panel="win"]'),
    fail: root.querySelector('[data-game-panel="fail"]'),
  };

  const ctx = canvas.getContext('2d');
  const sound = new SoundBoard('quoguri-game-sound-v1');
  const particles = new Particles(260);
  const floaters = new Floaters();
  const hints = new HintStack(2);

  const art = await loadImages('outing', [
    'item-digicam',
    'item-lipstick',
    'item-battery',
    'item-carkey',
    'item-pouch',
    'item-flashlight',
    'item-key',
    'item-tangerine',
    'quokka-pajama',
  ]);

  // 16비트 도트 스프라이트 (쿼구리 잠옷 모습)
  const hq = await loadHq(['pj-note', 'pj-walk', 'pj-reach', 'pj-cheer']);
  const fx = new PixelFx(160);

  const bg = await new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = bgUrl('outing');
  });

  const state = {
    phase: 'idle',
    time: TIME_LIMIT,
    found: new Set(),
    tools: { flashlight: false, key: false },
    tool: null,
    spot: Object.fromEntries(SPOTS.map((spot) => [spot.id, { searched: false }])),
    searching: null,
    reveal: [],
    pointer: { x: -100, y: -100, inside: false },
    quokka: { x: 250, y: 584, face: 1, expr: 'happy', bob: 0, shake: 0, target: 250, moving: false },
    exprUntil: 0,
    doorGlow: 0,
    hintTimer: 0,
    shake: 0,
    best: readBest(),
    muted: sound.muted,
    t: 0,
  };

  function setExpr(expr, hold = 1.1) {
    state.quokka.expr = expr;
    state.exprUntil = state.t + hold;
  }

  function readBest() {
    try {
      return Number(localStorage.getItem('quoguri-outing-best')) || 0;
    } catch {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem('quoguri-outing-best', String(value));
    } catch {
      /* 저장 못 해도 괜찮습니다 */
    }
  }

  /* ── 화면 크기 ─────────────────────────────────────── */
  let scale = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width || 960;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(((cssW * H) / W) * dpr);
    canvas.style.height = `${(cssW * H) / W}px`;
    scale = (cssW / W) * dpr;
  }
  resize();
  window.addEventListener('resize', resize);

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * W,
      y: ((event.clientY - rect.top) / rect.height) * H,
    };
  }

  /* ── 게임 흐름 ─────────────────────────────────────── */

  function showPanel(name) {
    if (!overlay) return;
    overlay.hidden = !name;
    Object.entries(panels).forEach(([key, node]) => {
      if (node) node.hidden = key !== name;
    });
  }

  function say(text) {
    if (live) live.textContent = text;
  }

  function start() {
    state.phase = 'playing';
    state.time = TIME_LIMIT;
    state.found.clear();
    state.tools = { flashlight: false, key: false };
    state.tool = null;
    state.searching = null;
    state.reveal = [];
    state.quokka = { x: 250, y: 584, face: 1, expr: 'happy', bob: 0, shake: 0, target: 250, moving: false };
    SPOTS.forEach((spot) => {
      state.spot[spot.id] = { searched: false };
    });
    particles.reset();
    floaters.reset();
    hints.reset();
    hints.push('손전등과 열쇠부터 찾아 볼까?', 3.4);
    showPanel(null);
    sound.unlock();
    sound.pop();
    say('외출 준비를 시작했어요. 100초 안에 소지품 다섯 개를 찾아요.');
    canvas.focus?.();
  }

  function pause() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    showPanel('pause');
    say('잠시 멈췄어요.');
  }

  function resume() {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    showPanel(null);
    canvas.focus?.();
  }

  function finishWin() {
    state.phase = 'win';
    const left = Math.max(0, Math.ceil(state.time));
    const score = left * 12 + 180;
    if (score > state.best) {
      state.best = score;
      saveBest(score);
    }
    sound.fever();
    particles.confetti(480, 240, 40);
    const rank = left >= 62 ? 'S' : left >= 38 ? 'A' : left >= 18 ? 'B' : 'C';
    const leftText = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    setText('[data-final-time]', leftText);
    setText('[data-final-score]', String(score));
    setText('[data-final-rank]', rank);
    setText('[data-final-best]', String(state.best));
    const comment =
      rank === 'S'
        ? '완벽해! 거울 앞에서 한 번만 더 봐도 될 정도야.'
        : rank === 'A'
          ? '좋아! 뭐 하나 깜빡한 건 없지?'
          : rank === 'B'
            ? '겨우 나왔네. 그래도 나갔으니 성공!'
            : '숨 가빠... 다음엔 더 빨리 챙기자.';
    setText('[data-final-comment]', comment);
    showPanel('win');
    say(`외출 준비 완료! 남은 시간 ${left}초, 점수 ${score}점.`);
  }

  function finishFail() {
    state.phase = 'fail';
    const count = state.found.size;
    sound.miss();
    setText('[data-fail-count]', `${count} / 5`);
    const missing = ITEM_ORDER.filter((item) => !state.found.has(item.id)).map((item) => item.label);
    setText('[data-fail-missing]', missing.length ? missing.join(', ') : '없음');
    showPanel('fail');
    say(`시간이 다 됐어요. 소지품 ${count}개를 찾았어요. 잠옷 바람 엔딩.`);
  }

  function setText(selector, text) {
    const node = root.querySelector(selector) || document.querySelector(selector);
    if (node) node.textContent = text;
  }

  function pickTool(id) {
    if (!state.tools[id]) {
      hints.push(id === 'flashlight' ? '아직 손전등이 없어. 방을 더 뒤져 봐.' : '아직 열쇠가 없어.');
      sound.miss();
      return;
    }
    state.tool = state.tool === id ? null : id;
    sound.click();
    hints.push(state.tool === 'flashlight' ? '손전등을 들었어. 어두운 곳을 비춰 보자.' : state.tool === 'key' ? '열쇠를 들었어. 잠긴 서랍을 열어 보자.' : '도구를 내려놨어.');
  }

  function startSearch(spot) {
    const record = state.spot[spot.id];
    if (record.searched) {
      hints.push('여긴 이미 뒤졌어.');
      return;
    }
    if (spot.needs === 'flashlight' && !state.tools.flashlight) {
      hints.push('침대 밑이 너무 어두워. 손전등이 있어야 보일 것 같아.');
      sound.miss();
      floaters.add('어두워...', spot.rect.x + spot.rect.w / 2, spot.rect.y, { size: 18, color: PAL.inkSoft });
      return;
    }
    if (spot.needs === 'flashlight' && state.tools.flashlight && state.tool !== 'flashlight') {
      hints.push('손전등을 들어야 비출 수 있어. 아래쪽 도구 칸을 눌러 봐.');
      sound.miss();
      return;
    }
    if (spot.needs === 'key' && !state.tools.key) {
      hints.push(spot.lockedText || '잠겨 있어. 열쇠가 필요해.');
      sound.miss();
      floaters.add('잠김', spot.rect.x + spot.rect.w / 2, spot.rect.y, { size: 18, color: PAL.danger });
      return;
    }
    if (spot.needs === 'key' && state.tool !== 'key') {
      hints.push('열쇠를 들고 서랍을 열어야 해. 도구 칸을 눌러 봐.');
      sound.miss();
      return;
    }

    state.searching = { spot, elapsed: 0 };
    state.quokka.target = spot.standX;
    state.quokka.moving = Math.abs(state.quokka.x - spot.standX) > 6;
    setExpr('focus', 99);
    sound.click();
  }

  function resolveSearch(spot) {
    const record = state.spot[spot.id];
    record.searched = true;
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;

    if (spot.reward) {
      const item = ITEM_ORDER.find((entry) => entry.id === spot.reward);
      if (spot.reward === 'flashlight' || spot.reward === 'key') {
        state.tools[spot.reward] = true;
        state.tool = spot.reward;
        sound.power();
        hints.push(spot.found, 3.2);
        floaters.add(spot.reward === 'flashlight' ? '손전등 획득!' : '열쇠 획득!', cx, cy - 26, { size: 19, color: PAL.mintLine });
        particles.burst(cx, cy, { count: 18, colors: [PAL.butter, PAL.white, PAL.mint], speed: 200, kind: 'star', life: 0.9 });
        fx.sparkle(cx, cy, { count: 10, speed: 110 });
      } else if (item) {
        state.found.add(item.id);
        sound.perfect();
        hints.push(spot.found, 3);
        floaters.add(`+ ${item.label}`, cx, cy - 26, { size: 19, color: PAL.ink });
        particles.burst(cx, cy, { count: 20, colors: [PAL.butter, PAL.peach, PAL.white], speed: 210, kind: 'star', life: 0.9 });
        fx.sparkle(cx, cy, { count: 14, radius: 34, speed: 130 });
        state.reveal.push({ key: item.key, x: cx, y: cy, slot: ITEM_ORDER.indexOf(item), age: 0 });
        if (state.found.size === ITEM_ORDER.length) {
          hints.push('다 찾았어! 현관으로 달려가자!', 4);
          sound.fever();
        }
      }
      setExpr('joy', 1.2);
      state.shake = 3;
    } else {
      const lines = spot.empty || ['여긴 아무것도 없어.'];
      hints.push(lines[randInt(0, lines.length - 1)]);
      sound.plop();
      setExpr('sad', 1.1);
    }
  }

  function clickDoor() {
    if (state.found.size < ITEM_ORDER.length) {
      const missing = ITEM_ORDER.filter((item) => !state.found.has(item.id)).map((item) => item.label);
      hints.push(`아직 ${missing.length}개 남았어: ${missing.slice(0, 2).join(', ')}${missing.length > 2 ? ' …' : ''}`);
      return;
    }
    finishWin();
  }

  function handleClick(x, y) {
    if (state.phase !== 'playing') return;

    // 도구 칸
    if (inRect({ x: 748, y: 500, w: 196, h: 84 }, x, y)) {
      const slotW = 82;
      const index = Math.floor((x - 762) / slotW);
      if (index === 0) pickTool('flashlight');
      else if (index === 1) pickTool('key');
      return;
    }

    // 소리 단추
    if (inRect({ x: 906, y: 14, w: 40, h: 40 }, x, y)) {
      state.muted = !state.muted;
      sound.setMuted(state.muted);
      return;
    }

    // 현관 나가기
    if (state.found.size === ITEM_ORDER.length && inRect({ x: 356, y: 452, w: 248, h: 58 }, x, y)) {
      clickDoor();
      return;
    }

    if (state.searching) return;

    for (const spot of SPOTS) {
      if (inRect(spot.rect, x, y)) {
        startSearch(spot);
        return;
      }
    }
    sound.click();
  }

  /* ── 입력 ─────────────────────────────────────────── */
  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(event);
    state.pointer.x = point.x;
    state.pointer.y = point.y;
    state.pointer.inside = true;
    const hovering = SPOTS.some((spot) => inRect(spot.rect, point.x, point.y)) || isUiHit(point.x, point.y);
    canvas.style.cursor = state.phase === 'playing' && hovering ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    canvas.style.cursor = 'default';
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const point = toLogical(event);
    sound.unlock();
    handleClick(point.x, point.y);
  });

  function isUiHit(x, y) {
    return (
      inRect({ x: 748, y: 500, w: 196, h: 84 }, x, y) ||
      inRect({ x: 906, y: 14, w: 40, h: 40 }, x, y) ||
      (state.found.size === ITEM_ORDER.length && inRect({ x: 356, y: 452, w: 248, h: 58 }, x, y))
    );
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      if (state.phase === 'playing') pause();
      else if (state.phase === 'paused') resume();
    }
    if (event.key === ' ' && state.found.size === ITEM_ORDER.length && state.phase === 'playing') {
      event.preventDefault();
      clickDoor();
    }
    if (event.key === '1') pickTool('flashlight');
    if (event.key === '2') pickTool('key');
  });

  root.querySelector('[data-game-start]')?.addEventListener('click', start);
  root.querySelector('[data-game-resume]')?.addEventListener('click', resume);
  root.querySelector('[data-game-pause]')?.addEventListener('click', pause);
  root.querySelectorAll('[data-game-restart]').forEach((button) => button.addEventListener('click', start));
  root.querySelector('[data-game-sound]')?.addEventListener('click', (event) => {
    state.muted = !state.muted;
    sound.setMuted(state.muted);
    event.currentTarget.setAttribute('data-on', String(!state.muted));
  });

  /* ── 그리기 ───────────────────────────────────────── */

  function drawBackground() {
    if (bg) {
      const coverScale = Math.max(W / bg.width, H / bg.height);
      const w = bg.width * coverScale;
      const h = bg.height * coverScale;
      ctx.drawImage(bg, (W - w) / 2, (H - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#F3E2C7';
      ctx.fillRect(0, 0, W, H);
    }
    // 오후 햇살 — 아주 옅은 빛 웅덩이
    glow(ctx, 250, 540, 260, '255, 226, 160', 0.3);
    glow(ctx, 700, 470, 220, '255, 232, 178', 0.18);
  }

  function drawUnderbedShadow() {
    const spot = SPOTS.find((entry) => entry.id === 'underbed');
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;
    const sighted = state.tools.flashlight && state.tool === 'flashlight' && state.pointer.inside;
    const near = sighted && Math.hypot(state.pointer.x - cx, state.pointer.y - cy) < 210;
    const alpha = near ? 0.16 : 0.44;

    // 침대 아래는 빛이 안 들어와 어둡습니다 — 가장자리가 스러지는 그림자로만 표현
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.75, 0.62);
    const shade = ctx.createRadialGradient(0, 0, 6, 0, 0, 92);
    shade.addColorStop(0, `rgba(26, 17, 13, ${alpha})`);
    shade.addColorStop(0.62, `rgba(26, 17, 13, ${alpha * 0.72})`);
    shade.addColorStop(1, 'rgba(26, 17, 13, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (near) glow(ctx, state.pointer.x, state.pointer.y, 96, '255, 240, 200', 0.4);

    // 아직 못 본 곳 표시 — 작게 떠 있는 물음표
    if (!state.spot.underbed.searched) {
      const bob = Math.sin(state.t * 2.4) * 3;
      ctx.save();
      ctx.globalAlpha = near ? 0.25 : 0.7;
      pixelText(ctx, '?', cx, cy + 4 + bob, {
        size: 18,
        color: near ? PAL.inkSoft : 'rgba(255, 246, 222, 0.92)',
        align: 'center',
      });
      ctx.restore();
    }
  }

  function drawFlashlightBeam() {
    if (state.tool !== 'flashlight' || !state.pointer.inside || state.phase !== 'playing') return;
    const px = state.pointer.x;
    const py = state.pointer.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, px, py, 118, '255, 241, 205', 0.24);
    ctx.restore();
  }

  function drawHover() {
    if (state.phase !== 'playing' || state.searching) return;
    const { x, y } = state.pointer;
    for (const spot of SPOTS) {
      if (!inRect(spot.rect, x, y)) continue;
      const searched = state.spot[spot.id].searched;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = searched ? 'rgba(122, 97, 82, 0.5)' : 'rgba(255, 252, 240, 0.95)';
      pixelRect(ctx, spot.rect.x, spot.rect.y, spot.rect.w, spot.rect.h, 6);
      ctx.stroke();
      ctx.restore();
      // 이름표 — 찾은 자리에는 픽셀 체크(✓는 Galmuri에 없어 직접 긋습니다)
      const label = spot.label;
      ctx.save();
      ctx.font = `700 15px "Galmuri11", "Paperlogy", system-ui, sans-serif`;
      const width = ctx.measureText(label).width + 26 + (searched ? 18 : 0);
      const lx = clamp(spot.rect.x + spot.rect.w / 2 - width / 2, 8, W - width - 8);
      const ly = spot.rect.y - 30;
      pixelPanel(ctx, lx, ly, width, 28, { fill: 'rgba(255, 252, 242, 0.96)', line: PAL.cocoa, radius: 6, border: 2.5, drop: 2 });
      pixelText(ctx, label, lx + (searched ? width - 20 : width) / 2, ly + 19, { size: 15, color: PAL.ink, align: 'center' });
      if (searched) {
        ctx.strokeStyle = PAL.mintLine;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(lx + width - 16, ly + 14);
        ctx.lineTo(lx + width - 12, ly + 19);
        ctx.lineTo(lx + width - 5, ly + 8);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
  }

  function drawSearch() {
    const search = state.searching;
    if (!search) return;
    const spot = search.spot;
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;
    const progress = clamp(search.elapsed / SEARCH_TIME);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 18 + progress * 26, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (chance(0.4)) {
      particles.add({
        x: cx + rand(-24, 24),
        y: cy + rand(-16, 16),
        vx: rand(-30, 30),
        vy: rand(-70, -20),
        gravity: 40,
        size: rand(1.6, 3.2),
        color: PAL.butter,
        kind: 'dot',
        life: 0.5,
      });
    }
  }

  function drawReveals() {
    for (const entry of state.reveal) {
      const t = clamp(entry.age / 0.55);
      const target = itemSlotRect(entry.slot);
      const x = entry.x + (target.x + target.w / 2 - entry.x) * t;
      const y = entry.y + (target.y + target.h / 2 - entry.y) * t - Math.sin(t * Math.PI) * 40;
      const height = 54 * (1 - t * 0.35);
      if (t < 1) drawSprite(ctx, art[entry.key], x, y, height, { anchor: 'center' });
    }
  }

  function itemSlotRect(index) {
    return { x: 206 + index * 74, y: 26, w: 66, h: 56 };
  }

  function drawHud() {
    // 남은 시간
    pixelPanel(ctx, 16, 14, 156, 66, { fill: 'rgba(255, 249, 235, 0.95)', line: PAL.cocoa, radius: 8, border: 3, drop: 4 });
    pixelText(ctx, '남은 시간', 94, 36, { size: 14, color: PAL.inkSoft, align: 'center' });
    const left = Math.max(0, state.time);
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(Math.floor(left % 60)).padStart(2, '0');
    const urgent = left <= 20;
    const pulse = urgent ? 0.6 + Math.abs(Math.sin(state.t * 6)) * 0.4 : 1;
    ctx.save();
    ctx.globalAlpha = pulse;
    pixelText(ctx, `${mm}:${ss}`, 94, 66, { size: 27, color: urgent ? PAL.danger : PAL.ink, align: 'center' });
    ctx.restore();
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 134, 154, 0.55)';
      ctx.beginPath();
      ctx.arc(28 + i * 8, 64 + (i % 2) * 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 소지품 칸
    const foundCount = state.found.size;
    pixelPanel(ctx, 196, 14, 386, 72, { fill: 'rgba(255, 249, 235, 0.95)', line: PAL.cocoa, radius: 8, border: 3, drop: 4 });
    ITEM_ORDER.forEach((item, index) => {
      const slot = itemSlotRect(index);
      const has = state.found.has(item.id);
      ctx.save();
      pixelRect(ctx, slot.x, slot.y, slot.w, slot.h, 5);
      ctx.fillStyle = has ? 'rgba(255, 245, 214, 0.95)' : 'rgba(255, 255, 255, 0.42)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = has ? PAL.goldDeep : 'rgba(122, 97, 82, 0.35)';
      ctx.stroke();
      ctx.restore();
      if (has) {
        drawSprite(ctx, art[item.key], slot.x + slot.w / 2, slot.y + slot.h / 2, 38, { anchor: 'center' });
        ctx.save();
        ctx.strokeStyle = PAL.mintLine;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(slot.x + slot.w - 20, slot.y + slot.h - 12);
        ctx.lineTo(slot.x + slot.w - 14, slot.y + slot.h - 6);
        ctx.lineTo(slot.x + slot.w - 4, slot.y + slot.h - 20);
        ctx.stroke();
        ctx.restore();
      } else {
        drawSprite(ctx, art[item.key], slot.x + slot.w / 2, slot.y + slot.h / 2, 38, {
          anchor: 'center',
          alpha: 0.45,
        });
      }
    });

    // 소리 단추
    ctx.save();
    pixelPanel(ctx, 906, 14, 40, 40, { fill: 'rgba(255, 249, 235, 0.95)', line: PAL.cocoa, radius: 7, border: 3, drop: 3 });
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.moveTo(917, 30);
    ctx.lineTo(922, 30);
    ctx.lineTo(928, 25);
    ctx.lineTo(928, 45);
    ctx.lineTo(922, 40);
    ctx.lineTo(917, 40);
    ctx.closePath();
    ctx.fill();
    if (state.muted) {
      ctx.strokeStyle = PAL.danger;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(932, 28);
      ctx.lineTo(940, 42);
      ctx.moveTo(940, 28);
      ctx.lineTo(932, 42);
      ctx.stroke();
    } else {
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(929, 35, 5, -0.9, 0.9);
      ctx.stroke();
    }
    ctx.restore();

    // 도구 칸
    pixelPanel(ctx, 748, 500, 196, 84, { fill: 'rgba(255, 249, 235, 0.95)', line: PAL.cocoa, radius: 8, border: 3, drop: 4 });
    pixelText(ctx, '도구', 861, 520, { size: 13, color: PAL.inkSoft, align: 'center' });
    const tools = [
      { id: 'flashlight', key: 'item-flashlight', label: '손전등', keyHint: '1' },
      { id: 'key', key: 'item-key', label: '열쇠', keyHint: '2' },
    ];
    tools.forEach((tool, index) => {
      const rect = { x: 762 + index * 82, y: 528, w: 74, h: 48 };
      const owned = state.tools[tool.id];
      const selected = state.tool === tool.id;
      pixelButton(ctx, rect, null, { active: selected, disabled: !owned, fill: 'rgba(255, 253, 247, 0.9)', activeFill: PAL.butter });
      if (owned) {
        drawSprite(ctx, art[tool.key], rect.x + 24, rect.y + 24, 34, { anchor: 'center' });
        pixelText(ctx, tool.label, rect.x + 58, rect.y + 30, { size: 13, color: PAL.ink, align: 'center' });
      } else {
        pixelText(ctx, '?', rect.x + rect.w / 2, rect.y + 32, { size: 20, color: 'rgba(122, 97, 82, 0.4)', align: 'center' });
      }
      pixelText(ctx, tool.keyHint, rect.x + rect.w - 8, rect.y + 14, { size: 11, color: 'rgba(122, 97, 82, 0.55)', align: 'right' });
    });

    // 현관 나가기
    if (foundCount === ITEM_ORDER.length) {
      const pulse = 0.5 + Math.abs(Math.sin(state.t * 3)) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.25 + pulse * 0.35;
      glow(ctx, 480, 481, 150, '255, 226, 140', 0.5);
      ctx.restore();
      pixelButton(ctx, { x: 356, y: 452, w: 248, h: 58 }, '현관으로 나가기', {
        active: true,
        activeFill: PAL.butter,
        fill: PAL.paper,
        size: 18,
      });
      pixelText(ctx, 'SPACE', 480, 504, { size: 11, color: 'rgba(74, 53, 41, 0.55)', align: 'center' });
    }
  }

  function drawQuokka() {
    const q = state.quokka;
    const bob = Math.sin(state.t * 6) * (q.moving ? 2.6 : 1.1);
    const allFound = state.found.size === ITEM_ORDER.length;
    let pose = hq['pj-note'];
    if (q.expr === 'focus') pose = hq['pj-reach'];
    else if (q.moving) pose = hq['pj-walk'];
    else if (allFound) pose = hq['pj-cheer'];

    // 발밑 그림자 — 정수 픽셀 블록으로
    ctx.save();
    ctx.fillStyle = 'rgba(74, 53, 41, 0.16)';
    ctx.fillRect(Math.round(q.x - 30), Math.round(q.y - 5), 60, 7);
    ctx.fillRect(Math.round(q.x - 22), Math.round(q.y + 2), 44, 4);
    ctx.restore();

    drawHq(ctx, pose, q.x, q.y + bob, {
      height: 138,
      flip: q.face < 0,
    });
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
    }

    drawBackground();
    drawUnderbedShadow();
    drawFlashlightBeam();
    drawQuokka();
    drawSearch();
    drawHover();
    drawReveals();
    particles.draw(ctx);
    fx.draw(ctx);
    floaters.draw(ctx);
    drawHud();
    hints.draw(ctx, 480, 596, { size: 13, maxWidth: 600 });
    ctx.restore();

    if (state.phase === 'idle') {
      dim(ctx, W, H, 0.18);
    }
  }

  /* ── 시간 ─────────────────────────────────────────── */
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.t += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 18);

    if (state.phase === 'playing') {
      state.time -= dt;
      acc += dt;

      // 표정은 잠깐만 유지합니다
      if (state.exprUntil && state.t > state.exprUntil && !state.searching) {
        state.quokka.expr = 'happy';
        state.exprUntil = 0;
      }

      // 걷기
      const q = state.quokka;
      if (Math.abs(q.x - q.target) > 2) {
        const dir = Math.sign(q.target - q.x);
        q.x += dir * 320 * dt;
        q.face = dir > 0 ? 1 : -1;
        q.moving = true;
        if (Math.abs(q.x - q.target) <= 2) q.x = q.target;
        // 잠옷 자락에서 먼지가 폴폴
        if (chance(0.16)) fx.puff(q.x - dir * 18, q.y - 4, { count: 2, color: '#EFE0C8' });
      } else {
        q.moving = false;
      }

      if (state.searching) {
        state.searching.elapsed += dt;
        if (state.searching.elapsed >= SEARCH_TIME) {
          const spot = state.searching.spot;
          state.searching = null;
          resolveSearch(spot);
        }
      }

      // 손전등을 들면 침대 밑이 보입니다 — 열쇠가 아직이면 반짝임
      if (state.tools.flashlight && state.tool === 'flashlight' && !state.spot.underbed.searched) {
        if (chance(0.12)) {
          const spot = SPOTS.find((entry) => entry.id === 'underbed');
          particles.add({
            x: rand(spot.rect.x + 20, spot.rect.x + spot.rect.w - 20),
            y: rand(spot.rect.y + 10, spot.rect.y + spot.rect.h - 6),
            vx: rand(-10, 10),
            vy: rand(-30, -8),
            gravity: 0,
            size: rand(1.4, 2.6),
            color: PAL.butter,
            kind: 'dot',
            life: 0.7,
          });
        }
      }

      if (state.time <= 0) {
        state.time = 0;
        finishFail();
      }

      // 가만히 있으면 힌트
      state.hintTimer += dt;
      if (state.hintTimer > 16) {
        state.hintTimer = 0;
        if (!state.tools.flashlight) hints.push('책장 위칸이 수상해. 손전등부터 찾자.');
        else if (!state.tools.key) hints.push('손전등을 들고 침대 밑을 비춰 봐.');
        else if (!state.spot.drawer.searched) hints.push('열쇠로 화장대 서랍을 열어 봐.');
      }
    } else {
      state.hintTimer = 0;
    }

    if (state.phase !== 'paused') {
      particles.update(dt);
      fx.update(dt);
      floaters.update(dt);
      hints.update(dt);
      state.reveal.forEach((entry) => {
        entry.age += dt;
      });
      state.reveal = state.reveal.filter((entry) => entry.age < 0.55);
    }

    draw();
    requestAnimationFrame(frame);
  }

  // 첫 화면
  setText('[data-start-best]', state.best ? `${state.best}점` : '아직 기록 없음');
  showPanel('start');
  requestAnimationFrame(frame);

  // 검수·스크린숏용 상태 (다른 게임과 같은 방식)
  canvas.__quoguri = {
    getState: () => ({
      phase: state.phase,
      time: state.time,
      found: [...state.found],
      tools: { ...state.tools },
      tool: state.tool,
      spots: SPOTS.map((spot) => ({
        id: spot.id,
        label: spot.label,
        rect: spot.rect,
        searched: state.spot[spot.id].searched,
        reward: spot.reward ?? null,
      })),
      quokka: { x: state.quokka.x, y: state.quokka.y },
    }),
    clickSpot: (id) => {
      const spot = SPOTS.find((entry) => entry.id === id);
      if (spot) handleClick(spot.rect.x + spot.rect.w / 2, spot.rect.y + spot.rect.h / 2);
    },
    pickTool,
    door: () => clickDoor(),
    start,
    // 검수용: 남은 시간을 원하는 값으로 (잠옷 엔딩 화면 확인)
    setTime: (seconds) => {
      state.time = seconds;
    },
  };

  return () => {
    window.removeEventListener('resize', resize);
  };
}

/* ── 페이지에서 부르는 시작점 ───────────────────────────── */
export function boot() {
  document.querySelectorAll('[data-outing-root]').forEach((root) => {
    mountOutingGame(root);
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
