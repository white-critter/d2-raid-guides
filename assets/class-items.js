/* 내 직업 아이템 판정. 목록은 정신 조합별, 판정과 DIM 검색은 실물 한 개씩. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const D = window.D2_EXOTIC_ARMOR, X = window.D2ClassJudge, site = window.D2Site;
  // 판정 기준은 내용이 HTML에 다 있다. 자료를 받지 못해도 열리게 먼저 잇는다.
  $("help").onclick = () => $("rules").showModal();
  if (!X?.evaluate || !D?.spirits || !site || !window.D2Csv) {
    $("intro-msg").textContent = "판정 자료를 불러오지 못했습니다. 새로고침해 보세요.";
    for (const btn of document.querySelectorAll("#drop button")) btn.disabled = true;
    return;
  }
  const { esc, shortSpirit, spiritRoll, spiritSummary, searchable, matchesText } = site;
  const builds = window.D2_LINKS?.buildExotics || null;
  const PAIRS = "d2_exotic_armor_pairs_v1";
  const CDN = "https://www.bungie.net/common/destiny2_content/";
  const names = { keep: "남김", situational: "조건부", review: "분해 고려", hold: "보류", junk: "중복 여분" };
  const classes = D.items.filter(a => a.cols);
  const view = { job: "", call: "", key: "" };
  function fromDex() {
    const p = new URLSearchParams(location.hash.slice(1));
    const a = classes.find(item => item.h === Number(p.get("a")));
    const pair = [Number(p.get("l")), Number(p.get("r"))];
    return a && pair.every((id, i) => a.cols[i].includes(id)) ? [a.h, ...pair].join(",") : "";
  }
  let requested = fromDex();
  let data, groups = [], visible = [], demo = false, persisted = false;
  const icon = (id, size = 40) => `<img src="${CDN}icons/${esc(id)}" alt="" width="${size}" height="${size}" decoding="async" />`;
  const spirit = id => id ? D.spirits[id].n : "확인 필요";
  const titleOf = g => g.pick?.n || g.example?.n || "정신 확인 필요";
  const callCount = (g, call) => g.matches.filter(x => !call || x.call === call).length;
  const total = (list, call = "") => list.reduce((sum, g) => sum + callCount(g, call), 0);
  const isDuplicate = g => g.members.length > 1;
  const isSingle = g => !g.issue && !isDuplicate(g);
  const same = (a, b) => Number(b) - Number(a);
  const pulse = (text) => {
    clearTimeout(pulse.timer);
    pulse.timer = setTimeout(() => { $("status").textContent = text; }, 220);
  };
  const sync = () => {
    groups = X.judge(data, D, { builds, focus: $("basis").value, saved: new Set(demo ? [] : site.records(PAIRS)) });
    for (const g of groups) {
      const plan = g.pick || g.example;
      const { a, pair } = g;
      const texts = pair.map(id => D.spirits[id]).filter(Boolean);
      const aliases = texts.flatMap(p => [p.n, p.en, shortSpirit(p.n), ...p.uses, p.d]);
      if (!g.issue) {
        const [l, r] = texts.map(p => shortSpirit(p.n));
        aliases.push(l + r, r + l);
      }
      g.roles = new Set(plan?.roles);
      if (["S", "A"].includes(g.value?.rating.pvp[0])) g.roles.add("pvp");
      if (["S", "A"].includes(g.value?.rating.pve[0])) aliases.push("PvE", D.classes[a.c] + " PvE");
      const assessments = g.value ? Object.values(g.value.rating).map(([, why]) => why) : [];
      const common = [a.n, a.en, a.slot, D.classes[a.c], ...aliases, titleOf(g), plan?.when, plan?.play, ...assessments,
        ...(plan?.kit || []), ...site.situationTerms(D.roles, [...g.roles], D.classes[a.c]),
        ...g.links.map(([, b]) => b.n), g.pick && "추천", g.saved && "저장", isDuplicate(g) && "중복",
        isSingle(g) && "단독 한 개만 보유", g.issue && "미확인"].filter(Boolean).join("|");
      for (const x of g.members) {
        x.search = searchable([common, x.row.id, ...x.protectedBy, X.OWNER[x.row.owner], names[x.call],
          x.call === "junk" ? "분해 후보" : ""].join("|"));
      }
    }
  };

  function hero(a, pair, intro = false) {
    return `<div class="cj-hero">
      <img class="cj-photo" src="${CDN}screenshots/${a.h}.jpg" width="1920" height="1080" alt="${a.n} 착용 모습" />
      <div>
        <p>${intro ? "판정 예시" : a.slot} <span>${a.n}</span></p>
        <${intro ? "h3" : "h2"}>${pair.map(id => `<span title="${esc(spirit(id))}">${id ? icon(D.spirits[id].ic, 44) : ""}${esc(spirit(id))}</span>`).join(' <span class="cj-plus" aria-hidden="true">+</span> ')}</${intro ? "h3" : "h2"}>
      </div>
    </div>`;
  }

  const sample = classes.find(a => a.c === 1);
  const survival = sample.picks.find(p => p.n === "고난도 생존") || sample.picks[0];
  $("preview").innerHTML = hero(sample, survival.pair, true) +
    `<div class="cj-example"><h4>${esc(survival.n)}</h4><p>${esc(survival.when)}</p>
      <div><b class="keep">남김</b><span>${shortGrades(X.evaluate(survival))}</span></div>
      <div><b class="junk">중복 여분</b><span>같은 조합을 남긴 뒤 정리할 장비</span></div></div>`;

  function shortGrades(value) {
    return value ? Object.entries(value.rating).map(([mode, [grade]]) =>
      `<span>${X.MODES[mode]} <b data-grade="${grade}">${grade}</b></span>`).join(" · ") : "";
  }

  // "PvE S"의 S가 영문 장비 이름 일부와 일치하지 않도록 등급 조건을 먼저 분리한다.
  function gradeSearch(text) {
    const tests = [];
    const query = text.replace(/(?:^|\s)(?:(pve|pvp|시련의\s*장)\s*([sabc])(?:\s*등급)?|([sabc])\s*등급)(?=\s|$)/gi,
      (_, mode, letter, overall) => {
        tests.push([!mode ? "" : mode.toLowerCase() === "pve" ? "pve" : "pvp", (letter || overall).toUpperCase()]);
        return " ";
      }).trim();
    return { query, accepts: g => tests.every(([mode, grade]) =>
      (mode ? g.value?.rating[mode][0] : g.value?.grade) === grade) };
  }
  function recompute() {
    const { query, accepts } = gradeSearch($("q").value);
    const singles = $("singles").getAttribute("aria-pressed") === "true";
    const dupes = $("dupes").getAttribute("aria-pressed") === "true";
    const picks = $("picks").getAttribute("aria-pressed") === "true";
    const role = $("role").value;
    const matches = groups.filter(g => {
      // 상세에는 같은 조합 전체를 남기되 집계·검색식은 실제 조건에 맞는 장비만 사용한다.
      g.matches = g.members.filter(x => matchesText(x.search, query));
      return (!picks || g.pick) && (!singles || isSingle(g)) && (!dupes || isDuplicate(g)) &&
        (!role || g.roles.has(role)) && accepts(g) && g.matches.length;
    });
    const byClass = matches.filter(g => !view.job || g.a.c === Number(view.job));
    visible = byClass.filter(g => callCount(g, view.call));
    const order = $("sort").value;
    visible.sort((a, b) => {
      if (order === "low" || order === "high") {
        if (!a.value || !b.value) return same(!!a.value, !!b.value);
        return (a.value.rank - b.value.rank) * (order === "low" ? 1 : -1);
      }
      if (order === "dupes") {
        const diff = same(!!callCount(a, "junk"), !!callCount(b, "junk")) ||
          same(isDuplicate(a), isDuplicate(b)) || same(!!a.issue, !!b.issue) ||
          same(!!callCount(a, "review"), !!callCount(b, "review")) ||
          same(!!callCount(a, "situational"), !!callCount(b, "situational"));
        if (diff) return diff;
      }
      if (order === "picks") {
        const diff = same(!!a.pick, !!b.pick) || same(a.saved, b.saved) || same(!!a.links.length, !!b.links.length);
        if (diff) return diff;
      }
      if (order === "name") return a.pair.map(spirit).join().localeCompare(b.pair.map(spirit).join(), "ko");
      if (order === "job") return a.a.c - b.a.c;
      return 0;
    });
    for (const el of $("jobs").children) {
      const c = el.dataset.job;
      el.querySelector("b").textContent = total(matches.filter(g => !c || g.a.c === Number(c)), view.call);
      el.setAttribute("aria-pressed", c === view.job);
    }
    for (const el of $("calls").children) {
      const c = el.dataset.call;
      el.querySelector("b").textContent = total(byClass, c);
      el.setAttribute("aria-pressed", c === view.call);
      el.disabled = (singles && c === "junk") || (dupes && ["review", "situational"].includes(c));
    }
  }

  function listEntry(g, index) {
    const states = Object.keys(names).map(c => {
      const n = !view.call || view.call === c ? callCount(g, c) : 0;
      return n ? `<span class="${c}">${names[c]} ${n}</span>` : "";
    }).join("");
    const pair = g.pair.map(id => shortSpirit(spirit(id))).join(" + ");
    const label = g.issue ? "미확인 · " + g.members[0].row.id.slice(-6) : titleOf(g);
    return `<li><button type="button" class="dex-item" data-index="${index}"${g.key === view.key ? ' aria-current="true"' : ' tabindex="-1"'}>
      ${icon(g.a.ic, 48)}
      <strong>${esc(pair)}</strong><small>${D.classes[g.a.c]} · ${esc(label)}</small>
      <span class="cj-counts">${states}${g.value ? `<span class="cj-short">${shortGrades(g.value)}</span>` : ""}</span>
    </button></li>`;
  }

  function rowView(x, g, index) {
    const r = x.row;
    const info = [
      X.OWNER[r.owner], r.power !== null && "전투력 " + r.power, r.tier > 0 && r.tier + "단계",
      r.mw > 0 && "걸작 " + r.mw, r.energy !== null && "에너지 " + r.energy,
    ].filter(Boolean);
    const choice = x.forced || "";
    const suffix = g.suffix;
    const target = x.call === "junk" ? ` 끝 번호 <b>${g.anchor.row.id.slice(-suffix)}</b> 장비를 먼저 확인하세요.` : "";
    const reason = esc(x.reason) + target;
    const protect = x.protectedBy.length && (x.forced || r.issue || r.incomplete || r.tag === "junk" || r.tag === "infuse")
      ? `<span class="cj-flags">${x.protectedBy.map(esc).join(" · ")}</span>` : "";
    const stats = g.showStats && r.base?.some(Boolean) ? `<p class="cj-sub">DIM 기본값 · ${r.base.map((v, i) =>
      v ? X.STAT_LABELS[i] + " " + v : "").filter(Boolean).join(" · ")}</p>` : "";
    const match = (view.call || g.matches.length !== g.members.length) && (!view.call || x.call === view.call) && g.matches.includes(x);
    return `<li class="cj-copy${match ? " cj-match" : ""}">
      <div class="cj-decision">
        <b class="${x.call}">${names[x.call]}</b>
        <span class="cj-num">…${r.id.slice(-suffix)}</span>
      </div>
      <div class="cj-reason">
        <p>${reason}</p>
        <p class="cj-sub">${info.join(" · ")} ${protect}</p>${stats}
      </div>
      <div class="cj-controls">
        ${r.issue ? "" : `<select data-decision="${index}" autocomplete="off" aria-label="끝 번호 ${r.id.slice(-suffix)} 판정">
          ${[["", "자동 판정"], ["keep", "직접 남김"], ["hold", "직접 보류"]].map(([call, name]) =>
            `<option value="${call}"${choice === call ? " selected" : ""}>${name}</option>`).join("")}</select>`}
        ${demo ? "" : x.call === "review" ?
          `<button type="button" class="link-btn" data-one="${index}" aria-haspopup="dialog">DIM에서 확인</button>` :
          `<button type="button" class="link-btn" data-one="${index}" aria-label="끝 번호 ${r.id.slice(-suffix)} DIM 검색식 복사">DIM 검색식 복사</button>`}
      </div>
    </li>`;
  }

  const dexUrl = (a, [l, r]) => `../#a=${a.h}&amp;l=${l}&amp;r=${r}&amp;s=4`;
  function assessment(g) {
    if (!g.value) return "";
    const focus = $("basis").value;
    const entries = Object.entries(g.value.rating);
    if (focus === "pvp") entries.reverse();
    const caution = ["review", "situational"].includes(g.members[0].call);
    const better = X.alternatives(g, groups, focus);
    return `<section class="cj-assessment" aria-label="활동별 실전 평가">
      ${caution ? `<p class="cj-caution">분해하면 이 조합이 사라집니다. ${g.members[0].row.mw > 0 ?
        "걸작에 투자한 재료와 능력치도 확인하세요." : "전투력과 능력치도 확인하세요."}</p>` : ""}
      <dl class="cj-grades">${entries.map(([mode, [grade, why]]) =>
        `<div class="cj-grade">
          <dt><b data-grade="${grade}">${grade}</b> ${X.MODES[mode]} · ${X.GRADES[grade]}${focus === mode ? "<span>보관 기준</span>" : ""}</dt>
          <dd>${esc(why)}</dd>
        </div>`).join("")}
      </dl>
      ${better.length ? `<div class="cj-alternatives">
        <strong>한쪽 정신이 같은 내 장비</strong>
        ${better.map(({ other, mode, grade, shared }) => {
          const context = mode === "pve" ? "PvE " + D.roles[shared[0]][0] : X.MODES[mode];
          const pair = other.pair.map(id => shortSpirit(spirit(id))).join(" + ");
          return `<a href="${dexUrl(g.a, g.pair)}&amp;vs=${other.pair}">${esc(context)} ${grade} · ${esc(pair)} 비교 →</a>`;
        }).join("")}
      </div>` : ""}
    </section>`;
  }

  function usage(g) {
    const { a, pair, pick, links, saved } = g;
    const plan = pick || g.example;
    const roles = [...g.roles].map(k => esc(D.roles[k][0])).join(" · ");
    const guide = dexUrl(a, pair);
    const related = links.map(([id, b]) => `<a href="../../builds/#b=${esc(id)}&amp;c=${a.c}">${esc(b.n)}</a>`);
    const others = groups.filter(other => !other.issue && other.a === a && other !== g)
      .sort((x, y) => (y.value?.rank ?? -1) - (x.value?.rank ?? -1));
    return `<section class="cj-guide">
      <div class="cj-heading"><h3>${esc(titleOf(g))}</h3>
        <span>${roles ? roles + " · " : ""}${pick ? "도감 추천" : "활용 예"}${saved ? " · 저장한 조합" : ""}</span>
      </div>
      ${plan?.when ? `<p>${esc(plan.when)}</p>` : ""}
      <dl>
        ${pick ? `<div><dt>추천 능력</dt><dd>${pick.kit.map(esc).join(" · ")}</dd></div>` : ""}
        ${plan ? `<div><dt>운용</dt><dd>${esc(plan.play)}</dd></div>` : ""}
        ${pick ? `<div><dt class="cj-caution">주의</dt><dd>${esc(pick.caution)}</dd></div>` : ""}
        ${related.length ? `<div><dt>같은 빌드</dt><dd class="cj-links">${related.join(" ")}</dd></div>` : ""}
      </dl>
      <div class="cj-effects">${pair.map(id => `<div><h4>${esc(D.spirits[id].n)}</h4><p>${esc(D.spirits[id].d)}</p></div>`).join("")}</div>
      <div class="cj-roll"><span>도감 기준 능력치</span>${spiritSummary(g.roll)}</div>
      <div class="cj-actions">
        <a class="cj-btn" href="${guide}">도감에서 보기</a>
        <a class="cj-btn" href="../../armor/${esc(site.outfit(a.c, a.h, pair))}">세트 맞추기</a>
        ${others.length ? `<select id="compare-owned" autocomplete="off" aria-label="같은 직업의 다른 보유 조합과 비교">
          <option value="">내 다른 조합과 비교</option>${others.map(other =>
          `<option value="${other.pair}">${other.value ? other.value.grade + " · " : ""}${esc(other.pair.map(id => shortSpirit(spirit(id))).join(" + "))}</option>`).join("")}
        </select><a class="cj-btn" id="compare-go" hidden>비교 보기 →</a>` : ""}
      </div>
    </section>`;
  }

  const current = () => visible.find(g => g.key === view.key);
  function drawDetail(g, reset = true) {
    const detail = $("detail");
    const position = detail.scrollTop;
    if (!g) {
      detail.innerHTML = `<div class="cj-empty"><h2>조건에 맞는 장비가 없습니다.</h2>
        <p>직업과 판정, 검색어를 바꿔 보세요.</p><button type="button" class="cj-btn" data-clear>거르기·검색 모두 지우기</button></div>`;
      return;
    }
    // 같은 뒷번호가 있으면 이 그룹에서 구분될 때까지 더 보여 준다.
    g.suffix = 6;
    while (new Set(g.members.map(x => x.row.id.slice(-g.suffix))).size < g.members.length) g.suffix++;
    if (!g.issue) {
      g.roll = spiritRoll(D.spiritStats, ...g.pair);
      const standard = X.STAT_LABELS.map(name => [30, 25, 20][g.roll.names.indexOf(name)] || 0);
      g.showStats = g.members.some(x => x.row.base?.join() !== standard.join());
    }
    const note = g.issue ? "직접 확인" : isDuplicate(g) ? "같은 조합 " + g.members.length + "개" : "한 개뿐인 조합";
    let summary = "";
    if (isSingle(g) && g.value) {
      const label = $("basis").value === "both" ? "두 활동 중 높은 등급" : X.MODES[$("basis").value] + " 기준";
      summary = `${label} · ${g.value.grade} ${X.GRADES[g.value.grade]}`;
    }
    if (isDuplicate(g)) {
      const n = g.members.filter(x => x.call === "junk").length;
      const count = callCount(g, view.call);
      summary = count < g.members.length ? `조건에 맞는 ${count}개와 같은 조합을 함께 표시합니다.` :
        n ? `남길 장비와 대조한 여분 ${n}개` : "중복 여분 없음";
    }
    detail.innerHTML = `${hero(g.a, g.pair)}
      <div class="cj-content">
        <div class="cj-heading"><h3>${note}</h3><span>${summary}</span></div>
        <ul class="cj-members">${g.members.map((x, i) => rowView(x, g, i)).join("")}</ul>
        ${assessment(g)}
        ${g.issue ? `<p class="cj-sub">정신을 확인하지 못한 장비는 중복으로 세지 않습니다. <a href="../#a=${g.a.h}&amp;s=4">도감에서 직접 조합 보기</a></p>` : usage(g)}
        <button type="button" id="to-list" class="cj-btn">조합 목록으로</button>
      </div>`;
    detail.scrollTop = reset ? 0 : position;
    D2Site.swap(detail, g.key);
  }

  function draw({ reset = true, notice = "" } = {}) {
    const list = $("list");
    const scroller = matchMedia("(min-width: 775px) and (max-height: 540px)").matches ? $("inventory") : list;
    const position = scroller.scrollTop;
    recompute();
    const g = current() || visible[0];
    const changed = view.key !== g?.key;
    view.key = g?.key || "";
    $("summary").textContent = `조합 ${visible.filter(g => !g.issue).length}가지 · 장비 ${total(visible, view.call)}개`;
    const missing = groups.filter(g => g.issue).length;
    const date = new Date(data.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    $("source").innerHTML = demo ? '<b>예시 목록</b> 내 파일을 넣으면 DIM 검색식을 복사할 수 있습니다. <button type="button" class="link-btn" id="end-demo">내 파일 넣기</button>' :
      `${date} · ${persisted ? "브라우저에 저장됨" : "현재 화면에서만 사용"}`;
    const alerts = [
      missing && `전체 목록 중 정신 미확인 ${missing}개`,
      data.rows.some(r => r.incomplete) && "일부 열을 확인할 수 없어 해당 장비를 보호합니다.",
      !builds && "빌드 자료를 불러오지 못했습니다.",
      groups.some(g => !g.issue && !g.value) && "실전 평가가 누락되었습니다. 새로고침해 보세요.",
      !demo && view.call === "review" && "한 개뿐인 조합입니다. DIM 검색은 상세에서 한 개씩 확인하세요.",
    ].filter(Boolean);
    $("banner").textContent = notice || alerts.join(" · ");
    const call = view.call || "junk";
    const count = total(visible, call);
    $("find").hidden = demo || call === "review" || (call === "junk" && $("singles").getAttribute("aria-pressed") === "true");
    $("find").disabled = !count;
    $("find").textContent = count ? `${names[call]} ${count}개 DIM에서 찾기` : `${names[call]} 없음`;
    list.innerHTML = visible.map(listEntry).join("");
    scroller.scrollTop = reset ? 0 : position;
    if (matchMedia("(min-width: 775px)").matches) site.revealRow(scroller);
    drawDetail(g, reset || changed);
    pulse($("summary").textContent + (g ? " · " + titleOf(g) : ""));
  }

  // 넓은 화면에서 마우스와 방향키로 고르면 포커스를 목록에 두어 이어서 훑게 한다. Tab 대상은 고른 조합 하나다.
  function choose(index, toDetail = true) {
    const next = visible[index];
    if (!next) return;
    view.key = next.key;
    const item = $("list").children[index].firstElementChild;
    const before = $("list").querySelector("[aria-current]");
    if (before) {
      before.removeAttribute("aria-current");
      before.tabIndex = -1;
    }
    item.setAttribute("aria-current", "true");
    item.tabIndex = 0;
    drawDetail(next);
    const stacked = matchMedia("(max-width: 774px)").matches;
    if (toDetail || stacked) $("detail").focus({ preventScroll: true });
    else {
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "nearest" });
    }
    if (stacked) $("detail").scrollIntoView({ block: "start" });
    pulse(titleOf(next));
  }

  function resetFilters() {
    Object.assign(view, { job: "", call: "", key: "" });
    $("basis").value = "both";
    $("sort").value = "dupes";
    $("q").value = $("role").value = "";
    for (const id of ["picks", "dupes", "singles"]) $(id).setAttribute("aria-pressed", "false");
  }

  function showResults(notice = "") {
    document.body.classList.toggle("loaded", !!data);
    $("intro").hidden = !!data;
    $("inventory").hidden = $("detail").hidden = $("filters").hidden = $("files").hidden =
      document.querySelector(".dex-search").hidden = !data;
    if (data) {
      sync();
      if (!demo && requested) {
        if (groups.some(g => g.key === requested)) view.key = requested;
        else if (!notice) notice = "도감에서 고른 조합이 이번 목록에서 확인되지 않아 전체를 표시합니다.";
        requested = "";
      }
      draw({ notice });
    } else {
      visible = groups = [];
      for (const id of ["list", "detail", "source", "summary", "banner", "file-summary", "file-msg", "scope"]) $(id).replaceChildren();
      clearTimeout(pulse.timer);
      $("status").textContent = "";
      $("intro-msg").textContent = notice;
    }
  }

  // DIM 자료와 도감 즐겨찾기를 분리한다. 예시와 저장하지 않은 목록은 다른 탭에도 쓰지 않는다.
  let lastStored = null;
  function restore() {
    try {
      lastStored = localStorage.getItem(X.KEY);
    } catch {
      lastStored = data = null;
      persisted = $("remember").checked = false;
      $("remember").disabled = $("persist").disabled = true;
      $("persist-note").textContent = "브라우저가 저장을 막아 켤 수 없습니다. 목록은 이 화면에서만 볼 수 있습니다.";
      return "브라우저에서 저장을 차단했습니다. 파일은 현재 화면에서만 볼 수 있습니다.";
    }
    try {
      if (lastStored) {
        const snapshot = JSON.parse(lastStored);
        if (!X.sound(snapshot, D)) throw new Error();
        data = snapshot;
        persisted = true;
      } else {
        data = null;
        persisted = false;
      }
    } catch {
      persisted = false;
      data = null;
      return "저장한 목록을 읽을 수 없습니다. 원본 파일을 다시 넣어 주세요.";
    }
    return "";
  }

  function save() {
    try {
      const snapshot = JSON.stringify(data);
      localStorage.setItem(X.KEY, snapshot);
      lastStored = snapshot;
      persisted = true;
      return "";
    } catch {
      persisted = $("remember").checked = false;
      return "저장에 실패해 현재 화면에서만 사용합니다." + (lastStored ? " 새로고침하면 이전 목록이 나타납니다." : "");
    }
  }
  function forget() {
    try {
      localStorage.removeItem(X.KEY);
      lastStored = null;
      persisted = false;
      return true;
    } catch {
      return false;
    }
  }
  function closeDialogs() {
    for (const d of document.querySelectorAll(".cj-modal[open]")) d.close();
    $("query-list").replaceChildren();
  }
  function reset() {
    generation++;
    closeDialogs();
    resetFilters();
    data = null;
    demo = false;
    persisted = false;
    showResults();
    document.querySelector("[data-pick]").focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  let generation = 0;
  function openCsv(raw, example = false) {
    const imported = X.readDim(raw, D);
    const manual = X.carryOver(demo || example ? null : data, imported.rows);
    const replacing = !example && !!data && !demo;
    // 다른 언어로 내보낸 파일은 정신과 장비 이름을 읽지 못한다. 처음 넣을 때도 열지 않고 알린다.
    if (!example && imported.rows.every(r => r.issue)) {
      throw new D2Csv.FileError("정신을 하나도 읽지 못했습니다. DIM 언어를 한국어나 영어로 설정해 방어구 파일을 다시 받으세요.");
    }
    if (replacing && data.rows.some(r => !r.incomplete) && imported.rows.every(r => r.incomplete)) {
      throw new D2Csv.FileError("새 파일의 보호 상태나 능력치가 빠져 있습니다. DIM 방어구 파일을 다시 받아 주세요.");
    }
    const had = replacing ? Object.keys(data.manual).length : 0;
    const remember = data && !demo ? persisted : $("remember").checked;
    closeDialogs();
    demo = example;
    data = { ...imported, manual, at: Date.now() };
    persisted = false;
    const notice = remember && !demo ? save() : "";
    resetFilters();
    showResults(notice);
    if (replacing) {
      site.announce("새 파일로 바꿨습니다." + (had ? ` 직접 판정 ${had}개 중 ${Object.keys(manual).length}개를 이어갑니다.` : ""));
    }
    $("summary").focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  function fail(text) {
    if (!data) $("intro-msg").textContent = text;
    else {
      if (!$("manage").open) manage();
      $("file-msg").textContent = text + " 현재 목록은 그대로입니다.";
    }
  }
  async function importFile(files) {
    if (!files.length) return;
    const seq = ++generation;
    if (files.length !== 1 || !/\.csv$/i.test(files[0].name)) return fail("DIM 방어구 CSV 파일 한 개만 넣으세요.");
    const file = files[0];
    if (file.size > 30e6) return fail("파일이 너무 큽니다. DIM에서 받은 destiny-armor.csv인지 확인하세요.");
    try {
      const buffer = await file.arrayBuffer();
      if (seq !== generation) return;
      openCsv(D2Csv.decode(buffer));
    } catch (e) {
      if (seq === generation) fail(e instanceof D2Csv.FileError ? e.message : "파일을 읽지 못했습니다. DIM에서 방어구 파일을 다시 받아 주세요.");
    }
  }

  function manage() {
    $("file-summary").textContent = demo ? "예시 목록은 저장되지 않습니다. 실제 파일을 넣으면 예시가 사라집니다." :
      `직업 아이템 ${data.rows.length}개를 읽었습니다. 다른 장비 ${data.skipped}개는 제외했습니다.`;
    $("file-msg").textContent = "";
    $("remove").textContent = demo ? "예시 닫기" : "목록 지우기";
    $("persist").checked = demo ? $("remember").checked : persisted;
    $("manage").showModal();
  }
  $("persist").addEventListener("change", e => {
    if (demo) {
      $("remember").checked = e.target.checked;
      return;
    }
    let notice = "";
    if (e.target.checked) notice = save();
    else if (!forget()) notice = "목록을 지울 수 없습니다. 브라우저 저장 설정을 확인하세요.";
    e.target.checked = $("remember").checked = persisted;
    $("file-msg").textContent = notice;
    draw({ reset: false, notice });
  });
  $("remove").addEventListener("click", () => {
    if (!demo && !confirm("이 목록과 직접 지정한 판정을 지울까요? 도감에 저장한 조합과 DIM에는 영향이 없습니다.")) return;
    if (!demo && lastStored && !forget()) {
      $("file-msg").textContent = "저장한 목록을 지우지 못했습니다. 브라우저 저장 설정을 확인하세요.";
      return;
    }
    reset();
  });

  function recheck() {
    if (!persisted && data) return;
    try {
      if (lastStored === localStorage.getItem(X.KEY)) return;
    } catch { return; }
    generation++;
    closeDialogs();
    const previous = data?.at;
    const error = restore();
    if (!data || previous !== data.at) resetFilters();
    showResults(error || (data ? "다른 탭에서 바꾼 판정을 반영했습니다." : "다른 탭에서 목록을 지웠습니다."));
  }
  function savedChanged() {
    if (!data || demo) return;
    closeDialogs();
    sync();
    draw({ reset: false });
  }
  addEventListener("storage", e => {
    if (!e.key || e.key === X.KEY) recheck();
    if (!e.key || e.key === PAIRS) savedChanged();
  });
  addEventListener("pageshow", e => {
    if (e.persisted) { recheck(); savedChanged(); }
  });

  function searchInDim(one) {
    if (!one && $("find").disabled) return;
    const call = one?.call || view.call || "junk";
    const batches = one ? [{ query: X.itemQuery(one), count: 1 }] :
      X.queries(visible.map(g => ({ members: g.matches })), call);
    if (demo || !batches.length) return;
    const count = batches.reduce((sum, b) => sum + b.count, 0);
    $("query-title").textContent = `DIM에서 ${names[call]} 장비 찾기`;
    $("scope").textContent = call === "review" ?
      `${current().pair.map(spirit).join(" + ")} · 끝 번호 ${one.row.id.slice(-current().suffix)} 한 개를 확인합니다.` :
      one ? "검색식을 직접 복사하세요." :
      `현재 조건에 맞는 ${names[call]} 장비 ${count}개입니다.${batches.length > 1 ? " 검색식을 하나씩 복사해 확인하세요." : ""}`;
    $("query-list").innerHTML = batches.map((b, i) => {
      const done = batches.length > 1 && copied.has(b.query);
      return `<div><textarea rows="3" aria-label="DIM 검색식 ${i + 1}" spellcheck="false" readonly>${esc(b.query)}</textarea>
      <button type="button" class="cj-btn${done ? "" : " primary"}" data-copy>${batches.length > 1 ? (i + 1) + "번 · " + b.count + "개 " : ""}${done ? "복사함" : "검색식 복사"}</button></div>`;
    }).join("");
    $("query-guard").hidden = call !== "junk" && call !== "review";
    $("query-warning").hidden = !["junk", "review", "situational"].includes(call);
    $("query-warning").textContent = call === "review" ?
      "한 개뿐인 조합입니다. 분해하면 다시 획득해야 합니다. 다른 활동의 쓰임과 능력치도 확인하세요." :
      call === "situational" ? "조건부 장비는 모두 한 개뿐인 조합입니다. 분해하면 그 조합이 사라집니다. 상세의 상황 설명을 보고 한 개씩 정하세요." :
      "분해하면 방어구 자체가 사라집니다. 남길 장비가 아직 있는지 확인하고 먼저 잠가 두세요.";
    $("queries").showModal();
    $("queries").scrollTop = 0;
  }

  // 여러 묶음 중 복사한 검색식을 기억한다. 목록이나 판정이 바뀌면 검색식도 달라져 새로 시작한다.
  const copied = new Set();
  // 누른 단추에서 바로 확인할 수 있게 글자를 잠깐 바꾼다. 연달아 눌러도 원래 글자로 돌아온다.
  const flashes = new WeakMap();
  function flash(button) {
    const state = flashes.get(button) || { label: button.textContent };
    clearTimeout(state.timer);
    button.textContent = "복사했습니다";
    state.timer = setTimeout(() => {
      button.textContent = state.label;
      flashes.delete(button);
    }, 2500);
    flashes.set(button, state);
  }
  async function copy(text, fallback, done) {
    try {
      await navigator.clipboard.writeText(text);
      site.announce("DIM 검색식을 복사했습니다.");
      done();
    } catch {
      const area = fallback();
      area.focus();
      area.select();
      site.announce("선택한 검색식을 직접 복사하세요.");
    }
  }

  const buttons = (labels, field) => Object.entries(labels).map(([key, name]) =>
    `<button type="button" class="fchip" data-${field}="${key}">${name} <b></b></button>`).join("");
  $("jobs").innerHTML = buttons({ "": "전체 직업" }, "job") + buttons(D.classes, "job");
  $("calls").innerHTML = buttons({ "": "전체 판정", ...names }, "call");
  for (const [key, [name]] of Object.entries(D.roles)) $("role").add(new Option(name, key));
  $("files").onclick = manage;
  $("find").onclick = () => searchInDim();
  $("queries").onclose = () => {
    if (!$("queries").open) $("query-list").replaceChildren();
  };
  $("demo").onclick = () => { generation++; openCsv(X.demoCsv(D), true); };
  $("file").onchange = e => {
    importFile([...e.target.files]);
    e.target.value = "";
  };
  for (const btn of document.querySelectorAll("[data-pick]")) btn.onclick = () => $("file").click();
  const veil = document.querySelector(".cj-veil");
  addEventListener("dragover", e => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    if (!document.querySelector("dialog[open]")) veil.hidden = false;
  });
  addEventListener("dragleave", e => { if (!e.relatedTarget) veil.hidden = true; });
  addEventListener("drop", e => {
    veil.hidden = true;
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!document.querySelector("dialog[open]:not(#manage)")) importFile([...e.dataTransfer.files]);
  });

  // 고른 조합이 결과에 남아 있으면 그대로 두고, 빠졌을 때만 첫 조합으로 간다.
  function filter() {
    draw();
  }
  $("q").oninput = filter;
  $("sort").onchange = filter;
  $("role").onchange = filter;
  $("basis").onchange = () => {
    sync();
    draw();
  };
  $("filters").addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if ("job" in btn.dataset) view.job = btn.dataset.job;
    else if ("call" in btn.dataset) view.call = btn.dataset.call;
    else if (["dupes", "singles", "picks"].includes(btn.id)) {
      btn.setAttribute("aria-pressed", btn.getAttribute("aria-pressed") !== "true");
      if (btn.id === "dupes") {
        $("singles").setAttribute("aria-pressed", "false");
        if (["review", "situational"].includes(view.call)) view.call = "";
      } else if (btn.id === "singles") {
        $("dupes").setAttribute("aria-pressed", "false");
        if (view.call === "junk") view.call = "";
      }
    }
    else return;
    filter();
  });
  document.addEventListener("click", e => {
    const el = e.target.closest("button");
    if (!el || !data) return;
    const d = el.dataset;
    if ("clear" in d) {
      resetFilters();
      sync();
      draw();
      $("q").focus();
    } else if ("index" in d) choose(Number(d.index), e.detail === 0);
    else if ("one" in d) {
      const x = current().members[d.one];
      if (x.call === "review") searchInDim(x);
      else copy(X.itemQuery(x), () => { searchInDim(x); return $("query-list").querySelector("textarea"); }, () => flash(el));
    } else if ("copy" in d && el.closest("#query-list")) {
      const area = el.previousElementSibling;
      copy(area.value, () => area, $("query-list").children.length > 1 ? () => {
        copied.add(area.value);
        el.classList.remove("primary");
        el.textContent = el.textContent.replace("검색식 복사", "복사함");
      } : () => flash(el));
    } else if (el.id === "end-demo") {
      reset();
      // 사람이 누른 때만 파일 창을 연다. 스크립트가 누르면 브라우저가 막고 경고를 남긴다.
      if (e.isTrusted) $("file").click();
    } else if (el.id === "to-list") $("list").querySelector("[aria-current]")?.focus();
  });
  $("detail").onchange = e => {
    const el = e.target, g = current();
    // 방향키로 선택지를 훑을 수 있게 고르는 것과 이동을 나눈다.
    if (el.id === "compare-owned") {
      const [l, r] = g.pair;
      $("compare-go").hidden = !el.value;
      if (el.value) $("compare-go").href = `../#a=${g.a.h}&l=${l}&r=${r}&s=4&vs=${el.value}`;
      else $("compare-go").removeAttribute("href");
      return;
    }
    if (!("decision" in el.dataset)) return;
    const id = g.members[el.dataset.decision].row.id;
    if (el.value) data.manual[id] = el.value;
    else delete data.manual[id];
    const notice = persisted ? save() : "";
    sync();
    draw({ reset: false, notice });
    const index = current()?.members.findIndex(x => x.row.id === id);
    const next = $("detail").querySelector(`[data-decision="${index}"]`);
    (next || $("summary")).focus();
    site.announce(notice || (next ? "이 조합의 판정을 갱신했습니다." :
      visible.length ? "판정이 바뀌어 지금 거르기에서 빠졌습니다. 다른 조합을 표시합니다." : "판정이 바뀌어 지금 거르기에서 빠졌습니다."));
  };
  document.addEventListener("keydown", e => {
    if (!data || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    const row = e.target.closest("[data-index]");
    if (e.key === "/" && !e.target.matches("input,select,textarea")) {
      e.preventDefault();
      $("q").focus();
      $("q").select();
    } else if (visible.length && e.target === $("q") && e.key === "Enter") {
      e.preventDefault();
      choose(0);
    } else if (visible.length && (row || e.target === $("q")) && ["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const index = row ? Number(row.dataset.index) + (e.key === "ArrowUp" ? -1 : 1) : 0;
      if (index < 0) $("q").focus();
      else if (matchMedia("(max-width: 774px)").matches) $("list").children[index]?.firstElementChild.focus();
      else if (row) choose(index, false);
      else $("list").querySelector("[aria-current]").focus(); // 검색창에서 내려오면 보던 조합부터 이어서 훑는다
    } else if (e.key === "Escape" && !e.defaultPrevented && $("detail").contains(e.target) && !e.target.matches("select")) {
      $("list").querySelector("[aria-current]")?.focus();
    }
  });
  $("main").addEventListener("error", e => {
    if (e.target instanceof HTMLImageElement) e.target.style.visibility = "hidden";
  }, true);
  showResults(restore());
})();
