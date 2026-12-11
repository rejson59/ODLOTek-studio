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

/**
 * Które źródło studia otworzyć: produkcja jest nowsza (lub równa) → online,
 * inaczej wbudowana kopia. Wydzielone, bo to sedno „samo się aktualizuje”.
 */
function pickSourceName(remoteStamp, localStamp) {
  if (!remoteStamp) return 'offline';
  return remoteStamp >= localStamp ? 'online' : 'offline';
}

/**
 * Czy warto przeładować studio w trakcie pracy: produkcja ma nowszą pieczątkę
 * niż to, co właśnie wyświetlamy (a nie tylko nowszą od wbudowanej kopii).
 */
function shouldRefreshFromRemote(remoteStamp, currentStamp) {
  return Boolean(remoteStamp) && Boolean(currentStamp) && remoteStamp > currentStamp;
}

/** Porównanie wersji „1.2.0” vs „1.1.3” — czy pierwsza jest nowsza. */
function isNewerVersion(candidate, current) {
  const parse = (value) =>
    String(value || '')
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(candidate);
  const b = parse(current);
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}

/**
 * Manifest powłoki (`/desktop-version.json` na produkcji): jaka jest najnowsza
 * wersja aplikacji i skąd ją pobrać. Śmieci → null, żeby nie straszyć usera.
 */
function parseShellManifest(raw) {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object') return null;
    const version = String(data.version || '').trim();
    if (!/^\d+(\.\d+)*$/.test(version)) return null;
    return {
      version,
      url: typeof data.url === 'string' && /^https?:\/\//.test(data.url) ? data.url : null,
      notes: typeof data.notes === 'string' ? data.notes.slice(0, 300) : '',
    };
  } catch {
    return null;
  }
}

module.exports = {
  stampFromHtml,
  readLocalStamp,
  fetchStamp,
  pickSourceName,
  shouldRefreshFromRemote,
  isNewerVersion,
  parseShellManifest,
};
