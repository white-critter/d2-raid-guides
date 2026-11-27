/**
 * Destiny 2 구원의 정원(Garden of Salvation) 공략 가이드 인터랙션 스크립트
 * - 이미지/SVG 라이트박스 (<dialog closedby="any"> + Safari 좌표 폴백)
 * - 역할별 탭 전환 (WAI-ARIA 키보드 내비게이션 + hidden="until-found" beforematch 동기화)
 * - 진행도 체크리스트 (localStorage 키: d2_garden_of_salvation_checklist_v1)
 * - 사이드바 및 모바일 상단 네비게이션 스크롤 스파이
 */

(function () {
  "use strict";

  const STORAGE_KEY = "d2_garden_of_salvation_checklist_v1";

  document.addEventListener("DOMContentLoaded", () => {
    initLightbox();
    initTabs();
    initChecklist();
    initNavigation();
  });

  /**
   * 1. 이미지 및 인라인 SVG 전술 도식 라이트박스
   * modern-web-guidance: light-dismiss-a-dialog 준수
   */
  function initLightbox() {
    const dialog = document.getElementById("lightbox");
    const stage = document.getElementById("lightbox-stage");
    const captionEl = document.getElementById("lightbox-caption");
    const closeBtn = document.getElementById("lightbox-close");

    if (!dialog || !stage || !captionEl) return;

    document.querySelectorAll(".zoom-trigger").forEach((trigger) => {
      trigger.addEventListener("click", () => {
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
          stage.appendChild(fullImg);
        } else if (zoomType === "svg") {
          const sourceSvg = trigger.querySelector("svg");
          if (!sourceSvg) return;
          const clonedSvg = sourceSvg.cloneNode(true);
          clonedSvg.removeAttribute("class");
          clonedSvg.setAttribute("aria-label", caption);
          stage.appendChild(clonedSvg);
        }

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
   * modern-web-guidance: tabs 준수 (hidden="until-found" + beforematch)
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
        }
        targetTab.scrollIntoView({ block: "nearest", inline: "nearest" });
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
   * 3. 레이드 진행도 체크리스트 (localStorage: d2_garden_of_salvation_checklist_v1)
   */
  function initChecklist() {
    const checkboxes = Array.from(document.querySelectorAll("input[data-check-id]"));
    const resetBtn = document.getElementById("reset-checklist-btn");
    const mainText = document.getElementById("main-progress-text");
    const mainFill = document.getElementById("main-progress-fill");
    const sidebarText = document.getElementById("sidebar-progress-text");
    const sidebarFill = document.getElementById("sidebar-progress-fill");
    const sidebarWrap = document.getElementById("sidebar-progress-bar-wrap");
    const mobileText = document.getElementById("mobile-progress-text");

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
      if (sidebarText) sidebarText.textContent = `${done} / ${total}`;
      if (sidebarFill) sidebarFill.style.width = `${pct}%`;
      if (sidebarWrap) sidebarWrap.setAttribute("aria-valuenow", String(done));
      if (mobileText) mobileText.textContent = `진행도 ${done}/${total}`;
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
   * 4. 좌측 사이드바 / 상단 바 스크롤 스파이 & 드롭다운 이동
   */
  function initNavigation() {
    const sectionSelect = document.getElementById("section-jump");
    const navLinks = Array.from(document.querySelectorAll(".sidebar-nav a, .mobile-scroll-tabs a"));
    const sections = Array.from(document.querySelectorAll("main > section[id], main > footer[id]"));

    if (sectionSelect) {
      sectionSelect.addEventListener("change", () => {
        const targetId = sectionSelect.value;
        const targetEl = document.querySelector(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    if (sections.length === 0 || !("IntersectionObserver" in window)) return;

    function setActiveLink(sectionId) {
      const href = `#${sectionId}`;
      navLinks.forEach((link) => {
        link.classList.toggle("active", link.getAttribute("href") === href);
      });
      if (sectionSelect) {
        const matchingOption = Array.from(sectionSelect.options).find((opt) => opt.value === href);
        if (matchingOption) {
          sectionSelect.value = href;
        }
      }
    }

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
        rootMargin: "-18% 0px -65% 0px",
        threshold: [0.05, 0.25, 0.5],
      }
    );

    sections.forEach((sec) => observer.observe(sec));
  }
})();
