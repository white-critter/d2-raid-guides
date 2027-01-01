"""레이드·던전·최고급 작전·경이 임무·뉴비 가이드 정적 무결성 검사 (+ 선택: 이미지 width/height 채우기).

사용법:
  python tools/check_pages.py            # 검사만
  python tools/check_pages.py --fix-dims # <img>에 width/height 속성을 실제 크기로 채움 (Pillow 필요, 레이드만)

레이드는 저장소 바로 아래 폴더, 생성 공략은 dungeons/·pinnacle/·missions/ 아래의 각 공략 폴더를 본다.
생성 페이지는 tools/ 아래 같은 경로의 원본 JSON을 고친 뒤 build_dungeons.py 로 다시 만든다.

검사 항목: 참조 이미지 존재·용량(>5KB), 미사용 이미지, 중복 id, 네임드별 핵심 카드와 배지·목표·조 분배·단계·전멸 조건의
누락 및 중복, 단계 수와 강조 제한, 남아 있는 .summary-box, 인라인 <svg>, 체크리스트 개수 표기, 영상별 썸네일과 시작 시각,
그림 전체 보기와 닫기 단추, 무기 도감에서 획득 공략으로 가는 링크와 그 공략의 무기 번호,
본문 완료 단추와 체크리스트의 연결, 검색 및 장비 연결 색인 최신 여부,
허브와 도구를 포함한 내부 주소·그림·공통 파일·레이블 대상,
전 페이지의 위쪽 메뉴가 같은지, 메인에서 쓰지 않는 카드 그림이 남았는지,
<img> width/height 속성 누락·실제 크기와 불일치 (guide.js가 이 속성으로 지연 로딩 이미지의 자리를 미리 잡으므로
틀리면 그림이 엉뚱한 크기로 보임 — 이미지를 바꿨으면 --fix-dims).
"""
import json
import os
import re
import subprocess
import sys
from collections import Counter
from html.parser import HTMLParser
from urllib.parse import parse_qs, unquote, urljoin, urlsplit

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import card_images  # noqa: E402
import site_nav  # noqa: E402
ENCOUNTER_FIELDS = ("key-card", "key-card-tag", "key-goal", "key-roles", "key-steps", "key-fact-wipe", "key-fact-wipe dd")
CARD_TEXT = {"key-card-tag", "key-goal", "key-roles", "key-step-title", "key-step-desc"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Audit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.errors = []
        self.ids = {}
        self.imgs = []
        self.img_dims = []  # (src, width, height)
        self.eager = []  # 대표 그림(fetchpriority) 말고 바로 받는 그림
        self.svg = 0
        self.checks = 0
        self.sections = []  # (구간 id, 클래스별 요소 수)
        self.cur = None
        self.cur_depth = 0
        self.card_depth = None
        self.wipe_depth = None
        self.text_field = None
        self.yt = []
        self.video = None
        self.video_thumb = False
        self.video_time = None
        self.time_depth = None
        self.zoom = 0
        self.refs = []
        self.labels = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get("class") or "").split()
        if "id" in a:
            self.ids[a["id"]] = self.ids.get(a["id"], 0) + 1
        for key in ("src", "href", "action"):
            if a.get(key):
                self.refs.append((self.getpos()[0], a[key]))
        for key in ("aria-controls", "aria-labelledby", "aria-describedby", "for", "list"):
            for item in a.get(key, "").split():
                self.labels.append((self.getpos()[0], key, item))
        if tag == "img" and "alt" not in a:
            self.errors.append(f"그림 대체 텍스트 속성 누락 (line {self.getpos()[0]})")
        if tag == "img" and a.get("src"):
            self.imgs.append(a["src"])
            self.img_dims.append((a["src"], a.get("width"), a.get("height")))
            if a.get("loading") != "lazy" and "fetchpriority" not in a:
                self.eager.append(a["src"])
        if tag == "svg":
            self.svg += 1
        if tag == "input" and "data-check-id" in a:
            self.checks += 1
        if "data-yt-id" in a:
            self.yt.append(a["data-yt-id"])
            if not re.fullmatch(r"[\w-]{11}", a["data-yt-id"] or "", re.ASCII):
                self.errors.append(f"영상 ID 형식 확인 필요 (line {self.getpos()[0]})")
            self.video = (a["data-yt-id"], a.get("data-yt-start", "0"))
            self.video_thumb = False
            self.video_time = None
        if self.video and tag == "img":
            self.video_thumb = os.path.basename(a.get("src", "")) == f"yt_{self.video[0]}.jpg"
        if self.video and "video-time" in cls:
            self.video_time = ""
            self.time_depth = len(self.stack)
        if self.video and tag == "a" and "youtube.com/watch" in a.get("href", ""):
            query = parse_qs(urlsplit(a["href"]).query)
            target = (query.get("v", [""])[0], query.get("t", ["0"])[0].removesuffix("s"))
            if self.video != target:
                self.errors.append(f"영상 단추 {self.video}와 링크 {target} 불일치")
            if not self.video_thumb:
                self.errors.append(f"영상 {self.video[0]} 단추의 로컬 썸네일 확인 필요")
            start = self.video[1]
            if not start or not start.isdecimal():
                self.errors.append(f"영상 {self.video[0]} 시작 시각이 초 단위 정수가 아님: {start}")
            elif start != "0" or ":" in (self.video_time or ""):
                clock = re.search(r"(?<![\d:])(?:\d+:)?\d+:[0-5]\d(?![\d:])", self.video_time or "")
                if not clock or sum(int(n) * 60**i for i, n in enumerate(reversed(clock[0].split(":")))) != int(start):
                    self.errors.append(f"영상 {self.video[0]} 시작 시각 {start}초와 화면 표기 {self.video_time!r} 불일치")
            self.video = None
        if a.get("id") in ("lightbox-stage", "lightbox-close") and tag != "button":
            self.errors.append(f"전체 보기 #{a['id']}는 그림을 닫을 수 있는 단추여야 함")
        if "zoom-trigger" in cls:
            self.zoom += 1
        if tag == "section" and "encounter-section" in cls:
            self.cur = Counter()
            self.cur_depth = len(self.stack)
            self.sections.append((a.get("id", "?"), self.cur))
        if self.cur is not None:
            if "key-card" in cls:
                self.card_depth = len(self.stack)
            if self.card_depth is not None:
                self.cur.update(set(cls))
                if tag in ("li", "mark", "strong", "em"):
                    self.cur[tag] += 1
                if "key-fact-wipe" in cls:
                    self.wipe_depth = len(self.stack)
                field = next((c for c in cls if c in CARD_TEXT), None)
                if self.wipe_depth is not None and tag == "dd":
                    field = "key-fact-wipe dd"
                    self.cur[field] += 1
                if field:
                    self.text_field = (len(self.stack), field)
            elif "summary-box" in cls:
                self.cur["summary-box"] += 1
        if tag not in VOID:
            self.stack.append(tag)

    def handle_data(self, data):
        if self.video and self.time_depth is not None:
            self.video_time += data.strip()
        if self.text_field and data.strip():
            self.text_field = None

    def handle_endtag(self, tag):
        if tag == "figure" and self.video:
            self.errors.append(f"영상 {self.video}의 YouTube 링크 누락")
            self.video = None
        if tag in VOID:
            return
        if not self.stack or self.stack[-1] != tag:
            self.errors.append(f"닫는 태그 불일치 </{tag}> (line {self.getpos()[0]}, 열린 태그: {self.stack[-3:]})")
            if tag in self.stack:
                while self.stack and self.stack[-1] != tag:
                    self.stack.pop()
                self.stack.pop()
            return
        self.stack.pop()
        if self.time_depth == len(self.stack):
            self.time_depth = None
        if self.text_field and self.text_field[0] == len(self.stack):
            self.errors.append(f"#{self.sections[-1][0]}: .{self.text_field[1]} 내용 없음")
            self.text_field = None
        if self.wipe_depth == len(self.stack):
            self.wipe_depth = None
        if len(self.stack) == self.card_depth:
            self.card_depth = None
        if self.cur is not None and tag == "section" and len(self.stack) == self.cur_depth:
            self.cur = None


