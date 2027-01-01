"""주간 리셋 글과 순환표를 대조한다. 원문·외부 링크는 배포하지 않는다."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

URLS = {
    "kyber": "https://kyberscorner.com/destiny2/weekly-reset/",
    "hub": "https://d2communityhub.com/tools/rotations",
    "atlas": "https://atlas.ryndi.dev/weekly",
}
RAIDS = {
    "Last Wish": "last-wish", "Garden of Salvation": "garden-of-salvation", "Deep Stone Crypt": "deep-stone-crypt",
    "Vault of Glass": "vog", "Vow of the Disciple": "vow-of-the-disciple", "King's Fall": "kings-fall",
    "Root of Nightmares": "root-of-nightmares", "Crota's End": "crotas-end", "Salvation's Edge": "salvations-edge",
}
DUNGEONS = {
    "Shattered Throne": "shattered-throne", "Pit of Heresy": "pit-of-heresy", "Prophecy": "prophecy",
    "Grasp of Avarice": "grasp-of-avarice", "Duality": "duality", "Spire of the Watcher": "spire-of-the-watcher",
    "Ghosts of the Deep": "ghosts-of-the-deep", "Warlord's Ruin": "warlords-ruin", "Vesper's Host": "vespers-host",
    "Sundered Doctrine": "sundered-doctrine",
}
REPRISE = {"Calus": "calus", "Argos": "argos", "Gahlran": "gahlran"}
ENCORE = {"Consecrated Mind": "consecrated-mind", "Morgeth": "morgeth", "Insurrection Prime": "insurrection-prime",
          "Warpriest": "warpriest"}
WEEK = timedelta(days=7)
ANCHOR = datetime(2026, 12, 29, 17, tzinfo=timezone.utc)


def reset(time):
    return ANCHOR + (time - ANCHOR) // WEEK * WEEK


def day(time):
    return time.strftime("%b ") + str(time.day)


class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.blocks = []
        self.hidden = False

    def handle_starttag(self, tag, attrs):
        if tag in ("style", "script"):
            self.hidden = True

    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self.hidden = False

    def handle_data(self, data):
        if not self.hidden:
            self.blocks.append(data)

    def text(self):
        return " ".join(" ".join(self.blocks).split()).replace("’", "'").replace("–", "-")


def between(text, left, right):
    _, found, tail = text.partition(left)
    section, end, _ = tail.partition(right)
    if not found or not end:
        raise ValueError("구간 또는 주차 불일치: " + left)
    return section


def names(text, choices, count):
    matches = sorted(value for name, value in choices.items()
                     if re.search(r"\b" + re.escape(name) + r"\b", text, re.I))
    if len(matches) != count:
        raise ValueError("예상한 활동 수와 다름")
    return matches


def read_groups(raids, dungeons, reprise, encore):
    return (names(raids, RAIDS, 2) + names(dungeons, DUNGEONS, 2) +
            names(reprise, REPRISE, 1) + names(encore, ENCORE, 1))


def parse(site, text, start):
    end = start + WEEK
    if site == "kyber":
        dates = between(text, "Current Week ", " Status")
        for date in (start, end):
            dates = dates.replace(date.strftime("%B "), date.strftime("%b "))
        valid = [f"{day(start)}, {start.year} - {day(end)}, {end.year}"]
        if start.year == end.year:
            valid.append(f"{day(start)} - {day(end)}, {end.year}")
        if start.month == end.month:
            valid.append(f"{day(start)} - {end.day}, {end.year}")
        if dates not in valid:
            raise ValueError("주간 리셋 글의 날짜가 이번 주와 다름")
        bosses = between(text, "This Week's Featured Bosses REPRISE ", " WEEKLY")
        return read_groups(between(text, "FEATURED RAIDS ", " FEATURED DUNGEONS"),
                           between(text, "FEATURED DUNGEONS ", " PORTAL HIGHLIGHTS"),
                           *bosses.split(" ENCORE "))
    if site == "hub":
        section = between(text, f"Tools / {day(start)} to {day(end - timedelta(days=1))} Rotations", " Upcoming Distortions")
        return read_groups(between(section, "Always Featured The Desert Perpetual ", " Next week:"),
                           between(section, "Always Featured Equilibrium ", " Next week:"),
                           between(section, "Featured Reprise ", " Next week:"),
                           between(section, "Featured Encore ", " Featured Reprise "))
    section = between(text, f"Featured this week · {day(start)} - {day(end)} ", " Upcoming rotation")
    return read_groups(between(section, "Raids ", " The Desert Perpetual"),
                       between(section, "Dungeons ", " Equilibrium Venus"),
                       between(section, "Pantheon Reprise ", " Encore "), section.split(" Encore ")[1])


def fetch(site):
    request = Request(URLS[site], headers={"User-Agent": "D2RaidGuides/1.0 (+https://github.com/white-critter/d2-raid-guides)"})
    with urlopen(request, timeout=18) as response:
        parser = VisibleText()
        parser.feed(response.read(2_000_000).decode("utf-8"))
        parser.close()
        return parser.text()


def verify(start, readings):
    # 두 예측표의 일치만으로 현재 주간을 확인 처리하지 않는다.
    bulletin = readings.get("kyber")
    if not bulletin or len(readings) < 2:
        raise ValueError("주간 리셋 글과 순환표를 함께 확인하지 못함")
    agreed = all(row == bulletin for row in readings.values())
    return {"start": start.date().isoformat(), "sources": sorted(readings),
            "status": "matched" if agreed else "conflict", "ids": bulletin if agreed else []}


def atlas_rows(text, start):
    table = between(text, "Week Raids Dungeons Pantheon ", " About this schedule")
    rows = []
    for i in range(1, 13):
        a = start + i * WEEK
        prefix = f"{day(a)} - {day(a + WEEK)} "
        row = table.split(prefix)[1].split(f" {day(a + WEEK)} - ")[0]
        rows.append([a.date().isoformat(), *read_groups(row, row, row, row)])
    return rows


def hub_next(text, start):
    end = start + WEEK - timedelta(days=1)
    section = between(text, f"Tools / {day(start)} to {day(end)} Rotations", " Upcoming Distortions")
    raids = between(section, "Always Featured The Desert Perpetual ", " Upcoming Dungeons")
    dungeons = between(section, "Always Featured Equilibrium ", " Upcoming ")
    bosses = section.split(" Next week: Featured Encore: ")[1].split(" · Featured Reprise: ")
    return read_groups(raids.split(" Next week: ")[1], dungeons.split(" Next week: ")[1], bosses[1], bosses[0])


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--output", type=Path)
    cli.add_argument("--forecast", type=Path, help="교차 검사용으로 다음 12주 자료를 별도 저장")
    args = cli.parse_args()
    start = reset(datetime.now(timezone.utc))
    readings = {}
    with ThreadPoolExecutor(3) as pool:
        jobs = {site: pool.submit(fetch, site) for site in URLS}
        for site, job in jobs.items():
            try:
                readings[site] = parse(site, job.result(), start)
                print(site, *readings[site])
            except (OSError, ValueError, IndexError, TypeError) as error:
                print(site, type(error).__name__, str(error)[:120])
    result = verify(start, readings)
    # 다음 주는 두 순환표가 독립적으로 같은 여섯 활동을 제시할 때만 보정한다.
    # 예측표를 읽지 못해도 이번 주 대조 결과는 게시한다.
    try:
        rows = atlas_rows(jobs["atlas"].result(), start)
        if args.forecast:
            args.forecast.write_text(json.dumps(rows, indent=2), encoding="utf-8")
        if result["status"] == "matched" and {"hub", "atlas"} <= readings.keys():
            upcoming = hub_next(jobs["hub"].result(), start)
            if upcoming == rows[0][1:]:
                result["next"] = upcoming
            else:
                print("다음 주 두 순환표 불일치")
    except (OSError, ValueError, IndexError, TypeError) as error:
        print("예측표 대조 보류", type(error).__name__)
    if reset(datetime.now(timezone.utc)) != start:
        raise ValueError("조회 중 주차가 바뀜")
    output = json.dumps(result, indent=2) + "\n"
    print(output)
    if args.output:
        args.output.write_text(output, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
