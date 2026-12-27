"""Regional guide lines between the published Natural Earth isobaths.

The extra lines are only a reading aid. No depths are attributed to them.
"""

import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter
import shapely as sh
import contourpy


def shelf(land, depths, feature):
    lon = np.linspace(-12.4, -7.5, 1390)
    lat = np.linspace(35.5, 40.1, 1610)
    window = sh.box(lon[0], lat[0], lon[-1], lat[-1])
    sh.prepare(land)
    previous = ~sh.contains_xy(land, lon[None, :], lat[:, None])
    result = []
    for m in (200, 1000, 2000, 3000, 4000, 5000):
        group = [geom.intersection(window) for value, geom in depths if m == value]
        deep = sh.unary_union(group)
        if deep.is_empty:
            continue
        sh.prepare(deep)
        inside = sh.contains_xy(deep, lon[None, :], lat[:, None])
        d1, d2 = distance_transform_edt(previous), distance_transform_edt(~inside)
        z = d1 / np.maximum(d1 + d2, 0.1)
        z = gaussian_filter(z, 3.8)
        interpolator = contourpy.contour_generator(x=lon, y=lat, z=z)
        for level in [0.16, 0.33, 0.51, 0.73] if m == 200 else [0.24, 0.49, 0.74]:
            for points in interpolator.lines(level):
                if len(points) < 35:
                    continue
                curve = sh.LineString(points).simplify(0.001)
                result.append(feature(curve))
        previous = inside
    return result
