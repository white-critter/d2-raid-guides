"""번지 공식 매니페스트 기반 영문<->한국어 명칭 조회 (한국판 '데스티니 가디언즈' 정식 표기 확인용).

먼저 한 번: python tools/build_glossary.py
사용법:
  python tools/ko_lookup.py "Queenbreaker"            # 이름(영문/한국어) 부분 일치
  python tools/ko_lookup.py -d "Fall from Grace"      # 설명문까지 검색
  python tools/ko_lookup.py -x "Divinity"             # 이름 완전 일치만
  python tools/ko_lookup.py -n60 "Vault of Glass"     # 결과 60건까지 (기본 25)
  python tools/ko_lookup.py "심안" "만신전"            # 한국어로도 검색
출력: [테이블] 영문 => 한국어 (종류) + 설명 앞부분
"""
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
GLOSSARY = os.path.join(HERE, "manifest", "glossary.json")


def main():
    args = sys.argv[1:]
    search_desc = False
    exact = False
    limit = 25
    terms = []
    for arg in args:
        if arg == "-d":
            search_desc = True
        elif arg == "-x":
            exact = True
        elif arg.startswith("-n"):
            limit = int(arg[2:] or 25)
        else:
            terms.append(arg)
    if not terms:
        print(__doc__)
        return
    if not os.path.exists(GLOSSARY):
        print("glossary.json 이 없습니다. 먼저 실행: python tools/build_glossary.py")
        return
    data = json.load(open(GLOSSARY, encoding="utf-8"))
    for term in terms:
        needle = term.lower()
        seen = set()
        hits = []
        for entry in data:
            en, ko = entry["en"], entry["ko"]
            if exact:
                ok = en.lower() == needle or ko.lower() == needle
            else:
                ok = needle in en.lower() or needle in ko.lower()
                if not ok and search_desc:
                    ok = needle in entry["end"].lower() or needle in entry["kod"].lower()
            if not ok:
                continue
            key = (en, ko, entry.get("type", ""), entry["t"] if search_desc else "")
            if key in seen:
                continue
            seen.add(key)
            hits.append(entry)
        hits.sort(key=lambda e: (e["en"].lower() != needle, len(e["en"])))
        print(f"=== {term} ({len(hits)}건{', 상위 ' + str(limit) if len(hits) > limit else ''})")
        for entry in hits[:limit]:
            kind = f" ({entry['type']} / {entry.get('ktype', '')})" if entry.get("type") else ""
            print(f"[{entry['t']}] {entry['en']} => {entry['ko']}{kind}")
            if entry["kod"] and (search_desc or len(hits) <= 6):
                print(f"      EN: {entry['end'][:160]}")
                print(f"      KO: {entry['kod'][:160]}")


if __name__ == "__main__":
    main()
