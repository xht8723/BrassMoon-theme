#pragma once
#include <gtk/gtk.h>
/* The overlay and its GTK toplevel own the lifetime of these controls. */
void apogee_power_attach(GtkOverlay *overlay, GtkWidget *focus_target, gboolean greeter);
void apogee_greeter_claim_power(void);
gboolean apogee_screen_awake(void);


gchar *apogee_asset(const char *name);
