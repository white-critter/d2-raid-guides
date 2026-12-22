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
  if (!event.target.closest(".tool-grid")) closeMenus();
});
document.addEventListener("focusin", event => {
  // 포인터로 바깥 단추를 누를 때는 클릭이 끝난 뒤에 닫아 좌표가 바뀌지 않게 한다.
  if (event.target.matches(":focus-visible") && !event.target.closest(".tool-card:has([aria-expanded=true]), .tool-links")) closeMenus();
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
new ResizeObserver(([entry]) => {
  head.parentElement.style.setProperty("--heading-height", entry.borderBoxSize[0].blockSize + "px");
}).observe(head);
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
delete document.documentElement.dataset.panel;
window.addEventListener("hashchange", () => {
  if (!location.hash) show("raids");
  else fromHash();
});

// 저장소에는 식별자만 남기고 링크와 이름은 현재 배포본에서 가져온다.
const cards = panels.flatMap(p => p.cards);
const favorites = document.querySelector(".favorites");
const favoriteLinks = document.getElementById("favorite-links");
let index = window.D2_INDEX;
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
  for (const gear of (index && window.D2Search ? D2Search.bookmarks(false) : [])) {
    favoriteLinks.append(D2Search.link(gear));
  }
  document.getElementById("favorite-count").textContent = favoriteLinks.childElementCount;
  if (!favoriteLinks.childElementCount) favoriteLinks.textContent = "공략·장비·빌드의 ☆을 누르거나 정신 조합을 저장해 보세요.";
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
    if (typeof entry?.slug !== "string") continue;
    let guide = index?.guides[entry.slug];
    if (!index) {
      // 색인이 늦게 도착해도 먼저 카드에 있는 공략명으로 이어보기 한 줄을 만든다.
      const card = cards.find(x => x.key === x.id + "/" + entry.slug + "/");
      const name = entry.slug === "beginner" ? "뉴비 가이드" : card?.name;
      if (name) guide = { name, sections: /^sec-[a-z0-9-]+$/.test(entry.section) ? [[entry.section, "최근 구간"]] : [] };
    }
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
function renderProgress(changed) {
  for (const x of cards) {
    const path = x.key.slice(x.id.length + 1);
    if (path.includes("#")) continue;
    const guide = index?.guides[path.slice(0, -1)];
    if (!guide || (changed && guide.key !== changed)) continue;
    const state = read(guide.key, {});
    const done = guide.checks.filter(id => state[id] === true).length;
    if (!done) {
      x.progress?.remove();
      x.progress = null;
      continue;
    }
    const next = guide.checks.find(id => id.startsWith("enc-") && state[id] !== true);
    const section = next && guide.sections.find(([id]) => id === "sec-" + next.slice(4));
    const link = x.progress || document.createElement("a");
    const count = done + "/" + guide.checks.length;
    link.className = "resume-guide";
    link.textContent = (done === guide.checks.length ? "완료 " : "진행 ") + count + (section ? " →" : "");
    link.title = x.name + " " + count + " · " + (section ? section[1] + " 이어하기" : "체크리스트 보기");
    link.setAttribute("aria-label", link.title);
    link.href = x.card.href + "#" + (section ? section[0] : "sec-checklist");
    if (!x.progress) x.item.append(link);
    x.progress = link;
  }
}
function refreshLibrary() {
  saved = new Set(records("d2_favorites"));
  renderFavorites();
  renderRecent();
  renderProgress();
}
refreshLibrary();
addEventListener("pageshow", event => {
  if (event.persisted) refreshLibrary();
});
addEventListener("storage", e => {
  if (!e.key || e.key === "d2_favorites" || e.key === "d2_recent") refreshLibrary();
  else if (e.key.includes("_checklist_")) renderProgress(e.key);
});
addEventListener("d2-bookmarks", renderFavorites);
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

if (index && window.D2Search) D2Search.attachHub();
else if (window.D2Site) {
  // 분류부터 열고 검색 색인이 도착하면 자동 완성·진행도도 연결한다.
  const field = document.getElementById("dex-q");
  const retry = event => {
    event.preventDefault();
    D2Site.openSearch(field.value);
  };
  field.form.addEventListener("submit", retry);
  function connectSearch() {
    if (!window.D2_INDEX || !window.D2Search) return;
    index = window.D2_INDEX;
    removeEventListener("d2-search-ready", connectSearch);
    field.form.removeEventListener("submit", retry);
    D2Search.attachHub();
    renderFavorites();
    renderRecent();
    renderProgress();
  }
  document.addEventListener("DOMContentLoaded", connectSearch, { once: true });
  addEventListener("d2-search-ready", connectSearch);
}
