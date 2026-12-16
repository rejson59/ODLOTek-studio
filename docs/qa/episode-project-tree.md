# Odcinki jako projekty z materiałami podrzędnymi

Branch arena/e9adda84-odlotek-studio, na prośbę właściciela po odłożeniu dyskusji o miniaturach.

## Efekt
- Panel Odcinki w studio: rozwijane gałęzie z chevronem, wcięciem i linią prowadzącą, filmem głównym oraz powiązanymi shortami.
- Monte ma widoczny pododcinek „Zwiastun 9:16”. Kliknięcie otwiera kartę z opisem kompozycji, źródłem, listą scen i bezpośrednim eksportem zwiastuna. Kliknięcie sceny przełącza źródłowy odcinek i właściwą scenę w edytorze (nie udaje odtwarzania całego zwiastuna).
- Eksport z karty ma osobny tryb: nie może przypadkiem wyrenderować pełnego filmu; bez wyboru dowolnego zakresu i bez głosu demo. Używa istniejącego pipeline Monte, wymaga realnych nagrań i limitu180s. Nie powstaje MP4 bez uruchomienia eksportu na urządzeniu z nagraniami.
- „Dodaj short / wycinek” otwiera istniejący edytor zakresu z włączonym zakresem; przycisk „Zapisz jako Shorta 9:16” tworzy zwykły edytowalny klip ze stałym parentEpisodeId i derivativeKind. Nowy klip nie dziedziczy published z rodzica.
- Ta sama gałąź na desktopie i w mobilnym wyborze odcinka. Wyszukanie tytułu dziecka pokazuje rodzica. Stare klipy bez jawnego powiązania nie są automatycznie przypisywane na podstawie nazw. Brak rodzica, pętla lub nieprawidłowe zagnieżdżenie nie ukrywają odcinka.

## Zakres danych i ograniczenia
Zwiastun Monte jest receptą korzystającą z aktualnego źródła, nie duplikatem scen/nagrań. Dodane pola modelu przechodzą przez istniejący zapis JSON/synchronizację; bez SQL/migracji i bez zmian istniejących scen. Nowe shorty pozostają kopiami edytowalnymi ze współdzielonymi audioId — nie obiecujemy automatycznej synchronizacji ich późniejszych edycji. Drzewo dotyczy panelu studio i mobilnego wyboru, nie przebudowy całego osobnego ekranu zarządzania odcinkami. Ogólny kreator dowolnych recept zwiastuna nie został dodany; dedykowana recepta istnieje dla Monte.

## Kontrola
125 testów, typecheck, build i diff-check PASS. Nowe testy: grupowanie, brak duplikacji/znikania przy błędnych linkach, trwałość relacji JSON, reset published, nienaruszony rodzic/audioId, SSR gałęzi Monte i zwykłej, wspólna integracja mobile/desktop oraz bezpieczna ścieżka eksportu. 366 opublikowanych klatek Spider/Sushi identycznych z bazą a73b12da.

Próba browserowego QA z Puppeteer/Chromium nie doszła do startu: brak systemowego libnspr4.so. Nie deklarujemy screenshotu ani E2E kliknięć; sprawdzono SSR i kod. Brak końcowego MP4/odsłuchu. Build zgłasza istniejące ostrzeżenie rozmiaru chunków.
