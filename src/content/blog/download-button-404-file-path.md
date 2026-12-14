---
title: 'PDF 다운로드 버튼이 404 뜰 때, 파일 위치와 경로부터 확인하는 법'
description: '포트폴리오에 PDF 내려받기 버튼을 달았는데 404가 뜨거나 빈 화면이 열려요. public 폴더에 파일을 넣는 규칙, 깃허브 페이지스 하위 경로에서 주소가 깨지는 이유, download 속성이 안 먹는 경우까지 순서대로 적었어요.'
pubDate: 2026-12-14
category: tech
tags: ['PDF 다운로드 404', '다운로드 버튼 오류', 'GitHub Pages 경로', 'public 폴더', 'download 속성']
featured: false
---

포트폴리오 사이트에 이력서 PDF를 내려받는 버튼을 달았어요. AI한테 부탁해서 금방 만들었어요. 내 컴퓨터에서 미리 보기로 열면 버튼을 눌렀을 때 PDF가 잘 열려요.

깃허브에 올리고 배포된 주소에서 눌렀더니 페이지를 찾을 수 없다는 화면이 나와요. 404예요. 파일은 분명히 있는데요.

이건 파일이 깨진 게 아니에요. 브라우저가 요청한 주소에 파일이 없다고 서버가 답한 거예요. 원인은 대개 셋 중 하나예요. 파일이 배포 결과물에 없거나, 주소에 폴더 이름이 빠졌거나, 주소의 대소문자가 달라요.

## 무슨 말인지 모르겠으면 이것만 보세요

| 용어 | 쉬운 말 |
| --- | --- |
| 404 | 서버가 "그 주소에 파일이 없어요"라고 답한 거예요. 권한 문제나 서버 고장과는 달라요. |
| public 폴더 | 빌드할 때 결과물에 그대로 복사되는 폴더예요. Vite, Astro, Next.js 모두 이름이 같아요. |
| 빌드 | 소스를 배포용 파일로 바꾸는 일이에요. 이때 public 안의 파일만 결과물에 들어가요. |
| 루트 경로 | `/files/a.pdf`처럼 사이트 맨 위부터 시작하는 주소예요. |
| 상대 경로 | `files/a.pdf`처럼 지금 페이지 위치부터 시작하는 주소예요. |
| base | 사이트를 하위 폴더에 올릴 때 주소 앞에 붙는 값이에요. 깃허브 페이지스의 `/저장소이름`이 그거예요. |
| download 속성 | 링크를 눌렀을 때 열지 말고 저장하라고 브라우저에 부탁하는 표시예요. |
| Content-Disposition | 서버가 "이 파일은 저장용이에요"라고 알려 주는 응답 헤더예요. |

## 먼저 눌러 보고, 주소창과 Network를 봐요

1. 버튼을 누르고 새로 열린 탭의 주소를 봐요. 주소에 `/public/`이 보이면 그게 원인이에요.
2. 저장소 이름이 빠졌는지 봐요. `내아이디.github.io/files/resume.pdf`처럼 열렸다면 하위 경로 문제예요.
3. 개발자도구를 열고 Network 탭에서 파일 이름으로 검색해요. 빨간 404가 뜨면 그 요청을 눌러 Request URL을 복사해요. Console에도 "Failed to load resource: 404"가 같이 떠요.
4. 복사한 주소를 주소창에 그대로 넣어 봐요. 여기서도 404면 서버에 파일이 없는 거고, 여기서 열리면 코드 쪽 경로가 틀린 거예요.

이 네 단계로 "파일이 없는 문제"와 "주소를 잘못 적은 문제"가 갈려요. 둘은 고치는 곳이 달라요.

| 증상 | 실제로 일어난 일 |
| --- | --- |
| 주소에 `/public/`이 들어 있음 | public은 폴더 이름일 뿐이라 주소에 안 들어가요. |
| 주소에 저장소 이름이 없음 | 깃허브 페이지스가 하위 폴더에서 찾다가 실패했어요. |
| 대소문자가 다름 | 서버가 다른 파일로 봐요. |
| 404 대신 이상한 화면이 열림 | 라우터가 모든 주소를 첫 화면으로 돌려 버렸어요. |
| PDF 대신 빈 화면 | 파일은 받았는데 내용이 깨졌거나, HTML을 PDF라고 받은 거예요. |

