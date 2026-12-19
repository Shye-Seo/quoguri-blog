---
title: 'AI로 만든 사이트 회원가입 인증 메일이 스팸함으로 갈 때, 고치는 순서'
description: '회원가입 인증 메일이 스팸함으로 가요. 발송 도메인에 SPF·DKIM·DMARC를 붙이고, Resend와 Supabase를 연결해 받은편지함으로 들어오게 하는 순서를 입문자 눈높이로 적었어요. 테스트로 PASS를 확인하는 방법도요.'
pubDate: 2026-12-19
category: tech
tags: ['인증 메일 스팸함', 'SPF DKIM DMARC', 'Resend 도메인 인증', '회원가입 인증 메일 안 옴', 'Supabase SMTP']
featured: false
---

AI한테 부탁해 작은 웹앱을 하나 만들었어요. 친구 몇 명만 쓸 수 있게 이메일 회원가입을 붙였어요. 주소를 넣고 가입하기를 누르면 인증 메일이 오고, 메일 안의 링크를 누르면 가입이 끝나는 방식이에요.

내 주소로 먼저 가입해 봤어요. 메일이 안 와요. 스팸함을 열었더니 거기 꽂혀 있었어요. 링크를 누르면 가입은 됐어요. 그런데 친구 주소로 보내니 친구도 스팸함부터 열어야 했고, 어떤 친구는 메일이 안 왔다고 했어요.

메일 보내는 코드는 AI가 다 써 줬어요. 그런데 스팸함으로 가는 문제는 코드를 고쳐서 풀리는 게 아니었어요. 받는 메일 서버가 이 도메인은 믿을 수 있나를 확인하는데, 그 증거를 도메인 관리 화면에 넣어 두지 않은 거예요.

증거는 세 개예요. SPF, DKIM, DMARC예요. 이름만 들으면 어렵지만 하는 일은 하나예요. 이 도메인으로 메일을 보내는 건 나라는 걸 도메인에 적어 두는 거예요. Resend와 Supabase를 기준으로, 해야 할 순서대로 적어 볼게요.

로그인 붙이는 것부터 막막하면 [Supabase Auth와 무료 Vercel로 비공개 웹앱 띄우기](/posts/supabase-auth-private-webapp-vercel/)를 먼저 보세요. 이 글은 로그인을 붙인 다음에 생기는 메일 문제만 다뤄요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 발송 도메인 | 메일을 보내는 데 쓰는 도메인이에요. `mail.example.com`처럼 따로 만들 수 있어요. |
| From 주소 | 받는 사람 메일함에 보이는 보낸 사람 주소예요. |
| DNS | 도메인이 어디로 가는지 적어 두는 장부예요. 도메인을 산 곳이나 Cloudflare에서 고쳐요. |
| TXT 레코드 | 도메인 장부에 붙이는 글자 메모예요. 발신자 인증에 써요. |
| SPF | 이 도메인으로 메일을 보내도 되는 서버 목록이에요. |
| DKIM | 보낸 메일에 서명을 붙이고, 확인용 공개 키를 DNS에 올려 두는 방식이에요. |
| DMARC | SPF나 DKIM이 깨진 메일을 어떻게 할지 받는 쪽에 알려 주는 규칙이에요. |
| CNAME | 한 이름을 다른 주소로 가리키는 레코드예요. 설정이 바뀌면 Resend가 대신 고쳐 줘요. |
| 발신자 인증 | 도메인 주인이 나라는 걸 DNS로 증명하는 일이에요. |

첫 두 줄이 헷갈리기 쉬워요. `mail.example.com`을 인증했으면 메일도 `@mail.example.com` 주소에서 보내야 해요. 인증은 `mail.example.com` 해 놓고 보내는 주소는 `@example.com`이면 둘이 다른 도메인이에요.

## 증상부터 나눠요

