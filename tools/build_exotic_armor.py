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
    for job, side, n, uses, tip in rows("spirits", 5):
        h = ids.pop(n)
        spirits[h] = dict(**perk(h), uses=tags(uses), tip=tip)
        for c in (range(3) if job == "공통" else [CLASSES.index(job)]):
            columns[c][["왼쪽", "오른쪽"].index(side)].append(h)
    if ids or len(spirits) != 36 or any(len(col) != 8 for pair in columns for col in pair):
        raise ValueError(f"직업 아이템 특성 표 확인 필요 {ids}")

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
            a.update(cols=cols, one="프리즘에서 왼쪽과 오른쪽 특성을 하나씩 조합해 두 효과를 함께 씁니다.")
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
    return dict(ver=version, classes=CLASSES, slots=SLOTS, uses=USES, items=items, spirits=spirits, aeon=aeon)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    d = build()
    text = "// tools/build_exotic_armor.py\nwindow.D2_EXOTIC_ARMOR = " + json.dumps(
        d, ensure_ascii=False, separators=(",", ":")) + ";\n"
    print(d["ver"], len(d["items"]), "종", {job: sum(a["c"] == i for a in d["items"])
                                         for i, job in enumerate(CLASSES)})
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            sys.exit("경이 방어구 도감 갱신 필요. python -I tools/build_exotic_armor.py")
    else:
        OUT.parent.mkdir(exist_ok=True)
        OUT.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
