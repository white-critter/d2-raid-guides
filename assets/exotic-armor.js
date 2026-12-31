/* 경이 방어구 도감. 장비와 두 특성은 매니페스트 번호로 공유한다. */
(() => {
  "use strict";
  const D = window.D2_EXOTIC_ARMOR;
  const $ = (id) => document.getElementById(id);
  if (!D || !window.D2Site) {
    $("item-title").textContent = "경이 방어구 도감을 불러오지 못했습니다. 새로고침해 보세요.";
    document.documentElement.classList.add("load-failed");
    return;
  }
  const { buildExotics: builds = {}, exoticQuests: quests = {}, exoticWeapons: weapons = {} } = window.D2_LINKS || {};
  if (!window.D2_LINKS) {
    document.querySelector('[data-filter="build"]').remove();
    document.querySelector('#sort [data-sort="builds"]').disabled = true;
  }
  const CDN = "https://www.bungie.net/common/destiny2_content/";
  const CLASS_KEY = "d2_armor_class";
  const FAV_KEY = "d2_exotic_armor_favorites_v1";
  const PAIR_KEY = "d2_exotic_armor_pairs_v1";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const img = (file, size, lazy = false) =>
    `<img width="${size}" height="${size}" alt="" src="${CDN}icons/${esc(file)}"${lazy ? ' loading="lazy"' : ""} decoding="async" />`;
  const photo = (a) => `${CDN}screenshots/${a.h}.jpg`;
  const byId = new Map(D.items.map((a) => [a.h, a]));
  const uses = { 근접: "근접 공격", 직업: "직업 능력" };
  const slots = ["머리", "팔", "가슴", "다리", "직업 아이템"];
  const typeName = (a) => a.cols ? a.slot : D.classes[a.c] + " · " + a.slot;
  const sources = {
    world: "경이 엔그램", focus: "마스터 라훌", shadow: "섀도우킵 캠페인",
    edge: "운명의 경계 캠페인", renegades: "저항자 캠페인", dual: "두 개의 운명",
  };
  const qty = (a) => Object.keys(builds[a.h] || {}).length;
  const { norm, initials: cho, shortSpirit, terms: wordsFor } = D2Site;
  const keys = (parts) => {
    const text = norm(parts.filter(Boolean).join("|"));
    return [text, cho(text)];
  };
  const aliases = new Map();
  const names = new Map();
  const effects = new Map();
  const scenarios = new Map();
  const topics = new Map();
  const spirits = new Map(Object.entries(D.spirits).map(([id, p]) => [Number(id),
    { names: [norm(p.n), norm(p.en), norm(shortSpirit(p.n))], text: keys([p.n, p.en]), info: keys([p.d, p.tip]) }]));
  const pairAliases = new Map();
  for (const a of D.items) {
    const perks = a.cols ? a.cols.flat().map((id) => D.spirits[id]) : a.aeon ? D.aeon : [a.perk];
    names.set(a, keys([a.n, a.en]));
    aliases.set(a, keys(perks.flatMap((p) => [p.n, p.en, ...(p.effects || []).map(([n]) => n)])));
    if (a.cols) {
      const pairs = new Map();
      for (const l of a.cols[0]) for (const r of a.cols[1]) {
        for (const left of spirits.get(l).names) for (const right of spirits.get(r).names) {
          pairs.set(left + right, [l, r]);
          pairs.set(right + left, [l, r]);
        }
      }
      pairAliases.set(a, pairs);
    }
    const plans = (a.picks || []).flatMap((p) => {
      const titles = [p.n, ...p.kit, D.classes[a.c] + p.n, a.n + p.n,
        ...D2Site.situationTerms(D.roles, p.roles, D.classes[a.c])];
      const lines = [...titles, p.when, p.play, p.caution];
      topics.set(p, keys(titles));
      scenarios.set(p, keys(lines));
      return lines;
    });
    effects.set(a, keys([a.n, a.en, D.classes[a.c], a.slot, slots[a.s], sources[a.source], quests[a.h], ...plans,
      a.cols && "정신 조합 추천|추천 조합|프리즘",
      ...a.uses.map((u) => uses[u] || u), a.one, ...(a.tips || []),
      ...perks.flatMap((p) => [p.n, p.en, p.d, p.tip, ...(p.effects || []).flat(), ...(p.tips || [])])]));
  }
  const contains = (pair, q) => pair[/^[ㄱ-ㅎ]+$/.test(q) ? 1 : 0].includes(q);
  function pairQuery(a, q) {
    return q.replace(norm(D.classes[a.c]), "").replace(norm(a.n), "");
  }
  function suggested(a, q) {
    if (!q) return;
    const words = wordsFor(state.q).filter((w) => ![a.n, D.classes[a.c], "정신", "추천", "조합", "프리즘"].includes(w));
    return a.picks.find((p) => contains(topics.get(p), q)) ||
      (words.length && a.picks.find((p) => words.every((w) => contains(topics.get(p), w)))) ||
      a.picks.find((p) => contains(scenarios.get(p), q));
  }
  function score(a, q, words) {
    if (!q) return 1;
    const name = names.get(a);
    if (name.some((s) => s.split("|").includes(q))) return 5;
    if (contains(name, q)) return 4;
    if (a.cols && (pairAliases.get(a).has(pairQuery(a, q)) || a.picks.some(p => norm(p.n) === q))) return 4;
    if (contains(aliases.get(a), q) || (a.cols && suggested(a, q))) return 3;
    if (contains(effects.get(a), q)) return 2;
    return words.length > 1 && words.every((w) => contains(effects.get(a), w)) ? 1 : 0;
  }

  function readFavorites() {
    try {
      const ids = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      return new Set(ids.filter((id) => byId.has(id)));
    } catch {
      return new Set();
    }
  }
  let favorites = readFavorites();
  function readPairs() {
    const pairs = new Set();
    try {
      const values = JSON.parse(localStorage.getItem(PAIR_KEY) || "[]");
      if (Array.isArray(values)) {
        for (const s of values) {
          if (typeof s !== "string" || !/^\d+,\d+,\d+$/.test(s)) continue;
          const [h, l, r] = s.split(",").map(Number);
          const cols = byId.get(h)?.cols;
          if (cols && cols[0].includes(l) && cols[1].includes(r)) pairs.add([h, l, r].join(","));
        }
      }
    } catch { /* 저장이 차단된 경우 현재 탭에서 사용 */ }
    return pairs;
  }
  let savedPairs = readPairs();
  const judge = window.D2ClassJudge;
  function readOwned() {
    if (document.prerendering) return null;
    try {
      return judge?.owned(JSON.parse(localStorage.getItem(judge.KEY)), D);
    } catch { return null; }
  }
  let owned = readOwned();
  const initial = { c: "", s: "", u: "", q: "", sort: "", build: false, fav: false, a: 0, l: 0, r: 0 };
  function fromURL() {
    const p = new URLSearchParams(location.hash.slice(1));
    const s = { ...initial };
    s.q = p.get("q") ?? new URLSearchParams(location.search).get("q") ?? "";
    for (const k of ["a", "l", "r"]) s[k] = Number(p.get(k)) || 0;
    if (/^[0-2]$/.test(p.get("c"))) s.c = p.get("c");
    if (/^[0-4]$/.test(p.get("s"))) s.s = p.get("s");
    if (D.uses.includes(p.get("u"))) s.u = p.get("u");
    if (["name", "new", "builds"].includes(p.get("sort"))) s.sort = p.get("sort");
    s.fav = p.get("fav") === "1";
    s.build = !!window.D2_LINKS && p.get("build") === "1";
    // 공유받은 장비·검색·부위는 마지막으로 고른 직업에 가리지 않는다.
    if (!location.hash && !location.search) {
      try {
        const i = D.classes.indexOf(localStorage.getItem(CLASS_KEY));
        if (i >= 0) s.c = String(i);
      } catch { /* 저장이 차단돼도 도감은 사용 가능 */ }
    }
    return s;
  }
  let state = fromURL();
  let selected;
  function url(s) {
    const p = new URLSearchParams();
    for (const k of ["a", "l", "r", "c", "s", "u", "q", "sort", "build", "fav"]) {
      if (s[k]) p.set(k, s[k] === true ? "1" : s[k]);
    }
    return "#" + (p.toString() || "c=all");
  }
  function syncURL(push = false) {
    const address = location.pathname + url(state);
    if (address !== location.pathname + location.search + location.hash) {
      history[push ? "pushState" : "replaceState"](null, "", address);
    }
  }

  // 좌우 칸마다 실제 가능한 특성만 선택한다. 검색으로 찾은 정신을 우선해 보여 준다.
  function pairFor(a, l, r) {
    if (!a.cols) return { l: 0, r: 0 };
    const q = norm(state.q);
    const search = pairQuery(a, q);
    const fullPair = pairAliases.get(a).get(search);
    const scenario = suggested(a, q);
    const named = a.cols.map((col, i) => {
      const picked = [l, r][i];
      if (col.includes(picked)) return picked;
      if (fullPair) return fullPair[i];
      if (!search || search === "정신") return;
      const exact = col.find(id => spirits.get(id).names.includes(search));
      if (exact || scenario) return exact;
      return col.find(id => spirits.get(id).names.some(name => name.length > 2 && search.includes(name))) ||
        col.find(id => contains(spirits.get(id).text, search));
    });
    // 한 정신만 지정한 주소에서는 그 정신이 들어가는 추천을 먼저 제시한다.
    const compatible = named.some(Boolean) ? a.picks.find(p => named.every((h, i) => !h || h === p.pair[i])) : undefined;
    const [left, right] = a.cols.map((col, i) => named[i] || compatible?.pair[i] || scenario?.pair[i] ||
      (search && col.find(id => contains(spirits.get(id).info, search))) ||
      col.find((id) => D.spirits[id].uses.includes(state.u)) || a.picks[0].pair[i]);
    return { l: left, r: right };
  }
  function results() {
    const q = norm(state.q);
    const words = wordsFor(state.q);
    const ranks = new Map();
    const counts = [0, 0, 0];
    const items = D.items.filter((a) => {
      if ((state.s && a.s !== Number(state.s)) || (state.u && !a.uses.includes(state.u))
          || (state.build && !builds[a.h]) || (state.fav && !favorites.has(a.h))) return false;
      const rank = score(a, q, words);
      if (!rank) return false;
      counts[a.c]++;
      ranks.set(a, rank);
      return !state.c || a.c === Number(state.c);
    });
    items.sort((a, b) => ranks.get(b) - ranks.get(a) ||
      (state.sort === "new" ? b.season - a.season : state.sort === "builds" ? qty(b) - qty(a) :
        state.sort === "name" ? 0 : a.s - b.s) || a.n.localeCompare(b.n, "ko"));
    return { items, counts };
  }

  function filterButtons(k, labels) {
    return ["전체", ...labels].map((label, i) =>
      `<button type="button" class="fchip" data-filter="${k}" data-value="${!i ? "" : k === "u" ? label : i - 1}">
        ${esc(uses[label] || label)}${k === "c" ? "<b></b>" : ""}</button>`).join("");
  }
  function favoriteName(a) {
    const star = '<span class="ea-saved" aria-hidden="true">★</span> <span class="visually-hidden">즐겨찾기 </span>';
    return (favorites.has(a.h) ? star : "") + esc(a.n);
  }
  function listRow(a) {
    const count = qty(a);
    const link = url({ ...state, a: a.h, ...pairFor(a) });
    return `<li><a class="dex-item" href="${esc(link)}" data-a="${a.h}" tabindex="${selected === a ? 0 : -1}"${selected === a ? ' aria-current="true"' : ""}>
      ${img(a.ic, 48, true)}<strong>${favoriteName(a)}</strong>
      <small>${typeName(a)}</small>${count ? `<span class="ea-tally">빌드 ${count}</span>` : ""}</a></li>`;
  }
  let timer;
  function announce(text) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!document.querySelector("dialog[open]")) $("status").textContent = text;
    }, 230);
  }
  let picksInList = false;
  function render() {
    const { items, counts } = results();
    picksInList = items.length > 0 && items.every(a => a.cols);
    document.querySelector(".dex-list-wrap > .ea-picks")?.remove();
    const total = counts.reduce((sum, n) => sum + n, 0);
    for (const b of document.querySelectorAll(".fchip[data-filter]")) {
      const { filter: k, value } = b.dataset;
      b.setAttribute("aria-pressed", value === undefined ? state[k] : state[k] === value);
      if (k === "c") b.querySelector("b").textContent = value ? counts[value] : total;
    }
    for (const b of $("sort").children) b.setAttribute("aria-pressed", b.dataset.sort === state.sort);
    if ($("q").value !== state.q) $("q").value = state.q;
    $("count").innerHTML = `방어구 <b>${items.length}</b>종`;
    announce(`검색 결과 ${items.length}종`);
    const current = byId.get(state.a);
    // 직업 아이템만 남으면 마지막으로 고른 직업의 것부터 연다. 목록과 검색 순위는 그대로 둔다.
    let mine;
    if (picksInList && !state.q) {
      try {
        const job = localStorage.getItem(CLASS_KEY);
        mine = items.find(a => D.classes[a.c] === job);
      } catch { /* 저장이 차단되면 첫 행 */ }
    }
    selected = current && items.includes(current) ? current : mine || items[0];
    if (selected) {
      if (state.a !== selected.h) state.l = state.r = 0;
      Object.assign(state, { a: selected.h }, pairFor(selected, state.l, state.r));
      $("list").innerHTML = items.map(listRow).join("");
      const row = $("list").querySelector("[aria-current]");
      row.href = url(state);
      reveal(row);
      if (document.fonts.status === "loading") {
        const scroll = $("list").scrollTop;
        document.fonts.ready.then(() => {
          if (row.isConnected && row.hasAttribute("aria-current") && $("list").scrollTop === scroll) reveal(row);
        });
      }
      detail();
    } else {
      state.a = state.l = state.r = 0;
      const other = total ? `<button type="button" class="link-btn" data-filter="c" data-value="">다른 직업에서 ${total}종 보기</button>` : "";
      $("list").innerHTML = `<li class="ea-none">조건에 맞는 방어구가 없습니다.${other}</li>`;
      const hint = state.fav && !favorites.size ? "장비를 열고 별을 눌러 여기에 저장하세요." : "검색어나 부위, 쓰임을 바꿔 보세요.";
      $("detail").innerHTML = `<div class="ea-none"><h2 id="item-title">${state.fav && !favorites.size ? "즐겨찾기가 비어 있습니다" : "검색 결과가 없습니다"}</h2>
        <p>${hint}</p><button type="button" class="link-btn" data-reset>거르기·검색 모두 지우기</button></div>`;
      document.title = "검색 결과 없음 | 경이 방어구 도감 | 데스티니 가디언즈";
    }
  }
  function reveal(link) {
    const list = $("list");
    const row = link.parentElement;
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }

  const highlight = (text) => esc(text).replace(/\d[\d,]*(?:\.\d+)?(?:~\d+(?:\.\d+)?)?(?:%포인트|%|초|m|중첩|단계|회|개|명|배|발|마리)/g, "<b>$&</b>");
  function tips(list, names = []) {
    return '<ul class="ea-tips">' + list.map((line) => {
      let html = highlight(line);
      for (const name of names) {
        if (!weapons[name]) continue;
        html = html.replace(esc(name), () => `<a href="../weapons/#w=${weapons[name]}">${esc(name)}</a>`);
      }
      return `<li>${html}</li>`;
    }).join("") + "</ul>";
  }
  const label = (a) => a.aeon ? "영겁의 교단" : a.cols ? "프리즘 전용" : a.uses.map((u) => uses[u] || u).join(" · ");
  function header(a) {
    const saved = favorites.has(a.h);
    return `<header class="ea-hero${a.cols ? " ea-class-hero" : ""}">
      <button type="button" class="ea-photo" data-photo aria-haspopup="dialog" aria-label="${esc(a.n)} 착용 모습 크게 보기">
        <img src="${photo(a)}" width="1920" height="1080" alt="${esc(a.n)} 착용 모습" fetchpriority="high" />
        <span><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/></svg>크게 보기</span>
      </button>
      <div class="ea-caption">
        <p class="ea-meta">${typeName(a)}<span>${label(a)}</span></p>
        <h2 id="item-title">${esc(a.n)}</h2>
        <p class="ea-one">${a.cols ? ownedLink() : esc(a.one)}</p>
        <div class="ea-actions">
          <button type="button" class="site-pin" data-save aria-label="${esc(a.n)} 즐겨찾기" title="즐겨찾기" aria-pressed="${saved}"></button>
          <button type="button" class="site-share" data-copy>링크 복사</button>
          <a id="ea-fit" class="vbtn" href="../armor/${esc(D2Site.outfit(a.c, a.h, [state.l, state.r]))}">세트 맞추기</a>
        </div>
      </div>
    </header>`;
  }

  function effect(a) {
    const p = a.perk;
    return `<section class="ea-effect" aria-labelledby="perk-title">
      <div class="ea-kind">${img(p.ic, 62)}<div><p>고유 특성</p><h3 id="perk-title">${esc(p.n)}</h3></div></div>
      <p class="ea-desc">${esc(p.d)}</p>
      <h4>효과와 수치</h4>${tips(a.tips, a.weapons)}
    </section>`;
  }
  function aeon() {
    return `<section class="ea-effect" aria-labelledby="perk-title">
      <h3 id="perk-title">종파별 효과</h3>
      ${D.aeon.map((p) => `<section class="ea-sect"><h4>${img(p.ic, 40)}${esc(p.n)}</h4>
        ${tips(p.tips)}
        <details><summary>게임 내 설명</summary>${p.effects.map(([n, text]) => `<p><strong>${esc(n)}</strong> ${esc(text)}</p>`).join("")}</details>
      </section>`).join("")}
    </section>`;
  }
  function spiritInfo(id) {
    const p = D.spirits[id];
    return `<h4>${esc(p.n)}</h4><p>${esc(p.d)}</p><p class="ea-value">${highlight(p.tip)}</p>`;
  }
  const matchesPair = (pair) => pair[0] === state.l && pair[1] === state.r;
  const pairName = (pair) => pair.map((n) => D.spirits[n].n).join(" + ");
  const pairKey = () => [selected.h, state.l, state.r].join(",");
  function ownedLink() {
    if (!owned) return '두 정신을 고르거나 <a href="./mine/">DIM으로 내 조합을 확인하세요.</a>';
    const count = owned.get(pairKey());
    if (!count) return '최근 DIM 목록에서 확인되지 않은 조합입니다. <a href="./mine/">내 목록 보기</a>';
    // 도감에 공개된 특성 번호만 잇고 개인 장비 번호·판정은 주소에 넣지 않는다.
    return `최근 DIM 목록에 ${count}개 · <a href="./mine/#a=${selected.h}&amp;l=${state.l}&amp;r=${state.r}">이 조합 판정 보기</a>`;
  }
  function syncOwned() {
    if (!selected?.cols) return;
    $("detail").querySelector(".ea-one").innerHTML = ownedLink();
    for (const button of document.querySelectorAll(".ea-pick-list [data-pair]")) {
      const count = owned?.get(selected.h + "," + button.dataset.pair);
      const suffix = count ? "보유 " + count + "개" : "";
      const title = button.querySelector("strong");
      title.querySelector(".ea-owned")?.remove();
      button.setAttribute("aria-label", [title.textContent, button.title, suffix].filter(Boolean).join(" "));
      if (count) title.insertAdjacentHTML("beforeend", `<small class="ea-owned">${suffix}</small>`);
    }
  }

  function recommendations(a) {
    const heading = picksInList ? "h2" : "h3";
    return `<section class="ea-picks" aria-labelledby="pick-title">
      <div class="ea-picks-head">
        <${heading} id="pick-title">상황별 추천 <small>${a.picks.length}가지</small></${heading}>
        <button type="button" id="open-compare" aria-haspopup="dialog">세 직업 비교</button>
      </div>
      <div class="ea-pick-list">${a.picks.map((p) => {
        const name = esc(pairName(p.pair));
        return `<button type="button" data-pair="${p.pair}" aria-pressed="${matchesPair(p.pair)}"
          title="${name}" aria-label="${esc(p.n)} ${name}"><strong>${esc(p.n)}</strong> <span>${name}</span></button>`;
      }).join("")}</div>
    </section>`;
  }
  const compare = $("ea-compare");
  $("compare-modes").innerHTML = Object.entries(D.roles).map(([key, [label]]) =>
    `<button type="button" class="fchip" data-mode="${key}">${esc(label)}</button>`).join("");
  function showComparison(mode) {
    if (!Object.hasOwn(D.roles, mode)) return;
    const title = D.roles[mode][0];
    const buttons = $("compare-modes").querySelectorAll("button");
    for (const el of buttons) el.setAttribute("aria-pressed", String(el.dataset.mode === mode));
    $("compare-actions").innerHTML = D2Site.share("#s=4&compare=" + mode, title, "비교 링크 복사");
    $("compare-grid").innerHTML = D.items.filter(a => a.cols).map(a => {
      const cards = a.picks.filter(p => p.roles.includes(mode)).map(p => {
        const href = url({ a: a.h, s: "4", l: p.pair[0], r: p.pair[1] });
        return `<a href="${esc(href)}">
          <strong>${esc(p.n)} <span aria-hidden="true">→</span></strong>
          ${p.pair.map(id => `<span class="ea-spirit">${img(D.spirits[id].ic, 32)}${esc(D.spirits[id].n)}</span>`).join("")}
          <span class="ea-when">${esc(p.when)}</span>
          <span class="ea-kit">${p.kit.map(esc).join(" · ")}</span>
        </a>`;
      });
      return `<section><h3>${img(a.ic, 48)}${esc(D.classes[a.c])} <small>${esc(a.n)}</small></h3>${cards.join("")}</section>`;
    }).join("");
    if (!compare.open) {
      compare.showModal();
      $("compare-modes").querySelector('[aria-pressed="true"]').focus();
    }
    compare.scrollTop = 0;
    $("compare-status").textContent = title + " 추천 조합 " + $("compare-grid").querySelectorAll("a").length + "가지";
    const query = new URLSearchParams(location.hash.slice(1));
    query.set("compare", mode);
    history.replaceState(null, "", "#" + query);
  }
  $("compare-modes").addEventListener("click", e => {
    if (e.target.dataset.mode) showComparison(e.target.dataset.mode);
  });
  $("compare-grid").addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    compare.close();
    openPairLink(link);
  });
  function openPairLink(link) {
    history.pushState(null, "", link.hash);
    state = fromURL();
    render();
    const advice = $("ea-advice");
    advice.tabIndex = -1;
    advice.focus({ preventScroll: true });
    $("detail").querySelector(".ea-combo-head").scrollIntoView({ block: "start", behavior: "instant" });
  }
  compare.addEventListener("close", () => {
    if (compare.open) return;
    const query = new URLSearchParams(location.hash.slice(1));
    if (query.has("compare")) {
      query.delete("compare");
      history.replaceState(null, "", "#" + query);
    }
    // 주소나 뒤로 가기로 열린 창은 돌아갈 단추가 없어 포커스가 문서 맨 앞으로 빠진다.
    if (document.activeElement === document.body) ($("open-compare") || $("detail")).focus({ preventScroll: true });
  });
  function dialogFromURL() {
    if (!selected?.cols) return;
    const query = new URLSearchParams(location.hash.slice(1));
    if (query.get("stats") === "1") showRolls(query);
    else if (query.has("compare")) showComparison(query.get("compare"));
    else if (query.has("vs")) {
      const read = key => {
        const pair = query.get(key)?.split(",").map(Number);
        if (pair?.length === 2 && selected.cols.every((col, i) => col.includes(pair[i]))) return pair;
      };
      const other = read("vs");
      if (other) comparePairs(other, read("basis"));
    }
  }

  // 조건을 연달아 바꿔도 방문 기록은 한 칸만 쓴다. 결과를 선택할 때는
  // 마지막 조건을 먼저 기록해 뒤로 가면 직전에 보던 비교창으로 돌아오게 한다.
  let panelTimer;
  let panelAddress;
  function rememberPanel() {
    clearTimeout(panelTimer);
    if (panelAddress !== location.pathname + location.search + location.hash) {
      history.replaceState(null, "", panelAddress);
    }
  }
  function trackPanel(dialog, params) {
    panelAddress = location.pathname + url(state) + "&" + params;
    clearTimeout(panelTimer);
    const start = location.href;
    panelTimer = setTimeout(() => {
      if (dialog.open && location.href === start) rememberPanel();
    }, 120);
  }

  // 직업별 64개 조합을 같은 조건으로 비교한다. 다른 직업을 눌러도 조합을 고르기 전에는 도감 선택을 유지한다.
  const statsDialog = $("ea-stats");
  const statNames = ["무기", "생명력", "직업", "수류탄", "궁극기", "근접 공격"];
  const roll = (l, r) => D2Site.spiritRoll(D.spiritStats, l, r);
  const statButtons = () => [...$("stats-filter").querySelectorAll("button")];
  const classItems = D.classes.map((_, c) => D.items.find(a => a.c === c && a.cols));
  const rolls = classItems.map(a => a.cols[0].flatMap(l => a.cols[1].map(r => {
    const i = a.picks.findIndex(p => p.pair[0] === l && p.pair[1] === r);
    return { l, r, roll: roll(l, r), pick: a.picks[i], order: i < 0 ? a.picks.length : i };
  })).sort((a, b) => a.order - b.order));
  let statsClass;
  $("stats-jobs").innerHTML = D.classes.map((name, i) =>
    `<button type="button" class="fchip" data-job="${i}">${esc(name)} <b></b></button>`).join("");
  $("stats-filter").innerHTML = statNames.map(name =>
    `<button class="fchip" type="button" aria-pressed="false">${esc(name)}</button>`).join("");
  function drawRolls() {
    const chosen = statButtons().filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.textContent);
    for (const b of statButtons()) b.disabled = chosen.length === 3 && !chosen.includes(b.textContent);
    const lock = $("stats-lock").value;
    const recs = $("stats-recs").checked;
    // 고정한 정신이 다른 직업에 없으면 그 직업은 0건으로 표시한다.
    const groups = rolls.map(items => items.filter(x => (!recs || x.pick) && (!lock || x[lock] === state[lock]) &&
      chosen.every(name => x.roll.names.includes(name))));
    for (const b of $("stats-jobs").querySelectorAll("button")) {
      const job = Number(b.dataset.job);
      b.setAttribute("aria-pressed", String(statsClass === job));
      b.querySelector("b").textContent = groups[job].length;
    }
    const item = classItems[statsClass];
    const hits = groups[statsClass];
    const current = x => item === selected && x.l === state.l && x.r === state.r;
    const at = hits.findIndex(current);
    if (at > 0) hits.unshift(...hits.splice(at, 1));
    const params = new URLSearchParams({ stats: "1", job: statsClass });
    if (chosen.length) params.set("want", chosen.map(n => statNames.indexOf(n)).join(""));
    if (lock) params.set("lock", lock);
    if (recs) params.set("recs", "1");
    const address = url({ a: selected.h, s: "4", l: state.l, r: state.r }) + "&" + params;
    trackPanel(statsDialog, params);
    $("stats-actions").innerHTML = D2Site.share(address, item.n, "조건 링크 복사");
    $("stats-status").textContent = item.n + " · " + hits.length + " / 64가지";
    const list = $("stats-list");
    list.innerHTML = hits.length ? hits.map(x => {
      const selectedHere = current(x);
      const href = url({ a: item.h, s: "4", l: x.l, r: x.r });
      return `<a href="${esc(href)}" data-stat-pair="${x.l},${x.r}"${selectedHere ? ' aria-current="true"' : ""}>
        <span><strong>${esc(pairName([x.l, x.r]))}</strong>${x.pick || selectedHere ?
          `<small>${[selectedHere && "선택 중", x.pick && esc(x.pick.n)].filter(Boolean).join(" · ")}</small>` : ""}</span>
        ${D2Site.spiritSummary(x.roll)}</a>`;
    }).join("") : '<p>이 조건에 맞는 조합이 없습니다. 선택한 능력치나 고정한 정신을 하나 풀어 보세요.</p>';
    list.scrollTop = 0;
  }
  function resetRolls(query = new URLSearchParams()) {
    const want = query.get("want") || "";
    statButtons().forEach((b, i) => b.setAttribute("aria-pressed", String(/^[0-5]{1,3}$/.test(want) && want.includes(i))));
    $("stats-recs").checked = query.get("recs") === "1";
    $("stats-lock").value = ["l", "r"].includes(query.get("lock")) ? query.get("lock") : "";
    drawRolls();
  }
  function showRolls(query = new URLSearchParams()) {
    statsClass = /^[0-2]$/.test(query.get("job")) ? Number(query.get("job")) : selected.c;
    $("stats-lock").innerHTML = '<option value="">고정 안 함</option>' +
      ["l", "r"].map((key, i) => `<option value="${key}">${i ? "오른쪽" : "왼쪽"} · ${esc(D.spirits[state[key]].n)}</option>`).join("");
    statsDialog.showModal();
    resetRolls(query);
    statButtons()[0].focus();
  }
  $("stats-jobs").addEventListener("click", e => {
    const button = e.target.closest("button");
    if (!button) return;
    statsClass = Number(button.dataset.job);
    drawRolls();
  });
  statsDialog.addEventListener("close", () => {
    if (statsDialog.open) return;
    const query = new URLSearchParams(location.hash.slice(1));
    if (query.has("stats")) syncURL();
    if (document.activeElement === document.body) ($("find-stats") || $("detail")).focus({ preventScroll: true });
  });
  $("stats-filter").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
    drawRolls();
  });
  statsDialog.addEventListener("change", drawRolls);
  $("stats-reset").addEventListener("click", () => resetRolls());
  $("stats-list").addEventListener("click", e => {
    const link = e.target.closest("[data-stat-pair]");
    if (!link || e.button || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    rememberPanel();
    statsDialog.close();
    if (statsClass === selected.c) changePair(...link.dataset.statPair.split(",").map(Number), true);
    else openPairLink(link);
  });
  // 같은 직업에서의 선택은 두 조합을 동시에 바꾸며 비교한다. 도감 선택은 ‘이 조합 보기’까지 유지한다.
  const pairDialog = $("pair-compare");
  const pairColumns = $("pair-columns");
  function pairPresets(a) {
    const saved = [...savedPairs].filter(key => key.startsWith(a.h + ",")).map(key => key.split(",").slice(1).map(Number));
    const options = saved.map(pair => `<option value="${pair}">${esc(pairName(pair))}</option>`).join("");
    return '<option value="">직접 선택</option>' +
      `<optgroup label="상황별 추천">${a.picks.map(p => `<option value="${p.pair}">${esc(p.n)}</option>`).join("")}</optgroup>` +
      (saved.length ? `<optgroup label="저장한 조합">${options}</optgroup>` : "");
  }
  function comparePairs(other, basis) {
    const a = selected;
    const current = a.picks.find(p => matchesPair(p.pair));
    const alternative = current
      ? a.picks.find(p => p !== current && p.roles.includes(current.roles[0]))
      : a.picks.find(p => p.pair[0] === state.l || p.pair[1] === state.r);
    const pairs = [basis || [state.l, state.r], other || alternative.pair];
    $("pair-title").textContent = a.n + " · 두 조합 비교";
    pairColumns.innerHTML = pairs.map((pair, n) => {
      const label = n ? "비교 조합" : "기준 조합";
      return `<section aria-label="${label}">
        <h3><span>${label}</span><select data-preset aria-label="${label} 불러오기">${pairPresets(a)}</select></h3>
        <div class="pair-fields">${a.cols.map((col, i) => `<label>
          <span>${i ? "오른쪽" : "왼쪽"}</span>
          <select data-side="${i}" aria-label="${label} ${i ? "오른쪽" : "왼쪽"} 정신">${col.map(id =>
            `<option value="${id}"${pair[i] === id ? " selected" : ""}>${esc(D.spirits[id].n)}</option>`).join("")}</select>
          <span class="pair-icon"></span></label>`).join("")}</div>
        <div class="pair-values"></div>
        <div class="pair-play"></div>
        <a class="hub-back-link">이 조합 보기 →</a>
      </section>`;
    }).join("");
    drawPairComparison();
    pairDialog.showModal();
    pairColumns.lastElementChild.querySelector("select").focus({ preventScroll: true });
    pairDialog.scrollTop = 0;
  }
  function drawPairComparison() {
    const pairs = [];
    const values = [];
    for (const column of pairColumns.children) {
      const pair = [...column.querySelectorAll("[data-side]")].map(field => {
        const id = Number(field.value);
        field.nextElementSibling.innerHTML = img(D.spirits[id].ic, 34);
        return id;
      });
      const preset = column.querySelector("[data-preset]");
      preset.value = pair.join(",");
      if (preset.selectedIndex < 0) preset.value = "";
      const pick = selected.picks.find(p => p.pair.every((id, i) => id === pair[i]));
      const stats = roll(...pair);
      column.querySelector(".pair-values").innerHTML = D2Site.spiritSummary(stats);
      column.querySelector(".pair-play").innerHTML = pairAdvice(pair, pick);
      const link = column.querySelector("a");
      link.href = url({ a: selected.h, s: "4", l: pair[0], r: pair[1] });
      link.setAttribute("aria-label", pairName(pair) + " 이 조합 보기");
      pairs.push(pair);
      values.push(stats.names);
    }
    const delta = statNames.map(name => {
      const [before, after] = values.map(names => [30, 25, 20][names.indexOf(name)] || 0);
      const diff = after - before;
      return diff ? `<span>${name} <b class="${diff > 0 ? "pair-up" : "pair-down"}">${diff > 0 ? "+" : ""}${diff}</b></span>` : "";
    }).join("");
    $("pair-diff").innerHTML = pairs[0].every((id, i) => id === pairs[1][i])
      ? "두 조합이 같습니다. 한쪽의 정신을 바꿔 보세요."
      : delta ? "<strong>기준 → 비교</strong> " + delta : "두 조합의 기본 능력치는 같습니다.";
    const vs = "vs=" + pairs[1].join(",");
    const hash = pairColumns.querySelector("a").hash + "&" + vs;
    // 창을 닫으면 원래 장비로 돌아간다. 공유할 때는 비교할 두 쌍만 보낸다.
    trackPanel(pairDialog, vs + (matchesPair(pairs[0]) ? "" : "&basis=" + pairs[0].join(",")));
    $("pair-actions").innerHTML = D2Site.share(hash, selected.n, "비교 링크 복사");
  }
  pairColumns.addEventListener("change", e => {
    const preset = e.target;
    if (preset.matches("[data-preset]")) {
      if (!preset.value) {
        preset.closest("section").querySelector("[data-side]").focus();
        return;
      }
      const pair = preset.value.split(",");
      preset.closest("section").querySelectorAll("[data-side]").forEach((el, i) => { el.value = pair[i]; });
    }
    drawPairComparison();
  });
  pairColumns.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    rememberPanel();
    pairDialog.close();
    openPairLink(link);
  });
  pairDialog.addEventListener("close", () => {
    if (!pairDialog.open && new URLSearchParams(location.hash.slice(1)).has("vs")) syncURL();
    if (!pairDialog.open && document.activeElement === document.body) ($("open-pairs") || $("detail")).focus({ preventScroll: true });
  });

  function savedOptions(a) {
    const options = [];
    for (const key of savedPairs) {
      const [h, ...pair] = key.split(",").map(Number);
      if (h !== a.h) continue;
      const rec = a.picks.find((p) => p.pair.every((id, i) => id === pair[i]));
      options.push(`<option value="${pair}">${rec ? esc(rec.n) + " · " : ""}${esc(pairName(pair))}</option>`);
    }
    return `<option value="">저장한 조합 ${options.length}개</option>` + options.join("");
  }
  function pairAdvice(pair, pick) {
    const plan = pick || selected.examples?.find(p => p.pair[0] === pair[0] && p.pair[1] === pair[1]);
    const value = judge?.evaluate?.(plan);
    const grades = value ? `<dl class="ea-grades" aria-label="활동별 실전 평가">${Object.entries(value.rating).map(([mode, [grade, why]]) =>
      `<div><dt><b data-grade="${grade}">${grade}</b> ${judge.MODES[mode]} · ${judge.GRADES[grade]}</dt><dd>${esc(why)}</dd></div>`).join("")}</dl>` : "";
    if (!pick) {
      const intro = plan ? `<h4>활용 예 · ${esc(plan.n)}</h4>${grades}<p>${highlight(plan.play)}</p>` : "<h4>직접 고른 조합</h4>";
      return `${intro}<dl class="ea-play">${pair.map((id, i) =>
        `<div><dt>${i ? "오른쪽" : "왼쪽"}</dt><dd>${esc(D.spirits[id].play)}</dd></div>`).join("")}</dl>`;
    }
    return `<h4>${esc(pick.n)}</h4>${grades}<p>${esc(pick.when)}</p>
      <dl class="ea-play"><div><dt>추천 능력</dt><dd>${pick.kit.map(esc).join(" · ")}</dd></div>
        <div><dt>운용</dt><dd>${highlight(pick.play)}</dd></div>
        <div class="ea-caution"><dt>주의</dt><dd>${highlight(pick.caution)}</dd></div></dl>`;
  }
  function advice(a) {
    const pick = a.picks.find((p) => matchesPair(p.pair));
    const links = Object.entries(builds[a.h] || {}).filter(([, b]) => b.pairs.some(matchesPair))
      .map(([id, b]) => `<a href="../builds/#b=${esc(id)}&amp;c=${a.c}">${esc(b.n)} →</a>`).join(" ");
    const similar = pick ? [] : a.picks.filter(({ pair }) => pair[0] === state.l || pair[1] === state.r);
    return `${pairAdvice([state.l, state.r], pick)}
      ${similar.length ? `<div class="ea-similar"><strong>한 칸만 바꿔 보기</strong>${similar.map(({ n, pair }) =>
        `<button type="button" data-pair="${pair}" title="${esc(pairName(pair))}" aria-label="${esc(n)} · ${esc(pairName(pair))}">${esc(n)}</button>`).join("")}</div>` : ""}
      ${links ? `<p class="ea-exact">같은 조합의 빌드 ${links}</p>` : ""}`;
  }
  function combo(a) {
    return `<section class="ea-effect" aria-labelledby="perk-title">
      <div class="ea-combo-head">
        <h3 id="perk-title">정신 조합 <small>8 × 8 · 64가지</small></h3>
        <div class="ea-pair-tools">
          <button type="button" id="save-pair" aria-pressed="${savedPairs.has(pairKey())}">조합 저장</button>
          <select id="saved-pairs" aria-label="${esc(a.n)}에 저장한 조합 불러오기">${savedOptions(a)}</select>
        </div>
      </div>
      <p class="ea-explain"><span id="pair-notice" role="status"></span><span>실제 정신은 획득할 때 정해집니다. 각 칸에서 하나씩 골라 비교하세요.</span></p>
      <div class="ea-pair">${a.cols.map((col, i) => {
        const side = i ? "r" : "l";
        const id = state[side];
        return `<div><label for="${side}">${i ? "오른쪽" : "왼쪽"} 정신</label>
          <div class="ea-choice">${img(D.spirits[id].ic, 42)}
            <select id="${side}" data-spirit aria-describedby="sp-${side}">${col.map((n) =>
              `<option value="${n}"${n === id ? " selected" : ""}>${esc(D.spirits[n].n)}</option>`).join("")}</select>
          </div></div>`;
      }).join("")}</div>
      <div class="ea-roll">
        <span>기본 능력치</span>
        <span id="ea-roll-stats">${D2Site.spiritSummary(roll(state.l, state.r))}</span>
        <span class="ea-roll-tools"><button id="find-stats" class="link-btn" type="button" aria-haspopup="dialog">능력치로 찾기</button>
        <button id="open-pairs" class="link-btn" type="button" aria-haspopup="dialog">두 조합 비교</button></span>
      </div>
      <section id="ea-advice" aria-label="선택한 조합의 활용법">${advice(a)}</section>
      <div class="ea-pair ea-breakdown">${["l", "r"].map((side) =>
        `<div id="sp-${side}">${spiritInfo(state[side])}</div>`).join("")}</div>
    </section>`;
  }
  function sharedSpirits(a) {
    const counts = new Map();
    let total = 0;
    for (const key of savedPairs) {
      const [h, l, r] = key.split(",").map(Number);
      if (h !== a.h) continue;
      total++;
      for (const id of [l, r]) counts.set(id, (counts.get(id) || 0) + 1);
    }
    const most = Math.max(0, ...counts.values());
    if (most < 2) return "";
    const common = [...counts].filter(([, n]) => n === most).map(([id]) => esc(D.spirits[id].n));
    const extra = common.length > 3 ? " 외 " + (common.length - 3) + "개" : "";
    return `<strong>${common.slice(0, 3).join(" · ")}${extra}</strong> · 저장한 ${esc(a.n)} 조합 ${total}개 중 ${common.length > 1 ? "각각 " : ""}${most}개에 들어갑니다.`;
  }
  function acquisition(a) {
    const job = D.classes[a.c] + (a.c === 1 ? "로" : "으로");
    const path = {
      world: "경이 엔그램을 해독하거나 활동 중 희귀한 월드 전리품으로 얻을 수 있습니다.",
      focus: "탑에서 마스터 라훌의 ‘집중 해독’ → ‘신기한 해독’을 확인하세요. 미획득 장비는 경이 엔그램 1개와 경이 암호 1개로 집중할 수 있습니다. 해당 확장판이 필요할 수 있습니다.",
      shadow: `${job} 섀도우킵 캠페인을 끝내고 직업별 경이 보상을 받으세요.`,
      edge: `${job} 운명의 경계 캠페인을 전설 난이도로 완료하세요. 직업별로 잠금이 해제됩니다.`,
      renegades: `${job} 저항자 캠페인을 전설 난이도로 완료하거나 무법지대에서 경이 키카드로 상자를 여세요.`,
      dual: `최후의 형체 2인 임무 ‘두 개의 운명’을 ${job} 완료하세요. 획득 후에는 쥴에게서 다른 조합을 살 수 있습니다. 고스트에게 ‘통합 경험’이 열리면 창백한 심장 상자에서도 나옵니다.`,
    };
    const quest = quests[a.h];
    return `<section class="ea-source"><h3>획득처</h3>
      <p class="ea-route">${sources[a.source]}</p><p>${path[a.source]}</p>
      ${a.source === "dual" ? `<p><strong>조율</strong> · 임무 완료 후 창백한 심장의 고스트에게서 원하는 정신 하나를 고르세요. 그 정신이 붙을 확률이 올라갑니다. 여러 조합을 노린다면 공통으로 들어가는 정신부터 조율하세요.</p>
        <p id="shared-spirits">${sharedSpirits(a)}</p>
        <a href="../missions/dual-destiny/">두 개의 운명 공략 →</a>` : ""}
      ${quest ? `<a href="../missions/subclass-mastery/#sec-loot">아이코라 · ${esc(quest)} 공략 →</a>
        ${quest === "새로운 빛 방어구" ? "<p>퀘스트 보관소에 해당 의뢰가 남아 있는 경우에만 진행하세요.</p>" : ""}` : ""}
      ${a.source === "focus" && a.season === 25 ? "<p>수집품에 옛 잊혀진 구역 안내가 남아 있습니다. 먼저 라훌의 해독 목록을 확인하세요.</p>" : ""}
    </section>`;
  }
  function related(a) {
    const count = qty(a);
    if (!count) return `<a class="ea-class-link" href="../builds/#c=${a.c}">${D.classes[a.c]} 빌드 목록 →</a>`;
    const links = Object.entries(builds[a.h]).map(([id, b]) => {
      const combos = b.pairs.map((pair, i) => {
        const active = matchesPair(pair);
        const combo = esc(pairName(pair));
        const text = i ? "대체 조합" : "조합 보기";
        return `<button type="button" data-pair="${pair}" id="pair-${esc(id)}-${i}" aria-pressed="${active}">${active ? "선택한 조합" : text} · ${combo}</button>`;
      });
      return `<li><a href="../builds/#b=${esc(id)}&amp;c=${a.c}">${esc(b.n)} <span aria-hidden="true">→</span></a>
        ${b.alt ? "<small>대체 장비</small>" : ""}${combos.join("")}</li>`;
    });
    return `<h3>이 장비를 쓰는 빌드 <b>${count}</b></h3><ul>${links.join("")}</ul>`;
  }
  function detail() {
    const a = selected;
    document.title = `${a.n} | 경이 방어구 도감 | 데스티니 가디언즈`;
    const references = `<aside>${acquisition(a)}<section id="related">${related(a)}</section></aside>`;
    // 직업 아이템만 남으면 세 장비 아래에서 추천을 고른다. 설명을 내려 읽는 중에도 전환할 수 있다.
    if (picksInList) {
      document.querySelector(".dex-list-wrap > .ea-picks")?.remove();
      $("list").insertAdjacentHTML("afterend", recommendations(a));
      // 낮은 두 열 창은 장비와 추천이 한 스크롤 영역이다. 장비를 고른 직후에
      // 추천까지 자동으로 내려가면 정작 선택한 장비가 화면 밖으로 밀린다.
      if (getComputedStyle($("list").parentElement).overflowY === "auto") {
        $("list").querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", behavior: "instant" });
      } else revealPick();
    }
    const planner = a.cols && !picksInList;
    const content = (a.cols ? combo(a) : a.aeon ? aeon() : effect(a)) + references;
    $("detail").innerHTML = `${header(a)}<div class="ea-body${planner ? " ea-planner" : ""}">
      ${planner ? recommendations(a) + `<div class="ea-plan-main">${content}</div>` : content}</div>`;
    D2Site.swap($("detail"), a.h);
    if (a.cols) {
      $("saved-pairs").disabled = $("saved-pairs").options.length === 1;
      if (owned) syncOwned();
    }
    $("detail").scrollTop = 0;
  }
  function revealPick() {
    const active = document.querySelector('.dex-list-wrap .ea-pick-list [aria-pressed="true"]');
    if (active && matchMedia("(min-width: 775px)").matches) active.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  // 키보드로 고르면 상세로 가고, 마우스로 고르면 줄에 남아 방향키로 이어서 볼 수 있다. 한 칸 화면은 늘 상세로 간다.
  function choose(row, toDetail = true) {
    const a = byId.get(Number(row.dataset.a));
    if (a !== selected) {
      // Tab은 선택한 행 하나에만 서고, 행 사이는 방향키로 옮긴다.
      const before = $("list").querySelector("[aria-current]");
      if (before) {
        before.removeAttribute("aria-current");
        before.tabIndex = -1;
      }
      row.setAttribute("aria-current", "true");
      row.tabIndex = 0;
      selected = a;
      const choice = new URLSearchParams(row.hash.slice(1));
      Object.assign(state, { a: a.h }, pairFor(a, Number(choice.get("l")), Number(choice.get("r"))));
      detail();
      syncURL(true);
    }
    const narrow = matchMedia("(max-width: 774px)").matches;
    if (narrow) $("detail").scrollIntoView({ block: "start" });
    (narrow || toDetail ? $("detail") : row).focus({ preventScroll: true });
  }
  function changePair(l, r, push = false) {
    Object.assign(state, pairFor(selected, l, r));
    for (const side of ["l", "r"]) {
      $(side).value = String(state[side]);
      const icon = $(side).previousElementSibling;
      icon.style.visibility = "";
      icon.src = CDN + "icons/" + D.spirits[state[side]].ic;
      $("sp-" + side).innerHTML = spiritInfo(state[side]);
    }
    const origin = document.activeElement;
    const focused = origin.closest("#related [data-pair]")?.id;
    const similar = origin.closest(".ea-similar");
    for (const button of document.querySelectorAll(".ea-picks [data-pair]")) {
      button.setAttribute("aria-pressed", button.dataset.pair === [state.l, state.r].join(","));
    }
    if (picksInList) revealPick();
    $("ea-roll-stats").innerHTML = D2Site.spiritSummary(roll(state.l, state.r));
    $("ea-advice").innerHTML = advice(selected);
    $("ea-fit").href = "../armor/" + D2Site.outfit(selected.c, selected.h, [state.l, state.r]);
    if (owned) $("detail").querySelector(".ea-one").innerHTML = ownedLink();
    $("pair-notice").textContent = "";
    $("save-pair").setAttribute("aria-pressed", savedPairs.has(pairKey()));
    $("saved-pairs").value = "";
    $("related").innerHTML = related(selected);
    if (focused) $(focused)?.focus({ preventScroll: true });
    if (similar) $("l").focus({ preventScroll: true });
    $("list").querySelector("[aria-current]").href = url(state);
    syncURL(push);
    announce(pairName([state.l, state.r]) + " · " + $("ea-roll-stats").innerText);
    const fields = $("detail").querySelector(".ea-combo-head");
    const view = $("detail").getBoundingClientRect();
    const rect = $("ea-advice").getBoundingClientRect();
    if (fields.getBoundingClientRect().top < view.top || rect.bottom > Math.min(view.bottom, innerHeight)) {
      fields.scrollIntoView({ block: "start", behavior: "instant" });
      const active = document.activeElement;
      if (active.matches("[data-pair]") && active.matches(":focus-visible")) {
        const box = active.getBoundingClientRect();
        if (box.top < view.top || box.bottom > view.bottom) $("l").focus({ preventScroll: true });
      }
    }
  }
  function syncPairs() {
    if (!selected?.cols) return;
    if (pairDialog.open) {
      for (const preset of pairColumns.querySelectorAll('[data-preset]')) preset.innerHTML = pairPresets(selected);
      drawPairComparison();
    }
    $("shared-spirits").innerHTML = sharedSpirits(selected);
    $("pair-notice").textContent = "";
    const menu = $("saved-pairs");
    menu.innerHTML = savedOptions(selected);
    menu.disabled = menu.options.length === 1;
    $("save-pair").setAttribute("aria-pressed", savedPairs.has(pairKey()));
  }
  function togglePair() {
    const key = pairKey();
    const add = !savedPairs.has(key);
    if (add) savedPairs.add(key);
    else savedPairs.delete(key);
    let notice = add ? "선택한 조합을 저장했습니다." : "저장한 조합에서 뺐습니다.";
    try {
      localStorage.setItem(PAIR_KEY, JSON.stringify([...savedPairs]));
    } catch {
      notice = "이 창에서만 유지됩니다. 브라우저 저장 공간을 확인하세요.";
    }
    syncPairs();
    $("pair-notice").textContent = notice;
  }
  function filter(change) {
    // 읽던 장비가 결과에 남아 있으면 그대로 둔다. 검색어를 새로 넣으면 맨 위 결과를 열고,
    // 쓰임을 고르면 장비는 두고 정신 조합만 그 쓰임에 맞춰 다시 고른다.
    Object.assign(state, "q" in change && change.q ? { a: 0, l: 0, r: 0 } : change.u ? { l: 0, r: 0 } : {}, change);
    render();
    syncURL();
  }
  function toggleFavorite() {
    const id = selected.h;
    const save = !favorites.has(id);
    if (save) favorites.add(id);
    else favorites.delete(id);
    let notice = "";
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
    } catch {
      notice = "이 창에서만 유지됩니다. 브라우저 저장 공간을 확인하세요.";
    }
    // 즐겨찾기만 보는 중에도 끈 장비를 그대로 둔다. 같은 단추로 되돌릴 수 있고,
    // 목록에서는 다음에 거르거나 정렬할 때 빠진다.
    const button = $("detail").querySelector("[data-save]");
    button.setAttribute("aria-pressed", save);
    const row = $("list").querySelector("[aria-current] strong");
    row.innerHTML = favoriteName(selected);
    D2Site.announce(notice || (save ? "즐겨찾기에 추가했습니다." : "즐겨찾기에서 뺐습니다."));
  }
  function copyLink(button) {
    // 즐겨찾기나 검색 조건이 다른 사람의 도감에 영향을 주지 않도록 장비와 조합만 보낸다.
    const { a, l, r } = state;
    const link = new URL(url({ a, l, r }), location.href.split(/[?#]/)[0]).href;
    D2Site.copy(link, button);
  }

  $("q").addEventListener("input", (e) => filter({ q: e.target.value }));
  $("sort").addEventListener("click", (e) => {
    const button = e.target.closest("[data-sort]");
    if (button) filter({ sort: button.dataset.sort });
  });
  $("detail").addEventListener("change", (e) => {
    if (e.target.matches("[data-spirit]")) changePair(Number($("l").value), Number($("r").value));
    if (e.target.id === "saved-pairs" && e.target.value) changePair(...e.target.value.split(",").map(Number));
  });
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    const input = e.target === $("q");
    const row = e.target.closest("[data-a]");
    if (e.key === "/" && !e.target.matches("input,select")) {
      e.preventDefault();
      $("q").focus();
      $("q").select();
    } else if (input && e.key === "Enter" && selected) {
      e.preventDefault();
      choose($("list").querySelector("[aria-current]"));
    } else if ((input || row) && ["ArrowDown", "ArrowUp"].includes(e.key) && selected) {
      e.preventDefault();
      if (!row) $("list").querySelector("[aria-current]").focus();
      else {
        const li = row.parentElement;
        const next = e.key === "ArrowDown" ? li.nextElementSibling : li.previousElementSibling;
        if (next) next.firstElementChild.focus();
        else if (e.key === "ArrowUp") $("q").focus();
      }
    }
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("button,a,dialog");
    if (!el || el.closest(".site-popup") || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    const data = el.dataset;
    if (el.matches("dialog")) {
      if (e.target === el) el.close();
    } else if (el.closest("dialog")) {
      if (el.matches("[data-close], a[href^='./#']")) el.closest("dialog").close();
    } else if ("filter" in data) {
      const k = data.filter;
      const value = data.value ?? !state[k];
      if (k === "c" && value) {
        try { localStorage.setItem(CLASS_KEY, D.classes[value]); } catch { /* 선택만 적용 */ }
      }
      filter({ [k]: value });
      if (!el.isConnected) $("q").focus();
    } else if ("reset" in data) {
      filter(initial);
      $("q").focus();
    } else if (el.matches(".skip-link")) {
      e.preventDefault();
      $("detail").focus();
    } else if (data.a) {
      e.preventDefault();
      choose(el, !e.detail);
    } else if (el.id === "find-stats") showRolls();
    else if (el.id === "open-pairs") comparePairs();
    else if (el.id === "save-pair") togglePair();
    else if ("save" in data) toggleFavorite();
    else if ("copy" in data) copyLink(el);
    else if (data.pair) changePair(...data.pair.split(",").map(Number));
    else if ("photo" in data) {
      $("viewer-title").textContent = selected.n + " · 착용 모습";
      $("full").style.visibility = "";
      $("full").src = photo(selected);
      $("full").alt = selected.n + " 착용 모습";
      D2Site.arrive($("viewer"));
      $("viewer").showModal();
    } else if (el.id === "open-compare") {
      showComparison(selected.picks.find(p => matchesPair(p.pair))?.roles[0] || "boss");
    } else if (el.id === "open-help") {
      $("help").showModal();
      $("help").scrollTop = 0;
    }
  });
  document.addEventListener("error", (e) => {
    // 고정 창은 공통 스크립트가 실패를 처리하고 같은 img를 다음 그림에도 쓴다.
    if (!(e.target instanceof HTMLImageElement) || !e.target.closest("main, #viewer, #ea-compare, #pair-compare")) return;
    const button = e.target.closest("[data-photo]");
    if (button) {
      button.disabled = true;
      button.querySelector("span").textContent = "착용 사진을 불러오지 못했습니다.";
    }
    e.target.style.visibility = "hidden";
  }, true);
  function refreshSaved(key) {
    if (!key || key === judge?.KEY) {
      owned = readOwned();
      syncOwned();
    }
    if (!key || key === PAIR_KEY) {
      savedPairs = readPairs();
      syncPairs();
    }
    if (!key || key === FAV_KEY) {
      favorites = readFavorites();
      if (state.fav) {
        const last = state.a;
        render();
        if (state.a !== last) {
          if (statsDialog.open) statsDialog.close();
          if (pairDialog.open) pairDialog.close();
          syncURL();
        }
      } else {
        for (const row of $("list").querySelectorAll("[data-a]")) {
          row.querySelector("strong").innerHTML = favoriteName(byId.get(Number(row.dataset.a)));
        }
        const button = $("detail").querySelector("[data-save]");
        if (!button) return;
        const saved = favorites.has(state.a);
        button.setAttribute("aria-pressed", saved);
      }
    }
  }
  addEventListener("storage", e => refreshSaved(e.key));
  if (document.prerendering && judge)
    document.addEventListener("prerenderingchange", () => refreshSaved(judge.KEY), { once: true });
  addEventListener("pageshow", e => { if (e.persisted) refreshSaved(); });
  addEventListener("hashchange", () => {
    document.querySelector("dialog[open]")?.close();
    if (location.hash === "#detail") return;
    state = fromURL();
    render();
    dialogFromURL();
  });
  $("classes").innerHTML = filterButtons("c", D.classes);
  $("slots").innerHTML = filterButtons("s", slots);
  $("uses").innerHTML = filterButtons("u", D.uses);
  $("version").textContent = D.ver;
  render();
  dialogFromURL();
})();
