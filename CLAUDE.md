# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 언어 규칙

- **진행 내용(작업 중 안내 문구 포함)과 답변은 항상 한글로** 합니다. 영어로 쓰지 말 것. 코드 주석·커밋 메시지·문서도 한글, 변수명·함수명만 영어.

## 프로젝트 개요

"신혼여행지" — 신혼여행 후보지를 목록으로 보여주고, 각 여행지를 누르면 지도 기반 상세 일정 페이지로 들어가는 정적 웹사이트. 프레임워크·패키지 매니저·서버 없이 순수 HTML/CSS/JS로 만들며, 정적 호스팅에 올려 URL로 접근합니다.

## 디렉터리 구조

```
honeymoon/
├─ index.html                  메인: 신혼여행지 후보 목록 (여행지 A, B, C…)
├─ CLAUDE.md
└─ trips/
   └─ eastern-europe/          여행지 A: 동유럽 9박 11일 (2027.03.15–25)
      ├─ index.src.html        편집용 소스 (데이터 자리표시자 포함) ← 여기를 수정
      ├─ index.html            빌드 결과물 (직접 수정 금지)
      ├─ build.js              빌드 스크립트
      ├─ data/                 region.json(지도 경계, 빌드 입력) · countries-50m.json(원본)
      └─ img/                  spots.json(사진 메타, 빌드 입력) · credits.json · spots/*.jpg · 도시 대표 사진
   └─ sydney-newzealand/       여행지 B: 시드니 & 뉴질랜드 10박 12일 (2027.03.15–26)
      ├─ index.src.html · index.html · build.js   (동유럽과 같은 구성)
      ├─ data/region.json      호주·남섬(SI)·북섬(NI) 경계 (tools/extract-region.js로 생성)
      ├─ img/spots.json · img/spots/*.jpg          (tools/fetch-photos.js로 수집)
      └─ tools/                extract-region.js · fetch-photos.js
   └─ newyork-cancun/          여행지 C: 뉴욕 2박 + 칸쿤 6박 (2027.03.15–24, 목록 순서는 총경비순이라 현재 A)
      ├─ 시드니 페이지와 같은 구성. 국가 코드 US·MX, 통화 US$·MX$
      ├─ 칸쿤 숙소는 중간 등급 올인클루시브 시크릿 더 바인 1곳(RESORTS), 숙박비는 STAY_TIERS로 합계에 더함
      ├─ 경유지 두 버전: 헤더 셀렉트박스(뉴욕 경유 / LA 경유)로 index.html ↔ la.html을 바꿔 엽니다(경비·3월 확인 보기는 #해시로 유지). 메인 목록에는 뉴욕(index.html) 하나만 둠
      ├─ variants/ny.js · variants/la.js   경유 도시 데이터(TRIP·FLIGHT_PLAN·CITY·CITY_PLACES·CITY_LEGS·BIG·FLIGHTS·CITY_DAYS·RETURN_DAYS·CITY_CHECKS·CITY_SOURCES·INOUT·COSTS·AIR_KRW)
      │    build.js가 index.src.html의 `/*CITY*/` 줄에 넣고, 헤더의 `{{키}}`는 그 파일 TRIP 값으로 채워 index.html·la.html 두 개를 만듦
      └─ 칸쿤 데이터(CANCUN_PLACES, 칸쿤 LEGS·DAYS 4–8·CHECKS, RESORTS)는 index.src.html에 있고 두 버전이 함께 씀. 관광지 id는 버전끼리 겹치지 않게(사진 파일이 id 기준)
```

- 여행지 B는 동유럽 페이지를 복제한 구조입니다. 국가 코드만 AU·SI·NI로 바뀌었고, 여행지에 고정되던 값(지도 범위, 큰 동선, IN/OUT 표, 총정리 머리말)은 데이터 영역의 `TRIP`, `BIG_ROUTE`, `FLIGHTS`, `INOUT`, `FX`, `AIR_KRW` 상수로 뺐습니다. 경비 합계는 원화(만 원) 기준입니다.
- 사진 수집: 여행지 폴더에서 `node tools/fetch-photos.js` 실행. Wikimedia 요청 과다(429)를 피하려고 요청 간격 1.1초를 두고, 중간에 끊겨도 `img/spots.next.json`부터 이어받습니다. 완료되면 `img/spots.json`이 교체되며, 그 뒤 `node build.js`로 다시 빌드해야 페이지에 반영됩니다.

