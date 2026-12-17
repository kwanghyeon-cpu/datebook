// web/data*/의 JSON으로 정적 사이트(web/dist)를 만든다.
//   index.html, MM-DD/index.html        한국어판(한국어 위키백과): 첫 화면과 날짜 페이지 366개
//   en/index.html, en/MM-DD/index.html  영어판(영어 위키백과, web/data-en/이 있을 때만)
//   summary.json, en/summary.json       날짜마다 유명한 3명(첫 화면 "오늘의 도감"이 쓴다)
//   og/MM-DD.png, en/og/MM-DD.png       날짜별 공유 미리보기 그림(scripts/og.mjs, Chrome이 있을 때만. OG_IMAGES=0이면 건너뜀)
//   sitemap.xml                         SITE_URL 환경 변수가 있을 때만(예: https://khcompany.app/datebook)
// 사용법: node web/scripts/build.mjs  (--partial: 받은 날짜만으로 미리 보기. 빠진 날짜 링크는 깨진다)
// 페이지 안 링크는 모두 상대 경로라 어느 주소에 올려도 된다. canonical·hreflang·og:image·JSON-LD는 SITE_URL이 있을 때만 넣는다.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { wikiUrl, yearLabel, photoFileOf, photoPageUrl } from "../lib/parse.mjs";
import { wikiUrlEn, yearLabelEn } from "../lib/parse-en.mjs";
import { allDates } from "./fetch.mjs";
import { STATIONS } from "../lib/weather.mjs";
import { makeOgImages } from "./og.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(web, "dist");
const SITE_URL = (process.env.SITE_URL || "").replace(/\/$/, "");
const PLAY_URL = "https://play.google.com/store/apps/details?id=com.khcompany.birthdaytwin";
const PRIVACY_URL = "https://khcompany.app/birthdaytwin-privacy/";
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const key = (m, d) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const abs = (path) => `${SITE_URL}/${path}`;

