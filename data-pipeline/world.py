"""Tile the Natural Earth 1:50 million relief field in Web Mercator.

The published raster is pre-shaded. Its values are cartographic intensity,
not heights. Derive a neutral layer so it works with all three map styles.
"""

from io import BytesIO

import numpy as np
from PIL import Image
from pmtiles.tile import zxy_to_tileid
from scipy.ndimage import gaussian_filter, map_coordinates

from relief import axes, PAD, SIDE
from sources import source
from tiles import pack, WORLD


def build():
    dx, rx, ry, dy, west, north = np.loadtxt(source("SR_50M.tfw"))
    field = np.asarray(Image.open(source("SR_50M.tif")))
    assert rx == ry == 0 and field.shape == (5400, 10800)
    assert np.isclose(dx, 1 / 30) and np.isclose(dy, -1 / 30)
    assert field[2700, 4500] == 206
    tiles = []
    for z in range(5):
        n = 1 << z
        # The source contains a constant value over the sea and flat land.
        sigma = field.shape[1] / (SIDE * n) * 0.4
        smooth = gaussian_filter(field.astype("f"), sigma, mode=("reflect", "wrap"))
        for x in range(n):
            for y in range(n):
                lon, lat = axes(x, y, z)
                cols = ((lon[PAD:-PAD] - west) / dx) % field.shape[1]
                rows = (lat[PAD:-PAD] - north) / dy
                coords = np.meshgrid(rows, cols, indexing="ij")
                sample = map_coordinates(smooth, coords, order=1, mode="grid-wrap")
                value = sample - 206
                ink = np.where(value > 0, 248, 5)
                opacity = np.minimum(
                    200, np.abs(value) * np.where(value > 0, 1.14, 1.48)
                )
                # Quantization removes sub-perceptual contrast from flat
                # areas and allows efficient lossless coding of the alpha.
                opacity = np.round(opacity / 8) * 8
                tile = np.stack([ink, ink, ink, opacity], axis=2).astype("uint8")
                buffer = BytesIO()
                Image.fromarray(tile).save(
                    buffer, format="WEBP", lossless=True, method=3
                )
                tiles.append((zxy_to_tileid(z, x, y), buffer.getvalue()))
    pack("global", tiles, WORLD)
