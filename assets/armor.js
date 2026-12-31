/* 방어구 세트 추천: armor/data.js(window.D2_ARMOR)로 추천 조합과 세트 표를 그린다.
   표의 줄은 한 번만 만들고, 거르기·정렬은 그 줄을 숨기거나 옮기기만 한다. */
(() => {
  "use strict";
  const D = window.D2_ARMOR;
  const $ = (id) => document.getElementById(id);
  if (!D || !window.D2Site) {
    $("recs").textContent = "방어구 세트를 불러오지 못했습니다. 새로고침해 보세요.";
    $("plan").hidden = $("all").hidden = true;
    return;
  }
  const ICON = "https://www.bungie.net/common/destiny2_content/icons/";
  const CLASSES = ["타이탄", "헌터", "워록"];
  const TAGS = ["생존", "피해", "탄약", "능력", "광역", "능력치", "PvP"];
  const BY = { a: "이지스 시트", g: "GameRant", p: "GamingProMax" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const grade = (g) => (g ? `<span class="grade" data-g="${esc(g)}" title="PvE 등급">${esc(g)}</span>` : "");
  // 숫자 덩어리를 굵게 (weapons.js 와 같은 규칙)
  const NUM = /(?<![A-Za-z])([+\-×~≤≥]?\d[\d.,]*(?:\s?(?:\/|~|→)\s?[+\-×]?\d[\d.,]*)*(?:%|초|m|발|회|번|개|명|중첩|배)?)(?![A-Za-z\d])/g;
  const fx = (s) => String(s).split(NUM).map((t, i) => (i % 2 ? `<b>${esc(t)}</b>` : esc(t))).join("");

  /* ── 직업별 그림 ─────────────────────────────────────────── */
  let cls = 0;
  try {
    cls = Math.max(0, CLASSES.indexOf(localStorage.getItem("d2_armor_class")));
  } catch { /* 저장소를 못 쓰면 타이탄부터 */ }
  const bySet = new Map(D.sets.map((s) => [s.h, s]));
  const requested = new URLSearchParams(location.search);
  if (["0", "1", "2"].includes(requested.get("job"))) cls = Number(requested.get("job"));
  const piece = (s, slot, size) =>
    `<img src="${ICON}${s.i[cls][slot][1]}" title="${esc(s.i[cls][slot][0])}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" data-piece="${s.h}.${slot}" />`;
  const drawClassButtons = () => {
    $("classes").innerHTML = '<span class="fgroup-label" aria-hidden="true">직업</span>' +
      CLASSES.map((n, i) => `<button type="button" class="fchip" data-class="${i}" aria-pressed="${i === cls}">${n}</button>`).join("");
  };
  const drawClass = () => {
    drawClassButtons();
    for (const el of document.querySelectorAll("[data-piece]")) {
      const [h, slot] = el.dataset.piece.split(".");
      const [name, icon] = bySet.get(Number(h)).i[cls][slot];
      el.src = ICON + icon;
      el.title = name;
    }
  };

  /* ── 추천 조합 ───────────────────────────────────────────── */
  const gradeOf = (h, n) => grade(bySet.get(h).b.find((b) => b.n === n).g);
  const setName = (h, more = "") => `<a href="#s${h}">${esc(bySet.get(h).n)}${more}</a>`;
  const recCard = (r) => {
    let slots = [0, 1, 2, 4];
    const wear = r.wear
      .map(([h, n]) => {
        const mine = slots.slice(0, n);
        slots = slots.slice(n);
        return `<div class="wear" style="--n:${n}"><div class="wear-row">${mine.map((i) => piece(bySet.get(h), i, 66)).join("")}</div><p>${setName(h)}<span class="wear-n">${n}세트 ${gradeOf(h, n)}</span></p></div>`;
      })
      .join("");
    return `<article class="rec"><div class="rec-head"><h4>${esc(r.t)}</h4><button type="button" class="link-btn" data-fit="${r.wear.map(x => x[0]).join(",")}" aria-label="${esc(r.t)} 세트 맞추기">세트 맞추기</button></div>
      <div class="loadout">${wear}<div class="wear wear-exo" style="--n:1"><div class="wear-row"><span></span></div><p>경이</p></div></div>
      <p class="rec-why">${esc(r.why)}</p><p class="rec-tip">${esc(r.tip)}</p>
      <div class="rec-alt"><h5>다른 선택</h5><ul>${r.alt.map(([h, n, why]) => `<li>${setName(h, ` ${n}세트`)}${gradeOf(h, n)}<span>${esc(why)}</span></li>`).join("")}</ul></div>
      <p class="rec-by">근거: ${r.by.map((k) => BY[k]).join(", ")}${r.mix ? " 등급으로 짠 조합" : ""}</p></article>`;
  };
  $("recs").innerHTML = D.rec
    .map((g) => `<section class="rec-group"><h3>${esc(g.group)}</h3><div class="rec-grid">${g.items.map(recCard).join("")}</div></section>`)
    .join("");

  /* ── 세트 표 ─────────────────────────────────────────────── */
  const related = s => {
    const links = window.D2_LINKS;
    if (!links) return "";
    const drop = links.sets[s.h];
    const items = [];
    if (drop) items.push(`<a href="../${esc(drop[0])}/#sec-loot">보상표</a>`);
    if (links.buildSets[s.n]) items.push(`<a href="../builds/#q=${encodeURIComponent(s.n)}">관련 빌드</a>`);
    return items.length ? `<span class="gear-links">${items.join(" · ")}</span>` : "";
  };
  const cell = (b) =>
    `<td data-n="${b.n}"><div class="bonus-head"><span class="bonus-n">${b.n}세트</span><strong>${esc(b.p)}</strong>${grade(b.g)}<span class="bonus-tags">${b.t.map(esc).join(", ")}</span></div>
      <ul class="fx">${b.x.map((l) => `<li>${fx(l)}</li>`).join("")}</ul><p class="bonus-say">${esc(b.w)}</p>
      <details class="official"><summary>게임 내 설명</summary><p>${esc(b.d)}</p></details></td>`;
  /* ── 거르기·정렬 ─────────────────────────────────────────── */

  const ko = new Intl.Collator("ko");
  // 처음부터 등급순으로 넣어 완성된 표의 모든 행을 다시 옮기지 않는다.
  const rank = s => Math.min(...s.b.map(b => b.r));
  const initial = [...D.sets].sort((a, b) => rank(a) - rank(b) || ko.compare(a.n, b.n));
  let rows, rendered = 0;
  function appendRows(all) {
    const end = all ? initial.length : Math.min(rendered + 8, initial.length);
    if (end === rendered) return false;
    tbody.insertAdjacentHTML("beforeend", initial.slice(rendered, end)
      .map((s) => `<tr id="s${s.h}"><th scope="row"><span class="set-name">${esc(s.n)}</span><span class="set-src"><span class="set-kind">${esc(s.c)}</span>${esc(s.src)}</span><span class="set-look">${[0, 1, 2, 3, 4]
        .map((i) => piece(s, i, 44)).join("")}</span>${related(s)}
        <div class="set-actions">${D2Site.pin("s/" + s.h, s.n)}${D2Site.share("#s" + s.h, s.n)}
        <button type="button" class="link-btn" data-fit="${s.h}" aria-label="${esc(s.n)} 세트 맞추기">세트 맞추기</button></div></th>${s.b.map(cell).join("")}</tr>`)
      .join(""));
    rendered = end;
    if (!plan) for (const button of tbody.querySelectorAll("[data-fit]")) button.hidden = true;
    return rendered < initial.length;
  }
  function createRows() {
    appendRows(true);
    return initial.map(s => {
      const el = $(`s${s.h}`);
      return { s, el, cells: [...el.querySelectorAll("td")] };
    });
  }
  function searchTerms(s) {
    return {
      ...D2Site.searchable([s.n, s.en, s.c, s.src, ...s.i.flat().map(i => i[0]),
        ...s.b.flatMap((b) => [b.p, b.d, ...b.x, ...b.t])].join("|")),
      // 초성은 짧아서 설명문 아무 데나 걸린다. 이름·분류·획득처·효과 이름에서만 찾는다.
      cho: D2Site.searchable([s.n, s.c, s.src, ...s.b.map((b) => b.p)].join("|")).cho,
    };
  }
  const DEFAULTS = { n: "", tag: "", c: "", o: "g", q: "" };
  const FILTERS = [
    ["n", "보기", [["", "전부"], ["2", "2세트 효과만"], ["4", "4세트 효과만"]]],
    ["tag", "용도", [["", "전체"], ...TAGS.map((t) => [t, t])]],
    ["c", "구할 곳", [["", "전체"], ...D.kinds.map((k) => [k, k])]],
    ["o", "정렬", [["g", "등급순"], ["k", "이름순"]]],
  ];
  const S = {};
  function readFilters(query) {
    Object.assign(S, DEFAULTS);
    for (const [k, v] of query) {
      if (k === "q" || FILTERS.some(([f, , list]) => f === k && list.some(([x]) => x === v))) S[k] = v;
    }
  }
  readFilters(requested);

  // 지금 보고 있는 부분을 위쪽 탭에 표시한다.
  const tabs = document.querySelectorAll(".arm-nav a");
  new IntersectionObserver(([entry]) => {
    const below = !entry.isIntersecting && entry.boundingClientRect.top > 0;
    [below, !below].forEach((on, i) => on ? tabs[i].setAttribute("aria-current", "true") : tabs[i].removeAttribute("aria-current"));
  }, { rootMargin: "0px 0px -60% 0px" }).observe($("all"));

  const tbody = $("sets");
  function updateClass(next) {
    cls = next;
    try { localStorage.setItem("d2_armor_class", CLASSES[cls]); } catch { /* 현재 창에서만 */ }
    drawClass();
  }
  const plan = window.D2ArmorPlan?.({ bySet, classes: CLASSES, getClass: () => cls, updateClass, updateURL, grade, fx });
  if (!plan) {
    // 접기 상자째 두면 눌러도 빈 칸만 열린다. 안내 한 줄로 바꾼다.
    const note = document.createElement("p");
    note.id = "plan";
    note.className = "arm-fail";
    note.textContent = "세트 맞추기를 불러오지 못했습니다. 새로고침해 보세요.";
    $("plan").replaceWith(note);
    for (const button of document.querySelectorAll("[data-fit]")) button.hidden = true;
  }
  let search = location.search;
  function updateURL() {
    const u = new URLSearchParams(Object.entries(S).filter(([k, v]) => v !== DEFAULTS[k]));
    if (plan && $("plan").open) for (const [key, value] of plan.params()) u.set(key, value);
    const hash = !$("plan").open && location.hash === "#plan" ? "" : location.hash;
    history.replaceState(null, "", `${location.pathname}${u.size ? `?${u}` : ""}${hash}`);
    search = location.search;
  }
  // 줄을 새로 만들지 않고 옮긴다. 펼쳐 둔 설명과 초점이 그대로 남는다.
  const move = "moveBefore" in Element.prototype ? (el) => tbody.moveBefore(el, null) : (el) => tbody.append(el);
  // 거르기 줄 바로 아래로 옮긴다. 아래의 ResizeObserver는 이동보다 늦게 올 수 있어 직전에 높이를 다시 잰다.
  const show = (el) => {
    document.documentElement.style.setProperty("--bar-h", `${bar.offsetHeight}px`);
    document.body.style.setProperty("--filters-h", `${$("filters").offsetHeight}px`);
    el.scrollIntoView({ block: "start", behavior: "instant" });
  };
  // 표 중간을 보고 있으면 표 시작이 거르기 줄보다 위에 있다.
  const inside = () => tbody.getBoundingClientRect().top < $("filters").getBoundingClientRect().bottom - 1;
  let order = initial.map(s => s.h).join();
  let visible = "";
  const apply = (filterChanged = false) => {
    rows ??= createRows();
    const before = filterChanged && inside();
    let shown = 0;
    for (const r of rows) {
      const hit = r.s.b.map((b) => (!S.n || String(b.n) === S.n) && (!S.tag || b.t.includes(S.tag)));
      r.cells.forEach((td, i) => td.classList.toggle("is-off", !hit[i]));
      const ranks = r.s.b.filter((_, i) => hit[i]).map((b) => b.r);
      r.rank = Math.min(...ranks, 999);
      r.el.hidden = !(ranks.length && (!S.c || r.s.c === S.c) &&
        (!S.q || D2Site.matchesText(r.search ??= searchTerms(r.s), S.q)));
      shown += r.el.hidden ? 0 : 1;
    }
    const next = [...rows].sort((a, b) => (S.o === "g" ? a.rank - b.rank : 0) || ko.compare(a.s.n, b.s.n));
    const sig = next.map((r) => r.s.h).join();
    if (sig !== order) next.forEach((r) => move(r.el));
    order = sig;
    const list = next.filter((r) => !r.el.hidden).map((r) => r.s.h).join();
    const changed = list !== visible;
    visible = list;
    $("empty").hidden = shown > 0;
    $("status").textContent = `${shown}종, ${S.o === "g" ? `${S.n ? `${S.n}세트 ` : ""}등급순` : "이름순"}`;
    $("chips").innerHTML = FILTERS.map(
      ([k, label, list]) => `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span><div class="fgroup-items">${list
        .map(([v, t]) => `<button type="button" class="fchip" data-f="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join("")}</div></div>`).join("");
    if ($("q").value !== S.q) $("q").value = S.q;
    // 직접 고른 새 조건이 가린 행은 새로고침 때 거르기를 다시 풀지 않도록 한다.
    if (filterChanged && /^#s\d+$/.test(location.hash) && $(location.hash.slice(1))?.hidden)
      history.replaceState(null, "", "#all");
    updateURL();
    // 표 중간에서 보이는 줄이 바뀌면 첫 줄로 간다. 그대로 두면 결과가 거르기 줄 뒤에 가리거나 목록 끝부터 보인다.
    // 브라우저가 남은 줄을 붙잡으며 화면을 먼저 옮기기도 해서 바꾸기 전 위치도 본다.
    if (filterChanged && changed && (before || inside()))
      show(tbody.querySelector("tr:not([hidden])") || $("empty"));
  };
  // 추천에서 세트 이름을 눌렀는데 거르기에 가려져 있으면 거르기를 푼다
  const reveal = () => {
    const el = /^#s\d+$/.test(location.hash) && $(location.hash.slice(1));
    if (!el) return;
    if (el.hidden) {
      Object.assign(S, DEFAULTS);
      apply();
    }
    show(el);
  };

  document.addEventListener("click", (ev) => {
    // 같은 세트를 다시 눌러도(주소가 그대로여도) 찾아가게
    if (ev.target.closest('a[href^="#s"]')) return void setTimeout(reveal);
    const t = ev.target.closest("[data-class],[data-f],[data-reset]");
    if (!t) return;
    const d = t.dataset;
    if (d.class) {
      updateClass(Number(d.class));
      plan?.changeClass();
      document.querySelector(`[data-class="${cls}"]`).focus();
    } else if (d.f) {
      S[d.f] = S[d.f] === d.v ? DEFAULTS[d.f] : d.v;
      apply(true);
      document.querySelector(`[data-f="${d.f}"][data-v="${d.v}"]`).focus({ preventScroll: true });
    } else {
      Object.assign(S, DEFAULTS);
      apply();
      $("q").focus();
    }
  });
  $("q").addEventListener("input", () => {
    S.q = $("q").value;
    apply(true);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "/" || ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey ||
        document.querySelector("dialog[open]") || document.activeElement.matches("input,select")) return;
    ev.preventDefault();
    $("q").focus();
  });
  addEventListener("popstate", () => {
    // #plan 안에서도 추천을 다시 고르면 쿼리만 달라진다. 해시 이동과 구분한다.
    if (search === location.search) return;
    const params = new URLSearchParams(location.search);
    if (/^[0-2]$/.test(params.get("job")) && cls !== Number(params.get("job"))) {
      cls = Number(params.get("job"));
      drawClass();
    }
    readFilters(params);
    plan?.restore(params);
    apply();
  });
  addEventListener("hashchange", reveal);

  // 붙어 있는 거르기 줄 높이만큼 이동 위치를 내린다
  new ResizeObserver(() => document.body.style.setProperty("--filters-h", `${$("filters").offsetHeight}px`)).observe($("filters"));
  // 상단 바는 좁은 창에서 두 줄이 된다. 거르기 줄이 그 바로 밑에 붙도록 실제 높이를 넣는다
  const bar = document.querySelector(".topbar-inner"); // 맨 위 메뉴는 스크롤하면 밀려나고 이 줄만 붙는다
  let barH = 0;
  let aligned = false;
  // 주소에 이동할 곳(#all, #s번호)이 붙어 열리면 브라우저가 바 높이를 재기 전 값으로 먼저 이동한다.
  // 바가 두 줄이고 그 자리가 바·거르기 줄에 가려져 있을 때만 한 번 다시 맞춘다.
  // 처음 이동이 부드럽게 굴러가는 중일 수 있어, 불러온 직후와 첫 스크롤이 멈춘 때 두 번 본다
  const align = () => {
    if (aligned || !barH || document.readyState !== "complete") return;
    const el = barH > 60 && location.hash.length > 1 && $(location.hash.slice(1));
    if (!el) return void (aligned = true);
    const rect = el.getBoundingClientRect();
    const top = rect.top / (el.currentCSSZoom || rect.width / el.offsetWidth || 1);
    if (top < 0 || top > barH + 11 + parseFloat(getComputedStyle(el).scrollMarginTop)) return;
    aligned = true;
    el.scrollIntoView({ behavior: "instant" });
  };
  new ResizeObserver(() => {
    barH = bar.offsetHeight;
    document.documentElement.style.setProperty("--bar-h", `${barH}px`);
    align();
  }).observe(bar);
  addEventListener("load", () => setTimeout(align, 50));
  addEventListener("scrollend", () => (align(), (aligned = true)), { once: true });
  // 자료가 오지 않았을 때 빈 괄호가 남지 않도록 괄호까지 여기서 넣는다.
  document.querySelector("[data-ver]").textContent = ` (버전 ${D.ver})`;
  document.querySelector("[data-sheet]").textContent = ` (${D.sheet} 갱신분)`;
  drawClassButtons(); // 첫 화면의 이미지는 piece에서 이미 직업에 맞춰 넣었다.
  // 세트를 바로 열거나 읽던 위치로 돌아올 때는 처음부터 모든 행을 배치한다.
  if (!location.hash && !location.search && !document.hidden &&
      performance.getEntriesByType("navigation")[0]?.type === "navigate") {
    const pending = D2Site.afterFirstPaint($("all"), all => {
      if (rows) return;
      if (appendRows(all)) return true;
      apply();
    });
    // 전환 중에도 사용자가 먼저 표나 필터를 열면 바로 쓸 수 있어야 한다.
    const options = { capture: true, signal: pending.signal };
    addEventListener("click", e => {
      if (e.target.closest('#all, a[href^="#"], [data-class], [data-fit]')) pending.flush();
    }, options);
    addEventListener("keydown", e => {
      if (e.key === "Tab" || e.key === "/") pending.flush();
    }, options);
  } else apply();
  setTimeout(reveal);
})();