/** 판마다 다른 것: 자료 폴더, 주소 앞부분, 위키백과, 화면 문구. 문구를 고치면 두 판을 함께 고친다(site/app.mjs도). */
const EDITIONS = {
    ko: {
        lang: "ko", locale: "ko_KR", dataDir: "data", prefix: "", wikiUrl, yearLabel,
        label: (m, d) => `${m}월 ${d}일`,
        quote: (s) => `「${s}」`,
        siteName: "날짜도감",
        t: {
            getApp: "앱 받기", switchLang: "English", switchLangLabel: "English version",
            footerSource: (link) => `자료: 한국어 위키백과${link} 문서를 정리했습니다. 글은 <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ko" rel="noopener">CC BY-SA 4.0</a>이고, 인물 사진은 사진마다 저작자와 라이선스가 달라 날짜 페이지의 "사진 저작자·라이선스"에 적었습니다. 위키백과는 누구나 고칠 수 있어 내용이 정확하지 않을 수 있습니다.`,
            footerPrivacy: "내 생일은 이 브라우저에만 저장되고 어디로도 보내지 않습니다.", privacyPolicy: "개인정보처리방침",
            footerIcons: "아이콘: Tabler Icons(MIT), Material Design Icons(Apache 2.0) · Iconify · 글꼴: 고운돋움, Noto Sans KR(SIL OFL)",
            relatedTitle: "함께 쓰면 좋은 앱", fortune: (name) => `이 생일로 운세 보기 · ${name}`,
            ctaTitle: "앱으로 받으면 더 편해요", ctaBody: "생일 하루 전·당일 아침 알림, 홈 화면 위젯, 음력(윤달)·친구 생일까지. 회원가입 없이 무료.",
            ctaButton: "Google Play에서 날짜도감 받기",
            unknownBorn: "태어난 해 미상", lifespan: (a, b) => `${a} ~ ${b}`, bornYear: (y) => `${y}년생`, bornLabel: (y) => `${y} 출생`,
            dayTitle: (l) => `${l}에 태어난 사람 · 그날의 역사 | 날짜도감`,
            dayDescription: (l, info, top) => `${l}에 태어난 사람 ${info.births.length}명${top.length ? `(${top.join(", ")} 등)` : ""}, 세상을 떠난 사람 ${info.deaths.length}명, 그날의 역사 ${info.events.length}가지와 기념일 ${info.holidays.length}개. 내 생일과 같은 날 태어난 사람을 찾아보세요.`,
            otherDates: "다른 날짜",
            lede: (info) => `이날 태어난 사람 ${info.births.length}명 · 떠난 사람 ${info.deaths.length}명 · 역사 ${info.events.length}가지 · 기념일 ${info.holidays.length}개`,
            askLabel: (l) => `${l}에 태어났다면, 태어난 해`, askButton: "나와 같은 날 태어난 사람 보기",
            shareDay: "이 날짜 공유", findOther: "다른 날짜 찾아보기", tabsLabel: "내용",
            tabBorn: "태어난", tabDied: "떠난", tabHistory: "역사", tabHolidays: "기념일",
            twins: "나와 동갑, 생일도 같아요", bornOn: (l) => `${l}에 태어난 사람`, sortLabel: "정렬",
            sortFame: "유명한 순", sortOld: "오래된 순", sortNew: "최근 순", noBirths: "이날 태어난 사람이 위키백과에 아직 없어요.",
            sameDayDeaths: "내가 태어난 날 떠났어요", diedOn: (l) => `${l}에 세상을 떠난 사람`, noDeaths: "이날 세상을 떠난 사람이 위키백과에 아직 없어요.",
            myYear: "내가 태어난 날에는", historyOn: (l) => `역사 속 ${l}`, noEvents: "이날의 사건이 위키백과에 아직 없어요.",
            holidaysOn: (l) => `${l}의 기념일`, noHolidays: "이날의 기념일이 위키백과에 아직 없어요.", culture: "문화",
            credits: "사진 저작자·라이선스", creditsBody: "인물 사진은 위키미디어 공용 등에 올라온 사진이고 사진마다 저작자와 라이선스가 달라요. 이름을 누르면 사진 설명 문서(원문)가 열려요.",
            credit: (artist, license) => `사진: ${[artist ?? "저작자 표기 없음", license].filter(Boolean).join(" · ")}`, creditUnknown: "사진 설명 문서에서 확인",
            homeTitle: "날짜도감 · 내 생일과 같은 날 태어난 사람, 그날의 역사",
            homeDescription: "생년월일을 넣으면 같은 날 태어난 유명인, 같은 날 세상을 떠난 사람, 그날의 역사와 기념일을 보여 드려요. 1월 1일부터 12월 31일까지 366일을 한국어 위키백과로 정리했습니다.",
            heroTitle: "내 생일엔<br>무슨 일이 있었을까?",
            heroLede: "생년월일을 넣으면 같은 날 태어난 사람, 같은 날 세상을 떠난 사람, 그날의 역사와 기념일을 한 권의 도감처럼 펼쳐 드려요.",
            myBirthday: "내 생일 넣기", calendar: "달력", solar: "양력", lunar: "음력", year: "년", month: "월", day: "일", leap: "윤달",
            seeTwins: "같은 날 태어난 사람 보기", storedLocally: "생일은 이 브라우저에만 저장되고 어디로도 보내지 않아요.",
            todayTitle: "오늘의 도감", todayLoading: "오늘 태어난 사람을 불러오는 중…", todayOpen: "오늘 날짜 펼쳐 보기",
            friendsTitle: "친구 생일 모음", friendsBody: "친구 생일을 모아 두면 다가오는 순으로 보여 드려요. 이 브라우저에만 저장되고 어디로도 보내지 않아요.",
            friendName: "이름", friendYear: "태어난 해(선택)", friendAdd: "친구 생일 넣기",
            friendsAppTitle: "알림은 앱에서", friendsAppBody: "웹은 알림을 보낼 수 없어요. 날짜도감 앱은 친구 생일 하루 전·당일 아침에 알려 드려요.", friendsAppButton: "Google Play에서 받기",
            otherTitle: "다른 날짜 찾아보기", otherBody: "결혼기념일, 첫 만남, 역사 속 그날까지.", dateLabel: "날짜", openDate: "그날 펼쳐 보기",
            allDays: "366일 모두 보기", monthLabel: (m) => `${m}월`,
            missingTitle: "찾는 날짜가 없어요 | 날짜도감", missingHeading: "찾는 날짜가 없어요", missingBody: "주소가 바뀌었을 수 있어요.", missingHome: "날짜도감 첫 화면으로",
            ogKicker: "이날 태어난 사람 · 그날의 역사",
            ogStats: (info) => `태어난 사람 ${info.births.length}명 · 역사 ${info.events.length}가지 · 기념일 ${info.holidays.length}개`,
        },
    },
    en: {
        lang: "en", locale: "en_US", dataDir: "data-en", prefix: "en/", wikiUrl: wikiUrlEn, yearLabel: yearLabelEn,
        label: (m, d) => `${MONTHS_EN[m - 1]} ${d}`,
        quote: (s) => `“${s}”`,
        siteName: "DateBook",
        t: {
            getApp: "Get the app", switchLang: "한국어", switchLangLabel: "한국어판",
            footerSource: (link) => `Source: English Wikipedia${link}. Text is available under <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.en" rel="noopener">CC BY-SA 4.0</a>; each photo has its own author and license, listed under "Photo credits" on each date page. Anyone can edit Wikipedia, so details may be inaccurate.`,
            footerPrivacy: "Your birthday is stored only in this browser and never sent anywhere.", privacyPolicy: "Privacy policy",
            footerIcons: "Icons: Tabler Icons (MIT), Material Design Icons (Apache 2.0) · Iconify · Fonts: Gowun Dodum, Noto Sans KR (SIL OFL)",
            relatedTitle: "More apps you may like", fortune: (name) => `Read this birthday's fortune · ${name}`,
            ctaTitle: "Even better in the app", ctaBody: "Birthday reminders the day before and on the day, a home screen widget, friends' birthdays and the weather on the day. Free, no sign-up.",
            ctaButton: "Get DateBook on Google Play",
            unknownBorn: "Birth year unknown", lifespan: (a, b) => `${a} – ${b}`, bornYear: (y) => `Born ${y}`, bornLabel: (y) => `Born ${y}`,
            dayTitle: (l) => `Born on ${l} · On this day in history | DateBook`,
            dayDescription: (l, info, top) => `${info.births.length} people born on ${l}${top.length ? ` (including ${top.join(", ")})` : ""}, ${info.deaths.length} who died, ${info.events.length} events and ${info.holidays.length} observances. Find out who shares your birthday.`,
            otherDates: "Other dates",
            lede: (info) => `${info.births.length} born · ${info.deaths.length} died · ${info.events.length} events · ${info.holidays.length} observances`,
            askLabel: (l) => `Born on ${l}? Your birth year`, askButton: "See who shares my birthday",
            shareDay: "Share this date", findOther: "Look up another date", tabsLabel: "Contents",
            tabBorn: "Born", tabDied: "Died", tabHistory: "Events", tabHolidays: "Holidays",
            twins: "Same birthday, same year as you", bornOn: (l) => `Born on ${l}`, sortLabel: "Sort",
            sortFame: "Notable", sortOld: "Oldest", sortNew: "Newest", noBirths: "No one born on this day is on Wikipedia yet.",
            sameDayDeaths: "Died the day you were born", diedOn: (l) => `Died on ${l}`, noDeaths: "No one who died on this day is on Wikipedia yet.",
            myYear: "The day you were born", historyOn: (l) => `${l} in history`, noEvents: "No events for this day on Wikipedia yet.",
            holidaysOn: (l) => `Holidays and observances on ${l}`, noHolidays: "No observances for this day on Wikipedia yet.", culture: "Culture",
            credits: "Photo credits", creditsBody: "Photos come from Wikimedia Commons and similar sources, and each has its own author and license. Tap a name to open the file page.",
            credit: (artist, license) => `Photo: ${[artist ?? "author not stated", license].filter(Boolean).join(" · ")}`, creditUnknown: "See the file page",
            homeTitle: "DateBook · Who was born on your birthday, and what happened that day",
            homeDescription: "Enter your birthday to see famous people born the same day, people who died that day, events and observances. All 366 days, from English Wikipedia.",
            heroTitle: "What happened<br>on your birthday?",
            heroLede: "Enter your birthday to open a field guide to that day: who was born, who died, what happened and what people celebrate.",
            myBirthday: "Your birthday", calendar: "", solar: "", lunar: "", year: "Year", month: "Month", day: "Day", leap: "",
            seeTwins: "See who shares my birthday", storedLocally: "Your birthday stays in this browser and is never sent anywhere.",
            todayTitle: "Born today", todayLoading: "Loading today's birthdays…", todayOpen: "Open today",
            friendsTitle: "Friends' birthdays", friendsBody: "Keep your friends' birthdays here, soonest first. They stay in this browser and are never sent anywhere.",
            friendName: "Name", friendYear: "Birth year (optional)", friendAdd: "Add a birthday",
            friendsAppTitle: "Reminders are in the app", friendsAppBody: "The website can't send reminders. The DateBook app reminds you the morning before and on each friend's birthday.", friendsAppButton: "Get it on Google Play",
            otherTitle: "Look up another date", otherBody: "Anniversaries, first dates, any day in history.", dateLabel: "Date", openDate: "Open that day",
            allDays: "All 366 days", monthLabel: (m) => MONTHS_EN[m - 1],
            missingTitle: "Date not found | DateBook", missingHeading: "We couldn't find that date", missingBody: "The address may have changed.", missingHome: "Back to DateBook",
            ogKicker: "Born on this day · On this day in history",
            ogStats: (info) => `${info.births.length} born · ${info.events.length} events · ${info.holidays.length} observances`,
        },
    },
};

