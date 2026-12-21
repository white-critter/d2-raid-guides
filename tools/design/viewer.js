// 같은 출처의 실제 사이트를 미리보기 안에서만 꾸민다. 본문과 진행도 로직은 원본을 쓴다.
const frame = document.querySelector("iframe");
const pages = document.querySelector("select");
const choices = [...document.querySelectorAll("[data-theme]")];
const expand = document.querySelector("#expand");
const root = new URL("../../", location.href);
const routes = {
  home: "./", dungeons: "./#dungeons", overview: "vog/", oracle: "vog/#sec-2",
  weapons: "weapons/", armor: "armor/", builds: "builds/", beginner: "beginner/"
};
const params = new URLSearchParams(location.search);
let theme = choices.find(b => b.dataset.theme === params.get("theme"))?.dataset.theme || "orbit";
let undoHub;
let sheet;

function saveChoice() {
  for (const b of choices) b.setAttribute("aria-pressed", b.dataset.theme === theme);
  const url = new URL(location.href);
  url.searchParams.set("theme", theme);
  if (pages.value === "other") url.searchParams.delete("page");
  else url.searchParams.set("page", pages.value);
  history.replaceState(null, "", url);
}

function identifyPage(doc) {
  const loc = doc.location;
  const match = Object.entries(routes).find(([key, path]) => {
    const url = new URL(path, root);
    if (loc.pathname !== url.pathname) return false;
    return !["home", "dungeons", "overview", "oracle"].includes(key) || loc.hash === url.hash;
  });
  pages.value = match?.[0] || (loc.pathname === root.pathname ? "home" : "other");
  saveChoice();
}

function showPage() {
  saveChoice();
  frame.src = new URL(routes[pages.value], root);
}

// 화면 높이, 글꼴, 이미지 높이 제한이 바뀌어도 읽고 있던 구간을 유지한다.
function rememberSection(doc) {
  const anchor = [...doc.querySelectorAll(".main-content > section[id]")]
    .find(el => {
      const rect = el.getBoundingClientRect();
      return rect.top <= 100 && rect.bottom > 100;
    });
  if (!anchor) return;
  const offset = anchor.getBoundingClientRect().top;
  const align = () => {
    if (doc === frame.contentDocument) {
      doc.defaultView.scrollBy({ top: anchor.getBoundingClientRect().top - offset, behavior: "instant" });
    }
  };
  requestAnimationFrame(() => {
    if (doc === frame.contentDocument) doc.fonts.ready.then(align);
  });
  return align;
}

function switchTheme() {
  saveChoice();
  const doc = frame.contentDocument;
  if (!doc || !sheet || sheet.ownerDocument !== doc) return;
  const align = doc.documentElement.dataset.theme && rememberSection(doc);
  sheet.media = theme === "current" ? "not all" : "all";
  doc.documentElement.dataset.theme = theme;
  if (theme === "current") {
    undoHub?.();
    undoHub = null;
  } else if (!undoHub && doc.querySelector(".hub-main")) {
    undoHub = decorateHub(doc);
  }
  if (align) align();
  else if (doc.querySelector(".hub-main")) {
    doc.defaultView.scrollTo({ top: 0, behavior: "instant" });
  }
}

frame.addEventListener("load", () => {
  const doc = frame.contentDocument;
  if (!doc || doc.location.href === "about:blank") return;
  undoHub = null;
  doc.documentElement.style.scrollBehavior = "auto";
  doc.documentElement.style.overflowAnchor = "none";
  // 원본의 동작 줄이기 규칙이 시안을 바꿀 때 높이에도 전환 효과를 적용하지 않도록 한다.
  const motion = doc.createElement("style");
  motion.media = "(prefers-reduced-motion: reduce)";
  motion.textContent = "*, *::before, *::after { transition-property: none; }";
  doc.head.append(motion);
  identifyPage(doc);
  doc.defaultView.addEventListener("hashchange", () => identifyPage(doc));
  doc.addEventListener("click", e => {
    if (e.target.closest("[data-kind], .topbar-tabs a")) {
      requestAnimationFrame(() => identifyPage(doc));
    }
  });
  sheet = doc.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL("themes.css", location.href);
  sheet.addEventListener("load", async () => {
    // 제목 글꼴과 지도의 크기가 결정된 뒤 처음 요청한 구간을 고정한다.
    await new Promise(resolve => requestAnimationFrame(resolve));
    await doc.fonts.ready;
    if (doc !== frame.contentDocument) return;
    const target = doc.getElementById(doc.location.hash.slice(1));
    if (target?.matches(".section-block")) target.scrollIntoView({ behavior: "instant" });
    if (doc.querySelector(".hub-main")) doc.defaultView.scrollTo(0, 0);
  }, { once: true });
  doc.head.append(sheet);
  const cover = doc.querySelector(".hero-media img");
  if (cover) doc.documentElement.style.setProperty("--cover", 'url("' + cover.src + '")');
  switchTheme();
});

choices.forEach(button => button.onclick = () => {
  theme = button.dataset.theme;
  switchTheme();
});
pages.onchange = showPage;
expand.onclick = () => {
  const align = frame.contentDocument && rememberSection(frame.contentDocument);
  const hide = expand.getAttribute("aria-pressed") !== "true";
  expand.setAttribute("aria-pressed", hide);
  expand.title = hide ? "시안 비교 도구 열기" : "비교 도구 숨기기";
  expand.setAttribute("aria-label", expand.title);
  align?.();
};

