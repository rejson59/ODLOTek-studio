#!/usr/bin/env node
/**
 * ODLOTek Studio — lokalny skrypt towarzyszący na PC (zero dodatkowych paczek, Node 20+).
 * Pozwala podejrzeć połączone konta, kolejkę szkiców/propozycji z Supabase,
 * wyeksportować paczkę opisów TXT i wysyłać duże pliki MP4 (1080p) prosto na YouTube
 * bez limitu 4.5 MB Vercela (domyślnie jako PRYWATNY!).
 *
 * Konfiguracja: utwórz lokalny plik `.env.local` (jest w .gitignore!) z:
 *   SUPABASE_URL=...
 *   SUPABASE_SERVICE_ROLE_KEY=...
 *   STUDIO_SESSION_SECRET=...        (lub SOCIAL_TOKEN_SECRET, ten sam co w Vercel)
 *   YOUTUBE_CLIENT_ID=...            (opcjonalnie, do odświeżania tokena)
 *   YOUTUBE_CLIENT_SECRET=...
 *
 * Użycie:
 *   npm run cli -- status
 *   npm run cli -- queue
 *   npm run cli -- add --platform youtube --title "Tytuł" --caption "Opis"
 *   npm run cli -- export-pack <queue-id> [folder]
 *   npm run cli -- upload-yt <plik.mp4> --id <queue-id> [--thumb miniatura.png] [--privacy private|unlisted]
 */

import fs from 'node:fs';
import path from 'node:path';
import { decryptSecretJson } from '../api/_lib/crypto.js';

function loadEnvFile(filename) {
  const full = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(full)) return;
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Brak zmiennej ${name} w .env.local lub środowisku.`);
    process.exit(1);
  }
  return v;
}

/** @typedef {{ method?: string, body?: unknown, prefer?: string }} SbOpts */
/**
 * @param {string} pathWithQuery
 * @param {SbOpts} [opts]
 */
async function sb(pathWithQuery, { method = 'GET', body, prefer } = {}) {
  const base = requireEnv('SUPABASE_URL').replace(/\/+$/, '');
  const key = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${base}/rest/v1/${pathWithQuery}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(json?.message || json?.error || `Supabase HTTP ${res.status}`);
  return json;
}

function parseFlags(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        flags[k] = next;
        i++;
      } else {
        flags[k] = true;
      }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function help() {
  console.log(`
ODLOTek CLI — centrum sterowania z PC

