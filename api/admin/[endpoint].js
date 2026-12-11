import { sendJson } from '../_lib/auth.js';
import audio from '../_lib/adminHandlers/audio.js';
import panel from '../_lib/adminHandlers/panel.js';
import publish from '../_lib/adminHandlers/publish.js';
import socialOauth from '../_lib/adminHandlers/social-oauth.js';
import stories from '../_lib/adminHandlers/stories.js';
import workspace from '../_lib/adminHandlers/workspace.js';

// Panel administracyjny jako JEDNA funkcja serverless.
//
// Plan Hobby Vercela pozwala na 12 funkcji w jednym wdrożeniu, a sześć osobnych
// plików w api/admin/ zjadało limit i wywalało deploy komunikatem
// „No more than 12 Serverless Functions”. Trzymamy więc handlery w
// api/_lib/adminHandlers/ (katalog z podkreślnikiem nie jest routowany),
// a ten plik kieruje żądanie na właściwy z nich.
//
// Adresy publiczne się nie zmieniają: /api/admin/panel, /api/admin/publish,
// /api/admin/audio, /api/admin/stories, /api/admin/workspace,
// /api/admin/social-oauth. Parametr trasy nazywa się `endpoint` właśnie
// dlatego, że wszystkie te endpointy używają własnego `?action=` i nie mogą
// się nawzajem nadpisywać w req.query.

export const HANDLERS = {
  audio,
  panel,
  publish,
  'social-oauth': socialOauth,
  stories,
  workspace,
};

const HANDLER_NAMES = Object.keys(HANDLERS).join(', ');

export default function handler(req, res) {
  const endpoint = String(req.query?.endpoint ?? '').toLowerCase();
  const route = HANDLERS[endpoint];
  if (!route) {
    return sendJson(
      res,
      404,
      { error: `Nieznany endpoint panelu: "${endpoint}". Dostępne: ${HANDLER_NAMES}.` },
      { 'X-Robots-Tag': 'noindex, nofollow' },
    );
  }
  return route(req, res);
}
