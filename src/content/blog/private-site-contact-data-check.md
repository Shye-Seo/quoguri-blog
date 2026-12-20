---
title: 'AI가 만든 무료 사이트, 관리자 페이지·문의 내역 남한테 보일 때 막는 법'
description: 'AI한테 부탁해 무료로 만든 사이트에 연락처 폼을 달았는데, 주소만 알면 관리자 페이지가 열리고 문의에 적힌 이름·연락처가 그대로 보여요. 주소를 숨기는 걸로는 막히지 않아요. Supabase 문의 표와 관리자 화면, Vercel 배포를 잠그는 최소 기준을 순서대로 적었어요.'
pubDate: '2026-12-20T09:00:00+09:00'
category: tech
tags: ['관리자 페이지 로그인 없음', '무료 홈페이지 개인정보 유출', 'Supabase RLS 설정', '홈페이지 문의 내역 보안', '바이브코딩 보안 점검']
featured: false
---

AI한테 부탁해서 작은 홈페이지를 하나 만들었어요. 연락처 폼이랑, 들어온 문의를 볼 수 있는 관리자 페이지도 같이 붙였어요.

만들었을 때는 잘 됐어요. `내사이트.vercel.app/admin`으로 들어가면 문의 목록이 쫙 나왔어요. 그런데 문득 궁금해져서 폰 시크릿 창으로 같은 주소를 열어 봤어요. 로그인을 한 적이 없는데 문의 목록이 그대로 열렸어요.

AI는 "관리자 페이지 만들어줘"라고 하면 화면은 잘 만들어 줘요. 그런데 그 화면을 아무나 못 열게 막아 두는 데까지는 잘 챙겨 주지 않아요. 문의에 적힌 이름, 연락처, 사연이 남에게 보일 수 있는 구멍은 대개 세 군데예요. 관리자 화면, 문의가 저장된 표, 그리고 내가 올린 코드예요.

먼저 내 사이트를 남의 눈으로 열어 보고, 그다음에 세 군데를 잠그는 순서로 적어 볼게요. 로그인 붙이는 것부터 막막하면 [Supabase Auth와 무료 Vercel로 비공개 웹앱 띄우기](/posts/supabase-auth-private-webapp-vercel/)를 먼저 보세요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 관리자 페이지 | 들어온 문의나 회원 목록을 보는 내부 화면이에요. 보통 `/admin`이나 `/dashboard`예요. |
| 문의 표 | 문의 내용을 차곡차곡 쌓아 두는 데이터베이스 표예요. Supabase에서는 `messages`, `contacts` 같은 이름이 많아요. |
| Supabase | 무료로 쓰는 데이터베이스 서비스예요. AI가 많이 골라요. |
| publishable key | 내 사이트가 Supabase에 말을 걸 때 쓰는 공개 열쇠예요. 브라우저에 있어도 되는 열쇠예요. 예전 이름은 anon key예요. |
| secret key | 데이터베이스 전체를 열 수 있는 비밀 열쇠예요. 서버에만 둬야 해요. 예전 이름은 service_role key예요. |
| RLS | 표의 행마다 누가 보고 넣을 수 있는지 정하는 규칙이에요. 켜 두면 규칙에 맞는 요청만 통과해요. |
| 배포 | 만든 사이트를 인터넷 주소에 올리는 일이에요. |
| Vercel | 무료로 사이트를 배포하는 서비스예요. |
| 시크릿 창 | 로그인 기록이 없는 새 브라우저 창이에요. |

## 먼저 시크릿 창으로 내 사이트를 열어 봐요

확인은 어렵지 않아요. 평소 쓰는 브라우저에서 시크릿 창을 하나 열고, 내 사이트 주소 뒤에 붙여 볼 곳을 차례로 넣어요.

