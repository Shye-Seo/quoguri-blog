---
title: '가비아 도메인을 무료 사이트에 연결, Cloudflare DNS 3줄이면 끝'
description: '도메인 연결이 처음이면 가비아 DNS 화면에서 뭘 바꿔야 할지 막막해요. 무료 사이트 도메인을 쓰려고 Cloudflare 무료 요금제에 도메인을 추가하고, 가비아에서 네임서버 변경을 한 뒤 Vercel과 GitHub Pages에 맞는 A·CNAME 레코드와 HTTPS 확인까지 순서대로 정리했어요.'
pubDate: '2027-01-01T09:00:00+09:00'
category: tech
tags: ['도메인 연결', '가비아 네임서버 변경', 'Cloudflare DNS', '무료 사이트 도메인', 'GitHub Pages 커스텀 도메인', 'Vercel 도메인']
featured: false
---

AI한테 부탁해서 사이트를 하나 만들었어요. Vercel에 올렸으면 `내프로젝트.vercel.app`, 깃허브에 올렸으면 `내아이디.github.io` 주소로 잘 열려요. 이제 가비아에서 도메인을 샀어요. `내이름.com`으로 들어오게 하고 싶은데, 가비아 관리 화면에는 DNS 레코드, 네임서버, A, CNAME 같은 말이 잔뜩 있어요.

처음 하는 거라면 여기서 멈추기 쉬워요. 바꿀 곳은 두 군데예요. 가비아에서는 네임서버 두 줄, Cloudflare에서는 DNS 레코드 세 줄이에요. 나머지 연결과 인증서는 호스팅이 알아서 해 줘요.

이 글은 가비아에서 산 도메인을 Vercel이나 GitHub Pages 무료 주소에 처음 붙이는 사람 기준으로 적었어요. 이미 다른 곳에 붙여서 쓰던 도메인을 옮기는 경우도 중간중간 따로 짚었어요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 도메인 등록기관 | 내 도메인을 등록하고 연장해 주는 곳이에요. 가비아가 여기예요. |
| DNS | 인터넷 전화번호부예요. `내이름.com`으로 오면 어디로 보낼지 적어 두는 표예요. |
| 네임서버 | 그 전화번호부를 들고 답해 주는 서버예요. |
| 네임서버 변경 | 전화번호부를 가비아 대신 Cloudflare가 들게 하는 일이에요. |
| 레코드 | 전화번호부의 한 줄이에요. 종류에 A, CNAME, MX, TXT 같은 이름이 붙어요. |
| A 레코드 | 이름을 IP 주소(숫자)로 연결하는 줄이에요. |
| CNAME 레코드 | 한 이름을 다른 이름으로 연결하는 줄이에요. |
| 루트 도메인, `@` | `www`가 없는 `내이름.com`이에요. Cloudflare 표에는 `@`로 적어요. |
| 프록시, 구름 색 | 주황 구름은 Cloudflare를 거쳐 가고, 회색 구름(DNS only)은 주소만 알려 주고 손을 떼요. |
| 전파 | 바꾼 네임서버와 레코드가 인터넷 곳곳에 퍼지는 데 걸리는 시간이에요. |

## 먼저 알아 둘 것: 도메인은 가비아에 그대로 있어요

네임서버를 바꿔도 도메인의 주인은 그대로예요. 등록, 연장, 소유자 명의는 계속 가비아에 있어요. Cloudflare로 넘기는 건 "이 도메인의 DNS를 어디서 답하나"뿐이에요.

Cloudflare를 쓰는 이유는 무료 요금제로 DNS를 맡기면서 레코드 표, 네임서버 상태, 나중에 HTTPS 설정을 한 화면에서 보기 편해서예요. 꼭 Cloudflare여야 하는 건 아니에요. 가비아의 DNS 관리 화면에 같은 A와 CNAME을 넣어도 사이트는 열려요. 이 글은 Cloudflare로 옮기는 방법만 다뤄요.

