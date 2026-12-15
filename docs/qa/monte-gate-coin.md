# Monte: brama, rzut, krztuszenie

Zakres: studio 22–24 / `krakow-21-brama`, `krakow-22-pieciozlotowka`, `krakow-23-final`.

- Usunięty niezależny painter dłoni/krótkiego przedramienia przy bramie.
- Andrzej w rozmowie: otwarte oczy, źrenice skierowane w górę ku balkonowi, ruch ust; bez tired/bob.
- LeBron: przygotowanie ręki, wyprost przy 16% czasu, moneta do tego momentu w dłoni. Pozycje monety pochodzą z faktycznego transformu riga, nie procentów kadru.
- Usta: punkt przez tę samą animowaną macierz co dłoń. Nowy opt-in gaze nie zmienia domyślnego rysowania twarzy.
- Od połknięcia (78%) do końca: panic, dłoń przy gardle, pulsowanie ust i istniejące drżenie panic; zastępca w finale też bez thumbs-up i uśmiechu. Narrator pozostaje narratorem.
- Tylko kopie renderowane: bez zmian scenariusza, plików audio, zapisanych nagrań, kolejności czy długości scen; bez SQL/migracji.

Weryfikacja: 103 testy PASS, typecheck/build PASS (ostrzeżenie wielkości bundla), 366 klatek opublikowanych Spider/Sushi identycznych pikselowo z main 6ea73eca. Przegląd arkuszy bramy, rzutu i finału (4–6 momentów, 16:9); render smoke obu proporcji przy 0/16/40/64/77.9/78/99.9%. Pliki przeglądu lokalnie w ignorowanym `tmp/scene-preview-krakow`. To nie jest pełny odsłuch ani odtworzenie uwierzytelnionej wersji z chmury.

## Korekta po uwadze właściciela — niewidoczna połknięta moneta

Usunięto złotą „gulkę” z `drawCoinChoke` oraz zbędny parametr przesunięcia gardła. Po 78% czasu rzutu moneta znika całkowicie; w finale nie jest już rysowana. Pozostają spanikowana twarz, ręka przy gardle, ruch ust, pot i kreski krztuszenia. Andrzej ma teraz shock i otwarte usta od początku ujęcia pokazania monety, a nie dopiero przed trafieniem.

107 testów PASS, typecheck/build PASS, 366 opublikowanych klatek identycznych z e031c792. Dodano test braku złotych wypełnień/zdjęcia monety od połknięcia oraz w reakcji finałowej, a także wczesnego otwarcia ust. Lokalnie obejrzano arkusze pionowe rzutu i finału; oba formaty wyrenderowane. Bez zmian tekstu/audio/timingów/SQL. Pełne uwierzytelnione odtworzenie nie było weryfikowane.

## Studio 22 — tylko cytowana kwestia Andrzeja

Usunięty całoscenowy sinus ust przy bramie. `gateDialogueMouth` przepuszcza istniejącą obwiednię mowy wyłącznie w oknie cytatu „Te, mordo…”; podczas narracji i pauzy po nagraniu usta są zamknięte. Brak cytatu oznacza zamknięte usta, nie przypadkowe mówienie. Spojrzenie ku balkonowi pozostaje. Zmiana ograniczona do Andrzeja w `krakow-21-brama`, nie narusza zdziwienia w następnej scenie.

Okno jest estymowane wagami słów jak napisy shorts-pop i skalowane do rzeczywistego speakDuration (bez pauzy końcowej). Nie ma tu forced alignment ani odsłuchowego potwierdzenia granicy cytatu w zapisanym nagraniu. W razie rozbieżności z głosem potrzebna będzie korekta po odsłuchu, bez zmiany audio.

108 testów/typecheck/build PASS, 366 opublikowanych klatek identycznych z e8c6af46. Testy obejmują narrację, początek cytatu, ciszę wewnątrz cytatu, koniec audio i pauzę dla trzech długości nagrania oraz brak wpływu na pozostałe postacie/sceny. Render obu formatów po 6 momentów; obejrzany arkusz pionowy. Bez tekstu/audio/timingów/SQL.

## Korekta wejścia po odsłuchu właściciela + nieme zdumienie

Właściciel wskazał, że dotychczasowa estymata otwierała usta już na „i krzyknął”. Dodano opóźnienie o wagę tego wprowadzenia, wyłącznie dla tekstu z takim wprowadzeniem przed cytatem. To korekta estymaty według zgłoszenia, nie wynik forced alignment ani własnego odsłuchu.

Zdziwienie przy pokazaniu monety ma osobny opt-in `surprisedO`: małe pionowe „o”, bez języka i bez szerokiej gadającej/jedzącej buzi. Oczy pozostają otwarte i skierowane w górę. Po połknięciu nadal panic/krztuszenie. Opt-in wyłącznie w ujęciu monety dla Andrzeja.

110 testów, typecheck/build PASS; 366 opublikowanych klatek bez różnic z b5db49f6. Dodane testy opóźnienia wejścia i geometrii małego O. Obejrzano lokalny arkusz pionowy rzutu (6 momentów); oba formaty wyrenderowane. Bez zmian scenariusza/audio/czasów/SQL. Dokładna granica wejścia względem zapisanego głosu pozostaje do potwierdzenia odsłuchem właściciela.
