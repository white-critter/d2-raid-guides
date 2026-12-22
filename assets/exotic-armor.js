/* 경이 방어구 도감. 장비와 두 특성은 매니페스트 번호로 공유한다. */
(() => {
  "use strict";
  const D = window.D2_EXOTIC_ARMOR;
  const { buildExotics: builds, exoticQuests: quests, exoticWeapons: weapons } = window.D2_LINKS;
  const CDN = "https://www.bungie.net/common/destiny2_content/";
  const CLASS_KEY = "d2_armor_class";
  const FAV_KEY = "d2_exotic_armor_favorites_v1";
  const $ = (id) => document.getElementById(id);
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
  const norm = (s) => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/+]/g, "");
  const cho = (s) => Array.from(s, (c) => {
    const n = c.charCodeAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(n / 588)] : c;
  }).join("");
  const keys = (parts) => {
    const text = norm(parts.filter(Boolean).join("|"));
    return [text, cho(text)];
  };
  const aliases = new Map();
  const names = new Map();
  const effects = new Map();
  for (const a of D.items) {
    const perks = a.cols ? a.cols.flat().map((id) => D.spirits[id]) : a.aeon ? D.aeon : [a.perk];
    names.set(a, keys([a.n, a.en]));
    aliases.set(a, keys(perks.flatMap((p) => [p.n, p.en, ...(p.effects || []).map(([n]) => n)])));
    effects.set(a, keys([a.n, a.en, D.classes[a.c], a.slot, slots[a.s], sources[a.source], quests[a.h],
      ...a.uses.map((u) => uses[u] || u), a.one, ...(a.tips || []),
      ...perks.flatMap((p) => [p.n, p.en, p.d, p.tip, ...(p.effects || []).flat(), ...(p.tips || [])])]));
  }
  const contains = (pair, q) => pair[/^[ㄱ-ㅎ]+$/.test(q) ? 1 : 0].includes(q);
  function score(a, q, words) {
    if (!q) return 1;
    const name = names.get(a);
    if (name.some((s) => s.split("|").includes(q))) return 5;
    if (contains(name, q)) return 4;
    if (contains(aliases.get(a), q)) return 3;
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
    s.build = p.get("build") === "1";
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
    const sample = Object.values(builds[a.h] || {})[0]?.pairs[0] || [];
    const [left, right] = a.cols.map((col, i) => {
      const picked = [l, r][i];
      if (col.includes(picked)) return picked;
      // 두 정신 이름을 함께 붙여 넣으면 각 칸에서 해당 이름을 먼저 찾는다.
      const named = q && col.find((id) =>
        [D.spirits[id].n, D.spirits[id].en].some((n) => n && q.includes(norm(n))));
      const match = (fields) => q && col.find((id) =>
        contains(keys(fields.map((field) => D.spirits[id][field])), q));
      return named || match(["n", "en"]) || match(["d", "tip"]) ||
        col.find((id) => D.spirits[id].uses.includes(state.u)) || sample[i] || col[0];
    });
    return { l: left, r: right };
  }
  function results() {
    const q = norm(state.q);
    const words = state.q.trim().split(/[\s+]+/).map(norm).filter(Boolean);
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
    return `<li><a class="dex-item" href="${esc(link)}" data-a="${a.h}"${selected === a ? ' aria-current="true"' : ""}>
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
  function render() {
    const { items, counts } = results();
    const total = counts.reduce((sum, n) => sum + n, 0);
    for (const b of document.querySelectorAll("[data-filter]")) {
      const { filter: k, value } = b.dataset;
      b.setAttribute("aria-pressed", value === undefined ? state[k] : state[k] === value);
      if (k === "c") b.querySelector("b").textContent = value ? counts[value] : total;
    }
    $("sort").value = state.sort;
    if ($("q").value !== state.q) $("q").value = state.q;
    $("count").innerHTML = `방어구 <b>${items.length}</b>종`;
    announce(`검색 결과 ${items.length}종`);
    const current = byId.get(state.a);
    selected = current && items.includes(current) ? current : items[0];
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
        <p>${hint}</p><button type="button" class="link-btn" data-reset>모든 방어구 보기</button></div>`;
      document.title = "검색 결과 없음 | 경이 방어구 도감";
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
        html = html.replace(esc(name), () => `<a href="../weapons/#w=${weapons[name]}">${esc(name)}</a>`);
      }
      return `<li>${html}</li>`;
    }).join("") + "</ul>";
  }
  const label = (a) => a.aeon ? "영겁의 교단" : a.cols ? "프리즘 전용" : a.uses.map((u) => uses[u] || u).join(" · ");
  function header(a) {
    const saved = favorites.has(a.h);
    return `<header class="ea-hero">
      <button type="button" class="ea-photo" data-photo aria-haspopup="dialog" aria-label="${esc(a.n)} 착용 모습 크게 보기">
        <img src="${photo(a)}" width="1920" height="1080" alt="${esc(a.n)} 착용 모습" fetchpriority="high" />
        <span><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/></svg>크게 보기</span>
      </button>
      <div class="ea-caption">
        <p class="ea-meta">${typeName(a)}<span>${label(a)}</span></p>
        <h2 id="item-title">${esc(a.n)}</h2>
        <p class="ea-one">${esc(a.one)}</p>
        <div class="ea-actions">
          <button type="button" data-save aria-pressed="${saved}"><span aria-hidden="true">${saved ? "★" : "☆"}</span>즐겨찾기</button>
          <button type="button" data-copy><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H3V3h12v2"/></svg>링크 복사</button>
        </div>
        <p class="ea-notice" role="status"></p>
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
    return `<p>${esc(p.d)}</p><p class="ea-value">${highlight(p.tip)}</p>`;
  }
  function combo(a) {
    return `<section class="ea-effect" aria-labelledby="perk-title">
      <h3 id="perk-title">정신 조합 <small>8 × 8 · 64가지</small></h3>
      <p class="ea-explain">각 칸에서 하나씩 골라 효과를 비교하세요. 실제 특성은 획득할 때 정해집니다.</p>
      <div class="ea-pair">${a.cols.map((col, i) => {
        const side = i ? "r" : "l";
        const selected = state[side];
        return `<div><label for="${side}">${i ? "오른쪽" : "왼쪽"} 특성</label>
          <div class="ea-choice">${img(D.spirits[selected].ic, 42)}
            <select id="${side}" data-spirit aria-describedby="sp-${side}">${col.map((id) =>
              `<option value="${id}"${id === selected ? " selected" : ""}>${esc(D.spirits[id].n)}</option>`).join("")}</select>
          </div>
          <div id="sp-${side}">${spiritInfo(selected)}</div></div>`;
      }).join("")}</div>
    </section>`;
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
      ${a.source === "dual" ? '<a href="../missions/dual-destiny/">두 개의 운명 공략 →</a>' : ""}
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
        const active = pair[0] === state.l && pair[1] === state.r;
        const combo = pair.map((n) => esc(D.spirits[n].n)).join(" + ");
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
    document.title = `${a.n} | 경이 방어구 도감`;
    $("detail").innerHTML = `${header(a)}<div class="ea-body">
      ${a.cols ? combo(a) : a.aeon ? aeon() : effect(a)}
      <aside>${acquisition(a)}<section id="related">${related(a)}</section></aside>
    </div>`;
    $("detail").scrollTop = 0;
  }

  function choose(row) {
    const a = byId.get(Number(row.dataset.a));
    if (a !== selected) {
      $("list").querySelector("[aria-current]")?.removeAttribute("aria-current");
      row.setAttribute("aria-current", "true");
      selected = a;
      const choice = new URLSearchParams(row.hash.slice(1));
      Object.assign(state, { a: a.h }, pairFor(a, Number(choice.get("l")), Number(choice.get("r"))));
      detail();
      syncURL(true);
    }
    if (matchMedia("(max-width: 774px)").matches) $("detail").scrollIntoView({ block: "start" });
    $("detail").focus({ preventScroll: true });
  }
  function changePair(l, r) {
    Object.assign(state, pairFor(selected, l, r));
    for (const side of ["l", "r"]) {
      $(side).value = String(state[side]);
      const icon = $(side).previousElementSibling;
      icon.style.visibility = "";
      icon.src = CDN + "icons/" + D.spirits[state[side]].ic;
      $("sp-" + side).innerHTML = spiritInfo(state[side]);
    }
    const focused = document.activeElement.closest("[data-pair]")?.id;
    $("related").innerHTML = related(selected);
    if (focused) $(focused)?.focus({ preventScroll: true });
    $("list").querySelector("[aria-current]").href = url(state);
    syncURL();
    announce([state.l, state.r].map((id) => D.spirits[id].n).join(", "));
  }
  function filter(change) {
    Object.assign(state, { a: 0, l: 0, r: 0 }, change);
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
      notice = "브라우저 저장이 차단되어 현재 화면에서만 변경됩니다.";
    }
    if (state.fav && !save) {
      render();
      syncURL();
      ($("detail").querySelector("[data-save]") || $("detail")).focus({ preventScroll: true });
    } else {
      const button = $("detail").querySelector("[data-save]");
      button.setAttribute("aria-pressed", save);
      button.querySelector("span").textContent = save ? "★" : "☆";
      const row = $("list").querySelector("[aria-current] strong");
      row.innerHTML = favoriteName(selected);
    }
    if (notice) {
      const message = $("detail").querySelector(".ea-notice");
      if (message) message.textContent = notice;
      else announce(notice);
    }
  }
  async function copyLink() {
    // 즐겨찾기나 검색 조건이 다른 사람의 도감에 영향을 주지 않도록 장비와 조합만 보낸다.
    const { a, l, r } = state;
    const link = new URL(url({ a, l, r }), location.href.split(/[?#]/)[0]).href;
    const message = $("detail").querySelector(".ea-notice");
    try {
      await navigator.clipboard.writeText(link);
      message.textContent = "링크를 복사했습니다.";
      setTimeout(() => { message.textContent = ""; }, 2300);
    } catch {
      message.innerHTML = `<label>링크를 직접 복사하세요<input type="text" readonly value="${esc(link)}" /></label>`;
      message.querySelector("input").select();
    }
  }

  $("q").addEventListener("input", (e) => filter({ q: e.target.value }));
  $("sort").addEventListener("change", (e) => filter({ sort: e.target.value }));
  $("detail").addEventListener("change", (e) => {
    if (e.target.matches("[data-spirit]")) changePair(Number($("l").value), Number($("r").value));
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
    if (!el || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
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
      choose(el);
    } else if ("save" in data) toggleFavorite();
    else if ("copy" in data) copyLink();
    else if (data.pair) changePair(...data.pair.split(",").map(Number));
    else if ("photo" in data) {
      $("viewer-title").textContent = selected.n + " · 착용 모습";
      $("full").style.visibility = "";
      $("full").src = photo(selected);
      $("full").alt = selected.n + " 착용 모습";
      $("viewer").showModal();
    } else if (el.id === "open-help") {
      $("help").showModal();
      $("help").scrollTop = 0;
    }
  });
  document.addEventListener("error", (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    const button = e.target.closest("[data-photo]");
    if (button) {
      button.disabled = true;
      button.querySelector("span").textContent = "착용 사진을 불러오지 못했습니다.";
    }
    e.target.style.visibility = "hidden";
  }, true);
  window.addEventListener("storage", (e) => {
    if (e.key === FAV_KEY || e.key === null) {
      favorites = readFavorites();
      render();
    }
  });
  addEventListener("hashchange", () => {
    document.querySelector("dialog[open]")?.close();
    if (location.hash === "#detail") return;
    state = fromURL();
    render();
  });
  $("classes").innerHTML = filterButtons("c", D.classes);
  $("slots").innerHTML = filterButtons("s", slots);
  $("uses").innerHTML = filterButtons("u", D.uses);
  $("version").textContent = D.ver;
  render();
})();
