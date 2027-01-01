/* 화면 검수 도구: 한 페이지를 지정한 크기의 iframe에 띄워 눈으로 놓치기 쉬운 문제를 센다.
   가로 넘침, 14px 미만 글자, 대비 4.5 미만, 잘린 글과 탭, 한두 글자씩 꺾이는 좁은 칸, 화면 밖으로 나간 요소.
   misaligned에는 1px 넘게 어긋난 단추·글자·아이콘이 나온다.
   encounters에는 첫 그림의 표시 크기와 좌우 높이 차이를 기록한다. 차이가 큰 구간은 화면을 직접 확인한다.

   쓰는 법: 미리보기 서버를 띄우고 /tools/ui_audit.html 을 연 뒤 콘솔에서
     await uiAudit('/vog/', 1920, 1080)        → 결과 객체 (overflowX, small, contrast, clipped, narrow, offscreen …)
     await uiAuditPictures('/vow-of-the-disciple/', 1080, 1920) → 제스처 좌표, 그림 고정·접기·해제 (도감도 가능)
     await uiAuditHub(1080, 1920)              → 메인 여섯 분류와 최고급 작전 세부 목록 × 기본·카드 초점, 난이도 색과 정보창
     await uiAuditHubMotion(1920, 1080)        → 분류 전환 방향·연타·되돌리기·주소와 초점 검사
     await uiAuditMenu(1920, 1080)             → 상단 메뉴를 한 바퀴 돌며 선택·주소·본문과 메뉴 위치 검사
     await uiAuditPantheon(1920, 1080)         → 세 연전의 전투·퍼즐과 위업 조합 96가지
     await uiAuditClassItems(960, 1080, 18)    → 기본 글자 18px로 정신 조합과 비교창 검사
     await uiAuditClassJudge(1920, 1080)      → 가상 DIM 방어구에서 판정·거르기·활용 예·DIM 검색 창 검사
     await uiAuditSearch()                    → 통합 검색 주소, 최고급 작전, 수집품과 숨겨진 경이 획득처 대조
     uiAuditHere()                             → 지금 열려 있는 페이지를 그대로 검사
   iframe 크기가 곧 화면 크기라서 창 크기를 바꾸지 않아도 된다. 봐야 할 크기는
   1920×1080, 1080×1920, 960×1080, 793×1206 (AGENT_NOTES.md 25절).
   체크 항목은 누를 수 있는 상위 라벨까지 포함해 잰다. */
