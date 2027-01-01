"use strict";

const bot = "github-actions[bot]";
const scopes = {
  test: "알림 및 자동 종료 실증",
  repeat: "알림 반복 및 재발 실증",
  observe: "실제 초기화 전후 관측",
  drill: "초기화 모의 시험",
  verify: "일정 대조·자동 복구·공개 배포 확인",
  run: "주간 검증 실행"
};
const failures = new Set(["failure", "timed_out", "startup_failure", "action_required", "stale"]);
const site = "https://white-critter.github.io/d2-raid-guides/#weekly";

const pairPrefix = "[동시 시험] ";
function checks(run, jobs) {
  const results = [];
  for (const raw of jobs) {
    // continue-on-error가 적용된 작업은 GitHub가 전체 성공으로 보고할 수 있다.
    const failed = raw.steps?.some(step => failures.has(step.conclusion) ||
      (step.name === "검사 실패 기록" && step.conclusion === "success"));
    const job = failed && raw.conclusion === "success" ? { ...raw, conclusion: "failure" } : raw;
    if (!failures.has(job.conclusion) && job.conclusion !== "success") continue;
    const pair = run.event === "workflow_dispatch" && job.name.startsWith(pairPrefix);
    const name = pair ? job.name.slice(pairPrefix.length) : job.name;
    let key;
    if (name === "초기화 전후 관측") key = run.event === "schedule" ? "observe" : "drill";
    else if (name === "일정 대조 · 교정 배포 · 공개 화면 확인") key = "verify";
    else if (run.event === "workflow_dispatch" && name === scopes.test) key = "test";
    else if (run.event === "workflow_dispatch" && name === scopes.repeat) key = "repeat";
    else continue;
    results.push({ key, job, pair });
  }
  // 시험 성공으로 운영 장애가 닫히지 않도록 실행 단위의 복구 처리는 제외한다.
  const tests = results.filter(r => r.pair || r.key === "test" || r.key === "repeat");
  if (tests.length) return tests;
  // 실행기 시작 실패 등으로 개별 검사 결과가 남지 않은 경우도 기록한다.
  if (failures.has(run.conclusion) && !results.some(r => failures.has(r.job.conclusion))) {
    results.push({ key: "run", job: run });
  } else if (run.conclusion === "success" && results.length && results.every(r => r.job.conclusion === "success")) {
    results.push({ key: "run", job: run });
  }
  return results;
}

function eligible(repo, run) {
  return run.head_branch === "main" && run.head_repository?.full_name === repo.owner + "/" + repo.repo &&
    run.path === ".github/workflows/weekly.yml" && ["schedule", "workflow_dispatch"].includes(run.event) &&
    run.conclusion !== "cancelled";
}

function scopeOf(run, { key, pair }) {
  return pair ? "pair-" + run.id + "-" + key : key === "test" ? "test-" + run.id : key;
}

async function readChecks(github, repo, run) {
  // 지연된 이벤트에 후속 재시도의 결과가 섞이지 않도록 해당 차수만 읽는다.
  const jobs = await github.paginate("GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt_number}/jobs", {
    ...repo, run_id: run.id, attempt_number: run.run_attempt, per_page: 100
  });
  return checks(run, jobs);
}

