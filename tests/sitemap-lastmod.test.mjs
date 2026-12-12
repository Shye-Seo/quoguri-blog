/**
 * 사이트맵 lastmod 단위 테스트
 *
 *   node --test tests/
 *
 * 글이 아닌 페이지에 lastmod가 붙으면 검색엔진이 lastmod를 믿지 않게 되므로,
 * 날짜는 글 파일에서만 꺼내는지 확인합니다.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { postLastmods } from '../src/lib/post-dates.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const BLOG_DIR = path.join(ROOT, 'src/content/blog');

function sampleDir(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'quoguri-lastmod-'));
  for (const [name, body] of Object.entries(files)) writeFileSync(path.join(dir, name), body);
  return dir;
}

test('updatedDate가 있으면 그 날짜를, 없으면 pubDate를 쓴다', () => {
  const dir = sampleDir({
    'updated.md': '---\ntitle: A\npubDate: 2026-11-01\nupdatedDate: 2026-12-05\n---\n본문',
    'published.md': '---\ntitle: B\npubDate: 2026-11-02\n---\n본문',
  });
  const map = postLastmods(dir);
  assert.equal(map.get('updated'), new Date('2026-12-05T09:00:00+09:00').toISOString());
  assert.equal(map.get('published'), new Date('2026-11-02T09:00:00+09:00').toISOString());
});

test('날짜가 없는 파일과 mdx가 아닌 파일은 넣지 않는다', () => {
  const dir = sampleDir({
    'none.md': '---\ntitle: 날짜 없음\n---\n본문',
    'note.txt': 'pubDate: 2026-11-03',
    'body.md': '---\ntitle: 본문에 날짜\n---\npubDate: 2026-11-04',
  });
  assert.deepEqual([...postLastmods(dir).keys()], []);
});

test('저장소의 글은 모두 lastmod를 가진다', () => {
  const map = postLastmods(BLOG_DIR);
  const posts = readdirSync(BLOG_DIR).filter((file) => /\.(md|mdx)$/.test(file));
  assert.ok(posts.length > 30, `글 ${posts.length}개`);
  for (const file of posts) {
    const slug = file.replace(/\.(md|mdx)$/, '');
    const date = map.get(slug);
    assert.ok(date, `${file} — lastmod 없음`);
    assert.match(date, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  }
});
