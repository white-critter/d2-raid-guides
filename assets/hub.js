"use strict";

// 도구 이름은 해당 화면으로 이동하고 옆 단추는 바로가기 목록만 연다.
const menus = document.querySelectorAll(".tool-card button");

function closeMenus() {
  for (const menu of menus) menu.setAttribute("aria-expanded", "false");
}

for (const menu of menus) {
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") === "true";
    closeMenus();
    menu.setAttribute("aria-expanded", String(!open));
  });
}
document.addEventListener("click", event => {
  if (!event.target.closest(".tool-card")) closeMenus();
});
document.addEventListener("focusin", event => {
  if (!event.target.closest(".tool-card:has([aria-expanded=true])")) closeMenus();
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  document.querySelector(".tool-card [aria-expanded=true]")?.focus();
  closeMenus();
});

const info = document.querySelector(".info-toggle");
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch { return fallback; }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}
info.setAttribute("aria-pressed", String(read("d2_hub_info", false) === true));
info.addEventListener("click", () => {
  const show = info.getAttribute("aria-pressed") !== "true";
  info.setAttribute("aria-pressed", String(show));
  save("d2_hub_info", show);
});

const head = document.querySelector(".section-head");
const title = document.getElementById("grid-sort-title");
const kindBtns = Array.from(document.querySelectorAll("[data-kind]"));
const sortBtns = Array.from(document.querySelectorAll("[data-sort]"));
const names = { raids: "레이드", dungeons: "던전", missions: "경이 임무", secrets: "숨겨진 경이" };
const orders = { release: "출시 순", asc: "쉬운 순", desc: "어려운 순" };
const panels = Object.keys(names).map((id) => {
  const el = document.getElementById(id);
  const grid = el.querySelector(".grid");
  const cards = Array.from(grid.querySelectorAll(".raid-card"), (card, i) => {
    const item = document.createElement("div");
    item.className = "guide-item";
    const name = card.querySelector("h2").textContent;
    const path = card.getAttribute("href").slice(2);
    const star = document.createElement("button");
    star.type = "button";
    star.className = "save-guide";
    star.setAttribute("aria-label", name + " 즐겨찾기");
    star.title = name + " 즐겨찾기";
    card.replaceWith(item);
    item.append(card, star);
    const score = Number(card.querySelector(".diff[data-score]")?.dataset.score || 0);
    // 다른 분류의 기존 공략을 빌려 쓴 퀘스트도 목록으로 돌아갈 때 원래 탭을 연다.
    if (id === "secrets" && (path.includes("#") || document.querySelector('#missions a[href="./' + path + '"]'))) {
      card.search = "?from=secrets";
    }
    return { card, item, star, name, id, key: id + "/" + path, i, score };
  });
  return { id, el, grid, cards };
});
let kind = "raids";
let sort = "release";

const press = (btns, key, value) => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[key] === value)));
const label = () => { title.textContent = `${names[kind]} 공략 (${orders[sort]})`; };

// 가려 둔 목록도 브라우저 찾기(Ctrl+F)에 걸리도록 until-found 로 숨긴다
function show(next) {
  kind = next;
  for (const p of panels) {
    if (p.id === kind) p.el.removeAttribute("hidden");
    else p.el.setAttribute("hidden", "until-found");
  }
  press(kindBtns, "kind", kind);
  label();
}

function order(next) {
  sort = next;
  for (const p of panels) {
    const list = p.cards.slice().sort((a, b) =>
      (sort === "release" ? 0 : sort === "asc" ? a.score - b.score : b.score - a.score) || a.i - b.i);
    p.grid.append(...list.map((x) => x.item));
  }
  press(sortBtns, "sort", sort);
  label();
}

function selectKind(next) {
  show(next);
  history.replaceState(null, "", kind === "raids" ? location.pathname + location.search : `#${kind}`);
}

kindBtns.forEach((b) => {
  const count = document.createElement("small");
  count.textContent = panels.find((p) => p.id === b.dataset.kind).cards.length;
  b.append(count);
  b.addEventListener("click", () => selectKind(b.dataset.kind));
});
sortBtns.forEach((b) => b.addEventListener("click", () => {
  order(b.dataset.sort);
  save("d2_hub_sort", sort);
}));
const savedOrder = read("d2_hub_sort", "");
if (Object.hasOwn(orders, savedOrder)) order(savedOrder);
panels.forEach((p) => p.el.addEventListener("beforematch", () => selectKind(p.id)));

