/**
 * 3중 검사 ①-b 디자인 · 슬롭 게이트
 * =================================
 * "AI가 만든 티"가 나는 신호를 결정적 규칙으로 잡습니다.
 *   · 빈 프레임(값이 없는 리뷰 블록) · 헤딩 이모지 라벨 · 제목 위 아이브로우
 *   · 본문 h1(레이아웃 h1과 충돌) · 템플릿 자리표시 문구 · 인라인 스타일 · 구분선 남발
 *
 * 사이트 공통 레이어(`--site`)는 global.css와 컴포넌트를 봅니다.
 * 게임 화면(game.css)·관리자(admin.css)는 의도된 연출이 많아 제외합니다.
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { SEV, finding } from '../lib/finding.mjs';

const META = { axis: 'design' };
const REVIEW_BLOCKS = ['verdict', 'proscons', 'price'];
const EMOJI = /\p{Extended_Pictographic}/u;
const PLACEHOLDER = /(TODO|FIXME|lorem\s+ipsum|\(작성\s*예정\)|여기에\s*내용|내용을\s*입력|제목을\s*입력|placeholder)/i;

export function runDesignCheck(post) {
  const out = [];

  /* ── P0 · 본문 h1 ───────────────────────────────────── */
  const h1 = post.headings.filter((heading) => heading.depth === 1);
  if (h1.length) {
    out.push(
      finding(SEV.P0, 'design.h1-in-body', META, {
        n: h1[0].n,
        count: h1.length,
        message: `본문에 h1(#)이 ${h1.length}개 있어요`,
        hint: '글 제목은 frontmatter가 h1으로 그려요. 본문은 ##부터 시작해 주세요.',
        lines: h1.map((heading) => heading.n),
      }),
    );
  }

  /* ── P0 · 이모지 라벨 헤딩 ──────────────────────────── */
  const emojiHeadings = post.headings.filter((heading) => EMOJI.test(heading.text));
  if (emojiHeadings.length) {
    out.push(
      finding(SEV.P0, 'design.emoji-heading', META, {
        n: emojiHeadings[0].n,
        count: emojiHeadings.length,
        message: `소제목에 이모지가 붙어 있어요: ${emojiHeadings[0].text}`,
        hint: '🚀 시작하기 같은 라벨은 AI가 만든 화면의 대표 신호예요. 이모지는 본문에만 써 주세요.',
        lines: emojiHeadings.map((heading) => heading.n),
      }),
    );
  }

  /* ── P0 · 빈 섹션 ───────────────────────────────────── */
  const emptySections = [];
  for (let i = 0; i < post.headings.length; i += 1) {
    const heading = post.headings[i];
    let next = heading.n; // 다음 줄부터 훑습니다
    let found = null;
    while (next < post.lines.length) {
      const content = post.lines[next].trim();
      next += 1;
      if (!content) continue;
      found = content;
      break;
    }
    // 같은 단계나 상위 단계 소제목이 바로 오면 내용이 없는 섹션입니다.
    // (H2 다음에 H3이 오는 것은 묶인 하위 절이라 정상)
    const nextHeading = /^(#{1,6})\s/.exec(found ?? '');
    if (nextHeading && nextHeading[1].length <= heading.depth) emptySections.push(heading.n);
  }
  if (emptySections.length) {
    out.push(
      finding(SEV.P0, 'design.empty-section', META, {
        n: emptySections[0],
        count: emptySections.length,
        message: `내용 없이 바로 다음 소제목으로 넘어가는 곳이 ${emptySections.length}개예요`,
        hint: '빈 프레임은 미완성으로 읽혀요. 문단을 채우거나 소제목을 지워 주세요.',
        lines: emptySections,
      }),
    );
  }

  /* ── P0 · 리뷰 블록 빈 프레임 ───────────────────────── */
  for (const block of post.codeBlocks) {
    if (!REVIEW_BLOCKS.includes(block.lang)) continue;
    const content = block.lines.map((line) => line.trim()).filter(Boolean);

    if (block.lang === 'verdict') {
      const value = content.join(' ').trim();
      if (!value) {
        out.push(
          finding(SEV.P0, 'design.frame.verdict-empty', META, {
            n: block.startLine,
            message: '한 줄 결론 블록이 비어 있어요',
            hint: '결론 한 문장을 채우거나 블록을 지워 주세요. 빈 채로 두면 "작성 예정" 티가 나요.',
          }),
        );
      }
    }

    if (block.lang === 'proscons') {
      const pros = content.filter((line) => /^[+•*]\s*\S/.test(line) || !/^[-–—]\s*/.test(line));
      const cons = content.filter((line) => /^[-–—]\s*\S/.test(line));
      if (!content.length || !pros.length || !cons.length) {
        out.push(
          finding(SEV.P0, 'design.frame.proscons-empty', META, {
            n: block.startLine,
            message: `장단점 블록의 ${!pros.length ? '좋았던 점' : '아쉬운 점'}이 비었어요`,
            hint: '+ 좋았던 점 / - 아쉬운 점을 한 줄씩이라도 채워 주세요.',
          }),
        );
      }
    }

    if (block.lang === 'price') {
      const fields = {};
      const stray = [];
      for (const line of content) {
        const match = /^([A-Za-z가-힣]+)\s*[:：]\s*(.+)$/.exec(line);
        if (match) fields[match[1].toLowerCase()] = match[2].trim();
        else stray.push(line);
      }
      const price = fields.price ?? fields['가격'] ?? stray[0] ?? '';
      if (!price) {
        out.push(
          finding(SEV.P0, 'design.frame.price-empty', META, {
            n: block.startLine,
            message: '가격 블록에 금액이 없어요',
            hint: 'price: 89,000원 처럼 금액을 채워 주세요.',
          }),
        );
      }
      if (!(fields.date ?? fields['기준일'] ?? fields['날짜'] ?? fields['확인일'])) {
        out.push(
          finding(SEV.P1, 'design.frame.price-no-date', META, {
            n: block.startLine,
            message: '가격 블록에 기준일(date)이 없어요',
            hint: '가격은 3개월만 지나도 달라져요. date를 적어 주세요.',
          }),
        );
      }
    }
  }

  /* ── P0 · 템플릿 자리표시 문구 ──────────────────────── */
  const placeholder = post.rawProse.filter(({ text }) => PLACEHOLDER.test(text));
  if (placeholder.length) {
    out.push(
      finding(SEV.P0, 'design.placeholder', META, {
        n: placeholder[0].n,
        count: placeholder.length,
        message: `자리표시 문구가 남아 있어요: "${placeholder[0].text.trim().slice(0, 40)}"`,
        hint: 'TODO·○○·"내용을 입력" 같은 문구는 발행하면 그대로 보여요.',
        lines: placeholder.map((item) => item.n),
      }),
    );
  }

  /* ── P1 · 제목 위 아이브로우 ────────────────────────── */
  const eyebrow = [];
  for (const heading of post.headings) {
    const previous = post.lines[heading.n - 2] ?? '';
    if (/^\*\*[^*]+\*\*$/.test(previous.trim())) eyebrow.push(heading.n);
  }
  if (eyebrow.length) {
    out.push(
      finding(SEV.P1, 'design.eyebrow', META, {
        n: eyebrow[0],
        count: eyebrow.length,
        message: `소제목 바로 위에 굵은 라벨이 ${eyebrow.length}곳 붙어 있어요`,
        hint: '제목 위 작은 라벨은 템플릿 티가 나는 대표 패턴이에요. 소제목에 합쳐 주세요.',
        lines: eyebrow,
      }),
    );
  }

  /* ── P1 · 인라인 스타일 ─────────────────────────────── */
  const inlineStyle = post.rawProse.filter(({ text }) => /<(span|div|p|img|table)\b[^>]*\sstyle\s*=/i.test(text));
  if (inlineStyle.length) {
    out.push(
      finding(SEV.P1, 'design.inline-style', META, {
        n: inlineStyle[0].n,
        count: inlineStyle.length,
        message: `본문에 인라인 style이 ${inlineStyle.length}곳 있어요`,
        hint: '색·정렬을 본문에서 직접 지정하면 다크 모드·좁은 화면에서 깨져요.',
        lines: inlineStyle.map((item) => item.n),
      }),
    );
  }

  /* ── P1 · 구분선 남발 ───────────────────────────────── */
  const hrs = post.rawProse.filter(({ text }) => /^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(text));
  if (hrs.length >= 4) {
    out.push(
      finding(SEV.P1, 'design.hr.spam', META, {
        n: hrs[0].n,
        count: hrs.length,
        message: `구분선이 ${hrs.length}개예요`,
        hint: '글을 카드처럼 쪼개면 흐름이 끊겨요. 소제목으로 나눠 주세요.',
        lines: hrs.map((item) => item.n),
      }),
    );
  }

  /* ── P1 · 이모지 밀도 ───────────────────────────────── */
  const emojiCount = post.prose.reduce((sum, { text }) => sum + (text.match(new RegExp(EMOJI, 'gu')) || []).length, 0);
  if (emojiCount >= 15) {
    out.push(
      finding(SEV.P1, 'design.emoji.density', META, {
        n: null,
        count: emojiCount,
        message: `본문 이모지가 ${emojiCount}개예요`,
        hint: '한 문단에 하나 이하로 두면 강조가 살아나요.',
      }),
    );
  }

  return out;
}

