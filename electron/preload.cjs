const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('desktop:get-info') || {
  version: '0.1.0',
  localServerUrl: '',
  lanUrls: [],
};

contextBridge.exposeInMainWorld('meoNoDesktop', {
  isDesktop: true,
  version: info.version,
  localServerUrl: info.localServerUrl,
  lanUrls: info.lanUrls,
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('desktop:is-fullscreen'),
  getUpdateStatus: () => ipcRenderer.invoke('desktop:get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-update'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('desktop:update-status', listener);
    return () => ipcRenderer.removeListener('desktop:update-status', listener);
  },
});
