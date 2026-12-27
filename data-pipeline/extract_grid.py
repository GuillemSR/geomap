"""Recreate the reviewed ENTSO-E subset without distributing other source data."""

import argparse
from datetime import date, datetime, timedelta
import gzip
import json
from pathlib import Path
import re
import tarfile
from zoneinfo import ZoneInfo

from sources import ROOT, atomic, digest, encode

# https://codeload.github.com/joaopasbento/eupowerdata-feed/tar.gz/{COMMIT}
COMMIT = "010a46557450a03b85a5256590fc9c96d6f88deb"
CHECKSUM = "df24241b5a65b6b89707b42dfe43fb876dfdcd42eecfd26ae90399e6811cd913"
CALENDAR = ZoneInfo("Europe/Brussels")
START, END = date(2022, 1, 1), date(2026, 1, 1)
DAYS = (END - START).days
ARCHIVED = re.compile(
    rf"eupowerdata-feed-{COMMIT}/data/archive/cross-border-flows-(202[2-5]-\d\d-\d\d)\.json"
)


def paired_sample(ab, a, b, start, end):
    hours = (end - start) // 3600
    pair = []
    for origin, target in ((a, b), (b, a)):
        obj = ab.get(origin + "→" + target)
        if not obj or obj.get("license") or obj["period"] != "day_mean":
            return None
        assert obj["from"] == origin and obj["to"] == target
        count = obj["intervals"]
        if count not in (hours, 2 * hours, 4 * hours):
            return None
        minutes = 60 * hours // count
        last = datetime.fromisoformat(obj["data_time"])
        if last.tzinfo is None or last.timestamp() + minutes * 60 != end:
            return None
        mw = obj["latest"]["mw"]
        assert isinstance(mw, int) and mw >= 0
        pair.extend((mw, minutes))
    return pair


def extract(path):
    if digest(path) != CHECKSUM:
        raise ValueError(f"Se necesita el archivo de eupowerdata-feed {COMMIT}")
    days = {}
    links = set()
    with tarfile.open(path, "r|gz") as archive:
        for obj in archive:
            match = ARCHIVED.fullmatch(obj.name)
            if not match:
                continue
            assert obj.isfile() and 0 < obj.size < 2_000_000
            value = json.load(archive.extractfile(obj))
            day = date.fromisoformat(match[1])
            assert day not in days and day.isoformat() == value["date"]
            assert value["source"] == "ENTSO-E Transparency Platform (backfilled)"
            midnight = datetime.combine(day, datetime.min.time(), CALENDAR)
            start, end = (
                int(midnight.timestamp()),
                int((midnight + timedelta(days=1)).timestamp()),
            )
            row = {}
            for key in value["corridors"]:
                if not re.fullmatch("[A-Z]{2}→[A-Z]{2}", key) or "GB" in key:
                    continue
                a, b = key.split("→")
                if a < b:
                    sample = paired_sample(value["corridors"], a, b, start, end)
                    if sample is not None:
                        links.add(a + b)
                        row[a + b] = sample
            days[day] = ((end - start) // 3600, row)
    assert len(days) == DAYS
    values = [days[START + timedelta(days=i)] for i in range(DAYS)]
    return dict(
        start=START.isoformat(),
        hours=[h for h, _ in values],
        links={k: [r.get(k) for _, r in values] for k in sorted(links)},
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    payload = extract(parser.parse_args().archive)
    out = ROOT / "fixtures/electricity.json.gz"
    atomic(out, gzip.compress(encode(payload), mtime=0))
    print(
        digest(out),
        len(payload["links"]),
        {k: len(v) - v.count(None) for k, v in payload["links"].items()},
    )
