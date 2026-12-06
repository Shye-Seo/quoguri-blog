---
title: 'Playwright로 돌리면 403, 어디서 막혔는지부터 확인하기'
description: '같은 주소를 크롬으로 열면 되는데 스크립트만 403이면 브라우저 지문보다 IP와 TLS, 행동 점수가 먼저예요. Playwright에서 viewport·locale·timezone·storageState를 맞추는 코드와, 스텔스 플러그인이 손대지 못하는 부분, 로그인 페이지에서 걸린 지점을 적었어요.'
pubDate: 2026-12-06
category: tech
tags: ['Playwright 봇 차단', 'playwright stealth', '웹 자동화 403', 'Playwright storageState', '웹 스크래핑']
featured: false
draft: false
---

새벽에 돌려 둔 모니터링 스크립트가 403을 돌려줬어요. 같은 주소를 크롬으로 열면 잘 열려요. 처음엔 헤드리스라서 그런 줄 알고 user-agent를 바꿔 봤는데 아무 일도 안 일어났고, 그다음에 프록시를 붙였더니 절반은 통과했어요.

그때 알았어요. 제가 계속 고치고 있던 건 브라우저 지문이었고, 실제로 막힌 곳은 다른 데였어요. 차단은 한 가지 문제가 아니라서, 어디서 걸렸는지 모르면 엉뚱한 데를 만지게 돼요.

## 403이라고 다 같은 403일까?

응답을 저장해 두면 실패의 모양이 나뉘어요.

| 증상 | 실제로 일어난 일 | 먼저 볼 것 |
| --- | --- | --- |
| 403, 본문에 챌린지 스크립트 | 봇 관리가 막은 것 | IP, TLS, 행동 점수 |
| 200인데 본문이 비었음 | 챌린지 JS가 끝나기 전에 읽음 | 대기 조건, 리소스 차단 |
| 간헐적 실패, 요청량에 비례 | 레이트 리밋 | 동시성, 간격 |
| 로그인은 되는데 다음 요청에 로그아웃 | 세션 쿠키를 못 이어 감 | storageState, context 재사용 |
| 첫 요청부터 바로 403 | IP 평판 | 프록시, 클라우드 대역 |

```js
const res = await page.goto(url, { waitUntil: 'domcontentloaded' })
const status = res.status()

if (status >= 400) {
  console.log(status, (await res.text()).slice(0, 300))
}
```

200에 빈 본문이 나오는 건 차단이 아니라 타이밍 문제인 경우가 많아요. `domcontentloaded`로 끝내고 바로 본문을 읽으면 화면을 나중에 그리는 사이트에서는 빈 문자열이 나와요. 이걸 차단으로 착각하고 설정을 이리저리 바꾸면 원인을 더 못 찾아요. 실제 콘텐츠 요소를 기다리는 `waitForSelector`를 걸어 두면 구분이 돼요.

## 차단은 다섯 층에서 일어나요

| 층 | 무엇을 보나 | Playwright에서 할 수 있는 일 |
| --- | --- | --- |
| IP와 ASN | 데이터센터 대역인지, 평판이 어떤지 | 프록시, 요청량 줄이기 |
| TLS와 HTTP/2 | 핸드셰이크 지문(JA3/JA4), 헤더 순서 | 실제 Chromium으로 구동하기 |
| JS 지문 | navigator, WebGL, plugins, window.chrome | 헤드리스 모드, 실행 인자 |
| 행동 | 동시성, 간격, 이동 경로 | 동시 1~2, 지터 있는 대기 |
| 세션 | 쿠키 재사용, 로그인 빈도 | storageState, persistent context |

시간은 대개 3층에서 쓰는데, 실제로 막히는 곳은 1층과 2층인 경우가 많아요. 특히 클라우드 러너에서 돌리면 첫 요청부터 데이터센터 대역이에요. 지문을 아무리 고쳐도 그 사실은 안 바뀌어요. 집에서 잘 되던 스크립트가 GitHub Actions에서만 막히는 이유가 이거예요.

## 먼저 맞추는 기본값

```js
import { chromium } from 'playwright'

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--disable-blink-features=AutomationControlled'],
})

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  screen: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  colorScheme: 'light',
  extraHTTPHeaders: { 'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8' },
})
```

`channel: 'chromium'`을 붙이는 이유부터 볼게요. Playwright의 기본 헤드리스는 chromium headless shell이라는 별도 빌드예요. 화면을 그리지 않는 데 맞춰 만든 물건이라 일반 크롬과 다른 흔적이 남아요. 이 값을 'chromium'으로 두면 새 헤드리스 모드, 그러니까 실제 크롬 바이너리로 돌아요. 크롬이 이미 깔려 있으면 `channel: 'chrome'`이 더 자연스럽고요. 다만 그쪽은 버전이 내 코드와 상관없이 올라가서, 버전을 고정해야 하면 chromium 쪽이 나아요.

