# Miniaturki do „JAK POWSTAŁO MONTE CASINO?”

Trzy kierunki pokazujące historię powstania, zamiast pojedynczych gagów. Każdy plik: JPG, 1280×720, 16:9, poniżej 2 MB.

1. **monte-1.jpg — W JEDNĄ NOC?!** — rekomendowany: Kraków przed/po, Rynek zastąpiony klasztorem, LeBron w habicie i zaskoczony Andrzej. Dopowiada tytuł, nie powtarza go.
2. **monte-2.jpg — KRAKÓW DO PRZERÓBKI! / ON MIAŁ INNY PLAN.** — LeBron z planem, gruzy i nowe opactwo. Akcent na sprawcę i absurd przebudowy.
3. **monte-3.jpg — OD 2,50 ZŁ… DO TEGO?!** — kasyno i przegrana Andrzeja kontra klasztor LeBrona. Łączy początek historii z jej finałem.

Postacie, habit i scenografia z renderera odcinka. Monety z dostarczonych zdjęć. To gotowe pliki, nie zostały ustawione automatycznie jako aktywna miniatura ani zapisane do chmurowej biblioteki. Brak gwarancji CTR; warianty warto porównać w YouTube Test & Compare.

Odtwarzanie: `node scripts/render-monte-thumbnails.mjs` (wymaga DejaVu Sans Bold pod ścieżką systemową wskazaną w skrypcie).

## Nowe okładki zgodne z zapisanym stylem kanału

Punkt odniesienia znaleziony w kodzie: `DEFAULT_THUMBNAIL` w `src/data/presets.ts` (Sushi). Odtworzono jego podgląd lokalnie, a nowe okładki powstały tym samym `renderThumbnail`: biało-żółty napis, czarny obrys, kolorowe komiksowe tło, czerwony pasek i logo ODLOTek. Nie zakładamy, że zapisany projekt jest identyczny z najnowszym plikiem na YouTube. Bez generowania nowych postaci i bez zmiany ich wyglądu. Usunięte luźne rekwizyty/strzałki.

- **monte-film-channel-v2.jpg** — pełny film 1280×720: „JAK POWSTAŁO MONTE CASINO?”, LeBron w aktualnym habicie i Andrzej.
- **monte-trailer-channel-v2.jpg** — zwiastun 1280×720: „CO ON ZROBIŁ W KRAKOWIE?!”, LeBron przed przemianą, bez zdradzania finału.
- **monte-trailer-vertical-v2.jpg** — zwiastun 1080×1920: ten sam pomysł w osobnym układzie pionowym, nie crop ani rozciągnięcie poziomej okładki.

Te trzy pliki są na początku galerii w Miniaturach; wcześniejsze propozycje pozostają poniżej. Reprodukcja: `node scripts/render-monte-channel-thumbnails.mjs`. Gotowe JPG <2 MB. Wybór w galerii nie zmienia opublikowanej miniatury YouTube. Pionowa okładka jest osobnym plikiem — możliwość jej ustawienia w Shorts zależy od interfejsu YouTube.

### Porządek w galerii (aktualizacja)
Aktywna zakładka pokazuje już tylko3 pliki channel-v2: film, zwiastun poziomy i pionowy. Starsze monte1/2/3 pozostają wyłącznie zachowanymi plikami — nie są kolejnymi propozycjami w UI. Jeden podgląd i jeden download, własny edytor na żądanie. Szczegóły: docs/qa/thumbnail-tab-cleanup.md.

### Wzorzec właściciela (najnowsza aktualizacja)
Film: **monte-film-approved-v3.png**, oryginalny załącznik1365×768, bez przerysowania. Zwiastun: **monte-trailer-channel-v3.jpg**1280×720 oraz **monte-trailer-vertical-v3.jpg**1080×1920, natywna animowana twarz LeBrona wzorowana na nowej referencji. To nadal3okładki; wersje v2 zachowane historycznie, nie są aktywnymi propozycjami. Generator renderuje teraz tylko okładki zwiastuna, nie nadpisuje dostarczonej miniatury filmu. docs/qa/monte-owner-reference-redesign.md.
