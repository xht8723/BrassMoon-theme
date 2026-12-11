/* Native touch keys edit the GTK password entry directly. */
#include <gtk/gtk.h>
#include <fontconfig/fontconfig.h>
#include <string.h>
typedef struct { GtkWidget *box,*entry; gboolean shift,caps; } Keys;
static const char *rows[][16]={
 {"`","1","2","3","4","5","6","7","8","9","0","-","=","Backspace",NULL},
 {"Tab","q","w","e","r","t","y","u","i","o","p","[","]","\\",NULL},
 {"Caps","a","s","d","f","g","h","j","k","l",";","'","Enter",NULL},
 {"Shift","z","x","c","v","b","n","m",",",".","/","Shift",NULL},
 {"Hide","Space","←","→",NULL}};
static const char *face(Keys *k,const char *key,char buf[2]) {
    if (strlen(key)!=1) return key;
    char c=*key;
    const char *plain="`1234567890-=[]\\;',./",*shifted="~!@#$%^&*()_+{}|:\"<>?";
    const char *p=strchr(plain,c);
    if (g_ascii_isalpha(c) && k->caps!=k->shift) c=g_ascii_toupper(c);
    else if (p && k->shift) c=shifted[p-plain];
    buf[0]=c;buf[1]=0;return buf;
}
static double key_weight(const char *key) {
    if (!strcmp(key,"Space")) return 8;
    if (!strcmp(key,"Backspace")) return 1.8;
    if (!strcmp(key,"Tab")) return 1.3;
    if (!strcmp(key,"Caps")) return 1.6;
    if (!strcmp(key,"Enter")) return 2;
    if (!strcmp(key,"Shift")) return 2.2;
    return 1;
}
static void size_row(GtkWidget *row,int width) {
    g_autoptr(GList) keys=gtk_container_get_children(GTK_CONTAINER(row));
    double total=0,position=0;
    int available=width-8*((int)g_list_length(keys)-1),previous=0;
    for (GList *i=keys;i;i=i->next) total+=key_weight(g_object_get_data(i->data,"key"));
    for (GList *i=keys;i;i=i->next) {
        position+=key_weight(g_object_get_data(i->data,"key"));
        int end=(int)(available*position/total+0.5),requested;
        gtk_widget_get_size_request(i->data,&requested,NULL);
        if (requested!=end-previous) gtk_widget_set_size_request(i->data,end-previous,-1);
        previous=end;
    }
}
void apogee_keyboard_width(GtkWidget *box,int width) {
    if (width<400 || GPOINTER_TO_INT(g_object_get_data(G_OBJECT(box),"keyboard-width"))==width) return;
    g_object_set_data(G_OBJECT(box),"keyboard-width",GINT_TO_POINTER(width));
    g_autoptr(GList) rows=gtk_container_get_children(GTK_CONTAINER(box));
    for (GList *i=rows;i;i=i->next) size_row(i->data,width-64);
}
static void refresh(Keys *k) {
    g_autoptr(GList) lines=gtk_container_get_children(GTK_CONTAINER(k->box));
    for(GList *l=lines;l;l=l->next) {
        g_autoptr(GList) keys=gtk_container_get_children(l->data);
        for(GList *i=keys;i;i=i->next) {
            const char *key=g_object_get_data(i->data,"key");char buf[2];
            gtk_button_set_label(i->data,face(k,key,buf));
            gboolean active=(!strcmp(key,"Shift") && k->shift) || (!strcmp(key,"Caps") && k->caps);
            if (active) gtk_widget_set_state_flags(i->data,GTK_STATE_FLAG_CHECKED,FALSE);
            else gtk_widget_unset_state_flags(i->data,GTK_STATE_FLAG_CHECKED);
        }
    }
}
static void press(GtkButton *b,Keys *k) {
    const char *key=g_object_get_data(G_OBJECT(b),"key");
    GtkEditable *e=GTK_EDITABLE(k->entry);
    gtk_widget_grab_focus(k->entry);
    if (!strcmp(key,"Hide")) {gtk_widget_hide(k->box);return;}
    if (!gtk_widget_is_sensitive(k->entry)) return;
    if (!strcmp(key,"Shift")) k->shift=!k->shift;
    else if (!strcmp(key,"Caps")) k->caps=!k->caps;
    else if (!strcmp(key,"Enter")) {g_signal_emit_by_name(k->entry,"activate");return;}
    else if (!strcmp(key,"Tab")) return;
    else if (!strcmp(key,"Backspace")) g_signal_emit_by_name(k->entry,"backspace");
    else if (!strcmp(key,"←") || !strcmp(key,"→")) g_signal_emit_by_name(k->entry,"move-cursor",GTK_MOVEMENT_VISUAL_POSITIONS,!strcmp(key,"←")?-1:1,FALSE);
    else {
        char buf[2];const char *text=!strcmp(key,"Space")?" ":face(k,key,buf);
        gtk_editable_delete_selection(e);
        gint pos=gtk_editable_get_position(e);gtk_editable_insert_text(e,text,-1,&pos);gtk_editable_set_position(e,pos);
        k->shift=FALSE;
    }
    refresh(k);
}
static void reset_keys(GtkWidget *w,Keys *k) {
    (void)w;k->shift=k->caps=FALSE;refresh(k);
}
GtkWidget *apogee_keyboard(GtkWidget *entry) {
    FcConfigAppFontAddFile(NULL,(const FcChar8*)"/usr/share/lightdm-webkit/themes/apogee/assets/fonts/IBMPlexMono-Regular.ttf");
    Keys *k=g_new0(Keys,1);k->entry=entry;k->box=gtk_box_new(GTK_ORIENTATION_VERTICAL,8);
    gtk_widget_set_name(k->box,"apogee-keys");
    gtk_box_set_homogeneous(GTK_BOX(k->box),TRUE);
    for(guint r=0;r<G_N_ELEMENTS(rows);r++){
        GtkWidget *row=gtk_box_new(GTK_ORIENTATION_HORIZONTAL,8);
        gtk_box_pack_start(GTK_BOX(k->box),row,TRUE,TRUE,0);
        for(int i=0;rows[r][i];i++){
            const char *key=rows[r][i];GtkWidget *b=gtk_button_new_with_label(key);
            gtk_widget_set_can_focus(b,FALSE);
            gtk_box_pack_start(GTK_BOX(row),b,FALSE,TRUE,0);
            if (strlen(key)>1) gtk_style_context_add_class(gtk_widget_get_style_context(b),"function-key");
            g_object_set_data(G_OBJECT(b),"key",(gpointer)key);
            g_signal_connect(b,"clicked",G_CALLBACK(press),k);
        }
    }
    apogee_keyboard_width(k->box,2160);
    gtk_widget_show_all(k->box);gtk_widget_hide(k->box);gtk_widget_set_no_show_all(k->box,TRUE);
    g_signal_connect(k->box,"show",G_CALLBACK(reset_keys),k);
    g_object_set_data_full(G_OBJECT(k->box),"keys",k,g_free);
    return k->box;
}

