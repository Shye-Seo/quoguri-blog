/**
 * 마법 시약 연구소 v2 — 시약 16종 · 변신 12종 · 성질 힌트 데이터
 * ==========================================================
 * 게임 스크립트(potion-game.js)와 페이지(potion.astro)가 함께 읽습니다.
 *
 *  · 시약(POTIONS) 16종 — upgrade-v1/sheet-potions-16.png 에서 1:1 로 잘라 낸 그림을 씁니다
 *  · 변신(FORMS) 8종 + 반변신·실패·보너스 4종 = 도감 12칸 (sheet-quokkas-12.png)
 *  · 노트에는 이름 대신 '성질'이 적히고, 난이도가 오르면 힌트가 줄어듭니다
 *  · 도감 저장 키는 예전 그대로(quoguri-potion-book-v1)라 기존 기록이 살아 있습니다
 */

/* ── 시약 16종 ───────────────────────────────────────────── */

/**
 * prop  — 노트에 적히는 성질(이름 대신)
 * dir   — 난이도 3에서 쓰는 방향 힌트(계열)
 * edible— 잘못 넣었을 때 제빵사 보너스가 나오는 '먹을 수 있는' 재료
 */
export const POTIONS = [
  { id: 'heart-ruby', name: '하트 루비', short: '루비', color: '#D8415A', dir: '붉은 계열', prop: '붉게 굳은 하트 모양 결정', look: '하트 유리 접시에 담긴 붉은 수정', edible: false },
  { id: 'rose-petal-flask', name: '장미 꽃잎 술', short: '장미', color: '#E88FA6', dir: '분홍 계열', prop: '분홍 꽃잎을 술병에 담은 것', look: '분홍 꽃잎이 가득한 홀쭉한 병', edible: true },
  { id: 'flame-syrup', name: '불꽃 시럽', short: '불꽃', color: '#E4572E', dir: '붉은 계열', prop: '주홍빛으로 졸인 시럽', look: '주홍 액체가 밝게 빛나는 병', edible: false },
  { id: 'pearl-powder', name: '진주 가루', short: '진주', color: '#E9A6C0', dir: '분홍 계열', prop: '분홍 가루 속에 잠긴 진주', look: '넓은 단지에 담긴 분홍 가루', edible: false },
  { id: 'starlight-powder', name: '별빛 가루', short: '별빛', color: '#F3B33C', dir: '노란 계열', prop: '금빛 별이 부서진 가루', look: '별 모양 반짝이가 뜬 병', edible: false },
  { id: 'honey-pot', name: '황금 꿀단지', short: '꿀', color: '#E8A22C', dir: '노란 계열', prop: '호박빛으로 졸인 꿀', look: '주걱을 꽂아 둔 둥근 항아리', edible: true },
  { id: 'lemon-peel', name: '레몬 껍질', short: '레몬', color: '#E8C33C', dir: '노란 계열', prop: '노랗게 비틀린 껍질 조각', look: '껍질이 둥글게 감긴 홀쭉한 병', edible: true },
  { id: 'sunflower-pollen', name: '해바라기 꽃가루', short: '꽃가루', color: '#D9A62E', dir: '노란 계열', prop: '해바라기 꽃가루를 담은 단지', look: '꽃 한 송이가 들어 있는 넓은 단지', edible: true },
  { id: 'dried-leaf', name: '말린 잎새', short: '잎새', color: '#6E9E4E', dir: '초록 계열', prop: '초록 잎을 말려 담은 병', look: '잎이 세로로 차곡찬 홀쭉한 병', edible: false },
  { id: 'moss-spore-jar', name: '숲이끼 포자', short: '이끼', color: '#4E7A3A', dir: '초록 계열', prop: '축축한 이끼와 포자', look: '뚜껑까지 이끼가 낀 둥근 단지', edible: false },
  { id: 'mint-crystal', name: '민트 결정', short: '민트', color: '#4FBDB4', dir: '청록 계열', prop: '청록으로 쪼개진 결정', look: '각진 유리병에 든 청록 결정', edible: false },
  { id: 'clover-bottle', name: '세잎 클로버', short: '클로버', color: '#5FA84E', dir: '초록 계열', prop: '세잎 클로버를 우려 낸 병', look: '동그란 병에 뜬 세잎 잎사귀', edible: true },
  { id: 'crescent-dew', name: '달빛 이슬', short: '이슬', color: '#5F8FD8', dir: '파란 계열', prop: '푸른 달을 닮은 이슬', look: '푸른 액체에 달이 뜬 병', edible: false },
  { id: 'teal-salt', name: '청록 소금', short: '소금', color: '#4FA8A0', dir: '청록 계열', prop: '청록 소금을 수저로 담은 단지', look: '수저가 꽂힌 넓은 단지', edible: false },
  { id: 'midnight-mist', name: '밤안개 구슬', short: '안개', color: '#8B5FC9', dir: '보라 계열', prop: '한밤의 안개가 도는 구슬', look: '보라 소용돌이가 도는 둥근 병', edible: false },
  { id: 'lavender-drop', name: '라벤더 방울', short: '라벤더', color: '#9A6FD8', dir: '보라 계열', prop: '보랏빛을 한 방울씩 떨어뜨리는 병', look: '스포이트가 달린 작은 병', edible: false },
];