## 전체 순서는 다섯 단계예요

| 순서 | 하는 일 | 어디서 |
| --- | --- | --- |
| 1 | 도메인 사기 | 가비아 |
| 2 | 도메인 추가하고 무료 요금제 고르기 | Cloudflare |
| 3 | A·CNAME 레코드 넣기 | Cloudflare |
| 4 | 네임서버 두 개로 바꾸기 | 가비아 |
| 5 | Active와 HTTPS 확인하기 | Cloudflare, 호스팅 |

네임서버를 바꾸기 전에 Cloudflare에 레코드를 먼저 넣어요. 순서를 바꾸면 네임서버가 넘어가는 동안 사이트가 안 열려요. 도메인으로 받던 메일이 있다면 메일 레코드도 같이 옮겨야 메일이 끊기지 않아요.

## 1. 가비아에서 도메인 사기

이미 도메인을 샀다면 2번으로 넘어가요.

1. 가비아에 로그인하고 상단 [도메인] → [도메인 검색]으로 가요.
2. 원하는 이름을 넣고 검색해요. 뒤에 붙는 확장자(.com, .net, .kr 등)에 따라 가격이 달라요. 등록할 수 있는 것 중에서 고르고 [선택] → [신청하기]를 눌러요.
3. 등록 기간(1년)과 소유자 정보를 넣어요. 이름, 이메일, 휴대폰 번호는 평소에 쓰는 걸로 정확히 넣어요. 나중에 네임서버를 바꿀 때 소유자 인증에 쓰는 값이에요.
4. [인증메일발송]을 누르고 메일에 온 인증번호를 입력해요. 관리자 정보는 [소유자 정보와 같음]을 체크하면 돼요.
5. 네임서버는 가비아 기본값 그대로 둬요. 호스팅이나 메일 같은 부가서비스는 필요 없으면 빼요.
6. 약관에 동의하고 결제해요. 가비아 안내로 도메인이 실제로 등록되기까지 10~15분쯤 걸려요.

생각보다 연장 가격이 다를 수 있어요. 등록 기간을 1년으로 잡았다면 결제하기 전에 다음 해 연장 가격도 한 번 보세요.

## 2. Cloudflare에 도메인 추가하기

1. `dash.cloudflare.com`에 로그인해요. 계정이 없으면 무료로 가입해요.
2. Domains 메뉴에서 [Onboard a domain]을 눌러요. 옛 화면은 [Add site]예요.
3. `www`를 뺀 루트 도메인만 넣어요. `내이름.com`이면 `내이름.com` 그대로요. `www.내이름.com`을 넣으면 안 돼요.
4. DNS 레코드를 어떻게 넣을지 고르는 칸이 나와요. 새로 산 도메인이라 가져올 레코드가 없으면 [Manually enter DNS records]를, 원래 쓰던 레코드가 있으면 [Quick scan for DNS records]를 골라요. 빠른 스캔은 모든 레코드를 찾는 게 아니라서 나중에 표를 꼭 봐야 해요.
5. 요금제는 [Free]를 골라요. 무료 요금제는 이렇게 네임서버를 넘기는 방식(Full setup)만 쓸 수 있어요.
6. 레코드 표가 나오면 넘어가기 전에 `@`(루트)와 `www`에 예전 레코드가 있는지 봐요. 있으면 나중에 지워야 해요. 메일용 MX나 TXT처럼 쓸 레코드는 체크를 풀지 말고 그대로 둬요.
7. Continue를 누르면 Cloudflare가 정해 준 네임서버 두 개가 나와요. 예를 들면 `rose.ns.cloudflare.com`, `gabe.ns.cloudflare.com`처럼 생겼어요. 이름은 도메인마다 다르고 바꿀 수 없어요. 두 개를 복사해 둬요. 나중에 도메인 Overview 화면에서 다시 볼 수 있어요.

지금 상태는 `Pending nameserver update`, 네임서버 변경 대기예요. 가비아에서 네임서버를 바꿔야 Active가 돼요.

