# ODLOTek Studio

Prywatne studio animacji ODLOTka + publiczna strona z historiami widzów.

- 🌍 **Produkcja:** <https://odlotek.vercel.app>
- 🎬 Publiczna strona: animowany hero, filmy, tabela wysłanych historii, formularz zgłoszeń
- 🛠️ `/studio` — edytor odcinków (sceny, postacie, nagrania głosu, eksport MP4)
- 📊 `/panel` — statystyki YT / TikTok / Instagram, kolejka publikacji, OAuth, migawki projektu

---

## Stos

| Warstwa | Technologia |
|---|---|
| Frontend | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4 |
| Backend | Funkcje serverless Vercel (`api/*.js`, Node ESM) |
| Baza + Storage | Supabase (Postgres + RLS, buckety prywatne) |
| Render | Canvas 2D, WebCodecs / MediaRecorder, `mp4-muxer` |

---

## Start lokalny

```bash
npm ci            # instalacja z lockfile
cp .env.example .env.local   # uzupełnij sekrety (patrz niżej)
npm run dev       # http://localhost:5173
```

Bez zmiennych środowiskowych strona publiczna działa w trybie demo, ale
`/studio` i `/panel` pokażą stan „lokalny dev” (bez bazy). Żeby mieć pełnię
funkcji, potrzebujesz Supabase + hasła.

### Studio lokalnie na prawdziwych danych (`dev:live`)

Gdy na Vercelu nie ma jak wdrożyć (np. `402 api-deployments-free-per-day`),
a chcesz pracować w **najnowszym studiu ze swoimi danymi**:

```bash
npm ci
npm run dev:live        # http://localhost:5173/studio
```

`dev:live` uruchamia Vite z proxy `/api` → `https://odlotek.vercel.app`:
- logujesz się **swoim hasłem studia** (sesja z produkcji),
- workspace, postacie, odcinki i nagrania idą do **tej samej bazy Supabase**,
- podmiana ciasteczka sesji zdejmuje tylko `Secure` (produkcja to https,
  localhost to http) — bez tego przeglądarka odrzuciłaby logowanie,
- lokalnie zostaje wyłącznie render (`/api/capabilities`, `/api/render-mp4`),
  bo tam potrzebny jest ffmpeg z Twojej maszyny.

Inny cel (np. własny backend): `ODLOTEK_API_PROXY=http://127.0.0.1:3000 npm run dev:live`.
Zwykłe `npm run dev` dalej działa na mockach w pamięci i nie dotyka danych właściciela.

### Skrypty

```bash
npm run dev         # dev server na mockach (0.0.0.0:5173)
npm run dev:live    # dev server + prawdziwe API/Supabase (proxy /api → produkcja)
npm run build       # typecheck src + api + build produkcyjny
npm run preview     # podgląd builda
npm run typecheck   # tsc -b && tsc -p tsconfig.api.json
npm run lint        # to samo co typecheck, w formacie czytelnym dla CI
npm test            # wszystkie testy skryptowe (node --test)
npm run test:scene  # pojedynczy zestaw testów
npm run audit:mma   # audyt integralności odcinków MMA
npm run cli -- upload-yt <plik.mp4> --id <queue-id>   # upload przez YouTube API
```

---

## Zmienne środowiskowe

Pełna lista z opisami: **[`.env.example`](.env.example)**.

| Zmienna | Wymagana | Do czego |
|---|---|---|
| `SUPABASE_URL` | ✅ | adres projektu Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | klucz serwerowy (tylko `api/`) |
| `STUDIO_PASSWORD` | ✅ | hasło do `/studio` i `/panel` |
| `STUDIO_SESSION_SECRET` | ✅ | podpis ciasteczek sesji (32+ znaki) |
| `SOCIAL_TOKEN_SECRET` | ⬜ opcjonalne | osobny klucz AES dla tokenów OAuth; bez niego używany jest `STUDIO_SESSION_SECRET` (bezpieczne) |
| `STORY_IP_SALT` | ⬜ opcjonalne | sól hashy IP dla limitu zgłoszeń; bez niej używany jest `STUDIO_SESSION_SECRET` |
| `PUBLIC_SITE_URL` | ⬜ | bazowy adres (linki CTA, redirect OAuth) |
| `YOUTUBE_*`, `TIKTOK_*`, `META_*` | ⬜ | klucze aplikacji OAuth (albo z panelu) |