function fromHash() {
  const id = location.hash.slice(1);
  if (!Object.hasOwn(names, id)) return false;
  show(id);
  requestAnimationFrame(() => head.scrollIntoView());
  return true;
}
if (!fromHash()) show("raids");
window.addEventListener("hashchange", () => {
  if (!location.hash) show("raids");
  else fromHash();
});

// 저장소에는 식별자만 남기고 링크와 이름은 현재 배포본에서 가져온다.
const cards = panels.flatMap(p => p.cards);
const favorites = document.querySelector(".favorites");
const favoriteLinks = document.getElementById("favorite-links");
const index = window.D2_INDEX;
const recent = document.querySelector(".recent");
const records = key => {
  const list = read(key, []);
  return Array.isArray(list) ? list : [];
};
function quickLink(text, href, tag) {
  const link = document.createElement("a");
  link.href = href;
  const label = document.createElement("span");
  label.textContent = tag;
  link.append(label, text);
  return link;
}

let saved = new Set();
function renderFavorites() {
  favoriteLinks.replaceChildren();
  for (const x of cards) {
    const active = saved.has(x.key);
    x.star.textContent = active ? "★" : "☆";
    x.star.setAttribute("aria-pressed", String(active));
    if (active) favoriteLinks.append(quickLink(x.name, x.card.href, names[x.id]));
  }
  document.getElementById("favorite-count").textContent = favoriteLinks.childElementCount;
  if (!favoriteLinks.childElementCount) favoriteLinks.textContent = "카드의 ☆을 눌러 자주 보는 공략을 모아 두세요.";
}
for (const x of cards) x.star.addEventListener("click", () => {
  if (saved.has(x.key)) saved.delete(x.key);
  else saved.add(x.key);
  renderFavorites();
  if (!save("d2_favorites", [...saved])) favoriteLinks.append(" 이 창에서만 유지됩니다.");
});

function renderRecent() {
  const links = document.getElementById("recent-links");
  links.replaceChildren();
  for (const entry of records("d2_recent")) {
    const guide = index?.guides[entry?.slug];
    if (!guide?.sections) continue;
    const shortcut = cards.find(x => x.key === "secrets/" + entry.slug + "/#" + entry.section);
    const tab = shortcut ? [entry.section, shortcut.name] :
      entry.section === "sec-overview" ? ["sec-overview", "전체 요약"] :
      guide.sections.find(([id]) => id === entry.section);
    const path = "./" + entry.slug + "/" + (entry.secrets ? "?from=secrets" : "");
    links.append(quickLink(guide.name, path + (tab ? "#" + tab[0] : ""), tab?.[1] || "처음"));
    if (links.childElementCount === 3) break;
  }
  recent.hidden = !links.childElementCount;
}
document.getElementById("clear-recent").addEventListener("click", () => {
  save("d2_recent", []);
  recent.hidden = true;
  document.querySelector(".kind-group [aria-pressed=true]").focus();
});
function refreshLibrary() {
  saved = new Set(records("d2_favorites"));
  renderFavorites();
  renderRecent();
}
refreshLibrary();
addEventListener("pageshow", event => {
  if (event.persisted) refreshLibrary();
});
addEventListener("storage", e => {
  if (!e.key || e.key === "d2_favorites" || e.key === "d2_recent") refreshLibrary();
});
document.addEventListener("click", e => {
  if (!favorites.contains(e.target)) favorites.open = false;
});
document.addEventListener("focusin", e => {
  if (!favorites.contains(e.target)) favorites.open = false;
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && favorites.open) {
    favorites.open = false;
    favorites.querySelector("summary").focus();
  }
});

