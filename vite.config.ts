import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execFile, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
      if (req.url === '/api/capabilities' && req.method === 'GET') {
        const bin = await detectFfmpeg();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ serverMp4: Boolean(bin) }));
        return;
      }

      // Local Vite dev-server emulation for /api/auth & /api/stories (on Vercel, real /api/*.js serverless functions run!)
      if (req.url?.startsWith('/api/auth')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'GET') {
          res.end(JSON.stringify({ configured: false, authenticated: true, localDev: true }));
          return;
        }
        if (req.method === 'POST') {
          res.end(JSON.stringify({ authenticated: true, localDev: true }));
          return;
        }
        if (req.method === 'DELETE') {
          res.end(JSON.stringify({ authenticated: false, localDev: true }));
          return;
        }
      }

      if (req.url?.startsWith('/api/stories') || req.url?.startsWith('/api/admin/stories')) {
        const mod = await import('node:crypto');
        const store: any[] = ((globalThis as any).__odlotekDevStories ??= []);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.url.startsWith('/api/stories') && req.method === 'GET') {
          res.end(JSON.stringify({ totalCount: store.filter((s) => s.status !== 'rejected').length, configured: true, localDev: true }));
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
          const item = {
            id: mod.randomUUID(),
            created_at: new Date().toISOString(),
            story_type: body.storyType === 'fiction' ? 'fiction' : 'real',
            is_anonymous: body.isAnonymous !== false,
            author_name: body.isAnonymous === false ? String(body.authorName || '').trim().slice(0, 50) : null,
            category: String(body.category || 'codziennosc'),
            title: String(body.title).trim().slice(0, 120),
            content: String(body.content).trim().slice(0, 6000),
            status: 'new',
            admin_note: null,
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
          }
          res.end(JSON.stringify({ ok: true, story: found || null }));
          return;
        }
        if (req.url.startsWith('/api/admin/stories') && req.method === 'DELETE') {
          const u = new URL(req.url, 'http://localhost');
          const id = u.searchParams.get('id');
          const idx = store.findIndex((s) => s.id === id);
          if (idx >= 0) store.splice(idx, 1);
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

export default defineConfig({
  plugins: [react(), tailwindcss(), localFfmpegPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
});
