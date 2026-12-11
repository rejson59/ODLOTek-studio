// Mostek między studiem (renderer) a powłoką Electrona.
//
// Renderer działa z `contextIsolation: true` i bez Node — dlatego wszystko,
// czego studio potrzebuje od aplikacji, przechodzi przez ten wąski, jawny
// interfejs: tylko odczyt stanu, sprawdzenie aktualizacji, otwarcie
// instalatora, przeładowanie studia i zoom. Żadnego `ipcRenderer` w globalu.
//
// Studio wykrywa aplikację po `window.odlotekDesktop` — w przeglądarce tego
// nie ma i przycisk aktualizacji po prostu się nie pokazuje.

const { contextBridge, ipcRenderer } = require('electron');

const STATUS_CHANNEL = 'desktop:status';

contextBridge.exposeInMainWorld('odlotekDesktop', {
  /** Czy to naprawdę aplikacja desktopowa (strona może spytać wprost). */
  isDesktop: true,
  /** Pełny stan: wersja aplikacji, tryb studia, wynik ostatniego sprawdzenia. */
  status: () => ipcRenderer.invoke('desktop:status'),
  /** Wymuś sprawdzenie manifestu (przycisk „Sprawdź teraz”). */
  check: () => ipcRenderer.invoke('desktop:check'),
  /** Otwórz instalator w przeglądarce — adres waliduje strona główna procesu. */
  openInstaller: (url) => ipcRenderer.invoke('desktop:open-installer', url),
  /** Przeładuj studio z produkcji (odpowiednik F5). */
  reloadStudio: () => ipcRenderer.invoke('desktop:reload'),
  /** Zoom: 'in' | 'out' | 'reset'. Zwraca nowy współczynnik. */
  zoom: (action) => ipcRenderer.invoke('desktop:zoom', action),
  /** Subskrypcja stanu (powłoka wysyła go po każdym checku i zmianie trybu). */
  onStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, status) => callback(status);
    ipcRenderer.on(STATUS_CHANNEL, handler);
    return () => ipcRenderer.removeListener(STATUS_CHANNEL, handler);
  },
});
