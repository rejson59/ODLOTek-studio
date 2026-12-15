# Przegląd wizualny niewydanych odcinków — etap 1

Zakres: Monte Casino (24 ujęcia), MMA (17), Wypłata (23).
Nie zmieniono danych scen, tekstów, dialogów, audio, kolejności, czasu ani migracji.
Zmiany dotyczą renderowanej kopii scen i konkretnych identyfikatorów niewydanych ujęć.

## Wykonane
- Ogląd 256 próbek (4 na scenę) **domyślnych danych repozytorium**, nie eksportu produkcyjnego.
- Monte 22: rezygnacja z punch-zoom obcinającego głowę na balkonie.
- MMA: usunięte dryfujące drobinki, obrotowe kręgi i dekoracyjne diamenty/konfetti koronacji; fizyczny błysk trafienia zostaje.
- MMA 06: uruchomiona dotychczas nieosiągalna gałąź ustawienia pierścienia; zróżnicowana głębia i większe postacie.
- Wypłata: telefony kierowane do dłoni, a w narracji do ziomka zamiast do nieistniejącego w kadrze mówcy; mniej zbędnego micro-shake.
- Wypłata 22: istniejący nagłówek nad bohaterem zamiast na twarzy.
- Generator arkuszy obsługuje trzy dozwolone niewydane odcinki, odrzuca inne nazwy.

## Weryfikacja i granice
- Typecheck PASS, 93 testy PASS, build PASS (ostrzeżenie o dużych chunkach).
- Ponowne próbki po zmianach: po 2 na scenę dla wszystkich trzech odcinków.
- Obejrzane po zmianach: arkusz końcowy Monte i Wypłaty, MMA 05–08. Po obejrzeniu MMA zmniejszono skalę pierścienia z 1.65 do 1.3 i zawężono skrajne pozycje; ta ostatnia korekta wymaga dalszego oglądu.
- To NIE jest akceptacja pełnej animacji ani odsłuchu. Brak końcowej kontroli cloud cast / pełnego ruchu / pionu i porównania pikselowego wydanych odcinków.
- Spider i Sushi nie mają objętych zmianami ID; test identity chroni ich przed nową funkcją kierowania wizualnego, ale nie zastępuje porównania całych eksportów.

## Następne sprawdzenia
1. Odtworzyć rzeczywiste sceny/cast z biblioteki bez zapisów SQL i obejrzeć pełny ruch z nagraniami.
2. Zweryfikować nokaut MMA (domyślna wersja i rozbicie na ujęcia twórcy), rekwizyty pieczywa i planów Monte, chód/gesty, skalę narratora Wypłaty.
3. Dokończyć przegląd wszystkich zmienionych klatek i regresję wydanych filmów przed integracją.

Arkusze lokalne: `tmp/scene-preview-{krakow,mma,salary}/index.html`.
Odtworzenie: `npm run preview:scenes -- --episode=salary --frames=4` (analogicznie mma/krakow).
Stan: roboczy, bez merge i wdrożenia produkcyjnego.

## Etap 2 — ruch i kontakt z rekwizytami

- Read-only z biblioteki: sprawdzone ID, kamery i obsada wszystkich 40 scen MMA/Wypłaty. Cloud MMA ma 17 scen i nie zawiera osobnego split-shot upadku. Nie pobierano ani nie odsłuchano nagrań.
- Pełne ujęcie MMA11: upadek w obrębie tego ujęcia, kompensacja obrotu ciała w kadrze, zatrzymanie ruchu po lądowaniu. Dotychczasowa wersja split zachowuje ciągłość własnego cięcia. Rozróżnienie bazuje na obecności istniejącego zdania „leży na podłodze”, bez zmiany tekstu.
- MMA11: wstrząs kamery tylko przy trafieniu, kurz wyłączony po akcji; kończy się również automatyczne naprzemienne zadawanie ciosów.
- Postacie obecne od samego początku niewydanych scen nie wykonują ponownego pop-in przy każdym cięciu; jawne późniejsze wejścia pozostają.
- Wypłata: neutralniejsze ręce w nocnych ujęciach, większy narrator w zapowiedzi. Trzymany telefon korzysta z dokładnych parametrów narysowanej postaci (skala, faza, obrót), a nie przybliżonego slotu. Telefon spoczywający na powierzchni pozostaje na powierzchni.
- Monte04: bułka jest w dłoni, nadal pojawia się dopiero w oryginalnym momencie.
- Wygenerowane pełne sekwencje kontrolne 12 fps MMA11 i Wypłata21, ogląd wybranych klatek start/środek/koniec i ponowne poprawki na tej podstawie. To nie jest odsłuch ani deklaracja obejrzenia wszystkich filmów w czasie rzeczywistym.
- Narzędzie: `npm run preview:scenes -- --episode=mma --only=mma-zuli-11-knockout --motion`; HTML pozwala odtwarzać i przewijać klatki.
- Końcowe bramki: typecheck PASS, 95 testów PASS, build PASS, diff-check PASS.
- Regresja opublikowanych: `node scripts/check-published-visual-regression.mjs tmp/visual-baseline` — 366 pikselowo identycznych klatek Spider/Sushi względem bazowego produkcyjnego SHA20b368ae, oba formaty, 3 momenty na scenę z domyślnych danych repozytorium. Nie jest to porównanie eksportów cloud z nagraniami.

