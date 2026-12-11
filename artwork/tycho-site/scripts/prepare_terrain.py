"""Cache elevation raster windows and generate elevation-indexed path assets."""

import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path

import contourpy
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform
from lunar_dem import (
    GEOGRAPHIC as LUNAR_GEOGRAPHIC,
    IMAGE as LUNAR_IMAGE,
    PRODUCT as LUNAR_PRODUCT,
    TILE as LUNAR_TILE,
    open_tycho,
)


ROOT = Path(__file__).resolve().parents[1]
DESIGN = json.loads((ROOT / "config.js").read_text().split("=", 1)[1].strip().rstrip(";"))
SITES = json.loads((ROOT / "scripts/sites.json").read_text())
SIMPLIFY_METRES = 6
CANVAS_WIDTH, CANVAS_HEIGHT = DESIGN["canvas"]
ANCHOR_X, ANCHOR_Y = DESIGN["anchor"]
BASE_WIDTH = DESIGN["baseWidthMetres"]
SCALE = CANVAS_WIDTH / BASE_WIDTH
INDEX = DESIGN["indexIntervalMetres"]


def project(x, y, source, destination):
    xs, ys = transform(source, destination, [x], [y])
    return xs[0], ys[0]


def bounds_around(east, north, width):
    height = width * CANVAS_HEIGHT / CANVAS_WIDTH
    left = east - ANCHOR_X * width / CANVAS_WIDTH
    top = north + ANCHOR_Y * width / CANVAS_WIDTH
    return [left, top - height, left + width, top]


def read_grid(source, left, top, columns, rows, step, crs):
    affine = from_origin(left, top, step, step)
    with WarpedVRT(source, crs=crs, transform=affine, width=columns, height=rows,
                   resampling=Resampling.bilinear, dtype="float32", nodata=np.nan) as vrt:
        return vrt.read(1), affine


def fetch_tycho(site, cache, provenance):
    longitude, latitude = site["seed"]
    crs = f"+proj=tmerc +lat_0={latitude} +lon_0={longitude} +k=1 +R=1737400 +units=m +type=crs"
    step = 60
    radius = 2100
    columns = 2 * radius // step + 1
    with open_tycho(site["seed"]) as (source, headers):
        summit, affine = read_grid(source, -columns * step / 2, columns * step / 2,
                                   columns, columns, step, crs)
        y, x = np.indices(summit.shape) - columns // 2
        strongest = np.where(np.hypot(x, y) * step <= radius, summit, np.nan)
        row, col = np.unravel_index(np.nanargmax(strongest), summit.shape)
        east, north = affine * (col + .5, row + .5)
        left, bottom, right, top = bounds_around(east, north, DESIGN["defaults"]["width"])
        padding = step * 2
        columns = math.ceil((right - left + 2 * padding) / step)
        rows = math.ceil((top - bottom + 2 * padding) / step)
        pixels, affine = read_grid(source, left - padding, top + padding, columns, rows, step, crs)
        metadata = {
            "provider": "NASA PDS / LRO LOLA and SELENE Kaguya",
            "product": "SLDEM2015",
            "productUrl": LUNAR_PRODUCT,
            "tile": LUNAR_TILE,
            "tileUrl": LUNAR_IMAGE,
            "tileLastModified": headers.get("Last-Modified"),
            "tileETag": headers.get("ETag"),
            "retrievedUtc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "geographicCrs": LUNAR_GEOGRAPHIC,
            "sourcePixelSpacingDegrees": list(source.res),
            "verticalDatum": "1,737.4 km reference sphere",
            "verticalLabel": "LUNAR DATUM",
            "verticalUnits": "metres",
            "gridCrs": crs,
            "gridName": "local lunar transverse Mercator",
            "gridSpacingMetres": step,
            "gridResampling": "bilinear",
            "simplificationMetres": SIMPLIFY_METRES,
            "targetGrid": [east, north]
        }
    cache_window(cache, provenance, pixels, affine, crs, metadata)


def cache_window(cache, provenance, pixels, affine, crs, metadata):
    if not np.isfinite(pixels).all():
        raise ValueError(f"{cache.stem} contains no-data within the requested window")
    temporary = cache.with_suffix(".tmp.tif")
    rows, columns = pixels.shape
    with rasterio.open(temporary, "w", driver="GTiff", width=columns, height=rows, count=1,
                       crs=crs, transform=affine, dtype="float32", nodata=np.nan,
                       compress="deflate", predictor=3) as cropped:
        cropped.write(pixels, 1)
    temporary.replace(cache)
    write(provenance, json.dumps(metadata, indent=2))


