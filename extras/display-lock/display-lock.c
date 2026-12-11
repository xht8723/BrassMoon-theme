/* Lock at 20 minutes of input idle time, or when Xorg turns the display off. */
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdint.h>
#include <string.h>
#include <sys/file.h>
#include <unistd.h>
#include <gio/gio.h>
#include <X11/Xlib.h>
#include <X11/extensions/dpms.h>
#include <X11/extensions/dpmsproto.h>
#include <X11/extensions/record.h>
#include <X11/extensions/scrnsaver.h>
#include <X11/extensions/sync.h>

static gboolean force_off;

static uint16_t wire16(const unsigned char *p, Bool swapped)
{
    uint16_t value;
    memcpy(&value, p, sizeof value);
    return swapped ? GUINT16_SWAP_LE_BE(value) : value;
}

/* The server filters this stream to DPMS configuration and force-level
 * requests. A direct Off followed by a quick wake must still request a lock. */
static void power_request(XPointer unused, XRecordInterceptData *data)
{
    (void)unused;
    if (data->category == XRecordFromClient) {
        const unsigned char *p = data->data;
        size_t bytes = data->data_len * 4;
        while (bytes >= 4) {
            size_t len = (size_t)wire16(p + 2, data->client_swapped) * 4;
            if (len < 4 || len > bytes) break;
            if (p[1] == X_DPMSForceLevel && len == sz_xDPMSForceLevelReq &&
                wire16(p + 4, data->client_swapped) == DPMSModeOff)
                force_off = TRUE;
            bytes -= len;
            p += len;
        }
    }
    XRecordFreeData(data);
}

static gboolean watch_power_requests(Display *control, Display *stream)
{
    int opcode, event, error, major, minor;
    if (!XQueryExtension(control, "DPMS", &opcode, &event, &error) ||
        !XRecordQueryVersion(control, &major, &minor)) return FALSE;
    XRecordRange *range = XRecordAllocRange();
    if (!range) return FALSE;
    range->ext_requests.ext_major.first = range->ext_requests.ext_major.last = opcode;
    range->ext_requests.ext_minor.first = X_DPMSSetTimeouts;
    range->ext_requests.ext_minor.last = X_DPMSForceLevel;
    XRecordClientSpec clients = XRecordAllClients;
    XRecordContext ctx = XRecordCreateContext(control, 0, &clients, 1, &range, 1);
    XFree(range);
    XSync(control, False);
    return ctx && XRecordEnableContextAsync(stream, ctx, power_request, NULL);
}

static gboolean lock_session(void)
{
    g_autoptr(GError) error = NULL;
    g_autoptr(GDBusConnection) bus = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, &error);
    if (bus) {
        g_autoptr(GVariant) reply = g_dbus_connection_call_sync(bus,
            "org.xfce.ScreenSaver", "/org/xfce/ScreenSaver", "org.xfce.ScreenSaver",
            "Lock", NULL, G_VARIANT_TYPE_UNIT, G_DBUS_CALL_FLAGS_NONE, 5000, NULL, &error);
        if (reply) {
            g_autoptr(GVariant) state = g_dbus_connection_call_sync(bus,
                "org.xfce.ScreenSaver", "/org/xfce/ScreenSaver", "org.xfce.ScreenSaver",
                "GetActive", NULL, G_VARIANT_TYPE("(b)"), G_DBUS_CALL_FLAGS_NONE, 5000, NULL, &error);
            gboolean active = FALSE;
            if (state) g_variant_get(state, "(b)", &active);
            if (active) return TRUE;
        }
    }
    g_warning("Xfce screen lock failed: %s", error ? error->message : "locker inactive");
    return FALSE;
}

/* Xorg 21.1 emits a screen-saver event on the first blank and on wake.
 * During an already-blank screen it can advance to Off silently. Wake once
 * at the X server's idle deadline and check the actual level before locking. */
static int next_check(Display *d, Window root, CARD16 level)
{
    XScreenSaverInfo info;
    CARD16 standby, suspend, off;
    if (!XScreenSaverQueryInfo(d, root, &info) ||
        !DPMSGetTimeouts(d, &standby, &suspend, &off)) return 1000;
    if (!off || (level == DPMSModeOn && info.state != ScreenSaverOn))
        return -1;
    const gint64 left = (gint64)off * 1000 - (gint64)info.idle;
    if (left > 0) return (int)left;
    /* The server's own timer can run just after ours, or be inhibited. */
    return left > -1000 ? 100 : 1000;
}

/* Xorg's IDLETIME needs a reset alarm after each deadline. Comparisons
 * also cover input that arrives between delivery of the event and rearming. */
#define IDLE_LOCK_MS (20 * 60 * 1000)

