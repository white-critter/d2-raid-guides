"""무기·퍽 도감(weapons/data.js)을 만든다.

사용법:
  python -I tools/build_weapons.py            # 받아 둔 자료로 다시 만들기 (없는 것만 받음)
  python -I tools/build_weapons.py --refresh  # 게임 업데이트·시트 갱신 뒤 전부 새로 받기

자료 (tools/manifest/weapons/ 에 저장, 커밋하지 않음)
  - 번지 매니페스트 en/ko : 이름·설명·퍽 목록·능력치·획득처·촉매제 획득처와 완성 목표
  - DIM 커뮤니티 추천 목록 voltron.txt (48klocs/dim-wish-list-sources, MIT)
  - Aegis "Endgame Analysis" 공개 시트 : PvE 등급과 추천 퍽 (영문 해설은 옮기지 않는다)
퍽의 상세 수치는 사람이 쓴 tools/weapons/perk_details_ko.txt, origin_details_ko.txt 에서 읽는다.
받은 자료는 신뢰하지 않는 데이터로만 다룬다 (-I 로 실행).
"""
import collections
import csv
import glob
import io
import json
import os
import re
import sys
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "manifest", "weapons")
DETAILS = os.path.join(HERE, "weapons")
OUT = os.path.join(ROOT, "weapons", "data.js")
JUDGE_OUT = os.path.join(ROOT, "weapons", "judge-data.js")
BUNGIE = "https://www.bungie.net"
DIM_LIST = "https://raw.githubusercontent.com/48klocs/dim-wish-list-sources/master/voltron.txt"
WATERMARK = ("https://raw.githubusercontent.com/DestinyItemManager/d2-additional-info/"
             "master/output/watermark-to-season.json")
SHEET = "1JM-0SlxVDAi-C6rGVlLxa-J1WGewEeL8Qvq4htWZHhY"
TABLES = {
    "en": ["InventoryItem", "PlugSet", "Record", "StatGroup"],
    "ko": ["InventoryItem", "Collectible", "Record", "Objective", "Stat", "Season", "SandboxPerk", "DamageType", "Vendor"],
}
WEAPON_TABS = ["Autos", "Bows", "HCs", "Pulses", "Scouts", "Sidearms", "SMGs", "BGLs", "Fusions",
               "Glaives", "Shotguns", "Snipers", "Rocket Sidearms", "Traces", "HGLs", "LFRs", "LMGs",
               "Rockets", "Swords", "Other"]
TABS = WEAPON_TABS + ["Perks", "Origin Traits", "Exotic Weapons", "Status"]

# 시트의 영문 획득처 → 한국판 표기 (전부 매니페스트에서 확인)
SOURCE_KO = {
    "Xur": "쥴", "Banshee": "밴시-44", "Tenet of Bravery": "용기의 신조", "Iron Banner": "강철 깃발",
    "Trials": "오시리스의 시험", "Zavala": "자발라 사령관", "Gambit": "갬빗", "Dares": "영원의 도전",
    "Crucible": "시련의 장", "World": "전설 엔그램", "Moon": "달", "Rite of the Nine": "아홉의 의식",
    "Solo Ops": "솔로 작전", "Onslaught": "맹공격", "Pinnacle Ops": "최고급 작전",
    "Fireteam Ops": "화력팀 작전", "Arena Ops": "경기장 작전", "Encore": "경이 임무 앙코르",
    "Presage": "경이 임무 예지", "Starcrossed": "경이 임무 비운",
    "Seraph's Shield": "경이 임무 작전: 세라프의 방어", "Vox Obscura": "경이 임무 어슴푸레한 목소리",
    "NODE.OVRD.AVALON": "경이 임무 //노드.오버라이드.아발론//", "Kell's Fall": "경이 임무 켈의 몰락",
    "Kell's Fall?": "경이 임무 켈의 몰락 (미확인)", "Pale Heart": "창백한 심장", "Europa": "유로파",
    "Neomuna": "네오무나", "Throne World": "사바툰의 왕좌 세계", "Dreaming City": "꿈의 도시",
    "EDZ": "유럽 데드 존", "Nessus": "네소스", "Cosmodrome": "발사 기지", "Kepler": "케플러",
    "Distortions": "왜곡", "Competitive": "시련의 장 경쟁", "SRL": "참새 경주",
    "Last Wish": "마지막 소원 레이드", "Garden of Salvation": "구원의 정원 레이드",
    "Deep Stone Crypt": "딥스톤 무덤 레이드", "Vault of Glass": "유리 금고 레이드",
    "Vow of the Disciple": "신봉자의 서약 레이드", "King's Fall": "왕의 몰락 레이드",
    "Root of Nightmares": "악몽의 뿌리 레이드", "Crota's End": "크로타의 최후 레이드",
    "Salvation's Edge": "구원의 경계 레이드", "Desert Perpetual": "영겁의 사막 레이드",
    "Epic Desert Perpetual": "영겁의 사막 에픽 레이드", "Pantheon": "만신전",
    "Shattered Throne": "조각난 왕관 던전", "Pit of Heresy": "이단의 구덩이 던전",
    "Prophecy": "예언 던전", "Grasp of Avarice": "탐욕의 손아귀 던전", "Duality": "이중성 던전",
    "Spire of the Watcher": "감시자의 첨탑 던전", "Ghosts of the Deep": "심해의 유령 던전",
    "Warlord's Ruin": "전쟁군주의 폐허 던전", "Vesper's Host": "베스퍼의 주인 던전",
    "Sundered Doctrine": "찢어낸 교리 던전", "Equilibrium": "평형 던전", "Renegades": "저항자",
    "Lawless Frontier": "무법지대", "Festival of the Lost": "가면 축제", "Dawning": "여명",
    "Shaxx": "샤크스 경", "Wellspring": "원천", "Tharsis Outpost": "타르시스 전초기지",
    "The Enclave": "거주지", "?": "",
}
SEASON_FIX = {28: "저항자", 29: "업적의 기념비"}
VERSION_HINT = {"RotN version": 26, "BRAVE version": 23, "Pantheon version": None}
DAMAGE = {1: "물리", 2: "전기", 3: "태양", 4: "공허", 6: "시공", 7: "초월"}
AMMO = {1: "일반", 2: "특수", 3: "중화기"}
TYPE_ORDER = ["자동 소총", "파동 소총", "정찰 소총", "핸드 캐논", "기관단총", "보조 무기", "전투 활", "산탄총",
              "저격총", "융합 소총", "유탄 발사기", "월도", "추적 소총", "로켓 발사기", "선형 융합 소총",
              "기관총", "검"]
STAT_ORDER = ["4284893193", "2961396640", "447667954", "3614673599", "2523465841", "4043523819", "1240592695",
              "1591432999", "155624089", "943549884", "4188031367", "1345609583", "3555269338", "2714457168",
              "2715839340", "3871231066", "1931675084", "2837207746", "3022301683", "209426660", "3736848092",
              "1842278586", "3085395333", "4006394725"]
NUMERIC = {"4284893193", "2961396640", "447667954", "3871231066", "3555269338", "2715839340"}
VARIANT = re.compile(r"\s*\((Adept|Timelost|Harrowed)\)$")
VARIANT_KO = re.compile(r"\s*\((숙련자|잃어버린 시간|고뇌)\)$")
REFRESH = "--refresh" in sys.argv


# ── 자료 받기 ────────────────────────────────────────────────────────────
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


manifest = load_json(fetch(BUNGIE + "/Platform/Destiny2/Manifest/", "manifest.json"))
manifest = manifest.get("Response", manifest)
DEF = {}
for lang, names in TABLES.items():
    for table in names:
        url = BUNGIE + manifest["jsonWorldComponentContentPaths"][lang][f"Destiny{table}Definition"]
        DEF[lang, table] = load_json(fetch(url, f"{lang}_{table}.json"))
EN, KO = DEF["en", "InventoryItem"], DEF["ko", "InventoryItem"]
PLUGSETS = DEF["en", "PlugSet"]
WM = load_json(fetch(WATERMARK, "watermark.json"))
SHEETS = {}
for tab in TABS:
    q = urllib.parse.quote(tab)
    path = fetch(f"https://docs.google.com/spreadsheets/d/{SHEET}/gviz/tq?tqx=out:csv&headers=0&sheet={q}",
                 f"sheet/{tab}.csv")
    with open(path, encoding="utf-8", newline="") as fh:
        SHEETS[tab] = [r for r in list(csv.reader(fh))[2:] if any(c.strip() for c in r)]


# ── 도움 함수 ────────────────────────────────────────────────────────────
def en_name(h):
    return EN[str(h)]["displayProperties"].get("name", "").strip()


def ko_name(h):
    return KO[str(h)]["displayProperties"].get("name", "").strip()


def clean(text):
    # 게임 밖에서는 키 설정에 따른 버튼·동작 이름을 치환할 수 없다.
    # 짝을 이룬 입력 안내만 빼고 바로 뒤의 한국어 행동 설명은 남긴다.
    text = re.sub(r"\[###DestinyNamedSubstitutions\.ui_player_action_(melee_uncharged|interact)_button###\]\s*"
                  r"\[###DestinyNamedSubstitutions\.ui_player_action_\1_verb###\]\s*:\s*", "", text or "")
    return re.sub(r"\s*\n\s*", "\n", text.strip())


