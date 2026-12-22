/* 방어구 세트 추천: armor/data.js(window.D2_ARMOR)로 추천 조합과 세트 표를 그린다.
   표의 줄은 한 번만 만들고, 거르기·정렬은 그 줄을 숨기거나 옮기기만 한다. */
(() => {
  "use strict";
  const D = window.D2_ARMOR;
  const $ = (id) => document.getElementById(id);
  if (!D) {
    $("status").textContent = "방어구 자료(data.js)를 불러오지 못했습니다. 새로 고침해 보세요.";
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
  const piece = (s, slot, size) =>
    `<img src="${ICON}${s.i[cls][slot][1]}" title="${esc(s.i[cls][slot][0])}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" data-piece="${s.h}.${slot}" />`;
  const drawClass = () => {
    $("classes").innerHTML = CLASSES.map((n, i) => `<button type="button" class="fchip" data-class="${i}" aria-pressed="${i === cls}">${n}</button>`).join("");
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
    return `<article class="rec"><h4>${esc(r.t)}</h4>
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
  $("sets").innerHTML = D.sets
    .map((s) => `<tr id="s${s.h}"><th scope="row"><span class="set-name">${esc(s.n)}</span><span class="set-src"><span class="set-kind">${esc(s.c)}</span>${esc(s.src)}</span><span class="set-look">${[0, 1, 2, 3, 4]
      .map((i) => piece(s, i, 44)).join("")}</span>${related(s)}</th>${s.b.map(cell).join("")}</tr>`)
    .join("");

  /* ── 거르기·정렬 ─────────────────────────────────────────── */
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const norm = (s) => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/]/g, "");
  const chosung = (s) =>
    Array.from(norm(s), (c) => {
      const n = c.charCodeAt(0) - 0xac00;
      return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c;
    }).join("");
  const ko = new Intl.Collator("ko");
  const rows = D.sets.map((s) => ({
    s,
    el: $(`s${s.h}`),
    cells: [...$(`s${s.h}`).querySelectorAll("td")],
    cho: chosung(s.n),
    key: norm([s.n, s.en, s.c, s.src, ...s.b.flatMap((b) => [b.p, b.d, ...b.x])].join(" ")),
  }));
  const DEFAULTS = { n: "", tag: "", c: "", o: "g", q: "" };
  const FILTERS = [
    ["n", "보기", [["", "전부"], ["2", "2세트 효과만"], ["4", "4세트 효과만"]]],
    ["tag", "용도", [["", "전체"], ...TAGS.map((t) => [t, t])]],
    ["c", "구할 곳", [["", "전체"], ...D.kinds.map((k) => [k, k])]],
    ["o", "정렬", [["g", "등급순"], ["k", "이름순"]]],
  ];
  const S = { ...DEFAULTS };
  for (const [k, v] of new URLSearchParams(location.search)) {
    if (k === "q" || FILTERS.some(([f, , list]) => f === k && list.some(([x]) => x === v))) S[k] = v;
  }

  const tbody = $("sets");
  // 줄을 새로 만들지 않고 옮긴다. 펼쳐 둔 설명과 초점이 그대로 남는다.
  const move = "moveBefore" in Element.prototype ? (el) => tbody.moveBefore(el, null) : (el) => tbody.append(el);
  let order = "";
  const apply = () => {
    const key = norm(S.q);
    const cho = /^[ㄱ-ㅎ]+$/.test(key);
    let shown = 0;
    for (const r of rows) {
      const hit = r.s.b.map((b) => (!S.n || String(b.n) === S.n) && (!S.tag || b.t.includes(S.tag)));
      r.cells.forEach((td, i) => td.classList.toggle("is-off", !hit[i]));
      const ranks = r.s.b.filter((_, i) => hit[i]).map((b) => b.r);
      r.rank = Math.min(...ranks, 999);
      r.el.hidden = !(ranks.length && (!S.c || r.s.c === S.c) && (!key || (cho ? r.cho : r.key).includes(key)));
      shown += r.el.hidden ? 0 : 1;
    }
    const next = [...rows].sort((a, b) => (S.o === "g" ? a.rank - b.rank : 0) || ko.compare(a.s.n, b.s.n));
    const sig = next.map((r) => r.s.h).join();
    if (sig !== order) next.forEach((r) => move(r.el));
    order = sig;
    $("empty").hidden = shown > 0;
    $("status").textContent = `${shown}종, ${S.o === "g" ? `${S.n ? `${S.n}세트 ` : ""}등급순` : "이름순"}`;
    $("chips").innerHTML = FILTERS.map(
      ([k, label, list]) => `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span><div class="fgroup-items">${list
        .map(([v, t]) => `<button type="button" class="fchip" data-f="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join("")}</div></div>`).join("");
    if ($("q").value !== S.q) $("q").value = S.q;
    const u = new URLSearchParams(Object.entries(S).filter(([k, v]) => v !== DEFAULTS[k]));
    history.replaceState(null, "", `${location.pathname}${u.size ? `?${u}` : ""}${location.hash}`);
  };
  // 추천에서 세트 이름을 눌렀는데 거르기에 가려져 있으면 거르기를 푼다
  const reveal = () => {
    const el = /^#s\d+$/.test(location.hash) && $(location.hash.slice(1));
    if (!el) return;
    if (el.hidden) {
      Object.assign(S, DEFAULTS);
      apply();
    }
    el.scrollIntoView();
  };

  document.addEventListener("click", (ev) => {
    // 같은 세트를 다시 눌러도(주소가 그대로여도) 찾아가게
    if (ev.target.closest('a[href^="#s"]')) return void setTimeout(reveal);
    const t = ev.target.closest("[data-class],[data-f],[data-reset]");
    if (!t) return;
    const d = t.dataset;
    if (d.class) {
      cls = Number(d.class);
      try {
        localStorage.setItem("d2_armor_class", CLASSES[cls]);
      } catch { /* 저장하지 못해도 지금 화면은 바뀐다 */ }
      drawClass();
      document.querySelector(`[data-class="${cls}"]`).focus();
    } else if (d.f) {
      S[d.f] = S[d.f] === d.v ? DEFAULTS[d.f] : d.v;
      apply();
      document.querySelector(`[data-f="${d.f}"][data-v="${d.v}"]`).focus({ preventScroll: true });
    } else {
      Object.assign(S, DEFAULTS);
      apply();
      $("q").focus();
    }
  });
  $("q").addEventListener("input", () => {
    S.q = $("q").value;
    apply();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey || document.activeElement.matches("input")) return;
    ev.preventDefault();
    $("q").focus();
  });
  addEventListener("hashchange", reveal);

  // 붙어 있는 거르기 줄 높이만큼 이동 위치를 내린다
  new ResizeObserver(() => document.body.style.setProperty("--filters-h", `${$("filters").offsetHeight}px`)).observe($("filters"));
  // 상단 바는 좁은 창에서 두 줄이 된다. 거르기 줄이 그 바로 밑에 붙도록 실제 높이를 넣는다
  const bar = document.querySelector(".topbar-nav");
  let barH = 0;
  let aligned = false;
  // 주소에 이동할 곳(#all, #s번호)이 붙어 열리면 브라우저가 바 높이를 재기 전 값으로 먼저 이동한다.
  // 바가 두 줄이고 그 자리가 바·거르기 줄에 가려져 있을 때만 한 번 다시 맞춘다.
  // 처음 이동이 부드럽게 굴러가는 중일 수 있어, 불러온 직후와 첫 스크롤이 멈춘 때 두 번 본다
  const align = () => {
    if (aligned || !barH || document.readyState !== "complete") return;
    const el = barH > 60 && location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return void (aligned = true);
    const top = el.getBoundingClientRect().top / (el.currentCSSZoom || 1);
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
  document.querySelector("[data-ver]").textContent = D.ver;
  document.querySelector("[data-sheet]").textContent = D.sheet;
  drawClass();
  apply();
  setTimeout(reveal);
})();
