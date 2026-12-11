/* Small XCB binding used by the wallpaper supervisor's GLib loop. */
#include <stdlib.h>
#include <xcb/xcb.h>
#include <xcb/dpms.h>
#include <xcb/screensaver.h>

struct monitor {
    xcb_connection_t *c;
    xcb_window_t root;
    int power_events, saver_event, off;
    unsigned char opcode;
};

/* Older Xorg advertises DPMS 1.2 while rejecting DPMSSelectInput.
 * XScreenSaverNotify still accompanies blanking and unblanking there. */
static void read_state(struct monitor *m) {
    xcb_dpms_info_reply_t *i = xcb_dpms_info_reply(m->c, xcb_dpms_info(m->c), NULL);
    if (!i) return;
    m->off = i->state && i->power_level != 0;
    free(i);
    if (m->saver_event) {
        xcb_screensaver_query_info_reply_t *s = xcb_screensaver_query_info_reply(
            m->c, xcb_screensaver_query_info(m->c, m->root), NULL);
        if (s) {
            m->off |= s->state == XCB_SCREENSAVER_STATE_ON || s->state == XCB_SCREENSAVER_STATE_CYCLE;
            free(s);
        }
    }
}
void apogee_close(struct monitor *m) {
    if (m) { xcb_disconnect(m->c); free(m); }
}
struct monitor *apogee_open(void) {
    struct monitor *m = calloc(1, sizeof *m);
    if (!m) return NULL;
    m->c = xcb_connect(NULL, NULL);
    if (xcb_connection_has_error(m->c)) goto fail;
    const xcb_query_extension_reply_t *ext = xcb_get_extension_data(m->c, &xcb_dpms_id);
    if (!ext || !ext->present) goto fail;
    m->opcode = ext->major_opcode;
    xcb_dpms_get_version_reply_t *v = xcb_dpms_get_version_reply(
        m->c, xcb_dpms_get_version(m->c,1,2), NULL);
    if (!v) goto fail;
    int supported = v->server_major_version > 1 ||
        (v->server_major_version == 1 && v->server_minor_version >= 2);
    free(v);
    if (supported) {
        xcb_generic_error_t *err = xcb_request_check(m->c, xcb_dpms_select_input_checked(
            m->c, XCB_DPMS_EVENT_MASK_INFO_NOTIFY));
        m->power_events = !err;
        free(err);
    }
    m->root = xcb_setup_roots_iterator(xcb_get_setup(m->c)).data->root;
    const xcb_query_extension_reply_t *ss = xcb_get_extension_data(m->c, &xcb_screensaver_id);
    if (ss && ss->present) {
        xcb_generic_error_t *err = xcb_request_check(m->c, xcb_screensaver_select_input_checked(
            m->c, m->root, XCB_SCREENSAVER_EVENT_NOTIFY_MASK));
        if (!err) m->saver_event = ss->first_event + XCB_SCREENSAVER_NOTIFY;
        free(err);
    }
    if (!m->power_events && !m->saver_event) goto fail;
    read_state(m);
    return m;
fail:
    apogee_close(m);
    return NULL;
}
int apogee_fd(struct monitor *m) { return xcb_get_file_descriptor(m->c); }
int apogee_state(struct monitor *m) {
    xcb_generic_event_t *event;
    int changed = 0;
    while ((event = xcb_poll_for_event(m->c))) {
        xcb_dpms_info_notify_event_t *e = (void *)event;
        int type = e->response_type & 127;
        if ((m->saver_event && type == m->saver_event) ||
            (type == XCB_GE_GENERIC && e->extension == m->opcode && e->event_type == XCB_DPMS_INFO_NOTIFY))
            changed = 1;
        free(event);
    }
    if (changed) read_state(m);
    return xcb_connection_has_error(m->c) ? -1 : m->off;
}
