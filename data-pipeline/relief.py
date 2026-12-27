"""Hill shading and contours computed from Copernicus elevations in metres."""

import base64
from dataclasses import dataclass
from io import BytesIO
from math import floor, pi, asinh, tan, radians
from functools import cached_property, lru_cache

import contourpy
import numpy as np
from PIL import Image
from pmtiles.tile import zxy_to_tileid
from pyproj import Transformer
from scipy.ndimage import (
    gaussian_filter as blur,
    map_coordinates,
    distance_transform_edt,
)
from shapely import LineString

from sources import source, LOCK
from tiles import feature, vector_tiles, pack, read_json_payload, SINES

IB = (-10.0, 35.65, 4.7, 44.1)
DETAIL = (-9.95, 36.7, -7.2, 39.6)
SIDE = 512
PAD = 24


@lru_cache
def transform(epsg):
    return Transformer.from_crs(4326, epsg, always_xy=True)


@dataclass
class Grid:
    epsg: int
    res: float
    left: float
    top: float
    heights: np.ndarray

    @cached_property
    def bounds(self):
        height, width = self.heights.shape
        tr = Transformer.from_crs(self.epsg, 4326, always_xy=True)
        return tr.transform_bounds(
            self.left,
            self.top - self.res * height,
            self.left + self.res * width,
            self.top,
        )

    def smooth(self, metres):
        scale = max(1, floor(metres / self.res))
        self.step = self.res * scale
        if scale <= 1:
            self.samples = self.heights
        else:
            self.samples = blur(self.heights.astype("f"), scale * 0.45)[
                ::scale, ::scale
            ]

    def project(self, xs, ys):
        h, w = self.samples.shape
        i = (self.top - ys - self.res * 0.5) / self.step
        j = (xs - self.left - self.res * 0.5) / self.step
        edge = np.minimum(np.minimum(i, j), np.minimum(h - i - 1, w - j - 1))
        weight = np.clip(edge * self.step / 3000, 0, 1) / self.res
        return map_coordinates(self.samples, [i, j], order=1, output=np.float32), weight


def load():
    grids = []
    for name in sorted(LOCK):
        if not name.startswith("dem-"):
            continue
        d = read_json_payload(source(name))
        matrix = np.frombuffer(base64.b64decode(d["b64"]), "<i2").reshape(
            d["h"], d["w"]
        )
        assert matrix.max() > 0
        grids.append(Grid(int(name.split("-")[1]), d["res"], d["x0"], d["y1"], matrix))
    return grids


def grid_at(grids, lon, lat):
    coords = {}
    dem = np.zeros((len(lat), len(lon)), dtype="f")
    total = np.zeros_like(dem)
    for grid in grids:
        west, south, east, north = grid.bounds
        if east < lon[0] or west > lon[-1] or north < lat[-1] or south > lat[0]:
            continue
        if grid.epsg not in coords:
            coords[grid.epsg] = transform(grid.epsg).transform(*np.meshgrid(lon, lat))
        data, w = grid.project(*coords[grid.epsg])
        dem += data * w
        total += w
    return dem / np.maximum(total, 0.000001), np.minimum(total * 110, 1)


def tile_at(lon, lat, z):
    return (
        floor((lon + 180) * (2**z) / 360),
        floor((1 - asinh(tan(radians(lat))) / pi) * (2**z) / 2),
    )


def axes(x, y, z):
    n = SIDE * (2**z)
    step = np.arange(-PAD, SIDE + PAD) + 0.5
    return (
        (x * SIDE + step) * 360 / n - 180,
        np.degrees(np.arctan(np.sinh(pi * (1 - 2 * (y * SIDE + step) / n)))),
    )


