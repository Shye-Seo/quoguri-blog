/**
 * 발행 전 3중 검사(scripts/blog-3check.mjs) 회귀 테스트
 * =====================================================
 * 규칙이 조용히 망가지지 않도록, 실제로 잡아야 하는 것과 잡으면 안 되는 것을 함께 고정합니다.
 *   node --test tests/blog-3check.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

import { parseFrontmatter, scanPost } from '../scripts/lib/post.mjs';
import { runMarkdownCheck } from '../scripts/checks/markdown.mjs';
import { runSeoCheck } from '../scripts/checks/seo.mjs';
import { runStyleCheck } from '../scripts/checks/style.mjs';
import { runDesignCheck } from '../scripts/checks/design.mjs';
import { loadSiteContext, resolveRoot } from '../scripts/lib/site-context.mjs';

const ROOT = resolveRoot();
const ctx = loadSiteContext(ROOT);

const FRONT = (overrides = {}) => {
  const data = {
    title: '테스트용 글 제목 하나',
    description: '테스트용 소개글입니다. 길이 경고를 피하려고 넉넉하게 적어 두었어요. 실제 발행 전에는 결론과 숫자를 넣습니다.',
    pubDate: '2026-12-01',
    category: 'tech',
    tags: "['테스트', '검사']",
    ...overrides,
  };
  return [
    '---',
    ...Object.entries(data).map(([key, value]) => `${key}: ${value}`),
    '---',
    '',
  ].join('\n');
};

function makePost(body, { file = 'test-post.md', front = {} } = {}) {
  const raw = `${FRONT(front)}\n${body}\n`;
  return scanPost(raw, { file: `src/content/blog/${file}`, slug: file.replace(/\.mdx?$/, '') });
}

const has = (findings, code, sev) =>
  findings.some((finding) => finding.code === code && (!sev || finding.sev === sev));

/* ── 프론트매터 ──────────────────────────────────────────── */
test('프론트매터: 따옴표·목록·날짜를 읽는다', () => {
  const parsed = parseFrontmatter(FRONT({ tags: "['a', 'b']" }));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.title, '테스트용 글 제목 하나');
  assert.deepEqual(parsed.data.tags, ['a', 'b']);
  assert.equal(parsed.data.pubDate, '2026-12-01');
});

test('프론트매터: 닫는 --- 가 없으면 P0', () => {
  const post = scanPost("---\ntitle: '제목'\n\n본문입니다.", { file: 'x.md', slug: 'x' });
  const findings = runMarkdownCheck(post);
  assert.ok(has(findings, 'md.frontmatter', 'P0'));
});

test('프론트매터: 닫히지 않은 따옴표를 알려 준다', () => {
  const parsed = parseFrontmatter("---\ntitle: '닫히지 않은 제목\ndescription: '설명'\n---\n본문");
  assert.equal(parsed.ok, false);
  assert.ok(parsed.errors.join(' ').includes('따옴표'));
});

/* ── 스캐너 ─────────────────────────────────────────────── */
test('스캐너: 코드펜스 안의 #은 소제목으로 세지 않는다', () => {
  const post = makePost('```bash\n# 가로 원본을 세로로\n```\n\n## 진짜 소제목\n\n본문');
  assert.equal(post.headings.length, 1);
  assert.equal(post.headings[0].depth, 2);
});

test('스캐너: 표 칸 나누기가 인라인 코드의 | 를 지킨다', () => {
  const post = makePost('| 항목 | 값 |\n| --- | --- |\n| `a|b` | 1 |');
  assert.equal(post.tables.length, 1);
  assert.equal(post.tables[0].body[0].cells.length, 2);
});

/* ── ③ 문체 ────────────────────────────────────────────── */
test('문체: 본문의 AI식 대시는 P0', () => {
  const findings = runStyleCheck(makePost('첫 문장이에요 — 그리고 이어지는 문장입니다.'));
  assert.ok(has(findings, 'style.em-dash', 'P0'));
  assert.equal(findings.find((finding) => finding.code === 'style.em-dash').count, 1);
});

test('문체: 표에서 빈칸을 뜻하는 — 는 잡지 않는다', () => {
  const findings = runStyleCheck(makePost('| 항목 | 금액 |\n| --- | --- |\n| 예금 | — |\n| 합계 | 3.3% |'));
  assert.ok(!has(findings, 'style.em-dash'));
});