## 파일은 public 폴더에 넣어야 해요

Vite, Astro, Next.js는 public 폴더에 넣은 파일을 빌드할 때 결과물 맨 위로 그대로 복사해요. 그래서 `public/files/resume.pdf`는 배포 후 `/files/resume.pdf`가 돼요. 주소에 public이 들어가지 않아요.

```text
내 사이트/
  public/
    files/
      resume.pdf
  src/
    pages/
      index.astro
```

AI가 만들어 주는 코드에서 자주 보는 모양이에요.

```html
<!-- 이건 404가 나요 -->
<a href="/public/files/resume.pdf" download>이력서 내려받기</a>

<!-- 이게 맞아요 -->
<a href="/files/resume.pdf" download="이력서.pdf">이력서 내려받기</a>
```

`src` 폴더에 넣은 파일은 그냥 주소로 열리지 않아요. 빌드하면서 이름이 바뀌거나 다른 파일에 섞여요. 이미지처럼 import해서 쓰는 파일은 src에 두는 게 맞지만, 내려받기용 PDF는 public이 편해요.

## 왜 내 컴퓨터에서는 열리고 배포하면 안 열릴까요?

미리 보기 서버는 내 컴퓨터 폴더를 그대로 보여 줘요. 그래서 public에 없어도, 심지어 src에 있어도 열리는 경우가 있어요. 배포는 빌드 결과물만 올라가요. 내 컴퓨터에서 된다고 배포에서도 된다고 볼 수 없는 이유예요.

이 차이는 다른 오류에서도 똑같이 나와요. 고치다가 화면이 더 망가졌다면 [AI가 하나 고치다 다른 화면을 망쳤을 때](/posts/ai-change-undo-git/)처럼 되돌리는 쪽이 빠를 때도 있어요.

## 깃허브 페이지스에서만 주소가 깨지는 이유

깃허브 페이지스에 `내아이디.github.io/저장소이름/`으로 올렸다면, 사이트의 맨 위는 `내아이디.github.io`가 아니라 그 하위 폴더예요. 그래서 `/files/resume.pdf`라고 적으면 `내아이디.github.io/files/resume.pdf`를 찾아요. 저장소 폴더를 건너뛴 주소라서 404가 나요.

해결은 두 가지예요. 주소 앞에 저장소 이름을 직접 붙이거나, 빌드 도구한테 "내 사이트는 하위 폴더에 있어"라고 알려 주는 거예요. 두 번째가 오래 편해요.

```js
// astro.config.mjs
export default defineConfig({
  site: 'https://내아이디.github.io',
  base: '/저장소이름',
});
```

이렇게 base를 넣으면 파일 주소에 그 값이 앞에 붙어요. 코드에서는 `import.meta.env.BASE_URL`로 꺼내 써요.

```astro
<a href={`${import.meta.env.BASE_URL}files/resume.pdf`} download="이력서.pdf">
  이력서 내려받기
</a>
```

Astro 문서도 base를 쓰면 모든 정적 파일 주소에 그 값을 앞에 붙이라고 안내해요. 도구마다 적는 자리가 달라요.

| 도구 | 설정 파일 | 적는 값 |
| --- | --- | --- |
| Astro | `astro.config.mjs` | `base: '/저장소이름'` |
| Vite, React, Vue | `vite.config.js` | `base: '/저장소이름/'` |
| Next.js | `next.config.js` | `basePath: '/저장소이름'` |
| 순수 html | 없음 | href에 저장소 이름을 직접 써요 |

상대 경로로 피하는 방법도 있어요. `href="files/resume.pdf"`처럼 앞의 슬래시를 빼면 지금 페이지 위치를 기준으로 찾아요. 첫 화면에서는 잘 열려요. 그런데 `/about/`처럼 폴더 안에 있는 페이지에서는 `/about/files/resume.pdf`를 찾아서 또 404가 나요. 페이지마다 깊이가 다르면 상대 경로는 위험해요.

