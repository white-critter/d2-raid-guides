"""던전·경이 임무 공략 생성: tools/<분류>/<slug>.json -> <분류>/<slug>/index.html

사용법:
  python -I tools/build_dungeons.py --missions      # tools/missions/ 경이 임무 공략과 허브 카드 (다른 옵션과 조합 가능)
  python -I tools/build_dungeons.py --pinnacle      # tools/pinnacle/ 서행·맹공격 공략과 최고급 작전 카드
  python -I tools/build_dungeons.py --pantheon      # 만신전 세 연전과 개별 전투 바로가기
  python -I tools/build_dungeons.py                 # 전부 만들기 + 검사 + 허브(index.html)의 던전 카드 채우기
  python -I tools/build_dungeons.py vespers-host    # 하나만
  python -I tools/build_dungeons.py --check [slug…] # 검사만 (파일을 쓰지 않음)
  python -I tools/build_dungeons.py --thumbs        # 빠진 영상 썸네일(images/yt_<ID>.jpg)을 받아 온 뒤 만들기
  python -I tools/build_dungeons.py --embed         # 영상이 아직 열리는지(삭제·퍼가기 금지)도 확인
  python -I tools/build_dungeons.py --triumphs      # 업적 문구·보상을 번지 매니페스트(tools/manifest/weapons)에서 다시 읽기

레이드 10개 페이지는 사람이 HTML을 직접 고치지만, 던전 페이지는 11개가 같은 틀이라 자료(JSON)와 모양(이 파일)을 나눴다.
내용은 JSON에서 고치고 다시 생성한다. index.html을 직접 고치면 다음 생성 때 사라진다.

자동으로 채우는 것
  - 무기 종류·속성·등급·추천 속성: weapons/data.js (무기 도감)에서 이름으로 찾아 넣고 도감으로 연결
  - 방어구 세트 효과: armor/data.js 에서 던전 이름으로 찾음
  - 경이 방어구 보상: exotic-armor/data.js 에서 직업과 이름으로 현재 장비 번호를 찾음
  - 업적 조건 문구·칭호: tools/dungeons/triumphs.json (번지 매니페스트 한국어 원문과 보상)
  - 체크리스트: 전투 구간·상자·수집품·업적에서 만듦
"""
import html
import io
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))  # -I로 실행하면 이 폴더를 찾지 않는다.
import card_images
import pantheon_guide
import site_nav

MISSION = "--missions" in sys.argv
PINNACLE = "--pinnacle" in sys.argv
PANTHEON = "--pantheon" in sys.argv
if sum((MISSION, PINNACLE, PANTHEON)) > 1:
    sys.exit("--missions, --pinnacle, --pantheon은 각각 실행하세요.")
GROUP = "pantheon" if PANTHEON else "pinnacle" if PINNACLE else "missions" if MISSION else "dungeons"
KIND = "만신전" if PANTHEON else "최고급 작전" if PINNACLE else "경이 임무" if MISSION else "던전"
SRC = os.path.join(ROOT, "tools", GROUP)
OUT = os.path.join(ROOT, GROUP)
SITE = "https://white-critter.github.io/d2-raid-guides/"
VER = "20270101g"
GUIDE_CSS_VER = "20270101g"  # theme.css·guide.css·site.css의 공통 배율과 가로폭
GUIDE_JS_VER = "20270101g"  # site.js가 같은 버전으로 통합 색인과 검색 코드를 지연 로드한다.
# blocking="render"를 모르는 브라우저에서 guide.js가 요약과 상단 목차를 넣을 때까지 화면을 가린다.
# 스크립트가 늦거나 멈춰도 3초 뒤에는 모든 브라우저에서 본문을 보인다.
GUIDE_WAIT = ('<script>if (!Object.hasOwn(HTMLScriptElement.prototype, "blocking")) document.documentElement.classList.add("guide-wait"); '
              'setTimeout(() => { document.documentElement.classList.remove("guide-wait"); '
              'for (const s of document.querySelectorAll("script[blocking]")) s.removeAttribute("blocking"); }, 3000);</script>')
ORDER = [
    "shattered-throne", "pit-of-heresy", "prophecy", "grasp-of-avarice", "duality", "spire-of-the-watcher",
    "ghosts-of-the-deep", "warlords-ruin", "vespers-host", "sundered-doctrine", "equilibrium",
]
SECRET_SLUGS = []
# 최초 출시 순서. 봉헌의 세 갈래와 통합판은 같은 공략을 쓴다.
# 화력팀 탐색기의 최고급 작전(2042336100)에 남은 던전 소굴 4종은 9.7.0에서 제외됐다.
OPS_ORDER = [
    "whisper", "zero-hour", "presage", "vox-obscura", "seraph-shield", "avalon",
    "the-coil", "starcrossed", "onslaught-midtown", "encore", "onslaught-widows-court",
    "contest-of-elders", "kells-fall", "derealize", "heliostat", "oblation",
]
OPS_ONLY = {"the-coil": "crawl", "contest-of-elders": "crawl",
            "onslaught-midtown": "onslaught", "onslaught-widows-court": "onslaught"}
MATCHMADE = {*OPS_ONLY, "kells-fall", "derealize"}
if PANTHEON:
    ORDER = list(pantheon_guide.ROUTES)
if PINNACLE:
    ORDER = [slug for slug in OPS_ORDER if slug in OPS_ONLY]
if MISSION:
    # 문자열은 별도 생성할 퀘스트, 객체는 기존 공략의 해당 구간으로 가는 바로가기.
    with open(os.path.join(ROOT, "tools", "secret_quests.json"), encoding="utf-8") as f:
        SECRET_GUIDES = json.load(f)
    SECRET_SLUGS = [x for x in SECRET_GUIDES if isinstance(x, str)]
    ORDER = [
        "whisper", "the-corrupted", "zero-hour", "risk-reward", "symphony-of-death",
        "stealing-stasis", "reforging-the-past", "presage", "parasitic-pilgrimage", "vox-obscura",
        "seraph-shield", "what-remains", "avalon", "starcrossed", "wild-card", "hope", "dual-destiny",
        "encore", "kells-fall", "derealize", "heliostat", "fire-and-ice", "oblation",
    ]
# 허브 카드: 난이도 1~10 (던전끼리 비교, 3명 일반 모드), 필요한 팩
HUB = {
    "shattered-throne": (1, "포세이큰"), "pit-of-heresy": (2, "섀도우킵"), "prophecy": (3, "무료"),
    "grasp-of-avarice": (4, "30주년"), "duality": (6, "마녀 여왕 던전 열쇠"), "spire-of-the-watcher": (4, "마녀 여왕 던전 열쇠"),
    "ghosts-of-the-deep": (8, "빛의 추락 던전 열쇠"), "warlords-ruin": (6, "빛의 추락 던전 열쇠"), "vespers-host": (9, "최후의 형체 던전 열쇠"),
    "sundered-doctrine": (9, "최후의 형체 던전 열쇠"), "equilibrium": (7, "저항자"),
}
EL = {1: "물리", 2: "전기", 3: "태양", 4: "공허", 6: "시공", 7: "초월"}
OK_TAGS = {"strong", "em", "code", "br", "a", "mark"}
# 화면에 그대로 나와도 되는 영문(약호·제작자·고유 표기). 그 밖의 영문이 보이면 알려 준다.
OK_LATIN = re.compile(
    r"^(DPS|DIM|HUD|PvE|PvP|GIF|EDZ|E15|TM|CODA|VS|YouTube|Steam|Bungie|Blueberries|gg|Shacknews|TheGamer|Siru|VG|PC|Gamer|Kyber|Corner|"
    r"[LRABCDSF]\d?|[A-Z]\d|km|m|s|x\d|vs|NPC|HP|AoE|HC|SG|SMG|IKELOS|MIDA)$"
)

problems = []


def bad(slug, msg):
    problems.append(f"[{slug}] {msg}")


# ── 자료 읽기 ────────────────────────────────────────────────
def load_window(path, name):
    text = open(path, encoding="utf-8").read()
    m = re.search(r"window\." + name + r"\s*=\s*", text)
    return json.JSONDecoder().raw_decode(text[m.end():])[0]


WEAPONS = load_window(os.path.join(ROOT, "weapons", "data.js"), "D2_WEAPONS")
ARMOR = load_window(os.path.join(ROOT, "armor", "data.js"), "D2_ARMOR")
EXOTICS = load_window(os.path.join(ROOT, "exotic-armor", "data.js"), "D2_EXOTIC_ARMOR")
EXOTIC_IDS = {(EXOTICS["classes"][a["c"]], a["n"]): a["h"] for a in EXOTICS["items"]}
TRI = json.load(open(os.path.join(SRC, "triumphs.json"), encoding="utf-8"))
BY_NAME = {w["n"]: w for w in WEAPONS["weapons"]}


