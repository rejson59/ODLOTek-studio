# LeBron i trzy okładki według obrazu właściciela

Branch arena/fdf53cb2-odlotek-studio, baza77124586. Właściciel zatwierdził zakres „LeBron i okładki”, bez przebudowy scenografii. Źródło: załącznik IMf0lUpS_5mCw.png.

## Gotowe
- Miniatura pełnego filmu to dokładnie przesłany PNG1365×768, bez przerysowania/konwersji/cropu. SHA256 e3c11cae2bd4ec70500b0b99efa63f7cb29d9c8ee192e36be38ca8e4506e8020. Kopia publiczna i deliverables identyczne bajtowo. Generator nie ma prawa jej nadpisywać. Nadal dokładnie3 okładki, bez nowych kart/duplikowania UI. UI pobiera PNG lub JPG zgodnie z rzeczywistym rozszerzeniem i wymiarami.
- Obie wersje LeBrona dostają wspólną nową portretową twarz: kształt czaszki i szczęki, ciemny zarost, wąsy, powieki, widoczne oczy zamiast okularów chad, nos, usta, bruzdy twarzy i cieniowanie wzorowane na referencji. Jest to natywny wektorowy rig inspirowany obrazem — nie identyczne piksele ani naklejka wycięta ze zdjęcia. Osobne oczy/powieki/źrenice/brwi/usta, blink/gaze/emocje i mouthOpen. Mouth center pozostaje w dotychczasowym lokalnym punkcie rig-u; nie przesuwano rąk/monet.
- Koszulka koszykarska ma czytelne23. Habit zachowuje ruchomy kaptur, kremowo-brązowy strój,23 i sznur; doszedł fizyczny złoty łańcuch z obrazu. Habit staje się domyślnym wyglądem konkretnego patrona także w podglądach postaci, z możliwym jawnym override false. Inne postacie bez zmian.
- Obie okładki zwiastuna wyrenderowane z nową animowaną twarzą i koszulką; nowe adresy v3 zapobiegają pokazywaniu starych plików z cache. Wcześniejsze okładki v2 zachowane poza galerią. Nie dodawano generatywnych postaci ani nie zmieniano scenografii.

## Bezpieczeństwo i QA
131 testów, typecheck/build/diff-check PASS. Nowe testy obejmują dwa ID i wykluczenie innych postaci, różne rastry przy mowie/mruganiu/spojrzeniu/szoku, skończone istniejące kotwice ust, oryginalny hash miniatury i3elementową galerię. Zaktualizowano test habit-default, ponieważ właściciel zatwierdził nowy wygląd we wszystkich kontekstach patrona.366 opublikowanych klatek Spider/Sushi identycznych z bazą.

Obejrzano lokalne rendery obu rigów (w tym otwarte usta), nową okładkę poziomą zwiastuna i rzeczywistą scenę patrona. Dowody: images/lebron-reference-habit.png, images/lebron-reference-speaking.png, images/lebron-reference-patron-scene.png. To nie jest dowód obejrzenia całego filmu ani odsłuchu nagrań — nie deklarujemy takich kontroli. Testy istniejących scen/gate/coin/habit/trailer pozostają zielone. Bez SQL, scenariusza, dialogów, głosów, zmian ID/kolejności/czasów, intro/outro lub zapisu na YouTube. Brak końcowego MP4. Build ma istniejące ostrzeżenie rozmiaru chunków.

## Uzupełnienie: kontrola wszystkich scen i emocji (2026-12-13)
Branch `arena/6598cd91-odlotek-studio`, baza `7fb948f` (PR82).

Znaleziono i poprawiono: wiele emocji korzystających praktycznie z neutralnej twarzy, kierunek pochylenia brwi, za małą asymetrię „confused”, brak zębów przy uśmiechu/śmiechu, źrenice wychodzące poza obrys oczu i zielone ciało „sick” niepasujące do brązowej twarzy LeBrona. Teraz wszystkie 19 emocji mają jawne sterowanie; oba stroje korzystają z tej samej twarzy. Zaktualizowano dwie okładki zwiastuna; dostarczony PNG filmu pozostał identyczny bajtowo.

