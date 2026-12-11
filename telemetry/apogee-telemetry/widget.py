import math
from pathlib import Path
import sys

import cairo
import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_foreign("cairo")
from gi.repository import Gdk, GLib, Gtk

from readings import Readings


WIDTH, HEIGHT = 567, 420
SCALE = 1.5
X, Y = 64, 64
START_ANGLE = -math.pi / 2
FONT = "JetBrainsMono Nerd Font Mono"
GOLD = (0xB9, 0x9A, 0x59)
BATTERY_VALUE_COLOR = (0xA5, 0x8D, 0x5D)
RINGS = (
    ("cpu", 32, 107, (0xE7, 0xCB, 0x90)),
    ("ram", 44, 137, GOLD),
    ("ssd", 56, 167, (0x95, 0x85, 0x67)),
    ("bat", 68, 197, (0x77, 0x63, 0x43)),
)


def use_color(context, color):
    context.set_source_rgb(*(channel / 255 for channel in color))


def label(context, text, size, y):
    context.set_font_size(size)
    context.move_to(350 - context.text_extents(text).x_advance, y)
    context.show_text(text)


def draw_telemetry(context, overlay, values):
    context.save()
    context.set_operator(cairo.OPERATOR_SOURCE)
    context.set_source_surface(overlay, 0, 0)
    context.paint()
    context.set_operator(cairo.OPERATOR_OVER)
    context.scale(SCALE, SCALE)
    context.select_font_face(FONT)
    context.set_line_width(3.5)
    context.set_line_cap(cairo.LINE_CAP_BUTT)

    for metric, radius, baseline, color in RINGS:
        value = values[metric]
        use_color(context, color)
        if value:
            context.new_path()
            context.arc(112, 168, radius, START_ANGLE, START_ANGLE + math.tau * value / 100)
            context.stroke()
        if metric == "bat":
            use_color(context, BATTERY_VALUE_COLOR)
        label(context, "—" if value is None else f"{value}%", 15, baseline)
    use_color(context, GOLD)
    temp = values["temp"]
    label(context, "—" if temp is None else f"{temp}°C", 13, 234)
    context.restore()


class TelemetryWindow(Gtk.Window):
    def __init__(self, screen):
        super().__init__(title="Apogee Telemetry", type=Gtk.WindowType.TOPLEVEL)
        self.set_visual(screen.get_rgba_visual())
        self.set_app_paintable(True)
        self.set_decorated(False)
        self.set_resizable(False)
        self.set_accept_focus(False)
        self.set_focus_on_map(False)
        self.set_type_hint(Gdk.WindowTypeHint.DESKTOP)
        self.set_keep_below(True)
        self.stick()
        self.set_skip_taskbar_hint(True)
        self.set_skip_pager_hint(True)
        self.set_default_size(WIDTH, HEIGHT)
        self.move(X, Y)

        self.overlay = cairo.ImageSurface.create_from_png(str(Path(__file__).with_name("overlay.png")))
        self.values = {}
        self.timer = None

        self.connect("map-event", self.make_click_through)
        self.connect("draw", self.draw_values)
        self.connect("destroy", Gtk.main_quit)

    def make_click_through(self, _widget, _event):
        # On MapNotify the window manager has reparented the client. Applying
        # the shape now lets Xfwm give its undecorated frame the same input shape.
        self.get_window().input_shape_combine_region(cairo.Region(), 0, 0)
        return False

    def draw_values(self, _window, context):
        draw_telemetry(context, self.overlay, self.values)
        return True

    def refresh(self):
        values = self.readings.sample()
        if values != self.values:
            self.values = values
            self.queue_draw()
        return GLib.SOURCE_CONTINUE

    def compositor_changed(self, screen):
        if screen.is_composited():
            if self.timer is None:
                self.readings = Readings()
                self.refresh()
                self.show()
                self.timer = GLib.timeout_add_seconds(1, self.refresh)
        elif self.timer is not None:
            GLib.source_remove(self.timer)
            self.timer = None
            self.hide()


def main():
    GLib.set_prgname("apogee-telemetry")
    initialized, _ = Gtk.init_check(sys.argv)
    if not initialized:
        return 1
    screen = Gdk.Screen.get_default()
    if screen.get_rgba_visual() is None or not screen.get_display().supports_input_shapes():
        print("Apogee Telemetry needs X11 RGBA visuals and input shaping.", file=sys.stderr)
        return 1

    window = TelemetryWindow(screen)
    screen.connect("composited-changed", window.compositor_changed)
    window.compositor_changed(screen)
    Gtk.main()
    return 0


if __name__ == "__main__":
    sys.exit(main())