const icons = {};
for (const file of readdirSync(join(web, "site/icons"))) {
    icons[file.replace(".svg", "")] = readFileSync(join(web, "site/icons", file), "utf8")
        .replace(/ width="1em" height="1em"/, "")
        .replace("<svg ", '<svg class="icon" aria-hidden="true" focusable="false" ');
}
const icon = (name) => icons[name] ?? "";

/** JSON-LD는 <script> 안에 들어가므로 </script>가 생기지 않게 <를 바꿔 둔다. */
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/**
 * 한 페이지. root는 이 페이지에서 사이트 최상위로 가는 상대 경로("./", "../", "../../"),
 * path는 사이트 최상위에서의 경로("", "03-15/", "en/03-15/"),
 * alternates는 같은 내용의 판별 경로({ ko: "03-15/", en: "en/03-15/" }, hreflang과 언어 바꾸기 링크),
 * ogImage는 사이트 최상위에서의 공유 그림 경로(없으면 공용 그림).
 */
function layout(ed, { root, path, alternates = {}, title, description, body, page, month, day, ogImage, ld }) {
    const { t } = ed;
    const canonical = SITE_URL ? abs(path) : "";
    const image = SITE_URL ? abs(ogImage ?? "assets/og.png") : "";
    const otherLang = Object.keys(alternates).find((l) => l !== ed.lang);
    const hreflang = SITE_URL && Object.keys(alternates).length > 1
        ? Object.entries(alternates).map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${abs(p)}">`).join("\n")
            + `\n<link rel="alternate" hreflang="x-default" href="${abs(alternates.ko)}">`
        : "";
    const source = month ? ` <a href="${ed.wikiUrl(ed.label(month, day))}" rel="noopener">${ed.quote(ed.label(month, day))}</a>` : "";
    return `<!doctype html>
<html lang="${ed.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${canonical}">` : ""}
${hreflang}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${ed.siteName}">
<meta property="og:locale" content="${ed.locale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${canonical}">` : ""}
${image ? `<meta property="og:image" content="${image}">
<meta property="og:image:width" content="${ogImage ? 1200 : 1024}">
<meta property="og:image:height" content="${ogImage ? 630 : 500}">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${image ? `<meta name="twitter:image" content="${image}">` : ""}
${SITE_URL && ld ? jsonLd(ld) : ""}
<meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#101113" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${root}assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Noto+Sans+KR:wght@400;500;700&display=swap">
<link rel="stylesheet" href="${root}assets/style.css">
<script>document.documentElement.classList.add("js")</script>
</head>
<body data-page="${page}"${month ? ` data-month="${month}" data-day="${day}"` : ""}>
<header class="top"><div class="wrap">
  <a class="logo" href="${root}${ed.prefix}">${icon("mdi-calendar-star")}${ed.siteName}</a>
  <span class="spacer"></span>
  ${otherLang ? `<a class="btn ghost small lang-switch" href="${root}${alternates[otherLang]}" hreflang="${otherLang}" lang="${otherLang}" aria-label="${t.switchLangLabel}">${icon("tabler-world")}<span>${t.switchLang}</span></a>` : ""}
  <a class="btn small" href="${PLAY_URL}" rel="noopener">${icon("tabler-brand-google-play")}<span>${t.getApp}</span></a>