### Faktycznie wykonany przegląd
- `node scripts/audit-lebron-expressions.mjs`: 2504 klatki, 30 FPS, 720×405, oryginalne czasy scen i pauz, 9 scen: 11,12,13,15,17,18,21,22,23. Osiem zawiera LeBrona, ostatnia dołączona dla ciągłości finału z Andrzejem.
- Obejrzano plansze kontaktowe każdej z 9 scen (12 próbek na scenę). Osobno obejrzano obydwa stroje × 19 emocji × 4 warianty: spoczynek, mowa, mrugnięcie, odbicie + skrajne spojrzenie. Dowody: `images/lebron-expression-audit/` (17 plansz i summary.json).
- Generowane są wszystkie klatki, ale **nie oznacza to obejrzenia każdej z nich ani nieprzerwanego seansu**. Podgląd używa syntetycznej obwiedni mowy, nie nagrań użytkownika. Nie przeprowadzono odsłuchu ani eksportu końcowego MP4. Kontrola odnosi się do wbudowanych scen; nie do ewentualnych prywatnych zmian w bazie użytkownika.
- Skrypt tworzy też lokalny `tmp/lebron-expression-audit/review.html`, umożliwiający wybór sceny, odtwarzanie i przegląd pojedynczych klatek. Duże sekwencje pozostają poza Git; są odtwarzalne skryptem.
- Duszenie po połknięciu monety dotyczy Andrzeja, nie LeBrona; nie zmieniano tej reżyserii.

### Walidacja
132 testy PASS; typecheck/build PASS; diff-check PASS. `node scripts/check-published-visual-regression.mjs tmp/lebron-audit-base` — 366 klatek Spider/Sushi identycznych pikselowo z bazą PR82 (`git archive HEAD src` przed zmianą commita). Bez zmian scenariusza, dialogów, audio, ID, kolejności i czasów. Bez operacji SQL.

### Korekta po uwadze o niedopasowaniu twarzy do ciała
Uwaga właściciela była słuszna: kontrola samej mimiki nie wystarczyła do oceny stylu sylwetki. Skrócono pionową skalę twarzy z .78W do .68W, usunięto plamy modelującego światła, zmarszczki, bruzdy policzków i refleks nosa. Nos i usta mają prosty kreskówkowy rysunek, broda krótszy obrys, a oczy i kontur są wyraźniejsze. Oba stroje korzystają z tej samej zmiany; reszta ciała i kotwica ust bez zmian. Dokładny PNG okładki filmu nienaruszony, dwa JPG zwiastuna przeliczone.

Ponownie wygenerowano 2504 klatki i pełną macierz emocji; plansze dowodowe zastąpiono aktualnym rysunkiem. Po tej korekcie obejrzano całe sylwetki obu strojów, plansze scen 11 i18 oraz strony emocji 0 stroju sportowego i2 habitu — nie deklarujemy ponownego obejrzenia wszystkich plansz. Podgląd sylwetek: `images/lebron-cartoon-full-rigs.png`. Typecheck,132 testy,build,diff-check PASS;366 klatek Spider/Sushi identycznych z bazą PR82.

### Proporcje ludzi względem architektury — po zgłoszeniu image-9.png
Zmiana dotyczy renderowanej kopii, także przy scenach zapisanych wcześniej w bibliotece — samo zmniejszenie skal w presetach nie naprawiałoby istniejących odcinków. Wysokości ciał (bez dodatkowej przestrzeni głowy) względem krótszej krawędzi: scena12 LeBron .14; scena13 LeBron .11 / ekipa .09; scena15 LeBron .12 / ekipa .095 / hejnalista .085; scena18 LeBron .14 / mieszkańcy .11; sceny21–22 LeBron .14 / Andrzej .11. Celowo duże porównanie wzrostu w scenie17 i zbliżenie hejnalisty na wieży nie zostały potraktowane jak szeroki plan ulicy.

Samolot w scenie13 ma skalę1.6 jak w sąsiednich ujęciach zamiast .72. Plan budowy jest rysowany przy rzeczywistej dłoni przeskalowanego LeBrona (wcześniejszy pomocnik liczył dłoń ze slotu zamiast końcowej pozy). Pięciozłotówkę zmniejszono proporcjonalnie do nowego rig-u, ale jej źródło, kotwice rzutu i momenty release/touch/gulp pozostają niezmienione. Nie zmieniano architektury, tekstu, audio, ID ani czasów. Nie zmieniano scenariusza w bazie.

