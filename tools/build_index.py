"""허브 검색과 장비 도감의 역방향 링크를 만든다. 공략·장비 생성 후 실행."""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def data(folder):
    source = (ROOT / folder / "data.js").read_text(encoding="utf-8")
    return json.loads(source.split("=", 1)[1].strip().removesuffix(";"))


def plain(value):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", value)).split())


def indexes():
    dex, armor, builds = data("weapons"), data("armor"), data("builds")
    exotic = data("exotic-armor")
    by_id = {a["h"]: a for a in exotic["items"]}
    by_name = {(exotic["classes"][a["c"]], a["n"]): a["h"] for a in exotic["items"]}
    guides = {}
    rewards = []
    links = {"drops": {}, "sets": {}, "buildWeapons": {}, "buildSets": {}, "quests": {},
             "buildExotics": {}, "exoticQuests": {}, "exoticWeapons": {}}
    weapon_ids = {w["n"]: w["v"][0]["h"] for w in dex["weapons"]}
    for a in exotic["items"]:
        for name in a.get("weapons", []):
            links["exoticWeapons"][name] = weapon_ids[name]
    mastery = json.loads((ROOT / "tools/missions/subclass-mastery.json").read_text(encoding="utf-8"))
    for row in mastery["loot"]["armor_rewards"]:
        for item in row["items"]:
            h = by_name[item["class"], item["name"]]
            links["exoticQuests"][h] = row["switch"]
    # 손으로 작성하는 레이드와 생성하는 공략 모두 실제 목차와 구간 제목을 사용한다.
    for page in sorted(ROOT.glob("*/index.html")) + sorted(ROOT.glob("*/*/index.html")):
        if not (page.parent / "images").is_dir():
            continue
        source = page.read_text(encoding="utf-8")
        slug = page.parent.relative_to(ROOT).as_posix()
        name = plain(re.search(r'class="topbar-title">(.+?)</', source)[1])
        nav = re.search(r'<nav class="topbar-tabs".*?</nav>', source, re.S)[0]
        sections = []
        for sid, label in re.findall(r'<a [^>]*href="#([^"]+)"[^>]*>(.*?)</a>', nav, re.S):
            section = re.search(r'<section id="' + re.escape(sid) + r'".*?</section>', source, re.S)
            if not section:
                raise ValueError(f"{slug} 목차 대상 없음 #{sid}")
            title = plain(re.search(r"<h2\b[^>]*>(.*?)</h2>", section[0], re.S)[1])
            sections.append([sid, plain(label), title])
            if sid == "sec-loot":
                for key, pattern in (("drops", "weapons/#w="), ("sets", "armor/#s")):
                    for h in re.findall(pattern + r'(\d+)"', section[0]):
                        links[key][h] = [slug, name]
        # 체크리스트 번호는 구판일 수 있으므로 직업·이름으로 도감의 현행 번호와 맞춘다.
        for job, item in re.findall(r'data-check-id="(?:class|armor)-\d+"[^>]*><span>([^<]+?) · ([^<]+?) 획득</span>', source):
            h = by_name[plain(job), plain(item)]
            if f'exotic-armor/#a={h}"' not in source:
                raise ValueError(f"{slug} 경이 방어구 도감 연결 누락 {item}")
            rewards.append([plain(item), plain(job), slug])
        guides[slug] = {"name": name, "sections": sections}

    quests = json.loads((ROOT / "tools" / "secret_quests.json").read_text(encoding="utf-8"))
    for quest in quests:
        if isinstance(quest, dict) and "#" in quest["path"]:
            slug, anchor = quest["path"].split("/#")
            if slug not in guides or f'id="{anchor}"' not in (ROOT / slug / "index.html").read_text(encoding="utf-8"):
                raise ValueError(f'숨겨진 경이 연결 오류 {quest["path"]}')
            links["quests"][quest["name"]] = quest["path"]

    for w in dex["weapons"]:
        if w.get("guide") and w["guide"] not in guides:
            raise ValueError(f'무기 도감 연결 오류 {w["guide"]}')
        if not w.get("x"):
            for v in w["v"]:
                if v["h"] in links["drops"]:
                    rewards.append([w["n"], "드랍", links["drops"][v["h"]][0]])
                    break

    # 검색에는 이름과 연결에 필요한 번호만 싣는다. 전체 도감은 각 도구에서만 읽는다.
    search = {
        "guides": guides,
        "rewards": rewards,
        "weapons": [[w["n"], w["v"][0]["h"], w.get("guide", "")] for w in dex["weapons"]],
        "perks": [p["n"] for p in dex["perks"]],
        "sets": [[s["n"], s["h"]] for s in armor["sets"]],
        "exoticArmor": [[a["n"], a["h"], a["c"], a["en"], "|".join(p["n"] for p in exotic["aeon"])
                         if a.get("aeon") else a.get("perk", {}).get("n", "")]
                        for a in exotic["items"]],
        "spirits": [[exotic["spirits"][str(h)]["n"], a["n"], a["h"], side, h]
                    for a in exotic["items"] for side, col in zip("lr", a.get("cols", [])) for h in col],
        "builds": [[b["n"], b["id"], b["c"], b["al"]] for b in builds["builds"]],
    }
    for b in builds["builds"]:
        for i, x in enumerate(b["ex"]):
            a = by_id[x["h"]]
            pair, cols = x.get("sp", []), a.get("cols", [])
            if (a["c"] != b["c"] or builds["items"][str(a["h"])][0] != a["n"] or
                    len(pair) != len(cols) or any(h not in col for h, col in zip(pair, cols))):
                raise ValueError(f'{b["id"]} 경이 방어구 또는 특성 조합 오류 {x}')
            # 같은 빌드가 같은 직업 아이템의 두 조합을 제시해도 빌드 링크는 한 번만 만든다.
            group = links["buildExotics"].setdefault(a["h"], {})
            ref = group.setdefault(b["id"], {"n": b["n"], "alt": i > 0, "pairs": []})
            if pair:
                ref["pairs"].append(pair)
        for key, items in (("buildWeapons", {w["n"] for w in b["w"]}),
                           ("buildSets", {s[2] for s in b["set"]})):
            for item in items:
                links[key][item] = links[key].get(item, 0) + 1
    return (("guide-index", "D2_INDEX", search), ("gear-links", "D2_LINKS", links))


def main():
    stale = False
    for name, var, obj in indexes():
        path = ROOT / "assets" / (name + ".js")
        text = f"// tools/build_index.py\nwindow.{var} = " + json.dumps(
            obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + ";\n"
        if "--check" in sys.argv:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                print(f"{path.name} 갱신 필요. python -I tools/build_index.py")
                stale = True
        else:
            path.write_text(text, encoding="utf-8", newline="\n")
        print(name, {k: len(v) for k, v in obj.items()})
    sys.exit(int(stale))


if __name__ == "__main__":
    main()
