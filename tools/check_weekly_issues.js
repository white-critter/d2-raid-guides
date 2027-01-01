"use strict";

// 외부 요청 없이 GitHub 이슈 생성·갱신·종료를 재현한다.
const assert = require("node:assert/strict");
const sync = require("./weekly_issues.js");
const repo = { owner: "white-critter", repo: "d2-raid-guides" };
const bot = { login: "github-actions[bot]" };
const marker = "<!-- d2-weekly:verify -->\n";
const untouched = [
  { number: 1, user: { login: "reader" }, body: marker, state: "open" },
  { number: 2, user: bot, body: "다른 자동화", state: "open" },
  { number: 3, user: bot, body: marker, state: "open", pull_request: {} }
];
const history = structuredClone(untouched);
const api = {
  rest: {
    actions: { listWorkflowRuns: "runs" },
    issues: {
      listForRepo: "issues",
      async create(fields) {
        assert.equal(fields.assignees, undefined);
        assert.equal(fields.body.split("@" + repo.owner).length, 2);
        const data = { ...fields, number: history.length + 1, state: "open", user: bot };
        history.push(data);
        return { data };
      },
      async update({ issue_number, body, state, state_reason }) {
        const issue = history.find(i => i.number === issue_number);
        assert.equal(issue.state, "open");
        issue.body = body;
        if (state) {
          assert.equal(state_reason, "completed");
          issue.state = state;
        }
      }
    }
  }
};
const verify = "일정 대조 · 교정 배포 · 공개 화면 확인";
const observe = "초기화 전후 관측";
const attempts = new Map();
function run(id, name, conclusion, extra = {}, second) {
  const event = {
    id, run_number: id, run_attempt: 1, event: "schedule", conclusion, head_branch: "main",
    path: ".github/workflows/weekly.yml", head_repository: { full_name: repo.owner + "/" + repo.repo },
    updated_at: "2027-01-05T17:17:00Z", html_url: "https://github.com/example/runs/" + id, ...extra
  };
  const jobs = name ? [
    { name, conclusion, html_url: event.html_url, steps: [{ name: "공개 화면 확인", conclusion }] },
    second || { name: name === verify ? observe : verify, conclusion: "skipped" }
  ] : [];
  const attemptId = (id, n) => id + "." + n;
  attempts.set(attemptId(id, event.run_attempt), { event, jobs });
  return sync({ ...api, paginate: async (method, args, map) => {
    if (method === "issues") return history;
    if (method === "runs") {
      const data = [...attempts.values()].map(a => ({status: "completed", ...a.event})).reverse();
      return map({data}, () => {});
    }
    assert(method.includes("/attempts/"));
    return attempts.get(attemptId(args.run_id, args.attempt_number)).jobs;
  } }, repo, event);
}

