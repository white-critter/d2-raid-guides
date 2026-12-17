/* 무기·퍽 도감: weapons/data.js(window.D2_WEAPONS)를 검색·거르기·상세로 보여 준다.
   상태는 전부 주소의 # 뒤에 두어 뒤로 가기·즐겨찾기가 된다. */
(() => {
  "use strict";
  const D = window.D2_WEAPONS;
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  if (!D) {
    $("status").textContent = "무기 자료(data.js)를 불러오지 못했습니다. 새로 고침해 보세요.";
    return;
  }

  const ICON = "https://www.bungie.net/common/destiny2_content/icons/";
  const GRADES = ["S", "A", "B", "C", "D", "E", "F"];
  const TAGS = ["피해", "광역", "재장전", "탄약", "생존", "능력", "조작"];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const img = (path, size, lazy = true) =>
    path ? `<img src="${ICON}${esc(path)}" alt="" width="${size}" height="${size}"${lazy ? ' loading="lazy"' : ""} decoding="async" />` : "";
  const grade = (g, cls = "") => (g ? `<span class="grade ${cls}" data-g="${esc(g)}" title="PvE 등급">${esc(g)}</span>` : "");
  const gradeRank = (g) => (g ? GRADES.indexOf(g) : 9);

  /* ── 검색용 글자 ─────────────────────────────────────────── */
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const norm = (s) => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/]/g, "");
  const chosung = (s) =>
    Array.from(norm(s), (c) => {
      const n = c.charCodeAt(0) - 0xac00;
      return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c;
    }).join("");
  // 3: 이름이 검색어로 시작, 2: 이름에 들어 있음, 1: 영문 이름에 들어 있음
  const matcher = (q) => {
    const key = norm(q);
    if (!key) return () => 1;
    const onlyCho = /^[ㄱ-ㅎ]+$/.test(key);
    return (x) => {
      const at = (onlyCho ? x.cho : x.key).indexOf(key);
      if (at === 0) return 3;
      if (at > 0) return 2;
      return !onlyCho && key.length > 2 && x.enKey.includes(key) ? 1 : 0;
    };
  };
  const index = (x) => {
    x.key = norm(x.n);
    x.cho = chosung(x.n);
    x.enKey = norm(x.en);
  };

  D.perks.forEach((p, i) => {
    p.id = i;
    index(p);
  });
  const byHash = new Map(); // 아이템 해시 → [무기, 버전 번호]
  D.weapons.forEach((w) => {
    index(w);
    const best = w.x ? null : w.v.filter((v) => v.rec).sort((a, b) => gradeRank(a.rec.g) - gradeRank(b.rec.g))[0];
    w.best = w.x ? w.g || "" : best ? best.rec.g : "";
    w.rank = best ? best.rec.r || 999 : 999;
    w.newest = Math.max(...w.v.map((v) => v.i || 0));
    w.v.forEach((v, i) => byHash.set(String(v.h), [w, i]));
  });
  const perkByEn = new Map(D.perks.map((p) => [p.en, p]));

  /* ── 상태 ↔ 주소 ─────────────────────────────────────────── */
  const DEFAULTS = { t: "w", q: "", ty: "", el: "", am: "", g: "", k: "", s: "g", w: "", p: "", tag: "", pk: "", ps: "g" };
  let S = { ...DEFAULTS };
  const readHash = () => {
    const out = { ...DEFAULTS };
    for (const [k, v] of new URLSearchParams(location.hash.slice(1))) if (k in out) out[k] = v;
    if (out.t !== "p") out.t = "w";
    return out;
  };
  const toUrl = (s) => {
    const u = new URLSearchParams();
    for (const k in DEFAULTS) if (s[k] !== DEFAULTS[k]) u.set(k, s[k]);
    return `${location.pathname}${u.size ? `#${u}` : ""}`;
  };
  const go = (patch, push = false) => {
    S = { ...S, ...patch };
    history[push ? "pushState" : "replaceState"](null, "", toUrl(S));
    render();
  };

  /* ── 퍽 설명 조각 ────────────────────────────────────────── */
  // 숫자 덩어리를 굵게: +30%, ×0.95, 4.5초, 10 / 20 / 30%
  const NUM = /(?<![A-Za-z])([+\-×~≤≥]?\d[\d.,]*(?:\s?(?:\/|~|→)\s?[+\-×]?\d[\d.,]*)*(?:%|초|m|발|회|명|중첩|배)?)(?![A-Za-z\d])/g;
  const fx = (s) => String(s).split(NUM).map((t, i) => (i % 2 ? `<b>${esc(t)}</b>` : esc(t))).join("");
  const effects = (p) =>
    `<ul class="fx">${p.x.map((l) => `<li>${fx(l)}</li>`).join("")}${(p.e || [])
      .map((l) => `<li class="fx-plus"><span class="perk-plus">강화</span>${fx(l)}</li>`)
      .join("")}</ul>`;
  const perkUse = (p) =>
    p.w ? `<button type="button" class="link-btn" data-perk="${p.id}">붙는 무기 ${p.w}종 보기</button>` : "";

  /* ── 거르기 줄 ───────────────────────────────────────────── */
  const chips = (name, label, list) =>
    `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span>${list
      .map(([v, text, icon]) =>
        `<button type="button" class="fchip" data-f="${name}" data-v="${esc(v)}" aria-pressed="${S[name] === v}">${icon ? img(icon, 16, false) : ""}${esc(text)}</button>`)
      .join("")}</div>`;
  const drawFilters = () => {
    const all = ["", "전체"];
    const gr = [all, ...GRADES.map((g) => [g, g])];
    const p = perkByEn.get(S.p);
    $("filters").innerHTML =
      S.t === "w"
        ? (p ? `<button type="button" class="fchip fchip-perk" data-clear-perk>‘${esc(p.n)}’ 붙는 무기만 보는 중 ✕</button>` : "") +
          chips("ty", "무기군", [all, ...D.types.map((t) => [t, t])]) +
          chips("el", "원소", [all, ...Object.entries(D.el).map(([k, n]) => [k, n, D.eli[k]])]) +
          chips("am", "탄약", [all, ...Object.entries(D.am)]) +
          chips("g", "등급", gr) +
          chips("k", "종류", [all, ["l", "전설"], ["x", "경이"]]) +
          chips("s", "정렬", [["g", "등급순"], ["n", "이름순"], ["r", "최신순"]])
        : chips("tag", "용도", [all, ...TAGS.map((t) => [t, t])]) +
          chips("g", "등급", gr) +
          chips("pk", "종류", [all, ["p", "3·4번 퍽"], ["o", "기원 속성"]]) +
          chips("ps", "정렬", [["g", "등급순"], ["n", "이름순"], ["w", "많이 붙는 순"]]);
  };

  /* ── 찾기 ────────────────────────────────────────────────── */
  const ko = new Intl.Collator("ko");
  const byName = (a, b) => ko.compare(a.n, b.n);
  const hasPerk = (w, id) => !w.x && w.v.some((v) => v.a.includes(id) || v.b.includes(id) || (v.o || []).includes(id));
  const picks = (w, id) => !w.x && w.v.some((v) => v.rec && [...(v.rec.a || []), ...(v.rec.b || [])].includes(id));

  const findWeapons = (s, queryOnly) => {
    const score = matcher(s.q);
    const perk = queryOnly ? null : perkByEn.get(s.p);
    const keep = (w) =>
      queryOnly ||
      ((!s.ty || w.t === s.ty) &&
        (!s.el || w.v.some((v) => String(v.el) === s.el)) &&
        (!s.am || String(w.am) === s.am) &&
        (!s.g || w.best === s.g) &&
        (!s.k || (s.k === "x") === Boolean(w.x)) &&
        (!perk || hasPerk(w, perk.id)));
    const order =
      { n: byName, r: (a, b) => b.newest - a.newest || gradeRank(a.best) - gradeRank(b.best) || byName(a, b) }[s.s] ||
      ((a, b) => gradeRank(a.best) - gradeRank(b.best) || a.rank - b.rank || byName(a, b));
    return D.weapons
      .filter(keep)
      .map((w) => [w, score(w), perk && picks(w, perk.id) ? 1 : 0])
      .filter((r) => r[1])
      .sort((a, b) => (s.q ? b[1] - a[1] : 0) || b[2] - a[2] || order(a[0], b[0]))
      .map((r) => r[0]);
  };
  const findPerks = (s, queryOnly) => {
    const score = matcher(s.q);
    const keep = (p) =>
      queryOnly ||
      ((!s.tag || p.t.includes(s.tag)) && (!s.g || p.g === s.g) && (!s.pk || (s.pk === "o") === Boolean(p.o)));
    const order =
      { n: byName, w: (a, b) => b.w - a.w || byName(a, b) }[s.ps] ||
      ((a, b) => gradeRank(a.g) - gradeRank(b.g) || byName(a, b));
    return D.perks
      .filter(keep)
      .map((p) => [p, score(p)])
      .filter((r) => r[1])
      .sort((a, b) => (s.q ? b[1] - a[1] : 0) || order(a[0], b[0]))
      .map((r) => r[0]);
  };

  /* ── 무기 목록 ───────────────────────────────────────────── */
  let listSig = null;
  const drawList = (list, emptyHtml) => {
    const perk = perkByEn.get(S.p);
    const sig = `${S.p}|${S.q && !list.length ? S.q : ""}|${list.map((w) => w.v[0].h).join()}`;
    if (sig !== listSig) {
      listSig = sig;
      $("list").innerHTML = list.length
        ? list
            .map((w) => {
              const v = w.v[0];
              const els = [...new Set(w.v.map((x) => x.el))].map((e) => `<span class="el" data-el="${e}">${esc(D.el[e])}</span>`);
              return `<li><a class="dex-item" href="#w=${v.h}" data-w="${v.h}">${img(v.ic, 48)}<strong>${esc(w.n)}</strong><small>${els.join("/")} ${esc(
                w.t)}, ${w.x ? "경이" : esc(D.frames[v.f].n)}</small>${
                perk && picks(w, perk.id) ? '<span class="mark mark-pick">추천</span>' : grade(w.best)}</a></li>`;
            })
            .join("")
        : `<li>${emptyHtml}</li>`;
      $("list").scrollTop = 0;
    }
    const cur = byHash.get(S.w);
    for (const a of $("list").querySelectorAll(".dex-item")) {
      if (cur && byHash.get(a.dataset.w)[0] === cur[0]) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  };

  /* ── 무기 상세 ───────────────────────────────────────────── */
  const perkColumn = (v, side, title) => {
    const rec = (v.rec && v.rec[side]) || [];
    const votes = (m, id) => (v.dim && v.dim[m] && v.dim[m].p[id]) || 0;
    const rows = v[side].map((id) => ({
      p: D.perks[id],
      at: rec.includes(id) ? rec.indexOf(id) : 99,
      e: votes("e", id),
      v: votes("v", id),
      off: (v.x || []).includes(id) ? 1 : 0,
    }));
    rows.sort((a, b) => a.off - b.off || a.at - b.at || b.e - a.e || b.v - a.v || gradeRank(a.p.g) - gradeRank(b.p.g));
    const top = Math.max(...rows.map((r) => r.e));
    return `<section><h3>${title}<small>${rows.length}종</small></h3>${rows
      .map((r) => {
        const pick = r.at < 99;
        // 추천 퍽은 펼쳐 둔다. 시트에 없는 무기는 커뮤니티 추천이 가장 많은 퍽을 펼친다.
        const open = pick || (!rec.length && top > 0 && r.e === top);
        const marks =
          (pick ? '<span class="mark mark-pick">추천</span>' : "") +
          (r.e ? `<span class="mark mark-pve">PvE ${r.e}</span>` : "") +
          (r.v ? `<span class="mark mark-pvp">PvP ${r.v}</span>` : "") +
          (r.off ? '<span class="mark mark-off">지금은 안 나옴</span>' : "");
        return `<details class="perk${pick ? " is-pick" : ""}"${open ? " open" : ""}><summary>${img(r.p.ic, 34)}<span class="perk-name">${esc(
          r.p.n)}${grade(r.p.g)}</span><span class="perk-marks">${marks}</span><span class="perk-peek">${esc(
          r.p.x[0])}</span></summary><div class="perk-body">${effects(r.p)}<p class="perk-foot">${r.p.t.map(esc).join(", ")} ${perkUse(r.p)}</p></div></details>`;
      })
      .join("")}</section>`;
  };
  const combos = (v) => {
    const one = (m, label, cls) =>
      v.dim && v.dim[m]
        ? `<ul class="combo">${v.dim[m].c
            .slice(0, 5)
            .map(([a, b, n]) => `<li><span class="mark ${cls}">${label} ${n}</span><span>${esc(D.perks[a].n)} + ${esc(D.perks[b].n)}</span></li>`)
            .join("")}</ul>`
        : "";
    const html = one("e", "PvE", "mark-pve") + one("v", "PvP", "mark-pvp");
    return html ? `<section><h3>커뮤니티 추천 조합<small>숫자는 추천 글 수</small></h3>${html}</section>` : "";
  };
  const parts = (v) => {
    const r = v.rec || {};
    const rows = [["총열", r.br], ["탄창", r.mg], ["걸작", r.mw]].filter((x) => x[1] && x[1].length);
    return rows.length
      ? `<section><h3>추천 부품</h3><dl class="parts">${rows
          .map(([k, a]) => `<div><dt>${k}</dt><dd>${a.map(esc).join(", ")}</dd></div>`)
          .join("")}</dl></section>`
      : "";
  };
  const originBox = (v) =>
    (v.o || []).length
      ? `<section><h3>기원 속성</h3>${v.o
          .map((id) => {
            const p = D.perks[id];
            return `<details class="perk" open><summary>${img(p.ic, 34)}<span class="perk-name">${esc(p.n)}${grade(p.g)}</span><span></span><span class="perk-peek">${esc(
              p.x[0])}</span></summary><div class="perk-body">${effects(p)}</div></details>`;
          })
          .join("")}</section>`
      : "";
  const statBox = (v) => {
    const rows = v.st.map((n, i) => [D.st[i][0], n, D.st[i][1]]).filter((r) => r[1]);
    return rows.length
      ? `<section><h3>기본 능력치<small>부품 제외</small></h3><dl class="stats">${rows
          .map(([k, n, plain]) => `<div><dt>${esc(k)}</dt><dd>${n}</dd>${plain ? "" : `<i style="--v:${Math.min(100, n)}%"></i>`}</div>`)
          .join("")}</dl></section>`
      : "";
  };
  const head = (w, v, g, extra) =>
    `<header class="wp-head">${img(v.ic, 84, false)}<div><h2>${esc(w.n)}</h2><p class="wp-sub"><span class="el">${img(
      D.eli[v.el], 18, false)}${esc(D.el[v.el])}</span><span>${esc(w.t)}</span>${w.am ? `<span>${esc(D.am[w.am])} 탄약</span>` : ""}<span>${extra}</span></p></div>${
      g ? `<div class="wp-grade">${grade(g, "grade-lg")}<br />PvE 등급</div>` : ""}</header>`;
  const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const NO_SOURCE = "<em>공식 안내 없음</em>";

  const exoticHtml = (w, v) => {
    const c = w.cx || { p: [], s: [] };
    return (
      head(w, v, w.g, "경이") +
      `<dl class="wp-src">${fact("획득처", w.src ? esc(w.src) : NO_SOURCE)}${v.s ? fact("출시", esc(v.s)) : ""}${
        w.rnd ? fact("속성", "일부 칸은 여러 후보 중 하나") : ""}</dl>` +
      `<section><h3>속성</h3>${w.tr
        .map(([n, d, ic, pid]) =>
          `<div class="exo-trait${ic ? "" : " no-icon"}">${img(ic, 44)}<strong>${esc(n)}</strong><p>${esc(d)}</p>${pid === undefined || pid === null ? "" : effects(D.perks[pid])}</div>`)
        .join("")}</section>` +
      (w.cs || w.cx
        ? `<section><h3>촉매제</h3><dl class="wp-src">${fact("촉매제 획득처", w.cs ? esc(w.cs) : NO_SOURCE)}${
            c.s.length ? fact("능력치", c.s.map(esc).join(", ")) : ""}</dl>${c.p
            .map(([n, d]) => `<div class="exo-trait no-icon"><strong>${esc(n || "촉매제 효과")}</strong><p>${esc(d)}</p></div>`)
            .join("")}</section>`
        : "") +
      `<div class="wp-more">${statBox(v)}</div>`
    );
  };
  const legendaryHtml = (w, v, vi) => {
    const label = (x) => {
      const same = w.v.filter((y) => y.s === x.s).length > 1;
      return [x.s || "시즌 미확인", same && D.el[x.el], x.ad, x.rec && x.rec.g].filter(Boolean).join(" ");
    };
    const versions =
      w.v.length > 1
        ? `<div class="wp-versions" role="group" aria-label="출시 버전"><span aria-hidden="true">버전</span>${w.v
            .map((x, i) => `<button type="button" class="fchip" data-ver="${x.h}" aria-pressed="${i === vi}">${esc(label(x))}</button>`)
            .join("")}</div>`
        : "";
    return (
      head(w, v, v.rec && v.rec.g, esc(D.frames[v.f].n)) +
      versions +
      `<dl class="wp-src">${fact("획득처", (v.src ? esc(v.src) : NO_SOURCE) + (v.old ? " <em>(출시 당시 안내)</em>" : ""))}${
        v.s ? fact("출시", esc(v.s)) : ""}${v.cr ? fact("제작", "가능") : ""}${v.ad ? fact("상위 버전", esc(v.ad)) : ""}</dl>` +
      `<div class="wp-cols">${perkColumn(v, "a", "3번 퍽")}${perkColumn(v, "b", "4번 퍽")}</div>` +
      `<div class="wp-more">${combos(v)}<div class="wp-stack">${parts(v)}${originBox(v)}</div>${statBox(v)}</div>`
    );
  };
  const drawHelp = () => {
    const t = $("help-template").content.cloneNode(true);
    t.querySelector("[data-ver-text]").textContent = `버전 ${D.ver}`;
    t.querySelector("[data-sheet-text]").textContent = D.sheet;
    $("dex-detail").replaceChildren(t);
  };

  /* ── 퍽 도감 ─────────────────────────────────────────────── */
  const pcard = (p) =>
    `<section class="pcard">${img(p.ic, 42)}<header><h3>${esc(p.n)}</h3>${grade(p.g)}<span class="pkind">${p.o ? "기원 속성, " : ""}${p.t
      .map(esc)
      .join(", ")}</span>${perkUse(p)}</header>${effects(p)}<details><summary>게임 내 설명</summary><p>${esc(p.d)}</p></details></section>`;
  // 두 줄로 나눠 담아 카드 높이가 달라도 빈칸이 생기지 않게 한다 (읽는 순서는 왼쪽·오른쪽 번갈아)
  const drawPerks = (list) => {
    const n = matchMedia("(max-width: 860px)").matches ? 1 : 2;
    $("perks").innerHTML = Array.from({ length: n }, (_, c) => `<div class="pcol">${list.filter((_, i) => i % n === c).map(pcard).join("")}</div>`).join("");
    $("perks").scrollTop = 0;
  };
  const empty = (what, other, n, view) =>
    `<div class="dex-empty">조건에 맞는 ${what} 없습니다.${
      n ? `<button type="button" class="link-btn" data-view-go="${view}">‘${esc(S.q)}’ ${other} ${n}개 보기</button>` : ""}<button type="button" class="link-btn" data-reset>거르기·검색 모두 지우기</button></div>`;

  /* ── 그리기 ──────────────────────────────────────────────── */
  let detailSig = null;
  let perksSig = null;
  function render() {
    body.dataset.view = S.t;
    if ($("q").value !== S.q) $("q").value = S.q;
    for (const a of document.querySelectorAll(".dex-views a")) {
      if (a.dataset.view === S.t) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    const ws = findWeapons(S, S.t !== "w");
    const ps = findPerks(S, S.t !== "p");
    $("count-w").textContent = ws.length;
    $("count-p").textContent = ps.length;
    drawFilters();
    $("perks").hidden = S.t !== "p";
    if (S.t === "w") {
      $("status").textContent = `무기 ${ws.length}종`;
      drawList(ws, empty("무기가", "퍽", S.q ? ps.length : 0, "p"));
      const hit = byHash.get(S.w);
      const sig = hit ? S.w : "help";
      if (sig !== detailSig) {
        detailSig = sig;
        if (hit) {
          const [w, vi] = hit;
          const v = w.v[vi];
          $("dex-detail").innerHTML = `<div class="wp" data-el="${v.el}">${w.x ? exoticHtml(w, v) : legendaryHtml(w, v, vi)}</div>`;
        } else drawHelp();
        $("dex-detail").scrollTop = 0;
      }
      document.title = `${hit ? `${hit[0].n} | ` : ""}무기·퍽 도감 | 데스티니 가디언즈`;
    } else {
      $("status").textContent = `퍽 ${ps.length}종`;
      const sig = ps.length ? ps.map((p) => p.id).join() : `없음 ${S.q}`;
      if (sig !== perksSig) {
        perksSig = sig;
        if (ps.length) drawPerks(ps);
        else $("perks").innerHTML = empty("퍽이", "무기", S.q ? ws.length : 0, "w");
      }
      document.title = "퍽 도감 | 데스티니 가디언즈";
    }
  }

  /* ── 조작 ────────────────────────────────────────────────── */
  document.addEventListener("click", (ev) => {
    if (ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const t = ev.target.closest("a[data-w],[data-f],[data-ver],[data-perk],a[data-view],[data-view-go],[data-help],[data-clear-perk],[data-reset]");
    if (!t) return;
    const d = t.dataset;
    if (t.tagName === "A") ev.preventDefault();
    if (d.w) go({ w: d.w }, true);
    else if (d.f) {
      // 켜진 칸을 다시 누르면 꺼진다. 줄을 새로 그리므로 초점을 되돌려 준다.
      const key = `[data-f="${d.f}"][data-v="${CSS.escape(d.v)}"]`;
      go({ [d.f]: S[d.f] === d.v ? DEFAULTS[d.f] : d.v });
      document.querySelector(key)?.focus();
    } else if (d.ver) {
      go({ w: d.ver });
      document.querySelector(`[data-ver="${d.ver}"]`)?.focus();
    } else if (d.perk) go({ ...DEFAULTS, p: D.perks[d.perk].en, w: S.w }, true);
    else if ("help" in d) go({ t: "w", w: "" }, true);
    else if ("clearPerk" in d) go({ p: "" }, true);
    else if ("reset" in d) go({ ...DEFAULTS, t: S.t, w: S.w }, true);
    else if (d.viewGo) go({ ...DEFAULTS, t: d.viewGo, q: S.q, w: S.w }, true);
    else if (d.view !== S.t) go({ t: d.view, g: "" }, true);
  });
  $("q").addEventListener("input", () => go({ q: $("q").value }));
  $("q").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.isComposing || S.t !== "w") return;
    const first = document.querySelector(".dex-item");
    if (first) go({ w: first.dataset.w }, true);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "/" && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      ev.preventDefault();
      $("q").focus();
    }
  });
  addEventListener("popstate", () => {
    S = readHash();
    render();
  });

  // 첫 화면 검색창(?q=)에서 넘어오면 맨 앞 무기를 열고, 무기가 없으면 퍽 도감에서 찾는다
  const asked = new URLSearchParams(location.search).get("q");
  S = readHash();
  if (asked && !location.hash) {
    const s = { ...DEFAULTS, q: asked };
    const found = findWeapons(s);
    go(found.length ? { ...s, w: found[0].v[0].h } : findPerks(s).length ? { ...s, t: "p" } : s);
  } else render();
})();
