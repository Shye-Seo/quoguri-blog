---
title: '엔터만 쳤는데 새로고침되거나 저장이 두 번 될 때, 폼 기본 동작부터 보세요'
description: 'AI로 만든 입력 폼에 항목을 쓰고 엔터를 쳤더니 화면이 새로 열리고 방금 쓴 값이 사라져요. 저장 버튼 한 번 눌렀는데 목록에 두 줄이 들어가기도 하고요. 폼의 기본 동작을 끄는 법과 중복 저장을 막는 법을 순서대로 정리했어요.'
pubDate: 2026-12-10
category: tech
tags: ['폼 새로고침', '엔터 누르면 새로고침', '중복 저장', 'preventDefault', '바이브코딩 폼 오류']
featured: false
---

AI한테 부탁해서 만든 가계부 앱에 입력칸이 하나 있었어요. 항목을 쓰고 습관처럼 엔터를 쳤는데 화면이 하얗게 번쩍했어요. 방금 쓴 값은 사라졌고, 주소 끝에는 `?name=...` 같은 글자가 붙어 있었어요.

다른 날에는 저장 버튼을 한 번만 눌렀는데 목록에 같은 항목이 두 줄로 들어갔어요. 지우고 다시 넣어도 또 두 줄이었고요.

이 두 가지는 겉으로만 비슷하고 원인이 달라요. 하나는 폼이 원래 하려던 일이 그대로 일어난 거고, 다른 하나는 저장 코드가 두 번 불린 거예요. 그래서 고치는 방법도 달라요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 폼(form) | 입력칸을 묶어 둔 상자예요. `<form>` 태그로 만든 그 상자요. |
| 제출(submit) | 상자에 든 값을 어딘가로 보내는 일이에요. |
| 기본 동작 | 브라우저가 원래 하기로 정해 둔 일이에요. 폼은 원래 서버로 값을 보내요. |
| 이벤트 | 클릭, 입력, 제출처럼 화면에서 일어난 일이에요. |
| preventDefault | 그 기본 동작을 하지 말라고 브라우저에 말하는 거예요. |
| 상태(state) | 화면이 기억하고 있는 값이에요. 입력 중인 글자, 저장 중인지 아닌지 같은 거요. |
| disabled | 버튼을 못 누르게 막는 거예요. |
| 개발 모드 | 내 컴퓨터에서 미리 보는 상태예요. 배포한 사이트와 동작이 조금 달라요. |

제일 중요한 건 첫 줄이에요. 폼은 원래 "값을 모아서 서버로 보내는" 부품이에요. 그런데 AI가 만든 앱은 서버로 보낼 필요 없이 화면에서만 저장하는 경우가 많아요. 그럴 때 폼을 그대로 두면, 브라우저는 시키지도 않은 서버 전송을 하고, 그 결과로 페이지가 새로 열려요.

## AI한테 이렇게 말하면 반은 끝나요

> 입력 폼에서 저장할 때 페이지가 새로고침되지 않게 해줘. `<form onSubmit>`에서 `event.preventDefault()`를 제일 먼저 부르고, 저장은 그다음에 실행해줘. 저장하는 동안에는 버튼을 `disabled`로 만들고 "저장 중"이라고 표시해줘. 저장이 끝나면 입력칸을 비우고 목록만 갱신해줘. 저장 버튼에는 `type="submit"`을 하나만 두고, 닫기나 삭제 버튼에는 `type="button"`을 붙여줘. 저장 함수는 이미 실행 중이면 다시 실행되지 않게 해줘.

이 한 덩어리로 대부분 해결돼요. 아래는 왜 이 말이 필요한지예요.

## 왜 엔터만 쳤는데 페이지가 새로 열리나요

폼 안의 입력칸에서 엔터를 치면, 브라우저는 그 폼을 제출해요. 그게 폼의 기본 동작이에요. 사람이 Enter를 눌렀을 때 폼이 제출되도록 브라우저가 원래 그렇게 만들어져 있어요. 검색창에 검색어를 치고 엔터를 치면 결과 페이지로 넘어가는 것도 같은 원리예요.

