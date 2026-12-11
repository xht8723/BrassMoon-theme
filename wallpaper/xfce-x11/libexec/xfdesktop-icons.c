#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>
#include <gtk/gtk.h>
#include <gdk/gdkx.h>
#include <X11/Xatom.h>

typedef struct {
    GdkWindow *root;
    Display *display;
    Atom wallpaper_atom;
    Atom adapter_atom;
    Window wallpaper;
    gboolean show_icons_only;
} DesktopPaint;

/* The adapter is passed to xfdesktop alone. Its launchers inherit a normal environment. */
__attribute__((constructor)) static void keep_adapter_local(void) {
    unsetenv("LD_PRELOAD");
}

static gulong *read_property(Display *display, Window window, Atom property,
                            Atom type, unsigned long limit, unsigned long *count) {
    Atom actual_type;
    int format;
    unsigned long remainder;
    unsigned char *bytes = NULL;
    if (XGetWindowProperty(display, window, property, 0, limit, False, type,
                           &actual_type, &format, count, &remainder, &bytes) != Success ||
        actual_type != type || format != 32) {
        if (bytes)
            XFree(bytes);
        return NULL;
    }
    return (gulong *) bytes;
}

static Window root_child(Display *display, Window root, Window window) {
    while (window != None && window != root) {
        Window queried_root, parent, *children = NULL;
        unsigned int count;
        if (!XQueryTree(display, window, &queried_root, &parent, &children, &count))
            return None;
        if (children)
            XFree(children);
        if (parent == root)
            return window;
        window = parent;
    }
    return None;
}

static void refresh_paint(GtkWidget *desktop) {
    DesktopPaint *paint = g_object_get_data(G_OBJECT(desktop), "apogee-desktop-paint");
    if (!paint->root)
        return;

    Window root = gdk_x11_window_get_xid(paint->root);
    GdkDisplay *gdk_display = gtk_widget_get_display(desktop);
    Window desktop_window = gdk_x11_window_get_xid(gtk_widget_get_window(desktop));
    unsigned long count = 0;
    gulong *video = read_property(paint->display, root, paint->wallpaper_atom, XA_CARDINAL, 1, &count);
    paint->wallpaper = video && count == 1 ? video[0] : None;
    if (video)
        XFree(video);

    gboolean transparent = FALSE;
    if (paint->wallpaper != None && gdk_screen_is_composited(gtk_widget_get_screen(desktop))) {
        Window frame = root_child(paint->display, root, desktop_window);
        Window queried_root, parent, *stack = NULL;
        unsigned int windows;
        if (XQueryTree(paint->display, root, &queried_root, &parent, &stack, &windows)) {
            gboolean found_video = FALSE;
            for (unsigned int i = 0; i < windows; ++i) {
                if (stack[i] == frame) {
                    transparent = found_video;
                    break;
                }
                if (stack[i] == paint->wallpaper) {
                    XWindowAttributes attributes;
                    gdk_x11_display_error_trap_push(gdk_display);
                    found_video = XGetWindowAttributes(paint->display, stack[i], &attributes) &&
                                  attributes.map_state == IsViewable;
                    if (gdk_x11_display_error_trap_pop(gdk_display))
                        found_video = FALSE;
                }
            }
            if (stack)
                XFree(stack);
        }
    }

    if (paint->show_icons_only != transparent) {
        paint->show_icons_only = transparent;
        const unsigned long state = transparent ? 2 : 1;
        XChangeProperty(paint->display, desktop_window, paint->adapter_atom, XA_CARDINAL,
                        32, PropModeReplace, (const unsigned char *) &state, 1);
        gtk_widget_queue_draw(desktop);
    }
}

static GdkFilterReturn desktop_root_event(GdkXEvent *event, GdkEvent *unused, gpointer data) {
    (void) unused;
    GtkWidget *desktop = data;
    DesktopPaint *paint = g_object_get_data(G_OBJECT(desktop), "apogee-desktop-paint");
    const XEvent *xevent = event;
    if ((xevent->type == PropertyNotify && xevent->xproperty.atom == paint->wallpaper_atom) ||
        (xevent->type == DestroyNotify && xevent->xdestroywindow.window == paint->wallpaper) ||
        (xevent->type == UnmapNotify && xevent->xunmap.window == paint->wallpaper))
        refresh_paint(desktop);
    return GDK_FILTER_CONTINUE;
}

