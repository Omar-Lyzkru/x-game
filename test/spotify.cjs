// Checks the remote in spotify.cjs against a stand-in player, not Spotify itself. Linux: needs dbus-run-session and a Python with dbus and gi (PYTHON=...). Windows: build test/player with dotnet first.
const { spawn } = require('child_process'), path = require('path'), open = require('../spotify.cjs'), win = process.platform === 'win32'; let bad = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) bad++ }, wait = ms => new Promise(r => setTimeout(r, ms));
if (!win && !process.env.X_BUS) { const p = spawn('dbus-run-session', ['--', process.execPath, __filename], { env: { ...process.env, X_BUS: '1' }, stdio: 'inherit' }); p.on('exit', c => process.exit(c ?? 1)); return }
(async () => {
  const seen = [], until = async (f, ms = 15000) => { for (let t = 0; t < ms; t += 100) { if (seen.length && f(seen.at(-1))) return true; await wait(100) } return false }, name = 'xgametest', r = open(s => { seen.push(s); console.log('    ', JSON.stringify(s)) }, name);
  ok(await until(s => ['none', 'quiet'].includes(s.st)), 'says when no player is there');
  const fake = win ? spawn(path.join(__dirname, 'player', 'out', 'xgametest.exe'), { stdio: 'inherit' }) : spawn(process.env.PYTHON || 'python3', [path.join(__dirname, 'player', 'player.py')], { stdio: 'inherit' });
  ok(await until(s => /^Song \u00e9 "1"$/.test(s.title) && s.by, 30000), 'sees the song and who it is by');
  r.send('play'); ok(await until(s => s.st === 'playing'), 'play'); r.send('pause'); ok(await until(s => s.st === 'paused'), 'pause'); r.send('next'); ok(await until(s => /"2"$/.test(s.title)), 'next song'); r.send('prev'); ok(await until(s => /"1"$/.test(s.title)), 'song before'); const n = seen.length; r.send('rm -rf'); await wait(1500); ok(seen.length === n, 'nothing else is passed on');
  fake.kill(); ok(await until(s => ['none', 'quiet'].includes(s.st)), 'notices when it is closed'); r.stop(); await wait(300); process.exit(bad ? 1 : 0) })();
