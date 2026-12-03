/**
 * 글 파일 해석기 — 발행 전 3중 검사(scripts/blog-3check.mjs)가 쓰는 공통 파서
 * =====================================================================
 * 바깥 패키지 없이 도는 것을 목표로 프론트매터·코드펜스·표·링크를 직접 읽습니다.
 * (Astro 빌드와 결과가 어긋나지 않도록, 검사는 항상 '원문 그대로'를 기준으로 합니다.)
 *
 *   parseFrontmatter(text)   프론트매터만 해석
 *   scanPost(raw, meta)      글 한 편을 줄 단위 노드로 분해
 *   splitTableRow(line)      표 한 줄을 칸으로 나눔 (이스케이프·인라인 코드 존중)
 *   slugifyHeading(text)     헤딩 앵커 주소 (GitHub slugger와 같은 규칙)
 */

const FM_OPEN = /^---\s*$/;

function splitList(inner) {
  const out = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (quote) {
      current += char;
      if (char === quote && inner[i - 1] !== '\\') quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === ',') {
      out.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) out.push(current);
  return out.map((item) => item.trim()).filter(Boolean);
}

export function unquote(value) {
  const text = String(value ?? '').trim();
  const first = text[0];
  if ((first === "'" || first === '"') && text.length >= 2 && text.endsWith(first)) {
    return text.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
  }
  return text;
}

function parseScalar(value, lineNo, errors) {
  const first = value[0];
  if (first === '"' || first === "'") {
    if (value.length < 2 || !value.endsWith(first)) {
      errors.push(`${lineNo}번째 줄: 따옴표가 닫히지 않았어요`);
      return value.slice(1);
    }
    return unquote(value);
  }
  if (value.startsWith('[')) {
    if (!value.endsWith(']')) {
      errors.push(`${lineNo}번째 줄: 대괄호 목록이 닫히지 않았어요`);
      return value;
    }
    const inner = value.slice(1, -1).trim();
    return inner ? splitList(inner).map(unquote) : [];
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  return value;
}

/**
 * 프론트매터 해석
 * @returns {{ok:boolean, data:Record<string, unknown>, errors:string[], bodyStart:number}}
 *   bodyStart: 본문이 시작하는 0-based 줄 번호
 */
export function parseFrontmatter(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const errors = [];
  if (!FM_OPEN.test(lines[0] ?? '')) {
    return { ok: false, data: {}, errors: ['첫 줄이 프론트매터 시작(---)이 아니에요'], bodyStart: 0 };
  }
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (FM_OPEN.test(lines[i])) {
      end = i;
      break;
    }
  }
  if (end === -1) {
    return { ok: false, data: {}, errors: ['프론트매터 닫는 --- 가 없어요'], bodyStart: 0 };
  }

  const data = {};
  let lastKey = null;
  for (let i = 1; i < end; i += 1) {
    const lineNo = i + 1;
    const rawLine = lines[i];
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;

    const item = /^\s*-\s+(.*)$/.exec(rawLine);
    if (item) {
      if (!lastKey) {
        errors.push(`${lineNo}번째 줄: 목록에 키가 없어요`);
        continue;
      }
      if (!Array.isArray(data[lastKey])) data[lastKey] = data[lastKey] ? [data[lastKey]] : [];
      data[lastKey].push(unquote(item[1]));
      continue;
    }

    const pair = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(rawLine);
    if (!pair) {
      errors.push(`${lineNo}번째 줄: '키: 값' 형태가 아니에요 ("${rawLine.trim().slice(0, 40)}")`);
      continue;
    }
    const [, key, rest] = pair;
    lastKey = key;
    if (!rest.trim()) {
      data[key] = '';
      continue;
    }
    data[key] = parseScalar(rest.trim(), lineNo, errors);
  }

  return { ok: errors.length === 0, data, errors, bodyStart: end + 1 };
}

