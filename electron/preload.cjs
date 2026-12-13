const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (args) => ipcRenderer.invoke('file:save', args),
  saveFileAs: (args) => ipcRenderer.invoke('file:saveAs', args),
  exportPdf: (args) => ipcRenderer.invoke('file:exportPdf', args),
  printScore: () => ipcRenderer.invoke('file:print'),
  onMenuAction: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('menu:action', handler);
    return () => ipcRenderer.removeListener('menu:action', handler);
  },
});
