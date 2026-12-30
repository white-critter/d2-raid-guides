"""빌드 목록 자료(builds/data.js)를 만든다.

  python -I tools/build_builds.py                 tools/builds/*.json 을 모두 읽어 생성
  python -I tools/build_builds.py --check 파일    그 파일의 이름·조합이 맞는지만 검사

빌드 내용은 tools/builds/{titan,hunter,warlock}.json 에 한국어 정식 명칭으로 적고,
여기서 번지 매니페스트와 맞춰 본다. 이름이 틀리거나, 다른 직업의 상이거나, 조각이 칸보다 많거나,
무기에 나오지 않는 퍽이면 멈춘다. 매니페스트는 build_weapons.py·build_armor.py 가 받아 둔 것을 쓴다.
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "manifest", "weapons")
CLASSES = ["타이탄", "헌터", "워록"]
CLS_EN = ["titan", "hunter", "warlock"]
ELEMENTS = {"전기": "arc", "태양": "solar", "공허": "void", "시공": "stasis", "초월": "strand", "프리즘": "prism"}
USES = ["로밍", "레이드", "보스 딜", "고난도", "PvP"]
STATS = ["무기", "생명력", "직업", "수류탄", "궁극기", "근접 공격"]
PARTS = [("머리", "head"), ("팔", "arms"), ("가슴", "chest"), ("다리", "legs"), ("직업", "class_item")]
SLOTS = [1498876634, 2465295065, 953998645]  # 물리·원소·중화기 칸
ABIL = ["class_abilities", "movement", "melee", "grenades"]


def load(name):
    with open(os.path.join(CACHE, name), encoding="utf-8") as fh:
        return json.load(fh)


ITEM, ITEM_EN, PERK = load("ko_InventoryItem.json"), load("en_InventoryItem.json"), load("ko_SandboxPerk.json")
SETS, PLUGSET = load("ko_EquipableItemSet.json"), load("en_PlugSet.json")


def data_js(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as fh:
        s = fh.read()
    return json.loads(s[s.index("{"):s.rindex("}") + 1])


DEX = data_js("weapons/data.js")
WEAPON = {}
for w in DEX["weapons"]:
    WEAPON.setdefault(w["n"], []).append(w)
PERK_ID = {}
for i, p in enumerate(DEX["perks"]):
    PERK_ID.setdefault(p["n"], []).append(i)

name_of = lambda d: d["displayProperties"].get("name", "")
icon_of = lambda d: (d["displayProperties"].get("icon") or "").rsplit("/", 1)[-1]


def tidy(t):
    t = re.sub("[\ue000-\uf8ff]", "", t).replace("[처치]", "[물리]" if "최고 조합" in t else "[처치]")  # 유물 설명은 물리 무기를 '처치' 아이콘으로 적음
    t = re.sub(r"(영향의 상\s*)?빛의 저편 캠페인을 완료한 후[^.]*구입하세요\.?", "", t)
    if "최고 조합" in t:
        t = re.sub(r"\]\s*\[", ", ", t)
        t = re.sub(r"최고 조합:\s*원소:\s*(.*?)\s*무기:\s*(.*)", r"잘 맞는 속성: \1. 잘 맞는 무기: \2.", t, flags=re.S)
        t = re.sub(r"\[([^\]]+)\]", r"\1", t)
    t = re.sub(r"\[([^\]]{1,12})\]\s*(?=\1)", "", t)  # "[초월] 초월 물질"처럼 아이콘 이름과 글이 겹치는 곳
    t = re.sub(r"\[(공중 움직임)\](?!\s*:)\s*", r"\1: ", t)  # 다른 조작 표시는 원문에 쌍점이 있다
    t = re.sub(r"\[(보호막 관통|비틀거리게 하기|분열)\]\s*", "", t)  # 용사 아이콘. 바로 뒤에 용사 이름이 따로 적혀 있다
    t = re.sub(r"\[([^\]]{1,12})\]", r"\1 ", t)
    t = re.sub(r"\s+([:.,])", r"\1", re.sub(r"\s+", " ", t)).strip()
    return re.sub(r" +([▲▼])", "\u00a0\\1", t)


def perk_text(t):
    """무기 도감에서 온 퍽 설명. 줄바꿈은 도감 그대로 두고 아이콘 자리 표시([시공] 등)만 상·조각 설명처럼 푼다."""
    t = re.sub(r"\[([^\]]{1,12})\]\s*(?=\1)", "", t)
    t = re.sub(r"\[([^\]]{1,12})\][ \t]*(?=[:.,])", r"\1", t)
    return re.sub(r"\[([^\]]{1,12})\][ \t]*", r"\1 ", t)


def text_of(d):
    """게임 설명. 상·조각·개조 부품은 설명이 딸린 특성 쪽에, 경이 방어구는 고유 특성 소켓에 있다."""
    if d.get("itemType") == 2:
        own = [ITEM[str(e["singleInitialItemHash"])] for e in d["sockets"]["socketEntries"] if str(e.get("singleInitialItemHash")) in ITEM]
        own = [x for x in own if (x.get("plug") or {}).get("plugCategoryIdentifier") == "intrinsics" and name_of(x)]
        if len(own) != 1:
            return "경이 특성 두 개가 조합되어 나오는 직업 아이템입니다."
        return f"{name_of(own[0])}: {text_of(own[0])}"
    out = [d["displayProperties"].get("description", "")]
    if not (out[0] and (d.get("plug") or {}).get("plugCategoryIdentifier") == "intrinsics"):  # 고유 특성의 딸린 설명은 같은 말을 줄인 것
        for p in d.get("perks", []):
            out.append(PERK.get(str(p["perkHash"]), {}).get("displayProperties", {}).get("description", ""))
    seen = []
    for t in map(tidy, out):
        if t and t not in seen and not t.startswith(("능력이 아직", "이 개조 부품")):
            seen.append(t)
    return " ".join(seen)


# 하위직업: 직업×속성 → 아이템과 소켓별 부품
SUB = {}
for h, d in ITEM.items():
    if d.get("itemType") != 16 or d.get("classType") not in (0, 1, 2) or not d.get("sockets"):
        continue
    plugs = []
    for e in d["sockets"]["socketEntries"]:
        ps = PLUGSET.get(str(e.get("reusablePlugSetHash")), {}).get("reusablePlugItems") or e.get("reusablePlugItems") or []
        hs = [str(p["plugItemHash"]) for p in ps]
        if not hs and e.get("singleInitialItemHash"):
            hs = [str(e["singleInitialItemHash"])]
        plugs.append([x for x in hs if x in ITEM])
    cat = next((ITEM[x]["plug"]["plugCategoryIdentifier"] for p in plugs for x in p if ".movement" in ITEM[x]["plug"]["plugCategoryIdentifier"]), "")
    if cat:
        SUB[(d["classType"], cat.split(".")[1])] = (h, plugs)

MOD = {}
for h, d in ITEM.items():
    c = (d.get("plug") or {}).get("plugCategoryIdentifier", "")
    for ko, en in PARTS:
        if c == "enhancements.v2_" + en and "유물" not in d.get("itemTypeDisplayName", "") and "폐기" not in d.get("itemTypeDisplayName", ""):
            cost = ((d["plug"].get("energyCost") or {}).get("energyCost") or 0)
            MOD.setdefault((ko, name_of(d)), []).append((cost, h))
SPIRIT = {name_of(d): h for h, d in ITEM.items() if (d.get("plug") or {}).get("plugCategoryIdentifier") == "intrinsics"
          and ITEM_EN[h]["displayProperties"].get("name", "").startswith("Spirit of") and "정신" in name_of(d)}
EXARMOR = {}
for h, d in ITEM.items():
    if d.get("itemType") == 2 and d["inventory"].get("tierType") == 6 and name_of(d):
        EXARMOR.setdefault(name_of(d), []).append((bool(d.get("collectibleHash")), d.get("index", 0), h))
ARTIFACT = {}
for h, d in ITEM.items():
    if d["inventory"].get("bucketTypeHash") == 1506418338 and name_of(d) and len((d.get("sockets") or {}).get("socketEntries", [])) >= 7:
        ARTIFACT[name_of(d)] = (h, [[str(p["plugItemHash"]) for p in PLUGSET.get(str(e.get("reusablePlugSetHash")), {}).get("reusablePlugItems", [])] for e in d["sockets"]["socketEntries"]])
SET = {s["displayProperties"]["name"]: h for h, s in SETS.items()}


def page_data(path):
    """먼저 만든 도감 자료(window.X=…;)를 읽는다."""
    text = open(os.path.join(ROOT, path), encoding="utf-8").read()
    return json.loads(text[text.index("=") + 1:].strip().rstrip(";"))


# 세트 조각 그림(직업별 머리·팔·가슴·다리·직업 아이템)과 경이 방어구가 차지하는 부위
SET_LOOK = {str(s["h"]): s["i"] for s in page_data("armor/data.js")["sets"]}
EXO_SLOT = {a["n"]: a["s"] for a in page_data("exotic-armor/data.js")["items"]}
for n in list(SET):
    SET.setdefault(re.sub(r"\s*세트$", "", n), SET[n])


class Bad(Exception):
    pass


items = {}


def use(h):
    d = ITEM[str(h)]
    items.setdefault(str(h), [name_of(d), icon_of(d), text_of(d)])
    return int(h)


def similar(name, pool):
    import difflib
    return ", ".join(difflib.get_close_matches(name, list(pool), 4, 0.45)) or "비슷한 이름 없음"


def pick(plugs, name, what):
    hit = [h for h in plugs if name_of(ITEM[h]) == name]
    if not hit:
        raise Bad(f"{what} '{name}' 없음 → {similar(name, {name_of(ITEM[h]) for h in plugs})}")
    return hit[0]


def sock(plugs, word):
    return [(i, p) for i, p in enumerate(plugs) if any(word in ITEM[x]["plug"]["plugCategoryIdentifier"] for x in p)]


def perk_ids(w, names):
    """무기 어느 버전에든 나오는 퍽인지 본다. 경이 무기는 고유 특성 이름으로."""
    if w.get("x"):
        for n in names:
            raise Bad(f"경이 무기 '{w['n']}' 에는 퍽을 적지 않음: {n}")
        return []
    pool = {i for v in w["v"] for i in v.get("a", []) + v.get("b", []) + v.get("o", [])}
    out = []
    for n in names:
        hit = [i for i in PERK_ID.get(n, []) if i in pool]
        if not hit:
            raise Bad(f"무기 '{w['n']}' 에 나오지 않는 퍽 '{n}' → {similar(n, {DEX['perks'][i]['n'] for i in pool})}")
        out.append(hit[0])
    return out


def build(b):
    errs = []

    def tryto(fn):
        try:
            return fn()
        except Bad as e:
            errs.append(str(e))

    c = CLASSES.index(b["class"])
    el = ELEMENTS[b["sub"]]
    sub, plugs = SUB[(c, el)]
    out = {"id": b["id"], "n": b["name"], "al": b.get("alias", []), "c": c, "el": el, "use": b["use"], "one": b["one"],
           "good": b.get("good", ""), "bad": b.get("bad", ""), "loop": b["loop"], "note": b.get("note", ""),
           "dt": b.get("doubt", "")}  # 글·그림만으로 확정하지 못해 짐작이 섞인 칸. 화면에 그대로 밝힌다
    for u in b["use"]:
        if u not in USES:
            errs.append(f"쓰임 '{u}' 는 {USES} 중에서")
    sup = [x for _, p in sock(plugs, ".supers") for x in p]
    if el == "stasis" and not sup:
        sup = [h for h, d in ITEM.items() if (d.get("plug") or {}).get("plugCategoryIdentifier") == f"{CLS_EN[c]}.stasis.supers"]
    if b.get("super"):
        out["sup"] = tryto(lambda: use(pick(sup, b["super"], "궁극기")))
    out["ab"] = []
    for word, n in zip(ABIL, b.get("abil", [])):
        pool = [x for _, p in sock(plugs, "." + word) for x in p]
        out["ab"].append(tryto(lambda: use(pick(pool, n, "능력"))) if n else 0)
    asp = [p for _, p in sock(plugs, ".totems" if el == "stasis" else ".aspects")][0]
    out["as"] = [tryto(lambda n=n: use(pick(asp, n, "상"))) for n in b["aspects"]]
    frg = [p for _, p in sock(plugs, ".trinkets" if el == "stasis" else ".fragments")][0]
    out["fr"] = [tryto(lambda n=n: use(pick(frg, n, "조각"))) for n in b["frags"]]
    room = sum((ITEM[str(h)]["plug"].get("energyCapacity") or {}).get("capacityValue", 0) for h in out["as"] if h)
    out["room"] = room
    if len(out["as"]) != 2 or len(set(out["as"])) != 2:
        errs.append("상은 서로 다른 2개여야 함")
    if len(out["fr"]) > room or len(set(out["fr"])) != len(out["fr"]):
        errs.append(f"조각 {len(out['fr'])}개: 칸은 {room}개, 겹치면 안 됨")

    out["ex"] = []
    for x in b["exotic"]:
        n = x["n"]
        hs = [t for t in EXARMOR.get(n, []) if ITEM[t[2]].get("classType") == c]
        if not hs:
            errs.append(f"경이 방어구 '{n}' 없음 → {similar(n, [k for k, v in EXARMOR.items() if ITEM[v[0][2]].get('classType') == c])}")
            continue
        e = {"h": use(max(hs)[2]), "w": x.get("note", "")}
        if x.get("spirits"):
            e["sp"] = []
            for s in x["spirits"]:
                if s not in SPIRIT:
                    errs.append(f"경이 직업 아이템 특성 '{s}' 없음 → {similar(s, SPIRIT)}")
                else:
                    e["sp"].append(use(SPIRIT[s]))
        out["ex"].append(e)

    out["set"] = []
    # 첫 경이가 차지한 부위를 뺀 네 칸에 세트를 차례로 입힌다
    worn = EXO_SLOT.get(b["exotic"][0]["n"], 4) if b["exotic"] else 4
    free = [i for i in range(5) if i != worn]
    for n, cnt in b.get("sets", []):
        if n not in SET or cnt not in (2, 4):
            errs.append(f"방어구 세트 '{n}' {cnt} 없음 → {similar(n, SET)}")
        else:
            # 세트 표와 같은 이름을 쓴다. 수량 뒤에 ‘세트’를 따로 붙인다.
            label = SETS[SET[n]]["displayProperties"]["name"].removesuffix(" 세트")
            out["set"].append([int(SET[n]), cnt, label, [SET_LOOK[str(SET[n])][c][i][1] for i in free[:cnt]]])
            free = free[cnt:]
    if sum(s[1] for s in out["set"]) > 4 or len({s[0] for s in out["set"]}) != len(out["set"]):
        errs.append("경이를 제외한 네 부위에 맞는지, 중복된 세트가 있는지 확인")
    out["mods"] = []
    for (ko, _), names in zip(PARTS, b.get("mods", [])):
        row = []
        for n in names:
            hit = MOD.get((ko, n))
            if not hit:
                errs.append(f"{ko} 개조 부품 '{n}' 없음 → {similar(n, [k[1] for k in MOD if k[0] == ko])}")
            else:
                row.append(use(max(hit)[1]))
        if len(row) > 3:
            errs.append(f"{ko} 개조 부품은 3개까지")
        out["mods"].append(row)
    out["st"] = []
    for n, v in b.get("stats", []):
        if n not in STATS or not 0 < v <= 200:
            errs.append(f"능력치 '{n}' {v}")
        else:
            out["st"].append([STATS.index(n), v])

    out["w"] = []
    for x in b["weapons"]:
        ws = WEAPON.get(x["n"])
        if not ws:
            errs.append(f"무기 '{x['n']}' 없음 → {similar(x['n'], WEAPON)}")
            continue
        w = ws[0]
        v = max(w["v"], key=lambda t: t.get("i") or 0)
        pk = tryto(lambda: perk_ids(w, x.get("perks", []))) or []
        out["w"].append({"h": int(v["h"]), "n": w["n"], "ic": v["ic"], "el": v["el"], "ty": w["t"], "x": w.get("x", 0), "sl": SLOTS.index(ITEM[str(v["h"])]["inventory"]["bucketTypeHash"]),
                         "pk": [[DEX["perks"][i]["n"], DEX["perks"][i]["ic"], perk_text(DEX["perks"][i]["d"])] for i in pk], "w": x.get("note", "")})
    # 실제로 낀 무기를 칸 순서로 앞에, 대체품은 뒤에
    main = {min((i for i, w in enumerate(out["w"]) if w["sl"] == k), default=-1) for k in range(3)}
    out["w"] = [w for _, _, w in sorted(((i not in main, w["sl"], i), i, w) for i, w in enumerate(out["w"]))]
    if sum(1 for w in out["w"][:len(main - {-1})] if w["x"]) > 1:
        errs.append("경이 무기를 둘 이상 낌")
    if b.get("artifact"):
        a = b["artifact"]
        if a["n"] not in ARTIFACT:
            errs.append(f"유물 '{a['n']}' 없음 → {similar(a['n'], ARTIFACT)}")
        else:
            h, socks = ARTIFACT[a["n"]]
            so, left = {}, list(a.get("perks", []))
            for i, p in enumerate(socks):
                for n in left:
                    hit = [x for x in p if x in ITEM and name_of(ITEM[x]) == n]
                    if hit:
                        so[i] = use(hit[0])
                        left.remove(n)
                        break
            if left:
                errs.append(f"유물 '{a['n']}' 에 끼울 수 없는 특성 {left} → " + " / ".join(similar(n, {name_of(ITEM[x]) for p in socks for x in p if x in ITEM}) for n in left))
            out["art"] = {"h": use(h), "pk": so}
    out["src"] = [{"no": s["no"], "d": s.get("diff", "")} for s in b["src"]]
    for k, lim in (("one", 46), ("good", 60), ("bad", 60)):
        if len(b.get(k, "")) > lim:
            errs.append(f"{k} 는 {lim}자까지 (지금 {len(b[k])}자)")
    for s in b["loop"]:
        if len(s) > 60:
            errs.append(f"순서 한 줄은 60자까지 (지금 {len(s)}자): {s}")
    return out, errs


def run(paths):
    builds, bad, ids = [], 0, set()
    for path in paths:
        with open(path, encoding="utf-8") as fh:
            rows = json.load(fh)
        for b in rows:
            try:
                out, errs = build(b)
            except (KeyError, ValueError, IndexError) as e:
                out, errs = None, [f"항목이 빠졌거나 형식이 다름: {type(e).__name__} {e}"]
            if b.get("id") in ids:
                errs.append("id 겹침")
            ids.add(b.get("id"))
            for e in errs:
                print(f"✗ {b.get('id')} {b.get('name')}: {e}")
            bad += bool(errs)
            builds.append(out)
    print(f"빌드 {len(builds)}개, 문제 있는 빌드 {bad}개")
    return builds, bad


def main():
    if "--check" in sys.argv:
        _, bad = run(sys.argv[sys.argv.index("--check") + 1:])
        sys.exit(bool(bad))
    builds, bad = run([os.path.join(HERE, "builds", c + ".json") for c in CLS_EN])
    if bad:
        sys.exit("고친 뒤 다시 실행")
    with open(os.path.join(HERE, "builds", "posts.json"), encoding="utf-8") as fh:
        posts = json.load(fh)
    for b in builds:
        for s in b["src"]:
            p = posts[str(s["no"])]
            s.update(t=p["title"], by=p["nick"], at=p["date"][:10], up=int(p["rec"] or 0))
    sub = {f"{c}.{el}": [int(h), name_of(ITEM[h]), icon_of(ITEM[h]),
                         [i for w in ABIL[:2] + [".supers"] + ABIL[2:] for i, _ in sock(p, w)[:1]] if el != "stasis" else [0, 1, 2, 3, 4],
                         [i for i, _ in sock(p, ".totems" if el == "stasis" else ".aspects")],
                         [i for i, _ in sock(p, ".trinkets" if el == "stasis" else ".fragments")]] for (c, el), (h, p) in SUB.items()}
    ver = load("manifest.json")
    ver = ver.get("Response", ver)["version"]
    stat = load("ko_Stat.json")
    stats = [[h, n, icon_of(stat[str(h)])] for n, h in zip(STATS, (2996146975, 392767087, 1943323491, 1735777505, 144602215, 4244567218))]
    assert all(name_of(stat[str(h)]) == n for h, n, _ in stats)
    data = {"ver": ver, "uses": USES, "stats": stats, "sub": sub, "items": items, "builds": builds}
    with open(os.path.join(ROOT, "builds", "data.js"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("/* tools/build_builds.py 가 만든 파일. 손으로 고치지 않는다. */\nwindow.D2_BUILDS=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("builds/data.js", f"{os.path.getsize(os.path.join(ROOT, 'builds', 'data.js')):,}바이트")


if __name__ == "__main__":
    main()
