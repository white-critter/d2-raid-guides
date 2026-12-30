"""메인 카드용 작은 그림 — assets/cards/

공략 첫머리 그림은 가로 1600~3840px이라 메인에서 그대로 쓰면 20MB가 넘는다.
카드에는 가로 800px 사본을 쓰고 원본은 공략 페이지에만 쓴다.

python -I tools/card_images.py   index.html의 카드 그림을 모두 사본으로 바꾸고 안 쓰는 사본을 지운다.
던전·임무 카드는 build_dungeons.py가 card()를 불러 같은 방법으로 만든다.
"""

import io
import os
import re

from PIL import Image, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDER = "assets/cards"
WIDTH = 800
EXTRA = ["beginner/images/hero.webp"]  # 메인 목록에는 없고 이어보기에만 나오는 공략
BACKDROP = "kings-fall/images/hero_kf.jpg"  # 메인 맨 위 띠에 까는 그림
CARD = re.compile(r'<img src="\./([^"]+)"([^>]*?class="raid-thumb") width="\d+" height="\d+"')


def card(image, *, write=True):
    """(사본 경로, 가로, 세로)를 돌려준다. 검사할 때는 사본을 만들거나 고치지 않는다."""
    if image.startswith(FOLDER + "/"):
        with Image.open(os.path.join(ROOT, image)) as im:
            return image, *im.size
    name = re.sub(r"[^A-Za-z0-9-]+", "_", os.path.splitext(image.replace("/images/", "/"))[0]) + ".webp"
    with Image.open(os.path.join(ROOT, image)) as im:
        size = (WIDTH, round(im.height * WIDTH / im.width)) if im.width > WIDTH else im.size
        if not write:
            return f"{FOLDER}/{name}", *size
        im = im.convert("RGB")
        if im.size != size:
            im = im.resize(size, Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, "WEBP", quality=78, method=6)
    path = os.path.join(ROOT, FOLDER, name)
    old = open(path, "rb").read() if os.path.isfile(path) else b""
    if old != out.getvalue():
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(out.getvalue())
    return f"{FOLDER}/{name}", *size


def backdrop():
    """맨 위 띠의 그림. 글자가 묻히지 않게 채도를 낮추고 바탕색(#0c0d10) 쪽으로 어둡게 굳힌다."""
    with Image.open(os.path.join(ROOT, BACKDROP)) as im:
        im = ImageEnhance.Color(im.convert("RGB")).enhance(0.18)
        im = Image.blend(Image.new("RGB", im.size, "#0c0d10"), im, 0.4)
        im.save(os.path.join(ROOT, "assets", "hub-backdrop.webp"), "WEBP", quality=74, method=6)


def unused(text):
    folder = os.path.join(ROOT, FOLDER)
    used = {os.path.basename(m[1]) for m in CARD.finditer(text) if m[1].startswith(FOLDER + "/")}
    used |= {os.path.basename(card(image)[0]) for image in EXTRA}
    return sorted(set(os.listdir(folder)) - used) if os.path.isdir(folder) else []


def main():
    page = os.path.join(ROOT, "index.html")
    text = open(page, encoding="utf-8").read()

    def small(m):
        path, w, h = card(m[1])
        return f'<img src="./{path}"{m[2]} width="{w}" height="{h}"'

    text = CARD.sub(small, text)
    backdrop()
    with open(page, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    for name in unused(text):
        os.remove(os.path.join(ROOT, FOLDER, name))
        print("안 쓰는 사본 지움:", name)
    files = os.listdir(os.path.join(ROOT, FOLDER))
    size = sum(os.path.getsize(os.path.join(ROOT, FOLDER, name)) for name in files)
    print(f"카드 그림 {len(files)}장 · {size / 1e6:.1f}MB")


if __name__ == "__main__":
    main()