def write(path, body):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(body, encoding="utf-8")
    temporary.replace(path)


def simplify(line):
    """Ramer–Douglas–Peucker in canvas units, with a fixed metric tolerance."""
    keep = np.zeros(len(line), dtype=bool)
    spans = [(0, len(line) - 1)]
    keep[[0, -1]] = True
    tolerance = SIMPLIFY_METRES * SCALE
    while spans:
        start, end = spans.pop()
        if end - start < 2:
            continue
        vector = line[end] - line[start]
        points = line[start + 1:end] - line[start]
        length_squared = vector @ vector
        if length_squared:
            t = np.clip((points @ vector) / length_squared, 0, 1)
            points = points - t[:, None] * vector
        distance = np.sum(points * points, axis=1)
        split = int(np.argmax(distance))
        if distance[split] > tolerance ** 2:
            middle = start + split + 1
            keep[middle] = True
            spans.extend([(start, middle), (middle, end)])
    return line[keep]


def svg_path(line):
    closed = np.array_equal(line[0], line[-1])
    points = np.round(line[:-1] if closed else line, 1)
    distinct = np.any(np.diff(points, axis=0) != 0, axis=1)
    points = points[np.r_[True, distinct]]
    if len(points) < (3 if closed else 2):
        return ""
    coords = " ".join(f"{x:g},{y:g}" for x, y in points)
    return f"M{coords}" + ("Z" if closed else "")


def index_label_candidates(line, level, output):
    if len(line) < 14:
        return
    for index in range(6, len(line) - 7, 5):
        x, y = line[index]
        vector = line[index + 6] - line[index - 6]
        length = np.linalg.norm(vector)
        if length < 4:
            continue
        angle = math.degrees(math.atan2(vector[1], vector[0]))
        angle = (angle + 90) % 180 - 90
        if abs(angle) > 65:
            continue
        offset = (line[index] - line[index - 6])
        bend = abs(vector[0] * offset[1] - vector[1] * offset[0]) / length
        if bend < 1.1:
            output.append((x, y, angle, level, bend))


def annotate(candidates, pixels, affine, east, north, width):
    zoom = BASE_WIDTH / width
    labels, sample_points = [], []
    label_slots = [(143, 94), (225, 191), (296, 293), (490, 285),
                   (262, 146), (277, 211), (305, 255), (341, 195),
                   (371, 284), (433, 227), (455, 262), (503, 187),
                   (187, 244), (266, 81), (138, 179), (468, 74)]
    for sx, sy in label_slots:
        choices = []
        for x, y, angle, level, bend in candidates:
            x = ANCHOR_X + (x - ANCHOR_X) * zoom
            y = ANCHOR_Y + (y - ANCHOR_Y) * zoom
            distance = math.hypot(sx - x, sy - y)
            if not (25 < x < 515 and 39 < y < 306):
                continue
            if 308 < x < 461 and 80 < y < 181:
                continue
            if math.hypot(x - ANCHOR_X, y - ANCHOR_Y) < 32:
                continue
            if any(math.hypot(x - lx, y - ly) < (78 if level == lvl else 27)
                   for lx, ly, _, lvl in labels):
                continue
            if distance < 29:
                choices.append((distance + bend * 12, x, y, angle, level))
        if choices:
            _, x, y, angle, level = min(choices)
            labels.append([round(x, 1), round(y, 1), round(angle, 1), level])

    # Fixed ground offsets keep each secondary station on the same DEM cell
    # at every zoom. Snap the sight to the highest cell in its local window.
    offsets_metres = [(-9300, 5250), (-10100, 2300), (-4100, 4200),
                      (-5950, 50), (1850, 6000), (3100, 1150),
                      (-1700, 1650), (1750, 2100), (-1150, -1650),
                      (-1450, 4850), (1800, -1900), (-11200, -1100),
                      (-7400, -1650), (-1600, -3120), (850, -2860),
                      (-5950, 5700)]
    for de, dn in offsets_metres:
        easting, northing = east + de, north + dn
        column, row = map(int, ~affine * (easting, northing))
        radius = round(175 / affine.a)
        window = pixels[row - radius:row + radius + 1, column - radius:column + radius + 1]
        dy, dx = np.unravel_index(np.argmax(window), window.shape)
        row, column = row + dy - radius, column + dx - radius
        easting, northing = affine * (column + 0.5, row + 0.5)
        x = ANCHOR_X + (easting - east) * SCALE * zoom
        y = ANCHOR_Y - (northing - north) * SCALE * zoom
        sample_points.append([round(x, 2), round(y, 2), int(round(float(pixels[row, column])))])
    bounds = bounds_around(east, north, width)
    # West-to-east section through the target. Include its exact cell in
    # addition to the regularly spaced samples so the profile marker agrees.
    fractions = np.unique(np.r_[np.linspace(0, 1, 201), ANCHOR_X / CANVAS_WIDTH])
    profile = []
    for fraction in fractions:
        col, row = map(int, ~affine * (bounds[0] + fraction * width, north))
        profile.append([round(float(fraction), 7), round(float(pixels[row, col]), 2)])
    return {"labels": labels, "samples": sample_points, "bounds": bounds, "profile": profile}