| 지금 모습 | 원인 | 먼저 볼 곳 |
| --- | --- | --- |
| 인증 메일이 스팸함에 있어요 | 발송 도메인 인증이 안 됐어요 | Resend의 Domains 상태 |
| 스팸함에도 없고 아예 안 와요 | 발송 한도를 넘었거나 받는 주소가 거절됐어요 | Resend Logs, Supabase Auth 설정 |
| 보낸 사람이 `onboarding@resend.dev`예요 | 테스트 주소로 보내고 있어요 | Resend로 보내는 코드의 from |
| 친구 주소로는 403이 나요 | 테스트 주소는 내 계정 메일로만 보낼 수 있어요 | 보낸 사람 주소 |
| 가입 메일이 내 메일로만 와요 | Supabase 기본 메일은 팀원 주소로만 보내요 | Supabase SMTP 설정 |
| 메일은 왔는데 링크가 만료됐대요 | 링크 추적이 링크를 바꿨거나 보안 검사가 미리 열었어요 | 도메인 설정의 추적 |

가장 흔한 건 첫 줄이에요. 이 글은 첫 줄부터 순서대로 풀어요. 둘째 줄도 같이 걸려요. Supabase가 기본으로 제공하는 메일 서버는 시간당 2통만 보내고, 프로젝트 팀원 주소로만 보낼 수 있어요. 가입자가 생기면 제일 먼저 막히는 게 이 두 가지예요.

## 준비물은 도메인 하나와 발송 서비스예요

도메인은 내가 소유한 게 하나 있어야 해요. 루트(`example.com`)를 그대로 써도 되지만 `mail.example.com` 같은 서브도메인을 하나 따로 두는 편이 나아요. Resend도 서브도메인을 권해요. 인증 메일과 나중에 보낼 광고 메일의 평판이 섞이지 않고, 기존에 쓰던 메일 서버 설정과도 안 부딪혀요.

도메인이 아직 없다면 발송 서비스를 정해요. 다음 둘 중에서 고르면 돼요.

| 서비스 | 무료 범위 | 메모 |
| --- | --- | --- |
| Resend | 월 3,000통, 하루 100통, 도메인 3개 | 시작하기 좋아요. Supabase 연동 안내도 있어요. |
| Twilio SendGrid | 60일 체험 하루 100통 | 무료 요금제는 2025년에 없어졌어요. 체험 뒤에는 유료예요. |

이 글은 Resend를 기준으로 적었어요. SendGrid를 이미 쓰고 있다면 Domain Authentication에서 같은 방식으로 도메인을 인증하면 돼요. 아래에 다른 점만 짧게 적었어요.

## 순서는 다섯 단계예요

| 순서 | 하는 일 | 어디서 |
| --- | --- | --- |
| 1 | 발송 도메인 추가하기 | Resend Domains |
| 2 | SPF·DKIM 레코드 넣고 Verified 확인하기 | 도메인 DNS 관리 화면, Resend Domains |
| 3 | DMARC 레코드 한 줄 넣기 | 도메인 DNS 관리 화면 |
| 4 | API 키 만들고 Supabase에 연결하기 | Resend, Supabase |
| 5 | 추적 끄고 테스트 메일 보내기 | Resend, 내 메일함 |

## 1. Resend에 도메인을 추가해요

1. Resend에 로그인하고 Domains로 가요.
2. Add Domain을 눌러요.
3. `mail.example.com`처럼 서브도메인을 넣어요.
4. Region은 받는 사람이 많은 곳을 골라요. 국내 사용자라면 Tokyo(`ap-northeast-1`)를 고르면 돼요.
5. Return-Path는 비워 둬요. 기본값이 `send.mail.example.com`으로 잡혀요.
6. Records 탭에 나오는 레코드를 펼쳐 둬요. 다음 단계에서 이 값을 그대로 옮겨요.

## 2. DNS 관리 화면에 레코드를 그대로 옮겨요

DNS 화면은 도메인을 산 곳에 있을 수도 있고, Cloudflare에 있을 수도 있어요. Vercel에 도메인을 연결했다면 Vercel의 DNS 설정에 있을 수 있어요. 헷갈리면 `dns.email`에 내 도메인을 넣어 네임서버가 어디를 가리키는지 먼저 확인해요.

Resend의 Records 탭에는 보통 세 가지가 있어요. 오래된 도메인은 MX와 TXT 두 개로 SPF를 잡고, 2026년 8월 이후에 만든 도메인은 CNAME으로 바뀌어 있을 수 있어요. 어느 쪽이든 대시보드에 나온 종류, 이름, 값을 글자 그대로 옮기면 돼요.