// 통합 검색. 링크를 그대로 써서 새 탭 열기와 주소 복사도 가능하게 한다.
function initSearch() {
  const input = document.getElementById("dex-q");
  const form = input.form;
  const results = document.getElementById("matches");
  const status = document.getElementById("search-status");
  const norm = s => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/+]/g, "");
  const initials = s => Array.from(s, c => {
    const n = c.charCodeAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(n / 588)] : c;
  }).join("");
  const rows = [];
  function add(name, tag, href, alias = "") {
    const keys = [norm(name), norm(alias)];
    rows.push({ name, tag, href, keys, cho: keys.map(initials) });
  }
  // ‘경이 방어구’는 아이코라 임무의 보상 태그와 겹친다. 도감을 먼저 보여 준다.
  add("경이 방어구 도감", "장비", "./exotic-armor/", "경이 방어구|경이 방어구 검색|경이 도감|방어구 도감");
  add("경이 직업 아이템", "특성 조합", "./exotic-armor/#s=4", "직업 방어구|정신 조합");
  for (const x of cards) {
    const tags = [...x.card.querySelectorAll(".chip-row li")].map(li => li.textContent);
    add(x.name, names[x.id], x.card.href, tags.join("|"));
  }
  add("뉴비 가이드", "시작", "./beginner/");
  for (const [slug, guide] of Object.entries(index.guides)) {
    for (const [id, label, title] of guide.sections) {
      const short = label.replace(/^\d+넴\s*/, "");
      add(title, guide.name + " · " + label, "./" + slug + "/#" + id,
        [guide.name + label, guide.name + title, label, short].join("|"));
    }
  }
  for (const [name, h, guide] of index.weapons) {
    if (index.guides[guide] && !cards.some(x => x.name === name)) add(name, "획득 · " + index.guides[guide].name, "./" + guide + "/");
    add(name, "무기", "./weapons/#w=" + h);
  }
  for (const [name, h, c, en, perk] of index.exoticArmor || []) {
    add(name, ["타이탄", "헌터", "워록"][c] + " · 경이 방어구", "./exotic-armor/#a=" + h, en + "|" + perk);
  }
  for (const [name, item, h, side, id] of index.spirits || []) {
    add(name, item + " · " + (side === "l" ? "왼쪽" : "오른쪽"), "./exotic-armor/#a=" + h + "&" + side + "=" + id);
  }
  for (const [name, tag, slug] of index.rewards || []) {
    add(name, tag + " · " + index.guides[slug].name, "./" + slug + "/#sec-loot");
  }
  for (const name of index.perks) add(name, "퍽", "./weapons/#t=p&q=" + encodeURIComponent(name));
  for (const [name, h] of index.sets) add(name, "방어구", "./armor/#s" + h);
  for (const [name, id, c, aliases] of index.builds) {
    add(name, ["타이탄", "헌터", "워록"][c] + " 빌드", "./builds/#b=" + id, aliases?.join("|"));
  }

  let announce;
  function hide() {
    clearTimeout(announce);
    results.hidden = true;
    status.textContent = "";
  }
  function search() {
    results.replaceChildren();
    const q = norm(input.value);
    if (!q) return hide();
    const cho = /^[ㄱ-ㅎ]+$/.test(q);
    const hits = [];
    for (const row of rows) {
      const [name, alias] = cho ? row.cho : row.keys;
      const score = name === q ? 5 : alias.split("|").includes(q) ? 4 :
        name.startsWith(q) ? 3 : name.includes(q) ? 2 : alias.includes(q) ? 1 : 0;
      if (score) hits.push({ row, score });
    }
    hits.sort((a, b) => b.score - a.score);
    for (const { row } of hits.slice(0, 9)) results.append(quickLink(row.name, row.href, row.tag));
    const message = hits.length ? "검색 결과 " + hits.length + "개" : "일치하는 이름이 없습니다.";
    if (!hits.length) results.textContent = message;
    results.append(quickLink("‘" + input.value.trim() + "’ 무기·퍽 도감에서 찾기", "./weapons/?q=" + encodeURIComponent(input.value.trim()), "도감"));
    results.append(quickLink("‘" + input.value.trim() + "’ 경이 방어구에서 찾기", "./exotic-armor/?q=" + encodeURIComponent(input.value.trim()), "도감"));
    results.hidden = false;
    clearTimeout(announce);
    announce = setTimeout(() => { status.textContent = message + (hits.length > 9 ? ". 상위 9개 표시" : ""); }, 200);
  }
  input.addEventListener("input", search);
  input.addEventListener("focus", search);
  form.addEventListener("submit", e => {
    if (!input.value.trim()) {
      e.preventDefault();
      input.focus();
      return;
    }
    search();
    if (results.firstElementChild) {
      e.preventDefault();
      results.firstElementChild.click();
    }
  });
  form.addEventListener("keydown", e => {
    if (e.isComposing || results.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      input.focus();
      hide();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const list = [input, ...results.children];
      const i = Math.max(0, list.indexOf(e.target));
      list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus();
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target === input) return;
    e.preventDefault();
    input.focus();
    input.select();
  });
  document.addEventListener("click", e => { if (!form.contains(e.target)) hide(); });
  document.addEventListener("focusin", e => { if (!form.contains(e.target)) hide(); });
}
if (index) initSearch();
