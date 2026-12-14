# AGENT.md — zasady pracy nad ODLOTek Studio

> Ten plik jest **kontraktem** między właścicielem projektu (Rejson) a agentem AI.
> Jeśli tracisz kontekst — ten plik + `README.md` + `supabase/schema.sql` wystarczą, żeby wrócić do pracy.

---

## 0. OBOWIĄZEK AGENTA: CZYTAJ I AKTUALIZUJ TEN PLIK

**Zanim zrobisz cokolwiek innego — przeczytaj cały `AGENT.md`.**

Praca z tym plikiem to nie opcja, a część zadania:

1. **Na START każdej sesji / każdej wiadomości po przerwie:**
   przeczytaj `AGENT.md` w całości. To jedyne źródło zasad właściciela,
   pułapek projektu i stanu prac. Bez tego nie zaczynaj edycji.

2. **W TRAKCIE pracy:** gdy tylko odkryjesz coś istotnego, dopisz to **od razu**
   (nie „potem”, bo kontekst się urywa):
   - nowa pułapka / pułapka potwierdzona w praktyce → sekcja 3,
   - nowa decyzja architektoniczna albo ograniczenie → sekcja 2 lub 5,
   - nowy skrypt / zmienna środowiskowa / adres → sekcje 2 i 6,
   - ukończony etap → przenieś z „Do zrobienia” do „Zrobione” (sekcja 5).

3. **Na KOŃCU każdej sesji (obowiązkowo, przed podsumowaniem):**
   zaktualizuj sekcję **5. STAN PRACY**: co zrobione, co w toku, co zostało,
   oraz dopisz wszystko, co następny agent musi wiedzieć, żeby nie powtarzać
   czyjejś pracy ani nie cofnąć czyjejś zmiany.

4. **Zasada kompletności:** lepiej zapisać o jeden fakt za dużo niż o jeden za mało.
   Ten plik jest pamięcią projektu — kosztuje mniej niż powtarzanie analizy od zera.

5. **Nigdy** nie usuwaj z tego pliku zasad właściciela ani wpisów o pułapkach.
   Możesz je porządkować i uzupełniać, ale nie kasować historii błędów.

---


---

## 0b. ZNANE POTKNIĘCIA AGENTA (czytaj, zanim powtórzysz)

Te błędy **już się zdarzyły** i kosztowały właściciela czas na poprawianie.
Każdy z nich to bezpośredni powód jego zdenerwowania.

1. **Pominięcie `AGENT.md` na starcie sesji.** Agent dostał skrót kontekstu,
   uznał go za wystarczający i zaczął edycję bez przeczytania tego pliku.
   Efekt: nie wiedział o zasadzie deployu, nie aktualizował sekcji 5 przez
   wiele sesji, a plik zarósł nieaktualnym ostrzeżeniem „produkcja ≠ main",
   które już było nieprawdą.   **Reguła: pierwsza komenda każdej sesji to `cat AGENT.md`.** Nie skrót,
   nie „chyba pamiętam" — pełny odczyt.

2. **Ogłaszanie „gotowe" bez weryfikacji na produkcji.** Agent pisał
   „wdrożone", opierając się na `list_deployments`, ale nie sprawdzał, czy
   najnowszy deploy ma `target: production` i `PROMOTED`. Deploy `STAGED`
   z brancha `arena/...` **nie jest produkcją**, choć wygląda podobnie.

3. **Zaufanie własnemu podsumowaniu zamiast plikowi.** Sekcja 5 przez wiele
   sesji nie była ruszana, więc następny agent czytał nieaktualny stan
   i powtarzał analizę od zera. To dokładnie to, czemu ten plik ma zapobiegać.

4. **Marnowanie czasu na `sleep`.** Agent czekał `sleep 120`/`sleep 165` na
   deploy Vercela. To dwie stracone minuty, w których nic się nie dzieje.
   **Reguła:** nigdy nie blokuj na `sleep` dłużej niż ~20 s. Deploy buduje się
   sam — w tym czasie rób coś pożytecznego (czytaj kod, pisz następny etap,
   sprawdzaj dane), a status deployu sprawdź **na końcu** jednym zapytaniem
   `list_deployments`. Jeśli musisz czekać, użyj `get_process_output` z
   `wait_for`, nie `sleep`.

5. **Naprawianie objawu zamiast przyczyny.** Antyspam „udawał sukces" botom
   i przy okazji gubił historie prawdziwych ludzi. Wyglądało to na działające
   zabezpieczenie — dopóki właściciel nie powiedział, że kolega nie może
   wysłać historii. **Zawsze pytaj: kogo jeszcze dotknie ta reguła?**

---

## 1. ZASADY TWÓRCY (nienegocjowalne)

1. **Każda zmiana kończy się wdrożeniem na produkcję.**
   Właściciel **nie ogląda podglądu w Arena** — korzysta wyłącznie ze strony
   **https://odlotek.vercel.app**. Praca „w plikach" bez deployu = praca niezrobiona.
   Po każdej zmianie: `build → commit → push → deploy na Vercel (target: production) → weryfikacja HTTP`.

2. **Najpierw analiza, potem kod.**
   Przed każdą edycją: ① przeanalizuj całą strukturę projektu, ② wypisz **krok po kroku plan zmian**,
   ③ wypisz **potencjalne błędy/ryzyka**, ④ dopiero potem edytuj. Zawsze w tej kolejności.

3. **Jakość > szybkość. Żadnej drobnicy.**
   Jeśli zaczynasz edycję — zmiany mają być **porządne, kompletne i widoczne**.
   Nie zostawiaj TODO, nie łataj na pół gwizdka, nie „na później".

4. **Język:** odpowiedzi i komentarze w kodzie **po polsku**. Kod (nazwy zmiennych/funkcji) po angielsku.

5. **Design:** właściciel lubi **minimalistyczne, płynne interfejsy** oraz **więcej ikon i grafiki niż tekstu**.
   - Ikonografia: `lucide-react` (nigdy emoji jako ikona funkcjonalna).
   - Ruch: subtelny, celowy, wygładzony (`transition`, spring-like easing), zawsze z obsługą `prefers-reduced-motion`.
   - Tekst: minimum słów, maksimum czytelnych ikon i wizualnych wskazówek.

6. **Nie pytaj o oczywiste.** Jeśli decyzja wynika z tych zasad — podejmij ją i idź dalej.
   Pytaj tylko, gdy realnie blokuje Cię brak informacji albo ryzyko utraty danych właściciela.

---

## 2. FAKTY O PROJEKCIE (stan na 2026-12-09)

### Stack
- **Frontend:** React 19 + Vite 6 + TypeScript 5.8 + Tailwind 4 (`@theme` w `src/index.css`).
- **Backend:** funkcje serverless w `api/*.js` (Vercel, **Node ESM, bez typów**).
- **Baza + Storage:** Supabase, projekt `hzbqzfimtroixnldzjeq` (region eu-central-1).
- **Hosting:** Vercel, projekt **`odlotek`** (`prj_Did9D09z6oPOAKAMsbwKU6b9y7Lv`),
  produkcja: `https://odlotek.vercel.app`, branch produkcyjny w konfiguracji: `main`.

### ✅ HISTORIA ZAMKNIĘTA: `main` = produkcja (stan 2026-12-10)

Poprzednie ostrzeżenie „produkcja ≠ main" **już nie obowiązuje** i zostało
zweryfikowane empiricalnie, nie tylko z pamięci. Każdy push na `main` tworzy
**dwa** deploye: `target: production` (PROMOTED) oraz `target: null` /
`STAGED` z brancha `arena/...`. Produkcja bierze ten pierwszy.

Dowód (2026-12-10): push `f6e4d026` → `dpl_4fvqXJhHqM2R6m22XcbnByjicfxF`
(`target: production`, `readySubstate: PROMOTED`, ref `main`) oraz
`dpl_Grv3pehv3qARTV3kmxAe6CrAcgQh` (`readySubstate: STAGED`, ref `arena/...`).

**Zasada, która obowiązuje teraz:** push na `main` = automatyczny deploy
produkcyjny. Zawsze pushuj `HEAD:main` **i** `HEAD:arena/...`.

### ⚠️ Weryfikacja, że deploy faktycznie jest na produkcji

`gitProviderOptions.createDeployments` **nie jest już `"disabled"`** — auto-deploy
z Git działa. Ale nie zakładaj tego: po pushu sprawdź w `list_deployments`, że
najświeższy wpis ma `target: "production"` i `readySubstate: "PROMOTED"`.
Deploy ze `target: null` / `STAGED` to **preview brancha**, nie produkcja.

### 🧠 BŁĄD ROZUMOWANIA DO NIE POWTARZANIA (mój, 2026-12-10)

Zobaczyłem na produkcji historię „Mój stary kupił hulajnogę elektryczną".
`grep` w `src/` dał 0 trafień — i wpisałem tu wniosek „na produkcji działa
kod spoza tej gałęzi, prawdopodobnie równoległa sesja". **To było nieprawdą
i przez chwilę stało w tym pliku jako fakt.**

Historie **nie żyją w kodzie** — są w bazie Supabase, a `PortfolioPage.tsx`
pobiera je przez `fetch('/api/stories')`. Zero trafień w `src/` jest stanem
**normalnym**, nie dowodem obcego kodu. Wpis był w bazie (`created_at`
2026-12-10 13:09), więc produkcja pokazywała dokładnie to, co powinna.

**Reguła:** zanim napiszesz „to nie z naszej gałęzi", ustal, skąd dane
faktycznie pochodzą — API, baza czy plik. Fałszywy wpis w tym pliku jest
gorszy niż jego brak, bo następny agent będzie się nim kierował.


### Struktura (najważniejsze pliki)
```
api/                      # serverless (ESM, bez TS)
  _lib/auth.js            # sesja HMAC, hasło scrypt, rate-limit
  _lib/crypto.js          # AES-256-GCM dla tokenów OAuth
  _lib/publicStories.js   # projekcja publiczna historii + safeVideoUrl
  _lib/socialSync.js      # synchronizacja YT/TikTok/IG
  admin/{panel,publish,stories,workspace,audio,social-oauth}.js
  {auth,stories,capabilities}.js
src/
  App.tsx                 # shell studia + migracje applyRev* (DANE UŻYTKOWNIKA!)
  components/             # UI (StudioTab ~4k linii, PanelPage ~2k, PortfolioPage ~1k)
  lib/
    drawScene.ts          # silnik renderowania (~10k linii) — NIE RUSZAĆ bez potrzeby
    videoExporter.ts      # WebCodecs/MediaRecorder
    audioEngine.ts        # DSP głosu, miks, lip-sync
    cloudSync.ts          # sync z Supabase
    scriptParser.ts       # parser wklejonego scenariusza
    episodePolicy.ts      # lista wycofanych odcinków (ŹRÓDŁO PRAWDY dla src/)
supabase/migrations/      # SQL (jest już 20261209_story_public_status.sql)
scripts/                  # CLI + testy skryptowe (node --test / assert)
```

### Komendy
```bash
npm ci                       # instalacja (lockfile!)
npx tsc -b                   # typecheck (tylko src/)
npx vite build               # build produkcyjny
node --check api/**/*.js     # syntax check API (tsconfig go NIE obejmuje)
npm run test:scene           # testy skryptowe
npm run audit:mma            # integralność odcinków MMA
```

### Schemat bazy
Pełne DDL w **`supabase/schema.sql`**. Tabele: `odlotek_workspace`, `odlotek_workspace_snapshots`,
`odlotek_stories`, `odlotek_social_accounts`, `odlotek_social_snapshots`, `odlotek_social_videos`,
`odlotek_publish_queue`, `odlotek_admin_settings`.

---

## 3. PUŁAPKI (każda kosztowała już czyjś błąd)

1. **`api/` nie jest objęte TypeScriptem** (`tsconfig.json` → `include: ["src"]`).
   Literówka w nazwie kolumny **przechodzi build**. Zawsze `node --check` + test.
   Przykład realnego błędu: `last_synced_at` zamiast `last_sync_at` → pole zawsze `null`.

2. **Migracje `applyRev*` w `App.tsx` działają na danych właściciela i w chmurze.**
   Nie zmieniaj zachowania; nie podnoś `CURRENT_POLISH_REV` bez powodu.

3. **Dwie listy wycofanych odcinków** (`src/lib/episodePolicy.ts` i `api/admin/workspace.js`)
   kiedyś się rozjechały. Teraz `api/` importuje wspólny moduł — nie duplikuj list.

4. **Klucz AES (`api/_lib/crypto.js`) nie może zależeć od `STUDIO_PASSWORD`** —
   zmiana hasła unieważniłaby wszystkie tokeny OAuth. Format `v1.*` musi pozostać odszyfrowywalny
   (istniejące tokeny), nowe zapisy = `v2.*` z dedykowanym `SOCIAL_TOKEN_SECRET`.

5. **`getClientIp`** — na Vercelu `x-forwarded-for` może być spreparowany przez klienta.
   Używaj `x-vercel-ip` / ostatniego wpisu XFF. Inaczej rate-limit i `ip_hash` są do obejścia.

6. **Limity:** audio 4,2 MB, workspace 3,8 MB (limit ciała żądania Vercel 4,5 MB).
   Zmiana limitu wymaga zmiany w **3 miejscach** (`cloudSync.ts`, `api/admin/audio.js`, `api/admin/workspace.js`) + copy w UI.

7. **`allowedHosts: true`** w `vite.config.ts` jest **potrzebne** pod preview w Arena. Nie usuwaj.

8. **`window.confirm`** — wymienione na `ConfirmDialog`; nie wracaj do natywnych okien.

9. **Favicon / `og:image`** — muszą być lekkie (< 300 KB). Ciężki PNG psuje podgląd w socialach.

10. **Nie commituj `dist/`, `.vercel/`, `tmp/`, `node_modules/`** — są w `.gitignore`.

11. **Maskotka na stronie głównej MUSI iść przez `drawCharacter` (`src/lib/drawCharacter.ts`).**
    Historia błędu: w `1f42c11` ktoś napisał ręczny „mini-renderer” owcy, żeby nie
    ładować 250 kB silnika scen. Przez kolejne commity rysunek był dorysowywany
    (czubek, oczy, łapki) i **przestał przypominać postać z odcinków** — właściciel
    zobaczył na stronie „kurdupla”, którego nie ma w żadnym filmie.
    Reguła: nigdy nie rysuj postaci osobnym kodem. `drawCharacter` waży ~47 kB
    (minified), silnik scen `drawScene` ~250 kB — więc kompromis „lekki start
    strony” robi się przez **import rysownika postaci, nie silnika scen**.
    `HeroMascotCanvas` importuje `drawCharacter`, `EpisodeStill` nadal ładuje
    `drawScene` dynamicznie (IntersectionObserver).

12. **`ctx.scale(flipX ? -1 : 1)` w `drawCharacter` obejmuje TEŻ tekst na
    koronie.** Prawa połowa tłumu ma `flipX = true`, więc napis „TYSKIE" na
    kartonowej koronie czytał się jako „EKSIYT". Naprawa: tekst i naklejka są
    rysowane w `ctx.save()` + `ctx.scale(-1, 1)` z **zanegowanymi
    współrzędnymi X**, więc literały są zawsze czytelne. Nie usuwaj tego
    bloku — `drawCardboardCrownAdornment` dostaje `branded` z zewnątrz.

13. **Overlay `spotlight` miał `rgba(0,0,0,0.78)` na krawędzi** — scena
    wyglądała jak czarny prostokąt na telefonie z przygaszonym ekranem.
    Zmniejszone do `0.42` + przystanek `0.14` w połowie promienia. Przy
    zmianie gradientów overlayów **zawsze sprawdź render**, nie sam kod:
    `0.78` w kodzie wygląda niewinnie, a zabija całą scenę.

14. **`node --check` NIE obejmuje `src/`.** Typecheck (`tsc`) nie obejmuje
    `api/`. Zmiana w `api/_lib/*.js` wymaga `node --check`; zmiana w `src/`
    wymaga `npm run typecheck`. Oba — przed commitem.

15. **Klatki animacji da się oglądać bez przeglądarki.** Przepis, który
    działa w tym sandboksie (`canvas` z npm **nie kompiluje się** — brak
    nagłówków), użyj `@napi-rs/canvas` (prekompilowany):
    ```bash
    mkdir -p /tmp/renderer && cd /tmp/renderer
    npm init -y && npm i @napi-rs/canvas esbuild
    # bundle silnika (ESM, platform neutral):
    npx esbuild /repo/src/lib/drawScene.ts --bundle --format=esm \
      --platform=neutral --outfile=drawScene.mjs
    # to samo dla src/data/featuredEpisodes.ts i src/data/presets.ts
    ```
    Potem `createCanvas` + `renderSceneFrame(ctx, scene, DEFAULT_CHARACTERS,
    '9:16', 'shorts-pop', false, t, 2.8, mouthOpen, true, { skipCharBlur: true })`
    i zapis PNG. `getCanvasSize` zwraca `{ w, h }`, **nie** `{ width, height }`
    — częsty błąd dający `undefined` i domyślny rozmiar kanwy.

16. **`mmaShotPlan.ts` NIE pokrywa się z ID scen w `featuredEpisodes.ts`.**
    Plan ma 24 wpisy `mma01-hook`, `mma02-rule`…; scenariusz ma 17 scen
    `mma-zuli-01-intro`, `mma-zuli-02-rule`… Efekt: **`getMmaShotPlan()`
    zwraca `undefined` dla każdej z 17 scen**, więc cała scenografia
    per-akt (`night-route`, `dawn-ceremony`, `kebab-victory`…) była
    **martwym kodem** — mimo 172 linii i komentarzy obiecujących różnorodność.
    Nie „naprawiaj” tego przez dopisanie ID do mapy bez sprawdzenia renderu:
    nowy renderer autobusu (`drawMmaBusInterior2D`) daje wielkie żółte
    słupy na pierwszym planie i wygląda **gorzej** niż stary.
    Akt sceny licz z numeru w ID (`mma-zuli-07-driver` → 7), nie z planu.

17. **`hasMmaAuthoredSet` celowo wyklucza `mma-zuli-*`.** Ktoś wyłączył
    nowy renderer dla tych scen, żeby uniknąć „skoku scenografii” — i słusznie,
    bo nowy wygląda gorzej. Nie usuwaj tego warunku bez obejrzenia klatek.

18. **Problem „wszystkie sceny wyglądają tak samo” to KADROWANIE, nie
    scenografia.** Zmierzone: postacie zajmowały ~28% wysokości kadru 9:16,
    a górne ~55% to niezmienna ściana autobusu. Rozwiązanie: skaluj **same
    postacie** (`actBodyBoost`, 1.00 → 1.26 per akt) i przycinaj scenę
    **tylko w autobusie** (`actCrop`). Skalowanie całej sceny w finale
    ucinało szyld „KEBAB 24H” — dlatego przycięcie jest ograniczone do
    `room-bus-night` / `room-bus-morning`.
    **Skaluj wokół punktu stóp (`y` = kontakt z podłogą), nie środka kadru.**
    Inaczej postacie odrywają się od podłogi albo głowy wychodzą za ekran.
    Wszystkie korekty muszą być w `applyCamera`, **przed** rysowaniem
    napisów — wtedy tekst zostaje nieruchomy i czytelny.

19. **LIMIT VERCELA: 100 deployów API na dobę (plan Hobby).** Sprawdzone
    2026-12-10: `create_deployment` zwrócił `402 Payment Required …
    more than 100, code: "api-deployments-free-per-day"`. Gdy limit jest
    wyczerpany, **webhooki z Git też przestają tworzyć deploye** — push
    przechodzi do GitHuba, ale Vercel nic nie buduje i **nie ma żadnego
    błędu w UI**. Objaw: `git log` ma nowy commit, `list_deployments`
    pokazuje stary `gitSource.sha`.
    **Konsekwencja dla pracy:** nie da się obejść limitu ani z poziomu
    agenta, ani przez `create_deployment`, ani przez push. Trzeba
    **powiedzieć właścicielowi wprost**: kod jest na `main`, build lokalny
    przechodzi, ale produkcja zostanie zaktualizowana po resecie limitu
    (24 h) albo po ręcznym „Redeploy” w panelu Vercel następnego dnia.
    **Nie pisz „wdrożone”, jeśli `gitSource.sha` ≠ `HEAD`.**
    **SPROSTOWANIE (2026-12-10, wieczór):** webhooki Git **działają**.
    Gdy limit się zresetował, push `efc1766` sam utworzył deploy
    produkcyjny `dpl_FrKHUbNK…` bez żadnego `create_deployment`. Wcześniej
    brak deployu tłumaczył **limit**, nie wyłączone webhooki. Uwaga na
    mylące pole projektu `gitProviderOptions.createDeployments:
    "disabled"` — w tym projekcie występuje, a push i tak deployuje.
    **Nie diagnozuj po tym polu; patrz na `list_deployments`.**

20. **Push na `main` i `arena/...` w jednej komendzie może NIE utworzyć
    deployu produkcyjnego.** Sprawdzone 2026-12-10: commit `78436de` dostał
    **tylko** deploy `target: null` / `STAGED` z `githubCommitRef:
    arena/f4e9a24d-…`. Produkcja **została na poprzednim commicie**
    (`dpl_GXocVBT9…` @ `f764390`). Poprzednie commity miały oba deploye —
    więc to **wyścig, nie reguła**. Vercel deduplikuje po SHA i czasem
    buduje tylko jeden.
    **Reguła:** po każdym pushu sprawdź `list_deployments` z filtrem
    `target: "production"` i porównaj `gitSource.sha` z lokalnym `HEAD`.
    Jeśli się nie zgadza — **wymuś deploy jawnie** przez `create_deployment`
    (`git_source: {type: github, ref: main, repoId: "1486291021"}`,
    `target: "production"`). Nie zakładaj, że push = wdrożenie.

21. **`fetch_page` na NIEISTNIEJĄCY asset zwraca HTML strony, nie 404.**
    Sprawdzone 2026-12-10: `https://odlotek.vercel.app/assets/App-C1P1Oudk.js`
    zwrócił pełny landing (rewrite `/(.*)` → `/index.html` z `vercel.json`),
    **z `status: success`**. Wygląda to identycznie jak „deploy nie dotarł”
    i raz już doprowadziło do błędnego wniosku, że produkcja jest stara.
    Ten sam URL po chwili **z parametrem `?v=<sha>`** zwrócił prawdziwy JS.
    **Reguła weryfikacji (w tej kolejności):**
    a) `grep -o 'assets/[^"]*\.js' dist/index.html` → weź **entry**,
    b) `fetch_page` na `https://odlotek.vercel.app/<entry>` i sprawdź, czy
       treść to kod (`const`, `import`, `__vite__mapDeps`) — jeśli to tekst
       strony z nagłówkiem „Animowane historie”, to **cache/fallback**,
       nie brak pliku,
    c) w mapie `__vite__mapDeps` szukaj `App-*.js` z lokalnego builda —
       **to jest dowód wdrożenia**, bo entry zawsze importuje App chunk,
    d) dopiero potem pojedynczy chunk `App-*.js?v=<sha>` (duże pliki idą
       w kilkudziesięciu kawałkach — `hasMore: true` to normalne).
    **Nigdy nie ogłaszaj „nie wdrożone” na podstawie jednego fetcha.**

