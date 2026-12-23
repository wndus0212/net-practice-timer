export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseNotes: string;
  releaseUrl: string;
  installerName: string | null;
  installerSize: number;
  error?: string;
}

export interface UpdateDownloadProgress {
  percent: number;
  transferred: number;
  total: number;
}

export interface ElectronAPI {
  minimizeWindow: () => void;
  closeWindow: () => void;
  setAlwaysOnTop: (alwaysOnTop: boolean) => void;
  setMiniMode: (isMini: boolean) => void;
  readMetronomeSound?: (preset: string, kind: 'accent' | 'normal') => Promise<Uint8Array | null>;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: () => Promise<UpdateCheckResult>;
  downloadUpdate?: () => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  installUpdate?: () => Promise<{ ok: boolean; error?: string }>;
  openExternalUrl?: (url: string) => Promise<boolean>;
  onUpdateDownloadProgress?: (callback: (progress: UpdateDownloadProgress) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
