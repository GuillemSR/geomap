"""Immutable statistical inputs, calendars, territorial keys and compact table encoder."""

import csv
import gzip
import io
import json
import math
import re
from collections import defaultdict
from functools import lru_cache
from http.client import IncompleteRead
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

from sources import CACHE, PUBLIC, atomic, digest, encode

HERE = Path(__file__).resolve().parent
PARENT = "c1f112539296"
BASE = PUBLIC / "editions" / PARENT
STORE = CACHE / "observatory"
VINTAGE = "2026-12-27"
START = 1990
EU = {
    "AUT",
    "BEL",
    "BGR",
    "HRV",
    "CYP",
    "CZE",
    "DNK",
    "EST",
    "FIN",
    "FRA",
    "DEU",
    "GRC",
    "HUN",
    "IRL",
    "ITA",
    "LVA",
    "LTU",
    "LUX",
    "MLT",
    "NLD",
    "POL",
    "PRT",
    "ROU",
    "SVK",
    "SVN",
    "ESP",
    "SWE",
}
AGGREGATES = {"WLD": "Mundo", "EU27": "Unión Europea · 27"}
TOPICS = {
    "accounts": "Cuentas nacionales",
    "work": "Empleo y salarios",
    "prices": "Precios",
    "tax": "Fiscalidad",
    "public": "Sector público",
    "people": "Población",
    "living": "Bienestar y renta",
    "homes": "Vivienda",
    "banks": "Crédito y banca",
    "energy": "Energía",
    "climate": "Medio ambiente",
    "external": "Sector exterior",
}
FLAGS = {
    "p": "Provisional",
    "e": "Estimación",
    "b": "Ruptura de serie",
    "d": "Definición distinta",
    "u": "Fiabilidad reducida",
    "i": "Cálculo de GeoMap",
    "r": "Revisado",
    "s": "Estimación de Eurostat",
    "n": "Cobertura parcial",
    "t": "Tendencia",
    "a": "Avance",
    "y": "Año de referencia distinto",
    "m": "Dato imputado por la fuente",
}
ALIASES = {
    "EL": "GRC",
    "UK": "GBR",
    "XK": "KOS",
    "XKX": "KOS",
    "UVK": "KOS",
    "SSD": "SDS",
    "EU27_2020": "EU27",
    "KO": "KOS",
}
PATTERNS = {
    k: re.compile(r"(?:19\d\d|20\d\d)" + v)
    for k, v in {"A": "", "M": r"-(?:0[1-9]|1[0-2])", "Q": r"-Q[1-4]"}.items()
}


@lru_cache(maxsize=2048)
def iso(value):
    key = value.strip().upper()
    if key in ALIASES:
        return ALIASES[key]
    if len(key) == 2:
        import pycountry

        record = pycountry.countries.get(alpha_2=key)
        if record:
            return ALIASES.get(record.alpha_3, record.alpha_3)
    return key


def level(area):
    if area in AGGREGATES:
        return "aggregate"
    if re.fullmatch("[A-Z]{3}", area):
        return "world"
    if re.fullmatch(r"M\d{5}", area):
        return "town"
    assert re.fullmatch(r"[APC]\d{2}", area), area
    return {"A": "region", "P": "province", "C": "county"}[area[0]]


def regular(period, freq="A"):
    return bool(PATTERNS[freq].fullmatch(str(period)))


def year_before(period):
    return str(int(period[:4]) - 1) + period[4:]


def all_periods(first, last, freq):
    assert regular(first, freq) and regular(last, freq) and first <= last
    suffixes = {
        "A": [""],
        "Q": ["-Q" + str(i) for i in range(1, 5)],
        "M": [f"-{i:02}" for i in range(1, 13)],
    }[freq]
    return [
        p
        for y in range(int(first[:4]), int(last[:4]) + 1)
        for suffix in suffixes
        if first <= (p := str(y) + suffix) <= last
    ]


def validate_pin(key, pin):
    if (
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", key)
        or ".." in key
        or set(pin) != {"url", "sha256", "bytes"}
        or not re.fullmatch("[a-f0-9]{64}", pin["sha256"])
        or type(pin["bytes"]) is not int
        or not 1 <= pin["bytes"] <= 500_000_000
    ):
        raise ValueError(f"Archivo de entrada no válido · {key}")
    url = urlsplit(pin["url"])
    patterns = {
        "raw.githubusercontent.com": r"/[\w.-]+/[\w.-]+/[a-f0-9]{40}/.+",
        "codeload.github.com": r"/[\w.-]+/[\w.-]+/(?:tar\.gz|zip)/[a-f0-9]{40}",
    }
    if (
        url.scheme != "https"
        or url.netloc not in patterns
        or url.fragment
        or url.query
        or not re.fullmatch(patterns[url.netloc], url.path)
        or ".." in unquote(url.path).split("/")
        or "\\" in unquote(url.path)
    ):
        raise ValueError(f"Dirección sin fijar · {key}")