**Sekrety ustawiasz w Vercel → Settings → Environment Variables** (wszystkie
środowiska: Production, Preview, Development). Nigdy nie trafiają do repo.

---

## Baza danych

Pełny, idempotentny schemat: **[`supabase/schema.sql`](supabase/schema.sql)**.

```
odlotek_workspace            projekt studia (1 wiersz, revision = blokada optymistyczna)
odlotek_workspace_snapshots  migawki (auto co 5 min, ręczne, przed migracją)
odlotek_stories              zgłoszenia widzów (publiczna tylko projekcja tytułu)
odlotek_social_accounts      konta OAuth (tokeny AES-256-GCM)
odlotek_social_snapshots     dzienne statystyki (wykres w panelu)
odlotek_social_videos        filmy i ich liczby
odlotek_publish_queue        kolejka publikacji
odlotek_admin_settings       hasło studia, klucze OAuth aplikacji
```

Migracje przyrostowe leżą w `supabase/migrations/` (uruchamiaj chronologicznie).

**RLS:** wszystkie tabele mają włączone RLS i **zero polityk** — dostęp ma
wyłącznie `service_role`, czyli backend. Klucz service_role nigdy nie może
znaleźć się w kodzie klienta.

---

## Deploy

### Stan faktyczny (ważne)

Projekt na Vercelu nazywa się **`odlotek`**, a **auto-deploy z `main` działa**
— każdy push na `main` tworzy produkcyjny deployment i przypisuje alias
`odlotek.vercel.app` (sprawdzone 2026-12-09: `dpl_CGBpag…`, `dpl_fADE4f…`,
`dpl_8YNEZEF…` — wszystkie READY/PROMOTED bez ręcznego deployu).

Publikacja to więc po prostu **commit na `main`**. Ręczny deploy
(`vercel deploy --prod` / Vercel API) nadal działa, ale nie jest potrzebny.

Wcześniej istniał przycisk „Publikuj na stronie" korzystający z Deploy Hooka
(`POST /api/admin/deploy`). Wymagał osobnej zmiennej `VERCEL_DEPLOY_HOOK`,
której właściciel nie chce utrzymywać — bez niej przycisk zwracał 501, więc
był martwy. Został usunięty razem z endpointem; w panelu chmury jest teraz
jedna cicha linijka „Strona aktualizuje się sama po zapisie".

Dodatkowo: produkcja historycznie stała na promowanym preview z brancha
`arena/9c80d206-…`, który nie został zmergowany do `main`. Przed każdym
deployem sprawdź, czy wdrażasz kod **zawierający** tamte zmiany — inaczej
cofniesz funkcje (nowy edytor mobilny, publiczną tabelę historii, testy).

### Konfiguracja Vercela

| Pole | Wartość |
|---|---|
| Framework | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node | 22.x+ |
| Root directory | `/` (repo root) |

### Routing

Aplikacja używa własnego routera na `history.pushState` w `src/main.tsx`
(`/`, `/studio`, `/panel`, `/privacy`, `/terms`). Nie ma `react-router`, więc
fallback SPA na `index.html` obsługuje `vercel.json` (`rewrites`), wraz z
przekierowaniem `/api/tiktok/callback` na handler OAuth i nagłówkami
bezpieczeństwa (`nosniff`, `X-Frame-Options`, `noindex` dla `/studio`, `/panel`, `/api`).

### OAuth — adresy przekierowań

Dla każdej platformy w konsoli dostawcy ustaw **dokładnie**:

```
YouTube   https://odlotek.vercel.app/api/admin/social-oauth?platform=youtube&action=callback
TikTok    https://odlotek.vercel.app/api/admin/social-oauth?platform=tiktok&action=callback
Instagram https://odlotek.vercel.app/api/admin/social-oauth?platform=instagram&action=callback
```

Google i TikTok używają PKCE (S256); stan OAuth jest zaszyfrowany i wygasa po 10 min.

---

## Testy i CI

```bash
npm test           # 10 zestawów: parser, scena, ruch MMA, pająk, głosy, pluralizacja, ...
npm run typecheck  # src/ (TS) + api/ i scripts/ (JS + checkJs)
```

CI (`.github/workflows/ci.yml`) uruchamia na każdym pushu:
typecheck → testy → audyt MMA → build.

`tsconfig.api.json` sprawdza **również `api/` i `scripts/`**. To celowe:
`vite build` nie widzi kodu serverless, więc literówka w nazwie kolumny
przeszłaby niezauważona (tak było z `last_synced_at`).

---

## Ograniczenia, o których trzeba wiedzieć

- **Nagrania głosu:** limit **4,2 MB** na plik (limit ciała żądania Vercela
  4,5 MB). Większe nagrania zostają **tylko w przeglądarce** — UI pokazuje
  ostrzeżenie, ale nie da się ich zsynchronizować.
- **Workspace:** limit ~3,8 MB na JSON projektu.
- **Audio lokalnie:** IndexedDB `odlotek-studio-media-v1`; czyszczenie danych
  przeglądarki = utrata nagrań, których nie zdążyły się wysłać.
- **Odcinki wycofane:** lista w `api/_lib/retiredEpisodes.js` (wspólna dla
  `src/` i `api/`). Dopisuj tam, nigdy w dwóch miejscach.
- **Odmiana liczebników:** używaj `pluralizePl` z `src/lib/pluralizePl.ts`.

---

## Dokumentacja dla agentów AI

**[`AGENTS.md`](AGENTS.md)** — zasady pracy, pułapki projektu, definicja
ukończenia zadania. Przeczytaj **przed** pierwszą zmianą w kodzie.

## Scenariusze i przegląd ujęć

- **Scenariusze → Scenariusze historii** lub **Historie → Scenariusz**: prywatna pracownia z oryginałem historii obok adaptacji, kolejnością scen, postaciami i notatkami. Zapis jest wersjonowany; konflikt nie nadpisuje nowszego szkicu. Kopię lokalną można pobrać jako JSON, a przyciskiem „Wczytaj z chmury” jawnie rozwiązać konflikt.
- „Utwórz animację” działa po zapisaniu szkicu. Powtórne użycie otwiera istniejący odcinek bez nadpisywania nagrań. Opisy akcji stają się notatkami, nie automatycznie wyreżyserowaną animacją.
- **Studio → ikona siatki (Storyboard ujęć)**: opcjonalny przegląd miniatur, wybór, odtwarzanie, nagrywanie i zmiana kolejności. Escape zamyka widok. Aktualna oś czasu zachowuje własny układ.
- Schemat pracowni: `supabase/migrations/20261211_story_screenplays.sql`; istniejąca baza ma już tę tabelę. Endpoint pozostaje pod `/api/admin/stories?action=screenplay`, więc nie dodaje trzynastej funkcji Vercel.
- Audyt animacji zapisuje odtąd do `tmp/motion-audits/`. `--out=nazwa` oznacza podkatalog tego folderu; wyjście poza niego i dowiązania symboliczne są odrzucane przed czyszczeniem plików.

## Zespół agentów

Aktualne zasady: [AGENTS.md](AGENTS.md). Komunikacja bez merge: [tablica zespołu](docs/coordination/README.md); [prompt rejestracyjny](docs/coordination/WORKER_PROMPT.md). Stary dziennik AGENT został wycofany; historia pozostaje w Git.
