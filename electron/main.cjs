/**
 * Electron 主程序（CommonJS .cjs，完整相容 package.json "type": "module"）
 * 以獨立電腦單機遊戲視窗啟動《暗影地牢：D20 戰棋試煉》。
 */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
const isDev = Boolean(process.env.VITE_DEV_SERVER_URL || process.env.ELECTRON_DEV === '1');

let mainWindow = null;

function createGameWindow() {
  mainWindow = new BrowserWindow({
    title: '暗影地牢：D20 戰棋試煉',
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 740,
    backgroundColor: '#0a0f1d',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(distIndex);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('desktop:toggle-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const nextState = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(nextState);
  return nextState;
});

ipcMain.handle('desktop:is-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.isFullScreen();
});

ipcMain.handle('desktop:quit-app', () => {
  app.quit();
  return true;
});

app.whenReady().then(() => {
  createGameWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createGameWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
