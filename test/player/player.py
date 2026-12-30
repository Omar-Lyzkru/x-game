# A stand-in music player on the session bus, for test/spotify.cjs
import dbus, dbus.service, dbus.mainloop.glib
from gi.repository import GLib
I = 'org.mpris.MediaPlayer2.Player'
class Player(dbus.service.Object):
    st, n = 'Paused', 1
    @dbus.service.method('org.freedesktop.DBus.Properties', in_signature='s', out_signature='a{sv}')
    def GetAll(self, i): return {'PlaybackStatus': self.st, 'CanGoNext': True, 'Metadata': dbus.Dictionary({'xesam:album': 'Not this', 'xesam:artist': dbus.Array(['One', 'Two'], signature='s'), 'xesam:title': 'Song \u00e9 "%d"' % self.n}, signature='sv')}
    @dbus.service.method(I)
    def Play(self): self.st = 'Playing'
    @dbus.service.method(I)
    def Pause(self): self.st = 'Paused'
    @dbus.service.method(I)
    def Next(self): self.n += 1
    @dbus.service.method(I)
    def Previous(self): self.n -= 1
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus(); name = dbus.service.BusName('org.mpris.MediaPlayer2.xgametest', bus); p = Player(bus, '/org/mpris/MediaPlayer2')
GLib.MainLoop().run()