1. `내사이트주소/admin`을 열어요. 로그인 화면이 나와야 정상이에요. 문의 목록이 바로 보이면 열려 있는 거예요.
2. `/dashboard`, `/manage`, `/admin/messages`처럼 AI가 자주 쓰는 주소도 넣어 봐요. AI가 관리자 페이지 경로를 뭐로 만들었는지 모르겠으면 코드에서 `admin`을 찾아보면 나와요.
3. 페이지 소스 보기로 비밀번호를 확인해요. 페이지 빈 곳을 우클릭해서 "페이지 소스 보기"를 눌러요. 맥은 `Option`과 `Command`를 누른 채 `U`, 윈도는 `Ctrl`과 `U`예요. 소스에서 비밀번호 같은 글자가 그대로 보이면, 그건 잠금이 아니라 쪽지예요.

주소를 메뉴에서 숨겼거나 `robots.txt`에 `Disallow: /admin`을 적어 뒀어도 소용없어요. robots.txt는 검색엔진에게 "이 주소는 수집하지 마"라고 부탁하는 메모일 뿐이고, 주소를 아는 사람은 그냥 열 수 있어요. AI가 만든 사이트는 주소 이름을 사람들이 잘 짐작해요.

| 지금 모습 | 실제로 막혀 있나요 | 어떻게 막나요 |
| --- | --- | --- |
| 관리자 페이지가 로그인 없이 열려요 | 아니요 | 로그인을 붙이거나 페이지를 없애요 |
| 비밀번호를 화면 코드에 적어 뒀어요 | 아니요 | 소스 보기로 그대로 보여요. 서버나 Supabase 로그인으로 바꿔요 |
| 메뉴에 링크를 안 보이게 했어요 | 아니요 | 주소를 알면 열려요 |
| robots.txt에 /admin을 막아 뒀어요 | 아니요 | 검색 수집만 줄일 뿐이에요 |
| 시크릿 창에서도 로그인 화면이 나와요 | 네 | 통과예요 |

## 문의가 새는 진짜 이유는 표예요

관리자 페이지를 잠가도, 문의가 저장된 Supabase 표가 열려 있으면 끝이 아니에요.

Supabase로 사이트를 만들면 프로젝트 주소와 공개 키가 브라우저로 내려가는 코드에 들어 있어요. 누구나 개발자 도구를 열면 이 둘을 볼 수 있어요. 이건 원래 그렇게 쓰라고 만든 열쇠라서, 키가 보이는 것 자체가 잘못은 아니에요. 문제는 그 키로 표에 들어왔을 때 어떤 행을 보여 줄지 정하는 잠금이 안 걸려 있을 때 생겨요. 이 잠금이 RLS예요.

Supabase 대시보드에서 표를 손으로 만들면 RLS가 기본으로 켜져요. 그런데 AI는 SQL로 표를 만드는 경우가 많아요. SQL로 만든 표는 RLS가 꺼진 채로 생겨요. "문의 받을 표 만들어 줘"라고 하면 AI가 SQL부터 내놓기 십상이에요.

2026년에 기본값이 하나 더 바뀌었어요. 2026년 5월 30일부터 새로 만든 프로젝트는 `public` 스키마의 새 표를 데이터 API에 자동으로 열어 주지 않아요. 10월 30일부터는 기존 프로젝트에도 같은 설정이 적용됐어요. 이건 새로 만든 표에만 해당해요. 그 전에 만들어 둔 표는 지금도 열려 있을 수 있어요.

그래서 표마다 두 가지를 봐요. 표가 밖에서 보이나, 그 표에 잠금이 켜져 있나요.

- Supabase 대시보드의 Table Editor에서 `messages` 표를 열고, 머리글에 "RLS disabled" 경고가 뜨는지 봐요.
- Dashboard의 Advisors로 가서 Security Advisor를 열고 "Table publicly accessible"나 `rls_disabled_in_public` 경고를 찾아요. 표가 API에 열려 있는데 잠금이 꺼져 있다고 알려 주는 항목이에요.
- 표 이름 옆에 "Unrestricted" 표시가 붙어 있으면 잠금 없이 밖에서 접근할 수 있다는 뜻이에요.

대시보드 화면이 말해 주지 않아도, 남의 눈으로 직접 해 볼 수 있어요. 시크릿 창에서 내 사이트를 열고 개발자 도구의 Console에 아래를 붙여 넣어요. 주소와 키, 표 이름은 내 프로젝트 값으로 바꿔요.

