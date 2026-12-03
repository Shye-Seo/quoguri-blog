/**
 * 검사 결과 한 건의 모양
 * ======================
 * sev  P0(발행 차단) · P1(고칠 것) · P2(알아 둘 것)
 * axis design | seo | style  — 화면의 3중 검사 축
 */
export const SEV = { P0: 'P0', P1: 'P1', P2: 'P2' };
export const SEV_ORDER = { P0: 0, P1: 1, P2: 2 };

export function finding(sev, code, meta, { n = null, message = '', hint = '', lines = [], count = 1 }) {
  return {
    sev,
    code,
    axis: meta.axis,
    file: meta.file,
    line: n,
    lines,
    count,
    message,
    hint,
  };
}

export const sortFindings = (findings) =>
  [...findings].sort(
    (a, b) =>
      SEV_ORDER[a.sev] - SEV_ORDER[b.sev] ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code),
  );

export const countBySeverity = (findings) =>
  findings.reduce(
    (acc, item) => {
      acc[item.sev] = (acc[item.sev] ?? 0) + 1;
      return acc;
    },
    { P0: 0, P1: 0, P2: 0 },
  );

/** 축별 점수 — P0는 크게, P2는 조금만 깎습니다. (100점 만점) */
export function scoreAxis(findings, axis) {
  const mine = findings.filter((item) => item.axis === axis);
  const counts = countBySeverity(mine);
  const score = 100 - counts.P0 * 30 - counts.P1 * 6 - counts.P2 * 2;
  return Math.max(0, Math.min(100, score));
}

export const AXES = [
  { key: 'design', label: '구조·디자인' },
  { key: 'seo', label: 'SEO·GEO' },
  { key: 'style', label: '문체' },
];
