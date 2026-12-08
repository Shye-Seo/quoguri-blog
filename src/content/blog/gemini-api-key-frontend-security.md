---
title: 'AI가 만든 사이트, Gemini API 키 노출 안 되게 쓰는 2가지 방법'
description: 'AI한테 시킨 사이트에 Gemini API 키를 넣었는데, 배포하니 개발자 도구에 키가 그대로 보여요. 키를 숨기는 법은 없고, 키가 브라우저로 안 가게 만드는 두 가지를 AI한테 시키는 말과 함께 정리했어요. 무료 한도와 키가 샜을 때 대처도요.'
pubDate: 2026-12-08
category: tech
tags: ['Gemini API 키 노출', 'API 키 숨기기', '바이브코딩 보안', 'Firebase AI Logic', '무료 AI API']
featured: false
---

친구 몇 명이랑 같이 쓰려고 AI한테 요약 기능을 붙여 달라고 했어요. 구글 AI 스튜디오에서 무료 키를 받아 `.env.local`에 넣고 돌리니 잘 됐어요. 그런데 배포하고 나서 개발자 도구를 열어 보면 키가 그대로 보여요. 브라우저에서 나가는 요청은 전부 내 컴퓨터를 거치니까, 숨길 방법이 없어요.

"API 키 숨기는 법"으로 검색하면 base64로 인코딩하기, 변수 이름 바꾸기, Referer 제한 걸기가 나와요. 셋 다 진짜 숨기는 게 아니에요. 필요한 건 숨기는 기술이 아니라, 키가 브라우저로 아예 가지 않게 만드는 구조예요.

방법이 두 가지 있어요. 하나는 내 서버를 한 번 거치게 하는 것이고, 하나는 구글의 프록시에 맡기는 거예요. 둘 다 AI한테 말로 시킬 수 있어요.

[Supabase Auth로 만든 비공개 웹앱](/posts/supabase-auth-private-webapp-vercel/)이라면 두 방법 모두 그 로그인 뒤에 붙이면 돼요.

## 무슨 말인지 모르겠으면 이것만 보세요

API, 프론트엔드, 환경변수 같은 말이 계속 나와요. 처음이면 여기서 막히니까 다섯 개만 풀어서 적었어요.

| 용어 | 쉬운 말 |
| --- | --- |
| API 키 | 구글 같은 서비스에 "나야"라고 알려 주는 비밀번호예요. 이게 보이면 남이 내 쿼터로 AI를 써요. |
| 프론트엔드 | 눈에 보이는 화면 쪽이에요. 브라우저에서 도는 코드는 사용자가 다 볼 수 있어요. |
| 백엔드 | 화면 뒤에서 일하는 서버 쪽이에요. 여기 있는 값은 사용자가 못 봐요. |
| 환경변수(`.env`) | 코드에 직접 쓰지 않고 따로 빼 둔 설정값이에요. 비밀번호를 여기 넣어요. |
| 프록시 | 중간에서 대신 요청을 넘겨 주는 서버예요. 택배로 치면 집 앞 편의점 같은 거예요. |

쿼터는 "한 달에 몇 번까지 쓸 수 있다"는 한도예요. 토큰은 AI가 글을 읽고 쓰는 단위라, 토큰이 많을수록 돈도 시간도 더 들어요.

## AI한테 이렇게 말하면 키가 사라져요

AI가 만든 코드에 `NEXT_PUBLIC_GEMINI_API_KEY` 같은 이름이 보이면 이미 늦었어요. 이렇게 말하고 구조를 바꿔야 해요.

> 지금 브라우저에서 Gemini를 직접 부르고 있어서 API 키가 노출돼. 키를 `NEXT_PUBLIC_` 없이 서버에서만 읽게 바꿔줘. `app/api/chat/route.ts`를 만들고, 브라우저는 내 `/api/chat`만 부르게 해줘. 응답은 그대로 스트리밍으로 받고 싶어.

AI가 이상한 파일을 만들면 아래 코드를 보여 주고 "이 구조로 다시 해줘"라고 하면 돼요.

## 왜 숨기기가 안 통하나

