const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { quit: () => ipcRenderer.send('quit'), fullscreen: () => ipcRenderer.send('fullscreen'), spotify: { send: c => ipcRenderer.send('spotify', String(c)), on: f => ipcRenderer.on('spotify', (_, s) => f(s)) } });
