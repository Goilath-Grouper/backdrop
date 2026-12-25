const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('host', {
  onConfig: (cb) => ipcRenderer.on('config', (_e, c) => cb(c)),
  onSong: (cb) => ipcRenderer.on('song', (_e, s) => cb(s)),
  onLyrics: (cb) => ipcRenderer.on('lyrics', (_e, l) => cb(l)),
  onBeat: (cb) => ipcRenderer.on('beat', (_e, b) => cb(b)),
  onSample: (cb) => ipcRenderer.on('sample', () => cb()),
  onLevels: (cb) => ipcRenderer.on('levels', (_e, l) => cb(l)),
  report: (type, data) => ipcRenderer.send('wallpaper', type, data),
});
