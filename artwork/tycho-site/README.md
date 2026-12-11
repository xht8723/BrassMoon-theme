# Apogee · Tycho Central Peak

Open `index.html` locally. The approved scene covers 18 × 12 km with 50 m contours and 100 m index lines. Its gold and red field uses seed 1457. A warm brightness wave spreads from the measured summit every 7.5 seconds. Smooth seeded noise makes the front reach farther along some slopes and lag along others. It follows the contour strokes and fades toward the map edges. Fourteen index labels give measured elevations along the slopes. The color drift, contour breathing, marker acquisition and panel rails follow the system motion preference.

Escape skips the opening scan. Edit the username and press Enter to play the Authorized sequence. The key field is a visual placeholder. Replay greeter restarts the sequence from the simulated desktop. The installed LightDM edition is in [greeter](../../greeter/).

## Terrain and artwork

The 60 m lunar grid is a local projection of SLDEM2015, the combined LOLA and Kaguya terrain model. Elevations are measured relative to the 1,737.4 km lunar reference sphere. The sampled summit, survey sights and west–east profile all come from the same grid. Acquisition and projection metadata are in [data/tycho.json](data/tycho.json). [NASA dataset documentation](https://pgda.gsfc.nasa.gov/products/54)

The shipped scene and both PNG textures are ready to use offline. To rebuild the artwork from the included DEM in a development checkout, run these commands from the project root with Python 3.12, Node.js and npm available.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/prepare_terrain.py --site tycho
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/build-art.cjs
```

The first script writes the measured contours to `assets/terrain/tycho.js`. The second computes the Voronoi color texture and builds the vector scene once. The login screen loads the finished assets directly. Both fonts and their licenses are bundled under `assets/fonts/`.
