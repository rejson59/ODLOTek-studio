# Zwiastuny bez intro/outro

Branch arena/4e0ab3ad-odlotek-studio, baza ec20c39e. Najnowsze polecenie właściciela zastępuje wcześniejsze ustalenie o reklamowej planszy końcowej.

- prepareMonteTrailer jawnie wyłącza includeIntro i includeOutro niezależnie od ustawień filmu źródłowego.
- Eksport Monte nie dodaje już partOverlay.ytPromoOutro. Podgląd miksuje zero sekund intro i outro, startuje od sceny1 i kończy na ostatniej scenie fragmentu, bez2,6s CTA. Wspólny compositor nie rysuje już planszy reklamowej również dla starej flagi ending. Zaktualizowano zegar/estymację i opisy w obu miejscach eksportu.
- Ogólny kreator zwiastunów TeaserMakerPanel również nie eksportuje ytPromoOutro; usunięto ustawienia i podgląd karty końcowej. Szacowanie czasu oraz pusta sugestia nie doliczają nieistniejącej planszy. Hasło YT pozostaje metadanymi do opisu publikacji, a opcjonalna belka podczas scen nie jest osobną planszą. Wewnętrzny opcjonalny rewind pozostaje bez zmian.
- Pełne odcinki, zwykłe shorty/partsy, ich intro/outro i opublikowane materiały bez zmian. Nie usuwano scen/nagrań ani pauz z wycinka i nie zapisywano ustawień zwiastuna do źródła. Bez SQL i bez wygenerowanego MP4.

## Weryfikacja
129 testów, typecheck/build/diff-check PASS. Fabryka na fixture potwierdza pierwszą scenę w0s, ostatnią scenę na końcu, długość równą sumie scen, brak intro i tekstów CTA. Recepta eksportu i ogólny teaser bez override planszy końcowej. prepareMonteTrailer sprawdzony pod kątem braku mutacji źródła.366 opublikowanych klatek Spider/Sushi identycznych z bazą.

Rzeczywisty Chromium desktop/mobile przez scripts/qa-monte-trailer-preview-browser.mjs PASS: play/pause, animacja, suwak do ostatniej sceny, reset, pauza przy eksporcie, mobilny wybór i zamknięcie, zero pageerror. Ścieżka IndexedDB/WebAudio potwierdzona lokalnym syntetycznym tonem, nie nagraniem użytkownika. W czystym profilu bez audio podgląd jest jawnie niemy. Obejrzane screenshoty images/trailer-no-intro-start.png i images/trailer-no-outro-end.png pokazują scenę zamiast logo na starcie i scenę zamiast reklamy na końcu. Zegar skrócił się z2:19 do2:15 w tym profilu (usunięte1,6s intro+2,6s CTA). Bez deklaracji odsłuchu głosu użytkownika lub końcowego MP4. Istniejące ostrzeżenie chunków w buildzie.
