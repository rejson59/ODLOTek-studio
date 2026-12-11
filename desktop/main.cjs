// ODLOTek Studio — powłoka desktopowa (Electron).
//
// ZASADA: pobierasz aplikację RAZ, a studio w środku aktualizuje się samo.
// Przy każdym starcie porównujemy wersję wbudowaną z tą na produkcji
// i otwieramy nowszą (patrz `version.cjs`).
//
// Skróty: F5/Ctrl+R odśwież, F8 wersja offline, F9 wersja online,
//         Ctrl +/-/0 zoom, F11 pełny ekran, F12 narzędzia.

const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, powerSaveBlocker, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { startServer } = require('./server.cjs');
const {
  readLocalStamp,
  fetchStamp,
  pickSourceName,
  shouldRefreshFromRemote,
  isNewerVersion,
  parseShellManifest,
  clampZoom,
  nextZoomFactor,
  describeShellUpdate,
  shouldAnnounceShellVersion,
} = require('./version.cjs');

const REMOTE_URL = process.env.ODLOTEK_REMOTE_URL || 'https://odlotek.vercel.app/studio';
const REMOTE_ORIGIN = new URL(REMOTE_URL).origin;
const ICON = path.join(__dirname, 'icon.ico');
// Zawsze ten sam adres — nowsze buildy podmieniają ten sam plik ZIP.
const RELEASES_URL = 'https://github.com/rejson59/ODLOTek-studio/releases/tag/desktop-latest';
/** Manifest powłoki na produkcji — mówi, czy jest nowszy instalator. */
const SHELL_MANIFEST_URL = new URL('/desktop-version.json', REMOTE_URL).toString();
const SPLASH = path.join(__dirname, 'splash.html');

// Windows: własny AppUserModelID → powiadomienia i grupowanie na pasku zadań
// działają pod nazwą studia, a nie „electron.app.Electron”.
app.setAppUserModelId('pl.odlotek.studio');

let mainWindow = null;
let offlineUrl = null;
let localStamp = 0;
let mode = 'splash';
let powerSaveId = null;
/** Pieczątka tego, co jest teraz na ekranie (do wykrywania nowej wersji w locie). */
let currentStamp = 0;
let autoUpdateTimer = null;
let lastAutoCheck = 0;
/** Co 15 minut sprawdzamy, czy produkcja ma nowszy build studia. */
const AUTO_CHECK_MS = 15 * 60 * 1000;
/** Nie częściej niż raz na 5 minut — okno odzyskuje focus dość często. */
const AUTO_CHECK_MIN_GAP_MS = 5 * 60 * 1000;

/**
 * Stan sprawdzania instalatora — jedno źródło prawdy dla menu, powiadomień
 * i przycisku w studiu (`window.odlotekDesktop.status()`).
 */
const shellCheck = { checking: false, latest: null, error: null, checkedAt: 0 };

const stateFile = () => path.join(app.getPath('userData'), 'ui-state.json');

function readState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return {};
  }
}

function patchState(patch) {
  try {
    const next = { ...readState(), ...patch };
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(next));
  } catch {
    /* zapis ustawień to dodatek — nie może wywalić aplikacji */
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  const patch = { zoom: win.webContents.getZoomFactor() };
  if (!win.isFullScreen()) patch.window = win.getBounds();
  patchState(patch);
}

function setMode(next) {
  mode = next;
  pushStatus();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const label = next === 'online' ? 'ODLOTek Studio' : next === 'offline' ? 'ODLOTek Studio — wersja offline' : 'ODLOTek Studio';
  mainWindow.setTitle(label);
}

/** Pieczątka wbudowanej wersji studia (0 = brak). */
function freshLocalStamp() {
  localStamp = readLocalStamp(path.join(__dirname, 'dist'));
  return localStamp;
}

/**
 * Auto-aktualizacja studia w trakcie pracy.
 *
 * Gdy produkcja dostanie nowszy build, aplikacja przełącza się na niego sama
 * (bez restartu i bez pobierania nowego instalatora). Gdy jesteśmy offline,
 * ale sieć wróciła i produkcja ma nowszy kod — też przełączamy.
 */
