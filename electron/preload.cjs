const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  getLicenseState: (clientHints) => ipcRenderer.invoke('license:get-state', clientHints),
  activateLicense: (rawKey) => ipcRenderer.invoke('license:activate', rawKey),
});
