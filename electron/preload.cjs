const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  setAlwaysOnTop: (alwaysOnTop) => ipcRenderer.send('window-always-on-top', alwaysOnTop),
  setMiniMode: (isMini) => ipcRenderer.send('window-set-mini-mode', isMini),
  readMetronomeSound: (preset, kind) => ipcRenderer.invoke('read-metronome-sound', preset, kind),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  openExternalUrl: (url) => ipcRenderer.invoke('open-external-url', url),
  onUpdateDownloadProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('update-download-progress', listener);
    return () => ipcRenderer.removeListener('update-download-progress', listener);
  },
});
