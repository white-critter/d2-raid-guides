"""만신전 공략과 허브. build_dungeons.py --pantheon으로 만든다.

전투의 본문과 한국어 그림·영상은 만신전의 무기와 공유한다. 퀘스트의 진행 번호는
그대로 두고 연전 안에서만 순서를 바꾼다. 구간 주소에는 순서와 무관한 보스 이름을 쓴다.
"""
import json
from html import escape
from pathlib import Path

SRC = Path(__file__).parent / "pantheon"
QUEST = "missions/weapons-of-the-pantheon"
VICTORIES = {"calus-resplendent": "4234448353", "morgeth-surpassing": "1904303292",
             "insurrection-prime": "2829170247"}
ROUTES = tuple(VICTORIES)
IDS = {"아르고스": "argos", "갈란": "gahlran", "칼루스": "calus", "전쟁 사제": "warpriest",
       "축성의 정신": "consecrated-mind", "모르게스": "morgeth", "폭동 프라임": "insurrection-prime"}
EXOTIC_ART = {"아크리우스의 전설": "acrius.jpg", "타라바": "tarrabah.jpg", "무정부": "anarchy.jpg",
              "악의의 손길": "kings-fall/images/touch_of_malice.jpg", "천의 목소리": "last-wish/images/one_thousand_voices.jpg"}


def read(name):
    return json.loads((SRC / (name + ".json")).read_bytes())


def verify_orders(records, objectives):
    """--triumphs 때 실제 각 연전의 승리 업적 목표와 순서를 대조한다."""
    for slug, record_hash in VICTORIES.items():
        record, d = records[record_hash], read(slug)
        goals = [objectives[str(h)]["progressDescription"] for h in record["objectiveHashes"]]
        if goals != [boss + " 처치" for boss in d["order"]] or d["name"] not in record["displayProperties"]["description"]:
            raise ValueError(f"{slug} 업적의 전투명·순서 확인 필요: {goals}")


def image_src(slug, name):
    if name == "hero.jpg":
        return "./images/" + name
    if name in EXOTIC_ART.values() and "/" in name:
        return "../../" + name
    if name.startswith("weapon-"):
        return ("." if slug == ROUTES[2] else "../" + ROUTES[2]) + "/images/" + name
    if name.startswith("tether-") or name == "yt_5cFzCi-PUdc.jpg":
        return ("." if slug == ROUTES[1] else "../" + ROUTES[1]) + "/images/" + name
    return "../../" + QUEST + "/images/" + name


def hub(card):
    rows = []
    for slug in ROUTES:
        d = read(slug)
        path = f"pantheon/{slug}/"
        bosses = d["order"] if len(d["order"]) == 3 else ["복각·앙코르 교대", "폭동 프라임"]
        chips = [f'<li>{escape(d["focus"])} · {len(d["order"])}전</li>',
                 '<li>' + escape(" → ".join(bosses)) + '</li>',
                 '<li class="exotic">' + escape(" · ".join(d["rewards"])) + '</li>']
        rows.append(card(path, d["name"], path + "images/hero.jpg", d["alt"], d["difficulty"], d["card"], chips))
    return "\n\n".join(rows)