## 빌드·실행

- 여행지 페이지 빌드: `trips/<여행지>/`에서 `node build.js` → `index.src.html`의 `const REGION = /*REGION*/null;`, `const SPOT_PHOTOS = /*CREDITS*/{};` 줄에 `data/region.json`, `img/spots.json`을 한 줄 JSON으로 넣고, 문서 골격(doctype·head)으로 감싸 `index.html`을 만듭니다. 소스를 고친 뒤에는 반드시 다시 빌드할 것.
- 린트·테스트는 없습니다.
- 실행: 루트 `index.html`을 브라우저로 직접 열거나, 루트에서 `python -m http.server 8000`을 실행한 뒤 접속합니다. 편집기 미리보기처럼 스크립트를 실행하지 않는 뷰어에서는 코드가 텍스트로 보이니 실제 브라우저로 열 것.

## 메인 목록 (`index.html`)

- 인라인 스크립트의 `TRIPS` 배열이 목록 데이터입니다. 화면에는 2인 총경비 상한(경유지 버전이 여럿이면 가장 비싼 버전) 내림차순으로 정렬해 보여 주고, 그 순서대로 "여행지 A, B, C…" 라벨이 자동으로 붙습니다(`maxTotal`, `letterOf`). 머리 제목은 "Honeymoon List".
- 새 여행지 추가 순서: `trips/<새 폴더>/`에 페이지 만들기 → `TRIPS`에 `href`, `title`, `dates`, `route`, `inout`, `countries`(code·name·nights), `cover`(사진·작가·라이선스·출처), `total`(2인 총경비 계산 재료: `air` 1인 항공권 [최소, 최대] 만 원 + `rows` 1인 경비 행별 통화 금액 — 여행지 페이지 COSTS와 같은 행 구분. `range`는 그때 환율로 자동 계산해 페이지 경비 표의 "2인 합산"과 같아짐) 항목 추가. 페이지 경비를 바꾸면 `total`도 함께 고칠 것. 국가 색 칩·막대는 국가 코드별 CSS(`.chip.CZ`, `.bar i.CZ` 등)를 쓰므로, 새 국가 코드는 CSS에도 추가할 것.
- 데이터 문자열은 모두 `escapeHtml()`로 이스케이프한 뒤 삽입합니다.

## 여행지 페이지 (`trips/eastern-europe/index.src.html`)

- 단일 HTML 파일: 왼쪽 버튼 레일 · 가운데 Leaflet 지도(CDN) · 오른쪽 상세 패널. 모바일(≤820px)에서는 패널이 바텀시트로 바뀝니다.
- 데이터 상수 `COUNTRIES`, `PLACES`, `LEGS`, `DAYS`, `CHECKS`, `COSTS`로 지도와 패널을 그립니다. 상태는 `state`({country, place, spot, view})이고 `selectCountry`/`selectPlace`/`selectSpot`/`showView` → `render*()` + `applyMap()` 흐름입니다.
- 패널 클릭은 `#panel-in`에 이벤트 위임(`data-place`, `data-country`, `data-spot`, `data-back`, `data-gal`)으로 처리합니다. 새 버튼도 data 속성 방식을 따를 것.
- 출력 문자열은 `esc()`로 이스케이프합니다.
- 헤더의 `← 신혼여행지 목록` 링크는 `../../index.html`로 메인에 돌아갑니다. 폴더 깊이를 바꾸면 이 경로도 고칠 것.
- 사진 경로(`img/spots/...`)는 이 폴더 기준 상대 경로입니다.

## 공유 메모 (`memo.js`)

