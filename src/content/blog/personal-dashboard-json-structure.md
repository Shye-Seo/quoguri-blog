---
title: '개인 대시보드 만들기: Next.js에서 JSON 데이터 구조 잡기'
description: '대시보드는 화면보다 JSON 모양이 먼저예요. 설정과 기록을 나누고, id와 시각·단위를 붙이고, 합계 같은 파생값은 저장하지 않게 잡으면 나중에 카드를 붙여도 데이터를 다시 만들지 않아요. Next.js에서 읽고 검증하는 코드와 Vercel에 둘 자리 네 가지까지 정리했어요.'
pubDate: 2026-12-08
category: tech
tags: ['개인 대시보드 만들기', 'JSON 데이터 구조', 'Next.js', 'Vercel', 'TypeScript']
featured: false
---

대시보드를 하나 만들면 화면은 하루면 나와요. 그런데 3주 뒤에 카드를 하나 더 붙이려는 순간 JSON이 발목을 잡아요. 물 마신 횟수를 `{ "water": true }`로 저장해 뒀는데, 이제 날짜별 합계와 목표량, 메모까지 필요해진 거죠. 화면은 고치면 되지만 이미 쌓인 데이터는 고칠 수 없어서 마이그레이션 코드를 쓰게 돼요.

처음부터 모든 필드를 예상해 스키마를 짤 필요는 없어요. 대신 나중에 필드를 붙이기 쉬운 모양으로 시작하면 돼요. 제가 대시보드를 만들면서 몇 번 갈아엎은 뒤에 남은 규칙 일곱 개와, Next.js에서 이 JSON을 읽고 검증하는 코드, Vercel에 어디에 두는지까지 정리했어요.

## 화면보다 JSON이 오래 남아요

대시보드는 혼자 쓰는 작은 앱이라 데이터가 별거 없어 보여요. 그래서 대충 `localStorage`에 객체 하나 던져 넣고 시작하기 쉬워요. 그런데 카드가 다섯 개를 넘어가면 카드마다 저장하는 모양이 달라지고, 하나를 지울 때 다른 카드 데이터까지 같이 날아가요.

반대로 JSON 모양을 먼저 잡아 두면 화면은 나중에 얼마든지 바꿀 수 있어요. 카드를 추가하는 일이 "데이터를 새로 만드는 일"이 아니라 "이미 있는 데이터를 다르게 보여 주는 일"이 되거든요.

## 설정과 기록을 나눠요

제일 많이 하는 실수가 설정과 기록을 한 덩어리로 저장하는 거예요. 목표량, 테마, 숨긴 카드는 거의 안 바뀌고, 물·걸음·체중은 하루에도 몇 번씩 쌓여요. 이 둘을 한 파일에 두면 기록을 하나 추가할 때마다 설정까지 같이 다시 쓰게 되고, 기기 두 대에서 동시에 저장하면 서로 덮어써요.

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

설정은 한 번 읽어서 화면 전체에 뿌리고, 기록은 필요한 기간만 잘라서 읽어요. `version`을 파일마다 따로 둔 이유는 둘이 다른 속도로 바뀌기 때문이고, 기록이 많아져도 설정 파일은 그대로 작아요.

## 모든 항목에 id와 시각을 붙여요

기록에는 반드시 `id`를 넣어요. `crypto.randomUUID()`로 만들면 서버 없이 브라우저에서도 겹치지 않는 값을 얻을 수 있어요. 배열 순서나 인덱스로 항목을 찾으면, 하나를 지우는 순간 뒤 항목의 번호가 전부 밀려서 엉뚱한 걸 고치게 돼요.

시각은 두 개를 구분해서 넣어요. `createdAt`은 언제 저장했는지라 UTC ISO 문자열(`2026-12-08T01:12:44.512Z`)로 두고, `date`는 사용자가 보는 날짜(`2026-12-08`)로 따로 둬요. 이걸 하나로 합치면 한국 시간 새벽 1시에 남긴 기록이 전날로 집계되는 일이 생겨요. UTC로 저장하고 화면에서 시간대를 바꾸는 방식은 여러 지역 사용자를 받을 때 맞고, 혼자 쓰는 대시보드는 `date`를 따로 두는 쪽이 훨씬 편해요.

| 필드 | 예 | 왜 필요해요 |
| --- | --- | --- |
| `id` | `6f1c2a9e-...` | 수정·삭제할 때 항목을 정확히 찾아요 |
| `date` | `2026-12-08` | 날짜별 집계, 달력 표시 |
| `createdAt` | `2026-12-08T01:12:44.512Z` | 정렬, 중복 확인, 디버깅 |
| `kind` | `water`, `steps`, `weight` | 카드별로 다른 데이터를 한 배열에 담아요 |

`kind`가 있는 구조는 타입스크립트에서 유니온으로 나누면 좋아요. 종류마다 필요한 필드가 다른데 하나의 타입으로 뭉뚱그리면 화면 코드마다 `if`로 확인하게 돼요.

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

