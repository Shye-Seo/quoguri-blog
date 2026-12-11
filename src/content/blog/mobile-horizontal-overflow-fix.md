---
title: 'AI가 만든 표와 버튼이 폰 화면 밖으로 넘칠 때 고치는 법'
description: 'AI로 만든 화면이 컴퓨터에서는 멀쩡한데 폰에서만 옆으로 넘쳐요. 표와 버튼이 화면 밖으로 삐져나오는 이유를 찾는 3분 점검법과, 100vw·box-sizing·표 감싸기·flex min-width를 순서대로 잡는 방법, AI한테 시킬 말을 정리했어요.'
pubDate: 2026-12-11
category: tech
tags: ['모바일 화면 넘침', '가로 스크롤 없애기', 'overflow-x', '100vw', '반응형 표']
featured: false
---

AI한테 대시보드를 만들어 달라고 했어요. 맥북 크롬에서는 딱 맞는데, 아이폰으로 열면 표 오른쪽이 화면 밖으로 나가요. 손가락으로 옆으로 밀면 페이지 전체가 흔들리고, 아래에 붙여 둔 저장 버튼도 반만 보여요. 새로고침하면 화면이 원래대로 돌아오지만, 버튼을 누르려면 또 옆으로 밀어야 해요.

이건 AI가 화면을 못 만든 게 아니에요. 폭을 재는 기준이 하나 어긋난 거예요. 원인은 대개 하나인데, 그 하나를 찾지 못해서 `overflow-x: hidden`만 붙이고 끝내는 경우가 많아요. 그러면 스크롤바는 사라져도 내용은 그대로 잘려요.

높이 때문에 화면이 잘리는 문제는 [아이폰 웹앱 아래 버튼 잘림](/posts/ios-pwa-100vh-100dvh-fix/)에서 다뤘어요. 여기서는 가로, 즉 폭만 봐요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 가로 넘침 | 내용이 화면 폭보다 넓어서 옆으로 밀리는 현상이에요. |
| 뷰포트 | 지금 눈에 보이는 화면 영역이에요. 폰에서는 주소창을 뺀 나머지예요. |
| `100vw` | 화면 폭을 100으로 나눈 단위예요. 세로 스크롤바 폭까지 포함해요. |
| `box-sizing` | `width`에 여백과 테두리를 포함할지 정하는 속성이에요. |
| flex, grid | 요소를 가로로 나열하는 배치 방식이에요. |
| `min-width: 0` | flex 안의 요소가 자기 내용보다 작게 줄어들 수 있게 해요. |

`vw`는 viewport width의 줄임말이에요. `100vw`는 "화면 폭 전체"라는 뜻이고요. `overflow-x`는 가로로 넘치는 내용을 어떻게 처리할지 정하는 속성이에요.

## 먼저 3분 안에 범인을 찾아요

코드를 고치기 전에 어느 요소가 넘치는지부터 봐요. 짐작으로 고치면 AI도 나도 같은 자리만 계속 만지게 돼요.

### 컴퓨터 크롬에서 확인하기

1. 사이트를 크롬으로 열고 `F12`를 눌러 개발자 도구를 켜요. 맥은 `Cmd + Option + I`예요.
2. 왼쪽 위의 폰 모양 아이콘을 눌러 기기 모드로 바꿔요.
3. 폭을 `320`으로 맞춰요. 아이폰 SE 같은 작은 화면이에요.
4. 페이지 아래에 가로 스크롤바가 생기면 넘침이 있는 거예요.
5. 화면을 옆으로 밀었을 때 같이 따라오는 요소를 찾아요. 대개 표, 사진, 버튼, 긴 주소 중 하나예요.

기기 모드에서는 스크롤바가 안 보일 때가 있어요. 그럴 때는 콘솔에 아래 코드를 붙여 넣어요.

```js
const vw = document.documentElement.clientWidth;
document.querySelectorAll('body *').forEach((el) => {
  const box = el.getBoundingClientRect();
  if (box.right > vw + 1 || box.left < -1) {
    console.log(el, Math.round(box.left), Math.round(box.right));
  }
});
```

콘솔에 찍힌 요소가 범인 후보예요. 다만 옆으로 넘겨 보는 슬라이더처럼 일부러 화면 밖에 둔 요소도 같이 잡혀요. 그런 요소는 부모에 `overflow-x: auto`가 걸려 있는지 보면 구분할 수 있어요.

전체 폭이 얼마나 넘치는지는 이것으로 확인해요. 값이 0이면 가로 넘침이 없어요.

```js
document.documentElement.scrollWidth - document.documentElement.clientWidth;
```

## AI한테 이렇게 말하면 반은 끝나요

