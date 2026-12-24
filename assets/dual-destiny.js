// 두 개의 운명 전용. 양쪽 시계 모두 게임 화면을 정면에서 보는 방향으로 읽는다.
document.querySelectorAll("[data-dual-clock]").forEach((root) => {
  const final = root.dataset.dualClock === "12";
  const hours = final ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [2, 3, 4, 5, 6, 7, 8, 9, 10];
  const limit = final ? 4 : 3;
  const emptyPair = () => [new Set(), new Set()];
  const pairs = Array.from({ length: final ? 3 : 1 }, emptyPair);
  let current = 0;

  function create(parent, tag, className, label) {
    const node = document.createElement(tag);
    node.className = className;
    if (tag === "button") node.type = "button";
    if (label) node.textContent = label;
    parent.append(node);
    return node;
  }

  const makeFace = (label, side) => {
    const face = create(root, "div", "dual-face");
    face.setAttribute("role", "group");
    face.setAttribute("aria-label", label);
    const center = create(face, "div", "dual-center");
    create(center, "span", "", label);
    const count = create(center, "b", "");
    const buttons = hours.map((hour) => {
      const button = create(face, "button", "dual-hour", String(hour));
      create(button, "span", "visually-hidden", "시");
      const angle = (hour * Math.PI) / 6;
      button.style.left = (50 + 40 * Math.sin(angle)) + "%";
      button.style.top = (50 - 40 * Math.cos(angle)) + "%";
      button.addEventListener("click", () => {
        const selected = pairs[current][side];
        if (selected.has(hour)) selected.delete(hour);
        else if (selected.size < limit) selected.add(hour);
        else {
          note.textContent = label + "에서 하나를 먼저 해제하세요.";
          return;
        }
        update();
      });
      return button;
    });
    return { count, buttons };
  };

  const left = makeFace("내 화면", 0);
  const panel = create(root, "div", "dual-panel");
  const right = makeFace("상대 화면", 1);
  create(panel, "h3", "", final ? "켜진 번호를 각자 4개씩 선택" : "꺼진 번호를 각자 3개씩 선택");
  create(panel, "p", "", final ? "같은 순간에 본 두 시계를 한 쌍으로 기록하세요." : "오른쪽 위 2시부터 아래 6시를 지나 왼쪽 위 10시까지 셉니다.");
  const rounds = [];
  if (final) {
    const nav = create(panel, "div", "dual-controls");
    pairs.forEach((_, i) => {
      const button = create(nav, "button", "");
      button.addEventListener("click", () => {
        current = i;
        update();
      });
      rounds.push(button);
    });
  }
  const status = create(panel, "div", "dual-answer");
  status.setAttribute("role", "status");
  const note = create(panel, "div", "dual-note");
  note.setAttribute("role", "status");
  const tools = create(panel, "div", "dual-controls");
  create(tools, "button", "", "예시 보기").addEventListener("click", () => {
    const example = final ? [[3, 5, 6, 7], [3, 9, 10, 12]] : [[2, 3, 6], [7, 8, 10]];
    pairs[current] = example.map((numbers) => new Set(numbers));
    update();
  });
  create(tools, "button", "", final ? "이 쌍 지우기" : "다시 입력").addEventListener("click", () => {
    pairs[current] = emptyPair();
    update();
  });
  if (final) {
    create(tools, "button", "", "전체 지우기").addEventListener("click", () => {
      pairs.forEach((_, i) => { pairs[i] = emptyPair(); });
      current = 0;
      update();
    });
  }

  function solve([a, b]) {
    if (a.size !== limit || b.size !== limit) return null;
    // 9칸은 꺼진 번호의 합집합을 제외하고, 12칸은 켜진 번호의 교집합을 구한다.
    return hours.filter((h) => final ? a.has(h) && b.has(h) : !a.has(h) && !b.has(h));
  }

  function update() {
    note.textContent = "";
    const answer = solve(pairs[current]);
    const valid = answer?.length === (final ? 1 : 3);
    [left, right].forEach(({ count, buttons }, side) => {
      const selected = pairs[current][side];
      count.textContent = selected.size + " / " + limit;
      buttons.forEach((button, i) => {
        button.setAttribute("aria-pressed", String(selected.has(hours[i])));
        button.classList.toggle("dual-hit", valid && answer.includes(hours[i]));
      });
    });
    rounds.forEach((button, i) => {
      const result = solve(pairs[i]);
      button.textContent = (i + 1) + "쌍" + (result?.length === 1 ? " · " + result[0] + "시" : "");
      button.setAttribute("aria-pressed", String(current === i));
    });
    status.classList.toggle("dual-error", !!answer && !valid);
    if (!answer) status.textContent = final ? "둘이 함께 쏠 번호" : "버프를 받은 사람이 쏠 번호";
    else if (!valid) status.textContent = final ? "공통 번호가 1개여야 합니다. 같은 순간인지 확인하세요." : "꺼진 번호가 겹칩니다. 두 화면을 다시 확인하세요.";
    else status.textContent = (final ? "둘 다 " : "버프 보유자만 ") + answer.map((h) => h + "시").join(" · ");
  }

  update();
  root.hidden = false;

  // 좁은 창에서는 시계가 구간 제목에서 한 화면 아래라 제목 옆 단추로 바로 내려간다. 제목 옆 단추 줄은 guide.js가 먼저 만든다.
  const actions = root.closest("section")?.querySelector(".section-actions");
  if (actions) {
    const jump = document.createElement("button");
    jump.type = "button";
    jump.textContent = "번호 대조";
    jump.addEventListener("click", () => {
      location.hash = root.id;
      // 같은 주소가 이미 걸려 있으면 주소를 바꾸는 것만으로는 움직이지 않는다.
      root.scrollIntoView();
    });
    // 글자가 없는 구간 링크 단추 다음, 그림 보기 앞에 둔다.
    actions.insertBefore(jump, actions.querySelector("button:not(:empty)"));
  }
});
