const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('host', {
  onConfig: (cb) => ipcRenderer.on('config', (_e, c) => cb(c)),
  onLevels: (cb) => ipcRenderer.on('levels', (_e, l) => cb(l)),
  report: (type, data) => ipcRenderer.send('wallpaper', type, data),
});
