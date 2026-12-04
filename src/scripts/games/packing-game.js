/**
 * 🧳 캐리어 테트리스 (packing) — v5 시안 1:1
 * ==========================================================
 * 시안(`browser/game-original-v5/3-packing.jpg`)의 방·캐리어·쿼카를 무대 판으로 쓰고,
 * 시안에서 뚫어 둔 짐칸(6×4)에만 짐을 그립니다.
 *
 *  · 우하단 '다음 칸'에 놓인 짐을 끌어다 캐리어 칸에 놓습니다
 *  · R 또는 돌리기로 90도씩 돌리고, 놓인 짐을 누르면 다시 뺍니다
 *  · 열두 개를 다 담으면 캐리어가 닫히고 여행이 시작됩니다
 *
 * 그림: public/game-assets/original/v5/ (scripts/original-games/build-v5-plates.py)
 * 공용 도구: ../game-kit.js, ../game-art.js, v5-kit.js
 */

import { SoundBoard, createView, toLogical, clamp } from '../game-kit.js';
import { creamCard, dotText, ensurePixelFont, loadImg, formatClock, quadPoint, clamp01 } from './v5-kit.js';

const W = 1280;
const H = 720;

const STAGE = 'game-assets/original/v5/packing-stage.png';
const PLAY_TIME = 90;

const COLS = 6;
const ROWS = 4;

/** 시안의 짐칸 — 살짝 기울어진 사다리꼴 (1280×720 기준) */
const GRID_QUAD = [
  { x: 389, y: 271 },
  { x: 770, y: 277 },
  { x: 787, y: 508 },
  { x: 369, y: 530 },
];

const HUD_PACK = { x: 11, y: 13, w: 184, h: 76 };
const HUD_TIME = { x: 1089, y: 11, w: 170, h: 100 };
const NEXT_BOX = { x: 553, y: 586, w: 180, h: 122 };
const NEXT_SLOT = { x: 635, y: 632, w: 60, h: 66 };

const ITEMS = {
  bottle: 'game-assets/original/packing/item-bottle.png',
  pillow: 'game-assets/original/packing/item-pillow.png',
  knit: 'game-assets/original/packing/item-knit.png',
  scarf: 'game-assets/original/packing/item-scarf.png',
  camera: 'game-assets/original/packing/item-camera.png',
  sunglasses: 'game-assets/original/packing/item-sunglasses.png',
  hat: 'game-assets/original/packing/item-hat.png',
  book: 'game-assets/original/packing/item-book.png',
  socks: 'game-assets/original/packing/item-socks.png',
  pills: 'game-assets/original/packing/item-pills.png',
  orange: 'game-assets/original/packing/item-tangerine.png',
  toothbrush: 'game-assets/original/packing/item-toothbrush.png',
};

/** 짐 열두 개 — 모양(cells)과 정답 자리(sol). 6×4 스물네 칸을 정확히 나눕니다. */
const PIECES = [
  { id: 'bottle', name: '물병', cells: [[0, 0], [0, 1], [0, 2]], sol: [[0, 0], [0, 1], [0, 2]] },
  { id: 'pillow', name: '목베개', cells: [[0, 0], [0, 1], [1, 0]], sol: [[1, 2], [1, 3], [2, 2]] },
  { id: 'knit', name: '니트', cells: [[0, 0], [1, 0], [2, 0]], sol: [[3, 3], [4, 3], [5, 3]] },
  { id: 'scarf', name: '스카프', cells: [[0, 0], [1, 0], [1, 1]], sol: [[4, 0], [5, 0], [5, 1]] },
  { id: 'camera', name: '카메라', cells: [[0, 0], [1, 0]], sol: [[1, 0], [2, 0]] },
  { id: 'sunglasses', name: '선글라스', cells: [[0, 0], [1, 0]], sol: [[1, 1], [2, 1]] },
  { id: 'hat', name: '밀짚모자', cells: [[0, 0], [1, 0]], sol: [[3, 1], [4, 1]] },
  { id: 'book', name: '책', cells: [[0, 0], [1, 0]], sol: [[4, 2], [5, 2]] },
  { id: 'socks', name: '양말', cells: [[0, 0]], sol: [[2, 3]] },
  { id: 'pills', name: '약통', cells: [[0, 0]], sol: [[0, 3]] },
  { id: 'orange', name: '귤', cells: [[0, 0]], sol: [[3, 0]] },
  { id: 'toothbrush', name: '칫솔', cells: [[0, 0]], sol: [[3, 2]] },
];