```text
종류   이름                      값
MX     send.mail                 feedback-smtp.ap-northeast-1.amazonses.com  (우선순위 10)
TXT    send.mail                 v=spf1 include:amazonses.com ~all
TXT    resend._domainkey.mail    p=MIGfMA0GCSqGSIb3... (대시보드 값 전체)
```

예시일 뿐이에요. 리전이나 시점에 따라 값이 달라요. 값에 `amazonses.com`이 보여도 이상한 게 아니에요. Resend가 아마존 메일 서버 위에서 보내기 때문이에요.

DNS 화면에 넣을 때 자주 틀리는 곳은 이래요.

- 이름 끝의 내 도메인을 빼요. Cloudflare처럼 도메인을 따로 적는 화면이면 `send.mail.example.com`이 아니라 `send.mail`만 적어요.
- DKIM 값은 길어서 중간에 끊기기 쉬워요. 대시보드에서 복사해서 통째로 붙여요. 따옴표와 공백을 손으로 더하지 마세요.
- Cloudflare에서 CNAME을 넣는다면 주황색 구름(프록시)을 꺼서 회색 구름(DNS only)으로 둬요. 프록시가 켜져 있으면 Resend가 확인하지 못해요.
- MX 우선순위는 10이에요. 이미 10을 쓰고 있으면 20이나 30으로 올려요.
- MX 값을 넣었는데 `feedback-smtp...amazonses.com.example.com`처럼 뒤에 내 도메인이 붙어 보이면 값 끝에 점을 하나 찍어요. 점이 여기까지가 전체 주소라는 뜻이에요.
- 루트 도메인에 이미 SPF 레코드가 있어도 괜찮아요. Resend의 SPF는 `send.mail`에 붙어서 이름이 달라요. 대신 같은 이름에 SPF TXT를 두 개 넣으면 둘 다 무효가 되니 한 개만 넣어요.

레코드를 다 넣었으면 Resend의 Verify DNS Records를 눌러요. 보통 15분 안에 끝나고, 늦으면 72시간까지 걸려요. 확인이 안 되면 Records 탭에서 빨간 물결 밑줄이 쳐진 칸을 보고 그 값만 다시 옮겨요. CNAME을 두 개 받았다면 하나만 확인돼도 발송은 되지만, 둘 다 확인될 때까지 기다리는 편이 좋아요.

## 3. Verified가 되면 DMARC를 붙여요

도메인 상태가 Verified로 바뀌면 `_dmarc` 레코드를 하나 더 넣어요. Resend가 도메인 확인 다음 순서로 권하는 레코드예요.

```text
종류   이름           값
TXT    _dmarc.mail    v=DMARC1; p=none; rua=mailto:me@example.com;
```

`p=none`은 지금은 막지 말고 결과만 알려 줘라는 뜻이에요. 처음부터 `quarantine`이나 `reject`를 넣으면 진짜 메일까지 걸릴 수 있어요. 일주일쯤 SPF와 DKIM이 통과하는 걸 확인한 다음에 `quarantine`, 그다음에 `reject`로 조여요.

`_dmarc`는 루트 도메인(`_dmarc.example.com`)에 한 번만 넣어도 서브도메인까지 덮어요. 루트에 다른 서비스용 DMARC가 이미 있으면 그걸 건드리지 말고 `_dmarc.mail`에 따로 넣어요. 둘 중 한 군데만 넣으면 돼요.

DMARC까지 있어야 하는 이유는 Gmail이 보낸 주소의 도메인과 인증한 도메인이 맞는지를 보기 때문이에요. 하루 5,000통 넘게 보내는 곳은 DMARC까지 꼭 넣어야 하고, `p=none`도 인정해요. 적게 보낸다고 DMARC가 없어도 되는 건 아니에요. 없으면 스팸함으로 갈 확률이 올라가요.

## 4. API 키를 만들고 Supabase에 연결해요

Resend의 API Keys에서 Create API Key를 눌러요. Permission은 Sending access를 고르고, 보낼 도메인은 위에서 인증한 `mail.example.com`으로 제한해요. 키는 만든 순간 한 번만 보여 주니 그때 복사해서 환경변수처럼 안전한 곳에 넣어요.

