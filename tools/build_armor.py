"""방어구 세트 추천 자료(armor/data.js)를 만든다.

  python -I tools/build_armor.py             받아 둔 자료로 생성
  python -I tools/build_armor.py --refresh   매니페스트와 시트를 새로 받아 생성

이름·효과 문구·아이콘은 번지 매니페스트, 등급은 이지스 시트(Set Bonuses 탭),
수치 설명·획득처·추천 조합은 tools/armor/ 의 두 파일(set_details_ko.txt, recommend_ko.json)에서 온다.
받은 파일은 tools/manifest/weapons/ 에 두고 tools/build_weapons.py 와 함께 쓴다.
"""
import csv
import json
import os
import re
import sys
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "manifest", "weapons")
OUT = os.path.join(os.path.dirname(HERE), "armor", "data.js")
BUNGIE = "https://www.bungie.net"
SHEET = "1JM-0SlxVDAi-C6rGVlLxa-J1WGewEeL8Qvq4htWZHhY"
REFRESH = "--refresh" in sys.argv
TAG_KO = {"damage": "피해", "survivability": "생존", "ability": "능력", "ammo": "탄약", "refill": "탄약",
          "splash": "광역", "stats": "능력치", "PvP": "PvP"}
KINDS = ["레이드", "던전", "목적지", "작전", "경쟁 활동"]
SLOTS = ["Helmet", "Gauntlets", "Chest Armor", "Leg Armor"]  # 나머지 하나는 직업 아이템
SHEET_NAME = {"wayward psyche": "uncaged deviants"}  # 시트에만 다른 이름으로 적힌 세트


def fetch(url, name):
    path = os.path.join(CACHE, name)
    if REFRESH or not os.path.exists(path) or os.path.getsize(path) < 100:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=300) as resp:
            data = resp.read()
        with open(path, "wb") as fh:
            fh.write(data)
        print("받음", name, f"{len(data):,}")
    return path


def load_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def sheet(tab):
    url = (f"https://docs.google.com/spreadsheets/d/{SHEET}/gviz/tq?tqx=out:csv&headers=0&sheet="
           + urllib.parse.quote(tab))
    with open(fetch(url, f"sheet/{tab}.csv"), encoding="utf-8", newline="") as fh:
        return [r for r in csv.reader(fh) if any(c.strip() for c in r)]


manifest = load_json(fetch(BUNGIE + "/Platform/Destiny2/Manifest/", "manifest.json"))
manifest = manifest.get("Response", manifest)


def table(lang, name):
    path = manifest["jsonWorldComponentContentPaths"][lang][f"Destiny{name}Definition"]
    return load_json(fetch(BUNGIE + path, f"{lang}_{name}.json"))


def read_details():
    out, cur, part = {}, None, None
    with open(os.path.join(HERE, "armor", "set_details_ko.txt"), encoding="utf-8") as fh:
        for no, line in enumerate(fh, 1):
            line = line.strip()
            if not line or line.startswith(";"):
                continue
            if line.startswith("## "):
                name, kind, src = [x.strip() for x in line[3:].split("|")]
                if kind not in KINDS or name in out:
                    sys.exit(f"set_details_ko.txt {no}번째 줄: 분류가 틀렸거나 중복된 세트 {name}")
                cur = out[name] = {"c": kind, "src": src}
            elif line in ("@2", "@4"):
                part = cur[int(line[1])] = {"x": [], "w": ""}
            elif line.startswith("- "):
                part["x"].append(line[2:])
            elif line.startswith("= "):
                part["w"] = line[2:]
            else:
                sys.exit(f"set_details_ko.txt {no}번째 줄을 읽지 못함: {line}")
    return out


SET_EN, SET_KO = table("en", "EquipableItemSet"), table("ko", "EquipableItemSet")
ITEM_EN, ITEM_KO = table("en", "InventoryItem"), table("ko", "InventoryItem")
PERK_KO = table("ko", "SandboxPerk")
grades = {}
for r in sheet("Set Bonuses"):
    if len(r) > 11 and r[5] in ("2", "4"):
        grades[r[2].split("\n")[0].strip().lower(), int(r[5])] = r
sheet_date = next(r[1] for r in sheet("Status") if r[0] == "Set Bonuses")
details = read_details()

sets, missing = [], []
for h, s in SET_EN.items():
    en = s["displayProperties"]["name"]
    d = details.pop(en, None)
    if not d:
        missing.append(en)
        continue
    short = re.sub(r" set$", "", en.lower())
    bonus = []
    for p in s["setPerks"]:
        n = p["requiredSetCount"]
        show = PERK_KO[str(p["sandboxPerkHash"])]["displayProperties"]
        row = grades.get((SHEET_NAME.get(short, short), n))
        if not d.get(n) or not d[n]["x"] or not d[n]["w"]:
            sys.exit(f"{en} {n}세트 설명이 비어 있음")
        b = {"n": n, "p": show["name"], "d": re.sub(r"\s*\n\s*", " ", show["description"]).strip(), **d[n]}
        if row:
            b.update(g=row[11], r=int(row[10]), t=list(dict.fromkeys(TAG_KO[t] for t in row[6].split())))
        else:
            print("  시트에 없음:", en, n)
        bonus.append(b)
    # 직업별 방어구 [이름, 아이콘]: 투구·건틀릿·가슴·다리·직업 아이템 순
    looks = [[None] * 5 for _ in range(3)]
    for item in map(str, s["setItems"]):
        kind = ITEM_EN[item]["itemTypeDisplayName"]
        at = SLOTS.index(kind) if kind in SLOTS else 4
        show = ITEM_KO[item]["displayProperties"]
        looks[ITEM_EN[item]["classType"]][at] = [show["name"], show["icon"].rsplit("/", 1)[-1]]
    if any(x is None for c in looks for x in c):
        sys.exit(f"{en}: 빠진 방어구 부위가 있음")
    sets.append({"h": int(h), "n": re.sub(r" 세트$", "", SET_KO[h]["displayProperties"]["name"]), "en": en,
                 "c": d["c"], "src": d["src"], "b": bonus, "i": looks})
if missing or details:
    sys.exit(f"설명이 없는 세트 {missing} · 매니페스트에 없는 세트 {list(details)}")

by_en = {s["en"]: s["h"] for s in sets}
recs = load_json(os.path.join(HERE, "armor", "recommend_ko.json"))
for group in recs:
    for rec in group["items"]:
        rec["wear"] = [[by_en[a], n] for a, n in rec["wear"]]
        rec["alt"] = [[by_en[a], n, why] for a, n, why in rec["alt"]]
        if sum(n for _, n in rec["wear"]) != 4:
            sys.exit(f"부위 합이 4가 아닌 추천: {rec['t']}")

sets.sort(key=lambda s: s["n"])
data = {"ver": manifest["version"], "sheet": sheet_date, "kinds": KINDS, "sets": sets, "rec": recs}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
    fh.write("/* tools/build_armor.py 가 만든 파일. 직접 고치지 않는다. */\n")
    fh.write("window.D2_ARMOR=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(f"세트 {len(sets)}종 · 추천 {sum(len(g['items']) for g in recs)}개 · 시트 {sheet_date} · {os.path.getsize(OUT):,} 바이트")
