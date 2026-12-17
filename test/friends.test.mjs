import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, daysUntil, makeFriend, parseFriends, sortFriends } from "../lib/friends.mjs";

const TODAY = "2026-12-17";

test("입력 확인: 이름, 날짜, 해(비워도 됨)", () => {
    assert.deepEqual(makeFriend({ name: " 민수 ", month: "3", day: "15", year: "" }, TODAY, "a").friend, { id: "a", name: "민수", month: 3, day: 15 });
    assert.equal(makeFriend({ name: "지영", month: "2", day: "29", year: "1992" }, TODAY).friend.year, 1992);
    assert.equal(makeFriend({ name: "", month: "3", day: "15" }, TODAY).error, "name");
    assert.equal(makeFriend({ name: "a", month: "2", day: "29", year: "1991" }, TODAY).error, "date");
    assert.equal(makeFriend({ name: "a", month: "13", day: "1" }, TODAY).error, "date");
    assert.equal(makeFriend({ name: "a", month: "1", day: "1", year: "1800" }, TODAY).error, "year");
    assert.equal(makeFriend({ name: "a", month: "12", day: "31", year: "2026" }, TODAY).error, "future");
    // 해가 없으면 2월 29일도 받는다.
    assert.equal(makeFriend({ name: "a", month: "2", day: "29" }, TODAY).friend.day, 29);
});

test("다음 생일까지 며칠, 다가오는 순", () => {
    assert.equal(daysUntil(12, 17, TODAY), 0);
    assert.equal(daysUntil(12, 18, TODAY), 1);
    assert.equal(daysUntil(1, 1, TODAY), 15);
    // 2027년은 평년이라 2월 28일에 센다.
    assert.equal(daysUntil(2, 29, TODAY), daysUntil(2, 28, TODAY));
    const sorted = sortFriends([{ name: "b", month: 1, day: 1 }, { name: "a", month: 12, day: 20 }, { name: "c", month: 12, day: 17 }], TODAY);
    assert.deepEqual(sorted.map((f) => f.name), ["c", "a", "b"]);
    assert.equal(dayKey({ month: 3, day: 5 }), "03-05");
});

test("저장된 목록 읽기: 깨진 값은 버린다", () => {
    assert.deepEqual(parseFriends("not json"), []);
    assert.deepEqual(parseFriends("{}"), []);
    const list = parseFriends(JSON.stringify([{ id: 1, name: "민수", month: 3, day: 15 }, { name: "", month: 1, day: 1 }, { name: "x", month: 2, day: 30 }]));
    assert.deepEqual(list, [{ id: "1", name: "민수", month: 3, day: 15 }]);
});