static void desktop_realized(GtkWidget *desktop, gpointer unused) {
    (void) unused;
    DesktopPaint *paint = g_object_get_data(G_OBJECT(desktop), "apogee-desktop-paint");
    GdkWindow *window = gtk_widget_get_window(desktop);
    paint->root = gdk_screen_get_root_window(gtk_widget_get_screen(desktop));
    paint->display = gdk_x11_display_get_xdisplay(gtk_widget_get_display(desktop));
    paint->wallpaper_atom = XInternAtom(paint->display, "_APOGEE_WALLPAPER_WINDOW", False);
    paint->adapter_atom = XInternAtom(paint->display, "_APOGEE_XFDESKTOP_ADAPTER", False);
    const unsigned long enabled = 1;
    XChangeProperty(paint->display, gdk_x11_window_get_xid(window), paint->adapter_atom, XA_CARDINAL,
                    32, PropModeReplace, (const unsigned char *) &enabled, 1);
    gdk_window_set_events(paint->root,
                          gdk_window_get_events(paint->root) | GDK_PROPERTY_CHANGE_MASK | GDK_SUBSTRUCTURE_MASK);
    gdk_window_add_filter(paint->root, desktop_root_event, desktop);
    refresh_paint(desktop);
}

static gboolean desktop_mapped(GtkWidget *desktop, GdkEvent *event, gpointer unused) {
    (void) event;
    (void) unused;
    refresh_paint(desktop);
    return GDK_EVENT_PROPAGATE;
}

static void desktop_unrealized(GtkWidget *desktop, gpointer unused) {
    (void) unused;
    DesktopPaint *paint = g_object_get_data(G_OBJECT(desktop), "apogee-desktop-paint");
    if (paint->root)
        gdk_window_remove_filter(paint->root, desktop_root_event, desktop);
    paint->root = NULL;
    paint->show_icons_only = FALSE;
}

static void compositor_changed(GtkWidget *desktop, gpointer unused) {
    (void) unused;
    refresh_paint(desktop);
}

static gboolean paint_icons(GtkWidget *desktop, cairo_t *cr, gpointer data) {
    const DesktopPaint *paint = data;
    if (!paint->show_icons_only)
        return FALSE;

    cairo_save(cr);
    cairo_set_operator(cr, CAIRO_OPERATOR_CLEAR);
    cairo_paint(cr);
    cairo_restore(cr);

    /* Use xfdesktop's actual icon widgets and their normal event handling. */
    GList *children = gtk_container_get_children(GTK_CONTAINER(desktop));
    for (GList *item = children; item; item = item->next)
        gtk_container_propagate_draw(GTK_CONTAINER(desktop), GTK_WIDGET(item->data), cr);
    g_list_free(children);
    return TRUE;
}

void gtk_window_set_type_hint(GtkWindow *window, GdkWindowTypeHint hint) {
    void (*real_set_type_hint)(GtkWindow *, GdkWindowTypeHint) =
        dlsym(RTLD_NEXT, "gtk_window_set_type_hint");
    real_set_type_hint(window, hint);

    GtkWidget *desktop = GTK_WIDGET(window);
    if (hint != GDK_WINDOW_TYPE_HINT_DESKTOP ||
        strcmp(G_OBJECT_TYPE_NAME(window), "XfceDesktop") != 0 ||
        !GDK_IS_X11_DISPLAY(gtk_widget_get_display(desktop)) ||
        gtk_widget_get_realized(desktop) ||
        g_object_get_data(G_OBJECT(window), "apogee-desktop-paint"))
        return;

    GdkVisual *visual = gdk_screen_get_rgba_visual(gtk_widget_get_screen(desktop));
    if (!visual)
        return;
    gtk_widget_set_visual(desktop, visual);
    /* The desktop draw handler paints the background, including transparent pixels. */
    gtk_widget_set_app_paintable(desktop, TRUE);

    DesktopPaint *paint = g_new0(DesktopPaint, 1);
    g_object_set_data_full(G_OBJECT(window), "apogee-desktop-paint", paint, g_free);
    g_signal_connect_after(window, "realize", G_CALLBACK(desktop_realized), NULL);
    g_signal_connect_after(window, "map-event", G_CALLBACK(desktop_mapped), NULL);
    g_signal_connect(window, "unrealize", G_CALLBACK(desktop_unrealized), NULL);
    g_signal_connect(window, "composited-changed", G_CALLBACK(compositor_changed), NULL);
    g_signal_connect(window, "draw", G_CALLBACK(paint_icons), paint);
}