브라우저에서 API를 부르면 그 요청에는 키가 들어 있어요. 주소 뒤에 붙든, 헤더에 넣든 브라우저가 보내는 순간 개발자 도구의 네트워크 탭에 남아요. 내 컴퓨터에서만 보이는 게 아니라, 사이트를 여는 사람 누구나 볼 수 있어요.

Next.js에서 `NEXT_PUBLIC_`을 붙인 환경변수는 빌드할 때 자바스크립트 안에 문자열로 박혀요. 빌드는 배포용 파일을 만드는 작업이고, 그 결과물을 번들이라고 불러요. 소스에서 변수로 보여도 번들 파일을 열면 값이 그대로 있어요.

base64는 암호화가 아니라 표현 방식만 바꾸는 거예요. 디코딩은 한 줄이면 돼요. 변수 이름을 `secretKeyXyz`로 바꿔도 네트워크 요청에는 영향이 없어요.

Referer 제한은 조금 나아 보이지만, 그 헤더는 브라우저가 붙여 주는 값이라 터미널에서 직접 요청하면 마음대로 바꿀 수 있어요.

```bash
curl https://generativelanguage.googleapis.com/... \
  -H "x-goog-api-key: 훔친키" \
  -H "Referer: https://내사이트.com"
```

키가 새면 내 프로젝트 쿼터가 먼저 타요. 무료 등급이라 돈이 안 나간다고 안심할 일이 아니에요. 쿼터가 바닥나면 내 앱이 멈추고, 유료 결제를 연결해 뒀다면 청구서가 따라와요.

2026년에 바뀐 것도 있어요. 5월 28일부터 AI 스튜디오에서 새로 만드는 키는 서비스 계정에 묶인 인증 키(auth key)로 만들어져요. 제한이 없는 예전 방식 키는 Gemini API가 요청을 거부해요. 키를 새로 만들었다면 콘솔에서 제한이 걸려 있는지 한 번 봐 두세요.

## 방법 1. 내 서버를 한 번 거치게 해요

브라우저는 내 API를 부르고, 내 API가 Gemini를 불러요. 키는 서버 환경변수에만 있고 브라우저로 나가지 않아요.

```text
브라우저 (키 없음)  →  /api/chat (키 있음)  →  Gemini API
```

Next.js 앱 라우터에서는 파일 하나로 끝나요. AI가 만든 프로젝트에 `app` 폴더가 있으면 이 방식이에요.

```ts
// app/api/chat/route.ts
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({}); // GEMINI_API_KEY 환경변수를 읽어요

export async function POST(request: Request) {
  const origin = request.headers.get('origin') ?? '';
  if (origin && !origin.endsWith('내도메인.com')) {
    return new Response('forbidden', { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { prompt?: unknown } | null;
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';

  if (!prompt || prompt.length > 2000) {
    return new Response('bad request', { status: 400 });
  }

  const interaction = await ai.interactions.create({
    model: process.env.GEMINI_MODEL ?? 'gemini-4-hydrogen',
    system_instruction: '한국어로 세 문장 안에 요약해요. 모르는 건 모른다고 답해요.',
    input: prompt,
    generation_config: { max_output_tokens: 512, temperature: 0.4 },
  });

  return Response.json({ text: interaction.output_text });
}
```

환경변수는 이렇게 넣어요. `.env.local`은 내 컴퓨터에서만 쓰는 설정 파일이에요.

```bash
# .env.local
GEMINI_API_KEY=발급받은키
GEMINI_MODEL=gemini-4-hydrogen
```

`NEXT_PUBLIC_`을 절대 붙이지 마세요. `NEXT_PUBLIC_`이 붙으면 브라우저로 나가도 된다는 뜻이 돼요. Vercel에서는 프로젝트 설정의 Environment Variables에 같은 이름으로 넣으면 돼요. 프리뷰 배포와 프로덕션 배포에 각각 넣는 걸 잊지 마세요.

모델 이름을 코드에 박지 않고 환경변수로 뺀 이유는, 무료 등급에 열려 있는 모델이 자주 바뀌기 때문이에요. 모델이 단종되면 코드를 고치지 말고 변수만 바꾸면 돼요.