def weapon(slug, dungeon, name):
    """도감에서 이 던전 판의 무기를 찾는다."""
    w = BY_NAME.get(name)
    if not w:
        close = [n for n in BY_NAME if name.replace(" ", "")[:3] in n.replace(" ", "")][:5]
        bad(slug, f"무기 도감에 없는 이름: {name} (비슷한 이름: {close})")
        return None
    here = [v for v in w["v"] if dungeon in (v.get("src") or "")] or w["v"][:1]
    v = max(here, key=lambda x: x.get("i") or 0)
    return w, v


# ── 작은 조각들 ──────────────────────────────────────────────
def esc(s):
    return html.escape(str(s), quote=True)


class Inline(HTMLParser):
    """JSON 안의 글에 쓸 수 있는 태그는 OK_TAGS 뿐이고 짝이 맞아야 한다."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.stack, self.err, self.text, self.marks = [], [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag not in OK_TAGS:
            self.err.append(f"<{tag}>")
        if tag == "mark":
            self.marks += 1
        if tag == "a" and not (dict(attrs).get("href") or "").startswith(("#", "../", "https://")):
            self.err.append("a href")
        if tag != "br":
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        if tag != "br":
            self.err.append(f"<{tag}/>")

    def handle_endtag(self, tag):
        if not self.stack or self.stack.pop() != tag:
            self.err.append(f"</{tag}>")

    def handle_data(self, data):
        self.text.append(data)


def rich(slug, s, where=""):
    """본문 조각: 허용 태그만 남았는지 확인하고 그대로 넣는다."""
    s = str(s)
    s = re.sub(r"&(?!#?\w+;)", "&amp;", s)
    p = Inline()
    p.feed(s)
    p.close()
    if p.err or p.stack:
        bad(slug, f"태그 문제 {p.err or p.stack} {where}: {s[:60]}")
    visible = html.unescape(" ".join(p.text))
    if where == "그림 설명":
        visible = re.sub(r" · (롱탐의 Game Hub|AEL Games|High Ground Gaming|번지 / Polygon|Gfinity|Arcader News|Ninja Pups / ONE Esports)$", "", visible)
        visible = re.sub(r" · (r3likt|Shacknews|Destinypedia|The Loadout|DualShockers)$", "", visible)
        visible = re.sub(r" · (SaxPlaysGames|Spazmattic|ProGameTalk|The Nerd Stash|The Game Post|Esoterickk|GamesRadar\+|The Escapist|GamesFuze|Dexerto|GosuNoob|Gamerpillar|Karpo Gaming|Sir Wizard|Profane Gaming|Orcz|jorwon|arkangelofkaos|JRodPlaysYT|ChrisBassettTV|TriiGz|Ordinary Sense|360GameTV|JVIT|Mr Fox|Delta_115|d2raidguide)$", "", visible)
    if slug == "khvostov":
        visible = re.sub(r"7G-0[X2]", "", visible)
    if slug == "zero-hour":
        visible = visible.replace("‘M’", "")  # 격납고로 가는 벽면의 실제 표지
    visible = visible.replace("크보스토브 7G-0X", "크보스토브").replace("필생의 역작 II", "필생의 역작")
    visible = re.sub(r"유로파 탐험가 II?(?![a-zA-Z])", "유로파 탐험가", visible)
    for word in re.findall(r"[A-Za-z][A-Za-z0-9']*", visible):
        if not OK_LATIN.match(word):
            LATIN.setdefault(slug, {}).setdefault(word, f"{where}: {s[:70]}")
    return s


LATIN = {}


def plain(s):
    return re.sub(r"<[^>]+>", "", str(s))


class Page:
    def __init__(self, d):
        self.d = d
        self.slug = d["slug"]
        self.name = d["name"]
        self.dir = os.path.join(OUT, self.slug)
        self.records = TRI.get("pantheon" if PANTHEON else self.slug, [])
        self.wipe = PANTHEON or self.slug == "weapons-of-the-pantheon" or GROUP == "dungeons"
        self.imgs = set()
        self.yts = set()
        self.sw = 0
        self.tab = 0
        self.first_img = True
        self.has_clock = False

    def r(self, s, where=""):
        return rich(self.slug, s, where)

    # 그림 ------------------------------------------------------
    def image_src(self, name):
        if PANTHEON:
            return pantheon_guide.image_src(self.slug, name)
        return "./images/" + name

    def size(self, name):
        path = os.path.join(self.dir, self.image_src(name))
        if not os.path.isfile(path):  # img가 빠졌으면 이름이 비어 폴더를 가리킨다 (img()가 이미 알림)
            if name:
                bad(self.slug, f"그림 없음: {name}")
            return 1600, 900
        if os.path.getsize(path) < 5000:
            bad(self.slug, f"5KB 미만: {name}")
        if os.path.getsize(path) > 5_500_000:
            bad(self.slug, f"5MB 초과: {name} ({os.path.getsize(path) // 1024}KB)")
        from PIL import Image

        with Image.open(path) as im:
            return im.size

    def img(self, m, eager=False):
        """그림 전체 보기 단추. m = {img, alt, cap, zoom?}"""
        for k in ("img", "alt", "cap"):
            if not m.get(k):
                bad(self.slug, f"그림 정보 {k} 빠짐: {json.dumps(m, ensure_ascii=False)[:80]}")
        name = m.get("img", "")
        self.imgs.add(name)
        w, h = self.size(name)
        self.r(m.get("cap", ""), "그림 설명")
        zoom = esc(html.unescape(plain(m.get("zoom") or m.get("cap", ""))))
        load = "" if eager else ' loading="lazy"'
        return (
            f'<button type="button" class="zoom-trigger" data-zoom-type="img" data-caption="{zoom}">\n'
            f'<img src="{esc(self.image_src(name))}" alt="{esc(m.get("alt", ""))}" class="zoomable-img"{load} width="{w}" height="{h}" />\n'
            f"</button>"
        )

    def cap(self, m):
        return f'<figcaption>{self.r(m.get("cap", ""), "그림 설명")}</figcaption>'

    def video(self, v):
        yid, start = v["id"], int(v.get("start") or 0)
        if not re.fullmatch(r"[\w-]{11}", yid):
            bad(self.slug, f"영상 ID 모양이 이상함: {yid}")
        self.yts.add(yid)
        name = f"yt_{yid}.jpg"
        self.imgs.add(name)
        path = os.path.join(self.dir, self.image_src(name))
        if THUMBS and not os.path.exists(path):
            fetch_thumb(yid, path)
        w, h = self.size(name)
        cap = self.r(v["cap"], "영상 설명")
        label = esc(html.unescape(plain(v["cap"])))
        when = f"{v['year']}년 영상" if v.get("year") else ""
        t = f"{start // 60}:{start % 60:02d}부터" if start else "처음부터"
        url = f"https://www.youtube.com/watch?v={yid}" + (f"&amp;t={start}s" if start else "")
        note = " · ".join(x for x in (cap, when) if x)
        return (
            f'<figure class="video-figure">\n'
            f'<button type="button" class="video-facade" data-yt-id="{yid}" data-yt-start="{start}" data-caption="{label} ({esc(v["by"])})">\n'
            f'<img src="{self.image_src(name)}" alt="{label.removesuffix(" 영상")} 영상 썸네일" loading="lazy" width="{w}" height="{h}" />\n'
            f'<span class="video-play">영상으로 보기</span>\n<span class="video-time">{t}</span>\n</button>\n'
            f'<figcaption>{note} · <a href="{url}" target="_blank" rel="noopener">YouTube에서 열기</a> ({esc(v["by"])})</figcaption>\n</figure>'
        )

    def media(self, items):
        out = []
        for m in items or []:
            if "videos" in m:
                vids = [self.video(v) for v in m["videos"]]
                out.append(vids[0] if len(vids) == 1 else '<div class="video-grid">\n' + "\n".join(vids) + "\n</div>")
            elif "grid" in m:
                cells = "\n".join(
                    f'<figure class="diagram-sub-item">\n{self.img(x)}\n{self.cap(x)}\n</figure>' for x in m["grid"]
                )
                # 세로로 긴 그림 두 장은 좁은 지도 칸에 위아래로 쌓으면 너무 작아서 나란히 놓는다 (guide.css).
                sizes = re.findall(r'width="(\d+)" height="(\d+)"', cells)
                upright = len(sizes) == 2 and all(int(h) > int(w) for w, h in sizes)
                out.append(f'<figure class="diagram-figure">\n<div class="diagram-grid{" diagram-grid-portrait" if upright else ""}">\n{cells}\n</div>\n</figure>')
            elif "switch" in m:
                out.append(self.switcher(m))
            elif "clock" in m:
                if m["clock"] not in (9, 12):
                    bad(self.slug, "시계 단편 개수는 9개 또는 12개")
                    continue
                self.has_clock = True
                out.append(f'<div id="clock-{m["clock"]}" class="diagram-figure dual-clock" data-dual-clock="{m["clock"]}" hidden></div>')
            elif "img" in m:
                out.append(f'<figure class="diagram-figure">\n{self.img(m, self.eager())}\n{self.cap(m)}\n</figure>')
            else:
                bad(self.slug, f"media 종류를 모름: {list(m)}")
        return "\n\n".join(out)

    def eager(self):
        e, self.first_img = self.first_img, False
        return e

    def switcher(self, m):
        self.sw += 1
        base = f"imgsw-{self.slug}-{self.sw}"
        if not 2 <= len(m["items"]) <= 3:
            bad(self.slug, "스위처는 2~3개만")
        tabs, panels = [], []
        for i, x in enumerate(m["items"], 1):
            on = i == 1
            tabs.append(
                f'<button type="button" class="img-switcher-tab" role="tab" id="{base}-v{i}" aria-selected="{str(on).lower()}" tabindex="{0 if on else -1}">{self.r(x["tab"], "그림 탭")}</button>'
            )
            panels.append(
                f'<div class="img-switcher-panel" role="tabpanel" aria-labelledby="{base}-v{i}"{"" if on else " hidden"}>\n{self.img(x, on and self.eager())}\n{self.cap(x)}\n</div>'
            )
        label = self.r(m["switch"], "그림 묶음")
        return (
            f'<figure class="diagram-figure">\n<div class="img-switcher" data-img-switcher>\n<div class="img-switcher-bar">\n'
            f'<span class="img-switcher-label">{label}</span>\n<div class="img-switcher-tabs" role="tablist" aria-label="{esc(plain(label))} 전환">\n'
            + "\n".join(tabs) + "\n</div>\n</div>\n" + "\n".join(panels) + "\n</div>\n</figure>"
        )

    def ul(self, items, where):
        return '<ul class="bullet-list">\n' + "\n".join(f"<li>{self.r(x, where)}</li>" for x in items) + "\n</ul>"

    def head(self, num, title, lead, where):
        return (
            f'<div class="section-header">\n<span class="section-num">{esc(num)}</span>\n<div>\n<h2>{self.r(title, where)}</h2>\n'
            f'<p class="section-lead">{self.r(lead, where)}</p>\n</div>\n</div>'
        )

    # 전투 구간 ---------------------------------------------------
    def key_card(self, s):
        k, sid = s["key"], s["id"]
        joined = " ".join([k["goal"], k.get("roles", "")] + [a + b for a, b in k["steps"]] + [str(v) for v in k.values() if isinstance(v, str)])
        if re.search(r"<(strong|em)\b", joined):
            bad(self.slug, f"#{sid}: 핵심 카드 안에는 strong/em 금지")
        marks = (k["goal"] + k.get("roles", "") + "".join(a + b for a, b in k["steps"]) + k["wipe"]).count("<mark>")
        if marks > 2:
            bad(self.slug, f"#{sid}: 핵심 카드 mark {marks}곳 (2곳까지)")
        if not 3 <= len(k["steps"]) <= 5:
            bad(self.slug, f"#{sid}: 핵심 단계 {len(k['steps'])}개 (3~5개)")
        for a, b in k["steps"]:
            if len(plain(a)) > 16 or len(plain(b)) > 46:
                bad(self.slug, f"#{sid}: 핵심 단계가 김: {a} / {b} ({len(plain(a))}/{len(plain(b))}자, 16/46자까지)")
        if len(plain(k["goal"])) > 62:
            bad(self.slug, f"#{sid}: 목표 문장이 김 ({len(plain(k['goal']))}자, 62자까지)")
        steps = "\n".join(
            f'<li>\n<span class="key-step-title">{self.r(a, sid)}</span>\n<span class="key-step-desc">{self.r(b, sid)}</span>\n</li>'
            for a, b in k["steps"]
        )
        risk = "전멸" if self.wipe else "위험"
        facts = [f'<div class="key-fact key-fact-wipe"><dt>{risk}</dt><dd>{self.r(k["wipe"], sid)}</dd></div>']
        for key, label, cls in (("dps", "딜", " key-fact-dps"), ("warn", "주의", ""), ("champ", "용사", ""), ("solo", "솔로", ""), ("call", "콜", "")):
            if k.get(key):
                facts.append(f'<div class="key-fact{cls}"><dt>{label}</dt><dd>{self.r(k[key], sid)}</dd></div>')
        return (
            '<div class="key-card">\n<span class="key-card-tag">핵심 기믹</span>\n'
            f'<p class="key-goal">{self.r(k["goal"], sid)}</p>\n<p class="key-roles">{self.r(k["roles"], sid)}</p>\n'
            f'<ol class="key-steps">\n{steps}\n</ol>\n<dl class="key-facts">\n' + "\n".join(facts) + "\n</dl>\n</div>"
        )

    def tabs(self, s):
        self.tab += 1
        tl, pl = [], []
        for i, (label, items) in enumerate(s["tabs"]):
            tid = f"tab-{s['id'][4:]}-{i + 1}"
            on = i == 0
            tl.append(f'<button type="button" role="tab" id="{tid}" aria-selected="{str(on).lower()}" tabindex="{0 if on else -1}">{self.r(label, s["id"])}</button>')
            hid = 'tabindex="0"' if on else 'hidden="until-found"'
            pl.append(
                f'<div role="tabpanel" aria-labelledby="{tid}" {hid}>\n<div class="tab-panel-inner">\n{self.ul(items, s["id"])}\n</div>\n</div>'
            )
        return (
            f'<div class="tabs-container" data-tabs>\n<div role="tablist" aria-label="{esc(s["num"])} 자세한 안내" class="tablist">\n'
            + "\n".join(tl) + "\n</div>\n" + "\n".join(pl) + "\n</div>"
        )

    def section(self, s):
        if not re.fullmatch(r"sec-[a-z0-9-]+", s["id"]):
            bad(self.slug, f"구간 id 모양: {s['id']}")
        parts = [self.head(s["num"], s["title"], s["lead"], s["id"]), self.key_card(s)]
        if s.get("media"):
            parts.append(self.media(s["media"]))
        if s.get("tabs"):
            parts.append(self.tabs(s))
        if not s.get("danger"):
            bad(self.slug, f"#{s['id']}: danger 없음")
        warning = "전멸기 및 자주 하는 실수" if self.wipe else "위험한 구간과 자주 하는 실수"
        parts.append(
            f'<div class="danger-box">\n<h3>{warning}</h3>\n<ul>\n'
            + "\n".join(f"<li>{self.r(x, s['id'])}</li>" for x in s.get("danger", [])) + "\n</ul>\n</div>"
        )
        return f'<section id="{s["id"]}" class="card section-block encounter-section">\n' + "\n\n".join(parts) + "\n</section>"

    # 나머지 섹션 --------------------------------------------------
    def prep(self):
        p = self.d["prep"]
        cards = "\n\n".join(
            f'<article class="sub-card">\n<h3>{self.r(h, "준비")}</h3>\n{self.ul(items, "준비")}\n</article>' for h, items in p["cards"]
        )
        media = "\n\n" + self.media(p["media"]) if p.get("media") else ""
        return f'<section id="sec-prep" class="card section-block">\n{self.head("01", p.get("title", "사전 준비 &amp; 추천 세팅"), p["lead"], "준비")}\n\n<div class="meta-grid">\n{cards}\n</div>{media}\n</section>'

    def terms(self):
        t = self.d["terms"]
        rows = "\n".join(
            f'<tr>\n<th scope="row">{self.r(a, "용어")}</th>\n<td>{self.r(b, "용어")}</td>\n<td>{self.r(c, "용어")}</td>\n</tr>' for a, b, c in t["rows"]
        )
        # 선택표·보상표처럼 용어가 아닌 표는 원본의 caption과 cols로 제목을 정한다.
        caption = self.r(t.get("caption", "공용 기믹 · 용어 정리"), "용어")
        cols = "\n".join(f'<th scope="col">{self.r(c, "용어")}</th>' for c in t.get("cols", ["기믹 / 용어", "언제 · 어떻게", "효과와 주의점"]))
        media = self.media(t.get("media"))
        return (
            f'<section id="sec-terms" class="card section-block">\n{self.head("02", t["title"], t["lead"], "용어")}\n\n'
            + (media + "\n\n" if media else "")
            + '<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="terms-caption">\n<table class="data-table">\n'
            f'<caption id="terms-caption">{self.name} {caption}</caption>\n<thead>\n<tr>\n{cols}\n</tr>\n</thead>\n<tbody>\n{rows}\n</tbody>\n</table>\n</div>\n</section>'
        )

    def chests(self):
        def anchor(item):
            return f' id="{esc(item["id"])}"' if item.get("id") else ""

        c = self.d["chests"]
        cards = []
        for i, x in enumerate(c["items"], 1):
            pics = x.get("media") or []
            pic = ""
            if len(pics) == 1:
                pic = f'\n<div class="chest-card-media">\n{self.img(pics[0])}\n</div>'
            elif len(pics) == 2:
                pic = '\n<div class="chest-card-media-pair">\n' + "\n".join(self.img(y) for y in pics) + "\n</div>"
            elif pics:
                bad(self.slug, f"상자 카드 그림은 2장까지: {x['h']}")
            cards.append(f'<article class="sub-card"{anchor(x)}>\n<h3 data-complete="chest-{i}">{self.r(x["h"], "상자")}</h3>\n<p>{self.r(x["text"], "상자")}</p>{pic}\n</article>')
        out = [self.head("보물", c["title"], c["lead"], "상자"), '<div class="chest-grid">\n' + "\n\n".join(cards) + "\n</div>"]
        for i, e in enumerate(c.get("extra", []), 1):
            body = f'<div class="sub-card"{anchor(e)}>\n<h3 data-complete="find-{i}">{self.r(e["h"], "수집품")}</h3>\n{self.ul(e["items"], "수집품")}\n</div>'
            out.append(body)
            if e.get("media"):
                out.append(self.media(e["media"]))
        if c.get("media"):
            out.append(self.media(c["media"]))
        return '<section id="sec-chests" class="card section-block">\n' + "\n\n".join(out) + "\n</section>"

    def tri(self, name):
        for t in self.records:
            if t["ko"] == name:
                return t
        bad(self.slug, f"업적 이름이 매니페스트에 없음: {name} (있는 것: {[t['ko'] for t in self.records]})")
        return {"ko": name, "d": "", "h": "0"}

    def reward(self, r, inline=False):
        got = list(r.get("rw", []))
        if r.get("odds") and self.d["loot"].get("exotic"):
            stages = r.get("odds_stages")
            suffix = " (" + "·".join(map(str, stages)) + "단계)" if stages else ""
            got.insert(0, f"'{self.d['loot']['exotic']['name']}' 획득 확률 증가{suffix}")
        if not got:
            return ""
        text = esc(" · ".join(got))
        return f" (보상: {text})" if inline else f'\n<p><strong>보상:</strong> {text}</p>'

    def triumphs(self):
        t = self.d["triumphs"]
        cards = []
        for x in t["cards"]:
            r = self.tri(x["name"])
            cards.append(
                f'<article class="challenge-card">\n<div class="challenge-head">\n<span class="badge badge-gold">{self.r(x["tag"], "업적")}</span>\n<h3>{esc(r["ko"])}</h3>\n</div>\n'
                f'<p><strong>조건:</strong> {self.r(r["d"], "업적 원문")}</p>\n<p class="challenge-tip"><strong>공략 팁:</strong> {self.r(x["tip"], "업적")}</p>{self.reward(r)}\n</article>'
            )
        used = {x["name"] for x in t["cards"]}
        rest = [r for r in self.records if r["ko"] not in used and r["d"] and not r.get("old")]
        items = "\n".join(f'<li><strong>{esc(r["ko"])}:</strong> {esc(r["d"])}{self.reward(r, True)}</li>' for r in rest)
        title = t.get("title") or next((r["title"] for r in self.records if r.get("title")), "")
        head = f"칭호 '{title}' &amp; 주요 업적" if title else "주요 업적"
        if title and title not in plain(t["lead"]):
            bad(self.slug, f"업적 머리말에 칭호 '{title}' 설명이 없음")
        return (
            f'<section id="sec-challenges" class="card section-block">\n{self.head("업적", head, t["lead"], "업적")}\n\n'
            f'<div class="challenge-grid">\n' + "\n\n".join(cards) + "\n</div>"
            + (f'\n<div class="sub-card">\n<h3>그 밖의 업적 {len(rest)}개 (게임 안 조건 문구)</h3>\n<ul class="bullet-list">\n{items}\n</ul>\n</div>' if rest else "")
            + "\n</section>"
        )

    def wpn(self, name):
        hit = weapon(self.slug, self.name, name)
        if not hit:
            return esc(name)
        w, v = hit
        bits = [EL.get(v.get("el"), ""), ("경이 " if w.get("x") else "") + w["t"]]
        g = w.get("g") if w.get("x") else (v.get("rec") or {}).get("g")
        tail = f" · {g}등급" if g else ""
        return f'<a href="../../weapons/#w={v["h"]}">{esc(w["n"])}</a> ({" ".join(b for b in bits if b)}{tail})'

    def rolls(self, name):
        hit = weapon(self.slug, self.name, name)
        if not hit or hit[0].get("x"):
            return ""
        rec = hit[1].get("rec") or {}
        n = lambda ids: " / ".join(WEAPONS["perks"][i]["n"] for i in ids[:2])
        pair = " + ".join(x for x in (n(rec.get("a", [])), n(rec.get("b", []))) if x)
        return f"<strong>{esc(hit[0]['n'])}:</strong> {esc(pair)}" if pair else ""

    def exotic_items(self, ex, hit):
        """사람이 쓴 획득 방법에 도감과 같은 촉매제 목표·경이 속성·효과를 붙인다."""
        out = [self.r(x, "경이") for x in ex.get("items", [])]
        odds = [t["ko"] for t in self.records if t.get("odds")]
        if odds:
            out.append(f"<strong>획득 확률을 올리는 업적 {len(odds)}개:</strong> " + esc(" · ".join(odds)))
        if hit:
            w = hit[0]
            if ex.get("catalyst", True) and w.get("cg"):
                out.append(f"<strong>촉매제 완성 목표:</strong> {esc(w['cg'])}")
            for t in w.get("tr", [])[:2]:
                out.append(f"<strong>{esc(t[0])}:</strong> {esc(t[1])}")
            cx = w.get("cx")
            if cx and ex.get("catalyst", True):
                if cx.get("choose"):
                    out.append(f'<strong>촉매제 선택</strong> · 아래 {len(cx["p"])}종 중 한 번에 하나만 적용합니다.')
                for p in cx.get("p", []):
                    # 이름이 '{무기} 촉매제'뿐이면 되풀이하지 않는다.
                    label = esc(p[0]) if cx.get("choose") else "촉매제 효과" if p[0] == w["n"] + " 촉매제" else f"촉매제 효과 · {esc(p[0])}"
                    out.append(f"<strong>{label}:</strong> {esc(p[1])}")
                if not cx.get("p") and cx.get("s"):
                    out.append("<strong>촉매제 효과:</strong> " + esc(" · ".join(str(x) for x in cx["s"])))
        return '<ul class="bullet-list">\n' + "\n".join(f"<li>{x}</li>" for x in out) + "\n</ul>"

    def exotic_link(self, job, name):
        # 예전 판의 보상 번호는 그림과 진행도에 계속 쓰고 도감만 현행 수집품으로 연결한다.
        h = EXOTIC_IDS.get((job, name))
        if not h:
            bad(self.slug, f"경이 방어구 도감에 없는 보상: {job} {name}")
            return esc(name)
        return f'<a href="../../exotic-armor/#a={h}">{self.r(name, "방어구")}</a>'

    def armor_rewards(self, rows):
        classes = ["타이탄", "헌터", "워록"]
        header = "".join(f'<th scope="col">{c}</th>' for c in classes)
        table, pictures = [], []
        for row in rows:
            items = row["items"]
            if [item["class"] for item in items] != classes:
                bad(self.slug, f"직업별 보상 순서 오류: {row['switch']}")
            cells = "".join(f'<td>{self.exotic_link(x["class"], x["name"])}</td>' for x in items)
            table.append(f'<tr><th scope="row">{esc(row["switch"])}</th>{cells}</tr>')
            pictures.append(self.switcher(dict(row, items=[
                dict(x, tab=f'{x["class"]} · {x["name"]}') for x in items
            ])))
        return (
            '<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="loot-caption">\n'
            '<table class="data-table"><caption id="loot-caption">직업별 보상 한눈에 보기</caption>\n'
            f'<thead><tr><th scope="col">퀘스트</th>{header}</tr></thead>\n<tbody>\n'
            + "\n".join(table) + "\n</tbody></table>\n</div>\n\n" + "\n\n".join(pictures)
        )

    def ops_loot(self):
        """표본도 같은 이름의 구판 대신 해당 활동에서 나오는 출시판에만 연결한다."""
        assault = OPS_ONLY[self.slug] == "onslaught"
        lead = ("10회마다 상자를 여세요. 최고급 작전 장비와 함께 용맹 무기고 무기도 나옵니다."
                if assault else "경로마다 보상 상자를 여세요. 최고급 작전 장비와 월드 전리품을 함께 받습니다.")
        groups = ["최고급 작전"] + (["맹공격"] if assault else [])
        rows = []
        for source in groups:
            links = []
            for w in WEAPONS["weapons"]:
                versions = [v for v in w["v"] if v.get("src") == source and v["s"] == "업적의 기념비"]
                if versions:
                    links.append(f'<a href="../../weapons/#w={versions[0]["h"]}">{esc(w["n"])}</a>')
            if not links:
                bad(self.slug, f"{source} 무기 확인 필요")
            rows.append(f'<tr><th scope="row">{source}</th><td>{" · ".join(links)}</td></tr>')
        armor = next(s for s in ARMOR["sets"] if s["n"] == "유테크놀로지")
        bonuses = " · ".join(f'{b["n"]}세트 {esc(b["p"])}' for b in armor["b"])
        rows.append(f'<tr><th scope="row">방어구</th><td><a href="../../armor/#s{armor["h"]}">{armor["n"]}</a> · {bonuses}</td></tr>')
        return (
            '<section id="sec-loot" class="card section-block">\n'
            + self.head("드랍", "구간 보상과 장비", lead, "드랍")
            + '\n<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="ops-loot-caption">\n'
            '<table class="data-table"><caption id="ops-loot-caption">업적의 기념비 장비 예시 · 이름을 누르면 해당 출시판을 엽니다.</caption>\n'
            '<thead><tr><th scope="col">구분</th><th scope="col">무기 · 방어구</th></tr></thead>\n<tbody>\n'
            + "\n".join(rows) + '\n</tbody></table>\n</div>\n'
            '<p class="section-lead">실제 보상은 활동의 보상 미리보기에서 확인하세요. · <a href="../../builds/">빌드 목록</a></p>\n</section>'
        )

    def loot(self):
        if PANTHEON:
            return pantheon_guide.loot(self, WEAPONS, ARMOR, EL)
        if PINNACLE:
            return self.ops_loot()
        L = self.d["loot"]
        ex = L.get("exotic")
        out = []
        items = [ex] if ex else L.get("exotics", [])
        rewards = [(item, weapon(self.slug, self.name, item["name"])) for item in items]
        title = "드랍 테이블 &amp; 추천 속성"
        if L.get("class_items"):
            title = "경이 직업 방어구 3종"
        elif L.get("armor_rewards"):
            title = "퀘스트별 경이 방어구 보상"
        elif L.get("exotics"):
            title = f"{self.name} 획득과 강화"
        elif MISSION:
            title = f"경이 무기 ‘{esc(ex['name'])}’ 획득과 강화"
        elif ex:
            hit = rewards[0][1]
            title = f"경이 {hit[0]['t'] if hit else '무기'} '{ex['name']}' · 촉매제 &amp; 드랍 테이블" if ex.get("catalyst", True) else f"경이 '{ex['name']}' &amp; 드랍 테이블"
        out.append(self.head("드랍", title, L["lead"], "드랍"))
        if L.get("class_items"):
            links = [self.exotic_link(*x["tab"].split(" · ", 1)) for x in L["class_items"]]
            out.append('<p class="section-lead">직업별 추천 정신 조합과 쓰는 법 · ' + " · ".join(links) + '</p>')
            out.append(self.switcher({"switch": "직업별 보상", "items": L["class_items"]}))
            out.append(self.ul(L["items"], "경이"))
        if L.get("armor_rewards"):
            out.append(self.armor_rewards(L["armor_rewards"]))
        for ex, hit in rewards:
            kind = f"{EL.get(hit[1].get('el'), '')} 경이 {hit[0]['t']}" if hit else "경이 무기"
            link = f'../../weapons/#w={hit[1]["h"]}' if hit else "../../weapons/"
            anchor = f' id="sec-weapon-{ex["id"]}"' if L.get("exotics") else ""
            start = '<a href="#sec-prep">획득 순서 처음부터 보기</a> · ' if anchor else ""
            out.append(
                f'<div{anchor} class="catalyst-panel">\n<div class="catalyst-media">\n{self.img(ex["media"])}\n</div>\n<div class="catalyst-info">\n'
                f'<h3>{esc(ex["name"])} ({kind})</h3>\n<p>{self.r(ex["how"], "경이")}</p>\n{self.exotic_items(ex, hit)}\n'
                f'<p>{start}<a href="{link}">무기 도감에서 정확한 수치 보기</a></p>\n</div>\n</div>'
            )
        if L.get("media"):
            out.append(self.media(L["media"]))
        if MISSION:
            target, label = ("secrets", "숨겨진 경이") if self.slug in SECRET_SLUGS else ("missions", "다른 경이 임무")
            out.append(f'<p class="section-lead"><a href="../../builds/">직업별 빌드 목록</a> · <a href="../../#{target}">{label} 보기</a></p>')
            return '<section id="sec-loot" class="card section-block">\n' + "\n\n".join(out) + "\n</section>"
        rows, seen = [], []
        for enc, guns, armor in L["table"]:
            cell = "<br />".join(self.wpn(g) for g in guns) if isinstance(guns, list) else self.r(guns, "드랍")
            rows.append(f'<tr>\n<th scope="row">{self.r(enc, "드랍")}</th>\n<td>{cell}</td>\n<td>{self.r(armor, "드랍")}</td>\n</tr>')
            if isinstance(guns, list):
                seen += [g for g in guns if g not in seen]
        out.append(
            '<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="loot-caption">\n<table class="data-table">\n'
            f'<caption id="loot-caption">{self.name} 구간별 드랍 (무기 이름을 누르면 도감에서 추천 속성을 봅니다)</caption>\n<thead>\n<tr>\n<th scope="col">구간</th>\n<th scope="col">무기</th>\n<th scope="col">방어구</th>\n</tr>\n</thead>\n<tbody>\n'
            + "\n".join(rows) + "\n</tbody>\n</table>\n</div>"
        )
        rolls = [x for x in (self.rolls(g) for g in seen) if x]
        sets = [s for s in ARMOR["sets"] if s.get("src") and self.name in s["src"]]
        arm = []
        for s in sets:
            i = ARMOR["sets"].index(s)
            for b in s["b"]:
                arm.append(f'<strong>{b["n"]}세트 {esc(b["p"])}:</strong> {esc(" · ".join(b.get("x") or [b["d"]]))}')
            arm.append(f'<a href="../../armor/#s{s["h"]}">방어구 세트 \'{esc(s["n"])}\' 자세히 보기</a>')
        if not sets:
            bad(self.slug, "armor/data.js 에서 세트를 못 찾음")
        if self.slug == "equilibrium":
            rule = [
                "<strong>표준:</strong> 위업을 켜지 않아도 전투마다 주간 5단계 장비를 받을 수 있습니다.",
                '<strong>사용자 지정:</strong> 위업을 켜면 보상 등급에 따라 전투마다 장비를 반복해서 얻습니다. 2등급부터 5단계 장비가 포함되고, 5등급에서는 5단계 장비 3개를 받습니다. <a href="../../beginner/#feat-rewards">0~5등급 보상 비교</a>',
            ]
        else:
            rule = [
                "<strong>이번 주 추천 던전:</strong> 전투에서 5단계 무기와 방어구를 반복해서 얻을 수 있습니다. 항해도 도전과 숨겨진 상자의 5단계 보상은 주 1회입니다.",
                "<strong>추천이 아닌 주:</strong> 일반은 3단계 무기와 방어구가 나옵니다.",
            ]
            if self.slug not in ("shattered-throne", "prophecy"):
                rule.append("<strong>마스터:</strong> 추천 여부와 관계없이 5단계 무기와 방어구가 나옵니다.")
        rule.extend(self.r(x, "드랍") for x in L.get("notes", []))
        li = lambda xs: '<ul class="bullet-list">\n' + "\n".join(f"<li>{x}</li>" for x in xs) + "\n</ul>"
        out.append(f'<div class="meta-grid">\n<article class="sub-card">\n<h3>추천 속성 (무기 도감 기준)</h3>\n{li(rolls)}\n</article>\n<article class="sub-card">\n<h3>방어구 세트 효과</h3>\n{li(arm)}\n</article>\n</div>')
        out.append(f'<div class="sub-card">\n<h3>보상 단계와 파밍 규칙 (업데이트 9.7.0)</h3>\n{li(rule)}\n</div>')
        return '<section id="sec-loot" class="card section-block">\n' + "\n\n".join(out) + "\n</section>"

    def checklist(self):
        d = self.d
        groups = [("임무 진행" if MISSION else "전투 구간", [(f"enc-{s['id'][4:]}", f"{s['num']} · {plain(s['title'])}") for s in d["sections"] if s.get("check", True)])]
        box = [(f"chest-{i}", plain(x["h"])) for i, x in enumerate(d["chests"]["items"], 1)]
        box += [(f"find-{i}", plain(e["h"])) for i, e in enumerate(d["chests"].get("extra", []), 1)]
        groups.append((d["chests"].get("tab", "숨겨진 상자 &amp; 수집") if GROUP != "dungeons" else "숨겨진 상자 &amp; 수집", box))
        for group in d.get("check_groups", []):
            groups.append((esc(group["title"]), [(esc(key), label) for key, label in group["items"]]))
        groups.append(("업적", [(f"tri-{self.tri(x['name'])['h']}", x["name"]) for x in d["triumphs"]["cards"]]))
        ex = d["loot"].get("exotic")
        if ex:
            own = [("exotic", f"경이 '{ex['name']}' 획득")]
            if MISSION:
                own.extend((f"upgrade-{i}", item) for i, item in enumerate(ex["checks"], 1))
            elif ex.get("catalyst", True):
                own.append(("catalyst", f"'{ex['name']}' 촉매제 획득"))
            groups.append(("경이 무기", own))
        elif d["loot"].get("exotics"):
            groups.append(("경이 무기", [
                (f"exotic-{item['id']}", item["name"] + " 획득") for item in d["loot"]["exotics"]
            ]))
        elif d["loot"].get("class_items"):
            groups.append(("경이 직업 방어구", [
                (f"class-{x['hash']}", x["tab"] + " 획득") for x in d["loot"]["class_items"]
            ]))
        elif d["loot"].get("armor_rewards"):
            for row in d["loot"]["armor_rewards"]:
                groups.append((esc(row["switch"]), [
                    (f"armor-{x['hash']}", f'{x["class"]} · {x["name"]} 획득') for x in row["items"]
                ]))
        n = sum(len(g[1]) for g in groups)
        self.total = n
        fs = "\n\n".join(
            f'<fieldset class="check-group">\n<legend>{t} ({len(xs)})</legend>\n'
            + "\n".join(f'<label class="check-item"><input type="checkbox" data-check-id="{i}" /><span>{esc(html.unescape(x))}</span></label>' for i, x in xs)
            + "\n</fieldset>" for t, xs in groups if xs
        )
        return (
            '<section id="sec-checklist" class="card section-block">\n<div class="section-header">\n<span class="section-num">체크</span>\n<div class="checklist-header-row">\n<div>\n'
            f'<h2>{self.name} 진행도 체크리스트</h2>\n<p class="section-lead">체크한 내용은 이 브라우저에 자동 저장됩니다.</p>\n</div>\n'
            '<button type="button" id="reset-checklist-btn" class="btn-danger-outline">체크리스트 초기화</button>\n</div>\n</div>\n\n'
            '<div class="checklist-progress-bar">\n<div class="progress-header">\n<span id="main-progress-label">총 완료 항목</span>\n'
            f'<strong id="main-progress-text">0 / {n} (0%)</strong>\n</div>\n'
            f'<div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="{n}" aria-valuenow="0" aria-labelledby="main-progress-label" id="main-progress-bar-wrap">\n'
            '<div class="progress-fill" id="main-progress-fill" style="width: 0%;"></div>\n</div>\n</div>\n\n'
            f'<div class="checklist-grid">\n{fs}\n</div>\n</section>'
        )

    def sources(self):
        if PANTHEON:
            official = [["번지 공식 매니페스트 (활동·위업·칭호·보상과 대표 이미지)", "https://www.bungie.net/Platform/Destiny2/Manifest/"]]
        elif PINNACLE:
            official = [
                ["번지 공식 9.7.0 업데이트 (최고급 작전 변경점)", "https://www.bungie.net/7/ko/News/Article/destiny_update_9_7_0"],
                ["번지 개발자 생각 (서행·맹공격 난이도와 보상)", "https://www.bungie.net/7/ko/News/Article/dev_insights_return_of_the_director"],
                ["번지 공식 매니페스트 (활동·상대 찾기·업적·대표 사진)", "https://www.bungie.net/Platform/Destiny2/Manifest/"],
            ]
        elif MISSION and self.d.get("destination"):
            reward = "경이 직업 방어구" if self.d["loot"].get("class_items") else "경이 무기"
            if self.d["loot"].get("armor_rewards"):
                reward = "경이 방어구"
            official = [[f"번지 공식 매니페스트 (임무·업적·{reward} 이름과 이미지)", "https://www.bungie.net/Platform/Destiny2/Manifest/"]]
        else:
            official = [
                ["번지 공식 9.7.0 업데이트 노트 (최고급 작전 · 경이 보상)", "https://www.bungie.net/7/ko/News/Article/destiny_update_9_7_0"]
                if MISSION else ["번지 공식 9.7.0 업데이트 노트 (추천 던전 · 보상 단계)", "https://www.bungie.net/7/ko/news/article/destiny_update_9_7_0"],
                ["번지 공식 매니페스트 (임무·무기 이름과 이미지)" if MISSION else "번지 공식 매니페스트 (무기·방어구·업적·칭호 한국어 이름)", "https://www.bungie.net/Platform/Destiny2/Manifest/"],
            ]
        rows = [
            f'<li><strong>{esc(a)}:</strong> <a href="{esc(u)}" target="_blank" rel="noopener noreferrer">{esc(u)}</a></li>'
            for a, u in self.d["sources"] + official
        ]
        doubt = self.d.get("doubt") or []
        extra = ""
        if doubt:
            extra = f'\n<div class="sub-card">\n<h3>확인 못 한 점</h3>\n{self.ul(doubt, "확인 못 한 점")}\n</div>'
        return (
            '<footer id="sec-sources" class="footer-shell">\n<div class="card section-block footer-sources">\n'
            '<div class="section-header">\n<span class="section-num">출처</span>\n<div>\n<h2>참고 가이드 및 이미지 원본 출처</h2>\n'
            '<p class="section-lead">직접 열어 내용을 확인한 자료만 적었습니다.</p>\n</div>\n</div>'
            f'{extra}\n<ul class="source-list">\n' + "\n".join(rows) + "\n</ul>\n</div>\n</footer>"
        )

    def render(self):
        d, slug = self.d, self.slug
        kind = esc(d.get("quest_label", "경이 퀘스트")) if MISSION and d.get("quest_only") else KIND
        hero = self.img(d["hero"], True).replace(' width="', ' fetchpriority="high" width="', 1)
        body = [self.prep(), self.terms()]
        tabs = [("sec-prep", "준비"), ("sec-terms", d["terms"].get("tab", "공용 기믹"))]
        if PANTHEON:
            body.append(pantheon_guide.feats(self))
            tabs.append(("sec-feats", "위업 계산"))
        for s in d["sections"]:
            body.append(self.section(s))
            tabs.append((s["id"], s["tab"]))
            if s.get("puzzles"):
                body.append(pantheon_guide.puzzles(self, s["puzzles"]))
                tabs.append(("sec-tether", "속박 퍼즐"))
        body += [self.chests(), self.triumphs(), self.loot(), self.checklist()]
        tabs += [("sec-chests", d["chests"].get("tab", "상자/수집품")), ("sec-challenges", "업적")]
        loot_label = "경이/드랍" if d["loot"].get("exotic") else "드랍"
        if MISSION:
            loot_label = "경이 방어구" if d["loot"].get("class_items") or d["loot"].get("armor_rewards") else "경이/강화"
        tabs += [("sec-loot", loot_label), ("sec-checklist", "체크리스트"), ("sec-sources", "출처")]
        nav = "\n".join(f'<a href="#{i}">{esc(t)}</a>' for i, t in tabs)
        stats = "\n".join(f'<div class="stat-pill">\n<span class="stat-label">{esc(a)}</span>\n<strong>{self.r(b, "통계")}</strong>\n</div>' for a, b in d["stats"])
        if len(d["stats"]) != 4:
            bad(slug, "통계는 4칸")
        badges = '<span class="badge badge-gold">업데이트 9.7.0 \'업적의 기념비\' 기준</span>\n' + f'<span class="badge badge-cyan">{self.r(d["champs"], "용사")}</span>'
        desc = esc(plain(d["blurb"]))
        key = f"d2_{GROUP if PINNACLE or PANTHEON else GROUP[:-1]}_" + slug.replace("-", "_") + "_checklist_v1"
        extra_assets = ""
        if PANTHEON:
            extra_assets = f'\n<link rel="stylesheet" href="../../assets/pantheon.css?v={VER}" />\n<script src="../../assets/pantheon.js?v={VER}" defer></script>'
        if self.has_clock:
            extra_assets = f'\n<link rel="stylesheet" href="../../assets/dual-destiny.css?v={VER}" />\n<script src="../../assets/dual-destiny.js?v={VER}" defer blocking="render"></script>'
        text = f"""<!DOCTYPE html>
