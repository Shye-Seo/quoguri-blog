---
title: 'AI로 만든 내 대시보드, 데이터 안 꼬이게 저장하는 법'
description: 'AI한테 대시보드를 만들어 달라고 했더니 데이터가 자꾸 꼬이거나 사라져요. 원인은 화면이 아니라 저장하는 모양(JSON)이에요. 설정과 기록을 나누고, id와 날짜를 붙이고, 합계는 저장하지 않게 잡는 규칙과 AI한테 시킬 말을 정리했어요.'
pubDate: 2026-12-08
category: tech
tags: ['바이브코딩 데이터 저장', 'JSON 구조', '로컬스토리지', 'AI 앱 데이터', '대시보드 만들기']
featured: false
---

AI한테 "물 마시기랑 걸음 수 기록하는 대시보드 만들어줘"라고 했더니 진짜 하루 만에 나왔어요. 며칠 잘 쓰다가 카드를 하나 더 붙이려는 순간, 저장된 데이터가 엉망인 걸 발견했어요. 물 기록은 `{"water": true}`로만 저장돼 있고, 언제 마셨는지도 없고, 합계는 화면에서 매번 다시 세고 있었어요.

화면은 다시 만들면 되는데, 이미 쌓인 기록은 다시 만들 수 없어요. 그래서 앱을 만들 때 화면보다 먼저 정해야 하는 게 저장하는 모양이에요. 어려운 말로 스키마(schema)라고 부르는데, 그냥 "데이터를 어떤 모양으로 적어 둘지 정한 약속"이에요.

이미 만든 앱이 있다면 지금부터 하나씩 고쳐도 늦지 않아요. 고치는 순서와 AI한테 뭐라고 말하면 되는지까지 같이 적었어요.

## 먼저 용어 네 개만 짚고 갈게요

이 글에 JSON, 로컬스토리지, 마이그레이션 같은 말이 계속 나와요. 처음 들으면 무서운데 뜻은 단순해요.

| 용어 | 쉬운 말 |
| --- | --- |
| JSON | 데이터를 `이름: 값` 짝으로 적어 두는 글자 파일이에요. 메모장으로 열어서 눈으로 읽을 수 있어요. |
| 로컬스토리지 | 브라우저가 사이트마다 주는 작은 창고예요. 내 컴퓨터 안에만 있어서 캐시를 지우면 같이 사라져요. |
| 스키마 | 데이터를 어떤 모양으로 적을지 정한 약속이에요. |
| 마이그레이션 | 예전 모양으로 저장된 데이터를 새 모양으로 옮기는 작업이에요. |

프론트엔드와 백엔드도 한 줄로 정리하면, 프론트엔드는 눈에 보이는 화면 쪽이고 백엔드는 화면 뒤에서 데이터를 다루는 서버 쪽이에요. AI한테 "프론트에서 저장하지 말고 백엔드로 보내줘"라고 말하면 대개 이 구분으로 알아들어요.

## AI가 만든 앱은 대개 JSON에 저장해요

AI가 만들어 준 작은 앱이 데이터를 두는 곳은 크게 두 군데예요. 내 브라우저 안(로컬스토리지)이거나, 빌려 쓴 서버(Supabase 같은 것)예요. 어느 쪽이든 저장되는 모양은 거의 JSON이에요.

JSON은 메모장으로 열어서 읽을 수 있는 글자 파일이에요. 중괄호 안에 이름과 값을 짝지어 적어 두는 식이라 처음 보면 어렵지만, 몇 번 보면 감이 와요. 문제는 AI가 이 모양을 그때그때 다르게 만들어 준다는 거예요.

로컬스토리지는 브라우저가 사이트마다 몰래 주는 작은 창고예요. 서버가 아니라 그 기기 안에만 있어서, 캐시를 지우거나 다른 기기에서 열면 데이터가 비어 있어요. "집에서 저장했는데 회사에서 열면 다 없어져요" 같은 일이 여기서 생겨요.

## 화면보다 저장이 오래 남아요

대시보드는 혼자 쓰는 작은 앱이라 데이터가 별거 없어 보여요. 그래서 객체 하나 만들어 로컬스토리지에 던져 넣고 시작하기 쉬워요. 그런데 카드가 다섯 개를 넘어가면 카드마다 저장하는 모양이 달라지고, 하나를 지울 때 다른 카드 데이터까지 같이 날아가요.