무료 요금제에서 추가한 도메인은 Active가 안 된 채로 28일이 지나면 Cloudflare가 자동으로 지워요. 한 달 넘게 방치하지는 마세요.

## 3. Cloudflare DNS에서 손볼 세 줄

Cloudflare 대시보드에서 내 도메인 → DNS → Records로 가요. 여기 있는 표가 인터넷에 알려지는 진짜 주소예요. 표에서 손볼 줄은 세 개예요.

| 순서 | 줄 | 하는 일 |
| --- | --- | --- |
| 1 | `@` 줄 | `내이름.com`을 호스팅에 연결해요. |
| 2 | `www` 줄 | `www.내이름.com`을 호스팅에 연결해요. |
| 3 | 예전 줄 | 가비아에서 따라온 주차 페이지나 예전 호스팅 레코드가 있으면 지워요. |

Vercel이면 `@` 줄에 A 레코드 하나, `www` 줄에 CNAME 하나를 넣어요. GitHub Pages면 `@` 줄에 A 레코드를 네 개 넣고, `www` 줄에 CNAME 하나를 넣어요. 예전 레코드가 따라와 있으면 같은 이름의 옛 줄을 지워요. 아래에서 호스팅별로 정리했어요.

### Vercel에 연결할 때

1. Vercel 대시보드에서 프로젝트 → Settings → Domains → [Add Existing]을 눌러요.
2. `내이름.com`을 넣어요. `www.내이름.com`도 같이 추가하라고 나오면 추가해요. 둘 중 하나를 대표 주소로 정하고 나머지는 그쪽으로 넘기게 할 수 있어요.
3. 도메인 옆에 뜬 값을 봐요. Vercel은 프로젝트마다 A 레코드 IP가 다를 수 있어요. 예전 글에 많이 보이는 `76.76.21.21`인 프로젝트도 있고, 새 프로젝트는 `216.198.79.1`처럼 다른 주소가 나오기도 해요. `www`에 넣을 CNAME도 프로젝트마다 달라요. 예를 들면 `d1d4fc829fe7bc7c.vercel-dns-017.com`처럼 생겼어요. 화면에 뜬 값을 그대로 복사해요.
4. Cloudflare DNS에서 [Add record]를 눌러 두 줄을 넣어요.

| 종류 | 이름 | 값 | 프록시 상태 |
| --- | --- | --- | --- |
| A | `@` | Vercel Settings > Domains에 뜬 IP (예: `76.76.21.21`) | DNS only |
| CNAME | `www` | Vercel이 보여 준 CNAME 대상 (예: `d1d4fc829fe7bc7c.vercel-dns-017.com`) | DNS only |

값을 넣는 칸은 종류에 따라 이름이 달라요. A는 IPv4 주소 칸, CNAME은 대상(Target) 칸이에요. TTL은 Auto 그대로 둬요. 다른 프로젝트나 예전 글에서 본 IP를 그대로 쓰면 Vercel이 `Invalid Configuration`으로 표시해요.

### GitHub Pages에 연결할 때

1. 저장소 → Settings → Pages → Custom domain에 `내이름.com`을 넣고 Save를 눌러요. 브랜치에서 배포 중이면 `CNAME` 파일이 커밋으로 생겨요. GitHub Actions로 배포 중이라면 파일 없이 설정만 저장돼요. 이 순서를 지켜요. DNS를 먼저 만들면 다른 사람이 그 주소에 사이트를 올릴 수 있다고 GitHub가 안내해요.
2. Cloudflare DNS에서 레코드를 넣어요. `@`에는 A 레코드 네 개를 하나씩, `www`에는 CNAME 하나를 넣어요.

| 종류 | 이름 | 값 | 프록시 상태 |
| --- | --- | --- | --- |
| A | `@` | `185.199.108.153` | DNS only |
| A | `@` | `185.199.109.153` | DNS only |
| A | `@` | `185.199.110.153` | DNS only |
| A | `@` | `185.199.111.153` | DNS only |
| CNAME | `www` | `내아이디.github.io` | DNS only |