Dalszy pełny przegląd pozostałych animacji i rzeczywistych eksportów z audio jest nadal otwarty. Bez merge/deploy.

## Etap 3 — proporcje, architektura, punkty kontaktu

- Ponownie wygenerowane próbki 2x dla wszystkich 64 scen. Obejrzane arkusze Monte 01–24, MMA 05–12, Wypłata 05–08 i 13–20; dodatkowo sześć porównań bazowa produkcja / robocza wersja.
- Monte11: wzrost względem drzwi odrzutowca zamiast niezależnej skali slotu. Wspólny geometryczny punkt drzwi i końca schodów dla postaci w obu orientacjach. Usunięte samoczynne zwiększanie samolotu 1.45→1.75 w obrębie ujęcia.
- Schody odrzutowca: kończą się na poziomie kół, nie poniżej bruku. Ta sama scenografia w Monte12/13 korzysta z poprawionej geometrii.
- Monte12/13: dopasowane proporcje postaci pierwszego planu (robotnicy vs LeBron), bez zmiany kostiumów i obsady.
- Monte18: wzrost odpowiada wejściu do klasztoru; stopy na wspólnej płaszczyźnie, gapie odsunięci od krawędzi. Skala odniesiona do krótszego boku obrazu, aby w pionie nie zmieniać postaci w olbrzymów.
- Łańcuch patrona w Monte18/21/22 rysowany z rzeczywistej pozycji i skali postaci, zamiast z osobnych stałych ekranowych. Zachowano złoty łańcuch i medalik.
- Celowe porównanie z olbrzymim koszykarzem w Monte17 pozostaje nietknięte — nie należy mylić planszy porównawczej z postacią stojącą przy fizycznych drzwiach.
- MMA06/07: spójne wysokości postaci, ciaśniejsze, bezpieczniejsze ustawienie grupy; mniejszy najazd w 07. Naprawiony indeks tłumu: piąty element obsady nie dostaje już x=undefined/NaN wskutek indeksowania czteroelementowej tablicy.
- Monte09: puszka skaluje się z rozdzielczością, ma rozmiar puszki, punkt kontaktu przy stopie i właściwą wysokość po obrocie na bok. Kopnięcie dopasowane do już istniejącego gestu w środku ujęcia (bez zmiany czasu sceny/audio).
- Wypłata15: dotychczas pionowo stojący na ulicy telefon trafia do dłoni Seby. Tekst, role mówców i miniatura narratora bez zmian.

Dowody lokalne (ignorowany tmp, można odtworzyć):
- `node scripts/render-scale-review.mjs tmp/visual-baseline` → `tmp/review-deliverables/scale-review/porownanie-skali.png`, 6 par przed/po. Baseline: produkcyjny SHA20b368ae, źródła wyodrębnione przez git archive.
- Pełne sekwencje 12 fps bez audio: `tmp/scene-preview-krakow/motion-krakow-11-lebron/index.html` i `motion-krakow-09-wyjscie/index.html`. Kontrola klatek nie oznacza odsłuchu ani akceptacji wszystkich animacji.
- Wybrane pionowe Monte18 i MMA07 obejrzane po poprawkach; nie deklarujemy pełnego przeglądu każdego pionowego ujęcia.

Bramki etapu 3: 97 testów PASS; build (z TypeScript) PASS, ostrzeżenie dużych chunków jak wcześniej; porównanie 366 klatek wydanych Spider/Sushi PASS; diff-check PASS.
Brak zmian danych scen, nagrań, tekstów, migracji i produkcyjnych zapisów SQL. Bez merge/deploy. Pełna kontrola nagranych eksportów cloud pozostaje otwarta.
