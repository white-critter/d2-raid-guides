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
  const grade = (g, cls = "") => (g ? `<span class="grade ${cls}" data-g="${esc(g)}" title="엔드게임 PvE 등급">${esc(g)}</span>` : "");
  const gradeRank = (g) => (g ? GRADES.indexOf(g) : 9);

  /* ── 검색용 글자 ─────────────────────────────────────────── */
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const norm = (s) => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/]/g, "");
  const chosung = (s) =>
    Array.from(norm(s), (c) => {
      const n = c.charCodeAt(0) - 0xac00;
      return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c;
    }).join("");
  // 4: 이름 일치, 3: 이름이 검색어로 시작, 2: 이름에 들어 있음, 1: 영문 이름에 들어 있음
  const matcher = (q) => {
    const key = norm(q);
    if (!key) return () => 1;
    const onlyCho = /^[ㄱ-ㅎ]+$/.test(key);
    return (x) => {
      const name = onlyCho ? x.cho : x.key;
      if (name === key) return 4;
      const at = name.indexOf(key);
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

  const CALLS = { junk: "갈기", hold: "보류", keep: "남김" };

  /* ── 상태 ↔ 주소 ─────────────────────────────────────────── */
  const DEFAULTS = { t: "w", q: "", ty: "", el: "", am: "", g: "", k: "", s: "g", w: "", p: "", tag: "", pk: "", ps: "g", c: "junk", m: "" };
  let S = { ...DEFAULTS };
  const readHash = () => {
    const out = { ...DEFAULTS };
    for (const [k, v] of new URLSearchParams(location.hash.slice(1))) if (Object.hasOwn(out, k)) out[k] = v;
    if (!["w", "p", "m"].includes(out.t)) out.t = "w";
    if (!Object.hasOwn(CALLS, out.c)) out.c = DEFAULTS.c;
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
    render(Object.hasOwn(patch, "q") && !Object.hasOwn(patch, "w"));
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
    `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span><div class="fgroup-items">${list
      .map(([v, text, icon]) =>
        `<button type="button" class="fchip" data-f="${name}" data-v="${esc(v)}" aria-pressed="${S[name] === v}">${icon ? img(icon, 16, false) : ""}${esc(text)}</button>`)
      .join("")}</div></div>`;
  const drawFilters = () => {
    if (S.t === "m") return drawVaultBar();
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
  const matchesVersion = (v, s, perk) =>
    (!s.el || String(v.el) === s.el) &&
    (!perk || [v.a, v.b, v.o].some(col => col?.includes(perk.id)));
  const versionFor = (w, s) => w.v.find(v => matchesVersion(v, s, perkByEn.get(s.p)));
  const picks = (w, id) => !w.x && w.v.some((v) => v.rec && [...(v.rec.a || []), ...(v.rec.b || [])].includes(id));

  const findWeapons = (s, queryOnly) => {
    const score = matcher(s.q);
    const perk = queryOnly ? null : perkByEn.get(s.p);
    const keep = (w) =>
      queryOnly ||
      ((!s.ty || w.t === s.ty) &&
        (!perk || !w.x) &&
        w.v.some(v => matchesVersion(v, s, perk)) &&
        (!s.am || String(w.am) === s.am) &&
        (!s.g || w.best === s.g) &&
        (!s.k || (s.k === "x") === Boolean(w.x)));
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
    const sig = `${S.el}|${S.p}|${S.q && !list.length ? S.q : ""}|${list.map((w) => w.v[0].h).join()}`;
    if (sig !== listSig) {
      listSig = sig;
      $("list").innerHTML = list.length
        ? list
            .map((w) => {
              const v = versionFor(w, S);
              const els = [...new Set(w.v.filter(x => matchesVersion(x, S, perk)).map(x => x.el))]
                .map((e) => `<span class="el" data-el="${e}">${esc(D.el[e])}</span>`);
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
  const perkColumn = (v, side, title, own = []) => {
    const rec = (v.rec && v.rec[side]) || [];
    const votes = (m, id) => (v.dim && v.dim[m] && v.dim[m].p[id]) || 0;
    const rows = v[side].map((id) => ({
      p: D.perks[id],
      at: rec.includes(id) ? rec.indexOf(id) : 99,
      e: votes("e", id),
      v: votes("v", id),
      off: (v.x || []).includes(id) ? 1 : 0,
      own: own.includes(id) ? 1 : 0,
    }));
    rows.sort((a, b) => b.own - a.own || a.off - b.off || a.at - b.at || b.e - a.e || b.v - a.v || gradeRank(a.p.g) - gradeRank(b.p.g));
    const top = Math.max(...rows.map((r) => r.e));
    return `<section><h3>${title}<small>${rows.length}종</small></h3>${rows
      .map((r) => {
        const pick = r.at < 99;
        // 추천 퍽은 펼쳐 둔다. 시트에 없는 무기는 커뮤니티 추천이 가장 많은 퍽을 펼친다.
        const open = r.own || pick || (!rec.length && top > 0 && r.e === top);
        const marks =
          (r.own ? '<span class="mark mark-own">내 퍽</span>' : "") +
          (pick ? '<span class="mark mark-pick">추천</span>' : "") +
          (r.e ? `<span class="mark mark-pve">PvE ${r.e}</span>` : "") +
          (r.v ? `<span class="mark mark-pvp">PvP ${r.v}</span>` : "") +
          (r.off ? '<span class="mark mark-off">지금은 안 나옴</span>' : "");
        return `<details class="perk${r.own ? " is-own" : pick ? " is-pick" : ""}"${open ? " open" : ""}><summary>${img(r.p.ic, 34)}<span class="perk-name">${esc(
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
          .map(([k, a]) => `<div><dt>${k}</dt><dd>${a.map((n) => `<span>${esc(n)}${k !== "걸작" && D.parts[n] ? `<small>${esc(D.parts[n])}</small>` : ""}</span>`).join("")}</dd></div>`)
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
      g ? `<div class="wp-grade">${grade(g, "grade-lg")}<br />PvE 등급<small>${w.x ? "경이" : "같은 무기군"}끼리 비교</small></div>` : ""}</header>`;
  const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const related = (w, v) => {
    const links = window.D2_LINKS;
    if (!links) return "";
    const drop = links.drops[v.h];
    const guide = !w.x && drop ? fact("드랍", `<a href="../${esc(drop[0])}/#sec-loot">${esc(drop[1])} 보상표</a>`) : "";
    const builds = links.buildWeapons[w.n] ? fact("세팅", `<a href="../builds/#q=${encodeURIComponent(w.n)}">관련 빌드 보기</a>`) : "";
    return guide + builds;
  };
  const NO_SOURCE = "<em>공식 안내 없음</em>";

  const told = (d, lines) =>
    lines && lines.length ? `${effects({ x: lines })}<details class="official"><summary>게임 내 설명</summary><p>${esc(d)}</p></details>` : `<p>${esc(d)}</p>`;
  const exoticHtml = (w, v) => {
    const c = w.cx || { p: [], s: [] };
    const path = window.D2_LINKS?.quests?.[w.n] || (w.guide && w.guide + "/");
    return (
      head(w, v, w.g, "경이") +
      `<dl class="wp-src">${fact("획득처", w.src ? esc(w.src) : NO_SOURCE)}${
        path ? fact("공략", `<a href="../${esc(path)}">획득 방법 보기 →</a>`) : ""}${v.s ? fact("출시", esc(v.s)) : ""}${
        w.rnd ? fact("속성", "일부 칸은 여러 후보 중 하나") : ""}${related(w, v)}</dl>` +
      `<section><h3>속성</h3>${w.tr
        .map(([n, d, ic, pid, lines]) =>
          `<div class="exo-trait${ic ? "" : " no-icon"}">${img(ic, 44)}<strong>${esc(n)}</strong>${told(d, lines || (pid >= 0 && pid !== null ? [...D.perks[pid].x] : null))}</div>`)
        .join("")}</section>` +
      (w.cs || w.cx
        ? `<section><h3>촉매제</h3><dl class="wp-src">${fact("촉매제 획득처", w.cs ? esc(w.cs) : NO_SOURCE)}${
            c.s.length ? fact("능력치", c.s.map(esc).join(", ")) : ""}</dl>${
            c.x
              ? `<div class="exo-trait no-icon"><strong>${c.p.map(([n]) => esc(n)).filter(Boolean).join(", ") || "촉매제 효과"}</strong>${told(c.p.map(([n, d]) => (c.p.length > 1 ? `${n}: ${d}` : d)).join("\n") || "설명 없음", c.x)}</div>`
              : c.p.map(([n, d]) => `<div class="exo-trait no-icon"><strong>${esc(n || "촉매제 효과")}</strong><p>${esc(d)}</p></div>`).join("")
          }</section>`
        : "") +
      `<div class="wp-more">${statBox(v)}</div>`
    );
  };
  const legendaryHtml = (w, v, own) => {
    const label = (x) => {
      const same = w.v.filter((y) => y.s === x.s).length > 1;
      return [x.s || "시즌 미확인", same && D.el[x.el], x.ad, x.rec && x.rec.g].filter(Boolean).join(" ");
    };
    const visibleVersions = own ? [] : w.v.filter(x => matchesVersion(x, S, perkByEn.get(S.p)));
    const versions =
      visibleVersions.length > 1
        ? `<div class="wp-versions" role="group" aria-label="출시 버전"><span aria-hidden="true">버전</span>${visibleVersions
            .map(x => `<button type="button" class="fchip" data-ver="${x.h}" aria-pressed="${x === v}">${esc(label(x))}</button>`)
            .join("")}</div>`
        : "";
    return (
      head(w, v, v.rec && v.rec.g, esc(D.frames[v.f].n)) +
      (own ? own.box : "") +
      versions +
      `<dl class="wp-src">${fact("획득처", (v.src ? esc(v.src) : NO_SOURCE) + (v.old ? " <em>(출시 당시 안내)</em>" : ""))}${
        v.s ? fact("출시", esc(v.s)) : ""}${v.cr ? fact("제작", "가능") : ""}${(own ? own.up : v.ad) ? fact("상위 버전", esc(own ? own.up : v.ad)) : ""}${related(w, v)}</dl>` +
      (D.frames[v.f].d ? `<p class="wp-frame"><strong>${esc(D.frames[v.f].n)}</strong> ${esc(D.frames[v.f].d)}</p>` : "") +
      `<div class="wp-cols">${perkColumn(v, "a", "3번 퍽", own && own.a)}${perkColumn(v, "b", "4번 퍽", own && own.b)}</div>` +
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
  // weapons.css의 한 칸 배치와 맞춰 창 크기가 바뀌어도 왼쪽·오른쪽 순으로 읽게 한다.
  const singleColumn = matchMedia("(max-width: 774px)");
  const drawPerks = (list) => {
    const n = singleColumn.matches ? 1 : 2;
    $("perks").innerHTML = Array.from({ length: n }, (_, c) => `<div class="pcol">${list.filter((_, i) => i % n === c).map(pcard).join("")}</div>`).join("");
    $("perks").scrollTop = 0;
  };
  const empty = (what, other, n, view) =>
    `<div class="dex-empty">조건에 맞는 ${what} 없습니다.${
      n ? `<button type="button" class="link-btn" data-view-go="${view}">‘${esc(S.q)}’ ${other} ${n}개 보기</button>` : ""}<button type="button" class="link-btn" data-reset>거르기·검색 모두 지우기</button></div>`;

  /* ── 내 무기 판정 ─────────────────────────────────────────
     계산은 weapons-judge.js, 여기는 화면과 저장만 맡는다.
     파일은 이 브라우저 안에서만 읽는다. 어디로도 보내지 않는다. */
  const X = window.D2Judge;
  const SAVE = "d2_my_weapons_v1";
  const LEVELS = [["loose", "느슨하게"], ["normal", "보통"], ["strict", "빡빡하게"]];
  const JUNK_QUERY = "is:weapon tag:junk";
  const RULE_ROWS = [["top", "S·A등급 무기"], ["mid", "B·C등급 무기"], ["low", "D등급 이하"], ["none", "등급 자료가 없는 옛 무기"]];
  let V = null; // 넣은 파일: { rows, file, at, manual, level, pvp, keepToo, demo, sent(태그 파일로 내보낸 무기 → 태그) }
  let mine = null; // 판정 결과
  let shown = []; // 지금 목록에 보이는 무기 Id
  let lastAt = 0; // 목록에서 마지막으로 보던 자리 (판정을 바꿔 목록에서 빠져도 이어서 넘기려고)
  let notice = "";

  const dropSaved = () => {
    V = mine = null;
    notice = "저장해 둔 무기 목록을 읽지 못해 지웠습니다. DIM에서 파일을 다시 받아 넣어 주세요.";
    localStorage.removeItem(SAVE);
  };
  try {
    const text = localStorage.getItem(SAVE);
    if (text) {
      let saved = null;
      try {
        saved = JSON.parse(text);
      } catch { /* 아래에서 지운다 */ }
      if (saved && X.sound(saved.rows)) {
        V = { ...saved, manual: saved.manual || {}, sent: saved.sent || {}, level: Object.hasOwn(X.TABLE, saved.level) ? saved.level : "normal" };
      } else dropSaved();
    }
  } catch { /* 저장소를 못 쓰는 브라우저 */ }

  const saveVault = () => {
    if (!V || V.demo) return;
    try {
      localStorage.removeItem(SAVE); // 저장에 실패했을 때 예전 목록이 남아 있지 않게
      localStorage.setItem(SAVE, JSON.stringify(V));
    } catch {
      notice = "이 브라우저에 저장하지 못했습니다. 지금은 볼 수 있지만 새로 고치면 사라집니다.";
    }
  };
  // DIM 추천 조합 전체(170KB)는 판정할 때만 받는다
  let judgeData = null;
  const needJudgeData = () =>
    (judgeData ||= new Promise((done, fail) => {
      const el = document.createElement("script");
      el.src = document.querySelector('script[src*="data.js"]').src.replace("data.js", "judge-data.js");
      el.onload = done;
      el.onerror = () => {
        judgeData = null;
        el.remove();
        fail();
      };
      document.head.append(el);
    }));
  const rejudge = () => {
    mine = X.judge(V.rows, byHash, D, window.D2_JUDGE, V);
    detailSig = null;
  };
  const setVault = (patch) => {
    Object.assign(V, patch);
    rejudge();
    saveVault();
    render();
  };
  const callOf = (x) => V.manual[x.row.id] || x.call;
  const setCall = (id, call) => {
    const top = $("dex-detail").scrollTop;
    const byButton = $("dex-detail").contains(document.activeElement);
    if (V.manual[id] === call) delete V.manual[id];
    else V.manual[id] = call;
    setVault({});
    $("dex-detail").scrollTop = top;
    if (byButton) document.querySelector(`[data-call="${call}"]`)?.focus({ preventScroll: true });
  };

  const openVault = (rows, info) => {
    const old = V && !V.demo ? V : {};
    V = { level: "normal", pvp: false, keepToo: false, ...old, manual: old.rows && !info.demo ? X.carryOver(old, rows) : {}, sent: {}, demo: false, ...info, rows };
    mine = null;
    notice = "";
    saveVault();
    go({ ...DEFAULTS, t: "m" }, true);
  };
  const readFiles = async (files) => {
    const file = [...files].find((f) => /\.csv$/i.test(f.name)) || files[0];
    if (!file) return;
    try {
      if (file.size > 3e7) throw new X.FileError("파일이 너무 큽니다. DIM에서 받은 destiny-weapon.csv인지 확인해 주세요.");
      openVault(X.readDim(X.decode(await file.arrayBuffer())), { file: file.name, at: new Date().toISOString() });
    } catch (e) {
      notice = e instanceof X.FileError ? e.message : "파일을 읽지 못했습니다. DIM에서 무기 파일을 다시 받아 넣어 주세요.";
      if (!(e instanceof X.FileError)) console.error(e);
      detailSig = null;
      go({ ...DEFAULTS, t: "m" });
    }
    $("vault-file").value = "";
  };

  const changeList = () => X.changes(mine, V.manual, V.keepToo, V.sent);
  // DIM 에는 쓰레기로 돼 있는데 판정은 남김·보류이고, 아직 직접 정하지 않은 무기
  const strays = () => mine.filter((x) => x.call && x.call !== "junk" && x.row.tag === "junk" && !V.manual[x.row.id]);
  const download = () => {
    const list = changeList();
    const url = URL.createObjectURL(new Blob([X.toCsv(list)], { type: "text/csv" }));
    for (const { x, tag } of list) V.sent[x.row.id] = tag;
    saveVault();
    const a = Object.assign(document.createElement("a"), { href: url, download: "dim-판정-태그.csv" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const vaultAction = (what) => {
    if (what === "pick") $("vault-file").click();
    else if (what === "demo") openVault(X.readDim(X.demoCsv(D)), { demo: true, file: "예시" });
    else if (what === "home") go({ m: "" }, true);
    else if (what === "save") download();
    else if (what === "unjunk") {
      setVault({ manual: { ...V.manual, ...Object.fromEntries(strays().map((x) => [x.row.id, x.call])) } });
      document.querySelector('[data-vault="save"]')?.focus();
    } else if (what === "pvp") {
      setVault({ pvp: !V.pvp });
      document.querySelector('[data-vault="pvp"]')?.focus();
    } else if (what === "clear") {
      if (!V.demo && !confirm("넣은 무기 목록과 직접 바꾼 판정을 이 브라우저에서 지울까요? DIM과 게임에는 영향이 없습니다.")) return;
      if (!V.demo) localStorage.removeItem(SAVE);
      V = mine = null;
      notice = "";
      go({ ...DEFAULTS, t: "m" });
      $("vault-title").focus();
    }
  };
  const vaultKey = (ev, on) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    const call = { 1: "keep", 2: "hold", 3: "junk" }[ev.key];
    if (call && S.m) {
      if (!ev.repeat) setCall(S.m, call); // 길게 눌러도 켜졌다 꺼졌다 하지 않게
    } else if (step && (!$("dex-detail").contains(on) || on.matches("[data-call]")) && shown.length) {
      ev.preventDefault();
      const at = shown.indexOf(S.m);
      const next = at >= 0 ? at + step : !S.m ? 0 : step > 0 ? lastAt : lastAt - 1;
      go({ m: shown[Math.max(0, Math.min(shown.length - 1, next))] });
      const item = document.querySelector('.dex-item[aria-current="true"]');
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: "nearest" });
    }
  };

  const callTag = (call, text = CALLS[call]) => `<span class="call" data-verdict="${call}">${text}</span>`;
  const rolls = (x) => [x.a, x.b].map((l) => l.map((id) => esc(D.perks[id].n)).join("·") || "?").join(" + ");
  const ruleHtml = (level) =>
    `<table class="rule"><thead><tr><th scope="col">무기</th><th scope="col">추천 퍽 두 칸 다</th><th scope="col">한 칸만</th><th scope="col">없음</th></tr></thead><tbody>${RULE_ROWS.map(
      ([k, n]) => `<tr><th scope="row">${n}</th>${X.TABLE[level][k].map((c) => `<td>${callTag(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const ruleNotes = () =>
    `<ul class="vnotes"><li><strong>추천 퍽</strong>은 이지스 시트가 고른 PvE 퍽과, DIM 커뮤니티에서 PvE 추천 글이 둘 이상 있는 조합입니다. ‘PvP 조합도 챙기기’를 켜면 PvP 추천 조합인 무기를 갈기 대신 보류로 둡니다.</li>
      <li>같은 무기가 여러 개면 좋은 퍽이 겹치는 쪽은 <strong>갈기</strong>로 보냅니다. 서로 다른 좋은 조합이면 둘 다 남깁니다.</li>
      <li>DIM에서 즐겨찾기·유지 태그를 단 무기는 <strong>남김</strong>, 로드아웃에 있거나 장착 중이거나 제작·강화했거나 ${X.KILLS.toLocaleString("ko")}번 이상 처치했거나 보관·주입 태그를 단 무기는 갈기 대신 <strong>보류</strong>로 둡니다.</li>
      <li>추천 자료가 부족한 버전은 <strong>보류</strong>로 둡니다. 다만 위 표에서 세 칸이 모두 갈기인 무기는 그대로 갈기입니다. 총열·탄창과 경이 무기는 판정에 넣지 않습니다.</li></ul>`;

  const drawVaultBar = () => {
    if (!V || !mine) return void ($("filters").innerHTML = "");
    const n = (c) => mine.filter((x) => x.call && callOf(x) === c).length;
    $("filters").innerHTML =
      `<div class="fgroup calls" role="group" aria-label="판정">${Object.entries(CALLS)
        .map(([c, t]) => `<button type="button" class="fchip call-tab" data-c="${c}" data-verdict="${c}" aria-pressed="${S.c === c}">${t} <b>${n(c)}</b></button>`)
        .join("")}</div>` +
      `<div class="fgroup" role="group" aria-label="판정 기준"><span class="fgroup-label" aria-hidden="true">기준</span><div class="fgroup-items">${LEVELS.map(
        ([k, t]) => `<button type="button" class="fchip" data-level="${k}" aria-pressed="${V.level === k}">${t}</button>`).join("")}</div></div>` +
      `<button type="button" class="fchip" data-vault="pvp" aria-pressed="${Boolean(V.pvp)}">PvP 조합도 챙기기</button>` +
      `<button type="button" class="fchip fchip-go" data-vault="home" aria-pressed="${!S.m}">사용법·DIM에 옮기기</button>`;
  };

  const mineBox = (x) => {
    const { row } = x;
    const call = callOf(x);
    const hand = V.manual[row.id];
    const info = [row.tier && `장비 단계 ${row.tier}`, row.mw && `걸작 ${row.mw}`, row.kills && `${row.kills.toLocaleString("ko")}번 처치`, row.cr && "제작", `DIM 태그 ${X.TAG_KO[row.tag] || "없음"}`].filter(Boolean);
    const mates = (x.mates || []).slice().sort((p, q) => (q === x) - (p === x));
    return (
      `<section class="verdict" data-verdict="${call}"><p class="verdict-call">${CALLS[call]}</p><div class="verdict-why"><p>${esc(
        hand ? (hand === x.call ? "직접 확인함" : `직접 바꿈 (자동 판정은 ${CALLS[x.call]})`) : x.why)}</p>${hand ? `<p>${esc(x.why)}</p>` : ""}${
        row.tag === "junk" && x.call !== "junk" && !hand ? "<p>DIM에는 쓰레기로 표시돼 있습니다. 떼려면 남김이나 보류를 누르세요.</p>" : ""}</div>` +
      `<div class="verdict-set" role="group" aria-label="판정 바꾸기">${["keep", "hold", "junk"]
        .map((c, i) => `<button type="button" data-call="${c}" data-verdict="${c}" aria-pressed="${call === c}" aria-keyshortcuts="${i + 1}">${CALLS[c]}<kbd>${i + 1}</kbd></button>`)
        .join("")}</div></section>` +
      `<p class="mine-info"><span>${info.map(esc).join(", ")}</span>${row.note ? `<span>메모: ${esc(row.note.slice(0, 120))}</span>` : ""}${
        V.demo ? "" : `<span>DIM에서 찾기 ${copyBox("dim-id", `id:${row.id}`)}</span>`}${x.v ? `<a href="#w=${x.v.h}" data-w="${x.v.h}">도감에서 보기</a>` : ""}</p>` +
      (mates.length > 1
        ? `<section><h3>같은 무기 ${mates.length}개</h3><ul class="mates">${mates
            .map((y) => `<li><a href="#t=m&m=${y.row.id}" data-m="${y.row.id}"${y === x ? ' aria-current="true"' : ""}>${callTag(callOf(y))}<span>${rolls(y)}</span><small>${
              y === x ? "지금 보는 것" : esc([y.up, y.row.tier && `장비 단계 ${y.row.tier}`, y.mark].filter(Boolean).join(", "))}</small></a></li>`)
            .join("")}</ul></section>`
        : "")
    );
  };
  const copyBox = (id, text) =>
    `<code id="${id}">${esc(text)}</code><span class="copy"><button type="button" class="copy-btn" command="--copy" commandfor="${id}">복사</button><span class="copy-tip" role="status"></span></span>`;

  const summaryHtml = () => {
    const judged = mine.filter((x) => x.call);
    const junk = judged.filter((x) => callOf(x) === "junk").length;
    const exo = mine.filter((x) => x.kind === "exotic").length;
    const rest = mine.length - judged.length - exo;
    const list = changeList();
    const stray = strays().length;
    const pvpOnly = judged.filter((x) => x.pvpOnly && callOf(x) === "junk").length;
    const msg = notice;
    notice = "";
    const when = V.at ? new Date(V.at).toLocaleDateString("ko", { month: "long", day: "numeric" }) : "";
    const skip = [exo && `경이 무기 ${exo}개`, rest && `희귀 이하 ${rest}개`].filter(Boolean).join(", ");
    return `<div class="vsum">
      ${msg ? `<p class="vault-msg" role="alert">${esc(msg)}</p>` : ""}
      ${V.demo ? '<p class="vdemo"><span>예시 무기함입니다. 실제 내 무기가 아닙니다.</span><button type="button" class="vbtn" data-vault="pick">내 파일 넣기</button><button type="button" class="link-btn" data-vault="clear">파일 받는 법</button></p>' : ""}
      <h2>전설 무기 ${judged.length}개 가운데 ${junk}개는 갈아도 됩니다</h2>
      ${skip ? `<p class="vsub">${skip}는 판정하지 않았습니다.</p>` : ""}
      ${pvpOnly ? `<p class="vsub">갈기 가운데 ${pvpOnly}개는 PvP에서 추천받는 조합입니다. PvP를 한다면 위의 <strong>PvP 조합도 챙기기</strong>를 켜세요.</p>` : ""}
      <ol class="vsteps">
        <li><h3>갈기 목록을 훑어봅니다</h3>
          <p>왼쪽에서 무기를 누르면 이유와 추천 퍽이 나옵니다. 아까우면 <strong>남김</strong>이나 <strong>보류</strong>로 바꾸세요. 바꾼 판정은 저장됩니다.</p>
          <p class="vkeys"><span><kbd>↑</kbd> <kbd>↓</kbd> 다음 무기</span><span><kbd>1</kbd> 남김</span><span><kbd>2</kbd> 보류</span><span><kbd>3</kbd> 갈기</span></p></li>
        <li><h3>DIM에 태그로 옮깁니다</h3>
          ${V.demo
            ? "<p>내 파일을 넣으면 여기에서 DIM에 넣을 태그 파일을 받을 수 있습니다.</p>"
            : `<p class="vrow"><button type="button" class="vbtn" data-vault="save"${list.length ? "" : " disabled"}>태그 파일 받기 (${list.length}개)</button>
              <label><input type="checkbox" id="keep-too"${V.keepToo ? " checked" : ""} /> 남김도 ‘유지’ 태그로 옮기기</label></p>`}
          <p>DIM <strong>설정 → 스프레드시트 → CSV 가져오기</strong>에 이 파일을 넣고 확인을 누르면, 갈기 무기에 ‘쓰레기’ 태그가 붙습니다. 이미 태그가 있던 무기는 직접 바꾼 것만 고치고, 메모는 그대로 둡니다.</p>
          ${stray ? `<p class="vrow"><span>DIM에 이미 쓰레기로 돼 있는 무기 중 ${stray}개는 남기거나 보류할 만합니다. 그대로 두면 아래 검색에 함께 나옵니다.</span><button type="button" class="link-btn" data-vault="unjunk">${stray}개 쓰레기 태그 떼기</button></p>` : ""}</li>
        <li><h3>DIM에서 모아 게임에서 분해합니다</h3>
          <p>DIM 검색창에 ${copyBox("dim-junk", JUNK_QUERY)} 를 넣으면 갈 무기만 남습니다. 캐릭터로 옮긴 뒤 분해는 게임에서 직접 합니다.</p></li>
      </ol>
      <section><h3>판정 기준: ${LEVELS.find(([k]) => k === V.level)[1]}</h3>${ruleHtml(V.level)}${ruleNotes()}</section>
      ${V.demo ? "" : `<p class="vfile"><span>${esc(V.file || "")}${when ? `, ${when}에 넣음` : ""}</span><button type="button" class="link-btn" data-vault="pick">새 파일 넣기</button><button type="button" class="link-btn" data-vault="clear">목록 지우기</button></p>
      <p class="vsub">무기가 바뀌었거나 DIM에서 태그·메모를 고쳤으면 파일을 새로 받아 넣으세요. 예전 파일로 옮기면 그 무기들의 태그와 메모가 예전 것으로 돌아갑니다.</p>`}
    </div>`;
  };

  const typeAt = (x) => (x.w ? D.types.indexOf(x.w.t) : 99);
  const inQuery = (x, key, cho) =>
    !key || (cho ? Boolean(x.w) && x.w.cho.includes(key)
      : (x.w ? [x.w.key, x.w.enKey, norm(x.w.t)] : [norm(x.row.n)]).concat([...(x.a || []), ...(x.b || [])].map((id) => D.perks[id].key)).some((s) => s.includes(key)));
  const drawVaultList = () => {
    const key = norm(S.q);
    const cho = /^[ㄱ-ㅎ]+$/.test(key);
    const list = mine
      .filter((x) => x.call && callOf(x) === S.c && inQuery(x, key, cho))
      .sort((p, q) => typeAt(p) - typeAt(q) || ko.compare(p.w ? p.w.n : p.row.n, q.w ? q.w.n : q.row.n) || q.level - p.level);
    shown = list.map((x) => x.row.id);
    $("status").textContent = `${CALLS[S.c]} ${list.length}개${S.q ? ` (‘${S.q}’ 검색)` : ""}`;
    const sig = `m${S.c}|${list.map((x) => x.row.id + x.mark + (V.manual[x.row.id] ? "!" : "")).join()}|${list.length ? "" : S.q}`;
    if (sig !== listSig) {
      const same = listSig && listSig.startsWith(`m${S.c}|`);
      const top = $("list").scrollTop;
      listSig = sig;
      let group = null;
      $("list").innerHTML = list.length
        ? list
            .map((x) => {
              const type = x.w ? x.w.t : "도감에 없음";
              const title = type === group ? "" : `<li class="dex-group">${esc((group = type))}</li>`;
              return `${title}<li><a class="dex-item" href="#t=m&m=${x.row.id}" data-m="${x.row.id}">${img(x.v ? x.v.ic : "", 48) || '<span class="no-img"></span>'}<strong>${esc(
                x.w ? x.w.n + (x.up ? ` (${x.up})` : "") : x.row.n)}</strong><small>${x.a ? rolls(x) : "퍽 정보 없음"}</small><span class="item-why">${grade(x.grade)}<span>${V.manual[x.row.id] ? "직접 정함" : x.mark}</span></span></a></li>`;
            })
            .join("")
        : `<li><div class="dex-empty">${S.q ? `‘${esc(S.q)}’에 맞는 무기가 ${CALLS[S.c]} 목록에 없습니다.<button type="button" class="link-btn" data-clear-q>검색 지우기</button>` : `${CALLS[S.c]} 무기가 없습니다.`}</div></li>`;
      $("list").scrollTop = same ? top : 0;
    }
    const at = shown.indexOf(S.m);
    if (at >= 0) lastAt = at;
    for (const a of $("list").querySelectorAll(".dex-item")) {
      if (a.dataset.m === S.m) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
  };

  const renderVault = () => {
    document.title = "내 무기 판정 | 데스티니 가디언즈";
    body.dataset.vault = V ? "on" : "off";
    $("vault-msg").textContent = V ? "" : notice;
    $("vault-msg").hidden = Boolean(V) || !notice;
    if (!V) return;
    if (!mine) {
      $("status").textContent = "판정하는 중입니다.";
      $("list").innerHTML = "";
      $("dex-detail").innerHTML = "";
      listSig = detailSig = null;
      needJudgeData().then(
        () => {
          try {
            rejudge();
          } catch (e) {
            console.error(e);
            dropSaved();
          }
          render();
        },
        () => {
          $("status").textContent = "추천 조합 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.";
        });
      return;
    }
    drawVaultList();
    const x = S.m && mine.find((y) => y.row.id === S.m && y.call);
    const sig = `m${x ? S.m : ""}`;
    if (sig === detailSig) return;
    const fresh = detailSig !== null;
    detailSig = sig;
    $("dex-detail").innerHTML = !x
      ? summaryHtml()
      : x.v
        ? `<div class="wp" data-el="${x.v.el}">${legendaryHtml(x.w, x.v, { box: mineBox(x), a: x.a, b: x.b, up: x.up })}</div>`
        : `<div class="wp"><h2>${esc(x.row.n)}</h2>${mineBox(x)}<p>도감 자료에 없는 무기입니다. 너무 오래됐거나 이번 자료 이후에 나온 무기일 수 있습니다.</p></div>`;
    if (fresh) $("dex-detail").scrollTop = 0;
    if (x) document.title = `${x.w ? x.w.n : x.row.n} | 내 무기 판정 | 데스티니 가디언즈`;
  };

  /* ── 그리기 ──────────────────────────────────────────────── */
  let detailSig = null;
  let perksSig = null;
  singleColumn.addEventListener("change", () => {
    perksSig = null;
    if (S.t === "p") render();
  });
  function render(searchChanged = false) {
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
    $("vault").hidden = S.t !== "m" || Boolean(V);
    if (S.t === "m") renderVault();
    else if (S.t === "w") {
      // 검색 결과가 바뀌면 목록과 같은 무기·버전을 가리키는 주소와 상세만 남긴다.
      const selected = byHash.get(S.w);
      const weapon = selected?.[0];
      if ((S.q && (searchChanged || (!S.w && detailSig === "empty" && ws.length))) || (S.w && (!ws.includes(weapon) ||
        !matchesVersion(weapon.v[selected[1]], S, perkByEn.get(S.p))))) {
        const next = !searchChanged && ws.includes(weapon) ? weapon : ws[0];
        S.w = next ? String(versionFor(next, S).h) : "";
        history.replaceState(null, "", toUrl(S));
      }
      $("status").textContent = `무기 ${ws.length}종${S.s === "g" && !S.ty && !S.q && ws.length ? ". 등급은 같은 무기군끼리만 비교하세요" : ""}`;
      drawList(ws, empty("무기가", "퍽", S.q ? ps.length : 0, "p"));
      const hit = byHash.get(S.w);
      const sig = hit ? S.w : ws.length ? "help" : "empty";
      if (sig !== detailSig) {
        detailSig = sig;
        if (hit) {
          const [w, vi] = hit;
          const v = w.v[vi];
          $("dex-detail").innerHTML = `<div class="wp" data-el="${v.el}">${w.x ? exoticHtml(w, v) : legendaryHtml(w, v)}</div>`;
        } else if (ws.length) drawHelp();
        else $("dex-detail").innerHTML = '<p class="dex-empty">검색어나 무기 조건을 바꿔 보세요.</p>';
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
    const t = ev.target.closest("a[data-w],a[data-m],[data-c],[data-call],[data-level],[data-vault],[data-f],[data-ver],[data-perk],a[data-view],[data-view-go],[data-help],[data-clear-perk],[data-clear-q],[data-reset]");
    if (!t) return;
    const d = t.dataset;
    if (t.tagName === "A") ev.preventDefault();
    if (d.w) go({ t: "w", w: d.w }, true);
    else if (d.m) go({ m: d.m }, true);
    else if (d.c) go({ c: d.c, m: "" }, true);
    else if (d.call) setCall(S.m, d.call);
    else if (d.level) {
      setVault({ level: d.level });
      document.querySelector(`[data-level="${d.level}"]`)?.focus();
    } else if (d.vault) vaultAction(d.vault);
    else if (d.f) {
      // 켜진 칸을 다시 누르면 꺼진다. 줄을 새로 그리므로 초점을 되돌려 준다.
      const key = `[data-f="${d.f}"][data-v="${CSS.escape(d.v)}"]`;
      go({ [d.f]: S[d.f] === d.v ? DEFAULTS[d.f] : d.v });
      document.querySelector(key)?.focus();
    } else if (d.ver) {
      go({ w: d.ver });
      document.querySelector(`[data-ver="${d.ver}"]`)?.focus();
    } else if (d.perk) go({ ...DEFAULTS, p: D.perks[d.perk].en, w: S.w }, true);
    else if ("help" in d) go(detailSig === "empty" ? { ...DEFAULTS } : { t: "w", w: "" }, true);
    else if ("clearPerk" in d) go({ p: "" }, true);
    else if ("clearQ" in d) go({ q: "" });
    else if ("reset" in d) go({ ...DEFAULTS, t: S.t, w: S.w }, true);
    else if (d.viewGo) go({ ...DEFAULTS, t: d.viewGo, q: S.q, w: S.w }, true);
    else if (d.view !== S.t) go({ t: d.view, g: "" }, true);
  });
  $("q").addEventListener("input", () => go({ q: $("q").value, ...(S.t === "m" ? { m: "" } : {}) }));
  $("q").addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.isComposing || S.t === "p") return;
    const first = document.querySelector(".dex-item");
    if (first && first.getAttribute("aria-current") !== "true") {
      go(S.t === "m" ? { m: first.dataset.m } : { w: first.dataset.w }, true);
    }
  });
  document.addEventListener("keydown", (ev) => {
    const on = document.activeElement;
    if (ev.ctrlKey || ev.metaKey || ev.altKey || (on.matches("input, textarea") && on.type !== "checkbox")) return;
    if (ev.key === "/") {
      ev.preventDefault();
      $("q").focus();
    } else if (S.t === "m" && mine) vaultKey(ev, on);
  });
  addEventListener("popstate", () => {
    S = readHash();
    render();
  });

  /* ── 내 무기: 파일 넣기 · 복사 ───────────────────────────── */
  $("vault-file").addEventListener("change", (ev) => readFiles(ev.target.files));
  document.addEventListener("change", (ev) => {
    if (ev.target.id !== "keep-too") return;
    setVault({ keepToo: ev.target.checked });
    $("keep-too")?.focus();
  });
  // 파일은 도감 어느 화면에 놓아도 받는다
  const hasFile = (ev) => ev.dataTransfer && [...ev.dataTransfer.types].includes("Files");
  let dragTimer = 0;
  document.addEventListener("dragover", (ev) => {
    if (!hasFile(ev)) return;
    ev.preventDefault();
    body.classList.add("is-drag");
    clearTimeout(dragTimer);
    dragTimer = setTimeout(() => body.classList.remove("is-drag"), 200);
  });
  document.addEventListener("drop", (ev) => {
    if (!hasFile(ev)) return;
    ev.preventDefault();
    body.classList.remove("is-drag");
    readFiles(ev.dataTransfer.files);
  });

  const tipTimers = new WeakMap();
  const copyText = async (button, target) => {
    const tip = button.nextElementSibling;
    let text = "복사했습니다";
    try {
      await navigator.clipboard.writeText(target.innerText.trim());
    } catch {
      text = "복사하지 못했습니다. 글자를 직접 선택해 주세요";
    }
    clearTimeout(tipTimers.get(button));
    tip.textContent = "";
    requestAnimationFrame(() => (tip.textContent = text));
    tipTimers.set(button, setTimeout(() => (tip.textContent = ""), 2500));
  };
  if ("CommandEvent" in window) {
    document.addEventListener("command", (ev) => ev.command === "--copy" && copyText(ev.source, ev.target), true);
  } else {
    document.addEventListener("click", (ev) => {
      const button = ev.target.closest('button[command="--copy"]');
      const target = button && $(button.getAttribute("commandfor"));
      if (target) copyText(button, target);
    });
  }
  $("vault-rule").innerHTML = ruleHtml("normal") + ruleNotes();

  // 첫 화면 검색창(?q=)에서 넘어오면 맨 앞 무기를 열고, 무기가 없으면 퍽 도감에서 찾는다
  const asked = new URLSearchParams(location.search).get("q");
  S = readHash();
  if (asked && !location.hash) {
    const s = { ...DEFAULTS, q: asked };
    const found = findWeapons(s);
    go(found.length ? { ...s, w: found[0].v[0].h } : findPerks(s).length ? { ...s, t: "p" } : s);
  } else render();
})();
