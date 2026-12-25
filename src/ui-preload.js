const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  call: (name, ...args) => ipcRenderer.invoke('ui', name, ...args),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onAskGroup: (cb) => ipcRenderer.on('ask-group', (_e, id) => cb(id)),
});