- 둘이 함께 보는 메모. 루트 `memo.js` 하나를 각 여행지 페이지 끝에서 `<script src="../../memo.js?v=배포번호">`로 불러옵니다(`stamp-version.js`가 v를 갱신).
- 저장소는 Firebase Firestore(프로젝트 `honeymoon-9f88a`) REST API. 공유 코드 하나 = 문서 `rooms/{코드}` 하나에 사이트 전체 메모를 `notes.<키>` = {text, at, by}로 저장합니다. by는 마지막 수정자(기기에서 [내 이름]으로 정한 이름, 없으면 "아이폰 Safari"처럼 기기·브라우저). IP는 쓰지 않습니다. 같은 문서에 예산 계산기 값(`notes.budget_<키>`)도 들어 있으며, 메모 목록·요약은 `trip_`·`place_` 키만 셉니다. 보안 규칙은 Firebase 콘솔에 있고(문서 id 20자 이상일 때만 get·create·update, 목록·삭제 금지), API 키는 쓰지 않습니다.
- **공유 코드는 저장소·문서·커밋에 절대 적지 말 것** (공개 저장소). 기기마다 메모 칸에서 한 번 입력하면 localStorage(`honeymoon:memo:code`)에 기억합니다.
- 페이지는 `<div data-memo="키" data-memo-title="제목"></div>` 자리만 그리면 memo.js가 채웁니다. 키: 여행지 메모 `trip_<폴더>`, 관광지 메모 `place_<폴더>_<관광지id>` (영문·숫자·_만, 하이픈은 _로). 뉴욕·LA 경유 버전은 같은 폴더라 메모를 공유합니다.
- **접속 시 공유 코드 입력 창**: 코드가 없는 기기는 어느 페이지든 열 때 화면 가운데에 **공유 코드 + 이름(닉네임)** 입력 창(`.memo-ask`)을 띄움(둘 다 필수: 비어 있거나 공백뿐이면 오류 메시지, 코드는 20자 이상, 이름은 20자까지 — `HoneyMemo.joinError`). 메모 칸·메인 메모 모아보기의 코드 입력 폼도 같은 검사. 입력한 이름은 마지막 수정자(`by`)로 쓰임. [나중에]는 이번 접속(sessionStorage `honeymoon:memo:skip`) 동안만 닫고, 코드를 넣으면(어느 입력 칸이든) 사라지며 이 기기에 기억.
- 다른 기기 변경은 20초마다·앱이 다시 앞으로 나올 때 가져오고, 쓰는 중인 칸은 덮어쓰지 않습니다. 오프라인이면 기기에 임시 저장 후 재전송.
- **새 메모 알림(앱 안)**: 이 기기에서 본 메모의 수정 시각을 localStorage(`honeymoon:memo:seen`)에 기억하고, 그보다 새 `trip_`·`place_` 메모가 있으면 화면 아래 알림 띠(`.memo-toast`, [보기] → 그 메모 / 메인 메모 모아보기)와 메인 ☰ 버튼 빨간 점·모아보기 "새 글" 표시. 처음 공유 코드를 넣은 기기는 지금 있는 메모를 모두 읽은 것으로 시작. 이 기기에서 쓰거나 그 메모 화면을 열어 두면 읽음, [모두 읽음으로 표시] 있음. 앱을 열어 둔 동안(20초 간격)·다시 열 때만 알리며 폰 푸시는 아님(푸시는 Firebase FCM + Cloud Functions 결제 요금제가 필요해 보류). 예산 계산기(경비) 수정 알림은 아래 예산 계산기 항목 참고.
- 아티팩트에 게시할 때 `memo.js`도 함께 올릴 것.

## 환율 자동 갱신 (`fx.js`)

- 루트 `fx.js`가 모든 페이지의 환율(원 / 외화 1단위: USD·EUR·AUD·NZD·CZK·HUF·MXN)을 관리합니다. **페이지 본문 스크립트보다 먼저** `<script src="…/fx.js?v=배포번호">`로 불러올 것(여행지는 `../../fx.js`). 빠지면 페이지 전체가 멈춥니다.
- 무료 API open.er-api.com(하루 1번 갱신, 미국 달러 기준 교차 계산)에서 받아 기기에 저장(`honeymoon:fx`)하고 다음 갱신 시각이 지나면 다시 받음. 실패하면 jsDelivr currency-api → 저장값 → fx.js 안의 기본값(2026.12.02 은행 매매기준율) 순.
- **원화 고정 항목**: 항공권과 숙박(호텔·칸쿤 리조트)은 선결제라 환율과 무관하게 원화로 고정(행 값 `{ MAN: n }`, 리조트는 US$1=1,340원으로 환산해 고정). 식비·투어·입장료·교통·렌터카 등은 현지 통화 금액으로 두고 환율 적용.
- 페이지는 `const FX_KRW = HoneyFX.rates`(같은 객체가 바뀜)를 쓰고, 경비는 통화별 금액으로 적어 `HoneyFX.man({ USD: 350, MAN: 54 })`(MAN = 이미 만 원)로 만 원 환산합니다. 그래서 경비 행 세 번째 값은 `{ AUD: 450, NZD: 1050 }` 같은 객체(동유럽은 유로 숫자). 통화 문구(`money` getter)·`BUDGET.rows`(getter)·칸쿤 리조트(`stayTiers()`)는 늘 그때 값.
- 갱신 시각 표시: `HoneyFX.note()`(경비 표 아래, "2026.12.03 09:02(한국 시간) 국제 시세 · 매일 자동 갱신"), `HoneyFX.short()`(메인 머리말·비교표, "환율 12/3 09:02 기준 자동 반영"). `data-fx-note`(짧은 문구는 `="short"`) 자리는 표시만 바뀔 때 fx.js가 직접 고칩니다.
- 새 환율이 들어오면 `HoneyFX.onUpdate`로 여행지 페이지는 지금 화면을 다시 그리고(메모·계산기 입력 중이면 문구만), 메인은 총경비·순서를 다시 계산합니다.
- 아티팩트에 게시할 때 `fx.js`도 함께 올릴 것.

