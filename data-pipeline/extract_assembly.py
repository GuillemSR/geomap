"""Aggregate a reviewed UN Digital Library file into annual country-pair counts.

Input for local research only. Never copy titles, individual votes or resolution
records into the app. See the attribution and usage note in README.md.
"""

import argparse
from collections import Counter, defaultdict
import csv
import gzip
from itertools import combinations
from pathlib import Path
import re

from sources import ROOT, atomic, digest, encode

ARCHIVE = "https://digitallibrary.un.org/record/4060887"
# 2026_10_15_votes_ga.csv.gz · Dag Hammarskjöld Library, version 6
SHA = "c0103cc12b89fa879b615a92a896bb4e91b369524c7ed7ec22e8574e224db813"
COUNTS = {"2022": 89, "2023": 88, "2024": 95}
FIELDS = ("total_yes", "total_no", "total_abstentions", "total_non_voting", "total_ms")


def tally(a, b):
    # Categories are symmetric. A is an abstention and X is not a recorded vote.
    if "X" in (a, b):
        return 5
    if a == b:
        return {"Y": 0, "N": 1, "A": 3}[a]
    return 4 if "A" in (a, b) else 2


def statistics(path):
    if digest(path) != SHA:
        raise ValueError("Se necesita votes_ga del 15 de octubre de 2026, versión 6.")
    groups = defaultdict(lambda: defaultdict(dict))
    totals = {}
    seen = {}
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as handle:
        for record in csv.DictReader(handle):
            year = record["date"][:4]
            if year not in COUNTS:
                continue
            uid = record["undl_id"]
            symbol = record["resolution"]
            assert uid.isdigit() and symbol.startswith("A/RES/")
            assert seen.setdefault(uid, (record["date"], symbol)) == (
                record["date"],
                symbol,
            )
            official = tuple(float(record[field]) for field in FIELDS)
            assert totals.setdefault(uid, official) == official
            votes = groups[year][uid]
            code = record["ms_code"]
            code = "SDS" if code == "SSD" else code
            assert re.fullmatch("[A-Z]{3}", code) and code not in votes
            assert record["ms_vote"] in {"Y", "N", "A", "X"}
            votes[code] = record["ms_vote"]
    assert len({sym for _, sym in seen.values()}) == sum(COUNTS.values())
    countries = sorted(next(iter(groups["2022"].values())))
    years = {}
    for year, n in COUNTS.items():
        data = groups[year]
        assert len(data) == n
        for uid, votes in data.items():
            assert sorted(votes) == countries and len(votes) == 193
            counts = Counter(votes.values())
            assert (*(counts[x] for x in "YNAX"), 193) == totals[uid]
        result = []
        for a, b in combinations(countries, 2):
            bins = [0] * 6
            for votes in data.values():
                bins[tally(votes[a], votes[b])] += 1
            assert sum(bins) == n
            result.append(bins)
        years[year] = {"total": n, "pairs": result}
    return {"countries": countries, "years": years}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    payload = statistics(parser.parse_args().archive)
    out = ROOT / "fixtures/assembly.json.gz"
    atomic(out, gzip.compress(encode(payload), mtime=0))
    print(digest(out), out.stat().st_size)
