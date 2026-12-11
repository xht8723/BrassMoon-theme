#include "art.h"
#include "power.h"
#include <webkit2/webkit2.h>
#include <json-glib/json-glib.h>
#include <stdio.h>
#include <math.h>
#ifndef APOGEE_SHARE
#define APOGEE_SHARE "/usr/share/apogee-session"
#endif

GtkWidget *apogee_keyboard(GtkWidget *entry);
void apogee_keyboard_width(GtkWidget *box,int width);
typedef struct {
    GtkWidget *surface,*fixed,*web,*stock,*panel,*entry,*original,*keys,*toggle,*submit,*status,*prompt;
    gboolean enabled,loaded,ready,authorized,has_input;
    guint guard;
    gint entry_width_chars, font_millipixels;
    GtkCssProvider *entry_css;
} Art;
static void js(Art *a,const char *code) {
    if (a->enabled) webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(a->web),code,-1,NULL,NULL,NULL,NULL,NULL);
}
static void value(Art *a,const char *method,const char *text) {
    if (!a->loaded) return;
    g_autoptr(JsonNode) node=json_node_new(JSON_NODE_VALUE);
    json_node_set_string(node,text?text:"");
    g_autofree char *quoted=json_to_string(node,FALSE);
    g_autofree char *code=g_strdup_printf("window.apogeeLock && apogeeLock.%s(%s)",method,quoted);
    js(a,code);
}
static void hint_state(Art *a) {
    js(a,a->has_input ? "window.apogeeLock && apogeeLock.hint(false)" : "window.apogeeLock && apogeeLock.hint(true)");
}
static void entry_changed(GtkEntry *entry,Art *a) {
    gboolean has_input=gtk_entry_get_text_length(entry)!=0;
    if (a->has_input==has_input) return;
    a->has_input=has_input;
    if (a->loaded) hint_state(a);
}
static void keys_visibility(GtkWidget *keys,GParamSpec *unused,Art *a) {
    (void)unused;
    js(a,gtk_widget_get_visible(keys) ? "window.apogeeLock && apogeeLock.keyboard(true)" : "window.apogeeLock && apogeeLock.keyboard(false)");
}
static void stock_labels(GtkLabel *label,GParamSpec *p,Art *a) {
    (void)p;
    value(a,GTK_WIDGET(label)==a->prompt?"prompt":"message",gtk_label_get_text(label));
}
static void move_entry(GtkWidget *entry,GtkWidget *parent) {
    g_object_ref(entry);
    gtk_container_remove(GTK_CONTAINER(gtk_widget_get_parent(entry)),entry);
    gtk_container_add(GTK_CONTAINER(parent),entry);
    g_object_unref(entry);
}
static void fallback(Art *a) {
    if (!a->enabled) return;
    a->enabled=FALSE;
    webkit_web_view_stop_loading(WEBKIT_WEB_VIEW(a->web));
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(a->web),"about:blank");
    gtk_widget_set_opacity(a->entry,1);
    gtk_widget_set_name(a->entry,"prompt_entry");
    gtk_widget_set_size_request(a->entry,-1,-1);
    gtk_entry_set_width_chars(GTK_ENTRY(a->entry),a->entry_width_chars);
    gtk_style_context_remove_provider(gtk_widget_get_style_context(a->entry),GTK_STYLE_PROVIDER(a->entry_css));
    gtk_entry_set_placeholder_text(GTK_ENTRY(a->entry),NULL);
    move_entry(a->entry,a->original);
    gtk_box_reorder_child(GTK_BOX(a->original),a->entry,0);
    gtk_widget_set_child_visible(a->stock,TRUE);gtk_widget_set_child_visible(a->panel,TRUE);
    gtk_widget_hide(a->surface);
    gtk_widget_grab_focus(a->entry);
    g_warning("Apogee artwork unavailable; using the native Xfce password dialog");
}
static gboolean guard(gpointer data) {
    Art *a=data;a->guard=0;
    if (!a->ready) fallback(a);
    return G_SOURCE_REMOVE;
}
static gboolean failed(WebKitWebView *w,WebKitLoadEvent e,const char *uri,GError *error,Art *a) {
    (void)w;(void)e;(void)uri;(void)error;fallback(a);return FALSE;
}
static void terminated(WebKitWebView *w,WebKitWebProcessTerminationReason reason,Art *a) {
    (void)w;(void)reason;fallback(a);
}
static void toggle(GtkButton *b,Art *a) {
    (void)b;
    gtk_widget_set_visible(a->keys,!gtk_widget_get_visible(a->keys));
    gtk_widget_grab_focus(a->entry);
}
static void submit(GtkButton *b,Art *a) {
    (void)b;if (gtk_widget_is_sensitive(a->entry)) g_signal_emit_by_name(a->entry,"activate");
}
static void resize(GtkWidget *widget,GtkAllocation *size,Art *a) {
    (void)widget;if(!a->enabled)return;
    int h=size->height*2/5;
    apogee_keyboard_width(a->keys,size->width);
    gtk_fixed_move(GTK_FIXED(a->fixed),a->keys,0,size->height-h);
    gtk_widget_set_size_request(a->keys,size->width,h);
}
static void art_message(WebKitUserContentManager *m,WebKitJavascriptResult *result,Art *a) {
    (void)m;if (!a->enabled)return;
    JSCValue *v=webkit_javascript_result_get_js_value(result);
    if (!jsc_value_is_string(v)) return;
    g_autofree char *s=jsc_value_to_string(v);
    if (g_str_equal(s,"failure")) {fallback(a);return;}
    if (g_str_equal(s,"loaded")) {
        a->loaded=TRUE;value(a,"account",g_get_user_name());hint_state(a);
        stock_labels(GTK_LABEL(a->prompt),NULL,a);stock_labels(GTK_LABEL(a->status),NULL,a);
        return;
    }
    int r[12],font;
    if (sscanf(s,"bounds %d %d %d %d %d %d %d %d %d %d %d %d %d",
        r,r+1,r+2,r+3,r+4,r+5,r+6,r+7,r+8,r+9,r+10,r+11,&font)!=13 || font<1 || font>125000 || a->authorized) return;
    for (int i=0;i<12;i+=4) {
        if (r[i]<0 || r[i+1]<0 || r[i+2]>1000000 || r[i+3]>1000000 ||
            r[i+2]<=r[i] || r[i+3]<=r[i+1]) return;
    }
    // WebKit CSS pixels can include Xft DPI scaling independently of GTK.
    // The view and overlay occupy the same allocation, in GTK logical units.
    int width=gtk_widget_get_allocated_width(a->web);
    int height=gtk_widget_get_allocated_height(a->web);
    if (width<=1 || height<=1) return;
    GtkWidget *widgets[]={a->entry,a->toggle,a->submit};
    for (int i=0;i<3;i++) {
        const int *p=r+4*i;
        int x=lround(p[0]*(width/1000000.0)), y=lround(p[1]*(height/1000000.0));
        int right=lround(p[2]*(width/1000000.0)), bottom=lround(p[3]*(height/1000000.0));
        gtk_fixed_move(GTK_FIXED(a->fixed),widgets[i],x,y);
        gtk_widget_set_size_request(widgets[i],right-x,bottom-y);
    }
    // Set the GTK font itself so the entry's minimum height follows the artwork.
    int millipixels=lround(font*(height/1000.0));
    if (a->font_millipixels!=millipixels) {
        char css[96];
        g_snprintf(css,sizeof(css),"#apogee-native-entry {font-size:%d.%03dpx;}",
                   millipixels/1000,millipixels%1000);
        gtk_css_provider_load_from_data(a->entry_css,css,-1,NULL);
        a->font_millipixels=millipixels;
    }
    a->ready=TRUE;gtk_widget_set_opacity(a->entry,1);
    gtk_widget_show(a->toggle);gtk_widget_show(a->submit);
}
static void art_free(gpointer data) {
    Art *a=data;if(a->guard)g_source_remove(a->guard);g_clear_object(&a->entry_css);g_free(a);
}
static GtkWidget *hit(const char *name) {
    GtkWidget *b=gtk_button_new();
    gtk_widget_set_name(b,"apogee-invisible");gtk_widget_set_can_focus(b,FALSE);
    atk_object_set_name(gtk_widget_get_accessible(b),name);return b;
}
void apogee_art_attach(GtkWidget *plug,GtkWidget *overlay,GtkWidget *stock,GtkWidget *panel,
                       GtkWidget *entry,GtkWidget *status,GtkWidget *prompt) {
    Art *a=g_new0(Art,1);
    a->entry=entry;a->stock=stock;a->panel=panel;a->status=status;a->prompt=prompt;
    a->original=gtk_widget_get_parent(entry);
    g_autofree char *path=apogee_asset("lock.html");
    if (!GTK_IS_BOX(a->original) || !g_file_test(path,G_FILE_TEST_IS_REGULAR)) {
        apogee_power_attach(GTK_OVERLAY(overlay),entry,FALSE);g_free(a);return;
    }
    a->enabled=TRUE;
    a->surface=gtk_overlay_new();gtk_overlay_add_overlay(GTK_OVERLAY(overlay),a->surface);
    g_autoptr(WebKitWebContext) ctx=webkit_web_context_new_ephemeral();
    g_autoptr(WebKitUserContentManager) uc=webkit_user_content_manager_new();
    g_signal_connect(uc,"script-message-received::art",G_CALLBACK(art_message),a);
    webkit_user_content_manager_register_script_message_handler(uc,"art");
    a->web=g_object_new(WEBKIT_TYPE_WEB_VIEW,"web-context",ctx,"user-content-manager",uc,NULL);
    WebKitSettings *settings=webkit_web_view_get_settings(WEBKIT_WEB_VIEW(a->web));
    webkit_settings_set_media_playback_requires_user_gesture(settings,FALSE);
    webkit_settings_set_allow_file_access_from_file_urls(settings,TRUE);
    webkit_settings_set_enable_write_console_messages_to_stdout(settings,FALSE);
    /* This process draws root-owned local assets; keyboard and touch go to native widgets. */
    gtk_widget_set_can_focus(a->web,FALSE);
    GdkRGBA black={0,0,0,1};webkit_web_view_set_background_color(WEBKIT_WEB_VIEW(a->web),&black);
    webkit_web_view_set_zoom_level(WEBKIT_WEB_VIEW(a->web),1.0/gtk_widget_get_scale_factor(plug));
    gtk_container_add(GTK_CONTAINER(a->surface),a->web);
    a->fixed=gtk_fixed_new();gtk_overlay_add_overlay(GTK_OVERLAY(a->surface),a->fixed);
    gtk_widget_set_child_visible(stock,FALSE);gtk_widget_set_child_visible(panel,FALSE);
    a->entry_css=gtk_css_provider_new();
    gtk_style_context_add_provider(gtk_widget_get_style_context(entry),GTK_STYLE_PROVIDER(a->entry_css),720);
    a->entry_width_chars=gtk_entry_get_width_chars(GTK_ENTRY(entry));
    gtk_entry_set_width_chars(GTK_ENTRY(entry),1);
    move_entry(entry,a->fixed);
    gtk_widget_set_name(entry,"apogee-native-entry");gtk_widget_set_opacity(entry,0);
    gtk_entry_set_placeholder_text(GTK_ENTRY(entry),NULL);
    a->toggle=hit("Show keyboard");a->submit=hit("Unlock");a->keys=apogee_keyboard(entry);
    gtk_fixed_put(GTK_FIXED(a->fixed),a->toggle,0,0);gtk_fixed_put(GTK_FIXED(a->fixed),a->submit,0,0);
    gtk_fixed_put(GTK_FIXED(a->fixed),a->keys,0,0);
    g_signal_connect(entry,"changed",G_CALLBACK(entry_changed),a);
    g_signal_connect(a->keys,"notify::visible",G_CALLBACK(keys_visibility),a);
    g_signal_connect(a->toggle,"clicked",G_CALLBACK(toggle),a);
    g_signal_connect(a->submit,"clicked",G_CALLBACK(submit),a);
    g_signal_connect(a->surface,"size-allocate",G_CALLBACK(resize),a);
    g_signal_connect(a->web,"load-failed",G_CALLBACK(failed),a);
    g_signal_connect(a->web,"web-process-terminated",G_CALLBACK(terminated),a);
    g_signal_connect(status,"notify::label",G_CALLBACK(stock_labels),a);
    g_signal_connect(prompt,"notify::label",G_CALLBACK(stock_labels),a);
    g_object_set_data_full(G_OBJECT(plug),"apogee-art",a,art_free);
    gtk_widget_show(a->web);gtk_widget_show(a->fixed);gtk_widget_show(a->surface);
    apogee_power_attach(GTK_OVERLAY(overlay),entry,FALSE);
    a->guard=g_timeout_add_seconds(10,guard,a);
    g_autofree char *uri=g_filename_to_uri(path,NULL,NULL);
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(a->web),uri);
}
gboolean apogee_art_enabled(GtkWidget *plug) {
    Art *a=g_object_get_data(G_OBJECT(plug),"apogee-art");return a && a->enabled;
}
guint apogee_art_authorized(GtkWidget *plug) {
    Art *a=g_object_get_data(G_OBJECT(plug),"apogee-art");
    if (!a || !a->enabled || !a->loaded) return 0;
    a->authorized=TRUE;gtk_widget_hide(a->fixed);
    js(a,"window.apogeeLock && apogeeLock.authorized()");
    gboolean animations=TRUE;g_object_get(gtk_settings_get_default(),"gtk-enable-animations",&animations,NULL);
    return animations?1600:450;
}