제출하면 브라우저는 값을 들고 어딘가로 이동해요. `<form>`에 `action`을 안 적었으면 지금 보고 있는 주소로 보내요. 방식도 안 적었으면 GET이에요. 그래서 주소 뒤에 `?name=가나다`처럼 값이 붙고, 페이지가 처음부터 다시 열려요.

내 눈에는 새로고침으로 보여요. 실제로는 페이지가 하나 더 열린 거예요. 그래서 화면이 들고 있던 값은 다 사라져요. [새로고침하면 입력한 게 사라지는 이유](/posts/refresh-loses-data-save-location/)와 같은 원리예요.

## 그래서 기본 동작을 꺼요

폼이 제출될 때 우리가 먼저 할 일을 하고, 서버로는 가지 말라고 하면 돼요. 그 말이 `event.preventDefault()`예요.

React로 만들었다면 이렇게 써요.

```jsx
function AddForm({ onAdd }) {
  const [name, setName] = useState('');

  function handleSubmit(event) {
    event.preventDefault();        // 이 줄이 없으면 페이지가 새로 열려요
    if (!name.trim()) return;
    onAdd(name.trim());
    setName('');
  }

  return (
    <form onSubmit={handleSubmit}>
      <input value={name} onChange={(event) => setName(event.target.value)} />
      <button type="submit">저장</button>
    </form>
  );
}
```

React를 안 쓰고 그냥 HTML과 자바스크립트로 만들었다면 이렇게 해요.

```js
const form = document.querySelector('#add-form');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = new FormData(form).get('name');
  addItem(name);
  form.reset();
});
```

### 이 세 줄은 꼭 기억해 두세요

첫째, `preventDefault()`는 함수의 제일 첫 줄에 써요. 저장이 `await` 뒤에 있는데 `preventDefault()`를 그 뒤에 부르면 늦어요. 브라우저는 이미 페이지를 옮기기 시작했어요.

```jsx
// 이렇게 쓰면 늦어요
async function handleSubmit(event) {
  const result = await saveToServer(name);
  event.preventDefault();          // 이미 늦었어요
}

// 이렇게 써야 해요
async function handleSubmit(event) {
  event.preventDefault();
  const result = await saveToServer(name);
}
```

둘째, `return false`는 소용없어요. 예전 방식인 `onsubmit="return false"`에서는 먹혔지만, `addEventListener`로 붙인 함수에서 `return false`를 해도 기본 동작은 그대로 일어나요. `preventDefault()`를 써야 해요.

셋째, 코드로 폼을 보낼 때는 `form.submit()` 대신 `form.requestSubmit()`을 써요. `submit()`은 제출 이벤트를 아예 안 만들어서, 우리가 붙여 둔 `preventDefault()`가 실행될 기회가 없어요. 그러면 페이지가 그대로 넘어가요.

## 버튼에도 종류를 붙여요

`<button>`에 `type`을 안 적으면 그 버튼은 제출 버튼이에요. 이게 진짜 많이 걸리는 함정이에요.

| 적은 값 | 눌렀을 때 |
| --- | --- |
| `<button>` (type 없음) | 폼을 제출해요 |
| `type="submit"` | 폼을 제출해요 |
| `type="button"` | 아무 일도 안 해요. 내가 붙인 클릭 핸들러만 실행돼요 |
| `type="reset"` | 입력칸을 비워요 |

그래서 폼 안에 닫기 버튼이나 삭제 버튼을 넣었는데 `type`을 안 적으면, 그걸 누를 때도 폼이 제출돼요. 페이지가 새로 열리고, 저장까지 같이 되고요. AI는 이런 버튼을 만들 때 `type`을 자주 빼먹어요.

```jsx
<form onSubmit={handleSubmit}>
  <input />
  <button type="submit">저장</button>
  <button type="button" onClick={close}>닫기</button>
  {/* type을 안 적으면 닫기를 눌러도 폼이 제출돼요 */}
</form>
```

