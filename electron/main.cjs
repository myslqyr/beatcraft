const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'BeatCraft — 专业鼓谱编辑器',
    backgroundColor: '#1b1f27',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  buildMenu();
}

function sendMenuAction(action) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu:action', action);
  }
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '新建鼓谱', accelerator: 'CmdOrCtrl+N', click: () => sendMenuAction('new') },
        { label: '打开工程...', accelerator: 'CmdOrCtrl+O', click: () => sendMenuAction('open') },
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('save') },
        { label: '另存为...', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenuAction('saveAs') },
        { type: 'separator' },
        { label: '导出 PDF...', click: () => sendMenuAction('exportPdf') },
        { label: '打印...', accelerator: 'CmdOrCtrl+P', click: () => sendMenuAction('print') },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => sendMenuAction('undo') },
        { label: '重做', accelerator: 'CmdOrCtrl+Y', click: () => sendMenuAction('redo') },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '切换全屏', role: 'togglefullscreen' },
        { label: '开发者工具', role: 'toggleDevTools' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// IPC: Open .bcraft / .json file
ipcMain.handle('file:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开 BeatCraft 鼓谱工程',
    filters: [
      { name: 'BeatCraft 鼓谱 (*.bcraft, *.json)', extensions: ['bcraft', 'json'] },
      { name: '所有文件', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }
  const filePath = result.filePaths[0];
  const content = fs.readFileSync(filePath, 'utf-8');
  return { canceled: false, filePath, content };
});

// IPC: Save file
ipcMain.handle('file:save', async (_event, { filePath, content, defaultName }) => {
  let targetPath = filePath;
  if (!targetPath) {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '保存 BeatCraft 鼓谱工程',
      defaultPath: defaultName || 'score.bcraft',
      filters: [
        { name: 'BeatCraft 鼓谱 (*.bcraft)', extensions: ['bcraft'] },
        { name: 'JSON 文件 (*.json)', extensions: ['json'] },
      ],
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    targetPath = result.filePath;
  }
  fs.writeFileSync(targetPath, content, 'utf-8');
  return { canceled: false, filePath: targetPath };
});

// IPC: Save As
ipcMain.handle('file:saveAs', async (_event, { content, defaultName }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '另存为 BeatCraft 鼓谱工程',
    defaultPath: defaultName || 'score.bcraft',
    filters: [
      { name: 'BeatCraft 鼓谱 (*.bcraft)', extensions: ['bcraft'] },
      { name: 'JSON 文件 (*.json)', extensions: ['json'] },
    ],
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }
  fs.writeFileSync(result.filePath, content, 'utf-8');
  return { canceled: false, filePath: result.filePath };
});

// IPC: Export A4 PDF
ipcMain.handle('file:exportPdf', async (_event, { defaultName }) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出鼓谱 PDF',
      defaultPath: defaultName || 'drum-score.pdf',
      filters: [{ name: 'PDF 文档 (*.pdf)', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const pdfBuffer = await mainWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });
    fs.writeFileSync(result.filePath, pdfBuffer);
    return { canceled: false, filePath: result.filePath };
  } catch (err) {
    return { canceled: false, error: err instanceof Error ? err.message : String(err) };
  }
});

// IPC: Print
ipcMain.handle('file:print', async () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.print({ silent: false, printBackground: true });
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
