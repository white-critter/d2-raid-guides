"use strict";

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
const head = document.querySelector(".section-head");
new ResizeObserver(([entry]) => {
  head.parentElement.style.setProperty("--heading-height", entry.borderBoxSize[0].blockSize + "px");
}).observe(head);
// 건너뛰기 링크를 그대로 따라가면 주소의 분류(#dungeons 등)가 지워져, 새로고침할 때 레이드로 돌아간다.
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  head.scrollIntoView();
  head.focus({ preventScroll: true });
});
const title = document.getElementById("grid-sort-title");
const kindBtns = Array.from(document.querySelectorAll("[data-kind]"));
const sortBtns = Array.from(document.querySelectorAll("[data-sort]"));
const names = { raids: "레이드", dungeons: "던전", pantheon: "만신전", pinnacle: "최고급 작전", missions: "경이 임무", secrets: "숨겨진 경이" };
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
    // 두 탭에서 같은 임무의 별과 진행도를 공유하고, 별을 찍은 쪽으로 돌아간다.
    const other = id === "pinnacle" && path.startsWith("missions/") ? "missions" :
      id === "missions" && document.querySelector('#pinnacle a[href="./' + path + '"]') ? "pinnacle" : "";
    return { card, item, star, name, id, key: id + "/" + path, other: other && other + "/" + path, i, score };
  });
  return { id, el, grid, cards };
});
let kind = "raids";
let sort = "release";

const press = (btns, key, value) => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[key] === value)));
const label = () => { title.textContent = `${names[kind]} 공략 (${orders[sort]})`; };

const ops = panels.find(p => p.id === "pinnacle").cards;
const opsBtns = Array.from(document.querySelectorAll("[data-ops]"));
const opsTips = {
  all: "목적지 → 선봉대 → 최고급 작전 · 1~3명",
  mission: "경이 무기와 촉매제 · 봉헌은 세 임무와 통합판을 함께 봅니다.",
  crawl: "윤환 4개 경로 · 고대의 경기 3개 경로",
  onslaught: "고급 방어기 수비 · 10회마다 용맹 무기고 보상",
  matchmade: "활동 선택 화면에서 ‘상대 찾기’를 선택하세요. 맞춤 설정은 직접 팀을 꾸립니다."
};
const accepts = (x, group) => group === "all" || x.card.dataset.opsType === group ||
  (group === "matchmade" && x.card.hasAttribute("data-matchmade"));
let opsGroup;
function filterOps(group) {
  if (group === opsGroup) return;
  opsGroup = group;
  const route = group === "all" ? "pinnacle" : "pinnacle/" + group;
  for (const x of ops) {
    x.item.hidden = !accepts(x, group);
    x.card.search = x.other || group !== "all" ? "?from=" + route : "";
    if (x.progress) x.progress.search = x.card.search;
  }
  press(opsBtns, "ops", group);
  document.getElementById("ops-summary").textContent = opsTips[group];
}
for (const button of opsBtns) {
  const group = button.dataset.ops;
  const count = document.createElement("small");
  count.textContent = ops.filter(x => accepts(x, group)).length;
  button.append(count);
  button.addEventListener("click", () => selectKind("pinnacle", group));
}
document.querySelector(".ops-filters").hidden = false;

const track = document.querySelector(".panel-track");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let slide, lift;
function stopSlide() {
  lift?.cancel();
  lift = null;
  if (!slide) return;
  const { animation, from, startCheck, endCheck } = slide;
  slide = null;
  clearTimeout(startCheck);
  clearTimeout(endCheck);
  animation.cancel();
  track.parentElement.classList.remove("is-sliding");
  from.style.removeProperty("translate");
  from.classList.remove("is-leaving");
  from.inert = false;
  // 사라지는 도중에 하위 필터를 풀면 보이던 카드가 다른 카드로 바뀐다.
  if (from.id === "pinnacle" && opsGroup !== "all") {
    for (const { item } of ops) item.classList.remove("was-filtered");
    filterOps("all");
  }
}
reduceMotion.addEventListener("change", stopSlide);
window.addEventListener("pagehide", stopSlide);

