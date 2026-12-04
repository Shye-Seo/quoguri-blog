# 게임 4·5번 — v5 시안 1:1 재구현

v5 시안 두 장(`browser/game-original-v5/4-postcard.jpg`, `5-market.jpg`)의 화면을
그대로 게임 화면으로 옮긴 작업 기록입니다. 1차 구현이 시안과 달라져(흰 HTML 카드·점선 배달 지점·
거대 카메라·고양이 손님·거대 말풍선) 화면을 처음부터 다시 맞췄습니다.

## 4번 · 제주 엽서 배달부 `/play/postcard/`

| 항목 | 처리 |
| --- | --- |
| 무대 | **시안 그림을 그대로 판으로 씁니다.** `scripts/original-games/build-postcard-stage.py` 가 시안을 1280×720 `public/game-assets/original/postcard/stage.jpg` 로 만들면서, 시안에 박혀 있던 HUD 판 세 개만 지웁니다(하늘 그라데이션 보간). 그래서 스쿠터·쿼카·`QUOGURI` 배달 상자·성산일출봉·돌하르방·`제주` 팻말이 시안과 픽셀 단위로 같습니다. |
| HUD | 시안과 같은 자리(960×600 기준)에 다시 그립니다 — 좌상단 `남은 거리`(8,14,152×86), 그 아래 `귤 ×n`(8,108,144×64), 우상단 `엽서 n/5` 우표 칸(726,12,222×98). 흰 반투명 카드가 아니라 크림 `#FCF2DC` + 진갈색 3px + 모서리 분홍 실밥 + 3px 딱 떨어지는 그림자(`src/scripts/game-pixel-ui.js` 의 `hudBoard`). |
| 지금 든 엽서 | 시안 속 초록 배달 상자 위에 꽂힌 모양. 카드를 그린 뒤 상자 실루엣(`CRATE_HULL`) 안쪽을 무대 판으로 다시 덮어 아래쪽이 상자에 가려집니다. |
| 우체통 | 도로 오른쪽에서 다가오고, 머리 위 우표 칸에 `받고 싶은 엽서`가 붙습니다. 지금 든 엽서와 그림이 같고 코앞일 때 우표 칸이 초록으로 빛나며 옆에 `건네!` 칩이 뜹니다. Space·클릭으로 건네면 도장, 아니면 반송. **점선 배달 지점 오버레이는 없습니다.** |
| 우체통이 스쿠터를 지날 때 | 시안 그림 속 스쿠터 실루엣(`RIDER_HULL`)을 클립으로 잘라 무대 판을 다시 그려, 우체통이 스쿠터 **뒤로** 지나가게 합니다. |
| 스쿠터 | 시안 그림에 들어 있어 움직이지 않습니다(1~3번 게임과 같은 고정 판 방식). 움직이는 것은 우체통·귤·갈매기·먼지뿐입니다. |

점수: 배달 1,000점 · 완벽 배달 +400 · 귤 +150. 78초 동안 엽서 5장 중 3장 이상이면 성공.

## 5번 · 빈티지 마켓 흥정왕 `/play/market/`

| 항목 | 처리 |
| --- | --- |
| 무대 | `public/game-assets/original/market/bg.jpg`(시안에서 인물·소품을 뺀 판) + 시안에서 잘라 낸 스프라이트. 손님이 들어오고 나가야 해서 인물은 판에 굽지 않았습니다. |
| 소품 배치 | 시안 자리 그대로 카운터 위 왼쪽부터 카메라(404) · 책(480) · 찻잔(575) · 밀짚모자(655), 바닥선 y=406. 네 가지 중 손님이 집어 든 물건만 5px 떠오르고 노란 화살표가 가리킵니다. |
| 점원·손님 | 베레모+앞치마 쿼카(회원, x=476), 꽃 원피스+가방 토끼 손님 뒷모습(x=300, 발 y=578). 쿼카는 카운터 앞선(y≈410) 아래를 클립해 카운터 뒤에 선 것처럼 보이게 했습니다. |
| HUD | 좌상단 `흥정 n/3` 한 판, 우하단 `₩값 + 초록 수락 / 살구 거절` 판(698,458,248×124) 하나. 그 판 안에 물건 이름·감정가·인내심 하트가 작게 들어가고, 손님 한마디는 머리 위 작은 픽셀 말풍선으로만 띄웁니다. **거대 카메라·거대 흰 말풍선·거대 HTML 카드는 없습니다.** |
| 입력 | 판 위 단추 클릭(캔버스 히트 테스트) · `Space` 수락 · `X` 거절 · 화면 아래 단추. |

