'use strict';

const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const core = require('./lib/core.cjs');

let mainWindow = null;

function createWindow() {
  const isMac = process.platform === 'darwin';

  mainWindow = new BrowserWindow({
    width: 580,
    height: 700,
    minWidth: 500,
    minHeight: 600,
    backgroundColor: '#09090b',
    title: 'ASCII Wallpapers Installer',
    show: false,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 16 },
          vibrancy: 'under-window',
          visualEffectState: 'active'
        }
      : {
          autoHideMenuBar: true
        }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

ipcMain.handle('installer:get-meta', () => ({
  version: app.getVersion(),
  platform: process.platform,
  arch: process.arch
}));

ipcMain.handle('installer:status', async (_event, customPath) => {
  return core.detectStatus(typeof customPath === 'string' ? customPath : '');
});

ipcMain.handle('installer:run', async (_event, action, customPath) => {
  return core.runAction(action, typeof customPath === 'string' ? customPath : '');
});

ipcMain.handle('installer:browse', async () => {
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';

  const result = await dialog.showOpenDialog(mainWindow, {
    title: isMac
      ? 'Select Antigravity.app or app.asar'
      : 'Select Antigravity folder or app.asar',
    defaultPath: isMac
      ? '/Applications'
      : isWin
        ? process.env.LOCALAPPDATA || 'C:\\Program Files'
        : '/opt',
    properties: isMac ? ['openFile'] : ['openFile', 'openDirectory'],
    filters: isMac
      ? [{ name: 'Antigravity App or ASAR', extensions: ['app', 'asar'] }]
      : [{ name: 'ASAR Archive', extensions: ['asar'] }]
  });

  if (result.canceled || !result.filePaths.length) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('installer:quit-app', async (_event, archivePath) => {
  return core.quitAntigravity(typeof archivePath === 'string' ? archivePath : '');
});

ipcMain.handle('installer:launch-app', async (_event, archivePath) => {
  const target = core.getAppLaunchTarget(typeof archivePath === 'string' ? archivePath : '');
  if (!target) {
    return { ok: false, message: 'Could not locate Antigravity executable to launch.' };
  }

  try {
    if (process.platform === 'darwin') {
      const child = spawn('open', ['-a', target], { detached: true, stdio: 'ignore' });
      child.unref();
      return { ok: true };
    }
    if (process.platform === 'win32') {
      const errMsg = await shell.openPath(target);
      return errMsg ? { ok: false, message: errMsg } : { ok: true };
    }
    const child = spawn(target, [], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message || 'Failed to launch Antigravity.' };
  }
});

ipcMain.handle('installer:reveal-path', async (_event, targetPath) => {
  if (typeof targetPath === 'string' && targetPath && fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
    return { ok: true };
  }
  return { ok: false };
});

ipcMain.handle('installer:open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https:\/\/(github\.com|antigravity\.google)\//i.test(url)) {
    await shell.openExternal(url);
    return { ok: true };
  }
  return { ok: false };
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
