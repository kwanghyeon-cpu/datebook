// 그날의 날씨(웹). 앱(app/.../data/Weather.kt)과 같은 순서로 찾는다.
// 1) khcompany.app/weather-data의 해마다 파일(<연도>.bin, 기상청 ASOS 일자료, 공공누리 제1유형). 앱과 같은 자료.
// 2) 그 해 파일이 없거나 그날을 덮지 못하면 Open-Meteo 과거 날씨(ERA5 재분석, 1940년~, 무료 등급 비상업).
//    자료 조건: CC BY 4.0, 보여 주는 자리 옆에 "Weather data by Open-Meteo.com" 링크.
// 위치는 쓰지 않는다. 앱과 같은 관측소 목록에서 고른 지점의 좌표와 날짜만 보낸다.

/** 앱(Stations)과 같은 순서·번호. 좌표는 기상청 관측소 근처. */
export const STATIONS = [
    { id: 108, name: "서울", lat: 37.571, lon: 126.966 },
    { id: 112, name: "인천", lat: 37.478, lon: 126.625 },
    { id: 119, name: "수원", lat: 37.257, lon: 126.983 },
    { id: 101, name: "춘천", lat: 37.903, lon: 127.736 },
    { id: 105, name: "강릉", lat: 37.751, lon: 128.891 },
    { id: 131, name: "청주", lat: 36.639, lon: 127.441 },
    { id: 133, name: "대전", lat: 36.372, lon: 127.372 },
    { id: 146, name: "전주", lat: 35.822, lon: 127.155 },
    { id: 156, name: "광주", lat: 35.173, lon: 126.892 },
    { id: 165, name: "목포", lat: 34.817, lon: 126.381 },
    { id: 168, name: "여수", lat: 34.739, lon: 127.741 },
    { id: 143, name: "대구", lat: 35.878, lon: 128.653 },
    { id: 136, name: "안동", lat: 36.573, lon: 128.707 },
    { id: 138, name: "포항", lat: 36.033, lon: 129.380 },
    { id: 152, name: "울산", lat: 35.582, lon: 129.335 },
    { id: 155, name: "창원", lat: 35.170, lon: 128.573 },
    { id: 159, name: "부산", lat: 35.105, lon: 129.032 },
    { id: 184, name: "제주", lat: 33.514, lon: 126.530 },
    { id: 189, name: "서귀포", lat: 33.246, lon: 126.565 },
];

export const stationById = (id) => STATIONS.find((s) => s.id === Number(id)) ?? STATIONS[0];

/** Open-Meteo 과거 자료가 시작하는 날. */
export const FIRST_DAY = "1940-01-01";

/** 자료가 있을 수 있는 날인지: 1940년 이후, 오늘보다 앞. (최근 며칠은 아직 없을 수 있어 화면에서 "자료 없음"으로 처리) */
export function supports(iso, today) {
    if (iso < FIRST_DAY) return "too-early";
    if (iso >= today) return "future";
    return "ok";
}

export function archiveUrl(station, iso) {
    const params = new URLSearchParams({
        latitude: String(station.lat),
        longitude: String(station.lon),
        start_date: iso,
        end_date: iso,
        daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,weather_code",
        timezone: "Asia/Seoul",
    });
    return `https://archive-api.open-meteo.com/v1/archive?${params}`;
}

export const YEAR_FILE_BASE = "https://khcompany.app/weather-data/";
export const yearFileUrl = (year) => `${YEAR_FILE_BASE}${year}.bin`;

/**
 * 해마다 파일을 관측소별로 나눈다(리틀 엔디언). 형식은 weather-data/README.md, 앱의 WeatherYearFile.split과 같다.
 * int16 관측소 수, 관측소마다 int16 번호·int32 길이·자료. 자료: int32 첫날 epochDay, int32 날 수, 하루 7바이트.
 */
export function splitYearFile(buffer) {
    const view = new DataView(buffer);
    const n = view.getInt16(0, true);
    if (n < 1 || n > 100) throw new Error(`관측소 수 ${n}`);
    const out = new Map();
    let o = 2;
    for (let k = 0; k < n; k++) {
        const stn = view.getInt16(o, true);
        const len = view.getInt32(o + 2, true);
        if (len < 8 || o + 6 + len > buffer.byteLength) throw new Error(`길이 ${len}`);
        const first = view.getInt32(o + 6, true);
        const count = view.getInt32(o + 10, true);
        if (8 + count * 7 !== len) throw new Error("날 수가 길이와 다름");
        out.set(stn, { first, count, offset: o + 14, view });
        o += 6 + len;
    }
    return out;
}

const epochDayOf = (iso) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

/** 앱의 Sky 순서(0~7). 255는 모름. */
const FILE_SKY = ["clear", "partly", "overcast", "fog", "rain", "storm", "snow", "dry"];