AI가 만든 화면이라면 코드를 직접 고치지 말고 이렇게 시켜 보세요.

> 지금 페이지가 폰에서 가로로 넘쳐. 아래 순서로 확인하고 고쳐줘. 1) 모든 요소에 `box-sizing: border-box`를 넣고 `html`, `body`의 기본 여백을 0으로 해줘. 2) `width: 100vw`를 쓴 곳을 `width: 100%`로 바꿔줘. 3) `img`, `video`, `iframe`, `table`에 `max-width: 100%`를 넣어줘. 4) 표는 `overflow-x: auto`인 div로 감싸서 표만 옆으로 넘치게 해줘. 5) flex 자식에는 `min-width: 0`을 넣어줘. 6) 긴 주소와 긴 단어에는 `overflow-wrap: anywhere`를 넣어줘. 7) 그래도 넘치는 요소가 있으면 찾아서 알려줘. `overflow-x: hidden`은 마지막에만 쓰고, 먼저 원인을 고쳐줘.

한 번에 다 고치라고 하면 AI가 엉뚱한 곳을 건드릴 수 있어요. 위 순서 중 하나씩 시키고, 고칠 때마다 폰 화면을 새로고침해서 확인하는 편이 빨라요.

## 증상별로 고치는 곳이 달라요

| 보이는 증상 | 실제 원인 | 고치는 곳 |
| --- | --- | --- |
| 페이지 전체가 옆으로 밀려요 | `100vw`, 고정 폭, 기본 여백 | 폭 기준 |
| 표 오른쪽만 잘려요 | 표가 화면 폭보다 넓어요 | 표 감싸기 |
| 버튼 글자가 밖으로 나가요 | `white-space: nowrap`, 긴 라벨 | 버튼 줄바꿈 |
| 긴 주소에서만 넘쳐요 | 띄어쓰기 없는 문자열 | `overflow-wrap` |
| 사진이나 영상이 넘쳐요 | 고정 `width`, `height` | `max-width` |
| 옆 메뉴가 본문을 밀어요 | flex 자식의 `min-width: auto` | `min-width: 0` |
| 장식 원이 화면을 밀어요 | `position: absolute`, 음수 여백 | 부모에 `overflow: hidden` |

## 1. 폭을 재는 기준부터 맞춰요

모든 요소에 `border-box`를 넣는 것부터 시작해요. 이 한 줄이 없으면 `width: 100%`에 여백을 더한 만큼 항상 넘쳐요.

```css
*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
}
```

브라우저는 `body`에 기본으로 8px 여백을 줘요. AI가 만든 코드에 `margin: 0`이 빠져 있으면, `width: 100%`인 요소가 여백 8px 때문에 옆으로 16px 넘쳐요. 이것만으로도 폰에서 가로 스크롤이 생겨요.

`<head>`에 뷰포트 설정도 있어야 해요. 이게 없으면 폰이 페이지를 980px짜리 컴퓨터 화면으로 착각해요.

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

## 2. `100vw`와 고정 폭을 의심해요

`width: 100vw`는 화면 폭 전체를 뜻해요. 그런데 컴퓨터 크롬에서는 세로 스크롤바 폭까지 포함해요. 스크롤바가 15px쯤 되니까, `100vw`인 요소는 실제 보이는 폭보다 15px 넓어요. 그 15px이 가로 스크롤을 만들어요.

`100vw`는 `width: 100%`로 바꿔요. `100%`는 부모가 실제로 쓸 수 있는 폭을 기준으로 해요.

```css
.page {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
}
```

AI가 `width: 1200px`처럼 고정 폭을 넣은 경우도 많아요. 폰 화면은 320px에서 430px 사이라서 1200px짜리 요소는 무조건 넘쳐요. `max-width`로 바꾸고, 기본은 `100%`로 두면 돼요.

## 3. 표는 표만 넘치게 해요

표는 칸이 많아서 폰 폭에 맞추기 어려워요. 억지로 줄이면 글자가 세로로 한 글자씩 쌓여서 더 안 보여요. 이때는 페이지를 넘치게 하지 말고, 표만 자기 안에서 옆으로 넘기게 해요.

```html
<div class="table-wrap">
  <table>
    <!-- 표 내용 -->
  </table>
</div>
```

```css
.table-wrap {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.table-wrap table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
}
```

`min-width: 560px`는 표가 너무 눌리지 않게 최소 폭을 주는 거예요. 폰에서는 표만 옆으로 밀리고, 페이지는 그대로 있어요. 표 위에 "옆으로 넘겨 보세요" 같은 안내를 두면 더 친절하고요.

