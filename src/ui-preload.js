const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  call: (name, ...args) => ipcRenderer.invoke('ui', name, ...args),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onPod: (cb) => ipcRenderer.on('pod', (_e, what) => cb(what)),
  onClosing: (cb) => ipcRenderer.on('closing', () => cb()),
  onAskGroup: (cb) => ipcRenderer.on('ask-group', (_e, id) => cb(id)),
});
