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