UA를 직접 바꾸는 건 마지막 수단이에요. UA 문자열만 바꾸고 `sec-ch-ua` 헤더와 자바스크립트가 읽는 버전은 그대로 두면 그 자체가 모순이 돼요. 모바일 UA를 쓰면서 viewport는 1440x900, 터치는 꺼져 있으면 더 확실한 신호가 되고요. 값 하나를 맞추는 것보다 값끼리 어긋나지 않게 하는 쪽이 중요해요.

## 세션은 새로 만들지 말고 이어 써요

```js
// 처음 한 번은 창을 띄워 손으로 로그인하고, 끝나면 상태를 저장
const context = await chromium.launchPersistentContext('./profile', {
  headless: false,
  channel: 'chrome',
  viewport: { width: 1440, height: 900 },
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
})
await context.storageState({ path: 'state.json' })

// 다음 실행부터는 저장한 상태로 시작
const browser = await chromium.launch({ channel: 'chromium' })
const next = await browser.newContext({
  storageState: 'state.json',
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
})
```

`storageState`에는 쿠키와 localStorage가 들어가요. 매 실행마다 새 context를 만들면 쿠키가 빈 새 브라우저로 보이고, 그때마다 로그인을 하면 사이트 입장에서는 같은 계정이 하루에 열 번 새 기기로 들어오는 것과 같아요. 캡차와 2차 인증이 붙는 지점이 여기예요.

병렬로 돌릴 때도 조심해야 해요. 같은 `state.json`을 여러 워커가 동시에 쓰면 세션 쿠키가 서로 덮여서 비정상 세션으로 잡혀요. 워커마다 계정을 나누거나, 그냥 순차로 바꾸는 게 안전해요.

## 로그인 페이지에서 걸리는 지점

비밀번호는 코드에 넣지 말고 환경변수로 빼세요. `.env`는 저장소에 올리지 않고요.

캡차나 2차 인증이 뜨면 자동으로 뚫으려 하지 말고 멈추는 게 맞아요. 뚫어도 다음 주에는 더 강한 걸로 바뀌고, 그때는 계정이 잠겨요.

로그인 성공을 URL로 판정하는 것도 자주 걸려요. 리다이렉트가 한 번 더 일어나면 성공을 실패로 읽어서 재로그인을 반복하고, 그 반복이 다시 차단을 불러요. 실제 로그인 상태를 보여 주는 요소를 확인하는 쪽이 정확해요.

로그인 직후에 요청을 몰아치는 것도 신호가 돼요. 사람은 로그인하고 나서 페이지를 좀 읽어요. 첫 요청까지 몇 초를 두는 것만으로 결과가 달라져요.

## 간격과 동시성이 지문보다 중요해요

스텔스 플러그인을 붙여도 20개를 동시에 때리면 봇이에요. 반대로 아무것도 안 붙여도 하나씩, 3~5초 간격으로, 하루 한 번 돌면 대부분 통과해요. 제가 만난 차단의 절반은 여기서 풀렸어요.

```js
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const jitter = (base) => Math.round(base * (0.7 + Math.random() * 0.8))

async function fetchPage(page, url, tries = 3) {
  for (let i = 0; i < tries; i += 1) {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded' })

    if (res.status() === 429 || res.status() === 403) {
      const retryAfter = Number(res.headers()['retry-after'] ?? 0)
      await sleep(Math.max(retryAfter * 1000, jitter(20_000)))
      continue
    }

    return res
  }

  throw new Error(`차단 또는 한도 초과: ${url}`)
}
```

`Retry-After`를 무시하고 바로 다시 때리는 게 제일 나빠요. 429는 "이만큼 쉬어라"라는 뜻이고, 그 시간을 지키면 다음 회차에 통과하는 경우가 많아요. 403이 반복되면 같은 IP로 더 시도하지 말고 그날은 접는 편이 나아요. 재시도를 세 번으로 끊어 둔 것도 같은 이유예요.

## 스텔스 플러그인은 어디까지 고쳐 주나

Node에서는 `playwright-extra`에 `puppeteer-extra-plugin-stealth`를 얹고, Python에서는 `playwright-stealth` 패키지를 써요. 고쳐 주는 값은 정해져 있어요. `navigator.webdriver`, UA에 붙는 HeadlessChrome, 빈 `navigator.plugins`, `navigator.languages`, WebGL vendor, `window.chrome`, 권한 API 응답 같은 것들이요.

못 고치는 것도 정해져 있어요. IP, TLS 핸드셰이크, HTTP/2 설정, CDP 연결에서 남는 흔적, 행동 점수요. 이 다섯 개는 플러그인이 손대는 값이 아니에요. CDP 흔적 쪽은 따로 패치한 빌드도 나와 있지만 그것도 만능은 아니고요. 플러그인을 붙였는데 어떤 사이트는 되고 어떤 사이트는 안 되는 이유가 여기 있어요. 되는 쪽은 지문만 보는 사이트고, 안 되는 쪽은 IP나 행동까지 같이 보는 사이트예요.