</div></header>
${body}
<footer><div class="wrap">
  <p>${t.footerSource(source)}</p>
  <p>${t.footerPrivacy} · <a href="${PRIVACY_URL}${ed.lang === "ko" ? "" : "en/"}" rel="noopener">${t.privacyPolicy}</a></p>
  <p>${t.footerIcons}</p>
</div></footer>
<script type="module" src="${root}assets/app.mjs"></script>
</body>
</html>
`;
}

// ── 함께 쓰면 좋은 앱 ──
// KH Company 앱끼리 서로 소개하는 목록(https://khcompany.app/related-apps.json, 관리: 포트폴리오 저장소).
// 만들 때 한 번 받고, 받지 못하면 site/related-apps.json 사본을 쓴다. 웹에서는 설치 여부를 알 수 없어
// Play에 공개된 앱은 Play 스토어로, 아니면 웹 주소로, 둘 다 없으면 뺀다. 영어판에는 name_en이 있는 앱만 넣는다.
const SELF_ID = "birthdaytwin";
async function loadRelated() {
    let json;
    try {
        const res = await fetch("https://khcompany.app/related-apps.json", { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        json = await res.json();
    } catch (e) {
        console.warn(`형제 앱 목록을 받지 못해 사본을 씁니다: ${e.message}`);
        json = JSON.parse(readFileSync(join(web, "site/related-apps.json"), "utf8"));
    }
    const ids = [...new Set(json.groups.filter((g) => g.apps.includes(SELF_ID)).flatMap((g) => g.apps).filter((id) => id !== SELF_ID))];
    const all = ids.map((id) => ({ id, ...json.apps[id] }))
        .map((app) => ({ ...app, href: app.public && app.package ? `https://play.google.com/store/apps/details?id=${app.package}` : app.web }))
        .filter((app) => app.name && app.href);
    return {
        ko: all,
        en: all.filter((app) => app.name_en).map((app) => ({ ...app, name: app.name_en, tagline: app.tagline_en ?? "" })),
    };
}

function relatedBlock(ed) {
    const list = related[ed.lang];
    if (!list.length) return "";
    return `<aside class="related" aria-labelledby="related-title">
  <h2 id="related-title">${icon("tabler-apps")}${ed.t.relatedTitle}</h2>
  <ul>${list.map((app) => `<li><a href="${esc(app.href)}" rel="noopener">
    <span class="related-icon">${app.icon ? `<img src="${esc(app.icon)}" alt="" loading="lazy" width="48" height="48">` : icon("tabler-apps")}</span>
    <span><b>${esc(app.name)}</b><span>${esc(app.tagline)}</span></span></a></li>`).join("")}</ul>
</aside>`;
}

/** 생일 결과 아래 한 줄(내 생일이 이 날짜일 때만 app.mjs가 보여 준다). */
function fortuneLink(ed) {
    const app = related[ed.lang].find((a) => a.id === "trifortune");
    if (!app) return "";
    return `<a class="fortune" id="fortune" href="${esc(app.href)}" rel="noopener" hidden>${icon("tabler-crystal-ball")}${esc(ed.t.fortune(app.name))}${icon("tabler-chevron-right")}</a>`;
}

/**
 * 그날의 날씨 카드 틀(내 생일이 이 날짜일 때 app.mjs가 채워 보여 준다). 한국어판만: 관측 지점이 한국 도시다.
 * 앱과 같이 khcompany.app/weather-data의 기상청 관측값을 먼저 쓰고, 그 해 파일이 없으면 Open-Meteo 재분석 추정값을 쓴다. 카드에 둘 다 밝혀 둔다.
 */
function weatherCard(ed) {
    if (ed.lang !== "ko") return "";
    const skyIcons = ["tabler-sun", "tabler-cloud", "tabler-cloud-fog", "tabler-cloud-rain", "tabler-cloud-storm", "tabler-snowflake"];
    return `<section class="card weather" id="weather" aria-labelledby="weather-title" hidden>
  <div class="weather-head">
    <h2 id="weather-title">그날의 날씨</h2>
    <label class="station">${icon("tabler-map-pin")}<span class="visually-hidden">관측 지점</span>
      <select id="weather-station">${STATIONS.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></label>
  </div>
  <div class="weather-body" id="weather-body" aria-live="polite"></div>
  <p class="weather-credit">자료: 기상청 지상관측(ASOS) 일자료(<a href="https://www.data.go.kr/data/15059093/openapi.do" rel="noopener">공공데이터포털</a>, 공공누리 제1유형). 기록 파일이 아직 없는 해는 Weather data by <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (CC BY 4.0) · ERA5 재분석(Copernicus Climate Change Service)의 관측소 근처 추정값이라 앱과 숫자가 조금 다를 수 있어요.</p>
  <template id="weather-icons">${skyIcons.map((n) => `<span data-icon="${n}">${icon(n)}</span>`).join("")}</template>
</section>`;
}