test('문체: 코드블록·인라인 코드 안의 — 는 잡지 않는다', () => {
  const findings = runStyleCheck(makePost('`—` 기호를 설명하는 문장\n\n```\na — b\n```'));
  assert.ok(!has(findings, 'style.em-dash'));
});

test('문체: 제목의 대시는 meta 규칙으로 P0', () => {
  const findings = runStyleCheck(makePost('본문입니다.', { front: { title: "제목 — 부제" } }));
  assert.ok(has(findings, 'style.em-dash.meta', 'P0'));
});

test('문체: -닷/-슴다를 P0로 잡는다', () => {
  assert.ok(has(runStyleCheck(makePost('오늘은 여기까지닷.')), 'style.slop-ending', 'P0'));
  assert.ok(has(runStyleCheck(makePost('이제 시작해슴다.')), 'style.slop-ending', 'P0'));
});

test('문체: -닷컴 같은 단어는 잡지 않는다', () => {
  assert.ok(!has(runStyleCheck(makePost('네이버 블로그와 다음닷컴을 같이 봐요.')), 'style.slop-ending'));
});

test('문체: 상투적 문장과 감탄부호는 P1', () => {
  const findings = runStyleCheck(makePost('이 글에서는 세 가지를 알아보겠습니다.\n\n정말 좋아요!\n\n완전 좋아요!\n\n대박이에요!'));
  assert.ok(has(findings, 'style.ai-cliche', 'P1'));
  assert.ok(has(findings, 'style.exclamation', 'P1'));
});

test('문체: 사진 문법(![])은 감탄부호로 세지 않는다', () => {
  const findings = runStyleCheck(makePost('![사진 설명](/images/a.jpg)\n\n![사진 설명2](/images/b.jpg)'));
  assert.ok(!has(findings, 'style.exclamation'));
});

/* ── ①-a 구조 ──────────────────────────────────────────── */
test('구조: 닫히지 않은 코드펜스는 P0', () => {
  const findings = runMarkdownCheck(makePost('```js\nconst a = 1;'));
  assert.ok(has(findings, 'md.fence.unclosed', 'P0'));
});

test('구조: 표 칸 수가 어긋나면 P0', () => {
  const findings = runMarkdownCheck(makePost('| a | b |\n| --- | --- |\n| 1 |\n| 1 | 2 | 3 |'));
  const finding = findings.find((item) => item.code === 'md.table.ragged');
  assert.equal(finding.sev, 'P0');
  assert.equal(finding.count, 2);
});

test('구조: 본문 h1은 P0', () => {
  const findings = runMarkdownCheck(makePost('# 본문 제목\n\n본문'));
  assert.ok(!has(findings, 'design.h1-in-body'));
  assert.ok(has(runDesignCheck(makePost('# 본문 제목\n\n본문')), 'design.h1-in-body', 'P0'));
});

test('구조: MDX에서 import 없는 컴포넌트는 P0', () => {
  const post = makePost('<CoupangCard name="x" price={1000} />', { file: 'x.mdx' });
  assert.ok(has(runMarkdownCheck(post), 'md.mdx.import-missing', 'P0'));
});

test('구조: MDX import가 있으면 통과', () => {
  const post = makePost("import CoupangCard from '../../components/CoupangCard.astro';\n\n<CoupangCard name=\"x\" price={1000} />", {
    file: 'y.mdx',
  });
  assert.ok(!has(runMarkdownCheck(post), 'md.mdx.import-missing'));
});

/* ── ①-b 디자인 ────────────────────────────────────────── */
test('디자인: 이모지 라벨 소제목은 P0', () => {
  assert.ok(has(runDesignCheck(makePost('## 🚀 시작하기\n\n본문')), 'design.emoji-heading', 'P0'));
});

test('디자인: 빈 결론 블록은 P0', () => {
  assert.ok(has(runDesignCheck(makePost('```verdict\n```\n\n본문')), 'design.frame.verdict-empty', 'P0'));
});

test('디자인: 장단점 한쪽이 비면 P0', () => {
  const body = '```proscons\n+ 조용해요\n```\n\n본문';
  assert.ok(has(runDesignCheck(makePost(body)), 'design.frame.proscons-empty', 'P0'));
});

