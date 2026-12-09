/**
 * Destiny 2 레이드 공략 가이드 인터랙션 스크립트
 * - 상단 "한눈에 보는 전체 공략" (#sec-overview) 자동 생성
 * - 핵심만 보기 모드 (localStorage: d2_guide_focus_mode)
 * - YouTube 타임스탬프 영상 퍼사드 (.video-facade[data-yt-id])
 * - 공략 이미지 스위처 ([data-img-switcher]) 및 라이트박스 (<dialog closedby="any">)
 * - 역할별 탭 전환 (WAI-ARIA 키보드 내비게이션 + hidden="until-found" beforematch 동기화)
 * - 진행도 체크리스트 (body[data-storage-key] 기반 localStorage 연동)
 * - 상단 1줄 내비게이션 스크롤 스파이 · 가로 휠 스크롤 · 오버플로 페이드 감지
 */

(function () {
  "use strict";

  const STORAGE_KEY = document.body.dataset.storageKey || "d2_raid_checklist_v1";

  document.addEventListener("DOMContentLoaded", () => {
    initOverview();
    initFocusMode();
    initVideoFacades();
    initImageSwitchers();
    initLightbox();
    initTabs();
    initChecklist();
    initNavigation();
  });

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
      '<p class="section-lead">네임드별 핵심 한 줄과 전멸 조건만 모았습니다. 줄을 누르면 해당 공략으로 이동합니다.</p>' +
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
        wipeEl.textContent = wipe.textContent.trim();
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
        btn.textContent = expanded ? "상세 공략 접기" : "상세 공략 펼치기 (역할별 설명)";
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
      btn.title = "네임드별 핵심 카드·지도·전멸기만 남기고 상세 설명을 접습니다";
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
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "section-expand-btn";
      btn.addEventListener("click", () => {
        sec.classList.toggle("is-expanded");
        syncExpandButtons();
      });
      sec.append(btn);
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
    const closeBtn = document.getElementById("lightbox-close");

    if (!dialog || !stage || !captionEl) return;

    function clearLightboxSwitcher() {
      if (!header) return;
      const existing = header.querySelector(".lightbox-switcher");
      if (existing) existing.remove();
    }

    function renderTriggerToStage(trigger) {
      const zoomType = trigger.getAttribute("data-zoom-type");
      const caption = trigger.getAttribute("data-caption") || "확대 보기";
      captionEl.textContent = caption;
      stage.innerHTML = "";

      if (zoomType === "img") {
        const sourceImg = trigger.querySelector("img");
        if (!sourceImg) return;
        const fullImg = document.createElement("img");
        fullImg.src = sourceImg.src;
        fullImg.alt = sourceImg.alt || caption;
        fullImg.title = "클릭: 원본 크기로 확대 / 다시 클릭: 화면에 맞춤";
        fullImg.addEventListener("click", () => {
          const zoomed = stage.classList.toggle("is-zoomed");
          fullImg.classList.toggle("is-zoomed", zoomed);
        });
        stage.classList.remove("is-zoomed");
        stage.appendChild(fullImg);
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

      if (closeBtn && closeBtn.parentElement === header) {
        header.insertBefore(wrapper, closeBtn);
      } else {
        header.appendChild(wrapper);
      }
    }

    document.querySelectorAll(".zoom-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        renderTriggerToStage(trigger);
        mountLightboxSwitcher(trigger.closest("[data-img-switcher]"));
        dialog.showModal();
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        dialog.close();
      });
    }

    dialog.addEventListener("close", () => {
      stage.innerHTML = "";
      stage.classList.remove("is-zoomed");
      clearLightboxSwitcher();
    });

    // closedby="any" 미지원 브라우저(예: Safari)용 백드롭 클릭 폴백
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;

        if (isDialogContent) return;
        dialog.close();
      });
    }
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
    const sections = Array.from(document.querySelectorAll("main > section[id], main > footer[id]"));

    if (topbarNav && "ResizeObserver" in window) {
      const syncScrollPadding = () => {
        const height = topbarNav.offsetHeight;
        document.documentElement.style.scrollPaddingTop = height > 0 ? `${height + 14}px` : "";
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

    if (sections.length === 0 || !("IntersectionObserver" in window)) return;

    function setActiveLink(sectionId) {
      const href = `#${sectionId}`;
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === href;
        link.classList.toggle("active", isActive);
        if (isActive) {
          const scroller = link.closest(".topbar-tabs, .mobile-scroll-tabs, .sidebar");
          if (scroller && scroller.offsetParent !== null) {
            if (scroller.classList.contains("topbar-tabs") || scroller.classList.contains("mobile-scroll-tabs")) {
              scroller.scrollTo({
                left: link.offsetLeft - (scroller.clientWidth - link.offsetWidth) / 2,
                behavior: "smooth",
              });
            } else {
              const top = link.offsetTop;
              if (top < scroller.scrollTop + 60 || top > scroller.scrollTop + scroller.clientHeight - 120) {
                scroller.scrollTo({ top: top - scroller.clientHeight / 2, behavior: "smooth" });
              }
            }
          }
        }
      });
    }

    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        const href = link.getAttribute("href");
        if (href && href.startsWith("#")) {
          setActiveLink(href.slice(1));
        }
      });
    });

    const lastTabHref = topbarTabs
      ? Array.from(topbarTabs.querySelectorAll("a[href^='#']")).pop()?.getAttribute("href")
      : null;

    window.addEventListener(
      "scroll",
      () => {
        if (
          lastTabHref &&
          window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24
        ) {
          setActiveLink(lastTabHref.slice(1));
        }
      },
      { passive: true }
    );

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible.length > 0) {
          setActiveLink(visible[0].target.id);
        }
      },
      {
        rootMargin: "-14% 0px -68% 0px",
        threshold: [0.05, 0.25, 0.5],
      }
    );

    sections.forEach((sec) => observer.observe(sec));
  }
})();