// 도구 바로가기와 검색에 쓰는 선 아이콘. 지도와 키 아트는 원본 페이지의 이미지를 그대로 둔다.
const paths = {
  star: "M24 2 30 18 46 24 30 30 24 46 18 30 2 24 18 18Z M24 15 27 21 33 24 27 27 24 33 21 27 15 24 21 21Z M9 15A18 18 0 0 1 15 9M33 9A18 18 0 0 1 39 15M39 33A18 18 0 0 1 33 39M15 39A18 18 0 0 1 9 33",
  weapon: "M4 30 15 19H24L34 9 39 14 25 28H20L17 35 12 40 9 37 13 29 7 33Z M37 11 44 4M20 19 28 11M17 26 20 23M22 28 28 34 32 30 27 26",
  armor: "M18 6 7 11 4 22 12 25 14 38 24 43 34 38 36 25 44 22 41 11 30 6 28 12H20Z M11 17 24 24 37 17 M16 28 24 32 32 28 M24 24V32",
  build: "M24 4 44 15 24 26 4 15Z M4 24 24 35 44 24 M4 33 24 44 44 33 M24 12 30 15 24 18 18 15Z",
  learn: "M4 9Q15 8 24 15 33 8 44 9V35Q32 34 24 40 16 34 4 35Z M24 15V40 M10 18 18 20M10 25 18 27M30 20 38 18M30 27 38 25",
  search: "M34 20A14 14 0 1 1 6 20A14 14 0 1 1 34 20 M30 30 43 43",
  down: "M10 18 24 32 38 18"
};

function icon(doc, name) {
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = doc.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.classList.add("symbol", name);
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

function decorateHub(doc) {
  const controller = new AbortController();
  const opts = { signal: controller.signal };
  const header = doc.querySelector(".hero");
  const form = doc.querySelector(".tool-card form");
  const original = form.parentElement;
  const submit = form.querySelector("button");
  const tools = [...doc.querySelectorAll(".tool-card")];
  const cards = [...doc.querySelectorAll(".raid-card")];
  const mark = icon(doc, "star");
  doc.querySelector(".hero-title").prepend(mark);
  header.append(form);
  submit.prepend(icon(doc, "search"));

  function closeMenus() {
    tools.forEach(tool => tool.querySelector("button").setAttribute("aria-expanded", "false"));
  }
  tools.forEach((tool, i) => {
    const heading = tool.querySelector("h2");
    heading.querySelector("a").prepend(icon(doc, ["weapon", "armor", "build", "learn"][i]));
    const button = doc.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", heading.textContent + " 바로가기 목록");
    button.setAttribute("aria-expanded", "false");
    button.append(icon(doc, "down"));
    button.onclick = () => {
      const open = button.getAttribute("aria-expanded") === "true";
      closeMenus();
      button.setAttribute("aria-expanded", !open);
    };
    heading.append(button);
  });
  doc.addEventListener("click", e => {
    if (!e.target.closest(".tool-card")) closeMenus();
    if (e.target.closest(".sort-btn")) selectFirst();
  }, opts);
  doc.addEventListener("focusin", e => {
    if (!e.target.closest(".tool-card:has([aria-expanded=true])")) closeMenus();
  }, opts);
  doc.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = doc.querySelector(".tool-card [aria-expanded=true]");
    open?.focus();
    closeMenus();
  }, opts);

  // 전술실의 큰 그림은 마우스 또는 키보드로 고른 항목을 따라간다.
  const feature = doc.createElement("a");
  feature.className = "feature";
  doc.querySelector(".list-panel").parentElement.append(feature);
  function select(card) {
    if (!card || card.classList.contains("selected")) return;
    doc.querySelector(".raid-card.selected")?.classList.remove("selected");
    card.classList.add("selected");
    feature.href = card.href;
    feature.replaceChildren(...Array.from(card.children, el => el.cloneNode(true)));
  }
  function selectFirst() {
    select(doc.querySelector(".list-panel:not([hidden]) .raid-card"));
  }
  doc.defaultView.addEventListener("hashchange", selectFirst, opts);
  for (const panel of doc.querySelectorAll(".list-panel")) {
    panel.addEventListener("beforematch", selectFirst, opts);
  }
  cards.forEach(card => {
    card.querySelector("h2").after(card.querySelector(".diff"));
    for (const event of ["pointerenter", "focus"]) {
      card.addEventListener(event, () => {
        if (theme === "ops") select(card);
      }, opts);
    }
  });
  selectFirst();
  return () => {
    controller.abort();
    feature.remove();
    mark.remove();
    submit.querySelector("svg").remove();
    for (const tool of tools) {
      tool.querySelector("h2 button").remove();
      tool.querySelector("h2 svg").remove();
    }
    original.querySelector("p").after(form);
    cards.forEach(card => {
      card.classList.remove("selected");
      card.querySelector(".raid-media").append(card.querySelector(".diff"));
    });
  };
}

pages.value = Object.hasOwn(routes, params.get("page")) ? params.get("page") : "home";
showPage();
