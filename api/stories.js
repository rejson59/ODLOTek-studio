import { publicStory, sortByStatusPriority } from './_lib/publicStories.js';
import { getClientIp, hashIp, readJsonBody, sendJson } from './_lib/auth.js';
import { isSupabaseConfigured, parseTotalFromRange, supabaseRest } from './_lib/supabase.js';
import {
  BLOCK_MS,
  STRIKES_FOR_BLOCK,
  describeReview,
  evaluateStorySubmission,
} from './_lib/spamGuard.js';

const ALLOWED_TYPES = new Set(['real', 'fiction']);
const ALLOWED_CATEGORIES = new Set([
  'codziennosc',
  'sklep',
  'szkola_praca',
  'znajomi',
  'przypal',
  'inne',
]);

function cleanSingleLine(str, maxLen) {
  return String(str ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultiline(str, maxLen) {
  return String(str ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, maxLen);
}

function cleanPublicHandle(raw) {
  const s = String(raw ?? '').trim().replace(/^@+/, '');
  if (!/^[a-zA-Z0-9._-]{2,40}$/.test(s)) return null;
  return `@${s}`;
}

export default async function handler(req, res) {
  // Explicit allowlist: public status only, never content, identity or private notes.
  if (req.method === 'GET') {
    if (!isSupabaseConfigured()) {
      return sendJson(res, 200, { totalCount: 0, configured: false });
    }
    try {
      const page = Math.max(0, Math.min(10000, Number.parseInt(new URL(req.url || '/', 'http://localhost').searchParams.get('page') || '0', 10) || 0));
      const pageSize = 50;
      const [storiesRes, countRes, wsRes] = await Promise.all([
        // Tylko wiersze, które NIE czekają na sprawdzenie. Wcześniej każdy
        // spam trafiał na stronę główną, bo notatka niczego nie ukrywała —
        // „cipacipacipa” wisiało publicznie, dopóki ktoś ręcznie nie usunął.
        supabaseRest(`odlotek_stories?select=title,status,video_url,admin_note,sort_order&status=neq.rejected&or=(admin_note.is.null,admin_note.not.like.Do%20sprawdzenia*)&order=sort_order.asc.nullslast,created_at.desc,id.desc&limit=${pageSize}&offset=${page * pageSize}`, {
          prefer: 'count=exact',
        }),
        supabaseRest('odlotek_stories?select=id&status=neq.rejected&or=(admin_note.is.null,admin_note.not.like.Do%20sprawdzenia*)&limit=1', { prefer: 'count=exact' }),
        supabaseRest('odlotek_workspace?id=eq.main&select=branding&limit=1').catch(() => null),
      ]);
      const br = Array.isArray(wsRes?.data) && wsRes.data[0]?.branding ? wsRes.data[0].branding : null;
      const socials = br
        ? {
            youtubeHandle: cleanPublicHandle(br.youtubeHandle),
            tiktokHandle: cleanPublicHandle(br.tiktokHandle),
            instagramHandle: cleanPublicHandle(br.instagramHandle),
          }
        : undefined;
      return sendJson(res, 200, {
        totalCount: parseTotalFromRange(countRes.contentRange),
        publicCount: parseTotalFromRange(storiesRes.contentRange),
        // Najpierw ręczna kolejność właściciela, potem automat
        // (to się robi → plany → nowe). `sortOrder` jest potrzebny tylko
        // do posortowania, więc nie wysyłamy go do przeglądarki.
        stories: sortByStatusPriority(
          (Array.isArray(storiesRes.data) ? storiesRes.data : []).map(publicStory).filter(Boolean)
        ).map(({ sortOrder: _ignored, ...rest }) => rest),
        page,
        configured: true,
        ...(socials ? { socials } : {}),
      }, { 'Cache-Control': 'no-store' });
    } catch (err) {
      console.error('Stories count error:', err?.message);
      return sendJson(res, 503, { error: 'Nie udało się pobrać listy historii.' }, { 'Cache-Control': 'no-store' });
    }
  }

  if (req.method === 'POST') {
    if (!isSupabaseConfigured()) {
      return sendJson(res, 503, { error: 'Baza historii jest chwilowo niedostępna.' });
    }

    let body;
    try {
      body = await readJsonBody(req, 32 * 1024);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Historia jest za długa (maksymalnie 6000 znaków).' });
      }
      return sendJson(res, 400, { error: 'Nieprawidłowy format danych.' });
    }

    const storyType = ALLOWED_TYPES.has(body?.storyType) ? body.storyType : null;
    if (!storyType) {
      return sendJson(res, 400, { error: 'Wybierz, czy historia jest z życia wzięta, czy wymyślona.' });
    }

    const isAnonymous = body?.isAnonymous !== false;
    const rawAuthor = cleanSingleLine(body?.authorName, 50);
    if (!isAnonymous && rawAuthor.length < 2) {
      return sendJson(res, 400, { error: 'Podaj podpis (min. 2 znaki) albo zaznacz „Anonimowo”.' });
    }

    const category = ALLOWED_CATEGORIES.has(body?.category) ? body.category : 'codziennosc';
    const title = cleanSingleLine(body?.title, 120);
    const content = cleanMultiline(body?.content, 6000);
    const consentYoutube = body?.consentYoutube === true;

    if (title.length < 3) {
      return sendJson(res, 400, { error: 'Wpisz krótki tytuł historii (min. 3 znaki).' });
    }
    if (content.length < 30) {
      return sendJson(res, 400, { error: 'Rozwiń trochę historię (minimum 30 znaków).' });
    }
    if (!consentYoutube) {
      return sendJson(res, 400, { error: 'Zaznacz zgodę na wykorzystanie historii w filmie ODLOTek.' });
    }

    const ipHash = hashIp(getClientIp(req));
    try {
      // ── Antyspam ────────────────────────────────────────────────────────
      // Do tej pory był tylko limit 5 na godzinę — a bot wysłał 5 zgłoszeń
      // w 32 sekundy, bo tyle właśnie mieściło się w limicie. Teraz decyduje
      // zestaw reguł z api/_lib/spamGuard.js (odstęp, limity, duplikaty,
      // powtórzenia, honeypot, czas wypełnienia). Dodatkowo zdarzenia trafiają
      // do `odlotek_spam_events`, więc po kilku próbach jest krótka blokada.
      const nowMs = Date.now();
      const dayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
      const [recentRes, strikesRes] = await Promise.all([
        supabaseRest(
          `odlotek_stories?select=title,content,created_at&ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(dayAgo)}&order=created_at.desc&limit=20`
        ),
        supabaseRest(
          `odlotek_spam_events?select=reason,created_at&ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(dayAgo)}&order=created_at.desc&limit=20`
        ).catch(() => ({ data: [] })),
      ]);

      const recent = (Array.isArray(recentRes.data) ? recentRes.data : []).map((r) => ({
        title: r.title,
        content: r.content,
        createdAt: Date.parse(r.created_at) || 0,
        status: r.status,
      }));
      // Liczą się tylko realne sygnały spamu. Zwykłe walidacje („za krótki
      // tytuł”) NIE są podstawą blokady — inaczej literówka blokowała konto.
      const scoreable = new Set([
        'repetitive',
        'known-spam',
        'duplicate-title',
        'duplicate-content',
        'honeypot',
        'gibberish',
        'profanity',
        'syllable-loop',
        'flood-hour',
        'flood-day',
      ]);
      // Odrzucenia zapisujemy z prefiksem 'blocked:' (nie 'blocked'), więc
      // trafienia nie mnożą się przy każdym odrzuconym żądaniu.
      const strikeRows = (Array.isArray(strikesRes?.data) ? strikesRes.data : []).filter((e) => scoreable.has(e.reason));
      const strikes = strikeRows.length;
      // Blokada liczona od NAJSTARSZEGO z 3 trafień, nie od ostatniego.
      // Poprzednio okno przesuwało się z każdą blokadą i po 3 trafieniach
      // „samo się odnawiało” w nieskończoność — a gdy trafienia wypadły
      // z okna 24h, trolle znów przechodziły. Teraz blokada jest od
      // pierwszego trafienia i kończy się dokładnie po BLOCK_MS.
      const strikeWindow = strikeRows.slice(0, STRIKES_FOR_BLOCK);
      const oldestStrikeMs = strikeWindow.length
        ? Math.min(...strikeWindow.map((e) => Date.parse(e.created_at) || 0))
        : 0;
      const blockedUntil = strikes >= STRIKES_FOR_BLOCK ? oldestStrikeMs + BLOCK_MS : 0;

      const verdict = evaluateStorySubmission({
        formOpenedAt: Number(body?.formOpenedAt) || 0,
        title,
        content,
        honeypot: typeof body?.website === 'string' ? body.website : '',
        recent,
        now: nowMs,
        strikes,
        blockedUntil,
      });

      const noteSpam = (reason) =>
        supabaseRest('odlotek_spam_events', {
          method: 'POST',
          body: { ip_hash: ipHash, reason },
          prefer: 'return=minimal',
        }).catch(() => {});

      if (verdict.action === 'reject') {
        // Prefiks 'blocked:' — inaczej każde odrzucenie „w trakcie blokady”
        // dopisywałoby nowe trafienie i blokada przedłużała się bez końca.
        void noteSpam(verdict.reason === 'blocked' ? 'blocked:seen' : verdict.reason);
        // Honeypot: bot dostaje zmyślony sukces, ale nic nie zapisujemy.
        // Człowiek nigdy tu nie trafi (ukryte pole jest niewidoczne).
        if (verdict.silent) return sendJson(res, 201, { ok: true, id: 'accepted' });
        return sendJson(res, 429, { error: verdict.message || 'Nie udało się przyjąć historii. Spróbuj później.' });
      }
      // 'allow' i 'review' zapisujemy oba. Różnica: 'review' dostaje notatkę,
      // żeby wiedzieć, że to zgłoszenie warto obejrzeć, a nie że jest złe.
      // Wcześniej 'review' nie istniało — wszystko podejrzane leciało do kosza
      // i ludzie tracili historie, widząc „wysłano”.
      const reviewNote = verdict.action === 'review' ? describeReview(verdict.reasons) : null;
      if (verdict.action === 'review') void noteSpam(`review:${(verdict.reasons || []).join(',')}`);

      const { data } = await supabaseRest('odlotek_stories?select=id,created_at', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          story_type: storyType,
          is_anonymous: isAnonymous,
          author_name: isAnonymous ? null : rawAuthor,
          category,
          title,
          // Każdy tytuł jest publiczny — tabela na stronie głównej pokazuje wszystkie historie.
          public_title: title,
          content,
          consent_youtube: true,
          status: 'new',
          ip_hash: ipHash,
          admin_note: reviewNote,
        },
      });

      const created = Array.isArray(data) ? data[0] : data;
      return sendJson(res, 201, {
        ok: true,
        id: created?.id || null,
        createdAt: created?.created_at || new Date().toISOString(),
      });
    } catch (err) {
      if (err?.message === 'STORY_SUBMISSION_BLOCKED') {
        return sendJson(res, 403, { error: 'Wysyłanie historii z tego połączenia zostało zablokowane.' });
      }
      console.error('Story submit error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się zapisać historii. Spróbuj ponownie za chwilę.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' });
}
