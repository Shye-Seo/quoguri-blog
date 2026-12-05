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
    summary: '성질 힌트로 시약 세 개를 고르고 불 세기·휘젓기까지 마쳐 변신 도감 12종을 모으는 퍼즐.',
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
    slug: 'shutter',
    route: '/play/shutter/',
    pageFile: 'src/pages/play/shutter.astro',
    thumbPath: 'game-assets/original/shutter/thumb.jpg',
    emoji: '📸',
    title: '빈티지 디카 셔터찬스',
    summary: '영도 흰여울길 노을 골목에서 갈매기·물고기·돛단배·풍선·나비 다섯 피사체를 담는 75초 포토 게임.',
    tag: '포토 · 타이밍',
    accent: '#DC8A5C',
    isNew: true,
  },
  {
    slug: 'teahouse',
    route: '/play/teahouse/',
    pageFile: 'src/pages/play/teahouse.astro',
    thumbPath: 'game-assets/original/teahouse/thumb.jpg',
    emoji: '🍵',
    title: '쿼구리의 심야 찻집',
    summary: '찻집 손님 둘의 주문을 보고 유자·말차·생강 차를 내는 2분 타이쿤.',
    tag: '타이쿤 · 순발력',
    accent: '#6F8A5E',
    isNew: true,
  },
  {
    slug: 'packing',
    route: '/play/packing/',
    pageFile: 'src/pages/play/packing.astro',
    thumbPath: 'game-assets/original/packing/thumb.jpg',
    emoji: '🧳',
    title: '캐리어 테트리스',
    summary: '90초 안에 짐 열두 개를 6×4 칸 캐리어에 빈틈없이 채우는 퍼즐.',
    tag: '퍼즐 · 배치',
    accent: '#6FA98C',
    isNew: true,
  },
  {
    slug: 'postcard',
    route: '/play/postcard/',
    pageFile: 'src/pages/play/postcard.astro',
    thumbPath: 'game-assets/original/postcard/thumb.jpg',
    emoji: '📮',
    title: '제주 엽서 배달부',
    summary: '제주 해안도로를 달리며 우체통 여섯 곳에 엽서 다섯 장을 배달하는 78초 타이밍 게임.',
    tag: '타이밍 · 수집',
    accent: '#E0B23C',
    isNew: true,
  },
  {
    slug: 'market',
    route: '/play/market/',
    pageFile: 'src/pages/play/market.astro',
    thumbPath: 'game-assets/original/market/thumb.jpg',
    emoji: '🧺',
    title: '빈티지 마켓 흥정왕',
    summary: '손님 여섯 명 안에 흥정 세 건을 성사시키는 값 흥정 게임.',
    tag: '경영 · 흥정',
    accent: '#CE8663',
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