숫자 하나를 보면 감이 와요. 2026년 10월 23일 Playwright 1.64와 Chromium 156으로 돌린 비교 실험에서, 스텔스 없이 봇 탐지 테스트 페이지 31행 중 18행이 통과했어요. 스텔스를 적용하니 31행이 전부 통과했고요. 같은 실험에서 상용 봇 관리가 붙은 사이트들은 결과가 달라졌어요. 테스트 페이지를 통과했다고 그 사이트도 통과한다는 뜻은 아니에요.

`navigator.webdriver`가 false인 것도 이제 약한 신호예요. 탐지하는 쪽에서는 true면 강한 양성으로 보고, false면 "이걸 아는 사람이구나" 정도로만 읽어요. 그래서 이 값 하나를 숨기는 데 시간을 쓰는 건 남는 장사가 아니에요.

## 막혔을 때 보는 순서

먼저 같은 기기에서 실제 크롬으로 그 주소를 열어 보세요. 열리면 자동화 스택 문제고, 안 열리면 사이트나 내 계정 문제예요. 이 한 번으로 원인의 절반이 정해져요.

그다음 응답 코드와 본문을 남겨요. 403인지, 429인지, 200에 빈 본문인지에 따라 다음 수가 달라져요.

동시성을 1로 줄이고 간격을 30초로 늘려 한 번만 돌려 보세요. 통과하면 지문이 아니라 행동이었던 거예요. 헤드리스를 끄고 `channel: 'chrome'`으로 한 번 돌려 보고, 그래도 안 되면 프록시를 바꿔 봐요. 앞에서부터 하나씩 바꾸면 어느 층이었는지가 남아요.

여기까지 해도 안 되면 그 사이트는 자동화를 전제하지 않는 곳이에요. 공식 API나 RSS가 있는지 찾아보고, 없으면 접는 게 맞아요. 우회에 쓰는 시간이 API를 찾는 시간보다 길어지는 지점이 오고, 그때는 이미 손해예요.

## 자동화는 결국 상대 서비스와의 관계예요

내가 운영하는 사이트를 긁는 건 아무 문제가 없어요. 남의 서비스는 달라요. 약관에 자동 수집을 금지한 곳이 많고, 차단은 그 조항을 기술로 집행하는 거예요. 계정이 정지되면 잃는 게 요청 몇 번보다 커요.

Playwright는 코드 몇 줄이면 돌아가서 경계가 흐려지는데, 요청량과 간격을 지키고 robots.txt를 읽고 남의 서버가 붐비는 시간을 피하는 정도는 지키는 게 맞아요. 공식 API가 유료여도 그쪽이 결국 싸요.

모니터링을 cron으로 돌리는 쪽은 [GitHub Actions cron 글](/posts/github-actions-cron-timezone-delay/)에 정리해 뒀어요. 무료 배포 환경에서 어디서 먼저 막히는지는 [Vercel과 Supabase 글](/posts/vercel-supabase-free-fullstack/)에 있어요.

*2026년 12월 6일 기준으로 Playwright 문서와 공개된 비교 실험을 확인했어요.*

- [Playwright 브라우저와 headless shell](https://playwright.dev/docs/browsers)
- [browser.newContext 옵션](https://playwright.dev/docs/api/class-browser#browser-new-context)
- [로그인 상태 저장과 재사용](https://playwright.dev/docs/auth)
- [Chrome headless 문서](https://developer.chrome.com/docs/chromium/headless)
- [MDN navigator.webdriver](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/webdriver)
- [Playwright 스텔스 비교 실험 (2026년 10월 23일)](https://scrape.ly/blog/playwright-stealth)

*이 글은 2026년 12월 6일에 확인한 Playwright 문서와 공개된 비교 실험을 기준으로 썼어요. 탐지 방식은 계속 바뀌어서 지금 통과하는 설정이 반년 뒤에도 통과한다고 보기는 어려워요.*

<!-- SEO
- 대표 키워드: Playwright 봇 차단, playwright stealth, 웹 자동화 403
- 검색 의도: Playwright로 돌리면 차단되는데 원인을 모르겠다는 실무자
- 메타 디스크립션: 같은 주소를 크롬으로 열면 되는데 스크립트만 403이면 브라우저 지문보다 IP와 TLS, 행동 점수가 먼저예요. Playwright에서 viewport·locale·timezone·storageState를 맞추는 코드와, 스텔스 플러그인이 손대지 못하는 부분, 로그인 페이지에서 걸린 지점을 적었어요.
- 내부 링크: /posts/github-actions-cron-timezone-delay/, /posts/vercel-supabase-free-fullstack/
-->
