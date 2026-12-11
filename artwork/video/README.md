# Editable Tycho video artwork

| File | What you can edit | Timing at 30 fps |
| --- | --- | --- |
| [wallpaper.svg](wallpaper.svg) | Elevation curves, indexed contours, corner marks, pulse, two lock-on rings, bearing ticks, crosshair and faceted center marker | 32 seconds, 960 frames. The pulse repeats every 8 seconds and the original acquisition motion every 6.4 seconds. |
| [greeter.svg](greeter.svg) | Background elevation curves, pulse and color washes, opening scan, survey markers, coordinates, rulers and profile | 28.8 seconds, 864 frames. The opening leads to a loop from 3.0 to 28.6 seconds. A 0.2-second hold repeats the loop-entry frame. |

Both files have a 540 × 360 drawing grid and a native output size of 2160 × 1440. Open them directly in a browser for animation or in a vector editor to change paths. Search the XML for `contour-geometry` to find the individual elevation paths. The `data-elevation` attributes identify their heights. Both the visible linework and the pulse mask reference these paths, so editing a curve updates both. Edit the `.terrain-base-lines` rules to change the regular and indexed strokes. Pulse and color textures are embedded PNGs from the original artwork. The greeter SVG embeds IBM Plex Mono and its font notice.

The wallpaper SVG contains the final desktop composition. Its CSS controls the pulse, ring scale and crosshair timing. The greeter SVG combines the separate drawing passes from the production greeter into one editable document. Its script drives the opening scan and coordinate readout in a browser. SVG viewers vary in their support for CSS animation, scripts and embedded fonts.

The **login form, panel rails and main greeter lock-on marker** are live elements layered over the movie at runtime. Edit those in the [greeter HTML](../../greeter/apogee/index.html) and [stylesheet](../../greeter/apogee/styles.css). The [original interactive site](../tycho-site/README.md) preserves the pre-render design and its terrain generators.

## Convert an edited SVG

From the repository root (or `/usr/share/brassmoon` with the optional `brassmoon-artwork` Arch package installed), run the converter with Python 3, Chromium or Google Chrome, and FFmpeg. It opens a temporary browser profile, advances the animation to each frame time and streams the result to the encoder. Use `--chrome /path/to/browser` to select a browser explicitly.

```sh
python3 artwork/video/render.py artwork/video/wallpaper.svg /tmp/tycho-wallpaper.mp4
python3 artwork/video/render.py artwork/video/greeter.svg /tmp/tycho-greeter.webm
python3 artwork/video/render.py artwork/video/wallpaper.svg /tmp/tycho-preview.png --time 8 --size 1080x720
```

MP4 output uses H.264. WebM output uses VP8 and places keyframes at the greeter's loop boundaries when they fall within the exported duration. PNG captures one frame. For a quick conversion test, add `--size 540x360 --seconds 2` to either video command. The default is native resolution and 30 fps. If you change the wallpaper's periods, update `data-duration` to a whole number of both cycles. The greeter player also uses fixed loop points in [background.js](../../greeter/apogee/background.js).

## Rebuild with the original greeter compositor

The production greeter used WebKitGTK for the SVG instrument layer and Cairo/librsvg for the masked terrain. The [recovered bake source](greeter-bake/) provides this route for matching the shipped WebM. Its HTML loads the original scene and textures from [tycho-site](../tycho-site/), while [timeline.js](greeter-bake/timeline.js) controls the scan and [bake.py](greeter-bake/bake.py) composites and encodes the frames. The current bake command outputs the shipped 30 fps format.

On Arch, this route uses Python 3 with `python-gobject` and `python-cairo`, plus GTK 3, `webkit2gtk-4.1`, librsvg and FFmpeg. For a private 2160 × 1440 X11 display, use `xorg-server-xvfb` and `xorg-xauth`.

```sh
GDK_BACKEND=x11 WEBKIT_DISABLE_COMPOSITING_MODE=1 \
  xvfb-run -a -s '-screen 0 2160x1440x24 -nolisten tcp' \
  python3 artwork/video/greeter-bake/bake.py /tmp/tycho-native.webm
```

For a single reference frame, use a PNG output and add `--time 8`. The native compositor takes its inputs from the bake directory and the original Tycho site. Edits made directly to the standalone `greeter.svg` are converted with `render.py`. Text antialiasing, transparency and encoding can differ between the Chromium export and the native WebKit/Cairo render.