## 숫자는 단위를 이름에 넣고 정수로 저장해요

`amount: 250`만 보면 250ml인지 250잔인지 알 수 없어요. `amountMl`, `steps`, `weightKg`, `minutes`처럼 단위를 필드 이름에 붙이면 나중에 단위를 바꿀 때 필드 이름만 보고 판단할 수 있어요.

돈은 원 단위 정수로 저장해요. `12900.000000000002` 같은 값이 쌓이면 합계가 1원씩 어긋나고, 그 1원을 찾느라 시간을 다 써요. 달러나 엔을 같이 다뤄도 저장은 최소 단위 정수(센트, 엔)로 하고 화면에서 나눠요. 체중 같은 소수는 `weightKg: 62.4`처럼 소수점 한 자리로 제한해서 넣으면 충분해요.

## 합계와 연속일수는 저장하지 않아요

오늘 물 1,200ml, 목표 1,800ml, 달성률 66%, 연속 5일. 이 중에서 저장할 값은 1,200ml뿐이에요. 나머지는 기록에서 계산해요.

파생값을 저장하면 원본이 바뀌었을 때 같이 고쳐야 하고, 한 번 놓치면 화면마다 숫자가 달라져요. "왜 합계가 안 맞지"로 반나절을 쓰는 이유가 대개 이거예요. 계산이 무거워서 캐시가 필요하면 값을 저장하지 말고 `computedAt`을 같이 넣어서 언제 계산한 건지 남겨요.

## 배열 순서를 믿지 않아요

기록을 뒤에 붙이기만 하면 최신순이나 과거순이 자연스럽게 유지돼요. 그런데 과거 기록을 고치거나, 두 기기 데이터를 합치거나, 정렬을 한 번 하면 순서가 깨져요. 그래서 읽을 때 항상 `date`와 `createdAt`으로 정렬해요.

```ts
const sorted = [...entries].sort((a, b) =>
  a.date === b.date
    ? a.createdAt.localeCompare(b.createdAt)
    : a.date.localeCompare(b.date),
);
```

화면에서 "최근 7일"을 보여 줄 때도 배열 앞부분을 잘라 쓰지 말고 날짜로 필터해요.

## 빈 값은 한 가지 규칙으로 통일해요

`null`, 빈 배열 `[]`, 키 자체가 없음. 이 셋이 섞이면 화면 코드가 지저분해져요. 제 기준은 이렇게 정했어요.

- 값이 없을 수 있는 칸은 `null` (예: `note: null`)
- 목록은 항상 배열, 비어 있으면 `[]`
- 키를 아예 빼는 건 "예전 버전 데이터"에만 허용

이 규칙이 있으면 타입도 `string | null`처럼 단순해지고, `undefined` 체크를 두 번 할 일이 없어요. JSON에는 `undefined`가 없어서 저장하고 읽는 사이에 사라지는 값이 생기는데, `null`로 통일하면 그 문제도 없어요.

## 스키마에 버전을 붙이고, 읽을 때 옮겨요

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

마이그레이션은 "읽을 때" 하는 게 편해요. 저장할 때 하면 이미 저장된 파일을 전부 다시 써야 하고, 중간에 실패하면 데이터가 반쯤 바뀐 상태로 남아요. 읽으면서 옮기고, 다음 저장 때 새 모양으로 한 번만 쓰면 돼요.

## Next.js에서 읽고 검증하는 코드

JSON은 손으로 고칠 수 있는 파일이라 언제든 형식이 깨져요. 쉼표가 빠지거나, 예전 버전이 섞이거나, 다른 기기에서 저장하다 잘릴 수 있어요. 그래서 읽은 다음에 검증을 한 번 해요.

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

검증에 실패했을 때 앱을 터뜨리지 않고 빈 목록으로 두는 게 개인 대시보드에서는 맞아요. 대신 콘솔에 이유를 남겨서, 화면이 비었을 때 원인을 바로 찾을 수 있게 해요.

서버 컴포넌트에서 이 함수를 그대로 부르면 돼요.

```tsx
export default async function DashboardPage() {
  const entries = await loadEntries();
  const today = entries.filter((entry) => entry.date === '2026-12-08');
  return <WaterCard entries={today} />;
}
```

기록이 파일이라 빌드 시점에 고정돼요. 배포 없이 JSON을 바꾸고 싶다면 아래처럼 읽는 쪽을 바꿔요.

```ts
const res = await fetch(process.env.ENTRIES_URL!, { cache: 'no-store' });
```

## Vercel에 어디에 두나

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

## JSON이 커지면 월별로 쪼개요

개인 대시보드 기준으로 하루에 기록을 20개씩 3년 쌓으면 2만 건이에요. 파일 하나로도 5MB 안쪽이라 읽는 데 큰 문제는 없어요. 문제는 한 번에 다 읽어서 화면에 올릴 때 생겨요.

