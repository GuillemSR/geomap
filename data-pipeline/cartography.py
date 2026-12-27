"""Natural Earth base map, Sines local plan and Iberian relief."""

import gzip
import sys
import numpy as np
from pyproj import Transformer
import shapely as sh
from shapely.geometry import shape, LineString, Polygon

from sources import LOCK, CACHE, atomic, code, encode, features, source
from tiles import CARTO, SINES, feature, read_json_payload, vector_tiles

IBERIA = sh.box(-11.1, 35, 4.5, 44.5)


def coastline(base):
    # CAOP WKT in this snapshot uses EPSG axis order (lat, lon).
    clip = sh.box(-10, 36.73, -7.76, 39.46)
    districts = []
    with gzip.open(source("freguesias.tsv.gz"), "rt") as src:
        for line in src:
            columns = line.rstrip().split("\t")
            if columns[3] not in (
                "Setúbal",
                "Lisboa",
                "Faro",
                "Beja",
                "Leiria",
                "Santarém",
                "Évora",
                "Portalegre",
            ):
                continue
            g = sh.transform(sh.from_wkt(columns[-1]), lambda a: a[:, ::-1])
            if g.intersects(clip):
                districts.append(sh.make_valid(g).intersection(clip))
    assert districts
    regional = sh.union_all(districts, grid_size=0.000001).intersection(clip)
    pieces = [piece for piece in sh.get_parts(regional) if piece.area > 0.000003]
    regional = sh.MultiPolygon(pieces).simplify(0.00017)
    fixed = base.difference(clip).union(regional)
    return fixed


def earth():
    layers = {
        "land": [],
        "lakes": [],
        "rivers": [],
        "roads": [],
        "urban": [],
        "depth": [],
        "country-lines": [],
        "depth-lines": [],
    }
    for item in features("countries.geojson"):
        region = code(item["properties"])
        geom = shape(item["geometry"])
        if region == "PRT":
            geom = coast = coastline(geom)
        else:
            geom = geom.simplify(0.0008 if region == "ESP" else 0.008)
        layers["land"].append(feature(geom, id=region))
        # Clip linework separately. Using the outline of a clipped polygon
        # draws false straight coastlines on tile edges.
        layers["country-lines"].append(feature(geom.boundary, id=region))
    for k, n in (
        ("lakes", "lakes"),
        ("rivers", "rivers_lake_centerlines"),
        ("roads", "roads"),
        ("urban", "urban_areas"),
    ):
        for item in features(n + ".geojson"):
            p = item["properties"]
            if not item["geometry"]:
                continue
            if k == "roads" and ("Ferry" in p["type"] or p["type"] == "Track"):
                continue
            rank = p.get("scalerank") or 10
            if (
                k == "roads"
                and rank > 4
                and not sh.box(*item["bbox"]).intersects(IBERIA)
            ):
                continue
            geom = shape(item["geometry"])
            inside = geom.intersects(IBERIA)
            if not inside and (k == "urban" or rank > 6):
                continue
            geom = geom.simplify(0.0006 if inside else 0.01, preserve_topology=False)
            if not geom.is_empty:
                layers[k].append(feature(geom, major=rank <= 4))
    local_depths = []
    local_area = sh.box(-12.5, 35.3, -7.4, 40.5)
    for name in sorted(LOCK):
        if not name.startswith("bathymetry_"):
            continue
        for item in features(name):
            geom = shape(item["geometry"])
            if geom.area < 0.006:
                continue
            if geom.intersects(local_area):
                local_depths.append((item["properties"]["depth"], geom))
                reduced = geom.simplify(0.002, preserve_topology=False)
            else:
                reduced = geom.simplify(0.015, preserve_topology=False)
            if not reduced.is_empty:
                layers["depth"].append(feature(reduced, m=item["properties"]["depth"]))
                layers["depth-lines"].append(
                    feature(reduced.boundary, m=item["properties"]["depth"])
                )
    layers["depth"].sort(key=lambda f: f["properties"]["m"])
    from shelf import shelf

    layers["shelf"] = shelf(coast, local_depths, feature)
    print({k: len(v) for k, v in layers.items()}, flush=True)
    vector_tiles("earth", layers, 0, 5, extent=16384)


def local():
    # Publish a separate ODbL database for the city. No Microsoft outlines,
    # house numbers, personal details, other databases or original JS payloads.
    layers = {"buildings": [], "streets": [], "waterways": [], "surface": []}
    projection = Transformer.from_crs(3763, 4326, always_xy=True)

    def convert(points):
        vertices = np.asarray(points, dtype=float).reshape(-1, 2) / 10 + [
            -132000,
            -312000,
        ]
        return np.round(np.stack(projection.transform(*vertices.T), axis=-1), 6)

    for name in sorted(LOCK):
        if not name.startswith("osm-"):
            continue
        payload = read_json_payload(source(name))
        for record in payload.get("b", []):
            if record["i"].split("/")[0] not in ("area", "way", "relation"):
                continue
            pts = convert(record["r"])
            if len(pts) >= 3:
                poly = Polygon(pts).buffer(0)
                if poly.area > 0:
                    layers["buildings"].append(feature(poly.simplify(0.000008)))
        for r in payload.get("r", []):
            if r["c"] == 2:
                continue
            layers["streets"].append(
                feature(LineString(convert(r["p"])), tier=r["c"], width=r["w"])
            )
        for r in payload.get("l", []):
            layers["waterways"].append(feature(LineString(convert(r["p"]))))
        for r in payload.get("g", []):
            pts = convert(r["r"])
            if len(pts) >= 3 and r["k"]:
                poly = Polygon(pts).buffer(0)
                if poly.area > 0:
                    layers["surface"].append(feature(poly))
    assert len(layers["buildings"]) > 300 and len(layers["streets"]) > 200
    print({k: len(v) for k, v in layers.items()}, flush=True)
    vector_tiles("sines-osm", layers, 9, 13, SINES, 4096)


def credits():
    towns = read_json_payload(source("sines-toponym.js"))["loc"]
    town = next(item for item in towns if item[0] == "Sines")
    xy = Transformer.from_crs(3763, 4326, always_xy=True).transform(*town[-2:])
    if not np.allclose(xy, [-8.868969, 37.956546], rtol=0, atol=1e-6):
        raise ValueError("Revisar el topónimo de Sines en lib/data.ts")
    archive = {
        k: v
        for k, v in LOCK.items()
        if k.startswith(("osm-", "dem-", "bathymetry_"))
        or k
        in (
            "SR_50M.tfw",
            "SR_50M.tif",
            "sines-toponym.js",
            "countries.geojson",
            "roads.geojson",
            "rivers_lake_centerlines.geojson",
            "urban_areas.geojson",
            "lakes.geojson",
            "freguesias.tsv.gz",
            "populated_places.geojson",
        )
    }
    atomic(CARTO / "sources.json", encode(archive))


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    targets = sys.argv[1:] or ["earth", "sines", "relief", "global"]
    if "earth" in targets:
        earth()
    if "sines" in targets:
        local()
    if "global" in targets:
        import world

        world.build()
    if "relief" in targets:
        from relief import build

        build()
    credits()