### 프록시에 문지기를 세워요

키를 서버에 숨겼다고 끝이 아니에요. 내 API 주소를 알면 누구나 호출할 수 있어요. 그래서 문 앞에 세 가지를 걸어 둬요.

먼저 Origin을 확인해요. 다른 사이트에서 부르는 요청을 막아요. 위조할 수 있는 값이라 확실한 방어는 아니지만, 링크만 퍼뜨려서 남이 쓰는 일은 줄어요.

출력 토큰도 제한해요. `max_output_tokens`를 512처럼 작게 두면 한 번 호출로 나가는 비용과 시간이 묶여요.

호출 횟수는 따로 세요. 개인용이면 메모리 카운터로 충분해요.

```ts
const hits = new Map<string, { count: number; resetAt: number }>();

function allowed(key: string, limit = 20) {
  const now = Date.now();
  const row = hits.get(key);

  if (!row || row.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }

  row.count += 1;
  return row.count <= limit;
}
```

함수 인스턴스마다 메모리가 따로라서 서버리스에서는 이 카운터가 정확하지 않아요. 서버리스는 필요할 때만 서버를 띄우는 방식이라, 인스턴스가 새로 뜨면 0부터 다시 세거든요. 지인 몇 명이 쓰는 앱이면 이 정도로 충분하고, 공개 서비스라면 Upstash Redis나 Supabase 테이블에 카운터를 두세요.

### 응답을 스트리밍하고 싶다면

요약처럼 답이 긴 기능은 스트리밍으로 주면 기다리는 느낌이 확 줄어요. 스트리밍은 답을 한 번에 주지 않고 단어가 나오는 대로 조금씩 보내는 방식이에요. `interactions.create`에 `stream: true`를 주고, 브라우저로 흘려보내면 돼요.

```ts
const stream = await ai.interactions.create({
  model: process.env.GEMINI_MODEL ?? 'gemini-4-hydrogen',
  input: prompt,
  stream: true,
});

const encoder = new TextEncoder();
const readable = new ReadableStream({
  async start(controller) {
    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text') {
        controller.enqueue(encoder.encode(event.delta.text));
      }
    }
    controller.close();
  },
});

return new Response(readable, {
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});
```

스트리밍을 켜면 Vercel 함수의 실행 시간이 길어져요. 무료 플랜은 실행 시간 한도가 있으니 긴 답변은 토큰 수로 잘라 두세요.

## 방법 2. Firebase AI Logic에 맡겨요

서버를 직접 두기 싫거나, 앱스토어에 낼 앱이라면 이쪽이 편해요. 브라우저가 구글의 프록시 게이트웨이를 부르고, 게이트웨이가 내 프로젝트 키를 붙여서 Gemini로 넘겨요. 키는 구글 쪽에 남아 있어요.

여기에 App Check가 붙어요. 내가 배포한 앱에서 온 요청인지, 기기가 변조되지 않았는지 확인하고 아니면 거절해요. 웹에서는 reCAPTCHA Enterprise, iOS는 App Attest나 DeviceCheck, 안드로이드는 Play Integrity를 써요.

```ts
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';

const app = initializeApp({
  apiKey: 'Firebase 웹 API 키',
  projectId: '내-프로젝트',
  appId: '앱 ID',
});

initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider('reCAPTCHA 사이트 키'),
  isTokenAutoRefreshEnabled: true,
});

const model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), {
  model: 'gemini-4-hydrogen',
});

const result = await model.generateContent('이 문장을 세 줄로 요약해 줘: ...');
console.log(result.response.text());
```

여기서 헷갈리는 게 Firebase 웹 API 키예요. 이건 프로젝트를 식별하는 값이라 코드에 있어도 되는 키예요. 대신 Google Cloud 콘솔에서 이 키의 API 허용 목록에 Gemini API(Generative Language API)를 추가하면 안 돼요. 추가하는 순간 그 키가 Gemini를 부를 수 있게 되고, 공개된 키로 남용될 수 있어요. Firebase 문서도 이 조합을 하지 말라고 경고해요.

