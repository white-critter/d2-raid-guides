"use strict";

// 경이 1개 + 전설 4개. 세트 효과와 실제 부위 이름은 표에서 쓰는 자료를 그대로 읽는다.
window.D2ArmorPlan = ({ bySet, classes, getClass, updateClass, updateURL, grade, fx }) => {
  const $ = id => document.getElementById(id);
  const panel = $("plan");
  if (!window.D2_LINKS?.armorChoices) return;
  const { armorChoices, spiritChoices, spiritPairs } = D2_LINKS;
  const { esc, pin, share, outfit } = D2Site;
  const slots = ["헬멧", "건틀릿", "가슴 방어구", "다리 방어구", "직업 아이템"];
  const examples = D2_ARMOR.rec.flatMap(g => g.items);
  const current = r => r.wear.map(([h]) => h).join(",");
  let first, other, item, pair;
  function restore(query) {
    const saved = (query.get("fit") || "").split(",").map(Number);
    first = bySet.get(saved[0]) || bySet.get(examples[0].wear[0][0]);
    other = saved[1] !== first.h && bySet.get(saved[1]);
    item = armorChoices.find(([h, , c]) => c === getClass() && h === Number(query.get("a")));
    pair = [Number(query.get("l")), Number(query.get("r"))];
    drawItem();
    draw();
    panel.open = query.has("fit") || location.hash === "#plan";
  }
  const selectedSets = () => other ? [first.h, other.h] : [first.h];
  const toUrl = () => outfit(getClass(), item?.[0], pair, selectedSets());
  const params = () => new URL(toUrl(), location.href).searchParams;
  const option = (v, name) => '<option value="' + v + '">' + esc(name) + '</option>';
  const options = exclude => [...bySet.values()].filter(s => s !== exclude)
    .map(s => option(s.h, s.n)).join("");
  $("fit-job").innerHTML = classes.map((c, i) => option(i, c)).join("");
  $("fit-first").innerHTML = options();
  $("fit-example").innerHTML = option("", "직접 구성") + examples.map(r => option(current(r), r.t)).join("");
  function drawItem() {
    $("fit-job").value = getClass();
    $("fit-item").innerHTML = option("", "경이 자리 비우기") +
      armorChoices.filter(([, , c]) => c === getClass()).map(([h, name, , s]) => option(h, slots[s] + " · " + name)).join("");
    $("fit-item").value = item?.[0] || "";
    const fields = $("fit-pair");
    const id = item?.[0];
    const cols = spiritChoices[id];
    fields.hidden = !cols;
    if (!cols) {
      pair = [];
      fields.replaceChildren();
      return;
    }
    if (!cols.every((col, i) => Object.hasOwn(col, pair[i]))) pair = spiritPairs[id][0].slice(0, 2);
    fields.innerHTML = '<label>정신 조합 예시<select id="fit-situation">' + option("", "직접 구성") +
      spiritPairs[id].map(([l, r, t]) => option([l, r], t)).join("") + '</select></label>' +
      cols.map((column, i) => '<label>' + (i ? "오른쪽 정신" : "왼쪽 정신") + '<select id="fit-spirit-' + i + '">' +
        Object.entries(column).map(([h, name]) => option(h, name)).join("") + '</select></label>').join("");
  }
  const image = (icon, title) => '<img alt="" width="58" height="58" src="https://www.bungie.net/common/destiny2_content/icons/' +
    esc(icon) + '" title="' + esc(title) + '" loading="lazy" decoding="async" />';
  function pieces() {
    const job = getClass();
    const reserved = item?.[3] ?? 4;
    let count = 0;
    return slots.map((slot, i) => {
      if (i === reserved) {
        const href = item ? "../exotic-armor/#a=" + item[0] + (pair.length ? "&l=" + pair[0] + "&r=" + pair[1] : "") :
          "../exotic-armor/#c=" + job;
        return '<a class="fit-exotic" href="' + esc(href) + '">' +
          (item ? image(item[4], item[1]) : '<span class="fit-empty" aria-hidden="true">+</span>') +
          '<span><small>' + (item ? slot + " · 경이" : "경이 1칸") + '</small><strong>' +
          (item ? esc(item[1]) : "경이 도감 열기") + '</strong></span></a>';
      }
      const set = ++count > 2 && other ? other : first;
      const [name, icon] = set.i[job][i];
      return '<a href="#s' + set.h + '" data-group="' + (set === first ? 1 : 2) + '">' +
        image(icon, name) + '<span><small>' + slot + '</small><strong>' + esc(set.n) + '</strong></span></a>';
    }).join("");
  }
  const effect = (set, bonus) => '<section><h3><a href="#s' + set.h + '">' + esc(set.n) + '</a> ' +
    bonus.n + '세트 · ' + esc(bonus.p) + ' ' + grade(bonus.g) + '</h3><ul class="fx">' +
    bonus.x.map(line => '<li>' + fx(line) + '</li>').join("") + '</ul></section>';
  function draw() {
    $("fit-first").value = first.h;
    $("fit-other").innerHTML = option("", "같은 세트 4개") + options(first);
    $("fit-other").value = other?.h || "";
    const sets = selectedSets();
    const ex = examples.find(r => current(r) === sets.join(","));
    $("fit-example").value = ex ? current(ex) : "";
    const summary = other ? first.n + " 2개 + " + other.n + " 2개" : first.n + " 4개";
    $("fit-stats").hidden = !pair.length;
    if (pair.length) {
      $("fit-stats").innerHTML = "직업 아이템 기본 능력치 " + D2Site.spiritSummary(D2Site.spiritRoll(D2_LINKS.spiritStats, ...pair));
      $("fit-situation").value = spiritPairs[item[0]].some(([l, r]) => l === pair[0] && r === pair[1]) ? pair.join(",") : "";
      pair.forEach((h, i) => $("fit-spirit-" + i).value = h);
    }
    $("fit-info").textContent = ex ? ex.why : summary + " · 아래 두 가지 세트 효과가 적용됩니다.";
    $("fit-pieces").innerHTML = pieces();
    $("fit-effects").innerHTML = effect(first, first.b[0]) + (other ? effect(other, other.b[0]) : effect(first, first.b[1]));
    const key = [getClass(), item?.[0] || 0, pair[0] || 0, pair[1] || 0, first.h, other?.h || 0].join(",");
    $("fit-actions").innerHTML = pin("fit/" + key, summary) + share(toUrl(), summary, "구성 링크 복사");
    $("fit-status").textContent = [classes[getClass()], item?.[1], summary].filter(Boolean).join(" · ");
  }
  function changeClass() {
    // 다른 직업의 장비가 다음 직업에 그대로 남지 않게 한다.
    if (item?.[2] !== getClass()) {
      const wasClassItem = item?.[3] === 4;
      item = wasClassItem ? armorChoices.find(x => x[2] === getClass() && x[3] === 4) : undefined;
      pair = [];
    }
    drawItem();
    draw();
    updateURL();
  }
  function chooseSets(value) {
    const [one, two] = value.split(",").map(Number);
    if (!bySet.has(one)) return;
    first = bySet.get(one);
    other = one !== two && bySet.get(two);
  }
  panel.addEventListener("change", e => {
    const { id, value } = e.target;
    if (id === "fit-job") {
      updateClass(Number(value));
      return changeClass();
    }
    if (id === "fit-item") {
      item = armorChoices.find(([h]) => h === Number(value));
      pair = [];
      drawItem();
    } else if (id === "fit-first") {
      first = bySet.get(Number(value));
      if (first === other) other = null;
    } else if (id === "fit-other") other = bySet.get(Number(value));
    else if (id === "fit-example" && value) chooseSets(value);
    else if (id === "fit-situation" && value) pair = value.split(",").map(Number);
    else if (id.startsWith("fit-spirit-")) pair[Number(id.at(-1))] = Number(value);
    draw();
    updateURL();
  });
  function reveal() {
    if (location.hash !== "#plan") return;
    panel.open = true;
    panel.scrollIntoView({ behavior: "instant" });
  }
  document.addEventListener("click", e => {
    const target = e.target.closest("[data-fit]");
    if (!target) return;
    chooseSets(target.dataset.fit);
    panel.open = true;
    draw();
    history.pushState(null, "", "#plan");
    updateURL();
    reveal();
    $("fit-item").focus({ preventScroll: true });
  });
  panel.querySelector("summary").addEventListener("click", () => {
    if (!panel.open && location.hash !== "#plan") history.replaceState(null, "", "#plan");
  });
  panel.addEventListener("toggle", updateURL);
  addEventListener("hashchange", reveal);
  restore(new URLSearchParams(location.search));
  if (location.hash === "#plan") requestAnimationFrame(reveal);
  return { params, changeClass, restore };
};
