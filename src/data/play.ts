/**
 * 쿼구리 미니 게임 목록
 * ==========================================================
 * /play/ 허브와 /game/ 전시관의 '새 게임' 띠가 이 배열 하나를 함께 씁니다.
 *
 *   route      — 실제 주소 (새 게임은 /play/, 먼저 만든 두 게임은 /game/)
 *   pageFile   — 페이지 파일이 있는지 확인해 '준비 중' 표시를 정합니다
 *   thumbPath  — public/ 아래 썸네일 경로
 *   isNew      — 새로 만든 게임(NEW 배지 + /game/ 전시관 상단 띠)
 */
export interface PlayGame {
  slug: string;
  route: string;
  pageFile: string;
  thumbPath: string;
  emoji: string;
  title: string;
  summary: string;
  tag: string;
  accent: string;
  isNew: boolean;
}

export const playGames: PlayGame[] = [
  {
    slug: 'outing',
    route: '/play/outing/',
    pageFile: 'src/pages/play/outing.astro',
    thumbPath: 'game-assets/new-games/outing/bg-thumb.jpg',
    emoji: '🧳',
    title: '쿼구리의 외출준비',
    summary: '100초 안에 방을 뒤져 다섯 가지 소지품을 찾는 픽셀 방탈출.',
    tag: '방탈출 · 타임어택',
    accent: '#C79A48',
    isNew: true,
  },
  {
    slug: 'potion',
    route: '/play/potion/',
    pageFile: 'src/pages/play/potion.astro',
    thumbPath: 'game-assets/new-games/potion/lab-bg-thumb.jpg',
    emoji: '🧪',
    title: '쿼구리의 마법 시약 연구소',
    summary: '레시피 노트대로 물약과 가루 세 개를 넣어 변신 도감 12종을 모으는 퍼즐.',
    tag: '퍼즐 · 수집',
    accent: '#9A7BD6',
    isNew: true,
  },
  {
    slug: 'snack',
    route: '/play/snack/',
    pageFile: 'src/pages/play/snack.astro',
    thumbPath: 'game-assets/new-games/snack/classroom-bg-thumb.jpg',
    emoji: '🤫',
    title: '몰래 귤까먹기 대작전',
    summary: '수업 시간에 몰래 귤을 까먹으며 선생님의 눈치를 보는 잠입 게임.',
    tag: '잠입 · 순발력',
    accent: '#E08A3C',
    isNew: true,
  },
  {
    slug: 'tangerine-rush',
    route: '/game/tangerine-rush/',
    pageFile: 'src/pages/game/tangerine-rush.astro',
    thumbPath: 'game-assets/orchard-bg-thumb.jpg',
    emoji: '🍊',
    title: '쿼구리 귤 받기',
    summary: '60초 동안 귤을 받고, 뛰고, 대시하며 꼬마 악마 귤 대왕까지 물리치는 아케이드.',
    tag: '아케이드 · 보스전',
    accent: '#E0A75E',
    isNew: false,
  },
  {
    slug: 'quoguri-snack-shop',
    route: '/game/quoguri-snack-shop/',
    pageFile: 'src/pages/game/quoguri-snack-shop.astro',
    thumbPath: 'game-assets/shop-bg-thumb.jpg',
    emoji: '🍽️',
    title: '쿼구리 간식 가게',
    summary: '주문표대로 재료를 올리고 불 조절 타이밍을 맞춰 내는 타이쿤 게임.',
    tag: '타이쿤 · 타이밍',
    accent: '#E9A088',
    isNew: false,
  },
];

/** 새로 만든 게임만 (NEW 배지·/game/ 상단 띠) */
export const newGames = playGames.filter((game) => game.isNew);