하위 주소 이야기는 [깃허브 블로그에 애드센스랑 쿠팡 링크 붙이기](/posts/github-blog-adsense-coupang/)에서도 다뤘어요. 그때는 robots.txt가 안 읽히는 문제였는데, 원리는 같아요. 사이트가 하위 폴더에 있다는 걸 잊으면 주소가 어긋나요.

## 파일 이름 때문에 404가 나기도 해요

- 대소문자: 내 맥에서는 `Resume.pdf`와 `resume.pdf`가 같은 파일이지만, 깃허브 페이지스는 리눅스라서 다른 파일로 봐요.
- 띄어쓰기: `my resume.pdf`는 주소에서 `my%20resume.pdf`가 돼요. 코드에 띄어쓰기 그대로 적으면 안 열려요.
- 한글: 브라우저가 알아서 바꿔 주지만, 링크를 복사해 붙이는 과정에서 깨지는 일이 있어요.
- `#`, `?`, `%`: 주소에서 특별한 뜻이 있는 글자예요. 파일 이름에 쓰면 주소가 잘려요.

영문 소문자와 하이픈으로 바꾸는 게 제일 안전해요. `resume-portfolio-2026.pdf`처럼요.

## 깃허브에 파일이 안 올라간 경우

파일은 내 컴퓨터에 있는데 저장소에는 없을 수 있어요. `.gitignore`에 `*.pdf`가 들어 있으면 커밋에서 조용히 빠져요. AI가 만든 프로젝트에 다운로드 폴더나 문서 폴더를 빼 두는 설정이 들어 있는 경우도 있어요.

```bash
git ls-files public/files
git check-ignore -v public/files/resume.pdf
```

첫 명령에 파일 이름이 안 보이면 저장소에 없는 거예요. 두 번째 명령이 무언가를 알려 주면 .gitignore에 걸린 거예요. 그 줄을 지우고 다시 올리면 돼요.

100MB가 넘는 파일은 깃허브가 푸시를 막아요. 50MB만 넘어도 경고가 나오고요. 큰 영상이나 PDF는 저장소 대신 릴리스에 첨부하는 편이 나아요. 깃허브 페이지스에 올라간 사이트 전체도 1GB를 넘기면 안 돼요.

## download 속성이 안 먹을 때

`download`는 같은 사이트 안의 파일에만 먹어요. 구글 드라이브나 다른 도메인에 있는 파일에 붙이면 브라우저가 무시하고 그 주소로 그냥 이동해요. 이건 MDN에도 적혀 있는 브라우저 규칙이에요.

| 상황 | 왜 그런가 | 대신 할 일 |
| --- | --- | --- |
| 다른 도메인 파일 | download는 같은 출처에서만 동작해요 | 서버가 Content-Disposition을 붙여 주거나 파일을 내 사이트로 옮겨요 |
| PDF가 새 탭에서 열림 | 브라우저가 PDF를 보여 주는 게 기본이에요 | 오류가 아니에요. 뷰어의 내려받기 버튼으로 저장해요 |
| 아이폰 사파리 | 저장 대신 미리보기가 열리는 경우가 있어요 | 길게 눌러 저장하는 방법을 안내해요 |
| 저장 이름이 안 바뀜 | 서버가 보낸 Content-Disposition이 우선해요 | 깃허브 페이지스에서는 헤더를 못 바꿔요. download에 원하는 이름을 적어요 |

버튼을 `<button onclick="window.open('/files/resume.pdf')">`로 만든 경우도 있어요. 이러면 팝업 차단에 걸리거나 주소가 엉뚱하게 붙어요. 내려받기는 링크로 만드는 게 제일 단순해요.

## 고친 뒤에도 예전 화면이 보일 때

배포가 끝나기 전에 열면 예전 파일을 봐요. Actions 탭에서 초록불을 확인하고, 시크릿 창에서 주소를 다시 열어 보세요. 브라우저가 404를 잠깐 기억하는 경우도 있어서 강력 새로고침(Ctrl+Shift+R, 맥은 Cmd+Shift+R)을 한 번 해요.

