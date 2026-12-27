"""Small offline PMTiles compiler. The browser requests just the visible tiles."""

import gzip
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from unittest.mock import patch

from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import write

from sources import CACHE, HERE, PUBLIC, encode

CARTO = PUBLIC / "cartography"
WORLD = (-179.9999, -85.05, 179.9999, 85.05)
SINES = (-9.12, 37.73, -8.63, 38.13)


def pack(name, entries, bounds, layers=None):
    CARTO.mkdir(parents=True, exist_ok=True)
    metadata = {"name": name, "format": "pbf" if layers else "webp"}
    if layers:
        metadata["vector_layers"] = [{"id": layer, "fields": {}} for layer in layers]
    header = dict(
        tile_type=TileType.MVT if layers else TileType.WEBP,
        tile_compression=Compression.GZIP if layers else Compression.NONE,
    )
    for k, val in zip(["min_lon_e7", "min_lat_e7", "max_lon_e7", "max_lat_e7"], bounds):
        header[k] = int(val * 10_000_000)
    temp = CACHE / (name + ".pmtiles")
    # pmtiles-py stamps metadata and directories with the current time by default.
    compress = gzip.compress
    with patch("gzip.compress", lambda b: compress(b, mtime=0)), write(temp) as w:
        for index, content in sorted(entries):
            w.write_tile(index, content)
        w.finalize(header, metadata)
    temp.replace(CARTO / temp.name)
    print(
        f"{name} · {len(entries)} teselas, {(CARTO / temp.name).stat().st_size / 1e6:.2f} MB",
        flush=True,
    )


def vector_tiles(name, layers, zmin=0, zmax=5, bounds=WORLD, extent=8192):
    with TemporaryDirectory(dir=CACHE) as tmp:
        tiles = Path(tmp) / "tiles"
        path = Path(tmp) / "input.json"
        path.write_bytes(encode(layers))
        subprocess.run(
            [
                "node",
                "--max-old-space-size=6144",
                HERE / "tile.mjs",
                path,
                tiles,
                str(zmax),
                str(zmin),
                str(extent),
                ",".join(map(str, bounds)),
            ],
            check=True,
        )
        entries = [
            (zxy_to_tileid(*map(int, f.name.split("-"))), f.read_bytes())
            for f in tiles.iterdir()
        ]
        pack(name, entries, bounds, list(layers))


def feature(geom, **props):
    if geom.is_empty:
        raise ValueError("Geometría vacía")
    return dict(type="Feature", properties=props, geometry=geom.__geo_interface__)


def read_json_payload(file):
    # Input is a static JS assignment in the mirror. Parse only the JSON object,
    # never evaluate or import third-party code.
    s = file.read_text()
    return json.JSONDecoder().raw_decode(s[s.index("{") :])[0]
