#define _GNU_SOURCE
#include <dlfcn.h>
#include "power.h"
#include <gio/gunixfdlist.h>
#include <glib-unix.h>
#include <gdk/gdkx.h>
#include <gdk/gdkkeysyms.h>
#include <X11/XF86keysym.h>
#include <X11/XKBlib.h>
#include <X11/extensions/dpms.h>
#include <X11/extensions/scrnsaver.h>
#include <systemd/sd-login.h>
#include <unistd.h>

gchar *apogee_asset(const char *name) {
    Dl_info info;
    if (!dladdr((void *)apogee_asset,&info) || !info.dli_fname)
        return g_build_filename("/usr/lib/apogee-session/ui",name,NULL);
    g_autofree char *path=g_canonicalize_filename(info.dli_fname,NULL);
    g_autofree char *dir=g_path_get_dirname(path);
    return g_build_filename(dir,"ui",name,NULL);
}
#define LOGIN "org.freedesktop.login1"
#define MANAGER LOGIN ".Manager"
#define OBJECT "/org/freedesktop/login1"

typedef struct {
    GtkWidget *overlay, *focus, *icon, *sheet, *cancel, *status, *actions[3];
    GDBusConnection *bus;
    guint key, timer, sleep_subscription;
    gboolean down, asleep, greeter, suspended;
    gint64 woke;
    int xss_event;
    XScreenSaverInfo *blank_info;
} Menu;
static const char *methods[] = {"Suspend", "Reboot", "PowerOff"};
static const char *titles[] = {"Suspend", "Restart", "Shut Down"};
static const char *icons[] = {"suspend", "reboot", "shutdown"};
static gboolean claimed = FALSE;
static int inhibitor = -1;
static sd_login_monitor *seat_monitor;
static char *greeter_session;