(function () {
  function parseColor(s) {
    // color-mix()로 만든 색은 Chrome에서 color(srgb 0~1 …)로 나온다.
    const m = s.match(/(?:rgba?\(|color\(srgb )([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    const k = s.startsWith("color(") ? 255 : 1;
    return { r: p[0] * k, g: p[1] * k, b: p[2] * k, a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function blend(top, bottom) {
    const under = bottom.a * (1 - top.a);
    const a = top.a + under;
    const mix = (k) => (a ? (top[k] * top.a + bottom[k] * under) / a : 0);
    return { r: mix("r"), g: mix("g"), b: mix("b"), a };
  }
  // 글자와 그 바탕이 화면에 칠해지는 색. opacity는 안의 글자와 바탕을 함께 뒤쪽 색에 섞으므로
  // 불투명한 바탕을 만나도 맨 위 조상까지 본다. 완전히 투명하면 null.
  function paintOf(el, win) {
    let text = parseColor(win.getComputedStyle(el).color);
    if (!text) return null;
    let bg = { r: 0, g: 0, b: 0, a: 0 };
    let hasImage = false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = win.getComputedStyle(e);
      const opacity = Number(cs.opacity);
      if (!opacity) return null;
      // 불투명한 바탕에 가린 그림은 세지 않는다.
      if (bg.a < 0.999 && cs.backgroundImage && cs.backgroundImage !== "none") hasImage = true;
      const c = parseColor(cs.backgroundColor);
      if (c && c.a > 0) {
        text = blend(text, c);
        bg = blend(bg, c);
      }
      text.a *= opacity;
      bg.a *= opacity;
    }
    const base = { r: 10, g: 12, b: 16, a: 1 };
    return { text: blend(text, base), bg: blend(bg, base), hasImage };
  }
  function sig(el) {
    const parts = [];
    for (let e = el, n = 0; e && e.nodeType === 1 && n < 3; e = e.parentElement, n++) {
      let s = e.tagName.toLowerCase();
      if (e.id) s += "#" + e.id;
      const cls = (e.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) s += "." + cls.join(".");
      parts.unshift(s);
    }
    return parts.join(" > ");
  }
  function visible(el, win) {
    if (!el.getClientRects().length) return false;
    const cs = win.getComputedStyle(el);
    if (cs.visibility === "hidden" || Number(cs.opacity) === 0 || cs.clipPath === "inset(50%)") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function add(map, key, sample) {
    const o = map[key] || (map[key] = { n: 0, ex: sample });
    o.n++;
  }

  // 화면 좌표에서 비교한다. 본문 배율과 소수점 반올림을 고려해 1px 이하는 넘긴다.
  function alignment(win) {
    const doc = win.document;
    const issues = [];
    const rect = (el) => el.getBoundingClientRect();
    const middle = (el) => rect(el).top + rect(el).height / 2;
    function compare(el, diff) {
      if (Math.abs(diff) > 1) issues.push({ element: sig(el), px: Math.round(diff * 10) / 10 });
    }
    function each(selector, test) {
      for (const el of doc.querySelectorAll(selector)) if (visible(el, win)) test(el);
    }
    // 여섯 분류가 한 줄에 놓이고 문양은 정사각형으로 표시되어야 한다.
    each(".kind-group", group => {
      const kinds = group.querySelectorAll("button[data-kind]");
      const first = kinds[0], last = kinds[kinds.length - 1];
      const keys = group.querySelectorAll("[data-step]");
      if (keys.length === 2 && visible(keys[0], win) && visible(keys[1], win)) {
        const space = 10 * (group.currentCSSZoom || rect(group).width / group.offsetWidth);
        compare(keys[0], rect(first).left - rect(keys[0]).right - space);
        compare(keys[1], rect(keys[1]).left - rect(last).right - space);
      }
      for (const button of group.querySelectorAll("button[data-kind]")) {
        const icon = button.querySelector("svg");
        if (win.innerWidth >= 960) compare(button, middle(button) - middle(first));
        if (!icon) issues.push({ element: sig(button), reason: "분류 문양 누락" });
        else {
          compare(icon, rect(icon).width - rect(icon).height);
          compare(icon, middle(icon) - middle(button));
        }
      }
    });
    // 제목 또는 보상 이름이 길어져도 같은 행의 모든 기준선이 맞아야 한다.
    each(".list-panel:not([hidden]) .grid", (grid) => {
      const scale = grid.currentCSSZoom || rect(grid).width / grid.offsetWidth;
      const gap = parseFloat(win.getComputedStyle(grid).columnGap) * scale;
      let first, prev;
      for (const card of grid.querySelectorAll(".raid-card")) {
        if (card.closest(".guide-item[hidden]")) continue;
        const r = rect(card);
        if (!first || Math.abs(r.top - rect(first).top) > 1) {
          if (prev) compare(card, r.top - rect(prev).bottom - gap);
          first = card;
        } else {
          compare(card, r.left - rect(prev).right - gap);
          compare(card, r.height - rect(first).height);
          for (const selector of [".raid-media", "h2", "p", ".chip-row", ".chip-row li:nth-child(3)", ".diff", ".diff-bars", ".diff-num", ".diff-word"]) {
            const a = first.querySelector(selector), b = card.querySelector(selector);
            if (!a || !b || !visible(a, win) || !visible(b, win)) continue;
            compare(b, rect(b).top - rect(a).top);
            if (selector === ".raid-media") compare(b, rect(b).height - rect(a).height);
          }
        }
        prev = card;
      }
    });
    // 위쪽 메뉴의 이름은 한 줄에 놓인다. 접힌 조건 단추는 옆의 조건과 높이가 같다.
    each(".site-menu a + a", link => compare(link, middle(link) - middle(link.previousElementSibling)));
    each(".fmenu > summary", (el) => compare(el, rect(el).height - rect(doc.querySelector(".fgroup-items .fchip:not(.fmenu *)")).height));
    const back = [...doc.querySelectorAll(".topbar-inner .hub-back-link")].find(el => visible(el, win));
    if (back) {
      each(".topbar-inner :is(.hub-back-link, .topbar-tabs a, .focus-toggle, .mini-progress-pill, .dex-views a, .fchip, input)", (el) => {
        compare(el, rect(el).height - rect(back).height);
      });
    }
    each(".section-header h2, .check-item > span", (label) => {
      const row = label.closest(".section-header, .check-item");
      const scale = label.currentCSSZoom || rect(label).height / label.offsetHeight;
      const firstLine = rect(label).top + parseFloat(win.getComputedStyle(label).lineHeight) * scale / 2;
      for (const el of row.querySelectorAll(".section-num, .section-actions button, #reset-checklist-btn, input[type=checkbox]")) {
        if (visible(el, win)) compare(el, middle(el) - firstLine);
      }
    });
    each(".stat-pill + .stat-pill", (card) => {
      const prev = card.previousElementSibling;
      if (Math.abs(rect(prev).top - rect(card).top) > 1) return;
      for (const selector of [".stat-label", "strong"]) {
        const a = card.querySelector(selector), b = prev.querySelector(selector);
        if (a && b) compare(a, rect(a).top - rect(b).top);
      }
    });
    each(".fgroup-label", (label) => {
      const first = label.parentElement.querySelector(".fchip");
      if (first) compare(label, middle(label) - middle(first));
    });
    each(".wear-row, .bd-ab, .bd-mod, .bd-art", (row) => compare(row, row.scrollWidth - row.clientWidth));
    each(".wear-row > *", (icon) => compare(icon, rect(icon).height - rect(icon).width));
    each(".bd-ab li", (item) => {
      const category = item.querySelector("small"), name = item.querySelector(".it > span");
      if (!category || !name) return;
      const range = doc.createRange();
      range.selectNodeContents(name);
      compare(name, Math.max(0, rect(category).bottom - range.getBoundingClientRect().top));
    });
    return issues;
  }

  function audit(win) {
    const doc = win.document;
    // 나타나는 중인 글자를 흐린 글자로 세지 않게 움직임을 끝까지 돌려 놓는다.
    for (const a of doc.getAnimations()) try { a.finish(); } catch { a.cancel(); }
    const iw = win.innerWidth;
    const out = { iw, ih: win.innerHeight, docH: doc.documentElement.scrollHeight, overflowX: doc.documentElement.scrollWidth - iw };
    const small = {}, contrast = {}, clipped = {}, narrow = {}, offscreen = {}, tap = {}, tight = {};

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let node;
    while ((node = walker.nextNode())) {
      const t = node.nodeValue.trim();
      if (!t) continue;
      const el = node.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      if (/^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE)$/.test(el.tagName)) continue;
      if (!visible(el, win)) continue;
      if (el.closest("[hidden],dialog:not([open]),.visually-hidden,.sr-only,.skip-link:not(:focus)")) continue;
      const cs = win.getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      const key = sig(el);
      const sample = t.slice(0, 28);
      if (fs && fs < 14) add(small, key + " @" + fs, sample);
      const paint = paintOf(el, win);
      if (paint && !paint.hasImage) {
        const l1 = lum(paint.text), l2 = lum(paint.bg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const big = fs >= 24 || (fs >= 18.66 && Number(cs.fontWeight) >= 700);
        if (ratio < (big ? 3 : 4.5)) add(contrast, key + " " + ratio.toFixed(2), sample);
      }
      // 한두 글자씩 세로로 꺾이는 좁은 칸
      const r = el.getBoundingClientRect();
      if (t.length >= 12 && r.width < fs * 4.2 && cs.display !== "inline" && cs.whiteSpace !== "nowrap") add(narrow, key + " w" + Math.round(r.width), sample);
    }

    doc.querySelectorAll("body *").forEach((el) => {
      if (!visible(el, win)) return;
      if (el.closest("[hidden],dialog:not([open]),.visually-hidden,.sr-only,.skip-link:not(:focus)")) return;
      const cs = win.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      // 화면 오른쪽 밖으로 나간 것 (가로 스크롤 상자 안은 제외)
      if (r.right > iw + 1 || r.left < -1) {
        let scroller = false;
        for (let p = el.parentElement; p; p = p.parentElement) {
          const pc = win.getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(pc.overflowX)) { scroller = true; break; }
        }
        if (!scroller) add(offscreen, sig(el), Math.round(r.left) + "~" + Math.round(r.right));
      }
      // 페이지 폭이 정상이어도 지도 버전이나 역할 탭이 내부 스크롤에 가려질 수 있다.
      if (el.matches(".img-switcher-bar .img-switcher-tabs, .tabs-container [role=tablist]") &&
          el.scrollWidth > el.clientWidth + 1) {
        add(clipped, sig(el) + " 가려진 탭", el.closest("section")?.id + " +" + (el.scrollWidth - el.clientWidth) + "px");
      }
      // 잘린 글
      if (/(hidden|clip)/.test(cs.overflowX + cs.overflowY) && el.textContent.trim() && !el.matches("html,body")) {
        const dx = el.scrollWidth - el.clientWidth, dy = el.scrollHeight - el.clientHeight;
        if ((dx > 2 && /(hidden|clip)/.test(cs.overflowX)) || (dy > 2 && /(hidden|clip)/.test(cs.overflowY))) {
          // 화면 읽기 프로그램에만 남긴 글자는 뺀다.
          if (el.clientWidth > 0 && el.clientHeight > 0 && cs.clipPath !== "inset(50%)") add(clipped, sig(el) + " +" + Math.max(dx, 0) + "x" + Math.max(dy, 0), el.textContent.trim().slice(0, 28));
        }
      }
      // 누르기 작은 단추·링크
      if (el.matches("a[href],button,[role=tab],summary,input[type=checkbox],select")) {
        if (cs.display === "inline") return;
        // 체크박스를 감싼 라벨도 클릭할 수 있다.
        const target = el.matches("input[type=checkbox]") ? el.closest("label")?.getBoundingClientRect() || r : r;
        if (target.height < 24 || target.width < 24) add(tap, sig(el) + " " + Math.round(target.width) + "x" + Math.round(target.height), (el.textContent || "").trim().slice(0, 20));
      }
      // 글자가 상자 가장자리에 붙은 것
      if (el.children.length === 0 && el.textContent.trim().length > 6) {
        const bw = parseFloat(cs.borderLeftWidth) || 0;
        const hasBox = bw > 0 || (parseColor(cs.backgroundColor) || { a: 0 }).a > 0.2;
        if (hasBox && cs.display !== "inline" && parseFloat(cs.paddingLeft) < 3 && r.width > 60) add(tight, sig(el), el.textContent.trim().slice(0, 20));
      }
    });

    const top = (m, k = 12) => Object.entries(m).sort((a, b) => b[1].n - a[1].n).slice(0, k).map(([key, v]) => `${v.n}× ${key} «${v.ex}»`);
    out.encounters = Array.from(doc.querySelectorAll(".encounter-section > .key-card"), (card) => {
      const map = card.nextElementSibling;
      const row = { id: card.parentElement.id };
      if (!map?.matches(".diagram-figure")) return row;
      const l = card.getBoundingClientRect(), r = map.getBoundingClientRect();
      const img = Array.from(map.querySelectorAll(".zoomable-img")).find((el) => visible(el, win));
      if (img) row.image = [img.clientWidth, img.clientHeight];
      if (l.right <= r.left) row.heightDiff = Math.round(l.height - r.height);
      return row;
    });
    out.small = top(small);
    out.contrast = top(contrast);
    out.clipped = top(clipped);
    out.narrow = top(narrow);
    out.offscreen = top(offscreen);
    out.tap = top(tap);
    out.tight = top(tight, 6);
    out.misaligned = alignment(win);
    return out;
  }

  async function waitForCatalog(win) {
    const limit = performance.now() + 5000;
    while (win.document.querySelector('#list[aria-busy="true"], #all[aria-busy="true"], .later-section')) {
      if (performance.now() > limit) throw new Error("본문 배치 대기 시간 초과 " + win.location.pathname);
      await new Promise(resolve => win.requestAnimationFrame(resolve));
    }
  }

  window.uiAudit = async function (url, w, h, wait = 900) {
    let f = document.getElementById("audit-frame");
    if (f) f.remove();
    f = document.createElement("iframe");
    f.id = "audit-frame";
    f.style.cssText = `position:fixed;left:0;top:0;border:0;width:${w}px;height:${h}px;z-index:99999;background:#000`;
    document.body.appendChild(f);
    await new Promise((res) => {
      f.addEventListener("load", res, { once: true });
      f.src = url;
    });
    await new Promise((r) => setTimeout(r, wait));
    await waitForCatalog(f.contentWindow);
    try { await f.contentDocument.fonts.ready; } catch (e) {}
    const res = audit(f.contentWindow);
    res.url = url;
    return res;
  };
  window.uiAuditHere = () => audit(window);
  window.uiAuditPictures = async (url, w, h) => {
    const { overflowX } = await window.uiAudit(url, w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    const errors = [];
    // 확장 프로그램이 본문에 붙인 캔버스가 포인터와 같은 화면 좌표를 쓰는지 검사한다.
    const canvas = doc.createElement("canvas");
    canvas.style.cssText = "position:fixed;left:150px;top:200px;width:80px;height:60px;pointer-events:none";
    doc.body.append(canvas);
    const r = canvas.getBoundingClientRect();
    if (r.left !== 150 || r.top !== 200 || r.width !== 80 || r.height !== 60) errors.push("제스처 좌표");
    canvas.remove();
    const dock = doc.querySelector(".picture-dock");
    const preview = doc.getElementById("pinned-picture");
    const fold = dock.querySelector("[aria-expanded]");
    const remove = dock.querySelector("div button:first-child");
    const picker = doc.querySelector(".picture-pick");
    const pinned = preview.querySelector("img");
    // 실제 클릭과 같은 순서로 검사하되 고정에 실패해도 링크나 영상은 열지 않는다.
    let direct = 0;
    for (const selector of [".dex-filters img", ".dex-item img", "[data-photo] img", ".raid-thumb",
                            ".video-facade img", ".zoom-trigger img", ".sets img"]) {
      const img = doc.querySelector(selector);
      if (!img) continue;
      direct++;
      picker.click();
      const click = new win.MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
      const missed = event => {
        event.preventDefault();
        event.stopPropagation();
        errors.push("원래 동작 실행 " + selector);
      };
      img.addEventListener("click", missed);
      img.dispatchEvent(click);
      img.removeEventListener("click", missed);
      if (dock.hidden || preview.hidden || pinned.src !== img.src || picker.getAttribute("aria-pressed") !== "false" ||
          win.getComputedStyle(pinned).visibility !== "visible") errors.push("그림 선택 " + selector);
      if (!dock.hidden) {
        const rect = dock.getBoundingClientRect();
        if (rect.left < 0 || rect.top < 0 || rect.right > w + 1 || rect.bottom > h + 1) errors.push("고정 위치 " + selector);
        picker.click();
        picker.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        if (dock.hidden || pinned.src !== img.src) errors.push("선택 취소 " + selector);
        remove.click();
      }
    }
    const triggers = doc.querySelectorAll(".zoom-trigger");
    const pin = doc.querySelector("#lightbox .picture-pin");
    for (const trigger of triggers) {
      const img = trigger.querySelector("img");
      trigger.click();
      pin.click();
      if (dock.hidden || preview.hidden || pinned.src !== img.src) {
        errors.push(img.src);
        break;
      }
      fold.click();
      if (!preview.hidden || fold.getAttribute("aria-expanded") !== "false") errors.push("접기 " + img.src);
      fold.click();
      if (preview.hidden || fold.getAttribute("aria-expanded") !== "true") errors.push("펼치기 " + img.src);
      remove.click();
      if (!dock.hidden) errors.push("해제 " + img.src);
    }
    return { url, overflowX, pictures: triggers.length, direct, errors };
  };
  // 실제 링크로 전 페이지를 순회한다. 문서 간 전환 시간은 iframe이 아닌 Chrome 탭에서 별도 측정한다.
  window.uiAuditMenu = async (w, h) => {
    await window.uiAudit("../", w, h, 0);
    const frame = document.getElementById("audit-frame");
    const links = () => [...frame.contentDocument.querySelectorAll(".site-menu a")];
    const paths = links().map(a => new URL(a.href).pathname);
    const positions = () => links().map(a => a.getBoundingClientRect().left);
    const start = positions();
    const content = [".list-panel:not([hidden]) .raid-card", "#dex-detail > *", "#recs .rec",
      "#list .dex-item", "#list .dex-item", "main > section"];
    const errors = [];
    if (new Set(paths).size !== content.length) return { errors: ["상단 메뉴 수"] };
    const win = frame.contentWindow;
    // 새 탭을 열지 않고 수정 키 클릭이 현재 화면을 바꾸지 않는지 확인한다.
    win.document.addEventListener("click", e => e.preventDefault(), { once: true });
    links()[1].dispatchEvent(new win.MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true }));
    if (win.document.querySelector(".is-opening")) errors.push("새 탭 선택 표시");
    const visited = [];
    let hitTests = 0;
    for (let step = 1; step <= paths.length; step++) {
      const i = step % paths.length;
      const link = links()[i];
      const name = link.textContent;
      await new Promise(resolve => {
        frame.addEventListener("load", resolve, { once: true });
        link.click();
      });
      const doc = frame.contentDocument;
      // 도착을 기다리기 전에, 이동 중인 화면도 가로로 밀리지 않고 상단 링크가 눌리는지 확인한다.
      await new Promise(resolve => frame.contentWindow.requestAnimationFrame(resolve));
      if (doc.documentElement.scrollWidth > w) errors.push(name + " 전환 중 가로 넘침");
      if (doc.activeViewTransition?.types?.size) {
        const target = links()[(i + 1) % paths.length];
        const r = target.getBoundingClientRect();
        if (doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("a") !== target)
          errors.push(name + " 전환 중 메뉴 클릭");
      }
      await waitForCatalog(frame.contentWindow);
      await doc.fonts.ready;
      // WebKit은 전환이 끝나기 직전 약 50ms 동안 문서 전체가 눌린 것으로 답한다.
      await doc.activeViewTransition?.finished.catch(() => {});
      if (doc.location.pathname !== paths[i] || !links()[i]?.matches('[aria-current="page"]') ||
          doc.querySelectorAll(".site-menu [aria-current]").length !== 1 ||
          doc.querySelector(".site-menu .is-opening")) errors.push(name + " 주소·선택");
      if (!doc.querySelector(content[i])?.getBoundingClientRect().width ||
          doc.querySelector('.load-failed, #list[aria-busy="true"], #all[aria-busy="true"]'))
        errors.push(name + " 본문");
      if (i === 1 && doc.querySelectorAll("#list .dex-item").length !== frame.contentWindow.D2_WEAPONS?.weapons.length)
        errors.push(name + " 무기 목록 수");
      if (i === 2 && doc.querySelectorAll("#sets tr").length !== frame.contentWindow.D2_ARMOR?.sets.length)
        errors.push(name + " 세트 표 행 수");
      if (positions().some((x, n) => Math.abs(x - start[n]) > 1)) errors.push(name + " 메뉴 위치");
      // 글자 확대 시 외부 자동화 도구의 좌표 변환과 실제 문서의 클릭 영역을 구분한다.
      for (const a of links()) {
        const r = a.getBoundingClientRect();
        for (const ratio of [.1, .5, .9]) {
          const hit = doc.elementFromPoint(r.left + r.width * ratio, r.top + r.height / 2);
          if (hit?.closest("a") !== a) errors.push(name + " → " + a.textContent + " 클릭 영역 " + ratio);
          hitTests++;
        }
      }
      visited.push(name);
    }
    return { visited, hitTests, errors };
  };
  window.uiAuditHub = async (w, h, fontSize) => {
    await window.uiAudit("../", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    if (fontSize) doc.documentElement.style.fontSize = fontSize + "px";
    const preview = doc.querySelector(".guide-preview");
    const color = el => win.getComputedStyle(el).backgroundColor;
    const colors = Array.from(doc.querySelectorAll(".diff-legend .diff-bars i"), color);
    const results = [];
    try {
      for (const kind of doc.querySelectorAll("[data-kind]")) {
        kind.click();
        const list = doc.getElementById(kind.dataset.kind);
        for (const button of [null, ...list.querySelectorAll('[data-ops]:not([data-ops="all"])')]) {
          button?.click();
          const cards = list.querySelectorAll(".guide-item:not([hidden]) .raid-card");
          let before;
          for (const expanded of [false, true]) {
            (expanded ? cards[0] : button || kind).focus({ preventScroll: true, focusVisible: true });
            await doc.fonts.ready;
            // 움직이는 동안만 쓰는 잘라내기 영역까지 정리한 뒤 최종 배치를 잰다.
            for (const effect of doc.querySelector(".panel-track").getAnimations()) effect.finish();
            await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
            const report = audit(win);
            const errors = [];
            const positions = Array.from(cards, a => a.getBoundingClientRect().bottom).join(",");
            if (!expanded) before = positions;
            else if (positions !== before) errors.push("정보창이 카드 위치를 바꿈");
            if (doc.body.classList.contains("with-preview")) {
              if (visible(preview, win) !== expanded) errors.push("정보창 표시");
              if (expanded) {
                const r = preview.getBoundingClientRect();
                if (r.left < 0 || r.right > w || r.top < 0 || r.bottom > h) errors.push("정보창 위치");
                if (preview.querySelector("p").textContent !== cards[0].querySelector("p").textContent ||
                    !preview.querySelector(".preview-loot").textContent) errors.push("설명 또는 보상");
              }
            } else if (!visible(cards[0].querySelector("p"), win)) errors.push("본문 설명 누락");
            if (!expanded && !win.matchMedia("(forced-colors: active)").matches) {
              if (new Set(colors).size !== 10) errors.push("난이도 범례");
              for (const card of cards) {
                const bars = [...card.querySelectorAll(".diff-bars i")];
                const score = Number(card.querySelector(".diff").dataset.score);
                if (bars.length !== 10 || bars.some((bar, i) =>
                    i < score ? color(bar) !== colors[i] : colors.includes(color(bar)))) {
                  errors.push("난이도 막대 " + card.querySelector("h2").textContent);
                }
              }
            }
            results.push({ kind: kind.dataset.kind, group: button?.dataset.ops, expanded, cards: cards.length,
              bottom: Math.round(cards[cards.length - 1]?.getBoundingClientRect().bottom ?? 0), errors, ...report });
          }
        }
      }
    } finally {
      doc.querySelector('[data-kind="raids"]').click();
    }
    return results;
  };

  // 가로로 움직이는 동안의 배치까지 확인한다. 위의 audit()은 검사 전에 모든 애니메이션을 끝낸다.
  window.uiAuditHubMotion = async (w, h) => {
    await window.uiAudit("../", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    const track = doc.querySelector(".panel-track");
    const reduced = win.matchMedia("(prefers-reduced-motion: reduce)").matches || !track.animate;
    const button = id => doc.querySelector(`[data-kind="${id}"]`);
    const panel = id => doc.getElementById(id);
    const rect = el => el.getBoundingClientRect();
    const frame = () => new Promise(done => win.requestAnimationFrame(done));
    const key = code => doc.activeElement.dispatchEvent(new win.KeyboardEvent("keydown", { code, bubbles: true }));
    const errors = [], samples = [];
    const check = (ok, issue) => { if (!ok && !errors.includes(issue)) errors.push(issue); };
    const active = () => doc.querySelector(".list-panel:not([hidden])");
    const nav = rect(doc.querySelector(".kind-group"));
    const state = id => {
      check(active()?.id === id && doc.querySelectorAll(".list-panel:not([hidden])").length === 1 &&
        button(id).getAttribute("aria-pressed") === "true" &&
        win.location.hash === (id === "raids" ? "" : "#" + id), id + " 선택·주소");
      check(doc.documentElement.scrollWidth <= w, id + " 가로 넘침");
      check(Math.abs(rect(doc.querySelector(".kind-group")).left - nav.left) < 1, id + " 분류 위치");
    };
    const finished = async id => {
      await Promise.allSettled(track.getAnimations().map(a => a.finished));
      await frame();
      state(id);
      check(!doc.querySelector(".is-sliding, .is-leaving, .was-filtered, .list-panel[inert]"), id + " 전환 정리");
      check(Math.abs(rect(panel(id)).left - rect(track.parentElement).left) < 1, id + " 도착 위치");
    };
    const move = async (id, dir, code) => {
      const from = active();
      const start = win.performance.now();
      if (code) key(code);
      else button(id).click();
      state(id);
      if (code) check(doc.activeElement === button(id), id + " 키보드 초점");
      const animation = track.getAnimations()[0];
      check(!!animation !== reduced, id + " 움직임 설정");
      if (animation) {
        const box = rect(track.parentElement);
        let previous = 2, first, near, frames = 0;
        do {
          const a = rect(from), b = rect(panel(id));
          const offset = (b.left - box.left) * dir / box.width;
          const gap = (b.left - a.left) * dir - box.width;
          check(offset >= -.001 && offset <= previous + .001, id + " 이동 방향");
          check(gap > 0 && gap < 24, id + " 두 목록 사이 간격");
          check(from.inert && win.getComputedStyle(from).contentVisibility !== "hidden" &&
            rect(from.querySelector(".grid")).height > 0, id + " 이전 목록 표시");
          check(doc.documentElement.scrollWidth <= w, id + " 전환 중 가로 넘침");
          if (offset < .99 && first === undefined) first = Math.round(win.performance.now() - start);
          if (offset < .1 && near === undefined) near = Math.round(win.performance.now() - start);
          previous = offset;
          frames++;
          await frame();
        } while (animation.playState === "running" && frames < 120);
        samples.push({ id, frames, first, near });
      }
      await finished(id);
    };
    for (const [step, id] of [[-1, "secrets"], [1, "raids"], [1, "dungeons"], [-1, "raids"]]) {
      doc.querySelector(`[data-step="${step}"]`).click();
      await finished(id);
    }
    button("raids").focus();
    await move("secrets", -1, "KeyQ");
    await move("raids", 1, "KeyE");
    await move("dungeons", 1);
    await move("pantheon", 1);
    await move("pinnacle", 1);
    doc.querySelector('[data-ops="crawl"]').click();
    await move("missions", 1);
    check(!panel("pinnacle").querySelector(".guide-item[hidden]"), "최고급 작전 필터 복원");
    await move("raids", -1);
    button("raids").click();
    check(!track.getAnimations().length, "같은 분류 재선택");
    button("dungeons").click();
    // 화면 갱신이 늦어도 꼭 진행 도중의 되돌리기를 검사한다.
    const outgoing = track.getAnimations()[0];
    if (outgoing) outgoing.currentTime = 64;
    const left = rect(panel("raids")).left;
    button("raids").click();
    if (!reduced) {
      check(left < rect(track.parentElement).left - 1, "되돌리기 전 움직임");
      check(Math.abs(rect(panel("raids")).left - left) < 2, "반대 방향으로 돌아갈 때 위치");
    }
    await finished("raids");
    button("dungeons").click();
    const start = track.getAnimations()[0];
    if (start) start.currentTime = 20;
    const origin = rect(panel("raids")).left;
    button("pantheon").click();
    if (!reduced) {
      check(track.getAnimations()[0] === start && Math.abs(rect(panel("raids")).left - origin) < 2,
        "같은 방향으로 연달아 눌렀을 때 위치");
    }
    await finished("pantheon");
    for (const id of ["pantheon", "missions", "dungeons", "secrets", "raids"]) button(id).click();
    await finished("raids");
    panel("pantheon").dispatchEvent(new win.Event("beforematch"));
    check(!track.getAnimations().length, "페이지 내 찾기");
    await finished("pantheon");
    button("pinnacle").click();
    doc.querySelector('[data-ops="crawl"]').click();
    button("secrets").click();
    doc.dispatchEvent(new win.KeyboardEvent("keydown", { code: "KeyF", ctrlKey: true, bubbles: true }));
    check(!track.getAnimations().length && !panel("pinnacle").querySelector(".guide-item[hidden], .was-filtered") &&
      !panel("pinnacle").inert, "전환 도중 페이지 내 찾기");
    return { reduced, samples, errors };
  };

  // 생성된 보상 자료와 같은 값끼리 비교하지 않도록 공략 원문을 별도로 읽는다.
  window.uiAuditLoot = async (w, h, fontSize) => {
    await window.uiAudit("../", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document, dialog = doc.querySelector("#loot-dialog");
    const errors = [];
    if (fontSize) doc.documentElement.style.fontSize = fontSize + "px";
    const cards = [...doc.querySelectorAll("#raids .raid-card, #dungeons .raid-card")];
    doc.querySelector("#compare-loot").click();
    for (let i = 0; i < 200 && !dialog.querySelector("select"); i++) await new Promise(r => setTimeout(r, 50));
    const [left, right] = dialog.querySelectorAll("select");
    if (!right || left.options.length !== cards.length || right.options.length !== cards.length) {
      dialog.close();
      return { errors: ["보상 비교 목록 누락"] };
    }
    let weapons = 0, sets = 0, rows = 0;
    const links = (el, selector, base) => [...el.querySelectorAll(selector)].map(a => new URL(a.getAttribute("href"), base).href);
    const check = (ok, issue) => { if (!ok) errors.push(issue); };
    try {
      for (const card of cards) {
        const path = card.getAttribute("href").slice(2);
        const select = right.value === path ? right : left;
        select.value = path;
        select.dispatchEvent(new win.Event("change"));
        const column = select.closest("section");
        const template = doc.createElement("template");
        template.innerHTML = await (await fetch(card.href)).text();
        const source = template.content.querySelector("#sec-loot");
        const expected = [...source.querySelectorAll("table tr")].slice(1)
          .flatMap(row => links(row.cells[1], 'a[href*="weapons/#w="]', card.href)
            .slice(0, row.cells[1].textContent.includes("인포그래픽:") ? -1 : undefined));
        const actual = links(column, ".loot-weapons a", doc.baseURI);
        const armor = links(source, 'a[href*="armor/#s"]', card.href);
        check(expected.length && expected.join() === actual.join(), path + " 무기 순서·출시판");
        check(armor.length && [...new Set(armor)].join() === links(column, '.loot-links a[href*="armor/#s"]', doc.baseURI).join(), path + " 방어구");
        check(column.querySelector(".loot-links a").href === card.href + "#sec-loot", path + " 공략 주소");
        check(left.value !== right.value && [...(select === left ? right : left).options].some(o => o.disabled && o.value === path),
          path + " 중복 선택");
        check([dialog, column, column.querySelector(".loot-rows")].every(el => el.scrollWidth <= el.clientWidth + 1),
          path + " 가로 넘침");
        check(dialog.scrollHeight <= dialog.clientHeight + 1, path + " 비교 창 세로 넘침");
        rows += column.querySelectorAll("h3").length;
        weapons += actual.length;
        sets += armor.length;
      }
    } finally { dialog.close(); }
    return { activities: cards.length, rows, weapons, sets, errors };
  };

  // 체크리스트는 건드리지 않고 선택한 위업 개수와 장비 등급을 독립적으로 대조한다.
  window.uiAuditPantheon = async (w, h, fontSize) => {
    const errors = [];
    let count = 0;
    const weights = [1, 1, 2, 3, 4];
    const rewards = ["3단계 1개", "3단계 1개 + 4단계 1개", "4단계 1개 + 5단계 1개", "5단계 2개", "4단계 1개 + 5단계 2개", "5단계 3개"];
    for (const [slug, battles, puzzles] of [["calus-resplendent", 3, 0], ["morgeth-surpassing", 3, 4], ["insurrection-prime", 7, 4]]) {
      await window.uiAudit("../pantheon/" + slug + "/#sec-feats", w, h, 0);
      const win = document.getElementById("audit-frame").contentWindow;
      const doc = win.document;
      if (fontSize) doc.documentElement.style.fontSize = fontSize + "px";
      await doc.fonts.ready;
      const plan = doc.querySelector(".feat-planner");
      const boxes = [...plan.querySelectorAll("input:enabled")];
      const table = plan.querySelector(".table-wrapper");
      if (boxes.length !== 5 || doc.querySelectorAll(".encounter-section").length !== battles ||
          doc.querySelectorAll("#sec-tether [data-complete]").length !== puzzles ||
          doc.querySelectorAll("#sec-loot .drop-preview").length !== battles) errors.push({ slug, issue: "항목 수" });
      for (let mask = 0; mask < 32; mask++) {
        const selected = weights.filter((_, i) => mask & (1 << i));
        const score = selected.reduce((sum, value) => sum + value, 0);
        const grade = Math.min(5, score);
        boxes.forEach((box, i) => { if (box.checked !== Boolean(mask & (1 << i))) box.click(); });
        const expected = `위업 ${selected.length}개 · 합계 +${score} · 보상 ${grade}등급 → ${rewards[grade]}`;
        const current = plan.querySelectorAll('tr[aria-current="true"]');
        if (plan.querySelector("output strong")?.textContent !== expected ||
            current.length !== 1 || current[0].sectionRowIndex !== grade) errors.push({ slug, mask, expected });
        count++;
      }
      if (table.scrollHeight > table.clientHeight + 1 || table.scrollWidth > table.clientWidth + 1 ||
          doc.documentElement.scrollWidth > w + 1) errors.push({ slug, issue: "보상표 잘림" });
      plan.querySelector("button").click();
      if (boxes.some(b => b.checked) || !plan.querySelector("button").disabled) errors.push({ slug, issue: "선택 해제" });
    }
    return { count, errors };
  };

  // 별표나 저장한 조합을 바꾸지 않고, 각 조합에 연결된 안내와 비교창의 정렬을 함께 확인한다.
  window.uiAuditClassItems = async (w, h, fontSize) => {
    await window.uiAudit("../exotic-armor/#s=4", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    if (fontSize) doc.documentElement.style.fontSize = fontSize + "px";
    const results = [];
    const frame = async () => {
      await doc.fonts.ready;
      await new Promise(resolve => win.requestAnimationFrame(resolve));
    };
    for (const a of win.D2_EXOTIC_ARMOR.items.filter(item => item.cols)) {
      doc.querySelector(`[data-a="${a.h}"]`).click();
      const wrap = doc.querySelector(".dex-list-wrap");
      if (win.getComputedStyle(wrap).overflowY === "auto") {
        const box = wrap.getBoundingClientRect();
        const row = wrap.querySelector(".dex-item[aria-current]").getBoundingClientRect();
        if (row.top < box.top - 1 || row.bottom > box.bottom + 1) throw Error(a.n + " 선택 직후 장비가 가려집니다.");
      }
      for (const pick of a.picks) {
        doc.querySelector(`.ea-picks [data-pair="${pick.pair}"]`).click();
        await frame();
        const advice = doc.getElementById("ea-advice");
        const fields = [...doc.querySelectorAll("[data-spirit]")].map(field => Number(field.value));
        if (String(fields) !== String(pick.pair) ||
            ![pick.n, ...pick.kit, pick.when, pick.play, pick.caution].every(t => advice.textContent.includes(t))) {
          throw Error(a.n + " 추천이 선택과 다릅니다. " + pick.n);
        }
        results.push({ item: a.n, pick: pick.n, ...audit(win) });
      }
      doc.getElementById("find-stats").click();
      await frame();
      const list = doc.getElementById("stats-list");
      const offered = new Set([...list.querySelectorAll("a")].map(link => link.dataset.statPair));
      if (offered.size !== 64 || !list.firstElementChild.hasAttribute("aria-current") ||
          !a.cols[0].every(l => a.cols[1].every(r => offered.has(l + "," + r)))) {
        throw Error(a.n + " 능력치 목록의 정신 조합 확인 필요");
      }
      results.push({ item: a.n, filter: "능력치", ...audit(win) });
      doc.getElementById("ea-stats").close();
      doc.getElementById("open-pairs").click();
      await frame();
      const columns = [...doc.querySelectorAll("#pair-columns section")];
      const pair = column => [...column.querySelectorAll("[data-side]")].map(s => Number(s.value));
      if (columns.length !== 2 || String(pair(columns[0])) !== String(a.picks.at(-1).pair) ||
          String(pair(columns[0])) === String(pair(columns[1])) ||
          columns[0].getBoundingClientRect().right > columns[1].getBoundingClientRect().left + 1) {
        throw Error(a.n + " 두 조합 비교 선택과 정렬 확인 필요");
      }
      results.push({ item: a.n, compare: "두 조합", ...audit(win) });
      doc.getElementById("pair-compare").close();
    }
    doc.getElementById("open-compare").click();
    for (const button of doc.querySelectorAll("#compare-modes button")) {
      button.click();
      await frame();
      const groups = doc.querySelectorAll("#compare-grid section");
      if (groups.length !== 3 || ![...groups].every(section => section.querySelectorAll("a").length >= 2)) {
        throw Error(button.textContent + " 직업별 추천 누락");
      }
      results.push({ compare: button.textContent, ...audit(win) });
    }
    doc.getElementById("ea-compare").close();
    return results;
  };

  // 사용자 파일이나 저장소를 수정하지 않고 예시와 저장하지 않는 가상 파일로만 검사한다.
  window.uiAuditClassJudge = async (w, h, fontSize) => {
    await window.uiAudit("../exotic-armor/mine/", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    const el = id => doc.getElementById(id);
    if (fontSize) doc.documentElement.style.fontSize = fontSize + "px";
    if (el("intro").hidden) throw Error("저장한 목록이 없는 창에서 예시를 검사하세요.");
    const results = [];
    async function record(state) {
      await doc.fonts.ready;
      await new Promise(resolve => win.requestAnimationFrame(resolve));
      results.push({ state, ...audit(win) });
    }
    await record("파일 받기");
    el("demo").click();
    const count = () => Number(doc.querySelector('[data-call="junk"] b').textContent);
    const decisions = [...el("detail").querySelectorAll("[data-decision]")];
    if (count() !== 2 || el("list").children.length !== 15 || decisions.length !== 2 || !el("find").hidden) {
      throw Error("예시의 조합 묶기·분해 후보 수·DIM 검색식 숨김 확인 필요");
    }
    for (const button of el("list").querySelectorAll("[data-index]")) {
      button.click();
      const advice = doc.querySelector(".cj-guide");
      if (!advice?.querySelector("dd") || advice.querySelectorAll(".cj-effects h4").length !== 2 ||
          doc.querySelectorAll(".cj-grade dd").length !== 2) {
        throw Error("조합의 활용법, 정신 효과 또는 실전 평가 누락");
      }
      await record(advice.querySelector("h3").textContent);
    }
    el("singles").click();
    if (el("list").children.length !== 12 || count() !== 0) throw Error("한 개만 보유한 장비 확인 필요");
    doc.querySelector('[data-call="review"]').click();
    if (el("list").children.length !== 3 || doc.querySelectorAll('.cj-grade [data-grade="C"]').length !== 2 ||
        doc.querySelectorAll(".cj-copy").length !== 1) throw Error("단독 조합 분해 고려와 등급 확인 필요");
    if (!doc.querySelector('.cj-alternatives a[href*="vs="]')) throw Error("보유한 조합과 비교 링크 누락");
    await record("한 개뿐인 분해 고려");
    el("basis").value = "pvp";
    el("basis").dispatchEvent(new win.Event("change"));
    if (!doc.querySelector(".cj-grade dt").textContent.includes("시련의 장") || el("list").children.length < 3) {
      throw Error("활동별 판정 다시 계산 확인 필요");
    }
    await record("시련의 장 기준");
    el("filters").querySelector("[data-clear]").click();
    el("q").value = "헌터 PvE S";
    el("q").dispatchEvent(new win.Event("input"));
    if (el("list").children.length !== 2 || doc.querySelectorAll('#list [data-grade="S"]').length !== 2) {
      throw Error("직업·활동·등급 함께 찾기 확인 필요");
    }
    await record("헌터 PvE S등급");
    el("filters").querySelector("[data-clear]").click();
    doc.querySelector('[data-call="junk"]').click();
    if (el("list").children.length !== 2 || doc.querySelectorAll(".cj-match").length !== 1) {
      throw Error("판정 조건과 선택된 장비 확인 필요");
    }
    const input = doc.querySelector(".cj-match [data-decision]");
    input.value = "hold";
    input.dispatchEvent(new win.Event("change", { bubbles: true }));
    if (count() !== 1 || el("list").children.length !== 1) throw Error("직접 보류 뒤 개수 확인 필요");
    await record("직접 보류 뒤");
    el("help").click();
    await record("판정 기준");
    el("rules").close();
    el("end-demo").click();
    if (el("intro").hidden || el("list").children.length) throw Error("예시 닫기 확인 필요");

    // 예시에는 DIM 검색이 없다. 저장을 끄고 같은 목록을 파일로 넣어 행의 복사 단추와 검색 창을 확인한다.
    el("remember").checked = false;
    const transfer = new win.DataTransfer();
    transfer.items.add(new win.File([win.D2ClassJudge.demoCsv(win.D2_EXOTIC_ARMOR)], "destiny-armor.csv"));
    el("file").files = transfer.files;
    el("file").dispatchEvent(new win.Event("change"));
    for (let n = 0; el("inventory").hidden && n < 50; n++) await new Promise(resolve => setTimeout(resolve, 100));
    if (el("inventory").hidden) throw Error("가상 방어구 파일을 열지 못했습니다. " + el("intro-msg").textContent);
    // 검사하는 사람의 클립보드에는 쓰지 않는다.
    let copied = "";
    Object.defineProperty(win.navigator, "clipboard", { value: { writeText: async text => { copied = text; } } });
    for (const row of doc.querySelectorAll(".cj-copy")) {
      row.querySelector("[data-one]")?.click();
      if (!copied.endsWith(row.querySelector(".cj-num").textContent.slice(1)) ||
          copied.includes("is:unlocked") !== Boolean(row.querySelector(".junk"))) {
        throw Error("행의 DIM 검색식 복사 확인 필요");
      }
    }
    // 보호 안내는 검색식에 보호 조건이 있을 때만, 분해 경고는 정리할 장비를 찾을 때만 검색식 위에 나와야 한다.
    for (const [call, name, warning, guarded] of [
      ["junk", "중복 여분", "남길 장비", true],
      ["situational", "조건부", "한 개뿐인", false],
      ["review", "분해 고려", "한 개뿐인", true],
      ["keep", "남김", "", false],
      ["hold", "보류", "", false],
    ]) {
      const chip = doc.querySelector(`[data-call="${call}"]`);
      chip.click();
      // 분해 고려는 묶어서 찾지 않고 상세에서 한 개씩 연다.
      const single = call === "review";
      (single ? el("detail").querySelector("[data-one]") : el("find"))?.click();
      const note = el("query-warning"), list = el("query-list");
      const query = list.querySelector("textarea")?.value ?? "";
      const total = single ? 1 : Number(chip.querySelector("b").textContent);
      const above = note.getBoundingClientRect().bottom <= list.getBoundingClientRect().top;
      const wrong = el("find").hidden !== single || !el("queries").open || !el("query-title").textContent.includes(name) ? "여는 단추" :
        query.match(/\bid:\d+/g)?.length !== total || query.includes("is:unlocked") !== guarded ? "검색식" :
        el("query-guard").hidden === guarded ? "보호 안내" :
        (warning ? note.hidden || !note.textContent.includes(warning) || !above : !note.hidden) ? "경고" : "";
      if (wrong) throw Error(`${name} DIM 검색 창의 ${wrong} 확인 필요`);
      await record("DIM 검색 " + name);
      el("queries").close();
    }
    return results;
  };

  window.uiAuditSearch = async () => {
    await window.uiAudit("../", 1366, 768, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const db = win.D2_INDEX;
    const errors = [];
    let count = 0;
    function check(term, address, scope) {
      const target = new URL(address, win.location).href;
      const results = win.D2Search.find(term, scope);
      if (!results.some(row => new URL(row.href, win.location).href === target)) errors.push({ term, target });
      count++;
    }
    const offers = new Set(db.xur);
    for (const term of ["내 직업 아이템 판정", "DIM 방어구", "분해 후보", "내 정신 조합", "정신 조합 평가", "분해 고려", "정신 등급"]) {
      check(term, "exotic-armor/mine/", "방어구");
    }
    check("쥴 판매 후보", "weapons/?q=" + encodeURIComponent("쥴 판매 후보"));
    for (const [n, h, , , , versions] of db.weapons) {
      check(n, "weapons/#w=" + h);
      for (const [ver, season, element, detail] of versions) {
        if (offers.has(ver)) check("쥴 " + n, "weapons/#w=" + ver, "무기");
        check([n, season, element, detail].filter(Boolean).join(" "), "weapons/#w=" + ver, "무기");
      }
    }
    db.perks.forEach((n, i) => check(n, "weapons/#t=p&q=" + encodeURIComponent(n) + "&focus=" + encodeURIComponent(db.perkEn[i])));
    // 3번 퍽마다 한 쌍을 통합 검색으로 열고, 나머지도 이름·역순·영문명에서 두 번호가 복원되는지 본다.
    const rollLookup = win.D2Site.rollLookup(db.perks, db.perkEn, (l, r) => db.rolls[l]?.includes(r));
    let rolls = 0;
    for (const [id, list] of Object.entries(db.rolls)) {
      const l = Number(id);
      const r = list[0];
      check(db.perks[l] + " + " + db.perks[r],
        "weapons/#" + new URLSearchParams({ p3: db.perkEn[l], p4: db.perkEn[r] }), "무기");
      for (const right of list) {
        const queries = [db.perks[l] + " + " + db.perks[right], db.perks[right] + db.perks[l],
          db.perkEn[l] + " " + db.perkEn[right], db.perkEn[right] + " + " + db.perks[l]];
        for (const q of queries) {
          if (!rollLookup(q).some(([a, b]) => a === l && b === right)) errors.push({ q, l, right });
          rolls++;
        }
      }
    }
    for (const [n, h] of db.exoticArmor) check(n, "exotic-armor/#a=" + h);
    for (const [n, h] of db.sets) check(n, "armor/#s" + h);
    for (const [n, id] of db.builds) check(n, "builds/#b=" + id);
    for (const [n, , h, side, id] of db.spirits) check(n, "exotic-armor/#a=" + h + "&" + side + "=" + id);
    for (const [left, item, h, side, l] of db.spirits) {
      if (side !== "l") continue;
      for (const [right, , a, column, r] of db.spirits) {
        if (a !== h || column !== "r") continue;
        const order = win.D2Site.shortSpirit(right) + win.D2Site.shortSpirit(left);
        for (const q of [left + " + " + right, item + order])
          check(q, "exotic-armor/#a=" + a + "&l=" + l + "&r=" + r, "방어구");
      }
    }
    for (const [n, , h, [l, r]] of db.picks) check(n, "exotic-armor/#a=" + h + "&l=" + l + "&r=" + r);
    for (const [slug, guide] of Object.entries(db.guides)) {
      for (const [id, label] of guide.sections) check(guide.name + " " + label, slug + "/#" + id, "구간");
    }
    for (const [name, item, path, total] of [
      ["앙코르", "상자", "missions/encore/#secret-chest-", 7],
      ["봉헌", "벌레", "missions/oblation/#worm-", 9],
    ]) {
      for (let n = 1; n <= total; n++) {
        check(name + " " + item + " " + n, path + n, "구간");
        check(name + " " + n + "번 " + item, path + n, "구간");
      }
    }
    // 저장한 정렬과 즐겨찾기를 손대지 않고 실제 탭의 필터, 복귀 주소와 통합 검색을 확인한다.
    const doc = win.document;
    check("괴사의 균열 촉매제", "crotas-end/#sec-necro-trials", "구간");
    for (const [slug, guide] of Object.entries(db.guides)) {
      if (!guide.sections.some(([id]) => id === "sec-effigy")) continue;
      check("침입자의 인형", slug + "/#sec-effigy", "구간");
      check(slug.startsWith("dungeons/") ? "구석구석" : "양탄자 아래까지", slug + "/#sec-effigy", "구간");
    }
    doc.querySelector('[data-kind="pantheon"]').click();
    const gauntlets = [...doc.querySelectorAll("#pantheon .raid-card")];
    if (win.location.hash !== "#pantheon" || gauntlets.length !== 3) errors.push({ pantheon: gauntlets.length });
    check("만신전", "#pantheon", "공략");
    for (const a of gauntlets) check(a.querySelector("h2").textContent, a.href, "공략");
    const shortcuts = doc.querySelectorAll("#pantheon .boss-links a");
    if (shortcuts.length !== 11) errors.push({ shortcuts: shortcuts.length });
    for (const a of shortcuts) {
      const term = { "#sec-tether": "속박의 끝", "#sec-loot": "만신전 드랍", "#sec-feats": "만신전 위업", "#sec-challenges": "갓스베인" }[a.hash];
      check(term || "만신전 " + a.textContent, a.href, "구간");
    }
    check("만신전의 무기", "missions/weapons-of-the-pantheon/?from=pantheon", "공략");
    check("무정부 촉매제", "missions/weapons-of-the-pantheon/#sec-weapon-anarchy", "구간");
    for (const name of ["고독한 신", "자울리의 파멸", "슬픔의 파멸", "무모한 오라클", "수다쟁이 뼈", "위협 수준"]) {
      check("만신전 " + name, "pantheon/insurrection-prime/#sec-loot", "공략");
    }
    doc.querySelector('[data-kind="pinnacle"]').click();
    const ops = [...doc.querySelectorAll("#pinnacle .raid-card")];
    for (const [group, term, total] of [["all", "최고급 작전", 16], ["mission", "경이 임무", 12],
        ["crawl", "서행", 2], ["onslaught", "맹공격", 2], ["matchmade", "상대 찾기", 6]]) {
      const route = group === "all" ? "#pinnacle" : "#pinnacle/" + group;
      check(term, route, "공략");
      const button = doc.querySelector('[data-ops="' + group + '"]');
      button.click();
      const visible = ops.filter(a => !a.closest(".guide-item").hidden);
      if (win.location.hash !== route || button.getAttribute("aria-pressed") !== "true" ||
          visible.length !== total || Number(button.querySelector("small")?.textContent) !== total) {
        errors.push({ route, visible: visible.length, total });
      }
      for (const a of visible) {
        const name = a.querySelector("h2").textContent;
        const shared = a.dataset.opsType === "mission";
        const expected = shared || group !== "all" ? "?from=" + route.slice(1) : "";
        if (a.search !== expected) errors.push({ name, route, back: a.href });
        const matches = win.D2Search.find(term + " " + name, "공략").filter(row => {
          const u = new URL(row.href, win.location);
          return u.pathname === a.pathname && !u.search && !u.hash;
        });
        if (matches.length !== 1) errors.push({ term, name, matches: matches.length });
        count++;
      }
    }
    doc.querySelector('[data-kind="secrets"]').click();
    if (ops.some(a => a.closest(".guide-item").hidden)) {
      errors.push({ route: "#secrets", error: "다른 탭에서 브라우저 찾기에 빠진 최고급 작전이 있음" });
    }
    const field = doc.getElementById("secret-q");
    const cards = Array.from(doc.querySelectorAll("#secrets .raid-card"));
    const missions = new Set(Array.from(doc.querySelectorAll("#missions .raid-card"), a => a.pathname));
    const query = text => {
      field.value = text;
      field.dispatchEvent(new win.Event("input", { bubbles: true }));
    };
    let quests = 0, direct = 0;
    for (const [name, h, slug, , en, , tags] of db.weapons) {
      if (!tags.includes("경이")) continue;
      const matches = cards.filter(a => a.querySelector("h2").textContent === name);
      if (matches.length !== Number(Boolean(slug))) errors.push({ name, cards: matches.length });
      if (slug && matches.length) {
        const a = matches[0];
        const shared = a.hash || missions.has(a.pathname);
        if (shared && a.search !== "?from=secrets") errors.push({ name, back: a.href });
        check(name, a.href, "공략");
        for (const term of [name, en, win.D2Site.initials(win.D2Site.norm(name))]) {
          query(term);
          if (a.closest(".guide-item").hidden) errors.push({ name, term });
          if ((term === name || term === en) && doc.querySelectorAll("#secrets .guide-item:not([hidden])").length !== 1)
            errors.push({ name, term, duplicate: true });
        }
        quests++;
      } else if (!slug) {
        for (const term of [name, en, win.D2Site.initials(win.D2Site.norm(name))]) {
          query(term);
          const link = doc.querySelector(`#secret-direct a[href$="#w=${h}"]`);
          if (!link || !link.parentElement.textContent.includes(db.direct[name])) errors.push({ name, term, direct: h });
        }
        direct++;
      }
    }
    doc.getElementById("secret-reset").click();
    if (doc.querySelector("#secrets .guide-item[hidden]")) errors.push("숨겨진 경이 필터 초기화 실패");
    return { count, rolls, quests, direct, errors };
  };
})();
