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
});
