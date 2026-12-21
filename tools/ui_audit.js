/* 화면 검수 도구: 한 페이지를 지정한 크기의 iframe에 띄워 눈으로 놓치기 쉬운 문제를 센다.
   가로 넘침, 14px 미만 글자, 대비 4.5 미만, 잘린 글과 탭, 한두 글자씩 꺾이는 좁은 칸, 화면 밖으로 나간 요소.
   encounters에는 첫 그림의 표시 크기와 좌우 높이 차이를 기록한다. 차이가 큰 구간은 화면을 직접 확인한다.

   쓰는 법: 미리보기 서버를 띄우고 /tools/ui_audit.html 을 연 뒤 콘솔에서
     await uiAudit('/vog/', 1920, 1080)        → 결과 객체 (overflowX, small, contrast, clipped, narrow, offscreen …)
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
})();