def fix_dims(path, folder):
    from PIL import Image

    text = open(path, encoding="utf-8").read()
    count = 0

    def repl(match):
        nonlocal count
        tag = match.group(0)
        src = re.search(r'src="(\./images/[^"]+)"', tag)
        if not src:
            return tag
        file_path = os.path.join(folder, src.group(1)[2:].replace("/", os.sep))
        if not os.path.exists(file_path):
            return tag
        with Image.open(file_path) as im:
            width, height = im.size
        if f' width="{width}"' in tag and f' height="{height}"' in tag:
            return tag
        tag = re.sub(r'\s(?:width|height)="[^"]*"', "", tag)
        count += 1
        return re.sub(r"\s*/?>$", f' width="{width}" height="{height}" />', tag)

    new_text = re.sub(r"<img\b[^>]*>", repl, text)
    if new_text != text:
        open(path, "w", encoding="utf-8", newline="\n").write(new_text)
    return count


def deep_link_targets():
    """방어구 세트·경이 방어구·무기 도감의 고유 번호를 자료 파일에서 읽는다."""
    def read_data(kind):
        with open(os.path.join(ROOT, kind, "data.js"), encoding="utf-8") as fh:
            return json.loads(fh.read().split("=", 1)[1].strip().removesuffix(";"))

    dex = read_data("weapons")
    weapons = dex["weapons"]
    exotic = read_data("exotic-armor")
    builds = read_data("builds")["builds"]
    targets = {
        "armor": {str(item["h"]) for item in read_data("armor")["sets"]},
        "exotic-armor": {str(item["h"]): item for item in exotic["items"]},
        "uses": set(exotic["uses"]),
        "compare": set(exotic["roles"]),
        "builds": {b["id"]: b for b in builds},
        "elements": {b["el"] for b in builds},
        "weapons": {str(v["h"]): v for weapon in weapons for v in weapon["v"]},
        "perks": {p["en"]: i for i, p in enumerate(dex["perks"])},
    }
    guides = {}
    for weapon in weapons:
        if "guide" in weapon:
            guides.setdefault(weapon["guide"], []).append((weapon["n"], weapon["v"][0]["h"]))
    return targets, guides