반대로 저장 모양을 먼저 잡아 두면 화면은 나중에 얼마든지 바꿀 수 있어요. 카드를 추가하는 일이 "데이터를 새로 만드는 일"이 아니라 "이미 있는 데이터를 다르게 보여 주는 일"이 돼요.

## 설정과 기록은 파일을 나눠요

제일 많이 하는 실수가 설정과 기록을 한 덩어리로 저장하는 거예요. 목표량, 테마, 숨긴 카드는 거의 안 바뀌는데, 물·걸음·체중은 하루에도 몇 번씩 쌓여요. 둘을 한 파일에 두면 기록 하나를 추가할 때마다 설정까지 다시 쓰게 되고, 기기 두 대에서 동시에 저장하면 서로 덮어써요.

파일을 두 개로 나누면 이 문제가 사라져요. 먼저 `data/dashboard.json`이에요.

```json
{
  "version": 1,
  "timezone": "Asia/Seoul",
  "startOfWeek": "mon",
  "targets": { "waterMl": 1800, "steps": 8000 },
  "hiddenCards": ["mood"]
}
```

기록은 `data/entries.json`에 따로 쌓아요.

```json
{
  "version": 1,
  "entries": [
    {
      "id": "6f1c2a9e-5b1d-4c3a-9e0a-2f7b8c1d4e5f",
      "date": "2026-12-08",
      "createdAt": "2026-12-08T01:12:44.512Z",
      "kind": "water",
      "amountMl": 250,
      "note": null
    }
  ]
}
```

설정은 한 번 읽어서 화면 전체에 뿌리고, 기록은 필요한 기간만 잘라서 읽어요. `version`을 파일마다 따로 둔 이유는 둘이 다른 속도로 바뀌기 때문이에요. 기록이 아무리 많아져도 설정 파일은 계속 작아요.

이미 앱을 만들었다면 AI한테 이렇게 말해 보세요. 파일을 나누는 것부터가 첫 단계예요.

> 지금 설정이랑 기록을 localStorage에 한 덩어리로 저장하고 있어. dashboard.json(설정)과 entries.json(기록)으로 나눠서 저장하도록 바꿔줘. 기존에 저장된 데이터는 읽을 때 새 모양으로 옮겨주고, 없던 값은 기본값으로 채워줘.

## 기록에는 이름표(id)와 날짜를 붙여요

기록에는 반드시 `id`를 넣어요. 겹치지 않는 이름표인데, `crypto.randomUUID()`로 만들면 서버 없이 브라우저에서도 겹치지 않는 값을 얻을 수 있어요. 배열 순서나 번호로 항목을 찾으면, 하나를 지우는 순간 뒤 항목의 번호가 전부 밀려서 엉뚱한 걸 고치게 돼요.

시각은 두 개를 구분해서 넣어요. `createdAt`은 언제 저장했는지라 UTC(세계 표준시) ISO 문자열(`2026-12-08T01:12:44.512Z`)로 두고, `date`는 사용자가 보는 날짜(`2026-12-08`)로 따로 둬요. 이걸 하나로 합치면 한국 시간 새벽 1시에 남긴 기록이 전날로 집계되는 일이 생겨요.

UTC로 저장하고 화면에서 시간대를 바꾸는 방식은 여러 지역 사용자를 받을 때 맞아요. 혼자 쓰는 대시보드는 `date`를 따로 두는 쪽이 훨씬 편해요.

| 필드 | 예 | 왜 필요해요 |
| --- | --- | --- |
| `id` | `6f1c2a9e-...` | 고치거나 지울 때 항목을 정확히 찾아요 |
| `date` | `2026-12-08` | 날짜별 집계, 달력 표시 |
| `createdAt` | `2026-12-08T01:12:44.512Z` | 정렬, 중복 확인, 디버깅 |
| `kind` | `water`, `steps`, `weight` | 카드별로 다른 데이터를 한 배열에 담아요 |

`kind`가 있는 구조는 타입스크립트에서 종류별로 나누면 좋아요. 타입스크립트는 코드를 쓰기 전에 데이터 모양을 적어 두는 기능이고, Next.js 프로젝트에는 대개 이미 들어 있어요. 종류마다 필요한 필드가 다른데 하나로 뭉뚱그리면 화면 코드마다 `if`로 확인하게 돼요.