<!-- tools/build_dungeons.py 가 tools/{GROUP}/{slug}.json 으로 만든 파일. 직접 고치지 않는다. -->
<html lang="ko" data-theme="orbit">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="text-scale" content="scale" />
<meta name="color-scheme" content="dark" />
<title>{self.name} {kind} 공략 — 데스티니 가디언즈</title>
<meta name="description" content="{desc}" />
<meta name="theme-color" content="#0c0d10" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="데스티니 가디언즈 공략 모음" />
<meta property="og:title" content="{self.name} {kind} 공략 — 데스티니 가디언즈" />
<meta property="og:description" content="{desc}" />
<meta property="og:url" content="{SITE}{GROUP}/{slug}/" />
<meta property="og:image" content="{SITE}{GROUP}/{slug}/images/{esc(d['hero']['img'])}" />
<link rel="icon" href="../../assets/orbit.svg" type="image/svg+xml" />
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" media="print" onload="this.media='all'" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
<link rel="stylesheet" media="print" onload="this.media='all'" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=IBM+Plex+Mono:wght@500;600&display=swap" />
<link rel="stylesheet" href="../../assets/theme.css?v={GUIDE_CSS_VER}" />
<link rel="stylesheet" href="../../assets/guide.css?v={GUIDE_CSS_VER}" />
<link rel="stylesheet" href="../../assets/site.css?v={GUIDE_CSS_VER}" />
<!-- 요약과 상단 목차를 만든 뒤 첫 화면을 그린다. blocking을 모르는 브라우저는 그동안 화면을 가린다. 스크립트가 늦어도 3초 뒤에는 본문을 보인다. -->
{GUIDE_WAIT}
<script src="../../assets/site.js?v={GUIDE_JS_VER}" defer blocking="render"></script>
<script src="../../assets/guide.js?v={GUIDE_JS_VER}" defer blocking="render"></script>{extra_assets}
</head>
<body data-storage-key="{key}">
<a href="#main-content" class="skip-link">본문으로 바로가기</a>