```js
const url = 'https://프로젝트ID.supabase.co'
const key = 'sb_publishable_...' // 사이트 소스에 들어 있는 공개 키

fetch(url + '/rest/v1/messages?select=*', {
  headers: { apikey: key, Authorization: 'Bearer ' + key },
})
  .then((r) => r.json())
  .then(console.log)
```

줄이 여러 개 찍히면 문의 내역이 남에게도 그대로 보이는 거예요. `[]`만 나오면 이 표는 잠겨 있어요. `permission denied`가 나와도 밖에서 못 읽는다는 뜻이니 괜찮아요.

## 최소 기준 1. 브라우저에 들어가는 열쇠는 공개 키뿐이어야 해요

AI가 관리자 페이지에서 문의를 다 읽어 오려고 비밀 열쇠를 화면 코드에 넣어 둔 적이 있는지 먼저 봐요. 사이트 코드와 Vercel 환경변수에서 `sb_secret_`, `service_role`, `eyJ`로 시작하는 긴 글자를 찾아요.

- `sb_secret_`이나 `service_role`은 있으면 안 돼요. RLS를 통째로 건너뛰는 열쇠라서, 이게 화면에 들어가면 표를 아무나 다 읽고 지울 수 있어요.
- 새 secret key는 브라우저에서 부르면 Supabase가 401로 막아요. 그래도 안심하면 안 돼요. 그 값을 복사해 다른 도구로 부르는 사람에게는 그대로 통해요.
- `NEXT_PUBLIC_`, `VITE_`, `PUBLIC_`, `REACT_APP_`으로 시작하는 환경변수는 빌드할 때 브라우저 코드에 그대로 박혀요. 이 접두사가 붙은 칸에는 프로젝트 주소와 공개 키만 넣어요.
- 이미 비밀 열쇠를 올렸다면 Supabase 대시보드의 API Keys에서 그 키를 지우거나 새로 발급받아요. 지우기만 하면 예전 키로 들어오던 길이 막혀요.
- 예전에 쓰던 anon, service_role 키는 2027년 초에 없어질 예정이라 새 프로젝트는 publishable, secret 키로 바꿔 쓰는 중이에요.

환경변수나 `.env` 파일을 실수로 깃허브에 올렸다면 키를 바로 새로 발급해야 해요. 지우는 순서는 [.env 파일을 깃허브에 실수로 올렸을 때](/posts/env-file-pushed-to-github-recovery/)에 적어 뒀어요. 공개 저장소는 한 번 올라가면 복사본까지 남아서, 파일을 지우는 것만으로는 부족해요.

키를 숨기는 문제는 [AI가 만든 사이트, Gemini API 키 노출 막는 2가지 방법](/posts/gemini-api-key-frontend-security/)에서도 다뤘어요. 원리는 같아요. 브라우저로 가는 코드에는 비밀을 넣지 않아요.

## 최소 기준 2. 문의 표는 넣기만 되고 읽기는 막아요

가장 간단한 모양은 이래요. 손님은 문의를 넣을 수만 있고, 읽기는 내가 Supabase 대시보드에서만 해요. 대시보드는 프로젝트 주인 계정으로 들어가니까 RLS와 상관없이 다 보여요.

AI한테 맡기거나 SQL Editor에서 직접 실행할 때 쓰는 순서예요. 표 이름 `messages`와 칸 이름 `name`, `message`는 내 표에 맞게 바꿔요.

```sql
-- 1) 표에 잠금을 켜요
alter table public.messages enable row level security;

-- 2) 손님 역할에서 기존 권한을 모두 걷어 내요
revoke all on table public.messages from anon, authenticated;

-- 3) 넣기 권한만 다시 줘요
grant insert on table public.messages to anon;

-- 4) 넣기만 허용하는 규칙을 만들어요
create policy "누구나 문의 넣기만"
on public.messages
for insert
to anon
with check (
  length(coalesce(name, '')) between 1 and 50
  and length(coalesce(message, '')) between 1 and 2000
);
```