function slideLists(from, direction, distance) {
  from.inert = true;
  from.classList.add("is-leaving");
  if (from.id === "pinnacle" && opsGroup !== "all") {
    // 떠나는 전투 목록의 배치만 잠깐 유지하고 찾기용 숨김 속성은 즉시 푼다.
    for (const { item } of ops) if (item.hidden) {
      item.classList.add("was-filtered");
      item.hidden = false;
    }
  }
  track.parentElement.classList.add("is-sliding");
  const step = direction > 0 ? "calc(100% + 18px)" : "calc(-100% - 18px)";
  from.style.translate = `calc(-1 * ${step})`;
  // WebKit은 zoom이 걸린 곳의 키프레임에서 %와 px를 한 calc()에 섞으면 %를 한 번 더 줄인다. 따로 옮긴다.
  const start = `translateX(${direction * distance * 100}%) translateX(${direction * distance * 18}px)`;
  const duration = 265 * Math.sqrt(distance);
  const animation = track.animate([{ transform: start }, { transform: "translateX(0%) translateX(0px)" }],
    { duration, easing: "cubic-bezier(.18,.75,.2,1)", fill: "backwards" });
  // 목록을 배치한 다음 프레임에서 시간을 다시 세지 않도록, 입력을 처리한 시점부터 센다.
  animation.startTime = performance.now();
  // 첫 프레임이 늦어져도 이미 선택한 목록을 화면 밖에서 기다리게 하지 않는다.
  const startCheck = setTimeout(() => {
    if (animation.pending || animation.currentTime <= 0) stopSlide();
  }, 80);
  // 창이 가려져 완료 이벤트가 늦을 때도 이전 목록이 잘라내기 영역에 남지 않게 한다.
  const finish = () => {
    if (slide?.animation === animation) stopSlide();
  };
  const endCheck = setTimeout(finish, duration + 16);
  slide = { animation, from, direction, startCheck, endCheck };
  animation.onfinish = animation.oncancel = finish;
}

function prepareCards(panel, limit) {
  const thumbs = panel.querySelectorAll(".guide-item:not([hidden]) .raid-thumb");
  for (const img of Array.from(thumbs).slice(0, limit)) {
    if (img.loading === "lazy") img.loading = "eager";
  }
}

// 첫 진입·주소 이동·Ctrl+F에서는 도착 위치를 곧바로 보여 준다.
function show(next, group = "all", direction = 0) {
  closePreview();
  const from = document.getElementById(kind);
  const to = document.getElementById(next);
  const progress = slide?.animation.effect.getComputedTiming().progress ?? 1;
  // 되짚으면 현재 위치에서 돌아간다. 같은 방향을 연달아 눌러 이전 목록이 더 많이 보일 때는
  // 이동을 시작한 띠를 그대로 두고 반대쪽에서 들어오는 목록만 교체한다.
  const reverse = direction && slide?.from === to;
  const keepMoving = !reverse && slide?.direction === direction && progress < .5;
  const distance = reverse ? progress : 1;
  if (reverse) direction = -slide.direction;
  if (!keepMoving) stopSlide();
  if (from !== to) {
    from.setAttribute("hidden", "until-found");
    to.removeAttribute("hidden");
    if (!keepMoving && direction && distance && !reduceMotion.matches && track.animate) slideLists(from, direction, distance);
  }
  kind = next;
  if (slide?.from.id !== "pinnacle") filterOps(group);
  prepareCards(to, 10);
  press(kindBtns, "kind", kind);
  label();
}

function order(next) {
  if (next === sort) return;
  sort = next;
  for (const p of panels) {
    const list = p.cards.slice().sort((a, b) =>
      (sort === "release" ? 0 : sort === "asc" ? a.score - b.score : b.score - a.score) || a.i - b.i);
    p.grid.append(...list.map((x) => x.item));
  }
  press(sortBtns, "sort", sort);
  label();
}

// 정렬과 하위 분류 등 같은 목록 안의 변경에만 짧은 효과를 쓴다.
function settle() {
  stopSlide();
  if (!reduceMotion.matches) {
    lift = document.getElementById(kind).animate?.([{ opacity: .7, transform: "translateY(4px)" }, {}],
      { duration: 140, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
}
const ids = Object.keys(names);
function selectKind(next, group = "all", direction = Math.sign(ids.indexOf(next) - ids.indexOf(kind))) {
  const same = next === kind;
  if (same && (kind !== "pinnacle" || group === opsGroup) && location.hash !== "#howto-title") return;
  show(next, group, direction);
  if (same) settle();
  const sub = group === "all" ? "" : "/" + group;
  history.replaceState(null, "", kind === "raids" ? location.pathname + location.search : `#${kind}${sub}`);
}

let thumbTimer;
kindBtns.forEach((b) => {
  const count = document.createElement("small");
  count.textContent = panels.find((p) => p.id === b.dataset.kind).cards.length;
  b.append(count);
  b.addEventListener("click", () => selectKind(b.dataset.kind));
  if (window.D2Site?.canPrefetch) {
    const preview = () => {
      clearTimeout(thumbTimer);
      if (b.dataset.kind === kind) return;
      thumbTimer = setTimeout(() => {
        if (b.matches(":hover, :focus")) prepareCards(document.getElementById(b.dataset.kind), 6);
      }, 80);
    };
    b.addEventListener("pointerenter", preview);
    b.addEventListener("focus", preview);
  }
});
function stepKind(step) {
  const next = ids[(ids.indexOf(kind) + step + ids.length) % ids.length];
  const below = head.getBoundingClientRect().bottom <= 0;
  selectKind(next, "all", step);
  if (below) window.scrollTo({ top: 0, behavior: "instant" });
}
for (const button of head.querySelectorAll("[data-step]")) {
  button.addEventListener("click", () => stepKind(Number(button.dataset.step)));
}
// 게임 메뉴처럼 Q와 E로 옆 분류로 넘긴다. 한글 입력 상태에서도 같은 자판을 쓴다.
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closePreview();
  // 브라우저 찾기나 다음 링크로 이동할 때는 가려진 목록과 초점 위치가 먼저 확정돼야 한다.
  if (event.key === "Tab" || event.key === "F3" || ((event.ctrlKey || event.metaKey) && event.code === "KeyF")) stopSlide();
  const step = { KeyQ: -1, KeyE: 1 }[event.code];
  if (!step || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
      event.target.closest("input, textarea, select, [contenteditable], dialog") || document.querySelector("dialog[open]")) return;
  stepKind(step);
  // 단추에 초점이 있었으면 고른 분류로 함께 옮긴다.
  if (event.target.closest("[data-kind], .list-panel")) kindBtns.find(b => b.dataset.kind === kind).focus({ preventScroll: true });
});
sortBtns.forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.sort === sort) return;
  order(b.dataset.sort);
  settle();
  save("d2_hub_sort", sort);
}));
const savedOrder = read("d2_hub_sort", "");
if (Object.hasOwn(orders, savedOrder)) order(savedOrder);
panels.forEach((p) => p.el.addEventListener("beforematch", () => selectKind(p.id, "all", 0)));