def load_pins():
    pins = json.loads((HERE / "inputs.lock.json").read_bytes())
    for name, pin in pins.items():
        validate_pin(name, pin)
    return pins


def rounded(value):
    if value == int(value) and abs(value) < 2**53:
        return int(value)
    return float(f"{value:.13g}")


class Series:
    """A missing value never enters the sparse builder or participates in sums."""

    def __init__(self, meta):
        self.meta = meta
        self.rows = defaultdict(dict)
        self.flags = defaultdict(dict)

    def put(self, area, period, value, flag=""):
        if value is None or value == "":
            return
        period = str(period)
        key = self.meta["id"]
        assert regular(period, self.meta["freq"]), (key, period)
        assert period[:4] <= VINTAGE[:4], (key, period)
        if self.meta["freq"] == "M":
            assert period <= VINTAGE[:7], (key, period)
        if self.meta["freq"] == "Q":
            assert period <= VINTAGE[:4] + "-Q" + str((int(VINTAGE[5:7]) - 1) // 3 + 1), (
                key,
                period,
            )
        assert isinstance(area, str) and level(area)
        assert set(flag) <= FLAGS.keys(), (key, area, period, flag)
        assert period not in self.rows[area], (
            key,
            area,
            period,
            self.rows[area].get(period),
            value,
        )
        assert not isinstance(value, bool)
        n = float(value)
        assert math.isfinite(n), (key, area, period, n)
        self.rows[area][period] = rounded(n)
        if flag:
            self.flags[area][period] = "".join(sorted(set(flag)))

    def finish(self, summaries):
        key = self.meta["id"]
        assert self.rows and all(self.rows.values()), key
        first = min(min(r) for r in self.rows.values())
        last = max(max(r) for r in self.rows.values())
        periods = all_periods(first, last, self.meta["freq"])
        ranges = defaultdict(list)
        records = {}
        flags = {}
        for area, row in sorted(self.rows.items()):
            tail = max(row)
            before = year_before(tail)
            ranges[level(area)].append((min(row), tail))
            records[area] = [row.get(p) for p in periods]
            notes = self.flags.get(area, {})
            if notes:
                flags[area] = dict(sorted(notes.items()))
            breaks = set(self.meta.get("breaks", [])) | {p for p, v in notes.items() if "b" in v}
            previous = None if any(before < p <= tail for p in breaks) else row.get(before)
            summaries[area][key] = [tail, row[tail], previous] + (
                [notes[tail]] if tail in notes else []
            )
        self.meta.update(
            first=first,
            last=last,
            count=sum(map(len, self.rows.values())),
            ranges={
                k: [len(rows), min(row[0] for row in rows), max(row[1] for row in rows)]
                for k, rows in sorted(ranges.items())
            },
        )
        data = {"periods": periods, "values": records}
        if flags:
            data["flags"] = flags
        return data


def fetch_input(url, file, size):
    """Retry transient transfer failures, never relax the size or content pin."""
    for attempt in range(4):
        try:
            with urlopen(url, timeout=150) as src, file.open("wb") as stream:
                remaining = size
                while chunk := src.read(min(remaining + 1, 1024 * 1024)):
                    remaining -= len(chunk)
                    if remaining < 0:
                        raise ValueError(f"Tamaño superior al de la fuente · {file.name}")
                    stream.write(chunk)
                if remaining:
                    raise IncompleteRead(b"", remaining)
            return
        except (URLError, IncompleteRead, ConnectionError, TimeoutError) as error:
            if isinstance(error, HTTPError):
                error.close()
                if error.code not in {408, 429, 500, 502, 503, 504}:
                    raise
            if attempt == 3:
                raise
            sleep(2**attempt)