static void set_idle_condition(XSyncAlarmAttributes *attr, gboolean waiting_for_idle, int deadline)
{
    attr->trigger.test_type = waiting_for_idle ? XSyncPositiveComparison : XSyncNegativeComparison;
    XSyncIntToValue(&attr->trigger.wait_value, waiting_for_idle ? deadline : deadline - 1);
}

static XSyncAlarm watch_idle(Display *d, int *event_base, int deadline)
{
    int error, major, minor, count;
    if (!XSyncQueryExtension(d, event_base, &error) || !XSyncInitialize(d, &major, &minor))
        return None;
    XSyncSystemCounter *counters = XSyncListSystemCounters(d, &count);
    XSyncAlarm alarm = None;
    for (int i = 0; counters && i < count; ++i) {
        if (strcmp(counters[i].name, "IDLETIME") != 0) continue;
        XSyncAlarmAttributes attr = {0};
        attr.trigger.counter = counters[i].counter;
        attr.trigger.value_type = XSyncAbsolute;
        set_idle_condition(&attr, TRUE, deadline);
        XSyncIntToValue(&attr.delta, 0);
        attr.events = True;
        alarm = XSyncCreateAlarm(d, XSyncCACounter | XSyncCAValueType | XSyncCAValue |
                                 XSyncCATestType | XSyncCADelta | XSyncCAEvents, &attr);
        break;
    }
    if (counters) XSyncFreeSystemCounterList(counters);
    return alarm;
}

static gboolean idle_crossed(Display *d, const XSyncAlarmNotifyEvent *event,
                             XSyncAlarm alarm, gboolean *waiting_for_idle, int deadline)
{
    if (event->alarm != alarm || event->state != XSyncAlarmInactive) return FALSE;
    gboolean expired = *waiting_for_idle;
    *waiting_for_idle = !expired;
    XSyncAlarmAttributes attr = {0};
    set_idle_condition(&attr, *waiting_for_idle, deadline);
    XSyncChangeAlarm(d, alarm, XSyncCATestType | XSyncCAValue, &attr);
    return expired;
}

int main(void)
{
    Display *d = XOpenDisplay(NULL), *stream = XOpenDisplay(NULL);
    if (!d || !stream) return 1;
    int event, error;
    if (!DPMSCapable(d) || !XScreenSaverQueryExtension(d, &event, &error)) {
        g_warning("DPMS and XScreenSaver are required");
        return 1;
    }
    g_autofree char *path = g_build_filename(g_get_user_runtime_dir(), "apogee-display-lock.lock", NULL);
    int lockfd = open(path, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (lockfd < 0) return 1;
    if (flock(lockfd, LOCK_EX | LOCK_NB) < 0) return errno == EWOULDBLOCK ? 0 : 1;

    Window root = DefaultRootWindow(d);
    XScreenSaverSelectInput(d, root, ScreenSaverNotifyMask);
    if (!watch_power_requests(d, stream)) {
        g_warning("Could not subscribe to the Surface's Xorg display-power requests");
        return 1;
    }
    struct pollfd fds[] = {{ConnectionNumber(d), POLLIN, 0}, {ConnectionNumber(stream), POLLIN, 0}};
    gboolean handled = FALSE, pending = FALSE;
    int sync_event;
    gboolean waiting_for_idle = TRUE;
    XSyncAlarm idle_alarm = watch_idle(d, &sync_event, IDLE_LOCK_MS);
    if (idle_alarm == None) {
        g_warning("Xorg IDLETIME is unavailable; only display-off locking is active");
    }
    for (;;) {
        /* Synchronous X queries can buffer events before poll sees the fd. */
        while (XPending(d)) {
            XEvent e;
            XNextEvent(d, &e);
            if (idle_alarm != None && e.type == sync_event + XSyncAlarmNotify) {
                const XSyncAlarmNotifyEvent *alarm = (const XSyncAlarmNotifyEvent *)&e;
                if (idle_crossed(d, alarm, idle_alarm, &waiting_for_idle, IDLE_LOCK_MS))
                    pending = TRUE;
            }
        }
        XRecordProcessReplies(stream);

        BOOL enabled = False;
        CARD16 level = DPMSModeOn;
        if (!DPMSInfo(d, &level, &enabled)) return 1;
        gboolean off = enabled && level == DPMSModeOff;
        if (!handled && (off || (enabled && force_off))) pending = TRUE;
        force_off = FALSE;
        if (pending && lock_session()) {
            pending = FALSE;
            handled = TRUE;
        }
        if (!off) handled = FALSE;
        int timeout = pending ? 2000 : (enabled && !off ? next_check(d, root, level) : -1);
        if (XEventsQueued(d, QueuedAlready)) continue;
        int ready;
        do { ready = poll(fds, G_N_ELEMENTS(fds), timeout); } while (ready < 0 && errno == EINTR);
        if (ready < 0 || (fds[0].revents | fds[1].revents) & (POLLERR | POLLHUP | POLLNVAL))
            return 1;
    }
}
