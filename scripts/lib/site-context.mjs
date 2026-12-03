/**
 * 사이트 맥락 — 링크가 실제로 존재하는 주소인지 판단할 때 쓰는 색인
 * ================================================================
 * 글 파일만 보고는 "이 내부 링크가 진짜 페이지인지" 알 수 없습니다.
 * 그래서 한 번만 훑어서 다음을 만들어 둡니다.
 *   posts      : 글 목록(slug·임시저장 여부·헤딩 앵커)
 *   routes     : src/pages 아래 정적 페이지 주소
 *   categories : content.config.ts의 category enum
 *   publicFiles: public/ 아래 실제 파일
 */

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

import { parseFrontmatter, scanPost, slugifyHeading } from './post.mjs';

export const resolveRoot = () => path.resolve(import.meta.dirname, '../..');

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function readCategories(root) {
  const file = path.join(root, 'src/content.config.ts');
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  const match = /category:\s*z\.enum\(\[([^\]]+)\]\)/.exec(text);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((item) => item.trim().replace(/^['"`]|['"`]$/g, ''))
    .filter(Boolean);
}

function buildRoutes(root) {
  const pagesDir = path.join(root, 'src/pages');
  const files = walk(pagesDir);
  const staticRoutes = new Set();
  const dynamicRoutes = [];

  for (const file of files) {
    const rel = path.relative(pagesDir, file).split(path.sep).join('/');
    const route = rel
      .replace(/\.(astro|ts|js|md|mdx)$/, '')
      .replace(/\/?index$/, '')
      .replace(/\/$/, '');
    if (rel.includes('[')) {
      dynamicRoutes.push('/' + route);
      continue;
    }
    staticRoutes.add(route === '' ? '/' : `/${route}/`);
  }
  return { staticRoutes, dynamicRoutes };
}

export function loadSiteContext(root = resolveRoot()) {
  const blogDir = path.join(root, 'src/content/blog');
  const files = readdirSync(blogDir).filter((file) => /\.mdx?$/.test(file)).sort();

  const posts = files.map((file) => {
    const full = path.join(blogDir, file);
    const raw = readFileSync(full, 'utf8');
    const frontmatter = parseFrontmatter(raw);
    const slug = file.replace(/\.mdx?$/, '');
    return {
      file,
      full,
      slug,
      raw,
      frontmatter,
      draft: frontmatter.data.draft === true,
      title: String(frontmatter.data.title ?? ''),
      description: String(frontmatter.data.description ?? ''),
      category: String(frontmatter.data.category ?? ''),
      tags: Array.isArray(frontmatter.data.tags) ? frontmatter.data.tags : [],
      pubDate: String(frontmatter.data.pubDate ?? ''),
    };
  });

  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const anchorCache = new Map();
  const anchorsOf = (slug) => {
    if (!anchorCache.has(slug)) {
      const post = bySlug.get(slug);
      anchorCache.set(
        slug,
        post ? new Set(scanPost(post.raw).headings.map((heading) => slugifyHeading(heading.text))) : new Set(),
      );
    }
    return anchorCache.get(slug);
  };

  const publicDir = path.join(root, 'public');
  const publicFiles = new Set(
    walk(publicDir).map((file) => '/' + path.relative(publicDir, file).split(path.sep).join('/')),
  );

  const siteConfig = existsSync(path.join(root, 'src/content/pages/site.json'))
    ? JSON.parse(readFileSync(path.join(root, 'src/content/pages/site.json'), 'utf8'))
    : {};

  return {
    root,
    posts,
    bySlug,
    anchorsOf,
    categories: readCategories(root),
    publicFiles,
    ...buildRoutes(root),
    siteConfig,
  };
}

/**
 * 내부 주소 하나를 실제 존재 여부로 판정합니다.
 * @returns {{ok:boolean, reason?:string, slug?:string, anchor?:string}}
 */
export function resolveInternal(href, ctx) {
  const raw = String(href ?? '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//')) return { ok: true };

  const [pathnameRaw, hash = ''] = raw.split('#');
  const pathname = pathnameRaw.split('?')[0];
  const anchor = hash.trim();

  const postMatch = /^\/posts\/([^/]+)\/?$/.exec(pathname);
  if (postMatch) {
    const slug = decodeURIComponent(postMatch[1]);
    const post = ctx.bySlug.get(slug);
    if (!post) return { ok: false, reason: `글이 없어요 (/posts/${slug}/)`, slug };
    if (post.draft) return { ok: false, reason: `임시저장 글이라 배포하면 404가 나요 (/posts/${slug}/)`, slug };
    if (anchor) {
      const anchors = ctx.anchorsOf(slug);
      if (anchors.size && !anchors.has(decodeURIComponent(anchor))) {
        return { ok: false, soft: true, reason: `글은 있지만 '${anchor}' 앵커가 없어요`, slug, anchor };
      }
    }
    return { ok: true, slug, anchor };
  }

  const categoryMatch = /^\/category\/([^/]+)\/?$/.exec(pathname);
  if (categoryMatch) {
    const slug = decodeURIComponent(categoryMatch[1]);
    if (!ctx.categories.includes(slug)) return { ok: false, reason: `없는 카테고리예요 (${slug})` };
    return { ok: true };
  }

  if (ctx.publicFiles.has(pathname)) return { ok: true };

  const withSlash = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (ctx.staticRoutes.has(pathname) || ctx.staticRoutes.has(withSlash)) return { ok: true };

  // 정적 파일 확장자면 public에 있어야 합니다.
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) {
    return { ok: false, reason: `public/ 아래에 없는 파일이에요 (${pathname})` };
  }

  return { ok: false, reason: `페이지가 없어요 (${pathname})` };
}
