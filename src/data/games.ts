/**
 * 게임 전시관 데이터
 * ==========================================================
 * 새 게임을 만들면 이 배열에 한 칸만 추가하면 됩니다.
 *   - /game/ 전시 페이지의 쇼케이스 카드
 *   - 홈 하단의 게임 미리보기
 *   - 사이트맵·구조화 데이터
 * 가 한 번에 따라 늘어납니다. (페이지는 src/pages/game/<slug>.astro 로 만듭니다)
 */

export interface GameEntry {
  /** 주소 조각 — /game/<slug>/ */
  slug: string;
  /** 게임 이름 */
  title: string;
  /** 한 줄 소개 */
  summary: string;
  /** 특징 목록 (쇼케이스 카드의 불릿) */
  features: string[];
  /** 카드 아래 작은 안내 문구 */
  note: string;
  /** 카드 왼쪽 미리보기 그림 종류 — src/components/game/GamePreview.astro */
  preview: 'shop' | 'tangerine';
  /** NEW 배지 표시 */
  isNew: boolean;
  /** 정렬용 — 작을수록 위 */
  order: number;
  /** 카드 포인트 색 */
  accent: string;
  /** 플레이 버튼 문구 */
  cta: string;
  /** 게임 페이지 상단의 짧은 안내 */
  intro: string;
  /** 게임 페이지에서 알려 줄 조작 방법 */
  controls: string[];
  /** 카드에 붙는 짧은 설명 칩 */
  chips: string[];
  /** 태그 (구조화 데이터·필터에 사용) */
  tags: string[];
}

export const games: GameEntry[] = [
  {
    slug: 'quoguri-snack-shop',
    title: '쿼구리 간식 가게',
    summary: '주문표대로 재료를 올리고 불 조절 타이밍을 맞춰 내는 타이쿤 게임이에요.',
    features: [
      '귤·생크림·말차·딸기·버터·초코, 주문표 순서대로 조리해요',
      '불 조절 게이지가 초록 구간일 때 멈추면 완벽한 한 접시',
      '콤보가 쌓이면 피버 타임, 손님이 네 명 지날 때마다 난이도가 올라가요',
      '실수하면 셰프가 당황하고 손님은 기다리다 지쳐요. 반응이 다 보여요',
    ],
    note: '로그인 없이 바로 · 재료 단추·숫자 키·스페이스 · 휴대폰 탭 지원',
    preview: 'shop',
    isNew: true,
    order: 1,
    accent: '#E9A088',
    cta: '영업 시작하기',
    intro:
      '주문표에 적힌 재료를 순서대로 올리고, 불 조절 게이지가 초록일 때 멈춰요. 손님이 기다리는 동안에요.',
    controls: [
      '재료 병을 누르거나 1~6 숫자 키로 올려요',
      '마지막에 게이지가 초록 구간일 때 스페이스나 화면 탭으로 멈춰요',
      'P로 일시정지, M으로 소리를 꺼요. 기록은 이 브라우저에만 저장돼요',
    ],
    chips: ['타이쿤', '타이밍', '콤보'],
    tags: ['타이쿤', '타이밍 액션', '캐주얼'],
  },
  {
    slug: 'tangerine-rush',
    title: '쿼구리 귤 받기',
    summary: '60초 동안 귤을 받고, 뛰고, 대시하며 꼬마 악마 귤 대왕까지 물리치는 아케이드예요.',
    features: [
      '이동·점프·대시로 귤은 받고 굴러오는 폭탄은 넘어요',
      '황금귤 피버 · 자석 · 스피드업 · 하트 회복 아이템',
      '폭탄·썩은 귤·돌풍을 피하며 콤보 배수를 쌓아요',
      '18초·36초 귤 러시, 46초 꼬마 악마 귤 대왕 보스전',
    ],
    note: '로그인 없이 바로 · 화살표·드래그·화면 버튼 모두 지원',
    preview: 'tangerine',
    isNew: true,
    order: 2,
    accent: '#E0A75E',
    cta: '귤 받으러 가기',
    intro: '귤이 쏟아지는 60초예요. 귤은 받고 폭탄은 피하고, 마지막에는 대왕이 내려와요.',
    controls: [
      '← → 또는 화면을 끌어서 이동하고, 스페이스로 점프해요',
      'Shift나 대시 단추로 잠깐 빨라지며 폭탄을 지나갈 수 있어요',
      '시작과 다시 하기는 스페이스로도 돼요. 최고 기록은 이 브라우저에만 저장돼요',
    ],
    chips: ['아케이드', '보스전', '기록'],
    tags: ['아케이드', '캐주얼', '보스전'],
  },
];

/** order 순으로 정렬한 목록 */
export const gameList = [...games].sort((a, b) => a.order - b.order);

/** 주소로 게임 하나 찾기 */
export const gameBySlug = (slug: string) => gameList.find((game) => game.slug === slug);
