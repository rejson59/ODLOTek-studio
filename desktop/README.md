# ODLOTek Studio — aplikacja desktopowa

Pobierasz **raz**, a studio w środku aktualizuje się samo. Nie ma już terminala,
`npm run dev:live` ani wpisywania adresów w przeglądarce: jest ikona na pulpicie,
własne okno i pasek zadań.

## Co dostajesz

- `ODLOTek-Studio-Setup-<wersja>.exe` → **uruchom i gotowe**: instaluje się w jedno
  kliknięcie dla Twojego użytkownika (bez uprawnień administratora), dodaje skrót
  w **menu Start** i na pulpicie oraz wpis w „Dodaj/usuń programy”.
- Ponowne uruchomienie nowszego `Setup.exe` **samo nadpisuje** poprzednią wersję —
  nie trzeba nic rozpakowywać ani szukać folderu.
- Zapasowo w Release leży też ZIP (wersja przenośna, bez instalacji).
- Okno **porównuje wersje** przy każdym starcie: wbudowaną (z dnia pobrania) i tę
  na produkcji, po czym otwiera **nowszą**. Nie musisz więc pobierać nowego `.exe`,
  żeby zobaczyć nowe studio — a jeśli deploy się nie uda, aplikacja i tak pokaże
  najnowszy kod, zamiast starego interfejsu.
- Gdy nie ma internetu, aplikacja przełącza się na **wbudowaną kopię** studia
  (wersja z dnia pobrania aplikacji) — można nagrywać dalej. `F9` wraca do online.
- Dane, nagrania i sesja logowania są te same co w przeglądarce (Supabase).

## Dopracowane szczegóły

- **Splash** — po kliknięciu ikony od razu widać logo i „Ładowanie studia…”, a nie puste okno.
- **Mikrofon** — uprawnienia `media`/`audioCapture` przyznane tylko zaufanym adresom studia,
  więc nagrywanie głosu działa od razu (bez pytania za każdym razem).
- **Pobierane pliki** (np. wyeksportowane nagranie) lądują w `Pobrane` z powiadomieniem;
  duplikaty dostają ` (1)`, ` (2)` zamiast nadpisywać.
- **Ekran nie gaśnie** przy nagrywaniu (`Widok → Nie wygaszaj ekranu`, domyślnie włączone).
- **Timery nie zwalniają w tle** (`backgroundThrottling: false`) — animacje i odtwarzanie
  trzymają tempo, nawet gdy okno straci focus.
- **Odzyskiwanie po crashu** renderera — okno samo wraca do studia zamiast wisieć martwe.
- **Menu (Alt)** po polsku: Plik / Widok / Pomoc, z „O aplikacji…” (wersja, źródło, produkcja).
- **Zoom i pozycja okna** są pamiętane między uruchomieniami.

## Skróty

| Skrót | Działanie |
| --- | --- |
| `F5` / `Ctrl+R` | odśwież studio (pobierz najnowszą wersję) |
| `F8` | wymuś wersję offline (bez internetu) |
| `F9` | wróć do wersji online |
| `F11` | pełny ekran |
| `F12` | narzędzia deweloperskie |

## Masz starszą wersję? Dwa kliknięcia

1. W aplikacji: *Pomoc → Sprawdź nową wersję aplikacji* (albo link do Releases).
2. Pobierz `ODLOTek-Studio-Setup-<wersja>.exe` i uruchom — instalator sam zamknie
   starą wersję, nadpisze pliki, odświeży skróty w menu Start i na pulpicie.

Co zostaje bez zmian: logowanie, dane, nagrania (Supabase), rozmiar okna i zoom
(`%APPDATA%\ODLOTek Studio`).

Masz zainstalowaną wersję przenośną (ZIP z wcześniejszych buildów)? Odinstaluj ją
w myślach — wystarczy usunąć stary folder po zainstalowaniu nowej wersji.

**Kiedy to jest potrzebne:** tylko gdy zmienia się sama powłoka — okno, ikona, menu,
skróty. Zmiany w studiu (interfejs, reżyseria, oś czasu) przychodzą **same**, bez
pobierania czegokolwiek — aplikacja porównuje wersje przy każdym starcie.

