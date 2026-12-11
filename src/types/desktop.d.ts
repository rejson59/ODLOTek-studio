import type { DesktopBridge } from '../lib/desktopBridge';

declare global {
  interface Window {
    /** Mostek z `desktop/preload.cjs` — tylko w aplikacji desktopowej. */
    odlotekDesktop?: DesktopBridge;
  }
}

export {};