연결하는 방법은 두 가지예요.

1. Resend의 Integrations에서 Connect to Supabase를 눌러 바로 연결해요. Supabase 프로젝트와 도메인을 고르면 SMTP 설정을 대신 넣어 줘요.
2. 직접 넣으려면 Supabase 대시보드의 Authentication → Emails → SMTP Settings로 가요. 화면 이름은 조금 다를 수 있어요. Host에 `smtp.resend.com`, Port에 `465`, Username에 `resend`, Password에 방금 만든 Resend API 키를 넣어요. Sender email은 `hello@mail.example.com`처럼 인증한 도메인의 주소로 적고, Sender name에는 사이트 이름을 넣어요.

Sender email을 인증한 도메인이 아닌 `@example.com`으로 적으면 Resend가 403을 돌려줘요. 여기서 막히면 십중팔구 이 줄이에요.

저장하고 나면 Authentication → Providers → Email에서 Confirm email이 켜져 있는지도 봐요. 이게 꺼져 있으면 가입할 때 메일을 아예 안 보내요.

커스텀 SMTP를 연결하면 Supabase의 메일 한도가 시간당 30통으로 늘고, 그 한도는 Authentication → Rate Limits에서 바꿀 수 있어요. 레이트 리밋이 낮아서 메일이 안 온다는 경우도 있어요. 테스트할 때 같은 주소로 다시 보내기 전에는 60초를 기다려요. 참고로 2026년 6월 3일 이후에 만든 무료 프로젝트는 커스텀 SMTP를 붙이기 전까지 메일 템플릿을 못 고쳐요. 템플릿 수정 화면이 막혀 있다면 그게 이유예요.

SendGrid를 쓴다면 Settings의 Sender Authentication에서 Domain Authentication을 열어요. 자동 보안을 켜면 CNAME 세 개와 DMARC TXT 하나가 나오고, 끄면 MX와 SPF TXT, DKIM TXT, DMARC TXT가 나와요. 그 값을 DNS에 넣고 Verify를 누르면 돼요. SendGrid의 SMTP는 호스트가 `smtp.sendgrid.net`, 포트는 `587`이나 `465`, 사용자 이름은 `apikey`이고, 비밀번호 자리에 API 키를 넣어요.

## 5. 링크 추적을 끄고 테스트 메일을 보내요

Resend의 도메인 설정에서 Open tracking과 Click tracking이 꺼져 있는지 봐요. 기본은 꺼져 있지만 켜 둔 적이 있으면 꺼요. Click tracking은 메일 안의 링크를 추적용 주소로 바꿔치기해요. Supabase는 이 때문에 인증 링크가 망가질 수 있다고 안내해요. Open tracking은 투명한 픽셀 이미지를 넣어서 받는 쪽이 광고 메일 같은 냄새를 맡게 해요.

이제 직접 테스트해요.

1. 내 앱에서 내 다른 메일 주소로 회원가입해요. 또는 Supabase의 Authentication → Users에서 Add user를 눌러 확인 메일을 보내요.
2. 받은편지함에 들어왔는지 보고, 스팸함도 같이 열어 봐요.
3. 지메일이면 메일 오른쪽 위 점 세 개 메뉴에서 원본 보기(Show original)를 눌러요. `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`가 보이면 통과예요.
4. 더 자세히 보려면 mail-tester.com에서 주소를 받아 그 주소로 테스트 메일을 보내요. 무료는 하루 세 번까지이고 10점이 만점이에요. 8점 아래로 나오면 뭔가 빠진 거예요.

Resend의 Logs에서도 메일이 delivered로 남았는지, bounced나 complained로 빠지지 않았는지 볼 수 있어요. 메일을 연 뒤 Insights 탭을 누르면 링크 도메인이 보내는 도메인과 같은지 같은 항목도 짚어 줘요.

## 다 했는데도 스팸함으로 가면

