// 영어 위키백과 날짜 문서(예: "March 15")의 위키텍스트를 읽는다. 웹 영어판(/en/)이 쓴다.
// 앱의 data/EnglishDayPageParser.kt를 그대로 옮긴 것이다. 한쪽을 고치면 다른 쪽도 고친다.
//
//   ==Events==
//   ===Pre-1600===
//   *[[44 BC]] &ndash; [[Assassination of Julius Caesar|Julius Caesar]] is assassinated ...
//   ==Births==
//   *[[1767]] &ndash; [[Andrew Jackson]], American general and politician (died 1845)
//   ==Holidays and observances==
//   *Christian [[feast day]]:
//   **[[Longinus]]
// 해 아래에 "**"로 여러 줄을 묶기도 한다("*[[1990]]" 다음 "** …").
import { clean, plain } from "./parse.mjs";

const HEADING = /^(=+)\s*(.*?)\s*=+$/;
const LINK_SOURCE = String.raw`\[\[([^\[\]|]+)(?:\|([^\[\]]*))?\]\]`;
const link = () => new RegExp(LINK_SOURCE, "g");
const YEAR_TEXT = String.raw`(?:AD\s*)?(\d{1,4})(\s*BC)?`;
const YEAR_TITLE = new RegExp(`^${YEAR_TEXT}$`);
// "[[1949|1849]]"처럼 링크 대상과 보이는 해가 다르면(문서의 실수) 보이는 해를 쓴다.
const YEAR_PREFIX = new RegExp(String.raw`^(?:\[\[)?${YEAR_TEXT}(?:\|${YEAR_TEXT})?(?:\]\])?\s*(?:[–—‐-]\s*(.*))?$`);
const OTHER_YEAR = new RegExp(String.raw`\(\s*(born|died|b\.|d\.)\s*(?:c\.\s*)?(?:\[\[)?${YEAR_TEXT}(?:\]\])?\s*\)`, "i");

const yearOf = (digits, bc) => (bc && bc.trim() ? -Number(digits) : Number(digits));

export function yearLabelEn(year) {
    return year < 0 ? `${-year} BC` : `${year}`;
}

/** 링크 안의 쉼표("[[Washington, D.C.]]")는 건너뛴 첫 쉼표 위치. */
function commaOutsideLinks(text) {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
        if (text.startsWith("[[", i)) { depth++; i++; continue; }
        if (text.startsWith("]]", i)) { depth = Math.max(0, depth - 1); i++; continue; }
        if (text[i] === "," && depth === 0) return i;
    }
    return -1;
}

/** 본문 링크 중 이름이 가장 긴 것을 대표 문서로 본다(한국어 파서와 같은 규칙). */
function mainTitle(text) {
    let best = null;
    for (const m of text.matchAll(link())) {
        const target = m[1].trim();
        if (target.startsWith(":") || YEAR_TITLE.test(target)) continue;
        const label = plain(m[0]);
        if (!best || label.length > best.label.length) best = { target, label };
    }
    return best?.target ?? null;
}

/**
 * "[[Andrew Jackson]], American general and politician (died 1845)".
 * 이름은 쉼표 앞 첫 링크, 설명은 쉼표 뒤. 링크가 없으면 쉼표 앞 글자가 이름이다.
 */
export function parsePersonEn(year, text, died = false) {
    // "Casualties of the September 11 attacks: see [[:Category:…]]" 같은 안내 줄은 사람이 아니다.
    if (text.includes("[[:Category:")) return null;
    const other = text.match(OTHER_YEAR);
    const otherYear = other ? yearOf(other[2], other[3]) : null;
    const rest = (other ? text.slice(0, other.index) + text.slice(other.index + other[0].length) : text)
        .trim().replace(/[., ]+$/, "");
    const comma = commaOutsideLinks(rest);
    const head = comma >= 0 ? rest.slice(0, comma) : rest;
    const description = comma >= 0 ? plain(rest.slice(comma + 1)) : "";
    const first = head.match(new RegExp(LINK_SOURCE));
    const nameLink = first && !YEAR_TITLE.test(first[1].trim()) ? first : null;
    const name = plain(head);
    if (!name || YEAR_TITLE.test(name)) return null;
    const title = nameLink?.[1]?.trim();
    return {
        name,
        title: title && !title.startsWith(":") ? title : null,
        description,
        birthYear: died ? otherYear : year,
        deathYear: died ? year : otherYear,
        note: null,
    };
}

function parseEvent(year, text) {
    const plainText = plain(text);
    return plainText ? { year, text: plainText, title: mainTitle(text), isCulture: false } : null;
}

function parseHoliday(text, group) {
    const plainText = plain(text);
    if (!plainText) return null;
    return { text: group ? `${plainText} · ${group}` : plainText, title: mainTitle(text) };
}

export function parseEn(month, day, wikitext) {
    const events = [], births = [], deaths = [], holidays = [];
    let section = "";
    let pendingYear = null;
    // 기념일의 "*Christian feast day:" 같은 묶음 제목. 아래 "**" 줄들 앞에 붙인다.
    let holidayGroup = null;

    const add = (year, text, depth) => {
        let item = null;
        if (section.startsWith("event")) (item = parseEvent(year, text)) && events.push(item);
        else if (section.startsWith("birth")) (item = parsePersonEn(year, text, false)) && births.push(item);
        else if (section.startsWith("death")) (item = parsePersonEn(year, text, true)) && deaths.push(item);
        else if (section.startsWith("holiday")) {
            const plainText = plain(text);
            if (depth === 1 && plainText.endsWith(":")) {
                holidayGroup = plainText.slice(0, -1).trim();
                return;
            }
            if (depth === 1) holidayGroup = null;
            (item = parseHoliday(text, depth > 1 ? holidayGroup : null)) && holidays.push(item);
        }
    };

    const lines = clean(wikitext).split("\n").map((l) => l.trim());
    lines.forEach((line, index) => {
        const heading = line.match(HEADING);
        if (heading) {
            if (heading[1].length === 2) section = heading[2].toLowerCase();
            pendingYear = null;
            holidayGroup = null;
            return;
        }
        if (!line.startsWith("*")) return;
        const depth = line.match(/^\*+/)[0].length;
        const body = line.slice(depth).trim();
        if (!body) return;
        if (section.startsWith("holiday")) return add(null, body, depth);
        if (depth > 1) return add(pendingYear, body, depth);
        const match = body.match(YEAR_PREFIX);
        if (!match) {
            pendingYear = null;
            return add(null, body, depth);
        }
        const year = match[3] ? yearOf(match[3], match[4]) : yearOf(match[1], match[2]);
        const rest = (match[5] ?? "").trim();
        // 아래에 "**" 줄이 이어지면 이 줄은 묶음 제목("…사망자:")이고, 아래 줄들이 이 해를 쓴다.
        const groupHeading = lines[index + 1]?.startsWith("**") || rest.endsWith(":");
        pendingYear = year;
        if (rest && !(groupHeading && !section.startsWith("event"))) add(year, rest, depth);
    });
    return { month, day, events, births, deaths, holidays };
}

export const wikiUrlEn = (title) => "https://en.wikipedia.org/wiki/" + encodeURIComponent(title.replaceAll(" ", "_"));