22. **LIMIT 12 FUNKCJI SERWERLESS (plan Hobby) — 12/12, nie 13.**
    Sprawdzone 2026-12-11: deploy `aea262f` padł z
    `exceeded_serverless_functions_per_deployment` („No more than 12
    Serverless Functions…”), bo `api/` miało **13** plików. Objaw: commit
    jest na `main`, `list_deployments` pokazuje `state: ERROR`, a produkcja
    dalej serwuje stary build (bez żadnego błędu w UI).
    **Czego NIE robić:** plik z nawiasami (`api/admin/[endpoint].js` jako
    dispatcher) **nie działa** w tym projekcie — Vercel buduje funkcję,
    ale jej nie dopasowuje i żądanie spada do SPA (`/(.*)` → `/index.html`).
    Skutek widziany na produkcji: `GET /api/admin/workspace` zwracał HTML
    landingu, a `PUT` (zapis w chmurze) → **HTTP 405 Method Not Allowed**.
    Sprawdzone 2026-12-11 i wycofane (PR #56).
    **Co działa:** każdy endpoint = osobny plik w `api/`, a mieścimy się
    w limicie, bo `/api/capabilities` to **plik statyczny**
    (`public/capabilities.json` + rewrite w `vercel.json`) i nie liczy się
    jako funkcja. Dziś **12/12** — dodanie kolejnego pliku w `api/`
    przekroczy limit, więc nowa funkcja musi powstać przez scalenie
    z istniejącą (wzór: rewrite w `vercel.json`, jak dla
    `/api/tiktok/callback`) albo przez statyczny plik.
    `scripts/test-api-surface.mjs` pilnuje limitu i tego, żeby w `api/`
    nie było plików z nawiasami.

31. **Przycisk „Aktualizacje” w studiu + mostek preload (1.3.0).**
    Wcześniej stan aktualizacji był widoczny tylko w menu (*Pomoc → Sprawdź nową
    wersję*) i w dymkach powiadomień — nie dało się sprawdzić „na już” ani
    zobaczyć, że instalator czeka. Teraz jest przycisk w nagłówku (tylko w
    aplikacji) z czterema stanami: `Aktualne` / `Nowa X.Y.Z` / `Sprawdzam…` /
    `Bez sieci`, a w panelu: pobranie instalatora, „Sprawdź teraz”, „Odśwież
    studio” i zoom 60–200% (Ctrl +/−/0, pamiętany między uruchomieniami).
    Techniczne: `desktop/preload.cjs` wystawia `window.odlotekDesktop`
    (`status/check/openInstaller/reloadStudio/zoom/onStatus`), `main.cjs` ma
    `registerDesktopBridge()` i waliduje URL instalatora (tylko
    `github.com/rejson59/ODLOTek-studio/releases/`). Logika stanu jest czysta
    i testowana: `describeShellUpdate`, `nextZoomFactor`, `clampZoom`,
    `formatAgo`, `shouldAnnounceShellVersion` w `desktop/version.cjs`
    (`scripts/test-desktop-shell.mjs`, 13 testów) oraz
    `src/lib/desktopBridge.ts` (`scripts/test-desktop-bridge.mjs`).
    **Uwaga:** zmiana powłoki = nowy instalator; użytkownik na 1.2.0 dostanie
    przycisk dopiero po zainstalowaniu 1.3.0 (wcześniej widzi tylko
    powiadomienie z manifestu).

---

## 4. DEFINICJA UKOŃCZENIA (DoD) — checklist agenta

Przed powiedzeniem „gotowe" sprawdź **wszystkie** punkty:

- [ ] `npx tsc -b` — 0 błędów
- [ ] `npx vite build` — sukces
- [ ] `node --check` dla każdego zmienionego pliku w `api/`
- [ ] testy (`npm run test:*`, `npm run audit:*`) — zielone
- [ ] brak nowych `window.confirm` / `alert`
- [ ] nowe elementy UI: ikony (lucide), `aria-label`, obsługa `Escape`, `prefers-reduced-motion`
- [ ] zmiany widoczne na stronie (nie tylko w kodzie)
- [ ] commit + push na **aktualny branch**
- [ ] **deploy na Vercel production** + weryfikacja `https://odlotek.vercel.app` (status 200 + kluczowy element widoczny)
- [ ] podsumowanie dla właściciela: co, gdzie, jak sprawdzić

---

## 5. STAN PRACY (aktualizuj na końcu każdej sesji)

### Sesja 2026-12-10 — notatki `collabNote` ze scen zrealizowane w kodzie

**Zgłoszenie:** „Przeczytaj notatki i po naprawiaj sceny i zrób to co tam napisałem”.

Notatki siedzą w **danych scen** (`scenes[].collabNote` w `odlotek_workspace`/`main`),
nie w repo. Po realizacji wyczyszczone w bazie (patrz niżej).

**Kluczowa poprawka architektoniczna:** warstwy MMA (scenografia busa, fotele, słupy,
reżyseria `drawMmaDirectionLayer`) włączały się **tylko po prefiksie `mma`** w `scene.id`.
Sceny wstawione ręcznie w studiu mają `sc-<timestamp>`, więc były „gołe” na tle reszty —
dokładnie to, o czym pisze notatka „użyj też tego tła co tutaj w każdym”.
Teraz decyduje obsada: `isMmaBusShot(scene)` = tło `room-bus-*` + mówca/obsada z `mma-*`.

**Zrealizowane notatki (MMA):** narrator z offu w scenie 1 i 8 (`speakerId: 'narrator'`,
zero lip syncu na ziomku), zbliżenie na zasypiającego + opadająca głowa, tarcza zegarka
`06:00` przy dłoni, 5 meneli w kręgu z puszką + najazd kamery, menel bije w prawo,
lock-in kierowcy, przecieranie oczu → strach, dłuższe przeciągnięcie, upadek na podłogę
(obrót ujemny, `yOffset` w dół), szerokie oczy w ciszy, koronacja przez menela,
`TYSKIE` bez lustra (naprawa: lustro tylko gdy `flipX`) i puszka poza literą T.

**Pajączek:** pająk większy (`0.42` skali mężczyzny) i odsunięty od policzka,
jedna łopata (był dubel: rekwizyt mówcy + mężczyzny — teraz `shovelInManHand` blokuje drugi).

**Nierozwiązane świadomie:** `spider-lopata-08-man-yes` — brakuje wcześniejszej sceny
z pytaniem o łopatę. To nowe nagranie, więc nie dopisujemy sceny do danych bez zgody.

**Baza:** przed czyszczeniem notatek zrobiona kopia `odlotek_workspace_backup_20261210`.
Po update: 138 scen, 5 odcinków, `md5` scen bez `collabNote` **identyczny** z kopią.

**Lekcja:** `select` z aliasami `ep`/`sc` w `jsonb_array_elements` wywalił `42883`
(`text ->`); aliasy `e`/`s` działają. Zawsze weryfikuj zapis porównaniem sumy kontrolnej
z tabelą backupu.

### Sesja 2026-12-11 (c.d.) — nagrania w końcu nadążają za tekstem

**Zgłoszenie:** „w niektórych momentach nie jest to zbyt dobrze zsynchronizowane”.

**Co było nie tak (trzy osobne rozjazdy, wszystkie realne):**

1. **`durationSec` liczone z tekstu, nie z nagrania.** `shotDuration()` szacuje
   ≈2,65 słowa/s. Po nagraniu własnego głosu ujęcie nadal miało długość z tekstu —
   przy nagraniu dłuższym o 2 s wszystko, co czytało `durationSec`, mówiło inny czas
   niż głos. Teraz: `src/lib/sceneTiming.ts` jest **jedynym źródłem prawdy**
   (`computeSpeakSeconds`, `computeRecordedSpeechSeconds`), `audioEngine.getEffectiveSpeakDuration`
   tylko go re-eksportuje, a `fitSceneDurationsToRecordings` ustawia `durationSec`
   z przyciętego nagrania i tempa (`speed`). Migracja jest **idempotentna**
   i uruchamia się przy wczytaniu projektu, więc naprawia też istniejące odcinki.
2. **Zapis nagrania nie aktualizował długości ujęcia.** `beginMicCapture` zapisywał
   `audioDurationSec`, przycięcia i waveform, ale `durationSec` zostawał z tekstu.
   Dziś zapis ustawia też `durationSec = (trimEnd − trimStart) / speed`.
3. **`publishKit.getSceneSpeakSec` liczyło z surowego pliku** (`audioDurationSec`),
   bez przycięć i tempa — propozycje Shortów i czasy w paczce publikacji były inne
   niż to, co realnie leci. Teraz liczy przez `computeSpeakSeconds`.
4. **Napisy w stylu `classic` dzieliły strony po liczbie znaków.** Strona kończąca
   się przecinkiem mijała szybciej niż lektor mówił, strona z kropką uciekała.
   Waga strony = długość słów **+ oddech na interpunkcji** (jak w `shorts-pop`).
5. **Auto-trim ucinał słowa.** Marginesy `detectSpeechBounds` 0,06/0,11 s → 0,12/0,20 s.
   Przy szybkim mówieniu gubiona była pierwsza spółgłoska i ostatnia sylaba.

**Reżyseria MMA idzie teraz za zdaniem, nie za ujęciem.** `directMmaZuliScene`
dostaje `time` i `duration`, więc obraz zmienia się w środku długiej kwestii:
`02-rule` pasażer zasypia w połowie zdania, `03-monarch` gest dopiero na „został
monarchą”, `04-sleep` najpierw siada, potem odpływa, `05-wakeup` ma trzy beaty
(zdziwienie → dezorientacja → facepalm), `07-driver` bójka startuje na „naparza się”,
`11-knockout` wymiana rośnie i kierowca dostaje minę po nokaucie, `12-silence`
szok → niedowierzanie, `13-crown` ekipa kłania się w pas. Beaty w warstwie
`drawMmaZuliBusLife` też biorą **realny czas ujęcia** (wcześniej iskry nokautu
liczyły z `scene.durationSec`, czyli mogły wybuchać przed „BUM!”).

Testy: nowy `scripts/test-scene-timing.mjs` (przycięcie + tempo + idempotencja
migracji) — razem **24/24** w `npm test`.

### Sesja 2026-12-11 — menu ⋮ nad paskami, „życie” w MMA, porządki w notatkach

**1. Menu „⋮” na telefonie (zgłoszenie ze screenem: „te ikony zasłaniają 3 kropkowe menu”).**
Przyczyna: panel menu żył `absolute` **wewnątrz** nagłówka, a nagłówek ma `z-30`.
Dolny pasek narzędzi sceny ma `z-44`, więc rysował się NAD menu i ucinał jego koniec
(„Przywróć domyślne”, „Wyloguj” były nieklikalne). Poprawka: menu to osobna warstwa
`fixed z-[95]` **poza** `<header>` + własne tło; wysokość kończy się nad dolnymi
paskami (`calc(100dvh - 52px - var(--mobile-bottom-h) - 20px)`). Sekcja „Przejdź do”
skasowana — kategorie są na górnym pasku przez cały czas, więc była tylko duplikatem.
Wiersze `min-h-11` (44 px) pod palec.

**2. „Martwe” ujęcia w „MMA żuli w autobusie”.** Zmierzone, nie zgadywane:
`node scripts/mma-motion-audit.mjs --episode=mma` liczy klatki 30 FPS dla obu formatów.
Przed: `12-silence` **0** ruchomych klatek w pionie, `14-king` 4, `02-rule` 11,
`13-crown` 36/79 statycznych pod rząd, `06-circle` 20/119, `04-sleep` 30/116,
`01-intro` 20/41. Po zmianach każde ujęcie ma ruch.

Skąd się brało: kamera `static`/krótki `punch-zoom` stoi, a **tło jest cache'owane
w `drawBackgroundCached`** (bus odświeża się 2×/s, a w `fastMode` wcale), więc jedynym
ruchem zostawało mruganie. Poprawka w `src/lib/drawScene.ts`:
- `drawMmaZuliBusLife(...)` — warstwa **poza cache'em**, zależna od `time`, tylko dla
  `mma-zuli-*`. W oknach (klip per szyba) jadą światła mijanych latarni, w powietrzu
  wisi kurz (8 drobinek), a każda scena z puentą ma beat: `01` pulsujące kręgi + pas
  światła, `02` kołysząca się tabliczka „Z” (zakaz spania), `04` unoszące się Zzz,
  `12` tykający zegar, `11` iskry w momencie nokautu, `13`/`14` iskry wokół korony
  i konfetti, `09` smugi wciągające bohatera w ring.
- mikro-ruch kamery dla **każdego kadru w autobusie** (`room-bus-night/morning`,
  także scen wstawionych ręcznie): oddech zooma + powolny dryf + „ręka operatora”
  (dwie niesynchronizowane sinusoidy). Nie rusza tekstu, audio ani reżyserii scen.
- `scripts/mma-motion-audit.mjs`: metryka dostała **miniaturę 64×36** (ruch całego
  kadru, nie tylko 15 sond) oraz bramkę — przy `--episode=mma` audyt **rzuca błąd**,
  gdy któreś ujęcie ma < 10 ruchomych klatek albo > 60% klatek statycznych pod rząd.
  Czyli „martwe ujęcie” nie wróci po cichu. Wynik po zmianach: **0 ujęć martwych**,
  najsłabsze `14-king` 24% klatek z ruchem (wcześniej 4 ruchome klatki na 87).

**4. `scripts/test-mma-bus-continuity.mjs` naprawiony, bo nie działał.** Wymuszał
`assert.deepEqual` na buforze RGBA 1280×720 — Node zjadał pamięć i proces był
`Killed` (stąd „losowe” `not ok` w `npm test`). Dodatkowo identyczne piksele były
nieprawdą od czasu kadrowania aktu (`actCrop`). Teraz test porównuje **paletę
scenografii** w pasie siedzeń (noc vs poranek musi wypaść jako różne — samo-kontrola),
a pełny `npm test` to **23/23**.

**3. Porządki w notatkach.** Z `featuredEpisodes.ts` zniknęły próbne `collabNote`
(„Sprawdzić, czy »Załoga« brzmi naturalnie…”) — notatki mają być robotą, nie szumem.
W tym pliku: lista „Do zrobienia” skrócona do dwóch realnie otwartych punktów,
usunięty powtórzony blok o fingerprintcie env i nieaktualna sekcja „Kolejność
wdrożenia sekretów” (decyzja: tych sekretów nie ustawiamy).

### Sesja 2026-12-10 (c.d.) — oś czasu i transport na ikony (zgłoszenie: „dalej oś czasu jest taka sama”)

**Powód zgłoszenia:** poprzednia sesja upraszczała pasek projektu i panel sceny,
ale **`DesktopTimeline.tsx` został nietknięty** — cały dół studia nadal mówił
tekstem („Oś czasu”, „+ Scena”, „Szablony”, „+ Narracja”, „Notatki (12)”,
„Odcinek”, „Głos”, „Śledź”, „Zwiń timeline”, nagłówki „CZAS / Sceny / Głos”).

**Co zmienione (tylko `DesktopTimeline.tsx` + dwie rzeczy w `StudioTab.tsx`):**
- **dwa paski narzędzi → jeden** (34 px zamiast ~68): lewa strona to ikony
  `Plus` (scena), `LayoutTemplate` (szablony), `Type` (plansza narracji),
  `MessageSquareText` z licznikiem w rogu, `StickyNote` z kropką (notatka odcinka);
  prawa to `Mic` (ścieżka głosu), `Crosshair` (śledzenie), zoom, gęstość, `ChevronsDown`.
  Każdy przycisk ma `aria-label` + `title`; liczby zostały, bo niosą informację.
- **wysokość doku przeliczona**: pełny 193→168, kompakt 150→128, zwinięty 104→88,
  szablony 48. Wynika z realnych wysokości (pasek 37 + linijka 22 + sceny 78/48 +
  głos 27/18); zapas 3–4 px, żeby `overflow:hidden` nie ucinał ścieżki głosu.
- **kolumna opisów ścieżek 74→48 px**, zamiast słów ikony `Clock` / `Film` / `Mic`.
- **szablony**: emoji (💬 🎭 😲) zastąpione ikonami lucide (zasada 5).
- **transport pod podglądem**: „Graj / Wznów” i „Ta scena” to teraz 40 px ikony
  (`Play`/`Pause` + `Clapperboard`), spinner zamiast „Ładuję…”.
- „Pokaż wydane” w bibliotece odcinków: ikona + licznik, bez napisu (dwa miejsca:
  panel desktop i szuflada mobilna).

**Czego NIE ruszać:** `--timeline-height` musi zostać spójne z wysokościami
ścieżek w tym samym pliku (`sceneTrackH`, `voiceTrackH`) — zmiana jednego bez
drugiego kończy się uciętym pasem głosu.

**Pozostałe branche:** na zdalnym jest tylko `main` (gałęzie PR-ów znikają po
merge’u), więc nie było czego scalać ani kasować.


### Sesja 2026-12-10 (c.d.) — PRODUKCJA WDROŻONA (`81a0106`), reżyseria wpisana też do bazy

**✅ Deploy przeszedł.** Limit Vercela zwolnił się sam między 18:40 a 19:08 UTC,
więc `create_deployment` (git `main`) przyjął się bez 402:
- `dpl_ip6oanBSTJLPQJSg4U3N1L9xQs3t`, `READY`, `readySubstate: PROMOTED`,
  `gitSource.sha = 81a010694f7d876b5ae22396f85e2ab29561de22` (= `main`),
  alias `odlotek.vercel.app` przypisany (`aliasAssigned: true`).
- W tym deployu: ikonowy pasek studia, Shift+N, nowa reżyseria „Co jest
  najszybsze?”, `applyRev29NajszybszeDirection` z zachowaniem nagrań,
  `npm run dev:live`, poprawiony `test-public-stories`.
- **Wniosek:** 402 nie trwa dokładnie doby — przed ogłoszeniem „nie da się”
  warto spróbować `create_deployment` jeszcze raz, gdy minie ~30 min.

**Migawka + reżyseria wpisana wprost do Supabase (żeby nagrywać od razu).**
Ponieważ klient na produkcji miał stary bundle (`CURRENT_POLISH_REV = 28`),
nowa oprawa nie mogła wejść przez migrację. Dlatego jednym SQL-em
(`WITH patch(...) AS (VALUES ...)`) podmieniono w `odlotek_workspace`:
- `camera`, `background`, `overlay`, `bannerText`, `speakerScale`, `emotion`,
  `armPose`, `muteBgm` per scena (22 wiersze mapy `id → wygląd`),
- `prop: kebab` (`anchor: hand`) w `praca-11` i `praca-insert-11-kebab`,
- na odcinku: `bgmId: elevator`, `bgmVolume 0.12`, `bgmDucking`, `subtitleStyle:
  shorts-pop`, `boilEnabled`.
- **Przed zapisem** utworzono migawkę w `odlotek_workspace_snapshots`
  (label „Przed reżyserią rev29 (agent)”, payload = cały wiersz), więc jest
  jeden klik do cofnięcia. `revision` 686 → 687 (klient zauważy zmianę).
- Sprawdzone: 5 odcinków bez zmian, `ep-co-jest-najszybsze` 22 sceny, `bgm: elevator`.

**Co z tego wynika na przyszłość:** przy pierwszym wejściu do studia po deployu
klient widzi `polish_rev 28 < 29` i i tak uruchomi migrację — bez nagrań
podmieni odcinek na wersję z pliku (ta sama oprawa + `extras`/`voiceNote`),
z nagraniami podmieni tylko wygląd. Efekt się zbiega, nic nie ginie.


### Sesja 2026-12-10 (c.d.) — praca bez deployu: `npm run dev:live`

**Problem właściciela:** „Studio jest niewygodne, bo nie jest zaktualizowane.”
Deploy blokuje 402 (limit 100 deployów/dobę), a on pracuje wyłącznie na Vercelu.

**Rozwiązanie: tryb live dev-servera.** `npm run dev:live` uruchamia Vite
z proxy `/api` → `https://odlotek.vercel.app`:
- `vite.config.ts`: `LIVE_API_TARGET` z `ODLOTEK_API_PROXY`; mocki (auth,
  workspace, audio, stories, youtube) są **pomijane**, `/api/capabilities`
  i `/api/render-mp4` zostają lokalne (ffmpeg z maszyny),
- `buildLiveProxy()` zdejmuje z `set-cookie` tylko `Secure` i `Domain` —
  bez tego przeglądarka na `http://localhost` odrzuca produkcyjne ciasteczko
  sesji i logowanie „nie działa”,
- sprawdzone na atrapie API na porcie 4000: `/api/auth` → proxy (ciasteczko bez
  `Secure`), `/api/capabilities` → lokalnie, `/api/admin/workspace` → proxy;
  bez `ODLOTEK_API_PROXY` mocki działają jak wcześniej (`localDev: true`).

**Kolejność dla właściciela:** (1) czekaj na reset limitu 00:00 UTC i wtedy
push = deploy, (2) albo `npm ci && npm run dev:live` i nagrywaj od razu na
prawdziwych danych. Sandbox Arena **nie może** robić tego proxy za niego —
ruch wychodzi tylko do GitHub/npm/PyPI, więc `odlotek.vercel.app` jest
nieosiągalny z dev-servera w chmurze.

**Rev 29 przy nagraniach** (poprzednia sesja): migracja nie gubi już audio —
patrz punkt 4 niżej.

### Sesja 2026-12-10 (c.d.) — studio ikonami, szybsze nagrywanie, nowa reżyseria „Co jest najszybsze?”

**⚠️ PRODUKCJA ZALEGA: limit Vercela `api-deployments-free-per-day` (402, >100/dobę).**
Merge `2eca117` (PR #2) jest w `main`, ale **NIE ma go na produkcji**.
Ostatni deploy produkcyjny: `dpl_FrKHUbNK…` @ `efc1766`, `PROMOTED`,
alias `odlotek.vercel.app`. `create_deployment` i webhook z Git dostają 402 —
kolejna próba dopiero po resecie limitu (24 h). **Nie pisać „wdrożone”.**

**1. Studio: więcej ikon, mniej tekstu (zgłoszenie właściciela).**
- górny pasek projektu: Odcinki / Ustawienia / Eksport jako kwadratowe ikony
  36 px z `aria-label` + `title`; licznik nagrań jako `Mic 3/22` zamiast
  „22 scen · 3 nagranych”,
- karta nagrania: nagłówek „Nagranie” z ikoną mikrofonu, przycisk
  **następna scena bez nagrania** (`SkipForward`, zawija się na początek),
- „Odsłuch” i skok w mobilnym pasku voice tab to same ikony,
- emoji `🎙️` w dymku ustawień zastąpione ikoną `Mic` (zasada 5),
- przełącznik animacji: ikona `Sparkles` jako `role="switch"`, test ruchu jako
  osobny przycisk `Play` — wcześniej dwa tekstowe „Włączone/Wyłączone”,
- status sceny (nagrano/demo) jako ikona w kółku zamiast pigułki z napisem.

**2. Szybsze nagrywanie: Shift+N.**
`goNextUnrecorded()` przeskakuje do pierwszej sceny bez `audioId`
(z zawijaniem). Podpięte w `shortcutActionsRef` (wrapper, bo ref jest
przypisywany wcześniej niż definicja funkcji — bez tego TDZ) i w skrótach
klawiszowych; pozycja dopisana do okna „?”. Efekt: nagrywasz R → Shift+N → R
bez klikania osi czasu.

**3. „Co jest najszybsze?” — nowa reżyseria (`src/data/coJestNajszybszeEpisode.ts`).**
- 22 ujęcia z **identycznymi ID i tekstami** co w bazie (sprawdzone zapytaniem
  `jsonb_array_elements` na `odlotek_workspace`; inserty mają prefiks
  `praca-insert-…`, nie `insert-…`),
- BGM `elevator` 0.12 z duckingiem, `demoVoiceMode: silent`, `includeIntro: false`,
  outro zachowane, `muteBgm` na puencie (`praca-13`),
- kamery: pan-right, punch-zoom, slow-zoom, zoom-out, micro-shake, static;
  tła `room-office` (18), `room-sushi-street` (2, flashback), `solid-dark` (2),
- nakładki: vignette, flashback, speed-lines, spotlight; bannery ROZMOWA O PRACĘ,
  PYTANIE SZEFA, KANDYDAT 1–3, ODLOTek?; kebab jako rekwizyt `anchor: hand`
  w `praca-11` i `praca-insert-11-kebab`,
- głosy: szef `boss`, ziomek `buddy`, seba `seba`, reszta `clean`; `speakerScale`
  0.65–1.02, czyli postacie wypełniają kadr 9:16 zamiast być kropkami,
- nowa postać `praca-asystent` („Asystent szefa”, garnitur `#1d2233`) w
  `DEFAULT_CHARACTERS`.

**4. Migracja `CURRENT_POLISH_REV = 29`.**
`applyRev29NajszybszeDirection()` opakowuje `applyRev27NoSoundEffects`:
- **bez nagrań** → podmienia odcinek w całości (zachowuje `published` i notatki),
- **z nagraniami** → `mergeDirectedSceneKeepingAudio()` bierze z produkcji tylko
  WYGLĄD (kamera, tło, nakładki, rekwizyt, banner, skala, emocja, poza, extras,
  BGM/muteBgm), a zostawia słowa, mówcę, `audioId` + przycięcia + waveform,
  `voiceEffects`, tempo i pauzy oraz `collabNote`; sceny dodane ręcznie lądują
  na końcu, więc nic nie ginie.
Powód: właściciel nagrywał na produkcji, zanim deploy rev 29 był możliwy (402),
i nie może stracić nagrań ani czekać z pracą.
Domknięcie postaci z `DEFAULT_CHARACTERS` i podpięcie w obu miejscach
(start z localStorage/chmury, synchronizacja z Supabase) — bez zmian.

**5. Test publicznych historii (przy okazji).**
`test-public-stories` był czerwony od dodania ręcznej kolejności: `publicStory()`
zwraca `sortOrder`, a `/api/stories` celowo je usuwa. Oczekiwania poprawione,
ale z rozróżnieniem obu ścieżek. `mma-bus-continuity` dostaje SIGKILL tylko przy
równoległym `npm test` (limit pamięci) — solo przechodzi.

**Weryfikacja:** `tsc -b`, `tsc -p tsconfig.api.json`, `vite build` — czysto;
`npm test` 19/19 (solo). Produkcja **niewdrożona** — patrz 402 wyżej.

### Sesja 2026-12-10 (c.d.) — Vercel odblokowany, historie, ręczna kolejność

**Limit Vercela się zresetował — produkcja nadrobiona.** Wdrożone:
- `dpl_FrKHUbNK…` @ **`efc1766`**, `READY`/`PROMOTED`, alias przypisany
  (`aliasAssigned` ≠ null). Zweryfikowane: `/api/stories` zwraca 8 historii.
- Webhooki Git **działają** — push sam utworzył deploy, bez
  `create_deployment`. Wcześniejszy brak deployu to był wyłącznie limit.
  **Uwaga:** pole projektu `gitProviderOptions.createDeployments:
  "disabled"` jest mylące — występuje, a push i tak deployuje.

**1. „Odrzuć” = „Usuń” (zgłoszenie właściciela).** Dwa przyciski obok
siebie: `XCircle` → status `rejected` (wiersz zostawał w bazie, znikał
tylko ze strony), `Trash2` → DELETE. Użytkownik i tak używał ich tak samo.
Teraz jedna akcja: potwierdzenie „Odrzuć i usuń” → DELETE. Status
`rejected` zostaje w bazie (stare wiersze, filtr), ale UI go nie tworzy.

**2. Ręczna kolejność tematów na stronie głównej.**
- DB: `odlotek_stories.sort_order integer` (migracja WYKONANA na
  produkcji, projekt `hzbqzfimtroixnldzjeq`) + indeks
  `(sort_order asc nulls last)`; zsynchronizowane w `supabase/schema.sql`,
- `api/admin/stories.js`: `sortOrder` w PATCH (walidacja int, `null` =
  automat), `sort_order` w SELECT, order `sort_order.asc.nullslast,created_at.desc`,
- `api/_lib/publicStories.js`: `sortByStatusPriority` stawia wiersze
  z ręcznym numerem PRZED automatycznymi; bez numeru stara reguła
  processing → planned → new,
- `api/stories.js`: `sortOrder` jest **usuwany** z odpowiedzi przed
  wysłaniem (potrzebny tylko do sortowania),
- `StoriesInboxTab.tsx`: strzałki góra/dół; numeracja liczona na CAŁEJ
  liście (`orderedStories`), nie na przefiltrowanej — inaczej ruch
  w filtrze „W planach” zapisałby numer od pozycji w filtrze.

**Test końcowy (wykonany):** ustawione `sort_order` 0 i 1 na dwóch
tematach → `/api/stories` zwróciło je na dwóch pierwszych miejscach,
reszta wróciła do automatu. Potem `sort_order = null` dla wszystkich,
żeby właściciel zaczynał od czystego stanu.

### Sesja 2026-12-10 (c.d.) — RESET LIMITU: produkcja nadrobiona

Po ~24 h limit Vercela się zresetował na tyle, by przepuścić **jeden**
deploy. Wdrożone na produkcję: **`3791b23`** (panel odcinków: shorts 9:16,
notatki, ikony raila, timeline, zwijane historie).
Kolejne `create_deployment` (dla `37cde6c` z duplikatem i `58eb471`) dostały
znowu `402 … api-deployments-free-per-day` — czyli reset był częściowy
albo slot zużył się na starcie. **Duplikat odcinka jest w `main`, ale
NIE na produkcji** do następnego resetu.

**Weryfikacja bez zaufania statusowi HTTP** (pułapka #21 niżej):
- `get_deployment` → `READY`, `readySubstate: PROMOTED`,
  `gitSource.sha == HEAD`, alias `odlotek.vercel.app` przypisany.
- `fetch_page` na `https://odlotek.vercel.app/assets/index-*.js` (entry
  z `dist/index.html`) zwrócił **prawdziwy JS w 8 chunkach**, a w środku
  mapę `__vite__mapDeps` z `assets/App-*.js` — to dowód, że bundle jest
  serwowany z CDN, a nie z pamięci podręcznej przeglądarki.
- `fetch_page` App chunka z parametrem `?v=<sha>` zwrócił JS **w 59 chunkach**
  (importuje `drawScene-*.js`, `audioStore-*.js`) — czyli plik realnie
  istnieje. **Bez parametru ten sam URL zwrócił HTML** (patrz #21).

### Sesja 2026-12-10 (c.d.) — duplikat odcinka (domknięcie obietnicy)

W poprzednim commicie przy akcjach wiersza odcinka stał komentarz
„shorts, notatki, **duplikat**, archiwum”, a `CopyPlus` był zaimportowany
(i nieużywany) — przycisku nie było. TypeScript tego nie zgłasza
(nieużywany import to nie błąd), więc obietnica przeszła przez build.

`duplicateEpisode` w `StudioTab.tsx`:
- **nowe ID scen** (`sc-${Date.now()}-${random}`, wzorzec z `handleAddScene`),
  bo render/zaznaczenie/undo trzymają sceny jako klucze,
- **`audioId` współdzielone** — `handleAudioDeleted` w `App.tsx` liczy
  referencje po wszystkich odcinkach i kasuje blob dopiero przy ostatniej;
  komentarz w tym miejscu mówi wprost „protects shared audio in cloned
  Shorts”, więc mechanizm był przewidziany zanim duplikat powstał,
- kopia idzie na początek listy i otwiera się (`onCreateEpisode` w `App.tsx`
  robi `[newEp, ...prev]` + `setActiveEpisodeId`),
- `published: false` (kopia jest „w pracy”), `notes` kopiowane,
- `structuredClone` na odcinku i na każdej scenie — głęboko, bo propsy
  i tła mają zagnieżdżone obiekty współdzielone między scenami.

### Sesja 2026-12-10 (c.d.) — panel odcinków: shorts, notatki, ikony

Zgłoszenie właściciela: „dodasz więcej możliwości do panelu odcinki, np.
robienie z dłuższych 16:9 krótszych zachęcających na TikToka/Rolki; no i
jakieś notatki, dopiski; poukładaj to, minimalistycznie, same ikony”.

**Co już było, a czego brakowało.** Wycinanie shortsów **istniało**:
`TeaserMakerPanel` (w `ExportModal` → zakładka „Zwiastun”) robi 9:16,
`shorts-pop`, haczyk, ucięcie przed puentą, rewind, wybór scen.
Problem był w **odkrywalności**: 3 kliknięcia w głąb pod nazwą „Zwiastun”,
nic nie sugerowało TikToka.

**1. Akcje w wierszu odcinka (`StudioTab.tsx`).**
Wiersz miał tylko archiwum. Teraz ikony (pojawiają się na hover, na dotyku
zawsze): **nożyczki** → od razu `ExportModal` na zakładce `teaser` dla tego
odcinka, **kartka** → notatki, **archiwum**. Podpisy tylko `title`/`aria-label`.

**2. `initialTab` w `ExportModal`.** Modal zawsze startował na `render`.
Dodany opcjonalny prop, więc panel odcinków otwiera od razu właściwą
zakładkę. `StudioTab` trzyma `exportTab` w stanie.

**3. Notatki do odcinka.** Nowe pole `Episode.notes?: string` (typ
`src/types/studio.ts`). Modal: `textarea` 4000 znaków, `autoFocus`,
Escape i klik w tło zamykają, licznik znaków. Kropka przy ikonie i mała
kartka w podtytule pokazują, że odcinek **ma** notatki.
**Ważne:** migracje `applyRev*` robią `{ ...episode }`, więc pole przeżywa
i idzie do chmury przez istniejący sync — nie trzeba zmieniać API.
`scenes[].collabNote` zostaje osobno (notatka do ujęcia); to jest kartka
na cały odcinek.

**4. Pionowy rail narzędzi** (poprzedni commit) — dopisuję tu, bo właściciel
prosił o „ikony bez tekstu” także w panelu: rail 40 px, same ikony,
aktywna pozycja z kreską.

**Zasada na przyszłość:** zanim dodasz nową funkcję, **sprawdź, czy już nie
istnieje gdzieś głębiej**. Teaser był gotowy od dawna — brakowało jednego
przycisku. Szukaj `grep -rn "Panel\|Maker"` w `src/components/`.



### Sesja 2026-12-10 (c.d.) — UI: mniej tekstu, więcej ikon

Zgłoszenie właściciela ze zrzutami: „wszystkiego jest za dużo, nie jest
minimalistycznie, zrób ładniej z samymi ikonami, napraw ucięty timeline,
narzędzia daj w pionowej linii po prawej".

**1. Pionowy rail narzędzi (`StudioTab.tsx`).**
Był rozwijany poziomy pasek „Narzędzia" z podpisami pod ikonami — zajmował
wysokość, dublował nazwę z nagłówka panelu i wyglądał ciasno. Teraz wąski
rail 40 px przy lewej krawędzi panelu: **same ikony**, podpis w `title`
i `aria-label`, aktywna pozycja = żółte tło + 3 px kreska. `aside` dostał
`lg:flex-row`, więc rail stoi **obok** treści. Usunięty martwy stan
`toolsOpen` i wszystkie reguły `.studio-tools-*` z `index.css`
(sprawdzone: `grep` = 0, `studio-settings-*` zostało, bo jest używane).

**2. Ucięty timeline (`DesktopTimeline.tsx`).**
Zwinięty dok miał **84 px** i musiał zmieścić trzy wiersze: pasek narzędzi,
zegar + transport, pas scen. `overflow: hidden` w `index.css` zamieniał brak
miejsca na **cięcie**. Podniesione: 84 → **104 px**, rozwinięty 177 → **193**,
kompaktowy 134 → **150**. Jeśli kiedyś znowu coś zniknie — **podnoś
`--timeline-height`, nie zmniejszaj zawartości**, bo cięcie jest ciche.

**3. Inwentarz historii (`StoriesInboxTab.tsx`).**
Karta pokazywała naraz: całą historię (do 6000 znaków), pole linku, metadane
publiczne i **10 przycisków** w jednym rządku. Lista 8 historii = ściana
tekstu. Teraz:
- tekst zwinięty do **3 linii** (`line-clamp-3`) + „Rozwiń całą historię”,
- link do filmu i metadane strony dopiero po rozwinięciu,
- status jako **jeden kontrolka z 4 ikonami** (`role="group"`, `aria-pressed`),
  „Odrzuć” oddzielone pionową kreską, żeby nie kliknąć przez pomyłkę,
- edycja i usunięcie jako dwie osobne ikony, nie pełne przyciski,
- główna akcja „Zamień w odcinek” zostaje żółta i po prawej.

**Czego NIE dało się zweryfikować:** zrzutu ekranu. Playwright nie instaluje
chromium w tym sandboksie (brak dostępu do CDN przeglądarek), a studio jest
za hasłem, którego agent nie ma i mieć nie powinien. Weryfikacja = typecheck,
build, `test:scene`, `node --check api`, `grep` na martwe klasy + **prośba do
właściciela o obejrzenie**. Nie pisz „wygląda dobrze”, jeśli tego nie widziałeś.



### Sesja 2026-12-10 — antyspam, panel notatek, Scenariusze, krytyka animacji

Branch `arena/f4e9a24d-odlotek-studio`, HEAD przechodzi przez
`ef55a8f → a636290 → 258d559 → 011f6f1 → be073f7 → 43f560c → 8d54f19
→ 5af358e → f6e4d02` i dalej. Każdy commit wypchnięty na `arena/...`
**oraz** `main` i zweryfikowany jako `target: production` / `PROMOTED`.

**1. Antyspam historii (`api/_lib/spamGuard.js`, nowy).**
Zgłoszenie: 5 identycznych wpisów z jednego IP w 32 s. Potem atak 16 wpisów
w 4 minuty („cipacipacipa", treść adresowana do agenta). Trzy iteracje:
1. pierwsza wersja **fałszywie blokowała ludzi** (botom udawała sukces 201
   i nic nie zapisywała — kolega właściciela stracił historię, widząc
   „wysłano"). **To był błąd projektowy, nie do powtórzenia.**
2. druga wersja: `allow` / `review` / `reject`. `review` **zapisuje** wpis
   z `admin_note = "Do sprawdzenia: …"`. Nic nie ginie.
3. trzecia: znane frazy trolla, pasmo sylab (`isSyllableLoop`, KMP),
   `isSamePatternSpam`, wykrywanie „gibberish" i „profanity", twardy limit
   powodzi (8/h, 12/dobę) i blokada liczona od **najstarszego** trafienia.

**Reguła, którą trzeba zachować:** `AGENT.md` i UI mówią wprost — prawdziwy
człowiek **nigdy** nie może stracić historii. Odrzucenie zawsze z komunikatem.
Ciche „udawanie sukcesu" wolno tylko dla honeypota.

**2. Publiczna lista nie pokazuje „do sprawdzenia".**
`/api/stories` filtruje `admin_note NOT LIKE 'Do sprawdzenia%'`. Wcześniej
notatka niczego nie ukrywała i prowizorka wisiała na stronie głównej.

**3. Panel notatek w osi czasu (`DesktopTimeline.tsx`).**
Przycisk „Notatki (N)" otwiera panel: wszystkie notatki naraz, edycja
w miejscu, „✓" usuwa, „Przejdź" przenosi do sceny, wiersz dodawania do
sceny bez notatki. Nowy prop `onUpdateScene` (idzie przez `updateScene`,
więc działa undo/redo i sync z chmurą).

**4. „Odcinki & Pasty" → „Scenariusze" (`EpisodesTab.tsx`, `App.tsx`).**
KPI w języku produkcji, karty pokazują pierwsze zdanie historii, etap
produkcji jako plakietka, licznik scen **na żywo** w kreatorze.
`TikTokPartsPanel` zaktualizowany (komunikaty).

**5. Krytyka animacji — metodologia i dwa błędy.**
Klatki renderowane poza przeglądarką (`@napi-rs/canvas`, przepis w pułapce 15),
17 scen „MMA żuli w autobusie" obejrzane. Znalezione i naprawione:
korona „TYSKIE" czytana jako „EKSIYT" (flipX) oraz `spotlight` zabijający
scenę (78% czerni). **Otwarta krytyka, jeszcze nierozwiązana:** 11 z 17 scen
to to samo tło autobusu; postacie stoją nieruchomo; scena 13 ma pusty środek.
To wymaga pracy w geometrii scen, nie jednej linijki.

### Sesja 2026-12-10 (c.d.) — weryfikacja produkcji end-to-end

Właściciel zgłosił, że nie pilnuję kontraktu. Słusznie — `AGENT.md` nie był
czytany ani aktualizowany. Naprawione w `2ae7a7b` i `73fc51a`.

**Weryfikacja, tym razem faktyczna (nie z pamięci):**
- `npm run build` lokalnie → `dist/assets/App-Czg6YWlX.js`
- produkcja serwuje `/assets/App-Czg6YWlX.js` → **byte-identyczny plik**
- w bundlu: 2× „Scenariusze", 0× „Odcinki & Pasty"
- `dpl_7mAjG6RmPcznw8oos4W6ECtMzJML` @ `73fc51a`, `target: production`,
  `readySubstate: PROMOTED`, alias `odlotek.vercel.app` przypisany,
  `environment: production`

**Metoda na przyszłość (działa, powtarzaj):** pobierz HTML, wyciągnij nazwę
`/assets/index-*.js`, potem `fetch` bundla i sprawdź w nim nowy string.
Hash się zgadza = produkcja ma Twój kod. To jedyny dowód, który cokolwiek
znaczy — `list_deployments` sam nie wystarcza.

**Czego nie da się zrobić w sandboksie:** `curl` do Vercel kończy się
`HTTP 000` (SSL). Do sprawdzania HTTP używaj `fetch_page`, nie `curl`.

### Zrobione (sesja 2026-12-09, branch `arena/f4e9a24d-odlotek-studio`)

Branch został przesunięty na kod, który **faktycznie dział na produkcji**
(`3eb381b3` z `arena/9c80d206`), a potem dołożono 8 commitów:

1. **Fundamenty** — `AGENT.md`, `.env.example`, `tsconfig.api.json`
   (checkJs dla `api/` + `scripts/`, naprawione 87 błędów typów), CI,
   `package.json` (`typecheck`, `test`, `build` obejmuje typowanie API).
2. **Bezpieczeństwo** — realne IP (`x-vercel-ip` → ostatni XFF), sól odcisku
   hasła (HMAC), koperta `v2` klucza AES (v1 nadal czytane), PKCE dla Google,
   `last_sync_at` zamiast `last_synced_at`, twardszy `sanitizeStoragePath`,
   wspólna lista wycofanych odcinków (`api/_lib/retiredEpisodes.js`).
3. **Błędy** — parser mówcy (`Słuchajcie:` + `ł`), `cloudReadyRef` tylko po
   udanym bootstrapie, reset domyślnych sprząta osierocone audio,
   `ErrorBoundary` per trasa, retry/timeout w `cloudSync`, ostrzeżenie o audio
   > 4,2 MB, `PublishHub` sprawdza `res.ok`, dev `/api/auth` zawsze odpowiada.
4. **UX/a11y** — `ConfirmDialog` + `useConfirm` zastąpiły 16 × `window.confirm`,
   test strażniczy `test-no-native-dialogs.mjs`.
5. **Publiczna strona** — `og:image` 1200×630 (206 kB), favicon/manifest/
   sitemap/canonical, `pluralizePl`, autosave szkicu historii, linki RODO,
   kontakt w stopce, mini-renderer hero (bez 250 kB silnika scen),
   `drawScene` ładowany dynamicznie, rAF pauzuje w tle.
6. **Dokumentacja** — pełny `README.md` + `supabase/schema.sql`.
7. **Publikacja** — auto-deploy Vercela z `main` po każdym pushu (bez przycisku; endpoint `api/admin/deploy.js` usunięty 2026-12-09, bo wymagał `VERCEL_DEPLOY_HOOK`, którego właściciel nie chce utrzymywać).
8. **Detale** — `aria-live` w toastach, ikony lucide zamiast emoji w kategoriach,
   strumieniowy upload w CLI, kopia zapasowa bez OOM, polski głos TTS.

### Weryfikacja przed deployem

- `npm run typecheck` → 0 błędów (src + api + scripts)
- `npm test` → 16/16 zielonych (11 zestawów; `test-crypto-env-independence.mjs`
  pilnuje, że klucz tokenów OAuth nie zależy od `STUDIO_PASSWORD`)
- `npx vite build` → OK; `drawScene` w osobnym chunku (251 kB, lazy)

### Wdrożone na produkcję (2026-12-09)

- **Aktualny deploy:** `dpl_3BzAxpH4jq1Yk2ckr2DDCZGG4XrD` — production,
  commit **`b994f56`** (maskotka hero przez `drawCharacter` + skala kadru),
  **READY / PROMOTED**, alias **`odlotek.vercel.app`**, build 24 s.
- Wcześniej w tej sesji: `dpl_CGBpagLehU9Qejw85V1pQuaPbzFj` @ `b994f56`
  (auto-deploy z `main`), `dpl_3BzAx…` (branch), `dpl_Cm57tMyLPc1t1YuLBbcWuAw1BJGE`
  @ `0f34d55` (maskotka = `drawCharacter`), `dpl_HwqVVZNoRdZdysjUWP2FLT8Dm3XJ`
  @ `56e6706` (dok 44 px, panel „Więcej”, górny pasek) — wszystkie READY/PROMOTED.
- **Uwaga:** push na `main` uruchamia automatyczny deploy produkcyjny Vercela
  (`dpl_CGBpag…`). Ręczny `create_deployment` z branchem jest więc zwykle
  zbędny — wystarczy push na `main` i sprawdzić `list_deployments`.
- Poprzedni kamień milowy: `dpl_AvZSHvNbTa8baYC635x4pZ6BswUq` — production,
  commit `816f113`, **READY / PROMOTED**, alias **`odlotek.vercel.app`**,
  build 20 s. Wszystkie zmienne w typie `sensitive` (bez `readable-secret`).
- Wcześniejsze: `dpl_28SaQdd9WfhetumhzxDLeCcBRSEJ` @ `8602ed7` (przycinanie
  migawek).
- Poprzedni deploy: `dpl_9pehDhcic2N4G9bC5pH8xeUrFXtg` — target **production**,
  branch `arena/f4e9a24d-odlotek-studio`, commit `adc4095`, status **READY /
  PROMOTED**, alias **`odlotek.vercel.app`** aktywny.
- Build przechodzi w chmurze: `tsc -b && tsc -p tsconfig.api.json && vite build`
  → 1652 moduły, `found 0 vulnerabilities`, 16 s.
- Weryfikacja na żywo: strona główna (`7 historii w skrzynce` — poprawna
  odmiana), `/privacy` (data 9 grudnia 2026, sekcja o historiach), sitemap.xml,
  manifest.webmanifest, `/api/stories` (`totalCount: 7`, `publicCount: 0`).
- **Uwaga o sieci:** z sandboxa `curl https://odlotek.vercel.app` kończy się
  błędem TLS (`SSL_ERROR_SYSCALL`) — to whitelist hostów sandboxa, nie awaria
  Vercela. Weryfikuj przez `fetch_page` lub connector Vercel.

### Mobilne poprawki UX (2026-12-09, commit `51499ea`)

Zrobione po audycie kodu (Playwright nie do pobrania w sandboxie — brak
Chromium w sieci, więc ocena opierała się na analizie klas i CSS).

**Studio** (było już solidne — `100dvh`, `safe-area-inset`, `--studio-visible-height`
na pasek Safari, `font-size: 16px` w polach, żeby iOS nie zoomował):

- `studio-transport`: poprzednia/następna scena i pełny ekran z `p-1.5` (≈28 px)
  na `h-10 w-10` (40 px). Poniżej progu trafialności palcem.
- `.studio-shell input[type=checkbox|radio]` 20 px + `label:has(> input)` min-h 40 px.
- Dolny limit czcionki 12 px w `.studio-shell` dla `text-[9px|10px|11px]`
  (było 82 wystąpień 9–11 px). **Jedna reguła globalna, nie 82 punktowe zmiany** —
  dzięki temu nowe miejsca też są objęte i nie rusza desktopu.

**Strona publiczna:**

- Menu sekcji na telefonie (hamburger + panel `#mobile-nav`). Wcześniej pasek
  nawigacji to `hidden md:flex` i **nic go nie zastępowało** — z telefonu nie
  dało się przeskoczyć do żadnej z 5 sekcji.
- `&subset=latin-ext` w Google Fonts. Wcześniej `ą/ę/ł/ś/ż/ź` mogły być
  podmieniane na systemowe w Fredoka/Space Grotesk.

Narzędzie na przyszłość: `npx vite preview --port 4173 --host 0.0.0.0` daje
podgląd; **Playwright nie działa** (blokada pobrania Chromium), więc zrzutów
ekranu nie da się tu robić — testować przez podgląd na własnym telefonie.

### Maskotka na stronie głównej = postać ze studia (2026-12-09)

**Zgłoszenie właściciela:** „wcześniej na stronie było ciało ODLOTka, a teraz jest
ten kurdupel, nie wiem co to nawet jest”.

Przyczyna: `PortfolioPage.tsx` miał własny mini-renderer hero (`HeroMascotCanvas`)
i osobny badge (`MascotBadge`) — dwa ręczne rysunki, żaden nie używał
`drawCharacter`. Efekt: na stronie stała inna postać niż w studiu i odcinkach.

Naprawa (`src/components/PortfolioPage.tsx`):
- `HeroMascotCanvas` rysuje `DEFAULT_CHARACTERS[0]` przez `drawCharacter`
  (emotion/armPose z `HERO_MOODS`, animacja 24 fps, `prefers-reduced-motion`,
  pauza w ukrytej karcie — zachowane).
- `MascotBadge` (2 miejsca na stronie) też idzie przez `drawCharacter`, DPR 2,
  jeden statyczny kadr, `hideShadow`.
- Usunięty cały ręczny kod rysowania (~120 linii). Import `drawCharacter` +
  `DEFAULT_CHARACTERS` na stronie głównej: ~47 kB, `drawScene` nadal lazy.
- Build: `drawScene` 202,83 kB (zmalał o ~49 kB, bo część wspólna poszła do
  `audioStore`, który już wcześniej ładował styl postaci), `PortfolioPage` 48 kB.

Zasada na przyszłość: **każda maskotka na stronie publicznej musi być rysowana
przez `drawCharacter`** — inaczej rozjedzie się z tym, co widać w studiu.

### Telefon: dolna nawigacja, panel „Więcej", koniec deploy hooka (2026-12-09)

Zgoda właściciela: „Wszystko oprócz 2" — czyli 1, 3 i 4 z listy propozycji,
a **strona główna (2) zostaje bez zmian**. Ważne: minimalizm studia NIE jest
zaproszeniem do skracania strony publicznej.

**1. Dolna nawigacja działów — `src/components/AppDock.tsx` (nowy).**
Sześć ikon: Studio, Postacie, Miniatury, Branding, Pasty, Historie. Bez
podpisów (nazwy w `aria-label`/`title`). Używana w studiu i w reszcie
aplikacji — wcześniej studio nie miało ŻADNEJ dolnej nawigacji (trzeba było
iść do ⋮ w prawym górnym rogu), a pozostałe działy miały własny pasek
z podpisami. Teraz jeden komponent, zero duplikatów.

**Wysokości (bezwzględna zasada):** na telefonie
`--mobile-dock-h: 44px` (pasek działów) + `--mobile-tool-h: 46px` (dok
narzędzi sceny) = `--mobile-bottom-h`. Z `--mobile-bottom-h` liczą się:
`.studio-tablet-inspector` (wysokość i `bottom`), `.mobile-more-panel`.
Padding treści działów to `.mobile-main-pad` = `--mobile-dock-h` + safe-area
+ 8px (na desktopie `--mobile-dock-h` = 0, więc dopełnienie samo znika).
**Nie wpisywać tu pikseli na sztywno** — to była przyczyna dwóch regresji.

**Pas scen zwinięty na start.** `mobileStoryboardOpen` = `false`. Rozwinięty
pas („Sceny 1/52") zabierał ~48 px podglądu na każdym ekranie telefonu.
Otwiera się z doku (Layers) albo z nagłówka pasa.

**3. Panel „Więcej"** — siatka 4 kolumn, ikona + jedno słowo (Animacja,
Kamera, Rekwizyty, Teleprompter, Plansza, Ponów, Scena/Stop, Od nowa,
Podgląd lekki/HD, Odcinek). Wcześniej 11 przycisków z pełnymi nazwami
w dwóch kolumnach do przewijania.

**4. Deploy hook usunięty.** `api/admin/deploy.js` skasowany, w panelu chmury
zamiast przycisku „Publikuj na stronie" jedna cicha linijka. Powód: przycisk
wymagał `VERCEL_DEPLOY_HOOK`, którego właściciel nie chce; auto-deploy
Vercela z `main` działa sam. `VERCEL_DEPLOY_HOOK` **nie jest już potrzebny
do niczego** — nie wracać z tym tematem.

### Tablet w poziomie (2026-12-09, `560d490`)

Zrzut właściciela z 1280×800 pokazał, że **tryb tabletowy w ogóle się nie
włączał**: panel „Narzędzia" stał na stałe 30% szerokości, bez przycisku
zamykającego, a kadr tracił 380 px.

**Przyczyna:** warunek `(pointer: coarse)` bywa fałszywy na tabletach, które
zgłaszają pióro albo precyzyjny wskaźnik jako główny (`pointer: fine`), a dotyk
jako dodatkowy. **Rozwiązanie: `(any-pointer: coarse)`** — prawda, gdy
urządzenie ma JAKIKOLWIEK gruby wskaźnik.

**Pułapka do zapamiętania:** `(pointer: coarse), (hover: none)` w jednym
zapytaniu **nie jest tym, co wygląda** — przecinek ma niższy priorytet niż
`and`, więc taki zapis obowiązuje na każdym ekranie dotykowym bez względu na
szerokość (włącznie z telefonami, psując układ). Dlatego `any-pointer: coarse`
zamiast listy.

Zmiany w `src/index.css` (blok 1024–1365 px, wys. ≤ 900, dotyk):
- Panel edycji = nakładka 420 px (`absolute`, `width: min(420px, 40vw)`),
  zjeżdża z prawej; podgląd dostaje całą szerokość (~715 → ~1095 px).
- `studio-timeline-dock` 132 → **172 px** (3–4 wiersze ścieżek), zwinięty
  76 → 84 px; usunięty stary `max-height: 168px`, który by się kłócił.
- Logo w nagłówku 40 → 32 px, linki w nagłówku mają `min-height: 40px`
  (wcześniej ~30 px — poniżej progu palca).
- `tablet-inspector-toggle` („Edytuj scenę") jest **żółty** jak akcja główna
  studia, zamiast niebieskiego.

### Do zrobienia (realnie otwarte)

Czyszczenie 2026-12-11: skasowane wpisy były **zrobione albo nieaktualne** —
sekrety (`SOCIAL_TOKEN_SECRET`/`STORY_IP_SALT` świadomie nieużywane), deploy hook
i przycisk „Publikuj”, przycięcie migawek, „`main` 43 commity z tyłu” (nieprawda
od 2026-12-10), fonty `latin-ext` (`subset=latin-ext` jest w `index.html` od dawna).

- [ ] **Zaplanowana publikacja.** W UI nie ma pola na datę (`scheduledFor` jest
      tylko typowane, API przyjmie, formularz go nie wysyła), nie ma crona, a upload
      YouTube wymaga przeglądarki (resumable `uploadUrl` + `PUT` z pliku klienta).
      Realny wariant: cron **tylko** oznacza „gotowe do publikacji” i notyfikuje —
      kliknięcie publikacji zostaje ludzkie.
- [ ] **Świadomie bez ESLint/Prettier.** Bramką jest `npm run typecheck`
      (`tsc -b` + `tsconfig.api.json`) i `npm test` (23 testy). Linter bez reformatu
      całego repo to koszt bez zysku — wracamy tylko, jeśli zaczną wpadać błędy typów.

### Jak sprawdzić, że zmiana env nie zepsuła logowania (bez klikania w UI)

`studio_auth` w bazie trzyma `envFingerprint`. `fingerprintMatches` akceptuje
**dwa** formaty — i to jest celowe (migracja):

- nowy: `HMAC-SHA256(STUDIO_SESSION_SECRET || SOCIAL_TOKEN_SECRET, STUDIO_PASSWORD)`
- stary:  `SHA256('odlotek-env-fp:' + STUDIO_PASSWORD)`

W bazie (2026-12-09) leży **stary** format. To normalne, nie znaczy „zepsute".
Test: policz oba warianty z wartości z Vercela i porównaj z `envFingerprint`;
jeśli którykolwiek pasuje — hasło w env jest nietknięte. Użyte przy konwersji
`encrypted → sensitive`, żeby potwierdzić, że `update_env_var` nie zjadł
wartości.

### Sekrety szyfrujące — dlaczego NIE trzeba ich ustawiać

Dawniej istniało realne ryzyko: klucz do tokenów OAuth (`v1`) był liczony
z `STUDIO_PASSWORD`, więc **zmiana hasła w panelu rozłączała YouTube/TikTok**
i wyglądało to jak przypadkowa awaria. Dzisiejszy kod (`v2`) liczy klucz
z `SOCIAL_TOKEN_SECRET`, a gdy go brak — z `STUDIO_SESSION_SECRET`.
**Hasło nie bierze w tym udziału w żadnym wariancie**, więc wspomniana wpadka
jest niemożliwa bez względu na to, czy dodatkowe sekrety są ustawione.

Właściciel zdecydował, że nie chce zarządzać dwoma dodatkowymi kluczami.
To znaczy: **nie ustawiaj `SOCIAL_TOKEN_SECRET` ani `STORY_IP_SALT`.**
Aplikacja używa wtedy `STUDIO_SESSION_SECRET` i wszystko działa. Koszt tej
decyzji jest realny, ale mały: klucz sesji i klucz tokenów to ten sam sekret,
więc ewentualna jego wymiana wymaga ponownego połączenia kont (2 kliknięcia).

Jeśli kiedyś ktoś będzie chciał je dodać — można, są opcjonalne. Zasada, którą
pilnuje `scripts/test-crypto-env-independence.mjs`: **żadna wersja klucza
tokenów nie może zależeć od `STUDIO_PASSWORD`.**

## 5b. APLIKACJA DESKTOPOWA (Electron) — stan
- Cel: studio jako normalny program na Windowsie (`ODLOTek Studio.exe`), nie dev-server.
  Pobierana **raz**; kolejne zmiany studia przychodzą same.
- Kod: `desktop/main.cjs` (okno, menu PL, splash, uprawnienia mikrofonu, pobierania,
  powerSaveBlocker, odzyskiwanie po crashu), `desktop/server.cjs` (wbudowana kopia
  studia + proxy `/api/*` do produkcji, zdejmuje `Secure` z ciasteczka sesji),
  `desktop/version.cjs` (pieczątka buildu, porównanie online/offline),
  `desktop/splash.html`, `desktop/icon.ico`.
- **Zasada wyboru wersji:** przy starcie porównujemy `<meta name="odlotek-build">`
  z produkcji i z kopii wbudowanej — otwieramy **nowszą**. Dzięki temu .exe nigdy
  nie pokaże starszego interfejsu, nawet gdy deploy jest zablokowany (402).
  Pieczątkę wstrzykuje `buildStampPlugin()` w `vite.config.ts`.
- Build: `npm run desktop:build` (Windows) — electron-builder robi **instalator NSIS**
  (`ODLOTek-Studio-Setup-<wersja>.exe`: one-click, bez admina, skróty w menu Start
  i na pulpicie, przy ponownym uruchomieniu nadpisuje poprzednią wersję) + ZIP zapasowy.
  Konfiguracja: `desktop/builder.config.cjs`. Publikacja: GitHub Actions
  `.github/workflows/desktop.yml` → Release `desktop-latest`.
  Workflow odpala się tagiem `desktop-v*` (dispatch z API bywa zablokowany: 403).
- `desktop/app/` i `desktop-release/` są w `.gitignore` (artefakty, nie kod).
- Testy: `scripts/test-desktop-shell.mjs` (`node --test`, wchodzi w `npm test`).


### 2026-12-11 — notatki jako pływająca karta, nie pas w układzie

- Panel „Notatki do scen” **nie jest już dzieckiem flex doku osi czasu**.
  Jest kartą `absolute inset-x-1 top-[38px] bottom-1` wewnątrz
  `.studio-timeline-dock` (dlatego dok dostał `relative`). Wcześniej otwarcie
  panelu dodawało 150 px do `--timeline-height` i wypychało ścieżkę głosu pod
  krawędź ekranu (zgłoszenie ze zrzutem: panel zajmował pół ekranu).
- **Reguła:** nic, co otwiera się na życzenie (notatki, notatka odcinka),
  nie może zmieniać `--timeline-height`. Panele otwierane z paska narzędzi są
  nakładką nad ścieżkami i znikają po zamknięciu / po „Przejdź”.
- Scena 1 (tryb narratora): usunięte trzy pulsujące kręgi na środku kadru —
  czytały się jak przypadkowa obwódka. Ruch w kadrze robi teraz kołysanie
  śpiącego pasażera + unoszące się „Z z z” (audyt: 0 martwych ujęć).
- Plansza z `bannerText`: stopień pisma dopasowuje się do szerokości kadru
  (pętla pomiaru do 82% `w`), a `fillText`/`strokeText` dostają `maxWidth`,
  więc długi tytuł nie wyjeżdża za krawędź.
- Notatki twórcy zrealizowane w kodzie **usuwamy z bazy** (rewizja 708:
  17 MMA + 2 pajączka); zostaje tylko `spider-lopata-08-man-yes`, bo wymaga
  nowej scenki i nagrania — decyzja właściciela.

### 2026-12-11 (2) — notatki = bloki na ścieżce, edycja w miejscu

- **Ścieżka notatek jest zawsze widoczna** (`notesTrackVisible = !collapsed`),
  a w niej **blok przy każdej scenie** — ta sama pozycja i szerokość co klip
  sceny i blok głosu. Blok z notatką: fioletowy z treścią (`line-clamp-2`).
  Blok pusty: kreskowany z „+” i podpisem „notatka”. Trzecia kolumna opisów
  dostała ikonę `StickyNote`, żeby rzędy były wyrównane.
- Klik w blok = **popover z edytorem notatki przy bloku** (`fixed`, Enter
  zapisuje, Esc zamyka, „Wyczyść” usuwa). Nie ma już panelu listy notatek
  ani auto-otwierania czegokolwiek — usunięte `notesAutoOpened`,
  `openNotesSignal` otwiera teraz edytor pierwszej notatki.
- Reguła: **notatki nie mają własnego panelu.** Jedyne miejsce to blok na osi
  (plus edytor przy bloku). Wszystko, co „wyskakuje”, musi zniknąć po akcji.
- Rewizja bazy 708 = 0 notatek w autobusie, 1 w pajączku (niezrealizowana).

### 2026-12-11 (3) — notatki z autobusu + podział dubli z telepromptera

**Notatki (wszystkie 6 zrealizowane):**
- `01-intro` i `02-rule` — tryb narratora (`speakerId: 'narrator'`, bez awatara
  i lip syncu). Tytuł planszy rysowany w górnym-lewym bloku, gdy w kadrze stoją
  postacie (wcześniej leciał przez środek i zasłaniał twarz).
- `03-monarch` — promienie światła kręciły się na środku kadru („świeciło obok
  ziomka”). Źródło przesunięte za króla (`cx = .69w`), kurz też nad nim.
- `06-circle` — usunięte dryfujące sylwetki z tła; krąg to 4 różne menele
  w obsadzie + pierścień na podłodze.
- `07-driver` — bez bójki (tylko mierzenie wzrokiem), kamera robi najazd w tłum;
  bitwa zaczyna się w następnej scenie.
- `16-rollo` — czterech meneli z kebabem zamiast jednego.
- Nowe warianty postaci w `presets.ts`: `mma-typ-z-kregu-b/-c/-d` (inne ubranie,
  czapka, broda, wzrost) — „nie klonuj jednego menela”.

**Głos z telepromptera:**
- `splitContinuousNarration` nie tnie już „w oczekiwanej sekundzie”, gdy nie ma
  tam pauzy. Robi **programowanie dynamiczne po wykrytych ciszeniach** (koszt =
  odległość od oczekiwanej granicy minus premia za długą pauzę), a gdy pauz brak
  — tnie w **najcichszej klatce** wokół oczekiwanej pozycji. Efekt: granice
  zawsze w ciszy, żadna scena nie zaczyna się w połowie słowa.
- Nowy przycisk w teleprompterze **„Przebuduj podział dubli”**
  (`rebuildTakeFromExisting`): skleja istniejące klipy odcinka w jeden dubel
  (`concatAudioBuffers`), liczy granice od nowa i podmienia wszystkie klipy
  jednym zapisem. Stare pliki są usuwane, jeśli nie używa ich inna scena.
  Wymaga klipów w IndexedDB (to samo urządzenie, na którym nagrywano).

### 2026-12-11 (4) — notatki przywrócone i domknięte

- **Nie usuwamy notatek twórcy z bazy**, dopóki sam o to nie poprosi wprost.
  Rewizja 742 przywróciła 7 notatek z auto-zapisu 738 (snapshot
  `odlotek_workspace_snapshots`), rewizja 743 ustawia `speakerId: 'narrator'`
  w scenach 1 i 2 (tryb narratora jest teraz także w danych, nie tylko
  w reżyserii) i odtwarza pełny tekst notatki 16-rollo (auto-zapis uciął go
  w połowie zdania).
- **06-circle**: menel warianty `-b/-c/-d` są częścią ekipy także w warstwie
  rysowania (`isCrowd` po prefiksie `mma-typ-z-kregu`), a scena dostaje
  własne pozycje w pierścieniu (dwie postacie bliżej, dwie dalej, jedna
  w środku) — wcześniej stały w jednym rzędzie.
- **07-driver**: kierowca wrócił do kadru (środek tłumu, garda), ale nadal bez
  ciosów — bitwa jest w następnej scenie.

### 2026-12-11 (5) — „tryb narratora” = ODLOTek w kadrze (jak w sushi)

- **Definicja z produkcji:** w dobrym odcinku (sushi) `speakerId` to zawsze
  `odlotek` — narrator jest POSTACIĄ w kadrze (slot `left` / `closeup-center`),
  mówi z lip syncem, a postacie historii stoją w tle. Sceny bez mówcy
  (sam `bannerText`) to plansze — wtedy tytuł idzie jako wielki napis.
- Dlatego w autobusie sceny 1, 2 i `sc-1796836591785` mają **`speakerId:
  'odlotek'`** + `speakerSlot: 'left'` + `speakerScale ≈ .78`; ziomek jest
  wtedy obsadą (`extras`, bez lip syncu). Wcześniejsze ustawienie
  `speakerId: 'narrator'` chowało awatara i twórca „nie był w trybie narratora”.
- Tytuł odcinka przy mówcy rysuje się jako **żółta pigułka u góry** (jak
  „ODCINEK #1 • ŚLISKIE SUSHI”), a nie wielki napis przez środek kadru.

### 2026-12-11 (6) — incydent: przestawione sceny (mój SQL) + zasada

**Co się stało:** moje zapytanie przywracające notatki (rewizja 742) użyło
`jsonb_agg(...)` po `jsonb_array_elements(e->'scenes')` **bez `ORDER BY`**
(a dodatkowo z `LEFT JOIN`), więc PostgreSQL zwrócił sceny w losowej
kolejności — we WSZYSTKICH pięciu odcinkach. To nie był inny użytkownik
ani błąd aplikacji (`api/` i `src/` nie zawierają `jsonb_agg`).

**Zasada obowiązująca od teraz (twarda):**
- Każdy `jsonb_agg` po scenach MUSI mieć `order by`, a źródło kolejności
  bierzemy z `jsonb_array_elements(...) with ordinality t(s, ord)`.
- Nie łączyć agregacji scen z joinami po `id` bez `order by` — join może
  zmienić kolejność wyjściową.

**Przepis na naprawę kolejności (rewizja 745, sprawdzone):**
1. Wziąć wzorcową kolejność z ostatniego snapshotu (`odlotek_workspace_snapshots`,
   np. `revision = 738`): `ep, s->>'id' as sid, ord`.
2. Bieżące sceny ponumerować `with ordinality` i posortować po `coalesce(snord, 10000 + curn)`
   (sceny spoza snapshotu lądują na końcu).
3. `jsonb_set(e2, '{scenes}', posortowana lista)` i złożyć odcinki `order by eord`.
4. Weryfikacja: porównanie `string_agg(s->>'id' order by ord)` bieżącego
   stanu i snapshotu per odcinek — musi być `same_order = true`.

### 2026-12-11 (7) — edytor: swobodna obsada, pozycje, obrót, presety ruchu

Twórca przechodzi na ręczne robienie odcinków — studio ma dawać kontrolę jak
w CapCucie, a nie tylko gotowe reżyserie w kodzie.

Zrobione (etap 0–2 z planu):
- **Limit obsady 2 → 8 postaci** w scenie (`Słuchacze` → `Postacie w scenie`).
- **`SceneCastMember` rozszerzony**: `x`, `y` (0..1, stopy w kadrze), `rotation`
  (stopnie), `motion` (`CastMotionPreset`). Gdy `x`/`y` są ustawione, slot
  przestaje decydować o pozycji (renderer + strefy klikania).
- **Przeciąganie po podglądzie**: tryb „↖ Przeciągaj” łapie trafioną postać
  (mówiącą albo z obsady) przez `hitRegionsRef` i zapisuje `x`/`y`. Wymaga
  kamery statycznej — jest przycisk „Ustaw statyczną”.
- **Panel postaci**: suwaki Pozycja X / Stopy Y / Obrót + „Do slotu” (reset)
  i lista **9 presetów ruchu**: pop, wjazd z lewej/prawej, unoszenie, podskoki,
  drżenie, pulsowanie, obrót przy wejściu.
- Presety czyta `castMotionTransform()` w `drawScene.ts` (bez kluczy, z czasu sceny).

Następne etapy: klucze animacji, warstwy/przód-tył, zakres czasowy elementu,
szablony scen, efekty tekstu i przejścia między scenami.

### 2026-12-11 (8) — szablony ustawienia sceny (CapCut-style, etap 3)

`src/lib/sceneTemplates.ts` — 6 gotowych ustawień obsady, jedno kliknięcie w
panelu „Postacie w scenie” (zakładka sceny, gdy nic nie jest zaznaczone):

| id | etykieta | co robi |
|---|---|---|
| `duel` | ⚔️ Naprzeciw siebie | mówiący z lewej, rozmówca z prawej |
| `lineup` | 🧍 Szereg | wszyscy w jednej linii, równy plan (tryb `row`) |
| `crowd` | 👥 Tłum w tle | bohater z przodu, reszta mniejsza i wyżej = dalej |
| `hero` | ⭐ Bohater sam | duży plan mówiącego, reszta na skrajach |
| `peek` | 👀 Ktoś się wychyla | postać wjeżdża z prawej krawędzi |
| `wide` | 🎬 Szeroki plan | wszyscy mali, szeroko, dużo tła (tryb `row`) |

Zasady (nie łamać przy dopisywaniu szablonów):
- szablon **nie zmienia** kto jest w scenie (characterId, emocje, gesty, głos),
  tylko `x`/`y`, `scale`, `rotation`, `motion`, `flipX` i ustawienie mówiącego;
- `row` rozkłada **mówiącego razem z obsadą** równo od `minX` do `maxX`
  (inaczej mówiący ze slotu wchodzi na postać z obsady — sprawdzone na PNG);
- nadmiar postaci ponad listę `cast` idzie w `spread`, nigdy nie znika;
- po nałożeniu `slot` jest liczony z `x` (`slotForX`), żeby fallback renderera
  i strefy klikania zostały spójne;
- szablon na pustej obsadzie nie robi nic i mówi o tym (`showUndoToast`).

Weryfikacja: `node scripts/test-scene-templates.mjs` (nowy, w `npm test` → 25/25),
`typecheck` czysto, `vite build` OK, render 6 klatek `tmp/tpl-<id>.png`
(harness `tmp/templates-still.mjs`, niecommitowany).

### 2026-12-11 (9) — warstwy obsady i mówiący pod obsadą (etap 4)

- `SceneCastMember.z` — większa liczba = bliżej widza. Renderer sortuje obsadę
  w `orderedExtras` po `z`; bez wpisanego `z` zostaje stara kolejność
  (peek-* z tyłu, reszta w kolejności listy), więc istniejące odcinki się nie zmieniają.
- Panel postaci → „Warstwa: ⬇️ W tył / ⬆️ W przód”. Klik normalizuje warstwy do
  0..n-1 (bez rozjeżdżania liczb) i da się cofnąć Ctrl+Z.
- `Scene.speakerBehindExtras` — mówiący rysowany **przed** pętlą obsady, czyli
  ktoś z obsady może go zasłonić. Działa w standardowej scenie (nie w Żabce/ławce,
  gdzie kolejność wyznacza sama grafika tła).
- Panel mówiącego: checkbox „Mówiący z tyłu” + przycisk „Ustaw pozycję mówiącego
  ręcznie”, który odsłania suwaki X/Y (`speakerPosition`).

Weryfikacja: `node scripts/test-cast-layers.mjs` (nowy, `npm test` → 26/26),
`typecheck` czysty, `vite build` OK, klatki `tmp/layers-front.png` (mówiący z przodu)
i `tmp/layers-behind.png` (obsada zasłania mówiącego).

### 2026-12-11 (10) — klucze ruchu: własne trasy w czasie sceny (etap 5)

`CastKeyframe { t, x, y, rotation? }` — `t` to **udział w długości sceny** (0..1),
nie sekundy, więc zmiana długości nagrania nie rozjeżdża trasy.

- `SceneCastMember.keys` — trasa postaci z obsady, `Scene.speakerKeys` — trasa mówiącego.
- Renderer: `sampleCastKeys(keys, time, duration)` (eksport z `drawScene.ts`) robi
  clamp na krańcach i smoothstep między kluczami; klucz nadpisuje `x`/`y`,
  a `rotation` z klucza zastępuje obrót z panelu.
- Strefy klikania liczą pozycję z kluczy (`sampleCastKeys` w bloku hit-regions),
  więc przeciąganie łapie postać tam, gdzie jest w danym momencie.
- UI: w karcie postaci „Trasa: n kluczy”, **+ Klucz tutaj** (bierze czas z playheada
  i obecną pozycję), suwaki czasu/X/Y per klucz, „Wyczyść”. To samo u mówiącego.
- Przeciąganie postaci, która ma trasę, poprawia **najbliższy klucz** (albo dokłada
  nowy), a nie bazowe `x`/`y` — inaczej klucze natychmiast nadpisywały ruch.

Weryfikacja: `node scripts/test-cast-keyframes.mjs` (nowy, `npm test` → 27/27):
clamp, środek trasy, sortowanie nieuporządkowanych kluczy, interpolacja obrotu,
klatki `tmp/keys-*.png` (postać idzie 0.14 → 0.88, mówiący wraca na środek).

### 2026-12-11 (11) — okno obecności postaci i sterowanie napisem (etap 6)

**Obecność:** `SceneCastMember.enterAt` / `exitAt` oraz `Scene.speakerEnterAt` /
`speakerExitAt` — udział w długości sceny (0..1). `isCastPresent()` i
`castPresenceWindow()` (eksport z `drawScene.ts`) decydują, czy postać w ogóle
jest rysowana; animacja wejścia startuje od `enterAt`, nie od zera sceny.
Puste okno (`enterAt === exitAt`) traktujemy jak „cała scena”, żeby muśnięcie
suwaka nie chowało postaci. Obsada, mówiący, ławka w parku i strefy klikania
wszystkie respektują okno.

**Napis:** `Scene.textX` / `textY` (udział kadru), `textScale` (0.6..1.8),
`textMotion` (`none|pop|rise|fade`).
- Rysowanie: transform wokół pivota tuż nad dolną krawędzią
  (`0.965h` dla 16:9, `0.94h` dla 9:16) — powiększanie rośnie w górę i nie ucina
  tekstu; pivot w środku kadru wypychał napis za dolną krawędź (sprawdzone na PNG).
- Gdy napis idzie w górę, zabiera ze sobą przyciemnienie dołu kadru, więc
  doszywamy brakujący pas gradientu — bez tego widać twardą linię.
- Strefa klikania napisu (`hitRegions`) przesuwa się i skaluje razem z napisem.
- Domyślne wartości (0/0/1/`none`) nie zmieniają klatki — starsze odcinki bez zmian.

Weryfikacja: `scripts/test-cast-presence.mjs` i `scripts/test-text-effects.mjs`
(`npm test` → 29/29), `typecheck` czysty, `vite build` OK,
klatki `tmp/text-default|scale14|up|right.png`.

### 2026-12-11 (12) — własne presety ustawienia i przejścia sceny (etap 7)

**Presety (`src/lib/stagingPresets.ts`)** — „Moje presety” w panelu obsady:
- `captureStaging(scene, name)` zbiera **tylko ustawienie** (slot, emocja, poza,
  skala, x/y, obrót, ruch, warstwa `z`, `enterAt`/`exitAt`, klucze) + ustawienie mówiącego.
- `applyStagingPreset(preset, scene)` **nie podmienia obsady**: dopasowuje wpisy po
  `characterId`, potem wypełnia kolejnymi wolnymi wpisami; postacie bez wpisu
  zostają nietknięte. Klucze są kopiowane (edycja sceny nie zmienia presetu).
- Pamięć: `localStorage` `odlotek.stagingPresets.v1`, limit 20, nazwa max 32 znaki,
  ta sama nazwa nadpisuje stary wpis, śmieci w JSON-ie są odsiewane.
- UI: pole nazwy + „Zapisz”, klik w chip = nałożenie na scenę, „×” = usuń.

**Przejścia sceny:** `Scene.transitionIn` / `transitionOut` = `none|fade`
(przenikanie z/do czerni, ~18% sceny, min 0.15 s, max 0.45 s).
- Rysowane na samym końcu `renderSceneFrame` jako nakładka — działa identycznie
  w podglądzie i w eksporcie wideo.
- W pauzie **nie** zaciemniamy kadru, żeby dało się spokojnie ustawiać scenę.

Weryfikacja: `scripts/test-staging-presets.mjs` (dopasowanie po characterId,
niezmieniona obsada, kopiowanie kluczy, limity, pamięć, śmieci) oraz
`scripts/test-scene-transitions.mjs` (jasność klatki: start ciemny, środek czysty,
pauza bez zaciemnienia, cięcie bez zmian) → `npm test` 31/31.
Klatki: `tmp/fade-0.03|0.18|0.6.png`.

### 2026-12-11 (13) — przyciąganie do linii kadru i przesuwanie strzałkami

**Snap (`src/lib/stagingSnapping.ts` → `stageSnapping.ts`)**:
- Pion: środek `0.5`, trzecie `1/3`, `2/3`, ćwiartki `0.25`, `0.75`.
- Poziom: `0.5`, „podłogi” `0.72`, `0.8`, `0.86`.
- Próg 1.5% kadru; poza progiem pozycja spada na siatkę 1% (`STAGE_GRID`).
- Podczas przeciągania rysowane są niebieskie linie (`.absolute` na wrapperze podglądu),
  więc widać, do czego snapnie upuszczenie. Dotychczasowy „kropka za kursorem” zostaje.
- `snapStagePoint()` użyty w `onPointerUp` dla obsady, mówiącego i rekwizytu.

**Shift + strzałki** przesuwają zaznaczony element o `0.01` (Alt: `0.002`).
- `focusedElement` decyduje, co się rusza: obsada, mówiący, rekwizyt, napis.
- Gdy postać ma trasę, przesuwają się **wszystkie klucze** — inaczej suwaki X/Y
  nie ruszałyby tym, co widać na ekranie.
- Undo jest scalane (`updateScene(..., coalesceKey)`), więc przytrzymanie strzałki
  nie zapycha 45-krokowej historii.
- Czyste strzałki nadal zmieniają scenę — Shift jest wymagany, żeby nie psuć nawigacji.

Weryfikacja: `scripts/test-stage-snapping.mjs` (`npm test` → 32/32), `typecheck`, `vite build`.

### 2026-12-11 (14) — cross-dissolve: poprzednia scena przechodzi w następną

`Scene.transitionIn` ma trzecią wartość: `dissolve`. Renderer sam nie zna
sąsiadów, więc poprzednią scenę podaje **wywołujący** przez
`options.dissolveFrom = { scene, speakDuration }`:
- podgląd odtwarzania (`startPlayback` → pętla po scenach) bierze `scenes[i-1]`
  i `meta[i-1]`;
- eksporter (`videoExporter`) bierze `episode.scenes[segId-1]` i `resolved[segId-1]`.

Implementacja (`drawScene.ts`, koniec `renderSceneFrame`): poprzednia scena jest
renderowana w swoim ostatnim kadrze (`speakDuration - 0.05`) do współdzielonego
`dissolveScratch` i nakładana z `globalAlpha = 1 - p`, gdzie `p = sceneTime /
min(0.5, max(0.2, speakDuration * 0.2))`. Wewnętrzne wywołanie idzie z
`isPlaying: false` i bez `dissolveFrom`, więc nie ma rekurencji ani podwójnych przejść.

Zasady:
- w **pauzie** nic się nie nakłada (kadr czysty do ustawiania) — jak przy `fade`;
- brak `dissolveFrom` (pierwsza scena, podgląd pojedynczej sceny) = zwykłe cięcie;
- `fade` działa niezależnie i dalej zaciemnia z/do czerni.

Weryfikacja: `scripts/test-cross-dissolve.mjs` (start ≈ poprzednia scena, środek
pomiędzy, koniec = bieżąca, pauza bez zmian, brak sąsiada = cięcie, `fade` nietknięty)
→ `npm test` 33/33. Klatki: `tmp/dissolve-0.02|0.15|0.35|0.8.png`.

### 2026-12-11 (15) — pakiet „szybkie wygrane” z listy 30 funkcji

Zrealizowane z listy: #2 (kopiuj/wklej ustawienie), #3 (z poprzedniej sceny),
#5 (czas rekwizytu i napisu), #30 (kontrola jakości).

- **Schowek ustawienia**: `stagingClipboardRef` + `Ctrl+Shift+C` / `Ctrl+Shift+V`
  (`shortcutActionsRef.copyStaging/pasteStaging`). W panelu obsady przyciski
  „Kopiuj”, „Wklej”, **„Z poprzedniej sceny”** (bierze `episode.scenes[i-1]`,
  nakłada przez `applyStagingPreset`).
- **Czas rekwizytu i napisu**: `Scene.propEnterAt/propExitAt`,
  `textEnterAt/textExitAt` — te same zasady co u postaci (`isCastPresent`).
  `activeProp` i oba wejścia do `drawSubtitles*` sprawdzają okno, strefa klikania
  napisu też. UI: suwaki w zakładce rekwizytów i w bloku „Napis na ekranie”.
- **Kontrola jakości** (`src/lib/episodeQa.ts`): czysta funkcja `auditEpisode()`
  zwraca listę uwag (błąd/ostrzeżenie/info) z `sceneId`. Sprawdza: sceny bez
  nagrania i tekstu, tekst bez nagrania, sceny <0.7 s i >15 s, rekwizyt „w dłoni”
  przy narratorze, zjedzone przycięcie audio, duble tekstu, tytuł/opis (limity YT),
  Shorts >60 s. UI: przycisk tarczy przy eksporcie → modal, klik przenosi do sceny.

Weryfikacja: `scripts/test-episode-qa.mjs` (nowy) + rozszerzony
`test-cast-presence.mjs` (rekwizyt i napis) → `npm test` 34/34, `typecheck`, `vite build`.

### 2026-12-11 (16) — dziennik produkcji i bank pomysłów

Z listy 30: **#16 dziennik produkcji**, **#19 bank pomysłów**.

- **Dziennik** (`src/lib/productionJournal.ts`): 6 kroków
  `script | voice | staging | thumbnail | description | published`, stan per odcinek,
  klucz `odlotek.productionJournal.v1`. `autoDetectSteps` wykrywa tylko to, co da się
  odczytać z danych (wszystkie sceny z tekstem → script, wszystkie z `audioId` → voice,
  opis > 40 znaków → description, published), **nie** zgaduje staging/thumbnail.
  `journalProgress` → `{done, total: 6, pct}`, `mostIncompleteEpisodeIds` do podpowiedzi.
  UI: pasek pod kartą odcinka — klikalne kroki, procent i przycisk „Auto”.
- **Bank pomysłów** (`src/lib/ideaBank.ts`): `Idea { id, text, tags, status, createdAt }`,
  statusy `idea | script | recorded | published`, tagi normalizowane (lowercase, dedupe,
  max 8 po 24 znaki), `MAX_IDEAS = 200`, `MAX_IDEA_TEXT = 400`, klucz
  `odlotek.ideaBank.v1`. Pusty tekst → `null`; `updateIdea` nie kasuje pomysłu przy pustym
  tekście i ignoruje nieznany status. UI: panel pod listą odcinków — dodawanie z tagami,
  filtr po statusie, liczniki, „Do scenariusza” (wrzuca tekst do formularza nowego
  scenariusza i przestawia status na `script`).

Weryfikacja: `scripts/test-production-journal.mjs`, `scripts/test-idea-bank.mjs`
→ `npm test` 36/36, `typecheck`, `vite build`.

### 2026-12-11 (17) — kłódka sceny i bank brzmień głosu

Z listy 30: **#6 kłódka sceny**, **#12 własne presety brzmienia głosu**.

- **Kłódka sceny** (`src/lib/sceneLock.ts`, pole `Scene.locked`): zamraża tekst, głos,
  obsadę, tło, kamerę, czasy i przycięcie. Render się nie zmienia — blokada działa
  wyłącznie na edycję, więc podgląd i eksport zostają identyczne.
  - Brama w `updateScene()`: zablokowana scena przyjmuje **tylko** `{ locked }`
    (i to bez innych pól w tym samym patchu — nie da się przemycić edycji).
  - `deleteScene()` odmawia, batch „przytnij ciszę w całym odcinku” i ciągłe nagranie
    pomijają zablokowane sceny (toast z liczbą pominiętych), kopia sceny nie dziedziczy kłódki.
  - UI: przycisk kłódki w nagłówku panelu + pasek stanu (z „Odblokuj” i „Wszystkie”),
    wpis w menu kontekstowym sceny, ikona kłódki na klipie i na zwiniętym pasku osi czasu.
  - `nextUnlockedSceneId`, `unlockAllScenes` — skok do najbliższej edytowalnej sceny i
    awaryjne odblokowanie wszystkiego.
- **Bank brzmień** (`src/lib/voicePresetBank.ts`, klucz `odlotek.voicePresets.v1`):
  własne `VoiceEffectSettings` zapisane pod nazwą (limit 24 × 32 znaki, ta sama nazwa
  nadpisuje). Wartości przycinane do zakresów suwaków (pitch ±12, speed 0.7–1.5,
  gain 0.3–2.5, echo/reverb 0–0.8), `applyVoicePreset` zwraca kopię — edycja sceny nie
  psuje banku. UI w zakładce „Tekst i głos”: zapis obecnego brzmienia, „Użyj” na tej
  scenie, „Wszystkie” na każdej odblokowanej scenie tej samej postaci, usuwanie.

Weryfikacja: `scripts/test-scene-lock.mjs`, `scripts/test-voice-bank.mjs` (nowe)
→ `npm test` 38/38, `typecheck`, `vite build`.

### 2026-12-11 (18) — kalendarz publikacji

Z listy 30: **#20 kalendarz publikacji** (`src/lib/publishCalendar.ts`, klucz
`odlotek.publishCalendar.v1`). Slot = odcinek + `YYYY-MM-DD` + `HH:MM` + platformy
(`youtube | shorts | tiktok | reels`) + notatka + `done`.

- Walidacja: `isValidDate` sprawdza realną datę (30 lutego odpada), `isValidTime`
  wymaga `HH:MM`, zła godzina przy zapisie/odczycie spada do `18:00`.
- `upsertSlot` trzyma listę posortowaną po czasie i nie dubluje id; `MAX_SLOTS = 400`.
- `upcomingSlots` (od teraz, bez wypuszczonych), `overdueSlots` (zaplanowane w
  przeszłości, niewypuszczone), `groupByDay`, `dayStats`, `nextFreeDay` (pierwszy wolny
  dzień w horyzoncie), `shiftSlot` (+N dni bez zmiany godziny), `unscheduledEpisodes`.
- UI w zakładce Odcinki: formularz (odcinek, data, godzina, platformy, „Pierwszy wolny
  dzień”), lista dni z pozycjami — ✓ wypuszczone, +1d, usuń; na górze licznik planu
  i zaległych.

Weryfikacja: `scripts/test-publish-calendar.mjs` → `npm test` 39/39, `typecheck`, `vite build`.

### 2026-12-11 (19) — generator tytułów i historia wersji

Z listy 30: **#23 generator tytułów**, **#15 historia wersji**.

- **`src/lib/titleLab.ts`**: `extractKeywords` (bez stopwords, mocne słowa ODLOTka
  ważą więcej), `firstHook`, `titleScore` (0..100: długość 28–62, liczba, mocne słowo,
  brak krzyku i spamu), `generateTitles(ctx, seed)`/`generateTitlesForEpisode` —
  8 propozycji w 6 stylach (pytanie, starcie, liczba, teza, kontrast, miniatura),
  bez duplikatów, sortowane po ocenie, zawsze ≤100 znaków. UI: w oknie „Zmień tytuł
  odcinka” lista propozycji z oceną i licznikiem znaków, klik wstawia tytuł,
  „Losuj inne” zmienia ziarno.
- **`src/lib/versionHistory.ts`**: `EpisodeSnapshot` z pełną kopią odcinka (audio
  zostaje w IndexedDB pod `audioId`), limity 12 na odcinek / 60 łącznie, identyczna
  treść nie dubluje migawki (aktualizuje tylko etykietę), `restoreSnapshot` daje klon
  z nowym `updatedAt`, `diffEpisodes`/`describeDiff` liczą dodane, usunięte i zmienione
  sceny, zmianę głosu i obsady. UI: przycisk zegara w toolbarze → modal „Historia
  wersji” (zapisz z nazwą, przywróć — z wpisem w cofaniu, usuń).

Weryfikacja: `scripts/test-title-lab.mjs`, `scripts/test-version-history.mjs` → 41/41.

### 2026-12-11 (20) — głośność −14 LUFS i tryb offline (PWA)

Z listy 30: **#10 głośność LUFS −14**, **#27 PWA offline**.

- **`src/lib/loudness.ts`**: uproszczone ITU-R BS.1770 — K-weighting (HPF 38 Hz +
  półka +4 dB @ 1,5 kHz), bloki 400 ms z krokiem 100 ms, bramkowanie −70 LUFS
  i −10 LU względne, `measureIntegratedLufs`, `gainForTarget` (clamp 0.5–4),
  `normalizeLoudnessInPlace` (korekta + sufit 0,97, bez ruszania mieszania
  w tolerancji 0,3 LU), `describeLoudness`.
  - Wpięte **w jedno miejsce**: `mixFullEpisodeAudio` (`mixOpts.targetLufs`,
    domyślnie −14, `null` wyłącza, sampleRate < 8000 pomijany). Tę funkcję woła
    i podgląd (`StudioTab`), i eksport (`videoExporter`), więc wynik jest ten sam.
  - Weryfikacja pomiaru: 10× amplitudy = ~20 dB (test), po korekcie ≈ −14 LUFS.
  - UI: w nagłówku eksportu „Głośność wyrównana do −14 LUFS (norma YouTube)”.
- **`public/sw.js` + `src/main.tsx`**: service worker cache’uje app shell
  (`/`, `/index.html`, manifest, ikony) przy instalacji, nawigacja network-first
  z fallbackiem do cache, `/assets/` cache-first (hash w nazwie), `/api/` **nigdy**
  z cache (offline → 503 JSON). Wersjonowany cache, `skipWaiting`/`clients.claim`,
  stara wersja kasowana w `activate`. Rejestracja tylko w `PROD`, po `load`,
  z wyciszonym błędem. `vercel.json`: `/sw.js` bez cache + `Service-Worker-Allowed: /`.
  `src/vite-env.d.ts` dodaje typy `vite/client` dla `import.meta.env`.

Weryfikacja: `scripts/test-loudness.mjs`, `scripts/test-pwa-offline.mjs` → 43/43.

### 2026-12-11 (21) — druga ścieżka językowa i kolejka eksportów

Z listy 30: **#13 druga ścieżka językowa**, **#24 kolejka eksportów**.

- **`src/lib/altLanguage.ts`** + `Scene.textAlt`, `Episode.altLanguageCode`:
  języki `en | de | uk | cs`, `withAltText` (spacje przycięte, puste → `undefined`),
  `altCoverage` (liczy tylko sceny z własnym tekstem), `buildAltCues` (czasy z
  `buildSceneTimings`, więc te same co w odcinku), `buildAltSubtitleFile` (.srt/.vtt
  z zawijaniem `wrapAltCaption`), `altSubtitleFilename` (slug + kod języka),
  `nextUntranslatedSceneId`. UI: zwijany blok „Druga ścieżka” pod tekstem sceny
  (wybór języka, pole tłumaczenia, skok do następnej bez tłumaczenia, pobranie .SRT).
  `ExportModal` dostaje przycisk `.SRT <kod>` tylko gdy są tłumaczenia.
- **`src/lib/exportQueue.ts`** (klucz `odlotek.exportQueue.v1`): zadania
  `{episodeId, title, format: mp4|wav|srt, aspect, status: queued|running|done|error}`,
  `addJob` nie dubluje odcinka+formatu dopóki nie jest „gotowe”, `setJobStatus`,
  `nextJob` (queued lub error do powtórzenia), `moveJob`, `queueStats`,
  `groupByEpisode`, `orphanJobs`, limit 60. UI w Odcinkach: sekcja „Kolejka
  eksportów” z następnym zadaniem (otwiera studio), statusami, kolejnością ↑↓,
  ✓ i czyszczeniem ukończonych; wpis w menu odcinka „Dodaj do kolejki eksportów”.

Weryfikacja: `scripts/test-alt-language.mjs`, `scripts/test-export-queue.mjs` → 45/45.

### 2026-12-11 (22) — auto-reframing 9:16 i test A/B miniatur

Z listy 30: **#25 auto-reframing 9:16**, **#22 A/B miniatur**.

- **`src/lib/autoReframe.ts`**: `CROP_FACTOR = 9/16`, `reframeX` (środek zostaje,
  brzegi ściągane do środka z marginesem 6%), `reframeScale` (min. 0,62),
  `reframeSeverity` (rozrzut obsady: ok/tight/cropped), `planSceneReframe`
  (pozycje obsady i mówiącego, napis +2% w dół, rekwizyt, **kamera → static**),
  `planEpisodeReframe` z listą scen zagrożonych, `applyReframePlan` (nowy odcinek).
  UI: karta „Kadr pod pion 9:16” w zakładce Postacie — „Ta scena” / „Cały odcinek”.
- **`src/lib/thumbnailAB.ts`** (klucz `odlotek.thumbnailAB.v1`): `contrastTextColor`
  (luminancja), `makeVariantB` (zamiana teł, tytuł po drugiej stronie, kontrast,
  tytuł +12%, twarz +12%, limity 220/1,6), `buildVariants`, `variantDelta`,
  `recordResult`/`resultsForEpisode` (limit 100), `ctrUplift`, `describeResult`.
  UI w Miniaturkach: pasek „Test A/B” — „Zrób wariant B”, „Wróć do A”, pola CTR
  A/B i „Zapisz wynik” z podsumowaniem.

Weryfikacja: `scripts/test-auto-reframe.mjs`, `scripts/test-thumbnail-ab.mjs` → 47/47.

### 2026-12-11 (23) — paleta poleceń Ctrl+K

Z listy 30: **#29 paleta poleceń**.

- **`src/lib/commandPalette.ts`**: `normalizeCommandText` (bez ogonków, `ł→l`),
  `scoreCommand` (identyczne 100 → prefiks 90 → początek wyrazu 80 → zawiera 60 →
  synonim 50 → grupa 40 → substring 30 → subsequencja), `searchCommands`
  (premia za ostatnio używane, limit, opcjonalne pomijanie wyłączonych),
  `groupMatches`, `moveSelection` (zawijanie), `pushRecent`/`load`/`persist`
  (`odlotek.commandRecents.v1`, 8 pozycji), `buildStudioCommands()` — 25 poleceń
  w grupach Scena / Nagranie / Widok / Odtwarzanie / Odcinek / Edycja / Pomoc.
- UI w studiu: `Ctrl/Cmd+K` (działa też w polach tekstowych), modal z wyszukiwaniem,
  ↑↓ + Enter, Esc zamyka, wyłączone polecenia wyszarzone (np. „Usuń scenę” bez sceny
  albo przy kłódce), ostatnio używane lądują wyżej. Wpis w liście skrótów.

Weryfikacja: `scripts/test-command-palette.mjs` → 48/48.

### 2026-12-11 (24) — wielokrotny wybór scen, szablony serii, duplikat sezonu

Z listy 30: **#1 wielokrotny wybór scen**, **#17 szablony serii**, **#18 duplikat sezonu**.

- **`src/lib/sceneSelection.ts`**: `toggleSelected`, `selectRange` (Shift+klik),
  `pruneSelection`, `selectAll`, `bulkPatch` (domyślnie pomija zablokowane,
  `includeLocked` to wyłącza), `removeSelected` (nigdy nie zostawia odcinka bez scen),
  `moveSelected` (grupa trzyma kolejność), `selectionStats` + `describeSelection`.
  UI: tryb (ikona listy w toolbarze), klik na osi czasu zaznacza zamiast przełączać,
  pasek akcji: wszystkie / wyczyść / zablokuj / odblokuj / mina / czas / usuń / gotowe.
- **`src/lib/seriesTemplates.ts`** (`odlotek.seriesTemplates.v1`, 12 szablonów):
  `captureSeriesDefaults` (format, styl napisów, tło, intro/outro, tryb głosu, obsada),
  `applySeriesDefaults`, `titleWithPrefix`, `episodesOfSeries`, oraz
  `duplicateSeason` — kopie z nowymi id odcinków **i scen**, tytuł z sufiksem,
  `published` i wszystkie metadane nagrań zdjęte (dwa odcinki nie dzielą pliku audio).
  UI: wybór serii w „Nowy scenariusz” + „Zapisz szablon”, sekcja „Serie i sezony”
  (lista, użyj, usuń) i „Duplikat sezonu” po prefiksie tytułu.

Weryfikacja: `scripts/test-scene-selection.mjs`, `scripts/test-series-templates.mjs` → 50/50.

### 2026-12-11 (25) — presety w chmurze (Supabase)

Z listy 30: **#28 presety w chmurze**.

- Tabela `public.odlotek_presets` (`id text pk`, `payload jsonb`, `updated_at`,
  `updated_by`) — migracja `supabase/migrations/20261211_presets.sql`, RLS **włączone
  bez polityk** (dostęp wyłącznie przez API z `service_role`). Tabela utworzona
  przez connector Supabase na projekcie `hzbqzfimtroixnldzjeq`.
- `api/presets.js`: `GET` zwraca `{ presets, updatedAt }`, `PUT/POST` przyjmuje
  `{ presets: { staging, voice, series } }` — waliduje zalogowanie
  (`verifySessionAsync`), rozmiar (256 KB) i kształt (tylko `id` + `name`, limity
  24/24/12), upsert po `id = 'main'`. Puste/niepoprawne → 400, brak sesji → 401.
- `src/lib/cloudPresets.ts`: `mergeById` (lokalne wygrywa przy tym samym `id`,
  zdalne dokładamy), `countAdded`, `collectLocalPresets`/`persistBundle`
  (staging + voice + series), `fetchCloudPresets`/`saveCloudPresets`/
  `pullAndMergeCloudPresets` z czytelnymi błędami 401/503/502.
- UI w Odcinkach → „Serie i sezony”: pasek „Presety w chmurze” (Wgraj / Pobierz
  z opisem, ile czego), po pobraniu event `odlotek:presets-updated` odświeża
  listy w studiu bez przeładowania.

Weryfikacja: `scripts/test-cloud-presets.mjs` (scalanie, 401/503/nie-JSON,
zapis lokalny) → 51/51.

### 2026-12-11 (26) — retencja tempa + biblioteka publikacji

Z listy 30: **#21 retencja YouTube**, **#26 biblioteka publikacji**.

- `src/lib/retention.ts` (#21): `auditRetention` liczy **tempo przed publikacją**
  (krzywa retencji z YT Analytics wymaga OAuth, więc audyt jest heurystyczny, ale
  konkretny): hook (`hookDelaySec`, limit **3 s**), sceny dłuższe niż **12 s**,
  przestoje (scena bez tekstu i nagrania > **1,6 s**), serie **4+** scen z tą samą
  miną, średnia < 1,2 s przy > 6 scenach. Wynik 0–100 (kary 18/9/4 pkt wg wagi),
  `describeRetentionScore`, `scenesToFix`. Panel „Retencja — tempo odcinka” siedzi
  w modalu Kontroli jakości i klika do sceny jak zwykłe uwagi.
- `src/lib/publishLibrary.ts` (#26): `LibraryItem` (`episodeId`, `title`, `url`,
  `platforms`, `publishedAt`, `views`, `likes`, `note`), `createLibraryItem`
  (walidacja `YYYY-MM-DD`, linki tylko `http(s)`, tytuł do 160 znaków),
  `addLibraryItem` (dedupe: odcinek + data + link, sort od najnowszych, limit 300),
  `updateLibraryItem`/`removeLibraryItem`, `filterLibrary` (tekst + platforma + rok),
  `libraryStats`, `itemFromSlot`, `isEpisodePublished`, `loadLibrary`/`persistLibrary`
  (`odlotek.publishLibrary.v1`).
- UI w Odcinkach: sekcja **„Biblioteka publikacji”** pod kalendarzem — dodawanie
  z wypuszczonego slota z linkiem, ręczne dodanie odcinka, filtry (szukanie,
  platformy, rok), edycja wyświetleń/polubień w miejscu, usuwanie.

Weryfikacja: `scripts/test-retention.mjs` + `scripts/test-publish-library.mjs`
→ **53/53**, `npm run typecheck` czysto, `npx vite build` OK.

### 2026-12-11 (27) — auto lip-sync, izolacja elementu i centrum pomocy

Z listy 30: **#14 auto lip-sync**, **#7 izolacja elementu**. Dodatkowo na życzenie:
**opcjonalny przewodnik**, **lista skrótów** i **„Co nowego”**.

- `src/lib/lipSync.ts` (#14): krzywa ust z waveformy nagrania
  (`envelopeFromWaveform`, interpolacja słupków + atak 0,55 / powrót 0,30 → mowa,
  nie migający pysk) albo z tekstu (`envelopeFromText`, deterministyczna — te same
  słowa = ten sam ruch). 30 fps (`LIP_FPS`), limit `MAX_LIP_FRAMES` 3600.
  `sceneEnvelope` wybiera źródło, `trimmedDuration` respektuje przycięcie,
  `buildSceneLipEnvelope` daje gotową krzywą do zapisu w `scene.audioLipEnvelope`,
  `envelopeMatches` sprawdza zgodność z długością nagrania. UI: przycisk **„Usta”**
  w panelu nagrania + skrót **Ctrl+L** + polecenie w palecie; eksporter
  (`videoExporter`) używa zapisanej krzywej zamiast liczyć z tekstu.
- `src/lib/elementIsolation.ts` (#7): `focusRect` (ostatni narysowany element
  wygrywa, przycinanie do kadru), `padRect`/`ensureUsable` (min. 8% kadru na chwyt),
  `veilStyle` (procenty do `box-shadow: 0 0 0 9999px`), `cycleFocus`,
  `sceneFocusTargets`. UI: przycisk **„Izolacja”** w pasku elementów i skrót **I**
  (Shift+I = kolejny element) — welon przyciemnia wszystko poza zaznaczonym.
- `src/lib/shortcuts.ts`: jedno źródło listy skrótów (`SHORTCUTS`, 21 wpisów,
  5 grup), `filterShortcuts`, `groupShortcuts`, `countShortcuts`.
- `src/lib/changelog.ts`: `CHANGELOG` (4 wpisy) + `unseenChangelog`,
  `hasUnseenChanges`, `loadChangelogSeen`/`persistChangelogSeen`
  (`odlotek.changelogSeen.v1`), `formatChangelogDate` („11 grudnia 2026”).
- `src/lib/onboarding.ts`: 6-krokowy przewodnik (`TUTORIAL_STEPS`),
  `TUTORIAL_VERSION = 1`, stan w `odlotek.tutorial.v1`, `shouldAutoStart`
  (nowa wersja = pokaż ponownie), `stepIndex`, `tutorialProgress`.
- `src/components/HelpCenter.tsx`: jeden modal z trzema zakładkami
  (**Przewodnik / Skróty / Co nowego**), wyszukiwarka skrótów, znacznik „nowe”
  przy nieprzeczytanych wpisach. Otwierany z „?” , z przycisku **Pomoc** (kropka,
  gdy są nowości) i z palety (`app.shortcuts`, `app.changelog`, `app.tutorial`).
  Stary modal skrótów usunięty — lista żyje teraz w jednym miejscu.

Weryfikacja: `scripts/test-lip-sync.mjs`, `scripts/test-element-isolation.mjs`,
`scripts/test-help-center.mjs` → **56/56**, typecheck czysto, `vite build` OK.

### 2026-12-11 (28) — menu ⋯ na kartach, napisy z ASR, warianty A/B

Z listy 30: **#9 napisy z ASR**, **#4 warianty A/B sceny**. Plus poprawka z ekranu:
karty odcinków w bocznym panelu miały cztery ikony w rzędzie, które ściskały
tytuł do „Naj…”.

- **Menu ⋯**: `renderLibraryEpisode` (StudioTab) ma teraz jeden przycisk
  `MoreHorizontal`, który otwiera istniejące `StudioContextMenu` (`libraryMenu`)
  z pełną listą: otwórz, zmień tytuł, **wytnij short 9:16**, **notatki**,
  duplikat, archiwum, usuń. Kropka na przycisku = odcinek ma notatki.
  W `EpisodesTab` z karty zniknęły ikony archiwum i kosza (są w menu).
- `src/lib/transcriptImport.ts` (#9): `parseSrt`/`parseVtt` (tagi `<i>`, `NOTE`,
  cue settings, przecinek vs kropka), `parseTranscript` (format po treści, nie po
  nazwie pliku), `chunkCues` (dzielenie długich kwestii proporcjonalnie do czasu,
  scalanie ogonków, limit `maxChars` 90), `cuesToScenes` (długość + pauza ≤ 1,2 s),
  `rescaleCues` (dopasowanie do realnego audio), `toSrt`, `describeImport`.
  UI w Odcinkach: „Masz napisy z ASR?” → textarea + podgląd scen → **Utwórz
  odcinek z napisów** (sceny z tekstem i czasem, tytuł z prefiksem serii).
- `src/lib/sceneVariants.ts` (#4): `snapshotVariant`/`snapshotPatch` (zrzut pól
  wizualnych — bez `audioId`, `id`, `locked`), `diffScene`, `applyVariant`,
  `variantChanges`/`describeVariant`, `variantMatches`, `addVariant`
  (nadpisanie po nazwie, limit 4), `loadVariants`/`persistVariants`
  (`odlotek.sceneVariants.v1`, klucz = id sceny). UI w Studiu: panel
  **„Warianty A/B”** — zapisz stan, kliknij wariant (blokada przy `locked`),
  usuń; aktywny wariant podświetlony, pod każdym „zmieni: mina, kamera”.
- Nowy wpis w `CHANGELOG` („Co nowego” w centrum pomocy).

Weryfikacja: `scripts/test-transcript-import.mjs`, `scripts/test-scene-variants.mjs`
→ **58/58**, typecheck czysto, `vite build` OK.

### 2026-12-11 (29) — podkład muzyczny z duckingiem, grupy postaci

Z listy 30: **#11 ducking muzyki**, **#8 grupy postaci**. To domyka listę.

**Uwaga o wdrożeniach:** produkcja Vercel stoi na `3ff01ce` (PR #37). Deploymenty
z commitów bota (`odlotek-agent`) są odrzucane przez `COMMIT_AUTHOR_REQUIRED`
(Vercel wymaga, żeby autor commita był członkiem teamu), a dzienny limit planu
(100 deploymentów) został wyczerpany — `create_deployment` zwraca 402. Dlatego
ta paczka **nie jest jeszcze wypchnięta**; commit czeka lokalnie. Kolejne commity
robić bez `-c user.name=odlotek-agent` (repo ma już `rejson59`).

- `src/lib/ducking.ts` (#11): czysta matematyka gainu bez WebAudio.
  `normalizeIntervals` (scalanie przerw ≤ 0,25 s), `buildDuckCurve`
  (krok 10 ms, atak 120 ms / powrót 400 ms, domyślnie −18 dB),
  `gainAt`, `applyDuckToChannel` (mnożenie próbek), `mixMusicIntoChannels`
  (zapętlenie podkładu do długości odcinka + ducking), `describeDuckCurve`,
  presety `subtelny / standard / mocny`.
- `src/lib/musicBedHelpers.ts` + `src/lib/musicBed.ts`: podkład trzymany jako blob
  w IndexedDB pod `bgm-<episodeId>` (limit 20 MB, walidacja typu i rozmiaru),
  `loadMusicBedForMix` dekoduje go do `AudioBuffer` przy eksporcie.
  `BgmId` dostał wartość `'custom'` (wgrany plik); `bgmVolume`/`bgmDucking`
  wreszcie coś robią.
- `audioEngine.mixFullEpisodeAudio`: nowa opcja `mixOpts.music` — buduje odstępy
  mowy z `speakDurationSec` scen i dokleja podkład (z/bez duckingu) przed
  limiterem. Wywołania w `videoExporter` i eksporcie z `StudioTab` przekazują
  `await loadMusicBedForMix(episode)`; brak pliku = miks czysto głosowy, bez zmian.
- UI (StudioTab → ustawienia odcinka): karta **„Podkład muzyczny”** — wgraj /
  zmień / usuń plik, głośność 0–100%, przełącznik duckingu, podpis co wejdzie
  do eksportu.
- `src/lib/castGroups.ts` (#8): `captureCastGroup` (mówiący + obsada z minami,
  miejscami i swobodnym x/y), `applyCastGroup` (patch sceny), `addCastGroup`
  (nadpisanie po nazwie, limit 10 grup × 8 postaci), `groupMatchesScene`,
  `describeCastGroup`, `loadCastGroups`/`persistCastGroups`
  (`odlotek.castGroups.v1`).
- UI (panel obsady): sekcja **„Grupy postaci”** — zapisz skład, kliknij grupę,
  żeby wstawić ją do sceny (blokada przy `locked`), aktywna grupa podświetlona,
  opis „Ryszard + Zbyszek, Menel”.

Weryfikacja: `scripts/test-ducking.mjs`, `scripts/test-music-bed.mjs`,
`scripts/test-cast-groups.mjs` → **61/61**, typecheck czysto, `vite build` OK.

### 2026-12-11 (30) — desktop: samoaktualizacja studia i instalator „w miejscu”

Powód: po każdej paczce trzeba było pobierać nowy setup, a produkcja Vercel stała
na #37. Teraz powłoka desktopowa aktualizuje **kod studia sama**, a instalator
podmienia starą wersję bez śmieci.

- `desktop/version.cjs`: `pickSourceName(remote, local)` (produkcja ≥ wbudowana →
  online) i `shouldRefreshFromRemote(remote, current)` (przeładuj tylko, gdy
  produkcja naprawdę nowsza). Do tego `isNewerVersion` (porównanie liczbowe,
  `1.10 > 1.9`, prefiks `v`) i `parseShellManifest` (walidacja
  `/desktop-version.json`, `http(s)` tylko).
- `desktop/main.cjs`: `currentStamp` (co jest na ekranie), `autoCheckStudio()`
  wołane przy starcie, **co 15 minut** i przy powrocie do okna (max raz na 5 min):
  gdy jesteśmy offline, a produkcja nowsza → przełącza na online i powiadamia;
  gdy online i jest nowszy build → przeładowuje. Menu: **„Sprawdź aktualizację
  studia teraz”**. `checkShellUpdate()` po 12 s od startu czyta manifest
  instalatora i pokazuje powiadomienie, gdy jest nowsza powłoka.
- `desktop/installer.nsh` + `nsis.include`: `customInit` zamyka starą aplikację
  (`taskkill`), więc NSIS nadpisuje pliki bez błędu „plik zajęty”;
  `deleteAppDataOnUninstall: false` zostawia dane, `oneClick` = jedno kliknięcie.
- `public/desktop-version.json` — manifest `{ version, url, notes }`, po deployu
  widoczny pod `/desktop-version.json`.
- Wersja podniesiona do **1.2.0** (`package.json` + `package-lock.json`), żeby
  Windows widział nowszy instalator jako aktualizację.

Weryfikacja: `scripts/test-desktop-shell.mjs` (8 testów: pieczątki, wybór źródła,
przeładowanie, porównanie wersji, manifest) → **65/65**, typecheck czysto,
`vite build` OK. Nadal **niepushowane** (limit deploymentów Vercel).

### 2026-12-11 (31) — nowy odcinek: „2,50 zł, odrzutowiec i klasztor w Krakowie”

Powód: właściciel zamówił pełny, 23-ujęciowy odcinek według własnego scenariusza
(kasyno → LeBron ląduje na Rynku → klasztor Monte Cassino 1:1 → Andrzej zastępcą).
Wymóg: **wszystko działa od razu**, bez łatania brakujących funkcji, w stylu „beczki”,
a wszystko, co się rusza, jest rysowane proceduralnie (nie statyczne obrazki).

- `src/data/krakowMonteCassinoEpisode.ts` — fabryka odcinka
  `ep-krakow-monte-cassino`, 23 ujęcia `krakow-01…krakow-23` w kolejności scenariusza,
  `voiceNote` po polsku w każdym ujęciu, `bannerText` tylko na kartach z mówiącym
  (na kartach narratora wielki intertitle zasłaniał akcję — patrz pułapka niżej).
- `src/data/krakowCast.ts` — **nowa obsada**: `krakow-andrzej`,
  `krakow-andrzej-zastepca`, `krakow-lebron`, `krakow-lebron-habit`,
  `krakow-hejnalista`, `krakow-budowlaniec`, `krakow-budowlaniec-szef`,
  `krakow-gap`, `krakow-gap-drugi`. ODLOTek pozostaje **wyłącznie narratorem**
  (nigdy nie stoi w tle jako postać akcji).
- `src/lib/monteCassino.ts` — cała scenografia i animacja odcinka w jednym module:
  6 nowych teł (`room-kasyno-street`, `room-kasyno`, `room-rynek`, `room-rynek-gruz`,
  `room-hejnal-tower`, `room-montecassino`), 10 rekwizytów-wklejek (bułka z serem,
  monety 2,50, 5 zł, puszka HARNAŚ, odrzutowiec, pergamin, papiery, zbroja, lampy LED,
  trąbka) oraz **animacje liczone z czasu**: bębny i wajcha jednorękiego bandyty,
  moneta wpadająca do szczeliny, kopnięta puszka, lądujący odrzutowiek, spadające
  papiery, wjeżdżające busy, wyrastający klasztor z żurawiem, promienie słońca LED,
  nuty hejnału, rzut pięciozłotówką, kołyszący się pałąk w autobusie.
- `drawScene.ts` tylko deleguje: `drawBackground` → `drawKrakowBackground`,
  `drawProp` → `drawKrakowPropArt`, a `renderSceneFrame` woła
  `drawKrakowSetBack` (za obsadą) i `drawKrakowSetFront` (przed obsadą).
- `App.tsx`: `CURRENT_POLISH_REV = 30` + `applyRev30KrakowEpisode` — odcinek i obsada
  dokładają się **raz**, bez nadpisywania nagrań, tekstów i notatek twórcy.

Weryfikacja: `npm run audit:krakow` (23 ujęcia × 2 formaty, każda klatka zapisana,
zero martwych ujęć), `scripts/test-krakow-episode.mjs` (9 testów: kolejność scen,
obsada, tła, rekwizyty, ruch bębnów/odrzutowca/monety/pałąka, brak czarnych klatek
w 16:9 i 9:16), `npm test` → **81/81**, `npm run audit:mma` bez zmian, typecheck czysto.

**Pułapka (nowa):** `bannerText` w ujęciu **bez mówiącego** renderuje się jako wielki
intertitle na środku kadru (`drawScene.ts` ~8446) i zasłania scenografię. Na kartach
narratora tego odcinka banery są celowo wyłączone — komunikaty siedzą w samej
scenografii (ekran automatu, neon KASYNO) i w podpisach.

**Pułapka (nowa):** `capLabel` (napis na czapce) nie skaluje się do szerokości daszka —
„KIEROWNIK”/„KRAKÓW” wychodziły poza czapkę. W tej obsadzie nie używamy `capLabel`.

### 2026-12-11 (32) — odcinek krakowski przepisany **1:1** ze scenariusza właściciela

Powód: właściciel odrzucił poprzednią wersję jako „przerobioną” (parafraza tekstu,
inne ujęcia). Nowe zamówienie: **dokładnie ten sam tytuł, te same 23 sceny i te same
zdania**, scena 7 rozbita na 7a/7b (czyli 24 ujęcia), a didaskalia mają być pokazane
dosłownie — rekwizyt pojawia się wtedy, gdy narrator mówi dane słowo.

- `src/data/krakowMonteCassinoEpisode.ts` — przepisany od zera: `title` =
  „Jak powstało Monte Casino”, 24 ujęcia `krakow-01-piatek … krakow-07a-cytryny`,
  `krakow-07b-wryty`, `… krakow-23-final`. `text` ujęcia = **dosłowny cytat ze
  scenariusza** (łącznie z „Spróbuj ponownie, frajerze” i „Te, mordo, nie pożyczysz
  dwa pięćdziesiąt na odegranie się?”). `voiceNote` opisuje zagranie konkretnego
  didaskalia (mina, gest, cięcie), a nie streszcza scenariusza.
- `propEnterAt` (okno obecności rekwizytu) użyte po raz pierwszy produkcyjnie:
  bułka wjeżdża w 0,58 ujęcia („pół bułki z serem”), monety w 0,06,
  zbroja w 0,22 („uzbrojeniem”), pergamin w 0,2, papiery w 0,08.
- `src/lib/monteCassino.ts` — nowe, w pełni proceduralne ujęcia:
  `drawPocketHand` (zbliżenie dłoni z 2 zł + 50 gr wychodzącej z kieszeni, scena 3),
  `drawRedCarpet` (dywan odrzutowca, scena 12), `drawGateBalcony` (balkon nad bramą,
  na którym stoi LeBron w scenach 21–22), `drawSplitPanels` (złota/zimna połowa kadru
  w finale), `drawDeputyPlaque` (tabliczka „ZASTĘPCA” — rysowana, nie `capLabel`),
  `drawGoldChain` (złoty łańcuch z medalikiem, który patron „wrzuca na szyję”
  w scenie 18 i nosi w 21–22), `drawDebris` (odłamki po urwaniu hejnału). Do tego: podskok automatu przy szarpnięciu
  wajchą, puste (martwe) ekrany `screen: 'blank'` w 7b, wolne pchnięcie kamery na
  bębny w 7a, zapłon lamp LED sterowany postępem ujęcia (`ignite`), nuty hejnału
  emitowane z trąbki (x 0,6), monety z czytelnym „2 ZŁ”/„50 GR”.
- `App.tsx`: `CURRENT_POLISH_REV = 31` + `applyRev31KrakowScript` — **podmienia**
  cały odcinek, jeśli w bibliotece siedzi jeszcze stara wersja (inna liczba ujęć lub
  inny tytuł). Reszta biblioteki, nagrania i notatki twórcy bez zmian; usunięcie
  odcinka przez twórcę (`mergedIds`) nadal jest respektowane.
- `scripts/test-krakow-episode.mjs` — 10 testów: 24 ujęcia w kolejności, obecność
  7a/7b, **test dosłownych cytatów** (24 frazy ze scenariusza + tytuł), obsada,
  tła, rekwizyty (w tym trąbka), ruch bębnów/odrzutowca/monety/pałąka, brak czarnych
  klatek w 16:9 i 9:16.
- `scripts/mma-motion-audit.mjs --episode=krakow` — kontrola 24 ujęć, momentów wejścia
  rekwizytów, giganta w 17 i obu Andrzejów w finale.

Weryfikacja: `npm run typecheck` czysto; `npm test` → **82/82**;
`node --test scripts/test-krakow-episode.mjs` → 10/10; `npm run audit:krakow` →
24 ujęcia × 2 formaty = **10 224 klatki, 0 martwych ujęć**; `npm run audit:mma` bez
regresji; `npx vite build` OK; `tmp/dbg-qa.mjs` → `auditEpisode` 0 błędów / 0 ostrzeżeń.

**Pułapka (nowa):** `propEnterAt` **włącza rekwizyt natychmiast** (nie animuje wejścia —
`isCastPresent` w `drawScene.ts:133`). To jest w porządku dla gagów „rzecz pojawia się
na słowo”, ale nie należy liczyć na płynne wchodzenie.

**Pułapka (nowa):** karta narratora na `closeup-center` przy dużej skali zasłania
postacie poboczne w 9:16 — w finale odcinka `speakerScale` zjechał do 0,68, dopiero
wtedy obaj Andrzejowie są widoczni w obu formatach.

**Pułapka (nowa):** `camera: 'static'` na krótkiej karcie narratora nie przechodzi
bramki martwych ujęć (`audit:krakow`) — trzeba `punch-zoom` i gęstszego kurzu.

**Pułapka (nowa):** postacie stojące „w górze” (LeBron na murze) muszą mieć realne
podłoże rysowane w warstwie za obsadą — inaczej lewitują. Stąd `drawGateBalcony`.

### 2026-12-11 (33) — runda QA wizualnej odcinka krakowskiego (24 ujęcia bez zmian tekstu)

Powód: właściciel obejrzał gotowy odcinek i przysłał listę wad do ujęć (plus cztery
zrzuty ekranu). Tekst i kolejność 24 ujęć **zostają dosłowne** — zmienia się tylko
obraz: skala, grunt, rekwizyty, animacje i warstwy.

- **Zdjęciowe rekwizyty.** Monety (2 zł, 50 gr, 5 zł) i „pół bułki z serem” to teraz
  prawdziwe zdjęcia z odciętym tłem: `public/assets/krakow/*.png` (skrypt obróbki:
  `tmp/make-props.mjs` — flood fill od krawędzi + dylatacja jasnych, mało nasyconych
  pikseli, potem crop i 512 px). W kodzie: `getKrakowPhoto` / `drawPhoto` /
  `preloadKrakowPhotos` w `monteCassino.ts`; gdy obrazek się nie wczyta, leci stara
  wersja wektorowa (eksport i audyty nie pokazują dziury). Skrypty node podają gotowe
  obrazki przez `setKrakowPhotoResolver` (w przeglądarce ładują się same).
- **Grunt i skala.** Tła mają realne linie gruntu: `room-kasyno-street` 0,845h,
  `room-kasyno` 0,78h, rynek 0,82h, klasztor 0,84h. Postacie stoją na nich (`y` =
  stopy), a nie „w powietrzu”. Jeden stosunek bohater↔automat w całym kasynie
  (automat `scale 0.94`, Andrzej `0.75`), Andrzej w scenie 2 ma 0,32 (niższy od
  drzwi kasyna), LeBron w 12/17 jest normalnym/olbrzymim człowiekiem, nie budynkiem.
- **Nowa animacja `motion: 'waddle'`** (`castMotionTransform` w `drawScene.ts`) —
  całe ciało kołysze się na boki; użyta w scenach 5, 15, 17.
- **Chwyt wajchy** (`drawLeverGrip`): ramię liczone z TEJ SAMEJ geometrii co wajcha
  (`pivot`, `armLen`, kąt z `drawSlotMachine`), więc dłoń siedzi na gałce przez całe
  szarpnięcie; wcześniej wajcha jechała w prawo, a Andrzej przechylał się w lewo.
- **Kamera zamiast skali.** W 7a automat stoi, a kadr najeżdża na bębny
  (dopisek `krakow-07a-cytryny` w `drawScene.ts`, zoom 1,62 na okno bębnów).
- **10 ekip w tle** (`drawCrewFleet`): busy 1/10…10/10 + ludzie w kamizelkach,
  rysowane w warstwie ZA obsadą (wcześniej 4 busy stały przed kadrem).
- **Nowy gag w 15** (`drawBelfryCollapse`): wieża hejnalisty łamie się, górna część
  odlatuje, hejnalista (osobna postać z kluczami) wypada z kadru.
- **Tło hejnału**: rząd trójkątów („zęby”) zastąpiony kamienicami z dachami i oknami.
- **Gołębie** (`drawPigeon`): korpus, głowa, dziób, oko, ogon, nogi, skrzydła w locie —
  wcześniej dwie kulki czytały się jak „małe domki”.
- **Broda LeBrona**: kształt zmieniony na półksiężyc na żuchwie + bokobrody + wąs,
  a usta rysowane kolorem twarzy (`mStroke = char.bodyColor`), nie bielą — biała
  kreska na czarnej brodzie czytała się jak wielki uśmiech.
- **Habit patrona**: jasny (`#fbfaf6`) z złotym sznurem i łańcuchem — kontrast do
  ciemnej skóry i do kremowego muru (wcześniej postać była jednym brązowym kleksem).
- **Scena 3** to zbliżenie przy kasynie: `drawPocketReveal` rysuje kieszeń, dłoń
  wchodzącą w spód i dwie prawdziwe monety (warstwa PRZED obsadą, bo inaczej dłoń
  znikała za bohaterem).
- **Scena 21**: Andrzej jest zmęczony (`emotion: 'tired'`), stoi i trzyma mosiężny
  uchwyt bramy (`drawGateGrip`), zamiast „latać” z rękami w górze.
- **Finał 23**: biedny Andrzej po LEWEJ, zastępca w garniturze po PRAWEJ + tabliczka
  „ZASTĘPCA” nad nim (`drawDeputyPlaque`, cx 0,7w).
- **Obecność obsady**: `isCastPresent` liczy się teraz do `dur` (mowa + pauza), a nie
  do końca mowy, i ma „ogon” 0,32 s dla postaci bez własnego `exitAt` — koniec
  znikania bohaterów przed cięciem.
- **Wydajność**: kurz/iskry rysowane w trzech wiązkach zamiast 18 osobnych filli;
  najcięższe w benchu headless są `18-patron` (~41 ms) i `23-final` (~18 ms) —
  w podglądzie tło jest cache'owane (`previewCache`), więc realny koszt to obsada.
- `App.tsx`: `CURRENT_POLISH_REV = 32` + `applyRev32KrakowQa` — podmienia odcinek
  w bibliotece tylko wtedy, gdy różni się od świeżej wersji (nagrania i cięcia
  twórcy zostają).
- `scripts/mma-motion-audit.mjs`: reguła dla 17 zmieniona na „gigant od pierwszej
  klatki, scale ≥ 1,2” (wcześniej wymagała wejścia w 3/4 ujęcia).
- `scripts/test-krakow-episode.mjs`: okno bębnów liczone z nowym najazdem kamery.

**Poprawka po obejrzeniu klatki (scena 3, „trzecia ręka”):** doklejona dłoń z
`drawPocketReveal` (warstwa scenografii, inny odcień skóry, wielkości połowy
bohatera) czytała się jak trzecia ręka zasłaniająca twarz, a monety — jak gąbki.
Teraz scenę trzyma **własna ręka bohatera**: `krakowPocketReach()` w `drawScene.ts`
podaje cel dłoni do `drawCharacter` (`handTargetOverride`), więc rysuje ją ta sama
funkcja co resztę ciała (do kieszeni → kopanie w kieszeni → monety w bok).
Kieszeń (mieszek + warga) i monety dorysowuje `drawKrakowPocketCoins()` PO
postaci — warga kieszeni leży na nadgarstku, więc ręka naprawdę „wchodzi”
do środka. Monety to zdjęcia rysowane **bez zgniatania** (`paintKrakowPhoto`,
szerokość ≈ 0,44 szerokości postaci), nie małe rozmazane placki.

**Pułapka (nowa):** `handTargetOverride` trzyma **prawą** rękę i liczy łokieć
`max(bark, cel) + 0,34*hw` — cel położony wyżej niż bark (np. „na wysokość
twarzy”) prowadzi rękaw przez twarz. Cele dla dłoni trzymaj na wysokości
bioder/brzucha i wysuwaj je w bok, nie przed mimikę.

**Pułapka (nowa):** warstwy `drawKrakowSetBack/Front` są rysowane w transformacji
kamery (`applyCamera(0.9 / 1.0)`), więc pozycje „na oko” w ułamkach `w/h` latają
razem z zoomem. Rękę/kiesięć/uchwyt trzeba liczyć z geometrii obiektu (jak
`drawLeverGrip`), a nie z osobnych stałych.

**Pułapka (nowa):** `image` w `@napi-rs/canvas` ładuje się asynchronicznie — skrypty
renderujące muszą podać gotowe obrazki przez `setKrakowPhotoResolver`, inaczej testy
widzą fallback wektorowy i „nie ma zdjęć w kadrze”.

Weryfikacja po tej rundzie: `npm run typecheck` czysto, `npm test` **82/82**,
`audit:krakow` i `audit:mma` bez błędów, `tmp/dbg-qa.mjs` 0 błędów / 0 ostrzeżeń,
`npx vite build` OK (ostrzeżenie tylko o rozmiarze chunku).

### 2026-12-11 (34) — monety zgodne z oryginałem, chwyt wajchy i ciągłość scen 6–7

Powód: właściciel zwrócił uwagę, że „2 zł i 50 gr nie wyglądają jak prawdziwe
polskie monety”, scena 6 wymaga naprawy, a w 7 Andrzej znika zamiast stać tam,
gdzie w 6.

- **Monety przepisane od zera** (`tmp/assets-src/coin-*‑v2.png` → `tmp/make-props.mjs`
  → `public/assets/krakow/`): 2 zł = **bimetal, złoty otok + srebrny rdzeń**
  („2 ZŁ”, „DWA ZŁOTE”, orzełek, 2023), 50 gr = **cała złota** („50 GROSZY”,
  orzełek), 5 zł = **srebrny otok + złoty rdzeń** („PIĘĆ ZŁOTYCH”, 2021).
  Poprzednie zdjęcia miały 50 gr w srebrze i 5 zł w całości złote — to była
  przyczyna „nie tak wyglądają”.
- **Wycinanie tła** (`make-props.mjs`): flood fill tylko bardzo jasnych pikseli
  (próg 38 zamiast 74) — wcześniejszy próg zjadał srebrny otok monety 5 zł
  („PIĘĆ ZŁOTYCH” było przezroczyste).
- **Scena 6**: ramię rysuje `drawCharacter` (`handTargetOverride` + nowy
  opcjonalny `elbow`), a `krakowLeverKnob()` w `monteCassino.ts` liczy gałkę
  z TEJ SAMEJ geometrii co `drawSlotMachine` (włącznie z podskokiem automatu).
  Pięść na gałce dorysowuje `drawLeverFist()` w warstwie scenografii — trafia
  dokładnie w koniec ramienia. Stary `drawLeverGrip` (osobne, szare ramię
  „robota”) usunięty.
- **Scena 7a**: Andrzej **zostaje w kadrze** — najazd kamery zmniejszony
  z 1,62 do 1,26 i przesunięty na 0,56 szerokości; na ekranie automatu świeci
  się „SPRÓBUJ PONOWNIE, FRAJERZE”. Błysk po przegranej skrócony z 0,18 do 0,05
  ujęcia i przygaszony (wcześniej zalewał pół sceny bielą), iskry krążą wokół
  ekranu, a nie po twarzy bohatera.
- **Scena 7b**: automat wraca na to samo miejsce co w 6/7a (`cx 0.52`), bohater
  na `x 0.72` — koniec „teleportacji”. Kadr żyje: `slow-zoom`, `motion: 'float'`,
  kurz w świetle lamp (audyt wyłapał 134 statyczne klatki).
- **Markiza automatu**: „7 7 7” zamiast „KASYNO” — nie powtarza neonu z tła.
- **9:16**: `krakowSlotLayout(w,h)` — w pionie automat schodzi na `cx 0.32`
  i maleje do 0,66, a bohater przesuwa się na 0,64, więc ekran z komunikatem
  i twarz bohatera mieszczą się obok siebie.

**Pułapka (nowa):** geometrię rekwizytu w warstwie scenografii (paralaksa 0,9)
trzeba przeliczyć na piksele kadru (`z = max(zoom, 1+(zoom-1)*0.9+0.025)`,
`cam*0.9`), zanim poda się ją jako cel dłoni w warstwie obsady (1,0) — inaczej
ręka „trafia” obok gałki o kilka–kilkanaście pikseli.

**Pułapka (nowa):** `handTargetOverride` domyślnie wygina łokieć
`max(bark, cel) + 0,34hw`; przy celu po lewej stronie ciała ramię okrąża twarz.
Podaj `elbow` (środek bark–dłoń + lekko w dół).

Weryfikacja: `npm run typecheck` czysto, `npm test` **82/82**, `audit:krakow`
24 ujęcia × 2 formaty bez martwych klatek, `audit:mma` bez regresji,
`tmp/dbg-qa.mjs` 0 błędów / 0 ostrzeżeń, `npx vite build` OK.

### 2026-12-11 (44) — LeBron: broda i żuchwa, wyższa sylwetka; moneta wpada do ust

Powód (właściciel): „lebronowi broda niemalże albo chyba nawet broda jest
połączona z oczami i okularami?”, „zrobisz żeby jego ostry genialny jawline
było widać nawet kiedy ma habit”, „zrobisz go trochę wyższego bo aktualnie jak
pokazujesz go jako większego (w tym też szerszego)”, „zabawnie by było jakby
by mu wpadła do ust”, „jak jest już w garniturze i z napisem zastępca to żeby
dalej się dławił tą monetą”, „naprawisz tło żeby było na odwrot”.

1. **Broda ≠ czarna plama z okularami.** Stara broda to był miękki półksiężyc
   plus bokobrody sięgające soczewek — po zmianie skali zlewała się z oczami
   i szkłami w jedną czarną masę. Teraz `beard` to JEDEN wielokąt oparty na
   żuchwie (`topW 0,3·faceW`, `jawW 0,46·faceW`, `chinW 0,2·faceW`,
   `jawTopY = max(16, mouthY-9)`, `jawCornerY = mouthY+18`,
   `chinY = mouthY+34`): wąs pod nosem, prosta do **kąta żuchwy**, potem prosta
   do **płaskiego podbródka**. Górna krawędź zawsze poniżej soczewek, więc
   między okiem a brodą zostaje pas skóry.
2. **Szkła brodatego są płytsze** (`gh 24 → 19`), bo przy 24 dolna krawędź
   soczewki (y ≈ +11) wchodziła w wąs.
3. **Żuchwa widoczna także w habicie.** Pod brodą rysowany jest delikatny
   cień szyi (`alpha 0,17` czarnego, trapez do `chinY+40`) — bez niego twarz
   i tors to jedna brązowa plama i „jawline” nie ma się o co oprzeć. Sam habit
   nie zasłania żuchwy: dolna krawędź kaptura to `+0,163 H`, a broda kończy
   się na `+34 px`.
4. **Wysoki, nie szerszy.** `KRAKOW_LEBRON` `1,14/1,16 → 1,06/1,34`,
   `KRAKOW_LEBRON_HABIT` `1,12/1,16 → 1,05/1,32` — wzrost tylko przez
   `heightScale` (podnoszenie `widthScale` czytało się jako „większy”, nie
   „wyższy”).
5. **S22: moneta WPADA do ust.** `drawCoinToss` mierzy teraz w usta Andrzeja
   (`0,336 w / 0,736 h`), a nie w pierś: `touchAt 0,64` (dotknięcie ust),
   `gulpAt 0,78` (znika w gardle). Moneta maleje w locie
   (`0,07u · (1-0,45·flight)`, więc przy ustach jest mniejsza od jamy ustnej)
   i gaśnie w `inside = (t-touchAt)/(gulpAt-touchAt)`. Ślad lotu kończy się
   przy ustach, w ustach mruga tylko drobny błysk (duże pierścienie zasłaniały
   całą jamę ustną).
6. **Dławienie do końca ujęcia** (nowy `drawCoinChoke`): moneta jako gulka
   w krtani (`0,016u`), krople potu na skroniach, kreski duszenia po bokach
   ust. W S22 gulka **zjeżdża** z ust do krtani (`slide` 0,09 t) — sam ruch
   czyta się jak „przełknął”, stojąca kulka wyglądała jak guzik na kołnierzu.
   W S23 (`krakow-23-final`) ta sama gulka siedzi na twarzy zastępcy
   (`0,832 w / 0,616 h`, `templeX 0,84 w`) — dusi się dalej.
7. **S23: tło na odwrót.** `drawSplitPanels` ma teraz ZIMNĄ mżawkę po LEWEJ
   (biedny Andrzej) i ZŁOTE promienie po PRAWEJ (zastępca w garniturze +
   tabliczka „ZASTĘPCA”); wcześniej deszcz padał nad zastępcą.

Weryfikacja: `npx tsc --noEmit` czysto, `npm test` **83/83**, `tmp/dbg-qa.mjs`
0/0 (24 sceny), `audit:krakow` 24 ujęcia bez martwych klatek, `audit:mma` bez
regresji, `npx vite build` OK. Kadry sprawdzone w 2× i 4×
(`tmp/dbg-render.mjs … --scale=2`, `tmp/crop.mjs`): S12 (broda bez habit),
S22 5,6/7,4/9,4 s (lot, wpada, dławi się), S23 3,11/6,2 s (gulka + zamienione
tło).

### 2026-12-11 (43) — przegląd odcinka krakowskiego w 16:9, runda poprawek

Po naprawie narzędzi (wpis 42) wróciłem do samego materiału: `npm run
preview:scenes` (24 ujęcia × 3 klatki, tylko 16:9) + każdy podejrzany kadr
w 2× (`tmp/dbg-render.mjs … --scale=2`, `tmp/crop.mjs`) i poprawki:

1. **S9 `krakow-09-wyjscie` — puszka wyjeżdżała za kadr.** `bgZoom 1,4`
   skaluje całą warstwę scenografii, więc lot `0,62 w` liczył się w
   jednostkach warstwy i wychodził `0,87` kadru. `drawCanFlight(...)` bierze
   teraz `zoom` i dzieli dystans przez `max(1, zoom)`. Sprawdzone na 0,6 /
   4,38 / 5,5 / 7,4 s — puszka leży na bruku w kadrze.
2. **S12 — „szary guz” pod czerwonym dywanem.** To był gołąb z tła
   (`drawRynek`), któremu krawędź dywanu ucinała głowę i dziób: wystawał sam
   tułów. Gołębie trzymają się teraz dolnego pasa bruku
   (`py = groundY + u*(0,075…0,145)`), więc żaden nie wchodzi w pas
   `0,84–0,88 h`, gdzie kładzione są płasko rekwizyty.
3. **Odrzutowiec — płat wchodził w bruk.** Po opuszczeniu podwozia skrzydło
   schodziło do `0,2 len`, czyli ~100 px **poniżej linii kół**; w S12 dywan
   leżący na ziemi przecinał je na pół i spod niego wystawał szaroniebieski
   placek. Teraz `drop = gearLift ? 0,105 : 0,2` — na ziemi płat kończy się
   dokładnie na linii kół. Gondola silnika rysuje się tylko w powietrzu, bo
   na ziemi (kadłub 15 px nad brukiem) wciśnięta między koła czytała się jak
   bak pod brzuchem. Dotyczy S10–S13 (wszystkie ujęcia z `gear: true`).
4. **S16 `zbroja` — „opony” zamiast naramienników.** Kontur 8 przy elipsie
   12×16 zjadał kształt i na ramionach zostawały czarne pierścienie z jasnym
   otworem; jasna „szyjka” rysowana po hełmie zasłaniała przyłbicę i wracała
   „ceglany” efekt. Naramienniki większe (16×20, kontur 5) + nit, rękawice
   22×22, szyjka **pod** hełmem, przyłbica jako ciemna maska z czerwonym
   wizjerem zamiast szarego prostokąta.
5. **S14 `hejnal` — gruz i kurz na twarzy hejnalisty.** Warstwa PRZED obsadą
   kładła mu na źrenice dwa klocki gruzu (środkowy pas `0,3–0,7 w` jest teraz
   wolny — gruz leci po bokach), kłęby kurzu miały twardą krawędź elipsy
   (teraz radialny gradient na `scale(1, 0,46)`, znika bez szwu), a prostokąt
   kurzu startował twardą linią na `0,6 h`, czyli w połowie twarzy (teraz od
   `0,52 h` i od `alpha 0`). Zęby gruzu niższe (`0,008–0,024 h` zamiast
   `0,012–0,042 h`) i sam stos o 1 pkt proc. niższy — nie sięga do ust.

Weryfikacja: `tsc` czysto, `npm test` **83/83**, `tmp/dbg-qa.mjs` 0/0,
`audit:krakow` 24 ujęcia (jeden format, bez martwych klatek), `audit:mma`
bez regresji, `npx vite build` OK.

### 2026-12-11 (42) — JEDEN format filmu: 16:9 (koniec z podwójnymi wersjami)

Powód (właściciel): „przecież ten film ma być robiony tylko w poziomie […]
jeżeli okazuje się, że każdy film jest robiony w 2 wersjach to napraw to, żeby
był w jednej konkretnej zawsze”.

**Co było naprawdę:** aplikacja od zawsze renderuje i eksportuje **jeden**
format — ten zapisany w `episode.aspectRatio` (`ExportModal` →
`createJob({ aspect: episode.aspectRatio })`, podgląd w `StudioTab` też).
Dwie wersje produkowały tylko narzędzia kontroli jakości: `audit:krakow`
i `audit:mma` renderowały każdy odcinek w 16:9 **i** 9:16, a `preview:scenes`
domyślnie robił arkusz 16:9, ale z flagą `--both` oba. Stąd wrażenie, że film
powstaje podwójnie.

**Co zmienione:**
- `scripts/mma-motion-audit.mjs`: lista audytów wynika teraz z
  `episode.aspectRatio` (`ASPECT_PRESETS`), a nie ze sztywnej pary formatów.
  `audit:krakow` i `audit:mma` renderują wyłącznie 16:9 (24 ujęcia, jeden
  katalog `horizontal/`, jeden `review.html`).
- `scripts/scene-preview.mjs`: domyślny format = format odcinka; `--vertical`
  i `--both` zostały jako świadome obejście do sprawdzania samego renderera.
- `scripts/test-krakow-episode.mjs`: test czarnych klatek leci w formacie
  odcinka, plus nowy test-pilnowacz: `episode.aspectRatio === '16:9'`
  („odcinek jest produkowany tylko w 16:9 — jedna wersja filmu”).

**Czego to nie rusza:** fabularne „party na TikToka” (`TikTokPartsPanel`,
`publishKit.createTikTokPartEpisode`) tworzą **osobne odcinki** w 9:16 — to
świadoma decyzja z panelu, nie druga wersja tego samego filmu. W kodzie
rysującym zostały gałęzie 9:16 (kamera, pasek w autobusie, gruz na wieży) —
są nieaktywne przy 16:9 i przydadzą się, gdyby ktoś ręcznie zrobił Shorta.

Weryfikacja: `tsc` czysto, `npm test` **83/83**, `audit:krakow` (tylko 16:9,
24 ujęcia, bez martwych klatek), `audit:mma` (tylko 16:9), `vite build` OK.

### 2026-12-11 (41e) — monety w kadrze w S8

- **S8**: przy `anchor: 'hand'` i `speakerScale 1,0` dłoń z monetami siedziała
  przy samej krawędzi, więc w pionie stos monet (2 zł + 50 gr) wychodził za
  kadr. `speakerScale` 1,0 → **0,86**, skala rekwizytu 1,25 → **1,0** — ręka
  cofa się do środka, monety są w całości widoczne w obu formatach.

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `dbg-qa` 0/0, `audit:krakow`
bez martwych klatek, `vite build` OK.

### 2026-12-11 (41d) — pion: kto jeszcze wypadał za krawędź

Powód: przy pionowym kadrze kamera robi `zoom *= 1,15` wokół środka, więc
postacie ustawione przy krawędziach (x < 0,25 albo x > 0,85) wypychało za ramę.

- **S11**: LeBron (klucze 0,17–0,20) tracił w pionie pół sylwetki → 0,26–0,29.
  W 16:9 stoi teraz tuż przy drzwiach samolotu, przy schodach.
- **S15**: hejnalista na łamanej wieży (0,90) był ucinany, zanim wieża zdążyła
  go zrzucić → 0,84 (+ przesunięte klucze upadku).
- **S13**: szef budowlańców 0,88 → 0,84 (patrz 41c).
- Sprawdzone i zostawione: budowlaniec wchodzący z lewej w S15 (wchodzi w kadr,
  więc ucięcie na starcie jest naturalne), a w S21/S22/S18/S23 postacie
  mieszczą się w pionie.

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `dbg-qa` 0/0, `audit:krakow`
24 ujęcia × 2 formaty bez martwych klatek, `audit:mma` bez regresji,
`vite build` OK.

### 2026-12-11 (41c) — pion: pusta góra kadru i ucięty budowlaniec

- **S17**: w 9:16 postacie stały w dolnej połowie, a górna połowa była pustym
  fioletem (kadr wyglądał jak urwany). Dodane `overlay: 'speed-lines'` —
  kreski ruchu wypełniają górę i dodają energii w obu formatach.
- **S13**: szef budowlańców przy `x 0,88` w pionie był ucinany w połowie
  sylwetki → **0,84** (w 16:9 nadal mieści się przy prawej krawędzi).

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `audit:krakow` i `audit:mma`
bez martwych klatek, `dbg-qa` 0/0, `vite build` OK.

### 2026-12-11 (41b) — pięciozłotówka wielkości monety i lot na pierś

- **S22**: moneta miała `u*0,15` (~58% wzrostu Andrzeja — czytała się jak
  medalion) i lądowała na jego czole, zasłaniając oko. Teraz `u*0,085`,
  a trasa kończy się na piersi (0,34 / 0,752) zamiast na twarzy (0,33 / 0,70).
- Test `kraków: rzut pięciozłotówką…` pilnował okna 0,38–0,66 — po zmianie
  trasy moneta wylatywała poza okno i test padał. Okno rozszerzone do
  0,38–0,79 z komentarzem, dlaczego (moneta jest teraz mniejsza i leci niżej).

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `audit:krakow` i `audit:mma`
bez martwych klatek, `vite build` OK.

### 2026-12-11 (41) — druga runda: ręka na wajsze, odrzutowiec, domknięcie kadru

Powód (właściciel): „jeśli dalej masz wątpliwości, dopracowuj wszystko tak, żeby
ciebie ani przede wszystkim widza nie bolało w oczy”.

- **S6 (wajcha)**: po zmniejszeniu automatu gałka odjechała w stronę bohatera
  i dłoń zatrzymywała się ~25 px przed nią (ramię dochodzi do granicy zasięgu),
  a po szarpnięciu wajcha chowała się ZA jego sylwetką. Teraz: `cx` automatu
  0,52 → **0,49** (16:9) i bohater 0,78 → **0,70** (klucze 0,695/0,698, tak samo
  w S7a/S7b — bez teleportacji). Wajcha stoi w luce między nimi i jest widoczna.
- **S10/S11/S12 (odrzutowiec)**: samolot nie miał **statecznika poziomego** ani
  porządnego skrzydła — mały, prawie biały trójkącik pod brzuchem czytał się jak
  pływak, więc kadłub wyglądał na łódź podwodną. Dodane: statecznik poziomy,
  skośne skrzydło z ciemniejszą krawędzią natarcia, gondola silnika z ciemnym
  wlotem.
- **S23 (finał)**: narrator w `closeup-center` ze skalą 0,6 siedział tak nisko,
  że napisy ucinały go na brodzie. `speakerScale` 0,6 → **0,78**.
- **S4 (bułka)**: w zbliżeniu `armPose 'point'` wyglądał jak czarna rura z białą
  kropką (ręka ucięta kadrem) → **'shrug'**, jak w S1.
- Narzędzia w `tmp/`: `dbg-render.mjs` dostał `--scale=2` (klatki 2× pod
  inspekcję detali) oraz nowy `tmp/crop.mjs` do wycinania i powiększania
  fragmentu. Dzięki nim sprawdziłem piksel po pikselu, czy dłoń dotyka gałki —
  wcześniejsze oceny „na oko” z pomniejszonych zrzutów były mylące.

**Pułapka:** ocena detalu na zrzucie 960×540 jest niewiarygodna (obraz jest
dodatkowo pomniejszany w podglądzie). Do takich rzeczy używaj `--scale=2` +
`crop.mjs`, inaczej „poprawia się” coś, co było w porządku.

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `dbg-qa` 0/0, `audit:krakow`
24 ujęcia × 2 formaty bez martwych klatek, `audit:mma` bez regresji,
`vite build` OK. Klatki sprawdzone: S4, S5, S6 (16:9 + pion, 2×), S7a, S7b,
S10, S11, S12, S13, S15, S23 (16:9 + pion), S14, S16, S20.

### 2026-12-11 (40) — skala bohatera w każdej scenie, Rynek w gruzach, żywy autobus

Powód (właściciel): „dalej dopracowuj każdą scenę i przede wszystkim skup się na
odpowiedniej wielkości postaci względem sceny i budynków”.

- **S2/S3 (kasyno)**: fasada dostała dwie kondygnacje okien z parapetami
  (wcześniej pusty pilaster i wielka ściana). Andrzej przy drzwiach wychodzi
  ~1,05 wysokości drzwi — postać wreszcie w skali budynku.
- **Jednoręki bandyta** (`krakowSlotLayout`): skala 0,94 → **0,80** (16:9) i
  0,78 → **0,70** (9:16). Automat był 1,35× wzrostu bohatera; teraz jest
  ~1,1× (jak prawdziwy automat ~1,8 m). Sprawdzone, że dłoń w S6 dalej trafia
  w gałkę, a S7a nie gubi bohatera.
- **S9**: `bgZoom 1,4` (drzwi i daszek w skali), bohater 0,78 → **0,66**,
  stopy 0,80 → **0,785**.
- **S14 (wieża hejnalisty)**, trzy błędy logiki naraz:
  - cegły parapetu 24 px → **7 px**: mur z „głazów” robił z hejnalisty olbrzyma;
  - **usunięte busy ekip** przyklejone do parapetu (auta wielkości człowieka
    na murze) — a napis mówi o Rynku w gruzach, nie o parking pod wieżą;
  - nowa warstwa `drawTowerRuin`: kurz + **morze gruzu**, które podnosi się
    z płyty Rynku i zasypuje kamienice (zostają dachy = „kupa gruzu”);
    w pionie podnosi się płycej (0,085 h vs 0,155 h) — inaczej zakopywało
    hejnalistę po szyję. Bohater 1,0 → 0,82, trąbka 1,35 → 1,12.
- **S20 (autobus)**: pasek do trzymania wydłużony tak, by uchwyt wypadał
  w dłoni (16:9 0,375 h / 9:16 0,47 h) — wcześniej „łapał” 50 px obok.
  Miasto za szybą: płaskie szare prostokąty → kamienice z dachami, kominami
  i oknami (`room-bus-morning` w `drawScene.ts`).
- **S19/S1**: kropelka potu `#2cd4ff`/`#38d9ff` → **#bfe9ff** (na turkusowym
  tle zostawał „pływający” kontur); S1 `armPose 'point'` → **'crossed'**, bo
  w zbliżeniu ramię kończyło się czarną rurą z białą kropką.
- **S3**: `punch-zoom` → `slow-zoom`. Punch zatrzymywał się po 0,24 s i przez
  ~100 klatek kadr stał — audyt ruchu zgłosił martwe ujęcie (nie był to skutek
  podniesienia kadru).
- **S16 (zbroja)**: stojak stał o 0,09 h NIŻEJ niż stopy ODLOTka, a zbroja
  była o 1/3 niższa od bohatera — teraz podstawa na tej samej linii (0,80 h),
  skala 1,5 → **1,8** (wzrost równy ODLOTkowi). Pióropusz zaczepiony niżej
  (-46 zamiast -58) — wisiał nad kopułą hełmu jak osobny liść.
- **S8 (honor)**: monety `anchor 'free'` → **'hand'**; komentarz w kodzie
  obiecywał dłoń, a rekwizyt wisiał metr od ręki.
- **S21/S22/S17 sprawdzone**: Andrzej niższy od wrót klasztoru (0,75×),
  LeBron 2× ODLOTka zgodnie z tekstem — bez zmian.
- **Kadr 16:9** podniesiony o `0,028 h` dla scen krakowskich: stopy bohaterów
  leżały dokładnie na linii napisów i postacie wyglądały na ucięte w łydkach.

Weryfikacja: `tsc` czysto, `npm test` **82/82**, `dbg-qa` 0 błędów / 0 ostrzeżeń,
`audit:krakow` 24 ujęcia × 2 formaty bez martwych klatek, `audit:mma` bez
regresji, `vite build` OK. Klatki sprawdzone w pełnej rozdzielczości
(S1, S2, S3, S5, S6, S7a, S9, S14 ×2 formaty, S19, S20 ×2 formaty).

### 2026-12-11 (39) — S6 bez trzęsienia i z ironiczną miną, S7a nie wyrzuca bohatera z kadru

Powód (właściciel): „w 6 jest już w miarę okej, ale nie musi się tak wszystko
trząść ani on nie musi być zły bo dopiero gra; a w 7 on po prostu znika, ma być
w tym samym miejscu co w poprzedniej scenie”.

- **S6**: `emotion` `angry → ironic` (jeszcze wierzy w wygraną — mina
  „wiem, że wygram”), kamera `shake → micro-shake` (automat i tak podskakuje
  na szarpnięciu; trzęsienie całego kadru było zbędne).
- **S7a**: bohater znikał, bo własny push-in tej sceny (0,26 zoomu, focus 0,56)
  wypychał go za prawą krawędź. Pchnięcie zmniejszone do **0,11** i wyśrodkowane
  (`focus 0,5`) — Andrzej stoi w tym samym miejscu co w S6 (`x 0,78`) i jest
  w kadrze do końca ujęcia (sprawdzone w 16:9 i 9:16).
- S7b bez zmian: ta sama pozycja, cała sylwetka w kadrze.
- Weryfikacja: `tsc` czysto, `npm test` 82/82, `audit:krakow` 0 martwych,
  `audit:mma` bez regresji, `dbg-qa` 0/0, `vite build` OK.

### 2026-12-11 (38) — przegląd klatka po klatce: podwozie samolotów, dywan, busy, plan, wrota

Powód: „dalej jest wiele błędów, oglądaj te sceny wszystkie po kolei dokładnie”.
Tym razem każda klatka oglądana w pełnej rozdzielczości (960×540), nie na
arkuszu kontaktowym.

- **S10/S11/S12/S13 — samolot**: `drawJet` dostał `gear`. Kadłub podnosi się
  o wysokość goleni, a koła stoją na bruku Rynku (`baseY = 0,82`, wcześniej
  0,74/0,84 → samolot albo wisiał 40 px nad płytą, albo był w nią wkopany).
  Trzy koła: dwa główne + przednie.
- **S10 — gołębie**: były rysowane w warstwie PRZED scenografią, więc siedziały
  na kadłubie jak naklejki. Przeniesione za samolot.
- **S11**: LeBron stał przed kadłubem, obok drzwi (po poprawce pionu z 9:16
  przesunął się w prawo). Wrócił na schody pod drzwiami (`x 0,17–0,20`).
- **S12 — czerwony dywan**: był klinem „do kamery”, zaczynał się 100 px obok
  drzwi i chował pod napisami. Teraz płaski pas z perspektywą od drzwi
  (`x 0,19`) do stóp LeBrona (`x 0,76`), ze złotymi lamówkami i bieżnikiem.
- **S13 — busy ekip**: miały ~47 px i wyglądały jak zabawki obok 330-px LeBrona
  (skala `u/540·0,28`). Teraz `w/960·(0,58/0,45)` → ~100 px, dwie linie na bruku.
- **S15 — plany architektoniczne**: sticker wisiał 55 px nad dłonią LeBrona;
  opuszczony na `y 0,66`, dolny róg dotyka dłoni.
- **S21/S22 — wrota klasztoru**: były płaskim brązowym łukiem. Teraz skrzydła
  z desek, dwie żelazne sztaby z ćwiekami, kamienny portal, cień w głębi
  i ciepłe światło w szparze.
- Weryfikacja: `tsc` czysto, `npm test` 82/82, `audit:krakow` 0 martwych,
  `audit:mma` bez regresji, `dbg-qa` 0/0, `vite build` OK.

### 2026-12-11 (37) — zbliżenie scenografii (S3), koniec „drugiej ręki” (S6), wajcha na wysokości dłoni

Powód (właściciel): „3 — andrzej znowu jest wielkości budynku zamiast kamera
przybliżona; 6 — jest druga ręka w powietrzu”.

- **Nowe pole sceny `bgZoom`** (+ plumb w `drawBackground`, `drawBackgroundCached`,
  `drawKrakowBackground`, warstwy setu). Skaluje TYLKO scenografię wokół dolnej
  krawędzi kadru, więc horyzont zostaje na miejscu, budynek rośnie, a postać nie
  zmienia rozmiaru. Cache tła dostał `z…` w kluczu, żeby zbliżenie nie
  przeciekało do innych ujęć z tym samym tłem.
- **S3**: `bgZoom 1,5`, Andrzej `0,62` na `y 0,767` — wreszcie „kamera bliżej”,
  a nie wielkolud przy kamienicy. Monety i kieszeń dalej rysuje `drawCharacter`
  (jedna ręka).
- **S6 — druga ręka**: usunięta funkcja `drawLeverFist`, która doklejała do
  gałki dłoń w innym odcieniu skóry ( ręka bohatera jest rysowana przez
  `handTargetOverride`). Zostało to, co ginęło: **gałka była pod jego ciałem**
  (check sondą pikseli + krzyżykiem na klatce), więc ręka „chwytała nic”.
  - zawias wajchy `ch*0,46 → ch*0,24`, ramię `ch*0,20 → ch*0,12`
    (w `drawSlotMachine` i `krakowLeverKnob` — jedna geometria),
  - Andrzej w S6/7a/7b przesunięty `0,72 → 0,78`, skala `0,8 → 0,9` (S5: `0,75 → 0,9`),
    żeby gałka wychodziła obok jego sylwetki, na wysokości barku.
- Sprawdzone przy okazji i **nie** wymagało zmian: S9 (puszka HARNAŚ leci po
  kopnięciu z cieniem i iskrami — czyta się poprawnie w pełnej rozdzielczości).
- Weryfikacja: `tsc` czysto, `npm test` 82/82, `audit:krakow` 0 martwych,
  `audit:mma` bez regresji, `dbg-qa` 0/0, `vite build` OK.

### 2026-12-11 (36) — druga runda po arkuszach: 9:16, samoloty, balkon, zbroja

Powód: „dalej jest wiele błędów wizualnych”. Tym razem przegląd wszystkich
12 arkuszy (6 × 16:9 i 6 × 9:16) klatka po klatce, w pełnej rozdzielczości.

- **9:16 — kamera krakowska**: `zoom *= 1,15`, `camY -= 0,045h` dla scen bez
  `closeup-*`; automat slotu w pionie `{cx 0,42, baseY 0,86, scale 0,78}`,
  para `putX = w*0,7`. Bohater i maszyna mieszczą się w kadrze razem z napisami
  (1,28 przesuwało neon KASYNO za krawędź — sprawdzone sondą pikseli).
- **9:16 — samoloty**: `drawJet` dostaje limit długości `min(u*0,62*scale, w*0,64)`
  i wciąganie środka do kadru. W pionie `u = szerokość`, więc kadłub w skali 1,7
  zajmował 105% szerokości i czytał się jako biała belka. Teraz widać okna,
  kokpit i skrzydło.
- **Balkon (S21–S22)**: płyta grubsza, wsporniki łukowe, tralki na skrzydłach
  i wnęka drzwi z ciepłym światłem w elewacji. Wcześniej płyta była cienką
  „deską” przyklejoną do gołej ściany.
- **Elewacja klasztoru**: spoiny kamienne + drugi rząd okien po bokach bramy
  (górny rząd chował się za balkonem, ściana była prawie biała).
- **S23**: `ZASTĘPCA` wisiała na przerywanej kresce urywającej się w powietrzu —
  teraz tabliczka wisi na pręcie z góry kadru; postacie rozsunięte
  (0,16 / 0,5 / 0,84, skala 0,68 i 0,6) zamiast ściśniętej trójki.
- **S8**: monety wisiały metr od ręki i nachodziły na twarz — przeniesione
  w puste pole (0,2 / 0,46).
- **S16**: zbroja przy `closeup-center` nie miała gdzie stanąć w pionie
  (ucinana krawędzią, lądowała na twarzy). Scena przestawiona na `left` + zbroja
  jako rekwizyt na podłodze (0,72 / 0,72 / 1,5). Czyta się jak rycerz w świetle
  lamp LED, a nie jak tarcza.
- **S11**: LeBron stał na krawędzi kadru w pionie — klucze +0,07 w prawo.
- **speed-lines**: alfa 0,38 → 0,29 i promień wewnętrzny 0,37 → 0,47·min;
  kreski wyglądały jak rysy na obiektywie przecinające twarz.
- Weryfikacja: `tsc` czysto, `npm test` **82/82**, `audit:krakow` 0/48 martwych,
  `audit:mma` bez regresji, `dbg-qa` 0 błędów / 0 ostrzeżeń, `vite build` OK.
  Arkusze: `npm run preview:scenes -- --both`.

### 2026-12-11 (35) — podgląd CAŁEGO odcinka + poprawki z arkuszy kontaktowych

Powód: „jest jeszcze dużo takich błędów, nie mógłbyś zrobić kodu, żebyś mógł
wizualnie zobaczyć każdą scenę?” — audyt liczy piksele, ale nie widzi, że ręka
nie trzyma wajchy albo że bohater jest mniejszy od drzwi.

- **Nowe narzędzie `scripts/scene-preview.mjs`** (`npm run preview:scenes`):
  renderuje KAŻDE ujęcie odcinka w 3 momentach (14% / 48% / 82% długości),
  składa arkusze kontaktowe (4 ujęcia × 3 klatki) i pisze galerię
  `tmp/scene-preview/index.html`. Opcje: `--vertical`, `--both`, `--only=<id>`,
  `--frames=N`. Wszystko w jednym bundlu esbuild — cały odcinek w ~6 s.
- Poprawki znalezione wzrokiem (same arkusze, bez zgłoszeń właściciela):
  - **S2**: Andrzej był mikroskopijny przy kasynie (0,32 → 0,44).
  - **S5**: szedł W automat i zasłaniał go — teraz zatrzymuje się OBOK (`x 0,76`).
  - **S9**: był ucięty lewą krawędzią — klucze przesunięte o +0,12.
  - **S10/S11/S12**: kadłub samolotu był niższy od człowieka; skala 1,7×
    (`len = u*0,62*scale`), LeBron 0,5–0,56 i stoi przy schodach (S11).
  - **S12**: czerwony dywan był klinem „zjeżdżalnią” z jego stóp → wąski chodnik
    od drzwi samolotu.
  - **S17**: gigant ucinany czubkiem głowy (1,25 → 1,1); próg w
    `mma-motion-audit.mjs` zmieniony na `scale >= 1,05`.
- Weryfikacja: typecheck czysto, `npm test` **82/82**, `audit:krakow` bez
  martwych klatek (0/48), `audit:mma` bez regresji, `dbg-qa` 0/0,
  `vite build` OK.

**Jak z tego korzystać:** po każdej zmianie w scenach odpal
`npm run preview:scenes -- --both` i przejrzyj arkusze — to najszybszy sposób
wyłapania „bohater za mały / zasłania rekwizyt / ucięty krawędzią”.

## 6. DOSTĘPY (bez sekretów w tym pliku!)
- GitHub: `rejson59/ODLOTek-studio` (repo prywatne, branch `main`).
- Vercel: projekt `odlotek` — dostęp przez connector (lista projektów/deployów/env).
- Supabase: projekt `hzbqzfimtroixnldzjeq` — dostęp przez connector (SQL, migracje).
- **Nigdy nie zapisuj wartości sekretów** (hasła, klucze, tokeny) w repo ani w tym pliku.
