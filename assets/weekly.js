"use strict";

(() => {
  // UTC 화요일 17시 = 한국 수요일 02시. 기기의 시간대와 일광 절약 시간에 영향을 받지 않는다.
  const epoch = Date.UTC(2026, 11, 29, 17);
  const week = 7 * 86400000;
  const raids = ["last-wish", "garden-of-salvation", "deep-stone-crypt", "vog", "vow-of-the-disciple",
    "kings-fall", "root-of-nightmares", "crotas-end", "salvations-edge"];
  const dungeons = ["shattered-throne", "pit-of-heresy", "prophecy", "grasp-of-avarice", "duality",
    "spire-of-the-watcher", "ghosts-of-the-deep", "warlords-ruin", "vespers-host", "sundered-doctrine"];
  const reprise = ["calus", "argos", "gahlran"];
  const encore = ["consecrated-mind", "morgeth", "insurrection-prime", "warpriest"];
  const pick = (list, i) => list[((i % list.length) + list.length) % list.length];
  const number = time => Math.floor((time - epoch) / week);
  const start = n => epoch + n * week;
  const iso = n => new Date(start(n)).toISOString().slice(0, 10);
  const koreanDate = n => new Date(start(n) + 9 * 3600000);
  function forecast(n) {
    return [pick(raids, n + 2), pick(raids, n + 6), pick(dungeons, n + 9), pick(dungeons, n + 3),
      pick(reprise, n), pick(encore, n)];
  }

  // 검증 파일에서 원문이나 주소를 받지 않고 이 허브에 존재하는 활동 번호만 사용한다.
  function valid(ids) {
    return Array.isArray(ids) && ids.length === 6 && new Set(ids).size === 6 &&
      [raids, raids, dungeons, dungeons, reprise, encore].every((list, i) => list.includes(ids[i]));
  }
  function resolve(n, data) {
    const ids = forecast(n);
    const estimate = { ids, status: "예상" };
    if (data?.start !== iso(n)) return estimate;
    if (data.status === "conflict") return { ids, status: "확인 필요" };
    if (data.status !== "matched" || !Array.isArray(data.sources) || !data.sources.includes("kyber") ||
        !data.sources.some(s => s === "atlas" || s === "hub") || !valid(data.ids)) return estimate;
    const changed = ids.some(id => !data.ids.includes(id));
    const next = data.sources.includes("atlas") && data.sources.includes("hub") && valid(data.next) &&
      forecast(n + 1).some(id => !data.next.includes(id)) ? data.next : undefined;
    return { ids: changed ? data.ids : ids, status: "대조 완료", changed, next };
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { number, start, iso, koreanDate, forecast, resolve };
    return;
  }

  const get = id => document.getElementById(id);
  const strip = document.querySelector(".weekly");
  const dialog = get("rotation");
  const scroll = dialog.querySelector(".rotation-scroll");
  const columns = [get("week-raids"), get("week-dungeons"), get("week-bosses")];
  const items = new Map();
  for (const [list, prefix] of [[raids, "./"], [dungeons, "./dungeons/"]]) {
    for (const id of list) {
      const href = prefix + id + "/";
      const card = document.querySelector('#raids [href="' + href + '"], #dungeons [href="' + href + '"]');
      items.set(id, { href, name: card.querySelector("h2").textContent, img: card.querySelector("img").src });
    }
  }
  for (const id of [...reprise, ...encore]) {
    const a = document.querySelector('.boss-links a[href$="#sec-' + id + '"]');
    items.set(id, { href: a.getAttribute("href"), name: a.textContent });
  }
  function link(id, preview, tag) {
    const item = items.get(id);
    const a = document.createElement("a");
    a.href = item.href;
    if (tag) {
      const small = document.createElement("span");
      small.textContent = tag;
      a.append(small);
    }
    if (preview && item.img) {
      const picture = new Image(68, 44);
      picture.alt = "";
      picture.src = item.img;
      a.append(picture);
    }
    a.append(item.name);
    return a;
  }
  const date = n => {
    const d = koreanDate(n);
    return (d.getUTCMonth() + 1) + "/" + d.getUTCDate();
  };
  let current, result, timer, lastFetch = -Infinity;
  function showTable() {
    const body = dialog.querySelector("tbody");
    body.replaceChildren();
    for (let i = 0; i <= 12; i++) {
      const n = current + i;
      const row = body.insertRow();
      row.dataset.week = n;
      const th = document.createElement("th");
      th.scope = "row";
      const mark = document.createElement("span");
      mark.textContent = i === 0 ? "이번 주" : i === 1 ? "다음 주" : "";
      const d = koreanDate(n);
      th.append(d.getUTCFullYear() + ". " + (d.getUTCMonth() + 1) + ". " + d.getUTCDate() + ".", mark);
      row.append(th);
      const ids = i === 0 ? result.ids : (i === 1 && result.next) || forecast(n);
      for (const group of [ids.slice(0, 2), ids.slice(2, 4), [ids[4]], [ids[5]]]) {
        const cell = row.insertCell();
        for (const id of group) cell.append(link(id));
      }
    }
  }
  // 같은 공략이 여러 주에 나오므로 갱신 전에 날짜와 링크 위치를 함께 기억한다.
  function selection(link) {
    const row = link.closest("tr");
    const group = row || link.closest(".weekly, .rotation-foot");
    return {
      week: row ? Number(row.dataset.week) : null, strip: group === strip,
      href: link.href, index: [...group.querySelectorAll("a")].indexOf(link), top: scroll.scrollTop
    };
  }
  function restore(saved) {
    const rows = dialog.querySelector("tbody").rows;
    const group = saved.strip ? strip : saved.week === null ? dialog.querySelector(".rotation-foot") :
      rows[Math.max(0, Math.min(rows.length - 1, saved.week - current))];
    if (!group) return;
    const links = [...group.querySelectorAll("a")];
    // 교정으로 활동이 사라지면 같은 종류의 같은 칸을 선택한다.
    const target = links.find(a => a.href === saved.href) || links[saved.index];
    if (!target) return;
    if (!saved.strip) scroll.scrollTop = saved.top;
    target.focus({ preventScroll: true });
    if (!saved.strip) target.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function render(data) {
    const next = resolve(current, data);
    const same = result && next.ids.every((id, i) => result.ids[i] === id) &&
      String(next.next) === String(result.next);
    result = next;
    if (!same) {
      const active = document.activeElement;
      const saved = active.matches(".weekly a, #rotation tbody a") && selection(active);
      get("week-dates").textContent = date(current) + " – " + date(current + 1) + " 오전 2시";
      columns.forEach((column, i) => {
        column.replaceChildren(column.firstElementChild, link(next.ids[i * 2], true, i === 2 ? "복각" : ""),
          link(next.ids[i * 2 + 1], true, i === 2 ? "앙코르" : ""));
      });
      if (dialog.open) showTable();
      if (saved) restore(saved);
    }
    get("week-status").textContent = next.status;
    const matched = next.status === "대조 완료";
    strip.classList.toggle("verified", matched);
    const note = matched ? "이번 주는 주간 리셋 글과 순환표가 일치합니다." :
      next.status === "확인 필요" ? "이번 주 자료가 서로 달라 예상 일정을 표시합니다. 게임에서 확인하세요." :
        "이번 주 자료 대조 전입니다. 현재 순환 규칙으로 계산했습니다.";
    get("rotation-note").textContent = note + (next.changed ?
      " 기존 순서가 달라 다음 주 이후 예상이 달라질 수 있습니다." : " 다음 12주는 예상 일정이며 게임 업데이트로 바뀔 수 있습니다.");
    strip.hidden = false;
  }
  async function check(n) {
    try {
      const response = await fetch("https://raw.githubusercontent.com/white-critter/d2-raid-guides/weekly-data/week.json", {
        cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return;
      const data = await response.json();
      if (current === n && number(Date.now()) === n && data.start === iso(n)) render(data);
    } catch { /* 오프라인이거나 자료가 늦으면 이번 주의 예상 일정으로 유지한다. */ }
  }
  function tick() {
    clearTimeout(timer);
    const now = Date.now(), n = number(now);
    if (current !== n) {
      current = n;
      result = null;
      lastFetch = -Infinity;
      render();
    }
    if (!document.hidden && (now < lastFetch || now - lastFetch >= 15 * 60000)) {
      lastFetch = now;
      check(n);
    }
    const minutes = Math.ceil((start(n + 1) - now) / 60000);
    get("reset-left").textContent = "초기화까지 " + (minutes >= 1440 ? Math.floor(minutes / 1440) + "일 " : "") +
      Math.floor(minutes / 60) % 24 + "시간 " + minutes % 60 + "분";
    timer = setTimeout(tick, 60000 - now % 60000);
  }
  function openRotation() {
    if (dialog.open) return;
    tick();
    showTable();
    dialog.showModal();
    scroll.scrollTop = 0;
  }
  get("open-rotation").addEventListener("click", openRotation);
  // 같은 공략이 여러 주에 나온다. 이 방문 기록에서만 선택한 주와 표 위치를 기억한다.
  dialog.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link || link.target || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    history.replaceState({ ...history.state, rotation: selection(link) }, "");
  });
  // 일정 주소로 바로 들어온 경우에만 닫을 때 해시를 정리한다. 원래 분류 주소는 보존한다.
  dialog.addEventListener("close", () => {
    if (location.hash === "#weekly") history.replaceState(history.state, "", location.pathname + location.search);
  });
  addEventListener("hashchange", () => {
    if (location.hash === "#weekly") openRotation();
    else dialog.close();
  });
  addEventListener("pageshow", event => {
    tick();
    const saved = history.state?.rotation;
    if (!saved) return;
    const state = { ...history.state };
    delete state.rotation;
    history.replaceState(state, "");
    if (event.persisted || performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
    openRotation();
    restore(saved);
  });
  document.addEventListener("visibilitychange", tick);
  tick();
  if (location.hash === "#weekly") openRotation();
})();