def route(slug):
    d = read(slug)
    i = ROUTES.index(slug)
    quest = json.loads((SRC.parent / (QUEST + ".json")).read_bytes())
    sections = {s["tab"]: s for s in quest["sections"]}
    details = read("encounters")
    if (len(d["order"]) != (7 if i == 2 else 3) or len(d["order"]) != len(set(d["order"]))
            or sections.keys() != IDS.keys() or details.keys() != IDS.keys()):
        raise ValueError(f"{slug} 보스 순서 또는 공략 누락")
    first, second = (read(s)["order"] for s in ROUTES[:2])
    full = [boss for pair in zip(first, second, strict=True) for boss in pair] + ["폭동 프라임"]
    if read(ROUTES[2])["order"] != full or set(full) != IDS.keys():
        raise ValueError("폭동 프라임 혁명은 복각과 앙코르 교대로 여섯 전투 뒤 폭동 프라임")
    d["hero"] = dict(img="hero.jpg", alt=d["alt"], cap=d["alt"] + " · 번지")
    d["blurb"] = d["name"] + " 만신전 공략. " + d["card"]
    d["champs"] = "만신전 · " + d["focus"]
    d["stats"] = [["화력팀", "6명"], ["전투", f'{len(d["order"])}개'], ["무기 퀘스트", d["quest"]], ["칭호", "갓스베인"]]
    d["prep"] = {
        "title": "난이도 선택과 역할 분담",
        "lead": "항해도에서 레이드와 던전 → 만신전으로 들어가세요. 아래쪽 연전에서 ‘" + d["name"] + "’을 고릅니다. 위쪽 추천 복각과 추천 앙코르는 매주 한 보스씩 따로 상대하는 활동입니다.",
        "cards": [
            ["출발 전 확인", [
                "<strong>모험</strong>에서는 부활 제한이 없고 일부 기믹 시간이 늘어납니다. 보상 종류와 단계는 제한됩니다. <strong>일반</strong>은 위업 없이 전투별 주간 5단계 보상을 노릴 때 고릅니다.",
                '<strong>사용자 지정</strong>에서 위업을 켭니다. <a href="../../' + QUEST + '/?from=pantheon#sec-terms">만신전의 무기</a> 퀘스트의 이번 단계는 <strong>' + d["quest"] + '</strong>입니다. 탑의 방랑자에게 미리 받고 각자 추적하세요.',
                "주간 추천 한 전투만으로는 연전의 모든 전투를 완료할 수 없습니다. 퀘스트 목표와 화력팀장이 고른 연전 이름을 대조하세요."]],
            [d["prep"][0], d["prep"][1:]],
            ["무기와 위업", d["kit"] + ['<a href="#sec-feats">위업 보상 계산</a>에서 조합을 고르세요. 전투 도전을 켰다면 각 보스의 추가 조건을 확인한 뒤 시작하세요.']],
        ],
    }
    d["sections"] = []
    rows = []
    for number, boss in enumerate(d["order"], 1):
        s = sections[boss]
        sid = "sec-" + IDS[boss]
        s.update(id=sid, num=f"{number}넴", title=boss, tab=f"{number}넴 {boss}")
        info = details[boss]
        rows.append([f'<a href="#{sid}">{number}넴 · {boss}</a>', info["brief"], info["challenge"]])
        s["tabs"].append(["전투 도전", ["<strong>전투 도전 위업을 켰을 때만</strong> 적용됩니다.", info["challenge"]]])
        if boss == "축성의 정신":
            s["puzzles"] = read("tether")
            s["danger"].append('처치 후 <a href="#sec-tether">속박의 끝 퍼즐</a>을 할 팀은 다음 전투로 넘어가지 말고 중앙에 모이세요.')
            d["check_groups"] = [{"title": "속박의 끝", "items": [
                [f"find-{j}", row["name"]] for j, row in enumerate(s["puzzles"], 1)]}]
        d["sections"].append(s)
    d["terms"] = {
        "title": "보스 순서와 전투 도전", "tab": "순서/도전", "caption": "전투별 역할과 추가 조건",
        "lead": "가운데 칸은 기본 전투입니다. 오른쪽 칸은 사용자 지정에서 ‘전투 도전’ 위업을 켰을 때만 추가됩니다.",
        "cols": ["전투", "기본 진행", "전투 도전 위업"], "rows": rows,
    }
    selection = quest["terms"]["media"][0]
    d["prep"]["media"] = [dict(selection, items=selection["items"][:2])]
    chest = quest["chests"]["items"][i]
    next_step = (f'다음 연전은 <a href="../{ROUTES[i+1]}/">{d["next"]}</a>입니다.' if i < 2 else
                 '칭호를 목표로 한다면 <a href="#sec-challenges">갓스베인 업적</a>의 남은 조건을 확인하세요.')
    d["chests"] = {
        "tab": "보상 수령", "title": d["order"][-1] + " 처치 후 보상 수령",
        "lead": "마지막 전투를 마치면 궤도로 나가기 전에 오노르 마할과 상호작용하세요. 전원이 보상을 받을 때까지 기다립니다.",
        "items": [
            {"h": "퀘스트 보상 확인", "text": d["chest"], "media": chest["media"]},
            {"h": "선택 경이와 장비 재구매", "text": "아래는 이 단계에서 고르는 경이 무기입니다. 별도의 장비 목록에서는 이미 획득한 물품을 정복의 전리품으로 다시 살 수 있습니다. " + next_step,
             "media": [dict(img=EXOTIC_ART[name], alt=name + " 외형", cap=name + " · 번지") for name in d["rewards"]]},
        ],
    }
    d["triumphs"] = {
        "title": "갓스베인",
        "lead": "갓스베인은 만신전 인장 업적 12개 중 11개를 완료하면 얻습니다. 각 위업으로 한 전투를 끝내는 조건과 일곱 전투 전부에 위업을 적용하는 조건을 구분하세요.",
        "cards": [dict(tag=tag, name=name, tip=tip) for tag, name, tip in d["tri"]],
    }
    d["loot"] = {"weapons": [details[boss]["weapon"] for boss in d["order"]]}
    d["sources"] = [row for row in quest["sources"]
                    if not (row[0].startswith("Orcz") and not any(name in row[0] for name in d["order"]))
                    and not (row[0].startswith("Shacknews") and i != 2)
                    and not (row[0].startswith("연이브") and not any(name in row[0] for name in d["order"]))]
    references = read("sources")
    d["sources"].extend(row for row in references["general"] if "고독한 신" not in row[0] or "칼루스" in d["order"])
    if i:
        d["sources"].extend(references["tether"])
    d["doubt"] = [
        "전투 도전의 세부 절차와 보스별 무기는 공략과 실제 획득 사례를 대조했습니다. 이미 해금한 무기는 다른 전투에서도 나올 수 있습니다.",
        "퀘스트 보상은 진행 단계와 잠금 상태에 따라 달라집니다. 상자에서 직접 고르는 경이와 전투 후 무작위로 받는 장비는 별개입니다.",
    ]
    return d


