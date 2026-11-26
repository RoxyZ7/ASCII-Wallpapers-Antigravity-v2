'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wallpaperInstaller', {
  getMeta: () => ipcRenderer.invoke('installer:get-meta'),
  getStatus: (customPath) => ipcRenderer.invoke('installer:status', customPath),
  runAction: (action, customPath) => ipcRenderer.invoke('installer:run', action, customPath),
  browse: () => ipcRenderer.invoke('installer:browse'),
  quitApp: (archivePath) => ipcRenderer.invoke('installer:quit-app', archivePath),
  launchApp: (archivePath) => ipcRenderer.invoke('installer:launch-app', archivePath),
  revealPath: (targetPath) => ipcRenderer.invoke('installer:reveal-path', targetPath),
  openExternal: (url) => ipcRenderer.invoke('installer:open-external', url)
});