Tailwind를 쓴다면 `div`에 `overflow-x-auto` 클래스를 붙이면 같은 효과예요. AI가 Tailwind로 만들었다면 "표를 `overflow-x-auto` div로 감싸줘"라고 말하면 돼요.

## 4. 긴 주소와 긴 단어가 폭을 밀어요

띄어쓰기가 없는 긴 주소, 긴 영어 단어, 긴 해시값은 줄바꿈이 안 돼서 폭을 밀어요. 이때는 `overflow-wrap`을 써요.

```css
.bubble, .card, .content {
  overflow-wrap: anywhere;
  word-break: keep-all;
}
```

`word-break: keep-all`은 한국어를 단어 단위로 유지해요. `overflow-wrap: anywhere`는 단어가 한 줄에 안 들어갈 때만 끊어요. 둘을 같이 쓰면 한국어는 읽기 좋게 두고, 긴 주소만 필요할 때 끊어요.

`word-break: break-all`은 모든 글자 사이를 끊어요. 한국어 문장에 쓰면 "안녕하세/요"처럼 끊겨서 읽기 나빠져요. 긴 주소를 담는 좁은 칸에만 쓰세요.

## 5. 버튼과 입력창도 폭을 넘겨요

버튼에 `padding`을 넣고 `width: 100%`를 주면, `border-box`가 없을 때 여백만큼 넘쳐요. 버튼 글자가 길면 `white-space: nowrap` 때문에 더 넓어져요.

```css
button, .btn {
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}

input, textarea, select {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}
```

버튼 두 개를 나란히 둔 경우에는 `flex-wrap: wrap`을 넣어요. 폰에서 공간이 부족하면 자동으로 다음 줄로 내려가요.

```css
.button-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.button-row button {
  flex: 1 1 140px;
}
```

## 6. 사진과 영상은 `max-width` 하나로 끝나요

AI가 사진에 `width: 800px`을 그대로 넣는 경우가 많아요. 아래 한 줄이면 대부분 해결돼요.

```css
img, video, iframe {
  max-width: 100%;
  height: auto;
}
```

유튜브 영상을 넣을 때는 `iframe`에 고정 `width`와 `height`가 같이 들어가요. 이때는 비율을 유지하는 상자로 감싸요.

```css
.video {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
}

.video iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
```

## 7. flex 안에서는 `min-width: 0`이 필요해요

옆 메뉴와 본문을 나란히 둔 화면에서, 본문이 안 줄어들고 화면을 밀어내는 경우가 있어요. flex 자식은 기본값이 `min-width: auto`라서 자기 내용보다 작아지지 않으려고 해요. 그래서 표나 긴 글이 들어 있으면 부모를 밀어내요.

```css
.layout {
  display: flex;
  gap: 24px;
}

.layout .main {
  flex: 1;
  min-width: 0;
}
```

`min-width: 0`은 "내용보다 작아져도 괜찮다"는 허락이에요. 이걸 넣으면 본문이 줄어들고, 안에 있는 표가 자기 안에서 넘쳐요.

grid에서도 같아요. `1fr` 대신 `minmax(0, 1fr)`을 쓰면 칸이 내용 때문에 넓어지는 일을 막아요.

```css
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
}
```

폰에서는 옆 메뉴를 아래로 내리는 게 좋아요.

```css
@media (max-width: 720px) {
  .layout, .grid {
    display: block;
  }
}
```

## 8. 화면 밖으로 일부러 배치한 요소를 봐요

장식용 동그라미, 배경 이미지, 말풍선 꼬리처럼 `position: absolute`로 화면 밖에 걸쳐 둔 요소도 가로 스크롤을 만들어요. `right: -20px`나 `transform: translateX(30px)`가 대표적이에요.

이때는 부모에 `overflow: hidden`을 넣어요. 페이지 전체가 아니라 그 장식이 들어 있는 상자에만 넣어야 해요.

```css
.hero {
  position: relative;
  overflow: hidden;
}
```

부모에 `overflow: hidden`을 넣으면 안에 있는 드롭다운 메뉴가 잘릴 수 있어요. 그럴 때는 장식 요소의 위치를 화면 안으로 옮기거나, 장식만 별도 상자로 분리하세요.

## 9. `overflow-x: hidden`은 마지막 수단이에요

`body { overflow-x: hidden; }`을 넣으면 가로 스크롤바는 사라져요. 하지만 넘치는 내용이 사라진 게 아니라 잘린 거예요. 버튼 오른쪽이 안 보이고, 표 오른쪽 칸을 읽을 수 없어요.

또 `overflow-x: hidden`을 `html`이나 `body`에 넣으면 그 요소가 스크롤 상자가 돼요. 그러면 안쪽의 `position: sticky`가 동작하지 않거나, 아이폰 사파리에서 세로 스크롤이 뻑뻑해질 수 있어요.

