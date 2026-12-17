// 날짜도감 웹: 브라우저에서 하는 일. 한국어판과 영어판(/en/, <html lang="en">)이 함께 쓴다.
// - 첫 화면: 생일(양력·음력) 넣기, 오늘의 도감, 다른 날짜로 가기
// - 날짜 페이지: 탭, 정렬, 나이 표시, 내 생일이면 요약·동갑·그해 사건 강조, 공유
// 생일은 이 브라우저의 localStorage에만 둔다. 주소나 서버로 보내지 않는다.
// 그날의 날씨는 "그날의 날씨 보기"를 누른 뒤에만 찾는다. 먼저 khcompany.app의 해마다 파일(연도만 주소에 들어감)을 받고,
// 그 파일에 없는 날만 Open-Meteo에 날짜(연·월·일)와 고른 관측소 좌표를 보낸다.
import { toSolar, fromSolar, nextLunarBirthday, leapMonthOf } from "./lunar.mjs";
import { moonOn, moonSvg, PHASE_NAMES, PHASE_NAMES_EN } from "./moon.mjs";
import { FRIENDS_KEY, MAX_FRIENDS, dayKey, daysUntil, makeFriend, parseFriends, sortFriends } from "./friends.mjs";
import { archiveUrl, dayFromYearFile, headline, parseArchive, skyOfDay, splitYearFile, stationById, supports, temperatures, yearFileUrl } from "./weather.mjs";

const STORE_KEY = "datebook.birthday";
const pad = (n) => String(n).padStart(2, "0");
const EN = document.documentElement.lang === "en";
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthDay = (m, d) => (EN ? `${MONTHS_EN[m - 1]} ${d}` : `${m}월 ${d}일`);

