/**
 * 🧳 쿼구리의 외출준비 (outing) — 방 3칸 업그레이드판
 * ==========================================================
 * 100초 안에 침실 → 드레스룸 → 거실·현관을 오가며 소지품 5개를 찾아 나가는 게임입니다.
 *
 *  · 방 3칸: 좌우 가장자리 화살표(또는 ←/→)로 0.7초 이동
 *  · 2단계 뒤지기: 가구를 열고(1단계) → 안쪽을 뒤짐(2단계)
 *      탭 · 좌우로 옷 밀치기 · 손전등 빛 훑기 · 갈고리로 끌어오기 · 칸/쿠션 고르기
 *  · 도구 3종 게이트: 손전등(어두운 밑) · 갈고리(깊은 틈) · 열쇠(잠긴 서랍)
 *  · 매 판 소지품·보너스·함정 6종 위치 셔플 (도구 → 도구가 여는 곳 순서는 유지)
 *  · 막판 30초 경고 · 10초 심장/땀/비네트, 마지막은 신발 고르기 + 문 1.5초 홀드
 *
 * 그림: public/game-assets/new-games/outing/ (배경 3장 · 소품 · 함정), public/game-assets/hq/ (잠옷 쿠카)
 *       scripts/outing/build-outing-assets.py 가 만듭니다.
 * 공용 도구: ../game-kit.js, ../game-art.js, ./pixel13.js, ./hq-art.js
 */

import { SoundBoard, Particles, Floaters, clamp, rand, randInt, chance } from '../game-kit.js';
import {
  drawSprite,
  loadImages,
  pixelText,
  assetUrl,
  inRect,
  glow,
  HintStack,
  PAL,
} from './pixel13.js';
import { loadHq, drawHq, PixelFx } from './hq-art.js';

const W = 960;
const H = 600;

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const TIME_LIMIT = 100;
const OPEN_TIME = REDUCED ? 0.36 : 0.45; // 1단계 열기
const DIG_TIME = REDUCED ? 0.36 : 0.45; // 2단계 뒤지기
const ROOM_MOVE = 0.7; // 방 이동 연출
const PUSH_NEED = 240; // 옷 밀치기 — 좌우로 밀어야 하는 총 거리(px)
const HOOK_NEED = 110; // 갈고리로 끌어오는 거리(px)
const BEAM_NEED = 5; // 손전등으로 훑어야 하는 칸 수 (6×2 중)

/* ── 방 ─────────────────────────────────────────────────── */
const ROOMS = [
  { id: 'bedroom', name: '침실', bg: 'bg' },
  { id: 'dress', name: '드레스룸', bg: 'bg-dressroom' },
  { id: 'living', name: '거실·현관', bg: 'bg-livingroom' },
];

/* ── 소지품 ─────────────────────────────────────────────── */
const ITEMS = [
  { id: 'digicam', key: 'item-digicam', label: '빈티지 디카' },
  { id: 'lipstick', key: 'item-lipstick', label: '립스틱' },
  { id: 'battery', key: 'item-battery', label: '보조배터리' },
  { id: 'carkey', key: 'item-carkey', label: '차키' },
  { id: 'pouch', key: 'item-pouch', label: '파우치' },
];

const BONUS = [
  { id: 'earring', key: 'outing-earring', label: '귀걸이' },
  { id: 'scrunchie', key: 'outing-scrunchie', label: '머리끈' },
];

const TRAPS = [
  { id: 'sock', key: 'outing-sock', label: '짝 잃은 양말', line: '이건 아니야. 양말 한 짝...' },
  { id: 'remote', key: 'outing-remote', label: '리모컨', line: '리모컨이 왜 여기 있어?' },
  { id: 'chips', key: 'outing-chips', label: '과자봉지', line: '과자봉지... 부스러기까지.' },
  { id: 'receipt', key: 'outing-receipt', label: '영수증', line: '영수증이야. 이건 아니지.' },
  { id: 'dust', key: 'outing-dust', label: '먼지뭉치', line: '먼지뭉치! 손이 더러워졌어.' },
  { id: 'toy', key: 'outing-toy', label: '장난감 블록', line: '장난감 블록이야. 놀 때가 아니야!' },
];

const TOOLS = [
  { id: 'flashlight', key: 'item-flashlight', label: '손전등', hint: '1' },
  { id: 'hook', key: 'outing-hook', label: '갈고리', hint: '2' },
  { id: 'key', key: 'item-key', label: '열쇠', hint: '3' },
];

/* ── 방 안의 눌러 볼 곳 (960×600 기준) ───────────────────── */
const DEFAULT_TEXT = {
  open: '열렸어. 한 번 더 뒤져 보자.',
  dig: '안쪽을 뒤지는 중',
  locked: '잠겨 있어. 열쇠가 필요해.',
  dark: '여긴 어두워서 안 보여. 손전등이 필요해.',
  deep: '손이 안 닿아. 갈고리가 필요해.',
  empty: '여긴 아무것도 없어.',
};

const SPOTS = [
  /* ── 침실 ─────────────────────────────────────────── */
  {
    id: 'bed',
    room: 0,
    label: '침대 위',
    rect: { x: 92, y: 300, w: 258, h: 120 },
    stand: 200,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '이불을 확 들췄어. 베개 밑이 남았어.',
    dig: '베개를 들치고 틈새를 더듬는 중',
  },
  {
    id: 'underbed',
    room: 0,
    label: '침대 밑',
    rect: { x: 110, y: 414, w: 250, h: 42 },
    stand: 230,
    stages: 2,
    kind: 'beam',
    role: 'content',
    needs: 'flashlight',
    open: '손전등을 비췄어. 빛이 닿는 곳만 보여.',
    dig: '빛을 좌우로 훑어 보는 중',
  },
  {
    id: 'nightstand',
    room: 0,
    label: '협탁 서랍',
    rect: { x: 6, y: 350, w: 78, h: 100 },
    stand: 120,
    stages: 2,
    kind: 'tap',
    role: 'content',
    fixed: { type: 'tool', ref: 'key' },
    open: '협탁 서랍을 열었어.',
    dig: '서랍 속을 휘젓는 중',
  },
  {
    id: 'wallshelf',
    room: 0,
    label: '벽 책장',
    rect: { x: 206, y: 150, w: 108, h: 112 },
    stand: 250,
    stages: 2,
    kind: 'tap',
    role: 'content',
    fixed: { type: 'tool', ref: 'flashlight' },
    open: '책을 옆으로 밀었어. 뒤쪽 칸이 보여.',
    dig: '책 사이를 더듬는 중',
  },
  {
    id: 'vanity',
    room: 0,
    label: '화장대 위',
    rect: { x: 628, y: 238, w: 140, h: 96 },
    stand: 640,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '화장대 뚜껑을 열었어. 화장품이 잔뜩이야.',
    dig: '화장품 사이를 헤치는 중',
  },
  {
    id: 'window',
    room: 0,
    label: '창밖',
    rect: { x: 330, y: 86, w: 262, h: 200 },
    stand: 470,
    stages: 1,
    kind: 'tap',
    role: 'flavor',
    lines: ['창밖은 맑음. 나가기 좋은 날이야!', '날씨는 좋아. 문제는 내가 아직 못 나간다는 것.'],
  },
  {
    id: 'rug',
    room: 0,
    label: '러그 밑',
    rect: { x: 452, y: 430, w: 220, h: 104 },
    stand: 520,
    stages: 1,
    kind: 'tap',
    role: 'flavor',
    lines: ['러그를 들췄지만 먼지만 폴폴.', '여긴 아무것도 없어. 러그는 예쁘기만 하네.'],
  },

  /* ── 드레스룸 ─────────────────────────────────────── */
  {
    id: 'wardrobe',
    room: 1,
    label: '옷장',
    rect: { x: 432, y: 160, w: 396, h: 220 },
    stand: 420,
    stages: 2,
    kind: 'push',
    role: 'content',
    open: '옷장 문을 열었어. 옷이 빼곡해.',
    dig: '옷을 좌우로 밀쳐 봐',
  },
  {
    id: 'dressertop',
    room: 1,
    label: '화장대 위',
    rect: { x: 832, y: 338, w: 120, h: 44 },
    stand: 640,
    stages: 1,
    kind: 'tap',
    role: 'content',
    fixed: { type: 'tool', ref: 'hook' },
    open: '화장대 위를 뒤졌어.',
  },
  {
    id: 'dresser',
    room: 1,
    label: '화장대 서랍',
    rect: { x: 838, y: 388, w: 108, h: 60 },
    stand: 640,
    stages: 2,
    kind: 'pick',
    sub: 3,
    role: 'content',
    needs: 'key',
    open: '열쇠로 서랍을 열었어. 칸이 셋이야.',
    dig: '뒤질 칸을 골라 봐',
  },
  {
    id: 'stool',
    room: 1,
    label: '니트 더미',
    rect: { x: 170, y: 382, w: 104, h: 108 },
    stand: 250,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '니트를 들어 올렸어.',
    dig: '니트 사이를 뒤지는 중',
  },
  {
    id: 'mirror',
    room: 1,
    label: '전신 거울',
    rect: { x: 302, y: 196, w: 108, h: 250 },
    stand: 400,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '거울 뒤를 들여다봤어.',
    dig: '거울 틈을 더듬는 중',
  },
  {
    id: 'rack',
    room: 1,
    label: '옷걸이 선반',
    rect: { x: 186, y: 212, w: 66, h: 92 },
    stand: 300,
    stages: 1,
    kind: 'tap',
    role: 'flavor',
    lines: ['가방 안은 텅 비었어.', '옷걸이뿐이야. 여긴 아냐.'],
  },

  /* ── 거실·현관 ────────────────────────────────────── */
  {
    id: 'sofa',
    room: 2,
    label: '소파 쿠션',
    rect: { x: 150, y: 226, w: 190, h: 72 },
    stand: 250,
    stages: 2,
    kind: 'pick',
    sub: 2,
    role: 'content',
    open: '쿠션 두 개를 들췄어. 하나만 수상해.',
    dig: '들출 쿠션을 골라 봐',
  },
  {
    id: 'sofabelow',
    room: 2,
    label: '소파 밑',
    rect: { x: 404, y: 340, w: 80, h: 52 },
    stand: 380,
    stages: 2,
    kind: 'beam',
    role: 'content',
    needs: 'flashlight',
    open: '소파 밑에 손전등을 비췄어.',
    dig: '빛을 좌우로 훑어 보는 중',
  },
  {
    id: 'behindsofa',
    room: 2,
    label: '소파 뒤',
    rect: { x: 150, y: 196, w: 190, h: 26 },
    stand: 250,
    stages: 2,
    kind: 'hook',
    role: 'content',
    needs: 'hook',
    open: '소파 뒤에 팔을 넣어 봤지만 안 닿아.',
    dig: '갈고리를 넣어 끌어와 봐',
  },
  {
    id: 'shelfunder',
    room: 2,
    label: '책장 아래',
    rect: { x: 4, y: 352, w: 128, h: 62 },
    stand: 150,
    stages: 2,
    kind: 'hook',
    role: 'content',
    needs: 'hook',
    open: '깊은 틈이라 들여다봐도 안 보여.',
    dig: '갈고리로 긁어내 봐',
  },
  {
    id: 'shoes',
    room: 2,
    label: '신발장',
    rect: { x: 590, y: 288, w: 114, h: 76 },
    stand: 560,
    stages: 1,
    kind: 'tap',
    role: 'special',
    special: 'shoes',
  },
  {
    id: 'door',
    room: 2,
    label: '현관문',
    rect: { x: 718, y: 60, w: 160, h: 340 },
    stand: 636,
    role: 'special',
    special: 'door',
  },
  {
    id: 'table',
    room: 2,
    label: '커피 테이블',
    rect: { x: 175, y: 344, w: 225, h: 96 },
    stand: 380,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '테이블 밑 수납칸을 열었어.',
    dig: '수납칸을 뒤지는 중',
  },
  {
    id: 'coat',
    room: 2,
    label: '외투 걸이',
    rect: { x: 596, y: 100, w: 104, h: 146 },
    stand: 560,
    stages: 2,
    kind: 'tap',
    role: 'content',
    open: '외투 주머니를 뒤졌어. 뭔가 만져져.',
    dig: '주머니 속을 더듬는 중',
  },
];

