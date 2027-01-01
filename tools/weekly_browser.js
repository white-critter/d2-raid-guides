"use strict";

// GitHub 호스팅 실행기의 Chrome에서 실제 배포 주소를 검사한다.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setTimeout: sleep } = require("node:timers/promises");
const { forecast, number, start } = require("../assets/weekly.js");

const mode = process.argv[2];
const out = process.argv[3];
const base = "https://white-critter.github.io/d2-raid-guides/";
const file = name => path.join(out, name);
const data = name => fs.existsSync(file(name)) && JSON.parse(fs.readFileSync(file(name)));
const week = 7 * 86400000;
const day = time => new Date(time + 9 * 3600000);
const short = d => (d.getUTCMonth() + 1) + "/" + d.getUTCDate();
const date = d => d.getUTCFullYear() + ". " + (d.getUTCMonth() + 1) + ". " + d.getUTCDate() + ".";
const sorted = ids => [...ids.slice(0, 2).sort(), ...ids.slice(2, 4).sort(), ...ids.slice(4)];

function note(message) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + "\n\n");
}

async function load(page) {
  await page.goto(base + "#weekly", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#rotation[open] tbody tr", { timeout: 12000 });
}

async function capture(page, label, time) {
  const snapshot = await page.evaluate(() => {
    function ids(el) {
      return Array.from(el.querySelectorAll("a"), a => {
        const url = new URL(a.href);
        if (url.origin !== location.origin || !url.pathname.startsWith("/d2-raid-guides/")) return "invalid";
        return url.hash ? url.hash.slice(5) : url.pathname.split("/").at(-2);
      });
    }
    return {
      at: new Date().toISOString(),
      dates: document.querySelector("#week-dates").textContent,
      status: document.querySelector("#week-status").textContent,
      strip: ids(document.querySelector(".weekly")),
      rows: Array.from(document.querySelectorAll("#rotation tbody tr"), tr => ({
        date: tr.querySelector("th").firstChild.textContent, ids: ids(tr), text: tr.innerText
      }))
    };
  });
  fs.writeFileSync(file(label + ".json"), JSON.stringify(snapshot, null, 2));
  await page.screenshot({ path: file(label + ".jpg"), quality: 85, timeout: 10000 });
  const n = number(time);
  assert.equal(snapshot.dates, short(day(start(n))) + " – " + short(day(start(n + 1))) + " 오전 2시");
  assert.equal(snapshot.rows.length, 13);
  for (const [i, row] of snapshot.rows.entries()) {
    assert.equal(row.date, date(day(start(n + i))));
    assert.equal(row.ids.length, 6);
    assert.equal(new Set(row.ids).size, 6);
    assert(!row.ids.includes("invalid"));
  }
  assert.deepEqual(snapshot.strip, snapshot.rows[0].ids);
  note(label + " · " + snapshot.at + " · " + snapshot.status + " · " + snapshot.strip.join(", "));
  return snapshot;
}

async function rollover(page) {
  const drill = mode === "drill";
  const now = Date.now();
  const reset = start(number(now) + 1);
  if (drill) {
    note("모의 전환 시험입니다. 실제 초기화 관측과 구분합니다.");
    await page.clock.install({ time: new Date(reset - 60000) });
    await page.clock.pauseAt(new Date(reset - 4000));
  } else if (reset - now > 30 * 60000 || reset - now < 20000) {
    if (reset - now <= 20000) await sleep(reset - now + 5000);
    await load(page);
    await capture(page, "late", Date.now());
    throw Error("예약 실행이 관측 구간을 벗어나 전환 전후를 모두 확인할 수 없음");
  } else {
    await sleep(Math.max(0, reset - now - 90000));
  }
  await load(page);
  await sleep(2000);
  const before = await capture(page, mode + "-before", reset - 1);
  let navigations = 0;
  page.on("framenavigated", f => { if (f === page.mainFrame()) navigations++; });
  if (drill) {
    // 정지한 시계에서 첫 화면의 초점 복원 프레임을 먼저 처리한다.
    await page.clock.fastForward(100);
    // 이번 주와 다음 주 교정의 영향을 받지 않는 다다음 주를 선택한다.
    const rows = page.locator("#rotation tbody tr");
    const chosen = rows.nth(2).locator("a").first();
    const href = await chosen.getAttribute("href");
    await chosen.focus();
    await page.clock.fastForward(5000);
    const selected = rows.nth(1).locator("a:focus");
    assert.equal(await selected.count(), 1, "초기화 후 일정표 초점이 사라짐");
    assert.equal(await selected.getAttribute("href"), href);
  } else await sleep(Math.max(0, reset - Date.now() + 6000));
  const after = await capture(page, mode + "-after", reset);
  assert.equal(navigations, 0);
  assert(Date.parse(before.at) < reset && Date.parse(after.at) >= reset);
  assert.deepEqual(sorted(after.strip), sorted(forecast(number(reset))));
  assert.equal(after.status, "예상");
  await load(page);
  await sleep(1200);
  const fresh = await capture(page, mode + "-fresh", reset);
  assert.deepEqual(fresh.strip, after.strip);
  assert.equal(fresh.status, after.status);
  note("새로고침 없이 주차 전환, 이전 검증 만료 및 새로 연 화면 일치 확인");
}

async function inspect(page) {
  const expected = data("week.json");
  const rows = data("forecast.json");
  const preview = mode === "candidate";
  if (preview) {
    assert(expected, "게시 후보 없음");
    await page.route("**/weekly-data/week.json", route => route.fulfill({
      json: expected, headers: { "Access-Control-Allow-Origin": "*" }
    }));
  }
  const response = page.waitForResponse(r => r.url().endsWith("/weekly-data/week.json"), { timeout: 13000 })
    .then(r => r.json()).catch(() => null);
  await load(page);
  const actual = await response;
  await sleep(700);
  const snapshot = await capture(page, mode, Date.now());
  const n = number(Date.now());
  if (!expected) throw Error("이번 주 자료가 부족하여 공개 화면만 기록함");
  assert.deepEqual(actual, expected, "공개 데이터와 게시할 자료가 다름");
  assert.equal(expected.start, new Date(start(n)).toISOString().slice(0, 10));
  const matched = expected.status === "matched";
  assert.equal(snapshot.status, matched ? "대조 완료" : "확인 필요");
  assert.deepEqual(sorted(snapshot.strip), matched ? expected.ids : sorted(forecast(n)));
  assert.deepEqual(sorted(snapshot.rows[1].ids), expected.next || sorted(forecast(n + 1)));
  if (preview) return;
  assert(matched, "이번 주 자료 불일치");
  assert(rows && rows.length === 12, "향후 12주 자료 없음");
  for (const [i, [iso, ...ids]] of rows.entries()) {
    assert.equal(iso, new Date(start(n) + (i + 1) * week).toISOString().slice(0, 10));
    assert.deepEqual(sorted(snapshot.rows[i + 1].ids), ids, iso + " 순환표 불일치");
  }
  assert(expected.next, "다음 주 두 자료의 일치를 확인할 수 없음");
  note("공개 데이터, 허브, 이번 주 활동 6개 및 다음 12주 활동 72개 일치");
}

(async () => {
  assert(["observe", "drill", "candidate", "public"].includes(mode));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, timezoneId: "Asia/Seoul" });
    if (mode === "observe" || mode === "drill") await rollover(page);
    else await inspect(page);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