읽기 규칙은 일부러 만들지 않았어요. 규칙이 없으면 공개 키로 표를 불러도 빈 목록만 돌아와요. 넣기는 4번 규칙 덕분에 되고, 길이 제한으로 너무 긴 글이 들어오는 걸 줄여요.

로그인한 회원도 문의를 넣게 되어 있다면 `to anon` 뒤에 `, authenticated`를 붙이고 `authenticated`에도 insert 권한을 줘요. 대신 select 규칙은 여전히 만들지 않아요.

문의 폼이 서버 API를 거쳐 저장되는 구조라면 표는 이미 잠겨 있을 수 있어요. 그 대신 그 API 주소가 아무나 부를 수 있게 열려 있는지, 스팸 요청을 걸러 내는지는 따로 봐야 해요. 그 부분은 [무료 홈페이지 연락처 폼에 스팸만 쌓일 때](/posts/contact-form-spam-blocking/)에 정리해 뒀어요.

바꾼 다음에는 시크릿 창에서 다시 확인해요. 문의를 한 건 넣어 보고, 표에 한 줄 늘었는지 대시보드에서 봐요. 다시 `select`를 해 봤을 때 `[]`가 나오면 통과예요.

## 최소 기준 3. 관리자 화면은 숨기지 말고 잠가요

관리자 화면을 막는 방법은 네 가지가 있어요. 사이트를 공개할 건지, 문의가 얼마나 자주 오는지에 따라 고르면 돼요.

| 방법 | 막는 범위 | 비용 | 이런 경우에 |
| --- | --- | --- | --- |
| Supabase 대시보드에서만 문의 보기 | 관리자 페이지를 아예 없앱니다 | 무료 | 하루 몇 건이면 제일 간단해요 |
| Supabase Auth 로그인과 내 이메일만 허용 | `/admin` 한 곳 | 무료 | 공개 사이트에 관리자 화면을 꼭 둬야 할 때 |
| Vercel Deployment Protection | 사이트 전체 | 무료 | 사이트 자체가 비공개 대시보드일 때 |
| Cloudflare Access | 정한 주소와 경로 | 무료 50명까지 | 도메인을 Cloudflare에 두고 `/admin`만 막고 싶을 때 |

제일 간단한 건 첫 줄이에요. `/admin` 페이지와 거기서 쓰는 코드를 지우고, 문의는 Supabase 대시보드에서 봐요. 볼 사람이 나 하나뿐이면 잠글 문도 없어지는 셈이에요.

관리자 화면을 꼭 남겨야 하면 Supabase Auth로 이메일 로그인을 붙이고, 로그인한 사람 중 내 이메일 한두 개만 들어오게 해요. 문의를 읽는 부분도 로그인한 세션에서만 되게 바꿔야 해요. AI한테 이렇게 요청해요. "관리자 페이지는 로그인한 계정 중 내 이메일만 열리게 하고, 문의 표 select는 그 이메일 계정에만 허용해 줘."

사이트 전체가 비공개라면 Vercel의 Deployment Protection을 켜요. Vercel 프로젝트의 Settings, Deployment Protection에서 Vercel Authentication을 켜고 범위를 All Deployments로 고르면 돼요. 2026년 9월 9일부터는 무료 플랜을 포함한 모든 플랜에서 프로덕션 주소까지 보호할 수 있게 됐어요. 이걸 켜면 방문자도 Vercel 로그인을 해야 사이트에 들어와서, 공개 홈페이지에는 쓸 수 없어요.

Cloudflare에 연결한 도메인이 있다면 Zero Trust의 Access로 `/admin` 경로에만 문을 걸 수도 있어요. 무료 플랜은 50명까지예요. 다만 Access는 내 도메인 주소에만 문을 걸어요. Vercel이 함께 주는 `프로젝트이름.vercel.app` 주소로 들어오면 그 문을 지나치지 않아요. 그래서 앱 코드 안에서도 한 번 더 확인하는 게 좋아요.

## 사이트 파일과 시트에도 같은 내용이 남을 수 있어요

