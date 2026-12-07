---
title: '아이폰 웹앱 화면 잘림, 세이프 에어리어와 100vh 잡는 CSS'
description: '홈 화면에 추가한 웹앱만 위아래가 잘리거나, 사파리 주소창이 접힐 때 화면이 튀는 문제를 CSS로 잡는 순서예요. viewport-fit=cover, env(safe-area-inset-*), 100dvh와 100svh 선택, 키보드가 올라올 때 하단 바 처리까지 실제 코드로 정리했어요.'
pubDate: 2026-12-07
category: tech
tags: ['iOS PWA', 'safe-area-inset', '100dvh', '사파리 웹앱', '모바일 CSS']
featured: false
---

웹앱을 하나 만들고 아이폰 홈 화면에 추가했어요. 사파리 탭에서는 멀쩡하던 화면이 홈 화면 앱에서는 상태바에 제목이 걸리고, 하단 버튼은 홈 인디케이터에 반쯤 가렸어요. 스크롤을 내리면 주소창이 접히면서 100vh로 잡아 둔 높이가 달라져 레이아웃이 툭 튀었고요.

CSS를 잘못 짠 게 아니라 iOS가 화면을 그리는 창이 두 가지라서 생기는 일이에요. 사파리 탭과 홈 화면 앱은 같은 페이지를 서로 다른 크기의 창에 그려요. 한쪽에서 맞춘 값이 다른 쪽에서 어긋나는 거예요. 순서대로 맞추면 둘 다 잡혀요.

## 사파리에서는 되는데 홈 화면에서는 왜 안 될까

사파리 탭에는 주소창과 툴바가 있고, 홈 화면 앱에는 없어요. 화면을 쓸 수 있는 높이도, 상태바를 누가 처리하는지도 달라요.

| 항목 | 사파리 탭 | 홈 화면 앱 |
| --- | --- | --- |
| 주소창·툴바 | 있음, 스크롤하면 접힘 | 없음 |
| 화면 시작점 | 상태바 아래 | 설정에 따라 상태바 아래 또는 맨 위 |
| 세로 상태바 여백 | 0 | black-translucent일 때 상태바 높이 |
| 하단 홈 인디케이터 | 브라우저가 피해서 그림 | 내가 직접 피해야 함 |
| 100vh | 툴바가 접힌 높이 기준 | 화면 전체 높이에 가까움 |

표만 보면 홈 화면 앱이 더 단순해 보이는데, 실제로는 내가 직접 처리할 게 늘어나요. 특히 상태바와 홈 인디케이터는 기기마다 높이가 달라서 숫자로 외우면 안 돼요.

