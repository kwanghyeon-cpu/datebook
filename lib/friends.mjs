// 날짜도감 웹의 "친구 생일 모음". 이 브라우저의 localStorage에만 둔다(어디로도 보내지 않는다).
// 앱처럼 알림은 줄 수 없어서 화면에 "알림은 앱에서" 버튼을 둔다(site/app.mjs, scripts/build.mjs).

export const FRIENDS_KEY = "datebook.friends";
export const MAX_FRIENDS = 200;

const pad = (n) => String(n).padStart(2, "0");
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y, m) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** 저장된 글을 읽는다. 깨졌거나 이상한 항목은 버린다. */
export function parseFriends(text) {
    let list;
    try { list = JSON.parse(text || "[]"); } catch { return []; }
    if (!Array.isArray(list)) return [];
    return list.filter((f) => f && typeof f.name === "string" && f.name.trim() &&
        Number.isInteger(f.month) && f.month >= 1 && f.month <= 12 &&
        Number.isInteger(f.day) && f.day >= 1 && f.day <= daysIn(2024, f.month) &&
        (f.year == null || Number.isInteger(f.year)))
        .slice(0, MAX_FRIENDS)
        .map((f) => ({ id: String(f.id ?? `${f.name}-${f.month}-${f.day}`), name: f.name.trim().slice(0, 20), month: f.month, day: f.day, ...(f.year ? { year: f.year } : {}) }));
}

/**
 * 입력 확인. 해는 비워도 된다(월·일만으로 다음 생일을 센다).
 * 돌려주는 값: { friend } 또는 { error: "name" | "date" | "year" | "future" }.
 */
export function makeFriend({ name, month, day, year }, today, id = `${Date.now()}`) {
    const n = String(name ?? "").trim();
    if (!n) return { error: "name" };
    const m = Number(month), d = Number(day);
    const thisYear = Number(today.slice(0, 4));
    const y = String(year ?? "").trim() === "" ? null : Number(year);
    if (y != null && !(Number.isInteger(y) && y >= 1900 && y <= thisYear)) return { error: "year" };
    if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > daysIn(y ?? 2024, m)) return { error: "date" };
    if (y != null && `${y}-${pad(m)}-${pad(d)}` > today) return { error: "future" };
    return { friend: { id, name: n.slice(0, 20), month: m, day: d, ...(y != null ? { year: y } : {}) } };
}

/** 오늘부터 다음 생일까지 며칠(오늘이면 0). 2월 29일은 평년에 2월 28일. */
export function daysUntil(month, day, today) {
    const y = Number(today.slice(0, 4));
    const start = Date.UTC(y, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
    for (const year of [y, y + 1]) {
        const d = Math.min(day, daysIn(year, month));
        const t = Date.UTC(year, month - 1, d);
        if (t >= start) return Math.round((t - start) / 86400000);
    }
    return 0;
}

/** 다가오는 생일 순. */
export function sortFriends(list, today) {
    return [...list].sort((a, b) => daysUntil(a.month, a.day, today) - daysUntil(b.month, b.day, today) || a.name.localeCompare(b.name));
}

/** 그 날짜 페이지 주소의 MM-DD. */
export const dayKey = (f) => `${pad(f.month)}-${pad(f.day)}`;
