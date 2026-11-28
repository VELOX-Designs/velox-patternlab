'use strict';
// VELOX PatternLab - Electron main process: window, file dialogs, auto update (GitHub releases).
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

if (process.env.VPL_USERDATA) app.setPath('userData', process.env.VPL_USERDATA);

let win = null;
let pendingOpen = null;

function fileArg(argv) {
  return argv.slice(1).find((a) => /\.vxpat$/i.test(a) && fs.existsSync(a)) || null;
}

function sendOpen(file) {
  if (!file) return;
  if (!win || win.webContents.isLoading()) { pendingOpen = file; return; }
  win.webContents.send('open-path', { name: path.basename(file), data: fs.readFileSync(file) });
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', (_e, argv) => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  sendOpen(fileArg(argv));
});

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1180, minHeight: 700,
    backgroundColor: '#08090a', show: false,
    title: 'VELOX PatternLab',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0e1012', symbolColor: '#c6ccd3', height: 48 },
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  if (process.env.VPL_DEV_URL) win.loadURL(process.env.VPL_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.on('did-finish-load', () => { if (pendingOpen) { const f = pendingOpen; pendingOpen = null; sendOpen(f); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  pendingOpen = fileArg(process.argv);
  createWindow();
  setupUpdater();
});
app.on('window-all-closed', () => app.quit());

// ------------------------------------------------------------ IPC
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:saveFile', async (_e, name, data, filters) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), name), filters });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});
ipcMain.handle('app:openFile', async (_e, filters) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  return { name: path.basename(f), data: fs.readFileSync(f) };
});
ipcMain.on('app:openUrl', (_e, u) => { if (/^https?:/.test(u)) shell.openExternal(u); });

// ------------------------------------------------------------ auto update (GitHub releases)
let updater = null; let readyVersion = null;
const send = (state, data = {}) => { if (win && !win.isDestroyed()) win.webContents.send('update', { state, ...data }); };
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('checking-for-update', () => send('checking'));
    updater.on('update-available', (i) => send('available', { version: i.version }));
    updater.on('update-not-available', () => send('none'));
    updater.on('download-progress', (p) => send('progress', { percent: p.percent }));
    updater.on('update-downloaded', (i) => { readyVersion = i.version; send('ready', { version: i.version }); });
    updater.on('error', (e) => send('error', { message: String((e && e.message) || e).slice(0, 300) }));
    setTimeout(() => updater.checkForUpdates().catch(() => { }), 4000);
    setInterval(() => { if (!readyVersion) updater.checkForUpdates().catch(() => { }); }, 30 * 60 * 1000);
  } catch (e) { console.warn('updater', e); }
}
ipcMain.handle('update:check', async () => {
  if (!updater) { send('dev'); return { state: 'dev' }; }
  if (readyVersion) { send('ready', { version: readyVersion }); return { state: 'ready' }; }
  try { await updater.checkForUpdates(); return { state: 'ok' }; }
  catch (e) { return { state: 'error', message: String(e && e.message || e) }; }
});
ipcMain.on('update:install', () => { if (updater && readyVersion) setImmediate(() => updater.quitAndInstall(true, true)); });