- `www` CNAME 값에는 저장소 이름을 붙이지 않아요. `내아이디.github.io/저장소이름`도 아니고, Pages 설정에 보이는 `*.pages.github.io` 주소도 아니에요.
- IPv6(AAAA)는 선택이에요. 넣고 싶으면 `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`을 AAAA로 네 줄 넣어요. 안 넣어도 A 레코드만으로 열려요.

### 레코드를 넣을 때 자주 틀리는 것

- 이름 칸에 `내이름.com`을 통째로 쓰면 안 돼요. Cloudflare는 이름 칸 뒤에 내 도메인을 붙여요. `www` 대신 `www.내이름.com`을 넣으면 `www.내이름.com.내이름.com`이 돼요. 루트는 `@`예요.
- 프록시 상태는 회색 구름 [DNS only]로 둬요. 주황 구름 [Proxied]면 Cloudflare가 자기 IP를 대신 알려 줘요. Vercel과 GitHub Pages는 그걸로 레코드를 확인하고 인증서를 발급하는데, Cloudflare IP가 보이면 확인을 못 해요.
- 같은 이름에 예전 A나 CNAME이 남아 있으면 지워요. 예를 들어 `@`에 새 Vercel IP를 넣었는데 예전 주차 페이지 IP가 그대로 있으면 방문자가 둘 중 하나로 번갈아 가요. GitHub Pages의 A 네 개는 일부러 같은 이름에 여러 개 넣는 거예요.
- CNAME은 `www`나 `blog` 같은 서브도메인에 넣어요. 루트에는 호스팅이 알려 준 대로 A 레코드를 넣어요.
- 도메인으로 받는 메일이 있으면 MX와 TXT도 Cloudflare에 똑같이 옮겨요. 나중에 인증 메일을 보낼 계획이면 [회원가입 인증 메일 DNS 글](/posts/signup-email-goes-to-spam-dns-auth/)에 이어서 적어 뒀어요.

## 4. 가비아에서 네임서버 두 줄 바꾸기

이제 Cloudflare에 레코드가 준비됐어요. 가비아로 넘어가서 전화번호부 담당을 바꿔요.

1. 가비아에 로그인해요. 오른쪽 위 [My가비아] → [서비스 관리] → [도메인 통합 관리툴]로 가요. 화면에 따라 [도메인] → [도메인 관리]로 보여요.
2. [도메인 정보 변경]에서 내 도메인 왼쪽을 체크하고 위쪽 [네임서버]를 눌러요. 탭 이름이 `네임서버/DNS호스트/DNSSEC`로 보일 수 있어요.
3. 지금 적힌 가비아 네임서버(1차~3차)를 모두 지워요. Cloudflare가 준 두 개를 차례대로 붙여넣어요.
4. [소유자 인증]을 눌러요. 휴대폰이나 이메일 중 받기 편한 걸 고르고 [인증번호 발송]을 눌러요. 온 번호를 입력하고 [확인]을 눌러요.
5. [적용]을 눌러요. "네임서버 변경 신청을 진행하시겠습니까?" 창이 뜨면 확인을 눌러요.
6. 화면에 바뀐 네임서버 두 개가 보이면 끝이에요.

막히면 이 세 가지를 봐요.

- [안전잠금 해지]나 [부가서비스 해지] 버튼이 먼저 뜨면 해지를 눌러요. 티스토리 도메인 연결 같은 부가서비스가 걸려 있으면 네임서버를 바꿀 수 없어요.
- 네임서버 칸에는 IP 숫자를 빼고 호스트명만 넣어요. `rose.ns.cloudflare.com`처럼요. 앞뒤에 공백이 들어가면 실패하고, 복사해서 붙여넣는 게 안전해요.
- DNSSEC를 켜 뒀다면 먼저 꺼요. 켠 채로 네임서버를 바꾸면 도메인이 안 열릴 수 있어요. Cloudflare에서 Active가 된 다음에 다시 켤 수 있어요.

