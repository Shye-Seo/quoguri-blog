/**
 * 3중 검사 ①-a 구조 — 마크다운이 실제로 깨지지 않았는지
 * =====================================================
 * 여기서 P0가 나오면 글이 화면에서 깨져 보이거나 빌드가 실패합니다.
 *   · 프론트매터를 못 읽음 / 코드펜스·주석이 안 닫힘
 *   · 표의 칸 수가 머리글과 다름
 *   · 링크 괄호가 안 닫힘 / MDX 컴포넌트 import 누락
 */

import { SEV, finding } from '../lib/finding.mjs';

const META = { axis: 'design' };

const LIST_LINE = /^\s{0,3}([-*+]|\d+\.)\s+\S/;

export function runMarkdownCheck(post) {
  const out = [];

  /* ── P0 · 프론트매터 ────────────────────────────────── */
  if (post.frontmatter.errors.length) {
    out.push(
      finding(SEV.P0, 'md.frontmatter', META, {
        n: 1,
        count: post.frontmatter.errors.length,
        message: `프론트매터를 읽지 못했어요: ${post.frontmatter.errors.slice(0, 3).join(' / ')}`,
        hint: "title·description·pubDate·category가 '키: 값' 형태인지 확인해 주세요.",
      }),
    );
  }

  const keys = [];
  for (let i = 1; i < post.bodyStart - 1; i += 1) {
    const match = /^([A-Za-z0-9_.-]+)\s*:/.exec(post.lines[i]);
    if (!match) continue;
    if (keys.includes(match[1])) {
      out.push(
        finding(SEV.P1, 'md.frontmatter.duplicate-key', META, {
          n: i + 1,
          message: `프론트매터에 같은 키가 두 번 있어요: ${match[1]}`,
          hint: '뒤에 쓴 값만 남아서 의도와 다르게 동작해요.',
        }),
      );
    }
    keys.push(match[1]);
  }

  /* ── P0 · 코드펜스 · 주석 ───────────────────────────── */
  if (post.openFence) {
    out.push(
      finding(SEV.P0, 'md.fence.unclosed', META, {
        n: post.openFence.startLine,
        message: `코드펜스(\`\`\`)가 닫히지 않았어요 (${post.openFence.startLine}번째 줄에서 시작)`,
        hint: '그 아래 글이 전부 코드로 렌더돼요. 펜스를 닫아 주세요.',
      }),
    );
  }
  if (post.openComment) {
    out.push(
      finding(SEV.P0, 'md.comment.unclosed', META, {
        n: post.openComment.startLine,
        message: `HTML 주석(<!--)이 닫히지 않았어요 (${post.openComment.startLine}번째 줄에서 시작)`,
        hint: '-->를 넣어 주세요. 닫히지 않으면 뒤 본문이 화면에 안 보여요.',
      }),
    );
  }

  /* ── P0 · 표 ────────────────────────────────────────── */
  const ragged = [];
  const wide = [];
  const noSep = [];
  for (const table of post.tables) {
    const width = table.header.length;
    if (table.sepMissing) {
      noSep.push(table.startLine);
      continue;
    }
    for (const row of table.body) {
      if (row.cells.length !== width) {
        ragged.push({ n: row.n, got: row.cells.length, want: width });
      }
    }
    if (width > 7) wide.push({ n: table.startLine, width });
  }
  if (ragged.length) {
    out.push(
      finding(SEV.P0, 'md.table.ragged', META, {
        n: ragged[0].n,
        count: ragged.length,
        message: `표 칸 수가 머리글과 달라요 (${ragged[0].n}번째 줄: ${ragged[0].got}칸, 머리글 ${ragged[0].want}칸)`,
        hint: '칸이 모자라면 빈 칸(|  |)을 넣어 맞춰 주세요. 모자란 줄은 오른쪽부터 잘려 보여요.',
        lines: ragged.map((item) => item.n),
      }),
    );
  }
  if (noSep.length) {
    out.push(
      finding(SEV.P1, 'md.table.no-separator', META, {
        n: noSep[0].n,
        count: noSep.length,
        message: `표 구분줄(| --- | --- |)이 없어 표로 안 그려져요`,
        hint: '머리글 바로 아래에 | --- | --- | 줄을 넣어 주세요.',
        lines: noSep,
      }),
    );
  }
  if (wide.length) {
    out.push(
      finding(SEV.P2, 'md.table.wide', META, {
        n: wide[0].n,
        count: wide.length,
        message: `칸이 7개를 넘는 표가 ${wide.length}개 있어요 (${wide[0].width}칸)`,
        hint: '모바일에서는 옆으로 밀어야 해서 읽기 어려워요. 세로 목록으로 바꿔 보세요.',
        lines: wide.map((item) => item.n),
      }),
    );
  }

  /* ── P0 · 링크 괄호 ─────────────────────────────────── */
  if (post.unclosedLinks.length) {
    out.push(
      finding(SEV.P0, 'md.link.unclosed', META, {
        n: post.unclosedLinks[0].n,
        count: post.unclosedLinks.length,
        message: '링크 괄호가 닫히지 않은 줄이 있어요',
        hint: '] ( ) 짝을 맞춰 주세요. 안 맞으면 링크가 글자 그대로 보여요.',
        lines: post.unclosedLinks.map((item) => item.n),
      }),
    );
  }

  /* ── P0 · MDX import ───────────────────────────────── */
  if (/\.mdx$/.test(post.file)) {
    const imported = new Set();
    for (const line of post.lines) {
      const match = /^import\s+([A-Za-z_$][\w$]*)\s+from/.exec(line);
      if (match) imported.add(match[1]);
    }
    const used = new Map();
    for (const { n, text } of post.rawProse) {
      const re = /<([A-Z][A-Za-z0-9_]*)/g;
      let match;
      while ((match = re.exec(text))) {
        if (!used.has(match[1])) used.set(match[1], n);
      }
    }
    const missing = [...used.entries()].filter(([name]) => !imported.has(name));
    if (missing.length) {
      out.push(
        finding(SEV.P0, 'md.mdx.import-missing', META, {
          n: missing[0][1],
          count: missing.length,
          message: `MDX에서 쓴 컴포넌트를 import하지 않았어요: ${missing.map(([name]) => name).join(', ')}`,
          hint: "import CoupangCard from '../../components/CoupangCard.astro'; 처럼 위에 넣어 주세요.",
        }),
      );
    }
  }

  /* ── P1 · 제목 단계 건너뜀 ──────────────────────────── */
  let previousDepth = 1;
  const jumps = [];
  for (const heading of post.headings) {
    if (heading.depth > previousDepth + 1) jumps.push(heading.n);
    previousDepth = heading.depth;
  }
  if (jumps.length) {
    out.push(
      finding(SEV.P1, 'md.heading.jump', META, {
        n: jumps[0],
        count: jumps.length,
        message: `소제목 단계를 건너뛴 곳이 ${jumps.length}곳 있어요 (H2 다음에 H4 등)`,
        hint: '목차가 어긋나요. 바로 아래 단계(H3)를 쓰거나 H2로 올려 주세요.',
        lines: jumps,
      }),
    );
  }

  /* ── P1 · 굵게 표시 짝 ──────────────────────────────── */
  const unbalanced = [];
  for (const { n, text } of post.rawProse) {
    const clean = text.replace(/`[^`]*`/g, '');
    if ((clean.match(/\*\*/g) || []).length % 2 === 1) unbalanced.push(n);
  }
  if (unbalanced.length) {
    out.push(
      finding(SEV.P1, 'md.emphasis.unbalanced', META, {
        n: unbalanced[0],
        count: unbalanced.length,
        message: `굵게(**) 표시 짝이 안 맞는 줄이 ${unbalanced.length}개예요`,
        hint: '** 하나만 남으면 별표가 그대로 화면에 보여요.',
        lines: unbalanced,
      }),
    );
  }

  /* ── P2 · 같은 소제목 두 번 ─────────────────────────── */
  const seen = new Map();
  const dup = [];
  for (const heading of post.headings) {
    if (heading.depth < 2) continue;
    const key = `${heading.depth}:${heading.text}`;
    if (seen.has(key)) dup.push(heading.n);
    seen.set(key, heading.n);
  }
  if (dup.length) {
    out.push(
      finding(SEV.P2, 'md.heading.duplicate', META, {
        n: dup[0],
        count: dup.length,
        message: `같은 이름의 소제목이 ${dup.length}곳 있어요`,
        hint: '앵커 주소가 겹쳐 목차 링크가 엉뚱한 곳으로 가요.',
        lines: dup,
      }),
    );
  }

  /* ── P2 · 빽빽한 문단 ───────────────────────────────── */
  const walls = [];
  let run = [];
  const flush = () => {
    if (run.length >= 6) walls.push(run[0]);
    run = [];
  };
  for (const { n, text } of post.rawProse) {
    if (!text.trim()) {
      flush();
      continue;
    }
    // 목록·표·소제목, 그리고 MDX/HTML 태그 줄은 문단으로 세지 않습니다.
    if (LIST_LINE.test(text) || /^\s*\|/.test(text) || /^\s*#/.test(text) || /^\s*<|^\s*\/?>/.test(text) || /^\s*[A-Za-z-]+\s*=/.test(text)) {
      flush();
      continue;
    }
    run.push(n);
  }
  flush();
  if (walls.length) {
    out.push(
      finding(SEV.P2, 'md.paragraph.wall', META, {
        n: walls[0],
        count: walls.length,
        message: `줄바꿈 없이 이어진 줄이 6줄을 넘는 곳이 ${walls.length}곳 있어요`,
        hint: '모바일에서는 한 덩어리로 보여요. 문단을 끊어 주세요.',
        lines: walls,
      }),
    );
  }

  /* ── P2 · 줄바꿈 문자 ───────────────────────── */
  if (/\r\n/.test(post.text)) {
    out.push(
      finding(SEV.P2, 'md.lineending.crlf', META, {
        n: null,
        message: '줄바꿈이 윈도우 방식(CRLF)이에요',
        hint: '맥·리눅스 빌드에서 줄 끝에 공백이 남을 수 있어요.',
      }),
    );
  }

  return out;
}
