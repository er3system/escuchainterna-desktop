const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('titleBar', Object.freeze({
  ready: () => ipcRenderer.send('desktop:title-bar-ready'),
  openMenu: (index, x) => { if (Number.isInteger(index) && Number.isFinite(x)) ipcRenderer.send('desktop:title-bar-menu', { index, x }); },
  release: () => ipcRenderer.send('desktop:title-bar-release'),
  onState: listener => { ipcRenderer.on('title-bar:state', (_event, state) => listener(state)); },
  onOpen: listener => { ipcRenderer.on('title-bar:open', (_event, index) => listener(index)); },
}));