가비아 안내에도 나오는 내용이에요. 네임서버를 바꾸면 가비아에서 제공하던 홈페이지와 메일 연결, 부가서비스는 더 이상 쓸 수 없어요. 그래서 Cloudflare에 레코드를 먼저 넣어 두고 바꿔요.

## 5. Active, HTTPS 확인하기

바꿨다고 바로 끝은 아니에요. Cloudflare가 가비아 쪽 변경을 확인해야 Active가 돼요.

### Cloudflare 상태와 전파 확인

- Cloudflare 대시보드의 도메인 목록에서 상태가 `Pending nameserver update`에서 `Active`로 바뀌면 끝이에요. 이메일도 한 통 와요.
- Cloudflare는 첫 확인을 60초 뒤에 하고, 그다음 점점 간격을 늘려 다시 확인해요. 도메인 Overview 화면에서 확인을 다시 돌릴 수 있어요.
- 가비아는 적용까지 최대 48시간, Cloudflare는 네임서버 변경 뒤 최대 24시간이라고 안내해요. 보통은 몇 분에서 몇 시간 안에 끝나요.
- 하루가 지났는데 그대로면 4번의 네임서버 오타와 소유자 인증 완료 여부를 먼저 봐요. `cloudflare.com`을 `cloudfrare.com`처럼 적은 경우가 많아요.
- 터미널에서 직접 볼 수도 있어요. 맥은 Terminal, 윈도우는 PowerShell에서 실행해요.

```text
dig NS 내이름.com +short
```

나오는 두 개가 Cloudflare가 준 값과 같아야 해요. 끝에 점이 붙어 있어도 정상이에요.

```text
nslookup -type=ns 내이름.com
```

레코드도 확인해요.

```text
dig A 내이름.com +short
dig CNAME www.내이름.com +short
```

`dig A` 결과는 Vercel이면 IP 하나, GitHub Pages면 GitHub IP 네 개가 나와야 해요. `dig CNAME` 결과는 `www` CNAME의 대상이 나와야 해요.

### 호스팅 화면에서 연결 확인

- Vercel은 Settings → Domains의 상태가 `Valid Configuration`이면 연결된 거예요. 인증서도 Vercel이 자동으로 붙여요. `Invalid Configuration`이면 값이 다르거나 프록시가 켜져 있거나 예전 레코드가 남은 경우예요.
- GitHub Pages는 Settings → Pages의 Custom domain 아래에 DNS check 결과가 나와요. 성공하면 [Enforce HTTPS]를 체크해요. DNS가 맞아도 인증서가 준비되기까지 최대 24시간이 걸릴 수 있어서, 그동안은 체크박스가 비활성화돼 있을 수 있어요. 준비되면 체크해요.
- GitHub Pages에서 `InvalidDNSError`가 `www.내이름.com` 쪽으로 나오면 `www` CNAME이 아직 안 붙은 거예요. `@`와 `www` 레코드를 둘 다 넣어요.

### HTTPS는 누가 붙여 주나요

권장 설정인 회색 구름(DNS only)에서는 Cloudflare가 아니라 호스팅이 인증서를 붙여요.

| 프록시 상태 | 누가 방문자를 맞나 | HTTPS 인증서 |
| --- | --- | --- |
| 회색 구름(DNS only) | Vercel 또는 GitHub Pages | 호스팅이 자동으로 발급해요. Cloudflare 인증서는 안 써요. |
| 주황 구름(Proxied) | Cloudflare | Cloudflare Universal SSL이에요. 도메인 Active 뒤 15분에서 24시간 안에 붙어요. |