def valid_item(params, targets, job):
    """직업과 좌우 칸을 대조한다. 정신 하나만 지정한 링크도 허용한다."""
    item = targets["exotic-armor"].get(params.get("a"))
    if not item:
        return not any(k in params for k in ("a", "l", "r", "vs", "basis"))
    if job is not None and job != str(item["c"]):
        return False
    columns = [{str(h) for h in col} for col in item.get("cols", [])]
    if not columns:
        return not any(k in params for k in ("l", "r", "vs", "basis"))
    if "basis" in params and "vs" not in params:
        return False
    for k in ("vs", "basis"):
        if k not in params:
            continue
        pair = params[k].split(",")
        if len(pair) != 2 or any(h not in col for h, col in zip(pair, columns)):
            return False
    return all(k not in params or params[k] in col for k, col in zip("lr", columns))


def catalog_fragment(folder, fragment, targets):
    """도감은 정적 id 외에도 주소에 장비 번호와 검색 조건을 담는다."""
    if folder == "armor":
        return fragment.startswith("s") and fragment[1:] in targets["armor"]
    values = parse_qs(fragment, keep_blank_values=True)
    if not values or any(len(parts) != 1 for parts in values.values()):
        return False
    params = {k: v[0] for k, v in values.items()}
    job = {"0", "1", "2"}
    if folder == "exotic-armor":
        if not valid_item(params, targets, None if params.get("c") == "all" else params.get("c")):
            return False
        item = targets["exotic-armor"].get(params.get("a"))
        if item and "s" in params and params["s"] != str(item["s"]):
            return False
        panels = {"stats", "compare", "vs"} & params.keys()
        class_item = item.get("cols") if item else params.get("s") == "4"
        if panels and (len(panels) > 1 or not class_item):
            return False
        if "stats" not in params and {"want", "job", "lock", "recs"} & params.keys():
            return False
        if "want" in params:
            want = params["want"]
            if not re.fullmatch("[0-5]{1,3}", want) or len(set(want)) != len(want):
                return False
        for k in ("l", "r", "vs", "basis", "want"):
            params.pop(k, None)
    if folder == "weapons":
        pair = [(side, targets["perks"].get(params[key])) for key, side in (("p3", "a"), ("p4", "b")) if key in params]
        variants = targets["weapons"]
        candidates = [variants.get(params["w"], {})] if "w" in params else variants.values()
        if pair and not any(all(i in v.get(col, []) and i not in v.get("x", []) for col, i in pair)
                            for v in candidates):
            return False
    if folder == "builds" and (build := targets["builds"].get(params.get("b"))):
        if any(k in params and str(build[k]) != params[k] for k in ("el", "c")):
            return False
    allowed = {
        "weapons": {"w": targets["weapons"], "t": {"w", "p", "m"}, "ch": {"b", "o", "u"},
                    **dict.fromkeys(("p", "p3", "p4", "focus"), targets["perks"])},
        "exotic-armor": {"a": targets["exotic-armor"], "s": {"0", "1", "2", "3", "4"},
                         "c": job | {"all"}, "compare": targets["compare"], "stats": {"1"},
                         "u": targets["uses"], "sort": {"name", "new", "builds"}, "fav": {"1"}, "build": {"1"},
                         "job": job, "lock": {"l", "r"}, "recs": {"1"}},
        "builds": {"b": targets["builds"], "el": targets["elements"], "c": job},
    }.get(folder, {})
    if allowed:
        params.pop("q", None)
    return bool(allowed) and all(v in allowed.get(k, ()) for k, v in params.items())


