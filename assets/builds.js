/* 빌드 목록: builds/data.js(window.D2_BUILDS)로 왼쪽 목록과 오른쪽 상세를 그린다.
   상태는 주소(#b=빌드&c=직업…)에 둔다. 그래서 링크를 보내면 같은 화면이 열린다. */
(() => {
  "use strict";
  const D = window.D2_BUILDS;
  const $ = (id) => document.getElementById(id);
  if (!D || !window.D2Site) {
    $("status").textContent = "빌드 목록을 불러오지 못했습니다. 새로고침해 보세요.";
    return;
  }
  const ICON = "https://www.bungie.net/common/destiny2_content/icons/";
  const POST = "https://gall.dcinside.com/mgallery/board/view/?id=destiny&no=";
  const { jobs: CLASSES, elements: ELS, buildTerms, subclassOf } = D2Site;
  const PARTS = ["머리", "팔", "가슴", "다리", "직업 아이템"];
  const SLOTS = ["물리", "에너지", "중화기"];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const img = (ic, size, cls = "") => `<img src="${ICON}${ic}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async"${cls && ` class="${cls}"`} />`;
  const el = (b) => ELS[b.el];
  const elIcon = (k, size) => img(D.sub[`0.${k}`][2], size, "el-ic");

  /* ── 검색 ────────────────────────────────────────────────── */
  const { norm, initials, terms } = D2Site;
  const name = (h) => D.items[h][0];
  const byId = new Map(D.builds.map((b) => [b.id, b]));
  for (const b of D.builds) {
    const main = [b.n, ...b.al, ...b.ex.flatMap((x) => [name(x.h), ...(x.sp || []).map(name)]), ...b.w.map((w) => w.n), ...b.set.map((s) => s[2])];
    const more = [...buildTerms(b.c, b.el), b.one, ...b.use, ...[b.sup, ...b.ab, ...b.as, ...b.fr].filter(Boolean).map(name), b.art ? name(b.art.h) : "", ...b.src.flatMap((s) => [s.t, s.by])];
    const fields = [...main, ...more, D.sub[`${b.c}.${b.el}`][1]];
    b.key = norm(fields.join("|"));
    // 초성 검색용: 낱말마다 그 낱말부터 칸 끝까지의 초성. 낱말 가운데나 다른 칸으로 넘어가서는 맞지 않게 한다
    b.heads = fields.flatMap((f) => {
      const w = f.split(/[\s·:'"’.,()\-/+]+/).filter(Boolean).map((x) => initials(norm(x)));
      return w.map((_, i) => w.slice(i).join(""));
    });
    b.up = Math.max(...b.src.map((s) => s.up));
    b.at = b.src.reduce((m, s) => (s.at > m ? s.at : m), "");
    b.pic = b.ex[0] ? D.items[b.ex[0].h][1] : b.w[0]?.ic || D.items[b.sup][1];
  }
  // 초성만 친 낱말은 낱말 첫머리에서 시작해야 맞는다(띄어쓰기는 건너 이어진다). 글자 검색은 어디든 맞는다
  const word = (b, w) => (/^[ㄱ-ㅎ]+$/.test(w) ? b.heads.some((h) => h.startsWith(w)) : b.key.includes(w));
  const hit = (b, q) => {
    if (!q) return true;
    const ws = terms(q);
    return word(b, norm(q)) || (ws.length > 1 && ws.every((w) => word(b, w)));
  };

  /* ── 상태 ↔ 주소 ─────────────────────────────────────────── */
  const DEFAULTS = { b: "", c: "", el: "", u: "", o: "up", q: "" };
  const FILTERS = [
    ["el", "원소", [["", "전체"], ...Object.entries(ELS).map(([k, v]) => [k, v[0]])]],
    ["u", "쓰임", [["", "전체"], ...D.uses.map((u) => [u, u])]],
    ["o", "정렬", [["up", "추천 많은 순"], ["at", "최신순"]]],
  ];
  const allowed = (k, v) => k === "q" || (k === "b" ? byId.has(v) : k === "c" ? ["0", "1", "2"].includes(v) : FILTERS.find(([f]) => f === k)?.[2].some(([x]) => x === v));
  const readHash = () => {
    const s = { ...DEFAULTS };
    for (const [k, v] of new URLSearchParams(location.hash.slice(1))) if (Object.hasOwn(DEFAULTS, k) && allowed(k, v)) s[k] = v;
    return s;
  };
  const toUrl = (s) => {
    const u = new URLSearchParams(Object.entries(s).filter(([k, v]) => v !== DEFAULTS[k]));
    return `${location.pathname}${u.size ? `#${u}` : ""}`;
  };
  let S = readHash();
  if (!location.hash) {
    // 방어구 세트 쪽에서 고른 직업을 이어 쓴다
    try {
      const n = CLASSES.indexOf(localStorage.getItem("d2_armor_class"));
      if (n >= 0) S.c = String(n);
    } catch { /* 저장소를 못 쓰면 전체부터 */ }
  }

  /* ── 목록 ────────────────────────────────────────────────── */
  // Tab은 고른 줄 하나에만 선다. 나머지 줄은 ↑↓로 옮긴다
  const item = (b) => `<li><a class="dex-item" href="${esc(toUrl({ ...S, b: b.id }))}" data-b="${b.id}" data-el="${el(b)[1]}" tabindex="${b.id === S.b ? 0 : -1}"${b.id === S.b ? ' aria-current="true"' : ""}>
    ${img(b.pic, 48)}<strong>${esc(b.n)}</strong><small><span class="el">${el(b)[0]}</span> ${S.c ? "" : `${CLASSES[b.c]}, `}${esc(b.use.join(", "))}</small>
    <span class="bld-up" title="갤러리 추천 수">추천 ${b.up}</span></a></li>`;
  const chips = ([k, label, list]) =>
    `<div class="fgroup" role="group" aria-label="${label}"><span class="fgroup-label" aria-hidden="true">${label}</span><div class="fgroup-items">${list
      .map(([v, t]) => `<button type="button" class="fchip" data-f="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${k === "el" && v ? elIcon(v, 18) : ""}${t}</button>`).join("")}</div></div>`;
  const drawList = () => {
    const sub = subclassOf(S.q);
    const all = D.builds.filter(b => (!S.el || b.el === S.el) && (!S.u || b.use.includes(S.u)) &&
      (sub ? b.c + "." + b.el === sub : hit(b, S.q)));
    const rows = all.filter(b => !S.c || String(b.c) === S.c).sort((a, b) => (S.o === "up" ? b.up - a.up : 0) || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    $("classes").innerHTML = [["", "전체"], ...CLASSES.map((n, i) => [String(i), n])]
      .map(([v, t]) => `<button type="button" class="fchip" data-f="c" data-v="${v}" aria-pressed="${S.c === v}">${t} <b>${v ? all.filter(b => String(b.c) === v).length : all.length}</b></button>`).join("");
    $("filters").innerHTML = FILTERS.map(chips).join("");
    $("status").textContent = `${S.c ? CLASSES[S.c] : "전체"} 빌드 ${rows.length}개`;
    const other = all.length;
    $("list").innerHTML = rows.length
      ? rows.map(item).join("")
      : `<li class="bld-none"><p>조건에 맞는 빌드가 없습니다.</p>${other ? `<button type="button" class="link-btn" data-f="c" data-v="">다른 직업에서 ${other}개 보기</button>` : '<button type="button" class="link-btn" data-reset>거르기·검색 모두 지우기</button>'}</li>`;
    if ($("q").value !== S.q) $("q").value = S.q;
    return rows;
  };

  /* ── 상세 ────────────────────────────────────────────────── */
  // 누르면 게임 설명이 뜨는 아이콘. 설명이 없으면 그냥 글자로 둔다
  const tipBtn = (h, size, label = "") => {
    const [n, ic, d] = D.items[h];
    const inner = `${img(ic, size)}${label ? `<small>${esc(label)}</small>` : ""}<span>${esc(n)}</span>`;
    return d ? `<button type="button" class="it" data-tip="${h}" aria-expanded="false">${inner}</button>` : `<span class="it">${inner}</span>`;
  };
  const card = (h, extra = "") => {
    const [n, ic, d] = D.items[h];
    return `<li class="ef">${img(ic, 60)}<div><strong>${esc(n)}</strong>${extra}<p>${esc(d)}</p></div></li>`;
  };
  const spare = (w, i, all) => all.findIndex((x) => x.sl === w.sl) < i; // 같은 칸에 먼저 나온 무기가 있으면 대체품
  const weapon = (w, i, all) => `<li class="wpn" data-el="${w.el}">${img(w.ic, 60)}<div><a href="../weapons/#w=${w.h}">${esc(w.n)}</a><small>${spare(w, i, all) ? `대신 쓸 ${SLOTS[w.sl]} 무기` : SLOTS[w.sl]}, ${w.x ? "경이 " : ""}${esc(w.ty)}</small>
      ${w.pk.length ? `<p class="wpn-pk">${w.pk.map(([n, ic], i) => `<button type="button" class="it" data-perk="${w.h}.${i}" aria-expanded="false">${img(ic, 26)}<span>${esc(n)}</span></button>`).join("")}</p>` : ""}${w.w ? `<p>${esc(w.w)}</p>` : ""}</div></li>`;
  // 다섯 칸에 무엇을 입는지: 세트 조각 수만큼 + 경이 한 칸
  const armor = (b) => {
    const n = b.set.reduce((t, s) => t + s[1], 0);
    const ex = b.ex[0];
    const fit = n === 4 ? D2Site.outfit(b.c, ex?.h, ex?.sp, b.set.map(s => s[0])) : "";
    return `<div class="suit">${b.set.map((s, i) => `<div class="suit-set" data-i="${i}" style="--n:${s[1]}"><div class="suit-row">${s[3].map(ic => img(ic, 60)).join("")}</div><a href="../armor/#s${s[0]}">${esc(s[2])}</a> <b>${s[1]}세트</b></div>`).join("")}${n < 4 ? `<div class="suit-set suit-any" style="--n:${4 - n}"><div class="suit-row">${"<i></i>".repeat(4 - n)}</div>${n ? "정해 둔 것 없음" : "정해 둔 세트 없음"}</div>` : ""}<div class="suit-set suit-exo" style="--n:1"><div class="suit-row">${ex ? img(D.items[ex.h][1], 60) : "<i></i>"}</div>경이</div></div>` +
      (fit ? `<a class="bd-outfit" href="../armor/${esc(fit)}">이 구성으로 세트 맞추기 →</a>` : "");
  };
  const exoticUrl = (x) => "../exotic-armor/#a=" + x.h + (x.sp?.length ? "&l=" + x.sp[0] + "&r=" + x.sp[1] : "");
  const exotic = (b) =>
    b.ex.map((x, i) => `<li class="wpn exo">${img(D.items[x.h][1], 60)}<div><button type="button" class="it-name" data-tip="${x.h}" aria-expanded="false">${esc(name(x.h))}</button><small>${i ? "대신 쓸 것" : "경이 방어구"} · <a href="${esc(exoticUrl(x))}" aria-label="${esc(name(x.h))} 도감 보기">도감 보기</a></small>${
      x.sp?.length ? `<p class="wpn-pk">${x.sp.map((h) => tipBtn(h, 26)).join("")}</p>` : ""}${x.w ? `<p>${esc(x.w)}</p>` : ""}</div></li>`).join("");
  const stats = (b) => b.st.length ? `<ul class="bd-st" aria-label="능력치 목표">${b.st.map(([i, v]) => `<li>${img(D.stats[i][2], 22)}${D.stats[i][1]} <b>${v}</b></li>`).join("")}</ul>` : "";
  const dimUrl = (b) => {
    const [subHash, , , ab, as, fr] = D.sub[`${b.c}.${b.el}`];
    const so = {};
    [b.ab[0], b.ab[1], b.sup, b.ab[2], b.ab[3]].forEach((h, i) => h && (so[ab[i]] = h));
    b.as.forEach((h, i) => (so[as[i]] = h));
    b.fr.forEach((h, i) => (so[fr[i]] = h));
    const worn = b.w.filter((w, i, all) => !spare(w, i, all)).map((w) => ({ id: "0", hash: w.h }));
    const loadout = {
      id: b.id,
      name: b.n,
      classType: b.c,
      notes: `${b.one}\n${location.origin}${location.pathname}#b=${b.id}`,
      equipped: [
        { id: "0", hash: subHash, socketOverrides: so },
        ...worn,
        ...(b.ex[0] ? [{ id: "0", hash: b.ex[0].h }] : []),
        ...(b.art ? [{ id: "0", hash: b.art.h, socketOverrides: b.art.pk }] : []),
      ],
      unequipped: [],
      parameters: {
        mods: b.mods.flat(),
        ...(b.set.length && { setBonuses: Object.fromEntries(b.set.map((s) => [s[0], s[1]])) }),
        ...(b.ex[0] && { exoticArmorHash: b.ex[0].h }),
        ...(b.st.length && { statConstraints: b.st.map(([i, v]) => ({ statHash: D.stats[i][0], minStat: v })) }),
      },
    };
    return `https://app.destinyitemmanager.com/loadouts?loadout=${encodeURIComponent(JSON.stringify(loadout))}`;
  };
  const detail = (b) => {
    const [en, n] = el(b);
    const abil = ["직업 능력", "이동", "근접 공격", "수류탄"];
    const post = (s, i) => `<li><a href="${POST}${s.no}" target="_blank" rel="noopener noreferrer">${esc(s.t)}</a><small>${esc(s.by)}, ${s.at}, 추천 ${s.up}</small>${i ? (s.d ? `<p>${esc(s.d)}</p>` : "") : "<p>이 화면의 구성이 나온 글</p>"}</li>`;
    // 글에 없는 능력은 칸을 당기지 않고 제자리에 그렇다고 적는다
    const slot = (h, label, cls = "") => (h ? `<li${cls}>${tipBtn(h, 60, label)}</li>` : `<li class="bd-empty"><small>${label}</small><span>글에 없음</span></li>`);
    return `<div class="bd" data-el="${n}">
      <header class="bd-head">${img(b.pic, 84)}
        <div><div class="wp-name"><h2>${esc(b.n)}</h2><div class="bd-act">${D2Site.pin("b/" + b.id, b.n)}${D2Site.share("#b=" + b.id, b.n)}<a class="vbtn" href="${esc(dimUrl(b))}" target="_blank" rel="noopener noreferrer">DIM으로 열기</a></div></div><p class="bd-sub"><span class="el">${elIcon(b.el, 22)}${en} ${CLASSES[b.c]}</span>${b.use.map((u) => `<span class="mark${u === "PvP" ? " mark-pvp" : ""}">${esc(u)}</span>`).join("")}${
          b.al.length ? `<span class="bd-al">갤러리에서는 ${b.al.map((a) => `‘${esc(a)}’`).join(", ")}</span>` : ""}</p></div>
      </header>
      <div class="bd-top">
        <section class="bd-how" aria-labelledby="h-how"><p class="bd-one">${esc(b.one)}</p>
          <h3 id="h-how">굴리는 순서</h3><ol>${b.loop.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
          ${b.good || b.bad ? `<dl>${b.good ? `<div><dt>강점</dt><dd>${esc(b.good)}</dd></div>` : ""}${b.bad ? `<div class="is-bad"><dt>약점</dt><dd>${esc(b.bad)}</dd></div>` : ""}</dl>` : ""}
          ${b.note ? `<p class="bd-note">${esc(b.note)}</p>` : ""}</section>
        <section class="bd-gear" aria-labelledby="h-gear"><h3 id="h-gear">장비</h3>${armor(b)}
          <div class="bd-gear-cols"><div><ul>${exotic(b)}</ul>${stats(b)}</div><ul>${b.w.map(weapon).join("") || '<li class="bd-empty">무기는 글에 정해져 있지 않습니다.</li>'}</ul></div></section>
      </div>
      <section class="bd-subc" aria-labelledby="h-sub"><h3 id="h-sub">하위직업</h3>
        <ul class="bd-ab">${slot(b.sup, "궁극기", ' class="is-sup"')}${abil.map((label, i) => slot(b.ab[i], label)).join("")}</ul>
        <div class="bd-ef"><div><h4>상</h4><ul>${b.as.map((h) => card(h)).join("")}</ul></div><div><h4>조각</h4><ul class="is-fr">${b.fr.map((h) => card(h)).join("") || '<li class="bd-empty">조각은 글에 없습니다.</li>'}</ul></div></div></section>
      <div class="bd-low"><section aria-labelledby="h-mod"><h3 id="h-mod">방어구 개조 부품</h3>${b.mods.some((m) => m.length) ? `<ul class="bd-mod">${b.mods.map((m, i) => `<li><h4>${PARTS[i]}</h4>${m.map((h) => tipBtn(h, 40)).join("") || "<p>글에 없음</p>"}</li>`).join("")}</ul>` : '<p class="bd-empty">개조 부품은 글에 없습니다.</p>'}</section>
        <section aria-labelledby="h-art"><h3 id="h-art">유물${b.art ? ` <span>${esc(name(b.art.h))}</span>` : ""}</h3>${b.art ? `<div class="bd-art">${img(D.items[b.art.h][1], 60)}<div>${Object.values(b.art.pk).map((h) => tipBtn(h, 40)).join("") || '<p class="bd-empty">특성은 글에 없습니다.</p>'}</div></div>` : '<p class="bd-empty">유물은 글에 없습니다.</p>'}</section></div>
      <section class="bd-src" aria-labelledby="h-src"><h3 id="h-src">원문${b.src.length > 1 ? "과 변형" : ""}</h3>${b.dt ? `<p class="bd-dt">확인 못 한 점: ${esc(b.dt)}</p>` : ""}<ul>${b.src.map(post).join("")}</ul></section>
    </div>`;
  };
  const helpContent = () => {
    const t = $("help-template").content.cloneNode(true);
    t.querySelector("[data-ver]").textContent = D.ver;
    return t;
  };
  const help = () => {
    $("detail").replaceChildren(helpContent());
    document.title = "빌드 목록 | 데스티니 가디언즈";
  };
  let shown = null;
  const drawDetail = () => {
    if (shown === S.b) return;
    shown = S.b;
    const b = byId.get(S.b);
    if (!b) return help();
    $("detail").innerHTML = detail(b);
    D2Site.swap($("detail"), b.id);
    $("detail").scrollTop = 0;
    document.title = `${b.n} | 빌드 목록 | 데스티니 가디언즈`;
  };
  // push: 빌드를 고를 때만 뒤로 가기에 남긴다
  const go = (patch, push = false) => {
    S = { ...S, ...patch };
    const rows = drawList();
    if (!rows.length) {
      S.b = "";
    } else if (!rows.some((b) => b.id === S.b)) {
      S.b = rows[0].id;
      drawList();
    }
    history[push ? "pushState" : "replaceState"](null, "", toUrl(S));
    if (rows.length) {
      drawDetail();
      D2Site.revealRow($("list"));
    }
    else {
      shown = null;
      document.title = "검색 결과 없음 | 빌드 목록 | 데스티니 가디언즈";
      $("detail").innerHTML = '<p class="bld-none">검색어나 직업·원소·쓰임 조건을 바꿔 보세요.</p>';
    }
  };

  /* ── 설명 풍선 ───────────────────────────────────────────── */
  const tip = $("tip");
  let hold;
  const tipHtml = (t) => {
    if (t.dataset.perk) {
      const [h, i] = t.dataset.perk.split(".");
      const [n, , d] = byId.get(S.b).w.find((w) => String(w.h) === h).pk[i];
      return `<strong>${esc(n)}</strong><p>${esc(d)}</p>`;
    }
    const [n, , d] = D.items[t.dataset.tip];
    return `<strong>${esc(n)}</strong><p>${esc(d)}</p>`;
  };
  let owner;
  const openTip = (t) => {
    if (!t.isConnected) return;
    owner?.setAttribute("aria-expanded", "false");
    owner = t;
    tip.innerHTML = tipHtml(t);
    t.after(tip); // 화면 낭독기가 단추 바로 다음에 읽도록 옆으로 옮긴다
    tip.showPopover();
    t.setAttribute("aria-expanded", "true");
    const r = t.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const top = r.bottom + 8 + height < innerHeight ? r.bottom + 8 : Math.max(8, r.top - 8 - height);
    const left = Math.min(Math.max(8, r.left), innerWidth - width - 8);
    tip.style.inset = `calc(${top}px / var(--page-scale)) auto auto calc(${left}px / var(--page-scale))`;
  };
  const closeTip = () => tip.matches(":popover-open") && tip.hidePopover();
  tip.addEventListener("toggle", (ev) => ev.newState === "closed" && owner?.setAttribute("aria-expanded", "false"));
  const TIPS = "[data-tip],[data-perk]";
  document.addEventListener("pointerover", (ev) => {
    if (ev.pointerType !== "mouse") return;
    const t = ev.target.closest(TIPS);
    clearTimeout(hold);
    if (t) hold = setTimeout(openTip, 140, t);
    else if (!ev.target.closest("#tip")) hold = setTimeout(closeTip, 260);
  });
  // 키보드로 연 풍선은 포커스가 다른 단추로 가면 닫는다. 풍선 안 글자를 끌어 고를 때와 다른 창(게임)으로 넘어갈 때는 그대로 둔다
  $("detail").addEventListener("focusout", (ev) => ev.target === owner && document.hasFocus() && !tip.matches(":hover") && closeTip());
  $("detail").addEventListener("scroll", closeTip, { passive: true });
  window.addEventListener("scroll", closeTip, { passive: true });

  /* ── 조작 ────────────────────────────────────────────────── */
  document.querySelector(".skip-link").addEventListener("click", ev => {
    ev.preventDefault();
    $("detail").focus();
  });
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest(`[data-b],[data-f],[data-reset],[data-help],${TIPS}`);
    if (!t) return;
    const d = t.dataset;
    if (d.b) {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      go({ b: d.b }, d.b !== S.b);
      const narrow = matchMedia("(max-width: 774px)").matches;
      if (narrow) $("detail").scrollIntoView({ block: "start" });
      // 키보드로 골랐으면(detail 0) 두 칸 배치에서도 상세로 옮겨 바로 내려 읽게 한다
      if (narrow || ev.detail === 0) $("detail").focus({ preventScroll: true });
      else document.querySelector(`[data-b="${d.b}"]`).focus({ preventScroll: true });
    } else if (d.f) {
      const v = S[d.f] === d.v ? DEFAULTS[d.f] : d.v;
      go({ [d.f]: v });
      if (d.f === "c") {
        try {
          if (v) localStorage.setItem("d2_armor_class", CLASSES[v]);
        } catch { /* 저장하지 못해도 지금 화면은 바뀐다 */ }
      }
      document.querySelector(`.fchip[data-f="${d.f}"][data-v="${v}"]`)?.focus({ preventScroll: true });
    } else if ("help" in d) D2Site.showHelp(helpContent());
    else if ("reset" in d) {
      go({ el: "", u: "", q: "" });
      $("q").focus();
    } else {
      clearTimeout(hold);
      if (owner === t && tip.matches(":popover-open")) closeTip();
      else openTip(t);
    }
  });
  $("q").addEventListener("input", () => go({ q: $("q").value }));
  $("q").addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowDown" && ev.key !== "Enter") return;
    const first = document.querySelector("[data-b]");
    if (!first || ev.isComposing) return;
    ev.preventDefault();
    // Enter는 첫 줄을 누른 것과 같다. 초점이 상세로 가서 바로 내려 읽는다
    if (ev.key === "Enter") first.click();
    else document.querySelector("[data-b][aria-current]").focus();
  });
  $("list").addEventListener("keydown", (ev) => {
    // →: 줄에서 상세로 건너간다. Alt+→(앞으로 가기) 같은 조합은 그대로 둔다
    if (ev.key === "ArrowRight" && !(ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) && document.activeElement.matches("[data-b]")) {
      ev.preventDefault();
      return void $("detail").focus();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    const all = [...document.querySelectorAll("[data-b]")];
    const at = all.indexOf(document.activeElement);
    if (at < 0) return;
    ev.preventDefault();
    if (at + step < 0) return void $("q").focus();
    all[Math.min(at + step, all.length - 1)].focus();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "/" || ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey ||
        document.querySelector("dialog[open]") || document.activeElement.matches("input")) return;
    ev.preventDefault();
    $("q").focus();
  });
  addEventListener("popstate", () => {
    S = readHash();
    go({});
  });

  go({});
})();
