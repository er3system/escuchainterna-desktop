const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cloudWindow', Object.freeze({
  send: (type, value) => { if (['ready', 'done', 'lost', 'code', 'print', 'pdf', 'cancel', 'skip', 'folder'].includes(type)) ipcRenderer.send('desktop:cloud-window', { type, value: typeof value === 'string' ? value.slice(0, 100) : undefined }); },
  onCode: listener => { ipcRenderer.on('desktop:cloud-code-value', (_event, code) => listener(code)); },
  onSaved: listener => { ipcRenderer.on('desktop:cloud-code-saved', (_event, ok) => listener(ok)); },
}));
