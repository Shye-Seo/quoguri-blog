/**
 * 간편 로그인 보관함 테스트
 *
 *   node --test tests/vault.test.mjs
 *
 * 암호화 왕복, 잘못된 비밀번호, 변조, 그리고 평문 토큰이 저장소에 남지 않는지 확인합니다.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  KDF,
  MIN_PASSWORD_LENGTH,
  VaultError,
  cryptoAvailable,
  openVault,
  passwordIssue,
  readVault,
  sealVault,
  toBase64,
  fromBase64,
} from '../src/admin/vault.js';

const TOKEN = 'github_pat_11ABCDEFG0abcdefghijklmnop_QRSTUVWXYZ0123456789';
const PASSWORD = 'guri-2026';

test('Web Crypto를 쓸 수 있다 (Node 20+ / https 브라우저)', () => {
  assert.equal(cryptoAvailable(), true);
  assert.equal(KDF.hash, 'SHA-256');
  assert.ok(KDF.iterations >= 210000, 'PBKDF2 반복 횟수');
});

test('base64는 바이트를 그대로 되돌린다', () => {
  const bytes = new Uint8Array([0, 1, 2, 127, 128, 255, 42]);
  assert.deepEqual(Array.from(fromBase64(toBase64(bytes))), Array.from(bytes));
});

test('봉인한 키는 비밀번호로만 열린다', async () => {
  const vault = await sealVault({
    password: PASSWORD,
    token: TOKEN,
    login: 'some-user',
    repo: 'some-user/quoguri-blog',
  });

  const opened = await openVault(vault, PASSWORD);
  assert.equal(opened.token, TOKEN);
  assert.equal(opened.login, 'some-user');
  assert.equal(opened.repo, 'some-user/quoguri-blog');

  await assert.rejects(
    () => openVault(vault, 'guri-2027'),
    (error) => error instanceof VaultError && error.code === 'bad_password',
  );
});

test('저장되는 JSON에는 토큰도 비밀번호도 평문으로 없다', async () => {
  const vault = await sealVault({
    password: PASSWORD,
    token: TOKEN,
    login: 'some-user',
    repo: 'some-user/quoguri-blog',
  });
  const json = JSON.stringify(vault);

  assert.ok(!json.includes(TOKEN), '토큰 평문');
  assert.ok(!json.includes('github_pat_'), '토큰 접두사');
  assert.ok(!json.includes(PASSWORD), '비밀번호 평문');
  assert.equal(vault.kdf.name, 'PBKDF2');
  assert.equal(vault.cipher.name, 'AES-GCM');
  assert.ok(vault.kdf.salt.length > 0 && vault.cipher.iv.length > 0);
  assert.ok(vault.data.length > TOKEN.length);
});

test('같은 키·비밀번호라도 salt/iv가 달라 암호문이 매번 다르다', async () => {
  const a = await sealVault({ password: PASSWORD, token: TOKEN, login: 'u', repo: 'u/r' });
  const b = await sealVault({ password: PASSWORD, token: TOKEN, login: 'u', repo: 'u/r' });
  assert.notEqual(a.kdf.salt, b.kdf.salt);
  assert.notEqual(a.cipher.iv, b.cipher.iv);
  assert.notEqual(a.data, b.data);
});

test('암호문이나 계정 정보를 바꾸면 열리지 않는다', async () => {
  const vault = await sealVault({
    password: PASSWORD,
    token: TOKEN,
    login: 'some-user',
    repo: 'some-user/quoguri-blog',
  });

  const tampered = { ...vault, data: `${vault.data.slice(0, -4)}AAAA` };
  await assert.rejects(() => openVault(tampered, PASSWORD), VaultError);

  const moved = { ...vault, meta: { ...vault.meta, login: 'another-user' } };
  await assert.rejects(() => openVault(moved, PASSWORD), VaultError);
});

test('간편 비밀번호는 4자 이상, 공백만은 안 된다', async () => {
  assert.equal(MIN_PASSWORD_LENGTH, 4);
  assert.match(passwordIssue('123'), /4자 이상/);
  assert.match(passwordIssue('    '), /입력/);
  assert.equal(passwordIssue('1234'), '');
  assert.match(passwordIssue('a'.repeat(200)), /128자/);

  await assert.rejects(
    () => sealVault({ password: '12', token: TOKEN, login: 'u', repo: 'u/r' }),
    (error) => error instanceof VaultError && error.code === 'weak_password',
  );
  await assert.rejects(
    () => sealVault({ password: PASSWORD, token: '', login: 'u', repo: 'u/r' }),
    (error) => error instanceof VaultError && error.code === 'no_token',
  );
});

test('보관함이 없으면 readVault는 null', () => {
  assert.equal(readVault(), null);
});

test('관리자 코드는 토큰을 평문으로 localStorage에 남기지 않는다', () => {
  const dir = path.resolve(import.meta.dirname, '../src/admin');
  const main = readFileSync(path.join(dir, 'main.js'), 'utf8');

  assert.ok(!/localStorage\.setItem\(\s*TOKEN_KEY/.test(main), 'localStorage에 평문 토큰 저장');
  assert.ok(!/remember\s*\?\s*localStorage/.test(main), '기억하기 분기');
  assert.match(main, /sessionStorage\.setItem\(TOKEN_KEY, token\)/, '세션 저장은 유지');
  assert.match(main, /sealVault\(/, '간편 비밀번호 봉인');
  assert.match(main, /openVault\(/, '간편 비밀번호 해제');
  assert.match(main, /getUser\(\)/, 'GitHub API로 키 확인');
});
