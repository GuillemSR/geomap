"""Rebuild Iberian monthly aggregates from the pinned Bruegel ENTSOG archive.

Source: ENTSOG TP [26-12-2026] https://transparency.entsog.eu/
GeoMap retrieved the Bruegel archive on that date, not the live TP.
See README.md for the source, attribution, scope and use conditions.
"""

import argparse
from collections import defaultdict
import csv
from datetime import date
from decimal import Decimal
import gzip
from pathlib import Path

from sources import ROOT, atomic, digest, encode

COMMIT = "01c488248b7b18a16c6450ec14c62ad76ecf07da"
ARCHIVE = f"https://github.com/greenbruegel/gas-imports/tree/{COMMIT}/raw%20data"
FILES = {
    "2016manual_EU27.csv": "cdd143399a1a42ef024453eb70d5d23c1e5d02ed90caadbdaf94139d5955118c",
    "2017manual_EU27.csv": "0ca5e67e3382fb8f4e35dc468fdf4b8ea88d0ff900b3c6e6b568ad1d413561bf",
    "2018manual_EU27.csv": "ccd06fc3f6ae9088ca414b830555142ded7c1889b5936de3c28b199d2b9529cb",
    "2019manual_EU27.csv": "d528667db7e1308fa36a13b32f4f5fb2fd73c3a81900e40468e71230e5b48440",
    "2020manual_EU27.csv": "5136ee653100e6df88fc39f6ef8c76c2e4b8b078586c19b8581d5bdd5e4b9b24",
    "2021manual_EU27.csv": "93fc4b57c48fa1c71a0ec32a27a2e7b1425c99f47c81a57a6302221285ebb490",
    "2022a_manual_EU27.csv": "ba8eacd1ea5ba67d32b5d942171fe1240b9010c758cf252199b2440ac95efb75",
    "2022b_manual_EU27.csv": "6bfad4269fa78655c317cad68dab2103f2897580d57d05a6acb4b024e491de88",
}
# Contextual links to GEM by facility, not evidence of origin or a title at time of flow.
POINTS = {
    "ITP-00048": ("Almería", "P2055"),
    "ITP-00082": ("Tarifa", "P0453"),
    "LNG-00026": ("Sines", "G100002050000"),
    "LNG-00018": ("Huelva", "G100002053200"),
    "LNG-00022": ("Cartagena", "G100002052600"),
    "LNG-00023": ("Sagunto", "G100002053600"),
    "LNG-00012": ("Barcelona", "G100002052200"),
    "LNG-00013": ("Bilbao", "G100002052400"),
}
COUNTRIES = {"LNG-00026": ("PRT", "PT", "PT-TSO-0001")}
SPAIN = ("ESP", "ES", "ES-TSO-0006")


def aggregate(days):
    # Repeated identical records count once. Reject every conflicting value.
    valid = {d: next(iter(v)) for d, v in days.items() if len(v) == 1}
    return [
        sum(valid.values()) if valid else None,
        len(valid),
        sum(v == 0 for v in valid.values()),
        sum(len(v) > 1 for v in days.values()),
        min(valid, default=None),
        max(valid, default=None),
    ]


def statistics(folder):
    observations = defaultdict(lambda: defaultdict(set))
    for file, sha in FILES.items():
        path = folder / file
        if digest(path) != sha:
            raise ValueError(f"Archivo de Bruegel no reconocido: {path}")
        with path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                key = row["location"]
                if key not in POINTS or row["direction"] != "entry":
                    continue
                _, country, operator = COUNTRIES.get(key, SPAIN)
                if (row["country"], row["operator"], row["label"]) != (
                    country,
                    operator,
                    POINTS[key][0],
                ):
                    raise ValueError(f"Identidad del punto no reconocida: {key}")
                day = date.fromisoformat(row["dates"])
                index = (day.year - 2016) * 12 + day.month - 1
                if not 0 <= index < 87 or not row["values"]:
                    continue
                amount = Decimal(row["values"])
                if not 0 <= amount <= 3_000_000_000 or amount != int(amount):
                    raise ValueError(f"Medida por revisar: {key} {day}")
                observations[key, index][day.day].add(int(amount))
    points = {}
    for key, (name, asset) in POINTS.items():
        country, _, operator = COUNTRIES.get(key, SPAIN)
        points[key] = dict(
            name=name,
            country=country,
            operator=operator,
            asset=asset,
            months=[aggregate(observations[key, i]) for i in range(87)],
        )
    return {"points": points}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    payload = statistics(parser.parse_args().folder)
    out = ROOT / "fixtures/gas-entries.json.gz"
    atomic(out, gzip.compress(encode(payload), mtime=0))
    print(digest(out), out.stat().st_size)