function fromHash() {
  const [id, group = "all", more] = location.hash.slice(1).split("/");
  if (!Object.hasOwn(names, id) || more !== undefined || !Object.hasOwn(opsTips, group) ||
      (group !== "all" && id !== "pinnacle")) return false;
  show(id, group);
  requestAnimationFrame(() => head.scrollIntoView());
  return true;
}
const cards = panels.flatMap(p => p.cards);
let index = window.D2_INDEX;
let restoringCard = false;
const closePreview = initPreview();

// 카드의 원래 텍스트·그림을 사용해 창 하나만 갱신한다. 포인터 이동 중에는 위치만 바꾼다.
function initPreview() {
  const available = matchMedia("(hover: hover) and (forced-colors: none) and (min-width: 740px) and (min-height: 540px)");
  const byCard = new Map(cards.map(x => [x.card, x]));
  const scenes = new Map(cards.filter(x => x.id !== "secrets").map(x => [x.card.pathname, x]));
  const rewards = new Map(panels.find(p => p.id === "secrets").cards.map(x => [x.name, x]));
  const box = document.createElement("div");
  box.className = "guide-preview";
  // 링크 자체에 설명과 보상이 있어 초점을 옮길 때 두 번 읽지 않게 한다.
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<div class="preview-scene"><img alt=""><small></small><strong></strong></div><p></p><div class="preview-loot"></div>';
  document.body.append(box);
  const scene = box.firstElementChild;
  const loot = box.lastElementChild;
  const chip = (x, n) => x.card.querySelector(".chip-row li:nth-child(" + n + ")")?.textContent || "";
  const art = x => x.card.querySelector(".raid-thumb").src;
  function fill(x) {
    const slug = x.key.slice(x.id.length + 1).split("#")[0].slice(0, -1);
    const samples = window.D2_INDEX?.guides[slug]?.samples;
    const secret = x.id === "secrets";
    const activity = secret ? scenes.get(x.card.pathname) : x;
    const weapon = secret && !activity && !samples;
    box.classList.toggle("weapon", weapon);
    scene.querySelector("img").src = art(activity || x);
    scene.querySelector("small").textContent = names[activity?.id || x.id] + " · " + (secret && !activity ? chip(x, 3) : chip(activity || x, 1));
    scene.querySelector("strong").textContent = (activity || x).name;
    box.querySelector("p").textContent = x.card.querySelector("p").textContent;
    loot.replaceChildren();
    loot.classList.toggle("samples", !!samples);
    function row(src, name, type) {
      const line = document.createElement("div");
      const img = new Image();
      img.alt = "";
      img.src = src;
      const label = document.createElement("span");
      if (type) {
        const tag = document.createElement("small");
        tag.textContent = type;
        label.append(tag);
      }
      label.append(name);
      line.append(img, label);
      loot.append(line);
    }
    if (samples) {
      const tag = document.createElement("small");
      const category = activity ? chip(activity, 3) : "";
      tag.textContent = (category ? category + " · " : "") + "보상 예시";
      x.card.setAttribute("aria-description", "보상 예시 " + samples.map(([name]) => name).join(", "));
      loot.append(tag);
      for (const [name, icon] of samples) row("https://www.bungie.net/common/destiny2_content/icons/" + icon, name);
    } else if (!weapon) {
      for (const name of secret ? [x.name] : chip(x, 3).split(" · ")) {
        const reward = rewards.get(name);
        if (reward) row(art(reward), name, "경이 " + chip(reward, 1));
        else loot.textContent = name;
      }
    }
    if (weapon) loot.textContent = chip(x, 1) + " · " + chip(x, 2);
    window.D2Site?.arrive(box);
  }

  let current, timer, frame, keyboard, px, py, width, height, viewportWidth;
  function place() {
    frame = 0;
    if (!current || !box.classList.contains("open")) return;
    const rect = keyboard && current.card.getBoundingClientRect();
    const edge = 12, gap = 20;
    const right = (rect ? rect.right : px) + gap;
    const left = (rect ? rect.left : px) - gap - width;
    const x = right + width <= viewportWidth - edge ? right : left;
    const y = rect ? rect.top : py - 56;
    const clamp = (n, max) => Math.round(Math.max(edge, Math.min(n, max - edge)));
    box.style.transform = "translate3d(" + clamp(x, viewportWidth - width) + "px," + clamp(y, innerHeight - height) + "px,0)";
  }
  function updateSize() {
    if (!current) return;
    width = box.offsetWidth;
    height = box.offsetHeight;
    viewportWidth = document.documentElement.clientWidth;
    place();
  }
  new ResizeObserver(updateSize).observe(box);
  // 큰 검색 색인이 카드보다 늦게 도착하면 표에서 가져온 장비 예시도 현재 창에 채운다.
  function refresh() {
    if (current && box.classList.contains("open")) fill(current);
  }
  document.addEventListener("DOMContentLoaded", refresh, { once: true });
  addEventListener("d2-search-ready", refresh);
  function close(e) {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    current = null;
    box.classList.toggle("closing", e?.type === "pointerout" && box.classList.contains("open"));
    box.classList.remove("open");
  }
  function open(e) {
    const x = byCard.get(e.target.closest(".raid-card"));
    const focus = e.type === "focusin";
    if (!available.matches || !x || x.id !== kind || e.pointerType === "touch" ||
        (!focus && e.relatedTarget instanceof Node && x.card.contains(e.relatedTarget)) ||
        (focus && (restoringCard || !x.card.matches(":focus-visible"))) || (current === x && keyboard === focus)) return;
    close();
    current = x;
    keyboard = focus;
    px = e.clientX;
    py = e.clientY;
    function display() {
      if (x.id !== kind || x.item.hidden || !x.card.matches(focus ? ":focus-visible" : ":hover")) return close();
      fill(x);
      box.classList.add("open");
      updateSize();
    }
    if (focus) display();
    else timer = setTimeout(display, 110);
  }
  track.addEventListener("pointerover", open);
  track.addEventListener("focusin", open);
  track.addEventListener("pointermove", e => {
    if (!current || keyboard || e.pointerType === "touch") return;
    px = e.clientX;
    py = e.clientY;
    if (!frame) frame = requestAnimationFrame(place);
  }, { passive: true });
  track.addEventListener("pointerout", e => {
    if (current && !keyboard && !current.card.contains(e.relatedTarget)) close(e);
  });
  track.addEventListener("focusout", () => { if (keyboard) close(); });
  for (const type of ["blur", "pagehide", "pointerdown", "pointercancel", "click"]) addEventListener(type, close, true);
  addEventListener("scroll", () => { if (keyboard && current) place(); }, { passive: true });
  addEventListener("resize", close);
  const sync = () => {
    close();
    document.body.classList.toggle("with-preview", available.matches);
  };
  available.addEventListener("change", sync);
  sync();
  return close;
}

