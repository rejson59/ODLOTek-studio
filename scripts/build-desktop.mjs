#!/usr/bin/env node
// Buduje aplikację desktopową ODLOTek Studio (Electron) i robi INSTALATOR .exe.
//
// Użycie:
//   npm run desktop:build                 # Windows: instalator NSIS + ZIP zapasowy
//   npm run desktop:build -- --linux      # katalog z aplikacją (do testów)
//   npm run desktop:build -- --prepare-only   # tylko złożenie desktop/app
//
// Wynik: desktop-release/ODLOTek-Studio-Setup-<wersja>.exe
//        — jedno kliknięcie, sam nadpisuje poprzednią wersję, dodaje skrót
//          w menu Start i na pulpicie. Nie wymaga Node na komputerze odbiorcy.
//
// Uwaga: `dist/` NIE jest commitowany — skrypt robi świeży build Vite,
// więc aplikacja zawsze zawiera kod z tego checkoutu.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktopDir = path.join(root, 'desktop');
const appDir = path.join(desktopDir, 'app');
const releaseDir = path.join(root, 'desktop-release');

const flags = new Set(process.argv.slice(2));
// --prepare-only: składa katalog aplikacji bez pakowania Electrona
// (do szybkiego sprawdzenia w środowisku bez binarek Electrona).
const prepareOnly = flags.has('--prepare-only');
const platform = flags.has('--linux') ? 'linux' : flags.has('--mac') ? 'darwin' : 'win32';
const arch = flags.has('--mac') ? 'arm64' : 'x64';
const platformLabel = platform === 'win32' ? 'Windows' : platform === 'darwin' ? 'macOS' : 'Linux';

const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts });

console.log('\n▸ 1/4  Build studia (Vite)');
run(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build']);

console.log('\n▸ 2/4  Składanie katalogu aplikacji');
rmSync(appDir, { recursive: true, force: true });
mkdirSync(path.join(appDir, 'dist'), { recursive: true });
cpSync(path.join(root, 'dist'), path.join(appDir, 'dist'), { recursive: true });
cpSync(path.join(desktopDir, 'main.cjs'), path.join(appDir, 'main.cjs'));
cpSync(path.join(desktopDir, 'preload.cjs'), path.join(appDir, 'preload.cjs'));
cpSync(path.join(desktopDir, 'server.cjs'), path.join(appDir, 'server.cjs'));
cpSync(path.join(desktopDir, 'version.cjs'), path.join(appDir, 'version.cjs'));
cpSync(path.join(desktopDir, 'splash.html'), path.join(appDir, 'splash.html'));
cpSync(path.join(root, 'public', 'icon-512.png'), path.join(appDir, 'logo.png'));
if (existsSync(path.join(desktopDir, 'icon.ico'))) {
  cpSync(path.join(desktopDir, 'icon.ico'), path.join(appDir, 'icon.ico'));
}

writeFileSync(
  path.join(appDir, 'package.json'),
  JSON.stringify(
    {
      name: 'odlotek-studio',
      productName: 'ODLOTek Studio',
      version: pkg.version,
      description: 'ODLOTek Studio — studio animowanych historii',
      author: { name: 'ODLOTek', url: 'https://odlotek.vercel.app' },
      homepage: 'https://odlotek.vercel.app',
      license: 'UNLICENSED',
      main: 'main.cjs',
    },
    null,
    2
  ),
  'utf8'
);

if (prepareOnly) {
  console.log(`\n✅ Przygotowano ${path.relative(process.cwd(), appDir)} (bez pakowania)`);
  process.exit(0);
}

console.log(`\n▸ 3/4  Pakowanie instalatora (electron-builder)`);
const { createRequire } = await import('node:module');
const requireFromRoot = createRequire(path.join(root, 'package.json'));
const builder = requireFromRoot('electron-builder');

const targets =
  platform === 'win32'
    ? builder.Platform.WINDOWS.createTarget(['nsis', 'zip'], builder.Arch.x64)
    : platform === 'darwin'
      ? builder.Platform.MAC.createTarget(['dir'], builder.Arch.arm64)
      : builder.Platform.LINUX.createTarget(['dir'], builder.Arch.x64);

// Konfigurację podajemy jako OBEKT (nie ścieżkę): repo ma `"type": "module"`,
// więc plik `.js` byłby ESM-em, a electron-builder oczekuje CommonJS.
const config = requireFromRoot(path.join(desktopDir, 'builder.config.cjs'));
const artifacts = await builder.build({ targets, config });

console.log('\n▸ 4/4  Gotowe pliki:');
for (const file of artifacts) {
  console.log(`   • ${path.relative(process.cwd(), file)}`);
}

const setupExe = artifacts.find((f) => f.endsWith('.exe')) || artifacts[0];
console.log(`\n✅ Instalator: ${path.relative(process.cwd(), setupExe)}`);
console.log('   Uruchom go na Windowsie — sam znajdzie i nadpisze poprzednią wersję.\n');