function readBest() {
  try {
    return Number(localStorage.getItem('quoguri-packing-best-v1')) || 0;
  } catch {
    return 0;
  }
}
function writeBest(value) {
  try {
    localStorage.setItem('quoguri-packing-best-v1', String(value));
  } catch {
    /* 저장할 수 없어도 게임은 계속합니다 */
  }
}

/** 조각을 rot 만큼 돌린 칸 목록 (왼쪽 위가 0,0 으로 정규화) */
function rotatedCells(piece) {
  let cells = piece.cells.map(([x, y]) => ({ x, y }));
  for (let turn = 0; turn < piece.rot % 4; turn += 1) {
    const maxY = Math.max(...cells.map((cell) => cell.y));
    cells = cells.map((cell) => ({ x: maxY - cell.y, y: cell.x }));
  }
  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  return cells.map((cell) => ({ x: cell.x - minX, y: cell.y - minY }));
}

function pieceSize(piece) {
  const cells = rotatedCells(piece);
  return {
    w: Math.max(...cells.map((cell) => cell.x)) + 1,
    h: Math.max(...cells.map((cell) => cell.y)) + 1,
  };
}

function pointInPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function initPacking(canvas) {
  const view = createView(canvas, W, H);
  const ctx = view.ctx;
  const art = {};
  ensurePixelFont();
  const sound = new SoundBoard('quoguri-packing-sound-v1');

  const ui = {
    overlay: document.querySelector('[data-game-overlay]'),
    panels: [...document.querySelectorAll('[data-game-panel]')],
    start: document.querySelector('[data-game-start]'),
    restart: [...document.querySelectorAll('[data-game-restart]')],
    resume: document.querySelector('[data-game-resume]'),
    pause: document.querySelector('[data-game-pause]'),
    pauseTray: document.querySelector('[data-og-pause]'),
    sound: document.querySelector('[data-game-sound]'),
    rotate: document.querySelector('[data-og-rotate]'),
    hint: document.querySelector('[data-og-hint]'),
    live: document.querySelector('[data-game-live]'),
    startBest: [...document.querySelectorAll('[data-start-best]')],
    finalScore: [...document.querySelectorAll('[data-final-score]')],
    finalTime: [...document.querySelectorAll('[data-final-time]')],
    finalPacked: [...document.querySelectorAll('[data-final-packed]')],
    finalEmpty: [...document.querySelectorAll('[data-final-empty]')],
    finalHints: [...document.querySelectorAll('[data-final-hints]')],
    finalBest: [...document.querySelectorAll('[data-final-best]')],
    finalRank: [...document.querySelectorAll('[data-final-rank]')],
  };

  const state = {
    phase: 'title',
    t: 0,
    time: PLAY_TIME,
    score: 0,
    packed: 0,
    best: readBest(),
    pieces: [],
    pool: [],
    tray: null,
    drag: null,
    hints: 0,
    hintAge: 0,
    hover: null,
    floaters: [],
    sparkles: [],
    shake: 0,
    pressTimer: 0,
    lastTap: 0,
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
    const keys = Object.keys(ITEMS);
    const images = await Promise.all(keys.map((key) => loadImg(ITEMS[key])));
    keys.forEach((key, index) => {
      art[key] = images[index];
    });
  };

  const occupiedMap = () => {
    const map = new Map();
    state.pieces.forEach((piece) => {
      if (piece.state !== 'placed') return;
      rotatedCells(piece).forEach((cell) => {
        map.set(`${piece.cell.col + cell.x},${piece.cell.row + cell.y}`, piece);
      });
    });
    return map;
  };

  const canPlace = (piece, col, row) => {
    const occupied = occupiedMap();
    const cells = rotatedCells(piece);
    return cells.every((cell) => {
      const x = col + cell.x;
      const y = row + cell.y;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
      return !occupied.has(`${x},${y}`);
    });
  };

  const floatText = (text, x, y, color = '#4a2418', size = 22) => {
    state.floaters.push({ text, x, y, color, size, age: 0, life: 1.1 });
  };

  const nextTrayPiece = () => {
    const piece = state.pool.shift() ?? null;
    if (piece) {
      piece.state = 'tray';
      piece.rot = 0;
    }
    state.tray = piece;
    return piece;
  };

  const placePiece = (piece, col, row) => {
    piece.state = 'placed';
    piece.cell = { col, row };
    state.packed = state.pieces.filter((item) => item.state === 'placed').length;
    state.score = state.packed * 40;
    sound.tone(300 + state.packed * 18, 0.09, { gain: 0.07, type: 'triangle' });
    sound.noise(0.06, { gain: 0.04, frequency: 700 });
    const center = quadPoint(GRID_QUAD, (col + 0.5) / COLS, (row + 0.5) / ROWS);
    state.sparkles.push({ x: center.x, y: center.y, age: 0, life: 0.5 });

    if (state.packed >= PIECES.length) {
      finishRun(true);
      return;
    }
    nextTrayPiece();
    announce(`${piece.name}을(를) 넣었습니다. ${state.packed}개째, 열두 개 중.`);
  };

  const liftPiece = (piece) => {
    if (!piece || piece.state !== 'placed') return;
    piece.state = 'tray';
    state.packed = state.pieces.filter((item) => item.state === 'placed').length;
    state.score = state.packed * 40;
    if (state.tray && state.tray !== piece) {
      state.tray.state = 'pool';
      state.tray.rot = 0;
      state.pool.unshift(state.tray);
    }
    piece.rot = 0;
    state.tray = piece;
    sound.tone(420, 0.06, { gain: 0.05, type: 'sine' });
    announce(`${piece.name}을(를) 다시 뺐습니다.`);
  };

  const rotateTray = () => {
    const piece = state.drag?.piece ?? state.tray;
    if (!piece) return;
    piece.rot = (piece.rot + 1) % 4;
    if (state.drag) {
      const size = pieceSize(piece);
      state.drag.offsetX = (size.w * 100) / 2;
      state.drag.offsetY = (size.h * 100) / 2;
    }
    sound.tone(560, 0.05, { gain: 0.05, type: 'square' });
  };

  const resetRun = () => {
    state.time = PLAY_TIME;
    state.score = 0;
    state.packed = 0;
    state.hints = 0;
    state.hintAge = 0;
    state.pieces = PIECES.map((piece) => ({ ...piece, rot: 0, state: 'pool', cell: null }));
    state.pool = [...state.pieces];
    state.tray = null;
    state.drag = null;
    state.hover = null;
    state.floaters = [];
    state.sparkles = [];
    state.shake = 0;
    nextTrayPiece();
  };

  const startRun = () => {
    resetRun();
    state.phase = 'playing';
    showPanel(null);
    sound.unlock();
    sound.tone(520, 0.1, { gain: 0.07 });
    announce('캐리어를 열었습니다. 다음 칸의 짐을 끌어다 놓으세요.');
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

  const useHint = () => {
    if (state.phase !== 'playing' || state.hints >= 2) return;
    state.hints += 1;
    state.hintAge = 2.5;
    state.time = Math.max(0.5, state.time - 10);
    sound.tone(660, 0.12, { gain: 0.06, type: 'sine' });
    announce('정답을 2.5초 보여 줍니다. 10초를 썼어요.');
  };

  const finishRun = (cleared) => {
    state.phase = cleared ? 'clear' : 'over';
    const bonus = cleared ? 800 + Math.round(state.time) * 6 - state.hints * 80 : state.packed * 40;
    state.score = Math.max(0, bonus);
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    const rank = cleared ? (state.time >= 55 ? 'S' : state.time >= 30 ? 'A' : state.time >= 10 ? 'B' : 'C') : state.packed >= 9 ? 'B' : state.packed >= 5 ? 'C' : 'D';

    ui.finalScore.forEach((el) => {
      el.textContent = state.score.toLocaleString('ko-KR');
    });
    ui.finalTime.forEach((el) => {
      el.textContent = `${Math.round(state.time)}초`;
    });
    ui.finalPacked.forEach((el) => {
      el.textContent = `${state.packed}/12`;
    });
    const filled = state.pieces
      .filter((item) => item.state === 'placed')
      .reduce((count, item) => count + rotatedCells(item).length, 0);
    ui.finalEmpty.forEach((el) => {
      el.textContent = `${COLS * ROWS - filled}칸`;
    });
    ui.finalHints.forEach((el) => {
      el.textContent = `${state.hints}번`;
    });
    ui.finalBest.forEach((el) => {
      el.textContent = state.best.toLocaleString('ko-KR');
    });
    ui.finalRank.forEach((el) => {
      el.textContent = rank;
    });
    showPanel(cleared ? 'clear' : 'over');
    if (cleared) {
      sound.tone(784, 0.14, { gain: 0.09 });
      sound.tone(1046, 0.18, { gain: 0.08, delay: 0.12 });
      for (let i = 0; i < 30; i += 1) {
        const point = quadPoint(GRID_QUAD, Math.random(), Math.random());
        state.sparkles.push({ x: point.x, y: point.y, age: -Math.random() * 0.4, life: 0.9, gold: true });
      }
      announce('열두 개를 모두 담았습니다! 짐 싸기 완료.');
    } else {
      sound.tone(280, 0.3, { type: 'triangle', gain: 0.08 });
      announce(`시간이 다 됐어요. ${state.packed}개를 담았습니다.`);
    }
  };

  /* ── 진행 ─────────────────────────────────────────────── */

  const update = (dt) => {
    state.t += dt;
    if (state.phase === 'playing') {
      state.time -= dt;
      if (state.time <= 0) {
        state.time = 0;
        finishRun(false);
        return;
      }
    }
    if (state.hintAge > 0) state.hintAge = Math.max(0, state.hintAge - dt);
    state.shake = Math.max(0, state.shake - dt * 3);
    state.floaters = state.floaters.filter((item) => {
      item.age += dt;
      item.y -= dt * 34;
      return item.age < item.life;
    });
    state.sparkles = state.sparkles.filter((item) => {
      item.age += dt;
      return item.age < item.life;
    });
  };

  /* ── 그리기 ───────────────────────────────────────────── */

  const cellCorners = (col, row) => {
    const u0 = col / COLS;
    const u1 = (col + 1) / COLS;
    const v0 = row / ROWS;
    const v1 = (row + 1) / ROWS;
    return [quadPoint(GRID_QUAD, u0, v0), quadPoint(GRID_QUAD, u1, v0), quadPoint(GRID_QUAD, u1, v1), quadPoint(GRID_QUAD, u0, v1)];
  };

  const gridPath = () => {
    const [tl, tr, br, bl] = GRID_QUAD;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
  };

  const drawGrid = () => {
    ctx.save();
    gridPath();
    ctx.clip();

    // 짐칸 바닥 — 시안처럼 살짝 누렇게 가라앉은 천
    const grad = ctx.createLinearGradient(0, GRID_QUAD[0].y, 0, GRID_QUAD[3].y);
    grad.addColorStop(0, '#ddcfa2');
    grad.addColorStop(0.45, '#d5c697');
    grad.addColorStop(1, '#c8b988');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 안쪽 그늘 — 캐리어 테두리에 닿는 네 면을 어둡게
    const edge = 34;
    const [tl, tr, br, bl] = GRID_QUAD;
    const shade = (x0, y0, x1, y1, rgba0, rgba1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba0);
      g.addColorStop(1, rgba1);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    };
    shade(tl.x, 0, tl.x + edge, 0, 'rgba(84, 70, 36, 0.38)', 'rgba(84, 70, 36, 0)');
    shade(tr.x, 0, tr.x - edge, 0, 'rgba(84, 70, 36, 0.38)', 'rgba(84, 70, 36, 0)');
    shade(0, tl.y, 0, tl.y + edge, 'rgba(84, 70, 36, 0.34)', 'rgba(84, 70, 36, 0)');
    shade(0, bl.y, 0, bl.y - edge, 'rgba(84, 70, 36, 0.34)', 'rgba(84, 70, 36, 0)');

    // 칸 선 — 살짝 밝은 실선
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(186, 168, 116, 0.9)';
    for (let col = 1; col < COLS; col += 1) {
      const top = quadPoint(GRID_QUAD, col / COLS, 0);
      const bottom = quadPoint(GRID_QUAD, col / COLS, 1);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.stroke();
    }
    for (let row = 1; row < ROWS; row += 1) {
      const left = quadPoint(GRID_QUAD, 0, row / ROWS);
      const right = quadPoint(GRID_QUAD, 1, row / ROWS);
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }

    // 칸마다 안쪽 빛
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#fff8e4';
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const corners = cellCorners(col, row);
        const [a, b] = corners;
        const w = Math.max(0, b.x - a.x - 6);
        ctx.fillRect(a.x + 3, a.y + 2, w, 3);
      }
    }
    // 칸마다 아래·오른쪽 그늘 — 푹신한 천 느낌
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#8f7c46';
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const corners = cellCorners(col, row);
        const [a, , c] = corners;
        const w = Math.max(0, c.x - a.x - 6);
        ctx.fillRect(a.x + 3, c.y - 3, w, 3);
      }
    }

    // 천이 테두리 밑으로 접혀 들어간 그늘
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round';
    gridPath();
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(88, 74, 38, 0.16)';
    ctx.stroke();
    gridPath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(74, 62, 30, 0.34)';
    ctx.stroke();
    ctx.restore();
  };

  /** 칸 묶음 위에 짐 그림을 그립니다 */
  const drawPieceInCells = (piece, col, row, alpha = 1, tint = null, rotate = 0) => {
    const image = art[piece.id];
    if (!image) return;
    const cells = rotatedCells(piece);
    const minX = Math.min(...cells.map((cell) => cell.x));
    const minY = Math.min(...cells.map((cell) => cell.y));
    const maxX = Math.max(...cells.map((cell) => cell.x));
    const maxY = Math.max(...cells.map((cell) => cell.y));
    const spanX = maxX - minX + 1;
    const spanY = maxY - minY + 1;

    const tl = quadPoint(GRID_QUAD, (col + minX) / COLS, (row + minY) / ROWS);
    const tr = quadPoint(GRID_QUAD, (col + maxX + 1) / COLS, (row + minY) / ROWS);
    const br = quadPoint(GRID_QUAD, (col + maxX + 1) / COLS, (row + maxY + 1) / ROWS);
    const bl = quadPoint(GRID_QUAD, (col + minX) / COLS, (row + maxY + 1) / ROWS);
    if (rotate) {
      // 회전은 그림 자체를 돌리지 않고 칸 비율만 맞춥니다
    }

    const boxW = ((tr.x - tl.x) + (br.x - bl.x)) / 2;
    const boxH = ((bl.y - tl.y) + (br.y - tr.y)) / 2;
    const cx = (tl.x + tr.x + br.x + bl.x) / 4;
    const cy = (tl.y + tr.y + br.y + bl.y) / 4;

    const pad = spanX === 1 && spanY === 1 ? 8 : 6;
    const scale = Math.min((boxW - pad) / image.width, (boxH - pad) / image.height);
    const w = Math.max(8, image.width * scale);
    const h = Math.max(8, image.height * scale);

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    if (tint) {
      ctx.shadowColor = tint;
      ctx.shadowBlur = 10;
    }
    ctx.drawImage(image, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
    ctx.restore();
  };

  const drawPlaced = () => {
    state.pieces.forEach((piece) => {
      if (piece.state !== 'placed') return;
      drawPieceInCells(piece, piece.cell.col, piece.cell.row, 1);
    });
  };

  const drawHover = () => {
    if (!state.hover || !state.hover.valid || state.hover.piece !== state.tray) return;
    const { col, row, piece } = state.hover;
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(state.t * 6) * 0.12;
    rotatedCells(piece).forEach((cell) => {
      const corners = cellCorners(col + cell.x, row + cell.y);
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 240, 190, 0.35)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 246, 210, 0.8)';
      ctx.stroke();
    });
    ctx.restore();
  };

  const drawHint = () => {
    if (state.hintAge <= 0 || !state.tray) return;
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(state.t * 8) * 0.12;
    const solution = state.tray.sol;
    const [col, row] = solution[0];
    rotatedCells(state.tray).forEach((cell) => {
      const corners = cellCorners(col + cell.x, row + cell.y);
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      corners.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.closePath();
      ctx.fillStyle = '#ffe9a8';
      ctx.fill();
    });
    ctx.restore();
  };

  const drawDragGhost = () => {
    if (!state.drag) return;
    const { piece, x, y } = state.drag;
    const image = art[piece.id];
    if (!image) return;
    const size = pieceSize(piece);
    const cellW = (GRID_QUAD[1].x - GRID_QUAD[0].x) / COLS;
    const cellH = (GRID_QUAD[3].y - GRID_QUAD[0].y) / ROWS;
    const boxW = size.w * cellW;
    const boxH = size.h * cellH;
    const scale = Math.min((boxW - 6) / image.width, (boxH - 6) / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  };

  const drawNextPreview = () => {
    const piece = state.tray;
    if (!piece) return;
    const image = art[piece.id];
    if (!image) return;
    const size = pieceSize(piece);
    const boxW = (NEXT_SLOT.w - 10) * Math.min(1.6, size.w * 0.62);
    const boxH = NEXT_SLOT.h - 14;
    const scale = Math.min(boxW / image.width, boxH / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (state.drag) ctx.globalAlpha = 0.35;
    ctx.drawImage(
      image,
      Math.round(NEXT_SLOT.x + NEXT_SLOT.w / 2 - w / 2),
      Math.round(NEXT_SLOT.y + NEXT_SLOT.h / 2 - h / 2),
      Math.round(w),
      Math.round(h),
    );
    ctx.restore();
    void size;
  };

  const drawHud = () => {
    creamCard(ctx, HUD_PACK.x, HUD_PACK.y, HUD_PACK.w, HUD_PACK.h, { cut: 12, drop: 2 });
    dotText(ctx, `짐 ${state.packed}/12`, HUD_PACK.x + HUD_PACK.w / 2, HUD_PACK.y + 50, {
      size: 32,
      align: 'center',
      color: '#4a2418',
    });

    creamCard(ctx, HUD_TIME.x, HUD_TIME.y, HUD_TIME.w, HUD_TIME.h, { cut: 12, drop: 2 });
    dotText(ctx, '남은 시간', HUD_TIME.x + HUD_TIME.w / 2, HUD_TIME.y + 38, {
      size: 20,
      align: 'center',
      color: '#5c3220',
    });
    const low = state.time <= 20 && state.phase === 'playing';
    dotText(ctx, formatClock(state.time), HUD_TIME.x + HUD_TIME.w / 2, HUD_TIME.y + 84, {
      size: 40,
      align: 'center',
      color: low ? '#b3402c' : '#4a2418',
    });

    // 다음 칸 — 시안의 작은 크림 상자는 이미 판에 있으니, 안쪽 빈 자리만 덧그립니다
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(214, 196, 146, 0.55)';
    ctx.beginPath();
    const r = 10;
    const { x, y, w, h } = NEXT_SLOT;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.lineTo(x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.lineTo(x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.lineTo(x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawEffects = () => {
    state.sparkles.forEach((item) => {
      const k = 1 - item.age / item.life;
      ctx.save();
      ctx.globalAlpha = clamp01(k);
      ctx.fillStyle = item.gold ? '#ffe9a8' : '#fff4cf';
      const size = item.gold ? 6 : 4;
      ctx.fillRect(item.x - size / 2, item.y - size / 2, size, size);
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
        outline: 'rgba(255, 250, 236, 0.9)',
        outlineWidth: 5,
      });
      ctx.restore();
    });
  };

  const draw = () => {
    view.begin();
    if (art.stage) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(art.stage, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#e8cfa6';
      ctx.fillRect(0, 0, W, H);
    }

    drawGrid();
    drawPlaced();
    drawHint();
    drawHover();
    drawHud();
    drawNextPreview();
    drawDragGhost();
    drawEffects();
  };

  /* ── 입력 ─────────────────────────────────────────────── */

  const cellAt = (x, y) => {
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        if (pointInPolygon(cellCorners(col, row), x, y)) return { col, row };
      }
    }
    return null;
  };

  const anchorFromPoint = (piece, x, y) => {
    const cell = cellAt(x, y);
    if (!cell) return null;
    const size = pieceSize(piece);
    const col = clamp(cell.col - Math.floor((size.w - 1) / 2), 0, COLS - size.w);
    const row = clamp(cell.row - Math.floor((size.h - 1) / 2), 0, ROWS - size.h);
    return { col, row, valid: canPlace(piece, col, row) };
  };

  const inNextBox = (x, y) => x >= NEXT_BOX.x - 10 && x <= NEXT_BOX.x + NEXT_BOX.w + 10 && y >= NEXT_BOX.y - 10 && y <= NEXT_BOX.y + NEXT_BOX.h + 10;

  canvas.addEventListener('pointerdown', (event) => {
    if (state.phase !== 'playing') return;
    event.preventDefault();
    const point = toLogical(canvas, event, W, H);
    canvas.setPointerCapture?.(event.pointerId);

    // 놓인 짐 집어 들기
    const occupied = occupiedMap();
    const cell = cellAt(point.x, point.y);
    if (cell) {
      const piece = occupied.get(`${cell.col},${cell.row}`);
      if (piece) {
        liftPiece(piece);
        state.drag = { piece, x: point.x, y: point.y, offsetX: 0, offsetY: 0 };
        return;
      }
    }

    if (state.tray && inNextBox(point.x, point.y)) {
      state.drag = { piece: state.tray, x: point.x, y: point.y, offsetX: 0, offsetY: 0 };
      return;
    }

    // 칸을 그냥 누르면 다음 짐을 그 자리에
    if (state.tray) {
      const anchor = anchorFromPoint(state.tray, point.x, point.y);
      if (anchor && anchor.valid) {
        placePiece(state.tray, anchor.col, anchor.row);
      } else {
        state.shake = 1;
        sound.tone(180, 0.1, { type: 'triangle', gain: 0.05 });
      }
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    if (state.drag) {
      state.drag.x = point.x;
      state.drag.y = point.y;
      const anchor = anchorFromPoint(state.drag.piece, point.x, point.y);
      state.hover = anchor ? { ...anchor, piece: state.drag.piece } : null;
    } else if (state.tray) {
      const anchor = anchorFromPoint(state.tray, point.x, point.y);
      state.hover = anchor ? { ...anchor, piece: state.tray } : null;
    }
  });

  const endDrag = (event) => {
    if (!state.drag) return;
    const point = toLogical(canvas, event, W, H);
    const piece = state.drag.piece;
    const anchor = anchorFromPoint(piece, point.x, point.y);
    if (anchor && anchor.valid) {
      placePiece(piece, anchor.col, anchor.row);
    }
    state.drag = null;
    state.hover = null;
  };

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => {
    state.drag = null;
    state.hover = null;
  });
  canvas.addEventListener('pointerleave', () => {
    if (!state.drag) state.hover = null;
  });

  // 다음 칸을 두 번 누르면 돌리기
  canvas.addEventListener('pointerdown', (event) => {
    if (state.phase !== 'playing') return;
    const point = toLogical(canvas, event, W, H);
    if (!inNextBox(point.x, point.y)) return;
    const now = performance.now();
    if (now - state.lastTap < 320) rotateTray();
    state.lastTap = now;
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
    if ((key === 'r' || key === 'R') && state.phase === 'playing') {
      event.preventDefault();
      rotateTray();
      return;
    }
    if ((key === ' ' || key === 'Enter') && ['title', 'over', 'clear'].includes(state.phase) && event.target === document.body) {
      event.preventDefault();
      startRun();
    }
  });

  ui.start?.addEventListener('click', startRun);
  ui.restart.forEach((button) => button.addEventListener('click', startRun));
  ui.resume?.addEventListener('click', () => togglePause());
  ui.pause?.addEventListener('click', () => togglePause());
  ui.pauseTray?.addEventListener('click', () => togglePause());
  ui.sound?.addEventListener('click', toggleSound);
  ui.rotate?.addEventListener('click', rotateTray);
  ui.hint?.addEventListener('click', useHint);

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
    rotate: rotateTray,
    hint: useHint,
    place: (index, col, row) => {
      const piece = state.pieces[index];
      if (!piece) return false;
      state.tray = piece;
      piece.state = 'tray';
      if (!canPlace(piece, col, row)) return false;
      placePiece(piece, col, row);
      return true;
    },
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
      update(dt);
      draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

const canvas = document.querySelector('[data-game-canvas]');
if (canvas) initPacking(canvas);
