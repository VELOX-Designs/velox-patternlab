'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('velox', {
  version: () => ipcRenderer.invoke('app:version'),
  saveFile: (name, data, filters) => ipcRenderer.invoke('app:saveFile', name, data, filters),
  openFile: (filters) => ipcRenderer.invoke('app:openFile', filters),
  openUrl: (u) => ipcRenderer.send('app:openUrl', u),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, s) => cb(s)),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onOpenPath: (cb) => ipcRenderer.on('open-path', (_e, f) => cb({ name: f.name, data: f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength) })),
});
