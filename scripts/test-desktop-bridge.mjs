// Testy mostka desktopowego po stronie studia: `src/lib/desktopBridge.ts`.
//
// Sens: przycisk „Aktualizacje” ma się pojawiać TYLKO w aplikacji. W przeglądarce
// (brak `window.odlotekDesktop`) komponent musi zniknąć, a nie wysypać studia.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/desktop-bridge-test');
await build({
  entryPoints: ['src/lib/desktopBridge.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const {
  getDesktopBridge,
  isDesktopApp,
  formatZoom,
  describeMode,
  formatBuildStamp,
  needsAttention,
} = await import(pathToFileURL(path.join(outdir, 'desktopBridge.js')).href);

const fakeBridge = {
  isDesktop: true,
  status: async () => ({ appVersion: '1.3.0', tone: 'ok' }),
  check: async () => ({ appVersion: '1.3.0', tone: 'ok' }),
  openInstaller: async () => true,
  reloadStudio: async () => ({ appVersion: '1.3.0', tone: 'ok' }),
  zoom: async () => ({ zoom: 1.1 }),
  onStatus: () => () => {},
};

// --- brak mostka (zwykła przeglądarka)
delete globalThis.window;
assert.equal(getDesktopBridge(), null, 'brak window = brak mostka');
assert.equal(isDesktopApp(), false);

globalThis.window = {};
assert.equal(getDesktopBridge(), null, 'brak window.odlotekDesktop = przeglądarka');

globalThis.window = { odlotekDesktop: { status: () => {} } };
assert.equal(getDesktopBridge(), null, 'niepełny mostek (stary instalator) nie jest używany');

globalThis.window = { odlotekDesktop: { ...fakeBridge, isDesktop: false } };
assert.equal(getDesktopBridge(), null, 'isDesktop musi być prawdziwe');

// --- poprawny mostek
globalThis.window = { odlotekDesktop: fakeBridge };
assert.equal(getDesktopBridge(), fakeBridge, 'poprawny mostek jest zwracany');
assert.equal(isDesktopApp(), true);

// --- drobne funkcje formatujące
assert.equal(formatZoom(1), '100%');
assert.equal(formatZoom(1.1), '110%');
assert.equal(formatZoom(0.6), '60%');
assert.equal(formatZoom(0), '100%', 'śmieci → 100%');
assert.equal(formatZoom(NaN), '100%');

assert.equal(describeMode('online'), 'Produkcja (online)');
assert.equal(describeMode('offline'), 'Wbudowana kopia (offline)');
assert.equal(describeMode('splash'), 'Uruchamianie…');
assert.equal(describeMode('cokolwiek'), 'Uruchamianie…');

assert.equal(formatBuildStamp(0), 'nieznana');
assert.equal(formatBuildStamp(NaN), 'nieznana');
assert.match(formatBuildStamp(Date.UTC(2026, 11, 11, 12, 0)), /\d{2}\.\d{2}\.\d{4}/, 'data po polsku');

assert.equal(needsAttention(null), false);
assert.equal(needsAttention({ tone: 'ok' }), false);
assert.equal(needsAttention({ tone: 'error' }), false, 'błąd sieci nie jest „nową wersją”');
assert.equal(needsAttention({ tone: 'update' }), true, 'tylko nowa wersja świeci na żółto');



// --- pakowanie: preload musi trafić do desktop/app, inaczej przycisk nigdy
//     się nie pojawi (Electron nie znajdzie pliku, a build tego nie wykryje).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildSrc = readFileSync(resolve(repoRoot, 'scripts', 'build-desktop.mjs'), 'utf8');
assert.ok(buildSrc.includes("'preload.cjs'"), 'scripts/build-desktop.mjs musi kopiować desktop/preload.cjs do aplikacji');

const mainSrc = readFileSync(resolve(repoRoot, 'desktop', 'main.cjs'), 'utf8');
assert.ok(mainSrc.includes("preload: path.join(__dirname, 'preload.cjs')"), 'okno musi ładować preload');

// Instalator tylko z naszego GitHub Releases — inaczej IPC byłby wektorem na dowolny URL.
assert.ok(mainSrc.includes("parsed.hostname === 'github.com'"), 'openInstaller musi sprawdzać host');
assert.ok(
  mainSrc.includes("parsed.pathname.startsWith('/rejson59/ODLOTek-studio/releases/')"),
  'openInstaller musi sprawdzać ścieżkę wydania',
);

console.log('Mostek desktopowy: OK (preload w pakiecie, instalator tylko z Releases)');
