/**
 * 3중 검사 ② SEO · GEO 감사
 * ==========================
 * P0  필수 메타 누락 · 스키마 한도 초과 · 내부 경로 오류
 * P1  제목/소개글 길이, 중복, 내부링크·대체텍스트·FAQ 구조
 * P2  GEO(생성형 검색) 신호, 태그, 예약 발행
 *
 * 글 파일과 사이트 색인만 보고 판단합니다. (빌드 결과 검사는 scripts/verify-dist.mjs)
 */

import path from 'node:path';

import { resolveInternal } from '../lib/site-context.mjs';
import { visualLength } from '../lib/post.mjs';
import { SEV, finding } from '../lib/finding.mjs';

const META = { axis: 'seo' };

const TITLE_MAX = 120; // content.config.ts 의 z.string().max(120)
const DESC_MAX = 300; // content.config.ts 의 z.string().max(300)
const TITLE_GOOD = [18, 42]; // 모바일 검색결과에서 잘리지 않는 범위
const DESC_GOOD = [50, 170];

const text = (value) => String(value ?? '').trim();
const self = (a, b) => path.basename(a) === path.basename(b);
const normalize = (value) =>
  text(value)
    .replace(/^['"]|['"]$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.。]$/, '')
    .toLowerCase();

/** `<!-- SEO ... -->` 주석을 키·값으로 */
function parseSeoComment(post) {
  const comment = post.comments.find((item) => /대표\s*키워드|SEO/.test(item.text));
  if (!comment) return null;
  const fields = {};
  for (const line of comment.text.split('\n')) {
    const match = /^\s*-\s*([^:]+):\s*(.+)$/.exec(line);
    if (match) fields[match[1].trim()] = match[2].trim();
  }
  return { line: comment.startLine, fields, raw: comment.text };
}

export function runSeoCheck(post, ctx) {
  const out = [];
  if (!post.frontmatter.ok && post.frontmatter.errors.length) {
    // 프론트매터 자체가 깨졌으면 구조 검사에서 P0로 잡습니다. 여기서는 중복 보고를 피합니다.
    return out;
  }
  const data = post.frontmatter.data;
  const title = text(data.title);
  const description = text(data.description);
  const seoTitle = text(data.seoTitle);
  const category = text(data.category);
  const tags = Array.isArray(data.tags) ? data.tags : [];
  const cover = text(data.cover);
  const coverAlt = text(data.coverAlt);

  /* ── P0 · 필수 메타 ─────────────────────────────────── */
  const missing = [];
  if (!title) missing.push('title');
  if (!description) missing.push('description');
  if (!text(data.pubDate)) missing.push('pubDate');
  if (!category) missing.push('category');
  if (missing.length) {
    out.push(
      finding(SEV.P0, 'seo.meta.missing', META, {
        n: 2,
        message: `필수 메타가 비었어요: ${missing.join(', ')}`,
        hint: 'frontmatter에 title·description·pubDate·category는 반드시 있어야 해요.',
      }),
    );
  }

  if (title.length > TITLE_MAX) {
    out.push(
      finding(SEV.P0, 'seo.meta.title-max', META, {
        n: 2,
        message: `제목이 ${title.length}자로 스키마 한도(120자)를 넘어 빌드가 실패해요`,
        hint: '제목을 줄이거나 seoTitle을 따로 쓰세요.',
      }),
    );
  }
  if (seoTitle.length > TITLE_MAX) {
    out.push(
      finding(SEV.P0, 'seo.meta.seotitle-max', META, {
        n: 2,
        message: `seoTitle이 ${seoTitle.length}자로 한도(120자)를 넘어요`,
        hint: 'seoTitle은 검색결과용 짧은 제목입니다.',
      }),
    );
  }
  if (description.length > DESC_MAX) {
    out.push(
      finding(SEV.P0, 'seo.meta.desc-max', META, {
        n: 2,
        message: `소개글이 ${description.length}자로 한도(300자)를 넘어 빌드가 실패해요`,
        hint: '앞 150자 안에 결론이 오도록 다시 써 주세요.',
      }),
    );
  }
  if (text(data.pubDate) && Number.isNaN(Date.parse(text(data.pubDate)))) {
    out.push(
      finding(SEV.P0, 'seo.meta.pubdate-invalid', META, {
        n: 2,
        message: `pubDate를 날짜로 읽을 수 없어요 ("${text(data.pubDate)}")`,
        hint: '2026-12-02 형식으로 적어 주세요.',
      }),
    );
  }
  if (category && !ctx.categories.includes(category)) {
    out.push(
      finding(SEV.P0, 'seo.meta.category-invalid', META, {
        n: 2,
        message: `없는 카테고리예요: ${category}`,
        hint: `쓸 수 있는 값은 ${ctx.categories.join(', ')} 예요.`,
      }),
    );
  }
  if (data.tags !== undefined && !Array.isArray(data.tags)) {
    out.push(
      finding(SEV.P0, 'seo.meta.tags-type', META, {
        n: 2,
        message: 'tags가 목록 형태가 아니에요',
        hint: "tags: ['키워드', '키워드'] 처럼 적어 주세요.",
      }),
    );
  }

  /* ── P0 · 대표 사진 경로 ────────────────────────────── */
  if (cover && cover.startsWith('/') && !ctx.publicFiles.has(cover)) {
    out.push(
      finding(SEV.P0, 'seo.cover.missing-file', META, {
        n: post.lines.findIndex((line) => /^cover\s*:/.test(line)) + 1 || 2,
        message: `대표 사진이 없어요: ${cover}`,
        hint: 'public/ 아래 경로이거나 https 주소여야 해요. 비우면 타이포그래피 커버가 자동으로 그려져요.',
      }),
    );
  }

  /* ── P0/P1 · 내부 경로 ──────────────────────────────── */
  const hardBroken = [];
  const softBroken = [];
  for (const link of post.links) {
    const result = resolveInternal(link.href, ctx);
    if (result.ok) continue;
    (result.soft ? softBroken : hardBroken).push({ ...link, reason: result.reason });
  }
  if (hardBroken.length) {
    out.push(
      finding(SEV.P0, 'seo.link.internal-missing', META, {
        n: hardBroken[0].n,
        count: hardBroken.length,
        message: `내부 링크가 가리키는 곳이 없어요: ${hardBroken[0].reason}`,
        hint: '글 주소는 /posts/파일이름/ 이고, 사진은 public/ 아래에 있어야 해요.',
        lines: hardBroken.map((item) => item.n),
      }),
    );
  }
  if (softBroken.length) {
    out.push(
      finding(SEV.P1, 'seo.link.anchor-missing', META, {
        n: softBroken[0].n,
        count: softBroken.length,
        message: `앵커(#)가 글에 없는 제목을 가리켜요: ${softBroken[0].reason}`,
        hint: '헤딩을 고쳤다면 링크의 #주소도 같이 맞춰 주세요.',
        lines: softBroken.map((item) => item.n),
      }),
    );
  }

  /* ── P0 · 없는 사진 ─────────────────────────────────── */
  const missingImages = post.images.filter(
    (image) => image.src.startsWith('/') && !ctx.publicFiles.has(image.src.split('?')[0]),
  );
  if (missingImages.length) {
    out.push(
      finding(SEV.P0, 'seo.image.missing-file', META, {
        n: missingImages[0].n,
        count: missingImages.length,
        message: `본문 사진 파일이 없어요: ${missingImages[0].src}`,
        hint: 'public/ 아래에 파일을 넣거나 경로를 고쳐 주세요. 깨진 사진 아이콘이 그대로 나와요.',
        lines: missingImages.map((image) => image.n),
      }),
    );
  }

  /* ── P1 · 제목·소개글 길이 ──────────────────────────── */
  if (title && (title.length < TITLE_GOOD[0] || title.length > TITLE_GOOD[1])) {
    out.push(
      finding(SEV.P1, 'seo.title.length', META, {
        n: 2,
        message: `제목이 ${title.length}자예요 (권장 ${TITLE_GOOD[0]}~${TITLE_GOOD[1]}자)`,
        hint: '모바일 검색결과에서 잘리지 않게, 핵심 키워드를 앞에 두고 줄여 보세요.',
      }),
    );
  }
  if (description && (description.length < DESC_GOOD[0] || description.length > DESC_GOOD[1])) {
    out.push(
      finding(SEV.P1, 'seo.description.length', META, {
        n: 2,
        message: `소개글이 ${description.length}자예요 (권장 ${DESC_GOOD[0]}~${DESC_GOOD[1]}자)`,
        hint: '검색결과에 보이는 두 줄 안에 결론과 숫자를 넣어 주세요.',
      }),
    );
  }

  /* ── P1 · 중복 ──────────────────────────────────────── */
  if (!post.draft) {
    const sameTitle = ctx.posts.filter(
      (other) =>
        !self(other.file, post.file) && !other.draft && text(other.frontmatter.data.title) === title && title,
    );
    if (sameTitle.length) {
      out.push(
        finding(SEV.P1, 'seo.title.duplicate', META, {
          n: 2,
          message: `같은 제목의 글이 있어요: ${sameTitle.map((item) => item.file).join(', ')}`,
          hint: '검색엔진이 어느 쪽을 보여 줄지 몰라 둘 다 손해예요.',
        }),
      );
    }
    const sameDesc = ctx.posts.filter(
      (other) =>
        !self(other.file, post.file) &&
        !other.draft &&
        text(other.frontmatter.data.description) &&
        text(other.frontmatter.data.description) === description,
    );
    if (sameDesc.length) {
      out.push(
        finding(SEV.P1, 'seo.description.duplicate', META, {
          n: 2,
          message: `같은 소개글을 쓰는 글이 있어요: ${sameDesc.map((item) => item.file).join(', ')}`,
          hint: '소개글은 글마다 달라야 검색결과에서 구분돼요.',
        }),
      );
    }
  }

  /* ── P1 · 대체텍스트 ────────────────────────────────── */
  if (cover && !coverAlt) {
    out.push(
      finding(SEV.P1, 'seo.cover.alt-missing', META, {
        n: post.lines.findIndex((line) => /^cover\s*:/.test(line)) + 1 || 2,
        message: '대표 사진에 coverAlt가 없어요',
        hint: '사진을 설명하는 한 줄을 넣으면 OG 카드와 스크린리더가 같이 좋아져요.',
      }),
    );
  }
  const noAlt = post.images.filter((image) => !image.alt);
  if (noAlt.length) {
    out.push(
      finding(SEV.P1, 'seo.image.alt-missing', META, {
        n: noAlt[0].n,
        count: noAlt.length,
        message: `대체텍스트가 없는 사진이 ${noAlt.length}장 있어요`,
        hint: '![[사진 설명](/images/a.jpg) 처럼 대괄호 안에 설명을 적어요.',
        lines: noAlt.map((image) => image.n),
      }),
    );
  }

  /* ── P1 · 구조 ──────────────────────────────────────── */
  const h2 = post.headings.filter((heading) => heading.depth === 2);
  if (h2.length < 3 && post.charCount > 1200) {
    out.push(
      finding(SEV.P1, 'seo.heading.too-few', META, {
        n: post.headings[0]?.n ?? null,
        message: `소제목(H2)이 ${h2.length}개뿐이에요`,
        hint: '검색엔진과 생성형 검색 모두 소제목 단위로 글을 나눠 읽어요. 3개 이상으로 나눠 주세요.',
      }),
    );
  }

  const internalLinks = post.links.filter((link) => link.href.startsWith('/'));
  if (!internalLinks.length && !post.draft) {
    out.push(
      finding(SEV.P1, 'seo.link.internal-none', META, {
        n: null,
        message: '내부 링크가 하나도 없어요',
        hint: '관련 글 하나만 걸어도 체류시간과 크롤링이 같이 올라가요.',
      }),
    );
  }

  const slugBad = /[^a-z0-9-]/.test(post.slug) || post.slug !== post.slug.toLowerCase();
  if (slugBad) {
    out.push(
      finding(SEV.P1, 'seo.slug.format', META, {
        n: null,
        message: `파일 이름이 주소 규칙(영문 소문자·하이픈)을 벗어났어요: ${post.slug}`,
        hint: '한글·대문자·밑줄이 들어가면 공유했을 때 주소가 지저분해져요.',
      }),
    );
  }

  /* ── P1 · SEO 주석과 실제 값이 어긋나는지 ───────────── */
  const seoComment = parseSeoComment(post);
  if (seoComment) {
    const listed = seoComment.fields['내부 링크'];
    if (listed) {
      const paths = listed.split(/[,\s]+/).filter((item) => item.startsWith('/'));
      const broken = paths
        .map((href) => ({ href, result: resolveInternal(href, ctx) }))
        .filter((item) => !item.result.ok);
      if (broken.length) {
        out.push(
          finding(SEV.P0, 'seo.comment.link-missing', META, {
            n: seoComment.line,
            count: broken.length,
            message: `SEO 주석에 적힌 내부 링크가 없어요: ${broken.map((item) => item.href).join(', ')}`,
            hint: '주석의 내부 링크는 실제로 건 링크와 같아야 해요.',
          }),
        );
      }
    }
    const noted = seoComment.fields['메타 디스크립션'];
    if (noted && normalize(noted) !== normalize(description)) {
      out.push(
        finding(SEV.P1, 'seo.comment.description-drift', META, {
          n: seoComment.line,
          message: 'SEO 주석의 메타 디스크립션이 frontmatter의 description과 달라요',
          hint: '한쪽만 고치면 기록이 어긋나요. 지금 쓰는 문장으로 맞춰 주세요.',
        }),
      );
    }
  } else if (!post.draft) {
    out.push(
      finding(SEV.P2, 'seo.comment.missing', META, {
        n: null,
        message: '글 끝 SEO 메모(<!-- SEO ... -->)가 없어요',
        hint: '대표 키워드·검색 의도·내부 링크를 적어 두면 다음 수정이 빨라져요.',
      }),
    );
  }

  /* ── P2 · 태그 ──────────────────────────────────────── */
  if (!tags.length) {
    out.push(
      finding(SEV.P2, 'seo.tags.empty', META, { n: 2, message: '태그가 비었어요', hint: '3~6개면 관련 글 묶기에 충분해요.' }),
    );
  }
  const dupTags = tags.filter((tag, index) => tags.indexOf(tag) !== index);
  if (dupTags.length) {
    out.push(
      finding(SEV.P2, 'seo.tags.duplicate', META, {
        n: 2,
        message: `태그가 겹쳐요: ${[...new Set(dupTags)].join(', ')}`,
      }),
    );
  }
  if (tags.length > 10) {
    out.push(
      finding(SEV.P2, 'seo.tags.many', META, { n: 2, message: `태그가 ${tags.length}개로 많아요`, hint: '태그가 많으면 주제가 흐려져요. 10개 이하를 권해요.' }),
    );
  }

  /* ── P2 · 예약 발행 ─────────────────────────────────── */
  const pub = Date.parse(text(data.pubDate));
  if (!Number.isNaN(pub) && pub > Date.now()) {
    out.push(
      finding(SEV.P2, 'seo.pubdate.future', META, {
        n: 2,
        message: `발행일이 미래(${text(data.pubDate)})라 그날까지 사이트에 안 보여요`,
        hint: '의도한 예약 발행이면 그대로 두세요.',
      }),
    );
  }

  /* ── P2 · GEO(생성형 검색) ──────────────────────────── */
  const questionHeadings = post.headings.filter(
    (heading) => /\?$/.test(heading.text) || /(까요|나요|인가요|되나요)$/.test(heading.text.replace(/\?$/, '')),
  );
  // 본문에서 **Q. …** 로 받는 FAQ도 질문 신호로 칩니다.
  const qaLines = post.prose.filter(({ text: line }) => /^\*\*Q[\.?]/.test(line.trim()));
  if (!questionHeadings.length && !qaLines.length) {
    out.push(
      finding(SEV.P2, 'geo.question-heading', META, {
        n: null,
        message: '질문형 소제목이 없어요',
        hint: 'AI 검색은 "왜/얼마/어떻게" 질문에 그대로 답하는 글을 인용해요.',
      }),
    );
  }

  const hasList = post.lines.some((line) => /^\s{0,3}([-*+]|\d+\.)\s+\S/.test(line));
  if (!hasList && !post.tables.length) {
    out.push(
      finding(SEV.P2, 'geo.no-structured-block', META, {
        n: null,
        message: '목록이나 표가 없어요',
        hint: '숫자·조건은 표로, 순서는 번호 목록으로 두면 인용되기 쉬워요.',
      }),
    );
  }

  const external = post.links.filter((link) => /^https?:\/\//.test(link.href));
  if (!external.length) {
    out.push(
      finding(SEV.P2, 'geo.external-source', META, {
        n: null,
        message: '외부 출처 링크가 없어요',
        hint: '공식 문서·고시 원문 링크 하나면 신뢰 신호(E-E-A-T)가 붙어요.',
      }),
    );
  }

  const bodyText = post.body;
  const hasNumbers = /\d+\s*(%|원|만\s*원|억)/.test(bodyText);
  const hasDateAnchor = /(20\d\d년|기준|개정|시행)/.test(bodyText);
  if (hasNumbers && !hasDateAnchor) {
    out.push(
      finding(SEV.P2, 'geo.no-date-anchor', META, {
        n: null,
        message: '숫자는 많은데 기준 시점이 없어요',
        hint: '"2026년 12월 기준" 한 줄을 붙이면 오래된 글과 구분돼요.',
      }),
    );
  }

  const tail = post.prose.slice(-4).map((item) => item.text).join(' ');
  if (!/(이 글은|본 글은|기준으로|자료로|출처)/.test(tail)) {
    out.push(
      finding(SEV.P2, 'geo.source-note', META, {
        n: null,
        message: '글 끝에 기준·출처 한 줄이 없어요',
        hint: '"이 글은 2026년 12월 기준 ○○ 자료로 작성했어요" 형태를 권해요.',
      }),
    );
  }

  /* ── P2 · 소개글이 제목을 그대로 반복 ───────────────── */
  if (description && title && normalize(description).slice(0, 12) === normalize(title).slice(0, 12)) {
    out.push(
      finding(SEV.P2, 'seo.description.repeats-title', META, {
        n: 2,
        message: '소개글이 제목과 같은 말로 시작해요',
        hint: '소개글은 결론·숫자·조건을 담는 자리예요.',
      }),
    );
  }

  /* ── P2 · 본문 글자 수 ──────────────────────────────── */
  if (!post.draft && visualLength(post.prose.map((item) => item.text).join('')) < 600) {
    out.push(
      finding(SEV.P2, 'seo.content.short', META, {
        n: null,
        message: '본문이 600자 미만이에요',
        hint: '검색으로 들어온 사람이 답을 얻기엔 짧아요. 조건·예외를 한 단락 더 붙여 보세요.',
      }),
    );
  }

  return out;
}
