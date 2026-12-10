#!/usr/bin/env node
// Buduje aplikację desktopową ODLOTek Studio (Electron) i pakuje ją w ZIP.
//
// Użycie:
//   npm run desktop:build                 # Windows x64 (to daje .exe)
//   npm run desktop:build -- --linux      # Linux x64 (do testów w sandboxie)
//   npm run desktop:build -- --mac        # macOS (arm64)
//
// Wynik: desktop-release/ODLOTek-Studio-win64.zip z plikiem
//        „ODLOTek Studio.exe” w środku. Nie wymaga Node na komputerze odbiorcy.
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

console.log(`\n▸ 3/4  Pakowanie Electrona (${platformLabel} ${arch})`);
const { packager } = await import('@electron/packager');
const [outPath] = await packager({
  dir: appDir,
  out: releaseDir,
  platform,
  arch,
  name: 'ODLOTek Studio',
  appVersion: pkg.version,
  overwrite: true,
  asar: true,
  prune: false,
  icon: existsSync(path.join(appDir, 'icon.ico')) ? path.join(appDir, 'icon.ico') : undefined,
  win32metadata: {
    CompanyName: 'ODLOTek',
    FileDescription: 'ODLOTek Studio',
    ProductName: 'ODLOTek Studio',
    InternalName: 'odlotek-studio',
    OriginalFilename: 'ODLOTek Studio.exe',
  },
  ignore: [/^\/desktop-release/, /^\/src/, /^\/scripts/, /^\/public/, /^\/\.git/],
});

console.log('\n▸ 4/4  Archiwum ZIP');
const folderName = path.basename(outPath);
const zipName =
  platform === 'win32' ? 'ODLOTek-Studio-win64.zip' : platform === 'darwin' ? 'ODLOTek-Studio-macos.zip' : 'ODLOTek-Studio-linux.zip';
const zipPath = path.join(releaseDir, zipName);
rmSync(zipPath, { force: true });
try {
  // Linux/macOS mają zip; na Windowsie (GitHub Actions) jest PowerShell.
  execFileSync('zip', ['-r', '-q', zipPath, folderName], { cwd: releaseDir, stdio: 'inherit' });
} catch {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${path.join(releaseDir, folderName, '*')}' -DestinationPath '${zipPath}' -Force`,
    ],
    { stdio: 'inherit' }
  );
}

console.log(`\n✅ Gotowe: ${path.relative(process.cwd(), zipPath)}`);
console.log(`   Rozpakuj i uruchom: ${folderName}/ODLOTek Studio${platform === 'win32' ? '.exe' : ''}\n`);
