// Serwer aplikacji desktopowej — czysty Node, zero zależności.
//
// Serwuje zbudowane studio z `dist/` i proxuje `/api/*` do produkcji.
// Wydzielone z `main.cjs`, żeby dało się to odpalić i przetestować bez Electrona:
//   node desktop/server.cjs 5199
// Wtedy `http://127.0.0.1:5199/studio` to dokładnie to samo, co w aplikacji.

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

// Można podmienić backend bez przebudowy: ODLOTEK_API_PROXY=http://127.0.0.1:3000
const API_TARGET = (process.env.ODLOTEK_API_PROXY || 'https://odlotek.vercel.app').replace(/\/+$/, '');
/** Katalog z wbudowaną kopią studia (czytany przy każdym żądaniu — testy mogą go podmienić). */
function distDir() {
  return path.resolve(process.env.ODLOTEK_DIST_DIR || path.join(__dirname, 'dist'));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/** `/api/*` → produkcja. Ciasteczko bez `Secure`, bo lokalnie mamy http. */
function proxyToApi(req, res) {
  const target = new URL(req.url, API_TARGET);
  const headers = { ...req.headers, host: target.host };
  delete headers['content-length'];
  if (req.headers['content-length']) headers['content-length'] = req.headers['content-length'];

  const upstream = https.request(
    target,
    { method: req.method, headers },
    (upstreamRes) => {
      const outHeaders = { ...upstreamRes.headers };
      if (outHeaders['set-cookie']) {
        outHeaders['set-cookie'] = [].concat(outHeaders['set-cookie']).map((cookie) =>
          cookie.replace(/;\s*Secure/gi, '').replace(/;\s*Domain=[^;]+/gi, '')
        );
      }
      res.writeHead(upstreamRes.statusCode || 502, outHeaders);
      upstreamRes.pipe(res);
    }
  );

  upstream.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        error: 'Brak połączenia z serwerem ODLOTek.',
        detail: String(err && err.message ? err.message : err),
      })
    );
  });

  if (req.method === 'GET' || req.method === 'HEAD') upstream.end();
  else req.pipe(upstream);
}

/** Pliki studia z `dist/`, z fallbackiem SPA (każda trasa → index.html). */
function serveStatic(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  const dir = distDir();
  let filePath = path.join(dir, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(dir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    const isFile = !err && stat.isFile();
    if (!isFile) {
      // Brakujący plik z rozszerzeniem (.js/.css/.png) to prawdziwy 404 —
      // inaczej przeglądarka dostaje HTML zamiast modułu i sypie błędem.
      if (path.extname(pathname)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Nie znaleziono pliku.');
        return;
      }
      // SPA: /studio, /panel, /privacy… wszystkie obsługuje index.html
      filePath = path.join(dir, 'index.html');
    }
    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Nie znaleziono pliku. Zbuduj aplikację: npm run desktop:build');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'content-type': MIME[ext] || 'application/octet-stream',
        // index.html zawsze świeży — inaczej po aktualizacji zostaje stary ekran
        'cache-control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.url && req.url.startsWith('/api/')) return proxyToApi(req, res);
      return serveStatic(req, res);
    });
    server.on('error', reject);
    // Port efemeryczny na loopbacku — nie koliduje z niczym innym na laptopie.
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : 0 });
    });
  });
}

module.exports = { startServer, proxyToApi, serveStatic, API_TARGET, distDir };

// Uruchomienie „na sucho” bez Electrona — do testów i podglądu:
//   ODLOTEK_DIST_DIR=./dist node desktop/server.cjs 5199
if (require.main === module) {
  const port = Number(process.argv[2] || 5199);
  const server = http.createServer((req, res) =>
    req.url && req.url.startsWith('/api/') ? proxyToApi(req, res) : serveStatic(req, res)
  );
  server.listen(port, '127.0.0.1', () => {
    console.log(`ODLOTek Studio (serwer) → http://127.0.0.1:${port}/studio  •  API: ${API_TARGET}`);
  });
}