/* ── 사이트 공통 레이어 (--site) ─────────────────────────── */

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function runSiteDesignCheck(ctx) {
  const out = [];
  const root = ctx.root;
  const targets = [
    path.join(root, 'src/styles/global.css'),
    ...walk(path.join(root, 'src/components')).filter((file) => /\.astro$/.test(file)),
    ...walk(path.join(root, 'src/layouts')).filter((file) => /\.(astro|css)$/.test(file)),
  ].filter((file) => existsSync(file));

  const rel = (file) => path.relative(root, file).split(path.sep).join('/');
  const read = (file) => readFileSync(file, 'utf8');

  const violetGradient = [];
  const wideLabels = [];
  for (const file of targets) {
    const text = read(file);
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      if (/(linear|radial|conic)-gradient\([^)]*(#(8b5cf6|a855f7|7c3aed|6d28d9)|violet|purple|indigo)/i.test(line)) {
        violetGradient.push({ file: rel(file), n: index + 1 });
      }
      if (/letter-spacing\s*:\s*0\.(1[89]|[2-9]\d)em/.test(line)) wideLabels.push({ file: rel(file), n: index + 1 });
    });
  }

  if (violetGradient.length) {
    out.push(
      finding(SEV.P1, 'site.design.violet-gradient', META, {
        n: violetGradient[0].n,
        message: `보라색 그라데이션이 ${violetGradient.length}곳 있어요 (${violetGradient[0].file})`,
        hint: 'AI 화면의 1번 신호예요. 지금 팔레트(세이지·라일락·클레이) 안에서 고르세요.',
        lines: violetGradient.map((item) => item.n),
      }),
    );
  }
  if (wideLabels.length >= 6) {
    out.push(
      finding(SEV.P2, 'site.design.wide-labels', META, {
        n: wideLabels[0].n,
        message: `자간을 넓힌 라벨(letter-spacing 0.18em 이상)이 ${wideLabels.length}곳 있어요`,
        hint: '섹션 라벨 하나 정도만 남기면 덜 템플릿처럼 보여요.',
        lines: wideLabels.map((item) => item.n),
      }),
    );
  }

  const subscribe = targets.filter((file) => /<form[\s\S]{0,400}?(구독|subscribe|newsletter|이메일\s*받기)/i.test(read(file)));
  if (subscribe.length) {
    out.push(
      finding(SEV.P1, 'site.design.subscribe-form', META, {
        n: null,
        message: `구독 폼이 ${subscribe.length}곳 있어요 (${rel(subscribe[0])})`,
        hint: '모든 글 끝에 구독 폼을 붙이면 읽는 사람이 이탈해요. 실제로 보낼 곳이 있을 때만 두세요.',
      }),
    );
  }

  return out;
}
