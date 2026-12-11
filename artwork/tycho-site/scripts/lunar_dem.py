"""Read a local window from the PDS SLDEM2015 512 pixels/degree float tile."""

import math
from contextlib import contextmanager
from urllib.request import Request, urlopen

import numpy as np
from rasterio.io import MemoryFile
from rasterio.transform import from_origin


TILE = "sldem2015_512_60s_30s_315_360_float"
IMAGE = "https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/sldem2015/tiles/float_img/sldem2015_512_60s_30s_315_360_float.img"
PRODUCT = "https://pgda.gsfc.nasa.gov/products/54"
GEOGRAPHIC = "+proj=longlat +R=1737400 +type=crs"
PIXELS_PER_DEGREE = 512
TILE_COLUMNS = 45 * PIXELS_PER_DEGREE
TILE_ROWS = 30 * PIXELS_PER_DEGREE
RECORD_BYTES = TILE_COLUMNS * 4


@contextmanager
def open_tycho(seed):
    """Read only rows near the crop, using the dimensions and units in the PDS label."""
    longitude, latitude = seed
    longitude %= 360
    # A 24 km crop with an off-centre anchor fits inside this window,
    # including the summit search and reprojection padding.
    first_row = math.floor((-30 - (latitude + .70)) * PIXELS_PER_DEGREE)
    last_row = math.ceil((-30 - (latitude - .30)) * PIXELS_PER_DEGREE)
    first_col = math.floor((longitude - 1.02 - 315) * PIXELS_PER_DEGREE)
    last_col = math.ceil((longitude + .52 - 315) * PIXELS_PER_DEGREE)
    start, end = first_row * RECORD_BYTES, last_row * RECORD_BYTES - 1
    request = Request(IMAGE, headers={"Range": f"bytes={start}-{end}"})
    with urlopen(request, timeout=60) as response:
        if response.headers.get("Content-Range") != f"bytes {start}-{end}/{TILE_ROWS * RECORD_BYTES}":
            raise ValueError("The SLDEM2015 archive did not return the requested rows")
        headers = response.headers
        rows = np.frombuffer(response.read(end - start + 1), dtype="<f4").reshape(-1, TILE_COLUMNS)
    pixels = rows[:, first_col:last_col] * np.float32(1000)
    if pixels.shape != (last_row - first_row, last_col - first_col):
        raise ValueError("Incomplete SLDEM2015 window")
    if not np.isfinite(pixels).all() or pixels.min() < -6112 or pixels.max() > 2427:
        raise ValueError("SLDEM2015 values do not match the PDS label's elevation range")
    affine = from_origin(315 + first_col / PIXELS_PER_DEGREE - 360,
                         -30 - first_row / PIXELS_PER_DEGREE,
                         1 / PIXELS_PER_DEGREE, 1 / PIXELS_PER_DEGREE)
    with MemoryFile() as window:
        with window.open(driver="GTiff", width=pixels.shape[1], height=pixels.shape[0],
                         count=1, dtype="float32", crs=GEOGRAPHIC, transform=affine) as dataset:
            dataset.write(pixels, 1)
        with window.open() as dataset:
            yield dataset, headers
