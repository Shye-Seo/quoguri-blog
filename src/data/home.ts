/**
 * 홈 편집 목록
 * ==========================================================
 * 홈은 조회수 데이터를 아직 붙이지 않았습니다. 그래서 '인기'와
 * '지금 읽으면 좋은'은 숫자가 아니라 운영자가 직접 고른 순서입니다.
 * 글을 내리거나 주소(id)를 바꾸면 여기서도 같이 고쳐 주세요.
 * 목록에 없는 글이어도 홈의 최신 포스팅에는 자동으로 나옵니다.
 */

/** 오른쪽 기둥 — 인기 포스팅 TOP 5 (다시 읽히는 순서) */
export const popularSlugs = [
  'isa-us-index-etf-guide',
  'claude-code-capcut-reels-workflow',
  'notion-embed-widget-dashboard',
  'telecom-subscription-cost-audit',
  'pickle-review',
  /* 위 다섯 편 중 하나가 오늘의 히어로로 올라가면 이 글이 빈자리를 채웁니다. */
  'used-digicam-checklist',
];

/** 가운데 아래 — 지금 읽으면 좋은 3편 (앞의 글은 히어로·인기 목록과 겹치면 건너뜁니다) */
export const pickSlugs = [
  'pickle-review',
  'used-digicam-checklist',
  'beauty-review-criteria',
  'beotimmok-vs-didimdol-busan',
  'busan-new-apartment-safety-margin-2026',
  'ai-prompt-structure',
];
