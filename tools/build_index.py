"""사이트 통합 검색, 체크리스트 연결과 장비 도감의 역방향 링크를 만든다."""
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


def check_catalogs(dex, armor, exotic, builds):
    """화면·즐겨찾기에서 쓰는 키가 유일하고 서로 같은 장비를 가리켜야 한다."""
    versions = [v for w in dex["weapons"] for v in w["v"]]
    for label, ids in (
        ("무기 버전", [v["h"] for v in versions]),
        ("퍽", [p["en"] for p in dex["perks"]]),
        ("세트", [s["h"] for s in armor["sets"]]),
        ("경이 방어구", [a["h"] for a in exotic["items"]]),
        ("빌드", [b["id"] for b in builds["builds"]]),
    ):
        if not all(ids) or len(ids) != len(set(ids)):
            raise ValueError(f"{label} 링크 키 누락 또는 중복")
    weapons = {v["h"]: w["n"] for w in dex["weapons"] for v in w["v"]}
    for w in dex["weapons"]:
        if w.get("x"):
            continue
        labels = {(v["s"], v["el"], v.get("variant")) for v in w["v"]}
        if len(labels) != len(w["v"]):
            raise ValueError(f'{w["n"]} 버전 표시가 겹칩니다.')
        for v in w["v"]:
            for side in ("a", "b"):
                if not v.get(side) or any(i not in range(len(dex["perks"])) for i in v[side]):
                    raise ValueError(f'{w["n"]} {v["h"]} 퍽 칸 확인 필요 {side}')
                if not set(v.get("rec", {}).get(side, [])) <= set(v[side]):
                    raise ValueError(f'{w["n"]} {v["h"]} 해당 버전에 없는 추천 퍽 {side}')
            for side, p, h in v.get("elsewhere", []):
                target = next((other for other in w["v"] if other["h"] == h), None)
                if (side not in ("a", "b") or p in v[side] or not target or p not in target[side]
                        or p in target.get("x", [])):
                    raise ValueError(f'{w["n"]} {v["h"]} 다른 버전의 추천 퍽 확인 필요 {h}')
    for a in exotic["items"]:
        if a["s"] != 4:
            continue
        cols = a["cols"]
        if len(cols) != 2 or any(len(col) != 8 or len(set(col)) != 8 for col in cols):
            raise ValueError(f'{a["n"]} 정신 칸 누락 또는 중복')
        if {r for p in a["picks"] for r in p["roles"]} != set(exotic["roles"]):
            raise ValueError(f'{a["n"]} 상황별 비교 목록 확인 필요')
        for p in a["picks"]:
            if len(p["pair"]) != 2 or any(h not in col for h, col in zip(p["pair"], cols)):
                raise ValueError(f'{a["n"]} {p["n"]} 장착 불가')
    sets = {s["h"]: s["n"] for s in armor["sets"]}
    for s in armor["sets"]:
        if [b["n"] for b in s["b"]] != [2, 4] or len(s["i"]) != 3 or any(len(c) != 5 for c in s["i"]):
            raise ValueError(f'{s["n"]} 세트 보너스 또는 부위 누락')
    for b in builds["builds"]:
        for h, n, label, *_ in b["set"]:
            if sets.get(h) != label or n not in (2, 4):
                raise ValueError(f'{b["id"]} 세트 연결 오류 {h} {label} {n}')
        for w in b["w"]:
            if weapons.get(str(w["h"])) != w["n"]:
                raise ValueError(f'{b["id"]} 무기 연결 오류 {w["n"]}')