- 회색 구름이면 Cloudflare Edge Certificates에 인증서가 보이더라도 방문자에게는 안 나와요. 자물쇠는 Vercel이나 GitHub Pages가 발급한 인증서로 씌워지니 그쪽 상태를 보면 돼요.
- 주황 구름으로 바꾸려면 Cloudflare HTTPS 설정도 같이 해야 해요. SSL/TLS → Overview → Configure → Encryption mode에서 `Full (strict)`를 고르고 Save를 눌러요. `Automatic SSL/TLS`가 켜져 있으면 먼저 `Custom SSL/TLS`로 바꿔야 직접 고를 수 있어요. 그다음 Edge Certificates에서 [Always Use HTTPS]를 켜요. 같은 화면의 [Automatic HTTPS Rewrites]도 켜 두면 좋아요.
- `Flexible`은 쓰지 마세요. Cloudflare는 방문자와 HTTPS로, 호스팅과는 HTTP로 통신하는데, Vercel과 GitHub Pages는 HTTP로 들어오면 HTTPS로 넘기려고 해요. 그래서 서로 넘기기만 하다가 `ERR_TOO_MANY_REDIRECTS`가 떠요.
- Vercel은 Cloudflare 프록시 없이(회색 구름) 바로 연결하는 걸 권해요. 굳이 프록시를 쓸 거면 `Full (strict)`로 해요.
- GitHub Pages는 인증서를 받을 때 Cloudflare 프록시가 켜져 있으면 GitHub가 확인을 못 해요. 처음 연결할 때는 꼭 회색 구름으로 두고, 인증서가 다 붙은 뒤에 바꾸더라도 `Full (strict)`로 해요.

## 다 했는데 안 되면

| 증상 | 원인 | 해결 |
| --- | --- | --- |
| Cloudflare가 계속 `Pending nameserver update`예요 | 가비아 저장이 덜 됐거나 네임서버 이름이 달라요 | 가비아에 Cloudflare 이름 두 개만 남았는지, 오타와 공백, IP가 섞이지 않았는지 봐요. DNSSEC도 꺼요. Overview에서 확인을 다시 돌려요. |
| 사이트가 `DNS_PROBE_FINISHED_NXDOMAIN`으로 안 열려요 | A 레코드가 없거나 이름 칸을 잘못 썼어요 | `@`와 `www` 레코드를 확인해요. 네임서버가 아직 전파 중이면 조금 기다려요. |
| Vercel이 `Invalid Configuration`이에요 | 주황 구름, 예전 레코드, 다른 프로젝트의 IP | 프록시를 DNS only로 바꾸고, 같은 이름의 예전 A와 CNAME을 지우고, Vercel 화면에 뜬 값과 대조해요. |
| Vercel이 도메인 확인용 TXT를 요구해요 | 다른 Vercel 계정에서 이 도메인을 쓰고 있어요 | 화면에 뜬 `_vercel` TXT 값을 Cloudflare DNS에 넣어요. |
| GitHub Pages에 `www` 쪽 `InvalidDNSError`가 떠요 | `www` CNAME이 없어요 | `www` CNAME을 `내아이디.github.io`로 넣어요. `내이름.com`만 설정해도 GitHub가 `www`도 같이 확인해요. |
| `ERR_TOO_MANY_REDIRECTS`가 떠요 | Cloudflare SSL/TLS가 Flexible예요 | `Full (strict)`로 바꾸거나 프록시를 회색 구름으로 돌려요. |
| `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`가 떠요 | 주황 구름인데 Cloudflare 인증서가 아직 준비 전이에요 | Edge Certificates에서 Universal 인증서가 Active인지 봐요. 아직이면 15분에서 24시간 기다리거나 회색 구름으로 돌려요. |
| `www.내이름.com`만 안 열려요 | `www` 레코드가 없어요 | `www` CNAME을 넣어요. |
| 도메인으로 오던 메일이 안 와요 | MX와 TXT를 Cloudflare로 안 옮겼어요 | 가비아에 있던 메일 레코드를 Cloudflare에 똑같이 넣어요. |
| 바꿨는데 예전 화면이 보여요 | 캐시가 남았어요 | 몇 시간 뒤에 다시 열어 보고, 다른 네트워크나 시크릿 창에서도 열어 봐요. |

