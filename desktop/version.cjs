// Porównywanie wersji studia: wbudowanej w aplikację vs. tej na produkcji.
// Wydzielone z `main.cjs`, żeby dało się przetestować bez Electrona.

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');

/** Pieczątka buildu z `index.html` (`<meta name="odlotek-build">`) — 0 gdy brak. */
function stampFromHtml(html) {
  const m = String(html).match(/name="odlotek-build"\s+content="(\d+)"/);
  return m ? Number(m[1]) : 0;
}

/** Wersja wbudowana w aplikację (kopia offline z dnia pobrania). */
function readLocalStamp(distDir) {
  try {
    return stampFromHtml(fs.readFileSync(path.join(distDir, 'index.html'), 'utf8'));
  } catch {
    return 0;
  }
}

/** Wersja aktualnie wdrożona — 0, gdy nie ma sieci albo produkcja nie odpowiada. */
function fetchStamp(url, timeoutMs = 4000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      done(0);
      return;
    }
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(parsed, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
        if (data.length > 250000) req.destroy();
      });
      res.on('end', () => done(stampFromHtml(data)));
      res.on('error', () => done(0));
    });
    req.on('timeout', () => {
      req.destroy();
      done(0);
    });
    req.on('error', () => done(0));
  });
}

module.exports = { stampFromHtml, readLocalStamp, fetchStamp };
