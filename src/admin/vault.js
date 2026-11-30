/**
 * 간편 로그인 보관함 — GitHub 토큰을 브라우저에서 암호화해 둡니다.
 *
 * · GitHub 토큰은 사용자가 정한 '간편 비밀번호'에서 PBKDF2(SHA-256)로 끌어낸
 *   AES-GCM 256 키로만 암호화되고, 그 결과만 localStorage에 남습니다.
 * · 비밀번호 자체는 어디에도 저장하지 않습니다. (검증은 복호화 성공 여부로만)
 * · salt 16바이트와 iv 12바이트는 매번 새로 뽑고, 계정·저장소 이름을
 *   additionalData로 묶어 다른 곳에 붙여 넣은 암호문도 열리지 않게 했습니다.
 * · Web Crypto는 보안 컨텍스트(https·localhost)에서만 동작하므로,
 *   쓸 수 없는 환경에서는 이 모듈을 쓰지 않고 세션 로그인으로 대체합니다.
 */

export const VAULT_KEY = 'qg-admin-vault-v1';
export const VAULT_VERSION = 1;
export const KDF = { name: 'PBKDF2', hash: 'SHA-256', iterations: 310000 };
export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 128;

const SALT_BYTES = 16;
const IV_BYTES = 12;

export class VaultError extends Error {
  constructor(message, code = 'vault') {
    super(message);
    this.name = 'VaultError';
    this.code = code;
  }
}

const webCrypto = () => globalThis.crypto;

export function cryptoAvailable() {
  const api = webCrypto();
  return Boolean(api && api.subtle && typeof api.getRandomValues === 'function');
}

/* ── 바이트 ↔ base64 ──────────────────────────────────── */
export function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(text) {
  const clean = String(text || '').replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/* ── 비밀번호 규칙 ────────────────────────────────────── */
export function passwordIssue(password) {
  const value = String(password ?? '');
  if (!value.trim()) return '간편 비밀번호를 입력해 주세요.';
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `간편 비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상으로 정해 주세요.`;
  }
  if (value.length > MAX_PASSWORD_LENGTH) {
    return `간편 비밀번호는 ${MAX_PASSWORD_LENGTH}자까지만 쓸 수 있어요.`;
  }
  return '';
}

/* ── 암호화 · 복호화 ──────────────────────────────────── */
function additionalData(meta) {
  return new TextEncoder().encode(
    `qg-admin-vault:v${VAULT_VERSION}:${meta.login || ''}:${meta.repo || ''}`,
  );
}

async function deriveKey(password, salt, iterations) {
  const api = webCrypto();
  const material = await api.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(password)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return api.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: KDF.hash },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * 토큰을 비밀번호로 봉인합니다. 돌려주는 객체는 그대로 JSON으로 저장할 수 있고,
 * 안에는 토큰도 비밀번호도 평문으로 들어 있지 않습니다.
 */
export async function sealVault({ password, token, login = '', repo = '' }) {
  const issue = passwordIssue(password);
  if (issue) throw new VaultError(issue, 'weak_password');
  if (!token) throw new VaultError('저장할 GitHub 키가 없어요.', 'no_token');
  if (!cryptoAvailable()) {
    throw new VaultError('이 브라우저(보안 연결)에서는 암호화를 쓸 수 없어요.', 'no_crypto');
  }

  const api = webCrypto();
  const salt = api.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = api.getRandomValues(new Uint8Array(IV_BYTES));
  const meta = { login: String(login || ''), repo: String(repo || '') };
  const key = await deriveKey(password, salt, KDF.iterations);
  const payload = JSON.stringify({ token, login: meta.login, repo: meta.repo });
  const sealed = await api.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(meta) },
    key,
    new TextEncoder().encode(payload),
  );

  return {
    v: VAULT_VERSION,
    kdf: {
      name: KDF.name,
      hash: KDF.hash,
      iterations: KDF.iterations,
      salt: toBase64(salt),
    },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(new Uint8Array(sealed)),
    meta: { ...meta, savedAt: new Date().toISOString() },
  };
}

/** 봉인된 보관함을 비밀번호로 엽니다. 비밀번호가 다르면 VaultError(bad_password). */
export async function openVault(vault, password) {
  if (!vault || vault.v !== VAULT_VERSION) {
    throw new VaultError('저장된 키를 읽을 수 없어요. 초기화한 뒤 다시 설정해 주세요.', 'bad_vault');
  }
  if (!cryptoAvailable()) {
    throw new VaultError('이 브라우저(보안 연결)에서는 잠금을 풀 수 없어요.', 'no_crypto');
  }
  const meta = { login: vault.meta?.login || '', repo: vault.meta?.repo || '' };

  let key;
  try {
    key = await deriveKey(
      password,
      fromBase64(vault.kdf?.salt),
      Number(vault.kdf?.iterations) || KDF.iterations,
    );
  } catch {
    throw new VaultError('저장된 키를 읽을 수 없어요. 초기화한 뒤 다시 설정해 주세요.', 'bad_vault');
  }

  let plain;
  try {
    plain = await webCrypto().subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64(vault.cipher?.iv),
        additionalData: additionalData(meta),
      },
      key,
      fromBase64(vault.data),
    );
  } catch {
    throw new VaultError('간편 비밀번호가 맞지 않아요.', 'bad_password');
  }

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new VaultError('저장된 키가 손상됐어요. 초기화한 뒤 다시 설정해 주세요.', 'bad_vault');
  }
  if (!payload || typeof payload.token !== 'string' || !payload.token) {
    throw new VaultError('저장된 키가 손상됐어요. 초기화한 뒤 다시 설정해 주세요.', 'bad_vault');
  }

  return { token: payload.token, login: payload.login || meta.login, repo: payload.repo || meta.repo };
}

/* ── localStorage 보관 ────────────────────────────────── */
const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** 저장된 보관함. 없거나 형식이 깨졌으면 null. */
export function readVault() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(VAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== VAULT_VERSION) return null;
    if (!parsed.kdf?.salt || !parsed.cipher?.iv || !parsed.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeVault(vault) {
  const store = storage();
  if (!store) throw new VaultError('이 브라우저는 저장을 허용하지 않아요.', 'no_storage');
  try {
    store.setItem(VAULT_KEY, JSON.stringify(vault));
  } catch {
    throw new VaultError('브라우저 저장 공간이 꽉 찼거나 저장이 막혀 있어요.', 'no_storage');
  }
}

export function clearVault() {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(VAULT_KEY);
  } catch {
    /* noop */
  }
}

export const hasVault = () => Boolean(readVault());

/** 화면에 보여 줄 계정·저장소 정보 */
export function vaultLabel(vault) {
  return {
    login: String(vault?.meta?.login || '').replace(/^@/, ''),
    repo: String(vault?.meta?.repo || ''),
    savedAt: String(vault?.meta?.savedAt || ''),
  };
}