월별 파일로 나누고 인덱스를 두면 최근 3개월만 읽고 나머지는 필요할 때 불러올 수 있어요.

```text
data/
  dashboard.json
  entries/
    index.json
    2026-10.json
    2026-11.json
    2026-12.json
```

인덱스에는 월과 건수만 넣어요. 달력에서 과거 월을 눌렀을 때 그 파일만 받아오면 돼요.

## 자주 걸리는 다섯 가지

**날짜 문자열을 `new Date()`로 파싱했어요.** `new Date('2026-12-08')`은 UTC 자정으로 읽혀서 한국 시간으로는 12월 8일 오전 9시예요. 날짜만 다룰 때는 Date로 바꾸지 말고 문자열 그대로 비교하세요. `'2026-12-08' < '2026-12-09'`는 문자열 비교로도 맞게 동작해요.

**저장할 때마다 키 순서가 바뀌어요.** `JSON.stringify`는 객체 키 순서를 보장하지 않아서, 같은 내용인데도 diff가 지저분해져요. 저장 전에 키를 정렬하거나, 비교할 때는 값만 비교하세요.

**금액을 소수로 저장했어요.** 위에서 말한 대로 정수로 바꾸면 끝이에요.

**배열 인덱스로 수정했어요.** `entries[2].amountMl = 300`은 그사이 다른 기기에서 하나가 지워지면 엉뚱한 기록을 고쳐요. `id`로 찾아서 바꾸세요.

**시간대를 안 적었어요.** `2026-12-08 01:12`처럼 시간대가 없는 문자열은 읽는 환경마다 다른 시각이 돼요. `Z`를 붙인 UTC나 `+09:00`을 꼭 넣으세요.

## Q. JSON 파일 하나로 어디까지 버티나요?

혼자 쓰고, 하루 기록이 수십 건이고, 동시에 여러 기기에서 쓰지 않는다면 3년은 거뜬해요. 반대로 가족이나 친구와 같이 쓰기 시작하면 파일 하나로는 부족해요. 두 사람이 같은 순간에 저장하면 나중에 쓴 쪽이 앞의 내용을 덮어쓰거든요. 그때는 Supabase나 Neon 같은 DB로 옮기고, JSON 구조는 그대로 테이블로 옮기면 돼요.

## Q. Vercel에 JSON을 두면 고칠 때마다 재배포해야 하나요?

저장소에 커밋한 JSON은 빌드에 들어가서 재배포가 필요해요. Blob이나 Global Config에 두면 재배포 없이 반영되지만, Blob은 캐시가 남고 Global Config는 전파에 최대 10초 걸려요. 바로 읽어서 보여 줘야 하는 화면이라면 `cache: 'no-store'`와 함께 쓰세요.

## 정리

처음 시작할 때 정할 건 일곱 개예요. 설정과 기록을 나누는 것부터 시작해서, 모든 항목에 `id`와 두 종류의 시각을 넣고, 단위를 이름에 붙여 정수로 저장해요. 파생값은 저장하지 않고, 배열 순서는 믿지 않고, 빈 값은 `null`로 통일하고, `version`을 적어 둬요. 이 일곱 개만 지켜도 카드를 하나 더 붙이는 일이 가벼워져요.

JSON을 실제로 서비스에 올리는 순서는 [Vercel과 Supabase 무료로 풀스택 올리기](/posts/vercel-supabase-free-fullstack/)에 정리해 뒀어요. 대시보드를 노션 안에 넣고 싶다면 [노션 임베드 위젯 글](/posts/notion-embed-widget-dashboard/)이 이어져요.

*2026년 12월 8일 기준으로 Vercel과 Next.js 문서를 확인해서 썼어요.*

- [Vercel Storage overview](https://vercel.com/docs/storage)
- [Vercel Global Config](https://vercel.com/docs/global-config)
- [Next.js 문서](https://nextjs.org/docs)
- [zod](https://zod.dev)

*Vercel 스토리지 제품 이름과 한도는 2026년 12월 8일 기준으로 문서를 확인했어요.*

<!-- SEO
- 대표 키워드: 개인 대시보드 만들기, JSON 데이터 구조
- 검색 의도: Next.js와 Vercel로 개인 대시보드를 만들면서 JSON 스키마를 어떻게 잡아야 할지 찾는 개발자
- 메타 디스크립션: 대시보드는 화면보다 JSON 모양이 먼저예요. 설정과 기록을 나누고, id와 시각·단위를 붙이고, 합계 같은 파생값은 저장하지 않게 잡으면 나중에 카드를 붙여도 데이터를 다시 만들지 않아요. Next.js에서 읽고 검증하는 코드와 Vercel에 둘 자리 네 가지까지 정리했어요.
- 내부 링크: /posts/vercel-supabase-free-fullstack/, /posts/notion-embed-widget-dashboard/
-->
