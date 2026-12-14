import { createScreenplayHandler } from './api/_lib/screenplay.js';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execFile, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Tryb „live”: lokalne studio (nowy kod), ale PRAWDZIWE dane z produkcji.
 *
 * Ustaw `ODLOTEK_API_PROXY=https://odlotek.vercel.app` (najprościej: `npm run dev:live`),
 * a wszystkie `/api/*` polecą do produkcji — logujesz się swoim hasłem studia,
 * widzisz swój workspace z Supabase, a nagrania wgrywają się tam, gdzie zwykle.
 * Lokalnie zostaje tylko render (`/api/capabilities`, `/api/render-mp4`), bo tam
 * potrzebny jest ffmpeg z tej maszyny.
 *
 * Bez tej zmiennej dev-server działa jak dotąd: mocki w pamięci, zero danych właściciela.
 */
const LIVE_API_TARGET = process.env.ODLOTEK_API_PROXY?.trim() || null;
const LOCAL_ONLY_API = ['/api/capabilities', '/api/render-mp4'];

function isLocalOnlyApi(url: string | undefined): boolean {
  if (!url) return false;
  return LOCAL_ONLY_API.some((prefix) => url.startsWith(prefix));
}

function localFfmpegPlugin(): Plugin {
  let ffmpegBin: string | null = null;
  let checked = false;

  async function detectFfmpeg(): Promise<string | null> {
    if (checked) return ffmpegBin;
    checked = true;
    ffmpegBin = await new Promise((resolve) => {
      execFile('which', ['ffmpeg'], (err, stdout) => {
        const p = stdout?.trim();
        resolve(!err && p ? p : null);
      });
    });
    return ffmpegBin;
  }

  function attachRoutes(middlewares: { use: Function }) {
    middlewares.use(async (req: any, res: any, next: Function) => {
      // W trybie live mocki nie mają nic do gadania — dane idą z produkcji.
      if (LIVE_API_TARGET && !isLocalOnlyApi(req.url)) {
        next();
        return;
      }

      if (req.url === '/api/capabilities' && req.method === 'GET') {
        const bin = await detectFfmpeg();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ serverMp4: Boolean(bin) }));
        return;
      }

      // Local Vite dev-server emulation for /api/auth & /api/stories (on Vercel, real /api/*.js serverless functions run!)
      if (req.url?.startsWith('/api/auth')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        // Każda ścieżka MUSI zakończyć odpowiedź — wcześniej żądanie, które nie
        // było GET/POST/DELETE, wisiało do timeoutu, a dev-login bywał „pusty”.
        if (req.method === 'GET') {
          res.end(JSON.stringify({ configured: false, authenticated: true, localDev: true }));
        } else if (req.method === 'POST') {
          res.end(JSON.stringify({ authenticated: true, localDev: true }));
        } else if (req.method === 'DELETE') {
          res.end(JSON.stringify({ authenticated: false, localDev: true }));
        } else {
          res.statusCode = 405;
          res.setHeader('Allow', 'GET, POST, DELETE');
          res.end(JSON.stringify({ error: 'Metoda niedozwolona.', localDev: true }));
        }
        return;
      }

      if (req.url?.startsWith('/api/admin/workspace')) {
        const mod = await import('node:crypto');
        const mem: { row: any; snaps: any[] } = ((globalThis as any).__odlotekDevWs ??= { row: null, snaps: [] });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        const u = new URL(req.url, 'http://localhost');
        if (req.method === 'GET') {
          const snapId = u.searchParams.get('snapshotId');
          if (snapId) {
            const snap = mem.snaps.find((s) => s.id === snapId) || null;
            res.statusCode = snap ? 200 : 404;
            res.end(JSON.stringify(snap ? { snapshot: snap } : { error: 'Not found' }));
            return;
          }
          if (u.searchParams.get('snapshots') === '1') {
            res.end(JSON.stringify({ snapshots: mem.snaps.map(({ payload: _p, ...meta }) => meta), localDev: true }));
            return;
          }
          // Kształt wiersza musi odpowiadać 1:1 temu, co zwraca api/admin/workspace.js
          // (snake_case) — inaczej dev czyta `activeEpisodeId` tam, gdzie produkcja
          // ma `active_episode_id`, i zachowuje się inaczej niż na Vercelu.
          res.end(JSON.stringify({ exists: Boolean(mem.row), workspace: mem.row, localDev: true }));
          return;
        }
        if (req.method === 'PUT' || req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const ch of req) chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const rev = (mem.row?.revision || 0) + 1;
          const nowIso = new Date().toISOString();
          mem.row = {
            id: 'main',
            revision: rev,
            updated_at: nowIso,
            updated_by: 'local-dev',
            client_id: body.clientId || null,
            polish_rev: body.polishRev || 13,
            active_episode_id: body.activeEpisodeId || null,
            characters: body.characters || [],
            episodes: body.episodes || [],
            thumbnail: body.thumbnail || {},
            branding: body.branding || {},
            audio_manifest: body.audioManifest || [],
            summary: { episodeCount: (body.episodes || []).length, lastChangeLabel: body.label || 'Auto-zapis' },
          };
          if (body.createSnapshot || rev === 1) {
            mem.snaps.unshift({
              id: mod.randomUUID(),
              revision: rev,
              created_at: nowIso,
              label: body.label || 'Auto-zapis',
              summary: {
                episodeCount: (body.episodes || []).length,
                totalScenes: (body.episodes || []).reduce((a: number, e: any) => a + (e.scenes?.length || 0), 0),
                recordedAudioCount: (body.audioManifest || []).length,
              },
              payload: body,
            });
            mem.snaps.splice(20);
          }
          res.end(JSON.stringify({ ok: true, revision: rev, updatedAt: nowIso, localDev: true }));
          return;
        }
      }

      if (req.url?.startsWith('/api/admin/audio')) {
        const audioMem: Map<string, { buf: Buffer; mime: string }> = ((globalThis as any).__odlotekDevAudio ??= new Map());
        const u = new URL(req.url, 'http://localhost');
        if (req.method === 'GET' && u.searchParams.get('list') === '1') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ids: Array.from(audioMem.keys()), localDev: true }));
          return;
        }
        const id = u.searchParams.get('id') || '';
        if (req.method === 'GET') {
          const item = audioMem.get(id);
          if (!item) { res.statusCode = 404; res.end('{}'); return; }
          res.setHeader('Content-Type', item.mime);
          res.end(item.buf);
          return;
        }
        if (req.method === 'PUT' || req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const ch of req) chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
          const buf = Buffer.concat(chunks);
          audioMem.set(id, { buf, mime: String(req.headers['content-type'] || 'audio/webm') });
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, id, bytes: buf.length, localDev: true }));
          return;
        }
        if (req.method === 'DELETE') {
          audioMem.delete(id);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, id, localDev: true }));
          return;
        }
      }

      // Podgląd lokalny: /api/admin/panel nie istnieje w Vite (to funkcja Vercela),
      // więc panel pokazywał tylko komunikat o błędzie i nie dało się obejrzeć
      // nowego wyglądu. Tu zwracamy realistyczne dane przykładowe — TE SAME
      // kształty pól co produkcja. Na Vercelu ten kod w ogóle się nie wykonuje.
      if (req.url?.startsWith('/api/admin/panel') && req.method === 'GET') {
        const nowIso = new Date().toISOString();
        const dayAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString().slice(0, 10);
        const acc = (platform: string, handle: string, followers: number, views: number, likes: number, comments: number, videos: number) => ({
          platform, status: 'connected', handle, displayName: 'ODLOTek', avatarUrl: null, externalId: null,
          hasOAuthToken: platform === 'youtube', followers, totalViews: views, totalLikes: likes, totalComments: comments,
          videoCount: videos, lastSyncAt: nowIso, lastSyncSource: platform === 'youtube' ? 'oauth' : 'public', lastError: null,
        });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({
          accounts: [
            acc('youtube', '@odlotek-yt', 20, 18432, 612, 48, 2),
            acc('tiktok', '@rejson059', 450, 9200, 380, 21, 1),
            { ...acc('instagram', '@odlotek_yt', 0, 0, 0, 0, 0), status: 'disconnected', lastSyncAt: null, lastSyncSource: null },
          ],
          totals: { views: 27632, followers: 470, likes: 992, comments: 69, videoCount: 3 },
          deltas: { vsDate: dayAgo(1), views: 1240, followers: 12, likes: 84 },
          snapshots: [0, 1, 2, 3, 4, 5].map((i) => ({
            platform: i % 2 === 0 ? 'youtube' : 'tiktok', date: dayAgo(i), followers: 400 + i * 12,
            totalViews: 20000 + i * 1200, totalLikes: 700 + i * 40, totalComments: 50, videoCount: 3, source: 'manual',
          })),
          videos: [
            { id: 'youtube:ojMfphPxojA', platform: 'youtube', externalId: 'ojMfphPxojA', episodeKey: 'ep-pajaczek-lopata', title: '„A masz łopatę?”', url: 'https://www.youtube.com/watch?v=ojMfphPxojA', thumbnailUrl: 'https://i.ytimg.com/vi/ojMfphPxojA/hqdefault.jpg', publishedAt: '2026-12-09T17:45:31Z', views: 1006, likes: 84, comments: 9, shares: 0, durationSec: 42, source: 'oauth', updatedAt: nowIso },
            { id: 'youtube:J1Iu6C_vsuk', platform: 'youtube', externalId: 'J1Iu6C_vsuk', episodeKey: 'ep-sushi-main', title: 'ŚLISKIE WYJŚCIE NA SUSHI', url: 'https://www.youtube.com/watch?v=J1Iu6C_vsuk', thumbnailUrl: 'https://i.ytimg.com/vi/J1Iu6C_vsuk/hqdefault.jpg', publishedAt: '2026-12-08T07:00:10Z', views: 66, likes: 12, comments: 2, shares: 0, durationSec: 61, source: 'oauth', updatedAt: nowIso },
            { id: 'tiktok:7300', platform: 'tiktok', externalId: '7300', episodeKey: null, title: 'A masz łopatę? (TikTok)', url: 'https://www.tiktok.com/@rejson059/video/7300', thumbnailUrl: null, publishedAt: '2026-12-09T18:00:00Z', views: 9200, likes: 380, comments: 21, shares: 33, durationSec: 42, source: 'public', updatedAt: nowIso },
          ],
          branding: {},
          studioStats: { episodeCount: 3, totalScenes: 46, recordedScenes: 28, newStoriesCount: 4, episodes: [
            { id: 'ep-sushi-main', title: 'Śliskie wyjście na sushi', aspectRatio: '16:9', sceneCount: 21, recordedCount: 14 },
            { id: 'ep-pajaczek-lopata', title: 'A masz łopatę?', aspectRatio: '9:16', sceneCount: 14, recordedCount: 14 },
            { id: 'ep-najdrozsza-wyplata', title: 'Najdroższa wypłata w życiu', aspectRatio: '9:16', sceneCount: 11, recordedCount: 0 },
          ] },
          oauthReady: { youtube: true, youtubeApiKey: false, tiktok: false, instagram: false },
          oauthMasked: {},
          callbacks: { youtube: 'https://odlotek.vercel.app/api/callback/youtube', tiktok: 'https://odlotek.vercel.app/api/tiktok/callback', instagram: 'https://odlotek.vercel.app/api/callback/instagram' },
          localDev: true,
        }));
        return;
      }

      // Podgląd lokalny: social-public bez bazy zwraca pustkę (jak produkcja bez Supabase).
      if (req.url?.startsWith('/api/social-public')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ configured: false, accounts: [] }));
        return;
      }

      // Podgląd lokalny: pokaż sekcję „Zobacz odcinki" z tego samego kształtu
      // danych, co production (api/youtube-videos.js czyta Supabase/YouTube).
      if (req.url?.startsWith('/api/youtube-videos')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({
          configured: true,
          localDev: true,
          videos: [
            {
              id: 'J1Iu6C_vsuk',
              title: 'ŚLISKIE WYJŚCIE NA SUSHI',
              url: 'https://www.youtube.com/watch?v=J1Iu6C_vsuk',
              thumbnailUrl: 'https://i.ytimg.com/vi/J1Iu6C_vsuk/hqdefault.jpg',
              publishedAt: '2026-12-08T07:00:10Z',
            },
            {
              id: 'ojMfphPxojA',
              title: '„A masz łopatę?" 🤣 #odlotek #animacja #storytime #pasty #humor #shorts',
              url: 'https://www.youtube.com/watch?v=ojMfphPxojA',
              thumbnailUrl: 'https://i.ytimg.com/vi/ojMfphPxojA/hqdefault.jpg',
              publishedAt: '2026-12-09T17:45:31Z',
            },
          ],
        }));
        return;
      }

      if (req.url?.startsWith('/api/stories') || req.url?.startsWith('/api/admin/stories')) {
        const mod = await import('node:crypto');
        const store: any[] = ((globalThis as any).__odlotekDevStories ??= []);
        // Podgląd lokalny startuje z tymi samymi historiami, które są w bazie,
        // żeby tabela „Wysłane historie" wyglądała jak na produkcji.
        if (store.length === 0 && !(globalThis as any).__odlotekDevStoriesSeeded) {
          (globalThis as any).__odlotekDevStoriesSeeded = true;
          store.push(
            { id: '00000000-0000-4000-8000-000000000001', created_at: '2026-12-09T10:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'MMA żuli w autobusie', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'planned', admin_note: null, public_title: 'MMA żuli w autobusie', video_url: null },
            { id: '00000000-0000-4000-8000-000000000002', created_at: '2026-12-09T09:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Najdroższa wypłata w życiu', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'planned', admin_note: null, public_title: 'Najdroższa wypłata w życiu', video_url: null },
            { id: '00000000-0000-4000-8000-000000000003', created_at: '2026-12-09T08:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Gówno w InPoście (dosłownie)', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'planned', admin_note: null, public_title: 'Gówno w InPoście (dosłownie)', video_url: null },
            { id: '00000000-0000-4000-8000-000000000004', created_at: '2026-12-09T07:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Jak powstało Monte Cassino', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'new', admin_note: null, public_title: 'Jak powstało Monte Cassino', video_url: null },
            { id: '00000000-0000-4000-8000-000000000005', created_at: '2026-12-09T06:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Co jest najszybsze/Jak zdobyłem swoją pierwsza pracę', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'new', admin_note: null, public_title: 'Co jest najszybsze/Jak zdobyłem swoją pierwsza pracę', video_url: null },
            { id: '00000000-0000-4000-8000-000000000006', created_at: '2026-12-09T05:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Pojebałem paluszka kierowcy autobusu', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'new', admin_note: null, public_title: 'Pojebałem paluszka kierowcy autobusu', video_url: null },
            { id: '00000000-0000-4000-8000-000000000007', created_at: '2026-12-09T04:00:00Z', story_type: 'real', is_anonymous: true, author_name: null, category: 'codziennosc', title: 'Przynęta ale nie na te ryby', content: 'Przykładowa treść historii (podgląd lokalny).', status: 'new', admin_note: null, public_title: 'Przynęta ale nie na te ryby', video_url: null },
          );
        }
        if (req.url.startsWith('/api/admin/stories') && new URL(req.url, 'http://localhost').searchParams.get('action') === 'screenplay') {
          const drafts: Map<string, any> = ((globalThis as any).__odlotekDevScreenplays ??= new Map());
          const handler = createScreenplayHandler({ verify: async () => true, configured: () => true, rest: async (route: string, options: any = {}) => {
            const url = new URL(route, 'http://localhost');
            const id = url.searchParams.get('story_id')?.replace(/^eq\./, '') || options.body?.story_id;
            const revision = Number(url.searchParams.get('revision')?.replace(/^eq\./, ''));
            const current = drafts.get(id);
            if (!options.method) return { data: id ? (current ? [current] : []) : [...drafts.entries()].map(([story_id, draft]) => ({ story_id, updated_at: draft.updated_at })), contentRange: '' };
            if (!store.some(story => story.id === id)) throw Object.assign(new Error('Nie ma historii.'), { status: 404 });
            if (options.method === 'POST' && current) throw Object.assign(new Error('Konflikt.'), { status: 409 });
            if (options.method === 'PATCH' && (!current || current.revision !== revision)) return { data: [], contentRange: '' };
            const draft = { revision: options.body.revision, payload: options.body.payload, updated_at: new Date().toISOString() };
            drafts.set(id, draft); return { data: [draft], contentRange: '' };
          } });
          await handler(req, res); return;
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.url.startsWith('/api/stories') && req.method === 'GET') {
          const rows = store.filter((s) => s.status !== 'rejected');
          const page = Math.max(0, Number.parseInt(new URL(req.url, 'http://localhost').searchParams.get('page') || '0', 10) || 0);
          // Tytuł jest zawsze publiczny (public_title zostaje dla starych wierszy).
          const visible = rows.filter(s => s.public_title || s.title);
          const rank = { processing: 0, planned: 1, new: 2 };
          const sorted = [...visible].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
          const stories = sorted.slice(page * 50, page * 50 + 50).map(s => ({ title: s.public_title || s.title, status: s.status, videoUrl: s.status === 'recorded' ? s.video_url || null : null }));
          res.end(JSON.stringify({ totalCount: rows.length, publicCount: visible.length, stories, page, configured: true, localDev: true }));
          return;
        }
        if (req.url.startsWith('/api/stories') && req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const ch of req) chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (body?.website) { res.statusCode = 201; res.end(JSON.stringify({ ok: true, id: 'accepted' })); return; }
          if (!body?.title || body.title.trim().length < 3 || !body?.content || body.content.trim().length < 30 || !body?.consentYoutube) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Uzupełnij tytuł (min. 3 znaki), treść (min. 30 znaków) i zgodę.' }));
            return;
          }
          // Ta sama ochrona co na produkcji — inaczej podgląd „puszczałby” spam,
          // który na Vercelu zostałby odrzucony. Sprawdzenie jest tanie i lokalne.
          let reviewNote: string | null = null;
          {
            const guard = await import('./api/_lib/spamGuard.js');
            const verdict = guard.evaluateStorySubmission({
              formOpenedAt: Number(body?.formOpenedAt) || 0,
              title: String(body.title || ''),
              content: String(body.content || ''),
              honeypot: typeof body?.website === 'string' ? body.website : '',
              recent: store.map((s) => ({
                title: s.title,
                content: s.content,
                createdAt: Date.parse(s.created_at) || 0,
                status: s.status,
              })),
            });
            if (verdict.action === 'reject') {
              if (verdict.silent) {
                res.statusCode = 201;
                res.end(JSON.stringify({ ok: true, id: 'accepted' }));
                return;
              }
              res.statusCode = 429;
              res.end(JSON.stringify({ error: verdict.message }));
              return;
            }
            // 'review' też ZAPISUJE — tylko z notatką, tak jak produkcja.
            reviewNote = verdict.action === 'review' ? guard.describeReview(verdict.reasons) : null;
          }
          const item = {
            id: mod.randomUUID(),
            created_at: new Date().toISOString(),
            story_type: body.storyType === 'fiction' ? 'fiction' : 'real',
            is_anonymous: body.isAnonymous !== false,
            author_name: body.isAnonymous === false ? String(body.authorName || '').trim().slice(0, 50) : null,
            category: String(body.category || 'codziennosc'),
            title: String(body.title).trim().slice(0, 120),
            public_title: String(body.title).trim().slice(0, 120),
            video_url: null,
            content: String(body.content).trim().slice(0, 6000),
            status: 'new',
            admin_note: reviewNote,
          };
          store.unshift(item);
          res.statusCode = 201;
          res.end(JSON.stringify({ ok: true, id: item.id, createdAt: item.created_at }));
          return;
        }
        if (req.url.startsWith('/api/admin/stories') && req.method === 'GET') {
          res.end(JSON.stringify({ stories: store, localDev: true }));
          return;
        }
        if (req.url.startsWith('/api/admin/stories') && req.method === 'PATCH') {
          const chunks: Buffer[] = [];
          for await (const ch of req) chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const found = store.find((s) => s.id === body?.id);
          if (found) {
            if (body.status) found.status = body.status;
            if (body.adminNote !== undefined) found.admin_note = body.adminNote || null;
            if (body.videoUrl !== undefined) found.video_url = body.videoUrl || null;
            if (body.title !== undefined) found.title = body.title;
            if (body.content !== undefined) found.content = body.content;
          }
          res.end(JSON.stringify({ ok: true, story: found || null }));
          return;
        }
        if (req.url.startsWith('/api/admin/stories') && req.method === 'DELETE') {
          const u = new URL(req.url, 'http://localhost');
          const id = u.searchParams.get('id');
          const idx = store.findIndex((s) => s.id === id);
          if (idx >= 0) store.splice(idx, 1);
          (globalThis as any).__odlotekDevScreenplays?.delete(id);
          res.end(JSON.stringify({ ok: true }));
          return;
        }
      }

      if (req.url === '/api/convert-mp4' && req.method === 'POST') {
        const bin = await detectFfmpeg();
        if (!bin) {
          res.statusCode = 501;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'FFmpeg nie jest zainstalowany lokalnie' }));
          return;
        }
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'odlotek-'));
        const inputFile = path.join(tmpDir, 'input.webm');
        const outputFile = path.join(tmpDir, 'output.mp4');
        try {
          const chunks: Buffer[] = [];
          let total = 0;
          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            total += buf.length;
            if (total > 250 * 1024 * 1024) {
              res.statusCode = 413;
              res.end('Plik za duży');
              return;
            }
            chunks.push(buf);
          }
          await fs.writeFile(inputFile, Buffer.concat(chunks));
          await new Promise<void>((resolve, reject) => {
            const proc = spawn(bin, [
              '-y', '-i', inputFile,
              '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
              '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
              '-movflags', '+faststart', outputFile,
            ]);
            let stderr = '';
            proc.stderr.on('data', (d) => { stderr += d.toString(); });
            proc.on('error', reject);
            proc.on('close', (c) => (c === 0 ? resolve() : reject(new Error(stderr.slice(-400)))));
          });
          const mp4Buf = await fs.readFile(outputFile);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'video/mp4');
          res.setHeader('Content-Length', String(mp4Buf.length));
          res.end(mp4Buf);
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Błąd konwersji' }));
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
        return;
      }

      next();
    });
  }

  return {
    name: 'odlotek-local-ffmpeg',
    configureServer(server) { attachRoutes(server.middlewares); },
    configurePreviewServer(server) { attachRoutes(server.middlewares); },
  };
}