async function autoCheckStudio() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.webContents.isLoading()) return;
  lastAutoCheck = Date.now();
  const remote = await fetchStamp(REMOTE_URL);
  if (!remote) return;
  if (mode === 'offline' && remote >= localStamp) {
    await loadStudio('online');
    notify('Studio zaktualizowane', 'Włączono najnowszą wersję z produkcji.');
    return;
  }
  if (shouldRefreshFromRemote(remote, currentStamp)) {
    currentStamp = remote;
    mainWindow.webContents.reload();
    notify('Studio zaktualizowane', 'Wczytano nowszą wersję z produkcji.');
  }
}

function startAutoUpdate() {
  if (autoUpdateTimer) clearInterval(autoUpdateTimer);
  autoUpdateTimer = setInterval(() => {
    void autoCheckStudio();
  }, AUTO_CHECK_MS);
}

/**
 * Czy jest nowszy instalator? Sprawdzamy raz na start (po chwili) i przy
 * „Sprawdź nową wersję aplikacji”. Nie pobieramy nic w tle — tylko informujemy,
 * bo instalator i tak podmienia starą wersję w miejscu.
 */
async function checkShellUpdate({ silent = true, force = false } = {}) {
  // Kilka wejść naraz (start + powrót do okna + klik w przycisku) nie może
  // wysłać trzech żądań ani migać stanem „sprawdzam”.
  if (shellCheck.checking && !force) return shellCheck.latest;
  shellCheck.checking = true;
  shellCheck.error = null;
  pushStatus();

  try {
    const raw = await fetchText(SHELL_MANIFEST_URL);
    if (!raw) {
      shellCheck.error = 'Brak połączenia z serwerem — sprawdź internet i spróbuj ponownie.';
      return null;
    }
    const manifest = parseShellManifest(raw);
    if (!manifest) {
      shellCheck.error = 'Serwer zwrócił nieczytelny opis wersji.';
      return null;
    }
    shellCheck.checkedAt = Date.now();
    shellCheck.latest = isNewerVersion(manifest.version, app.getVersion()) ? manifest : null;

    if (silent && shellCheck.latest) {
      const announced = readState().announcedShellVersions || [];
      if (shouldAnnounceShellVersion(shellCheck.latest.version, announced)) {
        notify(
          `Nowa wersja aplikacji ${shellCheck.latest.version}`,
          'Studio i tak aktualizuje się samo. Nowy instalator tylko dla okna/menu — przycisk „Aktualizacje” w studiu.'
        );
        patchState({ announcedShellVersions: [...announced, shellCheck.latest.version].slice(-5) });
      }
    }
    return shellCheck.latest;
  } finally {
    shellCheck.checking = false;
    pushStatus();
  }
}

/** Stan dla przycisku w studiu — bez funkcji, tylko dane (IPC gubi funkcje). */
function buildDesktopStatus() {
  const described = describeShellUpdate({
    appVersion: app.getVersion(),
    latest: shellCheck.latest,
    checking: shellCheck.checking,
    error: shellCheck.error,
    checkedAt: shellCheck.checkedAt,
  });
  return {
    appVersion: app.getVersion(),
    mode,
    studioStamp: currentStamp,
    zoom: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getZoomFactor() : readState().zoom || 1,
    latestVersion: shellCheck.latest ? shellCheck.latest.version : null,
    downloadUrl: shellCheck.latest ? shellCheck.latest.url : null,
    checkedAt: shellCheck.checkedAt,
    tone: described.tone,
    label: described.label,
    detail: described.detail,
  };
}

/** Wypchnij stan do renderera, jeśli studio już się wczytało. */
function pushStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.webContents.send('desktop:status', buildDesktopStatus());
  } catch {
    /* okno może być w trakcie przeładowania — następny push wystarczy */
  }
}

/** Prosty GET tekstu z limitem — bez zależności, żeby nie ciągnąć niczego do powłoki. */
function fetchText(url, timeoutMs = 4000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      done(null);
      return;
    }
    const client = parsed.protocol === 'https:' ? require('node:https') : require('node:http');
    const req = client.get(parsed, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
        if (data.length > 20000) req.destroy();
      });
      res.on('end', () => done(data));
      res.on('error', () => done(null));
    });
    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
  });
}

function notify(title, body) {
  if (!Notification.isSupported()) return;
  new Notification({ title, body, icon: fs.existsSync(ICON) ? ICON : undefined, silent: true }).show();
}

/**
 * Wybiera nowszą wersję studia.
 * - produkcja nowsza lub równa → produkcja (najświeższy kod),
 * - produkcja starsza (np. deploy się nie udał) → wbudowana kopia,
 * - brak sieci → wbudowana kopia.
 */
