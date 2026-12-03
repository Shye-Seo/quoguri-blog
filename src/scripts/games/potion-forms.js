/**
 * 마법 시약 연구소 — 재료와 변신 도감 데이터
 * ==========================================================
 * 게임 스크립트(potion-game.js)와 페이지(potion.astro)가 함께 읽습니다.
 * 도감 카드·레시피 노트·점수 계산이 모두 이 한 곳에서 나옵니다.
 */

/** 솥에 넣는 재료 8가지 — keys는 키보드 1~8 */
export const INGREDIENTS = [
  { id: 'potion-heart', label: '하트 물약', short: '하트', key: '1', color: '#F47DA0', kind: 'potion', file: 'potion-heart.png' },
  { id: 'potion-leaf', label: '잎새 물약', short: '잎새', key: '2', color: '#6FC49B', kind: 'potion', file: 'potion-leaf.png' },
  { id: 'potion-star', label: '별 물약', short: '별', key: '3', color: '#F3B33C', kind: 'potion', file: 'potion-star.png' },
  { id: 'potion-moon', label: '달 물약', short: '달', key: '4', color: '#A98BE0', kind: 'potion', file: 'potion-moon.png' },
  { id: 'powder-rose', label: '장미 가루', short: '장미', key: '5', color: '#E88FA6', kind: 'powder', file: 'powder-rose.png' },
  { id: 'powder-teal', label: '청록 가루', short: '청록', key: '6', color: '#4FBDB4', kind: 'powder', file: 'powder-teal.png' },
  { id: 'powder-gold', label: '황금 가루', short: '황금', key: '7', color: '#E8B03C', kind: 'powder', file: 'powder-gold.png' },
  { id: 'powder-violet', label: '보라 가루', short: '보라', key: '8', color: '#9A6FD8', kind: 'powder', file: 'powder-violet.png' },
];

export const ING = Object.fromEntries(INGREDIENTS.map((item) => [item.id, item]));

/** 정답 조합 — 물약·가루 3가지, 순서까지 맞춰야 합니다. */
export const FORMS = [
  {
    id: 'idol',
    name: '아이돌 쿼카',
    accent: '#F26D95',
    line: '무대 조명이 나를 찾아왔어요',
    recipe: ['potion-heart', 'potion-star', 'powder-gold'],
  },
  {
    id: 'fairy',
    name: '요정 쿼카',
    accent: '#7FC8A9',
    line: '날개가 돋았어요. 가볍다!',
    recipe: ['potion-leaf', 'powder-teal', 'potion-heart'],
  },
  {
    id: 'boss',
    name: '사장님 쿼카',
    accent: '#7E8FA6',
    line: '회의는 3시, 보고서는 오늘까지',
    recipe: ['powder-gold', 'potion-moon', 'powder-rose'],
  },
  {
    id: 'wizard',
    name: '마법사 쿼카',
    accent: '#9A7BD6',
    line: '이 정도면 3단계 마법사',
    recipe: ['potion-moon', 'powder-violet', 'potion-star'],
  },
  {
    id: 'rainbow',
    name: '무지개 쿼카',
    accent: '#E9A088',
    line: '머리부터 발끝까지 일곱 빛',
    recipe: ['potion-heart', 'potion-leaf', 'potion-moon'],
  },
  {
    id: 'star',
    name: '별빛 쿼카',
    accent: '#E5B23C',
    line: '밤하늘을 잠깐 빌려 왔어요',
    recipe: ['potion-star', 'powder-gold', 'powder-teal'],
  },
];

/** 실패 변신 6종 — 틀리면 이 중 하나가 됩니다. */
export const FAILS = [
  { id: 'bald', name: '대머리 쿼카', accent: '#D9B78C', line: '머리카락이 증발했습니다' },
  { id: 'tangerine', name: '귤머리 쿼카', accent: '#F89A4B', line: '왜 하필 귤이...' },
  { id: 'tongue', name: '메롱 쿼카', accent: '#DD6E82', line: '맛이 아주 이상합니다' },
  { id: 'pudding', name: '푸딩 쿼카', accent: '#F2C879', line: '몸이 말랑말랑해졌어요' },
  { id: 'tears', name: '눈물바다 쿼카', accent: '#8FBEDC', line: '너무 매웠어요' },
  { id: 'crackCrown', name: '왕관 터진 쿼카', accent: '#B99A64', line: '왕관이 두 조각 났어요' },
];

/** 도감 12칸 — 성공 6 + 실패 6 */
export const BOOK = [
  ...FORMS.map((form) => ({
    id: form.id,
    name: form.name,
    accent: form.accent,
    grade: 'success',
    line: form.line,
    recipe: form.recipe,
  })),
  ...FAILS.map((fail) => ({ id: fail.id, name: fail.name, accent: fail.accent, grade: 'fail', line: fail.line })),
];

export const BOOK_BY_ID = Object.fromEntries(BOOK.map((entry) => [entry.id, entry]));
