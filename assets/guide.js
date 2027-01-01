/**
 * Destiny 2 레이드 공략 가이드 인터랙션 스크립트
 * - 상단 "한눈에 보는 전체 공략" (#sec-overview) 자동 생성
 * - 핵심만 보기 모드 (localStorage: d2_guide_focus_mode)
 * - 지연 로딩 이미지 자리 미리 잡기 (width·height 속성 → --w·--ar)
 * - YouTube 타임스탬프 영상 퍼사드 (.video-facade[data-yt-id])
 * - 공략 이미지 스위처 ([data-img-switcher]) 및 현재 창 안에서 그림 전체 보기 (다시 클릭하거나 Esc로 닫기)
 * - 역할별 탭 전환 (WAI-ARIA 키보드 내비게이션 + hidden="until-found" beforematch 동기화)
 * - 진행도 체크리스트 (body[data-storage-key] 기반 localStorage 연동)
 * - 상단 1줄 내비게이션 스크롤 스파이 · 가로 휠 스크롤 · 오버플로 페이드 감지
 */

(function () {
  "use strict";

  const STORAGE_KEY = document.body.dataset.storageKey || "d2_raid_checklist_v1";
  let openPicture, fitDeferredMaps;

  function init() {
    try {
      initImageBoxes();
      initOverview();
      deferSections();
      initKeyCardLabels();
      initFocusMode();
      initVideoFacades();
      initImageSwitchers();
      initLightbox();
      initTabs();
      initTableScrollHints();
      initShortcuts();
      initChecklist();
      initNavigation();
    } finally {
      // blocking="render"를 모르는 브라우저에서 머리말의 스크립트가 가려 둔 화면을 다시 보인다.
      document.documentElement.classList.remove("guide-wait");
    }
  }

  // defer 스크립트는 문서를 다 읽은 뒤 실행되므로 DOMContentLoaded를 기다리지 않는다.
  // 머리말의 blocking="render"와 함께, '한눈에 보는 전체 공략'과 상단 목차를 첫 화면이 그려지기 전에 넣어
  // 뒤늦게 끼어든 요약이 본문을 수백 px 밀어내던 것을 막는다.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();

  // 맨 위로 들어올 때만 아래쪽 전투의 배치를 나눠서 처리한다. 주소·읽던 위치로의 복귀는 처음부터 전부 잰다.
  function deferSections() {
    if (!window.D2Site?.afterArrival || location.hash || document.hidden ||
        performance.getEntriesByType("navigation")[0]?.type !== "navigate" ||
        !CSS.supports("content-visibility", "auto")) return;
    const sections = Array.from(document.querySelectorAll("main > .section-block"));
    if (sections.length < 6) return;
    // 이 시점에 innerHeight를 읽으면 숨기기 전 문서 전체를 배치한다.
    // 긴 세로 화면에서 더 필요한 구간은 content-visibility: auto가 알아서 보여 준다.
    const pending = sections.slice(2);
    for (const section of pending) section.classList.add("later-section");
    const events = new AbortController();
    function finish() {
      events.abort();
      for (const section of pending) section.classList.remove("later-section");
      pending.length = 0;
      fitDeferredMaps?.();
    }
    const options = { capture: true, signal: events.signal };
    // 기본 링크가 스크롤 거리를 결정하기 전에 실제 배치를 복원한다.
    document.addEventListener("click", e => {
      if (e.target.closest?.('a[href*="#"], .focus-toggle')) finish();
    }, options);
    for (const type of ["hashchange", "beforematch", "beforeprint", "pagehide"])
      addEventListener(type, finish, options);
    addEventListener("keydown", e => {
      if (["Tab", "End", "F3"].includes(e.key) || ((e.ctrlKey || e.metaKey) && e.code === "KeyF")) finish();
    }, options);
    D2Site.afterArrival(function next() {
      if (events.signal.aborted) return;
      pending.shift().classList.remove("later-section");
      if (pending.length) requestAnimationFrame(next);
      else finish();
    });
  }

  /**
   * 0. 지연 로딩 이미지 자리 미리 잡기
   * 주 지도·보조 그림은 높이 제한 때문에 폭을 원본 기준으로 계산하는데, 불러오기 전에는 원본 크기를 몰라
   * 크기가 0이었다가 뒤늦게 커지며 아래 내용이 밀렸다 (목차·링크로 이동한 위치가 수천 px 어긋남).
   * width·height 속성(tools/check_pages.py --fix-dims로 채움)으로 원본 폭(--w)·가로세로비(--ar)를 넣어
   * guide.css가 불러오기 전부터 최종 크기만큼 자리를 잡게 한다.
   */
  function initImageBoxes() {
    document.querySelectorAll(".zoom-trigger > img[width][height]").forEach((img) => {
      const w = parseInt(img.getAttribute("width"), 10);
      const h = parseInt(img.getAttribute("height"), 10);
      if (!(w > 0 && h > 0)) return;
      const box = img.parentElement;
      box.style.setProperty("--w", `${w}px`);
      box.style.setProperty("--ar", (w / h).toFixed(5));
    });
  }

  /**
   * A. 한눈에 보는 전체 공략 (#sec-overview)
   * 각 네임드 섹션의 .key-card(.key-goal / .key-fact-wipe)에서 자동 생성해
   * 본문과 요약이 어긋나지 않게 한다. 상단 목차에도 항목을 넣는다.
   */
  function initOverview() {
    // 전멸이 없다고 적은 줄은 경고처럼 붉게 보이지 않게 구분한다.
    for (const fact of document.querySelectorAll(".key-fact-wipe")) {
      const text = fact.querySelector("dd")?.textContent.trim() || "";
      fact.classList.toggle("is-calm", fact.querySelector("dt")?.textContent.trim() !== "전멸" ||
        /^(전멸기 없음|(전멸|팀 전멸) 조건은? ?없음|제한 시간 전멸은 없음|일반 난이도에 알려진 제한 시간은 없음|퍼즐에는 제한 시간이 없음)/.test(text));
    }
    const hero = document.querySelector("main > .hero-card");
    const encounters = Array.from(document.querySelectorAll("main > section.encounter-section[id]")).filter(
      (sec) => sec.querySelector(".key-goal")
    );
    if (!hero || encounters.length === 0 || document.getElementById("sec-overview")) return;

    const section = document.createElement("section");
    section.id = "sec-overview";
    section.className = "card section-block overview-section";
    section.innerHTML =
      '<div class="section-header"><span class="section-num">요약</span><div>' +
      "<h2>한눈에 보는 전체 공략</h2>" +
      '<p class="section-lead">구간별 목표와 주의할 점을 모았습니다. 줄을 누르면 해당 공략으로 이동합니다.</p>' +
      "</div></div>";

    const list = document.createElement("ol");
    list.className = "overview-list";

    encounters.forEach((sec) => {
      const num = sec.querySelector(".section-num");
      const title = sec.querySelector(".section-header h2");
      const goal = sec.querySelector(".key-goal");
      const wipe = sec.querySelector(".key-fact-wipe dd");

      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = `#${sec.id}`;

      const numEl = document.createElement("span");
      numEl.className = "overview-num";
      numEl.textContent = num ? num.textContent.trim() : "";

      const nameEl = document.createElement("span");
      nameEl.className = "overview-name";
      nameEl.textContent = title ? title.textContent.trim() : "";

      const goalEl = document.createElement("span");
      goalEl.className = "overview-goal";
      goalEl.innerHTML = goal.innerHTML;

      link.append(numEl, nameEl, goalEl);

      if (wipe) {
        const wipeEl = document.createElement("span");
        wipeEl.className = "overview-wipe" + (sec.querySelector(".key-fact-wipe").classList.contains("is-calm") ? " is-calm" : "");
        const wipeLabel = document.createElement("span");
        wipeLabel.className = "overview-wipe-label";
        wipeLabel.textContent = sec.querySelector(".key-fact-wipe dt")?.textContent || "전멸";
        wipeEl.append(wipeLabel, wipe.textContent.trim());
        link.append(wipeEl);
      }

      li.append(link);
      list.append(li);
    });

    section.append(list);
    hero.insertAdjacentElement("afterend", section);

    const sidebarNav = document.querySelector(".sidebar-nav");
    if (sidebarNav) {
      const navLink = document.createElement("a");
      navLink.href = "#sec-overview";
      navLink.className = "nav-link";
      navLink.textContent = "★ 한눈에 보는 전체 공략";
      sidebarNav.prepend(navLink);
    }

    const topbarTabs = document.querySelector(".topbar-tabs, .mobile-scroll-tabs");
    if (topbarTabs) {
      const tabLink = document.createElement("a");
      tabLink.href = "#sec-overview";
      tabLink.textContent = "★ 한눈에";
      topbarTabs.prepend(tabLink);
    }
  }

  /**
   * A-2. 핵심 카드 "목표" · "조 분배" 라벨 DOM 삽입 (스크린 리더 접근성, CSS 폴백 대체)
   */
  function initKeyCardLabels() {
    document.querySelectorAll(".key-goal").forEach((el) => {
      if (el.querySelector(":scope > .key-goal-label")) return;
      const label = document.createElement("span");
      label.className = "key-goal-label";
      label.textContent = "목표";
      el.prepend(label);
    });
    document.querySelectorAll(".key-roles").forEach((el) => {
      if (el.querySelector(":scope > .key-roles-label")) return;
      const label = document.createElement("span");
      label.className = "key-roles-label";
      label.textContent = "조 분배";
      el.prepend(label);
    });
  }

  // 누를 키를 단추 글 옆에 보인다. 화면 읽기 프로그램에는 aria-keyshortcuts로만 알린다.
  function keyHint(key) {
    const kbd = document.createElement("kbd");
    kbd.textContent = key;
    kbd.setAttribute("aria-hidden", "true");
    return kbd;
  }
  // 본문의 한 글자 단축키. 한글 입력 상태에서도 같은 자판을 쓰도록 글자가 아니라 자리(code)로 본다.
  function onPageKey(actions) {
    document.addEventListener("keydown", event => {
      const action = actions[event.code];
      if (!action || event.defaultPrevented || event.isComposing || event.repeat ||
          event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || document.querySelector("dialog[open]") ||
          event.target.closest("input:not([type=checkbox],[type=radio]), textarea, select, [contenteditable]")) return;
      event.preventDefault();
      action();
    });
  }

  /**
   * B. 핵심만 보기 모드
   * 네임드 섹션에서 핵심 카드·지도·전멸기만 남기고 상세 설명을 접는다.
   * 선택은 모든 레이드 페이지가 공유한다 (localStorage: d2_guide_focus_mode).
   */
  function initFocusMode() {
    const FOCUS_KEY = "d2_guide_focus_mode";
    const encounters = Array.from(document.querySelectorAll("main > section.encounter-section")).filter((sec) =>
      sec.querySelector(".key-card")
    );
    if (encounters.length === 0) return;

    const buttons = [];

    function readStored() {
      try {
        return localStorage.getItem(FOCUS_KEY) === "1";
      } catch (_err) {
        return false;
      }
    }

    function syncExpandButtons() {
      encounters.forEach((sec) => {
        const btn = sec.querySelector(":scope > .section-expand-btn");
        if (!btn) return;
        const expanded = sec.classList.contains("is-expanded");
        if (expanded) {
          btn.textContent = "상세 공략 접기";
        } else {
          const hasTabs = Boolean(sec.querySelector(":scope > .tabs-container"));
          const hasEpic = Array.from(sec.querySelectorAll(":scope > .sub-card > h3")).some((h) =>
            h.textContent.includes("에픽")
          );
          const hasTable = Boolean(sec.querySelector(":scope > .table-wrapper"));
          const parts = [];
          if (sec.querySelector(":scope > :is(.video-grid, .video-figure)")) parts.push("영상");
          if (hasTabs) {
            // 던전·임무의 탭은 진행 순서나 지역별 안내라 역할 설명이 아니다.
            const tabLabel = sec.querySelector(':scope > .tabs-container [role="tablist"]')?.getAttribute("aria-label") || "";
            parts.push(tabLabel.includes("역할") ? "역할별 설명" : "자세한 안내");
          }
          if (hasEpic) parts.push("에픽 변경점");
          if (hasTable) parts.push("풀이 표");
          if (parts.length === 0) parts.push("상세 안내");
          btn.textContent = `상세 공략 펼치기 (${parts.join(" · ")})`;
        }
        btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      });
    }

    function apply(isOn, keepPosition = true) {
      // 켜고 끌 때 보고 있던 섹션이 화면 밖으로 밀려나지 않도록 기준 위치를 기억했다가 복원
      const anchor = keepPosition && Array.from(document.querySelectorAll("main > section, footer[id]"))
        .find((sec) => sec.getBoundingClientRect().bottom > 120);
      const before = anchor ? anchor.getBoundingClientRect().top : 0;

      document.body.classList.toggle("focus-mode", isOn);
      buttons.forEach((btn) => {
        btn.setAttribute("aria-pressed", isOn ? "true" : "false");
      });
      if (!isOn) {
        encounters.forEach((sec) => sec.classList.remove("is-expanded"));
      }
      syncExpandButtons();

      if (anchor) {
        const after = anchor.getBoundingClientRect().top;
        window.scrollBy({ top: after - before, behavior: "instant" });
      }
    }

    function makeToggle() {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "focus-toggle";
      btn.append("핵심만 보기", keyHint("F"));
      btn.title = "구간별 핵심 카드·지도·주의 사항을 남기고 영상과 상세 설명을 접습니다 (F)";
      btn.setAttribute("aria-keyshortcuts", "F");
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        const next = !document.body.classList.contains("focus-mode");
        try {
          localStorage.setItem(FOCUS_KEY, next ? "1" : "0");
        } catch (_err) {
          // 저장 불가 환경에서는 현재 페이지에서만 동작
        }
        apply(next);
      });
      buttons.push(btn);
      return btn;
    }

    const sidebarFooter = document.querySelector(".sidebar-footer");
    if (sidebarFooter) sidebarFooter.prepend(makeToggle());

    const topbarControls = document.querySelector(".topbar-controls, .mobile-controls");
    if (topbarControls) topbarControls.prepend(makeToggle());

    onPageKey({
      KeyF() {
        if (!buttons.length) return;
        buttons[0].click();
        // 단추를 보지 않고 누르므로 바뀐 상태를 글로도 알린다.
        window.D2Site?.announce(document.body.classList.contains("focus-mode") ? "핵심만 봅니다." : "전체 공략을 봅니다.");
      },
    });

    encounters.forEach((sec) => {
      const firstDetail = Array.from(sec.children).find(
        (el) =>
          !el.matches(
            ".section-header, .key-card, .diagram-figure, .danger-box, .section-expand-btn"
          )
      );
      if (!firstDetail) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "section-expand-btn";
      btn.addEventListener("click", () => {
        const before = btn.getBoundingClientRect().top;
        sec.classList.toggle("is-expanded");
        syncExpandButtons();
        const after = btn.getBoundingClientRect().top;
        window.scrollBy({ top: after - before, behavior: "instant" });
      });
      firstDetail.before(btn);
    });

    // 처음에는 아직 목차와 표를 만드는 중이다. 전체 높이를 미리 계산할 필요가 없다.
    apply(readStored(), false);
  }

  /**
   * C. YouTube 타임스탬프 영상 퍼사드 (.video-facade[data-yt-id])
   * 클릭 전에는 로컬 썸네일만 보여 주고, 클릭하면 해당 시점부터 재생되는 iframe으로 교체한다.
   */
  function initVideoFacades() {
    document.querySelectorAll(".video-facade[data-yt-id]").forEach((facade) => {
      facade.addEventListener("click", (event) => {
        const id = facade.getAttribute("data-yt-id");
        if (!id || !/^[\w-]{6,20}$/.test(id)) return;
        const start = parseInt(facade.getAttribute("data-yt-start") || "0", 10) || 0;

        const frame = document.createElement("iframe");
        frame.className = "video-frame";
        frame.src =
          `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1` + (start > 0 ? `&start=${start}` : "");
        frame.title = facade.getAttribute("data-caption") || "공략 영상";
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.allowFullscreen = true;
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        facade.closest(".video-figure")?.classList.add("is-playing");
        facade.replaceWith(frame);
        // 누른 단추가 사라지면 초점도 사라져 Space가 본문을 넘긴다. 키보드로 열었을 때 재생 화면으로 옮긴다.
        // 다 불러오기 전에 옮기면 재생 화면 안까지 초점이 들어가지 않는다.
        if (event.detail === 0) {
          frame.addEventListener("load", () => {
            if (document.activeElement === document.body) frame.focus({ preventScroll: true });
          }, { once: true });
        }
      });
    });
  }

  /**
   * 0. 공략 이미지 스위처 (탭 2~3개) ([data-img-switcher])
   */
  function imageVersionKey(event, index, count) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return null;
    switch (event.key) {
      case "ArrowRight": return (index + 1) % count;
      case "ArrowLeft": return (index + count - 1) % count;
      case "Home": return 0;
      case "End": return count - 1;
      default: return null;
    }
  }

  function initImageSwitchers() {
    document.querySelectorAll("[data-img-switcher]").forEach((switcher) => {
      const tabs = Array.from(switcher.querySelectorAll('.img-switcher-tabs > [role="tab"]'));
      const panels = Array.from(switcher.querySelectorAll(':scope > [role="tabpanel"]'));
      if (tabs.length === 0 || panels.length === 0) return;

      function selectVersion(targetIndex, moveFocus) {
        if (targetIndex < 0 || targetIndex >= tabs.length) return;
        tabs.forEach((tab, index) => {
          const isSelected = index === targetIndex;
          tab.setAttribute("aria-selected", isSelected ? "true" : "false");
          tab.setAttribute("tabindex", isSelected ? "0" : "-1");

          const panel = panels[index];
          if (!panel) return;
          panel.hidden = !isSelected;
        });

        switcher.dataset.activeIndex = String(targetIndex);
        if (moveFocus) {
          tabs[targetIndex].focus();
          tabs[targetIndex].scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }

      const initialIndex = Math.max(
        0,
        tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true")
      );
      switcher.dataset.activeIndex = String(initialIndex);
      switcher._selectVersion = selectVersion;

      tabs.forEach((tab, index) => {
        tab.addEventListener("click", () => {
          selectVersion(index, false);
        });

        tab.addEventListener("keydown", (event) => {
          const nextIndex = imageVersionKey(event, index, tabs.length);
          if (nextIndex !== null) {
            event.preventDefault();
            selectVersion(nextIndex, true);
          }
        });
      });
    });
  }

  /**
   * 1. 그림 전체 보기. 현재 탭 안에서 열고, 그림이나 여백을 다시 누르면 닫는다.
   */
  function initLightbox() {
    const dialog = document.getElementById("lightbox");
    const header = dialog?.querySelector(".lightbox-header");
    const viewer = dialog?.querySelector(".lightbox-viewer");
    const stage = document.getElementById("lightbox-stage");
    const caption = document.getElementById("lightbox-caption");
    const closeBtn = document.getElementById("lightbox-close");
    if (!dialog || !header || !viewer || !stage || !caption || !closeBtn) return;

    let shownTrigger;
    let originalTrigger;
    let group = [];
    let index = 0;
    const controls = document.createElement("div");
    controls.className = "lightbox-tools";
    controls.innerHTML =
      '<div class="lightbox-arrows">' +
      '<button type="button" title="이전 그림 (←)" aria-label="이전 그림" aria-keyshortcuts="ArrowLeft PageUp"><kbd>←</kbd>이전</button>' +
      '<span aria-live="polite"></span>' +
      '<button type="button" title="다음 그림 (→)" aria-label="다음 그림" aria-keyshortcuts="ArrowRight PageDown">다음<kbd>→</kbd></button></div>' +
      '<button type="button" class="lightbox-toggle" aria-controls="lightbox-notes" aria-keyshortcuts="F"></button>' +
      '<button type="button" class="lightbox-copy" title="지금 보는 그림과 버전의 링크 복사 (C)" aria-keyshortcuts="C">링크 복사<kbd aria-hidden="true">C</kbd></button>';
    header.insertBefore(controls, closeBtn);
    const arrows = controls.firstElementChild;
    const counter = arrows.querySelector("span");
    const toggle = controls.querySelector(".lightbox-toggle");
    const notes = document.createElement("aside");
    notes.id = "lightbox-notes";
    notes.setAttribute("aria-label", "현재 구간 핵심 기믹");
    notes.tabIndex = 0;
    notes.hidden = true;
    dialog.append(notes);
    caption.setAttribute("aria-live", "polite");
    function setNotes(show) {
      const on = show && !toggle.hidden;
      dialog.classList.toggle("with-notes", on);
      notes.hidden = !on;
      toggle.replaceChildren(on ? "그림 보기" : "그림과 핵심", keyHint("F"));
    }
    toggle.addEventListener("click", () => setNotes(notes.hidden));
    const fileOf = trigger => trigger.querySelector("img")?.src.split("/").pop();
    const copy = controls.querySelector(".lightbox-copy");
    const pin = window.D2Site?.pictureButton(dialog, () => shownTrigger?.querySelector("img"));
    if (pin) {
      pin.button.setAttribute("aria-keyshortcuts", "P");
      copy.before(pin.button);
    }
    copy.addEventListener("click", () => {
      const url = new URL(".", location.href);
      url.searchParams.set("map", fileOf(shownTrigger));
      if (!notes.hidden) url.searchParams.set("notes", "1");
      url.hash = shownTrigger.closest("section[id]").id;
      D2Site.copy(url.href, copy);
    });
    let hideTimer;
    function showControls() {
      clearTimeout(hideTimer);
      dialog.classList.remove("is-idle");
      hideTimer = setTimeout(() => dialog.classList.add("is-idle"), 2200);
    }

    function showImage(trigger) {
      const source = trigger.querySelector("img, svg");
      if (!source) return;
      shownTrigger = trigger;
      if (pin) {
        pin.update();
        pin.button.append(keyHint("P"));
      }
      copy.hidden = !window.D2Site || !fileOf(trigger) || !trigger.closest("section[id]");
      caption.textContent = trigger.dataset.caption || source.alt || "그림 전체 보기";
      if (source.tagName === "IMG") {
        const image = new Image();
        image.alt = source.alt || caption.textContent;
        image.draggable = false;
        image.src = source.currentSrc || source.src;
        stage.replaceChildren(image);
        window.D2Site?.arrive(stage);
      } else {
        const diagram = source.cloneNode(true);
        diagram.removeAttribute("class");
        stage.replaceChildren(diagram);
      }
      showControls();
    }

    function clearVersions() {
      header.querySelector(".lightbox-switcher")?.remove();
      viewer.removeAttribute("role");
      viewer.removeAttribute("aria-labelledby");
    }

    function mountVersions(switcher) {
      clearVersions();
      if (!switcher) return;
      const sourceTabs = [...switcher.querySelectorAll('.img-switcher-tabs > [role="tab"]')];
      const panels = [...switcher.querySelectorAll(':scope > [role="tabpanel"]')];
      if (sourceTabs.length < 2 || sourceTabs.length !== panels.length) return;

      const list = document.createElement("div");
      list.className = "img-switcher-tabs lightbox-switcher";
      list.setAttribute("role", "tablist");
      list.setAttribute("aria-label", "그림 버전");
      viewer.setAttribute("role", "tabpanel");
      const tabs = sourceTabs.map((source, index) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = "img-switcher-tab";
        tab.id = "lightbox-version-" + index;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-controls", viewer.id);
        tab.append(source.textContent.trim(), keyHint(index + 1));
        tab.setAttribute("aria-keyshortcuts", index + 1);
        tab.addEventListener("click", () => {
          const trigger = panels[index].querySelector(".zoom-trigger");
          if (!trigger) return;
          switcher._selectVersion(index, false);
          selectTab(index);
          showImage(trigger);
        });
        list.append(tab);
        return tab;
      });

      function selectTab(index) {
        tabs.forEach((tab, i) => {
          tab.setAttribute("aria-selected", String(i === index));
        });
        viewer.setAttribute("aria-labelledby", tabs[index].id);
      }
      selectTab(Number(switcher.dataset.activeIndex));
      header.prepend(list);
    }

    // 한 그림의 한국어판과 영문판 등은 같은 자리로 묶는다. 좌우 방향키(PageUp·PageDown)는
    // 같은 구간의 다른 그림, 숫자 키는 버전을 고른다.
    const groupOf = trigger => trigger.closest("[data-img-switcher]") || trigger;
    const visibleTrigger = item => item.matches(".zoom-trigger") ? item :
      item.querySelector(':scope > [role="tabpanel"]:not([hidden]) .zoom-trigger');
    function display(trigger) {
      showImage(trigger);
      mountVersions(trigger.closest("[data-img-switcher]"));
      counter.textContent = (index + 1) + " / " + group.length;
    }
    function movePicture(direction) {
      const next = (index + group.length + direction) % group.length;
      const trigger = visibleTrigger(group[next]);
      if (!trigger) return;
      const focusStage = header.querySelector(".lightbox-switcher")?.contains(document.activeElement);
      index = next;
      display(trigger);
      if (focusStage) stage.focus({ preventScroll: true });
    }
    arrows.firstElementChild.addEventListener("click", () => movePicture(-1));
    arrows.lastElementChild.addEventListener("click", () => movePicture(1));
    openPicture = (trigger, withNotes = false) => {
      if (!trigger || dialog.open) return;
      originalTrigger = trigger;
      const section = trigger.closest("section[id]");
      group = section ? [...new Set([...section.querySelectorAll(".zoom-trigger")].map(groupOf))] : [groupOf(trigger)];
      index = group.indexOf(groupOf(trigger));
      arrows.hidden = group.length < 2;
      const key = section?.querySelector(":scope > .key-card");
      toggle.hidden = !key;
      if (key) {
        const card = key.cloneNode(true);
        card.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
        card.querySelector(".key-card-tag").textContent = section.querySelector("h2").textContent;
        notes.replaceChildren(card);
      }
      setNotes(withNotes);
      display(trigger);
      dialog.showModal();
      notes.scrollTop = 0;
    };
    document.querySelectorAll(".zoom-trigger").forEach((trigger) => {
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.addEventListener("click", () => openPicture(trigger));
    });

    stage.addEventListener("click", () => dialog.close());
    closeBtn.addEventListener("click", () => dialog.close());
    dialog.addEventListener("pointermove", showControls);
    // 설명글처럼 초점을 받지 않는 곳을 누르면 초점이 창 밖(body)으로 빠진다. 그때도 듣도록 문서에서 받는다.
    document.addEventListener("keydown", (event) => {
      if (!dialog.open || [...document.querySelectorAll("dialog[open]")].at(-1) !== dialog) return;
      showControls();
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const step = { ArrowLeft: -1, PageUp: -1, ArrowRight: 1, PageDown: 1 }[event.key];
      if (step) {
        // 핵심 카드를 읽는 중에는 Page Up·Down으로 카드를 넘긴다.
        if (group.length < 2 || (event.key.startsWith("Page") && notes.contains(event.target))) return;
        event.preventDefault();
        movePicture(step);
        return;
      }
      if (event.repeat) return;
      const version = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
      const button = version ? header.querySelectorAll('[role="tab"]')[version - 1] :
        { KeyF: toggle, KeyP: pin?.button, KeyC: copy }[event.code];
      if (!button || button.hidden) return;
      event.preventDefault();
      button.click();
    });

    dialog.addEventListener("close", () => {
      // close 이벤트가 오기 전에 새 그림을 연 경우에는 그 그림을 그대로 둔다.
      if (dialog.open) return;
      clearTimeout(hideTimer);
      // 버전을 바꿔 처음 누른 그림이 숨겨진 경우 현재 그림으로 초점을 돌린다.
      if (document.activeElement === document.body || dialog.contains(document.activeElement)) {
        if (originalTrigger) visibleTrigger(groupOf(originalTrigger))?.focus({ preventScroll: true });
      }
      setNotes(false);
      notes.replaceChildren();
      stage.replaceChildren();
      originalTrigger = shownTrigger = null;
      group = [];
      clearVersions();
    });

    // 공유 주소로 받은 파일명은 현재 구간에 실제로 있는 그림과 대조한다.
    const url = new URL(location.href);
    const file = url.searchParams.get("map");
    if (file) {
      const section = document.getElementById(url.hash.slice(1));
      const trigger = section?.matches("section") && [...section.querySelectorAll(".zoom-trigger")].find(t => fileOf(t) === file);
      if (trigger) {
        const switcher = trigger.closest("[data-img-switcher]");
        if (switcher) {
          const panels = [...switcher.querySelectorAll(':scope > [role="tabpanel"]')];
          switcher._selectVersion(panels.findIndex(p => p.contains(trigger)), false);
        }
        openPicture(trigger, url.searchParams.get("notes") === "1");
        // 브라우저가 주소의 #구간을 처리하면서 초점을 비운다. 되돌려 놓아야 그림 창의 단축키가 바로 듣는다.
        // 링크를 눌러 들어온 화면이라 그림 둘레에 초점 테두리는 띄우지 않는다.
        window.addEventListener("load", () => requestAnimationFrame(() => {
          if (dialog.open && !dialog.contains(document.activeElement)) stage.focus({ preventScroll: true, focusVisible: false });
        }), { once: true });
        dialog.addEventListener("close", () => {
          url.searchParams.delete("map");
          url.searchParams.delete("notes");
          history.replaceState(null, "", url);
          section.scrollIntoView({ behavior: "instant" });
          section.querySelector(".section-actions button")?.focus({ preventScroll: true });
        }, { once: true });
      }
    }
  }

  /**
   * 2. 네임드별 역할 탭 전환 ([전체 흐름 / 기믹조 / 잡몹조])
   */
  function initTabs() {
    // 역할 안내와 그림 전환 모두 탭과 패널을 양방향으로 연결한다.
    for (const panel of document.querySelectorAll('[role="tabpanel"][aria-labelledby]')) {
      const tab = document.getElementById(panel.getAttribute("aria-labelledby"));
      if (tab?.getAttribute("role") !== "tab") continue;
      panel.id ||= tab.id + "-panel";
      tab.setAttribute("aria-controls", panel.id);
    }
    const tabContainers = document.querySelectorAll("[data-tabs]");

    tabContainers.forEach((container) => {
      const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
      const panels = Array.from(container.querySelectorAll('[role="tabpanel"]'));

      function selectTab(targetTab, moveFocus) {
        tabs.forEach((tab, index) => {
          const isSelected = tab === targetTab;
          tab.setAttribute("aria-selected", isSelected ? "true" : "false");
          tab.setAttribute("tabindex", isSelected ? "0" : "-1");

          const panel = panels[index];
          if (!panel) return;

          if (isSelected) {
            panel.hidden = false;
            panel.setAttribute("tabindex", "0");
          } else {
            panel.hidden = "until-found";
            panel.removeAttribute("tabindex");
          }
        });

        if (moveFocus) {
          targetTab.focus();
          targetTab.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }

      tabs.forEach((tab, index) => {
        tab.addEventListener("click", () => {
          selectTab(tab, false);
        });

        tab.addEventListener("keydown", (event) => {
          let nextIndex = null;
          if (event.key === "ArrowRight") {
            nextIndex = (index + 1) % tabs.length;
          } else if (event.key === "ArrowLeft") {
            nextIndex = (index - 1 + tabs.length) % tabs.length;
          } else if (event.key === "Home") {
            nextIndex = 0;
          } else if (event.key === "End") {
            nextIndex = tabs.length - 1;
          }

          if (nextIndex !== null) {
            event.preventDefault();
            selectTab(tabs[nextIndex], true);
          }
        });
      });

      // 브라우저 찾기(Ctrl+F)로 숨겨진 패널 내 텍스트가 매치되면 탭 자동 전환
      panels.forEach((panel, index) => {
        panel.addEventListener("beforematch", () => {
          if (tabs[index]) {
            selectTab(tabs[index], false);
          }
        });
      });
    });
  }

  /**
   * 2-2. 표 가로 스크롤 힌트 (.table-wrapper)
   */
  function initTableScrollHints() {
    document.querySelectorAll(".table-wrapper").forEach((wrapper) => {
      const sync = () => {
        const sl = wrapper.scrollLeft;
        const cw = wrapper.clientWidth;
        const sw = wrapper.scrollWidth;
        wrapper.classList.toggle("can-scroll-left", sl > 2);
        wrapper.classList.toggle("can-scroll-right", sl + cw < sw - 2);
        // 넘치지 않는 표는 키보드로 밀 것이 없으므로 Tab이 멈추지 않게 한다.
        if (sw - cw > 2) wrapper.tabIndex = 0;
        else wrapper.removeAttribute("tabindex");
      };
      if ("ResizeObserver" in window) {
        new ResizeObserver(sync).observe(wrapper);
      } else {
        sync();
      }
      window.addEventListener("resize", sync);
      wrapper.addEventListener("scroll", sync, { passive: true });
    });
  }

  /**
   * 3. 가로 목차를 넘기지 않고 구간 선택. 그림은 본문에서 고른 버전을 그대로 연다.
   */
  function initShortcuts() {
    const tabs = document.querySelector(".topbar-tabs");
    if (!tabs) return;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "hub-back-link jump-trigger";
    trigger.textContent = "목차";
    trigger.setAttribute("aria-haspopup", "dialog");
    tabs.before(trigger);
    const dialog = document.createElement("dialog");
    dialog.className = "guide-menu";
    dialog.setAttribute("aria-labelledby", "guide-menu-label");
    dialog.setAttribute("closedby", "any");
    dialog.innerHTML = '<header role="none"><h2 id="guide-menu-label"></h2><form method="dialog"><button class="hub-back-link">닫기 <kbd>Esc</kbd></button></form></header>' +
      '<a class="next-step" hidden><span>다음 미완료 구간</span><strong></strong></a><nav aria-label="전체 목차"></nav>' +
      '<footer role="none"><span class="menu-keys"></span><a class="menu-help">공략 페이지 보는 법</a></footer>';
    // 전투 구간이 없는 뉴비 가이드에는 이 단축키가 없고, 하나뿐인 공략에는 오갈 구간이 없다.
    const stops = document.querySelectorAll("main > .encounter-section").length;
    dialog.querySelector(".menu-keys").innerHTML = (stops > 1 ? "<kbd>Q</kbd> <kbd>E</kbd> 이전·다음 구간 · " : "") +
      (stops ? "<kbd>F</kbd> 핵심만 보기" : "");
    dialog.querySelector("h2").textContent = document.querySelector(".topbar-title").textContent + " 목차";
    const hub = document.querySelector(".topbar-nav a.hub-back-link");
    const help = dialog.querySelector(".menu-help");
    if (hub) help.href = new URL("#howto-title", hub.href).href;
    else help.remove();
    const nav = dialog.querySelector("nav");
    for (const link of tabs.querySelectorAll("a")) {
      const section = document.getElementById(link.hash.slice(1));
      const item = document.createElement("a");
      item.href = link.hash;
      const label = document.createElement("span");
      label.textContent = section?.querySelector(".section-num")?.textContent.trim() || "구간";
      item.append(label, section?.querySelector("h2")?.textContent || link.textContent);
      nav.append(item);
    }
    document.body.append(dialog);
    trigger.addEventListener("click", () => {
      const current = tabs.querySelector("[aria-current]")?.hash;
      const next = dialog.querySelector(".next-step");
      // 앞 구간을 건너뛰고 시작했어도 마지막으로 끝낸 구간의 다음을 가리킨다. 뒤가 다 끝났으면 앞의 남은 구간으로 돌아간다.
      const encs = [...document.querySelectorAll('input[data-check-id^="enc-"]')];
      const last = encs.findLastIndex(cb => cb.checked);
      const remaining = encs[last + 1] || encs.find(cb => !cb.checked);
      const target = remaining && document.getElementById("sec-" + remaining.dataset.checkId.slice(4));
      next.hidden = !target || last < 0;
      if (!next.hidden) {
        next.href = "#" + target.id;
        next.querySelector("strong").textContent = target.querySelector("h2").textContent;
      }
      for (const a of nav.children) {
        if (a.hash === current) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      }
      dialog.showModal();
      (nav.querySelector("[aria-current]") || nav.firstElementChild)?.focus();
    });
    dialog.addEventListener("click", event => {
      if (event.target.closest("a")) dialog.close();
      else if (event.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
      }
    });

    for (const section of document.querySelectorAll("main > section[id], footer#sec-sources")) {
      const header = section.querySelector(":scope > .section-header, :scope > .footer-sources > .section-header");
      if (!header) continue;
      const actions = document.createElement("span");
      actions.className = "section-actions";
      const figure = section.matches(".encounter-section") && section.querySelector(":scope > .diagram-figure");
      if (window.D2Site) {
        const title = header.querySelector("h2")?.textContent || "";
        actions.innerHTML = D2Site.share("#" + section.id, title, "구간 링크 복사");
        const copy = actions.firstElementChild;
        copy.title = "구간 링크 복사";
        copy.replaceChildren();
      }
      if (figure && figure.querySelector(".zoom-trigger") && openPicture) {
        for (const [label, withNotes] of [["그림 보기", false], ["그림과 핵심", true]]) {
          const open = document.createElement("button");
          open.type = "button";
          open.textContent = label;
          open.setAttribute("aria-haspopup", "dialog");
          open.addEventListener("click", () => {
            const image = [...figure.querySelectorAll(".zoom-trigger")].find(el => !el.closest("[hidden]"));
            openPicture(image, withNotes);
          });
          actions.append(open);
        }
      }
      if (actions.childElementCount || section.matches(".encounter-section")) header.append(actions);
    }
  }

  /**
   * 4. 체크리스트가 유일한 진행 기준. 구간 단추는 기존 항목만 제어한다.
   */
  function initChecklist() {
    const checkboxes = Array.from(document.querySelectorAll("input[data-check-id]"));
    const resetBtn = document.getElementById("reset-checklist-btn");
    const mainText = document.getElementById("main-progress-text");
    const mainFill = document.getElementById("main-progress-fill");
    const mainWrap = document.getElementById("main-progress-bar-wrap");
    const sidebarText = document.getElementById("sidebar-progress-text");
    const sidebarFill = document.getElementById("sidebar-progress-fill");
    const sidebarWrap = document.getElementById("sidebar-progress-bar-wrap");
    const topbarText = document.getElementById("topbar-progress-text") || document.getElementById("mobile-progress-text");

    if (checkboxes.length === 0) return;

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_err) {
        return {};
      }
    }

    const controls = [];
    const notice = document.createElement("span");
    notice.className = "save-notice";
    notice.setAttribute("role", "status");
    mainText?.after(notice);
    let temporary = null;
    function saveState(state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        temporary = null;
        notice.textContent = "";
      } catch (_err) {
        notice.textContent = "이 창에서만 유지됩니다. 브라우저 저장 공간을 확인하세요.";
        // 이 안내는 맨 아래 체크리스트 옆이라 누른 자리에서 보이지 않는다. 처음 실패할 때 한 번 화면에도 띄운다.
        if (!temporary) window.D2Site?.announce(notice.textContent);
        temporary = state;
      }
    }

    function updateProgressUI() {
      const total = checkboxes.length;
      const done = checkboxes.filter((cb) => cb.checked).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;

      if (mainText) mainText.textContent = `${done} / ${total} (${pct}%)`;
      if (mainFill) mainFill.style.width = `${pct}%`;
      if (mainWrap) mainWrap.setAttribute("aria-valuenow", String(done));
      if (sidebarText) sidebarText.textContent = `${done} / ${total}`;
      if (sidebarFill) sidebarFill.style.width = `${pct}%`;
      if (sidebarWrap) sidebarWrap.setAttribute("aria-valuenow", String(done));
      if (topbarText) topbarText.textContent = `진행도 ${done}/${total}`;
      for (const { cb, button, indicators, label } of controls) {
        if (button.getAttribute("aria-pressed") === String(cb.checked)) continue;
        button.setAttribute("aria-pressed", String(cb.checked));
        button.textContent = cb.checked ? "✓ 완료" : label;
        for (const link of indicators) link.classList.toggle("is-done", cb.checked);
      }
    }

    const collectibles = new Map(Array.from(document.querySelectorAll("[data-complete]"),
      node => [node.dataset.complete, node]));
    checkboxes.forEach((cb) => {
      const id = cb.dataset.checkId;
      const sid = id.startsWith("enc-") && "sec-" + id.slice(4);
      let actions = sid ? document.getElementById(sid)?.querySelector(".section-actions") : collectibles.get(id);
      if (actions && /^H[1-6]$/.test(actions.tagName)) {
        // 단추를 제목 안에 넣으면 제목 이름에 단추 이름까지 붙는다. 한 줄로 감싸고 제목 옆에 둔다.
        const row = document.createElement("div");
        row.className = "complete-row";
        actions.replaceWith(row);
        row.append(actions);
        actions = row;
      }
      if (actions) {
        const button = document.createElement("button");
        button.type = "button";
        const label = sid ? "구간 완료" : "완료 표시";
        button.setAttribute("aria-label", cb.closest("label").textContent.trim() + " " + label);
        button.addEventListener("click", () => cb.click());
        actions.append(button);
        const indicators = sid ? document.querySelectorAll(`:is(.overview-list, .guide-menu) a[href="#${sid}"]`) : [];
        controls.push({ cb, button, indicators, label });
      }

      cb.addEventListener("change", () => {
        const current = temporary || loadState();
        if (id) {
          current[id] = cb.checked;
          saveState(current);
        }
        updateProgressUI();
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        const doneCount = checkboxes.filter((cb) => cb.checked).length;
        if (doneCount && !window.confirm(`체크한 ${doneCount}개 항목을 모두 지울까요? 되돌릴 수 없습니다.`)) return;
        checkboxes.forEach((cb) => {
          cb.checked = false;
        });
        saveState({});
        updateProgressUI();
      });
    }

    function syncChecklist() {
      const saved = temporary || loadState();
      for (const cb of checkboxes) cb.checked = saved[cb.dataset.checkId] === true;
      updateProgressUI();
    }
    // 스크립트가 도착하기 전에 직접 누른 항목만 한 번 병합한다. 나머지는 다른 탭의 최신 기록을 따른다.
    if (CSS.supports("selector(:user-valid)")) {
      const early = checkboxes.filter(cb => cb.matches(":user-valid"));
      if (early.length) {
        const saved = loadState();
        for (const cb of early) saved[cb.dataset.checkId] = cb.checked;
        saveState(saved);
      }
    }
    window.addEventListener("storage", event => {
      if (event.key === STORAGE_KEY || event.key === null) syncChecklist();
    });
    window.addEventListener("pageshow", syncChecklist);
    syncChecklist();
  }

  /**
   * 반쪽 창에서 구간으로 이동했을 때 핵심 카드와 첫 지도가 한 화면에 들어오게 지도 높이를 정한다.
   */
  function fitMaps(topbarNav) {
    const narrow = matchMedia("(max-width: 1152px)");
    const maps = Array.from(document.querySelectorAll(".encounter-section > .key-card + .diagram-figure"));
    if (!maps.length || !("ResizeObserver" in window)) return;
    const row = topbarNav?.querySelector(".topbar-inner");
    function fit() {
      if (!narrow.matches) return;
      const bar = row ? row.getBoundingClientRect().height : 0;
      const rooms = maps.map((map) => {
        if (map.parentElement.classList.contains("later-section")) return 0;
        const box = map.querySelector(":scope > .zoom-trigger, :scope > .img-switcher > .img-switcher-panel:not([hidden]) > .zoom-trigger");
        const rect = map.getBoundingClientRect();
        const above = rect.top - map.parentElement.getBoundingClientRect().top;
        const zoom = rect.width / map.offsetWidth || 1;
        const room = innerHeight - bar - above - 12;
        // 네 장을 두 줄로 놓을 때는 각 줄의 가장 긴 설명과 테두리만큼 자리를 남긴다.
        if (!box) {
          const grid = map.querySelector(":scope > .diagram-grid:only-child");
          if (grid?.children.length !== 4) return 0;
          const captions = Array.from(grid.children, cell => {
            const trigger = cell.querySelector(".zoom-trigger");
            return trigger ? cell.getBoundingClientRect().height - trigger.getBoundingClientRect().height : 0;
          });
          const gap = parseFloat(getComputedStyle(grid).rowGap) * zoom;
          return Math.max(140, (room - gap - Math.max(...captions.slice(0, 2)) - Math.max(...captions.slice(2))) / 2) / zoom;
        }
        const chrome = rect.height - box.getBoundingClientRect().height;
        return Math.max(300, room - chrome) / zoom;
      });
      maps.forEach((map, i) => {
        if (rooms[i]) map.parentElement.style.setProperty("--map-room", Math.floor(rooms[i]) + "px");
      });
    }
    // 카드의 줄바꿈이나 버전 단추 줄이 바뀌면 남는 높이도 달라진다.
    const watch = new ResizeObserver(fit);
    for (const map of maps) {
      watch.observe(map.previousElementSibling);
      for (const caption of map.querySelectorAll("figcaption")) watch.observe(caption);
      const label = map.querySelector(".img-switcher-bar");
      if (label) watch.observe(label);
    }
    addEventListener("resize", fit);
    fitDeferredMaps = fit;
    fit();
  }

  /**
   * 5. 상단 1줄 바 스크롤 스파이 · 가로 휠 스크롤 · 오버플로 페이드
   */
  function initNavigation() {
    const topbarNav = document.querySelector(".topbar-nav, .mobile-nav");
    const topbarTabs = document.querySelector(".topbar-tabs, .mobile-scroll-tabs");
    const navLinks = Array.from(document.querySelectorAll(".sidebar-nav a, .topbar-tabs a, .mobile-scroll-tabs a"));
    const sections = Array.from(document.querySelectorAll("main > section[id], footer[id]"));

    if (topbarNav && "ResizeObserver" in window) {
      // 맨 위 메뉴는 스크롤하면 밀려나므로 붙어 남는 구간 줄의 높이만큼만 비운다.
      const row = topbarNav.querySelector(".topbar-inner") || topbarNav;
      const syncScrollPadding = () => {
        const height = row.getBoundingClientRect().height;
        document.documentElement.style.scrollPaddingTop = height > 0 ? `${height + 6}px` : "";
      };
      new ResizeObserver(syncScrollPadding).observe(row);
      syncScrollPadding();
    }
    fitMaps(topbarNav);

    function centerTab(scroller, link) {
      const scrollerRect = scroller.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      if (linkRect.left >= scrollerRect.left + 24 && linkRect.right <= scrollerRect.right - 24) return;
      // 화면에서 잰 거리를 탭 목록의 스크롤 좌표로 환산한다.
      const delta = linkRect.left - scrollerRect.left - (scrollerRect.width - linkRect.width) / 2;
      const targetLeft = scroller.scrollLeft + delta * scroller.offsetWidth / scrollerRect.width;
      scroller.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: Math.abs(delta) > 220 || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }

    if (topbarTabs) {
      const syncOverflowMask = () => {
        const sl = topbarTabs.scrollLeft;
        const cw = topbarTabs.clientWidth;
        const sw = topbarTabs.scrollWidth;
        topbarTabs.classList.toggle("can-scroll-left", sl > 4);
        topbarTabs.classList.toggle("can-scroll-right", sl + cw < sw - 4);
      };
      if ("ResizeObserver" in window) {
        new ResizeObserver(syncOverflowMask).observe(topbarTabs);
      }
      window.addEventListener("resize", syncOverflowMask);
      topbarTabs.addEventListener("scroll", syncOverflowMask, { passive: true });
      syncOverflowMask();

      topbarTabs.addEventListener(
        "wheel",
        (event) => {
          if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
          if (topbarTabs.scrollWidth <= topbarTabs.clientWidth + 2) return;
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.preventDefault();
            topbarTabs.scrollLeft += event.deltaY;
          }
        },
        { passive: false }
      );
      // 브라우저는 일부만 보이는 링크를 끌어오지 않아 Tab으로 간 구간 이름이 잘린다. 키보드일 때만 맞춘다.
      // 마우스로 누르는 순간 줄이 움직이면 포인터가 링크를 벗어나 클릭이 사라진다.
      topbarTabs.addEventListener("focusin", (event) => {
        const link = event.target.closest("a");
        if (link?.matches(":focus-visible")) centerTab(topbarTabs, link);
      });
    }

    if (sections.length === 0) return;

    const home = document.querySelector(".hub-back-link[href]");
    const from = new URLSearchParams(location.search).get("from");
    const secrets = from === "secrets";
    const shared = /^(?:pantheon|pinnacle(?:\/(?:mission|crawl|onslaught|matchmade))?)$/.test(from);
    if (home && (secrets || shared)) home.hash = from;
    const slug = home && new URL(".", location.href).pathname.slice(new URL(home.href).pathname.length).replace(/\/$/, "");
    let pending;
    let recentTimer;
    function saveRecent() {
      if (!pending) return;
      try {
        const list = JSON.parse(localStorage.getItem("d2_recent") || "[]");
        const others = Array.isArray(list) ? list.filter(item => item?.slug !== slug) : [];
        localStorage.setItem("d2_recent", JSON.stringify([pending, ...others.slice(0, 2)]));
      } catch { /* 저장이 차단된 경우에도 목차는 동작한다. */ }
      pending = null;
    }
    function remember(sectionId) {
      if (slug && !document.hidden) {
        // 긴 자동 스크롤로 지나치는 구간은 저장하지 않는다.
        clearTimeout(recentTimer);
        // 신성·소원 종결자처럼 상자 섹션 안에 따로 있는 퀘스트도 원래 위치를 복원한다.
        const target = document.getElementById(location.hash.slice(1));
        const inside = target?.id.startsWith("sec-") && target.closest("section")?.id === sectionId &&
          target.getBoundingClientRect().top < window.innerHeight && target.getBoundingClientRect().bottom > 0;
        pending = { slug, section: inside ? target.id : sectionId, secrets, from: shared ? from : undefined };
        recentTimer = setTimeout(saveRecent, 900);
      }
    }
    window.addEventListener("pagehide", saveRecent);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) saveRecent();
      else remember(activeId);
    });
    // 같은 공략을 여러 탭에서 열었다면 실제로 목록으로 돌아온 탭의 구간을 남긴다.
    home?.addEventListener("click", () => {
      remember(activeId);
      saveRecent();
    });

    function setActiveLink(sectionId) {
      remember(sectionId);
      const href = sectionId ? `#${sectionId}` : null;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === href;
        link.classList.toggle("active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
          const scroller = link.closest(".topbar-tabs, .mobile-scroll-tabs, .sidebar");
          if (scroller && scroller.offsetParent !== null) {
            if (scroller.classList.contains("topbar-tabs") || scroller.classList.contains("mobile-scroll-tabs")) {
              centerTab(scroller, link);
            } else {
              const top = link.offsetTop;
              if (top < scroller.scrollTop + 60 || top > scroller.scrollTop + scroller.clientHeight - 120) {
                scroller.scrollTo({ top: top - scroller.clientHeight / 2, behavior: "smooth" });
              }
            }
          }
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    /*
     * 스크롤 스파이 — 위치로 계산 (IntersectionObserver는 섹션이 기준선을 "지나갈 때"만 알려 줘서,
     * 링크로 멀리 이동하면 중간에 지나친 섹션이 마지막으로 남아 강조가 한 칸 어긋나곤 했다)
     * - 상단 바 아래 기준선(바 높이 + 화면 20%)을 넘어선 마지막 섹션을 강조
     * - 페이지 맨 아래면 상단 바 마지막 항목
     * - 목차·본문 링크로 이동했으면, 사용자가 직접 스크롤하기 전까지 그 섹션을 유지
     *   (맨 아래 근처 섹션처럼 기준선까지 못 올라오는 경우에도 누른 항목이 강조됨)
     */
    const root = document.documentElement;
    const lastTabHref = topbarTabs
      ? Array.from(topbarTabs.querySelectorAll("a[href^='#']")).pop()?.getAttribute("href")
      : null;
    let activeId;
    const linkedTab = () => navLinks.find(link => link.hash === location.hash)?.hash.slice(1) || null;
    // 출처와 체크리스트가 동시에 보이는 창에서도 공유받은 탭을 유지한다.
    let clickedId = performance.getEntriesByType("navigation")[0]?.type === "navigate" ? linkedTab() : null;
    let clickY = null;
    const layout = () => [innerWidth, innerHeight, getComputedStyle(root).fontSize].join("/");
    let viewport = layout();
    let settleTimer = 0;
    let ticking = false;

    function computeActiveId() {
      if (clickedId) return clickedId;
      if (lastTabHref && window.innerHeight + window.scrollY >= root.scrollHeight - 24) {
        return lastTabHref.slice(1);
      }
      const line = (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0) + window.innerHeight * 0.2;
      let current = null;
      for (const sec of sections) {
        const rect = sec.getBoundingClientRect();
        if (rect.height === 0) continue;
        if (rect.top > line) break;
        current = sec.id;
      }
      return current;
    }

    // 메인의 분류처럼 Q와 E로 앞뒤 전투 구간을 오간다. 탭을 누른 것과 똑같이 옮겨 주소와 강조를 맞춘다.
    const stops = sections.filter(sec => sec.matches(".encounter-section"))
      .map(sec => ({ sec, link: topbarTabs?.querySelector(`a[href="#${sec.id}"]`) })).filter(stop => stop.link);
    function stepSection(step) {
      const at = sections.findIndex(sec => sec.id === computeActiveId());
      const next = step > 0 ? stops.find(({ sec }) => sections.indexOf(sec) > at) :
        stops.findLast(({ sec }) => sections.indexOf(sec) < at);
      if (next) next.link.click();
      else window.D2Site?.announce(step > 0 ? "마지막 전투 구간입니다." : "첫 전투 구간입니다.");
    }
    if (stops.length > 1) {
      for (const [key, name, step] of [["Q", "이전 구간", -1], ["E", "다음 구간", 1]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "hub-back-link section-step";
        button.textContent = key;
        button.title = `${name} (${key})`;
        button.setAttribute("aria-label", button.title);
        button.setAttribute("aria-keyshortcuts", key);
        button.addEventListener("click", () => stepSection(step));
        if (step < 0) topbarTabs.before(button);
        else topbarTabs.after(button);
      }
      onPageKey({ KeyQ: () => stepSection(-1), KeyE: () => stepSection(1) });
    }

    // 직접 스크롤해 읽던 자리. 상단 바 아래 기준선에 처음 걸린 블록과, 기준선이 그 블록을 지나던 비율을 기억한다.
    let reading = null;
    function markReading() {
      const line = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      // 출처는 본문(main) 밖에 있다.
      let box = [document.querySelector("main"), document.getElementById("sec-sources")]
        .find((el) => el && el.getBoundingClientRect().bottom > line + 1);
      let found = null;
      while (box) {
        const child = Array.from(box.children).find((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > line + 1;
        });
        if (!child) break;
        found = child;
        if (child.getBoundingClientRect().top >= line) break;
        box = child;
      }
      reading = null;
      if (!found) return;
      const r = found.getBoundingClientRect();
      const part = Math.min(1, Math.max(0, (line - r.top) / r.height));
      reading = { el: found, part, y: r.top + part * r.height };
    }

    function refresh() {
      ticking = false;
      if (viewport === layout() && !document.querySelector("dialog[open]")) markReading();
      const id = computeActiveId();
      if (id !== activeId) {
        activeId = id;
        setActiveLink(id);
      }
    }

    function requestRefresh() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(refresh);
    }

    // 모니터를 옮기거나 글자 크기를 조정하면 같은 스크롤 높이가 전혀 다른 구간이 된다.
    // 목차에서 연 구간은 제목에, 직접 스크롤해 읽던 자리는 읽던 블록에 다시 맞춘다.
    function layoutChanged() {
      const next = layout();
      if (viewport !== next) {
        viewport = next;
        if (clickedId) {
          document.getElementById(clickedId)?.scrollIntoView({ behavior: "instant" });
          clickY = window.scrollY;
        } else if (!clickedId && reading?.el.isConnected && window.scrollY > 0) {
          const r = reading.el.getBoundingClientRect();
          window.scrollBy({ top: r.top + reading.part * r.height - reading.y, behavior: "instant" });
        }
        // 창이 좁아지면 상단 바에서 지금 구간의 단추가 가려질 수 있다.
        if (activeId) setActiveLink(activeId);
      }
      requestRefresh();
    }

    // 링크 이동이 끝난 위치를 기록 — 그 뒤로 위치가 바뀌면(직접 스크롤·찾기 등) 위치 기준으로 돌아감.
    // scrollend를 지원하면 그걸로(부드러운 스크롤 도중 잠깐 멈칫해도 끝으로 오인하지 않음), 아니면 160ms 정지로 판단
    const hasScrollEnd = "onscrollend" in window;
    function markSettled() {
      if (clickedId) clickY = window.scrollY;
    }
    function armSettle() {
      if (hasScrollEnd) return;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(markSettled, 160);
    }
    if (hasScrollEnd) window.addEventListener("scrollend", markSettled);
    function atLinkedSection() {
      // 글꼴 전환과 고정 바 높이 보정도 scroll을 일으킨다. 구간 제목이 기준선에
      // 그대로 있거나 문서 끝이라 더 올리지 못한 경우는 직접 스크롤한 것이 아니다.
      const target = document.getElementById(clickedId);
      if (!target) return false;
      const top = target.getBoundingClientRect().top;
      const line = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      return Math.abs(top - line) <= 10 ||
        (top >= line && top < innerHeight && innerHeight + scrollY >= root.scrollHeight - 2);
    }
    window.addEventListener("hashchange", () => {
      clickedId = linkedTab();
      clickY = null;
      armSettle();
      requestRefresh();
    });

    function releaseClick(event) {
      if (event && event.target instanceof Element && event.target.closest(".topbar-nav, .mobile-nav, dialog")) return;
      if (event?.type === "keydown" && !["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", " "].includes(event.key)) return;
      if (!clickedId) return;
      clickedId = null;
      clickY = null;
      requestRefresh();
    }

    document.addEventListener("click", (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null;
      if (!link || event.defaultPrevented) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname ||
          link.search !== location.search || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      let id = link.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (_err) {
        // 잘못된 인코딩은 그대로 비교
      }
      clickedId = sections.some((sec) => sec.id === id) ? id : null;
      // 공유 주소를 처음 열 때는 도착 효과를 생략한다.
      if (clickedId) root.classList.add("in-guide");
      clickY = null;
      armSettle();
      requestRefresh();
    });

    window.addEventListener(
      "scroll",
      () => {
        if (clickedId && clickY !== null && Math.abs(window.scrollY - clickY) > 4 &&
            viewport === layout() && !atLinkedSection()) {
          clickedId = null;
          clickY = null;
        }
        armSettle();
        requestRefresh();
      },
      { passive: true }
    );
    window.addEventListener("wheel", releaseClick, { passive: true });
    window.addEventListener("touchstart", releaseClick, { passive: true });
    window.addEventListener("keydown", releaseClick);
    window.addEventListener("resize", layoutChanged);
    // 핵심만 보기·펼치기처럼 스크롤 없이 본문 높이만 바뀌어도 다시 계산
    if ("ResizeObserver" in window) {
      new ResizeObserver(layoutChanged).observe(document.querySelector("main") || document.body);
    }
    requestRefresh();
  }
})();