2026년 11월 2일부터 Firebase는 모든 프로젝트에 App Check를 자동으로 적용했어요. 로컬 개발에서는 디버그 토큰을 등록해야 하고, 배포할 때는 reCAPTCHA Enterprise 같은 실제 검증 수단을 붙여야 해요. App Check를 끄면 2027년 1월 21일에 다시 켜지고 그때는 끌 수 없어요.

토큰은 한 번 쓰면 사라지게 할 수도 있어요. Firebase는 2026년 5월부터 재전송 공격 방지를 지원해요. 누군가 요청을 가로채도 같은 토큰으로 다시 부를 수 없어요. AI 호출은 한 번에 비용이 붙으니 이 옵션을 켜 두는 게 좋아요.

## 어느 쪽을 고르나

| 상황 | 추천 | 이유 |
| --- | --- | --- |
| 내가 쓰는 대시보드, 지인 몇 명 | 서버 프록시 | 설정 10분, 키 관리가 한 곳 |
| 웹과 앱을 같이 배포 | Firebase AI Logic | App Check로 남용을 막고 키를 직접 관리하지 않아요 |
| 실시간 음성 대화 | 단명 토큰 | Live API 전용, 1회용에 30분 만료 |
| GitHub Pages 같은 정적 호스팅 | 서버 함수부터 | 프록시를 둘 곳이 없어요 |

표에 없는 경우도 있어요. 정적 사이트에서 굳이 브라우저가 직접 부르고 싶다면 Cloudflare Workers나 Netlify Functions에 프록시를 두면 돼요. 어차피 서버가 하나 필요한 거예요.

실시간 음성은 두 방법과 조금 달라요. Live API는 WebSocket으로 붙는데, 서버에서 단명 토큰(ephemeral token)을 만들어 브라우저에 넘기고 브라우저가 그 토큰으로 직접 연결해요. 토큰은 한 번 쓰면 끝나고 30분이 지나면 만료돼요. 이 방식은 Live API에만 쓸 수 있어서 텍스트 생성에는 안 통해요.

## 무료 등급으로 어디까지 되나

무료 등급은 결제를 연결하지 않고 쓸 수 있어요. 대신 한도가 프로젝트 단위로 걸려요. 분당 요청 수, 분당 토큰 수, 하루 요청 수 세 가지를 같이 봐요. 하루 한도는 태평양 시간 자정에 초기화돼요. 한국 시간으로는 오후 5시쯤이에요. 저녁에 갑자기 한도가 풀리는 이유가 이거예요.

데이터도 한 번 봐야 해요. 무료 등급으로 보낸 입력과 출력은 구글이 제품 개선에 쓸 수 있어요. 개인 메모나 고객 상담 내용처럼 남에게 보이면 안 되는 글은 무료 등급에 넣지 마세요. 유료 등급으로 올리면 학습에 쓰지 않아요.

무료 한도는 모델마다 달라요. 계정마다 실제로 받는 값은 AI 스튜디오의 사용 현황에서 확인하는 게 정확해요. 블로그 글에 적힌 숫자는 몇 달만 지나도 틀려요.

## 키가 이미 샜다면

순서대로 하면 돼요.

1. AI 스튜디오에서 그 키를 폐기하고 새 키를 만들어요.
2. Google Cloud에서 결제 알림과 쿼터 알림을 켜요.
3. 지난 며칠 사용량을 봐요. 내 앱이 안 쓰는 시간대에 호출이 찍혔는지 확인해요.
4. Git 히스토리에 키가 들어갔다면 파일만 지우는 걸로는 부족해요. 커밋 기록에 남아 있어서 `git filter-repo`로 지우거나 저장소를 새로 파는 게 안전해요.
5. GitHub에 공개 저장소로 올렸다면 secret scanning 알림이 왔는지 봐요. 공개 저장소에서 무엇이 보이는지는 [라이선스 없이 공개했을 때 글](/posts/github-public-repo-copyright/)에 정리해 뒀어요.