- 보내는 주소와 인증한 도메인이 달라요. `mail.example.com`을 인증했는데 `example.com` 주소로 보내면 403이 나고, 확인을 통과했더라도 다른 도메인이라 DMARC가 깨져요.
- DNS를 다른 곳에 넣었어요. 도메인을 Vercel이나 Cloudflare에 연결해 두고 다른 관리 화면에 레코드를 넣으면 반영이 안 돼요. `dns.email`로 네임서버를 확인해요.
- 새 도메인은 처음부터 신뢰가 없어요. SPF, DKIM, DMARC가 다 통과해도 첫날부터 무리하게 보내면 스팸함으로 가기 쉬워요. 처음에는 내 주소와 지인 주소 몇 개로만 보내고, 받은 사람이 스팸 아님을 눌러 주면 도움이 돼요.
- 인증 링크가 `프로젝트ID.supabase.co`로 시작해요. 보내는 도메인과 링크 도메인이 다르면 받는 쪽이 의심해요. Supabase의 Custom Domain은 Pro 플랜에 월 $10을 더 내야 하는 추가 기능이라 무료 단계에서는 쓰기 어려워요. 먼저 SPF, DKIM, DMARC와 보내는 주소를 맞추고, 나중에 링크 주소까지 맞추고 싶으면 Resend API를 내 서버에서 직접 불러 링크를 내 도메인으로 만드는 방법이 있어요.
- 링크를 눌렀는데 토큰이 만료됐다는 말이 떠요. 받는 메일 서비스의 보안 검사가 링크를 미리 열어서 한 번만 쓸 수 있는 토큰을 소모했거나 링크 추적이 링크를 바꿨을 때 생겨요. 추적을 끄고, 그래도 반복되면 링크 대신 6자리 숫자 코드를 메일에 넣는 방식으로 바꿔요. Supabase 템플릿에 `{{ .Token }}`을 넣고 확인 화면에서 `verifyOtp`를 부르면 돼요.
- 인증 메일과 광고 메일을 같은 도메인으로 보내요. 나중에 뉴스레터를 보내게 되면 `mail.example.com`과 `news.example.com`처럼 서브도메인을 나눠요. 광고 메일이 평판을 떨어뜨려도 인증 메일은 따로 가게 돼요.

여기까지 해도 스팸함으로 간다면 메일 본문도 봐요. 이미지가 많거나 줄임 주소를 쓰거나 굵은 글씨와 느낌표가 많으면 필터가 광고로 봐요. 인증 메일은 링크 하나와 짧은 문장이면 충분해요.

## Q. 도메인이 없으면 인증 메일을 못 보내나요?

네, 남에게 보내는 메일은 내가 소유한 도메인이 있어야 해요. `아이디.github.io` 주소에는 DNS 레코드를 못 넣어요. Resend의 `onboarding@resend.dev`는 내 계정에 등록된 메일 주소 한 곳으로만 보낼 수 있어서 연습용이에요. 도메인은 연 1만 원대부터 있고, 하나 산 다음 `mail.내도메인`처럼 서브도메인을 붙이면 돼요.

## Q. 설정을 다 했는데도 친구 메일함에서만 스팸함으로 가요.

그 친구 메일함에서 이 발신자를 스팸으로 치우치지 말라고 눌러 달라고 해요. 메일 서비스는 개인별 신고를 기억해요. 내 테스트 메일에서는 통과했는데 그 친구 것만 그렇다면 도메인 설정보다 그 메일함의 기록이 먼저일 수 있어요. 내가 받은 메일의 원본 보기에서 SPF, DKIM, DMARC가 PASS인지 한 번 더 보고, 통과인데도 스팸이면 메일 내용을 줄여 보세요.

## AI한테 이렇게 말하면 돼요

> AI로 만든 사이트에 이메일 회원가입을 붙였는데 인증 메일이 스팸함으로 가요. 발송은 Resend를 쓰고 도메인은 `mail.example.com`이에요.
> 1) Resend Domains에 도메인을 추가하고 DNS에 넣을 레코드를 확인하는 순서를 알려 줘요.
> 2) Supabase Auth의 SMTP 설정에 넣을 호스트, 포트, 아이디와 보내는 사람 주소를 알려 줘요.
> 3) 이메일 템플릿의 링크가 추적 때문에 망가지지 않게 설정을 끄는 위치와, SPF·DKIM·DMARC를 확인하는 방법을 알려 줘요.
>
> 로그인 코드와 템플릿 문구는 그대로 두고, 메일 설정 부분만 알려 줘요.