static void update_claim(void) {
    if (greeter_session && sd_session_is_active(greeter_session) == 0 && claimed) {
        if (inhibitor >= 0) close(inhibitor);
        inhibitor = -1;
        return;
    }
    if (greeter_session && sd_session_is_active(greeter_session)>0) claimed=TRUE;
    if (inhibitor >= 0) return;
    g_autoptr(GError) error = NULL;
    g_autoptr(GDBusConnection) bus = g_bus_get_sync(G_BUS_TYPE_SYSTEM,NULL,&error);
    g_autoptr(GUnixFDList) fds = NULL;
    if (bus) {
        g_autoptr(GVariant) result = g_dbus_connection_call_with_unix_fd_list_sync(bus,
            LOGIN,OBJECT,MANAGER,"Inhibit",g_variant_new("(ssss)","handle-power-key","Apogee greeter",
            "Show power choices on the login screen","block"),G_VARIANT_TYPE("(h)"),0,3000,NULL,&fds,NULL,&error);
        if (result) {
            gint index;
            g_variant_get(result,"(h)",&index);
            inhibitor=g_unix_fd_list_get(fds,index,&error);
        }
    }
    if (greeter_session && sd_session_is_active(greeter_session)>0) claimed=TRUE;
    if (error) g_warning("Greeter power key: %s",error->message);
}
static gboolean seat_changed(gint fd,GIOCondition cond,gpointer unused) {
    (void)fd;(void)unused;
    if (cond & (G_IO_ERR|G_IO_HUP)) return G_SOURCE_REMOVE;
    sd_login_monitor_flush(seat_monitor);
    update_claim();
    return G_SOURCE_CONTINUE;
}
void apogee_greeter_claim_power(void) {
    sd_pid_get_session(0,&greeter_session);
    update_claim();
    if (sd_login_monitor_new("session",&seat_monitor)>=0)
        g_unix_fd_add(sd_login_monitor_get_fd(seat_monitor),G_IO_IN|G_IO_HUP|G_IO_ERR,seat_changed,NULL);
}
gboolean apogee_screen_awake(void) {
    Display *d=gdk_x11_get_default_xdisplay();
    int ev,err;
    if (!DPMSQueryExtension(d,&ev,&err)) return TRUE;
    CARD16 level=0; BOOL enabled=False;
    return !DPMSInfo(d,&level,&enabled) || !enabled || level==DPMSModeOn;
}
static void mark_sleep(Menu *m,gboolean dark) {
    if (m->asleep && !dark) m->woke=g_get_monotonic_time();
    m->asleep=dark;
}
static gboolean check_power(gpointer data) {
    Menu *m=data;
    gboolean blank=FALSE;
    if (m->blank_info) {
        Display *d=gdk_x11_get_default_xdisplay();
        blank=XScreenSaverQueryInfo(d,DefaultRootWindow(d),m->blank_info) && m->blank_info->state==ScreenSaverOn;
    }
    mark_sleep(m,m->suspended || blank || !apogee_screen_awake());
    return G_SOURCE_CONTINUE;
}
static void close_menu(Menu *m);
static void sleep_change(GDBusConnection *bus,const char *sender,const char *path,const char *iface,
                         const char *signal,GVariant *args,gpointer data) {
    (void)bus;(void)sender;(void)path;(void)iface;(void)signal;
    Menu *m=data;
    g_variant_get(args,"(b)",&m->suspended);
    if (m->suspended && gtk_widget_get_visible(m->sheet)) close_menu(m);
    mark_sleep(m,m->suspended);
}
static gboolean can_do(Menu *m,int i) {
    if (!m->bus) return FALSE;
    g_autofree char *method=g_strconcat("Can",methods[i],NULL);
    g_autoptr(GVariant) reply=g_dbus_connection_call_sync(m->bus,LOGIN,OBJECT,MANAGER,method,
        NULL,G_VARIANT_TYPE("(s)"),0,1500,NULL,NULL);
    const char *value="";
    if (reply) g_variant_get(reply,"(&s)",&value);
    return g_str_equal(value,"yes");
}
static void close_menu(Menu *m) {
    if (gtk_widget_has_grab(m->sheet)) gtk_grab_remove(m->sheet);
    gtk_widget_hide(m->sheet);
    gtk_widget_grab_focus(m->focus);
}
static void open_menu(Menu *m) {
    if (gtk_widget_get_visible(m->sheet)) return;
    gtk_label_set_text(GTK_LABEL(m->status),"");
    for (int i=0;i<3;i++) gtk_widget_set_sensitive(m->actions[i],can_do(m,i));
    gtk_widget_show(m->sheet);
    gtk_grab_add(m->sheet);
    gtk_widget_grab_focus(m->cancel);
}
static void chosen(GtkButton *button,Menu *m) {
    gint index=GPOINTER_TO_INT(g_object_get_data(G_OBJECT(button),"index"));
    if (!can_do(m,index)) {
        gtk_label_set_text(GTK_LABEL(m->status),"This action is unavailable.");
        return;
    }
    g_autoptr(GError) error=NULL;
    g_autoptr(GVariant) reply=g_dbus_connection_call_sync(m->bus,LOGIN,OBJECT,MANAGER,methods[index],
        g_variant_new("(b)",FALSE),G_VARIANT_TYPE_UNIT,0,5000,NULL,&error);
    if (reply) close_menu(m);
    else gtk_label_set_text(GTK_LABEL(m->status),error->message);
}
static GdkFilterReturn filter(GdkXEvent *event,GdkEvent *ge,gpointer data) {
    (void)ge; Menu *m=data; XEvent *x=event;
    if (m->xss_event && x->type==m->xss_event+ScreenSaverNotify) {
        XScreenSaverNotifyEvent *n=(XScreenSaverNotifyEvent*)x;
        if (n->state==ScreenSaverOn && (m->greeter || !apogee_screen_awake())) mark_sleep(m,TRUE);
        if (n->state==ScreenSaverOff && m->asleep) mark_sleep(m,FALSE);
    }
    if ((x->type!=KeyPress && x->type!=KeyRelease) || !m->key || x->xkey.keycode!=m->key)
        return GDK_FILTER_CONTINUE;
    if (x->type==KeyRelease) {m->down=FALSE;return GDK_FILTER_REMOVE;}
    if (m->down) return GDK_FILTER_REMOVE;
    m->down=TRUE;
    if (m->asleep || m->suspended || !apogee_screen_awake() || g_get_monotonic_time()-m->woke<=350000) {
        if (!m->suspended) { m->asleep=FALSE; m->woke=0; }
        return GDK_FILTER_REMOVE;
    }
    open_menu(m);
    return GDK_FILTER_REMOVE;
}
static gboolean key_in_menu(GtkWidget *w,GdkEventKey *e,Menu *m) {
    (void)w;
    if (!gtk_widget_get_visible(m->sheet)) return FALSE;
    if (e->keyval==GDK_KEY_Escape) {close_menu(m);return TRUE;}
    if (e->keyval==GDK_KEY_Tab || e->keyval==GDK_KEY_ISO_Left_Tab ||
        e->keyval==GDK_KEY_Left || e->keyval==GDK_KEY_Right) {
        GtkDirectionType dir=(e->state&GDK_SHIFT_MASK || e->keyval==GDK_KEY_Left ||
                              e->keyval==GDK_KEY_ISO_Left_Tab)?GTK_DIR_TAB_BACKWARD:GTK_DIR_TAB_FORWARD;
        if (!gtk_widget_child_focus(m->sheet,dir)) gtk_widget_grab_focus(m->cancel);
        return TRUE;
    }
    return FALSE;
}
static GtkWidget *icon(const char *name,int size) {
    g_autofree char *rel=g_strdup_printf("icons/%s.svg",name);
    g_autofree char *path=apogee_asset(rel);
    g_autoptr(GdkPixbuf) pix=gdk_pixbuf_new_from_file_at_scale(path,size,size,TRUE,NULL);
    return pix?gtk_image_new_from_pixbuf(pix):gtk_image_new_from_icon_name("system-shutdown",GTK_ICON_SIZE_BUTTON);
}
static void destroy_menu(gpointer data) {
    Menu *m=data;
    gdk_window_remove_filter(NULL,filter,m);
    if (m->blank_info) XFree(m->blank_info);
    if (m->timer) g_source_remove(m->timer);
    if (m->sleep_subscription) g_dbus_connection_signal_unsubscribe(m->bus,m->sleep_subscription);
    g_clear_object(&m->bus);
    g_free(m);
}
void apogee_power_attach(GtkOverlay *overlay,GtkWidget *focus,gboolean greeter) {
    Menu *m=g_new0(Menu,1);m->overlay=GTK_WIDGET(overlay);m->focus=focus;m->greeter=greeter;
    m->bus=g_bus_get_sync(G_BUS_TYPE_SYSTEM,NULL,NULL);
    g_autoptr(GtkCssProvider) css=gtk_css_provider_new();
    g_autofree char *csspath=apogee_asset("ui.css");
    gtk_css_provider_load_from_path(css,csspath,NULL);
    gtk_style_context_add_provider_for_screen(gtk_widget_get_screen(m->overlay),GTK_STYLE_PROVIDER(css),710);
    int scale=gtk_widget_get_scale_factor(m->overlay);
    m->icon=gtk_button_new();gtk_widget_set_name(m->icon,"apogee-power");
    gtk_widget_set_size_request(m->icon,80/scale,80/scale);
    gtk_widget_set_margin_end(m->icon,32/scale);gtk_widget_set_margin_top(m->icon,32/scale);
    gtk_widget_set_halign(m->icon,GTK_ALIGN_END);gtk_widget_set_valign(m->icon,GTK_ALIGN_START);
    atk_object_set_name(gtk_widget_get_accessible(m->icon),"Power options");
    gtk_container_add(GTK_CONTAINER(m->icon),icon("shutdown",44/scale));
    gtk_overlay_add_overlay(overlay,m->icon);gtk_widget_show_all(m->icon);
    m->sheet=gtk_event_box_new();gtk_widget_set_name(m->sheet,"apogee-shade");
    GtkWidget *box=gtk_box_new(GTK_ORIENTATION_VERTICAL,12);
    gtk_widget_set_name(box,"apogee-power-panel");gtk_widget_set_halign(box,GTK_ALIGN_CENTER);gtk_widget_set_valign(box,GTK_ALIGN_CENTER);
    gtk_container_add(GTK_CONTAINER(m->sheet),box);
    gtk_box_pack_start(GTK_BOX(box),gtk_label_new("Power options"),FALSE,FALSE,0);
    GtkWidget *row=gtk_box_new(GTK_ORIENTATION_HORIZONTAL,8);
    gtk_box_pack_start(GTK_BOX(box),row,FALSE,FALSE,0);
    for (int i=0;i<3;i++) {
        GtkWidget *b=gtk_button_new(),*col=gtk_box_new(GTK_ORIENTATION_VERTICAL,8);
        gtk_container_add(GTK_CONTAINER(b),col);
        gtk_box_pack_start(GTK_BOX(col),icon(icons[i],48),TRUE,TRUE,0);
        gtk_box_pack_start(GTK_BOX(col),gtk_label_new(titles[i]),TRUE,TRUE,0);
        atk_object_set_name(gtk_widget_get_accessible(b),titles[i]);
        gtk_box_pack_start(GTK_BOX(row),b,TRUE,TRUE,0);
        g_object_set_data(G_OBJECT(b),"index",GINT_TO_POINTER(i));
        g_signal_connect(b,"clicked",G_CALLBACK(chosen),m);m->actions[i]=b;
    }
    m->status=gtk_label_new("");gtk_label_set_line_wrap(GTK_LABEL(m->status),TRUE);
    gtk_label_set_max_width_chars(GTK_LABEL(m->status),48);
    gtk_box_pack_start(GTK_BOX(box),m->status,FALSE,FALSE,0);
    m->cancel=gtk_button_new_with_label("Cancel");gtk_box_pack_start(GTK_BOX(box),m->cancel,FALSE,FALSE,0);
    gtk_overlay_add_overlay(overlay,m->sheet);gtk_widget_show_all(box);gtk_widget_set_no_show_all(m->sheet,TRUE);
    g_signal_connect_swapped(m->icon,"clicked",G_CALLBACK(open_menu),m);
    g_signal_connect_swapped(m->cancel,"clicked",G_CALLBACK(close_menu),m);
    GtkWidget *top=gtk_widget_get_toplevel(m->overlay);
    g_signal_connect(top,"key-press-event",G_CALLBACK(key_in_menu),m);
    Display *d=gdk_x11_get_default_xdisplay();
    Bool repeat_supported=False;
    XkbSetDetectableAutoRepeat(d,True,&repeat_supported);
    m->key=XKeysymToKeycode(d,XF86XK_PowerOff);
    int error;
    if (XScreenSaverQueryExtension(d,&m->xss_event,&error)) {
        if (greeter) m->blank_info=XScreenSaverAllocInfo();
        XScreenSaverInfo *info=XScreenSaverAllocInfo();
        Window root=DefaultRootWindow(d);
        if (info && XScreenSaverQueryInfo(d,root,info))
            XScreenSaverSelectInput(d,root,info->eventMask|ScreenSaverNotifyMask);
        if(info) XFree(info);
    }
    if (greeter && m->key) {
        GdkDisplay *gd=gdk_display_get_default();
        gdk_x11_display_error_trap_push(gd);
        XGrabKey(d,m->key,AnyModifier,DefaultRootWindow(d),True,GrabModeAsync,GrabModeAsync);
        gdk_x11_display_error_trap_pop_ignored(gd);
    }
    gdk_window_add_filter(NULL,filter,m);
    check_power(m);
    m->timer=g_timeout_add_seconds(1,check_power,m);
    if(m->bus) m->sleep_subscription=g_dbus_connection_signal_subscribe(m->bus,LOGIN,MANAGER,"PrepareForSleep",OBJECT,NULL,0,sleep_change,m,NULL);
    g_object_set_data_full(G_OBJECT(overlay),"apogee-power",m,destroy_menu);
}

