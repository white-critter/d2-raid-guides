"""경이 방어구 도감을 생성한다. 매니페스트는 build_weapons.py와 공유한다.

  python -I tools/build_exotic_armor.py           도감 생성
  python -I tools/build_exotic_armor.py --check   이름·특성·수치 누락과 생성물 변경 검사

새 패치 때는 build_weapons.py --refresh 후 실행한다. 수치와 짧은 설명은
tools/exotic_armor/*.txt, 특성 이름과 게임 설명·그림은 번지 매니페스트에서 읽는다.
빌드와 퀘스트의 역방향 링크는 build_index.py에서 만든다.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE / "manifest" / "weapons"
OUT = HERE.parent / "exotic-armor" / "data.js"
CLASSES = ["타이탄", "헌터", "워록"]
USES = ["수류탄", "근접", "직업", "궁극기", "무기", "생존", "지원", "이동"]
SLOTS = ["헬멧", "건틀릿", "가슴 방어구", "다리 방어구", "직업 아이템"]
CLASS_ITEMS = ["타이탄 표식", "헌터 망토", "워록 완장"]
AEON = "enhancements.exotic.aeon_cult"
# 링크의 고정 키와 화면 이름, 자주 쓰는 검색어. 비교에는 세 직업에 모두 있는 상황을 쓴다.
SITUATIONS = {
    "boss": ["보스전", "보스", "보스 딜", "레이드 보스", "DPS"],
    "survive": ["생존", "고난도", "버티기"],
    "team": ["아군 지원", "지원", "팀 지원", "화력팀", "파티"],
    "solo": ["솔로", "혼자", "솔플"],
    "crowd": ["다수 처치", "잡몹", "광역", "적 무리"],
    "melee": ["근접전", "근접 공격", "근접"],
    "cycle": ["능력 순환", "능력 연계", "재충전"],
    "pvp": ["시련의 장", "대전", "PvP"],
}


def load(table):
    path = CACHE / (table + ".json")
    if not path.exists():
        sys.exit(f"{path.name} 없음. 먼저 python -I tools/build_weapons.py 실행")
    return json.loads(path.read_text(encoding="utf-8"))


def rows(stem, minimum):
    path = HERE / "exotic_armor" / (stem + ".txt")
    for i, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        fields = [s.strip() for s in line.split("|")]
        if len(fields) < minimum or not all(fields):
            raise ValueError(f"{path.name} {i}행 내용 누락")
        yield fields


def tags(value):
    labels = value.split(",")
    if set(labels) - set(USES) or len(set(labels)) != len(labels):
        raise ValueError(f"쓰임 확인 필요 {value}")
    return labels


def name(item):
    return item.get("displayProperties", {}).get("name", "")


def icon(item):
    prefix = "/common/destiny2_content/icons/"
    path = item["displayProperties"]["icon"]
    if not path.startswith(prefix):
        raise ValueError(f"{name(item)} 아이콘 경로 확인 필요")
    return path.removeprefix(prefix)


def description(item):
    # 아이콘 대체 텍스트의 중복과 조작 키 공백만 정리한다.
    text = item["displayProperties"]["description"]
    text = re.sub(r"\[([^\]]+)\]\s*(?=\1)", "", text)
    text = re.sub(r"\[(보호막 관통|비틀거리게 하기)\]\s*", "", text)
    text = text.replace("[공중 회피] 을(를)", "[공중 회피]를").replace(".[궁극기]", ".\n[궁극기]")
    return re.sub(r"\]\s+:", "]:", text).strip()


def source(season, collectible):
    # 운명의 경계부터 신규 장비는 캠페인 보상이다. 25시즌의 옛 잊혀진 구역 문구도 구분한다.
    if season in (27, 28):
        return "edge" if season == 27 else "renegades"
    return {
        "출처: 매우 희귀한 월드 전리품인 경이 엔그램.": "world",
        "출처: 섀도우킵 캠페인": "shadow",
        "경이 방어구 집중": "focus",
        "출처: 솔로 전문가 및 마스터 잊혀진 구역": "focus",
        "출처: 창백한 심장 탐험": "dual",
    }[collectible["sourceString"]]


def recommendations(ko, plugsets, spirits, columns):
    """추천 조합의 좌우 칸과 추천 능력의 프리즘 장착 가능 여부를 확인한다."""
    choices = [[] for _ in CLASSES]
    for item in ko.values():
        if item.get("itemType") != 16 or item.get("classType") not in range(3):
            continue
        c = item["classType"]
        if name(item) != "프리즘 " + CLASSES[c]:
            continue
        for socket in item["sockets"]["socketEntries"]:
            pool = plugsets.get(str(socket.get("reusablePlugSetHash")), {})
            plugs = pool.get("reusablePlugItems") or socket.get("reusablePlugItems") or []
            options = {name(ko.get(str(p["plugItemHash"]), {})) for p in plugs} - {""}
            if options:
                choices[c].append(options)

    ids = {p["n"]: h for h, p in spirits.items()}
    picks = [[] for _ in CLASSES]
    roles = {words[0]: key for key, words in SITUATIONS.items()}
    for job, label, left, right, kit, when, play, caution, uses in rows("recommendations", 9):
        c = CLASSES.index(job)
        pair = [ids[left], ids[right]]
        if any(h not in col for h, col in zip(pair, columns[c])):
            raise ValueError(f"{job} {label} 정신의 직업·좌우 칸 확인 필요")
        if any(r["pair"] == pair or r["n"] == label for r in picks[c]):
            raise ValueError(f"{job} 중복 추천 {label}")
        # 같은 부위의 능력 두 개를 함께 권하지 않는다. 상은 두 칸이다.
        sockets = choices[c].copy()
        abilities = [n.strip() for n in kit.split(",")]
        for ability in abilities:
            match = next((s for s in sockets if ability in s), None)
            if not match or abilities.count(ability) > 1:
                raise ValueError(f"{job} {label} 프리즘 능력·상 확인 필요 {ability}")
            sockets.remove(match)
        situations = [roles[n.strip()] for n in uses.split(",")]
        if len(set(situations)) != len(situations):
            raise ValueError(f"{job} {label} 비교 분류 중복")
        picks[c].append(dict(n=label, pair=pair, kit=abilities, when=when, play=play,
                             caution=caution, roles=situations))
    for job, group, cols in zip(CLASSES, picks, columns):
        missing = {h for col in cols for h in col} - {h for p in group for h in p["pair"]}
        if missing:
            raise ValueError(f"{job} 추천 조합에서 빠진 정신 {[spirits[h]['n'] for h in missing]}")
        for role, words in SITUATIONS.items():
            if sum(role in p["roles"] for p in group) < 2:
                raise ValueError(f"{job} {words[0]} 비교 후보가 두 가지보다 적음")
    return picks


def other_pairs(spirits, columns, picks):
    """추천 이외의 실제 조합도 상황과 운용 예를 하나씩 갖는다."""
    roles = {v[0]: k for k, v in SITUATIONS.items()}
    ids = {p["n"]: h for h, p in spirits.items()}
    remaining = [{(l, r) for l in left for r in right} - {tuple(p["pair"]) for p in group}
                 for (left, right), group in zip(columns, picks)]
    examples = [[] for _ in CLASSES]
    for job, left, right, uses, label, play in rows("pair_uses", 6):
        c = CLASSES.index(job)
        pair = (ids[left], ids[right])
        if pair not in remaining[c]:
            raise ValueError(f"{job} {left} + {right} 직업·칸·중복 확인 필요")
        remaining[c].remove(pair)
        situations = [roles[word.strip()] for word in uses.split(",")]
        if len(set(situations)) != len(situations):
            raise ValueError(f"{job} {label} 상황 중복")
        examples[c].append(dict(n=label, pair=pair, play=play, roles=situations))
    if any(remaining):
        raise ValueError(f"활용 예가 없는 정신 조합 {remaining}")
    return examples


def rate_pairs(spirits, picks, examples):
    """직업과 좌우 칸이 일치하는 조합에만 두 활동의 평가를 하나씩 붙인다."""
    ids = {p["n"]: h for h, p in spirits.items()}
    remaining = {(job, *p["pair"]): p for job, featured, other in zip(CLASSES, picks, examples)
                 for p in featured + other}
    for job, left, right, pve, pvp, why_pve, why_pvp in rows("pair_ratings", 7):
        label = f"{job} {left} + {right}"
        plan = remaining.pop((job, ids.get(left), ids.get(right)), None)
        if plan is None:
            raise ValueError(f"{label} 실전 평가의 직업·좌우 칸·중복 확인 필요")
        if {pve, pvp} - {"S", "A", "B", "C"} or why_pve == why_pvp:
            raise ValueError(f"{label} 활동별 등급과 평가 이유 확인 필요")
        if "kit" in plan and not {pve, pvp}.intersection({"S", "A"}):
            raise ValueError(f"{label} 도감 추천과 실전 평가 대조 필요")
        plan["rating"] = dict(pve=[pve, why_pve], pvp=[pvp, why_pvp])
    if remaining:
        raise ValueError(f"실전 평가가 없는 정신 조합 {list(remaining)}")


def spirit_stats(ko, spirits, columns):
    """왼쪽 특성의 투자 능력치와 유형은 번지에서, 오른쪽 우선순위는 측정표에서 읽는다."""
    names = {h: name(item) for h, item in load("ko_Stat").items()}
    archetypes = {}
    for item in ko.values():
        desc = item.get("displayProperties", {}).get("description", "")
        if "주 능력치:" in desc:
            match = re.search(r"주 능력치: (.+)\n보조 능력치: (.+)", desc)
            if match:
                archetypes[match.groups()] = name(item)
    left, right = {}, {}
    for h in {h for col, _ in columns for h in col}:
        stats = sorted(ko[str(h)]["investmentStats"], key=lambda s: -s["value"])
        pair = tuple(names[str(s["statTypeHash"])] for s in stats)
        if [s["value"] for s in stats] != [30, 25] or not archetypes.get(pair):
            raise ValueError(f'{spirits[h]["n"]} 유형 및 능력치 확인 필요 {pair}')
        left[h] = [archetypes[pair], *pair]
    valid = {stat for _, *pair in left.values() for stat in pair}
    ids = {spirits[h]["n"]: h for _, col in columns for h in col}
    for label, choices in rows("third_stats", 2):
        stats = choices.split(",")
        if not set(stats) <= valid or len(stats) != len(set(stats)):
            raise ValueError(f"{label} 3차 능력치 확인 필요 {choices}")
        right[ids.pop(label)] = stats
    if ids or len(valid) != 6 or len(left) != 18 or len(right) != 18:
        raise ValueError(f"정신 능력치 누락 {ids}")
    for one, two in columns:
        for l in one:
            for r in two:
                if not set(right[r]).difference(left[l][1:]):
                    raise ValueError(f'{spirits[l]["n"]} + {spirits[r]["n"]}에 3차 능력치 없음')
    return dict(left=left, right=right)


def build():
    manifest = load("manifest")
    version = manifest.get("Response", manifest)["version"]
    en = {h: name(v) for h, v in load("en_InventoryItem").items()}
    ko = load("ko_InventoryItem")
    collectibles = load("ko_Collectible")
    perks = load("ko_SandboxPerk")
    plugsets = load("en_PlugSet")
    seasons = load("watermark")

    def perk(h):
        p = ko[str(h)]
        return dict(n=name(p), en=en[str(h)], ic=icon(p), d=description(p))

    notes = {}
    for c, stem in enumerate(["titan", "hunter", "warlock"]):
        for n, uses, one, *tips in rows(stem, 4):
            if n in notes:
                raise ValueError(f"중복 장비 {n}")
            weapons = re.findall(r"\[\[([^\]]+)\]\]", " ".join(tips))
            tips = [re.sub(r"\[\[([^\]]+)\]\]", r"\1", s) for s in tips]
            notes[n] = dict(c=c, uses=tags(uses), one=one, tips=tips)
            if weapons:
                notes[n]["weapons"] = weapons

    # 매니페스트의 직업 아이템에는 예시 조합 하나만 남아 있다.
    # 번지의 직업별 특성 표에 맞춘 각 열을 실제 특성 정의와 모두 대조한다.
    ids = {name(p): int(h) for h, p in ko.items() if p.get("plug", {}).get("plugCategoryIdentifier") == "intrinsics"
           and en[h].startswith("Spirit of ") and "정신" in name(p)}
    spirits = {}
    columns = [[[], []] for _ in CLASSES]
    for job, side, n, uses, tip, play in rows("spirits", 6):
        h = ids.pop(n)
        spirits[h] = dict(**perk(h), uses=tags(uses), tip=tip, play=play)
        for c in (range(3) if job == "공통" else [CLASSES.index(job)]):
            columns[c][["왼쪽", "오른쪽"].index(side)].append(h)
    if ids or len(spirits) != 36 or any(len(col) != 8 for pair in columns for col in pair):
        raise ValueError(f"직업 아이템 특성 표 확인 필요 {ids}")
    picks = recommendations(ko, plugsets, spirits, columns)
    examples = other_pairs(spirits, columns, picks)
    rate_pairs(spirits, picks, examples)
    stats = spirit_stats(ko, spirits, columns)

    sects = {}
    for n, uses, *tips in rows("aeon", 3):
        sects[n] = dict(uses=tags(uses), tips=tips)
    aeon = []
    items, seen, all_names = [], set(), set()
    for h, item in ko.items():
        n = name(item)
        if not n or item.get("itemType") != 2 or item.get("inventory", {}).get("tierType") != 6:
            continue
        c = item["classType"]
        all_names.add((c, n))
        # 장식·과거 판과 구별해 수집품이 직접 가리키는 현행 번호만 남긴다.
        col = collectibles.get(str(item.get("collectibleHash")))
        if not col or col["itemHash"] != int(h):
            continue
        if (c, n) in seen or name(col) != n:
            raise ValueError(f"수집품 중복 또는 이름 불일치 {n}")
        seen.add((c, n))
        slot = item["itemTypeDisplayName"]
        s = SLOTS.index("직업 아이템" if slot == CLASS_ITEMS[c] else slot)
        season = seasons[item["iconWatermark"]]
        if item["screenshot"] != f"/common/destiny2_content/screenshots/{h}.jpg":
            raise ValueError(f"{n} 착용 이미지 경로 확인 필요")
        a = dict(h=int(h), n=n, en=en[h], c=c, s=s, slot=slot, ic=icon(item),
                 season=season, source=source(season, col))
        sockets = item["sockets"]["socketEntries"]
        intrinsic, sect = [], []
        for socket in sockets:
            plug = str(socket.get("singleInitialItemHash"))
            category = ko.get(plug, {}).get("plug", {}).get("plugCategoryIdentifier")
            if category == "intrinsics":
                intrinsic.append(int(plug))
            elif category == AEON:
                choices = plugsets[str(socket["reusablePlugSetHash"])]["reusablePlugItems"]
                sect = [p["plugItemHash"] for p in choices]
        if s == 4:
            cols = columns[c]
            if len(intrinsic) != 2 or any(k not in col for k, col in zip(intrinsic, cols)):
                raise ValueError(f"{n} 직업 아이템 예시 조합 오류")
            a.update(cols=cols, picks=picks[c], examples=examples[c],
                     one="프리즘에서 왼쪽과 오른쪽 특성을 하나씩 조합해 두 효과를 함께 씁니다.")
            options = [spirits[k] for col in cols for k in col]
        elif sect:
            if not aeon:
                for k in sect:
                    p = ko[str(k)]
                    parts = [perks[str(t["perkHash"])] for t in p["perks"]]
                    lines = [[name(d), description(d)] for d in parts if name(d) and description(d)]
                    if len(lines) != 2:
                        raise ValueError(f"{name(p)} 종파 효과 누락")
                    aeon.append(dict(h=k, **perk(k), **sects.pop(name(p)), effects=lines))
            if len(sect) != 3 or set(sect) != {p["h"] for p in aeon}:
                raise ValueError(f"{n} 종파 확인 필요")
            a.update(aeon=True, one="종파 하나를 골라 아군의 공격을 돕거나 탄약과 피해 저항을 제공합니다.")
            options = aeon
        else:
            note = notes.pop(n, None)
            if not note or note["c"] != c or len(intrinsic) != 1:
                raise ValueError(f"{n} 직업·설명·고유 특성 확인 필요")
            a.update(**note, perk=perk(intrinsic[0]))
            if not a["perk"]["d"]:
                raise ValueError(f"{n} 게임 설명 누락")
            items.append(a)
            continue
        a["uses"] = [u for u in USES if any(u in p["uses"] for p in options)]
        items.append(a)

    if seen != all_names or notes or sects:
        raise ValueError(f"수집품 누락 {all_names - seen}, 사용하지 않은 자료 {list(notes)} {list(sects)}")
    items.sort(key=lambda a: (a["c"], a["s"], a["n"]))
    return dict(ver=version, classes=CLASSES, slots=SLOTS, uses=USES, items=items, spirits=spirits,
                roles=SITUATIONS, aeon=aeon, spiritStats=stats)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    d = build()
    text = "// tools/build_exotic_armor.py\nwindow.D2_EXOTIC_ARMOR = " + json.dumps(
        d, ensure_ascii=False, separators=(",", ":")) + ";\n"
    print(d["ver"], len(d["items"]), "종", {job: sum(a["c"] == i for a in d["items"])
                                         for i, job in enumerate(CLASSES)})
    print("정신 조합 추천", {a["n"]: len(a["picks"]) for a in d["items"] if a.get("cols")})
    print("나머지 조합의 활용 예", {a["n"]: len(a["examples"]) for a in d["items"] if a.get("cols")})
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            sys.exit("경이 방어구 도감 갱신 필요. python -I tools/build_exotic_armor.py")
    else:
        OUT.parent.mkdir(exist_ok=True)
        OUT.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