function appCta(ed) {
    const { t } = ed;
    return `<aside class="card warm app-cta">
  <div class="appicon">${icon("mdi-calendar-star")}</div>
  <div>
    <h2>${t.ctaTitle}</h2>
    <p>${t.ctaBody}</p>
    <a class="btn" href="${PLAY_URL}" rel="noopener">${icon("tabler-brand-google-play")}${t.ctaButton}</a>
  </div>
</aside>`;
}

function personItem(ed, p, i) {
    const { t } = ed;
    const avatar = p.thumbnail
        ? `<img src="${esc(p.thumbnail)}" alt="" loading="lazy" decoding="async">`
        : esc(p.name.slice(0, 1));
    const name = p.title
        ? `<a class="name" href="${ed.wikiUrl(p.title)}" rel="noopener">${esc(p.name)}</a>`
        : `<span class="name">${esc(p.name)}</span>`;
    const years = p.birthYear == null ? t.unknownBorn
        : p.deathYear != null ? t.lifespan(ed.yearLabel(p.birthYear), ed.yearLabel(p.deathYear))
        : p.birthYear > 0 ? t.bornYear(p.birthYear) : t.bornLabel(ed.yearLabel(p.birthYear));
    // data-*: 정렬·나이 계산·내 생일 강조에 쓴다(app.mjs).
    return `<li class="person" data-i="${i}" data-fame="${p.fame}" data-born="${p.birthYear ?? ""}" data-died="${p.deathYear ?? ""}">
  <span class="avatar">${avatar}</span>
  <div>${name}${p.note ? ` <span class="years">· ${esc(p.note)}</span>` : ""}
    ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ""}
    <p class="years" data-years>${esc(years)}</p></div>
</li>`;
}

/**
 * 사진 저작자·라이선스(사진마다 다르다. CC BY-SA 등은 저작자 표시가 필요하다).
 * fetch.mjs가 받은 photo가 있으면 저작자·라이선스를, 없으면 사진 설명 문서 링크만 단다.
 */
function creditsBlock(ed, people) {
    const { t } = ed;
    const rows = [];
    const seen = new Set();
    for (const p of people) {
        const file = photoFileOf(p.thumbnail);
        if (!file || seen.has(file.name)) continue;
        seen.add(file.name);
        const page = p.photo?.page ?? photoPageUrl(file, ed.lang);
        const line = p.photo ? t.credit(p.photo.artist, p.photo.license) : t.creditUnknown;
        rows.push(`<li><a href="${esc(page)}" rel="noopener">${esc(p.name)}</a> <span>${esc(line)}</span></li>`);
    }
    if (!rows.length) return "";
    return `<details class="credits">
  <summary>${icon("tabler-photo")}${t.credits} <b>${rows.length}</b></summary>
  <p class="years">${t.creditsBody}</p>
  <ul>${rows.join("\n")}</ul>
</details>`;
}

const byFame = (a, b) => b.fame - a.fame || (b.birthYear ?? -1e9) - (a.birthYear ?? -1e9);

/** 날짜 페이지의 구조화 데이터: 웹페이지와 이동 경로(첫 화면 › 날짜). */
function dayLd(ed, path, title, description, l, ogImage) {
    const home = abs(ed.prefix);
    const url = abs(path);
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage", "@id": url, url, name: title, description, inLanguage: ed.lang,
                isPartOf: { "@id": `${home}#website` }, breadcrumb: { "@id": `${url}#breadcrumb` },
                ...(ogImage ? { primaryImageOfPage: abs(ogImage) } : {}),
            },
            {
                "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`,
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: ed.siteName, item: home },
                    { "@type": "ListItem", position: 2, name: l, item: url },
                ],
            },
        ],
    };
}

