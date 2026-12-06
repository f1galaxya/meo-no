const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');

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
    await startEmbeddedServer();
    createMainWindow();
  })
  .catch((err) => {
    dialog.showErrorBox(
      'Không thể khởi động Mèo Nổ PC',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  });
