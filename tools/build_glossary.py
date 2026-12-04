"""Bungie 공식 매니페스트(en/ko)를 받아 영문-한국어 명칭 사전을 만든다.

사용법: python tools/build_glossary.py
  - API 키 없이 동작한다. tools/manifest/ 에 원본 JSON(300MB+)과 glossary.json 을 만든다.
  - 게임 업데이트 뒤 다시 만들려면 tools/manifest/ 폴더를 지우고 재실행.
조회는 tools/ko_lookup.py 로 한다.
"""
import json
import os
import sys
import urllib.request

BASE = "https://www.bungie.net"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "manifest")
TABLES = [
    "DestinyInventoryItemLiteDefinition",
    "DestinyActivityDefinition",
    "DestinyRecordDefinition",
    "DestinySandboxPerkDefinition",
    "DestinyObjectiveDefinition",
    "DestinyActivityModifierDefinition",
    "DestinyCollectibleDefinition",
    "DestinyMilestoneDefinition",
    "DestinyPresentationNodeDefinition",
    "DestinyTraitDefinition",
    "DestinyDamageTypeDefinition",
    "DestinyBreakerTypeDefinition",
    "DestinyPlaceDefinition",
    "DestinyDestinationDefinition",
    "DestinyLoreDefinition",
    "DestinyVendorDefinition",
    "DestinyChecklistDefinition",
]


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 100:
        return
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=300) as resp, open(path, "wb") as fh:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            fh.write(chunk)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    fetch(BASE + "/Platform/Destiny2/Manifest/", os.path.join(OUT_DIR, "manifest.json"))
    manifest = json.load(open(os.path.join(OUT_DIR, "manifest.json"), encoding="utf-8"))
    print("manifest version", manifest["Response"].get("version"))
    paths = manifest["Response"]["jsonWorldComponentContentPaths"]
    glossary = []
    for table in TABLES:
        en_path = paths["en"].get(table)
        ko_path = paths["ko"].get(table)
        if not en_path or not ko_path:
            print("skip", table)
            continue
        en_file = os.path.join(OUT_DIR, f"en_{table}.json")
        ko_file = os.path.join(OUT_DIR, f"ko_{table}.json")
        fetch(BASE + en_path, en_file)
        fetch(BASE + ko_path, ko_file)
        en = json.load(open(en_file, encoding="utf-8"))
        ko = json.load(open(ko_file, encoding="utf-8"))
        count = 0
        for key, en_def in en.items():
            ko_def = ko.get(key)
            if not ko_def:
                continue
            en_dp = en_def.get("displayProperties") or {}
            ko_dp = ko_def.get("displayProperties") or {}
            en_name = (en_dp.get("name") or "").strip()
            ko_name = (ko_dp.get("name") or "").strip()
            en_desc = (en_dp.get("description") or "").strip()
            ko_desc = (ko_dp.get("description") or "").strip()
            if table == "DestinyObjectiveDefinition":
                en_name = en_name or (en_def.get("progressDescription") or "").strip()
                ko_name = ko_name or (ko_def.get("progressDescription") or "").strip()
            if not en_name and not en_desc:
                continue
            entry = {
                "t": table.replace("Destiny", "").replace("Definition", ""),
                "en": en_name,
                "ko": ko_name,
                "end": en_desc[:400],
                "kod": ko_desc[:400],
            }
            type_name = (en_def.get("itemTypeAndTierDisplayName") or en_def.get("itemTypeDisplayName") or "").strip()
            if type_name:
                entry["type"] = type_name
                entry["ktype"] = (ko_def.get("itemTypeAndTierDisplayName") or ko_def.get("itemTypeDisplayName") or "").strip()
            glossary.append(entry)
            count += 1
            # 칭호는 displayProperties가 아니라 인장 기록의 titleInfo에만 있다.
            en_title = ((en_def.get("titleInfo") or {}).get("titlesByGender") or {}).get("Male", "").strip()
            ko_title = ((ko_def.get("titleInfo") or {}).get("titlesByGender") or {}).get("Male", "").strip()
            if en_title:
                glossary.append({
                    "t": "Title",
                    "en": en_title,
                    "ko": ko_title,
                    "end": f"Title from seal: {en_name}",
                    "kod": f"인장 칭호: {ko_name}",
                })
        print(table, count)
        sys.stdout.flush()
    out = os.path.join(OUT_DIR, "glossary.json")
    json.dump(glossary, open(out, "w", encoding="utf-8"), ensure_ascii=False)
    print("total", len(glossary), "->", out)


if __name__ == "__main__":
    main()