화면만 잠갔다고 끝이 아니에요. 아래 네 곳도 같이 봐요.

- AI가 관리자 페이지에 문의 목록을 보여 주려고 `messages.json` 같은 파일을 만들어 둔 경우가 있어요. 정적 사이트에서는 그 파일을 주소로 바로 내려받을 수 있어요. 화면에 안 띄웠어도 파일에 있으면 공개예요. AI한테 "사이트 파일 중에 문의 데이터가 들어 있는 JSON이나 샘플 데이터가 있는지 찾아서 빼 줘"라고 해요.
- 구글 폼으로 받고 있다면 폼 자체는 응답을 만든 사람만 보게 되어 있어요. 그런데 응답이 쌓이는 스프레드시트를 "링크가 있는 사람 누구나"로 공유해 두면 얘기가 달라져요. 공유 설정을 "제한됨"으로 둬요.
- Formspree나 Tally 같은 폼 서비스는 응답이 내 계정 안에서만 보여요. 무료 플랜 응답 보관 기간이 지나면 지워지는지도 같이 봐요.
- 공개 깃허브 저장소의 오래된 커밋에도 이메일과 키가 남아 있어요. 저장소를 비공개로 바꾸면 한 번에 가려지지만, 이미 누군가 받아 간 복사본까지 사라지지는 않아요.

## 지금 상태 그대로 해볼 점검표

| 확인 | 통과 기준 |
| --- | --- |
| 시크릿 창에서 `/admin`, `/dashboard`를 열었어요 | 로그인 화면이나 404가 나와요 |
| 페이지 소스에 비밀번호가 있어요 | 비밀번호 같은 글자가 없어요 |
| 코드와 환경변수에 `sb_secret_`, `service_role`이 있어요 | 없어요. 공개 키만 있어요 |
| Supabase Security Advisor | `rls_disabled_in_public` 경고가 없어요 |
| 공개 키로 문의 표를 `select` 했어요 | 빈 목록만 나와요 |
| 시크릿 창에서 문의를 넣었어요 | 표에 한 줄 늘어요 |
| 사이트 파일에 문의 JSON이 있어요 | 없어요 |
| 응답 스프레드시트 공유 설정 | "제한됨"이에요 |
| Vercel 미리보기 주소 | 보호가 켜져 있어요 |

## AI한테 이렇게 말하면 돼요

> AI로 만든 무료 사이트인데, 내 문의 내역과 연락처가 남에게 보일까 봐 걱정돼요.
> 1) 사이트 코드에서 Supabase 키가 들어가는 곳을 전부 찾아줘요. `sb_secret_`이나 `service_role`처럼 브라우저에 들어가면 안 되는 키가 있으면 알려 줘요.
> 2) 문의가 저장되는 표 이름과 칸 이름을 알려줘요.
> 3) 그 표에 RLS를 켜고, 손님은 insert만 할 수 있고 select, update, delete는 못 하게 SQL로 만들어 줘요. select 규칙은 만들지 마요.
> 4) 관리자 페이지는 로그인 없이 열리지 않게 막고, 로그인한 계정 중 내 이메일만 들어오게 해 줘요.
> 5) 사이트 파일 중에 문의 데이터가 들어 있는 JSON이나 샘플 데이터가 있으면 빼 줘요.
>
> 코드는 아직 고치지 말고, 어디를 어떻게 고쳐야 하는지 먼저 알려주세요.

## Q. 무료 플랜인데 RLS까지 켤 수 있나요?

네. RLS는 Supabase 요금제 기능이 아니라 데이터베이스인 PostgreSQL 자체 기능이에요. 무료 플랜에서도 표마다 켜고 끌 수 있어요. Vercel Authentication도 2026년 9월부터 무료 플랜에서 프로덕션까지 막을 수 있어요. 무료로 막을 수 있는 범위가 넓어졌으니, 돈이 들어서 못 한다는 이유로 열어 둘 필요는 없어요.

## Q. 문의가 이미 밖으로 나갔는지 알 수 있나요?