async function pickSource() {
  const remote = await fetchStamp(REMOTE_URL);
  return pickSourceName(remote, localStamp);
}

async function loadStudio(prefer = 'auto') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const source = prefer === 'auto' ? await pickSource() : prefer;

  if (source === 'offline') {
    await mainWindow.loadURL(offlineUrl);
    currentStamp = localStamp;
    setMode('offline');
    return;
  }
  try {
    const remote = await fetchStamp(REMOTE_URL);
    await mainWindow.loadURL(REMOTE_URL);
    currentStamp = remote || Date.now();
    setMode('online');
  } catch (err) {
    // -3 = przerwane przekierowaniem, nie traktujemy tego jako awarii sieci
    if (err && err.errno === -3) return;
    console.warn('[ODLOTek Studio] brak połączenia z produkcją, wersja wbudowana:', err && err.message);
    await mainWindow.loadURL(offlineUrl);
    currentStamp = localStamp;
    setMode('offline');
  }
}

/** Mikrofon, powiadomienia i schowek tylko dla zaufanych adresów studia. */
function isTrustedOrigin(url) {
  if (!url) return false;
  return url.startsWith(REMOTE_ORIGIN) || url.startsWith('http://127.0.0.1') || url.startsWith('file://');
}

function setupPermissions() {
  const ses = session.defaultSession;

  // Bez tego nagrywanie głosu w aplikacji mogłoby zostać po cichu odrzucone.
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = (details && details.requestingUrl) || (webContents && webContents.getURL()) || '';
    const allowed = ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'];
    callback(allowed.includes(permission) && isTrustedOrigin(url));
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const allowed = ['media', 'audioCapture', 'videoCapture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen'];
    return allowed.includes(permission) && isTrustedOrigin(requestingOrigin || (webContents && webContents.getURL()));
  });

  // Pobierane pliki (np. wyeksportowane nagranie) lądują w „Pobrane” z wyraźnym
  // powiadomieniem — wcześniej Electron potrafił zapytać o każdy plik z osobna.
  ses.on('will-download', (_event, item) => {
    const dir = app.getPath('downloads');
    const name = uniqueName(dir, item.getFilename());
    item.setSavePath(path.join(dir, name));
    item.once('done', (_e, state) => {
      if (state !== 'completed') return;
      if (Notification.isSupported()) {
        new Notification({ title: 'Zapisano plik', body: name, icon: fs.existsSync(ICON) ? ICON : undefined }).show();
      }
    });
  });
}

function uniqueName(dir, filename) {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  let candidate = filename;
  let i = 1;
  while (fs.existsSync(path.join(dir, candidate))) {
    candidate = `${base} (${i})${ext}`;
    i += 1;
  }
  return candidate;
}

/** Ekran nie gaśnie w trakcie nagrywania (można wyłączyć w menu Widok). */
function setKeepAwake(on) {
  if (on && powerSaveId === null) {
    powerSaveId = powerSaveBlocker.start('prevent-display-sleep');
  } else if (!on && powerSaveId !== null) {
    powerSaveBlocker.stop(powerSaveId);
    powerSaveId = null;
  }
  patchState({ keepAwake: on });
  refreshMenu();
}

function applyZoom(factor) {
  if (!mainWindow || mainWindow.isDestroyed()) return 1;
  const clamped = clampZoom(factor);
  mainWindow.webContents.setZoomFactor(clamped);
  patchState({ zoom: clamped });
  pushStatus();
  return clamped;
}

/** Zoom z przycisku w studiu i ze skrótów: 'in' | 'out' | 'reset'. */
function zoomBy(action) {
  if (!mainWindow || mainWindow.isDestroyed()) return 1;
  const current = mainWindow.webContents.getZoomFactor();
  return applyZoom(nextZoomFactor(current, action));
}

