/* 세 직업의 경이 직업 아이템만 읽는다. 인게임 아이템 번호는 끝까지 문자열이다.
   판정은 필터·정렬 전에 전부 끝낸다. 화면에 없는 장비를 남길 근거로 다시 판정하지 않는다. */
(() => {
  "use strict";
  // 도감의 조합 비교에서는 CSV를 읽지 않고 실전 평가와 저장한 보유 수만 쓴다.
  const csv = () => typeof module !== "undefined" ? require("./dim-csv.js") : window.D2Csv;
  const KEY = "d2_my_class_items_v1";
  const TAGS = { favorite: "즐겨찾기", keep: "유지", junk: "쓰레기", infuse: "주입", archive: "보관", other: "알 수 없는 태그" };
  const OWNER = ["금고", "타이탄", "헌터", "워록", "위치 미상"];
  const STATS = ["Weapons", "Health", "Class", "Grenade", "Super", "Melee"];
  const STAT_LABELS = ["무기", "생명력", "직업", "수류탄", "궁극기", "근접 공격"];
  const NUMBERS = ["tier", "mw", "energy", "power"];
  const MODES = { pve: "PvE", pvp: "시련의 장" };
  const GRADES = { S: "핵심", A: "추천", B: "조건부", C: "낮음" };
  const idOK = id => typeof id === "string" && /^[1-9]\d{0,19}$/.test(id) &&
    (id.length < 20 || id <= "18446744073709551615");
  const number = s => /^\d{1,5}$/.test(s) ? Number(s) : null;
  const flag = s => /^(true|1)$/i.test(s) ? true : /^(false|0)$/i.test(s) ? false : null;
  const normalize = s => s.normalize("NFC").toLowerCase().replace(/\*$/, "").replace(/[\s'’\u200b\u2010-\u2015\-]/g, "");
  const catalog = D => new Map(D.items.filter(a => a.cols).map(a => [a.h, a]));
  const keyOf = r => [r.h, ...r.pair].join(",");
  const issueLabels = {
    missing: "두 정신을 모두 읽지 못했습니다. 한국어 또는 영어로 내보낸 방어구 파일을 확인하세요.",
    extra: "한 칸에 특성 후보가 여러 개라 어느 정신이 붙었는지 확인이 필요합니다.",
    wrong: "이 직업에 붙지 않는 정신이 있거나 장비 이름과 번호가 맞지 않습니다.",
    unknown: "도감에 없는 정신이 포함되어 있습니다. DIM에서 두 특성을 확인하세요.",
  };

  function identify(a, cells, lookup) {
    const hits = [new Set(), new Set()];
    let issue = "";
    for (const raw of cells) {
      const s = raw.trim().normalize("NFC");
      if (!s) continue;
      const id = lookup.get(normalize(s));
      if (!id) {
        if (/^spirit\s+of\b|정신\s*\*?$/i.test(s)) issue = "unknown";
        continue;
      }
      const side = a.cols.findIndex(col => col.includes(id));
      if (side < 0) issue = "wrong";
      else hits[side].add(id);
    }
    // 정확히 한 개씩일 때만 판정한다. 이름 순서, 능력치나 도감 기본값으로 추정하지 않는다.
    const pair = hits.map(set => set.size === 1 ? [...set][0] : 0);
    if (!issue && hits.some(set => set.size > 1)) issue = "extra";
    if (!issue && pair.includes(0)) issue = "missing";
    return { pair, issue };
  }

  function readDim(text, D) {
    const { parseCsv, FileError } = csv();
    const [head, ...body] = parseCsv(text);
    const headers = (head || []).map(h => h.trim().toLowerCase());
    const at = new Map(headers.map((key, i) => [key, i]));
    const perks = headers.flatMap((h, i) => /^perks?(?:\s*\d+)?$/.test(h) ? [i] : []);
    if (at.has("ammo")) throw new FileError("무기 파일입니다. DIM에서 ‘방어구’를 눌러 받은 destiny-armor.csv를 넣으세요.");
    if (!at.has("id") || !at.has("hash") || !perks.length) {
      throw new FileError("장비 번호나 특성 열이 없습니다. DIM의 소지품 스프레드시트에서 방어구 파일을 다시 받으세요.");
    }
    if (headers.length !== at.size) throw new FileError("같은 열 이름이 반복됩니다. DIM에서 받은 파일 하나만 넣으세요.");
    const lookup = new Map();
    for (const [id, spirit] of Object.entries(D.spirits)) {
      lookup.set(normalize(spirit.n), Number(id));
      lookup.set(normalize(spirit.en), Number(id));
    }
    const items = catalog(D);
    const names = new Map();
    for (const a of items.values()) for (const name of [a.n, a.en]) names.set(normalize(name), a.h);
    const ids = new Map();
    const rows = [];
    const baseCols = STATS.map(name => name.toLowerCase() + " (base)");
    const grades = ["tier", "masterwork tier", "energy capacity", "power"];
    const needed = ["tag", "notes", "locked", "equipped", "loadouts", ...grades, ...baseCols];
    const wrongFormat = () => new FileError("장비 번호가 겹치거나 파일 형식이 달라졌습니다. 엑셀에서 고치지 않은 DIM 방어구 파일을 넣으세요.");
    for (const cells of body) {
      const get = k => cells[at.get(k)]?.trim() || "";
      const h = Number(get("hash"));
      const a = items.get(h);
      const named = names.get(normalize(get("name")));
      const id = get("id").replace(/^"(\d+)"$/, "$1");
      // 같은 번호가 파일의 다른 방어구에도 있으면 DIM에서 한 개를 특정할 수 없다.
      if (ids.has(id) && (a || ids.get(id))) throw wrongFormat();
      ids.set(id, !!a);
      if (!a && !named) continue;
      if (!a || String(h) !== get("hash") || !idOK(id) || cells.length > headers.length) throw wrongFormat();
      const found = identify(a, perks.map(i => cells[i] || ""), lookup);
      const job = get("equippable").normalize("NFC").toLowerCase();
      if ((get("name") && named !== h) ||
          (job && job !== D.classes[a.c] && job !== ["titan", "hunter", "warlock"][a.c]) ||
          (get("rarity") && !/^(exotic|경이)$/i.test(get("rarity")))) found.issue = "wrong";
      const tag = get("tag").toLowerCase();
      const locked = flag(get("locked")), equipped = flag(get("equipped"));
      const load = get("loadouts");
      const owner = get("owner").split("(")[0].trim().toLowerCase();
      const location = ["vault", "titan", "hunter", "warlock"].indexOf(owner);
      const base = baseCols.map(k => number(get(k)));
      const values = grades.map(k => number(get(k)));
      const incomplete = needed.some(k => !at.has(k) || at.get(k) >= cells.length) ||
        locked === null || equipped === null || !values[3] || base.includes(null) || !base.some(Boolean) ||
        grades.some((k, i) => get(k) && values[i] === null);
      // 메모 내용, 로드아웃 이름, 다른 종류의 방어구는 보관하지 않는다.
      rows.push({
        id, h, ...found, owner: location < 0 ? 4 : location,
        tag: !tag || Object.hasOwn(TAGS, tag) ? tag : "other",
        note: !!cells[at.get("notes")], load: !!load && !/^0+(?::)?$/.test(load),
        locked, equipped, incomplete, base: base.every(n => n !== null) ? base : null,
        tier: values[0], mw: values[1], energy: values[2], power: values[3],
      });
    }
    if (!rows.length) throw new FileError("극기심·상대주의·유아론을 찾지 못했습니다. 해당 장비를 보유한 계정의 방어구 CSV인지 확인하세요.");
    return { rows, skipped: body.length - rows.length };
  }

  // 저장소와 다른 탭에서 읽은 목록도 처음부터 검증한다. 유효하지 않은 판정을 자동으로 복원하지 않는다.
  const small = n => Number.isInteger(n) && n >= 0 && n <= 99999;
  function sound(snapshot, D) {
    if (!snapshot || !Array.isArray(snapshot.rows) || !snapshot.rows.length || snapshot.rows.length > 20000 ||
        !small(snapshot.skipped) || !Number.isSafeInteger(snapshot.at) || snapshot.at <= 0 || snapshot.at > 8640000000000000 ||
        !snapshot.manual || typeof snapshot.manual !== "object" || Array.isArray(snapshot.manual)) return false;
    const items = catalog(D), ids = new Set();
    for (const r of snapshot.rows) {
      if (!r || !idOK(r.id) || ids.has(r.id) || !items.has(r.h) ||
          typeof r.issue !== "string" || (r.issue !== "" && !Object.hasOwn(issueLabels, r.issue)) ||
          typeof r.tag !== "string" || (r.tag !== "" && !Object.hasOwn(TAGS, r.tag)) ||
          !Number.isInteger(r.owner) || !OWNER[r.owner] ||
          !["load", "note", "incomplete"].every(k => typeof r[k] === "boolean") ||
          (!r.incomplete && (!r.power || !Array.isArray(r.base) || !r.base.some(Boolean))) ||
          !["locked", "equipped"].every(k => typeof r[k] === "boolean" || (r.incomplete && r[k] === null)) ||
          !NUMBERS.every(k => r[k] === null || small(r[k])) ||
          !(r.base === null || (Array.isArray(r.base) && r.base.length === 6 && r.base.every(small))) ||
          !Array.isArray(r.pair) || r.pair.length !== 2 ||
          !r.pair.every((id, i) => (r.issue && id === 0) || items.get(r.h).cols[i].includes(id))) return false;
      ids.add(r.id);
    }
    return Object.entries(snapshot.manual).every(([id, call]) => ids.has(id) && ["keep", "hold"].includes(call));
  }

  function carryOver(before, rows) {
    const old = new Map((before?.rows || []).map(r => [r.id, r]));
    const out = {};
    for (const r of rows) {
      const prev = old.get(r.id), decision = before?.manual[r.id];
      if (prev && decision && prev.tag === r.tag && prev.issue === r.issue && keyOf(prev) === keyOf(r)) out[r.id] = decision;
    }
    return out;
  }

  function owned(snapshot, D) {
    if (!sound(snapshot, D)) return null;
    const counts = new Map();
    for (const row of snapshot.rows) {
      if (row.issue) continue;
      const key = keyOf(row);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }

  function assess(row, manual) {
    const { locked, equipped, tag, note, load, issue, incomplete } = row;
    const protectedBy = [equipped && "장착 중", load && "로드아웃", locked && "잠금", tag && TAGS[tag], note && "메모"].filter(Boolean);
    const inUse = equipped || load || locked || tag === "keep" || tag === "favorite";
    const conflict = ["junk", "infuse", "other"].includes(tag);
    const forced = manual[row.id];
    // 쓰레기·주입 태그는 다음에 없어질 수 있다. 메모·보관·보류도 다른 사본을 버릴 근거로 삼지 않는다.
    const uncertain = issue || incomplete || conflict || tag === "archive" || (note && !inUse);
    const eligible = !uncertain && forced !== "hold";
    const keep = !issue && (forced === "keep" || (!forced && inUse && !conflict));
    const reason = issue ? issueLabels[issue] :
      forced ? (forced === "keep" ? "직접 남김으로 지정했습니다." : "직접 보류했습니다.") :
      conflict ? "DIM 태그를 확인하세요. 이 장비를 기준으로 다른 장비를 분해하지 않습니다." :
      inUse ? protectedBy.join(" · ") + " 상태라 보호합니다." :
      incomplete ? "보호 상태나 수치를 모두 확인할 수 없어 보류합니다." :
      protectedBy.length ? protectedBy.join(" · ") + " 표시가 있어 보류합니다." : "";
    return { row, protectedBy, forced, eligible, call: keep ? "keep" : "hold", reason };
  }

  // 표시 순서가 바뀌어도 남길 장비는 같다. 전투력·투자·기본 능력치 중 하나라도
  // 여분 쪽이 앞서거나 확인할 수 없으면 자동으로 분해를 권하지 않는다.
  function priority(x) {
    const r = x.row;
    return [x.forced === "keep", x.call === "keep", r.equipped, r.load, r.locked, r.tag === "favorite",
      r.tier, r.mw, r.energy, r.power];
  }
  function better(a, b) {
    const lhs = priority(a), rhs = priority(b);
    for (let i = 0; i < lhs.length; i++) {
      const diff = Number(rhs[i]) - Number(lhs[i]);
      if (diff) return diff;
    }
    return a.row.id.length - b.row.id.length || a.row.id.localeCompare(b.row.id);
  }
  function difference(r, retained) {
    if (r.base?.join() !== retained.base?.join()) return "기본 능력치가 다르거나 한쪽 자료가 빠졌습니다.";
    const reasons = { tier: "장비 단계", mw: "걸작 단계", energy: "에너지", power: "전투력" };
    for (const k of NUMBERS) {
      if (r[k] != null && retained[k] == null) return "남길 장비의 " + reasons[k] + " 정보를 확인하세요.";
      if (r[k] > retained[k]) return reasons[k] + " 수치가 더 높습니다. 두 장비를 비교하세요.";
    }
    return "";
  }

  // 두 활동을 모두 고려하면 한 곳에서라도 좋은 조합을 보존한다. 장비의 보호 여부와
  // 무관하게 같은 조합은 도감, 보유 목록, 비교 화면에서 모두 같은 평가를 받는다.
  function evaluate(plan, focus) {
    const rating = plan?.rating;
    const modes = Object.keys(MODES);
    if (!modes.every(k => Object.hasOwn(GRADES, rating?.[k]?.[0]) && rating[k][1])) return null;
    const rank = k => "CBAS".indexOf(rating[k][0]);
    const only = modes.includes(focus);
    const best = only ? rank(focus) : Math.max(...modes.map(rank));
    const preferred = modes.filter(k => only ? k === focus : rank(k) === best);
    const label = preferred.map(k => MODES[k]).join("·");
    const grade = "CBAS"[best];
    const other = modes.find(k => only && rank(k) > best);
    const advice = !other ? "" : rank(other) >= 2 ?
      ` ${MODES[other]}에서는 ${rating[other][0]}등급이니 그쪽도 한다면 남기세요.` :
      ` ${MODES[other]}에서 아래 조건에 맞으면 남기세요.`;
    const call = best >= 2 ? "keep" : best === 1 ? "situational" : "review";
    const reason = call === "keep" ? `${label} ${grade}등급입니다. 이 조합은 남기세요.` :
      call === "situational" && preferred.length === 2 ? "아래 두 활용법 중 하나라도 쓴다면 남기세요. 둘 다 쓰지 않으면 정리해도 됩니다." :
      call === "situational" ? `${label}에서 아래 조건에 맞으면 남기고, 그 세팅을 쓰지 않으면 정리해도 됩니다.` :
      `${label}에서 활용도가 낮습니다. 따로 쓰는 빌드가 없다면 분해를 고려하세요.`;
    return { rating, grade, rank: best, call, reason: reason + advice };
  }

  function judge(snapshot, D, { builds = {}, saved = new Set(), focus = "both" } = {}) {
    const items = catalog(D), groups = new Map();
    for (const r of snapshot.rows) {
      const a = items.get(r.h);
      const key = r.issue ? "unknown-" + r.id : keyOf(r);
      if (!groups.has(key)) {
        const match = pair => !r.issue && pair[0] === r.pair[0] && pair[1] === r.pair[1];
        const pick = a.picks.find(p => match(p.pair));
        const example = a.examples?.find(p => match(p.pair));
        const links = Object.entries(builds?.[r.h] || {}).filter(([, b]) => b.pairs.some(match));
        const value = evaluate(pick || example, focus);
        groups.set(key, { key, a, pair: r.pair, issue: r.issue, pick, example, value, links, saved: saved.has(key), members: [] });
      }
      groups.get(key).members.push(assess(r, snapshot.manual));
    }
    for (const g of groups.values()) {
      const members = g.members.sort(better);
      const anchor = members.find(x => x.eligible);
      if (!anchor) continue;
      const retained = g.saved ? "도감에 저장한 조합" : g.links.length ? "등록된 빌드에 쓰는 조합" : "";
      if (!anchor.reason) {
        if (retained || members.length > 1) {
          anchor.call = "keep";
          anchor.reason = retained ? retained + "입니다. 한 개는 남기세요." :
            "이 조합을 잃지 않도록 한 개를 남깁니다.";
        } else if (!g.value || !builds) {
          anchor.reason = "평가 또는 빌드 자료를 모두 읽을 수 없어 보류합니다.";
        } else {
          anchor.call = g.value.call;
          anchor.reason = g.value.reason;
        }
      }
      if (members.length === 1 || anchor.call !== "keep") continue;
      g.anchor = anchor;
      for (const x of members) {
        if (x === anchor || x.reason || !x.eligible) continue;
        const why = difference(x.row, anchor.row);
        x.call = why ? "hold" : "junk";
        x.reason = why || "두 정신이 같은 여분입니다.";
      }
    }
    return [...groups.values()];
  }

  // 비교는 판정이 끝난 뒤에만 한다. 한쪽 정신이 같은 다른 조합은 중복도, 분해 근거도 아니다.
  function alternatives(g, groups, focus) {
    if (g.members.length !== 1 || !g.value || g.value.rank >= 2) return [];
    const candidates = groups.filter(o => o !== g && o.a.h === g.a.h && o.value &&
      o.pair.some((id, i) => id === g.pair[i]) && o.members.some(x => x.call === "keep" && x.eligible));
    const roles = group => (group.pick || group.example).roles;
    const result = [];
    for (const mode of Object.keys(MODES)) {
      if (Object.hasOwn(MODES, focus) && focus !== mode) continue;
      const options = [];
      for (const other of candidates) {
        const grade = other.value.rating[mode][0];
        if (grade !== "S" && grade !== "A") continue;
        const shared = mode === "pvp" ? ["pvp"] :
          roles(g).filter(k => k !== "pvp" && roles(other).includes(k));
        if (shared.length) options.push({ other, mode, grade, shared });
      }
      options.sort((x, y) => Number(y.grade === "S") - Number(x.grade === "S") ||
        y.shared.length - x.shared.length || Number(y.other.saved) - Number(x.other.saved) ||
        x.other.key.localeCompare(y.other.key));
      if (options.length && !result.some(x => x.other === options[0].other)) result.push(options[0]);
    }
    return result;
  }

  // 한 개뿐인 분해 고려 장비는 상세에서 한 개씩만 확인한다. 중복 검색에는 절대 넣지 않는다.
  const guard = "is:armor is:unlocked -is:equipped -is:inloadout -is:hasnotes tag:none ";
  const itemQuery = x => (["review", "junk"].includes(x.call) ? guard : "") + "id:" + x.row.id;
  function queries(groups, call = "junk") {
    if (!["junk", "keep", "hold", "situational"].includes(call)) return [];
    const ids = groups.flatMap(g => g.members.filter(x => x.call === call).map(x => x.row.id));
    const parts = [];
    for (let i = 0; i < ids.length; i += 20) {
      const batch = ids.slice(i, i + 20);
      const terms = batch.map(id => "id:" + id).join(" or ");
      parts.push({ count: batch.length, query: (call === "junk" ? guard : "") + (batch.length > 1 ? "(" + terms + ")" : terms) });
    }
    return parts;
  }

  // 실제 파일과 똑같이 CSV 해석부터 거치는 가상 목록. 계정과 무관한 번호다.
  function demoCsv(D) {
    const { csvCell } = csv();
    const armor = D.items.filter(a => a.cols).sort((a, b) => a.c - b.c);
    const lines = [["Name", "Hash", "Id", "Tag", "Rarity", "Tier", "Power", "Energy Capacity",
      "Masterwork Tier", "Owner", "Locked", "Equipped", ...STATS.map(k => k + " (Base)"),
      "Loadouts", "Notes", "Perks 0", "Perks 1"]];
    function add(c, which, { tag = "", power = 540, mw = 0, locked = false, use = false, note = "" } = {}) {
      const a = armor[c];
      const [l, r] = typeof which === "number" ? a.picks[which].pair : which;
      const owner = use ? ["Titan", "Hunter", "Warlock"][c] + "(540)" : "Vault";
      const [, first, second] = D.spiritStats.left[l];
      const third = D.spiritStats.right[r].find(n => n !== first && n !== second);
      const base = STAT_LABELS.map(n => n === first ? 30 : n === second ? 25 : n === third ? 20 : 0);
      lines.push([a.n, a.h, '"' + (900000 + lines.length * 11) + '"', tag, "Exotic", 0, power, 10, mw, owner,
        locked, use, ...base, use ? "00001:예시" : "", note, D.spirits[l].n + "*", D.spirits[r].n + "*"]);
    }
    add(1, 0, { use: true, locked: true, mw: 5 });
    add(1, 0, { power: 510 });
    add(0, 0, { mw: 5 });
    add(0, 0);
    add(0, 0, { tag: "archive" });
    add(2, 1, { tag: "favorite", power: 530 });
    add(2, 1);
    add(1, 1, { tag: "keep" });
    add(0, 3, { note: "방벽, 지원" });
    add(2, 10);
    for (const a of armor) {
      // 직업마다 도감 추천 밖의 단독 남김·조건부·분해 고려를 하나씩 예시로 둔다.
      for (const call of ["keep", "situational", "review"]) {
        const plan = a.examples.find(p => evaluate(p)?.call === call);
        if (plan) add(a.c, plan.pair);
      }
    }
    return lines.map(cells => cells.map(s => csvCell(String(s))).join(",")).join("\r\n");
  }

  const api = { KEY, TAGS, OWNER, STATS, STAT_LABELS, MODES, GRADES, evaluate, alternatives,
    readDim, judge, sound, owned, carryOver, queries, itemQuery, demoCsv, keyOf, issueLabels };
  if (typeof module !== "undefined") module.exports = api;
  else window.D2ClassJudge = api;
})();
