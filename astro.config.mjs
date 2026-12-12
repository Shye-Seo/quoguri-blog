import { readdirSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import remarkGfm from 'remark-gfm';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { remarkReviewBlocks } from './src/lib/remark-review-blocks.js';
import { rehypeTableWrap } from './src/lib/rehype-table-wrap.js';
import { postLastmods } from './src/lib/post-dates.js';

/**
 * 배포 위치에 따라 아래 두 값을 바꾸면 됩니다. (README '도메인 연결' 참고)
 *
 *  1) GitHub Pages 프로젝트 페이지 (기본값)
 *     SITE_URL=https://shye-seo.github.io   BASE_PATH=/quoguri-blog
 *
 *  2) quoguri.com 커스텀 도메인 연결 후
 *     SITE_URL=https://quoguri.com          BASE_PATH=/
 */
const SITE_URL = (process.env.SITE_URL ?? 'https://shye-seo.github.io').replace(/\/+$/, '');
const BASE_PATH = process.env.BASE_PATH ?? '/quoguri-blog';
const base = !BASE_PATH || BASE_PATH === '/' ? undefined : BASE_PATH.replace(/\/+$/, '');

/**
 * 사이트맵 lastmod — 글 파일의 updatedDate(없으면 pubDate)를 그대로 씁니다.
 * 목록·홈처럼 글이 아닌 페이지에는 lastmod를 넣지 않습니다.
 */
const BLOG_DIR = path.resolve(import.meta.dirname, 'src/content/blog');

/** 빌드 한 번에 한 번만 읽습니다. */
let lastmodCache;
const lastmods = () => (lastmodCache ??= postLastmods(BLOG_DIR));

/**
 * 글 본문의 '/images/a.jpg', '/about/' 같은 루트 경로에 base를 붙여 줍니다.
 * (GitHub Pages 프로젝트 페이지처럼 하위 경로에 배포할 때 필요)
 */
function rehypeBasePaths(basePath) {
  if (!basePath) return () => {};
  const rewrite = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'element' && node.properties) {
      for (const key of ['href', 'src']) {
        const value = node.properties[key];
        if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) {
          node.properties[key] = `${basePath}${value}`;
        }
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(rewrite);
  };
  // unified 플러그인(attacher) 형태: 옵션을 받아 변환기를 돌려줍니다.
  return () => (tree) => rewrite(tree);
}

export default defineConfig({
  site: SITE_URL,
  base,
  trailingSlash: 'ignore',
  integrations: [
    // ```verdict / ```proscons / ```price 펜스를 리뷰 블록으로 바꾸는 플러그인은
    // 아래 markdown.processor 에 등록하면 MDX도 그대로 물려받습니다.
    mdx(),
    sitemap({
      // 관리자·검색결과·404는 사이트맵에서 제외합니다.
      filter: (page) =>
        !/\.(json|xml|txt)$/.test(page) &&
        !page.includes('/404') &&
        !page.includes('/admin') &&
        !page.includes('/search/'),
      serialize: (item) => {
        const homePath = base ? `${base.replace(/\/$/, '')}/` : '/';
        const pathname = new URL(item.url).pathname;
        const home = pathname === homePath;
        const isPost = pathname.includes('/posts/');
        const slug = isPost ? decodeURIComponent(pathname.split('/posts/').pop().replace(/\/$/, '')) : '';
        const lastmod = slug ? lastmods().get(slug) : undefined;
        return {
          ...item,
          ...(lastmod ? { lastmod } : {}),
          changefreq: isPost ? 'monthly' : 'weekly',
          priority: home ? 1 : isPost ? 0.8 : 0.6,
        };
      },
    }),
  ],
  markdown: {
    // 글 본문의 루트 경로(/about/, /images/…)에 배포 base를 붙여 주는 파이프라인
    processor: unified({
      // GFM은 직접 붙입니다. 기본값(singleTilde)이면 '2.5~3.5%' 같은 범위 표기가
      // 취소선으로 바뀌어 버리기 때문에, 물결표 두 개(~~)만 취소선으로 씁니다.
      gfm: false,
      smartypants: true,
      remarkPlugins: [[remarkReviewBlocks, { base }], [remarkGfm, { singleTilde: false }]],
      // 표를 가로 스크롤 래퍼로 감싸 본문 폭에서 표가 잘리지 않게 합니다.
      rehypePlugins: [rehypeTableWrap, rehypeBasePaths(base)],
    }),
    // 코드블록은 크림 바탕 + 어두운 글자 한 가지로. (다크 테마 변수를 섞지 않아 대비가 흐려지지 않습니다)
    shikiConfig: {
      theme: 'github-light',
      wrap: true,
    },
  },
});