Nowy skrypt `node scripts/audit-krakow-wide-scale.mjs` renderuje54 próbki:9 scen z architekturą ×2 formaty ×3 momenty. Plansze w `images/krakow-wide-scale/`. Obejrzano poziome plansze12,14,21,22, pionowe12,13,14,15,18,21 oraz poziome próbki13 i15 i plansze13,15,18 z audytu sekwencji. Nie jest to nieprzerwany seans ani odsłuch. Ponownie wygenerowano2504 klatki audytu sekwencji i zaktualizowano plansze scen.134 testy/typecheck/build/diff-check PASS;366 klatek opublikowanych Spider/Sushi identycznych z bazą PR82. Przykładowy poprawiony kadr: `images/krakow-scale-corrected.jpg`.

## Ponowna kontrola po image-11 — naprawa przyczyn, nie dalsze zmniejszanie
Baza: `ea9e517` (wdrożony PR83), branch `arena/f711f9ed-odlotek-studio`.

### Wykryte błędy i poprawki
- Wcześniejsza „uproszczona” twarz nadal malowała drugą czaszkę i osobną plamę skóry wewnątrz kapsułowego ciała. Usunięto obie warstwy. Teraz obrys i skóra pochodzą z właściwego rig-u; włosy są wypełnieniem przyciętym dokładnie do jego konturu. Oczy rozsunięto i powiększono, a brodę dopasowano do szerokości sylwetki. Zasada jest wspólna dla koszulki i habitu. Kotwice ust/rąk i mechanika ruchu nie zmieniły się.
- Scena12 miała DWIE niezależne prezentacje papierów: duży nieruchomy rekwizyt nad dachami oraz wielkie kartki spadające z umownego punktu .62/.42. Wyłączono pierwszą prezentację, plik jest przez chwilę przy rzeczywistej dłoni, a małe kartki spadają obok niej w stronę bruku. Znikają zgodnie z istniejącą animacją. Respektowana obecność rekwizytu i postaci; brak wymuszania go po usunięciu przez autora.
- Zmniejszono głębokość pasa dywanu (.823–.846h zamiast .788–.856h), pozostawiając połączenie samolot–stopy i istniejące rozwijanie. Nie jest już wysoką czerwoną deską przy stopach małej postaci.
- Okładki zwiastuna przeliczone z tym samym rig-iem; nowe pliki v4 w trójelementowej galerii eliminują zależność od cache v3. Stare JPG zachowano, zatwierdzony PNG filmu bez zmian.
- Audyty obrazów lokalnych ładują teraz bufor pliku synchronicznie, aby nie mylić niewczytanej fotografii z faktycznym fallbackiem w aplikacji.

### Rzeczywisty zakres kontroli
- `node scripts/audit-krakow-wide-scale.mjs --all`:24 sceny ×2 orientacje ×3 momenty (5%,55%,95%) =144 klatki. Obejrzano8 plansz zbiorczych obejmujących wszystkie te sceny i oba formaty. Nie przerabiano istniejących zbliżeń ani celowego porównania wzrostu w scenie17 na plany ogólne.
- `node scripts/audit-lebron-expressions.mjs`: ponownie2504 klatki30FPS w9 scenach, obie postacie ×19 emocji ×4 warianty. Obejrzano wszystkie8 plansz emocji. Dodatkowo obejrzano obie pełne sylwetki, poziomy kadr12, porównanie przed/po i dwie okładki zwiastuna. Dowody aktualnej iteracji w `images/lebron-repair/`, emocje w `images/lebron-expression-audit/`.
- Jest to przegląd wizualny próbek i kompletne generowanie klatek wybranych scen, **nie obejrzenie każdej klatki w czasie rzeczywistym, odsłuch nagrań czy ocena prywatnych zmian biblioteki**. Źródło: sceny wbudowane, syntetyczna obwiednia mowy. Nie deklarujemy końcowego MP4.
-136 testów/typecheck/build PASS. Nowe testy zabezpieczają brak ponownego malowania skóry/czaszki oraz pochodzenie i rozmiar spadających kartek.366 klatek Spider/Sushi identycznych pikselowo z wdrożoną bazą `ea9e517`.
- Bez zmian scenariusza, tekstów/dialogów, audio, ID, kolejności lub czasów scen; bez SQL. Zmieniona konfiguracja galerii to wyłącznie adresy dwóch JPG, nie tekst scenariusza ani dodatkowe opcje UI.
