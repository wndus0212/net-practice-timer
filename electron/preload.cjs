const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  setAlwaysOnTop: (alwaysOnTop) => ipcRenderer.send('window-always-on-top', alwaysOnTop),
  setMiniMode: (isMini) => ipcRenderer.send('window-set-mini-mode', isMini),
});
