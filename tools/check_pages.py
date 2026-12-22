"""레이드·던전·경이 임무·뉴비 가이드 정적 무결성 검사 (+ 선택: 이미지 width/height 채우기).

사용법:
  python tools/check_pages.py            # 검사만
  python tools/check_pages.py --fix-dims # <img>에 width/height 속성을 실제 크기로 채움 (Pillow 필요, 레이드만)

레이드는 저장소 바로 아래 폴더, 던전과 경이 임무는 dungeons/<slug>/ 와 missions/<slug>/ 를 본다.
생성 페이지는 tools/ 아래 같은 경로의 원본 JSON을 고친 뒤 build_dungeons.py 로 다시 만든다.

검사 항목: 참조 이미지 존재·용량(>5KB), 미사용 이미지, 중복 id, 네임드별 핵심 카드와 배지·목표·조 분배·단계·전멸 조건의
누락 및 중복, 남아 있는 .summary-box, 인라인 <svg>, 체크리스트 개수 표기, 영상 퍼사드 썸네일과 시작 시각,
그림 전체 보기와 닫기 단추, 무기 도감에서 획득 공략으로 가는 링크와 그 공략의 무기 번호,
본문 완료 단추와 체크리스트의 연결, 검색 및 장비 연결 색인 최신 여부,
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
from urllib.parse import parse_qs, urlsplit

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENCOUNTER_FIELDS = ("key-card", "key-card-tag", "key-goal", "key-roles", "key-steps", "key-fact-wipe")
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Audit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.errors = []
        self.ids = {}
        self.imgs = []
        self.img_dims = []  # (src, width, height)
        self.svg = 0
        self.checks = 0
        self.sections = []  # (구간 id, 클래스별 요소 수)
        self.cur = None
        self.cur_depth = 0
        self.yt = []
        self.video = None
        self.zoom = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get("class") or "").split()
        if "id" in a:
            self.ids[a["id"]] = self.ids.get(a["id"], 0) + 1
        if tag == "img" and a.get("src"):
            self.imgs.append(a["src"])
            self.img_dims.append((a["src"], a.get("width"), a.get("height")))
        if tag == "svg":
            self.svg += 1
        if tag == "input" and "data-check-id" in a:
            self.checks += 1
        if "data-yt-id" in a:
            self.yt.append(a["data-yt-id"])
            self.video = (a["data-yt-id"], a.get("data-yt-start", "0"))
        if self.video and tag == "a" and "youtube.com/watch" in a.get("href", ""):
            query = parse_qs(urlsplit(a["href"]).query)
            target = (query.get("v", [""])[0], query.get("t", ["0"])[0].removesuffix("s"))
            if self.video != target:
                self.errors.append(f"영상 단추 {self.video}와 링크 {target} 불일치")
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
            self.cur.update(set(cls))
        if tag not in VOID:
            self.stack.append(tag)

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
        tag = re.sub(r'\s(?:width|height)="\d+"', "", tag)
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

    weapons = read_data("weapons")["weapons"]
    targets = {
        "armor": {str(item["h"]) for item in read_data("armor")["sets"]},
        "exotic-armor": {str(item["h"]) for item in read_data("exotic-armor")["items"]},
        "weapons": {str(v["h"]) for weapon in weapons for v in weapon["v"]},
    }
    guides = {}
    for weapon in weapons:
        if "guide" in weapon:
            guides.setdefault(weapon["guide"], []).append((weapon["n"], weapon["v"][0]["h"]))
    return targets, guides


def main():
    do_fix = "--fix-dims" in sys.argv
    failed = False
    try:
        from PIL import Image
    except ImportError:
        Image = None
        print("(Pillow가 없어 width/height 실제 크기 대조는 건너뜀 — pip install pillow)")
    targets, guides = deep_link_targets()
    slugs = sorted(os.listdir(ROOT))
    for group in ("dungeons", "missions"):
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
        for kind, prefix, key in re.findall(r'href="(?:[^"#]*/)?(exotic-armor|armor|weapons)/#(s|w=|a=)(\d+)', text):
            if prefix != {"armor": "s", "exotic-armor": "a=", "weapons": "w="}[kind] or key not in targets[kind]:
                problems.append(f"{kind}/ 에 없는 대상으로 가는 링크: {key}")

        local = sorted({s[len('./images/'):] for s in audit.imgs if s.startswith("./images/")})
        on_disk = sorted(os.listdir(os.path.join(folder, "images")))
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
        if audit.svg:
            problems.append(f"인라인 <svg> {audit.svg}개")
        for yt in audit.yt:
            if f"yt_{yt}." not in " ".join(local):
                problems.append(f"영상 {yt}: 로컬 썸네일(yt_{yt}.jpg) 없음")
        totals = set(re.findall(r"진행도 0/(\d+)", text)) | set(re.findall(r">0 / (\d+)", text)) | set(
            re.findall(r'aria-valuemax="(\d+)"', text)
        )
        if totals != {str(audit.checks)}:
            problems.append(f"체크리스트 표기 {sorted(totals)} != 실제 {audit.checks}개")
        keys = re.findall(r'data-check-id="([^"]+)"', text)
        if len(keys) != len(set(keys)):
            problems.append("체크리스트 저장 키 중복")
        for key in keys:
            if key.startswith("enc-") and "sec-" + key[4:] not in audit.ids:
                problems.append(f"구간 완료 단추 대상 없음: {key}")
        expected = sorted(k for k in keys if k.startswith(("chest-", "find-")))
        if sorted(re.findall(r'data-complete="([^"]+)"', text)) != expected:
            problems.append("상자·수집품 완료 단추와 체크리스트 불일치")
        no_dims = len(re.findall(r"<img\b(?![^>]*\bwidth=)[^>]*>", text))
        if no_dims:
            problems.append(f"width/height 속성 없는 img {no_dims}개 → python tools/check_pages.py --fix-dims")
        if Image is not None:
            mismatched = []
            for src, width, height in audit.img_dims:
                if not src.startswith("./images/") or not (width and height):
                    continue
                file_path = os.path.join(folder, "images", src[len("./images/"):])
                if not os.path.exists(file_path):
                    continue
                with Image.open(file_path) as im:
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
    sys.stdout.flush()
    if subprocess.call([sys.executable, "-I", os.path.join(ROOT, "tools", "build_index.py"), "--check"]):
        failed = True
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
