// 같은 출처의 실제 사이트를 미리보기 안에서만 꾸민다. 본문과 진행도 로직은 원본을 쓴다.
import { decorate } from "./menu.js?v=20261230d";
const LOOKS = { night: "night", navy: "navy" };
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
let sheet;
// ?bare=1이면 비교 도구를 숨긴 채 연다.
if (params.has("bare")) expand.setAttribute("aria-pressed", "true");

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
  // 새 시안은 궤도의 배치 규칙을 그대로 쓰므로 테마 이름을 유지하고 색만 따로 표시한다.
  const look = LOOKS[theme];
  if (!look && doc.documentElement.dataset.look) return void doc.location.reload();
  doc.documentElement.dataset.theme = look ? "orbit" : theme;
  if (look) decorate(doc, root, look);
  if (align) align();
  else if (doc.querySelector(".hub-main")) {
    doc.defaultView.scrollTo({ top: 0, behavior: "instant" });
  }
}

frame.addEventListener("load", () => {
  const doc = frame.contentDocument;
  if (!doc || doc.location.href === "about:blank") return;
  if (doc.querySelector(".hub-main")) prepareFeature(doc);
  doc.documentElement.style.scrollBehavior = "auto";
  doc.documentElement.style.overflowAnchor = "none";
  identifyPage(doc);
  doc.defaultView.addEventListener("hashchange", () => identifyPage(doc));
  doc.addEventListener("click", e => {
    if (e.target.closest("[data-kind], .topbar-tabs a")) {
      requestAnimationFrame(() => identifyPage(doc));
    }
  });
  sheet = doc.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL("themes.css?v=20261221a", location.href);
  const menuSheet = doc.createElement("link");
  menuSheet.rel = "stylesheet";
  menuSheet.href = new URL("menu.css?v=20261230d", location.href);
  doc.head.append(menuSheet);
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

// 궤도는 실제 사이트와 같은 화면이다. 전술실에만 선택한 활동의 큰 그림을 추가한다.
function prepareFeature(doc) {
  const cards = doc.querySelectorAll(".raid-card");
  const feature = doc.createElement("a");
  feature.className = "feature";
  doc.querySelector(".list-panel").parentElement.append(feature);
  function select(card) {
    if (!card || card.classList.contains("selected")) return;
    doc.querySelector(".raid-card.selected")?.classList.remove("selected");
    card.classList.add("selected");
    feature.href = card.href;
    feature.replaceChildren(...Array.from(card.children, el => el.cloneNode(true)));
    const action = doc.createElement("span");
    action.className = "cta";
    action.textContent = "공략 페이지 열기";
    feature.querySelector(".raid-body").append(action);
  }
  function selectFirst() {
    select(doc.querySelector(".list-panel:not([hidden]) .raid-card"));
  }
  doc.addEventListener("click", event => {
    if (event.target.closest(".sort-btn")) selectFirst();
  });
  doc.defaultView.addEventListener("hashchange", selectFirst);
  for (const panel of doc.querySelectorAll(".list-panel")) {
    panel.addEventListener("beforematch", selectFirst);
  }
  cards.forEach(card => {
    for (const event of ["pointerenter", "focus"]) {
      card.addEventListener(event, () => {
        if (theme === "ops") select(card);
      });
    }
  });
  selectFirst();
}

pages.value = Object.hasOwn(routes, params.get("page")) ? params.get("page") : "home";
showPage();