if (!fromHash()) show("raids");
delete document.documentElement.dataset.panel;
window.addEventListener("hashchange", () => {
  if (!location.hash) show("raids");
  else fromHash();
});

// 공략의 ‘← 목록’으로 돌아왔으면 방금 본 카드를 화면에 보이게 하고 초점을 둔다.
function returnToCard() {
  if (!document.referrer.startsWith(location.origin + "/") ||
      performance.getEntriesByType("navigation")[0]?.type !== "navigate") return;
  const from = new URL(document.referrer).pathname;
  const last = records("d2_recent")[0];
  const list = panels.find(p => p.id === kind).cards.filter(x => !x.item.hidden && x.card.pathname === from);
  // 한 공략을 여러 카드가 나눠 쓰면 마지막에 읽은 구간의 카드를 고른다.
  const back = list.find(x => x.card.hash === "#" + last?.section) || list[0];
  if (!back) return;
  if (back.item.getBoundingClientRect().bottom > innerHeight) back.item.scrollIntoView({ block: "center" });
  // ‘목록’으로 돌아온 직후에는 복원한 키보드 위치가 정보창을 저절로 열지 않게 한다.
  restoringCard = true;
  back.card.focus({ preventScroll: true });
  restoringCard = false;
}
// 브라우저는 문서를 다 읽은 뒤 주소의 #조각으로 옮기며 초점을 지우므로 그다음에 부른다.
document.addEventListener("DOMContentLoaded", () => {
  const on = document.activeElement;
  const top = scrollY;
  if (on.matches("body, :target")) {
    // 색인을 기다리는 동안 이미 목록을 내려 본 사람과 ‘공략 페이지 보는 법’으로 온 사람의 화면은 옮기지 않는다.
    if (location.hash ? location.hash !== "#howto-title" : !scrollY) requestAnimationFrame(returnToCard);
  } else if (location.hash) requestAnimationFrame(() => {
    // 색인을 기다리는 동안 검색어를 치기 시작했으면 #조각으로 옮기며 지운 초점과 위치를 되돌린다.
    on.focus({ preventScroll: true });
    scrollTo({ top, behavior: "instant" });
  });
}, { once: true });