## 엔터는 어디로 가나요

폼에 제출 버튼이 있으면, 입력칸에서 엔터를 쳤을 때 브라우저는 그 제출 버튼을 누른 것처럼 처리해요. 그래서 버튼을 직접 안 눌러도 제출이 돼요. 여러 개면 첫 번째 제출 버튼이 대상이에요.

제출 버튼이 아예 없는 폼은 조금 달라요. 입력칸이 하나뿐이면 엔터로 제출되고, 여러 개면 아무 일도 안 일어나요. 검색창 하나만 있는 폼이 엔터로 잘 동작하는 이유예요.

그리고 여러 줄 입력칸(`<textarea>`)에서 엔터는 줄바꿈이에요. 제출이 아니에요. 그래서 메모 입력칸은 괜찮고 한 줄 입력칸만 문제가 생겨요.

## 두 번 저장되는 건 다른 문제예요

새로고침은 폼의 기본 동작 때문이에요. 두 줄로 저장되는 건 저장하는 코드가 두 번 실행됐기 때문이에요. 원인은 다섯 가지 정도로 갈려요.

| 원인 | 어떻게 확인하나 |
| --- | --- |
| 클릭 핸들러와 폼 제출 핸들러가 둘 다 저장해요 | 버튼의 `onClick`과 폼의 `onSubmit`을 둘 다 봐요 |
| 제출 버튼이 두 개예요 | 아이콘 버튼이 `type` 없이 폼 안에 있지 않은지 봐요 |
| 저장 중에 버튼을 안 막아서 두 번 눌렸어요 | 저장 중에 버튼이 회색으로 바뀌는지 봐요 |
| 화면이 다시 그려질 때마다 이벤트가 하나씩 늘어요 | 저장하면 몇 개씩 저장되는지 세어 봐요 |
| 개발 모드에서만 두 번 찍혀요 | 배포한 주소에서도 두 번인지 봐요 |

### 클릭과 제출이 둘 다 저장해요

제일 흔해요. 버튼에 클릭 핸들러를 붙이고, 폼에도 제출 핸들러를 붙였을 때 생겨요. 버튼을 누르면 클릭 핸들러가 먼저 돌고, 그다음 폼 제출이 일어나면서 제출 핸들러도 돌아요. 저장이 두 번 되는 거예요.

```jsx
// 이렇게 두 곳에서 저장하면 두 번 저장돼요
<form onSubmit={handleSubmit}>
  <button type="submit" onClick={handleAdd}>저장</button>
</form>

// 저장은 한 곳에서만 해요
<form onSubmit={handleSubmit}>
  <button type="submit">저장</button>
</form>
```

### 화면이 다시 그려질 때마다 이벤트가 늘어요

`addEventListener`를 화면이 그려질 때마다 부르면, 다시 그릴 때마다 같은 이벤트가 하나씩 더 붙어요. 처음엔 한 번, 다음엔 두 번 저장돼요. React의 `useEffect` 안에서 붙였다면 끝낼 때 지워 줘야 해요.

```jsx
useEffect(() => {
  const form = formRef.current;
  form.addEventListener('submit', handleSubmit);
  return () => form.removeEventListener('submit', handleSubmit);   // 이 줄이 없으면 쌓여요
}, []);
```

### 개발 모드에서만 두 번인 경우

React는 개발 모드에서 화면을 한 번 더 그리고, 효과(`useEffect`)도 한 번 더 실행해요. 버그를 빨리 찾으라고 일부러 그렇게 만들어 뒀어요. 그래서 저장하는 코드가 `useEffect` 안에 있으면 개발 중에는 두 번 저장되는 것처럼 보여요. 배포한 사이트는 한 번만 실행돼요.