/* ── HUD 좌표 (시안 outing-upgrade.png 기준) ─────────────── */
const UI = {
  timer: { x: 14, y: 12, w: 176, h: 92 },
  itemSlot: { y: 14, size: 64, gap: 8, x0: 304 },
  sound: { x: 910, y: 14, w: 36, h: 36 },
  tools: { x: 698, y: 452, w: 248, h: 132 },
  toolSlot: { y: 496, size: 64, gap: 8, x0: 718 },
  arrowL: { x: 0, y: 230, w: 58, h: 120 },
  arrowR: { x: 902, y: 230, w: 58, h: 120 },
  roomPlate: { x: 16, y: 544, w: 118, h: 34 },
};

const itemSrc = (key) => `game-assets/new-games/outing/${key}.png`;

const BOOK = [
  ...ITEMS.map((item) => ({ id: item.id, label: item.label, src: itemSrc(item.key) })),
  ...BONUS.map((item) => ({ id: item.id, label: item.label, src: itemSrc(item.key) })),
  ...ITEMS.map((item) => ({
    id: `${item.id}-sil`,
    label: `${item.label} 놓침`,
    src: itemSrc(item.key),
    silhouette: true,
  })),
];

const BOOK_KEY = 'quoguri-outing-book-v1';
const BEST_KEY = 'quoguri-outing-best';
const BEST_TIME_KEY = 'quoguri-outing-best-time';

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
  const particles = new Particles(240);
  const floaters = new Floaters();
  const hints = new HintStack(1);
  const fx = new PixelFx(160);

  const art = await loadImages('outing', [
    ...ITEMS.map((item) => item.key),
    ...TOOLS.map((tool) => tool.key),
    ...TRAPS.map((trap) => trap.key),
    ...BONUS.map((item) => item.key),
    'outing-sneakers',
    'outing-slippers',
    'quokka-pajama',
  ]);
  // 잠옷 쿠카 스프라이트만 hq 폴더를 씁니다 (다른 게임과 공유하는 원본)
  const hq = await loadHq(['pj-note', 'pj-walk', 'pj-reach', 'pj-cheer']);

  const bgs = {};
  await Promise.all(
    ROOMS.map(
      (room) =>
        new Promise((resolve) => {
          const image = new Image();
          image.decoding = 'async';
          image.onload = () => {
            bgs[room.id] = image;
            resolve();
          };
          image.onerror = () => {
            bgs[room.id] = null;
            resolve();
          };
          image.src = assetUrl(`game-assets/new-games/outing/${room.bg}.jpg`);
        })
    )
  );

  const state = {
    phase: 'idle',
    t: 0,
    time: TIME_LIMIT,
    room: 0,
    transition: null,
    found: new Set(),
    bonus: new Set(),
    tools: { flashlight: false, hook: false, key: false },
    tool: null,
    spots: {},
    round: {},
    act: null,
    reveal: [],
    pointer: { x: -100, y: -100, inside: false, down: false },
    keys: {},
    quokka: { x: 480, y: 584, face: 1, expr: 'idle', bob: 0, target: 480 },
    exprUntil: 0,
    trapStreak: 0,
    traps: 0,
    shoes: null,
    doorHold: 0,
    shake: 0,
    flash: 0,
    muted: sound.muted,
    best: readNumber(BEST_KEY),
    bestTime: readNumber(BEST_TIME_KEY),
    beat: 0,
    hintTimer: 0,
    lastAction: 0,
    log: [],
  };

  /* ── 저장 ─────────────────────────────────────────── */
  function readNumber(key) {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  }

  function writeNumber(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      /* 저장하지 못해도 게임은 계속합니다 */
    }
  }

  function readBook() {
    try {
      const raw = localStorage.getItem(BOOK_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(list) ? list : []);
    } catch {
      return new Set();
    }
  }

  function writeBook(ids) {
    try {
      localStorage.setItem(BOOK_KEY, JSON.stringify([...ids]));
    } catch {
      /* 저장하지 못해도 게임은 계속합니다 */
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

  /* ── 판 준비 (셔플) ────────────────────────────────── */
  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildRound() {
    // 도구가 고정으로 나오는 자리는 빼고, 나머지 자리에 소지품·보너스·함정을 나눠 넣습니다
    const contentSpots = SPOTS.filter((spot) => spot.role === 'content' && !spot.fixed);
    const pool = [
      ...ITEMS.map((item) => ({ type: 'item', ref: item.id })),
      ...BONUS.map((item) => ({ type: 'bonus', ref: item.id })),
      ...shuffle(TRAPS)
        .slice(0, 6)
        .map((trap) => ({ type: 'trap', ref: trap.id })),
    ];

    let layout = null;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const spots = shuffle(contentSpots);
      const mixed = shuffle(pool);
      const next = {};
      spots.forEach((spot, index) => {
        const cell = mixed[index] ?? { type: 'empty' };
        next[spot.id] = { ...cell, zone: randInt(0, (spot.sub ?? 1) - 1), found: false };
      });
      // 방마다 소지품이 하나 이상 있어야 세 방을 모두 뒤지게 됩니다
      const rooms = [0, 1, 2];
      const ok = rooms.every((room) =>
        Object.entries(next).some(([id, cell]) => {
          const spot = SPOTS.find((entry) => entry.id === id);
          return cell.type === 'item' && spot?.room === room;
        })
      );
      if (ok) {
        layout = next;
        break;
      }
    }

    if (!layout) layout = {};
    // 고정 보상(도구)은 항상 같은 자리에서 나옵니다
    SPOTS.forEach((spot) => {
      if (spot.fixed) layout[spot.id] = { ...spot.fixed, zone: 0, found: false };
    });
    return layout;
  }

  function resetSpots() {
    state.spots = Object.fromEntries(
      SPOTS.map((spot) => [spot.id, { opened: false, done: false, emptied: [], zone: null }])
    );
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

  function setExpr(expr, hold = 1.1) {
    state.quokka.expr = expr;
    state.exprUntil = state.t + hold;
  }

  function start() {
    state.phase = 'playing';
    state.t = 0;
    state.time = TIME_LIMIT;
    state.room = 0;
    state.transition = null;
    state.found.clear();
    state.bonus.clear();
    state.tools = { flashlight: false, hook: false, key: false };
    state.tool = null;
    state.act = null;
    state.reveal = [];
    state.traps = 0;
    state.trapStreak = 0;
    state.shoes = null;
    state.doorHold = 0;
    state.shake = 0;
    state.flash = 0;
    state.beat = 0;
    state.hintTimer = 0;
    state.log = [];
    state.pointer.down = false;
    state.quokka = { x: 480, y: 584, face: 1, expr: 'idle', bob: 0, target: 480 };
    resetSpots();
    state.round = buildRound();
    particles.reset();
    fx.reset();
    floaters.reset();
    hints.reset();
    hints.push('방 3칸을 오가며 찾아야 해. 화살표로 방을 옮겨 봐.', 3.6);
    hints.push('도구는 이 방 어딘가에. 찾으면 도구 칸에서 들어.', 3.8);
    showPanel(null);
    sound.unlock();
    sound.pop();
    say('외출 준비 시작. 100초 안에 소지품 다섯 개를 찾고 현관으로 나가요.');
    canvas.focus?.();
    paintBook();
  }

  function pause() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    state.pointer.down = false;
    showPanel('pause');
    say('잠시 멈췄어요.');
  }

  function resume() {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    showPanel(null);
    canvas.focus?.();
  }

  function missingItems() {
    return ITEMS.filter((item) => !state.found.has(item.id));
  }

  function finishWin() {
    state.phase = 'win';
    state.act = null;
    const left = Math.max(0, Math.ceil(state.time));
    const clean = state.traps === 0;
    const score = left * 10 + state.bonus.size * 50 + (clean ? 200 : 0);
    if (score > state.best) {
      state.best = score;
      writeNumber(BEST_KEY, score);
    }
    const clearTime = Math.round((TIME_LIMIT - state.time) * 10) / 10;
    const timeImproved = !state.bestTime || clearTime < state.bestTime;
    if (timeImproved) {
      state.bestTime = clearTime;
      writeNumber(BEST_TIME_KEY, clearTime);
    }
    sound.fever();
    particles.confetti(480, 220, 46);
    const rank = left >= 35 ? 'S' : left >= 15 ? 'A' : 'B';
    setText('[data-final-time]', clock(left));
    setText('[data-final-score]', String(score));
    setText('[data-final-rank]', rank);
    setText('[data-final-best]', String(state.best));
    setText(
      '[data-final-comment]',
      rank === 'S'
        ? '완벽해! 거울 앞에서 한 번만 더 봐도 될 정도야.'
        : rank === 'A'
          ? '좋아! 뭐 하나 깜빡한 건 없지?'
          : '겨우 나왔네. 그래도 나갔으니 성공!'
    );
    setText(
      '[data-final-detail]',
      `보너스 ${state.bonus.size}개 · 함정 ${state.traps}번 · 클리어 ${clearTime}초${
        timeImproved ? ' (최단 기록!)' : ''
      }`
    );
    registerBook(true);
    showPanel('win');
    say(`외출 준비 완료! 남은 시간 ${left}초, 점수 ${score}점, 등급 ${rank}.`);
  }

  function finishFail() {
    state.phase = 'fail';
    state.act = null;
    const count = state.found.size;
    sound.miss();
    setText('[data-fail-count]', `${count} / 5`);
    const missing = missingItems().map((item) => item.label);
    setText('[data-fail-missing]', missing.length ? missing.join(', ') : '없음');
    setText('[data-fail-bonus]', `${state.bonus.size}개 · 함정 ${state.traps}번`);
    registerBook(false);
    showPanel('fail');
    say(`시간이 다 됐어요. 소지품 ${count}개를 찾았어요. 잠옷 바람 엔딩.`);
  }

  function registerBook(won) {
    const book = readBook();
    state.found.forEach((id) => book.add(id));
    state.bonus.forEach((id) => book.add(id));
    if (!won) {
      missingItems().forEach((item) => book.add(`${item.id}-sil`));
    }
    writeBook(book);
    paintBook(book);
  }

  function paintBook(book = readBook()) {
    root.querySelectorAll('[data-book-list]').forEach((list) => {
      list.textContent = '';
      BOOK.forEach((entry) => {
        const has = book.has(entry.id);
        const cell = document.createElement('div');
        cell.className = 'outing-book__cell';
        cell.dataset.on = has ? 'true' : 'false';
        const img = document.createElement('img');
        img.src = assetUrl(entry.src);
        img.alt = has ? entry.label : '아직 못 찾은 소지품';
        img.loading = 'lazy';
        img.width = 40;
        img.height = 40;
        if (!has || entry.silhouette) cell.dataset.sil = 'true';
        const name = document.createElement('span');
        name.textContent = has ? entry.label : '?';
        cell.append(img, name);
        list.append(cell);
      });
    });
    root.querySelectorAll('[data-book-count]').forEach((node) => {
      node.textContent = `${book.size} / ${BOOK.length}`;
    });
  }

  function setText(selector, text) {
    const node = root.querySelector(selector) || document.querySelector(selector);
    if (node) node.textContent = text;
  }

  function clock(seconds) {
    const left = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  }

  /* ── 시간 손실 ─────────────────────────────────────── */
  function penalize(seconds, reason) {
    state.time = Math.max(0.05, state.time - seconds);
    if (reason) floaters.add(`-${seconds.toFixed(1)}초`, 480, 150, { size: 17, color: PAL.danger });
    state.shake = Math.max(state.shake, 2);
  }

  /* ── 도구 ─────────────────────────────────────────── */
  function pickTool(id) {
    if (state.phase !== 'playing') return;
    if (state.transition) return;
    if (!state.tools[id]) {
      const tool = TOOLS.find((entry) => entry.id === id);
      hints.push(`${tool.label}이 아직 없어. 방을 더 뒤져 봐.`);
      sound.miss();
      return;
    }
    state.tool = state.tool === id ? null : id;
    sound.click();
    const tool = TOOLS.find((entry) => entry.id === id);
    hints.push(
      state.tool
        ? `${tool.label}을(를) 들었어. ${
            id === 'flashlight'
              ? '어두운 밑을 비춰 보자.'
              : id === 'hook'
                ? '깊은 틈을 끌어와 보자.'
                : '잠긴 서랍을 열어 보자.'
          }`
        : '도구를 내려놨어.'
    );
  }

  function grantTool(id) {
    state.tools[id] = true;
    state.tool = id;
    const tool = TOOLS.find((entry) => entry.id === id);
    sound.power();
    hints.push(`${tool.label} 획득! 도구 칸에 넣었어.`, 3.2);
  }

  /* ── 뒤지기 흐름 ───────────────────────────────────── */
  function spotOf(id) {
    return SPOTS.find((spot) => spot.id === id);
  }

  function toolGateText(spot) {
    if (spot.needs === 'flashlight') return DEFAULT_TEXT.dark;
    if (spot.needs === 'key') return DEFAULT_TEXT.locked;
    if (spot.needs === 'hook') return DEFAULT_TEXT.deep;
    return null;
  }

  function canTouch(spot) {
    if (!spot.needs) return true;
    if (!state.tools[spot.needs]) {
      hints.push(toolGateText(spot), 2.6);
      const floater =
        spot.needs === 'flashlight' ? '어두워...' : spot.needs === 'key' ? '잠김' : '안 닿아...';
      floaters.add(floater, spot.rect.x + spot.rect.w / 2, spot.rect.y, {
        size: 17,
        color: PAL.inkSoft,
      });
      sound.miss();
      penalize(0.3);
      return false;
    }
    if (state.tool !== spot.needs) {
      const tool = TOOLS.find((entry) => entry.id === spot.needs);
      hints.push(`${tool.label}을(를) 들고 써야 해. 도구 칸을 눌러 봐.`);
      sound.miss();
      return false;
    }
    return true;
  }

  function walkTo(spot) {
    state.quokka.target = clamp(spot.stand, 70, 890);
  }

  function beginOpen(spot) {
    if (state.transition || state.act) return;
    const record = state.spots[spot.id];
    if (record.opened) return;
    if (!canTouch(spot)) return;
    walkTo(spot);
    state.act = { kind: 'open', spotId: spot.id, t: 0, dur: OPEN_TIME };
    setExpr('focus', 99);
    sound.click();
    if (spot.kind === 'push') hints.push('옷장 문을 여는 중...', 1.6);
  }

  function beginDig(spot) {
    if (state.transition || state.act) return;
    const record = state.spots[spot.id];
    if (!record.opened || record.done) return;
    if (!canTouch(spot)) return;
    walkTo(spot);
    const kind = spot.kind;
    state.act = {
      kind: kind === 'tap' ? 'dig' : kind,
      spotId: spot.id,
      t: 0,
      dur: DIG_TIME,
      travel: 0,
      pull: 0,
      cells: new Set(),
      lastDir: 0,
      flips: 0,
    };
    setExpr('focus', 99);
    if (kind === 'push') {
      hints.push('옷을 좌우로 밀쳐 봐!', 2.4);
      sound.noise(0.2, { frequency: 2200, gain: 0.05, q: 0.6 });
    } else if (kind === 'hook') {
      hints.push('갈고리를 걸고 바깥으로 끌어와 봐.', 2.6);
      sound.click();
    } else if (kind === 'beam') {
      hints.push('빛을 좌우로 훑어 봐.', 2.4);
      sound.click();
    } else if (kind === 'pick') {
      hints.push(spot.dig, 2.6);
      sound.click();
    } else {
      sound.noise(0.14, { frequency: 900, gain: 0.05, q: 1.2 });
    }
  }

  function completeOpen(spot) {
    const record = state.spots[spot.id];
    record.opened = true;
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;
    sound.pop();
    fx.puff(cx, cy, { count: 5 });
    state.lastAction = state.t;

    if (spot.stages === 1) {
      resolveSpot(spot);
      return;
    }
    hints.push(spot.open, 2.8);
    if (spot.kind === 'tap') {
      // 열자마자 한 번 더 누르면 이어서 뒤집니다
    }
    setExpr('happy', 0.8);
  }

  function resolveSpot(spot) {
    const record = state.spots[spot.id];
    record.done = true;
    const cell = state.round[spot.id] ?? { type: 'empty' };
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;

    if (spot.lines) {
      hints.push(spot.lines[randInt(0, spot.lines.length - 1)]);
      sound.plop();
      setExpr('sad', 1);
      return;
    }

    if (cell.type === 'tool') {
      grantTool(cell.ref);
      const tool = TOOLS.find((entry) => entry.id === cell.ref);
      floaters.add(`${tool.label} 획득!`, cx, cy - 26, { size: 19, color: PAL.mintLine });
      particles.burst(cx, cy, {
        count: 16,
        colors: [PAL.butter, PAL.white, PAL.mint],
        speed: 190,
        kind: 'star',
        life: 0.9,
      });
      fx.sparkle(cx, cy, { count: 10, speed: 110 });
      setExpr('joy', 1.2);
      state.shake = 3;
      return;
    }

    if (cell.type === 'item') {
      const item = ITEMS.find((entry) => entry.id === cell.ref);
      state.found.add(item.id);
      state.log.push(item.id);
      sound.perfect();
      hints.push(`${item.label} 챙겼어!`, 2.4);
      floaters.add(`+ ${item.label}`, cx, cy - 26, { size: 19, color: PAL.ink });
      particles.burst(cx, cy, {
        count: 18,
        colors: [PAL.butter, PAL.peach, PAL.white],
        speed: 200,
        kind: 'star',
        life: 0.9,
      });
      fx.sparkle(cx, cy, { count: 12, radius: 32, speed: 130 });
      state.reveal.push({
        key: item.key,
        x: cx,
        y: cy,
        slot: ITEMS.indexOf(item),
        age: 0,
      });
      setExpr('joy', 1.2);
      state.shake = 3;
      state.trapStreak = 0;
      if (state.found.size === ITEMS.length) {
        hints.push('다 찾았어! 현관에서 신발 신고 나가자!', 4.2);
        sound.fever();
      }
      return;
    }

    if (cell.type === 'bonus') {
      const bonus = BONUS.find((entry) => entry.id === cell.ref);
      state.bonus.add(bonus.id);
      sound.coin();
      hints.push(`보너스! ${bonus.label}도 챙겼어. +50점`, 2.8);
      floaters.add(`+ ${bonus.label}`, cx, cy - 26, { size: 18, color: PAL.goldDeep });
      state.reveal.push({ key: bonus.key, x: cx, y: cy, slot: 2, age: 0, bonus: true });
      fx.sparkle(cx, cy, { count: 12, radius: 30, speed: 120 });
      setExpr('joy', 1.1);
      state.trapStreak = 0;
      return;
    }

    if (cell.type === 'trap') {
      const trap = TRAPS.find((entry) => entry.id === cell.ref);
      state.traps += 1;
      state.trapStreak += 1;
      sound.plop();
      hints.push(trap.line, 2.2);
      floaters.add('이건 아니야', cx, cy - 26, { size: 17, color: PAL.danger });
      state.reveal.push({ key: trap.key, x: cx, y: cy, slot: 4, age: 0, trap: true });
      setExpr('sad', 1);
      penalize(0.5);
      if (state.trapStreak >= 3) {
        state.trapStreak = 0;
        hints.push('정신 차려! 같은 실수를 세 번 했어.', 2.6);
        floaters.add('정신 차려! 2초', 480, 200, { size: 21, color: PAL.danger });
        sound.hurt();
        penalize(2);
        state.shake = 6;
      }
      return;
    }

    hints.push(DEFAULT_TEXT.empty);
    sound.plop();
    setExpr('sad', 1);
  }

  function pickZone(spot, zone) {
    const record = state.spots[spot.id];
    if (record.done) return;
    const cell = state.round[spot.id] ?? { type: 'empty' };
    if (record.emptied.includes(zone)) return;
    if (cell.zone === zone) {
      resolveSpot(spot);
      return;
    }
    record.emptied.push(zone);
    const cx = spot.rect.x + spot.rect.w / 2;
    hints.push('빈 칸이야. 다른 쪽을 봐.');
    floaters.add('빈 칸', cx, spot.rect.y + 20, { size: 16, color: PAL.inkSoft });
    sound.plop();
    penalize(0.3);
  }

  /* ── 방 이동 ──────────────────────────────────────── */
  function moveRoom(dir) {
    if (state.phase !== 'playing' || state.transition) return;
    // 뒤지던 손을 떼고 이동합니다
    if (state.act) state.act = null;
    const next = state.room + dir;
    if (next < 0 || next >= ROOMS.length) {
      hints.push(dir < 0 ? '이쪽 끝이야. 오른쪽으로 가 보자.' : '여기가 마지막 방이야.');
      sound.miss();
      return;
    }
    state.transition = { from: state.room, to: next, dir, t: 0, dur: ROOM_MOVE };
    state.room = next;
    state.quokka.target = 480;
    state.quokka.face = dir;
    setExpr('walk', 99);
    sound.jump();
    say(`${ROOMS[next].name}(으)로 이동했어요.`);
    hints.push(ROOMS[next].name, 1.4);
  }

  /* ── 마무리: 신발 ──────────────────────────────────── */
  function openShoes() {
    if (state.found.size < ITEMS.length) {
      const missing = missingItems().map((item) => item.label);
      hints.push(`아직 ${missing.length}개 남았어: ${missing.slice(0, 2).join(', ')}${missing.length > 2 ? ' …' : ''}`, 3);
      sound.miss();
      return;
    }
    if (state.shoes?.phase === 'done') {
      hints.push('신발은 이미 신었어. 문을 열자!');
      return;
    }
    if (state.shoes?.phase === 'choose') return;
    const shoeSpot = spotOf('shoes');
    if (shoeSpot) walkTo(shoeSpot);
    state.shoes = { phase: 'choose', choice: null, t: 0 };
    hints.push('신발을 골라 봐. 그리고 문 앞에서 1.5초 버텨!', 3.4);
    sound.click();
  }

  function chooseShoes(index) {
    if (state.shoes?.phase !== 'choose') return;
    state.shoes = { phase: 'wearing', choice: index, t: 0, dur: REDUCED ? 1.4 : 2 };
    sound.pop();
    hints.push(index === 0 ? '운동화를 신는 중...' : '슬리퍼를 신는 중...', 2);
    setExpr('focus', 3);
  }

  function startDoor() {
    if (state.found.size < ITEMS.length) {
      const missing = missingItems().map((item) => item.label);
      hints.push(`아직 ${missing.length}개 남았어: ${missing.slice(0, 2).join(', ')}${missing.length > 2 ? ' …' : ''}`);
      sound.miss();
      return;
    }
    if (state.shoes?.phase !== 'done') {
      hints.push('신발부터 신자. 오른쪽 신발장을 눌러 봐.');
      sound.miss();
      return;
    }
    if (state.act?.kind === 'door') return;
    const doorSpot = spotOf('door');
    if (doorSpot) walkTo(doorSpot);
    state.act = { kind: 'door', t: 0, dur: 1.5, spotId: 'door' };
    hints.push('문고리를 잡고 1.5초 버텨!', 2);
    sound.click();
  }

  /* ── 클릭 처리 ─────────────────────────────────────── */
  function handleDown(x, y) {
    if (state.phase !== 'playing') return;

    if (state.shoes?.phase === 'choose' && shoeOptionAt(x, y) !== null) {
      chooseShoes(shoeOptionAt(x, y));
      return;
    }
    if (state.shoes?.phase === 'wearing') return;

    // 화살표
    if (inRect(UI.arrowL, x, y)) {
      moveRoom(-1);
      return;
    }
    if (inRect(UI.arrowR, x, y)) {
      moveRoom(1);
      return;
    }

    // 도구 칸
    if (inRect(UI.tools, x, y)) {
      if (y >= UI.toolSlot.y - 6) {
        const index = Math.floor((x - UI.toolSlot.x0) / (UI.toolSlot.size + UI.toolSlot.gap));
        if (index >= 0 && index < TOOLS.length) pickTool(TOOLS[index].id);
      }
      return;
    }

    // 소리 단추
    if (inRect(UI.sound, x, y)) {
      state.muted = !state.muted;
      sound.setMuted(state.muted);
      return;
    }

    if (state.transition) return;

    // 지금 뒤지는 중인 곳의 2단계 처리
    if (state.act) {
      const spot = spotOf(state.act.spotId);
      if (state.act.kind === 'pick' && spot) {
        if (inRect(spot.rect, x, y)) {
          const zones = zoneRects(spot);
          for (let i = 0; i < zones.length; i += 1) {
            if (inRect(zones[i], x, y)) {
              pickZone(spot, i);
              return;
            }
          }
          return;
        }
        // 다른 곳을 누르면 고르기를 접습니다
        state.act = null;
      } else if (state.act.kind === 'door') {
        return;
      } else if (spot && inRect(spot.rect, x, y)) {
        return;
      } else {
        // 다른 곳을 누르면 뒤지기를 접습니다
        state.act = null;
      }
    }

    for (const spot of SPOTS) {
      if (spot.room !== state.room) continue;
      if (!inRect(spot.rect, x, y)) continue;
      if (spot.special === 'door') {
        startDoor();
        return;
      }
      if (spot.special === 'shoes') {
        openShoes();
        return;
      }
      const record = state.spots[spot.id];
      if (record.done) {
        hints.push(spot.lines ? spot.lines[0] : '여긴 이미 뒤졌어.');
        return;
      }
      if (!record.opened) beginOpen(spot);
      else beginDig(spot);
      return;
    }
    sound.click();
  }

  function zoneRects(spot) {
    const r = spot.rect;
    const count = spot.sub ?? 2;
    const gap = 6;
    if (spot.id === 'sofa') {
      // 쿠션 두 개 — 가로로 나눕니다
      const w = (r.w - gap * 2) / 2;
      return [
        { x: r.x, y: r.y, w, h: r.h },
        { x: r.x + w + gap * 2, y: r.y, w, h: r.h },
      ];
    }
    const w = (r.w - gap * (count - 1)) / count;
    return Array.from({ length: count }, (_, index) => ({
      x: r.x + index * (w + gap),
      y: r.y,
      w,
      h: r.h,
    }));
  }

  function shoeOptionAt(x, y) {
    const rects = shoeRects();
    for (let i = 0; i < rects.length; i += 1) if (inRect(rects[i], x, y)) return i;
    return null;
  }

  function shoeRects() {
    const card = shoeCard();
    const size = 96;
    const gap = 24;
    const total = size * 2 + gap;
    const x0 = card.x + (card.w - total) / 2;
    const y = card.y + 78;
    return [
      { x: x0, y, w: size, h: size + 30 },
      { x: x0 + size + gap, y, w: size, h: size + 30 },
    ];
  }

  function shoeCard() {
    return { x: 268, y: 190, w: 424, h: 220 };
  }

  /* ── 입력 ─────────────────────────────────────────── */
  let drag = null;

  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(event);
    state.pointer.x = point.x;
    state.pointer.y = point.y;
    state.pointer.inside = true;
    const hoverSpot = state.phase === 'playing' ? spotAt(point.x, point.y) : null;
    const hovering = Boolean(hoverSpot) || isUiHit(point.x, point.y);
    canvas.style.cursor = hovering ? 'pointer' : 'default';

    if (drag && state.pointer.down) {
      const dx = point.x - drag.x;
      const dy = point.y - drag.y;
      drag.x = point.x;
      drag.y = point.y;
      const act = state.act;
      if (act) {
        if (act.kind === 'push') {
          act.travel += Math.abs(dx);
          const dir = Math.sign(dx);
          if (dir && act.lastDir && dir !== act.lastDir) act.flips += 1;
          if (dir) act.lastDir = dir;
          if (chance(0.14)) sound.noise(0.06, { frequency: 2400, gain: 0.03, q: 0.5 });
          if (act.travel >= PUSH_NEED * (REDUCED ? 0.8 : 1)) completeDig(act);
        } else if (act.kind === 'hook') {
          act.pull += Math.hypot(dx, dy);
          if (chance(0.16)) {
            const spot = spotOf(act.spotId);
            if (spot) fx.sparkle(spot.rect.x + spot.rect.w / 2, spot.rect.y + 10, { count: 1, speed: 30 });
          }
          if (act.pull >= HOOK_NEED * (REDUCED ? 0.8 : 1)) completeDig(act);
        } else if (act.kind === 'beam') {
          const spot = spotOf(act.spotId);
          if (spot) {
            const cx = clamp(point.x, spot.rect.x, spot.rect.x + spot.rect.w);
            const cy = clamp(point.y, spot.rect.y, spot.rect.y + spot.rect.h);
            const col = Math.min(5, Math.floor(((cx - spot.rect.x) / spot.rect.w) * 6));
            const row = Math.min(1, Math.floor(((cy - spot.rect.y) / spot.rect.h) * 2));
            act.cells.add(row * 6 + col);
            if (act.cells.size >= BEAM_NEED) completeDig(act);
          }
        }
      }
    }
  });

  canvas.addEventListener('pointerleave', () => {
    state.pointer.inside = false;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const point = toLogical(event);
    sound.unlock();
    state.pointer.x = point.x;
    state.pointer.y = point.y;
    state.pointer.inside = true;
    state.pointer.down = true;
    canvas.setPointerCapture?.(event.pointerId);
    drag = { x: point.x, y: point.y, x0: point.x, y0: point.y };
    handleDown(point.x, point.y);
  });

  canvas.addEventListener('pointerup', (event) => {
    state.pointer.down = false;
    drag = null;
    const act = state.act;
    if (act && act.kind === 'door') {
      // 손을 떼면 조금씩 풀립니다
    }
    if (act && (act.kind === 'push' || act.kind === 'hook' || act.kind === 'beam')) {
      // 덜 채웠으면 그대로 두고 다음 드래그를 기다립니다
    }
    canvas.releasePointerCapture?.(event.pointerId);
  });

  canvas.addEventListener('pointercancel', () => {
    state.pointer.down = false;
    drag = null;
  });

  function spotAt(x, y) {
    for (const spot of SPOTS) {
      if (spot.room !== state.room) continue;
      if (inRect(spot.rect, x, y)) return spot;
    }
    return null;
  }

  function isUiHit(x, y) {
    return (
      inRect(UI.arrowL, x, y) ||
      inRect(UI.arrowR, x, y) ||
      inRect(UI.tools, x, y) ||
      inRect(UI.sound, x, y) ||
      Boolean(state.shoes?.phase === 'choose' && shoeOptionAt(x, y) !== null)
    );
  }

  window.addEventListener('keydown', (event) => {
    state.keys[event.key] = true;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      if (state.phase === 'playing') pause();
      else if (state.phase === 'paused') resume();
    }
    if (state.phase !== 'playing') return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (state.act?.kind === 'push') {
        state.act.travel += 110;
        if (state.act.travel >= PUSH_NEED) completeDig(state.act);
      } else moveRoom(-1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (state.act?.kind === 'push') {
        state.act.travel += 110;
        if (state.act.travel >= PUSH_NEED) completeDig(state.act);
      } else moveRoom(1);
    }
    if (event.key === '1') pickTool('flashlight');
    if (event.key === '2') pickTool('hook');
    if (event.key === '3') pickTool('key');
    if (event.key === ' ' && state.shoes?.phase === 'done' && state.found.size === ITEMS.length) {
      event.preventDefault();
      if (!state.act) startDoor();
    }
  });

  window.addEventListener('keyup', (event) => {
    state.keys[event.key] = false;
  });

  root.querySelector('[data-game-start]')?.addEventListener('click', start);
  root.querySelector('[data-game-resume]')?.addEventListener('click', resume);
  root.querySelector('[data-game-pause]')?.addEventListener('click', pause);
  root.querySelectorAll('[data-game-restart]').forEach((button) =>
    button.addEventListener('click', start)
  );
  root.querySelector('[data-game-sound]')?.addEventListener('click', (event) => {
    state.muted = !state.muted;
    sound.setMuted(state.muted);
    event.currentTarget.setAttribute('data-on', String(!state.muted));
  });

  /* ── 그리기 도구 ───────────────────────────────────── */

  /**
   * 모서리를 도트 1~2칸만 살짝 깎은 픽셀 사각형 경로.
   * 시안(outing-upgrade.png)처럼 큰 계단 패스 없이 단단한 사각형을 유지합니다.
   */
  function pixelRectPath(x, y, w, h, corner = 4) {
    const c = Math.max(1, Math.min(corner, Math.floor(Math.min(w, h) / 4)));
    const step = Math.max(1, Math.round(c / 2));
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    // 우상단 — 2칸짜리 픽셀 계단(가로 → 세로 → 가로)
    ctx.lineTo(x + w - c + step, y);
    ctx.lineTo(x + w - c + step, y + step);
    ctx.lineTo(x + w, y + step);
    ctx.lineTo(x + w, y + c);
    // 오른쪽 → 아래
    ctx.lineTo(x + w, y + h - c);
    // 우하단
    ctx.lineTo(x + w, y + h - c + step);
    ctx.lineTo(x + w - step, y + h - c + step);
    ctx.lineTo(x + w - step, y + h);
    ctx.lineTo(x + w - c, y + h);
    // 아래 → 왼쪽
    ctx.lineTo(x + c, y + h);
    // 좌하단
    ctx.lineTo(x + c - step, y + h);
    ctx.lineTo(x + c - step, y + h - step);
    ctx.lineTo(x, y + h - step);
    ctx.lineTo(x, y + h - c);
    // 왼쪽 → 위
    ctx.lineTo(x, y + c);
    // 좌상단
    ctx.lineTo(x, y + c - step);
    ctx.lineTo(x + step, y + c - step);
    ctx.lineTo(x + step, y);
    ctx.closePath();
  }

  /** 시안의 크림 도트 카드 — 두꺼운 갈색 테두리 + 안쪽 얇은 금색 라인 */
  function dotCard(x, y, w, h, options = {}) {
    const {
      fill = '#FFF8E6',
      line = '#4A2C1D',
      inner = 'rgba(232, 184, 110, 0.9)',
      drop = 4,
      border = 3,
      alpha = 1,
      corner = null,
      s = null,
    } = options;
    // 큰 카드도 모서리는 4px까지만 — 조금도 파먹히지 않게
    const fit = Math.round(Math.min(w, h) * 0.06);
    const radius = Math.max(2, Math.min(corner ?? s ?? 4, fit, 4));
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (drop) {
      ctx.fillStyle = 'rgba(58, 38, 26, 0.28)';
      pixelRectPath(x + drop, y + drop, w, h, radius);
      ctx.fill();
    }
    pixelRectPath(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    // 안쪽 얇은 베이지·금색 라인
    if (inner && Math.min(w, h) >= 44) {
      const inset = border + 3;
      pixelRectPath(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(2, radius - 1));
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = inner;
      ctx.stroke();
    }
    pixelRectPath(x, y, w, h, radius);
    ctx.lineWidth = border;
    ctx.strokeStyle = line;
    ctx.stroke();
    ctx.restore();
  }

  /** 시안의 작은 픽셀 하트 (남은 시간 카드 모서리 장식) */
  function tinyHeart(x, y, color = 'rgba(240, 138, 158, 0.92)') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 1, 3, 2);
    ctx.fillRect(x + 4, y + 1, 3, 2);
    ctx.fillRect(x, y + 2, 7, 2);
    ctx.fillRect(x + 1, y + 4, 5, 1);
    ctx.fillRect(x + 2, y + 5, 3, 1);
    ctx.restore();
  }

  function checkMark(x, y, size = 12, color = PAL.mintLine) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.22);
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x, y - size * 0.1);
    ctx.lineTo(x + size * 0.36, y + size * 0.32);
    ctx.lineTo(x + size, y - size * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  /** 픽셀 진행 막대 */
  function bar(x, y, w, h, ratio, options = {}) {
    const { fill = PAL.berry, track = 'rgba(74, 53, 41, 0.18)', line = PAL.cocoa } = options;
    ctx.save();
    ctx.fillStyle = track;
    ctx.fillRect(x, y, w, h);
    const inner = clamp(ratio, 0, 1) * (w - 4);
    if (inner > 1) {
      ctx.fillStyle = fill;
      ctx.fillRect(x + 2, y + 2, inner, h - 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.fillRect(x + 2, y + 2, inner, Math.max(1, Math.round((h - 4) * 0.34)));
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
  }

  /* ── 그리기: 방 ────────────────────────────────────── */
  function drawRoomBg(roomIndex, offsetX) {
    const room = ROOMS[roomIndex];
    const image = bgs[room.id];
    ctx.save();
    ctx.translate(offsetX, 0);
    if (image) {
      const cover = Math.max(W / image.width, H / image.height);
      const w = image.width * cover;
      const h = image.height * cover;
      // 마지막 30초에는 채도를 조금 빼서 마음을 조입니다
      if (state.phase === 'playing' && state.time <= 30) {
        const fade = state.time <= 10 ? 0.42 : 0.72;
        ctx.filter = `saturate(${fade})`;
      }
      ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
      ctx.filter = 'none';
    } else {
      ctx.fillStyle = '#F3E2C7';
      ctx.fillRect(0, 0, W, H);
    }
    // 오후 햇살
    glow(ctx, 250, 540, 260, '255, 226, 160', 0.22);
    glow(ctx, 700, 470, 220, '255, 232, 178', 0.14);
    ctx.restore();
  }

  function drawBackground() {
    if (state.transition) {
      const p = clamp(state.transition.t / state.transition.dur);
      const ease = p * p * (3 - 2 * p);
      const dir = state.transition.dir;
      drawRoomBg(state.transition.from, -dir * ease * W);
      drawRoomBg(state.transition.to, dir * W - dir * ease * W);
      return;
    }
    drawRoomBg(state.room, 0);
  }

  function drawUnderbedShade() {
    const spot = spotOf('underbed');
    if (!spot || state.room !== 0) return;
    const record = state.spots.underbed;
    if (record?.done) return;
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;
    const lit = state.tools.flashlight && state.tool === 'flashlight';
    const alpha = lit ? 0.24 : 0.46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1.7, 0.6);
    const shade = ctx.createRadialGradient(0, 0, 4, 0, 0, 96);
    shade.addColorStop(0, `rgba(26, 17, 13, ${alpha})`);
    shade.addColorStop(0.62, `rgba(26, 17, 13, ${alpha * 0.7})`);
    shade.addColorStop(1, 'rgba(26, 17, 13, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!lit) {
      const bob = Math.sin(state.t * 2.2) * 2.4;
      pixelText(ctx, '?', cx, cy + 5 + bob, {
        size: 17,
        color: 'rgba(255, 246, 222, 0.9)',
        align: 'center',
      });
    }
  }

  function drawBeam() {
    if (state.tool !== 'flashlight' || !state.pointer.inside) return;
    if (state.phase !== 'playing') return;
    const q = state.quokka;
    const fromX = q.x + (q.face > 0 ? 26 : -26);
    const fromY = q.y - 92;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 쿼카 손에서 포인터까지 부채꼴 빛
    const grad = ctx.createLinearGradient(fromX, fromY, state.pointer.x, state.pointer.y);
    grad.addColorStop(0, 'rgba(255, 242, 205, 0.36)');
    grad.addColorStop(1, 'rgba(255, 242, 205, 0.05)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY - 6);
    ctx.lineTo(state.pointer.x - 26, state.pointer.y - 16);
    ctx.lineTo(state.pointer.x + 26, state.pointer.y + 16);
    ctx.lineTo(fromX, fromY + 6);
    ctx.closePath();
    ctx.fill();
    glow(ctx, state.pointer.x, state.pointer.y, 110, '255, 241, 205', 0.22);
    ctx.restore();
  }

  function drawHookLine() {
    const act = state.act;
    if (!act || act.kind !== 'hook') return;
    const spot = spotOf(act.spotId);
    if (!spot) return;
    const q = state.quokka;
    const cx = spot.rect.x + spot.rect.w / 2;
    const cy = spot.rect.y + spot.rect.h / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 246, 220, 0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(q.x + (q.face > 0 ? 22 : -22), q.y - 88);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.restore();
    drawSprite(ctx, art['outing-hook'], cx, cy + 6, 30, { anchor: 'center' });
  }

  /* ── 그리기: 스팟 상태 ─────────────────────────────── */
  function drawSpotStates() {
    if (state.phase !== 'playing' && state.phase !== 'paused') return;
    const act = state.act;
    for (const spot of SPOTS) {
      if (spot.room !== state.room) continue;
      const record = state.spots[spot.id];
      if (!record || (!record.opened && !record.done)) continue;
      const r = spot.rect;
      ctx.save();
      // 열린 곳은 안쪽이 어둡게 — "안을 들여다보는" 느낌
      if (record.opened && !record.done) {
        const grad = ctx.createRadialGradient(
          r.x + r.w / 2,
          r.y + r.h / 2,
          6,
          r.x + r.w / 2,
          r.y + r.h / 2,
          Math.max(r.w, r.h) * 0.62
        );
        grad.addColorStop(0, 'rgba(38, 24, 18, 0.34)');
        grad.addColorStop(0.7, 'rgba(38, 24, 18, 0.18)');
        grad.addColorStop(1, 'rgba(38, 24, 18, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        // 2단계 손짓 안내
        drawGestureHint(spot, act?.spotId === spot.id ? act : null);
      }
      ctx.restore();
    }
  }

  function drawGestureHint(spot, act) {
    const r = spot.rect;
    const kind = act?.kind ?? spot.kind;
    const cx = r.x + r.w / 2;
    const y = r.y + r.h / 2;
    if (spot.kind === 'pick' && state.spots[spot.id].opened) {
      const zones = zoneRects(spot);
      zones.forEach((zone, index) => {
        const emptied = state.spots[spot.id].emptied.includes(index);
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = emptied ? 'rgba(90, 62, 48, 0.3)' : 'rgba(255, 250, 232, 0.9)';
        ctx.strokeRect(zone.x + 2, zone.y + 2, zone.w - 4, zone.h - 4);
        ctx.restore();
        if (emptied) {
          pixelText(ctx, '비었음', zone.x + zone.w / 2, zone.y + zone.h / 2 + 5, {
            size: 13,
            color: 'rgba(255, 246, 226, 0.75)',
            align: 'center',
          });
        }
      });
      return;
    }

    const bob = Math.sin(state.t * 3) * 2;
    if (kind === 'push') {
      chevron(cx - 54, y + bob, -1, 'rgba(255, 250, 232, 0.95)');
      chevron(cx + 54, y + bob, 1, 'rgba(255, 250, 232, 0.95)');
      pixelText(ctx, '좌우로 밀치기', cx, y - 26, {
        size: 14,
        color: 'rgba(255, 250, 232, 0.95)',
        align: 'center',
        outline: 'rgba(58, 38, 26, 0.7)',
        outlineWidth: 3,
      });
    } else if (kind === 'hook') {
      drawSprite(ctx, art['outing-hook'], cx, y + 30 + bob, 40, { anchor: 'bottom' });
      pixelText(ctx, '끌어오기', cx, y + 22, {
        size: 14,
        color: 'rgba(255, 250, 232, 0.95)',
        align: 'center',
        outline: 'rgba(58, 38, 26, 0.7)',
        outlineWidth: 3,
      });
    } else if (kind === 'beam') {
      pixelText(ctx, '빛으로 훑기', cx, y - 24, {
        size: 14,
        color: 'rgba(255, 250, 232, 0.95)',
        align: 'center',
        outline: 'rgba(58, 38, 26, 0.7)',
        outlineWidth: 3,
      });
    } else if (kind === 'dig' || kind === 'tap') {
      pixelText(ctx, '한 번 더 뒤지기', cx, y - 24, {
        size: 14,
        color: 'rgba(255, 250, 232, 0.95)',
        align: 'center',
        outline: 'rgba(58, 38, 26, 0.7)',
        outlineWidth: 3,
      });
    }
  }

  function chevron(cx, cy, dir, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(cx + dir * 7, cy - 11);
    ctx.lineTo(cx - dir * 5, cy);
    ctx.lineTo(cx + dir * 7, cy + 11);
    ctx.stroke();
    ctx.restore();
  }

  function drawHover() {
    // 신발 고르기 창이 열려 있으면 방 안 말풍선·점선이 창 뒤로 삐져나오지 않게 쉹니다
    if (state.phase !== 'playing' || state.act || state.transition || state.shoes) return;
    const { x, y } = state.pointer;
    const spot = spotAt(x, y);
    if (!spot) return;
    if (spot.special === 'door' || spot.special === 'shoes') {
      // 문·신발장은 이름표만
    }
    const record = state.spots[spot.id];
    const done = record?.done;
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = done ? 'rgba(122, 97, 82, 0.45)' : 'rgba(255, 252, 240, 0.95)';
    ctx.strokeRect(spot.rect.x, spot.rect.y, spot.rect.w, spot.rect.h);
    ctx.restore();

    const label = spot.label;
    ctx.save();
    ctx.font = '700 15px "Galmuri11", "Paperlogy", system-ui, sans-serif';
    const extra = done ? 18 : record?.opened ? 42 : 0;
    const width = ctx.measureText(label).width + 26 + extra;
    const lx = clamp(spot.rect.x + spot.rect.w / 2 - width / 2, 8, W - width - 8);
    const ly = clamp(spot.rect.y - 34, 6, H - 40);
    dotCard(lx, ly, width, 28, { drop: 2, border: 2.5, s: 6 });
    pixelText(ctx, label, lx + 13, ly + 19, { size: 15, color: PAL.ink });
    if (done) {
      checkMark(lx + width - 20, ly + 15, 12);
    } else if (record?.opened) {
      pixelText(ctx, '열림', lx + width - 32, ly + 19, { size: 12, color: PAL.berryDeep });
    }
    ctx.restore();
  }

  function drawAct() {
    const act = state.act;
    if (!act) return;
    const spot = spotOf(act.spotId);
    if (!spot) return;
    const r = spot.rect;
    const cx = r.x + r.w / 2;
    const barW = Math.min(Math.max(r.w * 0.62, 120), 240);
    const barY = r.y + r.h + 10;
    let ratio = 0;
    let text = '뒤지는 중...';
    if (act.kind === 'open') {
      ratio = act.t / act.dur;
      text = '여는 중...';
    } else if (act.kind === 'dig') {
      ratio = act.t / act.dur;
      text = '뒤지는 중...';
    } else if (act.kind === 'push') {
      ratio = act.travel / PUSH_NEED;
      text = act.flips >= 1 ? '옷을 밀치는 중...' : '더 세게 좌우로!';
    } else if (act.kind === 'hook') {
      ratio = act.pull / HOOK_NEED;
      text = '끌어오는 중...';
    } else if (act.kind === 'beam') {
      ratio = act.cells.size / BEAM_NEED;
      text = '빛으로 훑는 중...';
    } else if (act.kind === 'pick') {
      return;
    } else if (act.kind === 'door') {
      ratio = act.t / act.dur;
      text = '문을 여는 중...';
    }

    if (act.kind === 'door') {
      // 문 앞 진행은 문 위쪽에 붙여 둡니다
      const dx = clamp(r.x + r.w / 2 - 70, 12, W - 152);
      const dy = r.y + r.h * 0.5;
      dotCard(dx, dy - 28, 140, 56, { drop: 3, border: 2.5, s: 6 });
      bar(dx + 12, dy - 15, 116, 14, ratio, { fill: PAL.mintLine });
      pixelText(ctx, text, dx + 70, dy + 20, { size: 12, color: PAL.ink, align: 'center' });
      return;
    }
    const y = clamp(barY, 40, H - 70);
    const x = clamp(cx - barW / 2, 12, W - barW - 12);
    dotCard(x - 10, y - 30, barW + 20, 60, { drop: 3, border: 2.5, s: 6 });
    bar(x, y - 8, barW, 14, ratio, { fill: PAL.berry });
    pixelText(ctx, text, cx, y + 24, { size: 13, color: PAL.ink, align: 'center' });
  }

  function drawReveals() {
    for (const entry of state.reveal) {
      const t = clamp(entry.age / 0.6);
      const target = itemSlotRect(entry.slot);
      const x = entry.x + (target.x + target.w / 2 - entry.x) * t;
      const y = entry.y + (target.y + target.h / 2 - entry.y) * t - Math.sin(t * Math.PI) * 46;
      const height = 52 * (1 - t * 0.4);
      if (t < 1) {
        drawSprite(ctx, art[entry.key], x, y, height, { anchor: 'center' });
      }
    }
  }

  function itemSlotRect(index) {
    const { y, size, gap, x0 } = UI.itemSlot;
    return { x: x0 + index * (size + gap), y, w: size, h: size };
  }

  function toolSlotRect(index) {
    const { y, size, gap, x0 } = UI.toolSlot;
    return { x: x0 + index * (size + gap), y, w: size, h: size };
  }

  /* ── 그리기: HUD ──────────────────────────────────── */
  function drawHud() {
    // 남은 시간 (좌상단)
    const timerUrgent = state.time <= 10;
    const timerWarn = state.time <= 30;
    const blink = timerUrgent ? 0.55 + Math.abs(Math.sin(state.t * 8)) * 0.45 : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    dotCard(UI.timer.x, UI.timer.y, UI.timer.w, UI.timer.h, {
      fill: timerUrgent && Math.sin(state.t * 8) > 0 ? '#FFE9DD' : '#FFF8E6',
    });
    pixelText(ctx, '남은 시간', UI.timer.x + UI.timer.w / 2, UI.timer.y + 32, {
      size: 16,
      color: PAL.ink,
      align: 'center',
    });
    pixelText(ctx, clock(state.time), UI.timer.x + UI.timer.w / 2, UI.timer.y + 72, {
      size: 34,
      color: timerUrgent ? PAL.danger : timerWarn ? PAL.woodDeep : PAL.ink,
      align: 'center',
    });
    // 시안의 모서리 장식 — 위쪽 작은 금빛 못, 아래쪽 작은 하트(카드 안쪽)
    ctx.save();
    ctx.fillStyle = 'rgba(226, 176, 98, 0.7)';
    for (const cx of [UI.timer.x + 14, UI.timer.x + UI.timer.w - 20]) {
      ctx.fillRect(cx, UI.timer.y + 12, 6, 2);
      ctx.fillRect(cx + 2, UI.timer.y + 10, 2, 6);
    }
    tinyHeart(UI.timer.x + 14, UI.timer.y + UI.timer.h - 18);
    tinyHeart(UI.timer.x + UI.timer.w - 24, UI.timer.y + UI.timer.h - 18);
    ctx.restore();
    ctx.restore();

    // 소지품 5칸 (상단 중앙)
    ITEMS.forEach((item, index) => {
      const slot = itemSlotRect(index);
      const has = state.found.has(item.id);
      dotCard(slot.x, slot.y, slot.w, slot.h, {
        fill: has ? '#FFF4D8' : '#FFF8E6',
        drop: 3,
        border: 3,
        s: 6,
      });
      drawSprite(ctx, art[item.key], slot.x + slot.w / 2, slot.y + slot.h / 2 - 2, 38, {
        anchor: 'center',
        alpha: has ? 1 : 0.3,
      });
      if (has) checkMark(slot.x + slot.w - 22, slot.y + slot.h - 13, 15);
    });

    // 소리 단추
    ctx.save();
    dotCard(UI.sound.x, UI.sound.y, UI.sound.w, UI.sound.h, { drop: 2, border: 2.5, s: 5 });
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(UI.sound.x + 10, UI.sound.y + 14, 5, 8);
    ctx.fillRect(UI.sound.x + 15, UI.sound.y + 11, 4, 14);
    if (state.muted) {
      ctx.strokeStyle = PAL.danger;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(UI.sound.x + 21, UI.sound.y + 12);
      ctx.lineTo(UI.sound.x + 29, UI.sound.y + 24);
      ctx.moveTo(UI.sound.x + 29, UI.sound.y + 12);
      ctx.lineTo(UI.sound.x + 21, UI.sound.y + 24);
      ctx.stroke();
    } else {
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(UI.sound.x + 19, UI.sound.y + 18, 6, -0.9, 0.9);
      ctx.stroke();
    }
    ctx.restore();

    // 도구 3칸 (우하단)
    dotCard(UI.tools.x, UI.tools.y, UI.tools.w, UI.tools.h);
    pixelText(ctx, '도구', UI.tools.x + UI.tools.w / 2, UI.tools.y + 26, {
      size: 16,
      color: PAL.ink,
      align: 'center',
    });
    TOOLS.forEach((tool, index) => {
      const slot = toolSlotRect(index);
      const owned = state.tools[tool.id];
      const selected = state.tool === tool.id;
      dotCard(slot.x, slot.y, slot.w, slot.h, {
        fill: selected ? '#FFE9AE' : '#FFF8E6',
        drop: 3,
        border: selected ? 3.5 : 3,
        line: selected ? PAL.goldDeep : PAL.cocoa,
        s: 6,
      });
      drawSprite(ctx, art[tool.key], slot.x + slot.w / 2, slot.y + slot.h / 2, 40, {
        anchor: 'center',
        alpha: owned ? 1 : 0.24,
      });
      pixelText(ctx, tool.hint, slot.x + slot.w - 11, slot.y + 17, {
        size: 11,
        color: 'rgba(122, 97, 82, 0.55)',
        align: 'right',
      });
    });

    // 좌우 화살표
    drawArrow(UI.arrowL, -1, state.room > 0);
    drawArrow(UI.arrowR, 1, state.room < ROOMS.length - 1);

    // 방 이름표
    dotCard(UI.roomPlate.x, UI.roomPlate.y, UI.roomPlate.w, UI.roomPlate.h, {
      drop: 2,
      border: 2.5,
      s: 6,
    });
    pixelText(ctx, ROOMS[state.room].name, UI.roomPlate.x + 12, UI.roomPlate.y + 22, {
      size: 14,
      color: PAL.ink,
    });
    pixelText(ctx, `${state.room + 1}/3`, UI.roomPlate.x + UI.roomPlate.w - 10, UI.roomPlate.y + 22, {
      size: 12,
      color: PAL.inkSoft,
      align: 'right',
    });
  }

  function drawArrow(rect, dir, active) {
    // 갈 수 없는 방향은 그리지 않습니다 — 배경 위에 반쯤 비친 회색 화살표가 남지 않게
    if (!active) return;
    const cx = Math.round(rect.x + rect.w / 2 + (dir < 0 ? 3 : -3));
    const cy = Math.round(rect.y + rect.h / 2 + Math.sin(state.t * 2.4) * 2);
    const draw = (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(cx - dir * 15 + ox, cy - 21 + oy);
      ctx.lineTo(cx + dir * 7 + ox, cy + oy);
      ctx.lineTo(cx - dir * 15 + ox, cy + 21 + oy);
    };
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 4;
    // 그림자
    draw(3, 4);
    ctx.strokeStyle = 'rgba(48, 30, 20, 0.3)';
    ctx.lineWidth = 14;
    ctx.stroke();
    // 진한 갈색 테두리 → 크림 몸통 (시안의 픽셀 셰브론)
    draw(0, 0);
    ctx.strokeStyle = '#3F2517';
    ctx.lineWidth = 14;
    ctx.stroke();
    draw(0, 0);
    ctx.strokeStyle = '#FFF3D4';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();
  }

  /* ── 그리기: 쿠카 ─────────────────────────────────── */
  function drawQuokka() {
    const q = state.quokka;
    const bob = Math.sin(state.t * 6) * (q.moving ? 2.6 : 1.1);
    const allFound = state.found.size === ITEMS.length;
    let pose = hq['pj-note'];
    if (state.act) pose = hq['pj-reach'];
    else if (q.moving) pose = hq['pj-walk'];
    else if (allFound) pose = hq['pj-cheer'];

    ctx.save();
    ctx.fillStyle = 'rgba(74, 53, 41, 0.16)';
    ctx.fillRect(Math.round(q.x - 30), Math.round(q.y - 5), 60, 7);
    ctx.fillRect(Math.round(q.x - 22), Math.round(q.y + 2), 44, 4);
    ctx.restore();

    drawHq(ctx, pose, q.x, q.y + bob, { height: 150, flip: q.face < 0 });

    // 남은 10초 — 이마에 땀
    if (state.phase === 'playing' && state.time <= 10) {
      const dropY = q.y - 118 + Math.sin(state.t * 5) * 1.5;
      ctx.fillStyle = 'rgba(126, 196, 224, 0.95)';
      ctx.fillRect(q.x + 20, dropY, 4, 6);
      ctx.fillRect(q.x + 22, dropY + 6, 3, 3);
    }
  }

  /* ── 그리기: 마무리 UI ─────────────────────────────── */
  function drawShoes() {
    if (state.shoes?.phase !== 'choose') return;
    const card = shoeCard();
    ctx.save();
    ctx.fillStyle = 'rgba(28, 20, 16, 0.34)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    dotCard(card.x, card.y, card.w, card.h, { drop: 5 });
    pixelText(ctx, '신발 고르기', card.x + card.w / 2, card.y + 34, {
      size: 20,
      color: PAL.ink,
      align: 'center',
    });
    pixelText(ctx, '신고 나가면 끝! 문 앞에서 1.5초 버티면 완료', card.x + card.w / 2, card.y + 58, {
      size: 12,
      color: PAL.inkSoft,
      align: 'center',
    });
    const rects = shoeRects();
    const labels = ['운동화', '슬리퍼'];
    rects.forEach((rect, index) => {
      const hover = inRect(rect, state.pointer.x, state.pointer.y);
      dotCard(rect.x, rect.y, rect.w, rect.h, {
        fill: hover ? '#FFF1C9' : '#FFFBF0',
        drop: 3,
        border: 3,
        s: 6,
      });
      const shoeKey = index === 0 ? 'outing-sneakers' : 'outing-slippers';
      drawSprite(ctx, art[shoeKey], rect.x + rect.w / 2, rect.y + 74, 62, { anchor: 'center' });
      pixelText(ctx, labels[index], rect.x + rect.w / 2, rect.y + rect.h - 10, {
        size: 14,
        color: PAL.ink,
        align: 'center',
      });
    });
  }

  function drawShoeWearing() {
    if (state.shoes?.phase !== 'wearing') return;
    const card = shoeCard();
    const ratio = clamp(state.shoes.t / state.shoes.dur);
    dotCard(card.x + 62, card.y + 40, card.w - 124, 60, { drop: 3, border: 2.5, s: 6 });
    pixelText(ctx, '신발 신는 중...', card.x + card.w / 2, card.y + 66, {
      size: 15,
      color: PAL.ink,
      align: 'center',
    });
    bar(card.x + 82, card.y + 76, card.w - 164, 14, ratio, { fill: PAL.mintLine });
  }

  /* ── 그리기: 막판 연출 ─────────────────────────────── */
  function drawTension() {
    if (state.phase !== 'playing') return;
    if (state.time <= 10) {
      const pulse = 0.55 + Math.abs(Math.sin(state.t * 5)) * 0.45;
      const gradient = ctx.createRadialGradient(480, 300, 190, 480, 300, 520);
      gradient.addColorStop(0, 'rgba(150, 26, 26, 0)');
      gradient.addColorStop(1, `rgba(150, 26, 26, ${0.38 * pulse})`);
      ctx.save();
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else if (state.time <= 30) {
      const pulse = 0.3 + Math.abs(Math.sin(state.t * 2.2)) * 0.22;
      const gradient = ctx.createRadialGradient(480, 300, 240, 480, 300, 540);
      gradient.addColorStop(0, 'rgba(60, 30, 20, 0)');
      gradient.addColorStop(1, `rgba(60, 30, 20, ${pulse})`);
      ctx.save();
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  /* ── 전체 그리기 ───────────────────────────────────── */
  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shake > 0 && !REDUCED) {
      ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
    }

    drawBackground();
    if (!state.transition && state.room === 0) drawUnderbedShade();
    if (!state.transition) drawSpotStates();
    drawQuokka();
    if (!state.transition) drawBeam();
    if (!state.transition) drawHookLine();
    drawReveals();
    particles.draw(ctx);
    fx.draw(ctx);
    floaters.draw(ctx);
    drawTension();
    drawHud();
    drawAct();
    drawHover();
    hints.draw(ctx, 470, 592, { size: 13, maxWidth: 520 });
    drawShoes();
    drawShoeWearing();
    ctx.restore();

    if (state.phase === 'idle') {
      ctx.fillStyle = 'rgba(28, 20, 16, 0.2)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ── 시간 ─────────────────────────────────────────── */
  let last = performance.now();

  function completeDig(act) {
    const spot = spotOf(act.spotId);
    state.act = null;
    if (spot) resolveSpot(spot);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.t += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 18);

    if (state.phase === 'playing') {
      state.time -= dt;
      if (state.time <= 10 && state.time > 0) {
        state.beat -= dt;
        if (state.beat <= 0) {
          state.beat = 0.72;
          sound.tone(62, 0.14, { type: 'sine', gain: 0.16 });
          sound.tone(52, 0.18, { type: 'sine', gain: 0.12, delay: 0.16 });
        }
      }

      // 방 이동 연출
      if (state.transition) {
        state.transition.t += dt;
        if (chance(0.4)) fx.puff(state.quokka.x - Math.sign(state.transition.dir) * 22, state.quokka.y - 4, { count: 1 });
        if (state.transition.t >= state.transition.dur) {
          state.transition = null;
          state.quokka.x = 480;
          state.quokka.target = 480;
          setExpr('idle', 0.6);
        }
      }

      // 걷기
      const q = state.quokka;
      if (Math.abs(q.x - q.target) > 2) {
        const dir = Math.sign(q.target - q.x);
        q.x += dir * 340 * dt;
        q.face = dir > 0 ? 1 : -1;
        q.moving = true;
        if (Math.abs(q.x - q.target) <= 2) q.x = q.target;
        if (chance(0.14)) fx.puff(q.x - dir * 18, q.y - 4, { count: 2, color: '#EFE0C8' });
      } else {
        q.moving = false;
      }

      if (state.exprUntil && state.t > state.exprUntil && !state.act) {
        state.quokka.expr = 'idle';
        state.exprUntil = 0;
      }

      // 진행 중인 동작
      const act = state.act;
      if (act) {
        if (act.kind === 'open') {
          act.t += dt;
          if (chance(0.5)) {
            const spot = spotOf(act.spotId);
            if (spot)
              particles.add({
                x: rand(spot.rect.x + 10, spot.rect.x + spot.rect.w - 10),
                y: rand(spot.rect.y + 10, spot.rect.y + spot.rect.h - 10),
                vx: rand(-24, 24),
                vy: rand(-50, -14),
                gravity: 30,
                size: rand(1.6, 3),
                color: PAL.butter,
                kind: 'dot',
                life: 0.5,
              });
          }
          if (act.t >= act.dur) {
            const spot = spotOf(act.spotId);
            state.act = null;
            if (spot) completeOpen(spot);
          }
        } else if (act.kind === 'dig') {
          act.t += dt;
          if (chance(0.5)) {
            const spot = spotOf(act.spotId);
            if (spot) fx.puff(spot.rect.x + spot.rect.w / 2, spot.rect.y + spot.rect.h * 0.7, { count: 1 });
          }
          if (act.t >= act.dur) {
            const spot = spotOf(act.spotId);
            state.act = null;
            if (spot) resolveSpot(spot);
          }
        } else if (act.kind === 'door') {
          const holding = state.pointer.down || state.keys[' '];
          if (holding) {
            act.t += dt;
            if (chance(0.35)) fx.sparkle(820, 200, { count: 1, speed: 40 });
            if (act.t >= act.dur) {
              state.act = null;
              state.doorHold = 0;
              finishWin();
            }
          } else {
            act.t = Math.max(0, act.t - dt * 2.4);
            if (act.t <= 0) state.act = null;
          }
        }
      }

      // 신발 신는 중
      if (state.shoes?.phase === 'wearing') {
        state.shoes.t += dt;
        if (state.shoes.t >= state.shoes.dur) {
          state.shoes = { phase: 'done', choice: state.shoes.choice };
          hints.push('좋아, 이제 문만 열면 돼!', 2.6);
          sound.good();
          setExpr('joy', 1.4);
        }
      }

      // 가만히 있으면 힌트
      state.hintTimer += dt;
      if (state.hintTimer > 18) {
        state.hintTimer = 0;
        if (!state.tools.flashlight) hints.push('벽 책장 위칸이 수상해. 손전등부터 찾자.');
        else if (!state.tools.key) hints.push('협탁 서랍부터 열어 봐. 열쇠가 있을지도.');
        else if (missingItems().length) hints.push('아직 못 찾은 소지품이 있어. 방을 옮겨 봐.');
      }

      if (state.time <= 0) {
        state.time = 0;
        finishFail();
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
      state.reveal = state.reveal.filter((entry) => entry.age < 0.6);
    }

    draw();
    requestAnimationFrame(frame);
  }

  /* ── 첫 화면 ──────────────────────────────────────── */
  setText('[data-start-best]', state.best ? `${state.best}점` : '아직 기록 없음');
  setText(
    '[data-start-time]',
    state.bestTime ? `${state.bestTime.toFixed(1)}초` : '아직 기록 없음'
  );
  paintBook();
  showPanel('start');
  requestAnimationFrame(frame);

  /* ── 검수용 상태 (다른 게임과 같은 방식) ─────────────── */
  canvas.__quoguri = {
    getState: () => ({
      phase: state.phase,
      time: state.time,
      room: state.room,
      transition: state.transition ? { ...state.transition } : null,
      found: [...state.found],
      bonus: [...state.bonus],
      tools: { ...state.tools },
      tool: state.tool,
      traps: state.traps,
      act: state.act
        ? { kind: state.act.kind, spotId: state.act.spotId, t: state.act.t, travel: state.act.travel, pull: state.act.pull }
        : null,
      shoes: state.shoes ? { ...state.shoes } : null,
      round: state.round,
      spots: Object.fromEntries(
        Object.entries(state.spots).map(([id, record]) => [id, { ...record }])
      ),
      quokka: { x: state.quokka.x, y: state.quokka.y },
    }),
    spots: () =>
      SPOTS.map((spot) => ({
        id: spot.id,
        room: spot.room,
        label: spot.label,
        rect: spot.rect,
        needs: spot.needs ?? null,
        kind: spot.kind ?? null,
        role: spot.role,
        special: spot.special ?? null,
      })),
    start,
    moveRoom,
    pickTool,
    clickSpot: (id) => {
      const spot = spotOf(id);
      if (!spot) return;
      if (state.room !== spot.room) return;
      handleDown(spot.rect.x + spot.rect.w / 2, spot.rect.y + spot.rect.h / 2);
    },
    clickAt: (x, y) => handleDown(x, y),
    dig: () => {
      const spot = spotOf(state.act?.spotId);
      if (!spot) return;
      if (state.act.kind === 'open') {
        state.act = null;
        completeOpen(spot);
      } else if (state.act.kind === 'pick') {
        pickZone(spot, state.round[spot.id]?.zone ?? 0);
      } else {
        completeDig(state.act);
      }
    },
    open: (id) => {
      const spot = spotOf(id);
      if (!spot) return;
      if (!state.spots[id].opened) {
        state.act = { kind: 'open', spotId: id, t: 0, dur: OPEN_TIME };
        state.act.t = OPEN_TIME;
        completeOpen(spot);
      }
      state.act = null;
      if (!state.spots[id].done && spot.stages > 1) {
        state.act = {
          kind: spot.kind === 'tap' ? 'dig' : spot.kind,
          spotId: id,
          t: 0,
          dur: DIG_TIME,
          travel: 0,
          pull: 0,
          cells: new Set(),
        };
      }
    },
    chooseShoes,
    door: startDoor,
    setTime: (seconds) => {
      state.time = seconds;
    },
    setTool: (id, owned = true) => {
      state.tools[id] = owned;
      state.tool = owned ? id : null;
    },
    addFound: (id) => {
      state.found.add(id);
    },
    finishWin,
    finishFail,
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