// 저장소에는 식별자만 남기고 링크와 이름은 현재 배포본에서 가져온다.
const favorites = document.querySelector(".favorites");
const favoriteLinks = document.getElementById("favorite-links");

// 도감 색인이 늦어져도 카드 자체의 제목·설명·획득처로 바로 거를 수 있다.
function secretFilters() {
  const controls = document.querySelector(".secret-filters");
  const field = document.getElementById("secret-q");
  const count = document.getElementById("secret-count");
  const reset = document.getElementById("secret-reset");
  const empty = document.getElementById("secret-empty");
  const direct = document.getElementById("secret-direct");
  const buttons = Array.from(controls.querySelectorAll("[data-route]"));
  const missions = new Set(cards.filter(x => x.id === "missions").map(x => x.card.pathname));
  const secrets = cards.filter(x => x.id === "secrets");
  const routes = new Map(buttons.map(b => [b.dataset.route, b.textContent]));
  const byName = new Map();
  let selected = "all";
  let timer, ordinary = [];
  function routeFor(x) {
    const path = x.card.pathname;
    if (x.name.includes("방어구")) return "armor";
    if (path.includes("/dungeons/") || path.endsWith("/missions/xenophage/")) return "dungeons";
    if (!path.includes("/missions/") || path.endsWith("/missions/weapons-of-the-pantheon/")) return "raids";
    return missions.has(path) ? "missions" : "quests";
  }
  function filter() {
    const query = field.value.trim();
    const key = D2Site.norm(query);
    // 같은 퀘스트에서 고를 수 있는 다른 무기가 설명에 나와도, 이름을 다 쓰면 그 무기만 보여 준다.
    const exact = byName.get(key);
    let weapons = 0, armor = 0;
    for (const x of secrets) {
      x.item.hidden = (selected !== "all" && x.route !== selected) ||
        (exact ? x !== exact : !D2Site.matchesText(x.search, query));
      if (x.item.hidden) continue;
      if (x.route === "armor") armor++;
      else weapons++;
    }
    const hits = selected === "all" && !exact && key.length >= 2
      ? ordinary.filter(x => D2Site.matchesText(x.search, query)) : [];
    direct.hidden = !hits.length;
    direct.replaceChildren();
    if (hits.length) {
      const heading = document.createElement("h3");
      heading.textContent = "바로 얻는 경이 무기";
      direct.append(heading);
      for (const x of hits) {
        const link = document.createElement("a");
        link.href = "./weapons/#w=" + x.hash;
        link.textContent = x.name;
        const row = document.createElement("p");
        row.append(link, " · " + x.source);
        direct.append(row);
      }
    }
    empty.hidden = Boolean(weapons || armor || hits.length);
    reset.disabled = !field.value && selected === "all";
    clearTimeout(timer);
    timer = setTimeout(() => {
      count.textContent = [weapons && "무기 " + weapons + "개", armor && "방어구 " + armor + "개",
        hits.length && "일반 획득 " + hits.length + "개"].filter(Boolean).join(" · ") || "검색 결과 없음";
    }, 180);
  }
  function updateSources() {
    const gear = (index?.weapons || []).filter(w => w[2] || index.direct?.[w[0]]);
    const aliases = new Map(gear.map(([name, , slug, , en]) => [name, { en, guide: index.guides[slug]?.name }]));
    ordinary = gear.filter(w => index.direct?.[w[0]]).map(([name, hash, , , en]) =>
      ({ name, hash, source: index.direct[name],
        search: D2Site.searchable([name, en, D2Site.initials(D2Site.norm(name))].join("|")) }));
    byName.clear();
    for (const x of secrets) {
      const { en, guide } = aliases.get(x.name) || {};
      const key = D2Site.norm(x.name);
      byName.set(key, x);
      if (en) byName.set(D2Site.norm(en), x);
      x.route = routeFor(x);
      x.search = D2Site.searchable([x.name, en, guide, D2Site.initials(key), routes.get(x.route),
        x.card.querySelector("p").textContent, ...Array.from(x.card.querySelectorAll("li"), li => li.textContent)].join("|"));
    }
    filter();
  }
  field.addEventListener("input", e => { if (!e.isComposing) filter(); });
  field.addEventListener("compositionend", filter);
  for (const button of buttons) button.addEventListener("click", () => {
    selected = button.dataset.route;
    press(buttons, "route", selected);
    filter();
  });
  for (const button of [reset, empty.querySelector("button")]) button.addEventListener("click", () => {
    field.value = "";
    selected = "all";
    press(buttons, "route", selected);
    field.focus();
    filter();
  });
  controls.hidden = false;
  for (const button of buttons) {
    const total = document.createElement("small");
    total.textContent = secrets.filter(x => button.dataset.route === "all" || routeFor(x) === button.dataset.route).length;
    button.append(total);
  }
  updateSources();
  window.addEventListener("pageshow", filter);
  return updateSources;
}
const updateSecretSources = window.D2Site && secretFilters();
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
    const active = saved.has(x.key) || (x.other && saved.has(x.other));
    x.star.setAttribute("aria-pressed", String(Boolean(active)));
    if (saved.has(x.key)) {
      const url = new URL(x.card.href);
      if (x.id === "pinnacle") url.search = x.other ? "?from=pinnacle" : "";
      favoriteLinks.append(quickLink(x.name, url.href, names[x.id]));
    }
  }
  for (const gear of (index && window.D2Search ? D2Search.bookmarks(false) : [])) {
    favoriteLinks.append(D2Search.link(gear));
  }
  document.getElementById("favorite-count").textContent = favoriteLinks.childElementCount;
  if (!favoriteLinks.childElementCount) favoriteLinks.textContent = "공략·장비·빌드의 별을 누르거나 정신 조합을 저장해 보세요.";
}
for (const x of cards) x.star.addEventListener("click", () => {
  const on = !(saved.has(x.key) || saved.has(x.other));
  if (on) saved.add(x.key);
  else {
    saved.delete(x.key);
    saved.delete(x.other);
  }
  renderFavorites();
  const kept = save("d2_favorites", [...saved]);
  window.D2Site?.announce(!kept ? "이 창에서만 유지됩니다. 브라우저 저장 공간을 확인하세요." :
    on ? "즐겨찾기에 추가했습니다." : "즐겨찾기에서 뺐습니다.");
});

