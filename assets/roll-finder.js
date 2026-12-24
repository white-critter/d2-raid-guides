"use strict";

// 이름이 같은 구판·복각판의 퍽을 섞지 않는다. 남은 후보 수만 무기 이름으로 합산한다.
window.D2RollFinder = ({ all, filtered, initial, apply }) => {
  const { esc, norm, matchesText } = D2Site;
  const perks = D2_WEAPONS.perks;
  const columns = ["a", "b"];
  const title = p => p.n + (perks.some(other => other !== p && other.n === p.n) ? " · " + p.t.join("·") : "");
  const names = perks.map(title);
  const order = new Intl.Collator("ko");
  const picked = [...initial];
  const dialog = document.createElement("dialog");
  dialog.className = "site-popup roll-finder";
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-labelledby", "roll-title");
  dialog.innerHTML =
    '<form method="dialog" class="site-heading"><h2 id="roll-title">3·4번 퍽 조합 찾기</h2><button>닫기 <kbd>Esc</kbd></button></form>' +
    '<p>어느 쪽부터 골라도 됩니다. 같은 버전의 3·4번 칸을 대조하며 과거 버전도 포함합니다.</p>' +
    '<div class="roll-cols">' + columns.map((_, i) =>
      '<section><h3>' + (i + 3) + '번 퍽</h3>' +
      '<button type="button" class="roll-picked"></button>' +
      '<input type="search" aria-label="' + (i + 3) + '번 퍽 찾기" placeholder="이름·초성·용도" autocomplete="off" spellcheck="false" />' +
      '<div class="roll-options" aria-label="' + (i + 3) + '번 퍽 후보" role="group"></div></section>'
    ).join("") + '</div>' +
    '<div class="roll-footer"><label><input type="checkbox" />기존 검색·분류 유지</label>' +
    '<button type="button" class="roll-reset">다시 선택</button>' +
    '<span role="status"></span><button type="button" class="roll-apply">무기 보기</button></div>';
  const sections = Array.from(dialog.querySelectorAll("section"), el => ({
    field: el.querySelector("input"), list: el.querySelector(".roll-options"), current: el.querySelector("button")
  }));
  const keep = dialog.querySelector("input[type=checkbox]");
  keep.parentElement.hidden = !filtered;
  keep.checked = !!filtered;
  const result = dialog.querySelector('[role="status"]');
  const confirm = dialog.querySelector(".roll-apply");
  const pool = () => keep.checked && filtered ? filtered : all;
  const fits = (v, i) => !picked[i] || (v[columns[i]].includes(picked[i].id) && !v.x?.includes(picked[i].id));

  const renderColumn = i => {
    const { field, list, current } = sections[i];
    current.textContent = picked[i] ? names[picked[i].id] + "  ×" : "전체";
    current.disabled = !picked[i];
    current.setAttribute("aria-label", (i + 3) + "번 " + (picked[i] ? names[picked[i].id] + " 선택 해제" : "전체"));
    const counts = new Map();
    for (const { w, v } of pool()) {
      if (!fits(v, 1 - i)) continue;
      for (const id of v[columns[i]]) {
        if (v.x?.includes(id)) continue;
        if (!counts.has(id)) counts.set(id, new Set());
        counts.get(id).add(w);
      }
    }
    const key = norm(field.value);
    const options = [...counts.keys()].filter(id => matchesText(perks[id].search, field.value))
      .sort((a, b) => Number(perks[b].key === key) - Number(perks[a].key === key) ||
      counts.get(b).size - counts.get(a).size || order.compare(names[a], names[b]));
    const stop = options.includes(picked[i]?.id) ? picked[i].id : options[0];
    list.innerHTML = options.length ? options.map(id =>
      '<button type="button" tabindex="' + (id === stop ? 0 : -1) + '" data-option="' + id + '" aria-pressed="' + (picked[i]?.id === id) + '">' +
        '<span>' + esc(names[id]) + '</span><small>' + counts.get(id).size + '종</small></button>'
    ).join("") : '<p>맞는 퍽이 없습니다. 검색어나 다른 칸의 선택을 바꿔 보세요.</p>';
    list.scrollTop = 0;
  };
  function render() {
    renderColumn(0);
    renderColumn(1);
    const hits = pool().filter(({ v }) => fits(v, 0) && fits(v, 1));
    const count = new Set(hits.map(x => x.w)).size;
    const same = picked[0] && picked[0] === picked[1];
    result.textContent = count ? "무기 " + count + "종 · " + hits.length + "개 버전" +
      (same ? " · 같은 퍽의 효과 중첩은 미확인" : "") : "맞는 무기가 없습니다.";
    confirm.disabled = !count || !picked.some(Boolean);
  }
  function choose(i, id) {
    picked[i] = perks[id] === picked[i] ? undefined : perks[id];
    sections[i].field.value = "";
    render();
    if (picked[i] && picked[1 - i] && !confirm.disabled) confirm.focus();
    else sections[picked[i] ? 1 - i : i].field.focus();
  }
  sections.forEach(({ field, list, current }, i) => {
    field.addEventListener("input", () => renderColumn(i));
    list.addEventListener("focusin", e => {
      if (e.target.matches("button")) {
        list.querySelector("button[tabindex='0']")?.setAttribute("tabindex", "-1");
        e.target.tabIndex = 0;
      }
    });
    current.addEventListener("click", () => choose(i));
    list.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (button) choose(i, Number(button.dataset.option));
    });
    field.parentNode.addEventListener("keydown", e => {
      if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "Enter" && e.target === field) {
        e.preventDefault();
        list.querySelector("button")?.click();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const options = [field, ...list.querySelectorAll("button")];
        const at = options.indexOf(e.target);
        if (at < 0) return;
        e.preventDefault();
        options[at + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
      }
    });
  });
  keep.addEventListener("change", render);
  dialog.querySelector(".roll-reset").addEventListener("click", () => {
    picked.fill(undefined);
    sections.forEach(({ field }) => field.value = "");
    render();
    sections[0].field.focus();
  });
  confirm.addEventListener("click", () => {
    dialog.close();
    apply(picked[0]?.en || "", picked[1]?.en || "", keep.checked);
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  render();
  dialog.showModal();
  sections[picked[0] ? 1 : 0].field.focus();
};
