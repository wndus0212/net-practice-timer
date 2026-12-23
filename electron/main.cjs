const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs');
const https = require('https');
const path = require('path');
const { pathToFileURL } = require('url');

const GITHUB_OWNER = 'wndus0212';
const GITHUB_REPO = 'net-practice-timer';
const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

let latestReleaseCache = null;
let downloadedInstallerPath = null;
let isDownloadingUpdate = false;

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `Net-Practice-Timer/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 15000,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`GitHub API HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('업데이트 서버 응답 시간이 초과되었습니다.'));
    });
    req.on('error', reject);
  });
}

function downloadFileWithRedirect(urlString, destPath, onProgress, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) {
      reject(new Error('다운로드 리다이렉트 횟수를 초과했습니다.'));
      return;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(urlString);
    } catch {
      reject(new Error('올바르지 않은 다운로드 URL입니다.'));
      return;
    }

    if (parsedUrl.protocol !== 'https:' || !ALLOWED_DOWNLOAD_HOSTS.has(parsedUrl.hostname)) {
      reject(new Error(`신뢰할 수 없는 다운로드 호스트입니다: ${parsedUrl.hostname}`));
      return;
    }

    const req = https.get(
      parsedUrl,
      {
        headers: { 'User-Agent': `Net-Practice-Timer/${app.getVersion()}` },
        timeout: 30000,
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsedUrl).toString();
          resolve(downloadFileWithRedirect(nextUrl, destPath, onProgress, redirectCount + 1));
          return;
        }

        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`다운로드 실패 (HTTP ${res.statusCode})`));
          return;
        }

        const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let transferred = 0;
        const partPath = `${destPath}.part`;
        const fileStream = fs.createWriteStream(partPath);

        res.on('data', (chunk) => {
          transferred += chunk.length;
          if (onProgress) {
            const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
            onProgress({ percent, transferred, total });
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(async () => {
            try {
              await fs.promises.rename(partPath, destPath);
              resolve(destPath);
            } catch (err) {
              reject(err);
            }
          });
        });

        const cleanupOnError = (err) => {
          fileStream.destroy();
          fs.promises.unlink(partPath).catch(() => {});
          reject(err);
        };

        res.on('error', cleanupOnError);
        fileStream.on('error', cleanupOnError);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('다운로드 응답 시간이 초과되었습니다.'));
    });
    req.on('error', reject);
  });
}

// Enable WinRT MIDI for multi-client sharing with DAWs (Ableton, Cubase, FL Studio, etc.)
app.commandLine.appendSwitch('enable-winrt-midi');

let mainWindow = null;

const FULL_WIDTH = 440;
const FULL_HEIGHT = 740;
const MINI_WIDTH = 340;
const MINI_HEIGHT = 135;

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'Net Practice Timer',
    width: FULL_WIDTH,
    height: FULL_HEIGHT,
    minWidth: 320,
    minHeight: 120,
    icon: path.join(__dirname, '../build/icon.ico'),
    frame: false, // Frameless for modern custom titlebar & mini widget mode
    transparent: false,
    backgroundColor: '#14191f',
    alwaysOnTop: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // Prevent background suspension when minimized or unfocused
    },
  });

  // Safe external navigation: Open external links in default browser only
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      require('electron').shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Block unexpected navigations (e.g. accidental file/URL drag-and-drop onto frameless window)
  const appIndexUrl = pathToFileURL(path.join(__dirname, '../dist/index.html')).href.toLowerCase();
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && navigationUrl.startsWith(devUrl)) {
      return;
    }
    if (navigationUrl.toLowerCase() === appIndexUrl) {
      return;
    }
    event.preventDefault();
  });

  // Restrict permissions strictly to microphone and non-sysex MIDI on trusted app origins
  const allowedPermissions = new Set(['media', 'midi']);
  const isTrustedOrigin = (webContents) => {
    if (!webContents) return false;
    const url = webContents.getURL();
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && url.startsWith(devUrl)) return true;
    return url.toLowerCase().startsWith('file://');
  };
  mainWindow.webContents.session.setPermissionCheckHandler((webContents, permission) => {
    return isTrustedOrigin(webContents) && allowedPermissions.has(permission);
  });
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(isTrustedOrigin(webContents) && allowedPermissions.has(permission));
  });
  mainWindow.webContents.session.setDevicePermissionHandler(() => false);

  const startUrl = process.env.VITE_DEV_SERVER_URL || `file://${path.join(__dirname, '../dist/index.html')}`;
  
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(startUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Register IPC handlers once at process level to prevent duplicate listener leaks
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.on('window-always-on-top', (event, alwaysOnTop) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(Boolean(alwaysOnTop), 'floating');
  }
});