```ts
type IsoDate = string; // '2026-12-08'
type IsoTimestamp = string; // UTC ISO

type Base = {
  id: string;
  date: IsoDate;
  createdAt: IsoTimestamp;
  note: string | null;
};

type Entry =
  | (Base & { kind: 'water'; amountMl: number })
  | (Base & { kind: 'steps'; steps: number })
  | (Base & { kind: 'weight'; weightKg: number });
```

이렇게 두면 `entry.kind === 'weight'`인 블록 안에서만 `weightKg`가 보여요. 물 기록에 체중을 넣는 실수를 컴파일 단계에서 막아 줘요.

## 숫자에는 단위를 붙이고 정수로 저장해요

`amount: 250`만 보면 250ml인지 250잔인지 알 수 없어요. `amountMl`, `steps`, `weightKg`, `minutes`처럼 단위를 필드 이름에 붙이면 나중에 단위를 바꿀 때 이름만 보고 판단할 수 있어요.

돈은 원 단위 정수로 저장해요. `12900.000000000002` 같은 값이 쌓이면 합계가 1원씩 어긋나고, 그 1원을 찾느라 시간을 다 써요. 달러나 엔을 같이 다뤄도 저장은 최소 단위 정수(센트, 엔)로 하고 화면에서 나눠요. 체중 같은 소수는 `weightKg: 62.4`처럼 소수점 한 자리로 제한하면 충분해요.

## 합계와 연속일수는 계산해서 보여 줘요

오늘 물 1,200ml, 목표 1,800ml, 달성률 66%, 연속 5일. 이 중에서 저장할 값은 1,200ml뿐이에요. 나머지는 기록에서 계산해요.

계산해서 보여 주는 값을 따로 저장하면 원본이 바뀌었을 때 같이 고쳐야 하고, 한 번 놓치면 화면마다 숫자가 달라져요. "왜 합계가 안 맞지"로 반나절을 쓰는 이유가 대개 이거예요. 계산이 무거워서 캐시가 필요하면 값을 저장하지 말고 `computedAt`을 같이 넣어서 언제 계산한 건지 남겨요.

## 버전을 붙이고 읽을 때 검사해요

`version: 1`을 처음부터 넣어 두세요. 나중에 구조를 바꿀 때 이 숫자를 보고 예전 데이터를 새 모양으로 바꿔 줄 수 있어요.

```ts
type DashboardV1 = { version: 1; timezone: string; targets: Record<string, number>; hiddenCards: string[] };

function migrate(raw: unknown): DashboardV1 {
  const data = (raw ?? {}) as Partial<DashboardV1> & { version?: number };

  if (!data.version) {
    // version이 없던 시절 데이터는 기본값으로 채워요
    return {
      version: 1,
      timezone: 'Asia/Seoul',
      targets: data.targets ?? {},
      hiddenCards: [],
    };
  }

  return data as DashboardV1;
}
```

마이그레이션은 읽을 때 하는 게 편해요. 저장할 때 하면 이미 저장된 파일을 전부 다시 써야 하고, 중간에 실패하면 데이터가 반쯤 바뀐 상태로 남아요. 읽으면서 옮기고, 다음 저장 때 새 모양으로 한 번만 쓰면 돼요.

JSON은 손으로 고칠 수 있는 파일이라 언제든 형식이 깨져요. 쉼표가 빠지거나, 예전 버전이 섞이거나, 다른 기기에서 저장하다 잘릴 수 있어요. 그래서 읽은 다음에 한 번 검사해요.

```ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoTimestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
const base = { id: z.string().min(1), date: isoDate, createdAt: isoTimestamp, note: z.string().nullable() };

const entrySchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('water'), amountMl: z.number().int().nonnegative() }),
  z.object({ ...base, kind: z.literal('steps'), steps: z.number().int().nonnegative() }),
  z.object({ ...base, kind: z.literal('weight'), weightKg: z.number().positive() }),
]);

const entriesSchema = z.object({ version: z.literal(1), entries: z.array(entrySchema) });

export async function loadEntries() {
  const file = path.join(process.cwd(), 'data/entries.json');

  try {
    const raw = await readFile(file, 'utf8');
    const parsed = entriesSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      console.error('entries.json 형식이 맞지 않아요', parsed.error.issues.slice(0, 3));
      return [];
    }
    return parsed.data.entries;
  } catch (error) {
    console.error('entries.json을 읽지 못했어요', error);
    return [];
  }
}
```