<header class="topbar-nav">
{site_nav.header(f"{GROUP}/{slug}/")}
<div class="topbar-inner">
<div class="topbar-brand">
<a href="../../#{'secrets' if slug in SECRET_SLUGS else GROUP}" class="hub-back-link">← 목록</a>
<strong class="topbar-title">{self.name}</strong>
</div>
<nav class="topbar-tabs" aria-label="구간 빠른 이동">
{nav}
</nav>
<div class="topbar-controls">
<a href="#sec-checklist" class="mini-progress-pill" id="topbar-progress-text" title="체크리스트로 이동">진행도 0/{self.total}</a>
</div>
</div>
</header>

<main id="main-content" class="main-content" tabindex="-1">
<section class="hero-card">
<div class="hero-media">
{hero}
<span class="zoom-hint">클릭하면 크게 보기 · 다시 클릭하면 닫기</span>
</div>
<div class="hero-body">
<div class="badge-row">
{badges}
</div>
<h1>{self.name} {kind} 공략</h1>
<p class="hero-desc">{self.r(d["intro"], "소개")}</p>
<div class="hero-stats">
{stats}
</div>
</div>
</section>

""" + "\n\n".join(body) + f"""
</main>

{self.sources()}

<dialog id="lightbox" closedby="any" aria-labelledby="lightbox-caption">
<div id="lightbox-viewer" class="lightbox-viewer">
<button type="button" id="lightbox-stage" class="lightbox-stage" aria-label="그림 전체 보기 닫기" autofocus></button>
</div>
<div class="lightbox-header">
<button type="button" id="lightbox-close" class="lightbox-close-btn">닫기 <kbd>Esc</kbd></button>
</div>
<h2 id="lightbox-caption">그림 전체 보기</h2>
</dialog>
</body>
</html>
"""
        on_disk = set(os.listdir(os.path.join(self.dir, "images"))) if os.path.isdir(os.path.join(self.dir, "images")) else set()
        left = sorted(on_disk - self.imgs)
        if left:
            bad(slug, f"쓰지 않는 그림 {len(left)}개: {left}")
        return text


def hub_card(href, name, image, alt, score, card, chips, ops_type="", matchmade=False):
    image, w, h = card_images.card(image, write="--check" not in sys.argv)
    word = "쉬움" if score <= 4 else "보통" if score <= 6 else "어려움" if score <= 8 else "매우 어려움"
    bars = "".join('<i class="on"></i>' if i < score else "<i></i>" for i in range(10))
    attrs = f' data-ops-type="{ops_type}"' if ops_type else ""
    if matchmade:
        attrs += " data-matchmade"
    return f"""        <a href="./{esc(href)}" class="raid-card active"{attrs}>
          <div class="raid-media">
            <img src="./{esc(image)}" alt="{esc(alt)}" class="raid-thumb" width="{w}" height="{h}" loading="lazy" />
          </div>
          <div class="raid-body">
            <h2>{esc(name)}</h2>
            <span class="diff" data-score="{score}"><span class="visually-hidden">난이도 10단계 중 {score}단계, </span><span class="diff-bars" aria-hidden="true">{bars}</span><span class="diff-num" aria-hidden="true">{score}<small>/10</small></span><span class="diff-word">{word}</span></span>
            <p>{esc(card)}</p>
            <ul class="chip-row">{''.join(chips)}</ul>
          </div>
        </a>"""


def secret_card(href, name, image, score, card, labels):
    # 본문이 전투 사진이나 장비 상세창인 경우 허브 전용 번지 무기 외형을 쓴다.
    weapon = BY_NAME.get(name)
    if weapon:
        cover = f'assets/secret-weapons/{weapon["v"][0]["h"]}.jpg'
        if os.path.isfile(os.path.join(ROOT, cover)):
            image = cover
    return hub_card(href, name, image, name, score, card, [f"<li>{esc(x)}</li>" for x in labels])


def secret_cards(entry):
    """공략 원본의 무기명·그림을 재사용한다. 선택 보상도 무기마다 한 장씩 만든다."""
    if isinstance(entry, dict) and "path" in entry:
        href = entry["path"]
        directory, _, anchor = href.partition("#")
        with open(os.path.join(ROOT, directory, "index.html"), encoding="utf-8") as f:
            if anchor and f'id="{anchor}"' not in f.read():
                bad(href, "숨겨진 경이 바로가기 대상 없음")
        image = directory + "images/" + entry["img"]
        yield secret_card(href, entry["name"], image, entry["difficulty"], entry["card"], entry["chips"])
        return

    shortcut = isinstance(entry, dict)
    dungeon = shortcut and "dungeon" in entry
    group = "dungeons" if dungeon else "missions"
    slug = entry["dungeon" if dungeon else "mission"] if shortcut else entry
    if shortcut and slug not in (HUB if dungeon else ORDER):
        raise ValueError(f"기존 공략에 없는 바로가기 {slug}")
    with open(os.path.join(ROOT, "tools", group, slug + ".json"), encoding="utf-8") as f:
        d = json.load(f)
    directory = f"{group}/{slug}/"
    score = HUB[slug][0] if dungeon else d["difficulty"]
    loot = d["loot"]
    for reward in loot.get("exotics") or [loot.get("exotic")]:
        name = reward["name"] if reward else d["name"]
        kind = BY_NAME[name]["t"] if reward else "경이 방어구"
        image = reward["media"] if reward else d["hero"]
        href = directory
        if loot.get("exotics"):
            href += "#sec-weapon-" + reward["id"]
        elif dungeon:
            href += "#sec-loot"
        if shortcut:
            location = "던전" if dungeon else d.get("destination", "최고급 작전")
            labels = [kind, d["name"], location]
            card = entry.get("card") or (reward["how"] if dungeon else d["card"])
        else:
            labels = [kind, (reward or {}).get("focus", d["focus"]), d["destination"]]
            card = (reward or {}).get("card", d["card"])
        yield secret_card(href, name, directory + "images/" + image["img"], score, card, labels)


def hub_list(order, secret=False):
    if secret:
        return "\n\n".join(card for entry in order for card in secret_cards(entry))
    cards = []
    for slug in order:
        with open(os.path.join(SRC, slug + ".json"), encoding="utf-8") as f:
            d = json.load(f)
        score, pack = (d["difficulty"], None) if MISSION else HUB[slug]
        ex = d["loot"].get("exotic")
        if MISSION:
            reward = "경이 직업 방어구" if d["loot"].get("class_items") else ex["name"]
            location = d.get("destination", "최고급 작전")
            chips = [f"<li>{esc(location)}</li>", f'<li>{esc(d["focus"])} · {len(d["sections"])}구간</li>', f'<li class="exotic">{esc(reward)}</li>']
        else:
            chips = [f"<li>{len([s for s in d['sections'] if s['num'].endswith('넴')])}네임드</li>", f"<li>{pack}</li>"]
            chips.append(f'<li class="exotic">{esc(ex["name"])}</li>' if ex else "<li>경이 없음</li>")
        href = f"{GROUP}/{slug}/"
        image = href + "images/" + d["hero"]["img"]
        if not d.get("card"):
            bad(slug, "허브 카드 소개(card) 없음")
        cards.append(hub_card(href, d["name"], image, d["hero"]["alt"], score, d.get("card") or d["blurb"], chips))
    return "\n\n".join(cards)


def ops_cards():
    """경이 임무 12편은 카드와 페이지를 같은 원본에서 만든다."""
    cards = []
    if MISSION:
        missions = set()
        for slug in ORDER:
            with open(os.path.join(SRC, slug + ".json"), encoding="utf-8") as f:
                if not json.load(f).get("destination"):
                    missions.add(slug)
        if missions != set(OPS_ORDER) - OPS_ONLY.keys():
            bad("최고급 작전", "경이 임무 중 목적지가 없는 공략과 목록이 다름")
    for slug in OPS_ORDER:
        group = "pinnacle" if slug in OPS_ONLY else "missions"
        with open(os.path.join(ROOT, "tools", group, slug + ".json"), encoding="utf-8") as f:
            d = json.load(f)
        mode = OPS_ONLY.get(slug, "mission")
        label = {"mission": "경이 임무", "crawl": "서행", "onslaught": "맹공격"}[mode]
        reward = d["loot"]["exotic"]["name"] if mode == "mission" else d["focus"]
        # 금색은 실제 경이 이름에만 쓴다.
        chips = [f"<li>{label}</li>", "<li>상대 찾기</li>" if slug in MATCHMADE else "<li>맞춤 설정</li>",
                 f'<li class="exotic">{esc(reward)}</li>' if mode == "mission" else f"<li>{esc(reward)}</li>"]
        path = f"{group}/{slug}/"
        cards.append(hub_card(path, d["name"], path + "images/" + d["hero"]["img"], d["hero"]["alt"],
                              d["difficulty"], d["card"], chips, mode, slug in MATCHMADE))
    return "\n\n".join(cards)


def hub_cards():
    """허브의 해당 분류를 갱신하고, 임무가 바뀌면 공유하는 작전 카드도 갱신한다."""
    path = Path(ROOT) / "index.html"
    original = text = path.read_text(encoding="utf-8")
    lists = [(KIND, pantheon_guide.hub(hub_card) if PANTHEON else ops_cards() if PINNACLE else hub_list(ORDER))]
    if MISSION:
        lists.append(("최고급 작전", ops_cards()))
        lists.append(("숨겨진 경이", hub_list(SECRET_GUIDES, secret=True)))
    for kind, cards in lists:
        a, b = f"<!-- {kind} 카드 시작: tools/build_dungeons.py 가 채움 -->\n", f"        <!-- {kind} 카드 끝 -->"
        i, j = text.index(a) + len(a), text.index(b)
        text = text[:i] + cards + "\n" + text[j:]
    if "--check" in sys.argv:
        if text != original:
            bad(GROUP, f"{KIND} 카드가 원본과 다름 → python -I tools/build_dungeons.py --{GROUP}")
        return
    path.write_text(text, encoding="utf-8", newline="\n")
    # 분류 폴더 주소로 들어오면 해당 목록으로 보낸다. 이 주소를 공유할 때의 미리보기에는 허브의 소개와 그림을 쓴다.
    title = f"{KIND} 공략 목록 — 데스티니 가디언즈"
    desc, cover = (re.search(f'<meta property="og:{k}" content="([^"]+)"', text)[1] for k in ("description", "image"))
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(
            f'<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="UTF-8" />\n<title>{title}</title>\n'
            f'<meta name="description" content="{desc}" />\n<meta property="og:type" content="website" />\n'
            f'<meta property="og:site_name" content="데스티니 가디언즈 공략 모음" />\n<meta property="og:title" content="{title}" />\n'
            f'<meta property="og:description" content="{desc}" />\n<meta property="og:url" content="{SITE}{GROUP}/" />\n'
            f'<meta property="og:image" content="{cover}" />\n'
            f'<meta http-equiv="refresh" content="0; url=../#{GROUP}" />\n'
            f'<link rel="canonical" href="{SITE}" />\n</head>\n<body>\n<p><a href="../#{GROUP}">{KIND} 공략 목록으로 가기</a></p>\n</body>\n</html>\n'
        )


# ── 바깥에서 받는 것 ─────────────────────────────────────────
def fetch_thumb(yid, path):
    for size in ("maxresdefault", "hqdefault"):
        try:
            req = urllib.request.Request(f"https://i.ytimg.com/vi/{yid}/{size}.jpg", headers={"User-Agent": "Mozilla/5.0"})
            data = urllib.request.urlopen(req, timeout=30).read()
        except OSError:
            continue
        if data[:2] == b"\xff\xd8" and len(data) > 5000:
            from PIL import Image

            im = Image.open(io.BytesIO(data)).convert("RGB")
            if im.size == (480, 360):  # hqdefault 는 위아래 검은 띠가 있어 16:9로 자른다
                im = im.crop((0, 45, 480, 315))
            os.makedirs(os.path.dirname(path), exist_ok=True)
            im.save(path, quality=86)
            return
    print("썸네일을 못 받음:", yid)


def oembed(yid):
    u = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(f"https://www.youtube.com/watch?v={yid}")
    try:
        return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=30)).get("title")
    except OSError:
        return None


def refresh_triumphs():
    """업적 목록(해시)은 그대로 두고 이름·조건·보상만 매니페스트에서 다시 읽는다."""
    man = os.path.join(ROOT, "tools", "manifest", "weapons")
    rec = json.load(open(os.path.join(man, "ko_Record.json"), encoding="utf-8"))
    objectives = json.loads((Path(man) / "ko_Objective.json").read_bytes())
    if PANTHEON:
        pantheon_guide.verify_orders(rec, objectives)
    inv = json.load(open(os.path.join(man, "ko_InventoryItem.json"), encoding="utf-8"))
    for rows in TRI.values():
        for t in rows:
            r = rec[t["h"]]
            t["ko"] = r["displayProperties"]["name"]
            if not t.get("title"):
                t["d"] = " ".join(r["displayProperties"]["description"].split())
            t.pop("odds", None), t.pop("rw", None)
            t.pop("odds_stages", None)
            # ‘패배란 없다’처럼 단계별로 받는 경이 확률 보상은 rewardItems에 없다.
            intervals = r.get("intervalInfo", {})
            for i, reward in enumerate(intervals.get("intervalRewards", [])):
                for item in reward.get("intervalRewardItems", []):
                    name = inv.get(str(item["itemHash"]), {}).get("displayProperties", {}).get("name", "")
                    if "초기 획득" in name and ("증가합니다" in name or "상승합니다" in name):
                        h = intervals["intervalObjectives"][i]["intervalObjectiveHash"]
                        t.setdefault("odds_stages", []).append(objectives[str(h)]["completionValue"])
                        t["odds"] = 1
                        break
            for x in r.get("rewardItems", []):
                it = inv.get(str(x["itemHash"]), {})
                name, kind = it.get("displayProperties", {}).get("name", ""), it.get("itemTypeDisplayName", "")
                if "증가합니다" in name or "상승합니다" in name:
                    t["odds"] = 1
                elif name and name != "전설적 표식":
                    t.setdefault("rw", []).append(f"{kind} '{name}'" if kind else f"'{name}'")
    with open(os.path.join(SRC, "triumphs.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(TRI, f, ensure_ascii=False, indent=1)


THUMBS = "--thumbs" in sys.argv


def main():
    if "--triumphs" in sys.argv:
        refresh_triumphs()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    slugs = args or ORDER + SECRET_SLUGS
    for slug in slugs:
        d = pantheon_guide.route(slug) if PANTHEON else json.load(open(os.path.join(SRC, slug + ".json"), encoding="utf-8"))
        if d.get("slug") != slug:
            bad(slug, "slug 가 파일 이름과 다름")
        if (MISSION or PINNACLE or PANTHEON) and not 1 <= d.get("difficulty", 0) <= 10:
            bad(slug, "임무 난이도는 1~10")
        page = Page(d)
        text = page.render()
        if "--embed" in sys.argv:
            for y in sorted(page.yts):
                if not oembed(y):
                    bad(slug, f"영상을 열 수 없음: {y}")
        if "--check" not in sys.argv:
            os.makedirs(page.dir, exist_ok=True)
            with open(os.path.join(page.dir, "index.html"), "w", encoding="utf-8", newline="\n") as f:
                f.write(text)
        elif PANTHEON:
            output = Path(page.dir) / "index.html"
            if not output.is_file() or output.read_text(encoding="utf-8") != text:
                bad(slug, "만신전 공략이 원본과 다름 → python -I tools/build_dungeons.py --pantheon")
        print(f"{slug}: {len(text) // 1024}KB · 구간 {len(d['sections'])} · 그림 {len(page.imgs) - len(page.yts)} · 영상 {len(page.yts)} · 체크 {page.total}")
    if not args:
        if "--check" not in sys.argv or PANTHEON:
            hub_cards()
        elif MISSION or PINNACLE:
            ops_cards()
            if MISSION:
                hub_list(SECRET_GUIDES, secret=True)
    for slug, words in LATIN.items():
        print(f"[{slug}] 화면에 보이는 영문 {len(words)}개 (정식 한국어 이름이 있으면 바꾸기):")
        for w, at in words.items():
            print(f"    {w}  ← {at}")
    print(f"{KIND} {len(slugs)}개, 문제 {len(problems)}개")
    for p in problems:
        print("  -", p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
