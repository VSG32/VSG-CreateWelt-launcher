const path = require('path');
const { app, BrowserWindow, Menu, shell } = require('electron');
const { ensureAllDirs } = require('../src/main/paths');
const { registerIpc, setMainWindow, isGameRunning, wasQuitRequested } = require('../src/main/ipc');
const updater = require('../src/main/updater');
const { getSettings } = require('../src/main/store');
const logger = require('../src/main/logger');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

app.setPath('userData', path.join(app.getPath('appData'), 'VSG-CreateWelt', 'chromium'));
app.setPath('sessionData', path.join(app.getPath('appData'), 'VSG-CreateWelt', 'chromium'));

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1180,
    minHeight: 680,
    frame: false,
    show: false,
    backgroundColor: '#0B0E14',
    title: 'VSG-CreateWelt',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  setMainWindow(win);

  const devUrl = process.env.VSG_DEV_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'renderer', 'index.html'));
  }

  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:') && !url.startsWith('http://localhost')) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });
  win.on('close', (e) => {
    if (isGameRunning() && !wasQuitRequested()) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
    setMainWindow(null);
  });
}

async function notifyUpdate(force) {
  const target = win || BrowserWindow.getAllWindows()[0];
  if (!target || target.isDestroyed()) return;
  try {
    if (getSettings().updates?.auto_check === false) return;
    const result = await updater.checkForUpdates({ force });
    if (result?.enabled && !result.error && !result.ignored && !target.isDestroyed()) {
      target.webContents.send('update:available', result);
    }
  } catch (err) {
    logger.warn('Фоновая проверка обновлений не удалась:', err.message);
  }
}

function scheduleUpdateChecks() {
  const minutes = Number(getSettings().updates?.check_interval_minutes);
  const interval = minutes > 0 ? Math.min(1440, Math.max(5, minutes)) * 60000 : updater.CHECK_INTERVAL_MS;
  setInterval(() => notifyUpdate(true), interval);
}

app.on('second-instance', () => {
  if (win) {
    if (!win.isVisible()) win.show();
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('ru.vsg.createwelt');
  try {
    ensureAllDirs();
    registerIpc();
    logger.info('VSG-CreateWelt launcher started, version', app.getVersion(), 'packaged:', app.isPackaged);
  } catch (err) {
    logger.error('Ошибка инициализации:', err);
  }
  createWindow();
  scheduleUpdateChecks();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception:', err);
});
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled rejection:', err);
});