zod는 "이 데이터가 우리가 정한 모양대로 생겼는지" 확인해 주는 도구예요. AI한테 "zod로 entries.json 검증 코드 넣어줘"라고 하면 대개 이 모양으로 짜 줘요.

검사에 실패했을 때 앱을 터뜨리지 않고 빈 목록으로 두는 게 개인 대시보드에서는 맞아요. 대신 콘솔에 이유를 남겨서, 화면이 비었을 때 원인을 바로 찾을 수 있게 해요.

서버 컴포넌트에서 이 함수를 그대로 부르면 돼요. 서버 컴포넌트는 화면을 그리기 전에 서버에서 데이터를 먼저 읽어 오는 부분이에요.

```tsx
export default async function DashboardPage() {
  const entries = await loadEntries();
  const today = entries.filter((entry) => entry.date === '2026-12-08');
  return <WaterCard entries={today} />;
}
```

기록이 파일이라 빌드 시점에 고정돼요. 배포 없이 JSON을 바꾸고 싶다면 읽는 쪽을 주소에서 받아오게 바꿔요.

```ts
const res = await fetch(process.env.ENTRIES_URL!, { cache: 'no-store' });
```

## Vercel에 올렸다면 JSON을 어디에 두나요

Vercel에 올린다고 JSON을 꼭 저장소에 커밋해야 하는 건 아니에요. 성격에 따라 자리가 달라요.

| 두는 곳 | 읽기 | 쓰기 | 맞는 데이터 |
| --- | --- | --- | --- |
| 저장소 안 JSON | 빌드에 포함 | 커밋하고 재배포 | 기본값, 샘플 데이터 |
| Vercel Blob | CDN에서 빠름 | 파일 단위로 덮어쓰기 | 월별 스냅샷, 사진 |
| Global Config | 1ms 안팎, 전 지역 | 전파에 최대 10초, 저장소당 1MB | 목표량, 카드 순서 같은 설정 |
| Marketplace DB | 쿼리 가능 | 트랜잭션 | 기록이 수천 건을 넘을 때 |

Vercel은 예전 Edge Config를 2026년 7월에 Global Config로 이름을 바꿨어요. 환경변수도 `EDGE_CONFIG`에서 `GLOBAL_CONFIG`로 바뀌었고, 무료 플랜에서는 저장소를 하나만 쓸 수 있어요. 이름이 바뀌기 전 블로그 글을 보고 따라 하고 있다면 변수 이름부터 확인하세요.

Blob은 파일을 덮어써도 CDN 캐시가 최대 한 달까지 남아요. 그래서 `entries.json`을 계속 덮어쓰기보다 `entries/2026-12-08.json`처럼 날짜별로 새 파일을 쓰고, 목록은 인덱스 파일로 관리하는 쪽이 안전해요. Vercel 문서도 Blob은 덮어쓰지 말고 새 경로에 쓰라고 안내해요.

설정만 바꾸고 싶을 때 재배포를 하고 싶지 않다면 Global Config가 편해요. 다만 1MB짜리 설정 저장소라서 기록을 넣기 시작하면 금방 한계에 부딪혀요. "설정은 Global Config, 기록은 Blob이나 DB"로 나누는 게 오래 가요.

## AI가 자주 틀리는 부분

**날짜 문자열을 `new Date()`로 바꿔요.** `new Date('2026-12-08')`은 UTC 자정으로 읽혀서 한국 시간으로는 12월 8일 오전 9시예요. 날짜만 다룰 때는 Date로 바꾸지 말고 문자열 그대로 비교하세요. `'2026-12-08' < '2026-12-09'`는 문자열 비교로도 맞게 동작해요.

**배열 번호로 항목을 고쳐요.** `entries[2].amountMl = 300`은 그사이 다른 기기에서 하나가 지워지면 엉뚱한 기록을 고쳐요. `id`로 찾아서 바꾸세요.

**저장할 때마다 키 순서가 바뀌어요.** `JSON.stringify`는 객체 키 순서를 보장하지 않아서, 같은 내용인데도 diff가 지저분해져요. 저장 전에 키를 정렬하거나, 비교할 때는 값만 비교하세요.

**시간대를 안 적어요.** `2026-12-08 01:12`처럼 시간대가 없는 문자열은 읽는 환경마다 다른 시각이 돼요. `Z`를 붙인 UTC나 `+09:00`을 꼭 넣으세요.