/** 표 한 줄을 칸으로 나눕니다. `\|` 이스케이프와 백틱 안의 `|`는 구분자로 보지 않습니다. */
export function splitTableRow(line) {
  const text = String(line).trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  let inCode = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\\' && text[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (char === '`') {
      inCode = !inCode;
      current += char;
      continue;
    }
    if (char === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

export const isSeparatorRow = (line) =>
  /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(String(line));

/** 헤딩 텍스트 → 앵커 주소 (한글 유지, 공백은 -, 문장부호 제거) */
export function slugifyHeading(text) {
  return String(text ?? '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

const LINK_RE = /(?<!!)\[([^\[\]]*)\]\(\s*([^()\s]+)(?:\s+"[^"]*")?\s*\)/g;
const IMAGE_RE = /!\[([^\]]*)\]\(\s*([^()\s]+)(?:\s+"[^"]*")?\s*\)/g;

/**
 * 글 한 편을 검사용 노드로 분해합니다.
 * 코드펜스·HTML 주석·표 안은 본문(prose)에서 빠지므로, 문체 검사가 코드 속 `—`나
 * 표의 빈칸 표기(`—`)를 오탐하지 않습니다.
 */
export function scanPost(raw, meta = {}) {
  const text = String(raw ?? '').replace(/\r\n?/g, '\n');
  const fm = parseFrontmatter(text);
  const lines = text.split('\n');
  const start = fm.bodyStart;

  const headings = [];
  const links = [];
  const images = [];
  const tables = [];
  const codeBlocks = [];
  const comments = [];
  const prose = [];
  const rawProse = [];
  const unclosedLinks = [];

  let fence = null;
  let comment = null;
  let table = null;

  const closeTable = () => {
    if (!table) return;
    const rows = table.rows;
    const hasSeparator = rows.length > 1 && isSeparatorRow(rows[1].text);
    table.header = rows[0] ? rows[0].cells : [];
    table.separator = hasSeparator ? rows[1] : null;
    table.body = hasSeparator ? rows.slice(2) : rows.slice(1);
    table.sepMissing = !hasSeparator;
    table = null;
  };

  for (let i = start; i < lines.length; i += 1) {
    const n = i + 1;
    const line = lines[i];

    if (fence) {
      const closeRe = new RegExp(`^\\s{0,3}${fence.char}{${fence.len},}\\s*$`);
      if (closeRe.test(line)) {
        fence.endLine = n;
        fence.closed = true;
        fence = null;
        continue;
      }
      fence.lines.push(line);
      continue;
    }

    if (comment) {
      const closeIdx = line.indexOf('-->');
      if (closeIdx >= 0) {
        comment.text += `\n${line.slice(0, closeIdx)}`;
        comment.endLine = n;
        comments.push(comment);
        comment = null;
        const after = line.slice(closeIdx + 3).trim();
        if (after) prose.push({ n, text: after });
      } else {
        comment.text += `\n${line}`;
      }
      continue;
    }

    const fenceOpen = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fenceOpen) {
      if (table) closeTable();
      const marker = fenceOpen[1];
      const info = fenceOpen[2].trim();
      fence = {
        char: marker[0],
        len: marker.length,
        lang: (info.split(/\s+/)[0] || '').toLowerCase(),
        info,
        startLine: n,
        endLine: null,
        closed: false,
        lines: [],
      };
      codeBlocks.push(fence);
      continue;
    }

    const commentOpen = line.indexOf('<!--');
    if (commentOpen >= 0) {
      if (table) closeTable();
      const rest = line.slice(commentOpen + 4);
      const closeIdx = rest.indexOf('-->');
      const before = line.slice(0, commentOpen).trim();
      if (closeIdx >= 0) {
        comments.push({ startLine: n, endLine: n, text: rest.slice(0, closeIdx) });
        const after = rest.slice(closeIdx + 3).trim();
        const merged = [before, after].filter(Boolean).join(' ');
        if (merged) prose.push({ n, text: merged });
      } else {
        comment = { startLine: n, endLine: null, text: rest };
        if (before) prose.push({ n, text: before });
      }
      continue;
    }

    if (/^\s*\|/.test(line)) {
      if (!table) {
        table = { startLine: n, rows: [], header: [], body: [], separator: null, sepMissing: false };
        tables.push(table);
      }
      table.rows.push({ n, text: line, cells: splitTableRow(line) });
      continue;
    }
    if (table) closeTable();

    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      headings.push({ n, depth: heading[1].length, text: heading[2].trim(), raw: line });
      continue;
    }

    collectInline(line, n);
    rawProse.push({ n, text: line });
    if (line.trim()) prose.push({ n, text: line });
  }

  if (table) closeTable();

  function collectInline(line, n) {
    IMAGE_RE.lastIndex = 0;
    let match;
    while ((match = IMAGE_RE.exec(line))) {
      images.push({ n, alt: match[1].trim(), src: match[2].trim() });
    }
    LINK_RE.lastIndex = 0;
    while ((match = LINK_RE.exec(line))) {
      links.push({ n, label: match[1].trim(), href: match[2].trim() });
    }
    // `](` 로 시작했는데 닫는 괄호가 없는 경우 (줄 단위로 확인)
    const opens = (line.match(/\]\(/g) || []).length;
    const closes = (line.match(/\)/g) || []).length;
    if (opens > 0 && closes < opens) unclosedLinks.push({ n, text: line });
  }

  const openFence = fence;
  const openComment = comment;

  return {
    meta,
    file: meta.file,
    slug: meta.slug,
    text,
    lines,
    frontmatter: fm,
    bodyStart: start,
    body: lines.slice(start).join('\n'),
    headings,
    links,
    images,
    tables,
    codeBlocks,
    comments,
    prose,
    rawProse,
    unclosedLinks,
    openFence,
    openComment,
    /** 본문 전체 글자 수 (공백 제외, 한글 기준에 가깝게) */
    charCount: lines.slice(start).join('\n').replace(/\s+/g, '').length,
    /** 표·코드·그림을 뺀 순수 문장 글자 수 */
    proseChars: prose.map((item) => item.text).join('').replace(/[#*>`_-]/g, '').replace(/\s+/g, '').length,
  };
}

/** 인라인 코드(`…`)를 지운 문장 — 문체 검사는 코드 속 기호를 보지 않습니다. */
export const withoutInlineCode = (line) => String(line).replace(/`[^`]*`/g, '·');

/** 따옴표로 감싼 예시 문장인지 (다른 사람 말·예시를 인용한 경우) */
export function isQuoted(line) {
  const text = String(line).trim();
  if (/^>/.test(text)) return true;
  if (/^[-*+]\s+["'“]/.test(text)) return true;
  if (/^["'“].*["'”]$/.test(text)) return true;
  return false;
}

/** 문장 나누기 (한국어 문장부호 기준, 너무 짧은 조각은 합침) */
export function splitSentences(text) {
  return String(text)
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/** 한글 글자 수 (공백 제외). 검색결과 잘림 판단에 씁니다. */
export const visualLength = (text) => String(text ?? '').replace(/\s+/g, '').length;
