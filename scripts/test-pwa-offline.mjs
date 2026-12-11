import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sw = readFileSync('public/sw.js', 'utf8');
const main = readFileSync('src/main.tsx', 'utf8');
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));

// --- service worker: obecność strategii
assert.match(sw, /const CACHE_VERSION = 'odlotek-shell-v\d+'/, 'wersja cache jest wersjonowana');
assert.match(sw, /addEventListener\('install'/, 'jest install');
assert.match(sw, /addEventListener\('activate'/, 'jest activate');
assert.match(sw, /addEventListener\('fetch'/, 'jest fetch');
assert.match(sw, /addEventListener\('message'/, 'jest message (SKIP_WAITING)');
assert.match(sw, /caches\.keys\(\)/, 'activate kasuje stare cache');
assert.match(sw, /clients\.claim\(\)/, 'activate przejmuje klientów');
assert.match(sw, /request\.method !== 'GET'/, 'nie cache’ujemy nic poza GET');
assert.match(sw, /url\.origin !== self\.location\.origin/, 'obce originy pomijamy');
assert.match(sw, /request\.mode === 'navigate'/, 'nawigacja ma własną ścieżkę');
assert.match(sw, /\/api\//, 'API ma osobną politykę');
assert.match(sw, /status: 503/, 'offline API zwraca 503, nie udaje sieci');

// --- precache: shell i ikony, bez danych wrażliwych
for (const url of ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']) {
  assert.ok(sw.includes(`'${url}'`), `precache zawiera ${url}`);
}
assert.ok(!/\/api\//.test(sw.split('PRECACHE')[1].split('];')[0]), 'API nie jest w precache');
assert.ok(!sw.includes('localStorage'), 'SW nie dotyka localStorage');

// --- rejestracja tylko w produkcji, po load, z wyciszonym błędem
assert.match(main, /serviceWorker' in navigator/, 'rejestracja sprawdza wsparcie');
assert.match(main, /import\.meta\.env\.PROD/, 'rejestracja tylko w buildzie');
assert.match(main, /register\('\/sw\.js'\)/, 'ścieżka SW w katalogu głównym');
assert.match(main, /addEventListener\('load'/, 'rejestracja po load');
assert.ok(/register[\s\S]{0,80}catch\(\(\) => \{/.test(main), 'błąd rejestracji wyciszony');

// --- manifest PWA
assert.equal(manifest.display, 'standalone', 'manifest: tryb standalone');
assert.equal(manifest.start_url, '/', 'manifest: start w katalogu głównym');
assert.equal(manifest.lang, 'pl', 'manifest: język polski');
assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'), 'ikona 512 any');
assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'), 'ikona maskable');

// --- nagłówki dla sw.js (bez cache, właściwy scope)
const swHeaders = vercel.headers.find((entry) => entry.source === '/sw.js');
assert.ok(swHeaders, 'vercel.json ma wpis dla /sw.js');
assert.ok(
  swHeaders.headers.some((h) => h.key === 'Cache-Control' && /max-age=0/.test(h.value)),
  'sw.js nie jest cache’owany na twardo'
);
assert.ok(
  swHeaders.headers.some((h) => h.key === 'Service-Worker-Allowed' && h.value === '/'),
  'scope SW to katalog główny'
);

console.log('PWA offline: OK');
