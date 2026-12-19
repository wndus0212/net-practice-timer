const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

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
