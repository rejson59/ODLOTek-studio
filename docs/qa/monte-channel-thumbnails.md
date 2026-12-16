# Film Monte + zwiastun: styl zapisanej miniatury Sushi

Źródło odniesienia znaleziono w repo: DEFAULT_THUMBNAIL (Sushi), src/data/presets.ts. Lokalnie wyrenderowano i obejrzano ten projekt. Dostęp do listy filmów przez publiczny endpoint nie był dowodem obejrzenia miniatur YouTube; nie deklarujemy zgodności z najnowszym uploadem. Nie pobierano nagrań ani danych z bazy.

Trzy nowe pliki: pełny film 16:9, zwiastun 16:9 i 9:16. Wspólny renderer napisu/tła/brandingu, prawdziwe rigi kanału, pełny film z nowym habitem, zwiastun z LeBronem przed habitem. Bez generatywnych zamienników; bez luźnej monety/pergaminu/strzałek. Gotowe pliki w deliverables i public assets, pierwsze w galerii Miniatury Monte. Archiwalne propozycje pozostają. Metadane width/height/format zapewniają nieprzycięty podgląd pionowy.

Dodanie patronHabit ograniczone do rysowania tej konkretnej postaci w renderThumbnail; brak zmiany scen i opublikowanych filmów. Bez SQL/migracji, audio/tekstu/czasów, automatycznego uploadu na YouTube.

120 testów/typecheck/build PASS, 366 opublikowanych klatek identycznych z a73b12da. Test galerii weryfikuje wszystkie 6 obrazów, wymiary per wariant, limit2MB, linki i pierwszeństwo 3 nowych projektów. Nowe JPG obejrzano lokalnie (pełny film i pion ponownie po usunięciu rekwizytu). Brak browserowego przeglądu zalogowanego studio; brak gwarancji CTR. Build zachowuje istniejące ostrzeżenie wielkości chunków.

Końcowy render używa lokalnego Shantell Sans ExtraBold (800), czyli fontu z index.html, zamiast systemowego zastępnika. Źródło: google/fonts/ofl/shantellsans, blob e40efb056c7f4ff149b5840277adeaaca5aeb8b9; lokalna instancja osi wght800 (pozostałe domyślne). Licencja OFL dołączona w scripts/assets/fonts. Tytuł filmu zachowany dokładnie „JAK POWSTAŁO MONTE CASINO?”. Wszystkie trzy końcowe rendery obejrzane po tej zmianie.
