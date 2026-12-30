// 게임 메뉴 시안. 실제 페이지를 연 뒤 미리보기 안에서만 위쪽 메뉴와 배치를 바꾼다. 본문과 저장 자료는 건드리지 않는다.
// 문양은 이 사이트용으로 직접 그린 것이다.
const PLATE = "M24 2 42 12V42L24 54 6 42V12Z";
const GLYPHS = {
  raids: "M24 15v7M24 34v7M12.7 21.5l6 3.5M29.3 31l6 3.5M35.3 21.5l-6 3.5M18.7 31l-6 3.5M24 23.5l4 2.3v4.6l-4 2.3-4-2.3v-4.6Z",
  dungeons: "M14 41V25a10 10 0 0 1 20 0V41M20.6 41V17M27.4 41V17M14 30H34",
  pinnacle: "M12 38 24 17 36 38M18 38 24 28 30 38",
  missions: "M24 14 34 23 30 38H18L14 23ZM14 23H34M24 14 19.5 23 24 38 28.5 23Z",
  secrets: "M12 28Q24 14 36 28Q24 42 12 28ZM24 23.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9"
};
const LINKS = [
  ["./", "공략"], ["weapons/", "무기·퍽"], ["armor/", "방어구 세트"],
  ["exotic-armor/", "경이 방어구"], ["builds/", "빌드"], ["beginner/", "뉴비 가이드"]
];
const JUMPS = [
  ["weapons/?roll=1", "3·4번 퍽 조합 찾기"], ["weapons/#t=m", "내 무기 판정"], ["exotic-armor/mine/", "내 직업 아이템 판정"],
  ["exotic-armor/#s=4", "정신 조합 추천"], ["armor/#plan", "경이와 세트 맞추기"], ["beginner/#sec-first", "첫 던전·첫 레이드"]
];

function el(doc, tag, cls, html = "") {
  const node = doc.createElement(tag);
  node.className = cls;
  node.innerHTML = html;
  return node;
}

function menu(doc, root) {
  const here = LINKS.slice(1).find(([path]) => doc.location.pathname.startsWith(new URL(path, root).pathname))?.[0] || "./";
  const nav = el(doc, "div", "gm-nav", `
    <a class="gm-brand" href="${root}" aria-label="처음 화면"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2 30 18 46 24 30 30 24 46 18 30 2 24 18 18Z"/></svg></a>
    <nav aria-label="사이트 메뉴">${LINKS.map(([path, name]) =>
      `<a href="${new URL(path, root)}"${path === here ? ' aria-current="page"' : ""}>${name}</a>`).join("")}</nav>`);
  return nav;
}

function hub(doc, root) {
  const head = el(doc, "header", "gm-head");
  const nav = menu(doc, root);
  head.append(nav);
  doc.querySelector(".container").before(head);
  nav.append(doc.querySelector(".hero form"));
  doc.body.prepend(el(doc, "div", "gm-art", `<img src="${new URL("kings-fall/images/hero_kf.jpg", root)}" alt="">`));
  doc.querySelector(".tool-grid").replaceWith(el(doc, "nav", "gm-jumps",
    "<strong>바로가기</strong>" + JUMPS.map(([path, name]) => `<a href="${new URL(path, root)}">${name}</a>`).join("")));
  for (const button of doc.querySelectorAll("[data-kind]")) {
    button.insertAdjacentHTML("afterbegin",
      `<svg viewBox="0 0 48 56" aria-hidden="true"><path class="gm-plate" d="${PLATE}"/><path class="gm-glyph" d="${GLYPHS[button.dataset.kind]}"/></svg>`);
  }
  const recent = doc.querySelector(".recent");
  doc.querySelector(".kind-group").after(recent);
  for (const link of recent.querySelectorAll("a")) {
    const path = link.pathname;
    const img = [...doc.querySelectorAll(".raid-card")].find(card => card.pathname === path)?.querySelector("img");
    if (img) link.append(el(doc, "i", "", `<img src="${img.src}" alt="">`));
  }
}