export const ING = Object.fromEntries(POTIONS.map((item) => [item.id, item]));

/** 시약 그림 경로 — public/game-assets/potion-v2/ */
export const potionImage = (id) => `game-assets/potion-v2/potion-${id}.png`;

/* ── 변신 8종 (정답 조합) ───────────────────────────────── */

/**
 * grade — grand(대성공 계열 4종) · success(성공 계열 4종)
 * recipe — 순서까지 맞춰야 합니다
 */
export const FORMS = [
  {
    id: 'idol',
    name: '아이돌 쿼카',
    order: '무대 위 아이돌',
    grade: 'grand',
    accent: '#F26D95',
    line: '무대 조명이 나를 찾아왔어요',
    recipe: ['starlight-powder', 'rose-petal-flask', 'heart-ruby'],
  },
  {
    id: 'fairy',
    name: '요정 쿼카',
    order: '숲속 요정',
    grade: 'grand',
    accent: '#7FC8A9',
    line: '날개가 돋았어요. 가볍다!',
    recipe: ['clover-bottle', 'mint-crystal', 'dried-leaf'],
  },
  {
    id: 'wizard',
    name: '마법사 쿼카',
    order: '3단계 마법사',
    grade: 'grand',
    accent: '#9A7BD6',
    line: '이 정도면 3단계 마법사',
    recipe: ['midnight-mist', 'starlight-powder', 'lavender-drop'],
  },
  {
    id: 'king',
    name: '대왕 쿼카',
    order: '왕좌의 대왕',
    grade: 'grand',
    accent: '#E8B03C',
    line: '오늘부터 내가 이 나라 왕',
    recipe: ['heart-ruby', 'honey-pot', 'sunflower-pollen'],
  },
  {
    id: 'boss',
    name: '사장님 쿼카',
    order: '회의실 사장님',
    grade: 'success',
    accent: '#7E8FA6',
    line: '회의는 3시, 보고서는 오늘까지',
    recipe: ['pearl-powder', 'lemon-peel', 'lavender-drop'],
  },
  {
    id: 'astronaut',
    name: '우주비행 쿼카',
    order: '궤도 위 우주비행사',
    grade: 'success',
    accent: '#A8B8C8',
    line: '중력이 사라졌어요',
    recipe: ['crescent-dew', 'teal-salt', 'pearl-powder'],
  },
  {
    id: 'pirate',
    name: '해적 쿼카',
    order: '보물을 찾는 해적',
    grade: 'success',
    accent: '#C2554C',
    line: '보물은 내가 먼저 본 거야',
    recipe: ['flame-syrup', 'heart-ruby', 'teal-salt'],
  },
  {
    id: 'detective',
    name: '탐정 쿼카',
    order: '골목의 탐정',
    grade: 'success',
    accent: '#A98457',
    line: '단서는 늘 발밑에 있지',
    recipe: ['dried-leaf', 'moss-spore-jar', 'honey-pot'],
  },
];

export const FORM_BY_ID = Object.fromEntries(FORMS.map((form) => [form.id, form]));

/* ── 실패·반변신·보너스 4종 ─────────────────────────────── */