Komendy:
  status                         Status połączonych kont + liczba szkiców w kolejce
  queue [--platform yt|tt|ig]    Lista wpisów i propozycji w kolejce (/panel#kolejka)
  add --platform <p> --title <t> [--caption <c>] [--tags <tg>] [--kind video|teaser|part|reel]
  export-pack <id> [folder]      Zapisuje opis.txt, komentarz.txt i tagi.txt z kolejki
  upload-yt <plik.mp4> [--id <queue-id>] [--title <t>] [--thumb <img.png>] [--privacy private|unlisted]
`);
}

async function cmdStatus() {
  const [accs, queue] = await Promise.all([
    sb('odlotek_social_accounts?select=platform,status,handle,followers,total_views,last_synced_at'),
    sb('odlotek_publish_queue?select=id,status,created_by,platform'),
  ]);
  console.log('\n=== POŁĄCZONE KONTA ===');
  for (const a of accs) {
    const icon = a.status === 'connected' ? '🟢' : '⚪';
    console.log(
      `${icon} ${a.platform.padEnd(10)} ${(a.handle || '').padEnd(15)} status=${a.status}  obs=${a.followers ?? 0}  wyśw=${a.total_views ?? 0}`
    );
  }
  const byStatus = {};
  for (const q of queue) byStatus[q.status] = (byStatus[q.status] || 0) + 1;
  const agentCount = queue.filter((q) => q.created_by === 'agent').length;
  console.log(`\n=== KOLEJKA PUBLIKACJI (${queue.length} wpisów, ${agentCount} propozycji) ===`);
  console.log(byStatus);
}

async function cmdQueue(flags) {
  const map = { yt: 'youtube', tt: 'tiktok', ig: 'instagram' };
  const pf = map[flags.platform] || flags.platform;
  const filter = pf ? `&platform=eq.${encodeURIComponent(pf)}` : '';
  const items = await sb(`odlotek_publish_queue?order=updated_at.desc&limit=50${filter}`);
  if (!items.length) {
    console.log('Kolejka pusta.');
    return;
  }
  for (const it of items) {
    const badge = it.created_by === 'agent' ? '✨' : '👤';
    console.log(
      `${badge} [${it.id}] ${it.platform.toUpperCase().padEnd(9)} (${it.status.padEnd(10)}) ${it.title || '(bez tytułu)'} ${it.part_label ? `• ${it.part_label}` : ''}`
    );
  }
}

async function cmdAdd(flags) {
  const platform = flags.platform || 'youtube';
  const id = `q-cli-${Date.now().toString(36)}`;
  const row = {
    id,
    created_by: 'owner',
    platform,
    kind: flags.kind || 'video',
    status: flags.status || 'draft',
    title: String(flags.title || 'Nowy szkic'),
    caption: String(flags.caption || ''),
    pinned_comment: String(flags.comment || ''),
    tags: String(flags.tags || ''),
    visibility: platform === 'youtube' ? 'private' : 'draft',
  };
  await sb('odlotek_publish_queue', { method: 'POST', prefer: 'return=minimal', body: [row] });
  console.log(`Dodano szkic: ${id}`);
}

async function cmdExportPack(pos) {
  const id = pos[0];
  if (!id) throw new Error('Podaj id wpisu z `queue`.');
  const rows = await sb(`odlotek_publish_queue?id=eq.${encodeURIComponent(id)}&limit=1`);
  const it = rows?.[0];
  if (!it) throw new Error(`Nie znaleziono wpisu ${id}.`);
  const dir = path.resolve(process.cwd(), pos[1] || `export-${id}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'tytul.txt'), `${it.title || ''}\n`, 'utf8');
  fs.writeFileSync(path.join(dir, 'opis.txt'), `${it.caption || ''}\n`, 'utf8');
  fs.writeFileSync(path.join(dir, 'komentarz.txt'), `${it.pinned_comment || ''}\n`, 'utf8');
  fs.writeFileSync(path.join(dir, 'tagi.txt'), `${it.tags || ''}\n`, 'utf8');
  console.log(`Zapisano paczkę tekstów w: ${dir}`);
}

