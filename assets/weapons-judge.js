/* 내 무기 판정: DIM 무기 CSV를 읽어 남김(keep)·보류(hold)·갈기(junk)를 정한다.
   화면과 무관한 계산만 모았다. weapons.js 가 쓰고, Node 에서도 그대로 시험할 수 있다.
   기준을 바꿀 때는 GROUP·TABLE·KILLS·MIN_VOTES 만 보면 된다. */
(() => {
  "use strict";

  const GROUP = { S: "top", A: "top", B: "mid", C: "mid", D: "low", E: "low", F: "low" }; // 시트에 없으면 "none"
  // [퍽 두 칸 다 맞음, 한 칸만, 하나도 없음]
  const TABLE = {
    loose: { top: ["keep", "hold", "hold"], mid: ["keep", "hold", "junk"], low: ["hold", "junk", "junk"], none: ["hold", "junk", "junk"] },
    normal: { top: ["keep", "hold", "junk"], mid: ["keep", "junk", "junk"], low: ["hold", "junk", "junk"], none: ["hold", "junk", "junk"] },
    strict: { top: ["keep", "junk", "junk"], mid: ["hold", "junk", "junk"], low: ["junk", "junk", "junk"], none: ["junk", "junk", "junk"] },
  };
  const TAG_KO = { favorite: "즐겨찾기", keep: "유지", junk: "쓰레기", infuse: "주입", archive: "보관" }; // DIM 한국어 이름
  const KILLS = 1000; // 이만큼 처치한 무기는 아끼는 무기로 보고 갈기에서 뺀다
  const MIN_VOTES = 2; // 커뮤니티 조합은 추천 글이 이만큼 있어야 인정한다

  /* ── CSV ─────────────────────────────────────────────────── */
  const parseCsv = (text) => {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const s = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ",") {
        row.push(cell);
        cell = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && s[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else cell += c;
    }
    if (quoted) throw new FileError("파일이 중간에 끊겼습니다. DIM에서 다시 받아 주세요.");
    if (cell || row.length) rows.push([...row, cell]);
    return rows.filter((r) => r.some((x) => x !== ""));
  };
  const csvCell = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  // DIM 은 =, +, -, @ 로 시작하는 메모 앞에 ' 를 붙여 내보낸다. 되돌려 넣을 때 떼지 않으면 메모가 바뀐다.
  const plainNote = (s) => s.replace(/^'(?=[=+\-@\t\r])/, "");

  class FileError extends Error {}

  /** 파일 → 글자. 엑셀에서 한글(CP949)로 다시 저장한 파일은 메모가 깨진 채 DIM 으로 되돌아가므로 받지 않는다 */
  const decode = (buffer) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      throw new FileError("글자가 깨진 파일입니다. 엑셀에서 다시 저장한 파일은 쓸 수 없습니다. DIM에서 받은 파일을 그대로 넣어 주세요.");
    }
  };

  /** DIM CSV 글자 → 판정에 필요한 값만 담은 줄 [{id,h,n,r,tier,tag,note,cr,kills,load,eq,mw,pw,perks}] */
  const readDim = (text) => {
    const [head, ...body] = parseCsv(text);
    const at = Object.fromEntries((head || []).map((k, i) => [k.trim(), i]));
    if (!("Id" in at) || !("Hash" in at)) throw new FileError("DIM에서 받은 파일이 아닙니다. 파일 이름이 destiny-weapon.csv인지 확인해 주세요.");
    const perkAt = head.map((k, i) => (/^Perks\b/.test(k) ? i : -1)).filter((i) => i >= 0);
    if (!perkAt.length) throw new FileError("이 파일에는 퍽이 없습니다. DIM에서 받은 파일을 고치지 말고 그대로 넣어 주세요.");
    if (!("Ammo" in at)) throw new FileError("방어구나 고스트 파일로 보입니다. DIM 설정의 소지품 스프레드시트에서 ‘무기’를 눌러 받아 주세요.");
    if (!("Tag" in at) || !("Notes" in at)) throw new FileError("태그나 메모 열이 빠져 있습니다. 기존 내용을 유지하려면 DIM에서 받은 원본 파일을 넣어 주세요.");
    const rows = body
      .map((r) => {
        const get = (k) => (k in at ? (r[at[k]] || "").trim() : "");
        return {
          id: get("Id").replace(/"/g, ""),
          h: get("Hash"),
          n: get("Name"),
          r: get("Rarity"),
          tier: +get("Tier") || 0,
          tag: get("Tag").toLowerCase(),
          note: plainNote(r[at.Notes] || ""),
          cr: get("Crafted") === "crafted" ? 1 : 0,
          kills: +get("Kill Tracker") || 0,
          load: +(get("Loadouts").match(/^\d+/) || [0])[0],
          eq: /^true$/i.test(get("Equipped")) ? 1 : 0,
          mw: +get("Masterwork Tier") || 0,
          pw: +get("Power") || 0,
          perks: perkAt.map((i) => (r[i] || "").trim()).filter(Boolean),
        };
      })
      .filter((r) => /^\d+$/.test(r.id) && /^\d+$/.test(r.h));
    if (!rows.length) throw new FileError("파일에 무기가 하나도 없습니다.");
    if (rows.length !== body.length || new Set(rows.map(r => r.id)).size !== rows.length ||
        body.some(r => r.length <= Math.max(at.Notes, at.Tag))) {
      throw new FileError("무기 번호가 중복되거나 일부 항목을 읽지 못했습니다. DIM에서 받은 원본 파일 하나를 넣어 주세요.");
    }
    return rows;
  };

  /** 저장해 둔 줄이 지금 코드가 아는 모양인지 */
  const sound = (rows) =>
    Array.isArray(rows) && rows.length > 0 &&
    rows.every((r) => r && /^\d+$/.test(r.id) && /^\d+$/.test(r.h) &&
      [r.n, r.r, r.tag, r.note].every(s => typeof s === "string") &&
      Array.isArray(r.perks) && r.perks.every(p => typeof p === "string"));

  /* ── 퍽 이름 → 3번 칸·4번 칸 ─────────────────────────────── */
  const plain = (s) => s.toLowerCase().replace(/^enhanced |\s*enhanced$|\s*강화$|^강화된? /g, "").replace(/[\s:'’.,\-]/g, "");
  /** DIM 은 소켓 차례대로 적고 지금 끼운 것 뒤에 * 를 붙인다. 같은 퍽이 두 칸에 다 나오는 무기는 이 차례와 * 로 가른다. */
  const splitPerks = (names, v, D) => {
    const ids = new Map(); // 이름 → 이 무기에서 가능한 퍽 번호들 (이름이 같은 퍽이 둘 있을 수 있다)
    for (const id of new Set([...v.a, ...v.b])) {
      for (const key of new Set([plain(D.perks[id].n), plain(D.perks[id].en)])) ids.set(key, [...(ids.get(key) || []), id]);
    }
    const seq = names
      .map((raw) => ({ star: raw.endsWith("*"), ids: ids.get(plain(raw.replace(/\*$/, ""))) }))
      .filter((x) => x.ids);
    const fit = (part, pool) => part.map((x) => x.ids.find((id) => pool.includes(id)));
    let best = null;
    const tidy = (list) => [...new Set(list.filter((x) => x !== undefined))];
    for (let cut = 0; cut <= seq.length; cut++) {
      const a = fit(seq.slice(0, cut), v.a);
      const b = fit(seq.slice(cut), v.b);
      const ok = a.filter((x) => x !== undefined).length + b.filter((x) => x !== undefined).length;
      const stars = [seq.slice(0, cut), seq.slice(cut)].filter((p) => p.filter((x) => x.star).length === 1).length;
      const score = ok * 10 + stars * 3 + (a.length && b.length ? 1 : 0);
      if (!best || score > best.score) best = { score, a, b };
      // 어느 칸인지 끝내 가를 수 없는 퍽은 양쪽에 다 넣는다. 좋은 퍽을 못 보고 지나치는 것보다 낫다
      else if (score === best.score) best = { score, a: [...best.a, ...a], b: [...best.b, ...b] };
    }
    const a = tidy(best.a);
    const b = tidy(best.b);
    // 한 번 읽은 이름이 두 칸 후보에 남아 있으면 어느 쪽인지 확정할 수 없다.
    // 두 칸 모두에 실제로 붙어 같은 이름이 두 번 나오는 경우는 정상이다.
    const unsure = a.filter((id) => b.includes(id) && seq.filter((x) => x.ids.includes(id)).length < 2);
    return { a, b, unsure };
  };

  /* ── 무기 하나 ───────────────────────────────────────────── */
  const pairVotes = (J, v, mode, a, b) => {
    const list = (J.c[v.h] && J.c[v.h][mode]) || [];
    const out = [];
    for (let i = 0; i < list.length; i += 3) if (list[i + 2] >= MIN_VOTES && a.includes(list[i]) && b.includes(list[i + 1])) out.push(list.slice(i, i + 3));
    return out.sort((x, y) => y[2] - x[2]);
  };
  const look = (row, byHash, D, J) => {
    const hit = byHash.get(J.h[row.h] || row.h);
    if (!hit) return { row, kind: { legendary: "unknown", exotic: "exotic" }[row.r.toLowerCase()] || "other" };
    const [w, vi] = hit;
    if (w.x) return { row, w, kind: "exotic" };
    const v = w.v[vi];
    // 복각판은 같은 이름이어도 퍽과 등급이 다르다. 같은 버전의 시트와 DIM 기록만 대조한다.
    const rec = v.rec || null;
    const { a, b, unsure } = splitPerks(row.perks, v, D);
    const ra = a.filter((id) => rec && (rec.a || []).includes(id));
    const rb = b.filter((id) => rec && (rec.b || []).includes(id));
    const pve = pairVotes(J, v, "e", a, b);
    const pvp = pairVotes(J, v, "v", a, b);
    const level = (ra.length && rb.length) || pve.length ? 2 : ra.length || rb.length ? 1 : 0;
    // 이 버전에서 나올 수 있는 퍽 가운데 추천 조합이 하나라도 있는지. 없으면 어떤 퍽이 나와도 판정할 근거가 없다
    const known = Boolean(rec && ["a", "b"].every((k) => (rec[k] || []).some((id) => v[k].includes(id)))) || pairVotes(J, v, "e", v.a, v.b).length > 0;
    const kind = v.fixed ? "fixed" : unsure.length ? "ambiguous" : a.length && b.length ? "ok" : "unread";
    return { row, w, v, vi, rec, a, b, unsure, ra, rb, pve, pvp, level, known, up: J.u[row.h] || "", grade: rec ? rec.g : "", kind };
  };

  /* ── 전체 판정 ───────────────────────────────────────────── */
  const name = (D, id) => D.perks[id].n;
  /** opt: { level: loose|normal|strict, pvp: PvP 조합도 챙길지, manual: {무기 Id: 직접 정한 판정} }
      결과마다 call(판정), why(이유 문장), mark(목록에 붙는 짧은 이유), mates(같은 무기들)를 단다 */
  const judge = (rows, byHash, D, J, opt) => {
    const manual = opt.manual || {};
    const items = rows.map((r) => look(r, byHash, D, J));
    const same = new Map(); // 같은 무기끼리
    for (const x of items) if (x.kind === "ok" && x.known) {
      const key = `${x.w.en}|${x.v.el}|${x.v.f}`;
      x.mates = same.get(key) || [];
      x.mates.push(x);
      same.set(key, x.mates);
    }
    // 쓸모: 추천 퍽과 추천 조합의 모음. 이 모음이 통째로 다른 것에 들어 있으면 하위호환이다.
    const worth = (x) => {
      x.worth = new Set([...x.ra.map((i) => `a${i}`), ...x.rb.map((i) => `b${i}`), ...x.pve.map((p) => `e${p[0]}-${p[1]}`),
        ...(opt.pvp ? x.pvp.map((p) => `v${p[0]}-${p[1]}`) : [])]);
    };
    items.forEach((x) => x.mates && worth(x));
    const rank = (x) => [x.worth.size, x.row.tier, x.up ? 1 : 0, x.row.mw, x.row.cr, x.row.load, x.row.kills, x.row.pw];
    const ahead = (x, y) => {
      const p = rank(x);
      const q = rank(y);
      for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] > q[i];
      return BigInt(x.row.id) > BigInt(y.row.id);
    };
    // DIM 에서 이미 갈기로 한 무기(쓰레기·주입)는 남는다고 볼 수 없으니 비교 상대로 치지 않는다
    const leaving = (y) => manual[y.row.id] === "junk" || (!manual[y.row.id] && (y.row.tag === "junk" || y.row.tag === "infuse"));
    const ORDER = { junk: 0, hold: 1, keep: 2 };
    const covers = (y, x) =>
      y !== x && !leaving(y) && ORDER[y.call] >= ORDER[x.call] && y.row.tier >= x.row.tier && Boolean(y.up) >= Boolean(x.up) && [...x.worth].every((k) => y.worth.has(k)) && ahead(y, x);

    const table = TABLE[opt.level] || TABLE.normal;
    for (const x of items) {
      const saved = x.row.tag === "favorite" || x.row.tag === "keep";
      const skip = (mark, why) => Object.assign(x, { call: saved ? "keep" : "hold", why, mark });
      if (x.kind === "unknown") skip("도감에 없음", "도감에 없는 무기라 판정하지 못함");
      if (x.kind === "fixed") skip("고정 퍽", "고정 퍽을 직접 바꿔 쓸 수 있어 무작위 조합과 중복 판정에서 제외함");
      if (x.kind === "ambiguous") skip("칸 확인 필요", `파일만으로는 ${x.unsure.map(i => name(D, i)).join("·")} 퍽이 3번과 4번 중 어느 칸인지 구별할 수 없어 두 칸에 표시함. 게임에서 확인하세요.`);
      if (x.kind === "unread") skip("퍽 못 읽음", "퍽을 읽지 못해 판정하지 못함");
      if (x.kind !== "ok") continue;
      const g = GROUP[x.grade] || "none";
      let call = table[g][2 - x.level];
      const best = x.ra.length && x.rb.length ? [x.ra.slice().sort((p, q) => x.rec.a.indexOf(p) - x.rec.a.indexOf(q))[0], x.rb.slice().sort((p, q) => x.rec.b.indexOf(p) - x.rec.b.indexOf(q))[0]] : x.pve[0];
      const label = x.grade ? `${x.grade}등급 무기` : "이 버전은 등급 자료가 없음";
      if (x.level === 2) x.why = `추천 조합: ${name(D, best[0])} + ${name(D, best[1])}`;
      else if (x.level === 1) x.why = `${x.ra.length ? "3번" : "4번"} 칸만 추천 퍽: ${name(D, (x.ra.length ? x.ra : x.rb)[0])}`;
      else x.why = "추천 퍽이 하나도 없음";
      x.why += `. ${label}`;
      x.mark = ["추천 없음", "한 칸만", "추천 조합"][x.level];

      if (!x.known) {
        call = "hold";
        x.why = `이 버전은 추천 자료가 부족해 판정하지 못함. ${label}`;
        x.mark = "자료 부족";
      }
      if (x.pvp.length && call === "junk") {
        const pair = `${name(D, x.pvp[0][0])} + ${name(D, x.pvp[0][1])}`;
        if (opt.pvp) Object.assign(x, { why: `PvP 추천 조합: ${pair}`, mark: "PvP 조합" });
        else Object.assign(x, { why: `${x.why}. 다만 PvP에서는 추천 조합임: ${pair}`, pvpOnly: true });
        call = opt.pvp ? "hold" : call;
      }
      x.call = call;
    }
    // 중복과 보호는 모든 무기의 첫 판정이 나온 뒤에 본다
    const first = new Map(items.map((x) => [x, x.worth?.size && x.call !== "junk" ? x.mates.filter((y) => covers(y, x)).sort((p, q) => (ahead(p, q) ? -1 : 1))[0] : null]));
    for (const x of items) {
      if (x.kind !== "ok") continue;
      let { call } = x;
      const better = first.get(x);
      if (better) {
        call = "junk";
        x.better = better;
        x.mark = "중복";
        x.why = `같은 무기 중 더 나은 것이 있음: ${better.a.map((i) => name(D, i)).join("·")} / ${better.b.map((i) => name(D, i)).join("·")}`;
      }
      // 손때 묻은 무기는 자동으로 갈기에 넣지 않는다
      const { tag, load, cr, eq, kills } = x.row;
      const guard =
        tag === "favorite" || tag === "keep" ? ["keep", `DIM에서 ${TAG_KO[tag]} 태그를 달아 둠`, TAG_KO[tag]]
        : load ? ["hold", `로드아웃 ${load}개에서 쓰는 중`, "로드아웃"]
        : eq ? ["hold", "지금 장착 중", "장착 중"]
        : cr ? ["hold", "제작하거나 강화한 무기", "제작·강화"]
        : kills >= KILLS ? ["hold", `${kills.toLocaleString("ko")}번 처치한 무기`, "많이 씀"]
        : tag === "archive" || tag === "infuse" ? ["hold", `DIM에서 ${TAG_KO[tag]} 태그를 달아 둠`, TAG_KO[tag]]
        : null;
      if (guard && (call === "junk" || (guard[0] === "keep" && call === "hold"))) {
        call = guard[0];
        x.why = `${guard[1]}. (${x.why})`;
        x.mark = guard[2];
      }
      x.call = call;
      if (tag === "junk" && call !== "junk" && !manual[x.row.id]) x.mark = "DIM 쓰레기";
    }
    return items;
  };

  /* ── DIM 에 되돌릴 파일 ──────────────────────────────────── */
  /** 자동 판정은 태그가 없는 무기에만, 직접 정한 판정은 태그가 있어도 옮긴다. keepToo 가 꺼져 있으면 갈기만 옮긴다 */
  const finalTag = (x, mine, keepToo) => {
    const call = mine || x.call;
    const was = x.row.tag;
    if (was && !mine) return was;
    if (call === "junk") return "junk";
    if (call === "keep" && (keepToo || was === "junk")) return was === "favorite" ? was : "keep";
    return was === "junk" ? "" : was;
  };
  /** 파일에 있던 태그와 달라진 무기. sent(전에 태그 파일로 내보낸 무기 → 태그)에 있으면 판정을 되돌렸어도 넣어, DIM 에 붙은 것을 바로잡는다.
      메모는 파일에 있던 그대로 되돌려 넣는다 (DIM 이 태그와 메모를 함께 덮어쓰기 때문). */
  const changes = (items, manual, keepToo, sent = {}) =>
    items
      .filter((x) => x.call)
      .map((x) => ({ x, tag: finalTag(x, manual[x.row.id], keepToo) }))
      .filter(({ x, tag }) => tag !== x.row.tag || x.row.id in sent);
  /** 새 파일을 넣을 때 이어 갈 직접 판정. 그사이 DIM 에서 태그를 다르게 바꾼 무기는 DIM 쪽이 최신이므로 버린다 */
  const carryOver = (old, rows) => {
    const AGREE = { junk: ["junk"], keep: ["keep", "favorite"], hold: ["", "archive", "infuse"] };
    const before = new Map(old.rows.map((r) => [r.id, r.tag]));
    const out = {};
    for (const { id, tag } of rows) {
      const call = (old.manual || {})[id];
      const touched = tag !== before.get(id) && tag !== (old.sent || {})[id];
      if (AGREE[call] && (!touched || AGREE[call].includes(tag))) out[id] = call;
    }
    return out;
  };
  const toCsv = (list) =>
    ["Name,Hash,Id,Tag,Notes", ...list.map(({ x, tag }) => [x.row.n, x.row.h, `"${x.row.id}"`, tag, x.row.note].map(csvCell).join(","))].join("\r\n") + "\r\n";

  /* ── 예시 무기함 ─────────────────────────────────────────── */
  /** 실제 무기에서 퍽을 골라 만든 가짜 무기함. DIM 파일과 같은 글자로 만들어 같은 길을 타게 한다. */
  const demoCsv = (D) => {
    let seed = 20261217;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const one = (list) => list[Math.floor(rnd() * list.length)];
    const pool = D.weapons.filter((w) => !w.x && w.v[0].rec && w.v[0].a.length > 4 && w.v[0].b.length > 4);
    const lines = [["Name", "Hash", "Id", "Tag", "Rarity", "Tier", "Ammo", "Power", "Equipped", "Masterwork Tier", "Crafted", "Kill Tracker", "Loadouts", "Notes", "Perks 0", "Perks 1"]];
    let id = 6917529000000000000n;
    for (let i = 0; i < 26; i++) {
      const w = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      const v = w.v[0];
      for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) {
        const good = rnd();
        const a = good < 0.45 ? one(v.rec.a || v.a) : one(v.a);
        const b = good < 0.3 ? one(v.rec.b || v.b) : one(v.b);
        id += BigInt(1 + Math.floor(rnd() * 9999));
        const extra = rnd();
        lines.push([w.n, v.h, `"${id}"`, extra > 0.96 ? "favorite" : "", "Legendary", 1 + Math.floor(rnd() * 5), "special", 500, "false", one([0, 0, 5, 10]), "false",
          extra < 0.05 ? 2412 : Math.floor(rnd() * 300), extra > 0.9 && extra < 0.95 ? "00002:레이드,솔로" : "", "", `${D.perks[a].n}*`, `${D.perks[b].n}*`]);
      }
    }
    return lines.map((l) => l.map((c) => csvCell(String(c))).join(",")).join("\r\n");
  };

  const api = { readDim, decode, sound, judge, changes, carryOver, toCsv, demoCsv, parseCsv, splitPerks, FileError, TABLE, TAG_KO, KILLS };
  if (typeof module !== "undefined") module.exports = api;
  else window.D2Judge = api;
})();