function buildMenu() {
  const keepAwake = readState().keepAwake !== false;

  return Menu.buildFromTemplate([
    {
      label: 'Plik',
      submenu: [
        { label: 'Odśwież studio', accelerator: 'F5', click: () => mainWindow?.webContents.reload() },
        { label: 'Wersja offline (bez internetu)', accelerator: 'F8', click: () => loadStudio('offline') },
        { label: 'Wersja online (najnowsza)', accelerator: 'F9', click: () => loadStudio('online') },
        { label: 'Sprawdź aktualizację studia teraz', click: () => void autoCheckStudio() },
        { type: 'separator' },
        { label: 'Zamknij', role: 'close' },
        { label: 'Zakończ', role: 'quit' },
      ],
    },
    {
      label: 'Widok',
      submenu: [
        { label: 'Większe', accelerator: 'CmdOrCtrl+Plus', click: () => zoomBy('in') },
        { label: 'Mniejsze', accelerator: 'CmdOrCtrl+-', click: () => zoomBy('out') },
        { label: 'Domyślny rozmiar', accelerator: 'CmdOrCtrl+0', click: () => zoomBy('reset') },
        { type: 'separator' },
        { label: 'Pełny ekran', role: 'togglefullscreen', accelerator: 'F11' },
        { label: 'Narzędzia deweloperskie', role: 'toggleDevTools', accelerator: 'F12' },
        { type: 'separator' },
        {
          label: 'Nie wygaszaj ekranu przy nagrywaniu',
          type: 'checkbox',
          checked: keepAwake,
          click: (item) => setKeepAwake(item.checked),
        },
      ],
    },
    {
      label: 'Pomoc',
      submenu: [
        { label: `Sprawdź nową wersję aplikacji (masz ${app.getVersion()})`, click: showUpdateInfo },
        { label: 'Skróty klawiszowe…', click: showShortcuts },
        { label: 'Otwórz stronę ODLOTek', click: () => shell.openExternal('https://odlotek.vercel.app') },
        { type: 'separator' },
        { label: 'O aplikacji…', click: showAbout },
      ],
    },
  ]);
}

function refreshMenu() {
  Menu.setApplicationMenu(buildMenu());
}

/**
 * Aktualizacja samej aplikacji (nie studia!). Studio aktualizuje się samo —
 * nowy .exe jest potrzebny tylko wtedy, gdy zmienia się powłoka: okno, ikona,
 * menu, skróty. Wtedy podmieniamy plik ZIP w tym samym Release.
 */
async function showUpdateInfo() {
  await checkShellUpdate({ silent: false, force: true });
  const status = buildDesktopStatus();
  const hasUpdate = status.tone === 'update' && status.downloadUrl;

  const answer = await dialog.showMessageBox(mainWindow, {
    type: status.tone === 'error' ? 'warning' : 'info',
    title: 'Aktualizacja ODLOTek Studio',
    message: status.label,
    detail: [
      status.detail,
      '',
      `Aplikacja: ${status.appVersion}`,
      `Studio: ${status.mode === 'online' ? 'produkcja (online)' : 'wbudowana kopia (offline)'}`,
      '',
      'Studio w środku aktualizuje się samo — przy starcie, co 15 minut i po',
      'powrocie do okna. Nowy instalator dotyczy tylko powłoki (okno, menu,',
      'skróty, zoom) i nadpisuje poprzednią wersję w miejscu.',
    ].join('\n'),
    buttons: hasUpdate ? ['Pobierz instalator', 'Zamknij'] : ['Zamknij'],
    defaultId: 0,
    cancelId: hasUpdate ? 1 : 0,
  });

  if (hasUpdate && answer.response === 0) openInstaller(status.downloadUrl);
}

/** Otwiera TYLKO adres instalatora z naszego GitHub Releases. */
function openInstaller(url) {
  try {
    const parsed = new URL(String(url || ''));
    const ok =
      parsed.protocol === 'https:' &&
      parsed.hostname === 'github.com' &&
      parsed.pathname.startsWith('/rejson59/ODLOTek-studio/releases/');
    if (!ok) return false;
    shell.openExternal(parsed.toString());
    return true;
  } catch {
    return false;
  }
}

/** Mostek IPC dla preloadu (`window.odlotekDesktop`). */
function registerDesktopBridge() {
  ipcMain.handle('desktop:status', () => buildDesktopStatus());
  ipcMain.handle('desktop:check', async () => {
    await checkShellUpdate({ silent: false, force: true });
    return buildDesktopStatus();
  });
  ipcMain.handle('desktop:open-installer', (_event, url) => openInstaller(url));
  ipcMain.handle('desktop:reload', async () => {
    await loadStudio('online');
    return buildDesktopStatus();
  });
  ipcMain.handle('desktop:zoom', (_event, action) => {
    zoomBy(action);
    return buildDesktopStatus();
  });
}