def guide_cards(guides):
    """메인 카드의 제목과 보상 표기를 다른 화면의 검색에도 그대로 사용한다."""
    source = (ROOT / "index.html").read_text(encoding="utf-8")
    cards = []
    for kind in ("raids", "dungeons", "pantheon", "missions", "pinnacle", "secrets"):
        block = source.split(f'<div id="{kind}" class="list-panel"', 1)[1].split("</section>", 1)[0]
        entries = re.findall(r'<a href="\./([^"]+)" class="raid-card[^"]*"[^>]*>(.*?)</a>', block, re.S)
        if not entries:
            raise ValueError(f"메인 카드 없음 {kind}")
        for path, markup in entries:
            slug = path.split("#")[0].rstrip("/")
            if slug not in guides:
                raise ValueError(f"카드와 연결된 공략 없음 {path}")
            title = plain(re.search(r"<h2>(.*?)</h2>", markup, re.S)[1])
            tags = re.search(r'<ul class="chip-row">(.*?)</ul>', markup, re.S)
            labels = re.findall(r"<li\b[^>]*>(.*?)</li>", tags[1], re.S) if tags else []
            cards.append([kind, title, path, [plain(s) for s in labels]])
    return cards


def secret_links(cards, weapons):
    """무기 도감과 실제 카드의 1:1 연결을 확인한다. 일반 획득처만 있는 무기는 구분한다."""
    direct = {}
    quests = {}
    exotic = {w["n"]: w for w in weapons if w.get("x")}
    for kind, name, path, _ in cards:
        if kind != "secrets" or path in ("missions/subclass-mastery/", "missions/dual-destiny/"):
            continue
        directory, _, anchor = path.partition("#")
        w = exotic.get(name)
        if not w or w.get("guide") != directory.rstrip("/"):
            raise ValueError(f"숨겨진 경이와 도감의 공략 불일치 {name} → {path}")
        if name in quests or path in quests.values():
            raise ValueError(f"숨겨진 경이 중복 {name} → {path}")
        if anchor:
            source = (ROOT / directory / "index.html").read_text(encoding="utf-8")
            if f'id="{anchor}"' not in source:
                raise ValueError(f"숨겨진 경이 연결 오류 {path}")
            if anchor.startswith("sec-weapon-"):
                panel = source.split(f'id="{anchor}"', 1)[1].split('id="sec-weapon-', 1)[0]
                if f'weapons/#w={w["v"][0]["h"]}"' not in panel:
                    raise ValueError(f"선택 보상 연결 오류 {name} → {path}")
        quests[name] = path
    for name, w in exotic.items():
        if name in quests:
            continue
        source = w.get("src", "")
        if w.get("guide") or source not in {
            "매우 희귀한 월드 전리품인 경이 엔그램", "탑의 경이 보관소", "보상 패스",
            "쥴에게 획득", "탑 안뜰의 용기의 신조에서 전설적 표식 50개로 교환",
            "운명의 경계 또는 저항자 보유 시 탑의 특별 품목 단말기나 경이 보관소",
        }:
            raise ValueError(f"숨겨진 경이 공략 또는 획득처 확인 필요 {name} ({source})")
        direct[name] = "경이 엔그램" if source.endswith("경이 엔그램") else source
    return quests, direct


def sample_loot(slug, source, icons, armors):
    """경이 무기 한 자루로 나타낼 수 없는 카드만 본문 표에서 대표 장비를 가져온다."""
    armor = slug in ("missions/subclass-mastery", "missions/dual-destiny")
    if not (armor or slug == "dungeons/prophecy" or slug.startswith("pinnacle/")):
        return []
    loot = source.split('<section id="sec-loot"', 1)[1].split("</section>", 1)[0]
    if slug.startswith("pinnacle/onslaught-"):
        loot = loot.split('<th scope="row">맹공격</th>', 1)[1]
    link = "exotic-armor/#a=" if armor else "weapons/#w="
    result = []
    for h, label in re.findall(link + r'(\d+)">([^<]+)</a>', loot):
        name, icon = (armors[int(h)]["n"], armors[int(h)]["ic"]) if armor else icons[h]
        if name != plain(label) or not icon:
            raise ValueError(f"{slug} 보상 그림 확인 필요 {name}")
        if [name, icon] not in result:
            result.append([name, icon])
        if len(result) == 3:
            return result
    raise ValueError(f"{slug} 카드에 쓸 대표 장비 부족")


