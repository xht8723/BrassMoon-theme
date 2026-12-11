#pragma once
#include <gtk/gtk.h>
void apogee_art_attach(GtkWidget *plug,GtkWidget *overlay,GtkWidget *stock,GtkWidget *panel,
                       GtkWidget *entry,GtkWidget *status,GtkWidget *prompt);
gboolean apogee_art_enabled(GtkWidget *plug);
guint apogee_art_authorized(GtkWidget *plug);

