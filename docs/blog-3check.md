# 발행 전 3중 검사 (blog-3check)

글을 올리기 전에 **한 명령으로** 세 가지를 봅니다.

```bash
npm run check:post                       # 바뀐 글 검사 (없으면 전체)
npm run check:post -- --all              # 전체 글
npm run check:post -- isa-us-index-etf-guide   # 한 편만
npm run check:site                       # 사이트 공통 레이어(global.css·components)까지
npm run check:post -- --all --json       # CI·자동화용
npm run check:post -- --all --verbose    # P2까지 전부
npm run check:post -- --only=style       # 축 하나만 (design | seo | style)
```

- 바깥 패키지가 없습니다. Node 22+ 만 있으면 돕니다. (검사 자체는 빌드를 하지 않습니다)
- **P0가 하나라도 있으면 exit 1**, P1·P2는 경고만 냅니다. 그래서 CI에서 P0만 막으면 됩니다.
- **이 스크립트는 글을 고치지 않습니다.** 고칠 곳과 이유만 알려 줍니다.

---

## 1. 세 축

| 축 | 보는 것 | 결과 |
| --- | --- | --- |
| ① 구조·디자인 | 마크다운이 깨졌는지 + AI가 만든 티가 나는 신호 | `scripts/checks/markdown.mjs`, `design.mjs` |
| ② SEO·GEO | 필수 메타, 내부 경로, 길이·중복, 생성형 검색 신호 | `scripts/checks/seo.mjs` |
| ③ 문체 | AI식 대시, `-닷/-슴다`, 상투적 문장, 과장 | `scripts/checks/style.mjs` |

`P0` = 발행하면 화면이 깨지거나 검색에서 손해가 확정적인 것.
`P1` = 지금 고치는 게 좋은 것. `P2` = 알아만 두면 되는 것.

## 2. P0 규칙 (발행 차단)

| 규칙 | 내용 |
| --- | --- |
| `md.frontmatter` | 프론트매터를 읽지 못함(따옴표·대괄호 안 닫힘 등) |
| `md.fence.unclosed` | 코드펜스가 닫히지 않아 아래 글이 전부 코드가 됨 |
| `md.comment.unclosed` | `<!--` 주석이 닫히지 않아 본문이 화면에 안 보임 |
| `md.table.ragged` | 표의 칸 수가 머리글과 다름 (오른쪽부터 잘려 보임) |
| `md.link.unclosed` | `](` 괄호가 안 닫혀 링크가 글자로 보임 |
| `md.mdx.import-missing` | MDX에서 쓴 컴포넌트를 import하지 않음 |
| `design.h1-in-body` | 본문에 `#` (레이아웃 h1과 겹쳐 `verify-dist` 실패) |
| `design.emoji-heading` | 소제목에 이모지 라벨(`## 🚀 시작하기`) |
| `design.empty-section` | 내용 없이 다음 소제목으로 넘어가는 섹션 (H2→H3은 정상) |
| `design.frame.*-empty` | `verdict`/`proscons`/`price` 블록이 비어 있음 |
| `design.placeholder` | `TODO`, `내용을 입력` 같은 자리표시 문구 |
| `seo.meta.missing` | title·description·pubDate·category 누락 |
| `seo.meta.title-max` / `desc-max` | 스키마 한도(120자/300자) 초과 → 빌드 실패 |
| `seo.meta.category-invalid` | `content.config.ts`에 없는 카테고리 |
| `seo.cover.missing-file` / `seo.image.missing-file` | 없는 사진 경로 |
| `seo.link.internal-missing` | 없는 글로 가는 링크, **임시저장 글** 링크(배포하면 404) |
| `seo.comment.link-missing` | 글 끝 SEO 메모에 적힌 내부 링크가 실제로 없음 |
| `style.em-dash` | 본문·제목의 AI식 대시 `—` (표의 빈칸 표기는 제외) |
| `style.slop-ending` | `-닷`, `-슴다`, `-함다` 말투 |

## 3. 주요 P1·P2

- **P1**: 제목 18~42자·소개글 50~170자, 제목·소개글 중복, `coverAlt` 누락, 사진 대체텍스트, 소제목 3개 미만,
  내부 링크 0개, 앵커(`#`)가 없는 제목을 가리킴, SEO 메모의 디스크립션 불일치, 파일명 규칙,
  빈 가격 블록의 기준일, 제목 위 굵은 라벨(아이브로우), 인라인 `style`, 구분선 4개 이상, 이모지 15개 이상,
  상투적 AI 문장, 과장 어휘, 감탄부호 3개 이상.
- **P2**: GEO 신호(질문형 소제목·외부 출처·기준일·출처 한 줄), SEO 메모 없음, 태그 0·중복·10개 초과,
  예약 발행, 110자 넘는 문장, 높임말 섞임, 겹공백, en dash, 표 7칸 초과, 빽빽한 문단, CRLF.

## 4. 오탐을 줄이는 장치

- 코드펜스·HTML 주석·표 안은 본문(문체 검사)에서 빠집니다. 코드 속 `—`나 표의 `| — |`는 잡지 않습니다.
- 인라인 코드(`` `—` ``)와 따옴표 안 예시는 세지 않습니다.
- `-닷`은 `닷컴` 같은 단어를 피하려고 어절 끝에서만 잡습니다.
- `![사진]()`은 감탄부호로 세지 않습니다.
- 링크·사진 경로는 실제 `src/pages`·`public/` 색인과 대조합니다. (`scripts/lib/site-context.mjs`)

## 5. CI에 걸기

`.github/workflows/check-post.yml` 이 PR에서만 돕니다. (main 배포 워크플로는 건드리지 않았습니다)
로컬 훅으로 쓰려면 `.git/hooks/pre-commit`에 한 줄:

```bash
#!/bin/sh
npm run check:post -- --all --only=design,style || exit 1
```

## 6. 규칙 추가하기

1. `scripts/checks/<축>.mjs` 에 `finding(SEV.P0, 'code', META, {...})` 를 추가합니다.
2. 같은 파일 위쪽 목록(정규식·문구)에 값을 넣습니다.
3. `tests/blog-3check.test.mjs` 에 **잡아야 하는 경우**와 **잡으면 안 되는 경우**를 같이 넣습니다.

```bash
node --test tests/blog-3check.test.mjs
```