완전히 알기는 어려워요. 대신 Supabase 대시보드의 Logs에서 문의 표로 들어온 요청 기록을 봐요. 내가 넣은 문의 외에 낯선 요청이 여러 번 찍혀 있으면 한 번쯤 열어 본 사람이 있을 수 있어요. 무료 플랜은 API와 데이터베이스 로그 보관 기간이 1일이라, 지난 일은 이미 남아 있지 않아요.

표에 내가 받은 적 없는 행이 있거나 누군가 열어 본 흔적이 보이면, 비밀 열쇠를 새로 발급하고 RLS부터 켜요. 이름과 연락처가 실제로 받는 쪽에 남아 있다면, 그 연락처로 알려 주는 게 맞아요. 다음 날부터는 시크릿 창으로 관리자 주소를 여는 걸 습관으로 두면 돼요.

## 마무리

AI는 화면을 금방 만들어 줘요. 그 화면 뒤에 있는 표와 열쇠는 따로 챙겨야 해요. 오늘 할 일은 세 가지예요. 시크릿 창으로 관리자 주소 열어 보기, 브라우저에 비밀 열쇠가 없는지 보기, 문의 표에 RLS 켜고 넣기만 허용하기.

이 셋만 해 두면 남의 이름과 연락처가 마음 놓고 보이는 일은 크게 줄어요. 로그인을 붙이다가 막혔다면 이어서 볼 글이 있어요. [구글·네이버 로그인 "승인되지 않은 앱" 뜰 때](/posts/naver-google-login-unapproved-app/)에 오류별로 확인할 곳을 적어 뒀어요.

*2026년 12월 20일 기준으로 확인했어요. Supabase의 RLS·API 키·보안 점검·Advisors 문서와 표 자동 노출 안내를 봤어요. Vercel의 Deployment Protection 문서와 요금 안내, Cloudflare Access 문서도 봤어요.*

- [Row Level Security (Supabase Docs)](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Tables and data (Supabase Docs)](https://supabase.com/docs/guides/database/tables)
- [Securing your API (Supabase Docs)](https://supabase.com/docs/guides/api/securing-your-api)
- [Securing your data (Supabase Docs)](https://supabase.com/docs/guides/database/secure-data)
- [API keys (Supabase Docs)](https://supabase.com/docs/guides/getting-started/api-keys)
- [Advisors (Supabase Docs)](https://supabase.com/docs/guides/observability/advisors)
- [Tables not exposed to Data API (Supabase Changelog)](https://supabase.com/changelog/45329)
- [Logs in Studio (Supabase Docs)](https://supabase.com/docs/guides/observability/logs)
- [Deployment Protection on Vercel](https://vercel.com/docs/deployment-protection)
- [Deployment Protection Pricing (Vercel)](https://vercel.com/docs/deployment-protection/usage-and-pricing)
- [Vercel Changelog](https://vercel.com/changelog/protect-production-deployments-for-free-on-every-plan)

*요금제와 화면 이름은 서비스가 바뀌면 달라질 수 있어요. 이 글은 2026년 12월 20일 기준 자료로 작성했어요.*

<!-- SEO
- 대표 키워드: 관리자 페이지 로그인 없음, 무료 홈페이지 개인정보 유출, Supabase RLS 설정
- 검색 의도: AI로 무료 사이트를 만들었는데 관리자 페이지나 문의 내역이 아무나 볼 수 있는지 확인하고, 이름·연락처·문의 내용이 남에게 안 보이게 막고 싶은 입문자
- 메타 디스크립션: AI한테 부탁해 무료로 만든 사이트에 연락처 폼을 달았는데, 주소만 알면 관리자 페이지가 열리고 문의에 적힌 이름·연락처가 그대로 보여요. 주소를 숨기는 걸로는 막히지 않아요. Supabase 문의 표와 관리자 화면, Vercel 배포를 잠그는 최소 기준을 순서대로 적었어요.
- 내부 링크: /posts/supabase-auth-private-webapp-vercel/, /posts/env-file-pushed-to-github-recovery/, /posts/gemini-api-key-frontend-security/, /posts/contact-form-spam-blocking/, /posts/naver-google-login-unapproved-app/
-->