## 먼저 viewport 메타 한 줄

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```

`viewport-fit`의 기본값은 `auto`예요. 이 값이면 iOS가 노치와 둥근 모서리를 피해서 콘텐츠를 안쪽에 넣어 줘요. 대신 화면 끝까지 쓰지 못하고, `env(safe-area-inset-*)` 값도 0으로 들어와요.

`cover`로 바꾸면 화면 전체를 쓰고, 대신 안전 영역을 내가 직접 비워야 해요. 여기서 많이 하는 실수가 `cover`는 안 넣고 `env()` 패딩만 넣는 거예요. 그러면 값이 0이라 아무 일도 안 일어나요. 반대로 `auto`인데 패딩을 크게 주면 여백이 두 번 들어가요.

## 세이프 에어리어는 네 값만 기억하면 돼요

`env()`로 읽는 값은 위, 오른쪽, 아래, 왼쪽 네 개예요. CSS 변수로 한 번만 꺼내 두면 나머지 코드가 짧아져요.

```css
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
}
```

두 번째 인자는 값이 없을 때 쓸 기본값이에요. `env()`를 모르는 브라우저는 그 선언 자체를 무시하니까, 기본 여백은 따로 적어 두는 게 안전해요.

```css
.page {
  padding-left: max(20px, env(safe-area-inset-left));
  padding-right: max(20px, env(safe-area-inset-right));
}
```

`max()`를 쓰면 노치가 없는 세로 화면에서는 20px, 가로로 돌렸을 때는 노치만큼 더 들어가요. `calc(20px + env(...))`로 하면 세로에서도 20px이 더해져서 여백이 커져요. 평소 여백을 유지하고 싶으면 `max()`가 맞아요.

기기별 값을 코드에 박는 건 피하세요. 예전 아이폰은 44px, 최근 기기는 59px처럼 상태바 높이가 다르고, 가로에서는 위아래가 0이 되는 대신 좌우가 생겨요. 아이패드나 다른 기기까지 생각하면 외울 수 있는 숫자가 아니에요.

## 높이는 100vh 대신 뭘 써야 하나

여기가 제일 헷갈리는 부분이에요. iOS 사파리는 툴바가 접히고 펴지면서 화면 높이가 바뀌어요. 그래서 `100vh`가 항상 지금 보이는 높이와 같지 않아요.

| 단위 | 기준이 되는 높이 | 쓸 때 |
| --- | --- | --- |
| `vh` | 툴바가 접힌 가장 큰 높이 | 예전 코드, 지금은 피하는 게 좋아요 |
| `svh` | 툴바가 보이는 가장 작은 높이 | 항상 다 보여야 하는 게임·지도 |
| `lvh` | 툴바가 접힌 가장 큰 높이 | 거의 안 써요 |
| `dvh` | 지금 보이는 높이 | 앱 전체 레이아웃 |

추천은 이렇게 나눠요.

- 페이지 배경이나 앱 전체 틀은 `min-height: 100dvh`
- 스크롤해도 크기가 변하면 안 되는 캔버스·게임은 `height: 100svh`에 `overflow: hidden`
- 화면에 꽉 붙는 패널은 `position: fixed; inset: 0`

`dvh`는 툴바가 움직일 때마다 값이 바뀌어요. 그래서 스크롤 중에 높이가 계속 다시 계산되면서 화면이 미세하게 흔들릴 수 있어요. 읽는 글이라면 상관없지만, 캐릭터가 가운데 있어야 하는 게임에서는 `svh`가 더 편해요.

```css
html,
body {
  margin: 0;
}

body {
  min-height: 100vh;
  min-height: 100dvh;
}
```

`vh`를 먼저 쓰고 `dvh`를 뒤에 쓰면, `dvh`를 모르는 브라우저는 앞줄을 쓰고 아는 브라우저는 뒤줄을 써요. 요즘 iOS는 `dvh`를 다 지원하지만, 예전 기기를 같이 볼 거면 이 순서가 편해요.

예전에 많이 쓰던 `min-height: -webkit-fill-available` 핵은 iOS 15.4부터 `dvh`가 들어와서 새 프로젝트에서는 거의 필요 없어요. 다만 아주 오래된 기기를 지원해야 한다면 남겨 둬도 해가 없어요.

## Q. 100vh를 100dvh로 바꾸면 다 해결되나요?

높이만 바뀌는 문제라면 대부분 해결돼요. 그런데 상태바와 홈 인디케이터는 높이와 상관없이 겹쳐요. `dvh`는 화면 높이를 맞춰 줄 뿐이고, 안전 영역을 비워 주지는 않아요. 키보드도 마찬가지고요. 그래서 높이, 여백, 키보드를 따로 봐야 해요.

## 홈 화면 앱에서 상태바에 콘텐츠가 걸릴 때

홈 화면 앱으로 띄우려면 메타 태그가 몇 개 더 필요해요.

```html
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#faf8f3">
```

`apple-mobile-web-app-status-bar-style`은 세 값 중 하나예요.

- `default`: 상태바가 기본 모양이고, 콘텐츠는 상태바 아래에서 시작해요.
- `black`: 상태바 배경이 검정이고, 콘텐츠는 아래에서 시작해요.
- `black-translucent`: 상태바가 반투명이고, 콘텐츠가 화면 맨 위까지 올라가요.

`black-translucent`를 쓰면 제목이 시계와 겹쳐요. 이때 위쪽에 `padding-top: env(safe-area-inset-top)`을 줘야 해요. `default`나 `black`을 쓰면 콘텐츠가 상태바 아래에서 시작하니까 위쪽 패딩을 또 주면 여백이 남아요. 어느 쪽을 골랐는지에 따라 처리가 달라지는 거예요.

`theme-color`는 상태바 배경색을 맞출 때 써요. 페이지 배경과 같은 색을 넣으면 앱처럼 이어져 보여요.

## 하단 고정 바가 홈 인디케이터에 가리는 문제

하단 탭바를 `bottom: 0`에 붙이면 홈 인디케이터가 바 위에 올라와요. 버튼을 누르려다가 홈으로 나가지는 일이 생겨요.

```css
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding-bottom: calc(10px + env(safe-area-inset-bottom));
  background: #fff;
}