점수: 흥정으로 판 값의 합계, 감정가 대비 95% 이상이면 완벽한 흥정.
손님 6명 안에 3건을 성사시키면 성공.

## 검수 도구

```bash
python3 scripts/original-games/build-postcard-stage.py   # 4번 무대 판 다시 만들기
python3 scripts/original-games/shoot45.py                # 실제 플레이 + 스크린샷 + 콘솔 오류
python3 scripts/original-games/flow45.py                 # 시작·일시정지·결과 패널·소리까지
python3 scripts/original-games/compare-v5.py             # browser/compare-v5-45.png (시안 vs 플레이)
```

`shoot45.py` 는 우체통이 코앞일 때 실제로 건네 도장이 찍히는지, 멀 때 건네면 반송되는지,
마켓에서 거절하면 값이 오르고 인내심이 줄며 수락하면 매출이 오르는지까지 확인합니다.
`flow45.py` 는 78초 종료·3건 성사 결과 패널과 소리 단추 상태를 확인합니다.

## 코드 위치

- `src/scripts/game-pixel-ui.js` — 이 두 게임이 쓰는 크림 도트 판(`hudBoard`)·단추(`hudButton`)·
  우표 칸(`stampCard`)·작은 말풍선(`miniBubble`). 1~3번이 쓰는 `src/scripts/games/v5-kit.js` 의
  `creamCard` 와 역할이 겹치므로, 나중에 하나로 합칠 수 있습니다.
- `src/scripts/games/postcard-game.js`, `src/scripts/games/market-game.js` — 게임 로직·그리기.
- `src/pages/play/postcard.astro`, `src/pages/play/market.astro` — HUD 를 캔버스로 옮겨서
  HTML 쪽에는 시작·일시정지·결과 패널과 화면 아래 단추만 남겼습니다.

## 남은 차이 (알고 있는 것)

- 5번 무대 판(`bg.jpg`)은 시안을 다시 그린 판이라 카운터가 시안보다 20~30px 낮고, 시안 오른쪽
  `GOOD THINGS` 칠판과 화분 자리가 조금 다릅니다. 인물이 들어오고 나가야 해서 판에 굽지 않았습니다.
- 5번 소품은 시안에서 잘라 낸 그림이라 밀짚모자의 꽃이 리본으로, 책 세 권의 각도가 조금 다릅니다.
- 4번은 시안 그림을 그대로 쓰므로 스쿠터가 움직이지 않습니다(1~3번과 같은 방식).
- 게임 화면 비율이 960×600(16:10)이라 16:9 시안·무대 판은 좌우로 5%씩 잘려 그려집니다
  (1~3번 게임과 같은 방식). `browser/compare-v5-45.png` 도 같은 방식으로 잘라 비교했습니다.
- `public/game-assets/original/postcard/bg.jpg`·`scooter.png`, `market/cat-customer.png`·
  `item-vase|radio|runner|bowls.png` 는 이번 구현에서 쓰지 않습니다(지우지 않고 남겨 둠).

## 허브 등록 — 미니 게임 5종

`src/data/play.ts` 에 `shutter` · `teahouse` · `packing` · `postcard` · `market` 다섯 개를 추가해
`/play/` 허브와 `/game/` 전시관 상단 띠가 같은 목록을 그리도록 했습니다(기존 `outing` · `potion` ·
`snack` 유지, 합계 10종).

| 게임 | 카드 썸네일 |
| --- | --- |
| 📸 빈티지 디카 셔터찬스 | `game-assets/original/shutter/thumb.jpg` |
| 🍵 쿼구리의 심야 찻집 | `game-assets/original/teahouse/thumb.jpg` |
| 🧳 캐리어 테트리스 | `game-assets/original/packing/thumb.jpg` |
| 📮 제주 엽서 배달부 | `game-assets/original/postcard/thumb.jpg` (실제 플레이 화면을 600×375 로 줄여 저장) |
| 🧺 빈티지 마켓 흥정왕 | `game-assets/original/market/thumb.jpg` (실제 플레이 화면을 600×375 로 줄여 저장) |

카드 문구는 각 게임 페이지의 머리말과 맞췄습니다(셔터찬스는 갈매기·물고기·돛단배·풍선·나비 다섯
피사체, 심야 찻집은 손님 둘과 2분, 캐리어 테트리스는 90초·6×4 칸, 엽서 배달부는 우체통 여섯 곳에
엽서 다섯 장, 흥정왕은 손님 여섯 명 안에 세 건). 게임이 열 종이 되어 `/play/`·`/game/`·홈의
"다섯 종" 문구는 숫자를 세지 않는 표현으로 고쳤고, 홈과 전시관 상단 띠의 개수는
`newGames.length` 를 그대로 씁니다.
