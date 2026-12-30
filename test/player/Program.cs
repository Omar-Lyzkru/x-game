// A stand-in music player on Windows, for test/spotify.cjs: a real media session, without any sound
using Windows.Media; using Windows.Media.Playback;
var m = new MediaPlayer(); m.CommandManager.IsEnabled = false; var c = m.SystemMediaTransportControls; int n = 1;
void Show() { var d = c.DisplayUpdater; d.Type = MediaPlaybackType.Music; d.MusicProperties.Title = $"Song \u00e9 \"{n}\""; d.MusicProperties.Artist = "One, Two"; d.Update(); }
c.IsEnabled = c.IsPlayEnabled = c.IsPauseEnabled = c.IsNextEnabled = c.IsPreviousEnabled = true;
c.ButtonPressed += (_, e) => { switch (e.Button) { case SystemMediaTransportControlsButton.Play: c.PlaybackStatus = MediaPlaybackStatus.Playing; break; case SystemMediaTransportControlsButton.Pause: c.PlaybackStatus = MediaPlaybackStatus.Paused; break; case SystemMediaTransportControlsButton.Next: n++; Show(); break; case SystemMediaTransportControlsButton.Previous: n--; Show(); break; } };
c.PlaybackStatus = MediaPlaybackStatus.Paused; Show(); System.Console.WriteLine("player is up"); System.Threading.Thread.Sleep(-1);