def puzzles(page, rows):
    out = ['<section id="sec-tether" class="card section-block">',
           page.head("선택", "속박의 끝 · 숨겨진 퍼즐 4개",
                     "축성의 정신을 잡은 직후 여섯 명이 같은 전투장에 남으세요. 중앙에서 출발해 네 퍼즐을 순서대로 풉니다. 체크 표시는 개인 기록이므로 도중에 나갔다가 그 자리부터 이어갈 수 있다는 뜻은 아닙니다.", "퍼즐")]
    for i, row in enumerate(rows, 1):
        out.append(f'<article class="sub-card"><h3 data-complete="find-{i}">{i}. {page.r(row["name"])}</h3>\n'
                   f'<p>{page.r(row["body"])}</p></article>')
        pics = [dict(img=f"tether-{n}.jpg", alt=alt, cap=alt + " · 아이템 레벨 게이밍", tab=tab)
                for n, tab, alt in row["pics"]]
        out.append(page.switcher({"switch": row["name"], "items": pics}))
    out.append(page.video(dict(id="5cFzCi-PUdc", by="Skarrow9", year="2026", cap="중앙 상자부터 마지막 발판까지 네 퍼즐의 동선")))
    return "\n\n".join(out) + "\n</section>"


def feats(page):
    choices = [
        ("토큰 제한", 1, "한 전투에서 쓸 수 있는 부활 토큰이 줄어듭니다."),
        ("단계 제한", 1, "제한된 시간이나 단계 안에 전투를 끝냅니다."),
        ("대대", 2, "강력한 적이 더 많이 등장합니다."),
        ("전투 도전", 3, "각 보스의 추가 조건까지 지켜야 합니다."),
        ("무도자 전투", 4, "모든 적이 더 강해지고 공격적으로 변합니다."),
    ]
    labels = "\n".join(
        f'<label><input type="checkbox" value="{value}" disabled /><b>{name}</b><span>{desc}</span><strong>+{value}</strong></label>'
        for name, value, desc in choices
    )
    grades = ["3단계 1개", "3단계 1개 + 4단계 1개", "4단계 1개 + 5단계 1개", "5단계 2개", "4단계 1개 + 5단계 2개", "5단계 3개"]
    rows = "\n".join(f'<tr><th scope="row">{i}</th><td>{g}</td></tr>' for i, g in enumerate(grades))
    initial = ("만신전의 무기 첫 단계는 위업 조건이 없습니다." if page.slug == ROUTES[0] else
               "만신전의 무기 진행에는 위업 1개 이상이 필요합니다.")
    return (
        '<section id="sec-feats" class="card section-block">\n'
        + page.head("위업", "사용자 지정 · 위업 보상 계산", '위업을 고르면 퀘스트에 필요한 개수와 전투마다 받을 장비를 확인할 수 있습니다. <a href="#sec-terms">전투 도전 조건 보기</a>', "위업")
        + f'\n<div class="feat-planner" data-route="{page.slug}">\n'
        '<fieldset><legend>위업 선택</legend>\n'
        f'{labels}\n</fieldset>\n'
        '<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="grades-caption"><table class="data-table">\n'
        '<caption id="grades-caption">전투당 보상 · 반복 획득 가능</caption>'
        '<thead><tr><th scope="col">보상 등급</th><th scope="col">장비 단계와 수량</th></tr></thead>\n'
        f'<tbody>{rows}</tbody></table></div>\n'
        f'<div class="feat-result"><output aria-live="polite" aria-atomic="true"><strong>위업 0개 · 합계 +0 · 보상 0등급 → {grades[0]}</strong>{initial}</output>'
        '<button type="button" disabled>선택 해제</button></div>\n'
        '</div>\n<p class="section-lead">번지가 공개한 보상표는 0~5등급입니다. 합계가 5를 넘으면 5등급을 기준으로 표시합니다. '
        '이곳에서 고른 위업은 게임 설정이나 진행 기록에 반영되지 않습니다.</p>\n</section>'
    )


