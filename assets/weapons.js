/* 무기·퍽 도감: weapons/data.js(window.D2_WEAPONS)를 검색·거르기·상세로 보여 준다.
   상태는 전부 주소의 # 뒤에 두어 뒤로 가기·즐겨찾기가 된다. */
(() => {
  "use strict";
  const D = window.D2_WEAPONS;
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  if (!D || !window.D2Site) {
    $("status").textContent = "무기 도감을 불러오지 못했습니다. 새로고침해 보세요.";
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
  const { norm, searchable, matchesText } = D2Site;
  const index = (x) => {
    Object.assign(x, searchable(x.n));
    x.enKey = norm(x.en);
  };
  // 이름 일치를 우선하고, 여러 단어는 무기 한 버전 안에서만 맞춘다.
  const matcher = (q) => {
    const key = norm(q);
    if (!key) return () => 1;
    const onlyCho = /^[ㄱ-ㅎ]+$/.test(key);
    return (x) => {
      const name = onlyCho ? x.cho : x.key;
      if (name === key) return 5;
      if (name.startsWith(key)) return 4;
      if (name.includes(key)) return 3;
      if (!onlyCho && key.length > 2 && x.enKey.includes(key)) return 2;
      if (x.v) return x.v.some(v => matchesText(v.search, q)) ? 1 : 0;
      return matchesText(x.search, q) ? 1 : 0;
    };
  };
  D.perks.forEach((p, i) => {
    p.id = i;
    index(p);
    p.search = searchable([p.n, p.en, ...p.t, p.o ? "기원 속성" : ""].join("|"));
  });
  const champions = (v) => [...v.ch].map((c) => D.ch[c]);
  const byHash = new Map(); // 아이템 해시 → [무기, 버전 번호]
  D.weapons.forEach((w) => {
    index(w);
    w.v.forEach((v, i) => {
      byHash.set(String(v.h), [w, i]);
      v.grade = (w.x ? w.g : v.rec?.g) || "";
      v.ch = w.x ? w.ch : D.frames[v.f].c; // 막을 수 있는 대용사. 경이 무기는 여러 글자일 수 있다
    });
  });
  // 이름순·등급순 목록에는 모든 출시판의 긴 설명과 초성 색인이 필요하지 않다.
  let versionsIndexed = false;
  function indexVersions() {
    if (versionsIndexed) return;
    for (const w of D.weapons) for (const v of w.v) {
      const parts = [w.n, w.en, w.t, D.el[v.el], D.am[w.am], w.x ? "경이" : "전설",
        D.frames[v.f]?.n, v.s, v.src || w.src, v.ad, v.h, v.fixed ? "고정 퍽" : "",
        ...champions(v).map(c => c + " 대용사"), v.xur ? "쥴 판매 후보 이상한 동전" : "", ...(v.o || []).map(p => D.perks[p].n)];
      // '가속 공격 없음'은 '가속 공격'을 검색할 때 포함하지 않는다.
      if (v.variant?.endsWith(" 없음")) v.absence = searchable([...parts, v.variant].join("|"));
      else parts.push(v.variant);
      v.search = searchable(parts.join("|"));
    }
    versionsIndexed = true;
  }
  const perkByEn = new Map(D.perks.map((p) => [p.en, p]));

  const CALLS = { junk: "갈기", hold: "보류", keep: "남김" };

  /* ── 상태 ↔ 주소 ─────────────────────────────────────────── */
  // 무기군을 고르면 그 무기군에 있는 프레임만, 무기가 많은 순으로 보여 준다
  const framesOf = (type) => {
    const count = new Map();
    for (const w of D.weapons) if (!w.x && (!type || w.t === type))
      for (const n of new Set(w.v.map((v) => D.frames[v.f].n))) count.set(n, (count.get(n) || 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  };
  const DEFAULTS = { t: "w", q: "", ty: "", el: "", am: "", ch: "", fr: "", g: "", k: "", s: "g", w: "", p: "", p3: "", p4: "", focus: "", tag: "", pk: "", ps: "g", c: "junk", m: "" };
  let S = { ...DEFAULTS };
  const readHash = () => {
    const out = { ...DEFAULTS };
    for (const [k, v] of new URLSearchParams(location.hash.slice(1))) if (Object.hasOwn(out, k)) out[k] = v;
    if (!["w", "p", "m"].includes(out.t)) out.t = "w";
    if (!["g", "n", "r"].includes(out.s)) out.s = DEFAULTS.s;
    if (!["g", "n", "w"].includes(out.ps)) out.ps = DEFAULTS.ps;
    if (!Object.hasOwn(CALLS, out.c)) out.c = DEFAULTS.c;
    if (!Object.hasOwn(D.ch, out.ch)) out.ch = "";
    if (!framesOf(out.ty).includes(out.fr)) out.fr = "";
    for (const prop of ["p", "p3", "p4", "focus"]) {
      if (perkByEn.has(out[prop])) continue;
      // 이 탭에서 쓰는 조건이 말없이 풀리지 않게 알린다. 무기 번호도 틀렸으면 아래 안내가 덮는다
      if (out[prop] && out.t === (prop === "focus" ? "p" : "w")) D2Site.announce("주소의 퍽을 찾지 못했습니다. 이름으로 검색해 보세요.");
      out[prop] = "";
    }
    // 자료에서 빠진 번호를 그대로 두면 엉뚱한 첫 무기가 열린다
    if (out.w && !byHash.has(out.w)) {
      out.w = "";
      if (out.t === "w") D2Site.announce("주소의 무기를 찾지 못했습니다. 이름으로 검색해 보세요.");
    }
    if (out.t === "w" && !out.w && out.p3 && out.p4) out.w = findWeapons(out)[0]?.first.h || "";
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
  const NUM = /(?<![A-Za-z])([+\-×~≤≥]?\d(?:[\d.,]*\d)?(?:\s?(?:\/|~|→)\s?[+\-×]?\d[\d.,]*)*(?:%|초|m|발|회|명|중첩|배)?)(?![A-Za-z\d])/g;
  const fx = (s) => String(s).split(NUM).map((t, i) => (i % 2 ? `<b>${esc(t)}</b>` : esc(t))).join("");
  const effects = (p) =>
    `<ul class="fx">${p.x.map((l) => `<li>${fx(l)}</li>`).join("")}${(p.e || [])
      .map((l) => `<li class="fx-plus"><span class="perk-plus">강화</span>${fx(l)}</li>`)
      .join("")}</ul>`;
  const perkUse = (p) =>
    p.w ? `<button type="button" class="link-btn" data-perk="${p.id}">붙는 무기 ${p.w}종 보기</button>` : "";
  const perkLink = (p) => "#t=p&q=" + encodeURIComponent(p.n) + "&focus=" + encodeURIComponent(p.en);
  const weaponLink = h => "#w=" + h + (S.p3 ? "&p3=" + encodeURIComponent(S.p3) : "") +
    (S.p4 ? "&p4=" + encodeURIComponent(S.p4) : "");
  const perkActions = (p) => `<span class="wp-actions">${D2Site.pin("p/" + p.en, p.n)}${D2Site.share(perkLink(p), p.n)}</span>`;

  /* ── 거르기 줄 ───────────────────────────────────────────── */
  const chips = (name, label, list) =>
    `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span><div class="fgroup-items">${list
      .map(([v, text, icon]) =>
        `<button type="button" class="fchip" data-f="${name}" data-v="${esc(v)}" aria-pressed="${S[name] === v}">${icon ? img(icon, 16, false) : ""}${esc(text)}</button>`)
      .join("")}</div></div>`;
  // 눌러서 펴는 조건 묶음. 줄을 새로 그려도 펴 둔 것은 그대로 둔다.
  let openMenu = "";
  const menu = (name, label, value, groups) =>
    `<details class="fmenu" data-menu="${name}"${openMenu === name ? " open" : ""}><summary class="fchip${value ? " is-set" : ""}">${label}${
      value || name === "ty" ? ` <b>${esc(value || "전체")}</b>` : ""}</summary><div class="fmenu-panel">${groups}</div></details>`;
  const drawFilters = () => {
    if (S.t === "m") return drawVaultBar();
    const all = ["", "전체"];
    const gr = [all, ...GRADES.map((g) => [g, g])];
    const p = perkByEn.get(S.p);
    const pair = [S.p3, S.p4].map((en, i) => en && (i + 3) + "번 " + perkByEn.get(en).n).filter(Boolean);
    const finder = `<div class="roll-filter">
      <button type="button" class="fchip" data-roll-open aria-haspopup="dialog" aria-pressed="${!!pair.length}">${pair.length ? esc(pair.join(" + ")) : "3·4번 퍽 조합 찾기"}</button>
      ${pair.length ? '<button type="button" class="fchip" data-clear-roll>조합 해제</button>' : ""}
      ${S.p3 && S.p3 === S.p4 ? '<span class="roll-warning">같은 퍽의 효과 중첩은 미확인</span>' : ""}
      </div>`;
    $("filters").innerHTML =
      S.t === "w"
        ? (p ? `<button type="button" class="fchip fchip-perk" data-clear-perk>‘${esc(p.n)}’ 붙는 무기만 보는 중 ✕</button>` : "") +
          menu("ty", "무기군", S.ty, chips("ty", "무기군", [all, ...D.types.map((t) => [t, t])])) +
          menu("more", "탄약·종류", [D.am[S.am], { l: "전설", x: "경이" }[S.k]].filter(Boolean).join(", "),
            chips("am", "탄약", [all, ...Object.entries(D.am)]) +
            chips("k", "종류", [all, ["l", "전설"], ["x", "경이"]])) +
          menu("fr", "프레임", S.fr, chips("fr", "프레임", [all, ...framesOf(S.ty).map((n) => [n, n])])) +
          chips("ch", "대용사", [all, ...Object.entries(D.ch)]) +
          chips("el", "원소", [all, ...Object.entries(D.el).map(([k, n]) => [k, n, D.eli[k]])]) +
          chips("g", "등급", gr) +
          chips("s", "정렬", [["g", "등급순"], ["n", "이름순"], ["r", "최신순"]]) + finder
        : (S.focus ? '<button type="button" class="fchip fchip-perk" data-clear-focus>선택한 퍽만 보는 중 ✕</button>' : "") +
          chips("tag", "용도", [all, ...TAGS.map((t) => [t, t])]) +
          chips("g", "등급", gr) +
          chips("pk", "종류", [all, ["p", "3·4번 퍽"], ["o", "기원 속성"]]) +
          chips("ps", "정렬", [["g", "등급순"], ["n", "이름순"], ["w", "많이 붙는 순"]]);
  };

  /* ── 찾기 ────────────────────────────────────────────────── */
  const ko = new Intl.Collator("ko");
  const byName = (a, b) => ko.compare(a.n, b.n);
  const matchesVersion = (v, s, perk) =>
    (!s.el || String(v.el) === s.el) &&
    (!s.ch || v.ch.includes(s.ch)) &&
    (!s.fr || D.frames[v.f]?.n === s.fr) &&
    (!s.g || v.grade === s.g) &&
    (!perk || [v.a, v.b, v.o].some(col => col?.includes(perk.id))) &&
    (!s.p3 || (v.a?.includes(perkByEn.get(s.p3).id) && !v.x?.includes(perkByEn.get(s.p3).id))) &&
    (!s.p4 || (v.b?.includes(perkByEn.get(s.p4).id) && !v.x?.includes(perkByEn.get(s.p4).id))) &&
    (!s.q || matchesText(v.absence && s.q.includes("없음") ? v.absence : v.search, s.q));
  const picks = (v, id) => v.rec?.a?.includes(id) || v.rec?.b?.includes(id);

  const findWeapons = (s, queryOnly) => {
    if (s.q) indexVersions();
    const score = matcher(s.q);
    if (queryOnly) return D.weapons.filter(score);
    const perk = perkByEn.get(s.p);
    const results = [];
    for (const w of D.weapons) {
      if ((s.ty && w.t !== s.ty) || (s.am && String(w.am) !== s.am) ||
          (s.k && (s.k === "x") !== !!w.x) || (perk && w.x)) continue;
      // 후보를 먼저 버전 단위로 좁힌다. 다른 시즌 등급·추천으로 순서나 첫 선택이 바뀌지 않게 한다.
      const versions = w.v.filter(v => matchesVersion(v, s, perk));
      if (!versions.length) continue;
      const pick = perk && versions.find(v => picks(v, perk.id));
      const best = versions.reduce((a, b) => gradeRank(b.grade) < gradeRank(a.grade) ? b : a);
      const first = pick || (s.s === "g" ? best : versions[0]);
      results.push({ w, versions, first, score: score(w), pick: !!pick,
        newest: Math.max(...versions.map(v => v.i)), grade: gradeRank(first.grade), rank: first.rec?.r || 999 });
    }
    return results.sort((a, b) => b.score - a.score || b.pick - a.pick ||
      (s.s === "n" ? 0 : s.s === "r" ? b.newest - a.newest || a.grade - b.grade :
        a.grade - b.grade || a.rank - b.rank) || byName(a.w, b.w));
  };
  const findPerks = (s, queryOnly) => {
    const score = matcher(s.q);
    const keep = (p) =>
      queryOnly ||
      ((!s.tag || p.t.includes(s.tag)) && (!s.g || p.g === s.g) && (!s.pk || (s.pk === "o") === Boolean(p.o)) &&
        (!s.focus || s.focus === p.en));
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

  // 입력 도중에는 검색어를 바꾸지 않는다. 칸이 반대인 두 조합이 모두 있으면 따로 보여 준다.
  const rollMatches = D2Site.rollLookup(D.perks.map(p => p.n), D.perks.map(p => p.en), (l, r) =>
    D.weapons.some(w => !w.x && w.v.some(v => v.a.includes(l) && v.b.includes(r) &&
      !v.x?.includes(l) && !v.x?.includes(r))));
  function rollSuggestions() {
    const links = [], groups = [];
    const perks = new Set(), weapons = new Set();
    for (const [l, r] of rollMatches(S.q)) {
      const left = D.perks[l], right = D.perks[r];
      const pair = { ...DEFAULTS, p3: left.en, p4: right.en };
      const local = S.t === "w" ? { ...pair, ty: S.ty, am: S.am, el: S.el, ch: S.ch, fr: S.fr, g: S.g, s: S.s } : pair;
      let matches = findWeapons(local);
      const relax = !matches.length;
      if (relax) matches = findWeapons(pair);
      const path = h => esc(toUrl({ ...(relax ? pair : local), w: h }));
      const label = p => esc(p.n + (D.perks.some(other => other !== p && other.n === p.n) ? " (" + p.t.join("·") + ")" : ""));
      perks.add(left);
      perks.add(right);
      const title = `3번 ${label(left)} + 4번 ${label(right)}`;
      links.push(`<a class="roll-query" data-roll-result href="${path(matches[0].first.h)}">
        <span>${img(left.ic, 30)}3번 ${label(left)}</span>
        <span>${img(right.ic, 30)}4번 ${label(right)}</span>
        <strong>${relax ? "조건 풀고 " : ""}무기 ${matches.length}종 보기 →</strong></a>`);
      const items = matches.map(({ w, first }) => {
        weapons.add(w);
        return `<a href="${path(first.h)}">${img(first.ic, 44)}<span>${esc(w.n)}<small>${esc(D.el[first.el])} · ${esc(w.t)}</small></span></a>`;
      });
      groups.push(`<section class="roll-matches"><h2>${title} · ${matches.length}종${relax ? " (조건 해제)" : ""}</h2><div>${items.join("")}</div></section>`);
    }
    if (!links.length) return;
    return {
      label: `퍽 조합 ${links.length}가지 · 무기 ${weapons.size}종`,
      weapons: weapons.size, perks: perks.size,
      list: `<div class="roll-results">${links.join("")}<button type="button" class="link-btn" data-clear-q>검색어 지우기</button></div>`,
      detail: `<div class="roll-preview">${[...perks].map(pcard).join("")}${groups.join("")}</div>`
    };
  }

  function openRollFinder() {
    if (!window.D2RollFinder) return D2Site.announce("조합 찾기를 불러오지 못했습니다. 새로고침해 보세요.");
    // 무기군 등은 선택적으로 유지한다. 한 칸 검색이나 경이 전용 조건은
    // 3·4번 퍽 조합 검색과 함께 걸지 않는다.
    const kept = { ...S, t: "w", k: "", p: "", p3: "", p4: "", focus: "", w: "" };
    const variants = s => findWeapons({ ...s, k: "l" })
      .flatMap(({ w, versions }) => versions.map(v => ({ w, v })));
    const limited = [S.ty, S.am, S.el, S.ch, S.fr, S.q, S.g].some(Boolean);
    D2RollFinder({
      all: variants(DEFAULTS), filtered: limited ? variants(kept) : null,
      initial: [perkByEn.get(S.p3), perkByEn.get(S.p4)],
      apply: (third, fourth, keep) => {
        const next = { ...(keep ? kept : DEFAULTS), p3: third, p4: fourth };
        const first = findWeapons(next)[0];
        next.w = first?.first.h || "";
        go(next, true);
        document.querySelector("[data-roll-open]")?.focus();
      },
    });
  }

  /* ── 무기 목록 ───────────────────────────────────────────── */
  // Tab은 고른 줄(없으면 첫 줄) 하나에만 선다. 나머지 줄은 ↑↓로 옮긴다
  const roveList = () => {
    $("list").querySelector('.dex-item[tabindex="0"]')?.setAttribute("tabindex", "-1");
    const stop = $("list").querySelector(".dex-item[aria-current]") || $("list").querySelector(".dex-item");
    if (stop) stop.tabIndex = 0;
  };
  let listSig = null;
  let pendingRows;
  let alternate = -1;
  const drawList = (list, emptyHtml, open = S.w) => {
    const perk = perkByEn.get(S.p);
    const sig = [S.p, S.p3, S.p4, S.s, list.length ? list.map(r => r.versions.map(v => v.h).join(".")).join() : emptyHtml].join("|");
    const rowLink = ({ w, versions, first }, v = first) => {
      const els = [...new Set(versions.map(x => x.el))]
        .map(e => `<span class="el" data-el="${e}">${esc(D.el[e])}</span>`);
      return `<a class="dex-item" tabindex="-1" href="${esc(weaponLink(v.h))}" data-w="${v.h}">${img(v.ic, 48)}<strong>${esc(w.n)}</strong><small>${els.join("/")} ${esc(
        w.t)}, ${w.x ? "경이" : esc(D.frames[v.f].n)} · <span class="nowrap">${champions(v).join("/")}</span></small>${
        perk && picks(v, perk.id) ? '<span class="mark mark-pick">추천</span>' : grade(v.grade)}</a>`;
    };
    const cur = byHash.get(open);
    const at = cur ? list.findIndex(r => r.w === cur[0]) : -1;
    const ul = $("list");
    if (sig !== listSig) {
      pendingRows?.stop();
      listSig = sig;
      alternate = -1;
      const rows = items => items.map(r => `<li>${rowLink(r)}</li>`).join("");
      const batch = 64;
      if (list.length > batch * 2 && at < batch && !document.hidden) {
        // 검색 결과도 첫 화면부터 그린다. 이미 보이는 행은 교체하지 않아 초점과 스크롤이 유지된다.
        let end = batch;
        ul.style.setProperty("--remaining", list.length - end);
        ul.innerHTML = rows(list.slice(0, end));
        const head = ul.firstElementChild;
        pendingRows = D2Site.afterFirstPaint(ul, all => {
          if (ul.firstElementChild !== head || listSig !== sig) return;
          const start = end;
          end = all ? list.length : Math.min(list.length, start + batch);
          ul.insertAdjacentHTML("beforeend", rows(list.slice(start, end)));
          if (end < list.length) {
            ul.style.setProperty("--remaining", list.length - end);
            return true;
          }
        });
        const { signal, flush } = pendingRows;
        signal.addEventListener("abort", () => {
          ul.style.removeProperty("--remaining");
          pendingRows = null;
        });
        // 스크롤바를 끌어 아래로 건너뛴 경우 아직 안 붙은 줄이 비어 보이지 않게 한다.
        ul.addEventListener("scroll", () => {
          if (ul.lastElementChild.getBoundingClientRect().top < ul.getBoundingClientRect().bottom) flush();
        }, { signal, passive: true });
      } else {
        ul.innerHTML = list.length ? rows(list) : `<li>${emptyHtml}</li>`;
      }
      ul.scrollTop = 0;
    }
    if (at >= ul.childElementCount) pendingRows?.flush();
    // 상세에서 바꾼 버전과 목록의 등급·주소를 맞춘다. 다른 무기로 가면 원래 행으로 복원한다.
    if (alternate >= 0 && alternate !== at) $("list").children[alternate].innerHTML = rowLink(list[alternate]);
    alternate = -1;
    $("list").querySelector("[aria-current]")?.removeAttribute("aria-current");
    if (at >= 0) {
      const li = $("list").children[at];
      if (li.firstElementChild.dataset.w !== open) li.innerHTML = rowLink(list[at], cur[0].v[cur[1]]);
      if (list[at].first.h !== open) alternate = at;
      li.firstElementChild.setAttribute("aria-current", "true");
      D2Site.revealRow($("list"));
    }
    roveList();
  };

  /* ── 무기 상세 ───────────────────────────────────────────── */
  const perkColumn = (v, side, title, own = [], unsure = []) => {
    const rec = (v.rec && v.rec[side]) || [];
    const votes = (m, id) => (v.dim && v.dim[m] && v.dim[m].p[id]) || 0;
    const rows = v[side].map((id) => ({
      p: D.perks[id],
      at: rec.includes(id) ? rec.indexOf(id) : 99,
      e: votes("e", id),
      v: votes("v", id),
      off: (v.x || []).includes(id) ? 1 : 0,
      chosen: D.perks[id].en === (side === "a" ? S.p3 : S.p4) && S.t === "w" ? 1 : 0,
      own: own.includes(id) ? 1 : 0,
    }));
    rows.sort((a, b) => b.chosen - a.chosen || b.own - a.own || a.off - b.off || a.at - b.at || b.e - a.e || b.v - a.v || gradeRank(a.p.g) - gradeRank(b.p.g));
    const top = Math.max(...rows.map((r) => r.e));
    return `<section><h3>${title}<small>${rows.length}종</small></h3>${rows
      .map((r) => {
        const pick = r.at < 99;
        // 추천 퍽은 펼쳐 둔다. 시트에 없는 무기는 커뮤니티 추천이 가장 많은 퍽을 펼친다.
        const open = r.chosen || r.own || pick || (!rec.length && top > 0 && r.e === top);
        const marks =
          (r.chosen ? '<span class="mark mark-own" title="조합 찾기에서 고른 퍽">선택</span>' : "") +
          (unsure.includes(r.p.id) ? '<span class="mark mark-off" title="넣은 파일만으로는 어느 칸의 퍽인지 알 수 없습니다. 게임에서 확인하세요">칸 확인 필요</span>' :
            r.own ? '<span class="mark mark-own" title="내 무기에 붙어 있는 퍽">내 퍽</span>' : "") +
          (pick ? '<span class="mark mark-pick" title="이지스 시트가 이 무기에 고른 PvE 퍽">추천</span>' : "") +
          (r.e ? `<span class="mark mark-pve" title="이 퍽을 꼽은 DIM 커뮤니티 PvE 추천 글 수">PvE ${r.e}</span>` : "") +
          (r.v ? `<span class="mark mark-pvp" title="이 퍽을 꼽은 DIM 커뮤니티 PvP 추천 글 수">PvP ${r.v}</span>` : "") +
          (r.off ? '<span class="mark mark-off">지금은 안 나옴</span>' : "");
        return `<details class="perk${r.own ? " is-own" : pick ? " is-pick" : ""}"${open ? " open" : ""}><summary>${img(r.p.ic, 34)}<span class="perk-name">${esc(
          r.p.n)}${grade(r.p.g)}</span><span class="perk-marks">${marks}</span><span class="perk-peek">${esc(
          r.p.x[0])}</span></summary><div class="perk-body">${effects(r.p)}<p class="perk-foot">${r.p.t.map(esc).join(", ")} ${perkUse(r.p)} <a href="${esc(perkLink(r.p))}">퍽 도감</a></p></div></details>`;
      })
      .join("")}</section>`;
  };
  const combos = (v) => {
    const one = (m, label, cls) =>
      v.dim && v.dim[m]
        ? `<ul class="combo">${v.dim[m].c
            .slice(0, 5)
            .map(([a, b, n]) => `<li><span class="mark ${cls}" title="이 조합을 꼽은 DIM 커뮤니티 ${label} 추천 글 수">${label} ${n}</span><span>${esc(D.perks[a].n)} + ${esc(D.perks[b].n)}</span></li>`)
            .join("")}</ul>`
        : "";
    const html = one("e", "PvE", "mark-pve") + one("v", "PvP", "mark-pvp");
    return html ? `<section><h3>커뮤니티 추천 조합<small>숫자는 추천 글 수</small></h3>${html}</section>` : "";
  };
  // 1번·2번 칸(총열·탄창 등)과 일부 무기의 개머리판·손잡이. 추천 부품은 펼쳐 두고 나머지는 접는다
  const partItem = ([n, text], pick) =>
    `<li${pick ? ' class="is-pick"' : ""}><strong>${esc(n)}</strong>${pick ? '<span class="mark mark-pick" title="이지스 시트가 이 무기에 고른 PvE 부품">추천</span>' : ""}<span>${fx(text)}</span></li>`;
  const partColumns = (v) => {
    const rec = [...(v.rec?.br || []), ...(v.rec?.mg || [])];
    return v.pc.length ? `<div class="wp-cols">${v.pc.map((id) => {
      const [label, ids, col] = D.psets[id];
      const list = ids.map((i) => D.parts[i]);
      const top = rec.map((n) => list.find((p) => p[0] === n)).filter(Boolean);
      const rest = list.filter((p) => !top.includes(p));
      const ul = (rows, pick) => rows.length ? `<ul class="part-list">${rows.map((p) => partItem(p, pick)).join("")}</ul>` : "";
      return `<section><h3>${col < 2 ? `${col + 1}번 ` : ""}${label}<small>${list.length}종</small></h3>${ul(top, true)}${
        rest.length > 1 ? `<details class="part-more"><summary>${top.length ? `나머지 ${rest.length}종` : `${rest.length}종 모두`} 보기</summary>${ul(rest)}</details>` : ul(rest)}</section>`;
    }).join("")}</div>` : "";
  };
  const exoticParts = (v) =>
    v.pc.length
      ? `<section><h3>부품</h3><ul class="part-list">${v.pc.flatMap((id) => D.psets[id][1].map((i) => partItem(D.parts[i]))).join("")}</ul></section>`
      : "";
  const masterwork = (v) =>
    v.rec?.mw?.length ? `<section><h3>추천 걸작</h3><p class="wp-mw">${v.rec.mw.map(esc).join(", ")}</p></section>` : "";
  const originBox = (v) =>
    (v.o || []).length
      ? `<section><h3>기원 속성</h3>${v.shared ? `<p class="wp-frame">${esc(v.shared)}과 같은 칸에 있어 둘 중 하나만 고릅니다.</p>` : ""}${v.o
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
          .map(([k, n, plain]) => `<div><dt>${esc(k)}</dt><dd>${n}${plain ? "" : `<i aria-hidden="true" style="--v:${Math.min(100, n)}%"></i>`}</dd></div>`)
          .join("")}</dl></section>`
      : "";
  };
  const head = (w, v, g, extra) =>
    `<header class="wp-head">${img(v.ic, 84, false)}<div><div class="wp-name"><h2>${esc(w.n)}</h2>${
      S.t === "m" ? "" : `<span class="wp-actions">${D2Site.pin("w/" + v.h, w.n)}${D2Site.share(weaponLink(v.h), w.n, S.p3 || S.p4 ? "조합 링크 복사" : "링크 복사")}</span>`
    }</div><p class="wp-sub"><span class="el">${img(
      D.eli[v.el], 18, false)}${esc(D.el[v.el])}</span><span>${esc(w.t)}</span>${w.am ? `<span>${esc(D.am[w.am])} 탄약</span>` : ""}<span>${extra}</span></p></div>${
      g ? `<div class="wp-grade">${grade(g, "grade-lg")}<br />PvE 등급<small>${w.x ? "경이" : "같은 무기군"}끼리 비교</small></div>` : ""}</header>`;
  const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const related = (w, v) => {
    const links = window.D2_LINKS;
    if (!links) return "";
    const drop = links.drops[v.h];
    const mission = drop?.[0].startsWith("missions/");
    const sources = [];
    if (!w.x && drop) sources.push(`<a href="../${esc(drop[0])}/#sec-loot">${esc(drop[1])} ${mission ? "획득 공략" : "보상표"}</a>`);
    const pantheon = links.pantheon?.[v.h];
    if (pantheon) sources.push(`<a href="../${esc(pantheon)}/#sec-loot">만신전 보상표</a>`);
    const guide = sources.length ? fact(mission ? "공략" : "드랍", sources.join(" · ")) : "";
    const builds = links.buildWeapons[w.n] ? fact("세팅", `<a href="../builds/#q=${encodeURIComponent(w.n)}">관련 빌드 보기</a>`) : "";
    const armor = links.weaponExotics?.[w.n];
    return guide + (armor ? fact("경이 방어구", armor.map(([h, name]) =>
      `<a href="../exotic-armor/#a=${h}">${esc(name)}</a>`).join(" · ")) : "") + builds;
  };
  // 9.7.0부터 무기마다 막을 수 있는 대용사가 하나씩 정해져 있다
  const championFact = (w, v) =>
    fact("대용사", champions(v).map((c) => `<span class="mark mark-champ">${c}</span>`).join(" ") +
      (w.x ? "" : ` <em>${esc(D.frames[v.f].n)} 공통</em>`));
  const NO_SOURCE = "<em>공식 안내 없음</em>";

  const told = (d, lines) => {
    const description = d ? `<p>${esc(d)}</p>` : "";
    if (!lines?.length) return description;
    return effects({ x: lines }) + (d ? `<details class="official"><summary>게임 내 설명</summary>${description}</details>` : "");
  };
  const catalystStat = s => esc(s) + (/^(탄창|탄약 생성|탄약 수용량) [+-]\d+$/.test(s) ? "점" : "");
  const exoticHtml = (w, v) => {
    const c = w.cx || { p: [], s: [] };
    const path = window.D2_LINKS?.quests?.[w.n] || (w.guide && w.guide + "/");
    return (
      head(w, v, w.g, "경이") +
      `<dl class="wp-src">${championFact(w, v)}${fact("획득처", w.src ? esc(w.src) : NO_SOURCE)}${
        path ? fact("공략", `<a href="../${esc(path)}">획득 방법 보기 →</a>`) : ""}${v.s ? fact("출시", esc(v.s)) : ""}${
        w.rnd ? fact("속성", "일부 칸은 여러 후보 중 하나") : ""}${related(w, v)}</dl>` +
      (w.cn ? `<p class="wp-frame"><strong>대용사</strong> ${esc(w.cn)}</p>` : "") +
      `<section><h3>속성</h3>${w.tr
        .map(([n, d, ic, pid, lines]) =>
          `<div class="exo-trait${ic ? "" : " no-icon"}">${img(ic, 44)}<strong>${esc(n)}</strong>${told(d, lines || (pid >= 0 && pid !== null ? [...D.perks[pid].x] : null))}</div>`)
        .join("")}</section>` +
      (w.cs || w.cx
        ? `<section><h3>촉매제</h3><dl class="wp-src">${fact("촉매제 획득처", w.cs ? esc(w.cs) : NO_SOURCE)}${
            w.cg ? fact("완성 목표", esc(w.cg)) : ""}${
            c.choose ? fact("효과 선택", c.p.length + "종 중 하나를 적용합니다.") : ""}${
            c.s.length ? fact("능력치", c.s.map(catalystStat).join(", ")) : ""}</dl>${
            c.x
              ? `<div class="exo-trait no-icon"><strong>${c.p.map(([n]) => esc(n)).filter(Boolean).join(", ") || "촉매제 효과"}</strong>${told(c.p.map(([n, d]) => (c.p.length > 1 ? `${n}: ${d}` : d)).join("\n"), c.x)}</div>`
              : c.p.map(([n, d, lines]) => `<div class="exo-trait no-icon"><strong>${esc(n || "촉매제 효과")}</strong>${told(d, lines)}</div>`).join("")
          }</section>`
        : "") +
      `<div class="wp-more">${exoticParts(v)}${statBox(v)}</div>`
    );
  };
  const weaponSources = (w, v) => {
    const source = v.src ? fact(v.old ? "출시 당시 안내" : "획득처", esc(v.src)) : "";
    if (!v.xur) {
      if (source) return source;
      const other = w.v.find(x => x.xur);
      return fact("획득처", NO_SOURCE) + (other ? fact("쥴의 다른 버전",
        `<a class="wp-offer" href="#w=${other.h}">${esc(other.variant || other.s)} 보기 →</a>`) : "");
    }
    const prices = v.xur.map(([type, cost]) => (v.xur.length > 1 ? esc(type) + " " : "") + cost + "개");
    return source + fact("쥴 판매 후보", "이상한 동전 " + prices.join(" · ") + " <em>(주마다 변경)</em>");
  };
  const otherVersions = (w, v) => {
    if (!v.elsewhere) return "";
    // 같은 출시판의 양쪽 칸으로 연결되면 한 번에 두 퍽을 선택할 수 있게 한다.
    const [left, right] = v.elsewhere;
    const both = v.elsewhere.length === 2 && left[0] !== right[0] && left[2] === right[2];
    const groups = both ? [v.elsewhere] : v.elsewhere.map(item => [item]);
    return fact("다른 버전의 추천 퍽", groups.map(group => {
      const version = w.v.find(x => x.h === group[0][2]);
      const params = new URLSearchParams({ w: version.h });
      const names = group.map(([side, id]) => {
        const n = side === "a" ? 3 : 4;
        params.set("p" + n, D.perks[id].en);
        return n + "번 " + D.perks[id].n;
      });
      const label = [version.s || "시즌 미확인", version.variant].filter(Boolean).join(" · ");
      return `<a class="wp-other" href="#${esc(params)}">${esc(names.join(" + "))} → ${esc(label)}</a>`;
    }).join(" / "));
  };
  const legendaryHtml = (w, v, own, visibleVersions = []) => {
    const label = (x) => {
      const same = w.v.some(y => y.s === x.s && y.el !== x.el);
      return [x.s || "시즌 미확인", same && D.el[x.el], x.variant || x.ad, x.fixed && "고정 퍽", x.grade].filter(Boolean).join(" · ");
    };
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
      `<dl class="wp-src">${championFact(w, v)}${weaponSources(w, v)}${
        v.s ? fact("출시", esc(v.s)) : ""}${v.variant && v.variant !== v.ad ? fact("구분", esc(v.variant)) : ""}${
        v.fixed ? fact("고정 퍽", "3·4번 칸에서 하나씩 선택") : ""}${v.cr ? fact("제작", "가능") : ""}${
        (own ? own.up : v.ad) ? fact("상위 버전", esc(own ? own.up : v.ad)) : ""}${related(w, v)}${own ? "" : otherVersions(w, v)}</dl>` +
      (D.frames[v.f].d ? `<p class="wp-frame"><strong>${esc(D.frames[v.f].n)}</strong> ${esc(D.frames[v.f].d)}</p>` : "") +
      `<div class="wp-cols">${perkColumn(v, "a", "3번 퍽", own?.a, own?.unsure)}${perkColumn(v, "b", "4번 퍽", own?.b, own?.unsure)}</div>` +
      partColumns(v) +
      `<div class="wp-more">${combos(v)}<div class="wp-stack">${masterwork(v)}${originBox(v)}</div>${statBox(v)}</div>`
    );
  };
  const helpContent = () => {
    const t = $("help-template").content.cloneNode(true);
    t.querySelector("[data-ver-text]").textContent = `버전 ${D.ver}`;
    t.querySelector("[data-sheet-text]").textContent = D.sheet;
    return t;
  };

  /* ── 퍽 도감 ─────────────────────────────────────────────── */
  const pcard = (p) =>
    `<section class="pcard">${img(p.ic, 42)}<header><h2>${esc(p.n)}</h2>${grade(p.g)}<span class="pkind">${p.o ? "기원 속성, " : ""}${p.t
      .map(esc)
      .join(", ")}</span>${perkUse(p)}${perkActions(p)}</header>${effects(p)}<details><summary>게임 내 설명</summary><p>${esc(p.d)}</p></details></section>`;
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
  const RULE_ROWS = [["top", "S·A등급 무기"], ["mid", "B·C등급 무기"], ["low", "D등급 이하"], ["none", "등급 자료가 없는 버전"]];
  let V = null; // 넣은 파일: { rows, file, at, manual, level, pvp, keepToo, demo, sent(태그 파일로 내보낸 무기 → 태그) }
  let mine = null; // 판정 결과
  let shown = []; // 지금 목록에 보이는 무기 Id
  let lastAt = 0; // 목록에서 마지막으로 보던 자리 (판정을 바꿔 목록에서 빠져도 이어서 넘기려고)
  let notice = "";
  let savedText = null;

  const removeVault = () => {
    try {
      localStorage.removeItem(SAVE);
      savedText = null;
    } catch {
      notice = "이 화면의 목록만 닫았습니다. 브라우저 저장이 차단돼 저장된 목록은 지울 수 없습니다.";
    }
  };
  const dropSaved = () => {
    V = mine = null;
    notice = "저장해 둔 무기 목록을 읽지 못해 지웠습니다. DIM에서 파일을 다시 받아 넣어 주세요.";
    removeVault();
  };
  const readVault = () => {
    if (!X || V?.demo || document.prerendering) return false;
    let text;
    try {
      text = localStorage.getItem(SAVE);
    } catch { return false; }
    if (text === savedText) return false;
    savedText = text;
    V = mine = null;
    notice = "";
    if (text) {
      let saved = null;
      try {
        saved = JSON.parse(text);
      } catch { /* 아래에서 지운다 */ }
      if (saved && X.sound(saved.rows)) {
        V = { ...saved, manual: saved.manual || {}, sent: saved.sent || {}, level: Object.hasOwn(X.TABLE, saved.level) ? saved.level : "normal" };
      } else dropSaved();
    }
    return true;
  };
  // 메뉴를 가리킨 것만으로 개인 무기 목록을 읽거나 정리하지 않는다.
  if (document.prerendering) document.addEventListener("prerenderingchange", readVault, { once: true });
  else readVault();

  const saveVault = () => {
    if (!V || V.demo) return;
    try {
      const text = JSON.stringify(V);
      localStorage.setItem(SAVE, text);
      savedText = text;
    } catch {
      removeVault(); // 저장 공간이 모자라면 예전 목록이 다음에 다시 열리지 않게 한다.
      notice = "이 브라우저에 저장하지 못했습니다. 지금은 볼 수 있지만 새로 고치면 사라집니다.";
      D2Site.announce(notice);
    }
  };
  // DIM 추천 조합 전체(170KB)는 판정할 때만 받는다
  let judgeData = null;
  const needJudgeData = () =>
    (judgeData ||= new Promise((done, fail) => {
      const el = document.createElement("script");
      el.src = document.querySelector('script[src*="data.js"]').src.replace("data.js", "judge-data.js");
      el.onload = () => window.D2_JUDGE?.c && window.D2_JUDGE.h ? done() : el.onerror();
      el.onerror = () => {
        judgeData = null;
        el.remove();
        fail();
      };
      document.head.append(el);
    }));
  const rejudge = () => {
    indexVersions();
    mine = X.judge(V.rows, byHash, D, window.D2_JUDGE, V);
    // 이름, 속성, 실제로 붙은 퍽을 한 무기에서 함께 찾는다. 개인 메모는 색인에 넣지 않는다.
    for (const x of mine) {
      if (!x.call) continue;
      const perks = [...(x.a || []), ...(x.b || [])].flatMap(id => [D.perks[id].n, D.perks[id].en]);
      x.search = searchable([x.row.n, x.v?.search.key, ...perks].join("|"));
    }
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
    const on = document.activeElement;
    const byButton = $("dex-detail").contains(on);
    if (V.manual[id] === call) delete V.manual[id];
    else V.manual[id] = call;
    setVault({});
    $("dex-detail").scrollTop = top;
    if (byButton) document.querySelector(`[data-call="${call}"]`)?.focus({ preventScroll: true });
    else if (!on.isConnected) {
      // 목록을 새로 그려 초점을 둔 줄이 없어졌다. 같은 무기로, 다른 판정으로 옮겨 갔으면 그 자리에 온 줄로 되돌린다
      const rows = $("list").querySelectorAll(".dex-item");
      ($("list").querySelector(`.dex-item[data-m="${id}"]`) || rows[Math.min(lastAt, rows.length - 1)] || $("status")).focus({ preventScroll: true });
    }
  };

  const openVault = (rows, info) => {
    const old = V && !V.demo ? V : {};
    V = { level: "normal", pvp: false, keepToo: false, ...old, manual: old.rows && !info.demo ? X.carryOver(old, rows) : {}, sent: {}, demo: false, ...info, rows };
    mine = null;
    notice = "";
    saveVault();
    go({ ...DEFAULTS, t: "m" }, true);
    // 누른 단추가 첫 화면과 함께 숨는다. 상세에 초점을 주면 ↑↓로 줄을 옮기지 못하므로 목록 바로 위로 보낸다
    $("status").focus({ preventScroll: true });
  };
  const readFiles = async (files) => {
    if (!X) return D2Site.announce("무기 판정 기능을 불러오지 못했습니다. 새로고침해 보세요.");
    const file = [...files].find((f) => /\.csv$/i.test(f.name)) || files[0];
    if (!file) return;
    try {
      if (file.size > 3e7) throw new X.FileError("파일이 너무 큽니다. DIM에서 받은 destiny-weapon.csv인지 확인해 주세요.");
      openVault(X.readDim(X.decode(await file.arrayBuffer())), { file: file.name, at: new Date().toISOString() });
    } catch (e) {
      notice = e instanceof X.FileError ? e.message : "파일을 읽지 못했습니다. DIM에서 무기 파일을 다시 받아 넣어 주세요.";
      if (!(e instanceof X.FileError)) console.error(e);
      const on = document.activeElement;
      detailSig = null;
      go({ ...DEFAULTS, t: "m" });
      // 요약을 새로 그리면 누른 단추도 바뀐다. 다시 고를 수 있게 같은 단추로 되돌린다
      if (!on.isConnected) $("dex-detail").querySelector('[data-vault="pick"]')?.focus({ preventScroll: true });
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
    else if (what === "retry") render();
    else if (what === "demo") openVault(X.readDim(X.demoCsv(D)), { demo: true, file: "예시" });
    else if (what === "home") {
      go({ m: "" }, true);
      document.querySelector('[data-vault="home"]')?.focus();
    } else if (what === "save") download();
    else if (what === "unjunk") {
      setVault({ manual: { ...V.manual, ...Object.fromEntries(strays().map((x) => [x.row.id, x.call])) } });
      document.querySelector('[data-vault="save"]')?.focus();
    } else if (what === "pvp") {
      setVault({ pvp: !V.pvp });
      document.querySelector('[data-vault="pvp"]')?.focus();
    } else if (what === "clear") {
      if (!V.demo && !confirm("넣은 무기 목록과 직접 바꾼 판정을 이 브라우저에서 지울까요? DIM과 게임에는 영향이 없습니다.")) return;
      notice = "";
      if (!V.demo) removeVault();
      V = mine = null;
      go({ ...DEFAULTS, t: "m" });
      $("vault-title").focus();
    }
  };
  const vaultKey = (ev, on) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    const call = { 1: "keep", 2: "hold", 3: "junk" }[ev.key];
    if (call && S.m && mine.some(x => x.call && x.row.id === S.m)) {
      if (!ev.repeat) setCall(S.m, call); // 길게 눌러도 켜졌다 꺼졌다 하지 않게
    } else if (step && (!$("dex-detail").contains(on) || on.matches("[data-call]")) && shown.length) {
      ev.preventDefault();
      const at = shown.indexOf(S.m || on.dataset.m); // Tab으로 왔으면 고른 무기 없이 줄에 초점만 있다
      const next = at >= 0 ? at + step : !S.m ? 0 : step > 0 ? lastAt : lastAt - 1;
      go({ m: shown[Math.max(0, Math.min(shown.length - 1, next))] });
      const item = document.querySelector('.dex-item[aria-current="true"]');
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: "nearest" });
    }
  };

  const callTag = (call, text = CALLS[call]) => `<span class="call" data-verdict="${call}">${text}</span>`;
  const rolls = (x) => [x.a, x.b].map((l) => l.map((id) => esc(D.perks[id].n) + (x.unsure.includes(id) ? "?" : "")).join("·") || "?").join(" + ");
  const ruleHtml = (level) =>
    `<table class="rule"><thead><tr><th scope="col">무기</th><th scope="col">추천 퍽 두 칸 다</th><th scope="col">한 칸만</th><th scope="col">없음</th></tr></thead><tbody>${RULE_ROWS.map(
      ([k, n]) => `<tr><th scope="row">${n}</th>${X.TABLE[level][k].map((c) => `<td>${callTag(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const ruleNotes = () =>
    `<ul class="vnotes"><li><strong>추천 퍽</strong>은 이지스 시트가 고른 PvE 퍽과, DIM 커뮤니티에서 PvE 추천 글이 둘 이상 있는 조합입니다. ‘PvP 조합도 챙기기’를 켜면 PvP 추천 조합인 무기를 갈기 대신 보류로 둡니다.</li>
      <li>같은 무기가 여러 개면 좋은 퍽이 겹치는 쪽은 <strong>갈기</strong>로 보냅니다. 서로 다른 좋은 조합이면 둘 다 남깁니다.</li>
      <li>DIM에서 즐겨찾기·유지 태그를 단 무기는 <strong>남김</strong>, 로드아웃에 있거나 장착 중이거나 제작·강화했거나 ${X.KILLS.toLocaleString("ko")}번 이상 처치했거나 보관·주입 태그를 단 무기는 갈기 대신 <strong>보류</strong>로 둡니다.</li>
      <li>해당 버전의 추천만 대조합니다. 3·4번 칸 모두 고정된 후보 중에서 퍽을 고르는 무기는 직접 정리하도록 보류합니다.</li>
      <li>추천 조합 자료가 부족하거나 퍽이 어느 칸인지 모호하면 모든 기준에서 <strong>보류</strong>하고 중복 비교에서도 뺍니다. 물음표가 붙은 퍽의 위치는 게임에서 확인하세요. 총열·탄창과 경이 무기는 판정에 넣지 않습니다.</li></ul>`;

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
      <h2>전설 무기 ${judged.length}개 중 분해 후보 ${junk}개</h2>
      ${skip ? `<p class="vsub">${skip}는 판정하지 않았습니다.</p>` : ""}
      ${pvpOnly ? `<p class="vsub">갈기 가운데 ${pvpOnly}개는 PvP에서 추천받는 조합입니다. PvP를 한다면 위의 <strong>PvP 조합도 챙기기</strong>를 켜세요.</p>` : ""}
      <ol class="vsteps">
        <li><h3>갈기 목록을 훑어봅니다</h3>
          <p>왼쪽에서 무기를 누르면 이유와 추천 퍽이 나옵니다. 직접 써 보거나 수집할 무기는 <strong>남김</strong>이나 <strong>보류</strong>로 바꾸세요.</p>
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
  const drawVaultList = () => {
    const list = mine
      .filter((x) => x.call && callOf(x) === S.c && matchesText(x.search, S.q))
      .sort((p, q) => typeAt(p) - typeAt(q) || ko.compare(p.w ? p.w.n : p.row.n, q.w ? q.w.n : q.row.n) || q.level - p.level);
    shown = list.map((x) => x.row.id);
    // 예시 띠는 요약 화면에만 있어 무기를 고르면 사라진다. 늘 보이는 이 줄에도 적는다
    $("status").innerHTML = `${V.demo ? "<b>예시 무기함</b> " : ""}${CALLS[S.c]} ${list.length}개${S.q ? ` (‘${esc(S.q)}’ 검색)` : ""}`;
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
              return `${title}<li><a class="dex-item" tabindex="-1" href="#t=m&m=${x.row.id}" data-m="${x.row.id}">${img(x.v ? x.v.ic : "", 48) || '<span class="no-img"></span>'}<strong>${esc(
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
    roveList();
  };

  const renderVault = () => {
    document.title = "내 무기 판정 | 데스티니 가디언즈";
    body.dataset.vault = V ? "on" : "off";
    $("vault-msg").textContent = V ? "" : notice;
    $("vault-msg").hidden = Boolean(V) || !notice;
    if (!V) {
      $("list").replaceChildren();
      $("dex-detail").replaceChildren();
      $("status").textContent = "";
      shown = [];
      listSig = detailSig = null;
      return;
    }
    if (!mine) {
      const pending = V;
      $("status").textContent = "판정하는 중입니다.";
      $("list").innerHTML = "";
      $("dex-detail").innerHTML = "";
      listSig = detailSig = null;
      needJudgeData().then(
        () => {
          if (pending !== V || mine) return;
          try {
            rejudge();
          } catch (e) {
            console.error(e);
            dropSaved();
          }
          if (S.t === "m") render();
        },
        () => {
          if (pending !== V || S.t !== "m") return;
          $("status").textContent = "추천 조합 자료를 불러오지 못했습니다.";
          $("dex-detail").innerHTML = '<div class="vsum"><h2>인터넷 연결을 확인해 주세요</h2>' +
            '<p>무기 목록을 다시 넣을 필요 없이 판정만 다시 시도할 수 있습니다.</p>' +
            '<button type="button" class="vbtn" data-vault="retry">다시 시도</button> ' +
            '<button type="button" class="link-btn" data-vault="clear">목록 지우기</button></div>';
        });
      return;
    }
    drawVaultList();
    D2Site.revealRow($("list"));
    const x = S.m && mine.find((y) => y.row.id === S.m && y.call);
    const sig = `m${x ? S.m : ""}`;
    if (sig === detailSig) return;
    const fresh = detailSig !== null;
    detailSig = sig;
    $("dex-detail").innerHTML = !x
      ? summaryHtml()
      : x.v
        ? `<div class="wp" data-el="${x.v.el}">${legendaryHtml(x.w, x.v, { box: mineBox(x), a: x.a, b: x.b, unsure: x.unsure, up: x.up })}</div>`
        : `<div class="wp"><h2>${esc(x.row.n)}</h2>${mineBox(x)}<p>도감 자료에 없는 무기입니다. 너무 오래됐거나 이번 자료 이후에 나온 무기일 수 있습니다.</p></div>`;
    if (fresh) $("dex-detail").scrollTop = 0;
    D2Site.swap($("dex-detail"), sig);
    if (x) document.title = `${x.w ? x.w.n : x.row.n} | 내 무기 판정 | 데스티니 가디언즈`;
  };

  /* ── 그리기 ──────────────────────────────────────────────── */
  let detailSig = null;
  let detailTimer = 0;
  let perksSig = null;
  singleColumn.addEventListener("change", () => {
    perksSig = null;
    if (S.t === "p" || (S.t === "w" && !S.w)) render();
  });
  function render(searchChanged = false) {
    if (S.t !== "w" && pendingRows) {
      pendingRows.stop();
      listSig = null;
    }
    clearTimeout(detailTimer); // 밀려 있던 옛 상세가 새 화면을 덮지 않게 한다
    body.dataset.view = S.t;
    if ($("q").value !== S.q) $("q").value = S.q;
    for (const a of document.querySelectorAll(".dex-views a")) {
      if (a.dataset.view === S.t) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    // 다른 탭은 검색하지 않았으면 총 개수만 필요하다.
    const ws = !S.q && S.t !== "w" ? D.weapons : findWeapons(S, S.t !== "w");
    const ps = !S.q && S.t !== "p" ? D.perks : findPerks(S, S.t !== "p");
    $("count-w").textContent = ws.length;
    $("count-p").textContent = ps.length;
    drawFilters();
    $("perks").hidden = S.t !== "p";
    $("vault").hidden = S.t !== "m" || Boolean(V);
    if (S.q && S.t !== "m" && !ws.length && !ps.length) {
      const suggestions = rollSuggestions();
      if (suggestions) {
        $("count-w").textContent = suggestions.weapons;
        $("count-p").textContent = suggestions.perks;
        $("status").textContent = suggestions.label;
        document.title = suggestions.label + " | 무기·퍽 도감 | 데스티니 가디언즈";
        if (S.t === "p") {
          perksSig = null;
          $("perks").innerHTML = suggestions.list + suggestions.detail;
          $("perks").scrollTop = 0;
        } else {
          if (S.w) {
            S.w = "";
            history.replaceState(null, "", toUrl(S));
          }
          detailSig = null;
          drawList([], suggestions.list);
          $("dex-detail").innerHTML = suggestions.detail;
          $("dex-detail").scrollTop = 0;
        }
        return;
      }
    }
    if (S.t === "m") renderVault();
    else if (S.t === "w") {
      // 검색 결과가 바뀌면 목록과 같은 무기·버전을 가리키는 주소와 상세만 남긴다.
      const weapon = byHash.get(S.w)?.[0];
      let selected = weapon && ws.find(r => r.w === weapon);
      if ((S.q && (searchChanged || (!S.w && detailSig === "empty" && ws.length))) ||
          (S.w && !selected?.versions.some(v => v.h === S.w))) {
        selected = (!searchChanged && selected) || ws[0];
        S.w = selected?.first.h || "";
        history.replaceState(null, "", toUrl(S));
      }
      $("status").textContent = `무기 ${ws.length}종${S.s === "g" && !S.ty && !S.q && ws.length ? ". 등급은 같은 무기군끼리만 비교하세요" : ""}`;
      // 넓은 창에서 고른 무기가 없으면 맨 앞 무기를 펴 둔다. 고른 것은 아니므로 주소와 제목은 그대로 둔다.
      const open = S.w || (!singleColumn.matches && ws[0]?.first.h) || "";
      if (!S.w && open) selected = ws[0];
      drawList(ws, empty("무기가", "퍽", S.q ? ps.length : 0, "p"), open);
      const hit = byHash.get(open);
      const sig = hit ? [open, S.p, S.p3, S.p4, selected.versions.map(v => v.h)].join("|") : ws.length ? "help" : "empty";
      if (sig !== detailSig) {
        // 같은 무기·버전·조합을 다시 그릴 때(붙는 무기 보기, 뒤로 가기)는 읽던 자리를 지킨다
        const [w0, , a0, b0] = (detailSig || "").split("|");
        const top = hit && w0 === open && a0 === S.p3 && b0 === S.p4 ? $("dex-detail").scrollTop : 0;
        const draw = () => {
          detailSig = sig;
          if (hit) {
            const [w, vi] = hit;
            const v = w.v[vi];
            $("dex-detail").innerHTML = `<div class="wp" data-el="${v.el}">${w.x ? exoticHtml(w, v) : legendaryHtml(w, v, null, selected.versions)}</div>`;
          } else if (ws.length) $("dex-detail").replaceChildren(helpContent());
          else $("dex-detail").innerHTML = '<p class="dex-empty">검색어나 무기 조건을 바꿔 보세요.</p>';
          $("dex-detail").scrollTop = top;
          D2Site.swap($("dex-detail"), open || "help");
        };
        // 글자를 치는 동안에는 목록만 바로 바꾸고 상세는 입력이 잠깐 멈춘 뒤 그린다
        if (searchChanged && hit && detailSig !== null) detailTimer = setTimeout(draw, 120);
        else draw();
      }
      document.title = `${S.w ? `${hit[0].n} | ` : ""}무기·퍽 도감 | 데스티니 가디언즈`;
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
  document.querySelector(".skip-link").addEventListener("click", ev => {
    ev.preventDefault();
    // 주소에 든 장비·검색 조건을 유지한 채 현재 보이는 화면으로 이동한다.
    (S.t === "p" ? $("perks") : S.t === "m" && !V ? $("vault-title") : $("dex-detail")).focus();
  });
  document.addEventListener("click", (ev) => {
    if (ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const t = ev.target.closest("a[data-w],a[data-m],[data-c],[data-call],[data-level],[data-vault],[data-f],[data-ver],[data-perk],a[data-view],[data-view-go],[data-help],[data-clear-perk],[data-clear-q],[data-reset],[data-roll-open],[data-clear-roll],[data-clear-focus]");
    if (!t) return;
    const d = t.dataset;
    if (t.tagName === "A") ev.preventDefault();
    if ("rollOpen" in d) openRollFinder();
    else if ("clearRoll" in d) {
      go({ p3: "", p4: "" }, true);
      document.querySelector("[data-roll-open]")?.focus();
    } else if ("clearFocus" in d) {
      go({ focus: "" }, true);
      $("q").focus();
    } else if (d.w || d.m) {
      if (d.m) go({ m: d.m }, true);
      else go(S.t === "m" ? { ...DEFAULTS, w: d.w } : { t: "w", w: d.w }, true);
      if (singleColumn.matches) $("dex-detail").scrollIntoView({ block: "start" });
      // 키보드로 골랐으면(detail 0) 두 칸 배치에서도 상세로 옮겨 바로 내려 읽게 한다
      if (singleColumn.matches || ev.detail === 0) $("dex-detail").focus({ preventScroll: true });
    } else if (d.c) {
      go({ c: d.c, m: "" }, true);
      document.querySelector(`[data-c="${d.c}"]`)?.focus();
    } else if (d.call) setCall(S.m, d.call);
    else if (d.level) {
      setVault({ level: d.level });
      document.querySelector(`[data-level="${d.level}"]`)?.focus();
    } else if (d.vault) vaultAction(d.vault);
    else if (d.f) {
      // 켜진 칸을 다시 누르면 꺼진다. 줄을 새로 그리므로 초점을 되돌려 준다.
      const key = `[data-f="${d.f}"][data-v="${CSS.escape(d.v)}"]`;
      if (d.f === "ty" || d.f === "fr") openMenu = "";
      const next = { [d.f]: S[d.f] === d.v ? DEFAULTS[d.f] : d.v };
      // 새로 고른 무기군에 없는 프레임은 함께 푼다
      if (d.f === "ty" && S.fr && !framesOf(next.ty).includes(S.fr)) next.fr = "";
      go(next);
      const chip = document.querySelector(key);
      (chip?.closest("details:not([open])")?.firstElementChild || chip)?.focus();
    } else if (d.ver) {
      go({ w: d.ver });
      document.querySelector(`[data-ver="${d.ver}"]`)?.focus();
    } else if (d.perk) {
      go({ ...DEFAULTS, p: D.perks[d.perk].en, w: S.w }, true);
      document.querySelector("[data-clear-perk]")?.focus();
    } else if ("help" in d) D2Site.showHelp(helpContent());
    else if ("clearPerk" in d) {
      go({ p: "" }, true);
      $("q").focus();
    } else if ("clearQ" in d) {
      go({ q: "" });
      $("q").focus();
    } else if ("reset" in d) {
      go({ ...DEFAULTS, t: S.t, w: S.w }, true);
      $("q").focus();
    } else if (d.viewGo) {
      go({ ...DEFAULTS, t: d.viewGo, q: S.q, w: S.w }, true);
      $("q").focus();
    } else if (d.view && d.view !== S.t) go({ t: d.view, g: "", focus: "", m: "" }, true);
  });
  // 펴 둔 조건은 하나만 두고, 바깥을 누르거나 초점이 나가거나 Esc를 누르면 접는다.
  $("filters").addEventListener("toggle", (ev) => {
    const name = ev.target.dataset.menu;
    if (!name || !ev.target.isConnected) return;
    if (ev.target.open) {
      openMenu = name;
      for (const other of $("filters").querySelectorAll("details[open]")) if (other !== ev.target) other.open = false;
      fitMenu();
    } else if (openMenu === name) openMenu = "";
  }, true);
  // 펼친 묶음이 창 오른쪽을 넘으면 넘은 만큼 왼쪽으로 당긴다.
  const fitMenu = () => {
    const panel = $("filters").querySelector("details[open] > .fmenu-panel");
    if (!panel) return;
    panel.style.insetInlineStart = "";
    const over = panel.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
    if (over > 0) panel.style.insetInlineStart = `calc(${-over}px / var(--page-scale))`;
  };
  addEventListener("resize", fitMenu);
  const closeMenu = () => {
    openMenu = "";
    const menu = $("filters").querySelector("details[open]");
    if (menu) menu.open = false;
    return menu;
  };
  document.addEventListener("pointerdown", (ev) => { if (!ev.target.closest(".fmenu")) closeMenu(); });
  $("filters").addEventListener("focusout", (ev) => {
    if (ev.relatedTarget && ev.target.isConnected && !ev.relatedTarget.closest(".fmenu")) closeMenu();
  });
  $("filters").addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    const menu = closeMenu();
    if (!menu) return;
    ev.preventDefault();
    menu.firstElementChild.focus();
  });
  $("q").addEventListener("input", () => go({ q: $("q").value, focus: "", ...(S.t === "m" ? { m: "" } : {}) }));
  $("q").addEventListener("keydown", (ev) => {
    if (ev.isComposing) return;
    const suggestion = S.t !== "m" && $(S.t === "p" ? "perks" : "list").querySelector("[data-roll-result]");
    if (suggestion && ["Enter", "ArrowDown"].includes(ev.key)) {
      ev.preventDefault();
      if (ev.key === "Enter") suggestion.click();
      else suggestion.focus();
      return;
    }
    if (S.t === "p") return;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      // 판정 목록의 1·2·3은 고른 무기에만 듣는다. 고른 무기가 없으면 첫 무기를, 판정이 바뀌어 빠졌으면 그 자리의 무기를 연다.
      if (S.t === "m" && mine && shown.length && !shown.includes(S.m)) go({ m: shown[S.m ? Math.min(lastAt, shown.length - 1) : 0] });
      ($("list").querySelector(".dex-item[aria-current]") || $("list").querySelector(".dex-item"))?.focus();
      return;
    }
    if (ev.key !== "Enter") return;
    if (S.t === "m" && !V && S.q) {
      // 아직 고를 내 무기가 없으면 도감에서 찾는다. 규칙은 아래 ?q= 와 같다
      const s = { ...DEFAULTS, q: S.q };
      const found = findWeapons(s);
      go(found.length ? { ...s, w: found[0].first.h } : findPerks(s).length ? { ...s, t: "p" } : s, true);
      return;
    }
    const first = document.querySelector(".dex-item");
    if (first && first.getAttribute("aria-current") !== "true") {
      go(S.t === "m" ? { m: first.dataset.m } : { w: first.dataset.w }, true);
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.defaultPrevented) return; // 검색창의 ↓는 위에서 이미 줄로 옮겼다
    const on = document.activeElement;
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector("dialog[open]") ||
        (on.matches("input, textarea") && on.type !== "checkbox")) return;
    if (ev.key === "/") {
      ev.preventDefault();
      $("q").focus();
    } else if (S.t === "w" && on.matches(".dex-item") && ["ArrowDown", "ArrowUp"].includes(ev.key)) {
      ev.preventDefault();
      const down = ev.key === "ArrowDown";
      const row = down ? on.parentNode.nextElementSibling : on.parentNode.previousElementSibling;
      if (row) row.querySelector("a").focus();
      else if (!down) $("q").focus();
    } else if (S.t === "m" && mine) vaultKey(ev, on);
  });
  addEventListener("popstate", () => {
    document.querySelector("dialog.roll-finder[open]")?.close();
    const on = document.activeElement;
    const was = S.t;
    S = readHash();
    render();
    // ‘다른 버전의 추천 퍽’과 ‘퍽 도감’은 # 링크라 여기로 온다. 누르던 자리가 사라졌으면 새로 보이는 칸에 초점을 준다.
    // 판정 화면은 상세에 초점이 있으면 ↑↓로 줄을 옮기지 못한다. ‘도감에서 보기’에서 돌아왔을 때도 보던 줄로 보낸다.
    const gone = !on.getClientRects().length;
    const stuck = S.t === "m" && was !== "m" && !singleColumn.matches && $("dex-detail").contains(on);
    if (gone || stuck) {
      (S.t === "p" ? $("perks") : S.t === "w" ? $("dex-detail") : !V ? $("vault-title") : $("list").querySelector(".dex-item[aria-current]") || $("status")).focus({ preventScroll: true });
    }
  });

  // 다른 탭에서 목록을 지우거나 새 파일을 넣었으면 예전 자료로 덮어쓰지 않는다.
  const syncVault = () => {
    if (!readVault()) return;
    if (S.t !== "m") return;
    listSig = detailSig = null;
    if (S.m && !V?.rows.some(r => r.id === S.m)) go({ m: "" });
    else render();
    D2Site.announce(V ? "다른 탭에서 바꾼 판정을 반영했습니다." : "다른 탭에서 무기 목록을 지웠습니다.");
  };
  addEventListener("storage", ev => {
    if (!ev.key || ev.key === SAVE) syncVault();
  });
  addEventListener("pageshow", ev => { if (ev.persisted) syncVault(); });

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
  if (X) $("vault-rule").innerHTML = ruleHtml("normal") + ruleNotes();
  else {
    notice = "무기 판정 기능을 불러오지 못했습니다. 새로고침해 보세요.";
    for (const button of $("vault").querySelectorAll("[data-vault]")) button.disabled = true;
    document.querySelector(".vault-rule").hidden = true;
  }

  // 첫 화면 검색창(?q=)에서 넘어오면 맨 앞 무기를 열고, 무기가 없으면 퍽 도감에서 찾는다
  const asked = new URLSearchParams(location.search).get("q");
  S = readHash();
  if (asked && !location.hash) {
    const s = { ...DEFAULTS, q: asked };
    const found = findWeapons(s);
    go(found.length ? { ...s, w: found[0].first.h } : findPerks(s).length ? { ...s, t: "p" } : s);
  } else {
    render();
    if (!location.hash && new URLSearchParams(location.search).get("roll") === "1") {
      history.replaceState(null, "", location.pathname);
      document.querySelector("[data-roll-open]").focus();
      openRollFinder();
    }
  }
})();
