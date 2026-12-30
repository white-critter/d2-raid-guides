"use strict";

// 사용자 지정 전투의 위업 개수(퀘스트·업적)와 등급(장비 보상)을 따로 계산한다.
// 점수와 보상은 본문 표에서만 읽는다. 실제 완료 여부나 체크리스트에는 손대지 않는다.
(() => {
  const plan = document.querySelector(".feat-planner");
  if (!plan) return;
  const boxes = [...plan.querySelectorAll("input")];
  const grades = [...plan.querySelectorAll("tbody tr")];
  const result = plan.querySelector("output");
  const reset = plan.querySelector("button");
  const route = plan.dataset.route;
  const initial = result.lastChild?.textContent || (route === "calus-resplendent" ?
    "만신전의 무기 첫 단계는 위업 조건이 없습니다." : "만신전의 무기 진행에는 위업 1개 이상이 필요합니다.");

  function requirement(count) {
    if (!count || route === "calus-resplendent") return initial;
    if (route === "morgeth-surpassing") return "이 설정으로 세 전투를 마치면 무기 퀘스트의 위업 조건을 충족합니다.";
    const goal = count === boxes.length ? "완전한 혁명과 혁명의 위업" : count >= 2 ? "혁명의 위업" : "무기 퀘스트";
    return "일곱 전투에 적용하면 " + goal + "의 위업 개수 조건을 충족합니다.";
  }

  function update() {
    const checked = boxes.filter(b => b.checked);
    const score = checked.reduce((sum, b) => sum + Number(b.value), 0);
    const grade = Math.min(score, grades.length - 1);
    grades.forEach((row, i) => {
      if (i === grade) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
    const reward = grades[grade].cells[1].textContent;
    const summary = document.createElement("strong");
    summary.textContent = `위업 ${checked.length}개 · 합계 +${score} · 보상 ${grade}등급 → ${reward}`;
    result.replaceChildren(summary, document.createTextNode(requirement(checked.length)));
    reset.disabled = !checked.length;
  }

  boxes.forEach(b => { b.disabled = false; });
  plan.addEventListener("change", update);
  reset.addEventListener("click", () => {
    boxes.forEach(b => { b.checked = false; });
    boxes[0].focus({ preventScroll: true });
    update();
  });
  window.addEventListener("pageshow", update);
  update();
})();
