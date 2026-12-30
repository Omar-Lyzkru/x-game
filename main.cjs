// Desktop shell. The game is served from inside the app over app://, so nothing touches the network.
const { app, BrowserWindow, protocol, net, ipcMain, shell, Menu } = require('electron');
const spotify = require('./spotify.cjs'), path = require('path'), { pathToFileURL } = require('url');
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('ignore-gpu-blocklist');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);
const root = path.join(__dirname, 'app'); let win, tune = null;
function open() {
  win = new BrowserWindow({ width: 1280, height: 720, minWidth: 800, minHeight: 500, backgroundColor: '#17110f', title: 'X', icon: path.join(__dirname, 'build', 'icon.png'), show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: true } });
  win.once('ready-to-show', () => { win.maximize(); win.show() }); win.loadURL('app://game/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' } }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault() });
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault() } if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools() });
}
if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', r => { const f = path.normalize(path.join(root, decodeURIComponent(new URL(r.url).pathname))); if (!f.startsWith(root + path.sep)) return new Response('Not found', { status: 404 }); return net.fetch(pathToFileURL(f).toString()) });
    ipcMain.on('quit', () => app.quit()); ipcMain.on('fullscreen', () => win.setFullScreen(!win.isFullScreen()));
    /* the Spotify app on this computer (spotify.cjs). Nothing runs until you choose it on the phone in the game */
    ipcMain.on('spotify', (e, c) => { if (e.sender !== win?.webContents) return; if (c === 'off') { tune?.stop(); tune = null; return } if (c === 'open') { shell.openExternal('spotify:').catch(() => { }); return } tune ||= spotify(s => { if (win && !win.isDestroyed()) win.webContents.send('spotify', s) }); if (c !== 'on') tune.send(c) }); open();
  }); app.on('window-all-closed', () => app.quit()); app.on('will-quit', () => tune?.stop());
}
