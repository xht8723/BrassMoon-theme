#include "power.h"
#include <gmodule.h>
#include <webkit2/webkit2.h>

static gboolean add_power(GSignalInvocationHint *hint,guint n,const GValue *v,gpointer unused) {
    (void)hint;(void)n;(void)unused;
    GtkWidget *window=g_value_get_object(v);
    if (!GTK_IS_WINDOW(window) || GTK_IS_DIALOG(window)) return TRUE;
    GtkWidget *web=gtk_bin_get_child(GTK_BIN(window));
    if (!WEBKIT_IS_WEB_VIEW(web)) return TRUE;
    g_object_ref(web);
    gtk_container_remove(GTK_CONTAINER(window),web);
    GtkWidget *overlay=gtk_overlay_new();
    gtk_container_add(GTK_CONTAINER(window),overlay);
    gtk_container_add(GTK_CONTAINER(overlay),web);g_object_unref(web);
    apogee_power_attach(GTK_OVERLAY(overlay),web,TRUE);
    gtk_widget_show(overlay);gtk_widget_show(web);
    return TRUE;
}
G_MODULE_EXPORT void gtk_module_init(gint *argc,gchar ***argv) {
    (void)argc;(void)argv;
    apogee_greeter_claim_power();
    gpointer cls=g_type_class_ref(GTK_TYPE_WIDGET);
    g_signal_add_emission_hook(g_signal_lookup("show",GTK_TYPE_WIDGET),0,add_power,NULL,NULL);
    g_type_class_unref(cls);
}