.content {
  padding-bottom: calc(72px + env(safe-area-inset-bottom));
}
```

두 군데를 같이 봐야 해요. 바 자체에 아래 패딩을 줘서 배경이 인디케이터 영역까지 이어지게 하고, 본문에도 같은 높이만큼 패딩을 줘서 마지막 내용이 바 뒤로 숨지 않게 해요. 바에만 주면 마지막 카드가 가려지고, 본문에만 주면 바 배경이 끊겨 보여요.

`bottom: env(safe-area-inset-bottom)`으로 바를 띄우는 방법도 있어요. 다만 그 아래로 페이지 배경이 비쳐서, 스크롤 중인 내용이 홈 인디케이터 옆으로 지나가요. 바 배경을 이어 주고 싶다면 패딩 쪽이 깔끔해요.

## 가로로 돌리면 옆이 잘려요

가로 모드에서는 위아래 대신 좌우에 노치가 생겨요. 세로에서만 확인하고 끝내면 가로에서 메뉴가 잘려요.

```css
.shell {
  padding-left: max(16px, env(safe-area-inset-left));
  padding-right: max(16px, env(safe-area-inset-right));
}
```

`overflow-x: hidden`으로 잘린 부분을 숨기면 문제가 사라진 것처럼 보여요. 실제로는 콘텐츠가 화면 밖으로 나가 있는 거라, 버튼을 못 누르는 상태가 돼요. 가로 회전을 막는 것보다 여백으로 처리하는 쪽이 좋아요.

## 키보드가 올라오면 하단 바가 안 따라와요

iOS는 키보드가 올라와도 레이아웃 창 높이를 줄이지 않아요. `100dvh`도 그대로예요. 그래서 화면 아래에 고정한 입력창이나 버튼이 키보드 뒤로 들어가요.

이때는 `visualViewport`로 실제 보이는 영역을 읽어요.

```js
const vv = window.visualViewport
const root = document.documentElement

function syncKeyboard() {
  if (!vv) return
  const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
  root.style.setProperty('--keyboard', `${keyboard}px`)
}

vv?.addEventListener('resize', syncKeyboard)
vv?.addEventListener('scroll', syncKeyboard)
syncKeyboard()
```

```css
.composer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: var(--keyboard, 0px);
  padding-bottom: env(safe-area-inset-bottom);
}
```

`window.innerHeight`는 레이아웃 창 높이로 남아 있고, `visualViewport.height`는 키보드가 올라온 만큼 줄어요. 둘의 차이가 키보드 높이가 돼요. `offsetTop`은 화면이 위로 밀렸을 때를 보정하는 값이에요.

한 가지 더, `interactive-widget=resizes-content`라는 viewport 옵션이 있어요. 안드로이드 크롬에서는 화면을 줄여 주지만 iOS 사파리는 이 값을 무시해요. iOS까지 맞추려면 위 코드를 써야 해요.

## 이미지와 캔버스 비율이 찌그러질 때

이미지는 가로세로를 둘 다 100%로 주면 찌그러져요. 한쪽만 늘리고 나머지는 비율로 따라가게 해요.

```css
.thumb {
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
}

.map-image {
  max-width: 100%;
  height: auto;
}
```

캔버스는 CSS 크기와 실제 픽셀 크기가 달라서 흐려지거나 늘어나 보여요. `devicePixelRatio`를 곱해서 맞춰요.

```js
const dpr = Math.min(window.devicePixelRatio || 1, 3)
const rect = canvas.getBoundingClientRect()

