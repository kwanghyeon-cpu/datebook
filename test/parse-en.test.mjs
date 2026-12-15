// 앱의 EnglishDayPageParserTest와 같은 예시로, 웹으로 옮긴 영어 파서가 앱과 똑같이 읽는지 확인한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEn, parsePersonEn } from "../lib/parse-en.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// 영어 위키백과 「March 15」(2026-12-05 내려받음). 앱의 app/src/test/resources에서 복사.
const info = parseEn(3, 15, readFileSync(join(here, "fixtures/en_day_3_15.wikitext"), "utf8"));

test("네 부분을 모두 읽는다", () => {
    assert.ok(info.events.length > 50, `events ${info.events.length}`);
    assert.ok(info.births.length > 100, `births ${info.births.length}`);
    assert.ok(info.deaths.length > 50, `deaths ${info.deaths.length}`);
    assert.ok(info.holidays.length >= 5, `holidays ${info.holidays.length}`);
});

test("태어난 사람 한 줄", () => {
    const montmorency = info.births.find((p) => p.name === "Anne de Montmorency");
    assert.equal(montmorency.birthYear, 1493);
    assert.equal(montmorency.deathYear, 1567);
    assert.equal(montmorency.description, "French captain and diplomat");
    assert.equal(montmorency.title, "Anne de Montmorency");
    assert.equal(info.births.find((p) => p.name === "William Milligan").birthYear, 1821);
});

test("떠난 사람의 링크 이름", () => {
    const pickering = info.deaths.find((p) => p.name === "Bill Pickering");
    assert.equal(pickering.title, "Bill Pickering (rocket scientist)");
    assert.equal(pickering.deathYear, 2004);
    assert.equal(pickering.birthYear, 1910);
});

test("기원전과 링크 없는 해", () => {
    assert.ok(info.events.some((e) => e.year === -44));
    assert.ok(info.events.some((e) => e.year === 1919 && e.text.includes("American Legion")));
    assert.ok(info.events.every((e) => !e.text.includes("cite") && !e.text.includes("<ref") && !e.text.includes("&ndash;")));
});

test("기념일 묶음", () => {
    const ides = info.holidays.find((h) => h.text.startsWith("Ides of March"));
    assert.equal(ides.text, "Ides of March · Ancient Roman religious observance");
    assert.ok(info.holidays.every((h) => !h.text.endsWith(":")));
});

test("사람 줄의 여러 꼴", () => {
    const p = parsePersonEn(1950, "[[Washington, D.C.|Joe Smith]], American singer (died 2001)");
    assert.equal(p.name, "Joe Smith");
    assert.equal(p.description, "American singer");
    const noLink = parsePersonEn(1960, "Jane Doe, British author");
    assert.equal(noLink.name, "Jane Doe");
    assert.equal(noLink.title, null);
    assert.equal(noLink.deathYear, null);
    assert.equal(parsePersonEn(-44, "[[Julius Caesar]], Roman general (born 100 BC)", true).birthYear, -100);
});

test("다른 날짜 문서에서 찾은 꼴", () => {
    const text = `==Births==
*1938 &#x2013; [[Protógenes Guimarães]], Brazilian admiral (died 2010)
*2000 &dash; [[Nolan Gorman]], American baseball player
*[[1949|1849]] &ndash; [[Frank Cowper]], English yachtsman (died 1930)
==Deaths==
*[[1948]] &ndash; Executions resulting from convictions at the [[Tokyo War Crimes Tribunal]]
**[[Kenji Doihara]], Japanese general (born 1883)
*[[2010]] &ndash; [[List of casualties|Casualties in the crash included]]:
**[[Ryszard Kaczorowski]], Polish politician (born 1919)
*2001 &ndash; [[Casualties of the September 11 attacks]]: see [[:Category:Victims|Category:Victims]]`;
    const day = parseEn(1, 6, text);
    assert.deepEqual(day.births.map((p) => [p.name, p.birthYear]), [["Protógenes Guimarães", 1938], ["Nolan Gorman", 2000], ["Frank Cowper", 1849]]);
    assert.deepEqual(day.deaths.map((p) => [p.name, p.deathYear]), [["Kenji Doihara", 1948], ["Ryszard Kaczorowski", 2010]]);
});