function showShortcuts() {
  const rows = [
    ['F5 / Ctrl+R', 'odśwież studio (pobierz najnowszą wersję)'],
    ['F8', 'wersja offline (bez internetu)'],
    ['F9', 'wersja online (najnowsza)'],
    ['Ctrl + / Ctrl - / Ctrl 0', 'rozmiar interfejsu'],
    ['F11', 'pełny ekran'],
    ['F12', 'narzędzia deweloperskie'],
  ];
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'Skróty klawiszowe',
    message: 'Skróty w ODLOTek Studio',
    detail: rows.map(([k, d]) => `${k}  —  ${d}`).join('\n'),
    buttons: ['OK'],
  });
}

function showAbout() {
  const where = mode === 'online' ? 'produkcja (online)' : 'wbudowana kopia (offline)';
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'O aplikacji',
    message: `ODLOTek Studio ${app.getVersion()}`,
    detail: [
      `Wersja studia: ${new Date(localStamp || Date.now()).toLocaleString('pl-PL')}`,
      `Źródło: ${where}`,
      `Produkcja: ${REMOTE_URL}`,
      '',
      'Studio aktualizuje się samo. Nowy .exe tylko przy zmianach powłoki:',
      'Pomoc → Sprawdź nową wersję aplikacji.',
    ].join('\n'),
    buttons: ['OK'],
  });
}

async function createWindow() {
  const saved = readState();
  const bounds = saved.window || {};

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
      // Wąski mostek `window.odlotekDesktop` (stan, aktualizacje, zoom).
      // Bez preloadu studio nie ma jak pokazać przycisku aktualizacji.
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      // Nagrywanie z podglądem: timery animacji nie mogą zwalniać w tle.
      backgroundThrottling: false,
    },
  });

  refreshMenu();

  // Splash od razu, żeby po kliknięciu ikony nie było „martwej” ciszy,
  // zanim pobierze się zdalne studio.
  if (fs.existsSync(SPLASH)) {
    await mainWindow.loadFile(SPLASH);
  }
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Samoaktualizacja studia: sprawdzamy przy starcie, co 15 minut i przy
  // powrocie do okna (nie częściej niż raz na 5 minut). Nowy .exe nie jest
  // do tego potrzebny — podmienia się tylko kod studia w środku.
  mainWindow.on('focus', () => {
    if (Date.now() - lastAutoCheck < AUTO_CHECK_MIN_GAP_MS) return;
    void autoCheckStudio();
  });
  startAutoUpdate();

  // Instalator: jeden cichy check po starcie (produkcja może być chwilowo offline).
  setTimeout(() => {
    void checkShellUpdate({ silent: true });
  }, 12000);

  // Zoom jest pamiętany per adres, więc nakładamy go po każdym wczytaniu studia
  // (splash → produkcja/offline to dwie różne strony).
  mainWindow.webContents.on('did-finish-load', () => {
    const zoom = readState().zoom;
    if (zoom && mode !== 'splash') applyZoom(zoom);
    pushStatus();
  });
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
    } else if (input.control && (key === '+' || key === '=')) {
      zoomBy('in');
      event.preventDefault();
    } else if (input.control && (key === '-' || key === '_')) {
      zoomBy('out');
      event.preventDefault();
    } else if (input.control && key === '0') {
      zoomBy('reset');
      event.preventDefault();
    } else if (key === 'f11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    } else if (key === 'f12') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // Renderer padł (np. brak pamięci przy długim nagraniu) → jedno automatyczne
  // wskrzeszenie, zamiast martwego okna.
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    console.warn('[ODLOTek Studio] proces renderowania padł:', details.reason);
    setTimeout(() => loadStudio('online'), 500);
  });

  // Linki zewnętrzne (YouTube, TikTok) w przeglądarce, nie w oknie studia.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const localOrigin = offlineUrl ? new URL(offlineUrl).origin : null;
    const allowed = url.startsWith(REMOTE_ORIGIN) || (localOrigin && url.startsWith(localOrigin));
    if (!allowed) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  freshLocalStamp();

  // Serwer z wbudowaną kopią studia — używany, gdy produkcja jest starsza lub offline.
  const { port } = await startServer();
  offlineUrl = `http://127.0.0.1:${port}/studio`;

  setKeepAwake(readState().keepAwake !== false);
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
    setupPermissions();
    registerDesktopBridge();
    createWindow().catch((err) => {
      console.error('[ODLOTek Studio] nie udało się otworzyć okna:', err);
      dialog.showErrorBox('ODLOTek Studio', `Nie udało się uruchomić aplikacji:\n${err && err.message ? err.message : err}`);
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