/** 화면 문구. 문구를 고치면 두 판을 함께 고친다(scripts/build.mjs의 EDITIONS도). */
const S = EN ? {
    weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    longDate: (y, m, d, w) => `${w}, ${MONTHS_EN[m - 1]} ${d}, ${y}`,
    yearRange: (thisYear) => `Enter a birth year from 1900 to ${thisYear}.`,
    noSuchDate: "That date doesn't exist. Check the month and day.",
    future: "That date hasn't happened yet.",
    todayHeading: (m, d) => ` Born today · ${monthDay(m, d)}`,
    bornIn: (y) => `b. ${y}`,
    todayFailed: "Couldn't load today's birthdays.",
    age: (a) => ` · age ${a}`,
    askYear: "Enter a year from 1900 to this year.",
    askNoDay: (y, m, d) => `${monthDay(m, d)} didn't exist in ${y}.`,
    copied: "Link copied",
    myBirthdayIs: (href, m, d) => `Your birthday is <a href="${href}">${monthDay(m, d)}</a>.`,
    bornLine: (long) => `Born ${long}`,
    bigAge: (a) => `Age ${a}`,
    birthdayToday: "It's your birthday! Happy birthday",
    untilNext: (days, lunar) => `Next birthday in ${days} ${days === 1 ? "day" : "days"}`,
    lived: (n) => `Day ${n.toLocaleString("en-US")} since birth`,
    sameDay: (n, same) => `${n} born on this day${same ? ` · ${same} the same year` : ""}`,
    moonTitle: (phase) => `Moon that day · ${PHASE_NAMES_EN[phase]}`,
    moonDetail: (age, pct) => `${age} days old · ${pct}% lit`,
    forget: "Forget my birthday in this browser",
    friendsEmpty: "No friends yet. Add a name and birthday below.",
    friendDate: (m, d, y) => `${monthDay(m, d)}${y ? `, ${y}` : ""}`,
    friendDday: (days) => (days === 0 ? "Birthday today!" : `in ${days} ${days === 1 ? "day" : "days"}`),
    friendDelete: (name) => `Remove ${name}`,
    friendConfirm: (name) => `Remove ${name}'s birthday from this browser?`,
    friendErrors: { name: "Enter a name.", date: "That date doesn't exist. Check the month and day.", year: "Leave the year empty or enter one from 1900 to this year.", future: "That date hasn't happened yet.", full: "The list is full." },
} : {
    weekdays: ["일", "월", "화", "수", "목", "금", "토"].map((w) => w + "요일"),
    longDate: (y, m, d, w) => `${y}년 ${m}월 ${d}일 ${w}`,
    yearRange: (thisYear) => `태어난 해는 1900년부터 ${thisYear}년 사이로 넣어 주세요.`,
    noSuchDate: "없는 날짜예요. 월과 일을 확인해 주세요.",
    future: "아직 오지 않은 날짜예요.",
    todayHeading: (m, d) => ` 오늘의 도감 · ${monthDay(m, d)}`,
    bornIn: (y) => `${y}년생`,
    todayFailed: "오늘의 도감을 불러오지 못했어요.",
    age: (a) => ` · 만 ${a}세`,
    askYear: "1900년부터 올해까지의 해를 넣어 주세요.",
    askNoDay: (y, m, d) => `${y}년에는 ${monthDay(m, d)}이 없어요.`,
    copied: "주소를 복사했어요",
    myBirthdayIs: (href, m, d) => `내 생일은 <a href="${href}">${monthDay(m, d)}</a>이에요.`,
    bornLine: (long) => `${long}생`,
    bigAge: (a) => `만 ${a}세`,
    birthdayToday: "오늘이 생일이에요! 축하해요",
    untilNext: (days, lunar) => `${lunar ? "음력 생일까지" : "다음 생일까지"} D-${days}`,
    lived: (n) => `태어난 지 ${n.toLocaleString("ko-KR")}일째`,
    sameDay: (n, same) => `같은 날 태어난 사람 ${n}명${same ? ` · 같은 해 ${same}명` : ""}`,
    moonTitle: (phase) => `그날의 달 · ${PHASE_NAMES[phase]}`,
    moonDetail: (age, pct) => `월령 ${age}일 · 밝기 ${pct}%`,
    forget: "이 브라우저에서 내 생일 지우기",
    friendsEmpty: "아직 모아 둔 친구가 없어요. 아래에 이름과 생일을 넣어 보세요.",
    friendDate: (m, d, y) => `${monthDay(m, d)}${y ? ` · ${y}년생` : ""}`,
    friendDday: (days) => (days === 0 ? "오늘 생일!" : `D-${days}`),
    friendDelete: (name) => `${name} 지우기`,
    friendConfirm: (name) => `${name}님 생일을 이 브라우저에서 지울까요?`,
    friendErrors: { name: "이름을 넣어 주세요.", date: "없는 날짜예요. 월과 일을 확인해 주세요.", year: "태어난 해는 비워 두거나 1900년부터 올해 사이로 넣어 주세요.", future: "아직 오지 않은 날짜예요.", full: "더 넣을 수 없어요." },
};
const keyOf = (m, d) => `${pad(m)}-${pad(d)}`;

function todayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const TODAY = todayIso();
const ms = (iso) => Date.parse(iso + "T00:00:00Z");
const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / 86400000);
const weekday = (iso) => S.weekdays[new Date(ms(iso)).getUTCDay()];
const longDate = (iso) => S.longDate(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10)), weekday(iso));
const lunarText = (l) => `${l.year}년 ${l.leap ? "윤" : ""}${l.month}월 ${l.day}일`;

