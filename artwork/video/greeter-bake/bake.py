#!/usr/bin/env python3
"""Rebuild the native greeter background from its WebKit SVG and Cairo terrain passes."""
import argparse
import bisect
import json
import math
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET

import cairo
import gi

gi.require_foreign("cairo")
gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("Rsvg", "2.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, GLib, Gtk, Rsvg, WebKit2

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path, help="a .webm video or .png still")
parser.add_argument("--time", type=float, default=3.0, help="timestamp in seconds for a PNG")
args = parser.parse_args()
if args.output.suffix.lower() not in {".png", ".webm"} or not math.isfinite(args.time) or not 0 <= args.time < 28.8:
    parser.error("Use a .webm or .png output and a timestamp in [0, 28.8).")

W, H, FPS, UNITS = 2160, 1440, 30, 4
HERE = Path(__file__).resolve().parent
assets = HERE.parent.parent / "tycho-site/assets/terrain"
source = (assets / "tycho-scene.js").read_text().strip()
geometry = ET.fromstring(json.loads(source.removeprefix("window.ApogeeTycho = ").removesuffix(";"))["terrain"])
contours = geometry.find("./defs/g")
pulse_spec = geometry.find(".//image[@class='summit-breath motion-layer']")
pulse_x, pulse_y, pulse_w, pulse_h = (float(pulse_spec.get(name)) for name in ("x", "y", "width", "height"))

def surface():
    return cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)

def draw_strokes(mask):
    for path in contours.iter("path"):
        major = "index" in path.get("class", "").split()
        path.set("fill", "none")
        path.set("stroke", "white" if mask else "#87857C")
        path.set("stroke-width", str(((.43 if major else .22) + (.045 if mask else 0)) / (2 / 3)))
        path.set("stroke-linejoin", "round")
        path.set("stroke-linecap", "round")
        path.set("opacity", "1" if mask else (".79" if major else ".65"))
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 360">' + ET.tostring(contours) + b"</svg>"
    target = surface()
    viewport = Rsvg.Rectangle()
    viewport.width, viewport.height = W, H
    assert Rsvg.Handle.new_from_data(svg).render_document(cairo.Context(target), viewport)
    return target

def clear(context):
    context.set_operator(cairo.OPERATOR_CLEAR)
    context.paint()
    context.set_operator(cairo.OPERATOR_OVER)

def paint(context, source, opacity=1):
    context.set_source_surface(source, 0, 0)
    context.paint_with_alpha(opacity)

def cubic(t, a, b):
    return 3 * (1-t)**2 * t * a + 3 * (1-t) * t*t*b + t**3

def ease(t, x1, y1, x2, y2):
    lo, hi = 0, 1
    for _ in range(15):
        mid = (lo + hi) / 2
        if cubic(mid, x1, x2) < t:
            lo = mid
        else:
            hi = mid
    return cubic((lo + hi) / 2, y1, y2)

def apply_scan(context, elapsed_ms, fronts):
    for front in fronts:
        phase = (elapsed_ms - front["start"]) / front["duration"]
        if phase <= 0:
            continue
        if phase >= 1:
            xys = front["paths"][-1]
        else:
            hi = bisect.bisect_right(front["fractions"], phase)
            low_time, high_time = front["fractions"][hi - 1:hi + 1]
            fraction = (phase - low_time) / (high_time - low_time)
            xys = [a + (b-a) * fraction for a, b in zip(*front["paths"][hi - 1:hi + 1])]
        context.move_to(xys[0] * UNITS, xys[1] * UNITS)
        for x, y in zip(xys[2::2], xys[3::2]):
            context.line_to(x * UNITS, y * UNITS)
        context.close_path()
    context.clip()

base, mask = draw_strokes(False), draw_strokes(True)
pulse = cairo.ImageSurface.create_from_png(str(assets / "tycho-pulse.png"))
# Prepare the two masked color fields from the original source texture.
color_source = cairo.ImageSurface.create_from_png(str(assets / "tycho-color.png"))

def color_field(dx, dy):
    layer = surface()
    context = cairo.Context(layer)
    context.save()
    context.translate((-16 + dx) * UNITS, (-16 + dy) * UNITS)
    context.scale(572 * UNITS / color_source.get_width(), 392 * UNITS / color_source.get_height())
    context.set_source_surface(color_source)
    context.get_source().set_filter(cairo.FILTER_BILINEAR)
    context.paint()
    context.restore()
    context.set_operator(cairo.OPERATOR_DEST_IN)
    context.set_source_surface(mask)
    context.paint()
    return layer

neutral, shifted = color_field(0, 0), color_field(13, -8)
flash, terrain, output = (surface() for _ in range(3))
flash_ctx, terrain_ctx, frame = (cairo.Context(image) for image in (flash, terrain, output))
gradient = cairo.LinearGradient(0, 30 * UNITS, 0, 318 * UNITS)
for offset, alpha in [(0, .04), (.16, .9), (.79, 1), (1, .05)]:
    gradient.add_color_stop_rgba(offset, 1, 1, 1, alpha)
gradient.set_extend(cairo.EXTEND_NONE)

