/**
 * 사이트맵 lastmod용 글 날짜 읽기
 * ---------------------------------
 * 글 파일의 frontmatter에서 updatedDate(없으면 pubDate)를 꺼냅니다.
 * 목록·홈 같은 페이지에는 쓰지 않습니다 — 빌드할 때마다 날짜가 바뀌면
 * 검색엔진이 lastmod를 믿지 않게 되기 때문입니다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const UPDATED = /^updatedDate:\s*'?"?(\d{4}-\d{2}-\d{2})/m;
const PUBLISHED = /^pubDate:\s*'?"?(\d{4}-\d{2}-\d{2})/m;

/** frontmatter 블록만 잘라 냅니다. (본문에 같은 이름이 나와도 무시) */
function frontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match ? match[1] : '';
}

/**
 * @param {string} dir 글 폴더 (src/content/blog)
 * @returns {Map<string, string>} 파일 이름(확장자 제외) → ISO 날짜
 */
export function postLastmods(dir) {
  const map = new Map();
  for (const entry of readdirSync(dir)) {
    if (!/\.(md|mdx)$/.test(entry)) continue;
    const head = frontmatter(readFileSync(path.join(dir, entry), 'utf8'));
    const date = head.match(UPDATED)?.[1] ?? head.match(PUBLISHED)?.[1];
    if (!date) continue;
    // 한국 시간 오전 9시 기준으로 맞춰 시간대 흔들림을 없앱니다.
    map.set(entry.replace(/\.(md|mdx)$/, ''), new Date(`${date}T09:00:00+09:00`).toISOString());
  }
  return map;
}
