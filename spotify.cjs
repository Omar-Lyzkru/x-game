// A remote for the Spotify app on this computer. It uses the same controls as the media keys on a keyboard: on Windows the system's list of players, on Linux MPRIS.
// It needs no account, key or password, sends nothing to the internet, and only ever looks at Spotify. The songs keep playing in Spotify itself.
const { spawn, execFile } = require('child_process');
const CMD = new Set(['play', 'pause', 'next', 'prev']), clean = s => String(s || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 120);

/* Windows: one small PowerShell that stays open. It writes a line whenever something has changed, and reads one word at a time */
const PS = String.raw`
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $as = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*1' } | Select-Object -First 1
  function Wait($op, $type) { $t = $as.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(4000)) { throw 'slow' }; $t.Result }
  $M = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $I = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $all = Wait ($M::RequestAsync()) $M
} catch { [Console]::Out.WriteLine('{"st":"cannot"}'); exit }
$in = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()) # [Console]::In would wait for a line and hold everything up
$read = $in.ReadLineAsync(); $old = ''; $n = 0
while ($true) {
  $cmd = $null; if ($read.Wait(200)) { $cmd = $read.Result; if ($null -eq $cmd) { exit }; $read = $in.ReadLineAsync() }
  $n++; if (-not $cmd -and $n % 5) { continue }
  $o = @{ st = 'none' }
  try {
    $s = $all.GetSessions() | Where-Object { $_.SourceAppUserModelId -match $env:X_PLAYER } | Select-Object -First 1
    if ($s) {
      if ($cmd -eq 'play') { $null = Wait ($s.TryPlayAsync()) ([bool]) } elseif ($cmd -eq 'pause') { $null = Wait ($s.TryPauseAsync()) ([bool]) } elseif ($cmd -eq 'next') { $null = Wait ($s.TrySkipNextAsync()) ([bool]) } elseif ($cmd -eq 'prev') { $null = Wait ($s.TrySkipPreviousAsync()) ([bool]) }
      $p = Wait ($s.TryGetMediaPropertiesAsync()) $I; $o = @{ st = $(if ("$($s.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing') { 'playing' } else { 'paused' }); title = "$($p.Title)"; by = "$($p.Artist)" }
    } elseif (Get-Process $env:X_PLAYER -ErrorAction SilentlyContinue) { $o = @{ st = 'quiet' } }
  } catch { }
  $j = $o | ConvertTo-Json -Compress; if ($j -ne $old) { $old = $j; [Console]::Out.WriteLine($j) }
}`;
function windows(name, say) {
  const env = { ...process.env, X_PLAYER: name }, p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); let rest = '';
  p.stdout.setEncoding('utf8'); p.stdout.on('data', d => { const l = (rest + d).split(/\r?\n/); rest = l.pop(); for (const s of l) try { say(JSON.parse(s)) } catch { } }); p.on('error', () => say({ st: 'cannot' })); p.stdin.on('error', () => { }); p.on('exit', () => say({ st: 'cannot' }));
  return { send: c => p.stdin.write(c + '\n'), stop() { p.removeAllListeners('exit'); p.stdin.end(); p.kill() } } }

/* Linux: ask the session bus once a second */
const read = s => { const one = k => (new RegExp(`string "${k}"\\s+variant\\s+string "(.*)"`).exec(s) || [])[1], by = (/string "xesam:artist"\s+variant\s+array \[([\s\S]*?)\]/.exec(s) || [])[1] || ''; return { st: one('PlaybackStatus') === 'Playing' ? 'playing' : 'paused', title: one('xesam:title') || '', by: [...by.matchAll(/string "(.*)"/g)].map(m => m[1]).join(', ') } };
function linux(name, say) {
  const to = 'org.mpris.MediaPlayer2.' + name, call = (m, ...a) => new Promise(y => execFile('dbus-send', ['--session', '--print-reply', '--reply-timeout=2000', '--dest=' + to, '/org/mpris/MediaPlayer2', m, ...a], { timeout: 3000, maxBuffer: 1 << 20 }, (e, out) => y(e ? (e.code === 'ENOENT' ? 'cannot' : null) : out))); let busy = false, off = false;
  const look = async () => { if (busy || off) return; busy = true; const r = await call('org.freedesktop.DBus.Properties.GetAll', 'string:org.mpris.MediaPlayer2.Player'); busy = false; if (!off) say(r === 'cannot' ? { st: 'cannot' } : r ? read(r) : { st: 'none' }) }, t = setInterval(look, 1000); look();
  return { async send(c) { await call('org.mpris.MediaPlayer2.Player.' + { play: 'Play', pause: 'Pause', next: 'Next', prev: 'Previous' }[c]); setTimeout(look, 250) }, stop() { off = true; clearInterval(t) } } }

/* say({st, title, by}) is called when something changes. st: playing, paused, quiet (open, but nothing played yet), none (not running), cannot (not on this computer) */
module.exports = (say, name = 'spotify') => {
  let old = ''; const tell = s => { const o = { st: s.st, title: clean(s.title), by: clean(s.by) }, j = JSON.stringify(o); if (j !== old) { old = j; say(o) } }, go = { win32: windows, linux }[process.platform], p = go ? go(name, tell) : null; if (!p) tell({ st: 'cannot' });
  return { send(c) { if (p && CMD.has(c)) p.send(c) }, stop() { p?.stop() } } };
