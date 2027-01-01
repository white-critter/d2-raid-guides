"""모든 페이지의 맨 위 메뉴. 메뉴 이름·주소·순서는 LINKS 한 곳에서만 고친다.

python -I tools/site_nav.py   직접 쓰는 페이지의 메뉴와 assets/site.js의 화면별 파일 목록을 갱신한다.
던전·임무 페이지는 build_dungeons.py가 links()를 불러 만들고, check_pages.py가 전 페이지를 대조한다.
"""

import glob
import json
import os
import re
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINKS = [("", "공략"), ("weapons/", "무기·퍽"), ("armor/", "방어구 세트"),
         ("exotic-armor/", "경이 방어구"), ("builds/", "빌드"), ("beginner/", "뉴비 가이드")]
BLOCK = re.compile(r'<a class="site-mark".*?</nav>', re.S)
SITE_JS = Path(ROOT, "assets/site.js")
ASSET_BLOCK = re.compile(r'^    const firstAssets = \{\n.*?^    \};', re.M | re.S)


def first_assets():
    """첫 화면의 스타일·스크립트와 별도 버전으로 배포하는 도감 자료를 추린다."""
    rows = ["    const firstAssets = {"]
    for folder in [path for path, _ in LINKS] + ["exotic-armor/mine/"]:
        head = Path(ROOT, folder, "index.html").read_text(encoding="utf-8").split("</head>", 1)[0]
        common = re.search(r'assets/site\.js(\?v=[\w.-]+)"', head)[1]
        files = []
        for tag in re.findall(r"<(?:link|script)\b[^>]*>", head):
            if 'rel="stylesheet"' not in tag and 'blocking="render"' not in tag:
                continue
            m = re.search(r'(?:href|src)="(?:\.\.?/)+assets/([\w.-]+\.(?:css|js))(\?v=[\w.-]+)"', tag)
            if m and m[1] not in ("site.css", "site.js", "theme.css"):
                files.append(m[1] if m[2] == common else m[1] + m[2])
            data = re.search(r'src="((?:\.\.?/)+data\.js)(\?v=[\w.-]+)"', tag)
            if data:
                path = Path(ROOT, folder, data[1]).resolve().relative_to(ROOT)
                if not Path(ROOT, path).is_file():
                    raise ValueError(f"{folder}index.html의 자료 파일 확인 필요")
                files.append("../" + path.as_posix() + data[2])
        if not files:
            raise ValueError(f"{folder}index.html의 첫 화면 파일 확인 필요")
        rows.append(f'      "{folder}": {json.dumps(files)},')
    return "\n".join([*rows, "    };"])


def site_script():
    text = SITE_JS.read_text(encoding="utf-8")
    updated, count = ASSET_BLOCK.subn(first_assets(), text)
    if count != 1:
        raise ValueError("assets/site.js의 firstAssets 블록 확인 필요")
    return text, updated


def links(page):
    """page는 저장소에서 본 폴더 주소다. 예: "" (메인), "vog/", "exotic-armor/mine/", "404"."""
    up = "/d2-raid-guides/" if page == "404" else "../" * page.count("/") or "./"
    here = next((path for path, _ in LINKS[1:] if page.startswith(path)), "")
    # 메뉴가 가리키는 화면 자체면 page, 그 아래에 딸린 화면이면 true로 표시한다.
    mark = "" if page == "404" else ' aria-current="page"' if page == here else ' aria-current="true"'
    items = "".join(f'<a href="{up}{path}"{mark if path == here else ""}>{name}</a>' for path, name in LINKS)
    return f'<a class="site-mark" href="{up}" aria-label="처음 화면"></a>\n<nav class="site-menu" aria-label="사이트 메뉴">{items}</nav>'


def header(page):
    return f'<div class="site-nav">\n{links(page)}\n</div>'


def pages():
    """메뉴가 있어야 하는 모든 페이지의 (폴더 주소, 파일 경로)."""
    yield "404", os.path.join(ROOT, "404.html")
    for pattern in ("index.html", "*/index.html", "*/*/index.html"):
        for path in sorted(glob.glob(os.path.join(ROOT, pattern))):
            page = os.path.relpath(os.path.dirname(path), ROOT).replace(os.sep, "/")
            # 분류 폴더의 index.html은 메인 목록으로 보내기만 하는 페이지라 메뉴가 없다.
            if page.startswith("tools") or page in ("dungeons", "missions", "pinnacle", "pantheon"):
                continue
            yield "" if page == "." else page + "/", path


def check():
    """메뉴가 빠졌거나 LINKS와 다른 페이지를 돌려준다."""
    mismatches = [page or "메인" for page, path in pages()
                  if BLOCK.findall(open(path, encoding="utf-8").read()) != [links(page)]]
    text, updated = site_script()
    if text != updated:
        mismatches.append("assets/site.js (첫 화면 파일 목록)")
    return mismatches


def main():
    for page, path in pages():
        if page.startswith(("dungeons/", "missions/", "pinnacle/", "pantheon/")):
            continue
        text = open(path, encoding="utf-8").read()
        if BLOCK.search(text):
            new = BLOCK.sub(lambda _: links(page), text)
        else:
            new = re.sub(r'(<header class="topbar-nav">\n)', lambda m: m[1] + header(page) + "\n", text, count=1)
        if new != text:
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                f.write(new)
            print("메뉴를 고침:", page or "메인")
    text, updated = site_script()
    if text != updated:
        SITE_JS.write_text(updated, encoding="utf-8", newline="\n")
        print("첫 화면 파일 목록을 고침: assets/site.js")


if __name__ == "__main__":
    main()
