from pathlib import Path
import re, shutil
root=Path(__file__).resolve().parent
src=root/'xfce4-screensaver-4.20.2/src'
def change(file, old,new):
    p=src/file
    s=p.read_text()
    assert s.count(old)==1,(file,old)
    p.write_text(s.replace(old,new))
top='gs-lock-plug.c'
change(top,'#include <errno.h>','#include "art.h"\n#include <errno.h>')
change(top,'    gtk_widget_show_all (lock_dialog);','''    gtk_widget_show_all (lock_dialog);
    apogee_art_attach (plug->priv->plug_widget, lock_overlay, lock_dialog, lock_panel,
                       plug->priv->auth_prompt_entry, plug->priv->auth_message_label,
                       plug->priv->auth_prompt_label);''')
change(top,'    plug->priv->cancel_timeout_id = 0;\n\n    gs_lock_plug_set_sensitive', '''    plug->priv->cancel_timeout_id = 0;
    if (apogee_art_enabled (plug->priv->plug_widget)) {
        gtk_entry_set_text (GTK_ENTRY (plug->priv->auth_prompt_entry), "");
        return FALSE;
    }

    gs_lock_plug_set_sensitive''')
dialog='xfce4-screensaver-dialog.c'
# Clear any previous error while PAM checks the new response.
change(dialog, 'gs_lock_plug_show_message (plug, _("Checking..."));',
       'gs_lock_plug_show_message (plug, NULL);')
change(dialog,'static gint dialog_height', '''#include <fcntl.h>
#include <unistd.h>
#include "art.h"
static FILE *locker_channel;
static gint dialog_height''')
change(dialog,'    /* The order matters since xfce_textdomain', '''    /* Only this PAM client can report authentication results. Renderer children
     * receive a normal, disconnected stdout stream across exec. */
    int channel_fd = fcntl (STDOUT_FILENO, F_DUPFD_CLOEXEC, 3);
    if (channel_fd == -1 || !(locker_channel = fdopen (channel_fd, "w")) ||
        !freopen ("/dev/null", "w", stdout))
        return EXIT_FAILURE;

    /* The order matters since xfce_textdomain''')
p=src/dialog
s=p.read_text()
s=re.sub(r'(?m)^(\s*)printf \("',r'\1fprintf (locker_channel, "',s).replace('fflush (stdout);','fflush (locker_channel);')
p.write_text(s)
change(dialog,'/* if we fail to lock then we should drop the dialog */\n    response_ok ();','/* The session stays locked if authentication is unavailable. */\n    response_cancel ();')
change(dialog,'        g_idle_add (quit_response_ok, NULL);','''        guint ms = apogee_art_authorized (gs_lock_plug_get_widget (plug));
        if (ms) g_timeout_add (ms, quit_response_ok, NULL);
        else g_idle_add (quit_response_ok, NULL);''')
change(dialog,'    res = TRUE;\n#endif /* NO_LOCKING */','#error Apogee requires a native authentication backend\n#endif /* NO_LOCKING */')
manager='gs-manager.c'
anchor='static gboolean\ngs_manager_activate (GSManager *manager) {'
change(manager,anchor,'''#include <X11/extensions/dpms.h>
static gboolean apogee_visible_dialog (gpointer data) {
    GSManager *manager = GS_MANAGER (data);
    if (!manager->priv->active || !manager->priv->lock_active) return G_SOURCE_CONTINUE;
    Display *display = gdk_x11_get_default_xdisplay ();
    CARD16 level = 0;
    BOOL enabled = False;
    int event, error;
    gboolean awake = !DPMSQueryExtension (display, &event, &error) ||
        !DPMSInfo (display, &level, &enabled) || !enabled || level == DPMSModeOn;
    GSWindow *window = find_window_at_pointer (manager);
    if (window && !awake && gs_window_is_dialog_up (window))
        gs_window_cancel_unlock_request (window);
    if (window && awake && !gs_window_is_dialog_up (window))
        gs_manager_request_unlock (manager);
    return G_SOURCE_CONTINUE;
}

''' +anchor)
change(manager,'    show_windows (manager->priv->windows);\n\n    g_signal_emit','''    show_windows (manager->priv->windows);
    guint check = g_timeout_add_seconds (1, apogee_visible_dialog, manager);
    g_object_set_data (G_OBJECT (manager), "apogee-display-watch", GUINT_TO_POINTER (check));
    apogee_visible_dialog (manager);

    g_signal_emit''')
change(manager,'remove_timers (GSManager *manager) {','''remove_timers (GSManager *manager) {
    guint check = GPOINTER_TO_UINT (g_object_get_data (G_OBJECT (manager), "apogee-display-watch"));
    if (check) g_source_remove (check);
    g_object_set_data (G_OBJECT (manager), "apogee-display-watch", NULL);''')
change('gs-window.c','    tmp = g_build_filename (LIBEXECDIR, "xfce4-screensaver-dialog", NULL);','''    g_autofree char *exe = g_file_read_link ("/proc/self/exe", NULL);
    g_autofree char *dir = exe ? g_path_get_dirname (exe) : g_strdup (LIBEXECDIR);
    tmp = g_build_filename (dir, "xfce4-screensaver-dialog", NULL);''')
change('meson.build',"  'xfce4-screensaver-dialog.c',","  'xfce4-screensaver-dialog.c',\n  'art.c', 'keyboard.c', 'power.c',")
change('meson.build','  xfce4_screensaver_dialog_sources,\n  c_args: c_args,\n  dependencies: [',"""  xfce4_screensaver_dialog_sources,
  c_args: c_args,
  dependencies: [
    dependency('webkit2gtk-4.1'), dependency('fontconfig'), dependency('json-glib-1.0'), dependency('libsystemd'),""")
change(manager,'''        grabbed = TRUE;''','''        grabbed = TRUE;''')
p=src/manager
s=p.read_text()
a=s.index('static gboolean\nmanager_maybe_grab_window')
b=s.index('    return grabbed;',a)
s=s[:a]+s[a:b].replace('FALSE, FALSE);','manager->priv->dialog_up, FALSE);')+s[b:]
s=s.replace('    apogee_visible_dialog (manager);\n\n    g_signal_emit','\n    g_signal_emit')
p.write_text(s)
change(top,'    g_signal_emit_by_name (plug->priv->auth_unlock_button, "activate");','''    if (apogee_art_enabled (plug->priv->plug_widget)) {
        if (gtk_widget_is_sensitive (plug->priv->auth_prompt_entry))
            gs_lock_plug_response (plug, GS_LOCK_PLUG_RESPONSE_OK);
    } else {
        g_signal_emit_by_name (plug->priv->auth_unlock_button, "activate");
    }''')

change('gs-window.c','    /* Eat the first return, enter, escape, or space */','''    /* The first power press on a blanked lock screen only wakes the display. */
    if (event->keyval == GDK_KEY_PowerOff) return;
    /* Eat the first return, enter, escape, or space */''')