HTTPS 경고(`주의 요함`)가 남아 있다면 도메인 연결이 아니라 페이지 안 주소가 `http://`인 경우가 많아요. [크롬 주의 요함 해결 글](/posts/http-not-secure-warning-fix/)에서 원인별로 이어서 볼 수 있어요.

## Q. 도메인을 Cloudflare로 옮긴 건가요?

아니요. 도메인 등록과 연장은 가비아에 그대로 있어요. 바꾼 건 이 도메인의 DNS를 어디서 답하나뿐이에요. 나중에 Cloudflare를 그만 쓰고 싶으면 가비아에서 네임서버를 가비아 것으로 되돌리면 돼요. 단, Cloudflare에 넣어 둔 레코드는 가비아에 따로 다시 넣어야 해요.

## Q. 가비아 DNS 화면에 있던 레코드는 어떻게 되나요?

네임서버가 Cloudflare로 바뀐 순간부터 가비아 DNS 화면에 적은 레코드는 안 쓰여요. 관리도 Cloudflare에서 해요. 그래서 바꾸기 전에 Cloudflare에 레코드를 다 옮겨 둬야 해요.

## Q. Cloudflare를 안 쓰고 가비아에서 그냥 해도 되나요?

돼요. 가비아 DNS 관리 화면에 같은 A와 CNAME을 넣어도 사이트는 열려요. 이 글은 무료로 DNS를 관리하고 네임서버와 인증서 상태를 한 화면에서 보려고 Cloudflare로 옮기는 방법을 적었어요.

## Q. 돈이 드나요?

Cloudflare DNS와 Universal SSL은 무료 요금제에 들어 있어요. Vercel과 GitHub Pages의 도메인 연결과 HTTPS 인증서도 무료 범위예요. 돈은 가비아 도메인 값만 냈어요.

## Q. 얼마나 걸리나요?

네임서버는 보통 몇 분에서 몇 시간, 길면 하루까지 걸려요. 가비아는 최대 48시간, Cloudflare는 최대 24시간이라고 안내해요. HTTPS 인증서는 호스팅에 따라 다르고, GitHub Pages의 Enforce HTTPS는 인증서가 준비되기까지 최대 24시간이 걸릴 수 있어요.

## Q. `www` 없이 `내이름.com`만 써도 되나요?

써도 돼요. 다만 누군가는 `www.내이름.com`을 직접 칩니다. `www` 레코드를 같이 넣어 두면 GitHub Pages와 Vercel이 한쪽으로 넘겨 줘요. 둘 다 넣어 두는 편이 편해요.

## Q. `blog.내이름.com` 같은 서브도메인만 붙이고 싶어요

Vercel이면 Settings → Domains에 `blog.내이름.com`을 추가하고, Cloudflare에 CNAME `blog` → Vercel이 보여 준 CNAME 값을 넣어요. GitHub Pages는 Custom domain에 `blog.내이름.com`을 넣고 CNAME `blog` → `내아이디.github.io`를 넣으면 돼요.

## 마지막 체크리스트

| 확인 | 통과 기준 |
| --- | --- |
| Cloudflare 상태 | 도메인 목록에 `Active` |
| 네임서버 | `dig NS` 결과가 Cloudflare가 준 두 개 |
| 루트(`@`) | Vercel IP 한 개 또는 GitHub Pages IP 네 개 |
| `www` | CNAME이 호스팅 주소 |
| 프록시 상태 | 회색 구름(DNS only). 주황 구름이면 `Full (strict)`와 Always Use HTTPS |
| 호스팅 화면 | Vercel `Valid Configuration`, GitHub Pages DNS check 성공 |
| HTTPS | `https://내이름.com`과 `https://www.내이름.com` 둘 다 열리고 경고가 없어요 |
| 예전 레코드 | 같은 이름의 예전 A와 CNAME이 남아 있지 않아요 |

