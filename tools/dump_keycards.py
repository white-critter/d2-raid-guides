"""검토용: 페이지의 핵심 기믹 카드와 영상 목록을 텍스트로 뽑는다.

사용법: python tools/dump_keycards.py root-of-nightmares [vog ...]
"""
import os
import re
import sys
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Dump(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.card_depth = None
        self.cls_stack = []
        self.out = []
        self.buf = ""
        self.section = ""
        self.in_h2 = False

    def flush(self, prefix=""):
        text = re.sub(r"\s+", " ", self.buf).strip()
        if text:
            self.out.append(prefix + text)
        self.buf = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get("class") or ""
        if tag == "section" and a.get("id"):
            self.section = a["id"]
        if tag == "h2":
            self.in_h2 = True
            self.buf = ""
        if "key-card" in cls.split():
            self.card_depth = len(self.cls_stack)
        if "data-yt-id" in a:
            self.out.append(f"   [영상] {a['data-yt-id']} start={a.get('data-yt-start', '0')} · {a.get('data-caption', '')}")
        if tag not in ("img", "br", "input", "meta", "link", "hr", "source"):
            self.cls_stack.append((tag, cls))
        if self.card_depth is not None and tag == "mark":
            self.buf += "«"

    def handle_endtag(self, tag):
        if tag == "h2" and self.in_h2:
            self.in_h2 = False
            text = re.sub(r"\s+", " ", self.buf).strip()
            self.out.append(f"\n## #{self.section} {text}")
            self.buf = ""
        if self.card_depth is not None and tag == "mark":
            self.buf += "»"
        if not self.cls_stack:
            return
        open_tag, cls = self.cls_stack.pop()
        if self.card_depth is not None:
            names = cls.split()
            if "key-goal" in names:
                self.flush("   목표: ")
            elif "key-step-title" in names:
                self.flush("   - ")
            elif "key-step-desc" in names:
                self.flush("       ")
            elif open_tag == "dt":
                self.buf = re.sub(r"\s+", " ", self.buf).strip() + ": "
            elif open_tag == "dd":
                self.flush("   · ")
            elif "key-card-tag" in names:
                self.buf = ""
            if len(self.cls_stack) == self.card_depth:
                self.card_depth = None
                self.buf = ""

    def handle_data(self, data):
        if self.card_depth is not None or self.in_h2:
            self.buf += data


for slug in sys.argv[1:]:
    parser = Dump()
    parser.feed(open(os.path.join(ROOT, slug, "index.html"), encoding="utf-8").read())
    print(f"===== {slug}")
    print("\n".join(parser.out))
