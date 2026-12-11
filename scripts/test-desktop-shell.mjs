// Testy powłoki desktopowej: porównywanie wersji + serwer wbudowanej kopii.
// Uruchomienie: node --test scripts/test-desktop-shell.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const version = require('../desktop/version.cjs');
const server = require('../desktop/server.cjs');

function makeDist({ stamp }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'odlotek-dist-'));
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html><head><meta name="odlotek-build" content="${stamp}" /></head><body>ok</body></html>`);
  writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
  return dir;
}

test('stampFromHtml czyta pieczątkę buildu, a jej brak daje 0', () => {
  assert.equal(version.stampFromHtml('<meta name="odlotek-build" content="1765400000000" />'), 1765400000000);
  assert.equal(version.stampFromHtml('<meta name="odlotek-build" content="17" />'), 17);
  assert.equal(version.stampFromHtml('<html></html>'), 0);
  assert.equal(version.stampFromHtml(''), 0);
});

test('pickSourceName: nowsza produkcja wygrywa, brak sieci = kopia wbudowana', () => {
  assert.equal(version.pickSourceName(300, 200), 'online', 'produkcja nowsza');
  assert.equal(version.pickSourceName(200, 200), 'online', 'równo = produkcja (świeży deploy)');
  assert.equal(version.pickSourceName(100, 200), 'offline', 'wbudowana nowsza (deploy zaległy)');
  assert.equal(version.pickSourceName(0, 200), 'offline', 'brak sieci');
  assert.equal(version.pickSourceName(0, 0), 'offline', 'brak obu');
});

test('shouldRefreshFromRemote: przeładowanie tylko gdy produkcja naprawdę nowsza', () => {
  assert.equal(version.shouldRefreshFromRemote(300, 200), true, 'nowszy build w trakcie pracy');
  assert.equal(version.shouldRefreshFromRemote(200, 200), false, 'ten sam build nie przeładowuje');
  assert.equal(version.shouldRefreshFromRemote(100, 200), false, 'starszy nie cofa');
  assert.equal(version.shouldRefreshFromRemote(0, 200), false, 'brak sieci nie przeładowuje');
  assert.equal(version.shouldRefreshFromRemote(300, 0), false, 'brak pieczątki na ekranie = nie ruszamy');
});

test('isNewerVersion porównuje wersje liczbowo, nie tekstowo', () => {
  assert.equal(version.isNewerVersion('1.2.0', '1.1.0'), true, 'nowsza minor');
  assert.equal(version.isNewerVersion('1.2.0', '1.2.0'), false, 'ta sama');
  assert.equal(version.isNewerVersion('1.1.0', '1.2.0'), false, 'starsza');
  assert.equal(version.isNewerVersion('1.10.0', '1.9.0'), true, '10 > 9 (nie jak tekst)');
  assert.equal(version.isNewerVersion('v2.0.0', '1.9.9'), true, 'prefiks v tolerowany');
  assert.equal(version.isNewerVersion('2.0', '2.0.0'), false, 'brakujące segmenty = 0');
  assert.equal(version.isNewerVersion('', '1.0.0'), false, 'pusta wersja');
});

test('parseShellManifest czyta manifest instalatora i odsiewa śmieci', () => {
  const ok = version.parseShellManifest('{"version":"1.2.0","url":"https://github.com/x/y/releases","notes":"nowe okno"}');
  assert.equal(ok.version, '1.2.0');
  assert.equal(ok.url, 'https://github.com/x/y/releases');
  assert.equal(ok.notes, 'nowe okno');
  assert.equal(version.parseShellManifest({ version: '1.3' }).url, null, 'brak url = null');
  assert.equal(version.parseShellManifest({ version: '1.3', url: 'javascript:alert(1)' }).url, null, 'zły protokół');
  assert.equal(version.parseShellManifest('nie-json'), null, 'nie-JSON');
  assert.equal(version.parseShellManifest('{"version":"abc"}'), null, 'wersja nie-liczbowa');
  assert.equal(version.parseShellManifest(null), null, 'null');
});

test('readLocalStamp czyta wbudowaną wersję, brak pliku nie wywala aplikacji', () => {
  const dir = makeDist({ stamp: 200 });
  assert.equal(version.readLocalStamp(dir), 200);
  assert.equal(version.readLocalStamp(path.join(dir, 'nie-ma')), 0);
  rmSync(dir, { recursive: true, force: true });
});

test('fetchStamp zwraca wersję produkcji i 0 przy braku sieci', async () => {
  const html = '<meta name="odlotek-build" content="999">';
  const srv = createServer((_req, res) => res.end(html)).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const addr = srv.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  assert.equal(await version.fetchStamp(`http://127.0.0.1:${port}/studio`), 999);
  srv.close();
  // zamknięty port = brak połączenia → 0, czyli aplikacja wybierze kopię wbudowaną
  assert.equal(await version.fetchStamp(`http://127.0.0.1:${port}/studio`, 800), 0);
});