function dayPage(ed, info, prev, next, ogImage) {
    const { t, label } = ed;
    const { month, day } = info;
    const l = label(month, day);
    const births = [...info.births].sort(byFame);
    const deaths = [...info.deaths].sort((a, b) => b.fame - a.fame || (b.deathYear ?? -1e9) - (a.deathYear ?? -1e9));
    const top = births.slice(0, 3).map((p) => p.name);
    const title = t.dayTitle(l);
    const description = t.dayDescription(l, info, top);
    const path = `${ed.prefix}${key(month, day)}/`;
    const tab = (id, iconName, text, count) =>
        `<a href="#${id}" role="tab" aria-controls="${id}">${icon(iconName)}<span>${text}</span><b>${count}</b></a>`;
    const events = info.events.map((e) => {
        const text = e.title ? `<a href="${ed.wikiUrl(e.title)}" rel="noopener">${esc(e.text)}</a>` : esc(e.text);
        return `<li class="event" data-year="${e.year ?? ""}"><span class="year">${e.year == null ? "" : esc(ed.yearLabel(e.year))}</span><span>${text}${e.isCulture ? `<span class="tag">${t.culture}</span>` : ""}</span></li>`;
    }).join("\n");
    const holidays = info.holidays.map((h) =>
        `<li>${h.title ? `<a href="${ed.wikiUrl(h.title)}" rel="noopener">${esc(h.text)}</a>` : esc(h.text)}</li>`).join("\n");

    const body = `<main class="wrap">
<section class="day-hero">
  <nav class="daynav" aria-label="${t.otherDates}">
    <a href="../${key(prev.month, prev.day)}/">${icon("tabler-chevron-left")}${label(prev.month, prev.day)}</a>
    <a href="../${key(next.month, next.day)}/">${label(next.month, next.day)}${icon("tabler-chevron-right")}</a>
  </nav>
  <h1>${l}</h1>
  <p class="lede">${t.lede(info)}</p>
  <div class="card warm mine" id="mine" hidden></div>
  ${weatherCard(ed)}
  ${fortuneLink(ed)}
  <form class="card ask" id="ask" hidden>
    <label class="field" for="ask-year">${t.askLabel(l)}
      <input id="ask-year" name="year" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="1990" autocomplete="bday-year"></label>
    <button class="btn" type="submit">${t.askButton}</button>
    <p class="error" id="ask-error" hidden></p>
  </form>
  <div class="actions">
    <button class="btn ghost small" type="button" id="share">${icon("tabler-share")}${t.shareDay}</button>
    <a class="btn ghost small" href="../">${icon("tabler-calendar-search")}${t.findOther}</a>
  </div>
</section>

<nav class="tabs" role="tablist" aria-label="${t.tabsLabel}">
  ${tab("births", "tabler-cake", t.tabBorn, info.births.length)}
  ${tab("deaths", "tabler-flower", t.tabDied, info.deaths.length)}
  ${tab("events", "tabler-history", t.tabHistory, info.events.length)}
  ${tab("holidays", "tabler-calendar-heart", t.tabHolidays, info.holidays.length)}
</nav>

<section class="panel" id="births" role="tabpanel">
  <div id="twins" hidden><h2>${icon("tabler-sparkles")}${t.twins}</h2><ol class="people"></ol></div>
  <h2>${icon("tabler-cake")}${t.bornOn(l)}</h2>
  ${births.length ? `<div class="chips" role="group" aria-label="${t.sortLabel}">
    <button class="chip" type="button" data-sort="fame" aria-pressed="true">${t.sortFame}</button>
    <button class="chip" type="button" data-sort="old" aria-pressed="false">${t.sortOld}</button>
    <button class="chip" type="button" data-sort="new" aria-pressed="false">${t.sortNew}</button>
  </div>
  <ol class="people" id="birth-list">${births.map((p, i) => personItem(ed, p, i)).join("\n")}</ol>
  ${creditsBlock(ed, births)}` : `<p class="empty">${t.noBirths}</p>`}
</section>

<section class="panel" id="deaths" role="tabpanel">
  <div id="same-day-deaths" hidden><h2>${icon("tabler-sparkles")}${t.sameDayDeaths}</h2><ol class="people"></ol></div>
  <h2>${icon("tabler-flower")}${t.diedOn(l)}</h2>
  ${deaths.length ? `<ol class="people">${deaths.map((p, i) => personItem(ed, p, i)).join("\n")}</ol>
  ${creditsBlock(ed, deaths)}` : `<p class="empty">${t.noDeaths}</p>`}
</section>

<section class="panel" id="events" role="tabpanel">
  <div id="my-year" hidden><h2>${icon("tabler-sparkles")}${t.myYear}</h2><ol class="events"></ol></div>
  <h2>${icon("tabler-history")}${t.historyOn(l)}</h2>
  ${info.events.length ? `<ol class="events">${events}</ol>` : `<p class="empty">${t.noEvents}</p>`}
</section>

<section class="panel" id="holidays" role="tabpanel">
  <h2>${icon("tabler-calendar-heart")}${t.holidaysOn(l)}</h2>
  ${info.holidays.length ? `<ul class="holidays">${holidays}</ul>` : `<p class="empty">${t.noHolidays}</p>`}
</section>

${appCta(ed)}
${relatedBlock(ed)}
</main>`;
    return layout(ed, {
        root: ed.prefix ? "../../" : "../", path, alternates: alternatesOf(key(month, day) + "/"),
        title, description, body, page: "day", month, day, ogImage, ld: dayLd(ed, path, title, description, l, ogImage),
    });
}

/** 친구 생일 모음(첫 화면). 목록은 app.mjs가 localStorage(lib/friends.mjs)로 채운다. 알림은 앱으로 이어 준다. */
function friendsCard(ed) {
    const { t } = ed;
    const num = (id, text, max, placeholder, required) =>
        `<label class="field" for="f-${id}">${text}<input id="f-${id}" name="${id}" inputmode="numeric" pattern="[0-9]*" maxlength="${max}" placeholder="${placeholder}" autocomplete="off"${required ? " required" : ""}></label>`;
    return `<section class="card" id="friends" aria-labelledby="friends-title">
  <h2 id="friends-title">${icon("tabler-users")} ${t.friendsTitle}</h2>
  <p class="years">${t.friendsBody}</p>
  <ol class="friend-list" id="friend-list"></ol>
  <form class="form" id="friend-form">
    <div class="friend-fields">
      <label class="field" for="f-name">${t.friendName}<input id="f-name" name="name" maxlength="20" autocomplete="off" required></label>
      ${num("month", t.month, 2, "3", true)}${num("day", t.day, 2, "15", true)}${num("year", t.friendYear, 4, "1990", false)}
    </div>
    <p class="error" id="f-error" hidden></p>
    <div><button class="btn ghost" type="submit">${icon("tabler-plus")}${t.friendAdd}</button></div>
  </form>
  <div class="friend-app">
    <span class="friend-app-icon">${icon("tabler-bell")}</span>
    <div><b>${t.friendsAppTitle}</b><p class="years">${t.friendsAppBody}</p></div>
    <a class="btn small" href="${PLAY_URL}" rel="noopener">${icon("tabler-brand-google-play")}<span>${t.friendsAppButton}</span></a>
  </div>
  <template id="friend-x">${icon("tabler-x")}</template>
</section>`;
}