view = WebKit2.WebView()
transparent = Gdk.RGBA()
transparent.parse("rgba(0,0,0,0)")
view.set_background_color(transparent)
window = Gtk.Window()
window.set_decorated(False)
view.set_size_request(W, H)
window.add(view)
window.show_all()
loop = GLib.MainContext.default()

def result(async_start, finish):
    pending = []
    def done(view, value, *unused):
        try:
            pending.append(finish(value))
        except Exception as error:
            pending.append(error)
    async_start(done)
    while not pending:
        loop.iteration(True)
    value = pending[0]
    if isinstance(value, Exception):
        raise value
    return value

def js(source):
    return result(lambda done: view.evaluate_javascript(source, -1, None, None, None, done),
                  lambda value: view.evaluate_javascript_finish(value).to_string())

def snapshot(seconds):
    js(f"bake.vectorFrame({seconds}); true")
    return result(lambda done: view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE,
                  WebKit2.SnapshotOptions.TRANSPARENT_BACKGROUND, None, done), view.get_snapshot_finish)

loaded = []
view.connect("load-changed", lambda _, event: loaded.append(True) if event == WebKit2.LoadEvent.FINISHED else None)
view.load_uri((HERE / "index.html").as_uri())
while not loaded:
    loop.iteration(True)
result(lambda done: view.call_async_javascript_function("await document.fonts.ready; return true;", -1,
       None, None, None, None, done), view.call_async_javascript_function_finish)
meta = json.loads(js("JSON.stringify(bake)"))
def render(seconds, vectors):
    terrain_ctx.set_operator(cairo.OPERATOR_SOURCE)
    paint(terrain_ctx, base)
    terrain_ctx.set_operator(cairo.OPERATOR_OVER)
    # Leave the original pulse speed intact. Fit the extra time between pulses.
    phase = (seconds % (meta["loopSeconds"] / 3)) / 7.5
    opacity = min(1, phase / .09, max(0, (.95 - phase) / (.95 - .72)))
    if opacity > 0:
        clear(flash_ctx)
        size = UNITS * (.015 + (2.05 - .015) * min(1, phase / .95))
        flash_ctx.save()
        flash_ctx.translate(386 * UNITS + pulse_x * size, 244 * UNITS + pulse_y * size)
        flash_ctx.scale(pulse_w * size / pulse.get_width(), pulse_h * size / pulse.get_height())
        paint(flash_ctx, pulse, opacity)
        flash_ctx.restore()
        terrain_ctx.set_source_surface(flash)
        terrain_ctx.mask_surface(mask)
    drift = 1 - abs(2 * (seconds % meta["loopSeconds"]) / meta["loopSeconds"] - 1)
    mix = ease(drift, .42, 0, .58, 1)
    paint(terrain_ctx, neutral, 1 - .73 * mix)
    paint(terrain_ctx, shifted, .9 * mix)
    terrain_ctx.set_operator(cairo.OPERATOR_DEST_IN)
    terrain_ctx.set_source(gradient)
    terrain_ctx.paint()

    frame.set_source_rgb(0, 0, 0)
    frame.paint()
    frame.save()
    if seconds < meta["lockAt"]:
        apply_scan(frame, seconds * 1000, meta["terrainClip"])
    opacity = ease(min(seconds / .5, 1), 0, 0, .58, 1)
    paint(frame, terrain, opacity)
    frame.restore()
    paint(frame, vectors)
    output.flush()
    return output.get_data()


# The six-frame hold matches the first steady frame while the greeter player seeks.
loop_frame = round(meta["loopAt"] * FPS)
end_frame = loop_frame + round(meta["loopSeconds"] * FPS)
held_frames = round(.20 * FPS)
if args.output.suffix.lower() == ".png":
    seconds = args.time if args.time < end_frame / FPS else meta["loopAt"]
    render(seconds, snapshot(seconds))
    output.write_to_png(str(args.output))
else:
    with tempfile.TemporaryDirectory(dir=args.output.parent) as work:
        video = Path(work) / args.output.name
        command = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                   "-f", "rawvideo", "-pixel_format", "bgra", "-video_size", f"{W}x{H}",
                   "-framerate", str(FPS), "-i", "pipe:", "-an", "-c:v", "libvpx",
                   "-deadline", "good", "-cpu-used", "5", "-crf", "16", "-qmin", "16",
                   "-qmax", "16", "-b:v", "0", "-threads", "2", "-g", str(FPS * 60),
                   "-keyint_min", str(FPS * 60), "-auto-alt-ref", "0",
                   "-force_key_frames", f"{meta['loopAt']},{end_frame / FPS}",
                   "-pix_fmt", "yuv420p", str(video)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            with encoder.stdin as stream:
                for i in range(end_frame):
                    seconds = i / FPS
                    pixels = render(seconds, snapshot(seconds))
                    if i == loop_frame:
                        loop_pixels = bytes(pixels)
                    stream.write(pixels)
                for _ in range(held_frames):
                    stream.write(loop_pixels)
            if encoder.wait() != 0:
                raise RuntimeError("FFmpeg could not encode the native greeter")
        video.replace(args.output)
