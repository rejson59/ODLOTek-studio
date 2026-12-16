# Spokojna zakładka Miniatury

Zlecenie właściciela: usunąć bałagan i narzucającą się liczbę propozycji. Branch arena/d24f0908-odlotek-studio, baza869d6a8d.

## Efekt
- Tylko trzy gotowe okładki Monte: Film16:9, Zwiastun poziomy16:9, Zwiastun pionowy9:16. Po jednej dla każdego zastosowania, bez generowania kolejnych podobnych wariantów.
- Jeden podgląd wybranej okładki i jeden przycisk pobierania. Zamiast sześciu kart, sześciu żółtych przycisków, powielonego dużego podglądu oraz edytora na tym samym ekranie — trzy spokojne selektory i jeden obraz. Poprawna proporcja pionu; download zmienia się wraz z wyborem.
- Własny edytor dostępny świadomie pod „Edytor własny”, z powrotem do gotowych okładek. Nie widać go równolegle. Zachowany zamontowany canvas, wartości i callbacki; wybór gotowej okładki nie modyfikuje configu. Zmiana odcinka przywraca domyślny tryb galerii dla Monte.
- Test A/B i szablony startowe są domyślnie zwiniętymi, opcjonalnymi sekcjami także w pozostałych edytorach. Nic nie zostało skasowane z narzędzi ani zapisanych projektów.
- Stare monte1/2/3 i ich generator pozostają w repo/deliverables, ale nie w aktywnej galerii. Bez archiwalnego śmietnika w UI. Nie ruszano tekstu filmu, jego tytułu, scen, nagrań, renderera ani miniatur na YouTube. Bez SQL.

## Kontrola
128 testów/typecheck/build/diff-check PASS; 366 klatek opublikowanych Spider/Sushi identycznych z bazą. Test galerii sprawdza dokładnie3 wybory,1 obraz,1 link pobierania, rozdzielczości, limit2MB i identyczność gotowych JPG z deliverables. Edytor opt-in i opcjonalne sekcje sprawdzone w integracji źródła.

Rzeczywisty Chromium/Puppeteer desktop1440×1000 i mobile390×844: wybór zakładki, domyślny brak edytora, trzy selektory/jeden obraz/jeden download, wybór pionu i poprawnego pliku, przejście do własnego edytora (canvas widoczny, A/B i szablony zamknięte), powrót do galerii, brak pageerror. Screenshoty obejrzane: images/thumbnail-clean-desktop.png, images/thumbnail-clean-mobile.png. Nie testowano zapisu na YouTube (nie jest wykonywany). Zakładka mieści się w szerokości telefonu; globalny istniejący pasek przypomnienia TikTok ma niezależny overflow — nie był przebudowywany w tym zadaniu. Build zachowuje ostrzeżenie wielkości chunków.