async function cmdUploadYt(pos, flags) {
  const filePath = pos[0];
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Podaj istniejącą ścieżkę do pliku MP4.');
  }
  const stat = fs.statSync(filePath);
  const accRows = await sb('odlotek_social_accounts?platform=eq.youtube&limit=1');
  const acc = accRows?.[0];
  if (!acc?.token_enc) throw new Error('Najpierw połącz YouTube w /panel (Pełny dostęp).');
  let tok = decryptSecretJson(acc.token_enc);
  if (!tok?.accessToken) throw new Error('Nie udało się odszyfrować tokena YouTube.');

  if (tok.expiresAt && Date.now() > tok.expiresAt - 60_000 && tok.refreshToken) {
    let cid = process.env.YOUTUBE_CLIENT_ID || '';
    let csec = process.env.YOUTUBE_CLIENT_SECRET || '';
    if (!cid || !csec) {
      const sRows = await sb('odlotek_admin_settings?key=eq.social_oauth_apps&select=value_json&limit=1');
      const dec = sRows?.[0]?.value_json?.enc ? decryptSecretJson(sRows[0].value_json.enc) : null;
      if (dec) {
        cid = cid || dec.youtubeClientId || '';
        csec = csec || dec.youtubeClientSecret || '';
      }
    }
    if (!cid || !csec) throw new Error('Brak YOUTUBE_CLIENT_ID/SECRET (zapisz je w /panel lub .env.local).');
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cid,
        client_secret: csec,
        refresh_token: tok.refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });
    const j = /** @type {any} */ (await r.json());
    if (!r.ok || !j.access_token) throw new Error('Odświeżenie tokena YT nie powiodło się.');
    tok.accessToken = j.access_token;
  }

  let qItem = null;
  if (flags.id) {
    const rows = await sb(`odlotek_publish_queue?id=eq.${encodeURIComponent(flags.id)}&limit=1`);
    qItem = rows?.[0] || null;
  }

  const title = String(flags.title || qItem?.title || path.basename(filePath, path.extname(filePath))).slice(0, 100);
  const description = String(qItem?.caption || '').slice(0, 5000);
  const tags = String(qItem?.tags || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 35);
  // Default STRICTLY private unless explicitly --privacy unlisted! (public only via YT Studio or --privacy public --confirm-public)
  let privacyStatus = 'private';
  if (flags.privacy === 'unlisted') privacyStatus = 'unlisted';
  if (flags.privacy === 'public' && flags['confirm-public']) privacyStatus = 'public';

  console.log(`Wysyłam ${(stat.size / (1024 * 1024)).toFixed(1)} MB -> YouTube (${privacyStatus}): "${title}"`);

  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(stat.size),
      },
      body: JSON.stringify({
        snippet: { title, description, tags, categoryId: '23', defaultLanguage: 'pl' },
        status: { privacyStatus, selfDeclaredMadeForKids: false },
      }),
    }
  );
  const uploadUrl = initRes.headers.get('location');
  if (!initRes.ok || !uploadUrl) {
    throw new Error(`YouTube init HTTP ${initRes.status}: ${await initRes.text()}`);
  }

  // Strumień zamiast `readFileSync`: wielogigabajtowy MP4 nie trafia do RAM.
  // `duplex: 'half'` jest wymagane przez undici przy strumieniowym ciele żądania.
  const videoStream = fs.createReadStream(filePath);
  let uploadedBytes = 0;
  videoStream.on('data', (chunk) => {
    uploadedBytes += chunk.length;
    const pct = stat.size ? Math.round((uploadedBytes / stat.size) * 100) : 0;
    if (pct % 10 === 0) process.stdout.write(`\r⬆️  Wysyłanie: ${pct}%`);
  });

  const upRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(stat.size) },
    body: videoStream,
    duplex: 'half',
  });
  process.stdout.write('\r⬆️  Wysyłanie: 100%\n');
  const upJson = /** @type {any} */ (await upRes.json());
  if (!upRes.ok || !upJson?.id) {
    throw new Error(`YouTube upload HTTP ${upRes.status}: ${JSON.stringify(upJson)}`);
  }
  const videoId = upJson.id;
  console.log(`✅ Wgrano! ID=${videoId}  https://studio.youtube.com/video/${videoId}/edit`);

  if (flags.thumb && fs.existsSync(flags.thumb)) {
    const ext = path.extname(flags.thumb).toLowerCase();
    const ct = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
    const tRes = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok.accessToken}`, 'Content-Type': ct },
        body: fs.readFileSync(flags.thumb),
      }
    );
    console.log(tRes.ok ? '✅ Ustawiono miniaturę.' : `⚠️ Miniatura HTTP ${tRes.status}`);
  }

  if (qItem?.id) {
    await sb(`odlotek_publish_queue?id=eq.${encodeURIComponent(qItem.id)}`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: {
        status: privacyStatus === 'public' ? 'published' : 'sent_draft',
        remote_id: videoId,
        remote_url: `https://studio.youtube.com/video/${videoId}/edit`,
        updated_at: new Date().toISOString(),
      },
    });
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, flags } = parseFlags(rest);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') return help();
  if (cmd === 'status') return cmdStatus();
  if (cmd === 'queue') return cmdQueue(flags);
  if (cmd === 'add') return cmdAdd(flags);
  if (cmd === 'export-pack') return cmdExportPack(pos);
  if (cmd === 'upload-yt') return cmdUploadYt(pos, flags);
  console.error(`Nieznana komenda: ${cmd}`);
  help();
  process.exit(1);
}

main().catch((err) => {
  console.error('Błąd:', err?.message || err);
  process.exit(1);
});
