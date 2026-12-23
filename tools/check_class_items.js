/* node tools/check_class_items.js
   계정과 무관한 DIM 방어구 CSV를 만들어 판정과 검색식, 저장 형식을 검사한다. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const X = require("../assets/class-judge.js");
const { csvCell, parseCsv, decode, FileError } = require("../assets/dim-csv.js");
const data = file => {
  const text = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
};
const D = data("exotic-armor/data.js");
const builds = data("assets/gear-links.js").buildExotics;
const items = D.items.filter(a => a.cols);
const titan = items.find(a => a.c === 0);
const hunter = items.find(a => a.c === 1);
assert.equal(items.length, 3);
const id = n => String(6917529000000000000n + BigInt(n));
const make = (n, a = hunter, pair = a.picks[0].pair, en = false) => {
  const key = en ? "en" : "n";
  const [l, r] = pair;
  const [, first, second] = D.spiritStats.left[l];
  const third = D.spiritStats.right[r].find(s => s !== first && s !== second);
  const stats = ["무기", "생명력", "직업", "수류탄", "궁극기", "근접 공격"].map(s =>
    first === s ? 30 : second === s ? 25 : third === s ? 20 : 0);
  const statMap = suffix => Object.fromEntries(X.STATS.map((k, i) => [k + suffix, stats[i]]));
  return {
    Name: a[key], Hash: a.h, Id: '"' + id(n) + '"', Tag: "", Rarity: "Exotic", Tier: 0,
    Type: a.slot, Source: "", Equippable: en ? ["Titan", "Hunter", "Warlock"][a.c] : D.classes[a.c],
    Power: 540, "Energy Capacity": 10, Archetype: "", "Tertiary Stat": "", "Tuning Stat": "",
    "Masterwork Tier": "", Owner: "Vault", Locked: false, Equipped: false, Holofoil: false,
    Year: 7, Season: 24, Event: "", ...statMap(""), Total: 75, ...statMap(" (Base)"), "Total (Base)": 75,
    "Seasonal Mod": "", Loadouts: "", Notes: "", "Perks 0": "",
    "Perks 1": D.spirits[r][key] + "*", "Perks 2": D.spirits[l][key] + "*", "Perks 3": "",
  };
};
function csv(rows, keys = Object.keys(rows[0])) {
  return "\uFEFF" + [keys, ...rows.map(row => keys.map(k => row[k] ?? ""))]
    .map(cells => cells.map(v => csvCell(String(v))).join(",")).join("\r\n") + "\r\n";
}
const read = (input, manual = {}) => {
  const sample = { ...X.readDim(input, D), at: Date.now(), manual };
  assert.ok(X.sound(JSON.parse(JSON.stringify(sample)), D));
  return sample;
};
const results = (rows, manual, opts) => X.judge(read(csv(rows), manual), D, opts);
const calls = groups => Object.fromEntries(groups.flatMap(g => g.members.map(x => [x.row.id, x.call])));
const decisions = groups => Object.values(calls(groups));
const one = (changes = {}) => ({ ...make(1), ...changes });
const two = (changes = {}) => ({ ...make(2), ...changes });
const perGroup = [];
const combos = [];
let recommended = 0;
let related = 0;
for (const a of items) {
  assert.equal(a.picks.length, 12);
  assert.equal(a.examples.length, 52);
  for (const l of a.cols[0]) for (const r of a.cols[1]) {
    const n = combos.length + 1;
    combos.push(make(n, a, [l, r]));
    perGroup.push(make(n + 1000, a, [l, r], true));
  }
}
assert.equal(combos.length, 192);
// 같은 두 정신이 여러 직업에서 나와도 장비가 다르면 묶지 않는다.
const groups = results([...combos, ...perGroup], {}, { builds });
assert.equal(groups.length, 192);
const owned = X.owned(read(csv([...combos, ...perGroup])), D);
assert.equal(owned.size, groups.length);
assert.ok(groups.every(g => owned.get(g.key) === 2));
assert.equal(X.owned(null, D), null);
assert.equal(X.owned(read(csv([one({ "Perks 2": "" })])), D).size, 0);
for (const g of groups) {
  const plan = g.pick || g.example;
  assert.ok(!g.issue && plan?.n && plan.play && plan.roles.length && plan.roles.every(key => D.roles[key]));
  assert.notEqual(!!g.pick, !!g.example);
  assert.equal(g.members.length, 2);
  assert.equal(g.members[0].call, "keep");
  assert.equal(g.members[1].call, "junk");
  assert.equal(BigInt(g.members[1].row.id) - BigInt(g.members[0].row.id), 1000n);
  assert.equal(g.members[0].row.base.reduce((s, v) => s + v), 75);
  assert.equal(g.key, X.keyOf(g.members[1].row));
  if (g.pick) recommended++;
  related += g.links.length;
}
assert.equal(recommended, 36);
assert.ok(related > 0);
assert.equal(related, items.flatMap(a => Object.values(builds[a.h])).flatMap(b => b.pairs).length);
const alone = results(combos, {}, { builds });
// 8×8×3을 실제 한국어·영어 이름으로 읽고 활동 기준마다 별도로 정답을 대조한다.
const order = ["S", "A", "B", "C"];
const reasons = new Set();
const decisionFor = grade => ({ S: "keep", A: "keep", B: "situational", C: "review" })[grade];
for (const g of alone) {
  const rating = (g.pick || g.example).rating;
  assert.ok(!g.anchor && g.value);
  assert.deepEqual(g.value.rating, rating);
  for (const mode of ["pve", "pvp"]) {
    const [grade, why] = rating[mode];
    assert.ok(order.includes(grade) && why.length > 15 && !reasons.has(why), g.key + " " + why);
    reasons.add(why);
  }
  if (g.pick) assert.ok(["S", "A"].includes(g.value.grade));
  assert.equal(g.members[0].call, g.links.length ? "keep" : g.value.call);
}
assert.equal(reasons.size, 384);
for (const focus of ["both", "pve", "pvp"]) {
  const evaluated = results(perGroup, {}, { focus, builds });
  const expected = alone.map(g => {
    const { pve, pvp } = g.value.rating;
    const best = order[Math.min(order.indexOf(pve[0]), order.indexOf(pvp[0]))];
    return focus === "both" ? best : g.value.rating[focus][0];
  });
  for (const [i, g] of evaluated.entries()) {
    const x = g.members[0];
    assert.equal(g.value.grade, expected[i]);
    assert.equal(x.call, g.links.length ? "keep" : decisionFor(expected[i]));
    assert.ok(x.reason);
    if (x.call === "review" && alone[i].value.call === "keep") {
      assert.match(x.reason, /[SA]등급이니 그쪽도 한다면 남기세요/);
    }
    const options = X.alternatives(g, evaluated, focus);
    assert.ok(options.length <= (focus === "both" ? 2 : 1));
    assert.equal(new Set(options.map(q => q.other.key)).size, options.length);
    assert.deepEqual(options.map(q => q.other.key),
      X.alternatives(g, [...evaluated].reverse(), focus).map(q => q.other.key));
    if (g.value.rank >= 2) assert.equal(options.length, 0);
    for (const { other, mode, shared, grade } of options) {
      assert.equal(other.a.h, g.a.h);
      assert.equal(other.pair.filter((v, k) => g.pair[k] === v).length, 1);
      assert.ok(focus === "both" || mode === focus);
      assert.ok(other.members.some(member => member.call === "keep" && member.eligible));
      assert.ok(["S", "A"].includes(grade));
      assert.equal(other.value.rating[mode][0], grade);
      if (mode === "pve") assert.ok(shared.some(k => k !== "pvp" && (g.pick || g.example).roles.includes(k) &&
        (other.pick || other.example).roles.includes(k)));
    }
  }
  assert.deepEqual(X.queries(evaluated), []);
  assert.deepEqual(X.queries(evaluated, "review"), []);
  assert.deepEqual(calls(results([...combos, ...perGroup], {}, { builds, focus })), calls(groups));
  for (const a of items) {
    const solo = evaluated.filter(g => g.a === a);
    assert.deepEqual(new Set(decisions(solo)), new Set(["keep", "situational", "review"]));
    assert.deepEqual(new Set(solo.map(g => g.value.grade)), new Set(order));
  }
}
assert.equal(X.evaluate(null), null);
assert.equal(X.evaluate({ rating: { pve: ["S", "등급"] } }), null);
assert.equal(X.evaluate({ rating: { pve: ["F", "오류"], pvp: ["C", "평가"] } }), null);
const weakIndex = alone.findIndex(g => g.members[0].call === "review");
const weak = combos[weakIndex];
const weakId = id(weakIndex + 1);
const weakGroup = alone[weakIndex];
const comparisons = X.alternatives(weakGroup, alone, "both");
assert.ok(comparisons.length);
const strongId = comparisons[0].other.members[0].row.id;
const paired = [weak, combos[alone.indexOf(comparisons[0].other)]];
const excluded = results(paired, { [strongId]: "hold" });
assert.deepEqual(X.alternatives(excluded[0], excluded, "both"), []);
const invalid = results([weak, { ...paired[1], Locked: "" }]);
assert.deepEqual(X.alternatives(invalid[0], invalid, "both"), []);
assert.deepEqual(X.alternatives(groups[weakIndex], groups, "both"), []);
assert.deepEqual(decisions(results([weak], {}, { builds: null })), ["hold"]);
assert.deepEqual(decisions(results([weak], {}, { builds: { [weak.Hash]: { test: { pairs: [alone[weakIndex].pair] } } } })), ["keep"]);
assert.equal(X.itemQuery(alone[weakIndex].members[0]), "is:armor is:unlocked -is:equipped -is:inloadout -is:hasnotes tag:none id:" + weakId);
for (const manual of ["keep", "hold"]) {
  assert.deepEqual(decisions(results([weak], { [weakId]: manual })), [manual]);
}
const mixed = results([weak, one(), two()]);
assert.deepEqual(decisions(mixed), ["review", "keep", "junk"]);
assert.ok(!X.queries(mixed)[0].query.includes(weakId));
assert.deepEqual(X.queries(mixed, "review"), []);
const saved = new Set(alone.map(g => g.key));
assert.ok(results(combos, {}, { saved }).every(g => g.saved && g.members[0].call === "keep"));
assert.deepEqual(calls(groups), calls(results([...perGroup, ...combos].reverse(), {}, { builds })));

const batches = X.queries(groups);
assert.equal(batches.length, 10);
assert.equal(batches.at(-1).count, 12);
for (const b of batches) {
  assert.match(b.query, /^is:armor is:unlocked -is:equipped -is:inloadout -is:hasnotes tag:none \(/);
  assert.ok(b.count <= 20 && b.count === b.query.match(/id:/g).length);
}
const ids = list => list.flatMap(b => [...b.query.matchAll(/id:(\d+)/g)].map(m => m[1]));
assert.deepEqual(ids(batches), perGroup.map((_, i) => id(i + 1001)));
assert.deepEqual(ids(X.queries(groups, "keep")), combos.map((_, i) => id(i + 1)));
assert.deepEqual(X.queries(alone), []);
assert.equal(X.queries(results([one()]), "keep")[0].query, "id:" + id(1));
const memo = '정리 금지 "비밀 메모",\r\n' + D.spirits[titan.cols[0][3]].n;
const loadout = '00001:개인, "기록"';
const sample = read(csv([one({ Notes: memo, Loadouts: loadout, Owner: "Hunter(540)" }), two({ Hash: 123, Name: "일반 방어구" })]));
assert.equal(sample.skipped, 1);
assert.equal(sample.rows[0].note, true);
assert.equal(sample.rows[0].load, true);
assert.equal(sample.rows[0].owner, 2);
assert.equal(sample.rows[0].issue, "");
assert.doesNotMatch(JSON.stringify(sample), /비밀 메모|기록|일반 방어구/);
assert.equal(read(csv([one({ Id: id(99), Loadouts: "00000:" })])).rows[0].load, false);
assert.deepEqual(parseCsv(csv([one({ Notes: memo })]))[1].filter(x => x.includes("메모")), [memo]);

// 메모나 로드아웃에서 정신을 찾지 않는다. 불분명한 장비는 각각 분리해 보류한다.
const unfamiliar = [
  ["missing", { "Perks 1": "", Notes: one()["Perks 1"] }],
  ["missing", { "Perks 1": "", "Perks 2": "" }],
  ["extra", { "Perks 3": D.spirits[hunter.cols[0].find(h => h !== hunter.picks[0].pair[0])].n }],
  ["wrong", { "Perks 3": D.spirits[titan.cols[0].at(-1)].n }],
  ["wrong", { Equippable: "Titan" }], ["wrong", { Name: titan.en }], ["wrong", { Rarity: "Legendary" }],
  ["unknown", { "Perks 3": "Spirit of Future*" }], ["unknown", { "Perks 3": "미확인 정신*".normalize("NFD") }],
];
for (const [issue, changes] of unfamiliar) {
  const uncertain = results([one(changes), two(changes)]);
  assert.equal(uncertain.length, 2);
  assert.equal(uncertain[0].issue, issue);
  assert.deepEqual(decisions(uncertain), ["hold", "hold"]);
  assert.deepEqual(X.queries(uncertain), []);
}
for (const k of ["Tag", "Notes", "Locked", "Equipped", "Loadouts", "Power", "Weapons (Base)", "Masterwork Tier"]) {
  const partial = read(csv([one(), two()], Object.keys(one()).filter(key => key !== k)));
  assert.ok(partial.rows.every(r => r.incomplete));
  assert.deepEqual(decisions(X.judge(partial, D)), ["hold", "hold"]);
}
for (const protection of [
  { Locked: true }, { Equipped: true }, { Loadouts: "00001:모음" }, { Tag: "Keep" }, { Tag: "favorite" },
]) {
  assert.deepEqual(decisions(results([{ ...weak, ...protection }])), ["keep"]);
  const g = results([one(), two(protection)]);
  assert.deepEqual(calls(g), { [id(1)]: "junk", [id(2)]: "keep" });
  assert.equal(g[0].anchor.row.id, id(2));
  assert.deepEqual(X.queries(results([one(protection), two(protection)])), []);
}
for (const caution of [
  { Tag: "junk" }, { Tag: "INFUSE" }, { Tag: "archive" }, { Tag: "future" }, { Notes: "잊지 말기" },
  { Locked: "" }, { Equipped: "?" }, { Power: "" }, { Power: "오류" }, { "Class (Base)": "" }, { "Masterwork Tier": "-" },
  { Tag: "junk", Equipped: true }, { Tag: "infuse", Locked: true },
]) {
  assert.deepEqual(decisions(results([{ ...weak, ...caution }])), ["hold"]);
  assert.deepEqual(calls(results([one(), two(caution)])), { [id(1)]: "keep", [id(2)]: "hold" });
  assert.deepEqual(X.queries(results([one(), two(caution)], { [id(2)]: "keep" })), []);
}
for (const change of [{ Power: 541 }, { Tier: 1 }, { "Energy Capacity": 11 }, { "Masterwork Tier": 1 }, { "Weapons (Base)": 1 }]) {
  const g = results([one({ Locked: true }), two(change)]);
  assert.deepEqual(decisions(g), ["keep", "hold"]);
}
assert.deepEqual(calls(results([one(), two({ Power: 541 })])), { [id(2)]: "keep", [id(1)]: "junk" });
assert.deepEqual(decisions(results([one(), two()], { [id(2)]: "hold" })), ["keep", "hold"]);
assert.deepEqual(calls(results([one(), two()], { [id(2)]: "keep" })), { [id(2)]: "keep", [id(1)]: "junk" });
const before = read(csv([one(), two()]), { [id(1)]: "hold", [id(2)]: "keep" });
assert.deepEqual(X.carryOver(before, read(csv([two({ Locked: true }), one({ Power: 500 })])).rows), before.manual);
assert.deepEqual(X.carryOver(before, read(csv([one({ Tag: "keep" }), make(2, titan)])).rows), {});
assert.deepEqual(X.carryOver(before, read(csv([two()])).rows), { [id(2)]: "keep" });
for (const change of [
  { pair: [0, 0] }, { h: 1 }, { owner: -1 }, { id: "0" }, { id: "1 or is:armor" }, { tag: ["junk"] },
  { issue: "toString" }, { locked: "false" }, { base: null }, { load: 0 }, { mw: -1 }, { id: id(2) },
]) {
  const copy = structuredClone(before);
  Object.assign(copy.rows[0], change);
  assert.equal(X.sound(copy, D), false);
}
for (const change of [{ rows: [] }, { manual: { [id(1)]: "junk" } }, { manual: { 999: "keep" } }, { at: 0 }, { skipped: -1 }]) {
  assert.equal(X.sound({ ...before, ...change }, D), false);
}
for (const bad of [
  "", "Name,Hash,Id,Tag,Notes", "Hash,Id,Ammo,Perks 0", "Hash,Id,Id,Perks 0", "Name,Hash,Id,Perks 0\r\nabc",
  csv([one(), one()]), csv([one({ Hash: 1 })]), csv([one({ Hash: 1, Name: "기타" })]),
  csv([one(), one({ Hash: 1, Name: "기타" })]), csv([one({ Hash: 1, Name: "기타" }), one()]),
  ...["", "0", "0x12", "7.1e+18", "18446744073709551616", "000123", "-2", "1,2", "123 or is:armor"].map(Id => csv([one({ Id })])),
  csv([one()]).trimEnd() + ",extra", csv([one()]) + '"누락', 'h,"a""', '"abc"x', 'abc"d', "a\0b",
]) assert.throws(() => X.readDim(bad, D), FileError);
assert.throws(() => decode(Uint8Array.from([0xff, 0xfe])), FileError);
assert.equal(read(csv([one({ Id: "18446744073709551615" })])).rows[0].id, "18446744073709551615");
const demo = X.judge(read(X.demoCsv(D)), D, { builds });
assert.equal(demo.length, 15);
assert.equal(decisions(demo).length, 19);
assert.equal(decisions(demo).filter(c => c === "review").length, 3);
assert.equal(decisions(demo).filter(c => c === "situational").length, 3);
assert.equal(ids(X.queries(demo)).length, 2);

// 보호 사유·직접 판정·투자 상태가 섞인 금고에서도 여분마다 실제로 남길 기준 장비가 있어야 한다.
let seed = 1931;
const next = n => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 4294967296 * n);
};
const template = read(csv(combos)).rows;
let checked = 0;
for (let k = 0; k < 600; k++) {
  const rows = [], manual = {};
  const original = template[next(template.length)];
  for (let i = next(9) + 1; i > 0; i--) {
    const row = { ...original, id: id(i), locked: !next(7), equipped: !next(11), load: !next(10),
      note: !next(12), tag: next(5) ? "" : Object.keys(X.TAGS)[next(Object.keys(X.TAGS).length)],
      power: 500 + next(5), mw: next(6), energy: 8 + next(3), tier: next(2), incomplete: !next(13) };
    if (!next(7)) row.base = original.base.map((s, j) => j === 0 ? s + 1 : s);
    if (!next(8)) manual[row.id] = next(2) ? "keep" : "hold";
    rows.push(row);
  }
  const snapshot = { rows, manual, skipped: 0, at: 1 };
  assert.ok(X.sound(snapshot, D));
  const forward = X.judge(snapshot, D);
  const reversed = X.judge({ ...snapshot, rows: [...rows].reverse() }, D);
  assert.deepEqual(calls(forward), calls(reversed));
  const g = forward[0];
  const candidates = ids(X.queries(forward));
  for (const { call, row } of g.members) {
    assert.equal(candidates.includes(row.id), call === "junk");
    if (call !== "junk") continue;
    checked++;
    assert.equal(g.anchor.call, "keep");
    const anchor = g.anchor.row;
    assert.notEqual(row.id, anchor.id);
    assert.ok(!row.incomplete && !row.tag && !row.locked && !row.equipped && !row.load && !row.note && !manual[row.id]);
    assert.ok(!anchor.incomplete && !["junk", "infuse", "archive", "other"].includes(anchor.tag));
    assert.deepEqual(anchor.base, row.base);
    for (const prop of ["power", "tier", "mw", "energy"]) assert.ok(anchor[prop] >= row[prop]);
  }
}
assert.ok(checked > 100);
console.log(`무작위 금고 600개 정순·역순, 여분 ${checked}개의 기준 장비·보호·능력치 검사 통과`);
console.log(`정신 ${groups.length}조합 × 한국어·영어, 추천 ${recommended}개, 빌드 연결 ${related}건 확인`);
console.log(`활동별 평가 ${reasons.size}건, 단독 조합 3가지 판정 기준, 분해 고려와 여분 분리 검사 통과`);
console.log("보호·보류·분해 후보, DIM 검색식, 저장·재입력, 잘못된 파일, 예시 통과");