def valid_outfit(query, targets):
    values = parse_qs(query, keep_blank_values=True)
    if any(len(parts) != 1 for parts in values.values()):
        return False
    params = {k: v[0] for k, v in values.items()}
    if {"vs", "basis"} & params.keys() or ("l" in params) != ("r" in params):
        return False
    if params.get("job", "0") not in ("0", "1", "2") or not valid_item(params, targets, params.get("job")):
        return False
    sets = params["fit"].split(",") if "fit" in params else []
    return len(sets) <= 2 and len(sets) == len(set(sets)) and set(sets) <= targets["armor"]


def check_site(pages, targets):
    """Pages 하위 경로를 포함해 같은 사이트에서 실제로 열리는지 대조한다."""
    issues = []
    for name in ("", "armor", "exotic-armor", "exotic-armor/mine", "weapons", "builds"):
        audit = Audit()
        with open(os.path.join(ROOT, name, "index.html"), encoding="utf-8") as fh:
            audit.feed(fh.read())
        pages[name] = audit
        issues.extend(f"{name}/ {msg}" for msg in audit.errors)
        if audit.stack or any(n > 1 for n in audit.ids.values()):
            issues.append(f"{name}/ 열려 있는 태그 또는 중복 id 확인 필요")
    prefix = "https://site.invalid/project/"
    count = 0
    versions = {}
    for folder, page in pages.items():
        for line, attr, ref in page.labels:
            if ref not in page.ids:
                issues.append(f"{folder}/ {line}행 {attr} 대상 없음 {ref}")
        base = prefix + (folder + "/" if folder else "")
        for line, ref in page.refs:
            target = urlsplit(urljoin(base, ref))
            if target.netloc != "site.invalid":
                continue
            count += 1
            path = unquote(target.path).removeprefix("/project/").removesuffix("index.html").rstrip("/")
            if path in pages:
                if path == "armor" and target.query and not valid_outfit(target.query, targets):
                    issues.append(f"{folder}/ {line}행 방어구 구성 확인 필요 {ref}")
                    continue
                if not target.fragment or unquote(target.fragment) in pages[path].ids:
                    continue
                if catalog_fragment(path, target.fragment, targets):
                    continue
            elif target.path.startswith("/project/") and os.path.isfile(os.path.join(ROOT, path)):
                if path.startswith("assets/") and path.endswith((".js", ".css")):
                    versions.setdefault(path, set()).add(target.query)
                continue
            issues.append(f"{folder}/ {line}행 내부 주소 확인 필요 {ref}")
    for path, queries in versions.items():
        if len(queries) > 1:
            issues.append(f"공통 파일의 버전 불일치 {path} {sorted(queries)}")
    print(f"사이트 {len(pages)}쪽 · 내부 주소 {count}개 · 문제 {len(issues)}개")
    for issue in issues:
        print("   -", issue)
    return not issues


