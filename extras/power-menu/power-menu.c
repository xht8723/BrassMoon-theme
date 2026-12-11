/* Loaded with --gtk-module by the Xfce session manager. */
#include <gtk/gtk.h>
#include <gmodule.h>

#define LOCKER "org.xfce.ScreenSaver"
#define LOCKER_PATH "/org/xfce/ScreenSaver"

static gboolean lock_after_menu_closes(gpointer unused)
{
    (void)unused;
    g_autoptr(GError) error = NULL;
    g_autoptr(GDBusConnection) bus = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, &error);
    if (bus) {
        g_autoptr(GVariant) reply = g_dbus_connection_call_sync(bus, LOCKER, LOCKER_PATH,
            LOCKER, "Lock", NULL, G_VARIANT_TYPE_UNIT, G_DBUS_CALL_FLAGS_NONE, 5000, NULL, &error);
        if (reply) {
            g_autoptr(GVariant) state = g_dbus_connection_call_sync(bus, LOCKER, LOCKER_PATH,
                LOCKER, "GetActive", NULL, G_VARIANT_TYPE("(b)"), G_DBUS_CALL_FLAGS_NONE, 5000, NULL, &error);
            gboolean active = FALSE;
            if (state) g_variant_get(state, "(b)", &active);
            if (active) {
                /* Show the password prompt. The normal idle timers keep running. */
                g_dbus_connection_call(bus, LOCKER, LOCKER_PATH, LOCKER, "SimulateUserActivity",
                    NULL, NULL, G_DBUS_CALL_FLAGS_NONE, 3000, NULL, NULL, NULL);
                return G_SOURCE_REMOVE;
            }
        }
    }
    GtkWidget *message = gtk_message_dialog_new(NULL, GTK_DIALOG_MODAL, GTK_MESSAGE_ERROR,
        GTK_BUTTONS_CLOSE, "The screen could not be locked.");
    gtk_message_dialog_format_secondary_text(GTK_MESSAGE_DIALOG(message), "%s",
        error ? error->message : "The Xfce screen locker is inactive.");
    g_signal_connect_swapped(message, "response", G_CALLBACK(gtk_widget_destroy), message);
    gtk_widget_show(message);
    return G_SOURCE_REMOVE;
}

static void lock_clicked(GtkButton *button, GtkDialog *dialog)
{
    (void)button;
    gtk_dialog_response(dialog, GTK_RESPONSE_CANCEL);
    g_idle_add(lock_after_menu_closes, NULL);
}

static GtkWidget *find_button_rows(GtkWidget *w)
{
    if (gtk_style_context_has_class(gtk_widget_get_style_context(w), "xfsm-logout-buttons"))
        return w;
    if (!GTK_IS_CONTAINER(w)) return NULL;
    g_autoptr(GList) children = gtk_container_get_children(GTK_CONTAINER(w));
    for (GList *it = children; it; it = it->next) {
        GtkWidget *found = find_button_rows(it->data);
        if (found) return found;
    }
    return NULL;
}

static gboolean on_show(GSignalInvocationHint *hint, guint count,
                        const GValue *values, gpointer unused)
{
    (void)hint; (void)count; (void)unused;
    GtkWidget *dialog = g_value_get_object(values);
    if (!g_str_equal(G_OBJECT_TYPE_NAME(dialog), "XfsmLogoutDialog") ||
        g_object_get_data(G_OBJECT(dialog), "apogee-lock-button"))
        return TRUE;

    GtkWidget *rows = find_button_rows(dialog);
    if (!GTK_IS_BOX(rows)) return TRUE;
    g_autoptr(GList) children = gtk_container_get_children(GTK_CONTAINER(rows));
    GtkWidget *row = g_list_nth_data(children, 1);
    if (!GTK_IS_BOX(row)) return TRUE;

    GtkWidget *button = gtk_button_new();
    g_object_set_data(G_OBJECT(dialog), "apogee-lock-button", button);
    GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
    gtk_container_set_border_width(GTK_CONTAINER(box), 6);
    gtk_container_add(GTK_CONTAINER(button), box);
    GtkWidget *icon = gtk_image_new_from_icon_name("system-lock-screen", GTK_ICON_SIZE_DIALOG);
    gtk_image_set_pixel_size(GTK_IMAGE(icon), 48);
    gtk_box_pack_start(GTK_BOX(box), icon, FALSE, FALSE, 0);
    GtkWidget *label = gtk_label_new_with_mnemonic("Loc_k");
    gtk_label_set_mnemonic_widget(GTK_LABEL(label), button);
    gtk_box_pack_start(GTK_BOX(box), label, FALSE, FALSE, 0);
    atk_object_set_name(gtk_widget_get_accessible(button), "Lock");
    gtk_box_pack_start(GTK_BOX(row), button, TRUE, TRUE, 0);
    g_signal_connect(button, "clicked", G_CALLBACK(lock_clicked), dialog);
    gtk_widget_show_all(button);
    gtk_widget_show(row);
    return TRUE;
}

G_MODULE_EXPORT void gtk_module_init(gint *argc, gchar ***argv)
{
    (void)argc; (void)argv;
    gpointer widget_class = g_type_class_ref(GTK_TYPE_WIDGET);
    g_signal_add_emission_hook(g_signal_lookup("show", GTK_TYPE_WIDGET), 0, on_show, NULL, NULL);
    g_type_class_unref(widget_class);
}