API 키는 코드에 적지 말고 환경변수에 넣어요. 실수로 깃허브에 올렸을 때 지우는 순서는 [.env 파일을 깃허브에 실수로 올렸을 때 지우는 순서](/posts/env-file-pushed-to-github-recovery/)에 있어요. 받는 문의 폼에 스팸이 쌓이는 반대 문제는 [무료 홈페이지 연락처 폼에 스팸만 쌓일 때](/posts/contact-form-spam-blocking/)에 따로 적어 뒀어요.

## 마무리 체크리스트

| 확인 | 통과 기준 |
| --- | --- |
| Resend Domains 상태 | Verified로 바뀌었어요 |
| SPF | `send.mail` TXT 또는 CNAME이 추가됐어요 |
| DKIM | `resend._domainkey.mail` 값이 대시보드와 같아요 |
| DMARC | `_dmarc` TXT에 `p=none`이 들어 있어요 |
| 보내는 주소 | 인증한 도메인의 주소를 써요 |
| Supabase SMTP | 호스트, 포트, 아이디, 키를 넣었어요 |
| 링크·열람 추적 | 꺼져 있어요 |
| 테스트 메일 | 받은편지함에 들어오고 원본 보기에 SPF·DKIM·DMARC PASS가 보여요 |

## 마무리

AI가 로그인 화면과 메일 보내는 코드는 다 만들어 줘요. 하지만 스팸함으로 갈지를 가르는 건 도메인 장부예요. 도메인에 표 세 개를 넣고, 보내는 주소를 맞추고, 링크 추적을 끄면 돼요. 확인에 시간이 좀 걸리기도 하지만, 한 번 해 두면 가입하는 사람마다 스팸함을 뒤지게 하지 않아도 돼요.

*2026년 12월 19일 기준으로 확인했어요. Resend의 도메인 인증·DMARC·추적 안내와 요금 한도, Supabase의 SMTP·템플릿 문서, SendGrid의 도메인 인증·체험 안내, Gmail 발신자 지침을 봤어요.*

- [Add and verify a domain (Resend)](https://resend.com/docs/add-a-domain)
- [Implementing DMARC (Resend)](https://resend.com/docs/dashboard/domains/dmarc)
- [Cloudflare DNS 설정 (Resend)](https://resend.com/docs/guides/dns/cloudflare)
- [Send emails using Supabase with SMTP (Resend)](https://resend.com/docs/send-with-supabase-smtp)
- [Open and Click Tracking (Resend)](https://resend.com/docs/dashboard/domains/tracking)
- [Account quotas and limits (Resend)](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- [Send emails with custom SMTP (Supabase Docs)](https://supabase.com/docs/guides/auth/auth-smtp)
- [Email templates (Supabase Docs)](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Twilio](https://www.twilio.com/docs/sendgrid/ui/account-and-settings/how-to-set-up-domain-authentication)
- [SendGrid 체험 안내](https://www.twilio.com/docs/sendgrid/ui/account-and-settings/upgrading-your-plan)
- [Email sender guidelines (Gmail Help)](https://support.google.com/mail/answer/81126)
- [mail-tester FAQ](https://mail-tester.com/faq)

*요금제와 화면 이름은 서비스가 바뀌면 달라질 수 있어요. 이 글은 2026년 12월 19일 기준 자료로 작성했어요.*

<!-- SEO
- 대표 키워드: 인증 메일 스팸함, SPF DKIM DMARC, Resend 도메인 인증
- 검색 의도: AI로 만든 사이트에 회원가입을 붙였는데 인증 메일이 스팸함으로 가거나 안 와서, 도메인 설정을 어디서부터 해야 할지 모르는 입문자
- 메타 디스크립션: 회원가입 인증 메일이 스팸함으로 가요. 발송 도메인에 SPF·DKIM·DMARC를 붙이고, Resend와 Supabase를 연결해 받은편지함으로 들어오게 하는 순서를 입문자 눈높이로 적었어요. 테스트로 PASS를 확인하는 방법도요.
- 내부 링크: /posts/supabase-auth-private-webapp-vercel/, /posts/env-file-pushed-to-github-recovery/, /posts/contact-form-spam-blocking/
-->