def illumination(h):
    # Three relief scales preserve the texture of the low Sines peninsula
    # without clipping the steeper slopes farther inland.
    def normals(e, scale):
        north, east = np.gradient(e)
        return (east * 0.78 + north * 0.62) / np.sqrt(
            north * north + east * east + scale * scale
        )

    fine = blur(h, 0.48)
    medium = blur(h, 1.8)
    broad = blur(h, 6)
    strength = blur(abs(fine - medium), 5)
    mixed = (
        normals(fine, 2.8 + 1.6 * strength) * 0.67
        + normals(medium, 3.8 + strength) * 0.23
        + normals(broad, 5 + strength) * 0.1
    )
    bend = np.tanh((fine - medium) / (2 + strength))
    ridges = np.tanh((medium - broad) / (6 + strength * 2))
    return 32 * mixed + 10 * bend + 6 * ridges


def render(grids, x, y, z):
    lon, lat = axes(x, y, z)
    dem, weight = grid_at(grids, lon, lat)
    if not dem.any():
        return None
    shade = illumination(dem)
    edge = np.clip(blur((dem > 0).astype("f"), 0.7) * 1.6, 0, 1)
    alpha = np.clip(weight * 2, 0, 1) * edge
    rgb = shade[:, :, None] * np.array([0.99, 1.0, 1.02], dtype="f") + np.array(
        [48.0, 71.0, 80.0], dtype="f"
    )
    rgba = np.concatenate(
        [np.clip(rgb, 0, 255), (255 * alpha)[:, :, None]], axis=-1
    ).astype("uint8")
    tile = rgba[PAD:-PAD, PAD:-PAD]
    if tile[:, :, 3].max() < 25:
        return None
    # Encode the scientific visualization directly as a WebP tile.
    buf = BytesIO()
    Image.fromarray(tile).save(buf, format="WEBP", quality=86, method=4)
    return buf.getvalue()


def terrain(grids, name, extent, zoom):
    entries = []
    # Send an explicit transparent raster over water. MapLibre leaves a tile
    # pending when a custom protocol resolves to a missing raster.
    empty = BytesIO()
    Image.fromarray(np.zeros((SIDE, SIDE, 4), dtype="uint8")).save(
        empty, format="WEBP", lossless=True
    )
    for z in zoom:
        for grid in grids:
            grid.smooth(30000000 / (SIDE * 2**z))
        x0, y0 = tile_at(extent[0], extent[3], z)
        x1, y1 = tile_at(extent[2], extent[1], z)
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                tile = render(grids, x, y, z)
                entries.append((zxy_to_tileid(z, x, y), tile or empty.getvalue()))
    pack(name, entries, extent)


def isolines(grids):
    for grid in grids:
        grid.smooth(90)
    west, south, east, north = SINES
    lon, lat = np.linspace(west, east, 720), np.linspace(north, south, 720)
    height, _ = grid_at(grids, lon, lat)
    contours = contourpy.contour_generator(x=lon, y=lat, z=blur(height, 0.84))
    result = []
    for m in range(5, int(height.max()), 5):
        for line in contours.lines(m):
            if len(line) < 10:
                continue
            result.append(feature(LineString(line).simplify(0.00012), m=m))
    # Unlabelled coastal guides derived from the distance to the land mask.
    # Kept separate from Natural Earth soundings.
    offshore = distance_transform_edt(height <= 0, sampling=(63, 60))
    sea = contourpy.contour_generator(x=lon, y=lat, z=blur(offshore, 3.8))
    curves = []
    for level in [
        180,
        360,
        600,
        860,
        1200,
        1600,
        2100,
        2800,
        3700,
        4800,
        6100,
        7500,
        9100,
    ]:
        for line in sea.lines(level):
            if len(line) > 35:
                curves.append(feature(LineString(line).simplify(0.00012)))
    vector_tiles("contours", {"height": result, "sea": curves}, 8, 11, SINES)


def build():
    grids = load()
    isolines(grids)
    terrain(grids, "relief", IB, range(4, 9))
    terrain(grids, "litoral", DETAIL, range(9, 10))
