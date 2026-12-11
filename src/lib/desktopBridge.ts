/**
 * Dostęp do powłoki desktopowej (`window.odlotekDesktop` z `desktop/preload.cjs`).
 *
 * Studio działa też w zwykłej przeglądarce — tam mostka nie ma i wszystko, co
 * desktopowe, musi po prostu zniknąć. Dlatego każde użycie zaczyna się od
 * `getDesktopBridge()` i sprawdzenia `null`.
 */

export type DesktopTone = 'idle' | 'checking' | 'ok' | 'update' | 'error';

export type DesktopZoomAction = 'in' | 'out' | 'reset';

export interface DesktopStatus {
  /** Wersja powłoki, np. „1.3.0”. */
  appVersion: string;
  /** Z czego wczytane jest studio: produkcja czy wbudowana kopia. */
  mode: string;
  /** Pieczątka buildu, który jest teraz na ekranie (0 = nieznana). */
  studioStamp: number;
  /** Aktualny zoom interfejsu (1 = 100%). */
  zoom: number;
  latestVersion: string | null;
  downloadUrl: string | null;
  checkedAt: number;
  tone: DesktopTone;
  label: string;
  detail: string;
}

export interface DesktopBridge {
  readonly isDesktop: true;
  status(): Promise<DesktopStatus>;
  check(): Promise<DesktopStatus>;
  openInstaller(url: string): Promise<boolean>;
  reloadStudio(): Promise<DesktopStatus>;
  zoom(action: DesktopZoomAction): Promise<DesktopStatus>;
  onStatus(callback: (status: DesktopStatus) => void): () => void;
}

/** Mostek albo `null` (przeglądarka, albo starszy instalator bez preloadu). */
export function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { odlotekDesktop?: unknown }).odlotekDesktop;
  if (!bridge || typeof bridge !== 'object') return null;
  const candidate = bridge as Partial<DesktopBridge>;
  const ok =
    candidate.isDesktop === true &&
    typeof candidate.status === 'function' &&
    typeof candidate.check === 'function' &&
    typeof candidate.zoom === 'function' &&
    typeof candidate.reloadStudio === 'function';
  return ok ? (candidate as DesktopBridge) : null;
}

export function isDesktopApp(): boolean {
  return getDesktopBridge() !== null;
}

/** „100%”, „110%” — zoom czytelny dla człowieka. */
export function formatZoom(factor: number): string {
  const value = Number(factor);
  if (!Number.isFinite(value) || value <= 0) return '100%';
  return `${Math.round(value * 100)}%`;
}

/** Tryb studia po polsku, bez myślników z kodu. */
export function describeMode(mode: string): string {
  if (mode === 'online') return 'Produkcja (online)';
  if (mode === 'offline') return 'Wbudowana kopia (offline)';
  return 'Uruchamianie…';
}

/** Kiedy zbudowano wersję, która jest na ekranie. */
export function formatBuildStamp(stamp: number): string {
  const value = Number(stamp);
  if (!Number.isFinite(value) || value <= 0) return 'nieznana';
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return 'nieznana';
  }
}

/** Czy przycisk ma być żółty/alertowy (jest coś do zrobienia). */
export function needsAttention(status: DesktopStatus | null): boolean {
  return Boolean(status && status.tone === 'update');
}