키를 지우고 새로 발급하는 데 걸리는 시간은 5분이에요. 그 전에 쿼터가 얼마나 나갔는지 확인하는 게 더 중요해요. 무료 등급이면 하루 한도 안에서 끝나지만, 유료로 연결돼 있으면 청구서를 봐야 해요.

## Q. 프론트에서 직접 호출하면 진짜 위험한가요?

내가 만든 앱을 나만 쓴다면 위험이 작아요. 문제는 공개했을 때예요. 공개 저장소에 키를 올리면 몇 분 안에 수집 봇이 긁어 가는 일이 흔하고, 배포한 사이트도 주소만 알면 누구나 열어 볼 수 있어요. 무료 키라도 쿼터가 남의 것이 되면 내 앱이 먼저 멈춰요.

## Q. 무료 등급으로 서비스해도 되나요?

취미 프로젝트나 지인용이면 괜찮아요. 다만 무료 등급은 데이터가 학습에 쓰일 수 있고, 한도가 갑자기 막히면 앱이 멈춰요. 돈을 받는 서비스라면 유료 등급으로 올리고, 사용자에게 AI가 답한다는 사실과 데이터 처리 방식을 알려 주세요.

## Q. 서버 프록시를 쓰면 느려지지 않나요?

한 번 더 거치는 시간은 국내에서 30ms 안쪽이에요. Gemini가 답을 만드는 시간이 수백 ms에서 몇 초라서 프록시를 거친다고 답이 늦게 보이지는 않아요. 오히려 서버에서 캐시를 두면 같은 질문은 더 빨라져요.

## Q. 바이브코딩으로 만들었는데 보안까지 챙겨야 하나요?

지인용이면 서버 프록시 하나만 붙여도 대부분의 사고는 막혀요. AI는 화면 만드는 데는 빠른데 키를 어디에 두는지는 자주 놓쳐요. 배포 전에 "브라우저 코드에 API 키가 들어간 데 있어?"라고 한 번 물어보고, `NEXT_PUBLIC_`이 붙은 이름이 있는지 눈으로 확인하는 것만으로도 충분해요.

## 정리

브라우저에 둔 키는 숨길 수 없어요. 그래서 선택지는 두 개예요. 키를 서버에 두고 브라우저는 내 API만 부르게 하거나, Firebase AI Logic에 맡겨서 키를 구글 쪽에 두고 App Check로 우리 앱인지 확인하거나.

혼자 쓰는 작은 앱이면 서버 프록시가 제일 빠르고, 배포할 앱이면 AI Logic이 관리할 게 적어요. 어느 쪽이든 키를 코드에 넣지 않고, 출력 토큰을 제한하고, 사용량 알림을 켜 두면 사고는 거의 막을 수 있어요.

*2026년 12월 8일 기준으로 Google AI Studio와 Firebase 문서, Google Gen AI SDK 저장소를 확인했어요.*

- [Using Gemini API keys (Google AI Studio)](https://aistudio.google.com/docs/api-key)
- [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Prevent Gemini API abuse with Firebase App Check](https://firebase.google.com/docs/ai-logic/app-check)
- [Google Gen AI SDK for JavaScript](https://github.com/googleapis/js-genai)

*무료 등급 한도와 모델 이름은 자주 바뀌어요. 이 글은 2026년 12월 8일 기준 문서로 확인해서 썼어요.*

<!-- SEO
- 대표 키워드: Gemini API 키 노출, API 키 숨기기, 바이브코딩 API 키
- 검색 의도: AI로 만든 웹앱이나 사이트에 Gemini API를 붙였는데 키가 브라우저에 노출돼서 안전하게 쓰는 방법을 검색하는 바이브코딩 입문자
- 메타 디스크립션: AI한테 시킨 사이트에 Gemini API 키를 넣었는데, 배포하니 개발자 도구에 키가 그대로 보여요. 키를 숨기는 법은 없고, 키가 브라우저로 안 가게 만드는 두 가지를 AI한테 시키는 말과 함께 정리했어요. 무료 한도와 키가 샜을 때 대처도요.
- 내부 링크: /posts/supabase-auth-private-webapp-vercel/, /posts/github-public-repo-copyright/
-->