## 예산 계산기 (`budget.js`) · 후보지 비교표 · 메모 요약

- **예산 계산기**: 루트 `budget.js`를 각 여행지 페이지 끝에서 불러오고(`?v=` 배포 번호), 경비·동선 화면의 `<div data-budget="키">` 자리를 채웁니다. 기본값은 각 페이지의 `const BUDGET = { air: [최소, 최대], rows: [{label, man}] }`(1인 · 만 원, COSTS에서 만듦 — 동유럽은 유로를 원화로 환산, 뉴욕·칸쿤은 STAY_TIERS 포함). 경비를 고치면 BUDGET도 맞는지 확인.
  - 바꾼 항목만 저장(`{ air|null, rows:[n|null…], reserve }`, 손대지 않은 항목은 계속 환율을 따라감). 공유 코드가 있으면 메모와 같은 문서의 `notes.budget_<키>`(text = 그 JSON, `''` = 기본값)로 함께 보고, 없으면 기기 localStorage(`honeymoon:budget:<키>`)에만. memo.js의 `HoneyMemo.get/set`을 쓰므로 여행지 페이지에서 memo.js를 budget.js보다 먼저 불러올 것.
  - **메인 반영**: 메인도 `budget.js`를 불러와(memo.js 다음) `HoneyBudget.peek(키, air, rows)`로, 계산기에서 바꾼 값이 있으면 카드·비교표의 **2인 총경비 자체를 수정된 경비로** 보여 줌(별도 문구 없음, 순서·"가장 저렴"도 그 값 기준). 항공권을 바꿨으면 한 값(`약 N만 원`), 안 바꿨으면 예상 범위 양끝에 바꾼 경비·예비비를 반영. 바꾼 값이 없거나 [기본값으로]로 되돌리면 기본 계산. `TRIPS[].total[]`에 `budget`(= 그 페이지 `data-budget` 키: `sydney_newzealand`·`eastern_europe`·`newyork_cancun_뉴욕`·`newyork_cancun_LA`)를 적고, `air`·`rows`는 페이지 BUDGET과 같은 순서·개수로 맞출 것. 다른 기기 변경·여행지 페이지에서 돌아왔을 때(pageshow·visibilitychange·메모 갱신) 바뀐 때만 다시 그림.
  - **경비 수정 알림**: 계산기를 공유 중일 때 상대가 고치면(`notes.budget_<키>`의 title = 여행지 이름) 메모처럼 알림 띠 "경비 수정 · 시드니 & 뉴질랜드 예산 계산기 (수정자, 시각)"와 메인 ☰ 빨간 점. [보기]는 그 여행지 페이지의 경비 화면 계산기로 이동·강조(`#budget=키`). 그 계산기를 보고 있거나 내가 고친 건 읽음 처리.
  - [기본값으로]는 화면 안 확인 칸(`.bg-ask`, 브라우저 confirm은 아티팩트 iframe에서 막혀 쓰지 않음) 후 전부 지움(공유 중이면 상대에게도 적용). [이전값으로]는 이 기기에서 한 변경을 한 단계씩 되돌림(최대 30단계, `honeymoon:budget:hist:<키>`, 1.5초 안 연속 입력은 한 단계).