export const FAILS = [
  { id: 'half-risen', name: '덜 익은 쿼카', grade: 'half', accent: '#B9A88E', line: '옷이 반만 입혀졌어요. 다시 끓여요' },
  { id: 'devil', name: '악마 쿼카', grade: 'fail', accent: '#C4553F', line: '누가 뿔을 달라고 했어요?' },
  { id: 'tangerine-head', name: '귤머리 쿼카', grade: 'fail', accent: '#F89A4B', line: '머리에 귤이 얹혔습니다' },
  { id: 'baker', name: '제빵사 쿼카', grade: 'bonus', accent: '#E9D3A8', line: '먹을 수 있는 것만 넣으면 빵이 돼요' },
];

export const FAIL_BY_ID = Object.fromEntries(FAILS.map((fail) => [fail.id, fail]));

/* ── 도감 12칸 ──────────────────────────────────────────── */

export const BOOK = [
  ...FORMS.map((form) => ({
    id: form.id,
    name: form.name,
    grade: form.grade,
    accent: form.accent,
    line: form.line,
    recipe: form.recipe,
    sprite: `game-assets/potion-v2/quokka-${form.id}.png`,
  })),
  ...FAILS.map((fail) => ({
    id: fail.id,
    name: fail.name,
    grade: fail.grade,
    accent: fail.accent,
    line: fail.line,
    recipe: null,
    sprite: `game-assets/potion-v2/quokka-${fail.id}.png`,
  })),
];

export const BOOK_BY_ID = Object.fromEntries(BOOK.map((entry) => [entry.id, entry]));

/**
 * 예전 도감 키(quoguri-potion-book-v1)에는 지금 없는 id 가 들어 있습니다.
 * 기록을 지우지 않고 가장 비슷한 지금의 변신으로 옮겨 셉니다.
 */
export const LEGACY_BOOK_ALIASES = {
  rainbow: 'fairy',
  star: 'king',
  bald: 'half-risen',
  tangerine: 'tangerine-head',
  tongue: 'devil',
  pudding: 'baker',
  tears: 'half-risen',
  crackCrown: 'king',
};

/** 도감 id 를 지금 id 로 (모르는 id 는 null) */
export function mapBookId(id) {
  if (BOOK_BY_ID[id]) return id;
  const alias = LEGACY_BOOK_ALIASES[id];
  return alias && BOOK_BY_ID[alias] ? alias : null;
}

/* ── 노트의 성질 힌트 ───────────────────────────────────── */

export const HINT_TIERS = [
  { tier: 1, label: '쉬움', rows: ['prop', 'prop', 'prop'], note: '성질 세 줄이 모두 적혀 있어요' },
  { tier: 2, label: '보통', rows: ['prop', 'prop', 'silhouette'], note: '마지막 재료는 그림자만 보여요' },
  { tier: 3, label: '어려움', rows: ['prop', 'dir', 'dir'], note: '첫 재료 말고는 계열만 알려 줘요' },
];

export const tierFor = (round) => (round <= 2 ? 1 : round <= 4 ? 2 : 3);

/**
 * 노트 한 줄에 무엇을 그릴지 알려 줍니다.
 *   { kind: 'prop' | 'dir' | 'silhouette', text, ingredient }
 */
export function hintRow(form, index, tier, revealed = false) {
  const id = form.recipe[index];
  const ingredient = ING[id];
  const spec = HINT_TIERS.find((item) => item.tier === tier) ?? HINT_TIERS[0];
  let kind = spec.rows[index] ?? 'dir';
  if (revealed) kind = 'prop';
  if (kind === 'silhouette') return { kind, text: '그림자만 보여요', ingredient };
  if (kind === 'dir') return { kind, text: ingredient.dir, ingredient };
  return { kind: 'prop', text: ingredient.prop, ingredient };
}

/** 결과 화면에서 "어디가 틀렸는지" 짚어 주는 한 줄 */
export function mismatchLine(form, tray) {
  for (let i = 0; i < 3; i += 1) {
    if (tray[i] !== form.recipe[i]) {
      const want = ING[form.recipe[i]];
      const got = tray[i] ? ING[tray[i]] : null;
      const order = ['첫', '두 번째', '세 번째'][i];
      return got
        ? `${order} 재료가 달라. ${got.name} 대신 ${want.name}였어.`
        : `${order} 재료가 비었어. ${want.name}를 넣어야 해.`;
    }
  }
  return '조합은 맞았어. 불 세기와 휘젓기만 다시 잡아 봐.';
}
