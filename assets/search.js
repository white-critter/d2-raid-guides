"use strict";

// 허브의 미리 보기와 전체 화면에서 같은 색인·순위·즐겨찾기 주소를 쓴다.
(() => {
  if (!window.D2Site) return;
  const scopes = ["전체", "공략", "구간", "무기", "퍽", "방어구", "빌드", "즐겨찾기"];
  const kinds = { raids: "레이드", dungeons: "던전", pantheon: "만신전", pinnacle: "최고급 작전", missions: "경이 임무", secrets: "숨겨진 경이" };
  const { base, records, norm, terms, searchable, includes, openSearch, jobs, buildTerms, subclassOf } = D2Site;
  const rows = [];
  const targets = new Map();
  const start = [];
  let rollMatches;
  function add(scope, name, tag, path, aliases = [], key = "", detail = "") {
    const title = searchable(name);
    const other = searchable("|" + [...aliases, tag, detail].join("|") + "|");
    const row = { scope, name, tag, href: base + path, title, other, aliases, detail };
    rows.push(row);
    if (key) targets.set(key, row);
    return row;
  }
  // 빌드에는 ‘초월워록’ 같은 붙임말이 있어 초성이 낱말 가운데에서도 걸린다. 빌드 목록과 같이 낱말 첫머리부터만 맞춘다.
  function heads(names) {
    return "|" + names.flatMap(name => {
      const words = terms(name);
      return words.map((_, i) => searchable(words.slice(i).join("")).cho);
    }).join("|");
  }
  function inAlias(row, word) {
    return row.heads && /^[ㄱ-ㅎ]+$/.test(word) ? row.heads.includes("|" + word) : includes(row.other, word);
  }
  function indexRows() {
    if (rows.length) return;
    const db = window.D2_INDEX;
    rollMatches = D2Site.rollLookup(db.perks, db.perkEn, (l, r) => db.rolls?.[l]?.includes(r));
    start.push(
      add("무기", "무기·퍽 도감", "도감", "weapons/", ["무기", "무기 도감"]),
      add("퍽", "퍽 도감", "도감", "weapons/#t=p", ["특성"]),
      add("무기", "3·4번 퍽 조합 찾기", "찾기", "weapons/?roll=1", ["퍽 조합", "퍽 조합 찾기", "3퍽", "4퍽"]),
      add("무기", "내 무기 판정", "판정", "weapons/#t=m", ["금고 정리", "DIM", "남길지 갈지", "갈기", "버릴 무기", "분해 후보", "내 무기 남길지 갈지 정리"]),
      add("방어구", "경이 방어구 도감", "도감", "exotic-armor/", ["경이 방어구", "경이 방어구 검색", "경이 도감", "방어구 도감"]),
      add("방어구", "내 직업 아이템 판정", "판정", "exotic-armor/mine/", ["DIM", "DIM 방어구", "내 방어구 판정", "내 정신 조합", "정신 조합 판정", "경이 직업 아이템 판정", "방어구 중복", "방어구 정리", "정신 중복", "정신 조합 평가", "정신 등급", "실전 평가", "한 개만 보유", "단독 조합", "분해 고려", "분해 후보", "갈기", "금고 정리", "destiny-armor.csv"]),
      add("방어구", "경이 직업 아이템", "정신 조합", "exotic-armor/#s=4", ["직업 방어구", "정신 조합", "정신 추천", "직업 아이템", "직업별 정신 조합 추천"]),
      add("방어구", "세 직업 정신 조합 비교", "정신 조합", "exotic-armor/#s=4&compare=boss", ["정신 비교", "정신 조합 비교", "정신 조합 추천", "직업 아이템 추천", "프리즘 방어구", "같은 상황에서 세 직업 비교"]),
      add("방어구", "능력치로 정신 조합 찾기", "정신 조합", "exotic-armor/#s=4&stats=1", ["능력치", "정신 능력치", "스탯", "직업 아이템 능력치", "경이 직업 방어구 능력치"]),
      add("방어구", "방어구 세트 추천", "세트", "armor/", ["방어구 세트", "세트 효과", "상황별 추천 조합", "남는 2칸에 넣을 세트 찾기", "세트 전체 보기"]),
      add("방어구", "세트 맞추기", "세트", "armor/#plan", ["세트 직접 맞추기", "경이 세트", "세트 조합", "2+2세트", "경이와 세트 직접 맞추기"]),
      add("빌드", "빌드 목록", "빌드", "builds/", ["프리즘 빌드"]),
      add("공략", "뉴비 가이드", "공략", "beginner/", ["입문", "초보", "복귀"])
    );
    const offers = new Set(db.xur);
    if (offers.size) add("무기", "쥴 판매 후보", "전설 무기 " + offers.size + "종",
      "weapons/?q=" + encodeURIComponent("쥴 판매 후보"), ["쥴", "쥴 무기", "쥴 전설 무기", "이상한 장비 품목"]);
    const missions = new Set(db.cards.filter(([kind]) => kind === "missions").map(x => x[2]));
    const ops = new Map(db.cards.filter(([kind]) => kind === "pinnacle").map(x => [x[2], x[3]]));
    for (const [id, label] of Object.entries(kinds)) start.push(add("공략", label, "목록", "#" + id));
    for (const [id, label] of [["mission", "경이 임무"], ["crawl", "서행"], ["onslaught", "맹공격"], ["matchmade", "상대 찾기"]]) {
      add("공략", "최고급 작전 · " + label, "목록", "#pinnacle/" + id, [label, "최고급 작전 " + label]);
    }
    for (const [kind, name, path, tags] of db.cards) {
      // 두 분류의 검색어를 한 임무에 모은다. 즐겨찾기는 저장했던 분류로 돌아간다.
      if (kind === "pinnacle" && missions.has(path)) continue;
      const shared = kind === "secrets" && (path.includes("#") || missions.has(path));
      const url = shared ? path.replace(/(#|$)/, "?from=secrets$1") : path;
      const aliases = [...tags, ...tags.map(t => t.split(": ").pop())];
      const operation = kind === "missions" && ops.get(path);
      if (operation) aliases.push(kinds.pinnacle, ...operation);
      const row = add("공략", name, kinds[kind], url, aliases, kind + "/" + path);
      if (operation) targets.set("pinnacle/" + path, { ...row, tag: kinds.pinnacle, href: base + path + "?from=pinnacle" });
    }
    for (const [slug, guide] of Object.entries(db.guides)) {
      // 숨겨진 경이 목록에는 무기별 카드만 있다. 퀘스트 이름으로 찾을 때는 시작 단계로 보낸다.
      if (slug === "missions/weapons-of-the-pantheon") {
        add("공략", guide.name, "만신전 · 퀘스트", slug + "/?from=pantheon", ["방랑자 퀘스트", "만신전 퀘스트"]);
      }
      for (const [id, label, title] of guide.sections) {
        const boss = label.replace(/^\d+넴\s*/, "");
        const row = add("구간", title, guide.name + " · " + label, slug + "/#" + id,
          [guide.name + label, guide.name + title, label, boss, ...(guide.terms[id] || [])]);
        // 네임드 이름으로 찾으면 그 네임드가 주는 경이보다 구간이 먼저 나오게 한다.
        if (boss !== label) row.short = searchable(boss);
      }
    }
    for (const [name, h, guide, type, en, versions, meta] of db.weapons) {
      if (db.guides[guide] && !db.cards.some(x => x[1] === name)) {
        add("공략", name, "획득 · " + db.guides[guide].name, guide + "/");
      }
      const weapon = add("무기", name, "무기 · " + type, "weapons/#w=" + h, [en, ...meta, h], "w/" + h);
      const variants = [];
      for (const [ver, season, element, detail] of versions) {
        const tag = [element, season || type, detail].filter(Boolean).join(" · ");
        const aliases = [en, type, ...meta.slice(1), element, season, detail, ver];
        if (offers.has(ver)) aliases.push("쥴 판매 후보", "이상한 동전");
        const variant = { ...weapon, href: base + "weapons/#w=" + ver, tag, aliases, other: searchable("|" + aliases.join("|") + "|") };
        if (detail?.endsWith(" 없음")) variant.absent = norm(detail.slice(0, -3));
        targets.set("w/" + ver, variant);
        variants.push(variant);
      }
      if (variants.length) weapon.versions = variants;
    }
    const classes = new Map();
    for (const [name, h, c, en, perk, slot, uses] of db.exoticArmor) {
      classes.set(h, jobs[c]);
      add("방어구", name, jobs[c] + " · 경이 방어구", "exotic-armor/#a=" + h,
        [en, perk, slot, ...uses], "a/" + h);
    }
    for (const [name, item, h, side, id] of db.spirits) {
      add("방어구", name, item + " · " + (side === "l" ? "왼쪽" : "오른쪽"),
        "exotic-armor/#a=" + h + "&" + side + "=" + id, [classes.get(h)]);
    }
    // 3 × 8 × 8. 저장한 조합은 양쪽이 이 직업의 해당 열에 있을 때만 복원한다.
    const picks = new Map(db.picks.map(([label, , h, pair, kit, roles], order) =>
      [[h, ...pair].join(","), { label, kit, roles, order }]));
    for (const [left, item, h, side, l] of db.spirits) {
      if (side !== "l") continue;
      for (const [right, , a, col, r] of db.spirits) {
        if (h !== a || col !== "r") continue;
        const id = [h, l, r].join(",");
        const pick = picks.get(id);
        const path = "exotic-armor/#a=" + h + "&l=" + l + "&r=" + r;
        const pair = left + " + " + right;
        const names = [left, D2Site.shortSpirit(left)].flatMap(a =>
          [right, D2Site.shortSpirit(right)].flatMap(b => [a + b, b + a]));
        const label = pick?.label || pair;
        const tag = classes.get(h) + " · " + item;
        const aliases = [classes.get(h), item, left, right, ...names];
        const pairTerms = searchable("|" + names.join("|") + "|");
        const prefix = [classes.get(h), item];
        targets.set("pair/" + id, { name: pair, tag, href: base + path, scope: "방어구", pairTerms, prefix,
          title: searchable(pair), other: searchable([tag, label, ...aliases].join("|")) });
        const row = add("방어구", label, tag, path, [...aliases, "프리즘", "정신 조합",
          ...(pick ? ["추천", "경이 직업 아이템", "프리즘 방어구", ...pick.kit,
            ...D2Site.situationTerms(db.roles, pick.roles, classes.get(h))] : [])], "", pick ? pair : "");
        Object.assign(row, { pairTerms, prefix });
        if (pick) row.pickOrder = pick.order;
        else row.otherPair = [searchable(left), searchable(right)];
      }
    }
    for (const [name, tag, slug] of db.rewards) {
      add("공략", name, tag + " · " + db.guides[slug].name, slug + "/#sec-loot");
    }
    db.perks.forEach((name, i) => {
      const en = db.perkEn[i];
      add("퍽", name, "퍽 · " + db.perkKind[i], "weapons/#t=p&q=" + encodeURIComponent(name) +
        "&focus=" + encodeURIComponent(en), [en], "p/" + en);
    });
    for (const [name, h, en, src, perks] of db.sets) {
      add("방어구", name, "방어구 세트", "armor/#s" + h, [en, src, ...perks], "s/" + h);
    }
    for (const [name, id, c, aliases, el] of db.builds) {
      const row = add("빌드", name, jobs[c] + " 빌드", "builds/#b=" + id, [...buildTerms(c, el), ...aliases], "b/" + id);
      row.subclass = c + "." + el;
      row.heads = heads([...row.aliases, row.tag]);
    }
  }

  function outfitBookmark(key) {
    if (typeof key !== "string" || !/^fit\/[012](,\d{1,10}){5}$/.test(key)) return;
    const [job, h, l, r, first, second] = key.slice(4).split(",").map(Number);
    const db = D2_INDEX;
    const a = db.exoticArmor.find(x => x[1] === h && x[2] === job);
    const one = targets.get("s/" + first);
    const two = targets.get("s/" + second);
    const combo = targets.get("pair/" + [h, l, r].join(","));
    if (!one || (second && !two) || first === second || (h && !a) || ((l || r) && !combo)) return;
    const name = [a?.[0], two ? one.name + " + " + two.name : one.name + " 4세트"].filter(Boolean).join(" · ");
    const tag = jobs[job] + " · 세트 구성";
    const path = D2Site.outfit(job, h, [l, r], [first, second].filter(Boolean));
    return { name, tag, detail: combo?.name, title: searchable(name), other: searchable(tag + "|" + (combo?.name || "")),
      scope: "방어구", href: base + "armor/" + path };
  }
  function bookmarks(withGuides = true) {
    const ids = new Set([
      ...(withGuides ? records("d2_favorites") : []),
      ...D2Site.pins(),
      ...records("d2_exotic_armor_favorites_v1").map(h => "a/" + h),
      ...records("d2_exotic_armor_pairs_v1").map(id => "pair/" + id)
    ]);
    if (!ids.size) return [];
    indexRows();
    return Array.from(ids, key => targets.get(key) || outfitBookmark(key)).filter(Boolean);
  }

  function matchesBoth(row, words) {
    const [left, right] = row.otherPair;
    const names = words.filter(w => !["의", "정신", "의정신"].includes(w));
    return names.some((a, i) => includes(left, a) && names.some((b, j) => i !== j && includes(right, b)));
  }

  function find(text, scope = "전체") {
    indexRows();
    const q = norm(text);
    const words = terms(text.replaceAll("·", " "));
    const sub = subclassOf(text);
    const saved = scope === "즐겨찾기";
    const source = saved ? bookmarks() : rows;
    if (!q) return saved ? source : scope === "전체" ? start : rows.filter(row => row.scope === scope && !row.otherPair);
    const cho = /^[ㄱ-ㅎ]+$/.test(q) ? "cho" : "key";
    const hits = [];
    if (["전체", "무기", "퍽"].includes(scope)) {
      const { perks, perkEn, perkKind } = D2_INDEX;
      const label = i => perks.indexOf(perks[i]) === perks.lastIndexOf(perks[i]) ?
        perks[i] : perks[i] + " (" + perkKind[i] + ")";
      for (const [l, r] of rollMatches(q)) {
        const link = new URLSearchParams({ p3: perkEn[l], p4: perkEn[r] });
        hits.push({ score: cho === "cho" ? 7 : 11, row: { scope: "무기", tag: "3·4번 퍽",
          name: label(l) + " + " + label(r), href: base + "weapons/#" + link } });
      }
    }
    for (const row of source) {
      if (!saved && scope !== "전체" && row.scope !== scope) continue;
      if (sub && row.subclass && row.subclass !== sub) continue;
      const title = row.title[cho];
      const alias = row.other[cho];
      // 추천 외의 조합은 두 정신을 모두 찾았을 때만 표시한다.
      if (row.pairTerms) {
        const pair = row.prefix.reduce((text, prefix) => text.replace(prefix, ""), q);
        if (pair && row.pairTerms[cho].includes("|" + pair + "|")) {
          hits.push({ row, score: 12 });
          continue;
        }
      }
      if (row.otherPair && !matchesBoth(row, words)) continue;
      let score = title === q ? 12 : alias.includes("|" + q + "|") ? (start.includes(row) ? 11 : 10) :
        title.startsWith(q) ? 9 : title.includes(q) ? 8 : inAlias(row, q) ? 6 : 0;
      if (row.short && row.short[cho] === q) score = Math.max(score, 11);
      if (sub && row.subclass === sub) score = Math.max(score, 10);
      if (!score && words.length > 1 && words.every(w => includes(row.title, w) || inAlias(row, w))) {
        score = words.some(w => includes(row.title, w)) ? 5 : 3;
      }
      if (score) hits.push({ row, score });
      else if (row.versions) {
        // 출시 시즌과 원소·기원 속성 모두 한 버전 안에 있는 경우에만 그 버전으로 연다.
        const match = row.versions.find(v => words.length && (!v.absent || !q.includes(v.absent) || q.includes("없음")) &&
          words.every(w => includes(v.title, w) || includes(v.other, w)));
        if (match) hits.push({ row: match, score: words.some(w => includes(row.title, w)) ? 5 : 3 });
      }
    }
    hits.sort((a, b) => b.score - a.score || (a.row.pickOrder ?? 1000) - (b.row.pickOrder ?? 1000));
    return hits.map(h => h.row);
  }
  // 이름과 꼬리표에 없는 낱말로 걸린 줄은 무엇 때문에 나왔는지 함께 보여 준다.
  // 정신 조합은 이름에 두 정신이 이미 나오고, 장비 번호는 보여 줘도 알아볼 수 없다.
  function reason(row, text) {
    if (!row.aliases || row.pairTerms) return "";
    const hit = (name, word) => name && !/^\d+$/.test(name) &&
      inAlias({ other: searchable(name), heads: row.heads && heads([name]) }, word);
    const rest = terms(text).filter(word => !hit(row.name, word) && !hit(row.tag, word));
    if (!rest.length) return "";
    // 영문 이름은 검색만 되고 화면에는 내지 않는다.
    const shown = row.aliases.filter(name => /[가-힣]/.test(name));
    return shown.find(name => rest.every(word => hit(name, word))) ||
      [...new Set(rest.map(word => shown.find(name => hit(name, word))).filter(Boolean))].join(" · ");
  }
  function link(row, text = "") {
    const a = document.createElement("a");
    a.href = row.href;
    const tag = document.createElement("span");
    tag.textContent = row.tag;
    a.append(tag, row.name);
    const note = row.detail || reason(row, text);
    if (note) {
      const item = document.createElement("strong");
      const detail = document.createElement("small");
      detail.textContent = note;
      item.append(row.name, detail);
      a.replaceChildren(tag, item);
    }
    return a;
  }
  // 색인에는 이름과 꼬리표만 있다. 프레임·획득처처럼 도감에서만 찾을 수 있는 낱말은 그쪽으로 넘긴다.
  function dexLinks(q, scope = "전체") {
    return [["weapons", "무기·퍽 도감", ["전체", "무기", "퍽"]], ["exotic-armor", "경이 방어구", ["전체", "방어구"]]]
      .filter(x => x[2].includes(scope))
      .map(([folder, label]) => link({ name: "‘" + q + "’ " + label + "에서 찾기", tag: "도감",
        href: base + folder + "/?q=" + encodeURIComponent(q) }));
  }
  function arrows(e, field, results) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
        (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    const list = [field, ...results.querySelectorAll("a,button")];
    const i = list.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus();
  }

  let scope;
  let matches;
  let shown;
  function open(dialog, filter) {
    const field = document.getElementById("site-q");
    const group = document.getElementById("site-scopes");
    const results = document.getElementById("site-results");
    const status = document.getElementById("site-status");
    scope = scopes.includes(filter) ? filter : scopes[0];
    function more() {
      const next = matches.slice(shown, shown + 24);
      const links = next.map(row => link(row, field.value));
      const first = shown === 0;
      shown += next.length;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "더 보기 (" + shown + " / " + matches.length + ")";
      button.onclick = more;
      results.querySelector("button")?.remove();
      results.append(...links);
      if (shown < matches.length) results.append(button);
      if (!first) links[0]?.focus();
    }
    function render() {
      for (const button of group.children) button.setAttribute("aria-pressed", button.textContent === scope);
      matches = find(field.value, scope);
      shown = 0;
      results.replaceChildren();
      results.scrollTop = 0;
      status.textContent = !norm(field.value) && scope === "전체" ? "바로가기" :
        matches.length ? scope + " " + matches.length + "개" :
        scope === "즐겨찾기" && !field.value ? "공략이나 장비의 별을 눌러 즐겨찾기를 추가하세요." :
        "일치하는 항목이 없습니다. 검색어나 범위를 바꿔 보세요.";
      more();
      if (!matches.length && norm(field.value)) results.append(...dexLinks(field.value.trim(), scope));
    }
    if (!group.children.length) {
      for (const label of scopes) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.onclick = () => { scope = label; render(); };
        group.append(button);
      }
      field.addEventListener("input", render);
      dialog.addEventListener("keydown", e => {
        if (e.isComposing) return;
        if (e.key === "Enter" && e.target === field) {
          e.preventDefault();
          if (norm(field.value)) results.querySelector("a")?.click();
        } else arrows(e, field, results);
      });
      results.addEventListener("click", e => {
        if (e.target.closest("a") && !e.ctrlKey && !e.metaKey && !e.shiftKey) dialog.close();
      });
      window.addEventListener("d2-bookmarks", () => {
        if (dialog.open && scope === "즐겨찾기") render();
      });
    }
    render();
  }

  function attachHub() {
    const field = document.getElementById("dex-q");
    const form = field.form;
    const results = document.getElementById("matches");
    const status = document.getElementById("search-status");
    const full = form.querySelector("button[type=submit]");
    full.type = "button";
    full.setAttribute("aria-haspopup", "dialog");
    full.title = "통합 검색 열기 (Alt + /)";
    full.lastChild.textContent = "통합 검색";
    full.onclick = () => openSearch(field.value);
    let announce;
    function hide() {
      clearTimeout(announce);
      results.hidden = true;
      status.textContent = "";
    }
    function search() {
      results.replaceChildren();
      if (!norm(field.value)) return hide();
      const q = field.value.trim();
      const hits = find(q);
      results.append(...hits.slice(0, 9).map(row => link(row, q)));
      const message = hits.length ? "검색 결과 " + hits.length + "개" : "일치하는 이름이 없습니다.";
      if (!hits.length) results.textContent = message;
      let more;
      if (hits.length > 9) {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-haspopup", "dialog");
        button.textContent = message + " 모두 보기";
        button.onclick = () => {
          field.focus({ preventScroll: true });
          openSearch(q);
        };
        more = button;
      }
      results.append(...dexLinks(q));
      if (more) results.append(more);
      results.hidden = false;
      results.scrollTop = 0;
      clearTimeout(announce);
      announce = setTimeout(() => {
        status.textContent = message + (hits.length > 9 ? ". 상위 9개 표시" : "");
      }, 220);
    }
    field.addEventListener("input", search);
    field.addEventListener("focus", search);
    form.addEventListener("submit", e => {
      e.preventDefault();
      if (!field.value.trim()) return field.focus();
      search();
      results.querySelector("a")?.click();
    });
    form.addEventListener("keydown", e => {
      if (e.isComposing || results.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        field.focus();
        hide();
      } else arrows(e, field, results);
    });
    document.addEventListener("click", e => { if (!form.contains(e.target)) hide(); });
    document.addEventListener("focusin", e => { if (!form.contains(e.target)) hide(); });
    if (field === document.activeElement && field.value) search();
  }

  window.D2Search = { open, find, bookmarks, link, attachHub };
})();