def loot(page, weapons, armor, elements):
    d = page.d
    current = {w["n"]: (w["t"], v) for w in weapons["weapons"] for v in w["v"]
               if v["s"] == "업적의 기념비" and "만신전" in (v.get("src") or "")}
    if set(current) != {x["weapon"] for x in read("encounters").values()}:
        raise ValueError("만신전 무기 목록과 도감의 출시판 대조 필요")
    gear = next(s for s in armor["sets"] if s["src"] == "만신전")
    exotics = {w["n"]: w["v"][0]["h"] for w in weapons["weapons"] if w.get("x")}
    rows = []
    for s, name in zip(d["sections"], d["loot"]["weapons"], strict=True):
        kind, version = current[name]
        pic = page.img(dict(img=f'weapon-{version["h"]}.jpg', alt=name + " 외형", cap=name + " · 만신전 출시판 · 번지"))
        note = " · 획득 보고가 갈려 칼루스도 확인" if s["title"] == "아르고스" else ""
        rows.append(f'<tr><th scope="row"><a href="#{s["id"]}">{s["tab"]}</a></th>'
                    f'<td><div class="drop-preview">{pic}<span><a href="../../weapons/#w={version["h"]}">{escape(name)}</a>{note}</span></div></td>'
                    f'<td>{elements[version["el"]]} · {escape(kind)}</td></tr>')
    rewards = " 또는 ".join(f'<a href="../../weapons/#w={exotics[n]}">{escape(n)}</a>' for n in d["rewards"])
    return (
        '<section id="sec-loot" class="card section-block">\n'
        + page.head("드랍", "전투별 전설 무기와 선택 경이", '첫 획득을 노릴 보스입니다. 이미 얻은 무기는 다른 전투에서도 나올 수 있습니다. 무기 이름을 누르면 해당 출시판의 퍽을 볼 수 있습니다. <a href="#sec-feats">위업 보상 계산</a>', "드랍")
        + '\n<div class="table-wrapper" tabindex="0" role="region" aria-labelledby="loot-caption">\n'
        '<table class="data-table"><caption id="loot-caption">만신전 무기 · 업적의 기념비 출시판</caption>\n'
        '<thead><tr><th scope="col">전투</th><th scope="col">전설 무기</th><th scope="col">속성과 유형</th></tr></thead><tbody>\n'
        + "\n".join(rows) + '\n</tbody></table></div>\n'
        f'<p class="section-lead"><a href="../../{QUEST}/?from=pantheon#sec-terms">만신전의 무기</a> 선택 보상 · {rewards} · '
        f'<a href="../../armor/#s{gear["h"]}">{gear["n"]} 세트</a> · <a href="../../builds/">빌드 목록</a></p>\n'
        '</section>'
    )
