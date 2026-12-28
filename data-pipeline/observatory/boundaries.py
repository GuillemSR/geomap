"""Light, local shapes for the statistical maps, independent of the atlas vector tiles."""

from collections import defaultdict
from math import cos, radians, sin, sqrt

import ijson
import numpy as np
from shapely import make_valid, transform, union_all
from shapely.affinity import affine_transform
from shapely.geometry import MultiPolygon, Polygon, shape

from .territory import REGION

# Lambert azimuthal equal-area, spherical. Displaced islands and cities have
# their own frame so a hit test never lands on another part of the mainland.
FRAMES = {
    "main": [12, 12, 1076, 728],
    "islands": [10, 618, 240, 129],
    "ceuta": [822, 656, 118, 91],
    "melilla": [958, 656, 128, 91],
}
LAT = radians(40)
LON = radians(-3)


def features(path):
    """The municipal GeoJSON can be much larger than its final projected shapes."""
    with path.open("rb") as stream:
        yield from ijson.items(stream, "features.item", use_float=True)


def project(x, y):
    lat, d = np.radians(y), np.radians(x) - LON
    k = np.sqrt(2 / (1 + sin(LAT) * np.sin(lat) + cos(LAT) * np.cos(lat) * np.cos(d)))
    return (
        6371 * k * np.cos(lat) * np.sin(d),
        6371 * k * (sin(LAT) * np.cos(lat) * np.cos(d) - cos(LAT) * np.sin(lat)),
    )


def parts(geom):
    if geom.is_empty:
        return
    if isinstance(geom, Polygon):
        yield geom
    elif hasattr(geom, "geoms"):
        for member in geom.geoms:
            yield from parts(member)


def clean(geom):
    if not geom.is_valid:
        geom = make_valid(geom)
    if isinstance(geom, (Polygon, MultiPolygon)):
        return geom
    return union_all(list(parts(geom)))


def fit(geoms, frame):
    west = min(g.bounds[0] for g in geoms)
    north = min(g.bounds[1] for g in geoms)
    east = max(g.bounds[2] for g in geoms)
    south = max(g.bounds[3] for g in geoms)
    x, y, w, h = frame
    scale = min(w / (east - west), h / (south - north))
    return [
        scale,
        0,
        0,
        scale,
        x + (w - scale * (east + west)) / 2,
        y + (h - scale * (north + south)) / 2,
    ]


def path(geometry, tolerance):
    g = geometry.simplify(tolerance, preserve_topology=True)
    label = max(parts(g), key=lambda p: p.area).representative_point()

    def number(x):
        return f"{x:.2f}".rstrip("0").rstrip(".")

    def ring(coords):
        return "M" + " ".join(number(x) + "," + number(y) for x, y in list(coords)[:-1]) + "Z"

    path = "".join(
        ring(edge.coords) for poly in parts(g) for edge in [poly.exterior, *poly.interiors]
    )
    assert path and len(path) < 500_000
    return [path, [round(v, 2) for v in g.bounds], [round(label.x, 2), round(label.y, 2)]]


def administrative_shapes(rows, scope, matrices):
    """Use IGN's own boundaries at each scale. Generalised towns do not
    form a seamless coverage, so their union would create false enclaves."""
    result = {}
    for row in rows:
        code = str(row["properties"]["NATCODE"])
        region, province = code[2:4], code[4:6]
        if region == "20":  # IGN records territory outside these 19 statistical units.
            continue
        if scope == "P":
            assert REGION[province] == region
        key = scope + (province if scope == "P" else region)
        assert key not in result, key
        zone = {"05": "islands", "18": "ceuta", "19": "melilla"}.get(region, "main")
        geom = clean(transform(clean(shape(row["geometry"])), project, interleaved=False))
        result[key] = affine_transform(geom, matrices[zone])
    return result


def cartography(db, features, catalan, community_shapes, province_shapes):
    available = {k[1:] for k in db.zones if k[0] == "M"}
    shapes = defaultdict(list)
    for row in features:
        code = str(row["properties"]["NATCODE"])[-5:]
        if code in available:
            shapes[code].append(clean(shape(row["geometry"])))
    # Use the same vintage for the Catalan comarca boundaries and their members.
    for row in catalan:
        code = row["properties"]["CODIMUNI"][:5]
        if code in available:
            shapes[code] = [clean(shape(row["geometry"]))]
    missing = available - shapes.keys()
    if len(missing) > 30:
        raise ValueError(f"Faltan límites municipales · {len(missing)}")
    frames = defaultdict(dict)
    for code in sorted(shapes):
        polygons = shapes.pop(code)
        zone = {"35": "islands", "38": "islands", "51": "ceuta", "52": "melilla"}.get(
            code[:2], "main"
        )
        merged = polygons[0] if len(polygons) == 1 else union_all(polygons)
        frames[zone][code] = clean(transform(merged, project, interleaved=False))
    towns = {}
    matrices = {}
    for zone, records in frames.items():
        matrix = fit(records.values(), FRAMES[zone])
        matrices[zone] = matrix
        for code, geometry in records.items():
            towns["M" + code] = affine_transform(geometry, matrix)
        records.clear()
    to_county = defaultdict(list)
    for ident, geom in towns.items():
        zone = db.zones[ident]
        if len(zone) == 3:
            to_county[zone[2]].append(geom)

    def dissolve(groups):
        return {
            key: clean(union_all(values, grid_size=0.005)) for key, values in sorted(groups.items())
        }

    provinces = administrative_shapes(province_shapes, "P", matrices)
    counties = dissolve(to_county)
    regions = administrative_shapes(community_shapes, "A", matrices)
    assert len(provinces) == 52 and len(regions) == 19 and len(counties) == 43
    small = {
        "box": [0, 0, 1100, 760],
        "insets": {k: v for k, v in FRAMES.items() if k != "main"},
        "missing": sorted("M" + p for p in missing),
    }
    for scope, source, tolerance in [
        ("province", provinces, 0.42),
        ("region", regions, 0.48),
        ("county", counties, 0.09),
    ]:
        small[scope] = {area: path(g, tolerance) for area, g in sorted(source.items())}
    db.table("ob-map", small)
    for province in provinces:
        db.table(
            "ob-map-" + province.lower(),
            {
                area: path(g, 0.09)
                for area, g in sorted(towns.items())
                if db.zones[area][1] == province
            },
        )


def world(db):
    """Equal Earth atlas for one clickable statistical layer, without an external tile service."""
    from sources import code, source

    def equal(lon, lat):
        theta = np.arcsin(sqrt(3) / 2 * np.sin(np.radians(lat)))
        a1, a2, a3, a4 = 1.340264, -0.081106, 0.000893, 0.003796
        x = (2 * sqrt(3) * np.radians(lon) * np.cos(theta)) / (
            3 * (a1 + 3 * a2 * theta**2 + 7 * a3 * theta**6 + 9 * a4 * theta**8)
        )
        y = theta * (a1 + a2 * theta**2 + a3 * theta**6 + a4 * theta**8)
        return (580 + 210 * x, 282 - 210 * y)

    records = defaultdict(list)
    for row in features(source("countries.geojson")):
        ident = code(row["properties"])
        if ident == "ATA":
            continue
        shape0 = clean(shape(row["geometry"]))
        projected = clean(transform(shape0, equal, interleaved=False))
        if not projected.is_empty:
            records[ident].append(projected)
    output = {k: path(clean(union_all(g)), 0.24) for k, g in sorted(records.items())}
    assert "ESP" in output and len(output) > 160
    db.table("ob-map-world", {"world": output, "box": [0, 0, 1160, 533]})
