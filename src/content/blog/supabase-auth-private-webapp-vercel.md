---
title: 'Supabase Auth와 무료 Vercel로 비공개 웹앱 띄우기'
description: '매직링크 로그인, 가입 막고 초대만 받기, Next.js 프록시에서 문지기 세우기, RLS로 데이터까지 잠그기, Vercel 무료 배포까지 순서대로 정리했어요. 무료 메일이 시간당 2통이라 커스텀 SMTP가 필요한 이유와 새 publishable·secret 키도 함께 짚었어요.'
pubDate: 2026-12-07
category: tech
tags: ['Supabase Auth', 'Vercel 배포', '비공개 웹앱', 'Next.js 인증', 'Supabase RLS']
featured: false
---

만들고 나서 링크를 아는 사람만 들어오게 하고 싶을 때가 있어요. 가계부, 커플 일기, 팀 회의록처럼 바깥에 열어 둘 이유가 없는 앱이요. 비밀번호 하나 걸어 두는 걸로 끝내면 API 주소만 알면 데이터가 열려요. 문 앞에 자물쇠를 다는 것과 방마다 자물쇠를 다는 건 다른 일이에요.

Supabase Auth로 로그인을 붙이고, Vercel Hobby에 올려서 지인 몇 명만 초대해 쓰는 구성까지 순서대로 정리해요. 30분이면 처음 배포까지 가요. 무료 한도가 어디서 끊기는지는 [Vercel과 Supabase 무료 배포 글](/posts/vercel-supabase-free-fullstack/)에 따로 적어 뒀어요. 이 글은 그 글의 다음 편이에요.

## 전체 순서

| 순서 | 하는 일 | 걸리는 시간 |
| --- | --- | --- |
| 1 | Supabase 프로젝트 만들고 키 두 개 받기 | 5분 |
| 2 | 커스텀 SMTP 연결하기 | 5분 |
| 3 | 가입 끄고 나만 초대하기 | 3분 |
| 4 | Next.js에 로그인 붙이기 | 15분 |
| 5 | RLS로 데이터 잠그기 | 5분 |
| 6 | Vercel에 올리고 주소 맞추기 | 5분 |

## 키가 바뀌었어요, anon이 아니라 publishable

2026년 기준 Supabase는 `anon`과 `service_role` 대신 `sb_publishable_...`과 `sb_secret_...` 키를 써요. 예전 키는 2027년 초에 정리될 예정이라 예전 글을 보고 따라 하고 있다면 키 이름부터 확인하세요.

| 키 | 쓰는 곳 | 권한 |
| --- | --- | --- |
| publishable (`sb_publishable_...`) | 브라우저, 앱, 스크립트 | 공개돼도 되는 키, RLS가 막아 줌 |
| secret (`sb_secret_...`) | 서버, 엣지 함수, 관리 도구 | RLS를 통과, 절대 브라우저에 넣으면 안 됨 |

publishable 키가 공개돼도 되는 이유는 권한이 낮아서예요. 로그인한 사용자의 토큰과 같이 쓰이면서 RLS 정책에 걸러져요. 반대로 secret 키는 모든 행을 읽고 지울 수 있어요. 다행히 브라우저에서 쓰면 Supabase가 User-Agent를 보고 401로 막아요. 그래도 막아 주는 걸 믿고 넣는 건 아니에요.

`.env.local`에는 이렇게 적어요.

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