- **후보지 비교표**: 메인 `TRIPS[].compare`(flight · weather · pace[low|high, 라벨, 설명] · style · pros · cons)로 표를 그립니다(`renderCompare()`가 HTML 문자열 반환). 총경비·일정은 total·dates에서 자동. 새 여행지에도 compare를 채울 것.
- **메인 메뉴**: 오른쪽 위 ☰ 버튼(`#menu-btn`) → 오른쪽 세로 메뉴(`#drawer`) → 항목을 누르면 팝업(`#mpop`, 모바일은 아래 시트). 항목: 후보지 한눈에 비교(`renderCompare`), 메모 모아보기(`renderMemos`: memo.js의 `window.HoneyMemo`로 여행지별·최근순 목록, 공유 코드가 없으면 입력 칸). 새 항목은 `data-pop` 버튼 + `openPop` 분기로 추가.
- **메모 바로가기**: 여행지 페이지 주소에 `#memo=키`를 붙이면 memo.js가 그 화면(전체 일정 또는 관광지)을 열고 메모 칸으로 스크롤·강조합니다. 이 페이지에 없는 관광지면(뉴욕↔LA) 경유지 선택의 다른 페이지로 한 번 넘깁니다. 메모에는 자리 이름(title)도 저장해 목록에 표시합니다.
- **메모 요약**: 메인도 `memo.js`를 불러와 카드의 `<div data-memo-sum="여행지키">`에 "메모 n개 · 최근 시각 · 수정자"를 표시(공유 코드를 넣은 기기에서만).
- 아티팩트에 게시할 때 `memo.js`, `budget.js`, `fx.js`도 함께 올릴 것.

## 디자인 ("루트 보드" + 선셋 로즈 테마)

- **현재 테마는 "선셋 로즈"**: 크림 바탕, 로즈 포인트(`--accent`), 명조 제목(Noto Serif KR), 국가 색은 피치·라군·핑크. 원본은 `tools/theme-rose.css`이고, `node tools/apply-theme.js`가 메인 `index.html`과 각 여행지 `index.src.html`의 `<style>` 끝(`/* THEME:START */`~`/* THEME:END */`)에 같은 내용을 넣습니다(여러 번 실행해도 안전, 그 뒤 여행지 빌드). 색·모양을 바꿀 때는 이 파일을 고치고 다시 실행할 것. 아래 기본 토큰은 그 밑바탕입니다.

- 밝은 회색 바탕(`--bg`)에 흰 카드, 초록 포인트(`--accent`), 국가 색 체코 `--cz`(주황) · 오스트리아 `--at`(파랑) · 헝가리 `--hu`(보라)와 각 `-bg`/`-ink` 배지 색을 씁니다. 다크모드 토큰도 함께 정의되어 있습니다.
- 메인 `index.html`과 여행지 페이지는 같은 토큰 값을 각자 갖고 있으니, 색을 바꿀 때는 양쪽을 함께 수정할 것.

## 배포

**배포 순서 (반드시 지킬 것)**: 수정 → 빌드 → ① claude.ai 아티팩트(테스트 페이지)에 자동 게시 → 사용자에게 링크와 변경 내용을 보고하고 컨펌 대기 → ② 사용자가 컨펌하면 `deploy.ps1`로 GitHub Pages(실서비스)에 배포. 컨펌 없이 GitHub에 푸시하지 말 것. 사용자가 **"전체배포"** 라고 하면 컨펌을 받은 것으로 보고 아티팩트와 GitHub에 같은 배포 번호로 함께 배포합니다(deploy.ps1 실행 → 그 결과 파일로 아티팩트 게시).

- **"전체배포" 진행 규칙**: 토큰을 최소화하고 **항상 Sonnet 모델**로 진행합니다(다른 모델이면 Sonnet으로 전환하거나 Sonnet 서브에이전트에 맡길 것). 이미 확인한 내용을 다시 읽거나 설명하지 말고, 순서대로 ① `deploy.ps1`(빌드·검사·커밋·푸시) ② 같은 배포 번호 파일을 아티팩트에 게시 ③ 결과 한두 문단 보고(배포 번호·링크) ④ 푸시 알림만 수행합니다.
- **일반 웹 주소 (GitHub Pages, 실서비스)**: https://eastsun0106.github.io/honeymoon/ — 저장소 https://github.com/EastSun0106/honeymoon (공개, `main` 브랜치 루트를 그대로 서비스).
  - 이 폴더는 홈 디렉터리 저장소와 별개인 독립 git 저장소입니다(`core.autocrlf=false`).
  - 배포: 이 폴더에서 `powershell -ExecutionPolicy Bypass -File .\deploy.ps1 "변경 내용"` → 모든 여행지 빌드·문법 검사 → 커밋 → 푸시. Pages 반영까지 1–2분.
  - GitHub CLI는 `%LOCALAPPDATA%\Programs\gh\bin\gh.exe`(사용자 PATH 등록), 계정 `EastSun0106`로 로그인되어 있고 git 자격 증명도 gh가 처리합니다.