def icon(h):
    path = EN[str(h)]["displayProperties"].get("icon") or ""
    return path.replace("/common/destiny2_content/icons/", "")


def read_details(name):
    out, cur = {}, None
    with open(os.path.join(DETAILS, name), encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line.startswith("#"):
                title, tags = [x.strip() for x in line[1:].split("|")]
                cur = out[title.lower()] = {"t": [t.strip() for t in tags.split(",")], "x": [], "e": []}
            elif line.startswith("- "):
                cur["x"].append(line[2:])
            elif line.startswith("+ "):
                cur["e"].append(line[2:])
            elif line:
                sys.exit(f"형식 오류 {name}: {line}")
    return out


def read_exotic():
    """tools/weapons/exotic_details_ko_*.txt → {(무기, 속성): [줄]} (영문 소문자, 촉매제는 속성 이름이 '촉매제')
    하나를 골라 쓰는 촉매제는 '# 촉매제: 화면에 나오는 효과 이름'으로 나눠 적는다.
    '@ 영문 퍽' 줄은 퍽 도감의 기본 수치를 그대로 가져온다."""
    out, weapon, trait = {}, "", ""
    for path in sorted(glob.glob(os.path.join(DETAILS, "exotic_details_ko*.txt"))):
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line.startswith("## "):
                weapon = line[3:].split("|")[0].strip().lower()
            elif line.startswith("# "):
                trait = line[2:].split("|")[0].strip().lower()
                out[weapon, trait] = []
            elif line.startswith("- "):
                out[weapon, trait].append(line[2:].strip())
            elif line.startswith("@ "):
                out[weapon, trait] += DETAIL["p"][line[2:].strip().lower()]["x"]
    return out


DETAIL = {"p": read_details("perk_details_ko.txt"), "o": read_details("origin_details_ko.txt")}
EXO_DETAIL = read_exotic()
PERK_TIER = {r[1].strip().lower(): r[10].strip() for r in SHEETS["Perks"]}
ORIGIN_TIER = {r[1].strip().lower(): r[9].strip() for r in SHEETS["Origin Traits"]}


def plug_hashes(socket):
    """(해시, 지금도 나오는지) 목록"""
    out = []
    for key in ("randomizedPlugSetHash", "reusablePlugSetHash"):
        ref = socket.get(key)
        if ref:
            out += [(p["plugItemHash"], p.get("currentlyCanRoll", True))
                    for p in PLUGSETS[str(ref)]["reusablePlugItems"]]
    # 제작 무기 169종은 참조된 묶음이 '빈 기원 소켓' 하나뿐이고 실제 후보는 소켓 안에 있다.
    # 빈 자리부터 빼야 과도함이나 제조사별 두 번째 기원 속성을 놓치지 않는다.
    def usable(pairs):
        return [(h, ok) for h, ok in pairs if str(h) in EN and not en_name(h).startswith("Empty ")]

    return (usable(out) or usable((p["plugItemHash"], True) for p in socket.get("reusablePlugItems") or [])
            or usable([(socket.get("singleInitialItemHash"), True)]))


def category(h):
    return (EN[str(h)].get("plug") or {}).get("plugCategoryIdentifier", "")


# ── 퍽 목록 ──────────────────────────────────────────────────────────────
PERKS, PERK_ID = [], {}


def perk_id(h, kind):
    """같은 퍽의 기본·강화 해시는 한 항목으로 모은다. kind: p 속성 · o 기원 속성"""
    name = re.sub(r" Enhanced$", "", en_name(h))
    key = kind, name.lower()
    if key not in PERK_ID:
        PERK_ID[key] = len(PERKS)
        PERKS.append({"k": kind, "en": name, "hs": set(), "w": 0})
    perk = PERKS[PERK_ID[key]]
    perk["hs"].add(str(h))
    return PERK_ID[key]


HASH_PERK = {}


def column(socket, kind):
    ids, retired = [], set()
    live = set()
    for h, ok in plug_hashes(socket):
        if category(h) != ("origins" if kind == "o" else "frames"):
            continue
        pid = perk_id(h, kind)
        HASH_PERK[str(h)] = pid
        if pid not in ids:
            ids.append(pid)
        if ok:
            live.add(pid)
    return ids, [p for p in ids if p not in live]


# ── 능력치 ───────────────────────────────────────────────────────────────
def interpolate(points, value):
    points = sorted(points, key=lambda p: p["value"])
    if value <= points[0]["value"]:
        return points[0]["weight"]
    for a, b in zip(points, points[1:]):
        if value <= b["value"]:
            span = (value - a["value"]) / (b["value"] - a["value"])
            return round(a["weight"] + span * (b["weight"] - a["weight"]))
    return points[-1]["weight"]


def base_stats(item, frame):
    """총열·탄창·퍽을 뺀 기본 능력치 (프레임 보정 포함, 게임 표시값으로 환산)"""
    group = DEF["en", "StatGroup"].get(str((item.get("stats") or {}).get("statGroupHash")))
    if not group:
        return {}
    raw = collections.Counter()
    for src in (item, EN.get(str(frame), {})):
        for s in src.get("investmentStats") or []:
            if not s.get("isConditionallyActive"):
                raw[str(s["statTypeHash"])] += s["value"]
    scaled = {str(s["statHash"]): s for s in group["scaledStats"]}
    out = {}
    for h in STAT_ORDER:
        if h not in raw:
            continue
        s = scaled.get(h)
        if s:
            val = interpolate(s["displayInterpolation"], raw[h]) if s["displayInterpolation"] else raw[h]
        elif h in ("1345609583", "3555269338", "2714457168", "2715839340", "4284893193", "1931675084"):
            val = raw[h]
        else:
            continue
        if val > 0:
            out[h] = val
    return out


# 구형 가면 축제 무기들은 연도에 관계없이 releases.v400.season과 같은 축제 문양을 쓴다.
# light.gg에서 각 아이템 번호로 확인한 최초 수록 시즌. 원본 무서운 이야기와 천둥의 왕은 4 그대로.
FESTIVAL_SEASON = {
    528834068: 8, 2261046232: 15,
    2869466318: 18, 2603335652: 18, 1280894514: 18,
    177568179: 22, 3103255595: 22, 3871226707: 22, 413901114: 22,
    3558681245: 25, 689294985: 25, 3649985571: 25, 2477980485: 25, 425681240: 25,
}


def season_of(item):
    if item["hash"] in FESTIVAL_SEASON:
        return FESTIVAL_SEASON[item["hash"]]
    for t in item.get("traitIds") or []:
        if t.startswith("releases.v970"):
            return 29
    mark = item.get("iconWatermark") or ""
    if WM.get(mark):
        return WM[mark]
    rel = next((t for t in item.get("traitIds") or [] if t.startswith("releases.v")), "")
    m = re.match(r"releases\.v(\d+)", rel)
    return RELEASE_SEASON.get(m.group(1)) if m else None


def build_release_map():
    seen = collections.defaultdict(collections.Counter)
    for i in EN.values():
        if i.get("itemType") == 3 and WM.get(i.get("iconWatermark") or ""):
            for t in i.get("traitIds") or []:
                m = re.match(r"releases\.v(\d+)", t)
                if m:
                    seen[m.group(1)][WM[i["iconWatermark"]]] += 1
    return {k: c.most_common(1)[0][0] for k, c in seen.items()}


RELEASE_SEASON = build_release_map()
SEASON_NAME = {v["seasonNumber"]: v["displayProperties"].get("name", "") for v in DEF["ko", "Season"].values()}
SEASON_NAME.update(SEASON_FIX)


def tidy_source(s):
    """공식 획득처 문구에서 장소만 남긴다: '"구원의 정원" 레이드에서 획득할 수 있습니다' → '구원의 정원 레이드'"""
    s = re.sub(r"^출처:\s*", "", s).rstrip(".")
    s = re.sub(r'"([^"]+)"( 레이드| 던전)', r"\1\2", s)
    return re.sub(r"에서 (획득할 수 있습니다|찾았습니다|찾을 수 있습니다|획득합니다|획득)$", "", s)


# 게임 수집품 문구 자체가 틀린 것: 천국의 독재자(2018)는 "구원의 정원"으로 적혀 있지만 마지막 소원 무기
SOURCE_WRONG = {2721249463: "마지막 소원 레이드"}


def source_of(item):
    c = DEF["ko", "Collectible"].get(str(item.get("collectibleHash"))) or {}
    s = clean(c.get("sourceString")).replace("\n", " ")
    if "재습득할 수 없습니다" in s:
        return ""
    if item.get("hash") in SOURCE_WRONG:
        return SOURCE_WRONG[item["hash"]]
    return tidy_source(s)


# ── 전설 무기 ────────────────────────────────────────────────────────────
FRAMES, FRAME_ID = [], {}


# 9.7.0 '대용사 2.0': 전설 무기는 프레임마다 막을 수 있는 용사가 정해져 있다.
# 번지 9.7.0 업데이트와 무기·유물 미리보기에 적힌 규칙이고, 거기 없는 프레임은 이지스 시트의 Stun 칸으로 채웠다.
CHAMPION = {"b": "보호막", "o": "과부하", "u": "저지 불가"}
FRAME_CHAMPION = {
    "정밀": "b", "적응형": "b", "발사기": "b", "분열": "b", "유산 PR-55": "b",
    "경량": "o", "속사": "o", "소용돌이": "o", "확산": "o", "광역": "o", "지원": "o", "동적": "o", "균형": "o",
    "공격적": "u", "고위력": "u", "중량 집중": "u", "파장": "u", "파동": "u", "압축 파동": "u", "이중 화염": "u",
    "마이크로 미사일": "u", "사격 패키지": "u",
}
# 이름만으로 정할 수 없는 고유 프레임: (이름, 마이크로 미사일인지) → 이지스 시트 값
FRAME_EXCEPTION = {("영원히 함께", False): "b", ("영원히 함께", True): "o"}
MIDA_CHAMPION = {"기관단총": "o", "산탄총": "u"}


def frame_champion(name, desc, weapon_type):
    """이름의 앞머리 중 가장 길게 맞는 규칙을 쓴다. 모르는 프레임은 멈춰서 출처를 확인하게 한다"""
    if name == "MIDA 시너지":
        return MIDA_CHAMPION[weapon_type]
    if (name, "마이크로 미사일" in desc) in FRAME_EXCEPTION:
        return FRAME_EXCEPTION[name, "마이크로 미사일" in desc]
    found = max((k for k in FRAME_CHAMPION if name.startswith(k)), key=len, default=None)
    if not found:
        raise ValueError(f"용사 대응을 모르는 프레임: {name} ({weapon_type}) — FRAME_CHAMPION 에 출처를 확인해 추가하세요")
    return FRAME_CHAMPION[found]


def frame_id(h, weapon_type):
    # '분열 무기 [보호막 관통]'의 꼬리표는 게임 안에서 그림으로 바뀌는 자리라 이름에서 뺀다
    name, desc = re.sub(r"\s*\[.*\]$", "", ko_name(h)), clean(KO[str(h)]["displayProperties"].get("description"))
    champion = frame_champion(name, desc, weapon_type)
    key = name, desc, champion
    if key not in FRAME_ID:
        FRAME_ID[key] = len(FRAMES)
        FRAMES.append({"n": key[0], "d": key[1], "ic": icon(h), "c": champion})
    return FRAME_ID[key]


def intrinsic(item):
    for s in (item.get("sockets") or {}).get("socketEntries", []):
        h = s.get("singleInitialItemHash")
        if h and category(h) == "intrinsics":
            return h
    return None


def xur_offers():
    """쥴의 '이상한 장비 품목' 중 전설 무기 판매 후보. 실시간 재고와 구분한다."""
    vendor = DEF["ko", "Vendor"]["3751514131"]
    categories = vendor["displayCategories"]
    offers = {}
    for entry in vendor["itemList"]:
        if categories[entry["displayCategoryIndex"]]["identifier"] != "category.weapons_past":
            continue
        h = str(entry["itemHash"])
        item = KO[h]
        if item.get("itemType") != 3 or item["inventory"].get("tierType") != 5:
            continue  # 같은 칸의 무기 엔그램 제외
        costs = entry["currencies"]
        if len(costs) != 1 or ko_name(costs[0]["itemHash"]) != "이상한 동전":
            raise ValueError(f"쥴 판매 비용 확인 필요 {h}")
        variant = VARIANT_KO.search(ko_name(h))
        offers[h] = (variant[1] if variant else "일반판", costs[0]["quantity"])
    if not offers:
        raise ValueError("쥴 전설 무기 목록 확인 필요")
    return offers


XUR = xur_offers()
groups = {}
for h, item in EN.items():
    if item.get("itemType") != 3 or item["inventory"].get("tierType") != 5:
        continue
    cols, origins, choices = [], [], []
    shared_socket = ""
    for s in (item.get("sockets") or {}).get("socketEntries", []):
        plugs = plug_hashes(s)
        if not plugs:
            continue
        cat = category(plugs[0][0])
        if cat == "frames" and s.get("randomizedPlugSetHash"):
            cols.append(s)
        elif cat == "frames" and len({en_name(x) for x, ok in plugs if ok and category(x) == "frames"}) > 1:
            choices.append(s)
        elif cat == "origins" or (cat == "stocks" and any(category(x) == "origins" for x, _ in plugs)):
            origins.append(s)
            if cat == "stocks":
                shared_socket = KO[str(plugs[0][0])]["itemTypeDisplayName"]
    # 두 특성 칸 모두 복수의 고정 후보를 가진 무기(전설 크보스토브 등)도 도감에서 비교한다.
    fixed = not cols and len(choices) == 2
    if fixed:
        cols = choices
    if len(cols) < 2:
        continue
    c3, r3 = column(cols[0], "p")
    c4, r4 = column(cols[1], "p")
    org = []
    for s in origins:
        org += [p for p in column(s, "o")[0] if p not in org]
    name = item["displayProperties"]["name"].strip()
    base = VARIANT.sub("", name)
    frame = intrinsic(item)
    ver = {
        "hs": [h], "index": item.get("index", 0), "s": season_of(item), "src": source_of(item),
        "fixed": fixed, "shared": shared_socket,
        "el": item.get("defaultDamageType"), "f": frame_id(frame, KO[h]["itemTypeDisplayName"]), "c3": c3, "c4": c4,
        "ret": sorted(set(r3 + r4)), "o": org, "st": base_stats(item, frame), "ic": icon(h),
        "ad": VARIANT_KO.search(ko_name(h)).group(1) if VARIANT_KO.search(ko_name(h)) else "",
        "am": item["equippingBlock"].get("ammoType"), "cr": bool(item["inventory"].get("recipeItemHash")),
    }
    key = base.lower(), item.get("itemTypeDisplayName")
    g = groups.setdefault(key, {"en": base, "n": VARIANT_KO.sub("", ko_name(h)), "t": KO[h]["itemTypeDisplayName"],
                                "v": []})
    same = next((v for v in g["v"] if v["s"] == ver["s"] and v["el"] == ver["el"] and v["f"] == ver["f"]
                 and v["fixed"] == fixed and v["shared"] == shared_socket
                 and set(v["c3"]) == set(c3) and set(v["c4"]) == set(c4) and set(v["o"]) == set(org)), None)
    if same:
        same["hs"].append(h)
        same["index"] = max(same["index"], ver["index"])
        same["src"] = same["src"] or ver["src"]
        same["cr"] = same["cr"] or ver["cr"]
        if ver["ad"]:
            same["ad"] = ver["ad"]
        elif same.get("only_ad"):
            same["ic"], same["only_ad"] = ver["ic"], False
    else:
        ver["only_ad"] = bool(ver["ad"])
        g["v"].append(ver)
for g in groups.values():
    g["v"].sort(key=lambda v: -v["index"])
    for v in g["v"]:
        v["xur"] = sorted({XUR[h] for h in v["hs"] if h in XUR}, key=lambda x: x[1])
    if any(v["fixed"] or int(v["hs"][0]) in FESTIVAL_SEASON for v in g["v"]):
        g["v"].sort(key=lambda v: v["s"] or 0, reverse=True)

# ── 시트 등급·추천 퍽 ────────────────────────────────────────────────────
ITEM_KO = collections.defaultdict(collections.Counter)
for h, i in EN.items():
    cat = (i.get("plug") or {}).get("plugCategoryIdentifier", "")
    if cat in ("barrels", "magazines", "batteries", "tubes", "magazines_gl", "bowstrings", "arrows", "blades",
               "guards", "hafts", "scopes", "stocks", "grips", "rails", "bolts"):
        ITEM_KO[i["displayProperties"]["name"].strip().lower()][ko_name(h)] += 1
MW_KO = {"reload": "재장전 속도", "range": "사거리", "handling": "조작성", "stability": "안정성", "impact": "충격",
         "blast": "폭발 반경", "blast radius": "폭발 반경", "velocity": "투사체 속도", "charge": "충전 시간",
         "charge time": "충전 시간", "charge rate": "충전 속도", "draw": "발사 시간", "draw time": "발사 시간",
         "accuracy": "정확도", "projectile speed": "투사체 속도", "projectile velocity": "투사체 속도",
         "shield duration": "방어막 지속 시간", "cooling": "냉각 효율", "cooling efficiency": "냉각 효율", "persistence": "지속"}
notes = collections.Counter()
by_name = collections.defaultdict(list)
for (base, _), g in groups.items():
    by_name[base].append(g)


def split_cell(cell):
    return [x.strip() for x in re.split(r"[\n]", cell) if x.strip()]


def to_ids(cell, kind="p"):
    out = []
    for x in split_cell(cell):
        pid = PERK_ID.get((kind, x.lower()))
        if pid is None:
            notes[f"퍽 이름 못 찾음: {x}"] += 1
        elif pid not in out:
            out.append(pid)
    return out


ORIGIN_HASH = {}
for h, i in EN.items():
    if category(h) == "origins" and "nhanced" not in (i.get("itemTypeDisplayName") or ""):
        ORIGIN_HASH.setdefault(i["displayProperties"]["name"].strip().lower(), h)


def origin_ids(cell):
    out = []
    for x in split_cell(cell):
        if x.lower() == "none":
            continue
        h = ORIGIN_HASH.get(x.lower())
        if h is None:
            notes[f"기원 속성 못 찾음: {x}"] += 1
        else:
            out.append(perk_id(h, "o"))
    return out


def parts_ko(cell):
    out = []
    for x in split_cell(cell):
        c = ITEM_KO.get(x.lower())
        if not c:
            notes[f"부품 이름 못 찾음: {x}"] += 1
            continue
        n = c.most_common(1)[0][0]
        if n not in out:
            out.append(n)
    return out


# ── 1번·2번 칸 부품 ───────────────────────────────────────────────────────
PART_COL = {**dict.fromkeys(("barrels", "scopes", "tubes", "bowstrings", "rails", "blades", "hafts"), 0),
            **dict.fromkeys(("magazines", "batteries", "magazines_gl", "arrows", "bolts", "guards"), 1),
            **dict.fromkeys(("stocks", "grips"), 2)}
PART_LABEL = {"barrels": "총열", "scopes": "조준경", "tubes": "발사기 총열", "bowstrings": "활시위", "rails": "레일",
              "blades": "칼날", "hafts": "손잡이", "magazines": "탄창", "batteries": "배터리", "magazines_gl": "탄창",
              "arrows": "화살", "bolts": "화살", "guards": "날밑", "stocks": "개머리판", "grips": "손잡이"}
PARTS, PART_ID, PART_SETS, PART_SET_ID = [], {}, [], {}


def read_part_notes():
    with open(os.path.join(DETAILS, "part_notes_ko.txt"), encoding="utf-8") as fh:
        return dict([x.strip() for x in line.split("|", 1)] for line in fh if line.strip() and line[0] != "#")


PART_NOTE = read_part_notes()


def part_text(h):
    """능력치 변화와, 숫자로 안 보이는 효과 한 줄"""
    kind, name = category(h), ko_name(h)
    # 검·월도는 같은 값을 충전 시간·탄약 생성에도 겹쳐 적고, 냉각장치의 발생 열기는 오를수록 열이 줄어 숫자로 적으면 거꾸로 읽힌다
    hide = {"탄약 수용량", "충전 시간", "발사 시간", "발생 열기"} | ({"탄약 생성"} if kind in ("blades", "guards") else set())
    st = [(STAT_KO.get(str(s["statTypeHash"]), ""), s["value"]) for s in EN[str(h)].get("investmentStats") or [] if s["value"]]
    # 충격 수류탄의 '폭발 반경 -200'처럼 눈금을 벗어난 값과 냉각 효율 1점은 뜻이 없어 뺀다
    st = [f"{k} {v:+d}" for k, v in st if k and k not in hide and v != -200 and (k, abs(v)) != ("냉각 효율", 1)]
    lines = clean(KO[str(h)]["displayProperties"].get("description")).split("\n")
    note = PART_NOTE.get(name, "")
    if not note and kind == "bowstrings":
        note = next((x.strip(" •").replace("집니다", "짐") for x in lines if "시위 당기는 속도" in x), "")
    if not note and kind == "scopes":
        text = " ".join(lines)
        zoom = re.search(r"(가까운|중간|먼) 거리를 확대", text)
        note = ", ".join(x for x in (zoom and zoom[1] + " 거리용", "적 강조 표시" if "강조 표시" in text else "") if x)
    if not st and not note:  # 능력치가 비어 있는 경이 전용판은 설명의 항목을 쓴다
        note = ", ".join(x.strip(" •").replace("시킵니다", "") for x in lines if x.startswith("•"))
    text = ". ".join(x for x in (", ".join(st), note) if x)
    if not text:
        raise ValueError(f"효과를 적을 수 없는 부품: {name} ({h}) — tools/weapons/part_notes_ko.txt 에 추가하세요")
    return text


def part_columns(item):
    """[1번 칸, 2번 칸, 그 밖의 부품 칸] 후보 묶음 번호. 같은 구성은 모든 무기가 나눠 쓴다"""
    out = []
    for s in (item.get("sockets") or {}).get("socketEntries", []):
        plugs = [(h, ok) for h, ok in plug_hashes(s) if category(h) in PART_COL]
        if not plugs:
            continue
        kind = category(plugs[0][0])
        best = {}
        for h, _ in [x for x in plugs if x[1]] or plugs:
            # 강화판은 이름이 같고 값만 1~2 크다. 기본판을 쓴다
            size = ("강화" in (KO[str(h)].get("itemTypeDisplayName") or ""),
                    sum(abs(x["value"]) for x in EN[str(h)].get("investmentStats") or []))
            if ko_name(h) not in best or size < best[ko_name(h)][0]:
                best[ko_name(h)] = size, h
        ids = []
        for name, (_, h) in best.items():
            key = name, part_text(h)
            if key not in PART_ID:
                PART_ID[key] = len(PARTS)
                PARTS.append(list(key))
            ids.append(PART_ID[key])
        ids.sort(key=lambda i: PARTS[i][0])
        key = PART_LABEL[kind], tuple(ids)
        if key not in PART_SET_ID:
            PART_SET_ID[key] = len(PART_SETS)
            PART_SETS.append([key[0], ids, PART_COL[kind]])
        out.append((PART_COL[kind], PART_SET_ID[key]))
    return [i for _, i in sorted(out)]


EXO_CHAMPION = {}
with open(os.path.join(DETAILS, "exotic_champions.txt"), encoding="utf-8") as fh:
    for line in fh:
        if line.strip() and not line.startswith("#"):
            n, c, *memo = [x.strip() for x in line.split("|")]
            code = {v: k for k, v in CHAMPION.items()}
            EXO_CHAMPION[n] = "".join(code[x.strip()] for x in c.split(",")), memo[0] if memo else ""


def source_ko(cell):
    out = []
    for x in [s.strip() for s in cell.split(",")]:
        if x not in SOURCE_KO:
            notes[f"획득처 번역 없음: {x}"] += 1
        elif SOURCE_KO[x]:
            out.append(SOURCE_KO[x])
    return ", ".join(out)


TAB_TYPE = {"Autos": "자동 소총", "Bows": "전투 활", "HCs": "핸드 캐논", "Pulses": "파동 소총", "Scouts": "정찰 소총",
            "Sidearms": "보조 무기", "SMGs": "기관단총", "BGLs": "유탄 발사기", "Fusions": "융합 소총", "Glaives": "월도",
            "Shotguns": "산탄총", "Snipers": "저격총", "Rocket Sidearms": "보조 무기", "Traces": "추적 소총",
            "HGLs": "유탄 발사기", "LFRs": "선형 융합 소총", "LMGs": "기관총", "Rockets": "로켓 발사기", "Swords": "검"}
matched = 0
sheet_rows = []
for tab in WEAPON_TABS:
    for row in SHEETS[tab]:
        title = split_cell(row[1])
        if not title:
            continue
        hint = title[1] if len(title) > 1 else ""
        cands = [g for g in by_name.get(title[0].lower(), []) if TAB_TYPE.get(tab) in (None, g["t"])]
        if not cands:
            notes[f"시트 무기 못 찾음: {title[0]} ({tab})"] += 1
            continue
        season = int(row[2]) if row[2].strip().isdigit() else None
        tier, rank = row[-1].strip(), row[-2].strip()
        p3, p4 = to_ids(row[-6]), to_ids(row[-5])
        origins = origin_ids(row[-4])
        best, best_score = None, None
        for g in cands:
            for v in g["v"]:
                # 같은 무기가 여러 경로로 나오면(만신전판 등) 퍽은 비슷하고 기원 속성만 다르다
                same_origin = bool(set(origins) & set(v["o"]))
                hit = sum(p in v["c3"] for p in p3) + sum(p in v["c4"] for p in p4)
                # 만신전판 행이 이미 차지한 버전이면 기원 속성이 맞는 다른 버전(원래 레이드판)으로 보낸다
                taken = "rec" in v and bool(origins) and not same_origin
                score = (not taken, hit, v["s"] == VERSION_HINT.get(hint, season), v["s"] == season,
                         same_origin, v["index"])
                if best_score is None or score > best_score:
                    best, best_score = v, score
        src_col = 4 if tab == "Traces" else 5
        rec = {"g": tier, "r": int(rank) if rank.isdigit() else 0, "a": [p for p in p3 if p in best["c3"]],
               "b": [p for p in p4 if p in best["c4"]], "br": parts_ko(row[-9]), "mg": parts_ko(row[-8]),
               "mw": [MW_KO[x.lower()] for x in split_cell(row[-7]) if x.lower() in MW_KO],
               "src": source_ko(row[src_col]), "tab": tab, "c3": p3, "c4": p4, "season": season}
        sheet_rows.append((cands, best, season, set(origins), p3, p4, rec))
        for x in split_cell(row[-7]):
            if x.lower() not in MW_KO:
                notes[f"걸작 번역 없음: {x}"] += 1
        if "rec" in best and best["rec"]["g"] and "SABCDEF".index(best["rec"]["g"]) <= "SABCDEF".index(tier or "F"):
            # 한 무기를 두 곳에서 얻는 경우(만신전·원래 레이드): 높은 등급 쪽을 두고 획득처만 합친다
            if rec["src"] and rec["src"] not in best["rec"]["src"]:
                best["rec"]["src"] += f", {rec['src']}"
            continue
        best["rec"] = rec
        matched += 1

# 시트 한 줄이 두 버전을 함께 평가한 경우(예: 아다만타이트): 시즌·기원 속성이 맞는데 비어 있는 버전에도 붙인다
for cands, best, season, origins, p3, p4, rec in sheet_rows:
    for v in (v for g in cands for v in g["v"]):
        a, b = [p for p in p3 if p in v["c3"]], [p for p in p4 if p in v["c4"]]
        if "rec" not in v and v["s"] == season and origins & set(v["o"]) and a and b and 2 * len(a + b) >= len(p3 + p4):
            v["rec"] = {**rec, "a": a, "b": b}
            matched += 1

# ── DIM 추천 목록 ────────────────────────────────────────────────────────
LINE = re.compile(r"^dimwishlist:item=(\d+)&perks=([\d,]+)(?:#notes:(.*))?")
owner = {h: (g, v) for g in groups.values() for v in g["v"] for h in v["hs"]}
for h in sorted(XUR.keys() - owner.keys()):
    notes[f"도감에 없는 쥴 판매 후보: {ko_name(h)} ({h})"] += 1
pairs = collections.defaultdict(lambda: {"e": collections.defaultdict(set), "v": collections.defaultdict(set)})
block, block_no, title = "", 0, ""
with open(fetch(DIM_LIST, "voltron.txt"), encoding="utf-8") as fh:
    for line in fh:
        if line.startswith("title:"):
            title, block = line.lower(), ""
            block_no += 1
        elif line.startswith(("//notes:", "description:")):
            block = line.lower()
            block_no += 1
        else:
            m = LINE.match(line)
            if not m or m.group(1) not in owner:
                continue
            _, v = owner[m.group(1)]
            ids = {HASH_PERK[p] for p in m.group(2).split(",") if p in HASH_PERK}
            a = [p for p in ids if p in v["c3"]]
            b = [p for p in ids if p in v["c4"] and p not in a] or [p for p in ids if p in v["c4"]]
            if len(a) != 1 or len(b) != 1 or a == b:
                continue
            text = title + block + (m.group(3) or "").lower()
            for mode, word in (("e", "pve"), ("v", "pvp")):
                if word in text:
                    pairs[id(v)][mode][a[0], b[0]].add(block_no)
for g in groups.values():
    for v in g["v"]:
        v["dim"] = {}
        for mode in "ev":
            rank = sorted(pairs[id(v)][mode].items(), key=lambda kv: (-len(kv[1]), kv[0]))
            if rank:
                one = collections.defaultdict(set)
                for (a, b), s in rank:
                    one[a] |= s
                    one[b] |= s
                v.setdefault("pairs", {})[mode] = [x for (a, b), s in rank for x in (a, b, len(s))]
                v["dim"][mode] = {"c": [[a, b, len(s)] for (a, b), s in rank[:6]],
                                  "p": {p: len(s) for p, s in sorted(one.items())}}

# ── 경이 무기 ────────────────────────────────────────────────────────────
EXO_TIER = {r[2].strip().lower(): r[14].strip() for r in SHEETS["Exotic Weapons"] if len(r) > 14}
CAT_ALIAS = {"Acrius": "Legend of Acrius", "Whisper": "Whisper of the Worm", "Worldline": "Worldline Zero",
             "Skyburner": "Skyburner's Oath", "Prometheus": "Prometheus Lens", "Khvostov": "Khvostov 7G-0X",
             "Prospector": "The Prospector", "Wardcliff Coil": "The Wardcliff Coil", "Colony": "The Colony",
             "Jade Rabbit": "The Jade Rabbit", "Huckleberry": "The Huckleberry"}
# 영문 기록명이 Catalyst로 끝나지 않는 항목. 벡스칼리버의 같은 이름 기록은 무기 패턴이다.
CAT_RECORD = {
    "2794989": "Whirling Ovation", "2528168110": "One Thousand Voices", "2329638530": "Lorentz Driver",
    "3787307395": "Vexcalibur", "828471459": "Ice Breaker", "53211077": "Turncoat", "1431958594": "Fafnir",
}


def catalyst_goal(name, record):
    """번지 업적의 실제 목표만 읽는다. 촉매제 삽입 상태값 2는 필요 수량이 아니다."""
    goals = [DEF["ko", "Objective"][str(h)] for h in record.get("objectiveHashes", [])]
    targets = [(g["progressDescription"], g["completionValue"]) for g in goals
               if g.get("progressDescription") != "촉매제 삽입"]
    if not targets:
        return ""
    description = record["displayProperties"]["description"]
    if len(targets) == 1 and targets[0][1] == 1:
        # 제작·주입·획득 여부를 세는 기록. 직업 월도 등은 목표명이 ‘대상 처치’여도 삽입만 요구한다.
        return "형성 또는 재형성으로 촉매제 적용" if targets[0][0] == "촉매제 재형성" or description == "촉매제 삽입" else description
    if name == "Necrochasm":
        return f"대영혼의 정수 누적 {targets[0][1]}개 (무기 획득에 쓴 정수 포함)"
    if name == "Rat King":
        # 7.2.0.1부터 단독 진행 가능. 업적에 남은 예전 조건 대신 걸작 업그레이드 3546470356을 따른다.
        return "쥐의 왕으로 대상 처치 · PvE에서 화력팀원이 쥐의 왕으로 결정타를 기록하면 추가 진척도 획득"
    if name == "Sweet Business":
        return f"4명 이상 다중 처치로 진척도 {targets[0][1]} 달성"
    if name == "Ruinous Effigy":
        return f"무기 또는 변환 구체로 대상 {targets[0][1]}명 처치"
    parts = []
    for label, count in targets:
        if not label or count < 1:
            raise ValueError(f"촉매제 완성 목표 확인 필요: {name} {targets}")
        unit = "개" if label.endswith("메달") else "회"
        parts.append(f"{label} {count:,}{unit}")
    goal = " · ".join(parts)
    if name in ("Outbreak Perfected", "Dead Man's Tale", "Whisper of the Worm", "Dead Messenger"):
        return f"제작 무기에 촉매제 적용 또는 기존 무기로 {goal}"
    if name == "MIDA Multi-Tool":
        return f"시련의 장에서 수호자 {targets[0][1]}명 정밀 처치"
    if name == "Sturm":
        return f"질풍과 노도를 함께 장착하고 {goal}"
    note = {
        "Ager's Scepter": "정밀 처치 시 추가 진척도 획득",
        "Leviathan's Breath": "무기나 능력으로 강력한 전투원을 처치하면 더 빨리 진행",
        "Whirling Ovation": "영겁의 사막에서 다른 수호자의 수수께끼 풀이 돕기",
        "Ice Breaker": "베스퍼의 주인 퍼즐로도 진척도 획득",
    }.get(name)
    if not note and "진척도가 추가로 증가합니다" in description:
        note = description.split(". ")[-1]
    return f"{goal} (기본 목표) · {note}" if note else goal


catalyst, catalyst_goals = {}, {}
for h, r in DEF["en", "Record"].items():
    n = r["displayProperties"].get("name", "")
    if h in CAT_RECORD or n.endswith("Catalyst"):
        n = CAT_RECORD.get(h, n[:-9].strip())
        n = CAT_ALIAS.get(n, n)
        record = DEF["ko", "Record"][h]
        how = clean((record.get("stateInfo") or {}).get("obscuredDescription")).replace("\n", " ")
        catalyst[n] = tidy_source(how)
        catalyst_goals[n] = catalyst_goal(n, record)
# 게임 기록에 획득처가 없는 촉매제. 확인한 글: gamerant·kyberscorner·gamingpromax·grindout(2026-06 업적의 기념비), thegamepost(얼음 파쇄기), shacknews 149829(파프니르)
catalyst.update({
    "One Thousand Voices": "마지막 소원 레이드 최종 상자, 만신전 모르게스 (무작위)",
    "Anarchy": "선봉대 작전·갬빗·시련의 장, 경이 명령 또는 만신전 폭동 프라임 (무작위)",
    "Osteo Striga": "제작한 무기 레벨 10부터 화성 거주지의 성물에서 촉매제를 넣고 재형성",
    "Turncoat": "업적의 기념비 보상 패스 90등급",
    "Fafnir": "쥴의 이상한 장비 품목에서 이상한 동전 71개로 구매 (게임 안 표기는 선봉대 작전·갬빗·시련의 장)",
    "Ice Breaker": "베스퍼의 주인 던전 비밀 상자 (얼음 파쇄기로 시공 수정 4개를 부숴 번호를 모으는 퍼즐)",
    "Wicked Implement": "선봉대 작전·시련의 장·갬빗 완료 보상에서 무작위 획득",
    "New Land Beyond": "운명의 경계 또는 저항자 보유 시 탑의 특별 품목 단말기에서 무기와 함께 수령",
    "Forerunner": "이상한 호의 16등급에서 이상한 액세스 카드를 받고 ‘필생의 역작 II’ 완료",
    "Vexcalibur": "최고급 작전에서 //노드.오버라이드.아발론// 반복 완료 (마스터 이상 권장, 촉매제 3종)",
    "Barrow-Dyad": "초현실 첫 완료로 1번 획득. 2~4번은 마스터 이상에서 완료할 때마다 순서대로 획득",
    "Praxic Blade": "경이 임무 ‘불과 얼음’에서 3종, 평형 던전에서 1종",
    "Whirling Ovation": "영겁의 사막 레이드 (시뮬런트 송신기에서 촉매제를 조율한 뒤 다음 전투 완료)",
})
# 시즌 패스 출시 당시의 기록 문구 대신 현행 상인에게 있는 퀘스트와 교환 항목을 확인한다.
BANSHEE_QUESTS = {
    "Eriana's Vow": 55722088, "Symmetry": 747436434, "Tommy's Matchbook": 3638652605,
    "Witherhoard": 3496531766, "Duality": 2652352679, "Ticuu's Divination": 4208139872,
    "Cryosthesia 77K": 3273285996, "Lorentz Driver": 1688645344, "Grand Overture": 3669113309,
    "Trespasser": 364003008, "Delicate Tomb": 2927847132, "The Manticore": 2855966190,
    "Verglas Curve": 2857343851, "Centrifuse": 4188409722, "Ex Diris": 2429897656, "Dragon's Breath": 3854532214,
}
vendors = DEF["ko", "Vendor"]
banshee = {row["itemHash"] for row in vendors["672118013"]["itemList"]}
for name, quest in BANSHEE_QUESTS.items():
    if quest not in banshee or KO[str(quest)]["itemTypeDisplayName"] != "퀘스트 단계" or name not in catalyst:
        raise ValueError(f"밴시-44 촉매제 퀘스트 확인 필요: {name} {quest}")
    catalyst[name] = f"무기 획득 후 탑의 밴시-44에게 ‘{ko_name(quest)}’ 퀘스트를 받아 완료"

# 메아리부터 무법까지. 무기 자체의 보관소 가격과 해당 패스의 촉매제 가격은 별개다.
for vendor_hash in ("3394295932", "3394295933", "3394295934", "4213004375", "4213004374", "41140288"):
    vendor = vendors[vendor_hash]
    season = vendor["displayProperties"]["name"]
    offers = [row for row in vendor["itemList"] if en_name(row["itemHash"]).endswith(" Catalyst")]
    if len(offers) != 1 or len(offers[0]["currencies"]) != 1:
        raise ValueError(f"지난 시즌의 기념비 촉매제 확인 필요: {season}")
    name = en_name(offers[0]["itemHash"]).removesuffix(" Catalyst")
    cost = offers[0]["currencies"][0]
    if name not in catalyst or cost["itemHash"] != 4041218086 or cost["quantity"] <= 0:
        raise ValueError(f"보상 패스 촉매제 가격 확인 필요: {name} {cost}")
    catalyst[name] = (f"탑 → 지난 시즌의 기념비 → ‘{season}’에서 크로노로그 {cost['quantity']}개로 교환 "
                      "(해당 패스의 잠금 상태 확인)")
# 게임 기록에는 "레이드 또는 던전", "드레드노트"처럼 넓게만 적힌 것. 이 사이트의 해당 공략 페이지에서 확인한 내용과 같게 쓴다
catalyst.update({
    "Collective Obligation": "신봉자의 서약 레이드 룰크 (확률 드랍)",
    "Conditional Finality": "악몽의 뿌리 레이드 네자렉 (확률 드랍)",
    "Divinity": "구원의 정원 레이드 신성한 정신, 만신전 축성의 정신",
    "Eyes of Tomorrow": "딥스톤 무덤 레이드 타닉스 (확률 드랍)",
    "Euphony": "구원의 경계 레이드 목격자 (확률 드랍)",
    "Touch of Malice": "왕의 몰락 레이드의 숨겨진 발판 3곳과 수랑 비밀 방의 성물 넣기 퍼즐 완료",
    "Vex Mythoclast": "유리 금고 레이드 안 오라클 단상 5개 퍼즐",
    "Necrochasm": "크로타의 최후 한 판에서 발판 전투 두 번 완료 (교각을 건넌 뒤, 이르 유트를 처치한 뒤)",
    "Riskrunner": "‘희망의 불꽃’ 퀘스트의 ‘위험/보상’ 임무 (게임 기록에는 공격전도 표기)",
    "No Time to Explain": "빛의 저편 캠페인 완료 후 엑소 스트레인저의 ‘머지않아’ 퀘스트 완료",
    "Wish-Ender": "조각난 왕관 던전 둘 인카루 (확률 드랍)",
    "Xenophage": "이단의 구덩이 던전 줄마크 (확률 드랍)",
    "Heartshadow": "이중성 던전 안 숨은 악몽 3마리 퍼즐",
    "Hierarchy of Needs": "감시자의 첨탑 던전 마스터 난이도 완료",
    "Gjallarhorn": "탐욕의 손아귀 던전 안 촉매제 상자 3개 (한 번에 열기)",
    "Finality's Auger": "찢어낸 교리 던전 퀘스트 \"침잠하는 미궁\"",
    "Heirloom": "평형 던전 (퀘스트 \"사잇길\"을 끝내고 사원 화로에서 촉매제를 조율)",
    # 게임 기록은 "레이드 또는 던전", gamingpromax·grindout(2026-06)은 일반 활동 무작위라 둘 다 적음
    "Tarrabah": "자료가 갈림: 선봉대·시련의 장·갬빗에서 무작위, 또는 레이드·던전",
    "The Lament": "경이 명령의 경이 지급품·선봉대·시련의 장·갬빗 획득 보고 (게임 기록은 레이드·던전)",
})
# 게임 수집품 문구가 비었거나 너무 넓은 경이 획득처
EXO_SOURCE = {
    "Divinity": "구원의 정원 레이드 (경이 퀘스트 \"신성한 파편\")",
    "Wish-Ender": "조각난 왕관 던전 (퀘스트 \"사냥꾼의 유품\")",
    "Xenophage": "이단의 구덩이 던전 (경이 퀘스트 \"여정\")",
    "Necrochasm": "크로타의 최후 레이드 (퀘스트 \"바닥없는 구덩이\")",
    "Gjallarhorn": "퀘스트 \"그리하여 늑대가 비행하리라\" (탐욕의 손아귀 던전)",
    "Heartshadow": "이중성 던전", "Ice Breaker": "베스퍼의 주인 던전",
    "Finality's Auger": "찢어낸 교리 던전", "Heirloom": "평형 던전",
    "Riskrunner": "발사 기지 ‘위험/보상’ 또는 아이코라 레이의 ‘새로운 빛 장비’ 전기 선택",
    "Sunshot": "아이코라 레이의 ‘새로운 빛 장비’ 태양 선택 또는 경이 엔그램",
    "Graviton Lance": "아이코라 레이의 ‘새로운 빛 장비’ 공허 선택 또는 경이 엔그램",
    "Tractor Cannon": "발사 기지 ‘메이브의 보관함’ 또는 경이 엔그램",
    "Osteo Striga": "마녀 여왕 캠페인 완료 후 화성의 거주지에서 형성",
    "Legend of Acrius": "‘만신전의 무기’ 칼루스 단계 또는 탑의 경이 보관소",
    "Tarrabah": "‘만신전의 무기’ 칼루스 단계 또는 탑의 경이 보관소",
    "Anarchy": "‘만신전의 무기’ 폭동 프라임 단계 또는 탑의 경이 보관소",
    "One Thousand Voices": "마지막 소원 레이드 또는 ‘만신전의 무기’ 모르게스 단계",
    "Touch of Malice": "왕의 몰락 레이드 또는 ‘만신전의 무기’ 모르게스 단계",
    "Sweet Business": "‘여왕의 부름’ 퀘스트 또는 경이 엔그램",
    "Monte Carlo": "아이코라 레이의 타임라인 회상 또는 경이 엔그램",
    "Arbalest": "쇼 한의 ‘심장 깊숙한 곳’ 퀘스트 또는 경이 엔그램",
    "The Chaperone": "‘추억팔이’ 퀘스트",
    "No Time to Explain": "빛의 저편 캠페인 완료 후 엑소 스트레인저에게 획득",
    "Quicksilver Storm": "탑의 경이 보관소 · 촉매제는 ‘폭풍 속 데이터 단자’ 퀘스트",
    "Fafnir": "탑 안뜰의 용기의 신조에서 전설적 표식 50개로 교환",
    "Heir Apparent": "탑 안뜰의 용기의 신조에서 전설적 표식 50개로 교환",
    "Malfeasance": "갬빗 경이 퀘스트 ‘빛 속의 어둠’ (퀘스트용 ‘부패한 자’ 포함)",
    "Deathbringer": "달 경이 퀘스트 ‘죽음의 교향곡’",
    "Ergo Sum": "첫 획득은 창백한 심장 ‘필연적 영웅’의 마지막 임무 ‘희망’",
    "Praxic Blade": "저항자 경이 임무 ‘불과 얼음’",
    "Deterministic Chaos": "‘끝나지 않은 일’ 퀘스트 중 ‘남은 것’에서 획득",
}

# 도감 → 획득 공략. 9.7.0 이후 최고급 작전은 수집품에 남은 과거 시즌·보관소 문구보다
# 임무 원본을 우선한다. 목적지에서 시작하는 퀘스트는 각자 다른 선행 조건을 유지한다.
guides = {
    "벡스 신화배격자": "vog", "천의 목소리": "last-wish", "신성": "garden-of-salvation",
    "내일의 눈": "deep-stone-crypt", "공동의 의무": "vow-of-the-disciple", "악의의 손길": "kings-fall",
    "조건부 최종성": "root-of-nightmares", "괴사의 균열": "crotas-end", "조화로운 음조": "salvations-edge",
    "회오리 갈채": "desert-perpetual",
}
pinnacle = {}
# 시즌 패스·예약 구매로 처음 나온 무기도 현재 보관소의 판매 목록을 우선한다.
archive = {str(item["itemHash"]) for h in ("2779423129", "523199268")
           for item in DEF["ko", "Vendor"][h]["itemList"]}
for group in ("dungeons", "missions"):
    for path in glob.glob(os.path.join(HERE, group, "*.json")):
        guide = load_json(path)
        loot = guide.get("loot", {})
        rewards = [loot["exotic"]] if loot.get("exotic") else loot.get("exotics", [])
        for reward in rewards:
            guides[reward["name"]] = f'{group}/{guide["slug"]}'
            if group == "missions" and not guide.get("destination"):
                pinnacle[reward["name"]] = guide["name"]
STAT_KO = {h: s["displayProperties"].get("name", "") for h, s in DEF["ko", "Stat"].items()}


def catalyst_effects(i):
    fx = []
    for p in i.get("perks") or []:
        d = (DEF["ko", "SandboxPerk"].get(str(p["perkHash"])) or {}).get("displayProperties") or {}
        text = clean(d.get("description"))
        if text and text not in [x[1] for x in fx]:
            fx.append([d.get("name", ""), text])
    st = [f"{STAT_KO.get(str(s['statTypeHash']))} {s['value']:+d}" for s in i.get("investmentStats") or []
          if s["value"] and STAT_KO.get(str(s["statTypeHash"]))]
    return fx, st


def socket_catalyst(item):
    """제작 개조와 이름이 무기와 다른 걸작은 해당 무기의 실제 소켓에서만 가져온다."""
    choices = []
    for socket in item["sockets"]["socketEntries"]:
        for h, _ in plug_hashes(socket):
            plug = EN[str(h)]
            kind = (plug.get("plug") or {}).get("plugCategoryIdentifier", "")
            if kind != "catalysts" and not kind.endswith(".masterwork"):
                continue
            fx, stats = catalyst_effects(plug)
            label = ko_name(h)
            if not fx:
                # 실천의 칼날과 컬의 그림자는 효과가 플러그 자체의 설명에만 있다.
                text = clean(KO[str(h)]["displayProperties"].get("description"))
                if text and not text.startswith("이 무기를 걸작으로 업그레이드"):
                    fx = [[label, text]]
            if not fx and not stats:
                continue
            # 벡스칼리버의 ‘약탈 개조’ 등 개조 명칭과 실제로 붙는 퍽 이름을 구분한다.
            if label.endswith("개조") and len(fx) == 1 and label != fx[0][0]:
                effect = fx[0][0]
                fx[0][0] = label if not effect or label == effect + " 개조" else f"{label} · {effect}"
            if (fx, stats) not in choices:
                choices.append((fx, stats))
    if len(choices) == 1:
        return {"p": choices[0][0], "s": choices[0][1]}
    if choices:
        if any(len(fx) != 1 or stats for fx, stats in choices):
            raise ValueError(f"선택형 촉매제의 개별 효과·능력치 확인 필요: {item['hash']}")
        return {"p": [fx[0] for fx, _ in choices], "s": [], "choose": True}
    raise ValueError(f"촉매제 효과 확인 필요: {item['hash']}")


catalyst_fx = {}
for h, i in EN.items():
    n = i["displayProperties"].get("name", "")
    if not n.endswith("Catalyst") or not (i.get("plug") or {}).get("plugCategoryIdentifier", "").endswith("masterwork"):
        continue
    fx, st = catalyst_effects(i)
    n = n[:-9].strip()
    old = catalyst_fx.get(CAT_ALIAS.get(n, n))
    if (fx or st) and (not old or len(fx) > len(old[0])):
        catalyst_fx[CAT_ALIAS.get(n, n)] = (fx, st)
exotics = {}
for h, i in EN.items():
    if i.get("itemType") != 3 or i["inventory"].get("tierType") != 6:
        continue
    n = i["displayProperties"]["name"].strip()
    traits = []
    for s in (i.get("sockets") or {}).get("socketEntries", []):
        q = s.get("singleInitialItemHash")
        if not q or str(q) not in EN:
            continue
        if category(q) in ("intrinsics", "frames", "origins"):
            row = [ko_name(q), clean(KO[str(q)]["displayProperties"].get("description")), icon(q)]
            # 한국어 설명 앞에 다른 무기의 반딧불이·몸통 사격 문단이 붙은 판본만 교정한다.
            if en_name(q) == "Charged with Blight" and "중첩이 1회 제거됩니다.정밀 공격 시" in row[1]:
                row[1] = row[1].split("중첩이 1회 제거됩니다.", 1)[1]
            pid = PERK_ID.get(("p", en_name(q).lower()))
            lines = EXO_DETAIL.get((n.lower(), en_name(q).strip().lower()))
            if category(q) == "frames" and pid is not None:
                row.append(pid)
            elif lines:
                row += [None, lines]
            if row[0] and row[1] and row[:2] not in [t[:2] for t in traits]:
                traits.append(row)
    e = {"en": n, "n": ko_name(h), "t": KO[h]["itemTypeDisplayName"], "el": i.get("defaultDamageType"),
         "am": i["equippingBlock"].get("ammoType"), "ic": icon(h), "src": EXO_SOURCE.get(n) or source_of(i), "tr": traits,
         "g": EXO_TIER.get(n.lower(), ""), "cs": catalyst.get(n, ""), "cx": catalyst_fx.get(n), "h": h,
         "s": season_of(i), "index": i.get("index", 0), "st": base_stats(i, intrinsic(i)),
         "rnd": sum(1 for s in (i.get("sockets") or {}).get("socketEntries", []) if s.get("randomizedPlugSetHash"))}
    old = exotics.get(n)
    if old:
        e["src"] = e["src"] or old["src"]
        old["src"] = old["src"] or e["src"]
        e = e if (len(e["tr"]), e["index"]) >= (len(old["tr"]), old["index"]) else old
    exotics[n] = e

# ── 퍽 마무리 ────────────────────────────────────────────────────────────
users = collections.defaultdict(set)
for key, g in groups.items():
    for v in g["v"]:
        for p in v["c3"] + v["c4"] + v["o"]:
            users[p].add(key)
perks_out = []
for pid, p in enumerate(PERKS):
    d = DETAIL[p["k"]].get(p["en"].lower())
    if not d:
        sys.exit(f"상세 설명 없음: {p['en']} — tools/weapons/*.txt 에 추가하세요")
    trait = [h for h in p["hs"] if "nhanced" not in (EN[h].get("itemTypeDisplayName") or "")
             and not en_name(h).endswith(" Enhanced")]
    h = min(trait or p["hs"], key=int)
    tier = (PERK_TIER if p["k"] == "p" else ORIGIN_TIER).get(p["en"].lower(), "")
    row = {"n": ko_name(h), "en": p["en"], "d": clean(KO[h]["displayProperties"].get("description")),
           "x": d["x"], "t": d["t"], "ic": icon(h), "w": len(users[pid])}
    if d["e"]:
        row["e"] = d["e"]
    if tier:
        row["g"] = tier
    if p["k"] == "o":
        row["o"] = 1
    perks_out.append(row)
unused = [n for k in "po" for n in DETAIL[k] if (k, n) not in PERK_ID]

# ── 무기 마무리 ──────────────────────────────────────────────────────────
def distinguish_versions(versions):
    """같은 시즌·속성이면 실제로 다른 기원 속성이나 상위판으로 구분한다."""
    groups = collections.defaultdict(list)
    for v in versions:
        groups[v["s"], v["el"]].append(v)
    for group in groups.values():
        if len(group) == 1:
            continue
        origins = [set(v.get("o", [])) for v in group]
        different = set.union(*origins) - set.intersection(*origins)
        if len({v.get("ad") for v in group}) == len(group):
            labels = [v.get("ad", "일반판") for v in group]
        elif len(different) == 1:
            p = different.pop()
            labels = [perks_out[p]["n"] + (" 있음" if p in col else " 없음") for col in origins]
        else:
            labels = [" · ".join(perks_out[p]["n"] for p in v.get("o", []) if p in different) for v in group]
        for v, label in zip(group, labels):
            v["variant"] = label if label and labels.count(label) == 1 else "번호 " + v["h"]


def alternate_perks(group, version, rec):
    """여러 판을 한 줄로 평가한 경우, 해당 칸이 있는 다른 판으로만 연결한다."""
    for side, col in (("a", "c3"), ("b", "c4")):
        for p in rec[col]:
            if p in version[col]:
                continue
            eligible = [v for v in group["v"] if p in v[col] and p not in v["ret"]]
            if not eligible:
                notes[f"추천 퍽을 어느 판에서도 못 찾음: {group['en']} {PERKS[p]['en']}"] += 1
                continue
            # 같은 칸이 여러 판에 있으면 시트의 획득처와 일치하는 판을 먼저 본다.
            target = next((v for v in eligible if v["xur"] and "쥴" in rec["src"]), eligible[0])
            yield [side, p, target["hs"][0]]


weapons = []
for g in groups.values():
    vs = []
    has_xur = any(v["xur"] for v in g["v"])
    for v in g["v"]:
        rec = v.get("rec")
        row = {"h": v["hs"][0], "s": SEASON_NAME.get(v["s"], "") if v["s"] else "", "i": v["s"] or 0, "el": v["el"], "f": v["f"],
               "a": v["c3"], "b": v["c4"], "pc": part_columns(EN[v["hs"][0]]), "ic": v["ic"], "st": [v["st"].get(s, 0) for s in STAT_ORDER]}
        src = (rec or {}).get("src", "")
        if has_xur and "쥴" in src:
            # 시트에 함께 적힌 이단의 구덩이는 새 시즌 판만 해당. 쥴은 아이템 번호로 판별한다.
            src = ", ".join(s for s in src.split(", ") if s != "쥴" and
                            not (s == "이단의 구덩이 던전" and v["s"] != rec["season"]))
        elif src == "쥴":
            src = "쥴 (이지스 시트)"
        if v["xur"]:
            row["xur"] = v["xur"]
        if src or v["src"]:
            row["src"] = src or v["src"]
            if not src:
                row["old"] = 1  # 출시 당시 매니페스트 문구
        if v["o"]:
            row["o"] = v["o"]
        if v["shared"]:
            row["shared"] = v["shared"]
        if v["fixed"]:
            row["fixed"] = 1
        if v["ret"]:
            row["x"] = v["ret"]
        if v["ad"]:
            row["ad"] = v["ad"]
        if v["cr"]:
            row["cr"] = 1
        if rec:
            row["rec"] = {k: rec[k] for k in ("g", "r", "a", "b", "br", "mg", "mw") if rec[k]}
            elsewhere = list(alternate_perks(g, v, rec))
            if elsewhere:
                row["elsewhere"] = elsewhere
        if v["dim"]:
            row["dim"] = v["dim"]
        vs.append(row)
    distinguish_versions(vs)
    weapons.append({"n": g["n"], "en": g["en"], "t": g["t"], "am": g["v"][0]["am"], "v": vs})
for e in exotics.values():
    row = {"n": e["n"], "en": e["en"], "t": e["t"], "am": e["am"], "x": 1,
           "v": [{"h": e["h"], "s": SEASON_NAME.get(e["s"], "") if e["s"] else "", "i": e["s"] or 0, "el": e["el"], "ic": e["ic"],
                  "pc": part_columns(EN[e["h"]]), "st": [e["st"].get(s, 0) for s in STAT_ORDER]}], "tr": e["tr"]}
    if e["en"] not in EXO_CHAMPION:
        raise ValueError(f"용사 대응을 모르는 경이 무기: {e['en']} — tools/weapons/exotic_champions.txt 에 추가하세요")
    row["ch"], memo = EXO_CHAMPION[e["en"]]
    if memo:
        row["cn"] = memo
    for k in ("g", "src", "cs"):
        if e[k]:
            row[k] = e[k]
    if catalyst_goals.get(e["en"]):
        row["cg"] = catalyst_goals[e["en"]]
    if e["n"] in guides:
        row["guide"] = guides[e["n"]]
    elif str(e["h"]) in archive:
        row["src"] = "탑의 경이 보관소"
    if e["en"] == "New Land Beyond":
        row["src"] = "운명의 경계 또는 저항자 보유 시 탑의 특별 품목 단말기나 경이 보관소"
    if e["n"] in pinnacle:
        row["src"] = f'최고급 작전 → {pinnacle[e["n"]]}'
    if e["cx"]:
        row["cx"] = {"p": e["cx"][0], "s": e["cx"][1]}
    elif row.get("cg"):
        row["cx"] = socket_catalyst(EN[e["h"]])
    if "cx" in row and not row["cx"].get("choose") and EXO_DETAIL.get((e["en"].lower(), "촉매제")):
        row["cx"]["x"] = EXO_DETAIL[e["en"].lower(), "촉매제"]
    if row.get("cx", {}).get("choose"):
        # 선택형은 효과마다 [이름, 게임 설명, 수치 줄]. 이름이 바뀌어 수치를 못 붙이면 알린다.
        for part in row["cx"]["p"]:
            lines = EXO_DETAIL.get((e["en"].lower(), "촉매제: " + part[0].lower()))
            if lines:
                part.append(lines)
            else:
                print("  촉매제 수치 없음:", e["en"], part[0])
    if e["rnd"]:
        row["rnd"] = 1
    weapons.append(row)
bad_types = {w["t"] for w in weapons} - set(TYPE_ORDER)
if bad_types:
    sys.exit(f"모르는 무기군: {bad_types}")
weapons.sort(key=lambda w: (TYPE_ORDER.index(w["t"]), w["n"]))

# 시트는 탭(무기군)마다 갱신일이 달라 가장 오래된 날과 최근 날을 함께 적는다
sheet_days = sorted(r[1] for r in SHEETS["Status"] if r[0] in WEAPON_TABS + ["Perks", "Origin Traits", "Exotic Weapons"])
sheet_date = f"{sheet_days[0]}~{sheet_days[-1]}"
element_icon = {d["enumValue"]: (d["displayProperties"].get("icon") or "").rsplit("/", 1)[-1]
                for d in DEF["ko", "DamageType"].values()}
data = {
    "ver": manifest["version"], "sheet": sheet_date, "eli": {k: element_icon[k] for k in DAMAGE}, "types": TYPE_ORDER, "el": DAMAGE, "am": AMMO,
    "st": [[STAT_KO[s], 1 if s in NUMERIC else 0] for s in STAT_ORDER],
    "ch": CHAMPION, "parts": PARTS, "psets": PART_SETS, "frames": FRAMES, "perks": perks_out, "weapons": weapons,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
    fh.write("/* tools/build_weapons.py 가 만든 파일. 직접 고치지 않는다. */\n")
    fh.write("window.D2_WEAPONS=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")

# 내 무기 판정에만 쓰는 자료: 같은 무기의 다른 해시 → 도감 해시, DIM 추천 조합 전체 [3번, 4번, 추천 수, …]
judge = {"h": {h: v["hs"][0] for g in groups.values() for v in g["v"] for h in v["hs"][1:]},
         # 상위판(숙련자 등) 아이템 → 붙는 이름. 일반판과 퍽이 같으면 한 버전으로 합쳐 두어서 아이템마다 따로 적는다
         "u": {h: m.group(1) for g in groups.values() for v in g["v"] for h in v["hs"] if (m := VARIANT_KO.search(ko_name(h)))},
         "c": {v["hs"][0]: v["pairs"] for g in groups.values() for v in g["v"] if v.get("pairs")}}
with open(JUDGE_OUT, "w", encoding="utf-8", newline="\n") as fh:
    fh.write("/* tools/build_weapons.py 가 만든 파일. 직접 고치지 않는다. */\n")
    fh.write("window.D2_JUDGE=" + json.dumps(judge, separators=(",", ":")) + ";\n")

leg = [w for w in weapons if not w.get("x")]
print(f"전설 {len(leg)}종 (버전 {sum(len(w['v']) for w in leg)}) · 경이 {len(weapons) - len(leg)}종 · "
      f"속성 {sum(1 for p in perks_out if not p.get('o'))} · 기원 속성 {sum(1 for p in perks_out if p.get('o'))}")
print(f"시트 등급이 붙은 버전 {matched} · DIM 추천이 있는 버전 {sum('dim' in v for w in leg for v in w['v'])}")
print(f"쥴 판매 후보 {len(XUR)}개 · 다른 버전에서 찾은 추천 퍽 {sum(len(v.get('elsewhere', [])) for w in leg for v in w['v'])}개")
print(f"획득처 있는 전설 버전 {sum('src' in v or 'xur' in v for w in leg for v in w['v'])} · 촉매제 획득처 "
      f"{sum('cs' in w for w in weapons)} · 완성 목표 {sum('cg' in w for w in weapons)} · 촉매제 효과 {sum('cx' in w for w in weapons)}")
print(f"{OUT} {os.path.getsize(OUT):,} 바이트 · 판정용 {os.path.getsize(JUDGE_OUT):,} 바이트 · "
      f"경이 상세 {sum(len(t) > 4 for w in weapons for t in w.get('tr', []))}칸")
if unused:
    print("쓰이지 않은 상세 설명:", unused)
for k, c in notes.most_common():
    print("  확인", k, c)
