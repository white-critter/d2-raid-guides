"use strict";

// node tools/check_weekly.js [python -I tools/weekly.py --forecast 로 저장한 파일]
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { number, start, koreanDate, forecast, resolve, iso } = require("../assets/weekly.js");
const root = path.join(__dirname, "..");
const hub = fs.readFileSync(path.join(root, "index.html"), "utf8");
const anchor = Date.parse("2026-12-30T02:00:00+09:00");
assert.equal(start(0), anchor);
assert.equal(number(Date.parse("2027-01-06T01:59:59.999+09:00")), 0);
assert.equal(number(Date.parse("2027-01-06T02:00:00+09:00")), 1);
const thisWeek = ["deep-stone-crypt", "root-of-nightmares", "sundered-doctrine", "grasp-of-avarice", "calus", "consecrated-mind"];
assert.deepEqual(forecast(0), thisWeek);
assert.deepEqual(forecast(1), ["vog", "crotas-end", "shattered-throne", "duality", "argos", "morgeth"]);
const report = { ids: thisWeek, start: iso(0), status: "matched", sources: ["kyber", "atlas"] };
assert.equal(resolve(0, report).status, "대조 완료");
assert.equal(resolve(1, report).status, "예상");
assert.equal(resolve(0, { ...report, status: "conflict" }).status, "확인 필요");
assert.equal(resolve(0, { ...report, sources: ["atlas", "hub"] }).status, "예상");
assert.equal(resolve(0, { ...report, ids: [...thisWeek.slice(0, 5), "unknown"] }).status, "예상");
assert.deepEqual(resolve(0, { ...report, ids: forecast(1) }).ids, forecast(1));
const amended = { ...report, sources: ["atlas", "hub", "kyber"], next: forecast(2) };
assert.deepEqual(resolve(0, amended).next, forecast(2));
assert.equal(resolve(0, { ...amended, sources: report.sources }).next, undefined);
assert.equal(resolve(0, { ...amended, next: ["unknown"] }).next, undefined);
assert.equal(resolve(1, amended).next, undefined);

const found = new Map();
for (let i = 0; i < 180; i++) {
  assert.equal(number(start(i) - 1), i - 1);
  assert.equal(number(start(i)), i);
  assert.equal(koreanDate(i).getUTCDay(), 3);
  assert.equal(koreanDate(i).getUTCHours(), 2);
  const ids = forecast(i);
  assert.equal(new Set(ids).size, 6);
  assert.deepEqual(ids, forecast(i + 180));
  for (const [j, id] of ids.entries()) {
    if (found.has(id)) continue;
    const href = j < 4 ? "./" + (j < 2 ? "" : "dungeons/") + id + "/" :
      hub.match(new RegExp('href="(\\./pantheon/[^"]+/#sec-' + id + ')"'))?.[1];
    assert(href && hub.includes('href="' + href + '"'), id);
    const [folder, hash] = href.split("#");
    const source = fs.readFileSync(path.join(root, folder, "index.html"), "utf8");
    if (hash) assert(source.includes('id="' + hash + '"'), hash);
    found.set(id, href);
  }
}
assert.equal(found.size, 26);
console.log("180주 경계·한국 시각·26개 공략 주소·자료 만료 및 불일치 검사 통과");
if (process.argv[2]) {
  const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  assert.equal(rows.length, 12);
  for (const [i, [date, ...ids]] of rows.entries()) {
    const n = number(Date.parse(date + "T17:00:00Z"));
    assert.equal(iso(n), date);
    assert.equal(n, number(Date.now()) + 1 + i);
    const plan = forecast(n);
    assert.deepEqual(ids, [...plan.slice(0, 2).sort(), ...plan.slice(2, 4).sort(), ...plan.slice(4)], date);
  }
  console.log("다음 12주 레이드·던전 각 2개, 추천 복각·앙코르 각 1개 일치");
}
