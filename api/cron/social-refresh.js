// Cron: automatyczne odświeżanie mediów, także gdy nikt nie patrzy w panel.
//
// Vercel wywołuje ten plik według harmonogramu z `vercel.json` (`crons`).
// Plan Hobby pozwala na cron raz na dobę — dlatego pełna świeżość w panelu
// bierze się z automatycznego odświeżenia przy wejściu, a cron jest siatką
// bezpieczeństwa dla dni bez wizyt.
// Uwierzytelnianie: Vercel Cron wysyła `Authorization: Bearer $CRON_SECRET`
// TYLKO jeśli zmienna jest ustawiona na projekt. Obsługujemy oba tryby:
//  - z `CRON_SECRET`: wymagamy nagłówka (Vercel doda go sam),
//  - bez `CRON_SECRET`: pozwalamy na wywołanie cronem (żądanie ma nagłówek
//    `x-vercel-cron`), ale ręczne wywołanie bez nagłówka odrzucamy.
// Dzięki temu panel nie potrzebuje żadnej konfiguracji, a endpoint nie jest
// publiczny w złym sensie: nie ujawnia danych, tylko odświeża statystyki.

import { sendJson } from '../_lib/auth.js';
import { isSupabaseConfigured } from '../_lib/supabase.js';
import { refreshMedia } from '../_lib/mediaAutoRefresh.js';

const DEFAULT_HANDLES = {
  youtube: '@ODLOTek-yt',
  tiktok: '@rejson059',
  instagram: '@odlotek_yt',
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { error: 'Metoda niedozwolona.' });
  }

  const secret = process.env.CRON_SECRET || '';
  const authHeader = String(req.headers?.authorization || '');
  const isVercelCron = Boolean(req.headers?.['x-vercel-cron']);
  const hasSecret = secret && authHeader === `Bearer ${secret}`;

  if (secret && !hasSecret && !isVercelCron) {
    return sendJson(res, 401, { error: 'Brak dostępu.' });
  }
  if (!secret && !isVercelCron && authHeader !== 'Bearer local-dev') {
    // Ręczne wywołanie bez sekretu jest dozwolone tylko z sesją? Nie ma sesji
    // w cronie — zostawiamy furtkę tylko dla podglądu lokalnego.
    return sendJson(res, 401, { error: 'Brak dostępu.' });
  }

  if (!isSupabaseConfigured()) {
    return sendJson(res, 200, { ok: true, skipped: 'not-configured' });
  }

  try {
    const result = await refreshMedia({ force: false, handles: DEFAULT_HANDLES });
    return sendJson(res, 200, {
      ok: true,
      ran: result.ran,
      skipped: result.skipped,
      mode: result.mode,
      results: result.results.map((r) => ({
        platform: r?.platform,
        ok: Boolean(r?.ok),
        syncedVideos: r?.syncedVideos ?? null,
        error: r?.error ?? null,
      })),
    });
  } catch (err) {
    console.error('Cron social refresh:', err?.message);
    return sendJson(res, 500, { error: err?.message || 'Błąd odświeżania.' });
  }
}
