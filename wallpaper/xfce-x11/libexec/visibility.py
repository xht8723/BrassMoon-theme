"""DPMS, Xfce screensaver, and graphical logind session event sources."""
import ctypes as C
from pathlib import Path
import sys
from gi.repository import Gio, GLib, GLibUnix

FD_EVENTS = GLib.IOCondition.IN | GLib.IOCondition.HUP | GLib.IOCondition.ERR
FLAGS = Gio.DBusProxyFlags.DO_NOT_AUTO_START | Gio.DBusProxyFlags.GET_INVALIDATED_PROPERTIES

def proxy(bus, name, path, iface):
    return Gio.DBusProxy.new_for_bus_sync(bus, FLAGS, None, name, path, iface, None)

class Visibility:
    def __init__(self, session_pid):
        self.reasons = set()
        self.changed = None
        self.dpms = C.CDLL(str(Path(__file__).with_name('dpms.so')))
        self.dpms.apogee_open.restype = C.c_void_p
        for name in ('apogee_fd','apogee_state','apogee_close'):
            getattr(self.dpms,name).argtypes = [C.c_void_p]
        self.dpms.apogee_close.restype = None
        self.monitor = self.dpms.apogee_open()
        if self.monitor:
            self.dpms_event()
            if self.monitor:
                GLibUnix.fd_add_full(GLib.PRIORITY_DEFAULT, self.dpms.apogee_fd(self.monitor),
                                     FD_EVENTS, self.dpms_event, None)
        self.saver = proxy(Gio.BusType.SESSION, 'org.xfce.ScreenSaver',
                           '/org/xfce/ScreenSaver', 'org.xfce.ScreenSaver')
        self.saver.connect('notify::g-name-owner', self.read_saver)
        self.saver.connect('g-signal', self.saver_signal)
        self.read_saver()
        self.session_pid = session_pid
        self.login = None
        self.manager = proxy(Gio.BusType.SYSTEM, 'org.freedesktop.login1',
                             '/org/freedesktop/login1','org.freedesktop.login1.Manager')
        self.manager.connect('notify::g-name-owner',self.bind_login)
        self.bind_login()

    def set_reason(self, reason, inactive):
        previous = bool(self.reasons)
        if inactive: self.reasons.add(reason)
        else: self.reasons.discard(reason)
        if self.changed and previous != bool(self.reasons): self.changed()

    def dpms_event(self, *_):
        state = self.dpms.apogee_state(self.monitor)
        if state < 0:
            self.dpms.apogee_close(self.monitor)
            self.monitor = None
        self.set_reason('dpms', state > 0)
        return state >= 0

    def saver_signal(self, _proxy, _sender, signal, params):
        if signal == 'ActiveChanged':
            self.set_reason('screensaver', params.unpack()[0])

    def read_saver(self, *_):
        active = False
        if self.saver.get_name_owner():
            try:
                answer = self.saver.call_sync('GetActive',None,Gio.DBusCallFlags.NONE,2000,None)
                active = answer.unpack()[0]
            except GLib.Error as e: print(e, file=sys.stderr)
        self.set_reason('screensaver',active)

    def bind_login(self, *_):
        if self.login:
            self.login.disconnect(self.login_listener)
            self.login = None
        if self.manager.get_name_owner():
            try:
                path, = self.manager.call_sync('GetSessionByPID',GLib.Variant('(u)',(self.session_pid,)),
                                               Gio.DBusCallFlags.NONE,2000,None).unpack()
                self.login = proxy(Gio.BusType.SYSTEM, 'org.freedesktop.login1',path,
                                   'org.freedesktop.login1.Session')
                self.login_listener = self.login.connect('g-properties-changed',self.read_lock)
            except GLib.Error as e: print(e,file=sys.stderr)
        self.read_lock()

    def read_lock(self, *_):
        value = self.login.get_cached_property('LockedHint') if self.login else None
        self.set_reason('locked', value is not None and value.unpack())
