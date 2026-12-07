import { test } from "node:test";
import assert from "node:assert/strict";
import { STATIONS, archiveUrl, headline, parseArchive, skyOf, stationById, supports, temperatures } from "../lib/weather.mjs";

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