/** Prosty GET bez keep-alive — inaczej proces testowy wisi na otwartych gniazdach. */
function get(port, p) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: p, agent: false, headers: { connection: 'close' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('serwer wbudowanej kopii: SPA, assety i uczciwe 404', async () => {
  const dist = makeDist({ stamp: 1 });
  process.env.ODLOTEK_DIST_DIR = dist;
  const { startServer } = server;
  const { server: srv, port } = await startServer();

  const home = await get(port, '/studio');
  assert.equal(home.status, 200);
  assert.match(home.body, /odlotek-build/);

  const asset = await get(port, '/assets/app.js');
  assert.equal(asset.status, 200);
  assert.match(asset.headers['content-type'] || '', /javascript/);

  // Brakujący plik z rozszerzeniem NIE może udawać index.html (inaczej moduł
  // dostaje HTML i aplikacja sypie błędem ładowania).
  const missing = await get(port, '/assets/nie-ma.js');
  assert.equal(missing.status, 404);

  // Trasa bez rozszerzenia to trasa SPA.
  const spa = await get(port, '/panel');
  assert.equal(spa.status, 200);

  srv.closeAllConnections?.();
  await new Promise((r) => srv.close(r));
  rmSync(dist, { recursive: true, force: true });
  delete process.env.ODLOTEK_DIST_DIR;
});

// --- Zoom: „wygodne dla oczu” -------------------------------------------------

test('clampZoom trzyma zakres 60–200% i nie wywraca się na śmieciach', () => {
  assert.equal(version.clampZoom(1.234567), 1.23);
  assert.equal(version.clampZoom(0.1), version.ZOOM_MIN);
  assert.equal(version.clampZoom(9), version.ZOOM_MAX);
  assert.equal(version.clampZoom('1.5'), 1.5, 'liczba jako tekst');
  assert.equal(version.clampZoom(NaN), 1, 'NaN → 100%');
  assert.equal(version.clampZoom(-2), 1, 'ujemny → 100%');
  assert.equal(version.clampZoom(undefined), 1);
});

test('nextZoomFactor chodzi krokami po 10% i wraca do 100%', () => {
  assert.equal(version.nextZoomFactor(1, 'in'), 1.1);
  assert.equal(version.nextZoomFactor(1.1, 'out'), 1);
  assert.equal(version.nextZoomFactor(1.5, 'reset'), 1);
  assert.equal(version.nextZoomFactor(version.ZOOM_MAX, 'in'), version.ZOOM_MAX, 'nie przekracza maksimum');
  assert.equal(version.nextZoomFactor(version.ZOOM_MIN, 'out'), version.ZOOM_MIN, 'nie schodzi pod minimum');
  assert.equal(version.nextZoomFactor(1.2, 'cokolwiek'), 1.2, 'nieznana akcja = bez zmian');
});

test('formatAgo mówi po ludzku, jak dawno sprawdzano', () => {
  assert.equal(version.formatAgo(3_000), 'przed chwilą');
  assert.equal(version.formatAgo(90_000), '1 min temu');
  assert.equal(version.formatAgo(15 * 60_000), '15 min temu');
  assert.equal(version.formatAgo(3 * 3600_000), '3 godz. temu');
  assert.equal(version.formatAgo(3 * 24 * 3600_000), 'dawno');
  assert.equal(version.formatAgo(-5), 'przed chwilą');
});

test('describeShellUpdate: cztery stany przycisku w studiu', () => {
  const checking = version.describeShellUpdate({ appVersion: '1.3.0', checking: true });
  assert.equal(checking.tone, 'checking');

  const offline = version.describeShellUpdate({ appVersion: '1.3.0', error: 'Brak połączenia' });
  assert.equal(offline.tone, 'error');
  assert.match(offline.label, /Nie udało się/);

  const update = version.describeShellUpdate({
    appVersion: '1.3.0',
    latest: { version: '1.4.0', url: 'https://github.com/x', notes: 'nowe menu' },
    checkedAt: Date.now(),
  });
  assert.equal(update.tone, 'update');
  assert.match(update.label, /1\.4\.0/);
  assert.equal(update.detail, 'nowe menu', 'notatki z manifestu trafiają do opisu');

  const current = version.describeShellUpdate({ appVersion: '1.3.0', latest: null, checkedAt: Date.now() });
  assert.equal(current.tone, 'ok');
  assert.match(current.label, /najnowszą/);

  const idle = version.describeShellUpdate({ appVersion: '1.3.0' });
  assert.equal(idle.tone, 'idle', 'przed pierwszym sprawdzeniem');

  // Ta sama wersja co zainstalowana nie jest „nową wersją”.
  const same = version.describeShellUpdate({
    appVersion: '1.3.0',
    latest: { version: '1.3.0', url: 'https://github.com/x' },
    checkedAt: Date.now(),
  });
  assert.equal(same.tone, 'ok');
});

test('shouldAnnounceShellVersion nie powtarza tego samego powiadomienia', () => {
  assert.equal(version.shouldAnnounceShellVersion('1.4.0', []), true);
  assert.equal(version.shouldAnnounceShellVersion('1.4.0', ['1.2.0', '1.4.0']), false, 'już powiadomione');
  assert.equal(version.shouldAnnounceShellVersion('', ['1.4.0']), false, 'pusta wersja');
  assert.equal(version.shouldAnnounceShellVersion('1.5.0', null), true, 'brak historii = powiadom');
});