ipcMain.on('window-set-mini-mode', (event, isMini) => {
  if (!mainWindow) return;
  if (isMini) {
    mainWindow.setResizable(true);
    mainWindow.setSize(MINI_WIDTH, MINI_HEIGHT, true);
  } else {
    mainWindow.setSize(FULL_WIDTH, FULL_HEIGHT, true);
  }
});

const VALID_METRONOME_PRESETS = new Set(['classic', 'mechanical', 'woodblock', 'rimshot', 'hihat', 'snare']);
const VALID_METRONOME_KINDS = new Set(['accent', 'normal']);

ipcMain.handle('read-metronome-sound', async (_event, preset, kind) => {
  if (typeof preset !== 'string' || typeof kind !== 'string') return null;
  if (!VALID_METRONOME_PRESETS.has(preset) || !VALID_METRONOME_KINDS.has(kind)) return null;

  const candidates = [
    path.join(__dirname, '../dist/sounds/metronome', preset, `${kind}.wav`),
    path.join(__dirname, '../public/sounds/metronome', preset, `${kind}.wav`),
  ];

  for (const filePath of candidates) {
    try {
      const data = await fs.promises.readFile(filePath);
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    } catch {
      // Try next candidate path
    }
  }
  return null;
});

ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('check-for-updates', async () => {
  const currentVersion = app.getVersion();
  try {
    const release = await fetchJson(RELEASES_API_URL);
    const latestVersion = String(release.tag_name || '').replace(/^v/i, '');
    const assets = Array.isArray(release.assets) ? release.assets : [];

    // Prefer NSIS Setup installer (.exe), fallback to portable .exe
    const installerAsset =
      assets.find((a) => typeof a.name === 'string' && /setup.*\.exe$/i.test(a.name)) ||
      assets.find((a) => typeof a.name === 'string' && /\.exe$/i.test(a.name));

    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    const releaseUrl =
      typeof release.html_url === 'string' && release.html_url.startsWith('https://github.com/')
        ? release.html_url
        : `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

    latestReleaseCache = {
      latestVersion,
      releaseUrl,
      installerName: installerAsset?.name || null,
      installerUrl: installerAsset?.browser_download_url || null,
      installerSize: installerAsset?.size || 0,
    };

    return {
      ok: true,
      currentVersion,
      latestVersion: latestVersion || currentVersion,
      hasUpdate,
      releaseNotes: typeof release.body === 'string' ? release.body : '',
      releaseUrl,
      installerName: latestReleaseCache.installerName,
      installerSize: latestReleaseCache.installerSize,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseNotes: '',
      releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
      installerName: null,
      installerSize: 0,
      error: err instanceof Error ? err.message : '업데이트 확인에 실패했습니다.',
    };
  }
});

ipcMain.handle('download-update', async () => {
  if (isDownloadingUpdate) {
    return { ok: false, error: '이미 업데이트 파일을 다운로드 중입니다.' };
  }
  if (!latestReleaseCache?.installerUrl || !latestReleaseCache?.installerName) {
    return { ok: false, error: '다운로드할 설치 파일 정보가 없습니다. 먼저 업데이트를 확인해 주세요.' };
  }

  const safeFileName = path.basename(latestReleaseCache.installerName);
  if (!safeFileName.toLowerCase().endsWith('.exe')) {
    return { ok: false, error: '지원하지 않는 설치 파일 형식입니다.' };
  }

  const destPath = path.join(app.getPath('temp'), safeFileName);
  isDownloadingUpdate = true;
  downloadedInstallerPath = null;

  try {
    let lastSentPercent = -1;
    await downloadFileWithRedirect(latestReleaseCache.installerUrl, destPath, (progress) => {
      if (progress.percent !== lastSentPercent || progress.percent === 100) {
        lastSentPercent = progress.percent;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('update-download-progress', progress);
        }
      }
    });
    downloadedInstallerPath = destPath;
    return { ok: true, filePath: destPath };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '설치 파일 다운로드에 실패했습니다.',
    };
  } finally {
    isDownloadingUpdate = false;
  }
});

ipcMain.handle('install-update', async () => {
  if (!downloadedInstallerPath) {
    return { ok: false, error: '다운로드된 설치 파일이 없습니다.' };
  }
  try {
    await fs.promises.access(downloadedInstallerPath, fs.constants.R_OK);
    const errMsg = await shell.openPath(downloadedInstallerPath);
    if (errMsg) {
      return { ok: false, error: `설치 프로그램 실행 실패: ${errMsg}` };
    }
    setTimeout(() => {
      app.quit();
    }, 300);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '설치 프로그램을 실행할 수 없습니다.',
    };
  }
});

ipcMain.handle('open-external-url', async (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://github.com/') || url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

// Enforce single instance to prevent localStorage race conditions and audio/MIDI device conflicts
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
