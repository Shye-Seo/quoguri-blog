#!/usr/bin/env node
/**
 * 발행 전 3중 검사 — 쿼구리 블로그
 * ==============================
 *   ① 구조·디자인 게이트 : 마크다운 무결성 + 슬롭 신호 (빈 프레임·이모지 라벨·아이브로우 등)
 *   ② SEO·GEO 감사      : 필수 메타·내부 경로·길이·중복·GEO 신호
 *   ③ 문체              : AI식 대시(—)·블로그체(-닷/-슴다)·상투적 문장·과장 어휘
 *
 * P0가 하나라도 있으면 exit 1 (발행 차단), P1/P2는 경고만 냅니다.
 * 이 스크립트는 글을 고치지 않습니다. (승인 없이 콘텐츠를 바꾸지 않는다는 원칙)
 *
 * 사용법
 *   npm run check:post                     바뀐 글 검사 (없으면 전체)
 *   npm run check:post -- --all            전체 글
 *   npm run check:post -- isa-us-index-etf-guide.md
 *   npm run check:post -- --all --site     사이트 공통 레이어(global.css·components)까지
 *   npm run check:post -- --all --json     CI·자동화용 JSON
 *   npm run check:post -- --all --verbose  P2까지 전부 출력
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { runMarkdownCheck } from './checks/markdown.mjs';
import { runSeoCheck } from './checks/seo.mjs';
import { runStyleCheck } from './checks/style.mjs';
import { runDesignCheck, runSiteDesignCheck } from './checks/design.mjs';
import { loadSiteContext, resolveRoot } from './lib/site-context.mjs';
import { scanPost } from './lib/post.mjs';
import { AXES, countBySeverity, scoreAxis, sortFindings } from './lib/finding.mjs';

const HELP = `
쿼구리 블로그 — 발행 전 3중 검사

  사용법
    npm run check:post                        바뀐 글 검사 (변경이 없으면 전체)
    npm run check:post -- --all               전체 글 검사
    npm run check:post -- <파일|슬러그>        한 편만 검사
    npm run check:post -- --site              사이트 공통 레이어(global.css·components)까지
    npm run check:post -- --only=style        축 하나만 (design | seo | style, 쉼표로 여러 개)
    npm run check:post -- --json              결과를 JSON으로 (CI·자동화용)
    npm run check:post -- --verbose           P2까지 전부 출력
    npm run check:post -- --no-color          색 없이

  판정
    P0  발행 차단 (exit 1) — 깨진 마크다운, 필수 메타 누락, 없는 내부 경로, AI식 대시, -닷/-슴다, 빈 프레임 등
    P1  고칠 것 (경고)
    P2  알아 둘 것 (경고, 기본 출력은 규칙별 요약)

  이 스크립트는 글을 고치지 않습니다. 위치(줄 번호)와 이유만 알려 줍니다.
  규칙 전체는 docs/blog-3check.md 를 보세요.
`;

const ROOT = resolveRoot();
const BLOG_DIR = path.join(ROOT, 'src/content/blog');

/* ── 인자 ───────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((arg) => arg.startsWith('--')));
const targets = argv.filter((arg) => !arg.startsWith('--'));
const hasFlag = (name) => [...flags].some((flag) => flag === `--${name}` || flag.startsWith(`--${name}=`));
const flagValue = (name) => {
  const found = [...flags].find((flag) => flag.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : null;
};

if (hasFlag('help') || hasFlag('h')) {
  console.log(HELP.trim());
  process.exit(0);
}

const useColor = process.stdout.isTTY && !hasFlag('no-color');
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const dim = paint('90');
const bold = paint('1');
const red = paint('31');
const yellow = paint('33');
const green = paint('32');

const SEV_LABEL = { P0: red('P0'), P1: yellow('P1'), P2: dim('P2') };
const AXIS_LABEL = { design: '구조·디자인', seo: 'SEO·GEO', style: '문체' };

/* ── 검사할 글 고르기 ───────────────────────────────────── */
function resolveTargets() {
  if (targets.length) {
    return targets.map((arg) => {
      const candidates = [
        path.resolve(process.cwd(), arg),
        path.join(BLOG_DIR, arg),
        path.join(BLOG_DIR, `${arg}.md`),
        path.join(BLOG_DIR, `${arg}.mdx`),
        path.join(ROOT, arg),
      ];
      const hit = candidates.find((file) => existsSync(file));
      return hit ?? path.join(BLOG_DIR, arg);
    });
  }

  const ctx = loadSiteContext(ROOT);
  const all = ctx.posts.map((post) => post.full);
  if (hasFlag('all')) return all;

  try {
    const changed = execFileSync('git', ['diff', '--name-only', 'HEAD', '--', 'src/content/blog'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .map((file) => path.join(ROOT, file));
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '--', 'src/content/blog'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .map((file) => path.join(ROOT, file));
    const merged = [...new Set([...changed, ...untracked])].filter(
      (file) => /\.mdx?$/.test(file) && ctx.bySlug.has(path.basename(file).replace(/\.mdx?$/, '')),
    );
    if (merged.length) return merged.sort();
  } catch {
    // git이 없거나 저장소가 아니면 전체 검사로 넘어갑니다.
  }
  return all;
}

/* ── 검사 실행 ──────────────────────────────────────────── */
function checkPost(file, ctx, only) {
  const raw = readFileSync(file, 'utf8');
  const base = path.basename(file);
  const meta = { file: path.relative(ROOT, file).split(path.sep).join('/') };
  const post = scanPost(raw, { ...meta, slug: base.replace(/\.mdx?$/, '') });

  const findings = [];
  if (!only || only.has('design')) {
    findings.push(...runMarkdownCheck(post));
    findings.push(...runDesignCheck(post));
  }
  if (!only || only.has('seo')) findings.push(...runSeoCheck(post, ctx));
  if (!only || only.has('style')) findings.push(...runStyleCheck(post));

  const sorted = sortFindings(findings);
  return {
    file: meta.file,
    slug: post.meta.slug,
    title: String(post.frontmatter.data.title ?? ''),
    draft: post.frontmatter.data.draft === true,
    pubDate: String(post.frontmatter.data.pubDate ?? ''),
    chars: post.charCount,
    findings: sorted,
    counts: countBySeverity(sorted),
    scores: Object.fromEntries(AXES.map((axis) => [axis.key, scoreAxis(sorted, axis.key)])),
  };
}

const only = flagValue('only')
  ? new Set(flagValue('only').split(',').map((item) => item.trim()))
  : null;
const axesRun = AXES.filter((axis) => !only || only.has(axis.key));

const ctx = loadSiteContext(ROOT);
const files = resolveTargets();
const missing = files.filter((file) => !existsSync(file));
if (missing.length) {
  console.error(red('글 파일을 찾지 못했어요: ') + missing.map((file) => path.relative(ROOT, file)).join(', '));
  process.exit(2);
}
const results = files.map((file) => checkPost(file, ctx, only));

if (hasFlag('site')) {
  const siteFindings = sortFindings(runSiteDesignCheck(ctx));
  results.push({
    file: '사이트 공통 레이어',
    slug: '(site)',
    title: 'global.css · components · layouts',
    draft: false,
    pubDate: '',
    chars: 0,
    findings: siteFindings,
    counts: countBySeverity(siteFindings),
    scores: Object.fromEntries(AXES.map((axis) => [axis.key, scoreAxis(siteFindings, axis.key)])),
    site: true,
  });
}

/* ── 출력 ───────────────────────────────────────────────── */
const totals = results.reduce(
  (acc, result) => {
    acc.P0 += result.counts.P0;
    acc.P1 += result.counts.P1;
    acc.P2 += result.counts.P2;
    return acc;
  },
  { P0: 0, P1: 0, P2: 0 },
);

if (hasFlag('json')) {
  const payload = {
    generatedAt: new Date().toISOString(),
    root: ROOT,
    posts: results.map((result) => ({
      file: result.file,
      slug: result.slug,
      draft: result.draft,
      pubDate: result.pubDate,
      counts: result.counts,
      scores: result.scores,
      findings: result.findings.map((finding) => ({
        severity: finding.sev,
        rule: finding.code,
        axis: finding.axis,
        line: finding.line,
        lines: finding.lines,
        message: finding.message,
        hint: finding.hint,
      })),
    })),
    summary: {
      posts: results.length,
      ...totals,
      failed: results.filter((result) => result.counts.P0 > 0).length,
    },
  };
  console.log(JSON.stringify(payload, null, 2));
  process.exit(totals.P0 > 0 ? 1 : 0);
}

const verbose = hasFlag('verbose');

console.log('');
console.log(bold(`쿼구리 블로그 발행 전 3중 검사 · ${results.length}편`));
console.log(dim('① 구조·디자인  ② SEO·GEO  ③ 문체   — P0만 실패, P1·P2는 경고'));
console.log(dim('─'.repeat(78)));

const ruleHelp = new Map();

for (const result of results) {
  const failed = result.counts.P0 > 0;
  const mark = failed ? red('✗') : green('✓');
  const state = result.site ? '사이트' : result.draft ? '임시저장' : '발행';
  const date = result.pubDate ? ` ${result.pubDate}` : '';
  const scoreText = axesRun.map((axis) => `${axis.label.split('·')[0]} ${result.scores[axis.key]}`).join(' · ');
  const countText = [
    result.counts.P0 ? red(`P0 ${result.counts.P0}`) : null,
    result.counts.P1 ? yellow(`P1 ${result.counts.P1}`) : null,
    result.counts.P2 ? dim(`P2 ${result.counts.P2}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  console.log(`${mark} ${result.file} ${dim(`(${state}${date})`)}  ${dim(scoreText)}  ${countText}`);

  const shown = result.findings.filter((finding) => finding.sev !== 'P2' || verbose);
  const limit = verbose ? shown.length : 6;
  for (const finding of shown.slice(0, limit)) {
    const line = finding.line ? `L${finding.line}` : '   ';
    const ruleKey = finding.code;
    ruleHelp.set(ruleKey, finding.hint);
    console.log(`   ${SEV_LABEL[finding.sev]} ${String(line).padEnd(6)} ${AXIS_LABEL[finding.axis]}  ${finding.message}`);
    if (verbose && finding.hint) console.log(`        ${dim('→ ' + finding.hint)}`);
  }
  if (shown.length > limit) console.log(dim(`        … 외 ${shown.length - limit}건 (--verbose로 전부 보기)`));
}

/* ── P2 요약 ────────────────────────────────────────────── */
const p2ByRule = new Map();
for (const result of results) {
  for (const finding of result.findings) {
    if (finding.sev !== 'P2') continue;
    const entry = p2ByRule.get(finding.code) ?? { count: 0, sample: finding };
    entry.count += finding.count ?? 1;
    p2ByRule.set(finding.code, entry);
  }
}

if (p2ByRule.size && !verbose) {
  console.log('');
  console.log(bold('P2 경고 요약 (규칙별)'));
  const rows = [...p2ByRule.entries()].sort((a, b) => b[1].count - a[1].count);
  for (const [code, entry] of rows) {
    console.log(`   ${dim(String(entry.count).padStart(3))}  ${code.padEnd(28)} ${entry.sample.message}`);
  }
  console.log(dim('   (--verbose로 글마다의 위치까지 볼 수 있어요)'));
}

/* ── 먼저 고칠 것 ──────────────────────────────────────── */
const p0ByRule = new Map();
for (const result of results) {
  for (const finding of result.findings) {
    if (finding.sev !== 'P0') continue;
    const entry = p0ByRule.get(finding.code) ?? { count: 0, finding, files: [] };
    entry.count += finding.count ?? 1;
    entry.files.push(path.basename(result.file));
    p0ByRule.set(finding.code, entry);
  }
}

console.log('');
console.log(dim('─'.repeat(78)));
if (totals.P0 === 0) {
  console.log(`${green('✓')} P0 없음 — 발행해도 되는 상태예요. ${dim(`(P1 ${totals.P1} · P2 ${totals.P2})`)}`);
} else {
  const failedPosts = results.filter((result) => result.counts.P0 > 0).length;
  console.log(`${red('✗')} P0 ${totals.P0}건 · 고쳐야 하는 글 ${failedPosts}편 — 발행 전에 먼저 고쳐 주세요.`);
  console.log('');
  console.log(bold('먼저 고칠 것'));
  [...p0ByRule.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
    .forEach(([code, entry], index) => {
      console.log(`   ${index + 1}. ${code} · ${entry.count}건 · ${entry.finding.message}`);
      if (entry.finding.hint) console.log(`      ${dim(entry.finding.hint)}`);
    });
}
console.log('');

process.exit(totals.P0 > 0 ? 1 : 0);