**금액을 소수로 저장해요.** 원 단위 정수로 바꾸면 끝이에요.

## Q. JSON 파일 하나로 어디까지 버티나요?

혼자 쓰고, 하루 기록이 수십 건이고, 동시에 여러 기기에서 쓰지 않는다면 3년은 거뜬해요. 하루 20개씩 3년을 쌓아도 2만 건이고, 파일 하나로 5MB 안쪽이라 읽는 데 큰 문제가 없어요.

반대로 가족이나 친구와 같이 쓰기 시작하면 파일 하나로는 부족해요. 두 사람이 같은 순간에 저장하면 나중에 쓴 쪽이 앞의 내용을 덮어쓰거든요. 그때는 Supabase나 Neon 같은 DB로 옮기고, JSON 구조는 그대로 테이블로 옮기면 돼요.

## Q. 카드가 늘어나면 파일을 쪼개야 하나요?

기록이 한 파일에 2만 건쯤 쌓이면 월별로 나누는 게 좋아요. 문제는 용량이 아니라 화면에 한 번에 다 올릴 때 생겨요.

```text
data/
  dashboard.json
  entries/
    index.json
    2026-10.json
    2026-11.json
    2026-12.json
```

인덱스에는 월과 건수만 넣어요. 달력에서 과거 월을 눌렀을 때 그 파일만 받아오면 돼요. 이 정도는 AI한테 "entries를 월별 파일로 나누고 index.json으로 목록 관리하게 바꿔줘"라고 하면 한 번에 해 줘요.

## 정리

처음 시작할 때 정할 건 일곱 개예요. 아래 표를 AI한테 그대로 보여 주고 "이 규칙대로 저장 구조 잡아줘"라고 하면 훨씬 덜 헤매요.

| 순서 | 규칙 |
| --- | --- |
| 1 | 설정과 기록을 다른 파일로 나눠요 |
| 2 | 기록마다 겹치지 않는 `id`를 붙여요 |
| 3 | 저장한 시각(`createdAt`)과 보여 줄 날짜(`date`)를 따로 둬요 |
| 4 | 숫자 필드 이름에 단위를 붙이고 정수로 저장해요 |
| 5 | 합계·달성률 같은 계산값은 저장하지 않아요 |
| 6 | 빈 값은 `null`로 통일해요 |
| 7 | 파일마다 `version`을 적어 두고 읽을 때 옮겨요 |

이 일곱 개만 지켜도 카드를 하나 더 붙이는 일이 가벼워져요. 저장 모양이 잡혀 있으면 AI도 다음 수정에서 훨씬 덜 헤매요.

JSON을 실제로 서비스에 올리는 순서는 [Vercel과 Supabase 무료로 풀스택 올리기](/posts/vercel-supabase-free-fullstack/)에 정리해 뒀어요. 대시보드를 노션 안에 넣고 싶다면 [노션 임베드 위젯 글](/posts/notion-embed-widget-dashboard/)이 이어져요.

*2026년 12월 8일 기준으로 Vercel과 Next.js 문서를 확인해서 썼어요.*

- [Vercel Storage overview](https://vercel.com/docs/storage)
- [Vercel Global Config](https://vercel.com/docs/global-config)
- [Next.js 문서](https://nextjs.org/docs)
- [zod](https://zod.dev)

*Vercel 스토리지 제품 이름과 한도는 2026년 12월 8일 기준으로 문서를 확인했어요.*

<!-- SEO
- 대표 키워드: AI로 만든 앱 데이터 저장, JSON 구조, 로컬스토리지
- 검색 의도: AI로 대시보드나 작은 앱을 만들다가 데이터가 꼬이거나 사라져서 저장 구조를 어떻게 잡아야 할지 검색하는 바이브코딩 입문자
- 메타 디스크립션: AI한테 대시보드를 만들어 달라고 했더니 데이터가 자꾸 꼬이거나 사라져요. 원인은 화면이 아니라 저장하는 모양(JSON)이에요. 설정과 기록을 나누고, id와 날짜를 붙이고, 합계는 저장하지 않게 잡는 규칙과 AI한테 시킬 말을 정리했어요.
- 내부 링크: /posts/vercel-supabase-free-fullstack/, /posts/notion-embed-widget-dashboard/
-->
