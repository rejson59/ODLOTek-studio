# Zwiastun: rzeczywisty podgląd zamiast samej karty

Naprawa uwagi właściciela, że pododcinek nie pozwala nic obejrzeć. Branch arena/4596e832-odlotek-studio, baza 1c234747.

## Zakres
Karta Zwiastun pod Monte zawiera canvas9:16, Play/Pauza, przewijanie, reset i zegar. Podgląd powstaje bez eksportowania MP4. Wspólna fabryka createMonteTrailerPreview w videoExporter używa istniejącego drawAtSegment/buildTimelineSpans/paintPortraitTrailer: te same sceny, intro, przejścia, oryginalny16:9 na ruchomym rozmytym tle i plansza końcowa2,6s. Nie dodano alternatywnego montażu.

Przetwarzanie oryginalnych audioId, przycięć i efektów przez resolveSceneAudio; ten sam mixFullEpisodeAudio i podkład. Podgląd24000Hz mono dla pamięci, eksport nadal48000Hz stereo. Zegar animacji korzysta z AudioContext.currentTime, usta z tej samej obwiedni co eksport. Brak nagrań nie blokuje oglądania — brakujące kwestie są nieme i wymienione w ostrzeżeniu, bez sztucznego głosu. Eksport nadal wymaga wszystkich prawdziwych nagrań i max180s. Nie zmieniono scen/tekstu/audio/danych ani opublikowanych odcinków. Bez SQL, MP4 ani zapisu zmodyfikowanego materiału.

Skróty edytora źródłowego (Space/R/strzałki/undo) wyłączone przy otwartej karcie zwiastuna, żeby nie uruchamiać drugiego odtwarzania ani zmiany scen pod dialogiem. Pauza przy otwarciu eksportu i ukryciu karty przeglądarki, stop/disconnect i anulowanie RAF po zamknięciu. AbortSignal i generacja odtwarzania odrzucają spóźnione wyniki asynchroniczne. Przewijanie celowo pauzuje. Ponowienie przygotowania po błędzie.

## Testy
128 testów, typecheck/build/diff-check PASS. Nowe testy fabryki na kontrolowanych zależnościach: zakres bez scen po pytaniu o Andrzeja, intro, audio silent bez demo, obwiednia i rzeczywiste czasy, compositor9:16, CTA tylko na końcu, abort, nienaruszone źródło i dostępność kontrolek SSR.

Rzeczywisty Chromium/Puppeteer lokalnie (npm-packaged Chromium z bibliotekami AL2023, bez zmiany systemu):
- desktop1440×1000: załadowanie playera, Play/Pauza, zmiana klatek canvas, nieruchomy zegar po pauzie, przewijanie do CTA, reset, pauza po otwarciu eksportu;
- mobile390×844: wybór zwiastuna pod odcinkiem, odtwarzanie, brak poziomego overflow, zamknięcie, brak pageerror;
- rzeczywista ścieżka IndexedDB/WebAudio: lokalny syntetyczny ton1s jako fixture (nie nagranie użytkownika), dekodowanie/efekty/miks dają niezerowy PCM i usuwają scenę1 z listy brakujących. Fixture usunięta, epizod zmieniony tylko w pamięci testu, bez zapisu do danych produkcyjnych.

Skrypt manualny: scripts/qa-monte-trailer-preview-browser.mjs (instrukcje na początku). Testowane bez chmury i bez prawdziwych nagrań użytkownika. Nie deklarujemy odsłuchu jego głosu ani końcowego MP4. Pierwsza próba kliknięcia była blokowana onboardingiem w świeżej przeglądarce; fixture oznacza tutorial jako obejrzany. Zmiana networkidle na DOMContentLoaded + jawne oczekiwanie kontrolek ominęła wiszące żądania fontów. Końcowy pełny przebieg PASS.

Dowody obejrzane lokalnie: images/monte-trailer-player-mobile.png i images/monte-trailer-player-ending.png. Screenshoty pokazują ostrzeżenie o brakach audio w czystej przeglądarce. W docelowym profilu korzysta z istniejących nagrań użytkownika.
