// 그날의 달. 앱의 data/Moon.kt와 같은 계산(Jean Meeus 『Astronomical Algorithms』 47장의 주요 항만 쓴 근사식).
// 브라우저와 Node에서 함께 쓴다.

const SYNODIC_MONTH = 29.530588853;
const PRINCIPAL_WINDOW = 12.2; // 삭·상현·보름·하현으로 부르는 폭(도). 달은 하루에 약 12.2도 움직인다.

const rad = (deg) => (deg * Math.PI) / 180;
const norm = (deg) => deg - 360 * Math.floor(deg / 360);

export const PHASE_NAMES = {
    new: "새달(삭)", waxingCrescent: "초승달", firstQuarter: "상현달", waxingGibbous: "차오르는 달",
    full: "보름달", waningGibbous: "기우는 달", lastQuarter: "하현달", waningCrescent: "그믐달",
};
/** 영어판(앱의 EnTexts.moonTitle과 같은 이름). */
export const PHASE_NAMES_EN = {
    new: "New moon", waxingCrescent: "Waxing crescent", firstQuarter: "First quarter", waxingGibbous: "Waxing gibbous",
    full: "Full moon", waningGibbous: "Waning gibbous", lastQuarter: "Last quarter", waningCrescent: "Waning crescent",
};

export function phaseOf(elongation) {
    const near = (t) => Math.min(norm(elongation - t), norm(t - elongation)) <= PRINCIPAL_WINDOW;
    if (near(0)) return "new";
    if (near(90)) return "firstQuarter";
    if (near(180)) return "full";
    if (near(270)) return "lastQuarter";
    if (elongation < 90) return "waxingCrescent";
    if (elongation < 180) return "waxingGibbous";
    if (elongation < 270) return "waningGibbous";
    return "waningCrescent";
}

/** "YYYY-MM-DD"의 정오(UTC+[offsetHours], 기본 한국 시각) 달. */
export function moonOn(iso, offsetHours = 9) {
    const [y, m, d0] = iso.split("-").map(Number);
    const ms = Date.UTC(y, m - 1, d0, 12 - offsetHours);
    const d = ms / 86400000 + 2440587.5 - 2451545.0;

    const sunM = rad(357.5291 + 0.98560028 * d);
    const sunLon = 280.4665 + 0.98564736 * d + 1.915 * Math.sin(sunM) + 0.020 * Math.sin(2 * sunM);

    const l = 218.3165 + 13.17639648 * d;
    const mm = rad(134.9634 + 13.06499295 * d);
    const dd = rad(297.8502 + 12.19074912 * d);
    const f = rad(93.2721 + 13.22935024 * d);
    const moonLon = l
        + 6.289 * Math.sin(mm)
        + 1.274 * Math.sin(2 * dd - mm)
        + 0.658 * Math.sin(2 * dd)
        + 0.214 * Math.sin(2 * mm)
        - 0.186 * Math.sin(sunM)
        - 0.059 * Math.sin(2 * dd - 2 * mm)
        - 0.057 * Math.sin(2 * dd - sunM - mm)
        + 0.053 * Math.sin(2 * dd + mm)
        + 0.046 * Math.sin(2 * dd - sunM)
        + 0.041 * Math.sin(mm - sunM)
        - 0.035 * Math.sin(dd)
        - 0.031 * Math.sin(sunM + mm)
        - 0.015 * Math.sin(2 * f - 2 * dd)
        + 0.011 * Math.sin(mm - 4 * dd);

    const elongation = norm(moonLon - sunLon);
    const illumination = (1 - Math.cos(rad(elongation))) / 2;
    return {
        elongation,
        age: (elongation / 360) * SYNODIC_MONTH,
        illumination,
        percent: Math.round(illumination * 100),
        waxing: elongation < 180,
        phase: phaseOf(elongation),
    };
}

/** 달 모양 SVG(북반구에서 본 모양: 차오를 땐 오른쪽, 기울 땐 왼쪽이 밝다). 색은 CSS(.moon-shade, .moon-lit)로 준다. */
export function moonSvg(moon, size = 40) {
    const r = 20, k = moon.illumination;
    let lit = "";
    if (k > 0.005) {
        const w = (r * Math.abs(1 - 2 * k)).toFixed(2);
        // 밝은 쪽 반원 + 명암 경계 반타원. 초승달 쪽은 경계가 밝은 쪽으로, 차오른 달은 어두운 쪽으로 부푼다.
        const sweep = k < 0.5 ? 0 : 1;
        const d = `M20 0 A20 20 0 0 1 20 40 A${w} 20 0 0 ${sweep} 20 0 Z`;
        lit = `<path class="moon-lit" d="${d}"${moon.waxing ? "" : ' transform="matrix(-1 0 0 1 40 0)"'}/>`;
    }
    return `<svg class="moon-icon" width="${size}" height="${size}" viewBox="-1 -1 42 42" aria-hidden="true"><circle class="moon-shade" cx="20" cy="20" r="${r}"/>${lit}<circle class="moon-edge" cx="20" cy="20" r="${r - 0.5}" fill="none"/></svg>`;
}