def compare_loot(cards, dex, armor):
    """허브에서 고른 두 공략의 표만 대조한다. 도감 링크는 본문에 적힌 출시판을 따른다."""
    catalog = {v["h"]: (w, v) for w in dex["weapons"] for v in w["v"]}
    sets = {str(s["h"]): s["n"] for s in armor["sets"]}
    activities, weapons = {}, {}
    for kind, title, path, _ in cards:
        if kind not in ("raids", "dungeons"):
            continue
        source = (ROOT / path / "index.html").read_text(encoding="utf-8")
        loot = source.split('<section id="sec-loot"', 1)[1].split("</section>", 1)[0]
        table, = re.findall(r"<table\b.*?</table>", loot, re.S)
        rows = []
        for row in re.findall(r"<tr\b.*?</tr>", table, re.S)[1:]:
            cells = re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", row, re.S)
            label, gear, parts = map(plain, cells[:3])
            ids, notes = [], []
            for h, name in re.findall(r'weapons/#w=(\d+)">([^<]+)</a>', cells[1]):
                w, v = catalog[h]
                if w["n"] != plain(name) or not v["ic"]:
                    raise ValueError(f"{title} {label} 무기 도감 확인 필요 {name}")
                weapons[h] = [w["n"], dex["el"][str(v["el"])] + " " + w["t"], v["ic"], bool(w.get("x"))]
                ids.append(h)
            # 마지막 소원은 전투별 표가 아니며 세 번째 열도 방어구 부위가 아니다.
            if path == "last-wish/":
                if "(공통)" in label:
                    if not rows:
                        rows.append(["공통 보상", "", [], []])
                    rows[0][2].extend(ids)
                    if not ids:
                        rows[0][1] = gear
                    continue
                parts = ""
            elif not ids:
                notes.append(gear)
            # 보충 자료와 퀘스트를 일반 드랍으로 오인하지 않게 구분한다.
            if "인포그래픽:" in gear:
                extra = ids.pop()
                if weapons[extra][0] + " 병기" not in gear:
                    raise ValueError(f"{title} {label} 인포그래픽 확인 필요")
                notes.append("자료에 따라 " + weapons[extra][0] + "도 표기")
            elif "인포그래픽(v1.1)은" in plain(cells[-1]):
                notes.append("자료에 따라 " + plain(cells[-1]).split("인포그래픽(v1.1)은 ")[1])
            if "랜덤" in gear or "무작위" in gear:
                notes.append(gear.split("+")[0].strip())
            if "+ 퀘스트" in gear:
                notes.append(gear.split("+ 퀘스트")[1].strip() + " 퀘스트")
            if "7퍼즐" in gear:
                notes.append("신성은 퀘스트 진행 중 퍼즐 7개를 모두 풀어야 합니다.")
            rows.append([label, parts, ids, notes])
        set_ids = dict.fromkeys(re.findall(r'armor/#s(\d+)"', loot))
        if not rows or not set_ids or sum(len(r[2]) for r in rows) + table.count("인포그래픽:") != table.count("weapons/#w="):
            raise ValueError(f"{title} 보상표의 행·세트·무기 링크 확인 필요")
        activities[path] = dict(rows=rows, sets=[[h, sets[h]] for h in set_ids])
    return dict(activities=activities, weapons=weapons)