원인을 다 고친 뒤에 안전장치로만 쓰세요. 최신 브라우저라면 `overflow-x: clip`이 더 나아요. 스크롤 상자를 만들지 않아서 `sticky`를 덜 방해해요.

```css
.page {
  overflow-x: clip;
}
```

## 확인은 이렇게 해요

- 폭을 320px, 375px, 430px, 768px로 바꿔 가며 봐요.
- 폰을 가로로 돌려 봐요. 가로에서는 높이가 짧아져서 다른 요소가 넘칠 수 있어요.
- `scrollWidth - clientWidth`가 0인지 확인해요.
- 넘침이 없어도 버튼이 손가락으로 누를 수 있는 크기인지 봐요. 44px보다 작으면 누르기 어려워요.
- 아이폰 사파리와 카카오톡 인앱 브라우저에서 한 번씩 열어 봐요. 크롬 기기 모드와 실제 사파리는 다를 수 있어요.

## Q. `overflow-x: hidden`만 넣으면 안 되나요?

스크롤바만 없어지고 내용은 잘려요. 표 오른쪽, 버튼 오른쪽이 안 보이면 사용자는 기능을 못 써요. 원인을 고친 뒤의 안전장치로만 쓰세요.

## Q. 표만 옆으로 넘치게 하려면 어떻게 해요?

표를 `overflow-x: auto`인 `div`로 감싸요. 표에 `min-width`를 줘서 칸이 너무 눌리지 않게 해요. 페이지 폭은 그대로 두고 표만 움직여요.

## Q. 아이폰에서만 넘쳐요

사파리는 주소창이 접히고 펴지면서 화면 높이가 바뀌어요. 폭은 그대로인데 세로 여백 계산이 달라져서 레이아웃이 흔들릴 수 있어요. [세이프 에어리어 글](/posts/ios-safari-pwa-safe-area-css/)에서 다룬 `env(safe-area-inset-*)`도 같이 확인해요.

## Q. AI가 같은 곳만 계속 고쳐요

"가로 넘침 고쳐줘"라고만 하면 AI가 `overflow-x: hidden`을 붙이고 끝내요. 위의 콘솔 코드로 찾은 요소 이름과 실제 폭을 알려주세요. "이 요소가 412px인데 화면은 375px이야. 부모에 `min-width: 0`을 넣고 표를 `overflow-x: auto`로 감싸줘"처럼 구체적으로 말하면 한 번에 끝나요.

## 정리

폰 가로 넘침은 세 단계로 잡아요.

1. 콘솔 코드로 넘치는 요소를 찾아요.
2. `box-sizing`, `100vw`, 표 감싸기, `min-width: 0`, `overflow-wrap` 중 해당하는 원인을 고쳐요.
3. 다 고친 뒤에 `overflow-x: clip`을 안전장치로만 둬요.

`overflow-x: hidden`을 먼저 붙이면 증상만 가려져요. 원인을 찾는 3분이 고치는 시간을 줄여요.

*2026년 12월 11일 기준으로 MDN 문서와 아이폰 사파리, 크롬 기기 모드에서 확인했어요.*

- [overflow (MDN)](https://developer.mozilla.org/ko/docs/Web/CSS/overflow)
- [box-sizing (MDN)](https://developer.mozilla.org/ko/docs/Web/CSS/box-sizing)
- [뷰포트 메타 태그 (MDN)](https://developer.mozilla.org/ko/docs/Web/HTML/Viewport_meta_tag)
- [min-width (MDN)](https://developer.mozilla.org/ko/docs/Web/CSS/min-width)

*브라우저 메뉴 이름과 개발자 도구 위치는 버전에 따라 조금씩 달라요. 이 글은 2026년 12월 11일 기준 화면으로 작성했어요.*

<!-- SEO
- 대표 키워드: 모바일 화면 넘침, 가로 스크롤 없애기, 폰에서 화면 짤림, overflow-x
- 검색 의도: AI로 만든 웹페이지가 컴퓨터에서는 정상인데 폰에서 표와 버튼이 화면 밖으로 넘쳐서 원인과 수정 방법을 찾는 바이브코딩 입문자
- 메타 디스크립션: AI로 만든 화면이 컴퓨터에서는 멀쩡한데 폰에서만 옆으로 넘쳐요. 표와 버튼이 화면 밖으로 삐져나오는 이유를 찾는 3분 점검법과, 100vw·box-sizing·표 감싸기·flex min-width를 순서대로 잡는 방법, AI한테 시킬 말을 정리했어요.
- 내부 링크: /posts/ios-pwa-100vh-100dvh-fix/, /posts/ios-safari-pwa-safe-area-css/
-->