이때 효과를 한 번만 돌게 `ref`로 막는 방법이 자주 보이는데, React 문서는 그걸 권하지 않아요. 나중에 화면을 떠났다 돌아왔을 때 정리가 안 되는 진짜 버그가 숨기 때문이에요. 저장은 화면이 그려질 때가 아니라 버튼을 눌렀을 때 하는 게 맞아요.

### 서버가 두 번 받는 경우

화면에서는 한 번 보냈는데 저장이 두 줄이면, 서버 쪽에서 두 번 처리한 거예요. 느린 네트워크에서 브라우저가 같은 요청을 다시 보내거나, 저장에 성공한 뒤 목록을 다시 불러오는 과정에서 한 번 더 들어가는 경우가 있어요.

이건 화면 코드만 고쳐서는 막기 어려워요. 서버에서 "이미 처리한 요청"인지 확인하거나, 같은 값이 이미 있으면 저장하지 않게 해 두는 게 확실해요.

## 저장을 한 번만 하게 만드는 법

세 겹으로 막으면 대부분 해결돼요. 사람이 두 번 누르는 걸 막고, 코드가 두 번 도는 걸 막고, 서버가 두 번 받는 걸 막아요.

```jsx
function AddForm({ onAdd }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);       // 화면이 다시 그려져도 값이 유지돼요

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy.current) return;       // 이미 저장 중이면 아무것도 안 해요
    if (!name.trim()) return;

    busy.current = true;
    setSaving(true);
    try {
      await onAdd(name.trim());
      setName('');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        disabled={saving}
      />
      <button type="submit" disabled={saving}>
        {saving ? '저장 중' : '저장'}
      </button>
    </form>
  );
}
```

`disabled`는 사용자에게 "지금 처리 중"이라고 알려 주는 역할도 해요. 아무 표시 없이 막기만 하면 사람은 안 눌린 줄 알고 다시 누르거나 새로고침해요.

서버 쪽은 이렇게 말해 두면 돼요.

> 같은 내용이 짧은 시간 안에 두 번 들어오면 한 번만 저장하게 해줘. 저장 요청마다 고유한 번호를 붙이고, 이미 처리한 번호면 무시하게 해줘. 목록을 불러올 때 같은 값이 중복으로 보이지 않게 정리해줘.

## 진짜로 두 번 저장됐는지 확인하는 법

눈으로 보이는 두 줄이 진짜 두 번 저장된 건지, 화면만 두 번 그려진 건지 갈라야 해요.

- 브라우저 개발자 도구의 네트워크 탭을 열고 저장해 보세요. 요청이 하나면 화면 문제, 둘이면 진짜 두 번 저장이에요. 크롬은 F12, 사파리는 개발자용 메뉴를 켜야 해요.
- 콘솔에 저장할 때마다 번호를 찍어 보세요. `console.log('저장', Date.now())`처럼요. 두 번 찍히면 코드 문제예요.
- 새로고침한 뒤에도 두 줄이면 저장된 거예요. 새로고침하면 한 줄로 돌아오면 화면이 두 번 그려진 거고요.
- 데이터베이스에 들어가서 행을 세어 보세요. Supabase를 쓴다면 테이블 화면에서 바로 보여요.

## Q. 엔터로는 안 되고 버튼으로는 돼요

폼 제출은 되는데 저장이 안 되는 거예요. 제출 핸들러가 있는지, 그 안에서 저장 함수를 부르는지 보세요. 클릭 핸들러에만 저장을 넣어 두면 버튼으로만 저장돼요. 저장은 제출 핸들러 한 곳에 두는 게 좋아요.

## Q. 엔터를 아예 막으면 안 되나요

권하지 않아요. 엔터로 저장하는 건 사람들이 원래 쓰던 방식이라, 막으면 오히려 불편해져요. 키보드만 쓰는 사람은 저장할 방법이 없어지고요. 한글을 조합하는 중에 누른 엔터까지 제출로 처리되는 경우도 있어서, 키 하나를 막는 방식은 문제가 다른 데서 터져요. 제출을 받아서 처리하는 쪽에서 막는 게 맞아요.

