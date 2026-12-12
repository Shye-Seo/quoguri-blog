# 쿼구리 (quoguri) 블로그

직접 만들어 보고 직접 써본 것만 쓰는 1인 블로그 — **테크·데스크테리어 · 뷰티 · 여행·디카 · 일상 · 웹 게임**. Astro 정적 사이트로 만들고 같은 저장소에서 게임 전시관까지 운영합니다.

- **라이브** <https://shye-seo.github.io/quoguri-blog/> · 목표 도메인 `quoguri.com`
- **스택** Astro 7 · MDX · TypeScript · GitHub Pages(자동 배포)
- **검증** `npm test` + `npm run verify` — 개인정보 노출·SEO 태그·robots·sitemap을 빌드 산출물에서 검사

## 한눈에

| 항목 | 내용 |
| --- | --- |
| 콘텐츠 | `src/content/blog/*.md`·`.mdx` 파일 하나가 글 하나, 파일명이 곧 주소 |
| 화면 | 홈(에디터픽·최신·인기) · lab(전체 기록 필터) · 글 · 카테고리 · 검색 · 소개 |
| 게임 | `/game/` 전시관 + `/play/` 미니 게임 허브 — 로그인 없이 플레이, 상태는 `localStorage` |
| 관리자 | `/admin/` — 글쓰기·대표 사진 업로드·소개/사이트 설정을 브라우저에서 GitHub 커밋으로 |
| 수익화 | 애드센스 슬롯, 쿠팡 파트너스 카드(공정위 문구 자동), GA4 — 설정값이 없으면 아무것도 그리지 않음 |
| SEO | 사이트맵·RSS·canonical·OG·JSON-LD(BlogPosting·FAQPage) 자동 생성 |

## 구조

```
src/
├─ content/blog/       글 (.md / .mdx) — frontmatter가 스키마로 검증됨
├─ content/pages/      about.json · site.json (관리자에서 편집)
├─ data/games.ts       게임 전시관 목록 (게임 하나 = 배열 한 칸)
├─ data/play.ts        미니 게임 허브 목록
├─ components/         Header · Footer · PostCard · FilterBar · AdSlot · CoupangCard · game/GamePreview
├─ layouts/            BaseLayout — head SEO·OG·광고 스크립트
├─ lib/                경로·날짜·글 목록, 리뷰 블록, 쿠팡 공시 문구
├─ pages/              홈·lab·글·카테고리·검색·소개·개인정보·RSS·robots·게임
├─ pages/admin/        관리자 화면 (noindex, robots 차단)
├─ admin/              관리자 로직 (github·frontmatter·markdown·seo·about·settings·images)
├─ scripts/            게임 로직·기록 필터 (프레임워크 없이 브라우저에서 실행)
└─ styles/             디자인 토큰(global.css) · 게임 화면(game.css)
public/game-assets/    게임 배경(jpg) · 캐릭터·소품 스프라이트(png)
scripts/               브랜드 자산 생성 · 게임 아트 가공 · 빌드 검증(verify-dist)
tests/                 관리자 모듈 · 소개 데이터 · 사이트 설정 · 리뷰 블록 · 사진 업로드
```

## 게임 전시관

| 주소 | 게임 | 특징 |
| --- | --- | --- |
| `/game/tangerine-rush/` | 쿼구리 귤 받기 | 60초 아케이드 — 받기·점프·대시, 황금귤 피버, 꼬마 악마 귤 대왕 보스전 |
| `/game/quoguri-snack-shop/` | 쿼구리 간식 가게 | 주문표대로 재료를 올리고 불 조절 타이밍을 맞추는 타이쿤 |
| `/play/outing/` | 쿼구리의 외출준비 | 100초 안에 방을 뒤져 소지품 다섯 개를 찾는 픽셀 방탈출 |
| `/play/potion/` | 쿼구리의 마법 시약 연구소 | 레시피대로 재료 세 개를 넣어 변신 도감 12종을 모으는 퍼즐 |
| `/play/snack/` | 몰래 귤까먹기 대작전 | 수업 중 몰래 귤을 까먹으며 선생님 눈치를 보는 잠입 게임 |

- 모든 게임은 **로그인 없이** 시작하고 모바일 터치와 PC 키보드를 함께 지원합니다. 서버로 보내는 값은 없습니다.
- 그림은 코드 도형이 아니라 `public/game-assets/`의 픽셀 스프라이트를 `drawImage`로 그립니다(`imageSmoothingEnabled = false`). 스프라이트가 없으면 도형으로 대신 그려 게임은 그대로 돕니다.
- 효과음·배경 음악은 Web Audio로 그 자리에서 합성합니다.
- 게임 하나를 추가하면 전시 페이지 카드·홈 미리보기·사이트맵·구조화 데이터가 함께 늘어납니다.

## 빌드와 배포 구조

```
글 작성(/admin 또는 .md) ─▶ GitHub Contents API 커밋 ─▶ main 푸시
                                    │
                        GitHub Actions (Astro build)
                                    │
                            GitHub Pages 정적 배포
```

- 매일 09:00(KST) 한 번 자동 재빌드해, 예약 발행(`pubDate` 미래) 글이 그때 올라옵니다.
- 배포 위치(하위 경로/도메인)는 `astro.config.mjs`의 base와 `rehypeBasePaths`가 함께 맞춰, 본문의 `/about/` 같은 루트 경로가 그대로 동작합니다.

## 실행

```bash
npm install
npm run dev          # http://localhost:4321/quoguri-blog/
npm run build        # dist/
npm test             # 관리자 모듈 테스트
npm run verify       # 빌드 검증 (개인정보·SEO·robots·sitemap)
```

## 도메인 연결 (quoguri.com)

지금은 `https://shye-seo.github.io/quoguri-blog/` 하위 경로에 올라가 있습니다. 도메인을 붙일 때는
코드를 고치지 않고 저장소 변수만 바꿉니다.

1. GitHub 저장소 **Settings → Pages → Custom domain** 에 `quoguri.com` 을 넣습니다.
2. DNS 에서 A 레코드 4개(`185.199.108.153`·`185.199.109.153`·`185.199.110.153`·`185.199.111.153`)와
   `www` CNAME(`shye-seo.github.io`)을 넣습니다.
3. **Settings → Secrets and variables → Actions → Variables** 에
   `SITE_URL = https://quoguri.com`, `BASE_PATH = /` 를 추가합니다.
4. 다시 배포하면 canonical·OG·사이트맵·robots.txt 가 모두 `quoguri.com` 기준으로 바뀝니다.
   (DNS 가 퍼진 뒤 **Enforce HTTPS** 를 켜면 인증서가 발급됩니다)

## 라이선스

콘텐츠와 코드 © 2026 쿼구리(quoguri). All rights reserved. 무단 복제·재배포·상업적 이용을 허용하지 않습니다.
동봉 폰트(Paperlogy·Galmuri·Pretendard)와 아이콘은 각 원 배포처의 라이선스를 따릅니다.