/**
 * Proxy `/api` → produkcja. Produkcyjny backend ustawia ciasteczko sesji z `Secure`
 * (bo na Vercelu jest https), a my serwujemy studio po `http://localhost` — przeglądarka
 * odrzuciłaby takie ciasteczko i logowanie „nie działałoby”. Dlatego zdejmujemy
 * tylko `Secure` (i ewentualny `Domain`), resztę atrybutów zostawiamy bez zmian.
 */
function buildLiveProxy(target: string) {
  return {
    '/api': {
      target,
      changeOrigin: true,
      secure: true,
      bypass: (req: any) => (isLocalOnlyApi(req.url) ? req.url : undefined),
      configure: (proxy: any) => {
        proxy.on('proxyRes', (proxyRes: any) => {
          const raw = proxyRes.headers['set-cookie'];
          if (!raw) return;
          const list = Array.isArray(raw) ? raw : [raw];
          proxyRes.headers['set-cookie'] = list.map((cookie: string) =>
            cookie.replace(/;\s*Secure/gi, '').replace(/;\s*Domain=[^;]+/gi, '')
          );
        });
      },
    },
  };
}

/**
 * Pieczątka buildu w `index.html` (`<meta name="odlotek-build" content="...">`).
 * Aplikacja desktopowa porównuje ją z wersją na produkcji i otwiera NOWSZĄ —
 * dzięki temu pobrany raz .exe nigdy nie pokaże starszego interfejsu niż ten,
 * który mamy w kodzie, a gdy produkcja dogoni/ucieknie, przełączy się sam.
 */
function buildStampPlugin(): Plugin {
  const stamp = (process.env.ODLOTEK_BUILD_STAMP || String(Date.now())).replace(/[^0-9]/g, '') || '1';
  return {
    name: 'odlotek-build-stamp',
    transformIndexHtml(html) {
      const tag = `<meta name="odlotek-build" content="${stamp}" />`;
      return html.includes('</head>') ? html.replace('</head>', `    ${tag}\n  </head>`) : `${tag}\n${html}`;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localFfmpegPlugin(), buildStampPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    ...(LIVE_API_TARGET ? { proxy: buildLiveProxy(LIVE_API_TARGET) } : {}),
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    ...(LIVE_API_TARGET ? { proxy: buildLiveProxy(LIVE_API_TARGET) } : {}),
  },
});
