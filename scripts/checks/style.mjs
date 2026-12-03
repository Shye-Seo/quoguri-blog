/**
 * 3중 검사 ③ 문체 — 사람 말투 / AI 작대기
 * =========================================
 * 승혜 님이 11-30에 정리한 기준을 규칙으로 옮겼습니다.
 *   · 제목·본문에 AI식 대시(—)를 쓰지 않는다 (표에서 빈칸을 뜻하는 — 는 예외)
 *   · `-닷` `-슴다` 같은 블로그체를 쓰지 않는다 (~해요 / ~입니다로)
 *   · 상투적인 AI 문장("알아보겠습니다", "~의 세계로", "총정리")을 쓰지 않는다
 *   · 없는 과장("완벽한", "최고의", "압도적")은 쓰지 않는다
 *
 * 한 줄에서 기호를 인용한 경우(인라인 코드·따옴표 안·인용 블록)는 걸러 냅니다.
 */

import { isQuoted, splitSentences, withoutInlineCode } from '../lib/post.mjs';
import { SEV, finding } from '../lib/finding.mjs';

const META = { axis: 'style' };

const EM_DASH = /\u2014/g; // —
const EN_DASH = /\u2013/g; // –
const DASH_ONLY_CELL = /^[-–—]+$/;

const SLOP_ENDINGS = [
  { re: /[가-힣]닷(?=[\s.,!?~"'”’)\]}]|$)/g, label: '-닷' },
  { re: /[가-힣]슴다(?=[\s.,!?~"'”’)\]}]|$)/g, label: '-슴다' },
  { re: /[가-힣]슴디다/g, label: '-슴디다' },
  { re: /[가-힣]함다(?=[\s.,!?~"'”’)\]}]|$)/g, label: '-함다' },
];

const AI_CLICHES = [
  { re: /의\s*세계로/g, label: '"~의 세계로"' },
  { re: /(알아보|살펴보|짚어보)(겠|볼게|볼까)/g, label: '"알아보겠습니다"류 안내 문장' },
  { re: /지금부터\s*(알아|살펴|시작)/g, label: '"지금부터 ~"' },
  { re: /한\s*번에\s*(정리|끝내|해결)/g, label: '"한 번에 정리"' },
  { re: /(총정리|완벽\s*가이드|꿀팁\s*대방출|놓치지\s*마세요|필독)/g, label: '"총정리·필독"류 문구' },
  { re: /(이|본)\s*(글|포스팅)에서는/g, label: '"이 글에서는"' },
  { re: /(다양한|폭넓은)\s*(방법|정보|기능|경험|혜택)/g, label: '"다양한/폭넓은" 수식' },
  { re: /시사하는\s*바가/g, label: '"시사하는 바"' },
  { re: /결론적으로\s*말하자면/g, label: '"결론적으로 말하자면"' },
  { re: /도움이\s*(되셨|되었)/g, label: '"도움이 되셨다면"' },
  { re: /궁금한\s*점은\s*(댓글|언제든|문의)/g, label: '댓글 유도 상투구' },
  { re: /(그럼|자,)\s*이제\s*(시작|알아)/g, label: '"자, 이제 시작"' },
];

const HYPE = /(완벽한|완벽하게|최고의|유일한|끝판왕|역대급|미친\s*(성능|가성비|퀄리티)|세상에서\s*제일|국내\s*최초)/g;

/** 따옴표·백틱 안쪽인지 (인용한 예시는 세지 않습니다) */
function insideQuotes(line, index) {
  const before = line.slice(0, index);
  const doubles = (before.match(/"/g) || []).length;
  const singles = (before.match(/'/g) || []).length;
  const ticks = (before.match(/`/g) || []).length;
  return doubles % 2 === 1 || singles % 2 === 1 || ticks % 2 === 1;
}

function collectMatches(lines, re, { skipQuoted = true } = {}) {  const hits = [];
  for (const { n, text } of lines) {
    const clean = withoutInlineCode(text);
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(clean))) {
      if (skipQuoted && insideQuotes(clean, match.index)) continue;
      const start = Math.max(0, match.index - 18);
      const end = Math.min(clean.length, match.index + match[0].length + 18);
      hits.push({ n, sample: clean.slice(start, end).trim() });
    }
  }
  return hits;
}

/** 사진 문법(![설명](주소))은 감탄부호로 세지 않습니다. */
function bangCountOf(text) {
  const clean = withoutInlineCode(text).replace(/!\[/g, '[');
  return (clean.match(/!/g) || []).length;
}

export function runStyleCheck(post) {
  const out = [];
  const file = post.file;

  /* ── P0 · AI식 대시 ─────────────────────────────────── */
  const dashLines = [];
  const metaDash = [];
  const fmData = post.frontmatter.data;

  for (const key of ['title', 'description', 'seoTitle', 'coverAlt']) {
    const value = fmData[key];
    if (typeof value === 'string' && EM_DASH.test(value)) {
      EM_DASH.lastIndex = 0;
      const lineNo = post.lines.findIndex((line) => new RegExp(`^${key}\\s*:`).test(line)) + 1;
      metaDash.push({ field: key, n: lineNo || 1, value });
    }
    EM_DASH.lastIndex = 0;
  }

  for (const { n, text } of post.prose) {
    const clean = withoutInlineCode(text);
    EM_DASH.lastIndex = 0;
    if (EM_DASH.test(clean)) dashLines.push({ n, sample: clean.trim().slice(0, 60) });
    EM_DASH.lastIndex = 0;
  }
  for (const heading of post.headings) {
    const clean = withoutInlineCode(heading.text);
    EM_DASH.lastIndex = 0;
    if (EM_DASH.test(clean)) dashLines.push({ n: heading.n, sample: clean });
    EM_DASH.lastIndex = 0;
  }
  // 표: 빈칸 표기(—)만 있는 칸은 제외하고, 문장 속 대시만 셉니다.
  for (const table of post.tables) {
    for (const row of table.rows) {
      const hasRealDash = row.cells.some((cell) => {
        const stripped = cell.replace(/[*`\s]/g, '');
        if (!stripped || DASH_ONLY_CELL.test(stripped)) return false;
        return /[\u2014\u2013]/.test(stripped);
      });
      if (hasRealDash) dashLines.push({ n: row.n, sample: row.text.trim().slice(0, 60) });
    }
  }

  if (metaDash.length) {
    out.push(
      finding(SEV.P0, 'style.em-dash.meta', META, {
        n: metaDash[0].n,
        count: metaDash.length,
        message: `제목·소개글에 AI식 대시(—)가 있어요 (${metaDash.map((item) => item.field).join(', ')})`,
        hint: '검색결과에서 뒤쪽 키워드가 잘리고 생성형 글처럼 읽혀요. 쉼표로 끊어 주세요.',
        lines: metaDash.map((item) => item.n),
      }),
    );
  }
  if (dashLines.length) {
    out.push(
      finding(SEV.P0, 'style.em-dash', META, {
        n: dashLines[0].n,
        count: dashLines.length,
        message: `본문에 AI식 대시(—)가 ${dashLines.length}곳 있어요`,
        hint: '문장을 둘로 끊거나 쉼표로 바꿔 주세요. 표에서 빈칸을 뜻하는 — 는 그대로 둬도 돼요.',
        lines: dashLines.map((item) => item.n).slice(0, 20),
      }),
    );
  }

  /* ── P0 · 블로그체 말투 ─────────────────────────────── */
  const slopHits = [];
  for (const rule of SLOP_ENDINGS) {
    for (const hit of collectMatches([...post.prose, ...post.headings.map((h) => ({ n: h.n, text: h.text }))], rule.re)) {
      slopHits.push({ ...hit, label: rule.label });
    }
  }
  if (slopHits.length) {
    out.push(
      finding(SEV.P0, 'style.slop-ending', META, {
        n: slopHits[0].n,
        count: slopHits.length,
        message: `${slopHits[0].label} 말투가 ${slopHits.length}곳 있어요`,
        hint: '승혜 님 블로그 문체는 ~해요 / ~입니다예요. -닷, -슴다로 끝내지 않아요.',
        lines: slopHits.map((hit) => hit.n),
      }),
    );
  }

  /* ── P1 · 상투적 AI 문장 ────────────────────────────── */
  const clicheHits = [];
  for (const rule of AI_CLICHES) {
    for (const hit of collectMatches(post.prose, rule.re)) clicheHits.push({ ...hit, label: rule.label });
  }
  if (clicheHits.length) {
    const labels = [...new Set(clicheHits.map((hit) => hit.label))];
    out.push(
      finding(SEV.P1, 'style.ai-cliche', META, {
        n: clicheHits[0].n,
        count: clicheHits.length,
        message: `AI가 즐겨 쓰는 문장이 ${clicheHits.length}곳 (${labels.join(', ')})`,
        hint: '그 문장을 지우고 바로 본론으로 가도 대개 말이 통해요.',
        lines: clicheHits.map((hit) => hit.n),
      }),
    );
  }

  /* ── P1 · 과장 어휘 ─────────────────────────────────── */
  const hypeHits = [];
  for (const { n, text } of post.prose) {
    const clean = withoutInlineCode(text);
    if (isQuoted(text)) continue;
    HYPE.lastIndex = 0;
    let match;
    while ((match = HYPE.exec(clean))) {
      if (insideQuotes(clean, match.index)) continue;
      hypeHits.push({ n, word: match[0] });
    }
  }
  if (hypeHits.length) {
    const words = [...new Set(hypeHits.map((hit) => hit.word))];
    out.push(
      finding(SEV.P1, 'style.hype', META, {
        n: hypeHits[0].n,
        count: hypeHits.length,
        message: `과장 어휘 ${hypeHits.length}곳 (${words.join(', ')})`,
        hint: '숫자나 조건으로 바꿔 주세요. "완벽한" 대신 "3개월 써도 흠집이 없었어요"처럼요.',
        lines: hypeHits.map((hit) => hit.n),
      }),
    );
  }

  /* ── P1 · 감탄부호 ──────────────────────────────────── */
  const bangs = post.prose.filter(({ text }) => !isQuoted(text) && bangCountOf(text) > 0);
  const bangCount = bangs.reduce((sum, { text }) => sum + bangCountOf(text), 0);
  if (bangCount >= 3) {
    out.push(
      finding(SEV.P1, 'style.exclamation', META, {
        n: bangs[0].n,
        count: bangCount,
        message: `감탄부호(!)가 ${bangCount}개예요`,
        hint: '한 글에 두 개를 넘기면 광고 문구처럼 읽혀요.',
        lines: bangs.map((item) => item.n),
      }),
    );
  }

  /* ── P2 · 긴 문장 ───────────────────────────────────── */
  const longSentences = [];
  for (const { n, text } of post.prose) {
    for (const sentence of splitSentences(withoutInlineCode(text))) {
      if (sentence.length >= 110) longSentences.push({ n, sentence });
    }
  }
  if (longSentences.length) {
    out.push(
      finding(SEV.P2, 'style.long-sentence', META, {
        n: longSentences[0].n,
        count: longSentences.length,
        message: `110자를 넘는 문장이 ${longSentences.length}개예요`,
        hint: '모바일에서 한 문단이 화면을 넘어가요. 가운데서 한 번 끊어 주세요.',
        lines: longSentences.map((item) => item.n).slice(0, 10),
      }),
    );
  }

  /* ── P2 · 높임말 섞임 ───────────────────────────────── */
  let formal = 0;
  let casual = 0;
  for (const { text } of post.prose) {
    for (const sentence of splitSentences(withoutInlineCode(text))) {
      if (sentence.length < 8) continue;
      if (/(습니다|ㅂ니다|입니다)[.!?]?$/.test(sentence.trim())) formal += 1;
      else if (/(요|죠|네요)[.!?]?$/.test(sentence.trim())) casual += 1;
    }
  }
  if (formal >= 8 && casual >= 8) {
    const ratio = Math.min(formal, casual) / (formal + casual);
    if (ratio >= 0.25) {
      out.push(
        finding(SEV.P2, 'style.politeness-mixed', META, {
          n: null,
          message: `'~습니다'(${formal}문장)와 '~해요'(${casual}문장)가 섞여 있어요`,
          hint: '한 글 안에서는 한쪽으로 통일하는 편이 읽기 편해요.',
        }),
      );
    }
  }

  /* ── P2 · 겹공백 ────────────────────────────────────── */
  const doubles = post.prose.filter(({ text }) => /\S {2,}\S/.test(text));
  if (doubles.length) {
    out.push(
      finding(SEV.P2, 'style.double-space', META, {
        n: doubles[0].n,
        count: doubles.length,
        message: `글자 사이 공백이 두 칸 이상인 줄이 ${doubles.length}개예요`,
        hint: '문장부호 뒤 공백은 한 칸이면 충분해요.',
        lines: doubles.map((item) => item.n).slice(0, 10),
      }),
    );
  }

  /* ── P2 · 붙임표 대신 en dash ───────────────────────── */
  const enDash = collectMatches(post.prose, EN_DASH);
  if (enDash.length) {
    out.push(
      finding(SEV.P2, 'style.en-dash', META, {
        n: enDash[0].n,
        count: enDash.length,
        message: `범위가 아닌 곳에 en dash(–)가 ${enDash.length}곳 있어요`,
        hint: '숫자 범위(2026–2027)가 아니라면 쉼표나 마침표로 바꿔 주세요.',
        lines: enDash.map((hit) => hit.n),
      }),
    );
  }

  return out;
}