test('디자인: 장단점이 다 차 있으면 통과', () => {
  const body = '```proscons\n+ 조용해요\n- 무거워요\n```\n\n본문';
  assert.ok(!has(runDesignCheck(makePost(body)), 'design.frame.proscons-empty'));
});

test('디자인: 가격 블록에 기준일이 없으면 P1', () => {
  const body = '```price\nprice: 89,000원\nstore: 쿠팡\n```\n\n본문';
  assert.ok(has(runDesignCheck(makePost(body)), 'design.frame.price-no-date', 'P1'));
});

test('디자인: 내용 없는 섹션은 P0', () => {
  assert.ok(has(runDesignCheck(makePost('## 빈 섹션\n\n## 다음 섹션\n\n본문')), 'design.empty-section', 'P0'));
});

test('디자인: H2 다음에 오는 H3은 정상', () => {
  const body = '## 큰 묶음\n\n### 하위 절\n\n본문입니다.';
  assert.ok(!has(runDesignCheck(makePost(body)), 'design.empty-section'));
});

/* ── ② SEO ─────────────────────────────────────────────── */
test('SEO: 제목이 120자를 넘으면 P0', () => {
  const findings = runSeoCheck(makePost('본문', { front: { title: '가'.repeat(121) } }), ctx);
  assert.ok(has(findings, 'seo.meta.title-max', 'P0'));
});

test('SEO: 없는 카테고리는 P0', () => {
  assert.ok(has(runSeoCheck(makePost('본문', { front: { category: 'food' } }), ctx), 'seo.meta.category-invalid', 'P0'));
});

test('SEO: 없는 글로 가는 내부 링크는 P0', () => {
  const post = makePost('관련 글은 [이 글](/posts/없는-글/)에서 봐요.');
  assert.ok(has(runSeoCheck(post, ctx), 'seo.link.internal-missing', 'P0'));
});

test('SEO: 임시저장 글로 가는 링크는 P0', () => {
  const post = makePost('미리 보기는 [가이드](/posts/quoguri-os-guide-v3-1-0/)에서 봐요.');
  assert.ok(has(runSeoCheck(post, ctx), 'seo.link.internal-missing', 'P0'));
});

test('SEO: 실제 있는 내부 링크는 통과', () => {
  const post = makePost('관련 글은 [ISA 글](/posts/isa-us-index-etf-guide/)과 [소개](/about/)에서 봐요.');
  assert.ok(!has(runSeoCheck(post, ctx), 'seo.link.internal-missing'));
});

test('SEO: 없는 사진 경로는 P0', () => {
  const post = makePost('사진 ![테스트](/images/nope.jpg)', { front: { cover: '/images/nope.jpg' } });
  const findings = runSeoCheck(post, ctx);
  assert.ok(has(findings, 'seo.cover.missing-file', 'P0'));
  assert.ok(has(findings, 'seo.image.missing-file', 'P0'));
});

test('SEO: 제목·소개글 길이는 P1 경고', () => {
  const findings = runSeoCheck(makePost('본문', { front: { title: '짧은 제목' } }), ctx);
  assert.ok(has(findings, 'seo.title.length', 'P1'));
});

/* ── CLI ───────────────────────────────────────────────── */
test('CLI: --json 결과에 전체 글과 요약이 담긴다', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts/blog-3check.mjs'), '--all', '--json', '--no-color'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  // P0가 있으면 exit 1 — 그래도 JSON은 stdout에 나옵니다.
  assert.ok(run.status === 0 || run.status === 1, `예상 밖 종료값: ${run.status}`);
  const payload = JSON.parse(run.stdout);
  assert.equal(run.status === 1, payload.summary.P0 > 0);
  // 글 편수가 늘어도 깨지지 않게, 실제 글 수와 비교한다.
  assert.equal(payload.posts.length, ctx.posts.length);
  assert.equal(payload.summary.posts, ctx.posts.length);
  assert.ok(payload.posts.length >= 18);
  assert.ok(Array.isArray(payload.posts[0].findings));
  assert.ok(payload.posts.every((post) => post.scores && typeof post.scores.style === 'number'));
});