canvas.width = Math.round(rect.width * dpr)
canvas.height = Math.round(rect.height * dpr)
ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
```

`100vw`도 조심해야 해요. 가로 모드에서 `viewport-fit=cover`를 쓰면 `100vw`가 노치 영역까지 포함해서, `width: 100vw`인 요소가 화면 밖으로 넘쳐요. 가로 폭은 `100%`로 두는 게 안전해요.

## 아이폰에서 확인하는 순서

1. 사파리 탭에서 열어 본다.
2. 공유 버튼에서 홈 화면에 추가한다.
3. 홈 화면 아이콘으로 다시 열어 본다. 1번과 3번은 다른 화면이에요.
4. 상태바에 제목이나 버튼이 겹치는지 본다.
5. 맨 아래 버튼이 홈 인디케이터에 가리는지 본다.
6. 스크롤을 올리고 내려서 주소창이 접힐 때 화면이 튀는지 본다.
7. 가로로 돌려서 좌우가 잘리는지 본다.
8. 입력창을 눌러 키보드가 올라온 상태를 본다.
9. 설정에서 글자 크기를 크게 바꿔 본다. 글자가 커지면서 버튼이나 표가 넘치는지 같이 본다.

시뮬레이터만 보면 놓치는 게 있어요. 세이프 에어리어 값과 키보드 동작은 실기기에서 다르게 나올 때가 많아요. 맥이 있으면 아이폰을 연결하고 사파리 개발자 메뉴에서 기기를 열면 화면 크기와 콘솔을 같이 볼 수 있어요.

## 정리하면 이 순서예요

1. `viewport-fit=cover`를 넣는다.
2. `env(safe-area-inset-*)`를 변수로 꺼낸다.
3. 위아래 여백은 상태바 스타일과 하단 바 구조에 맞춰 넣는다.
4. 높이는 `100vh` 대신 `100dvh` 또는 `100svh`를 쓴다.
5. 키보드가 올라오는 화면만 `visualViewport`로 따로 처리한다.

이 다섯 줄이면 홈 화면 앱에서 위아래가 잘리는 일은 거의 없어요. 남는 문제는 대개 콘텐츠가 화면보다 큰 경우라, 그때는 여백이 아니라 레이아웃을 줄여야 해요.

웹앱을 실제로 배포하는 순서는 [Vercel과 Supabase 무료 배포 글](/posts/vercel-supabase-free-fullstack/)에 정리해 뒀어요. 로그인을 붙여서 지인만 쓰게 만드는 건 [Supabase Auth로 비공개 웹앱 만들기](/posts/supabase-auth-private-webapp-vercel/)에서 이어져요.

*2026년 12월 7일 기준으로 WebKit 문서와 MDN, caniuse의 지원 범위를 확인했어요.*

- [Designing Websites for iPhone X (WebKit)](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)
- [CSS env() (MDN)](https://developer.mozilla.org/en-US/docs/Web/CSS/env)
- [VisualViewport (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)
- [Small, Large, Dynamic viewport units (caniuse)](https://caniuse.com/viewport-unit-variants)
- [Supported Meta Tags (Apple)](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/MetaTags.html)

*이 글은 2026년 12월 7일 기준으로 WebKit 문서와 MDN, caniuse 자료를 확인해서 썼어요. iOS 업데이트로 동작이 바뀌면 값도 달라질 수 있어요.*

<!-- SEO
- 대표 키워드: iOS PWA, safe-area-inset, 100dvh, 사파리 웹앱 화면 잘림
- 검색 의도: 아이폰 홈 화면에 추가한 웹앱에서 위아래가 잘리거나 높이가 튀는 이유를 찾는 프론트엔드 개발자
- 메타 디스크립션: 홈 화면에 추가한 웹앱만 위아래가 잘리거나, 사파리 주소창이 접힐 때 화면이 튀는 문제를 CSS로 잡는 순서예요. viewport-fit=cover, env(safe-area-inset-*), 100dvh와 100svh 선택, 키보드가 올라올 때 하단 바 처리까지 실제 코드로 정리했어요.
- 내부 링크: /posts/vercel-supabase-free-fullstack/, /posts/supabase-auth-private-webapp-vercel/
-->
