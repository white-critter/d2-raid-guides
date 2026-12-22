/**
 * Destiny 2 레이드 공략 가이드 인터랙션 스크립트
 * - 상단 "한눈에 보는 전체 공략" (#sec-overview) 자동 생성
 * - 핵심만 보기 모드 (localStorage: d2_guide_focus_mode)
 * - 지연 로딩 이미지 자리 미리 잡기 (width·height 속성 → --w·--ar)
 * - YouTube 타임스탬프 영상 퍼사드 (.video-facade[data-yt-id])
 * - 공략 이미지 스위처 ([data-img-switcher]) 및 라이트박스 (<dialog closedby="any"> · F 전체 화면 · 누른 지점 확대 · 끌어서 이동)
 * - 역할별 탭 전환 (WAI-ARIA 키보드 내비게이션 + hidden="until-found" beforematch 동기화)
 * - 진행도 체크리스트 (body[data-storage-key] 기반 localStorage 연동)
 * - 상단 1줄 내비게이션 스크롤 스파이 · 가로 휠 스크롤 · 오버플로 페이드 감지
 */

(function () {
  "use strict";

  const STORAGE_KEY = document.body.dataset.storageKey || "d2_raid_checklist_v1";

  document.addEventListener("DOMContentLoaded", () => {
    initImageBoxes();
    initOverview();
    initKeyCardLabels();
    initFocusMode();
    initVideoFacades();
    initImageSwitchers();
    initLightbox();
    initTabs();
    initTableScrollHints();
    initChecklist();
    initNavigation();
  });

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
        wipeEl.className = "overview-wipe";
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

  /**
   * B. 핵심만 보기 모드
   * 네임드 섹션에서 핵심 카드·지도·영상·전멸기만 남기고 상세 설명을 접는다.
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
          if (hasTabs) parts.push("역할별 설명");
          if (hasEpic) parts.push("에픽 변경점");
          if (hasTable) parts.push("풀이 표");
          if (parts.length === 0) parts.push("상세 안내");
          btn.textContent = `상세 공략 펼치기 (${parts.join(" · ")})`;
        }
        btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      });
    }

    function apply(isOn) {
      // 켜고 끌 때 보고 있던 섹션이 화면 밖으로 밀려나지 않도록 기준 위치를 기억했다가 복원
      const anchor = encounters.find((sec) => sec.getBoundingClientRect().bottom > 120);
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
      btn.textContent = "핵심만 보기";
      btn.title = "구간별 핵심 카드·지도·영상·주의 사항을 남기고 상세 설명을 접습니다";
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

    encounters.forEach((sec) => {
      const firstDetail = Array.from(sec.children).find(
        (el) =>
          !el.matches(
            ".section-header, .key-card, .diagram-figure, .video-figure, .video-grid, .danger-box, .section-expand-btn"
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

    apply(readStored());
  }

  /**
   * C. YouTube 타임스탬프 영상 퍼사드 (.video-facade[data-yt-id])
   * 클릭 전에는 로컬 썸네일만 보여 주고, 클릭하면 해당 시점부터 재생되는 iframe으로 교체한다.
   */
  function initVideoFacades() {
    document.querySelectorAll(".video-facade[data-yt-id]").forEach((facade) => {
      facade.addEventListener("click", () => {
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
        facade.replaceWith(frame);
      });
    });
  }

  /**
   * 0. 공략 이미지 스위처 (탭 2~3개) ([data-img-switcher])
   */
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
            selectVersion(nextIndex, true);
          }
        });
      });
    });
  }

  /**
   * 1. 이미지 및 인라인 SVG 전술 도식 라이트박스
   */
  function initLightbox() {
    const dialog = document.getElementById("lightbox");
    const header = dialog ? dialog.querySelector(".lightbox-header") : null;
    const stage = document.getElementById("lightbox-stage");
    const captionEl = document.getElementById("lightbox-caption");
    const zoomHintEl = document.getElementById("lightbox-zoom-hint");
    const closeBtn = document.getElementById("lightbox-close");
    const viewer = dialog?.querySelector(".lightbox-viewer");
    const fullBtn = document.getElementById("lightbox-fullscreen");

    if (!dialog || !header || !stage || !captionEl || !viewer || !fullBtn || !closeBtn) return;

    // 모달 dialog 자체는 전체 화면으로 전환할 수 없어 안쪽의 그림과 도구 모음을 함께 올린다.
    // 전체 화면을 허용하지 않는 브라우저나 삽입 창에서도 현재 창은 끝까지 쓴다.
    let fullView = false;
    let requestingFullscreen = false;
    let hideTimer;
    function showControls() {
      if (!fullView) return;
      viewer.classList.remove("is-idle");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => viewer.classList.add("is-idle"), 2200);
    }

    function setFullView(active) {
      if (fullView === active) return;
      fullView = active;
      clearTimeout(hideTimer);
      viewer.classList.remove("is-idle");
      dialog.classList.toggle("is-fullscreen", active);
      fullBtn.textContent = active ? "전체 화면 종료" : "전체 화면";
      fullBtn.title = fullBtn.textContent + " (F)";
      closeBtn.textContent = active ? "닫기" : "닫기 (Esc)";
      if (!dialog.open) return;
      endPan();
      stage.classList.remove("is-zoomed");
      const img = stageImage();
      if (img) img.title = active ? "" : HINT_FIT;
      stage.scrollTo(0, 0);
      layoutLightbox();
      (active ? stage : fullBtn).focus({ preventScroll: true });
      showControls();
    }

    function exitFullView() {
      if (document.fullscreenElement === viewer) document.exitFullscreen().catch(() => {});
      setFullView(false);
    }

    function toggleFullView() {
      if (fullView) return exitFullView();
      setFullView(true);
      if (document.fullscreenEnabled && !document.fullscreenElement && !requestingFullscreen) {
        requestingFullscreen = true;
        viewer.requestFullscreen()
          .catch(() => { /* 창 크기 맞춤 유지 */ })
          .finally(() => { requestingFullscreen = false; });
      }
    }

    fullBtn.addEventListener("click", toggleFullView);
    viewer.addEventListener("fullscreenchange", () => {
      // Esc 직후 F를 누르면 이전 종료 이벤트가 다음 진입 요청보다 늦게 도착할 수 있다.
      if (document.fullscreenElement === viewer) {
        if (!fullView) exitFullView();
      } else if (!requestingFullscreen) setFullView(false);
    });
    dialog.addEventListener("cancel", (event) => {
      if (!fullView) return;
      event.preventDefault();
      exitFullView();
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (event.code === "KeyF" && !event.repeat) {
        event.preventDefault();
        toggleFullView();
      } else if (event.key === "Tab") showControls();
    });
    viewer.addEventListener("pointermove", showControls);
    viewer.addEventListener("pointerdown", showControls);

    function clearLightboxSwitcher() {
      if (!header) return;
      const existing = header.querySelector(".lightbox-switcher");
      if (existing) existing.remove();
    }

    /*
     * 확대 크기 규칙
     * - 맞춤: 무대(이미지 영역)에 꼭 맞게. 작은 이미지도 무대에 맞춰 키움(일반 창에서 최대 원본의 3배).
     * - 전체 화면에서는 작은 그림도 화면을 채울 수 있도록 맞춤·확대 배율 상한을 해제.
     * - 확대(이미지 클릭): 맞춤의 2배, 원본이 그보다 크면 원본 크기(최대 원본의 4배). 클릭한 지점을 기준으로 확대.
     * - 확대 중: 마우스로 끌어서 이동, 다시 클릭하면 맞춤으로.
     */
    const MAX_FIT_UPSCALE = 3;
    const MAX_ZOOM_UPSCALE = 4;
    const HINT_FIT = "클릭: 확대";
    const HINT_ZOOMED = "클릭: 화면에 맞춤 · 끌어서 이동";
    let pan = null;
    let dragMoved = false;

    // 키보드: Tab으로 이미지 영역에 들어와 Enter·Space로 확대/맞춤, 방향키로 이동
    stage.tabIndex = 0;
    stage.setAttribute("role", "region");
    stage.setAttribute("aria-label", "이미지 보기 (F 전체 화면 전환, Enter 확대·맞춤 전환, 방향키 이동)");

    function stageImage() {
      const img = stage.querySelector(":scope > img");
      return img && img.naturalWidth ? img : null;
    }

    function stageInnerSize() {
      const rect = stage.getBoundingClientRect();
      const cs = getComputedStyle(stage);
      return {
        w:
          rect.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) -
          parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth),
        h:
          rect.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) -
          parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth),
      };
    }

    function fitScale(img) {
      const { w, h } = stageInnerSize();
      if (w <= 0 || h <= 0) return 0;
      return Math.min(w / img.naturalWidth, h / img.naturalHeight, fullView ? Infinity : MAX_FIT_UPSCALE);
    }

    function zoomScale(img) {
      const fit = fitScale(img);
      return Math.min(Math.max(1, fit * 2), fullView ? Infinity : MAX_ZOOM_UPSCALE);
    }

    function applyScale(img, scale) {
      img.style.inlineSize = `${Math.max(1, Math.floor(img.naturalWidth * scale))}px`;
      img.style.blockSize = `${Math.max(1, Math.floor(img.naturalHeight * scale))}px`;
      img.classList.add("is-sized");
    }

    function fitStageImage() {
      const img = stageImage();
      if (!img || stage.classList.contains("is-zoomed")) return;
      const scale = fitScale(img);
      if (scale > 0) applyScale(img, scale);
    }

    function setZoom(zoomed, clientX, clientY) {
      const img = stageImage();
      if (!img) return;
      const before = img.getBoundingClientRect();
      const clamp01 = (v) => Math.min(1, Math.max(0, v));
      const fx = clientX == null ? 0.5 : clamp01((clientX - before.left) / before.width);
      const fy = clientY == null ? 0.5 : clamp01((clientY - before.top) / before.height);
      stage.classList.toggle("is-zoomed", zoomed);
      img.title = fullView ? "" : zoomed ? HINT_ZOOMED : HINT_FIT;
      if (!zoomed) {
        fitStageImage();
        return;
      }
      applyScale(img, zoomScale(img));
      // 클릭한 지점이 확대 뒤에도 마우스 아래에 오도록 스크롤
      const box = stage.getBoundingClientRect();
      const after = img.getBoundingClientRect();
      const anchorX = clientX == null ? box.left + box.width / 2 : clientX;
      const anchorY = clientY == null ? box.top + box.height / 2 : clientY;
      stage.scrollLeft += after.left + fx * after.width - anchorX;
      stage.scrollTop += after.top + fy * after.height - anchorY;
    }

    function onStageScrollbar(event) {
      return event.target === stage && (event.offsetX >= stage.clientWidth || event.offsetY >= stage.clientHeight);
    }

    stage.addEventListener("click", (event) => {
      if (dragMoved) {
        dragMoved = false;
        return;
      }
      if (onStageScrollbar(event)) return;
      const img = stageImage();
      if (!img) return;
      const zoomed = stage.classList.contains("is-zoomed");
      if (!zoomed && event.target !== img) return;
      setZoom(!zoomed, event.clientX, event.clientY);
    });

    stage.addEventListener("keydown", (event) => {
      if (event.target !== stage || (event.key !== "Enter" && event.key !== " ")) return;
      if (!stageImage()) return;
      event.preventDefault();
      setZoom(!stage.classList.contains("is-zoomed"));
    });

    // 확대 중 마우스로 끌어서 이동 (터치는 브라우저 기본 스크롤 사용)
    stage.addEventListener("pointerdown", (event) => {
      dragMoved = false;
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (!stage.classList.contains("is-zoomed") || onStageScrollbar(event)) return;
      pan = { id: event.pointerId, x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    });

    stage.addEventListener("pointermove", (event) => {
      if (!pan || event.pointerId !== pan.id) return;
      const dx = event.clientX - pan.x;
      const dy = event.clientY - pan.y;
      if (!dragMoved) {
        if (Math.abs(dx) + Math.abs(dy) < 5) return;
        dragMoved = true;
        stage.classList.add("is-panning");
        stage.setPointerCapture(pan.id);
      }
      stage.scrollLeft = pan.left - dx;
      stage.scrollTop = pan.top - dy;
    });

    function endPan() {
      pan = null;
      stage.classList.remove("is-panning");
    }

    stage.addEventListener("pointerup", endPan);
    stage.addEventListener("pointercancel", endPan);
    stage.addEventListener("lostpointercapture", endPan);

    // 이미지 영역 크기가 바뀌면 다시 맞춤
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => fitStageImage()).observe(stage);
    }

    /*
     * 창 구성 — 머리말 카드(버전 탭·캡션·닫기) 위, 그림 카드 아래. 둘 다 그림 크기에 맞춰 줄여 빈 여백이 생기지 않게 함.
     * - 최대 크기는 예전과 같음: 폭 min(94vw, 1380px), 높이 90dvb (guide.css dialog#lightbox의 max-*와 같은 값)
     * - 머리말 카드: 열 때 모든 버전을 담는 폭·위치로 한 번 정하고, 캡션 줄도 가장 긴 캡션만큼 잡아 둔다.
     *   그래서 창 안에서 버전을 바꿔도 탭·닫기 버튼이 1px도 움직이지 않는다 (AGENT_NOTES 10절 피드백).
     * - 그림 카드: 언제나 지금 보이는 버전에 꼭 맞게(최소 폭 없음). 모양이 다른 버전(세로로 긴 한국어 지도 ↔ 가로로 긴
     *   영문 지도)으로 바꿔도, 세로로 아주 긴 그림이어도 빈 틀이 남지 않는다. 머리말보다 좁으면 가운데에 놓인다.
     *   그림 카드 옆·아래 빈 곳은 투명해서 배경이 보이고, 누르면 닫힌다.
     * - 머리말 카드는 캡션이 너무 잘게 줄바꿈되지 않게 기본 최소 폭(560px)을 두되, 그림이 그보다 좁으면
     *   캡션 줄 수가 늘지 않는 한 그림 폭까지 좁혀 두 카드의 가장자리를 맞춘다.
     * - 크기를 모르는 그림이면 예전처럼 최대 크기로 연다.
     */
    const LB_MAX_W = 1380;
    const LB_MAX_W_RATIO = 0.94;
    const LB_MAX_H_RATIO = 0.9;
    const LB_HEAD_MIN_W = 560;
    const LB_SIDE_W = 380; // 설명 카드를 그림 옆에 둘 때의 폭 (guide.css dialog#lightbox.is-side와 같은 값)
    let versions = [];
    let shownTrigger = null;
    let lbLayout = null;

    function versionOf(trigger) {
      const img = trigger.querySelector("img");
      const w = img ? img.naturalWidth || parseInt(img.getAttribute("width"), 10) : 0;
      const h = img ? img.naturalHeight || parseInt(img.getAttribute("height"), 10) : 0;
      return {
        trigger,
        w: w > 0 ? w : 0,
        h: h > 0 ? h : 0,
        fitW: 0,
        fitH: 0,
        caption: trigger.getAttribute("data-caption") || "확대 보기",
      };
    }

    function collectVersions(trigger, switcher) {
      const list = [];
      if (switcher && header && header.querySelector(".lightbox-switcher")) {
        switcher.querySelectorAll(':scope > [role="tabpanel"]').forEach((panel) => {
          const panelTrigger = panel.querySelector(".zoom-trigger");
          if (panelTrigger) list.push(panelTrigger);
        });
      }
      if (!list.includes(trigger)) list.push(trigger);
      return list.map(versionOf);
    }

    // 캡션 줄 높이를 버전들 중 가장 긴 캡션에 맞춰 잡아 두고, 그때의 머리말 높이를 돌려줌
    // (버전을 바꿔도 그림 카드의 위쪽 끝이 그대로라 두 지도를 번갈아 비교하기 쉬움)
    function reserveCaption() {
      captionEl.style.minBlockSize = "";
      if (versions.length > 1) {
        const shown = captionEl.textContent;
        let tallest = 0;
        new Set(versions.map((v) => v.caption)).forEach((text) => {
          captionEl.textContent = text;
          tallest = Math.max(tallest, captionEl.getBoundingClientRect().height);
        });
        captionEl.textContent = shown;
        captionEl.style.minBlockSize = `${Math.ceil(tallest)}px`;
      }
      return header.getBoundingClientRect().height;
    }

    // 머리말 1행(버전 탭 + 닫기 버튼)이 한 줄에 들어가는 최소 폭
    function headerMinWidth() {
      const cs = getComputedStyle(header);
      const tabs = header.querySelector(".lightbox-switcher");
      const actions = header.querySelector(".lightbox-actions");
      // 쌓기 배치(is-stacked)에서는 actions가 머리말 전체 폭으로 늘어나므로, 상자 폭이 아니라 내용 폭을 잼
      let closeW = closeBtn ? closeBtn.getBoundingClientRect().width : 0;
      if (actions) {
        const items = Array.from(actions.children).filter((el) => !el.hidden);
        const itemGap = parseFloat(getComputedStyle(actions).columnGap) || 0;
        closeW = items.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0) + itemGap * Math.max(0, items.length - 1);
      }
      const tabsW = tabs ? tabs.scrollWidth + (parseFloat(cs.columnGap) || 0) : 0;
      return (
        parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) +
        parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + tabsW + closeW
      );
    }

    // 버전 탭이 없는 머리말은 캡션과 닫기 버튼이 한 줄에 나란히 놓임. 좁은 머리말에서 캡션이 3줄 이상으로
    // 잘게 꺾이면(세로로 긴 그림 + 긴 캡션) 버튼 줄을 위로 올리고 캡션이 아래에서 전체 폭을 쓰게 함
    function stackHeadIfCramped() {
      header.classList.remove("is-stacked");
      if (header.querySelector(".lightbox-switcher")) return;
      const lineH = parseFloat(getComputedStyle(captionEl).lineHeight) || 24;
      if (captionEl.getBoundingClientRect().height > lineH * 2 + 1) header.classList.add("is-stacked");
    }

    function layoutLightbox() {
      if (!dialog.open || !header || versions.length === 0) return;
      dialog.classList.remove("is-side");
      if (fullView) {
        header.classList.remove("is-stacked");
        captionEl.style.minBlockSize = "";
        fitStageImage();
        return;
      }
      const scs = getComputedStyle(stage);
      const chromeX = Math.ceil(
        parseFloat(scs.borderLeftWidth) + parseFloat(scs.borderRightWidth) +
          parseFloat(scs.paddingLeft) + parseFloat(scs.paddingRight)
      );
      const chromeY = Math.ceil(
        parseFloat(scs.borderTopWidth) + parseFloat(scs.borderBottomWidth) +
          parseFloat(scs.paddingTop) + parseFloat(scs.paddingBottom)
      );
      const gap = parseFloat(scs.marginTop) || 0;
      const maxW = Math.floor(Math.min(window.innerWidth * LB_MAX_W_RATIO, LB_MAX_W));
      const maxH = Math.floor(window.innerHeight * LB_MAX_H_RATIO);
      const known = versions.every((v) => v.w > 0 && v.h > 0);

      // 머리말 높이가 headH일 때 버전마다 맞춤 크기를 구하고, 모든 버전을 담는 그림 카드 폭을 돌려줌
      // (올림으로 잡아야 맞춤 계산(fitStageImage)이 같은 배율을 다시 얻음 — 내림이면 아주 넓은 그림 좌우에 3~4px 틈이 생김)
      const fitAll = (headH) => {
        const availW = maxW - chromeX;
        const availH = Math.floor(maxH - headH - gap - chromeY);
        let unionW = 0;
        versions.forEach((v) => {
          const s = Math.max(0, Math.min(availW / v.w, availH / v.h, MAX_FIT_UPSCALE));
          v.fitW = Math.ceil(v.w * s - 1e-6);
          v.fitH = Math.ceil(v.h * s - 1e-6);
          unionW = Math.max(unionW, v.fitW);
        });
        return unionW + chromeX;
      };
      // 머리말 카드를 폭 w로 놓고 그때의 높이를 잼
      const measureHead = (w) => {
        dialog.style.setProperty("--lb-w", `${w}px`);
        stackHeadIfCramped();
        return reserveCaption();
      };

      let width = maxW;
      let headH = measureHead(width);
      if (known) {
        const headMinW = Math.min(maxW, Math.max(LB_HEAD_MIN_W, Math.ceil(headerMinWidth())));
        let cardW = fitAll(headH);
        // 폭이 줄면 캡션이 더 줄바꿈될 수 있어, 폭이 더 줄지 않을 때까지 몇 번 다시 잼
        // (매번 잰 폭의 머리말 높이로 맞춤 크기를 다시 구하므로, 중간에 멈춰도 그림은 머리말 폭 안에 들어감)
        for (let pass = 0; pass < 4; pass += 1) {
          const nextW = Math.min(maxW, Math.max(headMinW, cardW));
          if (nextW === width) break;
          width = nextW;
          headH = measureHead(width);
          cardW = fitAll(headH);
        }
        // 기본 최소 폭 때문에 머리말이 그림 카드보다 넓으면 그림 폭까지 좁혀 본다 — 두 카드의 가장자리가 맞음.
        // 캡션 줄 수가 늘면(머리말이 높아지면 그림이 작아지므로) 넓은 머리말을 그대로 두고 그림 카드만 가운데에 놓음
        if (cardW < width && cardW >= Math.ceil(headerMinWidth())) {
          if (measureHead(cardW) <= headH + 0.5) width = cardW;
          else measureHead(width);
        }
      }

      // 세로로 긴 단독 그림(가로 화면): 위에 머리말을 두면 머리말 높이만큼 그림이 작아짐(긴 캡션이면 더)
      // → 그림이 10% 이상 커질 때 설명 카드를 그림 오른쪽에 두고 그림은 화면 높이를 다 씀. 버전 묶음은 탭 위치를 지켜야 해서 제외.
      if (known && versions.length === 1 && !header.querySelector(".lightbox-switcher")) {
        const v = versions[0];
        const sideS = Math.max(0, Math.min((maxW - LB_SIDE_W - gap - chromeX) / v.w, (maxH - chromeY) / v.h, MAX_FIT_UPSCALE));
        const sideW = Math.ceil(v.w * sideS - 1e-6);
        const sideH = Math.ceil(v.h * sideS - 1e-6);
        if (v.h > v.w * 1.2 && sideH >= v.fitH * 1.1 && sideH >= LB_SIDE_W) {
          v.fitW = sideW;
          v.fitH = sideH;
          dialog.classList.add("is-side");
          header.classList.add("is-stacked");
          const total = sideW + chromeX + gap + LB_SIDE_W;
          const sideTop = Math.max(0, Math.floor((window.innerHeight - (sideH + chromeY)) / 2));
          dialog.style.setProperty("--lb-w", `${total}px`);
          dialog.style.setProperty("--lb-top", `${sideTop}px`);
          lbLayout = { width: total, chromeX, chromeY, known, fallbackH: 0 };
          sizeStage();
          return;
        }
      }

      // 단독 그림인데 아직 머리말이 그림 카드보다 넓으면(좁은 창 + 세로로 긴 그림 + 긴 캡션), 캡션 줄이 늘더라도
      // 그림이 8% 넘게 작아지지 않는 한 머리말을 그림 폭에 맞춤 — 두 카드 가장자리가 어긋나 보이지 않게
      if (known && versions.length === 1 && versions[0].fitW + chromeX < width) {
        const before = { width, fitH: versions[0].fitH };
        const minW = Math.ceil(headerMinWidth());
        for (let pass = 0; pass < 6; pass += 1) {
          const nextW = Math.max(minW, versions[0].fitW + chromeX);
          if (nextW === width) break;
          width = nextW;
          headH = measureHead(width);
          fitAll(headH);
        }
        if (versions[0].fitW + chromeX !== width || versions[0].fitH < before.fitH * 0.92) {
          width = before.width;
          headH = measureHead(width);
          fitAll(headH);
        }
      }

      // 가장 큰 버전 기준으로 가운데에 놓고 위쪽 끝을 고정 → 버전을 바꾸면 그림 카드 아래쪽만 늘거나 줄어듦
      const fallbackH = Math.max(0, Math.floor(maxH - headH - gap));
      const tallest = known ? Math.max(...versions.map((v) => v.fitH + chromeY)) : fallbackH;
      const top = Math.max(0, Math.floor((window.innerHeight - (headH + gap + tallest)) / 2));
      dialog.style.setProperty("--lb-w", `${width}px`);
      dialog.style.setProperty("--lb-top", `${top}px`);
      lbLayout = { width, chromeX, chromeY, known, fallbackH };
      sizeStage();
    }

    // 그림 카드를 지금 보이는 버전 크기로 (언제나 그림에 꼭 맞음, 머리말보다 좁으면 가운데)
    function sizeStage() {
      if (fullView || !lbLayout) return;
      const { width, chromeX, chromeY, known, fallbackH } = lbLayout;
      const version = versions.find((v) => v.trigger === shownTrigger);
      if (known && version) {
        stage.style.setProperty("--lb-stage-w", `${Math.min(width, version.fitW + chromeX)}px`);
        stage.style.setProperty("--lb-stage-h", `${version.fitH + chromeY}px`);
      } else {
        stage.style.setProperty("--lb-stage-w", `${width}px`);
        stage.style.setProperty("--lb-stage-h", `${fallbackH}px`);
      }
      fitStageImage();
    }

    window.addEventListener("resize", () => {
      if (dialog.open) layoutLightbox();
    });

    // 웹 글꼴이 늦게 뜨면 캡션 줄바꿈이 달라져 머리말 높이가 바뀜 → 열려 있으면 다시 맞춤
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (dialog.open) layoutLightbox();
      });
      if (document.fonts.addEventListener) {
        document.fonts.addEventListener("loadingdone", () => {
          if (dialog.open) layoutLightbox();
        });
      }
    }

    function renderTriggerToStage(trigger) {
      const zoomType = trigger.getAttribute("data-zoom-type");
      const caption = trigger.getAttribute("data-caption") || "확대 보기";
      captionEl.textContent = caption;
      if (zoomHintEl) zoomHintEl.hidden = zoomType !== "img";
      shownTrigger = trigger;
      stage.innerHTML = "";
      stage.classList.remove("is-zoomed", "is-panning");
      stage.scrollTo(0, 0);
      pan = null;
      sizeStage();

      if (zoomType === "img") {
        const sourceImg = trigger.querySelector("img");
        if (!sourceImg) return;
        const fullImg = document.createElement("img");
        fullImg.alt = sourceImg.alt || caption;
        fullImg.title = fullView ? "" : HINT_FIT;
        fullImg.draggable = false;
        fullImg.addEventListener("load", () => {
          // width·height 속성이 실제 크기와 다르면(check_pages.py가 잡지만 혹시 몰라) 실제 크기로 창을 다시 맞춤
          const version = versions.find((v) => v.trigger === trigger);
          if (version && (version.w !== fullImg.naturalWidth || version.h !== fullImg.naturalHeight)) {
            version.w = fullImg.naturalWidth;
            version.h = fullImg.naturalHeight;
            layoutLightbox();
          } else {
            fitStageImage();
          }
        });
        fullImg.src = sourceImg.currentSrc || sourceImg.src;
        stage.appendChild(fullImg);
        if (fullImg.complete) fitStageImage();
      } else if (zoomType === "svg") {
        const sourceSvg = trigger.querySelector("svg");
        if (!sourceSvg) return;
        const clonedSvg = sourceSvg.cloneNode(true);
        clonedSvg.removeAttribute("class");
        clonedSvg.setAttribute("aria-label", caption);
        stage.appendChild(clonedSvg);
      }
    }

    function mountLightboxSwitcher(switcher) {
      clearLightboxSwitcher();
      if (!header || !switcher) return;

      const sourceTabs = Array.from(switcher.querySelectorAll('.img-switcher-tabs > [role="tab"]'));
      const sourcePanels = Array.from(switcher.querySelectorAll(':scope > [role="tabpanel"]'));
      if (sourceTabs.length < 2 || sourcePanels.length < 2) return;

      const wrapper = document.createElement("div");
      wrapper.className = "img-switcher-tabs lightbox-switcher";
      wrapper.setAttribute("role", "tablist");
      wrapper.setAttribute("aria-label", "확대 이미지 버전 전환");

      let activeIdx = Number(switcher.dataset.activeIndex || "0");
      if (Number.isNaN(activeIdx) || activeIdx < 0 || activeIdx >= sourceTabs.length) {
        activeIdx = 0;
      }

      const lbButtons = sourceTabs.map((srcTab, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "img-switcher-tab";
        btn.setAttribute("role", "tab");
        btn.textContent = srcTab.textContent.trim();
        btn.setAttribute("aria-selected", index === activeIdx ? "true" : "false");
        btn.setAttribute("tabindex", index === activeIdx ? "0" : "-1");

        function activate(moveFocus) {
          lbButtons.forEach((b, i) => {
            const sel = i === index;
            b.setAttribute("aria-selected", sel ? "true" : "false");
            b.setAttribute("tabindex", sel ? "0" : "-1");
          });
          if (typeof switcher._selectVersion === "function") {
            switcher._selectVersion(index, false);
          }
          const panel = sourcePanels[index];
          const panelTrigger = panel ? panel.querySelector(".zoom-trigger") : null;
          if (panelTrigger) {
            renderTriggerToStage(panelTrigger);
          }
          if (moveFocus) {
            btn.focus();
          }
        }

        btn.addEventListener("click", () => activate(false));
        btn.addEventListener("keydown", (event) => {
          let nextIndex = null;
          if (event.key === "ArrowRight") nextIndex = (index + 1) % lbButtons.length;
          else if (event.key === "ArrowLeft") nextIndex = (index - 1 + lbButtons.length) % lbButtons.length;
          else if (event.key === "Home") nextIndex = 0;
          else if (event.key === "End") nextIndex = lbButtons.length - 1;
          if (nextIndex !== null) {
            event.preventDefault();
            lbButtons[nextIndex].click();
            lbButtons[nextIndex].focus();
          }
        });

        wrapper.appendChild(btn);
        return btn;
      });

      const actions = header.querySelector(".lightbox-actions");
      if (actions && actions.parentElement === header) {
        header.insertBefore(wrapper, actions);
      } else if (closeBtn && closeBtn.parentElement === header) {
        header.insertBefore(wrapper, closeBtn);
      } else {
        header.appendChild(wrapper);
      }
    }

    document.querySelectorAll(".zoom-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const switcher = trigger.closest("[data-img-switcher]");
        renderTriggerToStage(trigger);
        mountLightboxSwitcher(switcher);
        versions = collectVersions(trigger, switcher);
        dialog.showModal();
        // 화면에 그리기 전에 같은 작업 안에서 크기를 정하므로 큰 창이 잠깐 보였다 줄어드는 일은 없음
        layoutLightbox();
      });
    });

    closeBtn.addEventListener("click", () => dialog.close());

    dialog.addEventListener("close", () => {
      // close 이벤트는 다음 작업에서 오므로, 그 사이 다시 열렸으면 새 그림을 지우지 않음
      if (dialog.open) return;
      exitFullView();
      // 버전 전환으로 처음 누른 단추가 숨겨졌다면 지금 보이는 그림으로 키보드 초점을 돌린다.
      if (document.activeElement === document.body) shownTrigger?.focus({ preventScroll: true });
      stage.innerHTML = "";
      stage.classList.remove("is-zoomed", "is-panning");
      pan = null;
      dragMoved = false;
      versions = [];
      shownTrigger = null;
      lbLayout = null;
      dialog.style.removeProperty("--lb-w");
      dialog.style.removeProperty("--lb-top");
      stage.style.removeProperty("--lb-stage-w");
      stage.style.removeProperty("--lb-stage-h");
      captionEl.style.minBlockSize = "";
      if (header) header.classList.remove("is-stacked");
      dialog.classList.remove("is-side");
      clearLightboxSwitcher();
    });

    // 머리말·그림 카드 바깥(투명한 빈 곳·배경)을 누르면 닫음.
    // closedby="any" 미지원 브라우저(예: Safari)의 배경 클릭 폴백도 겸함. 두 카드 사이 좁은 틈은 잘못 누르기 쉬워 제외.
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog || !header) return;
      const h = header.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const inGap =
        event.clientY >= h.bottom && event.clientY <= s.top &&
        event.clientX >= Math.min(h.left, s.left) && event.clientX <= Math.max(h.right, s.right);
      if (inGap) return;
      dialog.close();
    });
  }

  /**
   * 2. 네임드별 역할 탭 전환 ([전체 흐름 / 기믹조 / 잡몹조])
   */
  function initTabs() {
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
      };
      if ("ResizeObserver" in window) {
        new ResizeObserver(sync).observe(wrapper);
      }
      window.addEventListener("resize", sync);
      wrapper.addEventListener("scroll", sync, { passive: true });
      sync();
    });
  }

  /**
   * 3. 레이드 진행도 체크리스트 (body[data-storage-key])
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
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch (_err) {
        return {};
      }
    }

    function saveState(state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_err) {
        // 프라이빗 모드 등 저장 불가 환경 무시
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
    }

    const saved = loadState();
    checkboxes.forEach((cb) => {
      const id = cb.getAttribute("data-check-id");
      if (id && saved[id] === true) {
        cb.checked = true;
      }

      cb.addEventListener("change", () => {
        const current = loadState();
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

    updateProgressUI();
  }

  /**
   * 4. 상단 1줄 바 스크롤 스파이 · 가로 휠 스크롤 · 오버플로 페이드
   */
  function initNavigation() {
    const topbarNav = document.querySelector(".topbar-nav, .mobile-nav");
    const topbarTabs = document.querySelector(".topbar-tabs, .mobile-scroll-tabs");
    const navLinks = Array.from(document.querySelectorAll(".sidebar-nav a, .topbar-tabs a, .mobile-scroll-tabs a"));
    const sections = Array.from(document.querySelectorAll("main > section[id], footer[id]"));

    if (topbarNav && "ResizeObserver" in window) {
      const syncScrollPadding = () => {
        const height = topbarNav.getBoundingClientRect().height;
        document.documentElement.style.scrollPaddingTop = height > 0 ? `${height + 6}px` : "";
      };
      new ResizeObserver(syncScrollPadding).observe(topbarNav);
      syncScrollPadding();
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
          if (topbarTabs.scrollWidth <= topbarTabs.clientWidth + 2) return;
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.preventDefault();
            topbarTabs.scrollLeft += event.deltaY;
          }
        },
        { passive: false }
      );
    }

    if (sections.length === 0) return;

    function setActiveLink(sectionId) {
      const href = sectionId ? `#${sectionId}` : null;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === href;
        link.classList.toggle("active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
          const scroller = link.closest(".topbar-tabs, .mobile-scroll-tabs, .sidebar");
          if (scroller && scroller.offsetParent !== null) {
            if (scroller.classList.contains("topbar-tabs") || scroller.classList.contains("mobile-scroll-tabs")) {
              const scrollerRect = scroller.getBoundingClientRect();
              const linkRect = link.getBoundingClientRect();
              // 화면에서 잰 거리를 탭 목록의 스크롤 좌표로 환산한다.
              const delta = linkRect.left - scrollerRect.left - (scrollerRect.width - linkRect.width) / 2;
              const targetLeft = scroller.scrollLeft + delta * scroller.offsetWidth / scrollerRect.width;
              scroller.scrollTo({
                left: Math.max(0, targetLeft),
                behavior: "smooth",
              });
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
    let clickedId = null;
    let clickY = null;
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

    function refresh() {
      ticking = false;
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

    function releaseClick(event) {
      if (event && event.target instanceof Element && event.target.closest(".topbar-nav, .mobile-nav")) return;
      if (!clickedId) return;
      clickedId = null;
      clickY = null;
      requestRefresh();
    }

    document.addEventListener("click", (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (!link || event.defaultPrevented) return;
      let id = link.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (_err) {
        // 잘못된 인코딩은 그대로 비교
      }
      clickedId = sections.some((sec) => sec.id === id) ? id : null;
      clickY = null;
      armSettle();
      requestRefresh();
    });

    window.addEventListener(
      "scroll",
      () => {
        if (clickedId && clickY !== null && Math.abs(window.scrollY - clickY) > 4) {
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
    window.addEventListener("resize", requestRefresh);
    // 핵심만 보기·펼치기처럼 스크롤 없이 본문 높이만 바뀌어도 다시 계산
    if ("ResizeObserver" in window) {
      new ResizeObserver(requestRefresh).observe(document.querySelector("main") || document.body);
    }
    requestRefresh();
  }
})();