def prepare(site, refresh):
    cache_dir, output_dir = ROOT / "data", ROOT / "assets/terrain"
    cache_dir.mkdir(exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)
    cache = cache_dir / f"{site['id']}.tif"
    provenance = cache.with_suffix(".json")
    if refresh or not (cache.exists() and provenance.exists()):
        fetch_tycho(site, cache, provenance)

    metadata = json.loads(provenance.read_text())
    east, north = metadata.get("targetGrid") or metadata["targetUtm"]
    longitude, latitude = project(east, north, metadata["gridCrs"], metadata.get("geographicCrs", "EPSG:4326"))
    with rasterio.open(cache) as raster:
        pixels, affine = raster.read(1), raster.transform
        expected = bounds_around(east, north, DESIGN["defaults"]["width"])
        if not (raster.bounds.left < expected[0] and raster.bounds.bottom < expected[1]
                and raster.bounds.right > expected[2] and raster.bounds.top > expected[3]):
            raise ValueError("The cached window is too small for this design. Run with --refresh.")
        column, row = map(int, ~affine * (east, north))
        target_elevation = float(pixels[row, column])
    if not np.isfinite(pixels).all():
        raise ValueError(f"{cache} contains missing elevation data")

    x = ANCHOR_X + (affine.c + (np.arange(pixels.shape[1]) + 0.5) * affine.a - east) * SCALE
    y = ANCHOR_Y + (north - affine.f - (np.arange(pixels.shape[0]) + 0.5) * affine.e) * SCALE
    generator = contourpy.contour_generator(x=x, y=y, z=pixels)
    levels, label_candidates = [], []
    step = math.gcd(DESIGN["defaults"]["interval"], INDEX)
    low, high = float(pixels.min()), float(pixels.max())
    for elevation in range(math.ceil(low / step) * step, math.ceil(high), step):
        paths = []
        for line in generator.lines(elevation):
            if len(line) < 2:
                continue
            if elevation % INDEX == 0:
                index_label_candidates(line, elevation, label_candidates)
            path = svg_path(simplify(line))
            if path:
                paths.append(path)
        if paths:
            levels.append([elevation, "".join(paths)])
    width = DESIGN["defaults"]["width"]
    views = {width: annotate(label_candidates, pixels, affine, east, north, width)}
    bounds_key = "boundsProjected" if "targetGrid" in metadata else "boundsUtm"
    for view in views.values():
        view[bounds_key] = view.pop("bounds")
    record = {
        **{key: value for key, value in site.items() if key not in ("tile", "seed")},
        "source": metadata,
        "grid": {"shape": list(pixels.shape), "minimum": round(low, 2),
                 "maximum": round(high, 2), "noDataPixels": 0},
        "target": {"longitude": longitude, "latitude": latitude, "elevation": target_elevation},
        "views": views,
        "levels": levels
    }
    payload = json.dumps(record, ensure_ascii=True, allow_nan=False, separators=(",", ":"))
    write(output_dir / f"{site['id']}.js", f"window.APOGEE_TERRAIN.push({payload});\n")
    print(f"{site['name']}: {len(levels)} levels, {low:.0f}–{high:.0f} m, "
          f"target {target_elevation:.1f} m ({latitude:.5f}, {longitude:.5f}), "
          f"{len(payload):,} bytes", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", choices=[site["id"] for site in SITES])
    parser.add_argument("--refresh", action="store_true", help="Download a fresh lunar raster window")
    args = parser.parse_args()
    for site in SITES:
        if not args.site or args.site == site["id"]:
            prepare(site, args.refresh)