(async () => {
  await run(1, verify, "success");
  await run(2, verify, "failure", { head_branch: "other" });
  await run(3, verify, "failure", { head_repository: { full_name: "other/repo" } });
  assert.equal(history.length, 3);
  await run(4, verify, "failure");
  const issue = history[3];
  assert(issue.body.includes("공개 화면 확인") && issue.body.includes("runs/4"));
  await run(5, verify, "timed_out");
  assert.equal(history.length, 4);
  const previous = issue.body;
  assert(previous.includes("runs/4") && previous.includes("runs/5"));
  await run(5, verify, "timed_out");
  await run(4, verify, "success", { run_attempt: 2 });
  await run(6, verify, "cancelled");
  assert.equal(issue.body, previous);
  await run(7, observe, "failure");
  await run(8, observe, "success", { event: "workflow_dispatch" });
  assert.equal(history[4].state, "open");
  assert.equal(issue.state, "open");
  await run(9, verify, "success");
  assert.equal(issue.state, "closed");
  assert(issue.body.includes("복구 확인") && issue.body.includes("runs/9"));
  assert.equal(history[4].state, "open");
  await run(10, observe, "success");
  assert.equal(history[4].state, "closed");
  await run(11, verify, "failure");
  await run(11, verify, "success", { run_attempt: 2 });
  assert.equal(history[5].state, "closed");
  await run(12, null, "startup_failure");
  assert.equal(history[6].state, "open");
  await run(13, verify, "success");
  assert.equal(history[6].state, "closed");
  const test = "알림 및 자동 종료 실증";
  const manual = { event: "workflow_dispatch" };
  await run(14, verify, "failure");
  await run(15, test, "failure", manual);
  assert(history[8].title.startsWith("[테스트]"));
  history[8].body = history[8].body.replaceAll("\n", "\r\n");
  await run(16, observe, "success");
  await run(17, test, "success", manual);
  assert.equal(history[8].state, "open");
  await run(15, test, "success", { ...manual, run_attempt: 2 });
  assert.equal(history[8].state, "closed");
  assert.equal(history[7].state, "open");
  const repeat = "알림 반복 및 재발 실증";
  await run(18, repeat, "failure", manual);
  await run(19, repeat, "failure", manual);
  assert.equal(history.length, 10);
  assert(history[9].body.includes("runs/18") && history[9].body.includes("runs/19"));
  await run(19, repeat, "success", { ...manual, run_attempt: 2 });
  const closed = structuredClone(history[9]);
  assert.equal(closed.state, "closed");
  await run(20, repeat, "failure", manual);
  assert.equal(history[10].state, "open");
  assert(!history[10].body.includes("runs/19"));
  await run(20, repeat, "success", { ...manual, run_attempt: 2 });
  assert.equal(history[10].state, "closed");
  assert.deepEqual(history[9], closed);
  // 첫 검사 실패 상태로 실행 전체가 실패해도 통과한 두 번째 검사는 닫혀야 한다.
  for (const prefix of ["[동시 시험] ", ""]) {
    const id = prefix ? 21 : 22;
    const start = history.length;
    const first = prefix + verify;
    const second = prefix + observe;
    await run(id, first, "failure", manual, { name: second, conclusion: "failure" });
    const left = history.find(i => i.state === "open" && i.body.includes("runs/" + id) && i.title.includes("일정 대조"));
    const right = history.find(i => i.state === "open" && i.body.includes("runs/" + id) && i.title.includes("초기화"));
    assert(left && right && left.number !== right.number);
    assert.equal(history.length, start + (prefix ? 2 : 1));
    await run(id, first, "failure", { ...manual, run_attempt: 2 }, { name: second, conclusion: "success" });
    assert.equal(right.state, "closed");
    assert.equal(left.state, "open");
    const saved = structuredClone(right);
    await run(id, first, "success", { ...manual, run_attempt: 3 });
    assert.equal(left.state, "closed");
    assert.deepEqual(right, saved);
    if (prefix) assert.equal(history[7].state, "open");
  }
  assert.equal(history[7].state, "closed");
  assert.deepEqual(history.slice(0, 3), untouched);
  const count = history.length;
  const failedStep = { name: repeat, conclusion: "success", steps: [{ name: "검사 실패 기록", conclusion: "success" }] };
  await run(25, "skipped", "success", manual, failedStep);
  await run(23, repeat, "failure", manual);
  await run(24, repeat, "failure", manual);
  await run(24, repeat, "failure", manual);
  assert.equal(history.length, count + 1);
  const single = history.at(-1);
  assert.equal(single.state, "open");
  assert.equal(single.body.match(/실패 단계/g).length, 3);
  assert(single.body.includes("checked:25.1"));
  await run(24, repeat, "success", { ...manual, run_attempt: 2 });
  assert.equal(single.state, "open");
  await run(25, repeat, "success", { ...manual, run_attempt: 2 });
  assert.equal(single.state, "closed");
  // 이슈가 없을 때 새 성공이 먼저 도착하면 과거 실패가 새 알림을 만들지 않아야 한다.
  const baseline = structuredClone(history);
  await run(31, repeat, "success", manual);
  await run(30, repeat, "failure", manual);
  await run(32, repeat, "success", { ...manual, run_attempt: 2 });
  await run(32, repeat, "failure", manual);
  assert.deepEqual(history, baseline);
  await run(36, observe, "success");
  await run(35, repeat, "failure", manual);
  const latest = history.at(-1);
  assert.equal(latest.state, "open");
  await run(34, repeat, "success", manual);
  await run(33, repeat, "failure", manual);
  assert.equal(latest.state, "open");
  assert.equal(latest.body.match(/실패 단계/g).length, 1);
  await run(37, repeat, "success", manual);
  await run(35, repeat, "failure", { ...manual, run_attempt: 2 });
  assert.equal(latest.state, "closed");
  assert.equal(history.length, baseline.length + 1);
  console.log("한 번의 멘션, 순서 역전, 중복 방지, 시간 초과, 취소, 검사별 복구, 재발과 재실행, 다른 이슈 보호 통과");
})().catch(e => { console.error(e); process.exitCode = 1; });
