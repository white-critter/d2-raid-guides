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
info.addEventListener("click", () => {
  const show = info.getAttribute("aria-pressed") !== "true";
  info.setAttribute("aria-pressed", String(show));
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
  const cards = Array.from(grid.querySelectorAll(".raid-card"), (card, i) => ({
    card,
    i,
    score: Number(card.querySelector(".diff[data-score]")?.dataset.score || 0),
  }));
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
    p.grid.append(...list.map((x) => x.card));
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
sortBtns.forEach((b) => b.addEventListener("click", () => order(b.dataset.sort)));
panels.forEach((p) => p.el.addEventListener("beforematch", () => selectKind(p.id)));

function fromHash() {
  const id = location.hash.slice(1);
  if (!Object.hasOwn(names, id)) return false;
  show(id);
  requestAnimationFrame(() => head.scrollIntoView());
  return true;
}
if (!fromHash()) show("raids");
window.addEventListener("hashchange", fromHash);