module.exports = async function sync(github, repo, run) {
  if (!eligible(repo, run)) return ["대상 외 실행 또는 취소된 실행"];
  const { actions, issues } = github.rest;
  const current = await readChecks(github, repo, run);
  // 이슈가 열리지 않은 상태에서의 성공도 과거의 실패보다 우선한다.
  // 전체 워크플로의 성공 표시가 아니라 같은 검사에 실제로 남은 결과를 비교한다.
  const newerRuns = await github.paginate(actions.listWorkflowRuns, {
    ...repo, workflow_id: "weekly.yml", branch: "main", per_page: 100
  }, ({ data }, done) => {
    if (data.some(r => r.id === run.id)) done();
    return data.filter(r => eligible(repo, r) && r.status === "completed" &&
      (r.run_number > run.run_number || (r.run_number === run.run_number && r.run_attempt > run.run_attempt)));
  });
  const cache = new Map();
  async function superseded(scope, job) {
    for (const candidate of newerRuns) {
      if (!cache.has(candidate.id)) cache.set(candidate.id, await readChecks(github, repo, candidate));
      for (const result of cache.get(candidate.id)) {
        if (scopeOf(candidate, result) !== scope) continue;
        // 연속 실패끼리는 같은 이슈에 누적하되 중간에 복구된 경우는 건너뛴다.
        if (candidate.id === run.id || job.conclusion === "success" || result.job.conclusion === "success") {
          return candidate;
        }
      }
    }
  }
  // 생성 직후 작성자 필터로 조회했을 때 두 이슈 중 한 건이 늦게 나타났다.
  // 저장소 목록에서 작성자와 본문의 식별 표시를 직접 확인한다.
  const history = await github.paginate(issues.listForRepo, {
    ...repo, state: "all", per_page: 100
  });
  const log = [];
  for (const { key, job, pair } of current) {
    const title = scopes[key];
    const isTest = pair || key === "test" || key === "repeat";
    const scope = scopeOf(run, { key, pair });
    const latest = await superseded(scope, job);
    if (latest) {
      log.push(title + " · 실행 #" + run.run_number + "." + run.run_attempt +
        " 무시 · 같은 검사의 후속 실행 #" + latest.run_number + "." + latest.run_attempt + " 확인");
      continue;
    }
    const marker = "<!-- d2-weekly:" + scope + " -->";
    const tag = "<!-- checked:" + run.run_number + "." + run.run_attempt + " -->";
    const owned = history.filter(i => !i.pull_request && i.user?.login === bot && i.body?.split(/\r?\n/, 1)[0] === marker);
    const open = owned.find(i => i.state === "open");
    const version = i => i.body.match(/<!-- checked:(\d+)\.(\d+) -->/);
    const newer = i => {
      const m = version(i);
      return m && (+m[1] > run.run_number || (+m[1] === run.run_number && +m[2] >= run.run_attempt));
    };
    const titleLink = "[실행 #" + run.run_number + " · " + run.run_attempt + "차]";
    // 동시에 끝난 검사의 도착 순서가 뒤집혀도 현재 장애의 최초 실패들을 빠짐없이 남긴다.
    // 이미 종료한 장애나 뒤늦은 성공으로 현재 상태를 되돌리지는 않는다.
    const late = open && newer(open);
    if (owned.some(i => i.state !== "open" && newer(i)) || open?.body.includes(titleLink) ||
        (late && (job.conclusion === "success" || run.run_attempt !== 1 || open.body.includes(tag)))) {
      log.push(title + " · 이미 처리한 실행 또는 과거 실행");
      continue;
    }
    const link = titleLink + "(" + run.html_url + "/attempts/" + run.run_attempt + ")";
    const stamp = new Date(job.completed_at || run.updated_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
    const record = stamp + " (한국 시간) · " + link;
    const replaceTag = body => body.replace(/<!-- checked:\d+\.\d+ -->/, tag);
    if (job.conclusion === "success") {
      if (!open) {
        log.push(title + " · 정상");
        continue;
      }
      await issues.update({
        ...repo, issue_number: open.number, state: "closed", state_reason: "completed",
        body: replaceTag(open.body) + "\n\n### 복구 확인\n\n같은 검사가 통과하여 자동으로 닫았습니다.\n\n" + record
      });
      log.push(title + " · 복구 확인 후 #" + open.number + " 닫음");
      continue;
    }

    const steps = (job.steps || []).filter(s => failures.has(s.conclusion)).map(s => s.name);
    const detail = steps.length ? steps.join(" · ") : job.conclusion;
    const entry = "- " + record + " · [실패 단계](" + job.html_url + ") — " + detail;
    if (open) {
      // 새 알림을 매번 보내지 않고 같은 이슈에 이력을 유지한다.
      const body = late ? open.body : replaceTag(open.body);
      const lines = body.split("\n");
      const recent = lines.length > 40 ? [...lines.slice(0, 10), ...lines.slice(-29)] : lines;
      await issues.update({ ...repo, issue_number: open.number, body: recent.join("\n") + "\n" + entry });
      log.push(title + " · #" + open.number + "에 실패 기록 추가");
    } else {
      const description = isTest
        ? "알림 수신과 자동 종료를 확인하기 위해 의도적으로 실패시킨 테스트입니다. 운영 일정은 변경하지 않았습니다."
        : "**" + title + "** 검사가 실패했습니다.";
      const body = [
        marker, tag, "", "@" + repo.owner + " 님, " + description, "",
        "[공개 일정표](" + site + ")와 아래 실행 기록을 확인하세요. 같은 검사가 통과하면 이 이슈가 자동으로 닫힙니다.",
        "", "### 실패 기록", "", entry
      ].join("\n");
      const testTitle = pair ? "동시 장애 · " + title :
        key === "repeat" ? "주간 일정 장애 중복 방지 및 재발 알림" : "주간 일정 알림 수신 및 자동 종료 확인";
      const { data } = await issues.create({
        ...repo, title: isTest ? "[테스트] " + testTitle : "[주간 일정] " + title + " 실패",
        // 멘션과 담당자 지정을 함께 보내면 한 장애에 메일이 두 통 도착한다.
        body
      });
      log.push(title + " · #" + data.number + " 생성 및 @" + repo.owner + " 멘션");
    }
  }
  if (!log.length) throw Error("주간 검증 작업 이름과 결과를 확인하세요.");
  return log;
};