/**
 * 해마다 파일에서 그날. 관측소 자료가 그날을 덮지 않으면 undefined(다른 곳에서 찾기), 덮지만 기록이 비었으면 null(자료 없음).
 */
export function dayFromYearFile(parts, stationId, iso) {
    const part = parts.get(Number(stationId));
    if (!part) return undefined;
    const i = epochDayOf(iso) - part.first;
    if (i < 0 || i >= part.count) return undefined;
    const o = part.offset + i * 7;
    const max = part.view.getInt16(o, true);
    const min = part.view.getInt16(o + 2, true);
    const rain = part.view.getUint16(o + 4, true);
    const sky = FILE_SKY[part.view.getUint8(o + 6)] ?? null;
    const day = {
        max: max === -32768 ? null : max / 10,
        min: min === -32768 ? null : min / 10,
        rain: rain > 0 ? rain / 10 : null,
        snow: null,
        code: null,
        sky,
        source: "kma",
    };
    if (day.max == null && day.min == null && sky == null) return null;
    return day;
}

const SKY_INFO = {
    clear: { key: "clear", label: "맑음", icon: "tabler-sun" },
    partly: { key: "partly", label: "구름많음", icon: "tabler-cloud" },
    overcast: { key: "overcast", label: "흐림", icon: "tabler-cloud" },
    fog: { key: "fog", label: "안개", icon: "tabler-cloud-fog" },
    rain: { key: "rain", label: "비", icon: "tabler-cloud-rain" },
    storm: { key: "storm", label: "뇌우", icon: "tabler-cloud-storm" },
    snow: { key: "snow", label: "눈", icon: "tabler-snowflake" },
    dry: { key: "dry", label: "비 없음", icon: "tabler-cloud" },
};

/** 그날의 하늘: 해마다 파일은 판정된 하늘(sky), Open-Meteo는 WMO 코드(code). */
export function skyOfDay(day) {
    return (day.sky && SKY_INFO[day.sky]) || skyOf(day.code);
}

/** WMO 날씨 코드 → 하늘(앱의 Sky와 같은 이름과 아이콘). */
export function skyOf(code) {
    if (code == null) return { key: "unknown", label: "하늘 기록 없음", icon: "tabler-cloud" };
    if (code <= 1) return { key: "clear", label: "맑음", icon: "tabler-sun" };
    if (code === 2) return { key: "partly", label: "구름많음", icon: "tabler-cloud" };
    if (code === 3) return { key: "overcast", label: "흐림", icon: "tabler-cloud" };
    if (code === 45 || code === 48) return { key: "fog", label: "안개", icon: "tabler-cloud-fog" };
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { key: "snow", label: "눈", icon: "tabler-snowflake" };
    if (code >= 95) return { key: "storm", label: "뇌우", icon: "tabler-cloud-storm" };
    if (code >= 51 && code <= 57) return { key: "rain", label: "이슬비", icon: "tabler-cloud-rain" };
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { key: "rain", label: "비", icon: "tabler-cloud-rain" };
    return { key: "unknown", label: "하늘 기록 없음", icon: "tabler-cloud" };
}

/** 응답에서 그날 하루를 꺼낸다. 값이 모두 비었으면 null(자료 없음). 오류 응답이면 예외. */
export function parseArchive(json, iso) {
    if (json?.error) throw new Error(json.reason || "Open-Meteo 오류");
    const daily = json?.daily;
    const i = daily?.time?.indexOf(iso) ?? -1;
    if (i < 0) return null;
    const pick = (name) => {
        const v = daily[name]?.[i];
        return typeof v === "number" && Number.isFinite(v) ? v : null;
    };
    const day = {
        max: pick("temperature_2m_max"),
        min: pick("temperature_2m_min"),
        rain: pick("precipitation_sum"),
        snow: pick("snowfall_sum"),
        code: pick("weather_code"),
    };
    if (day.max == null && day.min == null && day.code == null) return null;
    return day;
}

const one = (v) => v.toFixed(1);

/** "비 12.5mm", "눈 3.0cm", "맑음". */
export function headline(day) {
    const sky = skyOfDay(day);
    let text = sky.label;
    if (day.snow > 0) text += sky.key === "snow" ? ` ${one(day.snow)}cm` : `, 눈 ${one(day.snow)}cm`;
    else if (day.rain > 0) text += sky.key === "rain" || sky.key === "storm" ? ` ${one(day.rain)}mm` : `, 비 ${one(day.rain)}mm`;
    return text;
}

/** "최고 21.3° / 최저 14.0°". */
export function temperatures(day) {
    if (day.max != null && day.min != null) return `최고 ${one(day.max)}° / 최저 ${one(day.min)}°`;
    if (day.max != null) return `최고 ${one(day.max)}°`;
    if (day.min != null) return `최저 ${one(day.min)}°`;
    return "";
}
