import { test } from "node:test";
import assert from "node:assert/strict";
import { STATIONS, archiveUrl, dayFromYearFile, headline, parseArchive, skyOf, skyOfDay, splitYearFile, stationById, supports, temperatures, yearFileUrl } from "../lib/weather.mjs";

const sample = {
    daily: {
        time: ["1990-03-15"],
        temperature_2m_max: [11.04],
        temperature_2m_min: [5.2],
        precipitation_sum: [12.5],
        snowfall_sum: [0],
        weather_code: [63],
    },
};

test("하루 날씨를 읽고 앱과 같은 문구로 보여 준다", () => {
    const day = parseArchive(sample, "1990-03-15");
    assert.equal(headline(day), "비 12.5mm");
    assert.equal(temperatures(day), "최고 11.0° / 최저 5.2°");
});

test("빈 값·다른 날짜·오류 응답", () => {
    const empty = { daily: { time: ["1990-03-15"], temperature_2m_max: [null], temperature_2m_min: [null], weather_code: [null] } };
    assert.equal(parseArchive(empty, "1990-03-15"), null);
    assert.equal(parseArchive(sample, "1990-03-16"), null);
    assert.throws(() => parseArchive({ error: true, reason: "Parameter 'start_date' is out of allowed range" }, "1930-01-01"), /out of allowed range/);
});

test("WMO 코드 → 하늘", () => {
    assert.equal(skyOf(0).label, "맑음");
    assert.equal(skyOf(2).label, "구름많음");
    assert.equal(skyOf(3).label, "흐림");
    assert.equal(skyOf(45).icon, "tabler-cloud-fog");
    assert.equal(skyOf(53).label, "이슬비");
    assert.equal(skyOf(81).key, "rain");
    assert.equal(skyOf(75).key, "snow");
    assert.equal(skyOf(96).key, "storm");
    assert.equal(skyOf(null).key, "unknown");
    // 맑은 날이지만 눈이 쌓였으면 덧붙인다.
    assert.equal(headline({ code: 3, rain: 1, snow: 2.4, max: 0, min: -3 }), "흐림, 눈 2.4cm");
});

test("요청 주소에는 관측소 좌표와 그날 하루만 들어간다", () => {
    const url = new URL(archiveUrl(stationById(159), "1990-03-15"));
    assert.equal(url.hostname, "archive-api.open-meteo.com");
    assert.equal(url.searchParams.get("latitude"), "35.105");
    assert.equal(url.searchParams.get("start_date"), "1990-03-15");
    assert.equal(url.searchParams.get("end_date"), "1990-03-15");
    assert.equal(url.searchParams.get("timezone"), "Asia/Seoul");
});

test("지원하는 날짜와 관측소 목록", () => {
    assert.equal(supports("1939-12-31", "2026-12-05"), "too-early");
    assert.equal(supports("2026-12-05", "2026-12-05"), "future");
    assert.equal(supports("1990-03-15", "2026-12-05"), "ok");
    assert.equal(STATIONS.length, 19);
    assert.equal(stationById(999).name, "서울");
});

/** weather-data/build.mjs와 같은 형식의 작은 해마다 파일. */
function yearFile(stations) {
    const parts = stations.map(({ id, first, rows }) => {
        const b = Buffer.alloc(8 + rows.length * 7);
        b.writeInt32LE(Math.floor(Date.parse(first) / 86400000), 0);
        b.writeInt32LE(rows.length, 4);
        rows.forEach(([max, min, rain, sky], i) => {
            const o = 8 + i * 7;
            b.writeInt16LE(max ?? -32768, o); b.writeInt16LE(min ?? -32768, o + 2);
            b.writeUInt16LE(rain, o + 4); b.writeUInt8(sky, o + 6);
        });
        const head = Buffer.alloc(6); head.writeInt16LE(id, 0); head.writeInt32LE(b.length, 2);
        return Buffer.concat([head, b]);
    });
    const top = Buffer.alloc(2); top.writeInt16LE(parts.length, 0);
    const all = Buffer.concat([top, ...parts]);
    return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);
}

test("해마다 파일(khcompany.app/weather-data)에서 그날을 찾는다", () => {
    const parts = splitYearFile(yearFile([
        { id: 108, first: "2026-01-01", rows: [[31, -52, 0, 0], [20, -10, 125, 4], [null, null, 0, 255]] },
        { id: 159, first: "2026-01-01", rows: [[80, 10, 0, 2]] },
    ]));
    const clear = dayFromYearFile(parts, 108, "2026-01-01");
    assert.equal(headline(clear), "맑음");
    assert.equal(temperatures(clear), "최고 3.1° / 최저 -5.2°");
    assert.equal(skyOfDay(clear).icon, "tabler-sun");
    assert.equal(headline(dayFromYearFile(parts, 108, "2026-01-02")), "비 12.5mm");
    assert.equal(headline(dayFromYearFile(parts, 159, "2026-01-01")), "흐림");
    // 덮지만 비어 있으면 null(자료 없음), 덮지 않으면 undefined(Open-Meteo로).
    assert.equal(dayFromYearFile(parts, 108, "2026-01-03"), null);
    assert.equal(dayFromYearFile(parts, 108, "2026-01-04"), undefined);
    assert.equal(dayFromYearFile(parts, 999, "2026-01-01"), undefined);
    assert.equal(yearFileUrl(1990), "https://khcompany.app/weather-data/1990.bin");
    assert.throws(() => splitYearFile(yearFile([{ id: 108, first: "2026-01-01", rows: [[1, 1, 0, 0]] }]).slice(0, 12)));
});