## 마무리

순서는 이래요. 가비아에서 도메인을 사고, Cloudflare 무료 요금제에 도메인을 추가해요. Cloudflare DNS에서 루트(`@`)와 `www` 레코드를 넣고 예전 줄을 지워요. 가비아에서 네임서버를 Cloudflare가 준 두 개로 바꿔요. 상태가 Active가 되고 호스팅 화면에서 연결이 확인되면 HTTPS를 확인해요.

처음 해 보면 네임서버, A, CNAME 같은 말이 낯설어요. 하는 일은 하나예요. `내이름.com`으로 오면 Vercel이나 GitHub Pages로 가라고 적어 두는 거예요. 그 표가 DNS고, 표를 어디에 두는지만 가비아에서 Cloudflare로 바꾸는 거예요.

도메인을 붙인 다음 검색에 나오게 하려면 [무료 홈페이지 검색 등록 글](/posts/free-homepage-search-not-showing/)을 보세요. 도메인을 붙이고 블로그에 광고를 다는 건 [깃허브 블로그 애드센스 글](/posts/github-blog-adsense-coupang/)에서 다뤘어요.

*2027년 1월 1일 기준으로 가비아 고객센터 매뉴얼, Cloudflare 문서, Vercel 문서, GitHub Pages 문서를 확인했어요.*

- [가비아: 네임서버 변경하기](https://customer.gabia.com/faq/detail/286/991)
- [가비아: 도메인 등록하기](https://customer.gabia.com/manual/domain/273/20400)
- [Cloudflare: 도메인 추가하기](https://developers.cloudflare.com/fundamentals/manage-domains/add-site/)
- [Cloudflare: Full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
- [Cloudflare: DNS quick scan](https://developers.cloudflare.com/dns/zone-setups/reference/dns-quick-scan/)
- [Cloudflare: Pending nameservers](https://developers.cloudflare.com/dns/zone-setups/troubleshooting/)
- [Cloudflare: Universal SSL](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/)
- [Cloudflare: Encryption modes](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/)
- [Cloudflare: HTTPS 적용](https://developers.cloudflare.com/ssl/edge-certificates/encrypt-visitor-traffic/)
- [Cloudflare: Redirect loop](https://developers.cloudflare.com/ssl/troubleshooting/too-many-redirects/)
- [Vercel: Add a custom domain](https://vercel.com/docs/domains/working-with-domains/add-a-domain)
- [Vercel: Reverse proxy](https://vercel.com/docs/security/reverse-proxy)
- [GitHub: 도메인 설정](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)
- [GitHub: Pages 시작하기](https://docs.github.com/en/pages/getting-started-with-github-pages)

*요금제와 화면 이름은 서비스가 바뀌면 달라질 수 있어요. 이 글은 2027년 1월 1일 기준 자료로 작성했어요.*

<!-- SEO
- 대표 키워드: 도메인 연결, 무료 사이트 도메인, 네임서버 변경
- 검색 의도: AI로 만든 무료 사이트(Vercel, GitHub Pages)에 가비아에서 산 도메인을 처음 붙이려는데, Cloudflare에 도메인을 추가하고 네임서버와 DNS 레코드를 어디서 어떻게 바꾸는지 모르는 입문자
- 메타 디스크립션: 도메인 연결이 처음이면 가비아 DNS 화면에서 뭘 바꿔야 할지 막막해요. 무료 사이트 도메인을 쓰려고 Cloudflare 무료 요금제에 도메인을 추가하고, 가비아에서 네임서버 변경을 한 뒤 Vercel과 GitHub Pages에 맞는 A·CNAME 레코드와 HTTPS 확인까지 순서대로 정리했어요.
- 내부 링크: /posts/signup-email-goes-to-spam-dns-auth/, /posts/http-not-secure-warning-fix/, /posts/free-homepage-search-not-showing/, /posts/github-blog-adsense-coupang/
-->