## AI한테 이렇게 말하면 돼요

> 내 사이트에서 PDF 내려받기 버튼이 404가 나. 파일은 `public/files/resume.pdf`에 있어. 1) 모든 페이지가 같이 쓰는 링크 부분을 찾아서 href를 `${import.meta.env.BASE_URL}files/resume.pdf`로 고쳐줘. base 설정이 없으면 `astro.config.mjs`에 base를 '/저장소이름'으로 넣어줘. 2) href에 `/public`이 들어간 곳을 전부 찾아서 지워줘. 3) 링크에 `download="이력서.pdf"`를 붙여줘. 4) 파일 이름에 대문자나 띄어쓰기가 있으면 소문자 하이픈으로 바꿔줘. 5) 고친 파일 목록과 왜 404가 났는지 한 줄로 알려줘.

Astro가 아니면 1번의 base 부분만 내 도구에 맞게 바꿔서 말하면 돼요. Vite는 `vite.config.js`, Next.js는 `next.config.js`예요.

## 그래도 안 되면 이 순서로

| 확인 | 통과 기준 |
| --- | --- |
| 주소에 `/public`이 없나 | 주소창에 public이 안 보여요 |
| 저장소 이름이 들어갔나 | 주소가 `내아이디.github.io/저장소이름/...`이에요 |
| 대소문자와 띄어쓰기가 같나 | 파일 이름과 글자까지 똑같아요 |
| 저장소에 파일이 있나 | `git ls-files public/files`에 보여요 |
| 배포가 끝났나 | Actions가 초록불이에요 |
| 다시 눌렀을 때 200인가 | Network 탭에서 상태가 200이에요 |

여섯 줄이 다 맞으면 파일은 열려요. 404는 대개 이 안에서 끝나요. 안 끝나면 200인데 화면이 깨지는 쪽이라, 그때는 파일 자체를 의심해야 해요.

*2026년 12월 14일 기준으로 MDN의 a 요소 문서, Vite와 Astro의 정적 파일 문서, 깃허브 페이지스 제한 문서를 확인했어요.*

- [a 요소의 download 속성 (MDN)](https://developer.mozilla.org/ko/docs/Web/HTML/Reference/Elements/a)
- [public 디렉터리 (Vite)](https://ko.vite.dev/guide/assets)
- [base 설정 (Astro 문서)](https://docs.astro.build/ko/reference/configuration-reference/)
- [Astro 사이트를 GitHub Pages에 배포하기 (Astro 문서)](https://docs.astro.build/ko/guides/deploy/github/)
- [GitHub Pages 제한 (GitHub 문서)](https://docs.github.com/ko/pages/getting-started-with-github-pages/github-pages-limits)
- [GitHub의 대용량 파일 정보 (GitHub 문서)](https://docs.github.com/ko/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- [네트워크 기능 참조 (Chrome DevTools)](https://developer.chrome.com/docs/devtools/network/reference?hl=ko)

*주소 규칙과 파일 크기 한도는 서비스 정책에 따라 바뀔 수 있어요. 이 글은 2026년 12월 14일 기준 자료로 작성했어요.*

<!-- SEO
- 대표 키워드: PDF 다운로드 404, 다운로드 버튼 오류, GitHub Pages 파일 경로
- 검색 의도: AI로 만든 사이트에 파일 내려받기 버튼을 달았는데 404나 열림 오류가 나서 원인과 고치는 법을 찾는 바이브코딩 입문자
- 메타 디스크립션: 포트폴리오에 PDF 내려받기 버튼을 달았는데 404가 뜨거나 빈 화면이 열려요. public 폴더에 파일을 넣는 규칙, 깃허브 페이지스 하위 경로에서 주소가 깨지는 이유, download 속성이 안 먹는 경우까지 순서대로 적었어요.
- 내부 링크: /posts/ai-change-undo-git/, /posts/github-blog-adsense-coupang/
-->
