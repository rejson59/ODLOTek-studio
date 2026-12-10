// ODLOTek Studio — powłoka desktopowa (Electron).
//
// ZASADA: pobierasz aplikację RAZ, a studio w środku aktualizuje się samo.
// Dlatego okno domyślnie ładuje studio z produkcji (https://odlotek.vercel.app),
// czyli dokładnie tę wersję, która jest aktualnie wdrożona — bez pobierania
// nowego .exe przy każdej zmianie.
//
// Gdy nie ma internetu (albo produkcja nie odpowiada), aplikacja przełącza się
// na wbudowaną kopię studia z momentu instalacji — da się wtedy spokojnie
// nagrywać dalej, a dane (Supabase) dograją się, gdy wróci sieć.
//
// Skróty: F8 = wymuś wersję offline, F9 = wróć do wersji online,
//         F5/Ctrl+R = odśwież, F11 = pełny ekran, F12 = narzędzia.

const { app, BrowserWindow, Menu, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { startServer } = require('./server.cjs');
const { readLocalStamp, fetchStamp } = require('./version.cjs');

const REMOTE_URL = process.env.ODLOTEK_REMOTE_URL || 'https://odlotek.vercel.app/studio';
const REMOTE_ORIGIN = new URL(REMOTE_URL).origin;
const ICON = path.join(__dirname, 'icon.ico');
const WINDOW_STATE = path.join(app.getPath('userData'), 'window-state.json');

let mainWindow = null;
let localStamp = 0;
let offlineUrl = null;
let mode = 'online';

function readWindowState() {
  try {
    return JSON.parse(fs.readFileSync(WINDOW_STATE, 'utf8'));
  } catch {
    return { width: 1500, height: 950 };
  }
}

function saveWindowState(win) {
  try {
    if (!win || win.isDestroyed() || win.isFullScreen()) return;
    fs.mkdirSync(path.dirname(WINDOW_STATE), { recursive: true });
    fs.writeFileSync(WINDOW_STATE, JSON.stringify(win.getBounds()));
  } catch {
    /* zapis pozycji okna to dodatek — nie może wywalić aplikacji */
  }
}

function setMode(next) {
  mode = next;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setTitle(next === 'online' ? 'ODLOTek Studio' : 'ODLOTek Studio — wersja offline');
}

/**
 * Wybiera nowszą wersję studia.
 * - produkcja nowsza lub równa → ładujemy produkcję (najświeższy kod),
 * - produkcja starsza (np. deploy się nie udał) → wbudowana kopia, żeby nigdy
 *   nie pokazać starszego interfejsu niż ten, który mamy w projekcie,
 * - brak sieci → wbudowana kopia.
 */
async function pickSource() {
  const remote = await fetchStamp(REMOTE_URL);
  if (remote && remote >= localStamp) return 'online';
  return 'offline';
}

/** Produkcja albo wbudowana kopia — zależnie od tego, która jest nowsza. */
async function loadStudio(prefer = 'auto') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const source = prefer === 'auto' ? await pickSource() : prefer;

  if (source === 'offline') {
    await mainWindow.loadURL(offlineUrl);
    setMode('offline');
    return;
  }
  try {
    await mainWindow.loadURL(REMOTE_URL);
    setMode('online');
  } catch (err) {
    // -3 = przerwane przekierowaniem, nie traktujemy tego jako awarii sieci
    if (err && err.errno === -3) return;
    console.warn('[ODLOTek Studio] brak połączenia z produkcją, wersja wbudowana:', err && err.message);
    await mainWindow.loadURL(offlineUrl);
    setMode('offline');
  }
}

async function createWindow() {
  const bounds = readWindowState();
  mainWindow = new BrowserWindow({
    width: bounds.width || 1500,
    height: bounds.height || 950,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1040,
    minHeight: 660,
    backgroundColor: '#0d0f13',
    title: 'ODLOTek Studio',
    icon: fs.existsSync(ICON) ? ICON : undefined,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('close', () => saveWindowState(mainWindow));

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    if (key === 'f5' || (input.control && key === 'r')) {
      mainWindow.webContents.reload();
      event.preventDefault();
    } else if (key === 'f8') {
      loadStudio('offline');
      event.preventDefault();
    } else if (key === 'f9') {
      loadStudio('online');
      event.preventDefault();
    } else if (key === 'f11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    } else if (key === 'f12') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // Linki zewnętrzne (YouTube, TikTok) w przeglądarce, nie w oknie studia.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = url.startsWith(REMOTE_ORIGIN) || (offlineUrl && url.startsWith(offlineUrl.split('/').slice(0, 3).join('/')));
    if (!allowed) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  localStamp = readLocalStamp(path.join(__dirname, 'dist'));

  // Serwer z wbudowaną kopią studia — używany, gdy produkcja jest starsza lub offline.
  const { port } = await startServer();
  offlineUrl = `http://127.0.0.1:${port}/studio`;

  await loadStudio('auto');
}

// Jedna instancja — drugie uruchomienie tylko podnosi istniejące okno.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow().catch((err) => {
      console.error('[ODLOTek Studio] nie udało się otworzyć okna:', err);
      app.exit(1);
    });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
