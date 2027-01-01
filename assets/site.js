"use strict";

// 모든 화면에서 공통으로 쓰는 검색 단추와 링크 도구. 공략·도감에서는
// 통합 색인과 결과 목록 코드를 검색창을 처음 열 때만 불러온다.
(() => {
  // 이 파일이 지연 스크립트 가운데 가장 먼저 실행되므로 뒤의 자료·화면 스크립트가 오지 않으면 모두 여기로 온다.
  let warned = false;
  document.addEventListener("error", e => {
    const el = e.target;
    if (el instanceof HTMLImageElement) {
      finishImage(el, false);
      // 번지 아이콘은 깨진 그림 표시 대신 자리만 비운다. 고정한 그림의 실패는 아래에서 따로 알린다.
      // visibility로 숨기면 눌리지 않아, ‘그림 고정’으로 골랐을 때 불러올 수 없다는 알림이 나오지 않는다.
      if (el.src.startsWith("https://www.bungie.net/") && !el.closest(".picture-dock")) el.style.opacity = "0";
      return;
    }
    // 검색 자료처럼 나중에 넣는 스크립트는 defer가 아니고, 쓰는 자리에서 ‘다시 시도’를 보여 준다.
    if (!(el instanceof HTMLScriptElement) || !el.defer) return;
    document.documentElement.classList.add("load-failed");
    if (warned) return;
    warned = true;
    const note = document.createElement("p");
    note.id = "load-failed";
    note.setAttribute("role", "alert");
    note.innerHTML = '화면 일부를 불러오지 못했습니다. <button type="button">새로고침</button><button type="button">닫기</button>';
    note.firstElementChild.addEventListener("click", () => location.reload());
    note.lastElementChild.addEventListener("click", () => note.remove());
    document.body.append(note);
  }, true);
  // 같은 img에 다른 그림을 넣어 다시 쓰는 화면이 있다. 받아 오면 숨긴 것을 되돌린다.
  document.addEventListener("load", e => {
    if (!(e.target instanceof HTMLImageElement)) return;
    if (e.target.style.opacity === "0") e.target.style.opacity = "";
    finishImage(e.target, true);
  }, true);

  const source = new URL(document.currentScript.src);
  const home = new URL("../", source);
  const hub = document.getElementById("dex-q");
  const firstIndex = hub && new Promise(resolve =>
    document.addEventListener("DOMContentLoaded", resolve, { once: true }));
  const base = hub ? "./" : new URL(home).href;
  const pinKey = "d2_gear_favorites_v1";
  const lists = [pinKey, "d2_exotic_armor_favorites_v1", "d2_exotic_armor_pairs_v1", "d2_favorites"];
  const records = key => {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) return saved;
    } catch { /* 저장을 막은 창도 열람할 수 있다. */ }
    return [];
  };
  const esc = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const norm = s => s.normalize("NFC").toLowerCase().replace(/[\s·:'"’.,()\-/+]/g, "");
  const initials = s => Array.from(s, c => {
    const n = c.charCodeAt(0) - 0xac00;
    return n >= 0 && n < 11172 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(n / 588)] : c;
  }).join("");
  const terms = q => q.trim().split(/[\s+]+/).map(norm).filter(Boolean);
  const shortSpirit = name => name.replace(/의? 정신$/, "");
  // 이름 중간에도 공백이 있다. 두 이름이 갈릴 수 있는 곳만 보고, 같은 이름의
  // 다른 퍽과 3·4번이 뒤집힌 조합도 각각 실제 출시판이 있는지 확인한다.
  function rollLookup(names, english, available) {
    const ids = new Map();
    let longest = 0;
    names.forEach((name, i) => {
      for (const key of [norm(name), norm(english[i]), initials(norm(name))]) {
        if (!ids.has(key)) ids.set(key, new Set());
        ids.get(key).add(i);
        longest = Math.max(key.length, longest);
      }
    });
    return text => {
      const q = norm(text);
      if (!q || q.length > longest * 2 || (/^[ㄱ-ㅎ]+$/.test(q) && q.length < 4)) return [];
      const hits = [], reverse = [];
      for (let i = 1; i < q.length; i++) {
        const left = ids.get(q.slice(0, i)), right = ids.get(q.slice(i));
        if (!left || !right) continue;
        for (const l of left) for (const r of right) {
          hits.push([l, r]);
          reverse.push([r, l]);
        }
      }
      const used = new Set();
      return hits.concat(reverse).filter(([l, r]) => {
        const key = l + "," + r;
        if (used.has(key)) return false;
        used.add(key);
        return available(l, r);
      });
    };
  }
  const jobs = ["타이탄", "헌터", "워록"];
  const elements = { arc: ["전기", 2], solar: ["태양", 3], void: ["공허", 4], stasis: ["시공", 6], strand: ["초월", 7], prism: ["프리즘", 9] };
  const buildTerms = (job, el) => {
    const c = jobs[job], name = elements[el][0];
    return [c, name, name + c, c + name];
  };
  // 직업과 속성만 입력하면 무기나 조각의 속성이 섞이지 않도록 하위직업을 한정한다.
  const subclasses = new Map();
  jobs.forEach((_, c) => {
    for (const el of Object.keys(elements)) {
      for (const term of buildTerms(c, el).slice(2)) subclasses.set(term, c + "." + el);
    }
  });
  const subclassOf = text => subclasses.get(norm(text).replace(/빌드$/, ""));
  function spiritRoll(stats, l, r) {
    const [type, first, second] = stats.left[l];
    const third = stats.right[r].find(name => name !== first && name !== second);
    return { type, names: [first, second, third] };
  }
  function spiritSummary({ type, names }) {
    return '<span class="spirit-summary"><strong>' + esc(type) + '</strong>' +
      names.map((name, i) => '<span>' + esc(name) + ' <b>' + [30, 25, 20][i] + '</b></span>').join("") + '</span>';
  }
  const situationTerms = (roles, keys, job) => keys.flatMap(key =>
    roles[key].flatMap(term => [term, job + term, term + job]));
  function searchable(text) {
    const key = norm(text);
    return { key, cho: initials(key) };
  }
  function includes(row, word) {
    return (/^[ㄱ-ㅎ]+$/.test(word) ? row.cho : row.key).includes(word);
  }
  // 같은 검색어를 장비·출시 버전마다 다시 분해하지 않는다.
  let query, key, words;
  function matchesText(row, value) {
    if (!value) return true;
    if (value !== query) {
      query = value;
      key = norm(value);
      words = terms(value);
    }
    return includes(row, key) || (words.length > 1 && words.every(word => includes(row, word)));
  }

  // 보이는 행을 먼저 그린다. 전환이 끝난 뒤 한 프레임에 한 묶음씩 추가한다.
  // 작업 함수는 더 붙일 행이 있으면 true를 반환한다. 찾기·주소 이동은 즉시 마친다.
  let entering;
  function trackArrival(animation) {
    if (!animation) return;
    const done = animation.finished.catch(() => {});
    entering = done;
    done.then(() => { if (entering === done) entering = null; });
  }
  function afterArrival(run) {
    requestAnimationFrame(() => {
      if (entering) entering.then(() => requestAnimationFrame(() => run()));
      else setTimeout(run, 0);
    });
  }
  function afterFirstPaint(region, append) {
    const events = new AbortController();
    const { signal } = events;
    region.setAttribute("aria-busy", "true");
    const stop = () => {
      events.abort();
      region.removeAttribute("aria-busy");
    };
    function run(all = false) {
      if (signal.aborted) return;
      let more;
      try { more = append(all); } finally { if (!more) stop(); }
      if (more) requestAnimationFrame(() => run());
    }
    const flush = () => run(true);
    for (const type of ["popstate", "hashchange", "beforematch"])
      addEventListener(type, flush, { capture: true, signal });
    addEventListener("keydown", e => {
      if (e.key === "F3" || e.key === "End" || ((e.ctrlKey || e.metaKey) && e.code === "KeyF")) flush();
    }, { capture: true, signal });
    afterArrival(() => run());
    return { stop, flush, signal };
  }

  // 외부 링크·뒤로 가기·필터 변경 뒤에도 선택한 행이 보이게 하되 이미 보이는 목록은 그대로 둔다.
  function revealRow(list) {
    const row = list.querySelector("[aria-current]");
    if (!row) return;
    const reveal = () => {
      const box = row.parentElement.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) {
        row.parentElement.scrollIntoView({ block: "center", behavior: "instant" });
      }
    };
    reveal();
    if (document.fonts.status === "loading") {
      const top = list.scrollTop;
      document.fonts.ready.then(() => {
        if (row.isConnected && row.hasAttribute("aria-current") && list.scrollTop === top) reveal();
      });
    }
  }

  // 화면이 바뀌는 순간을 부드럽게 잇는 도구. 움직임 줄이기를 켰으면 아무것도 하지 않는다.
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // 방금 누른 활동의 작은 사진을 원본 뒤에 깐다. 사진 파일은 브라우저 캐시를 그대로 쓴다.
  const posterKey = "d2_guide_poster";
  const hero = document.querySelector(".hero-media img");
  if (hero) {
    try {
      const [path, file, time] = JSON.parse(sessionStorage.getItem(posterKey) || "[]");
      sessionStorage.removeItem(posterKey);
      if (!hero.complete && path === location.pathname && Date.now() - time < 30000 &&
          /^[\w-]+\.webp$/.test(file)) {
        const media = hero.closest(".hero-media");
        const poster = new URL("cards/" + file, source).href;
        media.style.backgroundImage = 'url("' + poster + '")';
        media.classList.add("has-poster");
        hero.addEventListener("error", () => { hero.src = poster; }, { once: true });
        hero.addEventListener("load", () => setTimeout(() => {
          media.style.removeProperty("background-image");
          media.classList.remove("has-poster");
        }, 200), { once: true });
      }
    } catch { /* 저장이 차단되면 기본 로딩 표시를 쓴다. */ }
  }
  // 지연 로딩을 건드리지 않고 화면에 보이는 큰 그림에만 기다리는 표시를 붙인다.
  // load/error는 문서에서 한 번씩만 듣는다. 같은 그림을 이미 받았으면 다시 흐리게 하지 않는다.
  const waiting = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!target.isConnected) {
        waiting.unobserve(target);
        continue;
      }
      if (target.complete) {
        finishImage(target, target.naturalWidth > 0);
        continue;
      }
      target.classList.toggle("in-view", isIntersecting && target.classList.contains("is-arriving"));
    }
  });
  function arrive(root) {
    for (const img of root.querySelectorAll("img")) {
      if (img.complete || !img.getAttribute("src") || img.classList.contains("is-arriving")) continue;
      img.classList.add("is-arriving");
      if (img.matches(".raid-thumb, .zoomable-img, .video-facade img, .lightbox-stage img, .ea-photo img, #full")) {
        if (img.loading === "lazy") img.decoding = "async";
        waiting.observe(img);
      }
    }
  }
  function finishImage(img, ok) {
    if (!img.classList.contains("is-arriving")) return;
    const visible = img.classList.contains("in-view");
    waiting.unobserve(img);
    img.classList.remove("is-arriving", "in-view");
    // 같은 순간에 도착하는 장비 아이콘 수십 개에 각각 애니메이션 레이어를 만들지 않는다.
    if (ok && !calm.matches && (visible || img.closest(".preview-loot"))) {
      img.animate?.([{ opacity: .25 }, {}], { duration: 170, easing: "ease-out" });
    }
  }
  // 목록에서 다른 장비를 고르면 상세 내용이 겹치듯 바뀐다. 같은 장비를 다시 그릴 때는 움직이지 않는다.
  const shownKeys = new WeakMap();
  function swap(el, key) {
    const before = shownKeys.get(el);
    shownKeys.set(el, key);
    arrive(el);
    if (before === undefined || before === key || calm.matches) return;
    for (const child of el.children) child.animate([{ opacity: .6 }, {}], { duration: 125, easing: "ease-out" });
  }
  arrive(document);
  // 링크의 기본 이동은 그대로 두고, 다음 문서를 받는 동안에도 누른 메뉴가 즉시 반응한다.
  const menu = document.querySelector(".site-menu");
  const menuPaths = Array.from(menu?.querySelectorAll("a[href]") || [], link => link.pathname);
  const tab = menuPaths.indexOf(location.pathname);
  function otherMenuPage(href) {
    if (!href) return false;
    const url = new URL(href);
    return url.origin === home.origin && url.pathname !== location.pathname && menuPaths.includes(url.pathname);
  }
  const loading = document.createElement("div");
  loading.id = "site-loading";
  loading.setAttribute("role", "status");
  document.body.append(loading);
  let openingTimer, loadingTimer, warmOnOpen;
  function clearOpening() {
    clearTimeout(openingTimer);
    clearTimeout(loadingTimer);
    loading.textContent = "";
    menu?.querySelector(".is-opening")?.classList.remove("is-opening");
  }
  // 빠른 이동에서는 표시가 번쩍이지 않게 한다. 주소 안에서의 이동이나 새 탭은 건드리지 않는다.
  addEventListener("click", event => {
    const a = event.target.closest?.("a[href]");
    if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || a.target || a.hasAttribute("download") ||
        !a.href.startsWith(home.href) || a.pathname === location.pathname) return;
    clearOpening();
    const thumb = hub && !a.hash && !a.closest("#secrets") && a.querySelector(".raid-thumb");
    if (thumb?.naturalWidth) {
      try {
        sessionStorage.setItem(posterKey, JSON.stringify([a.pathname, thumb.src.split("/").pop(), Date.now()]));
      } catch { /* 원본 그림으로 연다. */ }
    }
    loadingTimer = setTimeout(() => { loading.textContent = "화면을 불러오는 중"; }, 120);
    openingTimer = setTimeout(clearOpening, 12000);
    if (menu?.contains(a)) {
      a.classList.add("is-opening");
      warmOnOpen?.(a);
    }
  });
  addEventListener("pageshow", clearOpening);
  addEventListener("pagehide", clearOpening);
  addEventListener("keydown", e => { if (e.key === "Escape") clearOpening(); });
  window.navigation?.addEventListener("navigateerror", clearOpening);

  // 상단 메뉴 순서로 방향을 정한다. 공략 ↔ 허브는 같은 탭 안의 진입·복귀다.
  function menuDirection(href) {
    if (!href || !href.startsWith(home.href)) return 0;
    const path = new URL(href).pathname;
    const other = menuPaths.indexOf(path);
    if (tab < 0 && other < 0) return 0;
    const position = p => Math.max(0, menuPaths.findIndex((base, i) => i > 0 && p.startsWith(base)));
    return Math.sign(position(path) - position(location.pathname));
  }
  function revealMenu(e) {
    clearOpening();
    const from = window.navigation?.activation?.from?.url || document.referrer;
    if (calm.matches || !from?.startsWith(home.href)) return;
    const step = -menuDirection(from);
    const path = new URL(from).pathname;
    const open = !step && path === home.pathname && document.body.hasAttribute("data-storage-key") && !location.hash;
    const back = !step && hub && path !== home.pathname;
    if (!step && !open && !back) return;
    if (e.viewTransition) {
      e.viewTransition.types?.add(open ? "guide-open" : back ? "guide-return" : step > 0 ? "menu-next" : "menu-prev");
      trackArrival(e.viewTransition);
    } else if (tab >= 0 || open) {
      // 문서 간 전환을 지원하지 않아도 기본 링크와 뒤로 가기를 그대로 사용한다.
      const targets = open ? ".hero-card, .hero-card + section, .topbar-inner" : "main, .dex-filters, .topbar-inner";
      let animation;
      for (const el of document.querySelectorAll(targets)) {
        animation = el.animate?.([{ opacity: .72, translate: step ? (step * 24) + "px" : "0 10px" }, { opacity: 1, translate: "0px" }],
          { duration: 190, easing: "cubic-bezier(.2,.75,.2,1)" });
      }
      trackArrival(animation);
      // 옆에서 들어오는 동안 본문이 화면 밖으로 나간 만큼 가로 스크롤 막대가 생겼다 사라지지 않게 한다.
      if (step && animation) {
        const root = document.documentElement;
        root.classList.add("is-sliding-in");
        animation.finished.catch(() => {}).then(() => root.classList.remove("is-sliding-in"));
      }
    }
  }
  addEventListener("onpagereveal" in window ? "pagereveal" : "pageshow", revealMenu);
  // 절약 모드와 느린 연결에서는 사용자가 열지 않은 화면의 요청을 생략한다.
  const prepare = !navigator.connection?.saveData &&
    !["slow-2g", "2g", "3g"].includes(navigator.connection?.effectiveType);
  const speculate = prepare && HTMLScriptElement.supports?.("speculationrules");
  if (speculate) {
    const rules = document.createElement("script");
    rules.type = "speculationrules";
    rules.textContent = JSON.stringify({ prefetch: [{ eagerness: "moderate", where: { and: [
      { href_matches: home.pathname + "*" },
      { not: { selector_matches: ".site-menu a, [target=_blank], a[href^='#']" } }] } }] });
    document.head.append(rules);
  }
  // 문서 사전 요청에는 스타일·스크립트가 빠진다. 메뉴에 잠시 머물 때 첫 화면에 필요한 파일만 준비한다.
  if (prepare) {
    // tools/site_nav.py가 각 화면의 머리말에서 생성. 자료 파일은 개별 버전까지 보존한다.
    const firstAssets = {
      "": ["hub.css?v=20270101b", "hub.js?v=20270101b", "weekly.js?v=20270101b"],
      "weapons/": ["guide.css", "weapons.css", "gear-links.js", "../weapons/data.js?v=20261224b", "dim-csv.js", "weapons-judge.js", "roll-finder.js", "weapons.js"],
      "armor/": ["guide.css", "weapons.css", "armor.css", "gear-links.js", "../armor/data.js?v=20261222a", "armor-plan.js", "armor.js"],
      "exotic-armor/": ["guide.css", "weapons.css", "exotic-armor.css", "gear-links.js", "../exotic-armor/data.js?v=20261223h", "class-judge.js", "exotic-armor.js"],
      "builds/": ["guide.css", "weapons.css", "builds.css", "../builds/data.js?v=20261230c", "builds.js"],
      "beginner/": ["guide.css", "beginner.css", "guide.js"],
      "exotic-armor/mine/": ["guide.css", "weapons.css?v=20270101b", "class-items.css", "gear-links.js", "../exotic-armor/data.js?v=20270101b", "dim-csv.js", "class-judge.js", "class-items.js"],
    };
    const guide = ["guide.css", "guide.js"];
    const loaded = new Set(Array.from(document.querySelectorAll('link[rel="stylesheet"], script[src]'),
      el => el.href || el.src));
    let pending, pendingData, preview, expiry;
    // 상단 메뉴의 실제 목적지 한 곳만 준비한다. 개별 공략·검색 결과·내 장비 판정은 제외한다.
    function discardPreview() {
      clearTimeout(expiry);
      preview?.remove();
      preview = null;
    }
    function previewMenu(a) {
      if (!speculate || !("prerendering" in document) || document.hidden || window.top !== window ||
          (navigator.deviceMemory && navigator.deviceMemory < 4) || preview?.dataset.url === a.href) return;
      discardPreview();
      preview = document.createElement("script");
      preview.type = "speculationrules";
      preview.dataset.url = a.href;
      preview.textContent = JSON.stringify({ prerender: [{ urls: [a.href], eagerness: "immediate" }] });
      document.head.append(preview);
      expiry = setTimeout(discardPreview, 15000);
    }
    addEventListener("storage", discardPreview);
    addEventListener("pagehide", discardPreview);
    document.addEventListener("click", e => {
      if (!menu?.contains(e.target)) discardPreview();
    });
    function hint(url) {
      if (loaded.has(url)) return;
      loaded.add(url);
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = url;
      document.head.append(link);
    }
    const assetUrl = file => new URL(file.includes("?") ? file : file + source.search, source).href;
    // 현재 화면을 다 받은 뒤 여유가 있으면 다음 메뉴의 버전이 붙은 정적 파일을 한 묶음씩 준비한다.
    // 같은 탭에서 반복하지 않도록 마지막 준비 시각만 기록한다. 문서와 개인 장비 목록은 저장하지 않는다.
    if (window.top === window && "requestIdleCallback" in window && !document.prerendering) {
      const key = "d2_menu_warm";
      const queue = menuPaths.filter(p => p !== location.pathname);
      function warmNext() {
        if (document.hidden || !queue.length) return;
        try {
          const [version, time] = JSON.parse(sessionStorage.getItem(key) || "[]");
          if (version === source.search && Date.now() - time < 480000) return;
        } catch { /* 저장이 차단된 경우에도 브라우저 캐시를 쓸 수 있다. */ }
        const folder = queue.shift().slice(home.pathname.length);
        for (const file of firstAssets[folder] || []) hint(assetUrl(file));
        if (queue.length) setTimeout(() => requestIdleCallback(warmNext), 300);
        else try { sessionStorage.setItem(key, JSON.stringify([source.search, Date.now()])); } catch {}
      }
      addEventListener("pageshow", () => setTimeout(() => requestIdleCallback(warmNext), 900), { once: true });
    }
    // 잠시도 머물지 않고 누른 첫 방문에서는 HTML을 받는 동안 나머지 파일도 요청한다.
    // 같은 탭에서 이미 연 화면은 브라우저 캐시를 바로 쓰는 편이 빠르다.
    warmOnOpen = a => {
      clearTimeout(pending);
      clearTimeout(pendingData);
      if (!window.navigation?.entries || a.hash || a.search || !otherMenuPage(a.href) ||
          window.navigation.entries().some(entry => entry.url?.split(/[?#]/, 1)[0] === a.href)) return;
      for (const file of firstAssets[a.pathname.slice(home.pathname.length)] || []) {
        hint(assetUrl(file));
      }
    };
    function intent(event) {
      const a = event.target.closest?.("a[href]");
      if (!a || a.origin !== home.origin || !a.pathname.startsWith(home.pathname) ||
          a.pathname === location.pathname || a.target === "_blank" || a.hasAttribute("download")) return;
      if (event.relatedTarget instanceof Node && a.contains(event.relatedTarget)) return;
      const path = a.pathname.slice(home.pathname.length);
      const files = Object.hasOwn(firstAssets, path) ? firstAssets[path] :
        path.startsWith("pantheon/") ? [...guide, "pantheon.css", "pantheon.js"] :
        hub && a.matches(".raid-card, .resume-guide, #recent-links a, #matches a") ? guide : null;
      if (!files) return;
      clearTimeout(pending);
      clearTimeout(pendingData);
      const stays = () => a.isConnected && a.matches(":hover, :focus");
      pending = setTimeout(() => {
        if (!stays()) return;
        const direct = menu?.contains(a) && !a.search && !a.hash;
        if (direct) hint(a.href);
        const hero = hub && !a.hash && a.matches(".raid-card") &&
          window.D2_INDEX?.guides[path.slice(0, -1)]?.hero;
        if (hero) hint(new URL(hero, a.href).href);
        const data = files.filter(file => file.includes("/data.js?"));
        for (const file of files) {
          if (!data.includes(file)) hint(assetUrl(file));
        }
        // 용량이 큰 도감 자료와 미리 그리기는 더 오래 머문 경우로 한정한다.
        if (data.length || direct) {
          pendingData = setTimeout(() => {
            if (!stays()) return;
            for (const file of data) hint(assetUrl(file));
            if (direct) previewMenu(a);
          }, 170);
        }
      }, 70);
    }
    document.addEventListener("pointerover", intent, { passive: true });
    document.addEventListener("focusin", intent);
  }

  let pins = new Set(records(pinKey));
  let timer;
  // 긴 안내는 조금 더 띄우고, keep이면 부른 쪽에서 지울 때까지 남긴다.
  function announce(text, keep) {
    let notice = document.getElementById("site-toast");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "site-toast";
      notice.setAttribute("role", "status");
    }
    const modal = document.querySelector("dialog:modal");
    (modal || document.body).append(notice);
    notice.textContent = text;
    clearTimeout(timer);
    if (!keep) timer = setTimeout(() => notice.textContent = "", Math.max(2600, 1400 + text.length * 80));
  }
  function pin(key, name) {
    const active = pins.has(key);
    return '<button type="button" class="site-pin" data-pin="' + esc(key) + '" aria-label="' + esc(name) +
      ' 즐겨찾기" aria-pressed="' + active + '" title="즐겨찾기">' + '</button>';
  }
  function share(url, name, text = "링크 복사") {
    return '<button type="button" class="site-share" data-share="' + esc(url) + '" aria-label="' +
      esc(name + " " + text) + '">' + esc(text) + '</button>';
  }
  function outfit(job, item, pair, sets = []) {
    const params = new URLSearchParams({ job });
    if (item) params.set("a", item);
    if (pair?.length === 2 && pair.every(Boolean)) {
      params.set("l", pair[0]);
      params.set("r", pair[1]);
    }
    if (sets.length) params.set("fit", sets.join(","));
    return "?" + params + "#plan";
  }
  function syncPins() {
    for (const el of document.querySelectorAll("[data-pin]")) {
      const on = pins.has(el.dataset.pin);
      el.setAttribute("aria-pressed", on);
    }
    window.dispatchEvent(new Event("d2-bookmarks"));
  }
  async function copy(url, button) {
    try {
      await navigator.clipboard.writeText(url);
      announce("링크를 복사했습니다.");
      // 알림은 화면 아래에만 뜨므로 누른 단추에도 잠깐 표시한다.
      if (button) {
        button.dataset.copied = "";
        setTimeout(() => delete button.dataset.copied, 1600);
      }
    } catch {
      const dialog = document.createElement("dialog");
      dialog.className = "site-popup site-copy";
      dialog.setAttribute("closedby", "any");
      dialog.setAttribute("aria-label", "링크 복사");
      dialog.innerHTML = '<form method="dialog"><label>링크를 직접 복사하세요<input type="text" readonly /></label><button>닫기 <kbd>Esc</kbd></button></form>';
      const input = dialog.querySelector("input");
      input.value = url;
      dialog.addEventListener("close", () => dialog.remove(), { once: true });
      document.body.append(dialog);
      dialog.showModal();
      input.select();
    }
  }
  // 도구 화면의 '보는 법·출처'를 같은 창으로 연다. 보던 항목과 주소는 그대로 둔다.
  function showHelp(content, title = "보는 법·출처") {
    document.getElementById("site-help")?.close();
    const dialog = document.createElement("dialog");
    dialog.id = "site-help";
    dialog.className = "site-popup";
    dialog.setAttribute("closedby", "any");
    dialog.setAttribute("aria-labelledby", "site-help-title");
    dialog.innerHTML = '<form method="dialog" class="site-heading"><h2 id="site-help-title"></h2><button>닫기 <kbd>Esc</kbd></button></form>';
    dialog.querySelector("h2").textContent = title;
    dialog.append(content);
    // 창 안에서 같은 쪽으로 가는 링크를 누르면 닫는다. 닫지 않으면 창 뒤에서 화면만 바뀐다.
    dialog.addEventListener("click", e => {
      const link = e.target.closest("a[href]");
      if (link && !link.target && link.origin === location.origin && link.pathname === location.pathname) dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }
  // 도움말을 연 채 뒤로 가면 창도 닫는다. 닫지 않으면 창 뒤에서 무기나 빌드만 바뀐다.
  addEventListener("popstate", () => document.getElementById("site-help")?.close());
  // 그림이나 창을 연 채 마우스 옆 단추(뒤로)를 누르면 화면을 떠나지 않고 맨 위 창만 닫는다.
  addEventListener("mouseup", e => {
    const open = e.button === 3 && [...document.querySelectorAll("dialog[open]")].at(-1);
    if (!open) return;
    e.preventDefault();
    open.close();
  });
  document.addEventListener("click", e => {
    const btn = e.target.closest("button[data-pin],button[data-share]");
    if (!btn) return;
    if (btn.dataset.share) {
      copy(new URL(btn.dataset.share, location.href.split(/[?#]/)[0]).href, btn);
      return;
    }
    const key = btn.dataset.pin;
    const on = !pins.has(key);
    if (on) pins.add(key);
    else pins.delete(key);
    syncPins();
    try {
      localStorage.setItem(pinKey, JSON.stringify([...pins]));
      announce(on ? "즐겨찾기에 추가했습니다. 통합 검색의 즐겨찾기에서 다시 여세요." : "즐겨찾기에서 뺐습니다.");
    } catch { announce("이 창에서만 유지됩니다. 브라우저 저장 공간을 확인하세요."); }
  });
  function reload() {
    pins = new Set(records(pinKey));
    syncPins();
  }
  addEventListener("storage", e => {
    if (!e.key || e.key === pinKey) reload();
    else if (lists.includes(e.key)) window.dispatchEvent(new Event("d2-bookmarks"));
  });
  addEventListener("pageshow", e => { if (e.persisted) reload(); });

  const loads = new Map();
  function load(file) {
    if (!loads.has(file)) loads.set(file, new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL(file + ".js" + source.search, source).href;
      script.onload = () => (file === "search" ? window.D2Search : window.D2_INDEX) ? resolve() : script.onerror();
      script.onerror = () => {
        loads.delete(file);
        script.remove();
        reject();
      };
      document.head.append(script);
    }));
    return loads.get(file);
  }
  let dialog;
  async function openSearch(value = "", filter = "") {
    if (dialog?.open) return;
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "site-search";
      dialog.className = "site-popup";
      dialog.setAttribute("aria-labelledby", "site-title");
      dialog.setAttribute("closedby", "any");
      dialog.innerHTML = '<form method="dialog" class="site-heading"><h2 id="site-title">통합 검색</h2>' +
        '<span class="site-keys"><kbd>↑</kbd> <kbd>↓</kbd> 이동 · <kbd>Enter</kbd> 열기 · 어디서나 <kbd>Alt</kbd> + <kbd>/</kbd></span>' +
        '<button>닫기 <kbd>Esc</kbd></button></form>' +
        '<input id="site-q" type="search" aria-label="공략과 장비 통합 검색" aria-controls="site-results" ' +
        'placeholder="공략·구간·장비·빌드 이름 또는 초성" autocomplete="off" spellcheck="false" autofocus />' +
        '<div id="site-scopes" role="group" aria-label="검색 범위"></div>' +
        '<div id="site-status" role="status"></div><div id="site-results"></div>';
      document.body.append(dialog);
    }
    const field = dialog.querySelector("input");
    field.value = value;
    dialog.showModal();
    field.focus();
    if (value) field.select();
    if (!window.D2Search || !window.D2_INDEX) {
      const status = document.getElementById("site-status");
      status.textContent = "검색 자료를 불러오는 중…";
      try {
        if (firstIndex) await firstIndex;
        if (!window.D2_INDEX || !window.D2Search) {
          await Promise.all([window.D2_INDEX || load("guide-index"), window.D2Search || load("search")]);
          if (hub) window.dispatchEvent(new Event("d2-search-ready"));
        }
      } catch {
        status.innerHTML = '검색 자료를 열 수 없습니다. <button type="button">다시 시도</button>';
        status.querySelector("button").onclick = () => {
          dialog.close();
          openSearch(field.value, filter);
        };
        return;
      }
    }
    if (dialog.open) window.D2Search.open(dialog, filter);
  }
  const brand = document.querySelector(".topbar-brand");
  if (brand) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "site-open";
    button.setAttribute("aria-label", "통합 검색");
    button.setAttribute("aria-haspopup", "dialog");
    const local = !!document.getElementById("q");
    button.title = "통합 검색 (" + (local ? "Alt + /" : "/") + ")";
    button.setAttribute("aria-keyshortcuts", local ? "Alt+/" : "/ Alt+/");
    button.innerHTML = '<span aria-hidden="true"></span><span>통합 검색</span>';
    button.addEventListener("click", () => openSearch());
    brand.append(button);
  }

  // 그림은 원본이 접히거나 장비 목록이 다시 그려져도 바뀌지 않게 별도로 띄운다.
  // 현재 페이지에서 한 장만 유지하고, 다음 페이지에는 선호하는 모서리만 넘긴다.
  const cornerKey = "d2_picture_corner";
  const picker = document.createElement("button");
  picker.type = "button";
  picker.className = "picture-pick";
  picker.title = "그림 고정 · 누른 뒤 고정할 그림을 선택하세요";
  picker.setAttribute("aria-label", "그림 고정");
  picker.setAttribute("aria-pressed", "false");
  picker.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M14 3l7 7-2 2-1-1-5 5v3l-8-8h3l5-5-1-1zM9 15l-6 6"/></svg><span>그림 고정</span>';
  // 목록 화면에는 고정해 두고 볼 그림이 없다.
  brand?.append(picker);
  const bar = document.querySelector(".topbar-nav");
  const filters = document.querySelector("body > .dex-filters");
  const dock = document.createElement("aside");
  dock.className = "picture-dock";
  dock.hidden = true;
  dock.setAttribute("aria-label", "고정한 그림");
  dock.innerHTML = '<div><button type="button">고정 해제</button><button type="button"></button>' +
    '<button type="button" aria-expanded="true" aria-controls="pinned-picture">그림 접기</button></div>' +
    '<button type="button" id="pinned-picture" aria-haspopup="dialog"><img alt="" draggable="false" /></button>';
  // 문서 맨 끝에 두면 키보드로 본문 전체를 지나야 닿는다. 상단 바 바로 뒤에 둔다.
  const anchor = bar || document.querySelector(".skip-link");
  if (anchor) anchor.after(dock);
  else document.body.append(dock);
  const [remove, move, fold, preview] = dock.querySelectorAll("button");
  const pinned = preview.querySelector("img");
  function setCorner(top) {
    dock.classList.toggle("at-top", top);
    move.textContent = top ? "↓ 아래로" : "↑ 위로";
    move.title = top ? "오른쪽 아래로 이동" : "오른쪽 위로 이동";
  }
  let startAtTop = false;
  try { startAtTop = localStorage.getItem(cornerKey) === "top"; } catch { /* 기본은 오른쪽 아래 */ }
  setCorner(startAtTop);
  move.addEventListener("click", () => {
    const up = !dock.classList.contains("at-top");
    setCorner(up);
    try { localStorage.setItem(cornerKey, up ? "top" : "bottom"); } catch { /* 현재 창에서만 */ }
  });
  function syncDock() {
    if (!bar) return;
    // 한 열에서는 상단 바도 스크롤된다. 맨 위로 돌아왔을 때 그림 교체 단추가
    // 가려지지 않도록 첫 줄만 비워 두고, 스크롤 중에는 고정 창을 움직이지 않는다.
    const rect = bar.getBoundingClientRect();
    const scrolls = getComputedStyle(bar).position === "static";
    // 공략은 스크롤하면 맨 위 메뉴가 밀려나고 구간 줄만 남는다.
    const row = document.querySelector(".section-actions") && bar.querySelector(".topbar-inner");
    const height = scrolls ? picker.getBoundingClientRect().bottom - rect.top : (row || bar).getBoundingClientRect().height;
    dock.style.setProperty("--bar-bottom", Math.ceil(height) + "px");
    // 도감의 거르기 줄은 늘 보이므로 위쪽에 고정한 그림이 그 단추를 덮지 않게 더 내린다.
    if (!scrolls && filters?.getClientRects().length) {
      dock.style.setProperty("--top-clear", Math.ceil(Math.max(height, filters.getBoundingClientRect().bottom)) + "px");
    } else dock.style.removeProperty("--top-clear");
  }
  if (bar) {
    const resized = new ResizeObserver(syncDock);
    resized.observe(bar);
    if (filters) resized.observe(filters);
  }
  function collapse(hide) {
    preview.hidden = hide;
    fold.textContent = hide ? "그림 펼치기" : "그림 접기";
    fold.setAttribute("aria-expanded", String(!hide));
  }
  fold.addEventListener("click", () => collapse(!preview.hidden));
  function unpin(byKey) {
    dock.hidden = true;
    pinned.removeAttribute("src");
    // 마우스로 해제했을 때 초점을 단추로 옮기면 Space가 스크롤 대신 그림 선택을 켠다.
    if (byKey && (dock.contains(document.activeElement) || document.activeElement === document.body)) {
      picker.focus({ preventScroll: true });
    }
    announce("그림 고정을 해제했습니다.");
  }
  remove.addEventListener("click", e => unpin(e.detail === 0));
  const imageUrl = img => (img.srcset && img.currentSrc) || img.src;
  function pinPicture(image) {
    const src = imageUrl(image);
    if (!src || (image.complete && !image.naturalWidth)) {
      announce("그림을 불러올 수 없습니다.");
      return;
    }
    syncDock();
    pinned.alt = image.alt || image.closest("[title]")?.title ||
      image.closest(".fchip, .ea-spirit")?.textContent.trim() ||
      image.closest("label")?.querySelector("select")?.selectedOptions[0]?.textContent ||
      image.closest(".dex-item")?.querySelector("strong")?.textContent || "고정한 그림";
    preview.setAttribute("aria-label", pinned.alt + " 크게 보기");
    dock.classList.toggle("is-icon", image.width <= 128 && image.height <= 128 && !image.closest(".zoom-trigger"));
    pinned.src = src;
    collapse(false);
    dock.hidden = false;
    // 초점은 읽던 자리에 그대로 둔다.
    announce("그림을 고정했습니다.");
  }
  pinned.addEventListener("error", () => {
    if (!pinned.hasAttribute("src")) return;
    dock.hidden = true;
    pinned.removeAttribute("src");
    announce("그림을 불러올 수 없습니다.");
  });
  // 본문의 버전 선택·초점·스크롤을 건드리지 않고 고정한 한 장만 크게 본다.
  preview.addEventListener("click", () => {
    const full = document.createElement("dialog");
    full.className = "picture-full";
    full.setAttribute("aria-label", pinned.alt);
    full.innerHTML = '<button type="button" autofocus><span>닫기 <kbd>Esc</kbd></span></button>';
    full.firstElementChild.append(pinned.cloneNode());
    full.addEventListener("click", () => full.close());
    full.addEventListener("close", () => full.remove());
    document.body.append(full);
    full.showModal();
  });

  // 마우스로 고른 뒤 그림이나 단추에 초점이 남으면 다음 Space가 스크롤 대신 전체 보기를 연다.
  // 창 안에서 골랐으면 창이 닫히며 초점을 돌려준 다음에 뺀다.
  function dropFocus(dialog) {
    const drop = () => document.activeElement?.blur();
    if (dialog) dialog.addEventListener("close", drop, { once: true });
    else drop();
  }

  // 고를 때만 기본 클릭을 대신한다. 드래그, 우클릭, 스크롤은 브라우저에 맡긴다.
  let activePicker;
  function picking(button) {
    activePicker?.setAttribute("aria-pressed", "false");
    activePicker = button;
    activePicker?.setAttribute("aria-pressed", "true");
    document.body.classList.toggle("picking-picture", !!button);
    dock.hidden = !!button || !pinned.hasAttribute("src");
    if (button) announce("고정할 그림을 누르세요. 다른 곳이나 Esc를 누르면 취소됩니다.", true);
    else {
      const notice = document.getElementById("site-toast");
      if (notice) notice.textContent = "";
    }
  }
  // 비교창을 연 동안에는 본문의 고정 단추를 누를 수 없다.
  for (const panel of document.querySelectorAll("#ea-compare, #pair-compare")) {
    panel.querySelector(".ea-bar [data-close]").before(picker.cloneNode(true));
    panel.addEventListener("close", () => {
      if (!panel.open && panel.contains(activePicker)) picking(null);
    });
  }
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && activePicker && !e.isComposing) {
      e.preventDefault();
      picking(null);
    }
  });
  document.addEventListener("click", e => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
    const button = e.target.closest(".picture-pick");
    if (button) {
      picking(button === activePicker ? null : button);
      return;
    }
    if (!activePicker) return;
    const target = e.target.closest("img, .zoom-trigger, .video-facade, [data-photo], .fchip") ||
      (e.detail === 0 ? e.target.closest("button, a, summary") : null);
    const image = target && (target.matches("img") ? target : target.querySelector("img"));
    picking(null);
    if (!image?.closest("main, footer, .dex-filters, #ea-compare, #pair-compare")) return;
    e.preventDefault();
    e.stopPropagation();
    const dialog = image.closest("dialog");
    dialog?.close();
    pinPicture(image);
    if (e.detail) dropFocus(dialog);
  }, true);

  function pictureButton(dialog, getImage) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "picture-pin";
    const selected = img => !dock.hidden && pinned.src === imageUrl(img);
    const update = () => {
      const img = getImage();
      button.hidden = !img;
      if (img) button.textContent = selected(img) ? "고정 해제" : "그림 고정";
    };
    button.addEventListener("click", e => {
      const img = getImage();
      dialog.close();
      if (e.detail) dropFocus(dialog);
      if (selected(img)) unpin();
      else pinPicture(img);
    });
    return { button, update };
  }
  const viewer = document.querySelector("#viewer .ea-bar");
  if (viewer) {
    const dialog = viewer.closest("dialog");
    const pin = pictureButton(dialog, () => dialog.querySelector("#full"));
    pin.button.classList.add("hub-back-link");
    viewer.lastElementChild.before(pin.button);
    dialog.addEventListener("beforetoggle", pin.update);
    pin.update();
  }
  document.addEventListener("keydown", e => {
    // 검색어가 있으면 일부 브라우저가 Esc를 지우기로만 처리한다.
    if (e.key === "Escape" && !e.isComposing && e.target.matches('.site-popup input[type="search"]')) {
      e.preventDefault();
      e.target.closest("dialog").close();
      return;
    }
    if (e.key !== "/" || e.isComposing || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey ||
        document.querySelector("dialog[open]") || e.target.isContentEditable) return;
    // 글자를 넣는 칸이거나 도감 검색창이 보이면 그쪽의 ‘/’다. 판정 화면은 목록을 넣기 전까지 검색창을 숨겨 둔다.
    if (!e.altKey && (e.target.matches("input:not([type=checkbox],[type=radio]),textarea,select") ||
        document.getElementById("q")?.getClientRects().length)) return;
    e.preventDefault();
    if (activePicker) picking(null);
    if (hub && !e.altKey) {
      hub.focus();
      hub.select();
    } else openSearch(e.altKey && e.target.matches("input[type=search]") ? e.target.value : "");
  });
  window.D2Site = { base, records, pins: () => pins, pin, share, copy, showHelp, announce, esc, arrive, swap, outfit, pictureButton,
    norm, initials, terms, shortSpirit, situationTerms, searchable, includes, matchesText, rollLookup, openSearch,
    jobs, elements, buildTerms, subclassOf, revealRow, spiritRoll, spiritSummary, afterArrival, afterFirstPaint, canPrefetch: prepare };
})();
