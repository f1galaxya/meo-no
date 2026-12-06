const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const { autoUpdater } = require('electron-updater');

// Hardware GPU & frame-pacing switches must be set before app is ready.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('force-gpu-mem-available-mb', '2048');
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('use-angle', 'd3d11');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let embeddedServer = null;
let desktopInfo = {
  version: app.getVersion(),
  localServerUrl: '',
  lanUrls: [],
};

let updateState = {
  state: app.isPackaged ? 'idle' : 'dev',
  currentVersion: app.getVersion(),
  ...(app.isPackaged ? {} : { message: 'Chế độ dev — chỉ tự cập nhật ở bản cài đặt .exe.' }),
};

function broadcastUpdateState(patch) {
  updateState = {
    ...updateState,
    ...patch,
    currentVersion: app.getVersion(),
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:update-status', updateState);
  }
}

function formatUpdaterError(err) {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (/net::|ENOTFOUND|ECONN|timeout|404/i.test(raw)) {
    return 'Không thể kết nối GitHub Releases hoặc chưa có bản phát hành.';
  }
  return raw ? raw.slice(0, 140) : 'Kiểm tra cập nhật thất bại.';
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdateState({
      state: 'checking',
      latestVersion: undefined,
      percent: undefined,
      message: 'Đang kiểm tra bản cập nhật mới…',
    });
  });

  autoUpdater.on('update-available', (info) => {
    broadcastUpdateState({
      state: 'available',
      latestVersion: info && info.version ? String(info.version) : undefined,
      percent: undefined,
      message: `Có bản mới v${info && info.version ? info.version : ''}!`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastUpdateState({
      state: 'not-available',
      latestVersion: app.getVersion(),
      percent: undefined,
      message: 'Bạn đang dùng phiên bản mới nhất.',
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    const pct = progress && typeof progress.percent === 'number' ? Math.round(progress.percent) : 0;
    broadcastUpdateState({
      state: 'downloading',
      percent: pct,
      message: `Đang tải bản cập nhật (${pct}%)…`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastUpdateState({
      state: 'downloaded',
      latestVersion: info && info.version ? String(info.version) : updateState.latestVersion,
      percent: 100,
      message: 'Đã tải xong — bấm để cài đặt & khởi động lại.',
    });
  });

  autoUpdater.on('error', (err) => {
    broadcastUpdateState({
      state: 'error',
      percent: undefined,
      message: formatUpdaterError(err),
    });
  });
}

function resolveDistDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'dist')
    : path.resolve(__dirname, '../dist');
}

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '0.0.0.0');
  });
}

async function startEmbeddedServer() {
  const serverModulePath = path.resolve(__dirname, '../dist-electron/server.mjs');
  const mod = await import(pathToFileURL(serverModulePath).href);
  const { server } = mod.createServerApp({ distDir: resolveDistDir() });

  let actualPort;
  try {
    actualPort = await listenOnPort(server, 3000);
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      actualPort = await listenOnPort(server, 0);
    } else {
      throw err;
    }
  }

  embeddedServer = server;
  const lanIps = typeof mod.getLanIPv4Addresses === 'function' ? mod.getLanIPv4Addresses() : [];
  desktopInfo = {
    version: app.getVersion(),
    localServerUrl: `http://127.0.0.1:${actualPort}`,
    lanUrls: lanIps.map((ip) => `http://${ip}:${actualPort}`),
  };
}

function createMainWindow() {
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0e0b16',
    autoHideMenuBar: true,
    title: 'Mèo Nổ — Võ Lâm Kiếm Hiệp',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  void win.loadURL(desktopInfo.localServerUrl);
  mainWindow = win;
}

ipcMain.on('desktop:get-info', (event) => {
  event.returnValue = desktopInfo;
});

ipcMain.handle('desktop:toggle-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('desktop:is-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isFullScreen();
});

ipcMain.handle('desktop:get-update-state', () => updateState);

ipcMain.handle('desktop:check-update', async () => {
  if (!app.isPackaged) {
    broadcastUpdateState({
      state: 'dev',
      message: 'Chế độ dev — chỉ tự cập nhật ở bản cài đặt .exe.',
    });
    return updateState;
  }
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    broadcastUpdateState({
      state: 'error',
      message: formatUpdaterError(err),
    });
  }
  return updateState;
});

ipcMain.handle('desktop:download-update', async () => {
  if (!app.isPackaged) return updateState;
  if (updateState.state !== 'available' && updateState.state !== 'error') {
    return updateState;
  }
  try {
    broadcastUpdateState({
      state: 'downloading',
      percent: 0,
      message: 'Đang chuẩn bị tải bản cập nhật…',
    });
    await autoUpdater.downloadUpdate();
  } catch (err) {
    broadcastUpdateState({
      state: 'error',
      percent: undefined,
      message: formatUpdaterError(err),
    });
  }
  return updateState;
});

ipcMain.handle('desktop:install-update', () => {
  if (!app.isPackaged || updateState.state !== 'downloaded') return false;
  if (embeddedServer) {
    try {
      embeddedServer.close();
    } catch {
      // ignore close errors before installer launch
    }
    embeddedServer = null;
  }
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
  return true;
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (embeddedServer) {
    try {
      embeddedServer.close();
    } catch {
      // ignore close errors on shutdown
    }
    embeddedServer = null;
  }
});

app.whenReady()
  .then(async () => {
    setupAutoUpdater();
    await startEmbeddedServer();
    createMainWindow();
    if (app.isPackaged) {
      setTimeout(() => {
        void autoUpdater.checkForUpdates().catch(() => {});
      }, 4000);
    }
  })
  .catch((err) => {
    dialog.showErrorBox(
      'Không thể khởi động Mèo Nổ PC',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  });