- **테스트 페이지**: claude.ai 아티팩트(https://claude.ai/artifact/PvoB2T2owKkBqhakgMQwL2, 링크가 있는 누구나 열람)에 이 폴더 구조 그대로 배포합니다. 페이지 = 루트 `index.html`이고, 함께 올리는 파일은 `trips/<여행지>/index.html`(뉴욕·칸쿤은 `la.html`도), 그 페이지가 참조하는 `trips/<여행지>/img/spots/*.jpg`, 메인 표지 사진입니다. `index.src.html`, `build.js`, `data/`, `*.json`은 올리지 않습니다. 아티팩트는 버전당 파일 512개 제한이 있어(현재 약 504개), 뉴욕·칸쿤은 스팟당 사진을 4장까지만 둡니다(`tools/prune-photos.js`의 `MAX_PER_SPOT`). 사진을 늘리기 전에 파일 수를 확인하고, 빠진 사진은 게시할 때 `remove`로 지울 것.
- 게시 전에 반드시 `node build.js`로 다시 빌드할 것. 공개 링크라 게시하면 보는 사람에게 바로 반영됩니다.
- **홈 화면 앱(웹 앱) 설정**: 루트 `manifest.webmanifest`(standalone, scope `./`, start_url `./index.html`, 아이콘)와 `apple-mobile-web-app-capable` 등 메타를 모든 페이지 `<head>`에 둠(여행지는 `../../`, build.js head 배열). 빠지면 iOS 홈 화면 앱에서 여행지 상세 페이지로 들어갈 때 사파리 도구 막대(X·공유·새로고침)가 붙는 일이 있음. 바꾼 뒤에는 홈 화면 앱을 지웠다가 다시 추가해야 적용됨. 아티팩트에 게시할 때 manifest도 함께 올릴 것.
- **홈 화면 아이콘**: 선셋 야자 그림(하늘 노을 + 야자수 + 바다). 루트 `icon-180.png`(애플 터치 아이콘)·`icon-512.png`(파비콘)를 모든 페이지 `<head>`에서 `<link rel="apple-touch-icon">`·`<link rel="icon">`으로 불러옴(여행지는 `../../`, build.js의 head 배열에 있음). 아이콘을 바꾸면 두 파일을 같은 이름으로 교체하고, 기기에서는 홈 화면 앱을 지웠다가 다시 추가해야 바뀜. 아티팩트에 게시할 때 두 파일도 함께 올릴 것.
- **새 버전 알림**: 모든 페이지 끝에 `tools/update-check.snippet.html`과 같은 스크립트가 있어, 열릴 때·홈 화면 앱이 다시 앞으로 나올 때 `version.json`을 캐시 없이 확인하고 페이지의 `APP_VERSION`과 다르면 "새로고침할까요?" 창을 띄웁니다. [나중에]로 닫아도 최신으로 바꿀 때까지 열 때마다 다시 띄웁니다(GitHub Pages 캐시 10분, 홈 화면 웹앱에 새로고침 버튼이 없는 문제 대응). 배포 번호는 빌드 뒤 `node tools/stamp-version.js`로 기록하며 `deploy.ps1`이 자동 실행합니다. 아티팩트에 게시할 때도 빌드 뒤 이 명령을 실행하고 `version.json`과 모든 페이지(루트·여행지별 index.html·la.html)를 함께 올릴 것. 빌드 직후 페이지는 `dev`라 확인을 건너뜁니다.

## 저장소 관련 참고

이 폴더의 git 저장소 루트는 여기가 아니라 사용자 홈 디렉터리(`C:/Users/Dongil`)이고, 이 폴더는 추적되지 않습니다. `git status`/`git log`에는 홈 디렉터리 전체의 무관한 변경 사항이 함께 나오니, 이 프로젝트 변경만 볼 때는 `git status -- .`처럼 경로를 한정하세요.