// 반쪽 창에서는 핵심 카드 아래에 남은 높이를 재서 지도를 그 안에 맞춘다.
function fitMaps(doc) {
  const win = doc.defaultView;
  const zoom = 0.82;
  const bar = doc.querySelector(".topbar-inner").getBoundingClientRect().height;
  for (const section of doc.querySelectorAll(".encounter-section")) {
    const map = section.querySelector(":scope > .key-card + .diagram-figure");
    const box = map?.querySelector(":scope > .zoom-trigger, :scope > .img-switcher > .img-switcher-panel:not([hidden]) > .zoom-trigger");
    if (!box) continue;
    const chrome = map.getBoundingClientRect().height - box.getBoundingClientRect().height;
    const above = map.getBoundingClientRect().top - section.getBoundingClientRect().top;
    const room = win.innerHeight - bar - 6 - above - chrome - 6;
    section.style.setProperty("--map-room", Math.max(300, room) / zoom + "px");
  }
}

function guide(doc, root) {
  const bar = doc.querySelector(".topbar-nav");
  const nav = menu(doc, root);
  bar.prepend(nav);
  const win = doc.defaultView;
  const sync = () => {
    const height = nav.getBoundingClientRect().height;
    bar.style.setProperty("--gm-nav", height / 0.82 + "px");
    // guide.js는 상단 바 전체 높이로 이동 여백을 잡으므로 고정되는 탭 줄 높이로 다시 맞춘다.
    doc.documentElement.style.setProperty("scroll-padding-top", bar.getBoundingClientRect().height - height + 6 + "px", "important");
    fitMaps(doc);
  };
  new win.ResizeObserver(sync).observe(doc.body);
  win.addEventListener("resize", sync);
  doc.addEventListener("click", () => win.requestAnimationFrame(sync));
  sync();
}

function tool(doc, root) {
  doc.querySelector(".topbar-nav").prepend(menu(doc, root));
  const filters = doc.getElementById("filters");
  if (!filters || !doc.location.pathname.endsWith("/weapons/")) return;
  let more = false;
  const arrange = () => {
    watch.disconnect();
    const group = name => filters.querySelector(`[data-f="${name}"]`)?.closest(".fgroup");
    const type = group("ty");
    if (type && !filters.querySelector(".gm-more")) {
      const picked = type.querySelector("[aria-pressed=true]").textContent;
      const open = el(doc, "button", "fchip gm-type", `무기군 <b>${picked}</b>`);
      open.type = "button";
      open.setAttribute("aria-expanded", "false");
      open.onclick = () => open.setAttribute("aria-expanded", type.classList.toggle("is-open"));
      type.prepend(open);
      type.classList.add("gm-types");
      const extra = [group("am"), group("k")];
      const used = extra.filter(g => g.querySelector("[aria-pressed=true]").dataset.v).length;
      const button = el(doc, "button", "fchip gm-more", `${more ? "조건 접기" : "조건 더 보기"}${used ? ` <b>${used}</b>` : ""}`);
      button.type = "button";
      button.onclick = () => { more = !more; filters.classList.toggle("is-more", more); button.firstChild.data = more ? "조건 접기" : "조건 더 보기"; };
      extra.forEach(g => g.classList.add("gm-extra"));
      filters.classList.toggle("is-more", more);
      filters.querySelector(".roll-filter").before(button);
    }
    watch.observe(filters, { childList: true });
  };
  const watch = new doc.defaultView.MutationObserver(arrange);
  arrange();
  // 넓은 창에서는 도움말 대신 첫 무기를 보여 준다.
  if (doc.defaultView.innerWidth > 774 && !doc.location.hash) {
    doc.querySelector(".dex-item")?.click();
    setTimeout(() => {
      doc.activeElement?.blur();
      doc.getElementById("list").scrollTop = 0;
    }, 300);
  }
}

// 한 번 꾸민 페이지는 색만 바꾼다.
export function decorate(doc, root, look) {
  const html = doc.documentElement;
  if (!html.dataset.look) {
    if (doc.querySelector(".hub-main")) hub(doc, root);
    else if (doc.querySelector(".topbar-tabs")) guide(doc, root);
    else if (doc.querySelector(".topbar-nav")) tool(doc, root);
  }
  html.dataset.look = look;
}