## Skąd pobrać / jak zbudować nową wersję

**Ty:** GitHub → zakładka **Releases** → `desktop-latest` → `ODLOTek-Studio-Setup-<wersja>.exe`.

**Nowy build (po zmianie samej powłoki, np. ikony/okna):** GitHub → **Actions** →
„Desktop — ODLOTek Studio (.exe)” → *Run workflow*. Po ~5 min nowy instalator leży
w Releases. Zmiany w samym studiu (React) **nie wymagają** nowego builda — wystarczy
deploy strony.

**Lokalnie (na Windowsie z Node 22):**

```bash
npm ci
npm run desktop:icon     # desktop/icon.ico z logo
npm run desktop:build    # → desktop-release/ODLOTek-Studio-Setup-<wersja>.exe
```

Na Linuksie/macOS do testów: `npm run desktop:build -- --linux` / `-- --mac`.

## Jak to działa w środku

- `main.cjs` — okno Electrona (bez menu, własna ikona, jedna instancja, zapamiętuje
  pozycję i rozmiar). Domyślnie ładuje produkcję; przy błędzie sieci wraca do offline.
- `server.cjs` — czysty Node: serwuje wbudowaną kopię studia i proxuje `/api/*` do
  produkcji (zdejmuje `Secure` z ciasteczka sesji, żeby logowanie działało).
- `scripts/build-desktop.mjs` — `vite build` → `electron-builder` → instalator NSIS.
- `desktop/builder.config.cjs` — konfiguracja instalatora (one-click, bez admina,
  skróty Start/pulpit, `deleteAppDataOnUninstall: false`).
- `scripts/make-desktop-icon.mjs` — `public/icon-512.png` → `desktop/icon.ico`.

Test serwera bez Electrona: `ODLOTEK_DIST_DIR=./dist node desktop/server.cjs 5199`.

## Aktualizacje

- **Studio w środku aktualizuje się samo.** Przy starcie, co 15 minut i po powrocie
  do okna aplikacja porównuje pieczątkę buildu z produkcją i wczytuje nowszy kod
  (menu: *Plik → Sprawdź aktualizację studia teraz*, ręcznie F5 / F8 / F9).
- **Instalator** potrzebny jest tylko wtedy, gdy zmienia się powłoka (okno, menu,
  ikona, skróty). Setup.exe z tego samego `appId` (`pl.odlotek.studio`) podmienia
  starą wersję w miejscu: `installer.nsh` zamyka działającą aplikację, NSIS
  nadpisuje pliki, a dane w `%APPDATA%\ODLOTek Studio` zostają.
- **Powiadomienie o nowym instalatorze**: `public/desktop-version.json` na
  produkcji (`{ "version": "1.3.0", "url": "…" }`) — po starcie i przy każdym
  ręcznym sprawdzeniu aplikacja czyta manifest i pokazuje powiadomienie **raz na
  wersję** (lista `announcedShellVersions` w `ui-state.json`), żeby nie męczyć
  tym samym komunikatem.
- **Przycisk „Aktualizacje” w studiu** (nagłówek, obok zapisu w chmurze) —
  pokazuje się tylko w aplikacji. Stan (`Aktualne` / `Nowa 1.4.0` / `Sprawdzam…` /
  `Bez sieci`), przycisk „Pobierz instalator”, „Sprawdź teraz”, „Odśwież studio”
  i sterowanie rozmiarem interfejsu. W przeglądarce komponent nie renderuje nic.
- **Mostek** `desktop/preload.cjs` → `window.odlotekDesktop`: `status()`,
  `check()`, `openInstaller(url)`, `reloadStudio()`, `zoom('in'|'out'|'reset')`,
  `onStatus(cb)`. Renderer ma `contextIsolation: true` i nie widzi Node —
  instalator otwiera wyłącznie adres z `github.com/rejson59/ODLOTek-studio/releases/`
  (walidacja w `main.cjs`).
- **Zoom (wygodne dla oczu)**: Ctrl + / Ctrl − / Ctrl 0, menu *Widok*, przycisk
  w studiu. Zakres 60–200%, krok 10%, zapisywany w `ui-state.json` i nakładany po
  każdym wczytaniu strony.
