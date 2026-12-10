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