function validSolar(y, m, d) {
    const iso = `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
    const t = new Date(ms(iso));
    return !Number.isNaN(t.getTime()) && t.getUTCFullYear() === y && t.getUTCMonth() + 1 === m && t.getUTCDate() === d ? iso : null;
}

function loadBirthday() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch { return null; }
}
function saveBirthday(value) {
    try {
        if (value) localStorage.setItem(STORE_KEY, JSON.stringify(value));
        else localStorage.removeItem(STORE_KEY);
    } catch { /* 저장이 막혀 있으면 이번 화면에서만 쓴다. */ }
}

/** 그해 생일이 지났는지까지 따진 만 나이. 2월 29일생은 평년에 2월 28일. */
function ageOn(birthYear, month, day, today = TODAY) {
    const y = Number(today.slice(0, 4));
    const birthday = validSolar(y, month, day) ?? `${y}-02-28`;
    return y - birthYear - (today < birthday ? 1 : 0);
}

function nextSolarBirthday(month, day, today = TODAY) {
    const y = Number(today.slice(0, 4));
    for (const year of [y, y + 1]) {
        const date = validSolar(year, month, day) ?? `${year}-02-28`;
        if (date >= today) return date;
    }
    return null;
}

// ── 첫 화면 ──
function initHome() {
    const form = document.getElementById("birthday");
    const year = form.elements.year, month = form.elements.month, day = form.elements.day;
    const leapRow = document.getElementById("leap-row"), leap = document.getElementById("b-leap");
    const error = document.getElementById("b-error");
    const isLunar = () => form.elements.calendar?.value === "lunar";
    const syncLeap = () => {
        if (!leapRow) return;
        const y = Number(year.value), m = Number(month.value);
        leapRow.hidden = !(isLunar() && leapMonthOf(y) && leapMonthOf(y) === m);
        if (leapRow.hidden) leap.checked = false;
    };
    // 음력으로 넣으면 양력을, 양력으로 넣으면 음력을 바로 아래에 알려 준다.
    const convert = document.getElementById("b-convert");
    const syncConvert = () => {
        if (!convert) return;
        const y = Number(year.value), m = Number(month.value), d = Number(day.value);
        let text = "";
        if (y >= 1900 && y <= 2100 && m && d) {
            if (isLunar()) {
                const solar = toSolar({ year: y, month: m, day: d, leap: leap.checked });
                if (solar) text = `양력으로 ${longDate(solar)}이에요.`;
            } else {
                const solar = validSolar(y, m, d);
                const lunar = solar && fromSolar(solar);
                if (lunar) text = `음력으로는 ${lunarText(lunar)}이에요.`;
            }
        }
        convert.textContent = text;
        convert.hidden = !text;
    };
    form.addEventListener("input", () => { syncLeap(); syncConvert(); });
    form.addEventListener("change", () => { syncLeap(); syncConvert(); });

    const saved = loadBirthday();
    if (saved) {
        // 영어판에는 음력 칸이 없어 음력으로 저장한 생일도 양력으로 채운다.
        const lunarRadio = form.querySelector('input[value="lunar"]');
        const source = (lunarRadio && saved.lunar) || { year: Number(saved.solar.slice(0, 4)), month: Number(saved.solar.slice(5, 7)), day: Number(saved.solar.slice(8, 10)) };
        if (lunarRadio && saved.lunar) lunarRadio.checked = true;
        year.value = source.year; month.value = source.month; day.value = source.day;
        syncLeap();
        if (leap) leap.checked = !!saved.lunar?.leap;
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const y = Number(year.value), m = Number(month.value), d = Number(day.value);
        const thisYear = Number(TODAY.slice(0, 4));
        let solar = null, lunar = null;
        if (!(y >= 1900 && y <= thisYear)) {
            error.textContent = S.yearRange(thisYear);
        } else if (isLunar()) {
            lunar = { year: y, month: m, day: d, leap: leap.checked };
            solar = toSolar(lunar);
            error.textContent = solar ? "" : "그해 음력에는 없는 날이에요. 윤달이나 날짜를 확인해 주세요.";
        } else {
            solar = validSolar(y, m, d);
            error.textContent = solar ? "" : S.noSuchDate;
        }
        if (solar && solar > TODAY) { error.textContent = S.future; solar = null; }
        error.hidden = !error.textContent;
        if (!solar) return;
        saveBirthday({ solar, lunar });
        location.href = `${keyOf(Number(solar.slice(5, 7)), Number(solar.slice(8, 10)))}/`;
    });

    const other = document.getElementById("other");
    other.addEventListener("submit", (event) => {
        event.preventDefault();
        const value = other.elements[0].value; // YYYY-MM-DD
        if (value) location.href = `${value.slice(5, 7)}-${value.slice(8, 10)}/`;
    });

    initFriends();

    // 오늘의 도감
    const todayKey = TODAY.slice(5);
    document.getElementById("today-link").href = `${todayKey}/`;
    document.querySelector(`.days a[data-key="${todayKey}"]`)?.classList.add("today");
    const list = document.getElementById("today-list");
    const heading = document.querySelector("#today h2");
    heading.lastChild.textContent = S.todayHeading(Number(todayKey.slice(0, 2)), Number(todayKey.slice(3)));
    fetch("summary.json").then((r) => r.json()).then((summary) => {
        list.replaceChildren(...(summary[todayKey] ?? []).map(([name, desc, born]) => {
            const li = document.createElement("li");
            const b = document.createElement("b");
            b.textContent = name;
            const span = document.createElement("span");
            span.textContent = ` ${[born ? S.bornIn(born) : "", desc].filter(Boolean).join(" · ")}`;
            li.append(b, span);
            return li;
        }));
    }).catch(() => { list.innerHTML = `<li><span>${S.todayFailed}</span></li>`; });
}

// ── 친구 생일 모음(첫 화면) ── 이 브라우저의 localStorage에만 둔다.
function loadFriends() {
    try { return parseFriends(localStorage.getItem(FRIENDS_KEY)); } catch { return []; }
}

function saveFriends(list) {
    try { localStorage.setItem(FRIENDS_KEY, JSON.stringify(list)); } catch { /* 저장 못 해도 이번에는 보인다 */ }
}

function initFriends() {
    const listEl = document.getElementById("friend-list");
    const form = document.getElementById("friend-form");
    if (!listEl || !form) return;
    const error = document.getElementById("f-error");
    const xIcon = document.getElementById("friend-x")?.innerHTML ?? "×";
    let friends = loadFriends();

    const render = () => {
        if (!friends.length) {
            const li = document.createElement("li");
            li.className = "empty";
            li.textContent = S.friendsEmpty;
            listEl.replaceChildren(li);
            return;
        }
        listEl.replaceChildren(...sortFriends(friends, TODAY).map((f) => {
            const li = document.createElement("li");
            const days = daysUntil(f.month, f.day, TODAY);
            if (days === 0) li.classList.add("today");
            // 이름은 textContent로만 넣는다(이용자가 넣은 글).
            const link = document.createElement("a");
            link.href = `${dayKey(f)}/`;
            const b = document.createElement("b");
            b.textContent = f.name;
            const date = document.createElement("span");
            date.textContent = S.friendDate(f.month, f.day, f.year);
            link.append(b, date);
            const dday = document.createElement("span");
            dday.className = "dday";
            dday.textContent = S.friendDday(days);
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "icon-btn";
            remove.setAttribute("aria-label", S.friendDelete(f.name));
            remove.innerHTML = xIcon;
            remove.addEventListener("click", () => {
                if (!confirm(S.friendConfirm(f.name))) return;
                friends = friends.filter((x) => x.id !== f.id);
                saveFriends(friends);
                render();
            });
            li.append(link, dday, remove);
            return li;
        }));
    };

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const e = form.elements;
        const result = friends.length >= MAX_FRIENDS ? { error: "full" }
            : makeFriend({ name: e.name.value, month: e.month.value, day: e.day.value, year: e.year.value }, TODAY);
        error.textContent = result.error ? S.friendErrors[result.error] : "";
        error.hidden = !result.error;
        if (!result.friend) return;
        friends = [...friends, result.friend];
        saveFriends(friends);
        form.reset();
        render();
        e.name.focus();
    });
    render();
}

// ── 날짜 페이지 ──
function initDay() {
    const month = Number(document.body.dataset.month), day = Number(document.body.dataset.day);

    // 탭: 주소의 #births 같은 표시로 기억한다.
    const tabs = [...document.querySelectorAll(".tabs a")];
    const show = (id) => {
        tabs.forEach((t) => {
            const on = t.getAttribute("aria-controls") === id;
            t.setAttribute("aria-selected", on);
            document.getElementById(t.getAttribute("aria-controls")).classList.toggle("active", on);
        });
    };
    tabs.forEach((t) => t.addEventListener("click", (event) => {
        event.preventDefault();
        show(t.getAttribute("aria-controls"));
        history.replaceState(null, "", "#" + t.getAttribute("aria-controls"));
    }));
    const fromHash = () => show(tabs.some((t) => "#" + t.getAttribute("aria-controls") === location.hash) ? location.hash.slice(1) : "births");
    fromHash();
    window.addEventListener("hashchange", fromHash);

    // 정렬
    const list = document.getElementById("birth-list");
    document.querySelectorAll(".chip[data-sort]").forEach((chip) => chip.addEventListener("click", () => {
        document.querySelectorAll(".chip[data-sort]").forEach((c) => c.setAttribute("aria-pressed", c === chip));
        const items = [...list.children];
        const born = (li) => (li.dataset.born === "" ? null : Number(li.dataset.born));
        const sorters = {
            fame: (a, b) => Number(a.dataset.i) - Number(b.dataset.i),
            old: (a, b) => (born(a) ?? 1e9) - (born(b) ?? 1e9),
            new: (a, b) => (born(b) ?? -1e9) - (born(a) ?? -1e9),
        };
        list.append(...items.sort(sorters[chip.dataset.sort]));
    }));

    // 살아 있는 사람에게 오늘 기준 만 나이를 붙인다(페이지는 일주일에 한 번 만들어서 미리 넣지 않는다).
    document.querySelectorAll("#births .person").forEach((li) => {
        const born = Number(li.dataset.born);
        if (!li.dataset.born || li.dataset.died || born <= 0) return;
        const age = ageOn(born, month, day);
        if (age >= 0 && age <= 110) li.querySelector("[data-years]").textContent += S.age(age);
    });

    renderMine(month, day);

    document.getElementById("ask").addEventListener("submit", (event) => {
        event.preventDefault();
        const y = Number(event.target.elements.year.value);
        const error = document.getElementById("ask-error");
        const solar = validSolar(y, month, day);
        const ok = y >= 1900 && solar && solar <= TODAY;
        error.hidden = ok;
        error.textContent = ok ? "" : solar ? S.askYear : S.askNoDay(y, month, day);
        if (!ok) return;
        saveBirthday({ solar, lunar: null });
        renderMine(month, day);
    });

    const share = document.getElementById("share");
    share.addEventListener("click", async () => {
        const url = location.href.split("#")[0];
        try {
            if (navigator.share) await navigator.share({ title: document.title, url });
            else {
                await navigator.clipboard.writeText(url);
                share.lastChild.textContent = S.copied;
            }
        } catch { /* 공유 창을 닫거나 복사가 막히면 아무것도 하지 않는다. */ }
    });
}

/** 저장된 생일이 이 날짜면 앱처럼 요약 카드를 보여 주고 같은 해 사람·사건을 위로 올린다. */
function renderMine(month, day) {
    const mine = document.getElementById("mine"), ask = document.getElementById("ask");
    const saved = loadBirthday();
    const matches = saved && Number(saved.solar.slice(5, 7)) === month && Number(saved.solar.slice(8, 10)) === day;
    ask.hidden = !!matches;
    mine.hidden = !matches;
    // 생일 결과를 본 자리에서만 운세 앱으로 이어 준다(build.mjs fortuneLink).
    const fortune = document.getElementById("fortune");
    if (fortune) fortune.hidden = !matches;
    if (!matches) {
        if (saved) {
            const [m, d] = [Number(saved.solar.slice(5, 7)), Number(saved.solar.slice(8, 10))];
            const link = document.createElement("p");
            link.className = "years";
            link.innerHTML = S.myBirthdayIs(`../${keyOf(m, d)}/`, m, d);
            if (!ask.querySelector(".years")) ask.append(link);
        }
        return;
    }

    const born = Number(saved.solar.slice(0, 4));
    const next = saved.lunar ? nextLunarBirthday(saved.lunar, TODAY) : nextSolarBirthday(month, day);
    const until = next ? daysBetween(TODAY, next) : null;
    const lived = daysBetween(saved.solar, TODAY) + 1;
    const births = document.querySelectorAll("#birth-list .person");
    const sameYear = [...births].filter((li) => Number(li.dataset.born) === born);
    // 음력은 한국어판에만 보여 준다(앱과 같다).
    const solarLunar = saved.lunar || EN ? null : fromSolar(saved.solar);
    const lunarLine = saved.lunar && !EN
        ? `<p class="sub">음력 ${lunarText(saved.lunar)}생${next ? ` · 다음 생일 양력 ${Number(next.slice(5, 7))}월 ${Number(next.slice(8, 10))}일` : ""}</p>`
        : solarLunar ? `<p class="sub">음력 ${lunarText(solarLunar)}</p>` : "";
    const moon = moonOn(saved.solar);
    const dday = until === 0 ? S.birthdayToday : until == null ? "" : S.untilNext(until, !!saved.lunar);
    mine.innerHTML = `
      <p class="sub">${S.bornLine(longDate(saved.solar))}</p>${lunarLine}
      <p class="big">${S.bigAge(ageOn(born, month, day))}</p>
      <p class="line">${dday}</p>
      <p class="sub">${S.lived(lived)}</p>
      <p class="line">${S.sameDay(births.length, sameYear.length)}</p>
      <div class="moon">${moonSvg(moon)}<div><p class="line">${S.moonTitle(moon.phase)}</p><p class="sub">${S.moonDetail(moon.age.toFixed(1), moon.percent)}</p></div></div>
      <div class="actions"><button class="btn ghost small" type="button" id="forget">${S.forget}</button></div>`;
    document.getElementById("forget").addEventListener("click", () => {
        saveBirthday(null);
        location.reload();
    });

    // 같은 해 같은 날 태어난 사람(금색), 내가 태어난 날 떠난 사람, 그해 그날의 사건을 위로 모은다.
    const lift = (boxId, items, cls) => {
        const box = document.getElementById(boxId);
        if (!box || !items.length) return;
        box.hidden = false;
        box.querySelector("ol").replaceChildren(...items.map((el) => {
            const copy = el.cloneNode(true);
            copy.classList.add(cls);
            return copy;
        }));
    };
    renderWeather(saved.solar);
    lift("twins", sameYear, "twin");
    // 원래 목록만 본다(위로 모아 둔 복사본은 빼고).
    lift("same-day-deaths", [...document.querySelectorAll("#deaths > ol.people > .person")].filter((li) => Number(li.dataset.died) === born), "twin");
    lift("my-year", [...document.querySelectorAll("#events > ol.events > .event")].filter((li) => Number(li.dataset.year) === born), "mine-year");
}

const WEATHER_KEY = "datebook.weather";

function weatherPrefs() {
    try { return { station: 108, auto: false, ...JSON.parse(localStorage.getItem(WEATHER_KEY) || "{}") }; } catch { return { station: 108, auto: false }; }
}

function saveWeatherPrefs(prefs) {
    try { localStorage.setItem(WEATHER_KEY, JSON.stringify(prefs)); } catch { /* 저장 못 해도 이번에는 보인다 */ }
}

/** 해마다 파일(연도별 한 번만 받는다). 없으면(404) null. */
const yearFiles = new Map();
function loadYearFile(year) {
    if (!yearFiles.has(year)) {
        yearFiles.set(year, fetch(yearFileUrl(year)).then(async (r) => {
            if (r.status === 404) return null;
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return splitYearFile(await r.arrayBuffer());
        }).catch((e) => { yearFiles.delete(year); throw e; }));
    }
    return yearFiles.get(year);
}

/** 해마다 파일 → (없으면) Open-Meteo. 기록이 없으면 null. */
async function findWeather(station, iso, support) {
    let parts = null;
    try { parts = await loadYearFile(Number(iso.slice(0, 4))); } catch { /* 파일을 못 받으면 Open-Meteo로 */ }
    const fromFile = parts ? dayFromYearFile(parts, station.id, iso) : undefined;
    if (fromFile !== undefined) return fromFile;
    if (support === "too-early") return { tooEarly: true };
    const response = await fetch(archiveUrl(station, iso));
    return parseArchive(await response.json(), iso);
}

/** 내 생일 카드 아래 "그날의 날씨". 처음엔 버튼, 한 번 보면 이후 자동. */
function renderWeather(solar) {
    const card = document.getElementById("weather");
    if (!card) return;
    const body = document.getElementById("weather-body");
    const select = document.getElementById("weather-station");
    const prefs = weatherPrefs();
    select.value = String(stationById(prefs.station).id);
    card.hidden = false;

    // <template> 안의 요소는 .content에서 찾아야 한다.
    const iconOf = (name) => document.getElementById("weather-icons")?.content.querySelector(`[data-icon="${name}"]`)?.innerHTML ?? "";
    const message = (text) => { body.innerHTML = `<p class="sub">${text}</p>`; };
    const support = supports(solar, TODAY);
    if (support === "future") { card.hidden = true; return; }

    let request = 0;
    const load = async () => {
        const station = stationById(select.value);
        const mine = ++request;
        message("날씨 기록을 찾는 중…");
        try {
            const day = await findWeather(station, solar, support);
            if (mine !== request) return;
            if (day?.tooEarly) return message(`${solar.slice(0, 4)}년은 날씨 자료(1940년부터)보다 앞서서 볼 수 없어요.`);
            if (!day) return message(`그날 ${station.name} 날씨 기록이 아직 없어요.`);
            body.innerHTML = `<div class="weather-day"><span class="weather-icon">${iconOf(skyOfDay(day).icon)}</span>
              <div><p class="line">${headline(day)}</p><p class="sub">${temperatures(day)}</p></div></div>`;
        } catch {
            if (mine !== request) return;
            body.innerHTML = `<p class="sub">날씨를 불러오지 못했어요. 인터넷 연결을 확인해주세요.</p>
              <button class="btn ghost small" type="button" id="weather-retry">다시 시도</button>`;
            document.getElementById("weather-retry").addEventListener("click", load);
        }
    };
    const ask = () => {
        body.innerHTML = `<p class="sub">그날 고른 지역의 날씨를 찾아볼 수 있어요. 누르면 그 해의 기상청 기록 파일을 받고, 파일에 없는 날만 Open-Meteo에 날짜와 관측소 위치를 보내요.</p>
          <button class="btn small" type="button" id="weather-show">그날의 날씨 보기</button>`;
        document.getElementById("weather-show").addEventListener("click", () => {
            saveWeatherPrefs({ ...weatherPrefs(), auto: true });
            load();
        });
    };
    select.addEventListener("change", () => {
        saveWeatherPrefs({ ...weatherPrefs(), station: Number(select.value) });
        if (weatherPrefs().auto) load();
    });
    if (prefs.auto) load(); else ask();
}

if (document.body.dataset.page === "home") initHome();
if (document.body.dataset.page === "day") initDay();