## Q. 저장은 되는데 목록이 안 바뀌어요

저장한 값을 화면이 다시 안 읽은 거예요. 저장한 뒤 목록을 새로 불러오거나, 저장한 값을 목록 맨 앞에 넣어 주면 돼요. 새로고침하면 보인다면 저장은 잘 된 거예요. 목록이 꼬이는 문제는 [대시보드 데이터 구조 글](/posts/personal-dashboard-json-structure/)에 따로 적어 뒀어요.

## Q. 이미 두 줄로 저장된 건 어떻게 지워요

앱에 삭제 버튼이 있으면 그걸로 지우면 돼요. 없으면 데이터베이스에서 직접 지워야 하는데, 지우기 전에 같은 값이 몇 개인지부터 세어 보세요. 앞으로 또 생기지 않게 막는 게 먼저예요.

## Q. 폰에서만 두 번 저장돼요

엔터 대신 뜨는 "이동"이나 "완료" 버튼과 화면의 저장 버튼이 같이 눌리는 경우가 많아요. 또 네트워크가 느리면 버튼이 안 눌린 줄 알고 한 번 더 누르게 되고요. 저장 중 표시와 `disabled`가 이걸 막아 줘요.

## Q. 새로고침은 안 되는데 주소에 값이 붙어요

`preventDefault()`를 부르기 전에 이미 제출이 시작된 거예요. 핸들러가 폼에 제대로 붙어 있는지, `onSubmit`이 아니라 다른 곳에 붙어 있지는 않은지 확인해 보세요.

## 정리

엔터를 쳤을 때 새로고침되는 건 폼이 원래 서버로 값을 보내도록 만들어져 있어서예요. 제출을 받는 함수 첫 줄에 `event.preventDefault()`를 넣으면 페이지는 그대로 있고 값만 저장돼요.

두 번 저장되는 건 다른 문제예요. 저장이 두 곳에서 불리거나, 저장 중에 버튼이 안 막혀 있거나, 개발 모드에서 효과가 두 번 도는 경우예요. 저장 중 표시와 `disabled`, 함수 안의 잠금, 서버의 중복 확인 세 가지를 갖춰 두면 대부분 막혀요.

이 두 가지는 AI가 만든 폼에서 정말 자주 나와요. 프롬프트에 "제출 기본 동작을 끄고, 저장 중에는 버튼을 막고, 저장은 한 곳에서만" 이 세 마디를 넣어 두면 처음부터 덜 틀려요.

*2026년 12월 10일 기준으로 MDN의 submit 이벤트 문서, HTML 표준의 암묵적 제출 규정, React의 StrictMode 문서를 확인했어요.*

- [HTMLFormElement: submit event (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/submit_event)
- [`<form>` 요소 (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/form)
- [`<button>` 요소 (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button)
- [HTML 표준 4.10.22 폼 제출](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html)
- [StrictMode (React)](https://react.dev/reference/react/StrictMode)

*브라우저마다 엔터 처리 방식이 조금 다를 수 있어요. 이 글은 2026년 12월 10일 기준 자료로 작성했어요.*

<!-- SEO
- 대표 키워드: 엔터 누르면 새로고침, 폼 제출 새로고침, 저장 두 번, preventDefault
- 검색 의도: AI로 만든 입력 폼이 엔터를 치면 새로고침되거나 같은 값이 두 번 저장돼서 원인과 고치는 법을 찾는 바이브코딩 입문자
- 메타 디스크립션: AI로 만든 입력 폼에 항목을 쓰고 엔터를 쳤더니 화면이 새로 열리고 방금 쓴 값이 사라져요. 저장 버튼 한 번 눌렀는데 목록에 두 줄이 들어가기도 하고요. 폼의 기본 동작을 끄는 법과 중복 저장을 막는 법을 순서대로 정리했어요.
- 내부 링크: /posts/refresh-loses-data-save-location/, /posts/personal-dashboard-json-structure/
-->