class Archive:
    def __init__(self, dest, pins, store=STORE):
        self.root = dest
        self.store = store
        self.pins = pins
        self.read = set()
        self.items = {}
        self.zones = {}
        self.sources = {}
        self.tables = set()
        self.pyramids = {}
        self.audit = []
        base = json.loads((BASE / "manifest.json").read_bytes())
        assert digest(BASE / "catalogue.bin") == base["files"]["catalogue"]
        registry = json.loads(gzip.decompress((BASE / "catalogue.bin").read_bytes()))["countries"]
        self.atlas_countries = registry
        self.countries = {k: v["name"] for k, v in registry.items()}
        self.countries.update(
            {
                "CHI": "Islas del Canal",
                "SDS": "Sudán del Sur",
                "KOS": "Kosovo",
                "BES": "Bonaire, San Eustaquio y Saba",
                "MTQ": "Martinica",
                "REU": "Reunión",
                "GLP": "Guadalupe",
                "MYT": "Mayotte",
            }
        )

    def ensure(self, key):
        pin = self.pins[key]
        validate_pin(key, pin)
        path = self.store / key
        if not path.exists():
            self.store.mkdir(parents=True, exist_ok=True)
            print("Descargando", key, flush=True)
            with NamedTemporaryFile(dir=self.store, delete=False) as f:
                tmp = Path(f.name)
            try:
                fetch_input(pin["url"], tmp, pin["bytes"])
                if tmp.stat().st_size != pin["bytes"] or digest(tmp) != pin["sha256"]:
                    raise ValueError("La copia no coincide con la fuente registrada · " + key)
                tmp.replace(path)
            finally:
                tmp.unlink(missing_ok=True)
        if (
            path.is_symlink()
            or path.stat().st_size != pin["bytes"]
            or digest(path) != pin["sha256"]
        ):
            raise ValueError("Ha cambiado el archivo de entrada · " + key)
        return path

    def raw(self, key):
        if key in self.read:
            return self.store / key
        path = self.ensure(key)
        self.read.add(key)
        return path

    def json(self, key):
        return json.loads(self.raw(key).read_bytes())

    def csv(self, key, delimiter=","):
        src = self.raw(key)
        with (gzip.open if key.endswith(".gz") else open)(
            src, "rt", encoding="utf-8-sig", newline=""
        ) as stream:
            yield from csv.DictReader(stream, delimiter=delimiter)

    def source(self, key, provider, title, edition, url, credit, inputs):
        assert key not in self.sources and inputs and set(inputs) <= self.pins.keys(), (
            key,
            set(inputs) - self.pins.keys(),
        )
        assert url.startswith("https://")
        self.sources[key] = {
            "provider": provider,
            "title": title,
            "edition": edition,
            "url": url,
            "credit": credit,
            "inputs": inputs,
        }
        return key

    def series(
        self,
        key,
        topic,
        title,
        unit,
        source,
        code,
        note,
        *,
        freq="A",
        digits=2,
        change=None,
        **extra,
    ):
        assert re.fullmatch("[a-z][a-z0-9-]{1,39}", key) and key not in self.items, key
        assert topic in TOPICS and source in self.sources and freq in PATTERNS, key
        change = change or ("pp" if unit.startswith("%") else "relative")
        assert change in ("pp", "absolute", "relative")
        meta = {
            "id": key,
            "topic": topic,
            "title": title,
            "unit": unit,
            "source": source,
            "code": code,
            "note": note,
            "freq": freq,
            "digits": digits,
            "change": change,
        }
        for k, v in extra.items():
            assert k in ("short", "url", "group", "inputs", "origin", "breaks"), k
            if v is not None:
                meta[k] = v
        self.items[key] = item = Series(meta)
        return item

    def table(self, key, content):
        assert key not in self.tables and key.startswith("ob-")
        self.tables.add(key)
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode="wb", mtime=0, compresslevel=7) as file:
            file.write(encode(content))
        atomic(self.root / (key + ".bin"), buf.getvalue())

    def finish(self):
        summaries = defaultdict(dict)
        town_ids = {k: v for k, v in sorted(self.zones.items()) if level(k) == "town"}
        zones = {k: v for k, v in sorted(self.zones.items()) if level(k) != "town"}
        indicators = []
        for key, item in self.items.items():
            data = item.finish(summaries)
            self.table("ob-s-" + key, data)
            indicators.append(item.meta)
        assert summaries.keys() <= self.zones.keys() | self.countries.keys() | AGGREGATES.keys()
        world = {k: v for k, v in sorted(self.countries.items()) if k in summaries}
        assert EU <= world.keys()
        self.table("ob-towns", town_ids)
        for kind, is_town in (("town", True), ("country", False)):
            self.table(
                "ob-latest-" + kind,
                {k: summaries[k] for k in sorted(summaries) if (k in town_ids) == is_town},
            )
        totals = {
            "observations": sum(i["count"] for i in indicators),
            "countries": len(world),
            "towns": len(town_ids),
            "levels": {
                kind: sum(level(k) == kind for k in self.zones)
                for kind in ("region", "province", "town", "county")
            },
        }
        self.table(
            "ob-catalog",
            {
                "version": "6.0",
                "vintage": VINTAGE,
                "parent": PARENT,
                "topics": TOPICS,
                "flags": FLAGS,
                "eu": sorted(EU),
                "areas": world,
                "aggregates": AGGREGATES,
                "zones": zones,
                "sources": self.sources,
                "audit": self.audit,
                "pins": {k: self.pins[k] for k in sorted(self.read)},
                "indicators": indicators,
                "pyramids": self.pyramids,
                "totals": totals,
            },
        )
        return sorted(self.tables)