function indexPage(ed, dates) {
    const { t, label } = ed;
    const months = Array.from({ length: 12 }, (_, i) => {
        const days = dates.filter(([m]) => m === i + 1);
        // 첫 줄 앞을 비워 요일을 맞추지는 않는다(해마다 달라서). 1일부터 차례로 둔다.
        return `<section class="month" aria-label="${t.monthLabel(i + 1)}"><h3>${t.monthLabel(i + 1)}</h3><div class="days">${days.map(([m, d]) =>
            `<a href="${key(m, d)}/" data-key="${key(m, d)}" aria-label="${label(m, d)}">${d}</a>`).join("")}</div></section>`;
    }).join("\n");
    // 영어판은 음력을 넣지 않는다(앱 영문판과 같다). 칸 순서도 월·일·년.
    const field = (id, text, max, placeholder) =>
        `<label class="field" for="b-${id}">${text}<input id="b-${id}" name="${id}" inputmode="numeric" pattern="[0-9]*" maxlength="${max}" placeholder="${placeholder}" autocomplete="bday-${id}" required></label>`;
    const [year, month, dayField] = [field("year", t.year, 4, "1990"), field("month", t.month, 2, "3"), field("day", t.day, 2, "15")];
    const korean = ed.lang === "ko";
    const body = `<main class="wrap">
<section class="hero">
  <h1>${t.heroTitle}</h1>
  <p class="lede">${t.heroLede}</p>
</section>

<form class="card warm" id="birthday">
  <h2>${t.myBirthday}</h2>
  <div class="form">
    ${korean ? `<div class="seg" role="radiogroup" aria-label="${t.calendar}">
      <label><input type="radio" name="calendar" value="solar" checked><span>${t.solar}</span></label>
      <label><input type="radio" name="calendar" value="lunar"><span>${t.lunar}</span></label>
    </div>` : ""}
    <div class="fields">
      ${korean ? year + month + dayField : month + dayField + year}
    </div>
    ${korean ? `<label class="check" id="leap-row" hidden><input type="checkbox" id="b-leap" name="leap"> ${t.leap}</label>
    <p class="hint" id="b-convert" aria-live="polite" hidden></p>` : ""}
    <p class="error" id="b-error" hidden></p>
    <div><button class="btn" type="submit">${t.seeTwins}</button></div>
    <p class="years">${t.storedLocally}</p>
  </div>
</form>

<div class="grid-2">
  <section class="card" id="today">
    <h2>${icon("tabler-sparkles")} ${t.todayTitle}</h2>
    <ol class="today-list" id="today-list"><li><span>${t.todayLoading}</span></li></ol>
    <a class="btn ghost small" id="today-link" href="./">${t.todayOpen}</a>
  </section>
  <form class="card" id="other">
    <h2>${icon("tabler-calendar-search")} ${t.otherTitle}</h2>
    <p class="years">${t.otherBody}</p>
    <div class="form">
      <label class="field" for="other-date">${t.dateLabel}<input id="other-date" type="date" min="1900-01-01" max="2100-12-31" required></label>
      <div><button class="btn ghost" type="submit">${t.openDate}</button></div>
    </div>
  </form>
</div>

${friendsCard(ed)}

<h2 class="section-title">${icon("tabler-layout-grid")}${t.allDays}</h2>
<div class="months">${months}</div>

${appCta(ed)}
${relatedBlock(ed)}
</main>`;
    const home = abs(ed.prefix);
    return layout(ed, {
        root: ed.prefix ? "../" : "./", path: ed.prefix, alternates: alternatesOf(""), page: "home",
        title: t.homeTitle, description: t.homeDescription, body,
        ld: {
            "@context": "https://schema.org",
            "@graph": [
                { "@type": "WebSite", "@id": `${home}#website`, url: home, name: ed.siteName, inLanguage: ed.lang, description: t.homeDescription },
                {
                    "@type": "MobileApplication", name: ed.siteName, operatingSystem: "Android", applicationCategory: "LifestyleApplication",
                    url: PLAY_URL, installUrl: PLAY_URL, offers: { "@type": "Offer", price: "0", priceCurrency: ed.lang === "ko" ? "KRW" : "USD" },
                },
            ],
        },
    });
}