def indexes():
    dex, armor, builds = data("weapons"), data("armor"), data("builds")
    exotic = data("exotic-armor")
    check_catalogs(dex, armor, exotic, builds)
    by_id = {a["h"]: a for a in exotic["items"]}
    icons = {v["h"]: (w["n"], v["ic"]) for w in dex["weapons"] for v in w["v"]}
    by_name = {(exotic["classes"][a["c"]], a["n"]): a["h"] for a in exotic["items"]}
    guides = {}
    rewards = []
    links = {"drops": {}, "pantheon": {}, "sets": {}, "buildWeapons": {}, "buildSets": {}, "quests": {},
             "buildExotics": {}, "exoticQuests": {}, "exoticWeapons": {}, "weaponExotics": {},
             "spiritStats": exotic["spiritStats"],
             "armorChoices": [[a["h"], a["n"], a["c"], a["s"], a["ic"]] for a in exotic["items"]],
             "spiritPairs": {a["h"]: [[*p["pair"], p["n"]] for p in a["picks"]]
                             for a in exotic["items"] if a.get("picks")},
             "spiritChoices": {a["h"]: [{h: exotic["spirits"][str(h)]["n"] for h in col}
                                         for col in a["cols"]] for a in exotic["items"] if a.get("cols")}}
    weapon_ids = {w["n"]: w["v"][0]["h"] for w in dex["weapons"]}
    for a in exotic["items"]:
        for name in a.get("weapons", []):
            links["exoticWeapons"][name] = weapon_ids[name]
            links["weaponExotics"].setdefault(name, []).append([a["h"], a["n"]])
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
        terms = {}
        for sid, label in re.findall(r'<a [^>]*href="#([^"]+)"[^>]*>(.*?)</a>', nav, re.S):
            tag = "footer" if sid == "sec-sources" else "section"
            section = re.search(rf'<{tag} id="{re.escape(sid)}".*?</{tag}>', source, re.S)
            if not section:
                raise ValueError(f"{slug} 목차 대상 없음 #{sid}")
            title = plain(re.search(r"<h2\b[^>]*>(.*?)</h2>", section[0], re.S)[1])
            sections.append([sid, plain(label), title])
            if slug.startswith("pantheon/"):
                if re.match(r"^\d+넴 ", label):
                    terms[sid] = ["만신전 " + title, "만신전 " + label, title + " 전투 도전"]
                elif sid == "sec-terms":
                    terms[sid] = ["만신전 순서", "만신전 전투 도전"]
                elif sid == "sec-prep":
                    terms[sid] = ["만신전 난이도", "만신전 준비"]
                    if slug.endswith("calus-resplendent"):
                        terms[sid].append("추천 복각")
                    if slug.endswith("morgeth-surpassing"):
                        terms[sid].append("추천 앙코르")
                elif sid == "sec-feats":
                    terms[sid] = ["만신전 위업", "만신전 보상", "위업 계산", "보상 등급",
                                  "무도자 전투", "토큰 제한", "단계 제한", "대대"]
                elif sid == "sec-loot":
                    terms[sid] = ["만신전 드랍", "만신전 무기 표", "만신전 드롭"]
            if sid == "sec-challenges":
                terms[sid] = [plain(t) for t in re.findall(r'<div class="challenge-head">.*?<h3>(.*?)</h3>', section[0], re.S)]
                if slug.startswith("pantheon/"):
                    terms[sid].extend(plain(t) for t in re.findall(r'<li><strong>([^<]+):</strong>', section[0]))
                    # 퍼즐 이름을 찾을 때는 업적 목록보다 실제 풀이를 먼저 보여 준다.
                    terms[sid] = [t for t in terms[sid] if t != "속박의 끝"] + ["갓스베인", "만신전 칭호"]
            if sid == "sec-tether":
                terms[sid] = ["속박의 끝", "만신전 퍼즐", "만신전 속박", "만신전 신성 퍼즐"]
            # 긴 상자·드랍 구간 안의 주소가 있는 수집품과 촉매제는 해당 카드로 바로 보낸다.
            if sid in ("sec-chests", "sec-loot"):
                for anchor, heading in re.findall(
                        r'<(?:article|div) class="sub-card" id="([^"]+)">\s*<h3\b[^>]*>(.*?)</h3>', section[0], re.S):
                    category = "수집품" if sid == "sec-chests" else "촉매제"
                    # 공략 사진에 매긴 번호로도 찾는다. 예를 들어 '봉헌 벌레 5'와 '봉헌 5번 벌레'는 같은 카드다.
                    prefix, _, number = anchor.rpartition("-")
                    item = {"secret-chest": "상자", "worm": "벌레"}.get(prefix)
                    if sid == "sec-chests" and item and number.isdigit():
                        terms[anchor] = [f"{name} {category}", f"{name} {item} {number}", f"{name} {number}번 {item}"]
                        category = f"{item} {number}번"
                    sections.append([anchor, category, plain(heading)])
            if sid == "sec-loot":
                if slug == "missions/weapons-of-the-pantheon":
                    for anchor, weapon_name in re.findall(r'<div id="(sec-weapon-[^"]+)" class="catalyst-panel">.*?<h3>(.*?) \(', section[0], re.S):
                        sections.append([anchor, plain(weapon_name) + " 촉매제", plain(weapon_name) + " 획득과 촉매제"])
                        terms[anchor] = [plain(weapon_name) + " 촉매제", plain(weapon_name) + " 획득처"]
                # 일곱 전투가 있는 표에만 연결한다. 무모한 오라클은 같은 출시판이 구원의 정원에서도 나온다.
                if slug == "pantheon/insurrection-prime":
                    table = section[0].split("</table>", 1)[0]
                    for item in dex["weapons"]:
                        for version in item["v"]:
                            if "만신전" not in (version.get("src") or "") or version.get("s") != "업적의 기념비":
                                continue
                            h = version["h"]
                            if f'weapons/#w={h}"' not in table:
                                raise ValueError(f'만신전 보상표의 출시판 누락 {item["n"]}')
                            links["pantheon"][h] = slug
                            rewards.append([item["n"], "만신전 드랍", slug])
                    for gear in armor["sets"]:
                        if gear["src"] == "만신전":
                            if f'armor/#s{gear["h"]}"' not in section[0]:
                                raise ValueError(f'만신전 보상표의 방어구 누락 {gear["n"]}')
                            links["sets"][str(gear["h"])] = [slug, name]
                # 작전의 예시 보상이나 연전의 퀘스트 보상이 기존 획득 공략을 덮어쓰지 않게 한다.
                if slug.startswith(("pinnacle/", "pantheon/")):
                    continue
                for key, pattern in (("drops", "weapons/#w="), ("sets", "armor/#s")):
                    for h in re.findall(pattern + r'(\d+)"', section[0]):
                        links[key][h] = [slug, name]
        # 체크리스트 번호는 구판일 수 있으므로 직업·이름으로 도감의 현행 번호와 맞춘다.
        for job, item in re.findall(r'data-check-id="(?:class|armor)-\d+"[^>]*><span>([^<]+?) · ([^<]+?) 획득</span>', source):
            h = by_name[plain(job), plain(item)]
            if f'exotic-armor/#a={h}"' not in source:
                raise ValueError(f"{slug} 경이 방어구 도감 연결 누락 {item}")
            rewards.append([plain(item), plain(job), slug])
        checks = re.findall(r'<input\b[^>]*data-check-id="([^"]+)"', source)
        key = re.search(r'<body\b[^>]*data-storage-key="([^"]+)"', source)[1]
        if not checks or len(checks) != len(set(checks)) or any(g["key"] == key for g in guides.values()):
            raise ValueError(f"체크리스트 번호 또는 진행도 저장 키 확인 필요 {slug}")
        hero = re.search(r'class="hero-media">.*?<img src="\./([^"]+)"', source, re.S)[1]
        if not (page.parent / hero).is_file():
            raise ValueError(f"{slug} 표지 그림 없음 {hero}")
        guides[slug] = dict(name=name, sections=sections, terms=terms, key=key, checks=checks, hero=hero)
        if samples := sample_loot(slug, source, icons, by_id):
            guides[slug]["samples"] = samples

    cards = guide_cards(guides)
    links["quests"], direct = secret_links(cards, dex["weapons"])
    art = {name for kind, name, *_ in cards if kind == "secrets"}
    for kind, title, path, labels in cards:
        if kind == "secrets" or "samples" in guides[path.rstrip("/")]:
            continue
        if not all(name in art for name in labels[-1].split(" · ")):
            raise ValueError(f"카드에서 보상 그림을 찾지 못함 {title}")

    for w in dex["weapons"]:
        if w.get("guide") and w["guide"] not in guides:
            raise ValueError(f'무기 도감 연결 오류 {w["guide"]}')
        if not w.get("x"):
            for v in w["v"]:
                if v["h"] in links["drops"]:
                    slug = links["drops"][v["h"]][0]
                    rewards.append([w["n"], "획득" if slug.startswith("missions/") else "드랍", slug])
                    break

    # 빌드명에 속성이 없더라도 '전기 타이탄', '헌터 태양' 등으로 찾을 수 있게 한다.
    def build_aliases(b):
        subclass = builds["sub"][f'{b["c"]}.{b["el"]}'][1]
        items = [b.get("sup"), *b["ab"], *b["as"], *b["fr"]]
        for x in b["ex"]:
            items.extend((x["h"], *x.get("sp", [])))
        aliases = [*b["al"], *b["use"], subclass]
        aliases.extend(builds["items"][str(h)][0] for h in items if h)
        aliases.extend(w["n"] for w in b["w"])
        aliases.extend(s[2] for s in b["set"])
        return list(dict.fromkeys(aliases))

    # 무기·시즌을 가로질러 조합을 만들지 않는다. 상세 도감 없이도 통합 검색에서
    # 두 퍽의 순서와 출시 이력을 판별하도록 3번 번호별 4번 번호만 담는다.
    rolls = {}
    for w in dex["weapons"]:
        if w.get("x"):
            continue
        for v in w["v"]:
            unavailable = set(v.get("x", []))
            for left in set(v["a"]) - unavailable:
                rolls.setdefault(left, set()).update(set(v["b"]) - unavailable)

    # 검색에는 이름과 연결에 필요한 번호만 싣는다. 전체 도감은 각 도구에서만 읽는다.
    search = {
        "guides": guides,
        "cards": cards,
        "direct": direct,
        "rewards": rewards,
        "xur": [v["h"] for w in dex["weapons"] for v in w["v"] if v.get("xur")],
        "weapons": [[w["n"], w["v"][0]["h"], w.get("guide", ""), w["t"], w["en"],
                     [[v["h"], v.get("s", ""), dex["el"][str(v["el"])]]
                      + ([v["variant"]] if v.get("variant") else ["고정 퍽"] if v.get("fixed") else []) for v in w["v"]],
                     [dex["el"][str(w["v"][0]["el"])], dex["am"][str(w["am"])]] + (["경이"] if w.get("x") else [])]
                    for w in dex["weapons"]],
        "perks": [p["n"] for p in dex["perks"]],
        "perkEn": [p["en"] for p in dex["perks"]],
        "perkKind": [("기원 속성" if p.get("o") else "·".join(p["t"])) for p in dex["perks"]],
        "rolls": {i: sorted(ids) for i, ids in rolls.items() if ids},
        "sets": [[s["n"], s["h"], s["en"], s["src"], [b["p"] for b in s["b"]]] for s in armor["sets"]],
        "exoticArmor": [[a["n"], a["h"], a["c"], a["en"], "|".join(p["n"] for p in exotic["aeon"])
                         if a.get("aeon") else a.get("perk", {}).get("n", ""), a["slot"], a["uses"]]
                        for a in exotic["items"]],
        "spirits": [[exotic["spirits"][str(h)]["n"], a["n"], a["h"], side, h]
                    for a in exotic["items"] for side, col in zip("lr", a.get("cols", [])) for h in col],
        "roles": exotic["roles"],
        "picks": [[p["n"], a["n"], a["h"], p["pair"], p["kit"], p["roles"]]
                  for a in exotic["items"] for p in a.get("picks", [])],
        "builds": [[b["n"], b["id"], b["c"], build_aliases(b), b["el"]] for b in builds["builds"]],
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
    return (("guide-index", "D2_INDEX", search), ("gear-links", "D2_LINKS", links),
            ("compare-loot", "D2_LOOT", compare_loot(cards, dex, armor)))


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
