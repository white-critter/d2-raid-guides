/* 화면 검수 도구: 한 페이지를 지정한 크기의 iframe에 띄워 눈으로 놓치기 쉬운 문제를 센다.
   가로 넘침, 14px 미만 글자, 대비 4.5 미만, 잘린 글과 탭, 한두 글자씩 꺾이는 좁은 칸, 화면 밖으로 나간 요소.
   misaligned에는 1px 넘게 어긋난 단추·글자·아이콘이 나온다.
   encounters에는 첫 그림의 표시 크기와 좌우 높이 차이를 기록한다. 차이가 큰 구간은 화면을 직접 확인한다.

   쓰는 법: 미리보기 서버를 띄우고 /tools/ui_audit.html 을 연 뒤 콘솔에서
     await uiAudit('/vog/', 1920, 1080)        → 결과 객체 (overflowX, small, contrast, clipped, narrow, offscreen …)
     await uiAuditHub(1080, 1920)              → 메인 네 분류 × 설명·보상 표시 2가지
     uiAuditHere()                             → 지금 열려 있는 페이지를 그대로 검사
   iframe 크기가 곧 화면 크기라서 창 크기를 바꾸지 않아도 된다. 봐야 할 크기는
   1920×1080, 1080×1920, 960×1080, 793×1206 (AGENT_NOTES.md 25절).
   결과에서 빼도 되는 것: visually-hidden, skip-link, check-item > input, perk-peek (일부러 숨기거나 작게 둔 것) */
(function () {
  function parseColor(s) {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function blend(top, bottom) {
    const a = top.a;
    return { r: top.r * a + bottom.r * (1 - a), g: top.g * a + bottom.g * (1 - a), b: top.b * a + bottom.b * (1 - a), a: 1 };
  }
  function bgOf(el, win) {
    const stack = [];
    let hasImage = false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = win.getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") hasImage = true;
      const c = parseColor(cs.backgroundColor);
      if (c && c.a > 0) {
        stack.push(c);
        if (c.a >= 1) break;
      }
    }
    let base = { r: 10, g: 12, b: 16, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) base = blend(stack[i], base);
    return { color: base, hasImage };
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
    if (cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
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
    each(".tool-card button .down path", (arrow) => {
      const button = arrow.closest("button");
      compare(arrow, middle(arrow) - middle(button));
      compare(button, middle(button) - middle(button.closest(".tool-card")));
    });
    // 제목 또는 보상 이름이 길어져도 같은 행의 모든 기준선이 맞아야 한다.
    each(".list-panel:not([hidden]) .grid", (grid) => {
      const gap = parseFloat(win.getComputedStyle(grid).columnGap) * (grid.currentCSSZoom || 1);
      let first, prev;
      for (const card of grid.querySelectorAll(".raid-card")) {
        const r = rect(card);
        if (!first || Math.abs(r.top - rect(first).top) > 1) {
          if (prev) compare(card, r.top - rect(prev).bottom - gap);
          first = card;
        } else {
          compare(card, r.left - rect(prev).right - gap);
          compare(card, r.height - rect(first).height);
          for (const selector of [".raid-thumb", "h2", "p", ".chip-row", ".chip-row li:nth-child(3)", ".diff", ".diff-bars", ".diff-num", ".diff-word"]) {
            const a = first.querySelector(selector), b = card.querySelector(selector);
            if (!a || !b || !visible(a, win) || !visible(b, win)) continue;
            compare(b, rect(b).top - rect(a).top);
            if (selector === ".raid-thumb") compare(b, rect(b).height - rect(a).height);
          }
        }
        prev = card;
      }
    });
    each(".tool-card h2 a .symbol, .hero button .symbol", icon => compare(icon, middle(icon) - middle(icon.parentElement)));
    const back = doc.querySelector(".topbar-inner .hub-back-link");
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
      if (el.closest("[hidden],dialog:not([open])")) continue;
      const cs = win.getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      const key = sig(el);
      const sample = t.slice(0, 28);
      if (fs < 14) add(small, key + " @" + fs, sample);
      const fg = parseColor(cs.color);
      if (fg) {
        const bg = bgOf(el, win);
        if (!bg.hasImage) {
          const f = fg.a < 1 ? blend(fg, bg.color) : fg;
          const l1 = lum(f), l2 = lum(bg.color);
          const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          const big = fs >= 24 || (fs >= 18.66 && Number(cs.fontWeight) >= 700);
          if (ratio < (big ? 3 : 4.5)) add(contrast, key + " " + ratio.toFixed(2), sample);
        }
      }
      // 한두 글자씩 세로로 꺾이는 좁은 칸
      const r = el.getBoundingClientRect();
      if (t.length >= 12 && r.width < fs * 4.2 && cs.display !== "inline" && cs.whiteSpace !== "nowrap") add(narrow, key + " w" + Math.round(r.width), sample);
    }

    doc.querySelectorAll("body *").forEach((el) => {
      if (!visible(el, win)) return;
      if (el.closest("[hidden],dialog:not([open])")) return;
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
          if (el.clientWidth > 0 && el.clientHeight > 0) add(clipped, sig(el) + " +" + Math.max(dx, 0) + "x" + Math.max(dy, 0), el.textContent.trim().slice(0, 28));
        }
      }
      // 누르기 작은 단추·링크
      if (el.matches("a[href],button,[role=tab],summary,input[type=checkbox],select")) {
        if (cs.display === "inline") return;
        if (r.height < 24 || r.width < 24) add(tap, sig(el) + " " + Math.round(r.width) + "x" + Math.round(r.height), (el.textContent || "").trim().slice(0, 20));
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
    try { await f.contentDocument.fonts.ready; } catch (e) {}
    const res = audit(f.contentWindow);
    res.url = url;
    return res;
  };
  window.uiAuditHere = () => audit(window);
  window.uiAuditHub = async (w, h) => {
    await window.uiAudit("../", w, h, 0);
    const win = document.getElementById("audit-frame").contentWindow;
    const doc = win.document;
    const toggle = doc.querySelector(".info-toggle");
    const initial = toggle.getAttribute("aria-pressed");
    const results = [];
    try {
      for (const kind of doc.querySelectorAll("[data-kind]")) {
        kind.click();
        for (const expanded of [false, true]) {
          // CSS가 읽는 표시 상태만 바꿔서 검사 중에도 사용자의 저장값을 유지한다.
          toggle.setAttribute("aria-pressed", String(expanded));
          const list = doc.getElementById(kind.dataset.kind);
          await doc.fonts.ready;
          await new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
          const cards = list.querySelectorAll(".raid-card");
          const report = audit(win);
          results.push({ kind: kind.dataset.kind, expanded, cards: cards.length,
            bottom: Math.round(cards[cards.length - 1].getBoundingClientRect().bottom), ...report });
        }
      }
    } finally {
      toggle.setAttribute("aria-pressed", initial);
      doc.querySelector('[data-kind="raids"]').click();
    }
    return results;
  };
})();