def main():
    do_fix = "--fix-dims" in sys.argv
    failed = False
    try:
        from PIL import Image
    except ImportError:
        Image = None
        print("(Pillow가 없어 width/height 실제 크기 대조는 건너뜀 — pip install pillow)")
    targets, guides = deep_link_targets()
    pages = {}
    picture_bytes = wide_bytes = wide = 0
    slugs = sorted(os.listdir(ROOT))
    for group in ("dungeons", "missions", "pinnacle", "pantheon"):
        folder = os.path.join(ROOT, group)
        if os.path.isdir(folder):
            slugs += [group + "/" + name for name in sorted(os.listdir(folder))]
    for slug in slugs:
        folder = os.path.join(ROOT, *slug.split("/"))
        page = os.path.join(folder, "index.html")
        if not os.path.isdir(os.path.join(folder, "images")) or not os.path.exists(page):
            continue
        if do_fix and "/" not in slug:
            print(f"[{slug}] width/height 채움: {fix_dims(page, folder)}개")
        text = open(page, encoding="utf-8").read()
        audit = Audit()
        audit.feed(text)
        pages[slug] = audit
        problems = list(audit.errors)
        if audit.stack:
            problems.append(f"닫히지 않은 태그: {audit.stack}")
        if audit.zoom:
            for name in ("lightbox", "lightbox-viewer", "lightbox-caption", "lightbox-stage", "lightbox-close"):
                if name not in audit.ids:
                    problems.append(f"그림 전체 보기 #{name} 누락")
        for name, key in guides.pop(slug, []):
            if f'weapons/#w={key}"' not in text:
                problems.append(f"도감의 획득 공략에 해당 무기 링크가 없음: {name} ({key})")
        local = sorted({s[len('./images/'):] for s in audit.imgs if s.startswith("./images/")})
        on_disk = sorted(os.listdir(os.path.join(folder, "images")))
        # 같은 전투·퍼즐은 원본을 공유한다. 용량에는 한 번만 합산한다.
        shared = set()
        if slug.startswith("pantheon/"):
            for src in audit.imgs:
                if src.startswith("./images/"):
                    continue
                if not re.fullmatch(r"(?:\.\./\.\./(?:missions/weapons-of-the-pantheon|last-wish|kings-fall)|"
                                    r"\.\./(?:morgeth-surpassing|insurrection-prime))/images/[\w.-]+", src):
                    problems.append(f"공유 그림 경로 확인 필요: {src}")
                    continue
                shared.add(src)
                path = os.path.join(folder, src)
                if not os.path.isfile(path) or os.path.getsize(path) < 5000:
                    problems.append(f"공유 그림 없음 또는 5KB 미만: {src}")
        picture_bytes += sum(os.path.getsize(os.path.join(folder, "images", name)) for name in on_disk)
        for name in local:
            file_path = os.path.join(folder, "images", name)
            if not os.path.exists(file_path):
                problems.append(f"이미지 없음: {name}")
            elif os.path.getsize(file_path) < 5000:
                problems.append(f"5KB 미만: {name}")
        orphans = [n for n in on_disk if n not in local]
        if orphans:
            problems.append(f"미사용 이미지 {len(orphans)}개: {orphans}")
        dup = [k for k, v in audit.ids.items() if v > 1]
        if dup:
            problems.append(f"중복 id: {dup}")
        for sid, counts in audit.sections:
            for field in ENCOUNTER_FIELDS:
                if counts[field] != 1:
                    problems.append(f"#{sid}: .{field} {counts[field]}개 (1개여야 함)")
            if counts["summary-box"]:
                problems.append(f"#{sid}: .summary-box 남아 있음")
            if not 3 <= counts["li"] <= 5 or not counts["li"] == counts["key-step-title"] == counts["key-step-desc"]:
                problems.append(f"#{sid}: 핵심 카드의 단계 3~5개와 각 단계의 제목·설명 확인 필요")
            if counts["mark"] > 2 or counts["strong"] or counts["em"]:
                problems.append(f"#{sid}: 핵심 카드 강조는 mark 2곳까지")
        if audit.svg:
            problems.append(f"인라인 <svg> {audit.svg}개")
        for pattern in (r"진행도 0/(\d+)", r">0 / (\d+)", r'aria-valuemax="(\d+)"'):
            if re.findall(pattern, text) != [str(audit.checks)]:
                problems.append(f"체크리스트 표기 누락 또는 개수 불일치: {pattern} (실제 {audit.checks}개)")
        for title, content in re.findall(r"<legend>(.*?)</legend>(.*?)</fieldset>", text, re.S):
            total = re.search(r"\((\d+)\)\s*$", title)
            if total and int(total[1]) != content.count("data-check-id="):
                problems.append(f"체크리스트 묶음의 개수 불일치: {title}")
        keys = re.findall(r'data-check-id="([^"]+)"', text)
        if len(keys) != len(set(keys)):
            problems.append("체크리스트 저장 키 중복")
        for key in keys:
            if key.startswith("enc-") and "sec-" + key[4:] not in audit.ids:
                problems.append(f"구간 완료 단추 대상 없음: {key}")
        expected = sorted(k for k in keys if k.startswith(("chest-", "find-")))
        if sorted(re.findall(r'data-complete="([^"]+)"', text)) != expected:
            problems.append("상자·수집품 완료 단추와 체크리스트 불일치")
        no_dims = sum(not all(x and x.isdecimal() and int(x) > 0 for x in (width, height))
                      for _, width, height in audit.img_dims)
        if no_dims:
            problems.append(f"width/height 속성 없는 img {no_dims}개 → python tools/check_pages.py --fix-dims")
        # 화면 밖 지도와 표까지 바로 받으면 첫 화면이 늦게 뜬다. 생성기는 첫 그림 한 장만 바로 받는다.
        if len(audit.eager) > 1:
            problems.append(f"loading=\"lazy\" 없는 img {len(audit.eager)}개 (대표 그림 외 1장까지): {audit.eager[:5]}")
        if Image is not None:
            mismatched = []
            measured = set()
            for src, width, height in audit.img_dims:
                if not (src.startswith("./images/") or src in shared) or not all(x and x.isdecimal() for x in (width, height)):
                    continue
                file_path = os.path.join(folder, src)
                if not os.path.exists(file_path):
                    continue
                with Image.open(file_path) as im:
                    if src not in shared and im.size[0] >= 2560 and file_path not in measured:
                        measured.add(file_path)
                        wide += 1
                        wide_bytes += os.path.getsize(file_path)
                    if im.size != (int(width), int(height)):
                        mismatched.append(f"{src[len('./images/'):]} (속성 {width}x{height}, 실제 {im.size[0]}x{im.size[1]})")
            if mismatched:
                problems.append(f"width/height 속성이 실제 크기와 다름 {len(mismatched)}개 → --fix-dims: {mismatched[:5]}")

        status = "OK" if not problems else "문제"
        print(
            f"[{slug}] {status} · 이미지 {len(local)} · 네임드 섹션 {len(audit.sections)} · 영상 {len(audit.yt)} · "
            f"체크 {audit.checks} · 크기속성 없는 img {no_dims}"
        )
        for problem in problems:
            failed = True
            print("   -", problem)
    for slug, entries in guides.items():
        failed = True
        print(f"도감에서 연결한 공략을 찾을 수 없음: {slug} {entries}")
    # GitHub Pages에 올릴 수 있는 크기는 1GB. 늘어나는 것을 알 수 있게 적기만 하고 실패로 치지 않는다.
    note = " · 한도에 가까우니 큰 그림부터 줄일 것" if picture_bytes > 800_000_000 else ""
    print(f"그림 합계 {picture_bytes / 1e6:.0f}MB (게시 한도 1GB의 {picture_bytes / 1e7:.0f}%){note} · 가로 2560px 이상 {wide}장 {wide_bytes / 1e6:.0f}MB")
    if not check_site(pages, targets):
        failed = True
    for page in site_nav.check():
        failed = True
        print(f"위쪽 메뉴가 없거나 다름 → python tools/site_nav.py: {page}")
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        for name in card_images.unused(f.read()):
            failed = True
            print(f"메인에서 쓰지 않는 카드 그림 → python tools/card_images.py: {name}")
    sys.stdout.flush()
    # 던전 보상은 숨겨진 경이에도 쓰이고, 임무 본문과 그림은 최고급 작전·만신전과 공유한다.
    for flags in ([], ["--missions"], ["--pinnacle"], ["--pantheon"]):
        command = [sys.executable, "-I", os.path.join(ROOT, "tools", "build_dungeons.py"), *flags, "--check"]
        result = subprocess.run(command, stdout=subprocess.PIPE, encoding="utf-8")
        if result.returncode:
            failed = True
            print(result.stdout, end="")
        elif result.stdout:
            print(result.stdout.rstrip().splitlines()[-1])
    if subprocess.call([sys.executable, "-I", os.path.join(ROOT, "tools", "build_index.py"), "--check"]):
        failed = True
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
