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
