// Doxgener для компьютера: тонкая оболочка над облачной версией.
// Окно открывает сайт продукта; данные, вход и обновления — на сервере, как в браузере.
const { app, BrowserWindow, Menu, shell, dialog, nativeTheme } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Адрес сервера: переменная DOXGENER_URL (для разработки) или config.json, записанный при сборке.
function appUrl() {
  if (process.env.DOXGENER_URL) return process.env.DOXGENER_URL;
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')).appUrl;
  } catch {
    return 'http://127.0.0.1:5173';
  }
}
const APP_URL = appUrl();
const APP_ORIGIN = new URL(APP_URL).origin;

// Размер и положение окна запоминаются между запусками.
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return { width: 1366, height: 860, maximized: false };
  }
}
function saveState(win) {
  try {
    const bounds = win.getNormalBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({ ...bounds, maximized: win.isMaximized() }));
  } catch {
    // Не удалось сохранить — в следующий раз окно откроется в размере по умолчанию.
  }
}

let win = null;

function showOffline() {
  win.loadFile(path.join(__dirname, 'offline.html'), { query: { url: APP_URL } });
}

function createWindow() {
  const state = loadState();
  win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 1024,
    minHeight: 640,
    title: 'Doxgener',
    show: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d1520' : '#f4f6f9',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  if (state.maximized) win.maximize();

  // Сайт узнаёт, что открыт в программе (например, чтобы скрыть подсказку «установите приложение»).
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} DoxgenerDesktop/${app.getVersion()}`);
  win.webContents.session.setSpellCheckerLanguages(['ru', 'en-US']);

  win.once('ready-to-show', () => win.show());
  win.on('close', () => saveState(win));

  // Ссылки на другие сайты открываются в обычном браузере, а не внутри программы.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).origin !== APP_ORIGIN) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file:')) return;
    if (new URL(url).origin !== APP_ORIGIN) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Нет связи с сервером — свой экран с кнопкой «Повторить» вместо пустого окна.
  win.webContents.on('did-fail-load', (_event, code, _desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && !url.startsWith('file:')) showOffline();
  });

  win.loadURL(APP_URL);
}

// Скачанные договоры: окно «Сохранить как» с папкой «Загрузки», после сохранения — показать файл.
function setupDownloads() {
  const { session } = require('electron');
  session.defaultSession.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({
      title: 'Сохранить документ',
      defaultPath: path.join(app.getPath('downloads'), item.getFilename()),
      filters: [{ name: 'Документ Word', extensions: ['docx'] }],
    });
    item.once('done', (_e, state) => {
      if (state === 'completed') shell.showItemInFolder(item.getSavePath());
    });
  });
}

function setupMenu() {
  const template = [
    {
      label: 'Файл',
      submenu: [
        { label: 'Обновить', accelerator: 'CmdOrCtrl+R', click: () => win?.loadURL(APP_URL) },
        { type: 'separator' },
        { label: 'Выход', role: 'quit' },
      ],
    },
    {
      label: 'Правка',
      submenu: [
        { label: 'Отменить', role: 'undo' },
        { label: 'Повторить', role: 'redo' },
        { type: 'separator' },
        { label: 'Вырезать', role: 'cut' },
        { label: 'Копировать', role: 'copy' },
        { label: 'Вставить', role: 'paste' },
        { label: 'Выделить всё', role: 'selectAll' },
      ],
    },
    {
      label: 'Вид',
      submenu: [
        { label: 'Крупнее', role: 'zoomIn' },
        { label: 'Мельче', role: 'zoomOut' },
        { label: 'Обычный размер', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Во весь экран', role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Справка',
      submenu: [
        {
          label: 'О программе',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'О программе',
              message: 'Doxgener',
              detail: `Версия ${app.getVersion()}\nСервер: ${APP_ORIGIN}`,
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Вторая копия программы не запускается — вместо этого показываем уже открытое окно.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    setupMenu();
    setupDownloads();
    createWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