// ── 만들기 ──
const related = await loadRelated();
const dates = allDates();
const partial = process.argv.includes("--partial");
const has = (ed, m, d) => existsSync(join(web, ed.dataDir, key(m, d) + ".json"));
// 영어판은 web/data-en/이 있을 때만 만든다(받지 않았으면 한국어판만).
const built = Object.values(EDITIONS).filter((ed) => ed.lang === "ko" || dates.some(([m, d]) => has(ed, m, d)));
for (const ed of built) {
    const missing = dates.filter(([m, d]) => !has(ed, m, d));
    if (missing.length && !partial) throw new Error(`${ed.lang}: 자료가 없는 날짜 ${missing.length}개(먼저 node web/scripts/fetch.mjs${ed.lang === "ko" ? "" : " --lang=" + ed.lang}): ${missing.slice(0, 5).map(([m, d]) => key(m, d)).join(" ")}…`);
}
/** 같은 내용의 판별 경로(hreflang·언어 바꾸기 링크). 그 날짜 자료가 있는 판만 넣는다. */
function alternatesOf(rest) {
    return Object.fromEntries(built.filter((ed) => rest === "" || has(ed, Number(rest.slice(0, 2)), Number(rest.slice(3, 5))))
        .map((ed) => [ed.lang, ed.prefix + rest]));
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "assets"), { recursive: true });
cpSync(join(web, "site/style.css"), join(dist, "assets/style.css"));
cpSync(join(web, "site/app.mjs"), join(dist, "assets/app.mjs"));
cpSync(join(web, "lib/lunar.mjs"), join(dist, "assets/lunar.mjs"));
cpSync(join(web, "lib/lunar-data.mjs"), join(dist, "assets/lunar-data.mjs"));
cpSync(join(web, "lib/weather.mjs"), join(dist, "assets/weather.mjs"));
cpSync(join(web, "lib/moon.mjs"), join(dist, "assets/moon.mjs"));
cpSync(join(web, "lib/friends.mjs"), join(dist, "assets/friends.mjs"));
// 파비콘: 앱 아이콘처럼 그래파이트 둥근 사각형에 흰 별 달력(밝은·어두운 탭 모두에서 보이게).
const starD = readFileSync(join(web, "site/icons/mdi-calendar-star.svg"), "utf8").match(/<path[^>]*\sd="([^"]+)"/)[1];
writeFileSync(join(dist, "assets/icon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5.5" fill="#24262B"/><g transform="translate(3.6 3.6) scale(.7)"><path fill="#FFFFFF" d="${starD}"/></g></svg>`);
cpSync(join(web, "site/og.png"), join(dist, "assets/og.png")); // 스토어 그래픽 이미지(1024×500)와 같은 그림

const infos = {};
for (const ed of built) {
    infos[ed.lang] = {};
    for (const [m, d] of dates) if (has(ed, m, d)) infos[ed.lang][key(m, d)] = JSON.parse(readFileSync(join(web, ed.dataDir, key(m, d) + ".json"), "utf8"));
}

// 날짜별 공유 미리보기 그림을 먼저 만든다. 만들지 못한 날짜는 공용 그림(assets/og.png)을 쓴다.
const ogItems = built.flatMap((ed) => Object.entries(infos[ed.lang]).map(([k, info]) => ({
    file: `${ed.prefix}og/${k}.png`, lang: ed.lang,
    kicker: ed.t.ogKicker, title: ed.label(info.month, info.day),
    names: [...info.births].sort(byFame).slice(0, 3).map((p) => p.name).join(" · "),
    stats: ed.t.ogStats(info), brand: ed.siteName,
    url: SITE_URL ? abs(ed.prefix).replace(/^https?:\/\//, "").replace(/\/$/, "") : "",
})));
const ogMade = process.env.OG_IMAGES === "0" ? new Set() : await makeOgImages(dist, ogItems, starD);

const sitemap = [];
for (const ed of built) {
    const summary = {};
    const pages = [];
    dates.forEach(([m, d], i) => {
        const info = infos[ed.lang][key(m, d)];
        if (!info) return;
        const [pm, pd] = dates[(i - 1 + dates.length) % dates.length];
        const [nm, nd] = dates[(i + 1) % dates.length];
        const og = `${ed.prefix}og/${key(m, d)}.png`;
        mkdirSync(join(dist, ed.prefix, key(m, d)), { recursive: true });
        writeFileSync(join(dist, ed.prefix, key(m, d), "index.html"),
            dayPage(ed, info, { month: pm, day: pd }, { month: nm, day: nd }, ogMade.has(og) ? og : undefined));
        summary[key(m, d)] = [...info.births].sort(byFame).slice(0, 3).map((p) => [p.name, p.description, p.birthYear]);
        pages.push(`${key(m, d)}/`);
    });
    mkdirSync(join(dist, ed.prefix), { recursive: true });
    writeFileSync(join(dist, ed.prefix, "summary.json"), JSON.stringify(summary));
    writeFileSync(join(dist, ed.prefix, "index.html"), indexPage(ed, dates));
    sitemap.push(...["", ...pages].map((rest) => ({ path: ed.prefix + rest, alternates: alternatesOf(rest) })));
}
// 404는 어느 깊이의 주소에서든 보이므로 상대 경로 대신 사이트 주소를 쓴다.
const home404 = SITE_URL ? SITE_URL + "/" : "/";
const ko = EDITIONS.ko;
writeFileSync(join(dist, "404.html"), layout(ko, {
    root: home404, path: "404.html", page: "missing", title: ko.t.missingTitle, description: "",
    body: `<main class="wrap hero"><h1>${ko.t.missingHeading}</h1><p class="lede">${ko.t.missingBody}</p><p><a class="btn" href="${home404}">${ko.t.missingHome}</a></p></main>`,
}));
writeFileSync(join(dist, "robots.txt"), `User-agent: *\nAllow: /\n${SITE_URL ? `Sitemap: ${SITE_URL}/sitemap.xml\n` : ""}`);
if (SITE_URL) {
    const today = new Date().toISOString().slice(0, 10);
    const urls = sitemap.map(({ path, alternates }) => `<url><loc>${abs(path)}</loc>${Object.keys(alternates).length > 1
        ? Object.entries(alternates).map(([l, p]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${abs(p)}"/>`).join("") : ""}<lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`);
    writeFileSync(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
}
console.log(`dist: ${built.map((ed) => `${ed.lang} ${Object.keys(infos[ed.lang]).length}일`).join(" · ")} · 공유 그림 ${ogMade.size}장${SITE_URL ? ` · ${SITE_URL}` : " · SITE_URL 없음(canonical·hreflang·sitemap 생략)"}`);
