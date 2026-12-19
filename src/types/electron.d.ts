export interface ElectronAPI {
  minimizeWindow: () => void;
  closeWindow: () => void;
  setAlwaysOnTop: (alwaysOnTop: boolean) => void;
  setMiniMode: (isMini: boolean) => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
