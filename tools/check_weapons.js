/* node tools/check_weapons.js
   실제 도감과 추천 자료를 그대로 사용한다. 계정이나 사용자의 파일은 필요 없다. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const X = require("../assets/weapons-judge.js");
const data = file => {
  const text = fs.readFileSync(path.join(__dirname, "../weapons", file), "utf8");
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;$/, ""));
};
const D = data("data.js");
const J = data("judge-data.js");
assert.ok(!JSON.stringify(D).includes("###DestinyNamedSubstitutions."), "게임에서만 치환되는 입력 안내가 남아 있음");
// 업적의 삽입 상태·완성 목표와 실제 촉매제 획득 방법은 서로 다르다.
const exoticData = new Map(D.weapons.filter(w => w.x).map(w => [w.en, w]));
for (const [name, w] of exoticData) {
  assert.ok(w.cs && w.cg, name + " 촉매제 획득처 또는 완성 목표 누락");
  assert.ok(w.cx && (w.cx.p.length || w.cx.s.length), name + " 촉매제 효과 누락");
  if (w.cx.choose) {
    assert.ok(w.cx.p.length > 1 && !w.cx.x, name + " 선택 효과 구분 필요");
    assert.equal(new Set(w.cx.p.map(([label]) => label)).size, w.cx.p.length, name + " 촉매제 중복");
    for (const [label, desc, lines] of w.cx.p) {
      assert.ok(label && desc && desc !== label);
      assert.ok(lines?.length, name + " " + label + " 촉매제 수치 누락");
    }
  } else if (w.cx.p.length) {
    assert.ok(w.cx.x?.length, name + " 촉매제 수치 누락");
  }
  assert.doesNotMatch(w.cg, /촉매제 삽입 2회|대상 처치 1회\b|패턴 진척도/u);
}
assert.match(exoticData.get("Necrochasm").cs, /발판 전투 두 번/);
assert.match(exoticData.get("Necrochasm").cg, /대영혼의 정수 누적 35개/);
assert.match(exoticData.get("The Navigator").cg, /700/);
assert.equal([...exoticData.values()].filter(w => w.cs.includes("밴시-44에게")).length, 16);
assert.match(exoticData.get("Witherhoard").cs, /밴시-44.*은행털이/);
assert.match(exoticData.get("Duality").cs, /밴시-44.*줄타기/);
assert.match(exoticData.get("Wicked Implement").cs, /선봉대 작전.*갬빗/);
assert.match(exoticData.get("New Land Beyond").cs, /운명의 경계.*저항자.*특별 품목/);
assert.match(exoticData.get("Forerunner").cs, /16등급.*필생의 역작 II/);
for (const name of ["Red Death Reformed", "Alethonym", "Lodestar", "Third Iteration", "New Malpais", "Service of Luzaku"]) {
  assert.match(exoticData.get(name).cs, /지난 시즌의 기념비.*크로노로그 100개/);
}
assert.match(exoticData.get("Riskrunner").cg, /500.*초전도체.*50/);
assert.match(exoticData.get("Vigilance Wing").cg, /시련의 장.*250.*피에는 피.*5개/);
assert.match(exoticData.get("Vexcalibur").cg, /재형성/);
assert.equal(exoticData.get("Vexcalibur").cx.p.length, 3);
assert.equal(exoticData.get("Praxic Blade").cx.p.length, 4);
assert.equal(exoticData.get("Osteo Striga").cx.p.length, 1);
assert.equal(exoticData.get("Ice Breaker").cx.p[0][0], "결빙 파쇄기");
assert.equal(exoticData.get("Two-Tailed Fox").cx.p[0][0], "세 번째 꼬리");
assert.equal(exoticData.get("Lorentz Driver").cx.p[0][0], "도약 구동기");
assert.match(exoticData.get("Outbreak Perfected").cg, /제작.*또는.*정밀 결정타/);
const blight = exoticData.get("Touch of Malice").tr.find(([n]) => n === "어둠그림자로 충전")[1];
assert.match(blight, /어둠 구체/);
assert.doesNotMatch(blight, /반딧불이|몸통 사격/);
// 대용사: 전설은 프레임, 경이는 무기마다. 1·2번 칸 부품은 효과 글이 비면 안 된다
assert.deepEqual(D.ch, { b: "보호막", o: "과부하", u: "저지 불가" });
for (const f of D.frames) assert.ok(D.ch[f.c], f.n + " 대용사 누락");
for (const w of exoticData.values()) assert.ok(w.ch && [...w.ch].every(c => D.ch[c]) && (w.ch.length === 1 || w.cn), w.en + " 대용사 누락");
for (const [name, ch] of [["Graviton Lance", "b"], ["Trinity Ghoul", "o"], ["Izanagi's Burden", "b"], ["Xenophage", "u"], ["Jötunn", "u"], ["Alethonym", "u"], ["Traveler's Chosen", "o"]])
  assert.equal(exoticData.get(name).ch, ch, name);
for (const [n, c] of [["정밀 프레임", "b"], ["적응형 프레임", "b"], ["경량 프레임", "o"], ["속사 프레임", "o"], ["공격적 프레임", "u"], ["고위력 프레임", "u"], ["소용돌이 프레임", "o"], ["파장 검 프레임", "u"]])
  assert.ok(D.frames.some(f => f.n === n) && D.frames.every(f => f.n !== n || f.c === c), n);
for (const [n, text] of D.parts) assert.ok(n && text, n + " 부품 효과 누락");
for (const w of D.weapons) for (const v of w.v) {
  assert.ok(w.x || v.pc.length >= 2, w.n + " 1·2번 칸 누락");
  const names = v.pc.flatMap(i => D.psets[i][1].map(j => D.parts[j][0]));
  for (const n of [...(v.rec?.br || []), ...(v.rec?.mg || [])]) assert.ok(names.includes(n), w.n + " 추천 부품이 후보에 없음: " + n);
}
console.log("경이 무기 " + exoticData.size + "종 촉매제와 설명 검사 통과");
const byHash = new Map();
const versions = [];
for (const w of D.weapons) {
  w.v.forEach((v, i) => {
    assert.ok(!byHash.has(v.h), "중복 버전 " + v.h);
    byHash.set(v.h, [w, i]);
    if (!w.x) versions.push(v);
  });
}
function row(v, i, changes = {}) {
  return {
    id: String(6917529000000000000n + BigInt(i)), h: v.h, n: byHash.get(v.h)[0].n,
    r: "Legendary", tier: 1, tag: "", note: "", cr: 0, kills: 0, load: 0, eq: 0, mw: 0, pw: 0,
    perks: [D.perks[v.a[0]].n + "*", D.perks[v.b[0]].n + "*"], ...changes,
  };
}
const judge = (rows, level = "normal", pvp = false, manual = {}) =>
  X.judge(rows, byHash, D, J, { level, pvp, manual });

// 다른 출시 버전과 섞인 퍽이 없는지 검사한다. 강화 표기와 동명 기원 속성도 포함한다.
let count = 0;
let multi = 0;
const uncertain = [];
for (const v of versions) {
  for (const side of ["a", "b"]) {
    assert.ok(v[side].length);
    for (const id of v.rec?.[side] || []) assert.ok(v[side].includes(id), "시트 " + v.h);
  }
  for (const list of Object.values(J.c[v.h] || {})) {
    assert.equal(list.length % 3, 0);
    for (let i = 0; i < list.length; i += 3)
      assert.ok(v.a.includes(list[i]) && v.b.includes(list[i + 1]), "DIM " + v.h);
  }
  for (const lang of ["n", "en"]) {
    const origin = (v.o || []).map((id, i) => D.perks[id][lang] + (i ? "" : "*"));
    for (const prefix of ["", lang === "n" ? "강화된 " : "Enhanced "]) {
      for (const a of v.a) for (const b of v.b) {
        const perks = [a, b].map(id => prefix + D.perks[id][lang] + "*");
        const split = X.splitPerks([...perks, ...origin], v, D);
        assert.deepEqual(split, { a: [a], b: [b], unsure: [] }, v.h + " " + perks.join(" + "));
        count++;
      }
    }
  }
  // 한 번만 나온 이름이 두 칸의 후보가 되면 확정한 것처럼 보여 주지 않는다.
  for (const i of [0, 1]) for (const j of [0, 1]) {
    const a = v.a.slice(i, i + 2), b = v.b.slice(j, j + 2);
    if (!a.length || !b.length) continue;
    const perks = [a, b].flatMap(side => side.map((id, n) => D.perks[id].n + (n ? "" : "*")));
    const split = X.splitPerks(perks, v, D);
    assert.ok(a.every(id => split.a.includes(id)) && b.every(id => split.b.includes(id)), v.h);
    const extra = [...split.a.filter(id => !a.includes(id)), ...split.b.filter(id => !b.includes(id))];
    assert.deepEqual(new Set(split.unsure), new Set(extra), v.h);
    if (extra.length && !v.fixed) uncertain.push(row(v, multi, { perks }));
    multi++;
  }
}

const aliases = Object.entries(J.h).map(([h, primary], i) => {
  const [w, n] = byHash.get(primary);
  return row(w.v[n], i, { h });
});
for (const x of judge(aliases)) assert.equal(x.v.h, J.h[x.row.h]);
const base = versions.map((v, i) => row(v, i));
for (const level of Object.keys(X.TABLE)) for (const pvp of [false, true]) {
  const result = judge(base, level, pvp);
  for (const x of result) {
    assert.equal(x.grade, x.v.rec?.g || "", x.v.h);
    assert.equal(x.kind, x.v.fixed ? "fixed" : "ok");
    if (x.v.fixed || !x.known) assert.equal(x.call, "hold", x.v.h);
  }
  for (const x of judge(uncertain, level, pvp)) {
    assert.equal(x.kind, "ambiguous");
    assert.equal(x.call, "hold");
  }
}

// 같은 무기의 비교 대상으로 이미 버릴 무기를 쓰면 둘 다 사라진다.
const v = versions.find(v => !v.fixed && v.rec?.a?.length && v.rec?.b?.length && v.rec.g === "S");
const perks = [v.rec.a[0], v.rec.b[0]].map(id => D.perks[id].n + "*");
const first = row(v, 1, { perks }), better = row(v, 2, { tier: 5, perks });
assert.equal(judge([first, better])[0].call, "junk");
for (const tag of ["junk", "infuse"]) assert.equal(judge([first, { ...better, tag }])[0].call, "keep");
assert.equal(judge([first, better], "strict", false, { [better.id]: "junk" })[0].call, "keep");
for (const change of [{ cr: 1 }, { load: 1 }, { kills: X.KILLS }, { eq: 1 }, { tag: "archive" }])
  assert.equal(judge([{ ...first, ...change }, better])[0].call, "hold");
for (const tag of ["favorite", "keep"]) assert.equal(judge([{ ...first, tag }, better])[0].call, "keep");

// 메모의 쉼표·따옴표·줄 바꿈과 긴 무기 번호를 보존한다. 잘못된 파일은 덮어쓰기 전에 거절한다.
const note = '첫 줄, "개인 메모"\r\n둘째 줄';
const rows = [{ ...first, note }];
const csv = X.toCsv(X.changes(judge(rows), { [first.id]: "junk" }, false));
assert.deepEqual(X.parseCsv(csv)[1], [first.n, v.h, '"' + first.id + '"', "junk", note]);
assert.equal(X.changes(judge(rows), {}, false, { [first.id]: "junk" })[0].tag, "");
assert.deepEqual(X.carryOver({ rows, manual: { [first.id]: "junk" } }, [{ ...first, tag: "keep" }]), {});
const demo = X.demoCsv(D);
assert.ok(X.sound(X.readDim(demo)));
for (const broken of [demo.replace("Notes", ""), demo.replace("Tag", ""), demo + "\r\n" + demo.split("\r\n")[1], demo + '"'])
  assert.throws(() => X.readDim(broken), X.FileError);
console.log(`전설 ${versions.length}개 버전 · 퍽 대조 ${count}건 · 복수 후보 ${multi}건 · 다른 번호 ${aliases.length}개 · 판정과 태그 파일 검사 통과`);
