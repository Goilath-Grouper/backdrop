const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('host', {
  onConfig: (cb) => ipcRenderer.on('config', (_e, c) => cb(c)),
  onSong: (cb) => ipcRenderer.on('song', (_e, s) => cb(s)),
  onLevels: (cb) => ipcRenderer.on('levels', (_e, l) => cb(l)),
  report: (type, data) => ipcRenderer.send('wallpaper', type, data),
});