# 서버에서만. NEXT_PUBLIC_ 붙이면 브라우저로 나가요.
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=sb_secret_...
```

`NEXT_PUBLIC_`이 붙은 값은 빌드할 때 코드에 박혀요. secret 키에 이 접두사를 붙이는 순간 사이트 전체에 키를 뿌리는 거예요.

## 로그인은 비밀번호 대신 매직링크로

지인 몇 명이 쓰는 앱이라면 비밀번호를 만들게 하는 것보다 메일로 링크를 보내는 쪽이 간단해요. 비밀번호를 저장하지 않아도 되고, 잊어버렸을 때 찾는 절차도 필요 없어요.

```tsx
'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/browser'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function sendLink(event: React.FormEvent) {
    event.preventDefault()
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${location.origin}/auth/callback`,
      },
    })

    if (error) setError(error.message)
    else setSent(true)
  }

  if (sent) return <p>{email}로 로그인 링크를 보냈어요.</p>

  return (
    <form onSubmit={sendLink}>
      <input
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="이메일"
        required
      />
      <button type="submit">링크 받기</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
```

`shouldCreateUser: false`를 꼭 넣으세요. 이 값이 없으면 오타 난 주소로도 계정을 만들려고 해요. 초대받은 사람은 이미 계정이 있으니까 새로 만들 필요가 없어요.

링크는 기본 1시간 뒤에 만료돼요. 같은 주소로 다시 보내려면 60초를 기다려야 하고요. 이 두 값은 Supabase 대시보드의 Auth 설정에서 바꿀 수 있어요.

## 무료 메일로는 두 통이 한계예요

Supabase가 기본으로 보내 주는 메일은 프로젝트당 시간당 2통이에요. 초대 메일 한 통, 로그인 링크 한 통이면 금방 차요. 혼자 테스트하다 보면 "메일이 안 온다"는 상황을 거의 만나요.

그래서 처음부터 커스텀 SMTP를 붙이는 게 좋아요. Resend 무료는 하루 100통, 한 달 3,000통을 줘요. 지인 몇 명이 쓰는 앱에는 충분하고요.

1. Resend에서 도메인을 인증해요. 도메인이 없다면 일단 테스트용 주소로 시작해요.
2. Supabase 대시보드의 Authentication > Emails > SMTP Settings에 호스트 `smtp.resend.com`, 포트 `465`, 사용자 `resend`, 비밀번호에 Resend API 키를 넣어요.
3. 보내는 사람 주소와 이름을 적고 저장해요.
4. 테스트 메일을 보내 확인해요.

도메인을 인증하지 않으면 스팸함으로 가기 쉬워요. 초대받은 사람이 메일을 못 찾으면 앱이 고장 난 것처럼 보여요. 여기서 시간을 쓰는 게 나중에 문의를 줄여요.

## 아무나 가입하지 못하게 막는 방법

비공개 앱의 핵심은 이 단계예요. 문을 잠그는 방법은 세 가지가 있어요.

| 방법 | 난이도 | 맞는 경우 |
| --- | --- | --- |
| 가입을 끄고 대시보드에서 초대 | 쉬움 | 지인 몇 명, 손으로 관리해도 될 때 |
| Admin API로 서버에서 초대 | 보통 | 초대 명단이 자주 바뀔 때 |
| 허용 목록 테이블과 Auth Hook | 어려움 | 가입은 열어 두되 특정 메일만 통과시킬 때 |

가장 간단한 건 첫 번째예요.

1. Authentication > Providers > Email에서 `Allow new users to sign up`을 꺼요.
2. Authentication > Users에서 `Add user`를 누르고 `Send invitation`을 골라요.
3. 초대할 메일을 넣고 보내요.

이렇게 하면 초대받은 사람만 계정을 만들 수 있어요. 초대 링크도 1시간 뒤에 만료되니 늦게 열면 다시 보내야 해요. 이미 확인된 계정에 또 초대를 보내면 오류가 나요.

초대 메일은 한 가지를 더 손봐야 해요. 기본 템플릿은 Supabase 주소를 거쳐 앱으로 돌아오는데, 서버에서 코드를 교환하는 구조에서는 초대 링크가 세션으로 바뀌지 않을 수 있어요. Invite user 템플릿을 아래처럼 바꿔요.

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/">
  초대 수락
</a>
```

그리고 토큰을 세션으로 바꾸는 라우트를 하나 더 만들어요.

```ts
// app/auth/confirm/route.ts
import { type EmailOtpType } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null

  if (tokenHash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    })
    if (!error) return NextResponse.redirect(`${origin}/`)
  }

  return NextResponse.redirect(`${origin}/login?error=invite`)
}
```

명단이 많아져서 자동화하고 싶다면 서버에서 Admin API의 `inviteUserByEmail()`을 부르면 돼요. secret 키를 쓰는 코드라서 서버 액션이나 라우트 핸들러에서만 돌려야 하고, 템플릿은 위와 같이 token_hash를 쓰는 걸로 맞춰 두면 돼요.

## Next.js에 붙이는 코드

`@supabase/ssr`을 쓰면 서버 컴포넌트와 브라우저가 같은 세션 쿠키를 봐요. 설치부터 해요.

```bash
npm install @supabase/supabase-js @supabase/ssr
```

서버용 클라이언트예요. 요청마다 새로 만들어야 해요.

```ts
// lib/supabase/server.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          } catch {
            // 서버 컴포넌트에서는 쿠키를 쓸 수 없어요. 프록시가 대신 갱신해요.
          }
        },
      },
    },
  )
}
```

브라우저용은 한 번만 만들면 돼요.

```ts
// lib/supabase/browser.ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  )
}
```

이제 문지기를 세워요. Next.js 16에서는 파일 이름이 `proxy.ts`고, 15 이하에서는 `middleware.ts`예요. 안에 있는 코드는 같아요.

```ts
// proxy.ts (Next.js 15 이하에서는 middleware.ts)
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  const { data } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl
  const isPublic = pathname.startsWith('/login') || pathname.startsWith('/auth')

  if (!data.user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (data.user && pathname.startsWith('/login')) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
```

`/auth`를 공개로 둔 이유가 있어요. 로그인 링크를 눌렀을 때 거치는 콜백 주소라서, 문지기가 여기까지 막으면 로그인이 끝나지 않아요.

콜백 라우트는 코드를 세션으로 바꿔요.

```ts
// app/auth/callback/route.ts
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const nextParam = searchParams.get('next') ?? '/'
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${next}`)
  }

  return NextResponse.redirect(`${origin}/login?error=auth`)
}
```

`next`를 그대로 쓰면 다른 사이트로 보내는 데 쓸 수 있어요. `/`로 시작하고 `//`로 시작하지 않는 값만 받는 게 안전해요.

프록시에서는 `getUser()`를 썼어요. 쿠키에 든 세션을 그대로 믿지 않고 Supabase에 확인하는 함수예요. 요청마다 왕복이 한 번 생기지만, 작은 앱에서는 문제가 안 돼요. 왕복이 부담되면 `getClaims()`로 바꿀 수 있어요. 서명을 검증해서 토큰의 내용을 꺼내는 함수라서 더 빨라요.

## 로그인 문만 잠그면 데이터는 아직 열려 있어요

여기서 많이 놓쳐요. 화면에서 로그인한 사람만 보여 준다고 해도, publishable 키와 API 주소를 알면 테이블을 직접 읽을 수 있어요. 문은 잠갔는데 창문이 열려 있는 셈이에요.

그래서 테이블마다 RLS를 켜고 정책을 만들어야 해요.

```sql
create table public.notes (
  id bigint generated by default as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.notes enable row level security;

create policy "내 노트만 읽기"
  on public.notes for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "내 노트만 쓰기"
  on public.notes for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "내 노트만 고치기"
  on public.notes for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "내 노트만 지우기"
  on public.notes for delete
  to authenticated
  using ((select auth.uid()) = owner_id);
```

`to authenticated`를 빼면 로그인하지 않은 사람에게도 정책이 적용돼요. `auth.uid()`를 `(select auth.uid())`로 감싸면 행마다 다시 계산하지 않아서 빨라져요.

부부나 팀처럼 여러 명이 같은 데이터를 보는 앱이라면 `space_members` 같은 표를 두고, 정책에서 내가 그 공간의 멤버인지 확인해요. `user_metadata`는 사용자가 직접 고칠 수 있어서 권한 판단에 쓰면 안 돼요. 권한은 `app_metadata`나 별도 테이블로 관리하세요.

## Vercel에 올리기

GitHub에 푸시하고 Vercel에서 저장소를 import하면 프레임워크는 자동으로 잡혀요. 그다음 환경변수를 넣어요. Production, Preview, Development 세 곳을 모두 체크해야 미리보기 배포에서도 로그인이 돼요.

Supabase 대시보드의 Authentication > URL Configuration도 맞춰야 해요.

- Site URL: `https://your-app.vercel.app`
- Redirect URLs: `https://your-app.vercel.app/**`, `http://localhost:3000/**`

프리뷰 배포는 주소가 매번 달라요. 프리뷰에서도 로그인을 테스트하려면 `https://*-your-team.vercel.app/**` 같은 와일드카드를 넣어야 해요. 대신 이 패턴은 팀의 모든 프리뷰 주소를 허용한다는 뜻이라서, 운영 도메인이 정해지면 꼭 필요한지만 남기세요.

여기서 자주 막히는 게 "로컬에서는 되는데 배포하면 로그인이 안 된다"예요. 십중팔구 Site URL이나 Redirect URLs에 배포 주소가 빠진 경우예요. 매직링크가 localhost로 가거나, 로그인 후 엉뚱한 곳으로 떨어져요.

## 무료에서 먼저 걸리는 것

| 항목 | 무료 범위 | 넘으면 |
| --- | --- | --- |
| Supabase 미사용 정지 | 7일 접속 없음 | 첫 요청이 실패해요 |
| 활성 프로젝트 | 2개 | 새로 못 만들어요 |
| DB 용량 | 500MB | 쓰기가 실패해요 |
| 전송량 | 월 5GB | 요청이 실패해요 |
| 월간 활성 사용자 | 50,000명 | 유료 전환 안내가 와요 |
| Vercel 전송량 | 월 100GB | 다음 주기까지 제한돼요 |
| Vercel 함수 실행 | 최대 300초 | 설정으로 못 늘려요 |
| Supabase 기본 메일 | 시간당 2통 | 초대·로그인 메일이 막혀요 |

비공개 앱에서 제일 먼저 걸리는 건 트래픽이 아니라 일시정지예요. 커플 일기처럼 일주일에 한 번 여는 앱은 정확히 이 조건에 걸려요. 정지되면 데이터가 지워지는 건 아니고, 대시보드에서 복구하면 다시 살아나요. 다만 그사이 사이트는 500을 뱉어요.

주기적으로 접속하는 스케줄을 두면 피할 수 있지만, 무료에서는 결국 "가끔 복구한다"가 현실이에요. 중요한 기록이라면 유료 전환을 생각하는 게 낫고요.

Vercel Hobby는 개인적이고 비상업적인 사용만 허용해요. 광고나 결제를 붙이는 순간 요금제를 올려야 해요.

## 자주 막히는 곳

- 로그인은 되는데 새로고침하면 로그아웃돼요. 프록시에서 `response`를 안 돌려주거나, 서버 컴포넌트의 쿠키 쓰기 실패를 그대로 둔 경우예요.
- 매직링크가 localhost로 가요. Supabase의 Site URL이 그대로예요.
- 메일이 안 와요. 기본 SMTP의 시간당 2통을 넘겼거나, 스팸함으로 갔거나, 도메인 인증이 안 된 경우예요.
- 초대 링크가 만료됐어요. 기본 1시간이에요. 다시 보내면 돼요.
- `Invalid API key`가 나요. publishable 키를 secret 자리에 넣었거나, 환경변수 이름이 코드와 달라요.
- 429가 나요. 로그인 요청이 5분에 30회를 넘었어요. 테스트 중에 자주 보게 돼요.

## Q. 지인 세 명만 쓰게 하려면 뭐가 제일 간단해요?

가입을 끄고 대시보드에서 세 명을 초대하는 방식이 제일 간단해요. 초대받은 사람은 매직링크로 로그인하고, 데이터는 RLS로 각자 것만 보게 해요. 명단이 자주 바뀌지 않는다면 관리 도구를 따로 만들 이유가 없어요.

## 마무리 체크리스트

- [ ] publishable 키와 secret 키를 구분했어요
- [ ] secret 키에 `NEXT_PUBLIC_`을 안 붙였어요
- [ ] 가입을 끄고 초대만 받게 했어요
- [ ] 커스텀 SMTP를 연결했어요
- [ ] 프록시에서 `getUser()`나 `getClaims()`로 확인해요
- [ ] 모든 테이블에 RLS를 켰어요
- [ ] Site URL과 Redirect URLs를 맞췄어요
- [ ] Vercel 환경변수를 세 환경에 넣었어요
- [ ] 일시정지에 대비했어요
- [ ] 상업적 사용이 아니에요

아이폰 홈 화면에 추가해서 쓸 거라면 상태바와 하단 여백을 따로 손봐야 해요. 그건 [iOS PWA 세이프 에어리어 글](/posts/ios-safari-pwa-safe-area-css/)에 정리해 뒀어요.

*2026년 12월 7일 기준 Supabase 문서와 가격 페이지, Next.js 문서, Resend 가격을 확인했어요. 무료 한도와 키 정책은 바뀔 수 있으니 배포 전에 공식 페이지를 한 번 더 보세요.*

- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase SSR client for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Supabase Users and invitations](https://supabase.com/docs/guides/auth/users)
- [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Next.js Proxy file convention](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Resend pricing](https://resend.com/pricing)

*이 글은 2026년 12월 7일 기준 Supabase 문서와 가격 페이지, Next.js 문서, Resend 가격을 확인해서 썼어요. 무료 한도는 바뀔 수 있어요.*

<!-- SEO
- 대표 키워드: Supabase Auth, Vercel 무료 배포, 비공개 웹앱, Next.js 로그인, Supabase RLS
- 검색 의도: 만든 웹앱을 지인만 쓰게 하고 싶은데 로그인과 배포를 어디서부터 붙여야 할지 모르는 사람
- 메타 디스크립션: 매직링크 로그인, 가입 막고 초대만 받기, Next.js 프록시에서 문지기 세우기, RLS로 데이터까지 잠그기, Vercel 무료 배포까지 순서대로 정리했어요. 무료 메일이 시간당 2통이라 커스텀 SMTP가 필요한 이유와 새 publishable·secret 키도 함께 짚었어요.
- 내부 링크: /posts/vercel-supabase-free-fullstack/, /posts/ios-safari-pwa-safe-area-css/
-->