const recentLinks = document.getElementById("recent-links");
// 최근 순서대로 한 줄에 들어가는 만큼만 보인다. 창 너비나 글꼴이 바뀌면 다시 맞춘다.
function fitRecent() {
  if (recent.hidden) return;
  const links = Array.from(recentLinks.children);
  for (const link of links) link.hidden = false;
  const gap = parseFloat(getComputedStyle(recentLinks).columnGap) || 0;
  let room = recentLinks.clientWidth + 1;
  const widths = links.map(link => link.offsetWidth);
  links.forEach((link, i) => {
    room -= widths[i] + (i && gap);
    link.hidden = i > 0 && room < 0;
  });
}
// 숨긴 카드의 너비는 자식에 반영되지 않는다. 부모의 남은 자리가 늘어날 때도 다시 계산한다.
new ResizeObserver(fitRecent).observe(recent);
document.fonts.ready.then(fitRecent);
function renderRecent() {
  recentLinks.replaceChildren();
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
    const tab = entry.secrets && shortcut ? [entry.section, shortcut.name] :
      entry.section === "sec-overview" ? ["sec-overview", "한눈에"] :
      guide.sections.find(([id]) => id === entry.section);
    const from = entry.secrets ? "secrets" :
      /^(?:pantheon|pinnacle(?:\/(?:mission|crawl|onslaught|matchmade))?)$/.test(entry.from) ? entry.from : "";
    const path = "./" + entry.slug + "/" + (from ? "?from=" + from : "");
    const link = quickLink("", path + (tab ? "#" + tab[0] : ""), tab?.[1] || "처음");
    link.title = guide.name + " · " + (tab?.[1] || "처음");
    const name = document.createElement("b");
    name.textContent = guide.name;
    link.prepend(name);
    // 숨겨진 경이는 무기마다 카드가 따로 있어, 읽던 구간의 카드 그림을 먼저 찾는다.
    const picture = (shortcut || cards.find(x => x.card.pathname === link.pathname))?.card.querySelector("img");
    const img = document.createElement("img");
    img.src = picture ? picture.src : "./assets/cards/beginner_hero.webp";
    img.alt = "";
    link.prepend(img);
    recentLinks.append(link);
    if (recentLinks.childElementCount === 3) break;
  }
  recent.hidden = !recentLinks.childElementCount;
  fitRecent();
}
document.getElementById("clear-recent").addEventListener("click", () => {
  save("d2_recent", []);
  recent.hidden = true;
  document.querySelector(".kind-group [aria-pressed=true]").focus();
});
function renderProgress(changed) {
  for (const x of cards) {
    const [path, anchor] = x.key.slice(x.id.length + 1).split("#");
    // 선택 보상은 퀘스트 하나의 진행도를 공유한다. 레이드·던전의 특정 구간에는 전체 진행도를 붙이지 않는다.
    if (anchor && !anchor.startsWith("sec-weapon-")) continue;
    const guide = index?.guides[path.slice(0, -1)];
    if (!guide || (changed && guide.key !== changed)) continue;
    const state = read(guide.key, {});
    const done = guide.checks.filter(id => state[id] === true).length;
    if (!done) {
      x.progress?.remove();
      x.progress = null;
      continue;
    }
    // 앞 구간을 건너뛰었어도 마지막으로 끝낸 구간의 다음부터 잇는다.
    const encs = guide.checks.filter(id => id.startsWith("enc-"));
    const last = encs.findLastIndex(id => state[id] === true);
    const next = encs[last + 1] || encs.find(id => state[id] !== true);
    const section = next && guide.sections.find(([id]) => id === "sec-" + next.slice(4));
    const link = x.progress || document.createElement("a");
    const count = (done === guide.checks.length ? "완료 " : "진행 ") + done + "/" + guide.checks.length;
    link.className = "resume-guide";
    link.textContent = count + (section ? " →" : "");
    link.title = count + " · " + x.name + " " + (section ? section[1] + " 이어하기" : "체크리스트 보기");
    link.setAttribute("aria-label", link.title);
    link.href = x.card.href.split("#")[0] + "#" + (section ? section[0] : "sec-checklist");
    if (!x.progress) x.item.append(link);
    x.progress = link;
  }
}
function refreshLibrary() {
  saved = new Set(records("d2_favorites"));
  // 한 장이던 직업별 월도를 저장한 경우 세 무기의 바로가기를 모두 살린다.
  const glaives = "secrets/missions/exotic-glaives/";
  if (saved.delete(glaives)) {
    for (const x of cards) if (x.key.startsWith(glaives + "#")) saved.add(x.key);
  }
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
    updateSecretSources();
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

// 보상표와 번지 아이콘은 비교 창을 처음 열 때만 요청한다.
function initLootComparison() {
  const dialog = document.getElementById("loot-dialog");
  const pair = dialog.querySelector(".loot-pair");
  const status = dialog.querySelector("[role=status]");
  const source = new URL(document.currentScript.src);
  const activities = panels.filter(p => p.id === "raids" || p.id === "dungeons");
  const choices = new Map(activities.flatMap(p => p.cards.map(x => [x.card.getAttribute("href").slice(2), x])));
  const selects = [];
  const remembered = new Map();
  let loading = false;
  let restore;

  // 양쪽 모두 같은 번호의 전투일 때만 줄을 맞춘다. 공통 보상과 마지막 상자는 따로 둔다.
  const heights = new WeakMap();
  const align = new ResizeObserver(entries => {
    if (!dialog.open) return;
    for (const entry of entries) heights.set(entry.target, entry.borderBoxSize[0].blockSize);
    const [left, right] = [...pair.querySelectorAll(".loot-rows")].map(body => body.children);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const a = left[i], b = right[i];
      const same = a?.dataset.encounter && a.dataset.encounter === b?.dataset.encounter;
      const height = same ? Math.ceil(Math.max(heights.get(a.firstChild) || 0, heights.get(b.firstChild) || 0)) + "px" : "";
      if (a) a.style.minHeight = height;
      if (b) b.style.minHeight = height;
    }
    if (restore) {
      // 같은 무기가 여러 전투에서 나오면 실제로 눌렀던 줄로 돌아간다.
      const links = [...pair.querySelectorAll("a")].filter(a => a.href === restore.href);
      const target = links[restore.occurrence] || links[0];
      target?.focus({ preventScroll: true });
      pair.querySelectorAll(".loot-rows").forEach((el, i) => { el.scrollTop = restore.scroll[i]; });
      restore = null;
    }
  });

  function link(url, text) {
    const a = document.createElement("a");
    a.href = url;
    a.textContent = text;
    return a;
  }
  function draw(select) {
    const path = select.value;
    const { rows, sets } = D2_LOOT.activities[path];
    const column = select.closest("section");
    const card = choices.get(path);
    column.querySelector("header img").src = card.card.querySelector(".raid-thumb").src;
    const details = link("./" + path + "#sec-loot", "획득 조건과 드랍표");
    details.setAttribute("aria-label", card.name + " 획득 조건과 드랍표");
    column.querySelector(".loot-links").replaceChildren(details,
      ...sets.map(([id, name]) => link("./armor/#s" + id, name + " 세트")));
    const body = column.querySelector(".loot-rows");
    for (const old of body.children) align.unobserve(old.firstChild);
    body.replaceChildren();
    for (const [label, armor, weapons, notes] of rows) {
      const block = document.createElement("div");
      block.dataset.encounter = label.match(/^\d+넴/)?.[0] || "";
      const row = document.createElement("div");
      row.innerHTML = "<h3></h3><div class='loot-weapons'></div>";
      const title = row.firstChild;
      title.textContent = label;
      if (armor) {
        const parts = document.createElement("span");
        parts.textContent = armor;
        title.append(parts);
      }
      for (const id of weapons) {
        const [name, type, icon, exotic] = D2_LOOT.weapons[id];
        const a = link("./weapons/#w=" + id, "");
        if (exotic) a.className = "exotic";
        const img = new Image(52, 52);
        img.alt = "";
        img.onerror = () => { img.hidden = true; };
        img.src = "https://www.bungie.net/common/destiny2_content/icons/" + icon;
        const text = document.createElement("span");
        const small = document.createElement("small");
        small.textContent = (exotic ? "경이 · " : "") + type;
        text.append(name, small);
        a.append(img, text);
        row.lastChild.append(a);
      }
      for (const note of notes) {
        const p = document.createElement("p");
        p.textContent = note;
        row.append(p);
      }
      block.append(row);
      body.append(block);
      align.observe(row);
    }
    body.scrollTop = 0;
    for (const other of selects) {
      if (other !== select) other.querySelectorAll("option").forEach(o => { o.disabled = o.value === path; });
    }
  }

  function populate() {
    if (!selects.length) {
      for (const side of ["왼쪽", "오른쪽"]) {
        const column = document.createElement("section");
        column.innerHTML = '<header><img alt=""><select></select></header><div class="loot-links"></div><div class="loot-rows" tabindex="0" role="region"></div>';
        const select = column.querySelector("select");
        select.setAttribute("aria-label", side + " 활동");
        column.querySelector(".loot-rows").setAttribute("aria-label", side + " 보상 목록");
        for (const panel of activities) {
          const group = document.createElement("optgroup");
          group.label = names[panel.id];
          for (const [path, x] of choices) if (x.id === panel.id) group.append(new Option(x.name, path));
          select.append(group);
        }
        select.addEventListener("change", () => {
          draw(select);
          remembered.set(kind, selects.map(s => s.value));
        });
        selects.push(select);
        pair.append(column);
      }
    }
    const defaults = activities.find(p => p.id === kind) || activities[0];
    const paths = remembered.get(kind) || Array.from(defaults.grid.querySelectorAll(".raid-card"), a => a.getAttribute("href").slice(2));
    selects.forEach((select, i) => { select.value = paths[i]; });
    selects.forEach(draw);
    status.textContent = "양쪽 활동을 골라 전투별 장비를 비교하세요. 무기 이름을 누르면 도감에서 추천 특성을 볼 수 있습니다.";
  }

  function open() {
    if (window.D2_LOOT) populate();
    else if (!loading) {
      loading = true;
      status.textContent = "보상표를 불러오는 중입니다.";
      const script = document.createElement("script");
      script.src = new URL("compare-loot.js" + source.search, source).href;
      script.onload = script.onerror = () => {
        loading = false;
        script.remove();
        if (!dialog.open) return;
        if (window.D2_LOOT) populate();
        else {
          status.textContent = "보상표를 불러오지 못했습니다. ";
          const retry = document.createElement("button");
          retry.textContent = "다시 시도";
          retry.onclick = open;
          status.append(retry);
        }
      };
      document.head.append(script);
    }
    if (!dialog.open) dialog.showModal();
  }
  document.getElementById("compare-loot").addEventListener("click", open);
  for (const button of document.querySelectorAll("#rotation [data-pair]")) {
    button.addEventListener("click", () => {
      const links = document.querySelectorAll("#week-" + button.dataset.pair + " a");
      const paths = Array.from(links, a => a.getAttribute("href").slice(2));
      if (paths.length !== 2 || !paths.every(path => choices.has(path))) return;
      button.closest("dialog").close();
      remembered.set(kind, paths);
      open();
    });
  }
  // 도감이나 공략을 보고 뒤로 왔을 때만 비교 대상을 복원한다. 주소와 영구 저장소는 건드리지 않는다.
  pair.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const occurrence = [...pair.querySelectorAll("a")].filter(a => a.href === link.href).indexOf(link);
    const loot = { paths: selects.map(s => s.value), href: link.href, occurrence,
      scroll: [...pair.querySelectorAll(".loot-rows")].map(el => el.scrollTop) };
    history.replaceState({ ...history.state, loot }, "");
  });
  addEventListener("pageshow", event => {
    const saved = history.state?.loot;
    if (!saved) return;
    const state = { ...history.state };
    delete state.loot;
    history.replaceState(state, "");
    if (dialog.open || (!event.persisted && performance.getEntriesByType("navigation")[0]?.type !== "back_forward")) return;
    if (!saved.paths.every(path => choices.has(path))) return;
    remembered.set(kind, saved.paths);
    restore = saved;
    open();
  });
}
initLootComparison();
