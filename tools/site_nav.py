"""모든 페이지의 맨 위 메뉴. 메뉴 이름·주소·순서는 LINKS 한 곳에서만 고친다.

python -I tools/site_nav.py   손으로 쓰는 페이지(메인, 레이드, 도구, 뉴비 가이드, 404)의 메뉴를 다시 쓴다.
던전·임무 페이지는 build_dungeons.py가 links()를 불러 만들고, check_pages.py가 전 페이지를 대조한다.
"""

import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINKS = [("", "공략"), ("weapons/", "무기·퍽"), ("armor/", "방어구 세트"),
         ("exotic-armor/", "경이 방어구"), ("builds/", "빌드"), ("beginner/", "뉴비 가이드")]
BLOCK = re.compile(r'<a class="site-mark".*?</nav>', re.S)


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
    return [page or "메인" for page, path in pages()
            if BLOCK.findall(open(path, encoding="utf-8").read()) != [links(page)]]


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


if __name__ == "__main__":
    main()
