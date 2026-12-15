# 날짜도감 웹

생년월일을 넣으면 같은 날 태어난 사람, 같은 날 세상을 떠난 사람, 그날의 역사와 기념일을 보여 주는 [날짜도감](https://play.google.com/store/apps/details?id=com.khcompany.birthdaytwin) 앱의 웹 버전입니다.

- 1월 1일 ~ 12월 31일(2월 29일 포함) **366개 날짜 페이지**를 미리 만들어 두는 정적 사이트입니다. 검색 엔진이 날짜별 내용을 그대로 읽을 수 있습니다.
- 자료는 한국어 위키백과의 날짜 문서(예: 「3월 15일」)입니다. **일주일에 한 번** 새로 받아 다시 만들므로, 방문자가 많아도 위키백과에는 일주일에 366번만 묻습니다.
- **영어판**(`/en/`, 영어 위키백과 "March 15")도 함께 만듭니다. 앱 영문판과 같은 파서이고, 음력과 그날의 날씨(한국 관측소)는 넣지 않습니다. 두 판은 hreflang과 머리줄의 언어 버튼으로 이어집니다.
- 날짜 페이지마다 공유 미리보기 그림(1200×630), twitter:card, 구조화 데이터(JSON-LD: WebPage·BreadcrumbList, 첫 화면은 WebSite·MobileApplication)를 넣습니다.
- 생년월일은 **브라우저에서만** 계산하고 그 브라우저의 저장소(localStorage)에만 둡니다. 주소나 서버로 보내지 않습니다.
- 외부 라이브러리 없이 Node(22 이상)만으로 돕니다. 공유 그림만 컴퓨터에 깔린 Chrome(또는 Edge)을 헤드리스로 씁니다(없으면 공용 그림).

## 폴더

| 경로 | 내용 |
|---|---|
| `lib/parse.mjs` | 위키 문법 읽기. 앱의 `DayPageParser.kt`를 옮긴 것(한쪽을 고치면 다른 쪽도). 사진 저작자·라이선스(앱의 `PhotoCredits.kt`) |
| `lib/parse-en.mjs` | 영어 날짜 문서 읽기. 앱의 `EnglishDayPageParser.kt`를 옮긴 것 |
| `lib/lunar.mjs`, `lib/lunar-data.mjs` | 한국 음력 ↔ 양력(1900~2100년). 표는 앱의 `KoreanLunar.kt`에서 옮김 |
| `scripts/fetch.mjs` | 위키백과에서 366일 자료(사진 저작자 포함)를 받아 `data/MM-DD.json`(영어판은 `--lang=en`, `data-en/`)으로 저장 |
| `scripts/build.mjs` | `data*/`로 `dist/`(첫 화면, 날짜 페이지 366개, `en/`, summary.json, sitemap) 만들기 |
| `scripts/og.mjs` | 날짜별 공유 그림 `og/MM-DD.png`. Chrome DevTools 프로토콜로 찍는다(`CHROME_PATH`, `OG_IMAGES=0`이면 건너뜀) |
| `scripts/serve.mjs` | `dist/`를 http://localhost:4173 에서 미리 보기 |
| `site/` | 화면 스크립트(`app.mjs`), 스타일, 아이콘(Iconify: Tabler Icons MIT, Material Design Icons Apache 2.0) |
| `test/` | 앱 테스트와 같은 예시로 파서·음력 확인 |
| `.github/workflows/pages.yml` | 매주 다시 만들어 GitHub Pages에 올리기(웹 저장소 최상위로 옮겨서 씀) |

## 실행

```bash
npm test                     # 파서·음력 테스트
node scripts/fetch.mjs       # 366일 자료 받기(한 번에 하나씩, 20~40분)
node scripts/fetch.mjs 03-15 # 지정한 날짜만
npm run fetch:en             # 영어판 366일(data-en/)
node scripts/build.mjs       # dist/ 만들기 (SITE_URL=https://... 이면 canonical·hreflang·og:image·JSON-LD·sitemap 포함)
npm run preview              # 받은 날짜만으로 만들어 미리 보기
```

앱의 음력 표가 바뀌면 앱 저장소에서 `node web/scripts/lunar-data.mjs`로 `lib/lunar-data.mjs`를 다시 만듭니다.

## 앱으로 열기(App Links)

앱(1.6.0부터)은 `https://khcompany.app/datebook/…` 날짜 주소를 받아 그 날짜를 앱에서 엽니다(`AndroidManifest.xml`).
안드로이드가 이를 확인하려면 **도메인 최상위** `https://khcompany.app/.well-known/assetlinks.json`에 `site/assetlinks.json`의 내용이 있어야 합니다.
이 웹은 `/datebook/` 아래에 올라가므로 이 파일은 사이트에 넣지 않습니다. 도메인 최상위를 올리는 저장소(포트폴리오)에 넣고,
같은 도메인의 다른 앱 항목이 있으면 배열에 함께 둡니다.

- `REPLACE_WITH_PLAY_APP_SIGNING_KEY_SHA256`은 Play Console > 앱 무결성 > 앱 서명 > **앱 서명 키 인증서**의 SHA-256 지문으로 바꿉니다(업로드 키가 아닙니다).
- 확인: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://khcompany.app&relation=delegate_permission/common.handle_all_urls`

## 출처

글: 한국어 위키백과 (CC BY-SA 4.0). 인물 사진: 위키미디어 공용(사진마다 라이선스가 다름. 날짜 페이지 아래 "사진 저작자·라이선스"에 사진마다 적는다).
