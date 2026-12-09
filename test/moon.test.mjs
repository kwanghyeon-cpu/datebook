import { test } from "node:test";
import assert from "node:assert/strict";
import { moonOn, phaseOf, moonSvg } from "../lib/moon.mjs";
import { fromSolar } from "../lib/lunar.mjs";

test("알려진 삭·상현·보름", () => {
    assert.equal(moonOn("2024-04-08", 0).phase, "new");
    assert.equal(moonOn("2024-04-15", 0).phase, "firstQuarter");
    assert.equal(moonOn("2000-01-21", 0).phase, "full");
    assert.ok(moonOn("2000-01-21", 0).percent >= 98);
});

test("앱과 같은 값: 1990-03-15(한국)는 월령 18.1일, 밝기 88%의 기우는 달", () => {
    const m = moonOn("1990-03-15");
    assert.equal(m.phase, "waningGibbous");
    assert.equal(m.percent, 88);
    assert.equal(m.age.toFixed(1), "18.1");
});

test("한국 음력 초하루는 삭, 보름은 보름달 무렵(2000~2030년)", () => {
    for (let t = Date.UTC(2000, 0, 1); t < Date.UTC(2031, 0, 1); t += 86400000) {
        const iso = new Date(t).toISOString().slice(0, 10);
        const { day } = fromSolar(iso);
        const e = moonOn(iso).elongation;
        if (day === 1) assert.ok(e < 20 || e > 340, `${iso} ${e}`);
        if (day === 15 || day === 16) assert.ok(Math.abs(e - 180) < 30, `${iso} ${e}`);
    }
});

test("경계 이름과 그림", () => {
    assert.equal(phaseOf(355), "new");
    assert.equal(phaseOf(340), "waningCrescent");
    assert.match(moonSvg(moonOn("1990-03-15")), /matrix\(-1 0 0 1 40 0\)/);
    assert.doesNotMatch(moonSvg(moonOn("2024-04-08", 0)), /moon-lit/);
});
