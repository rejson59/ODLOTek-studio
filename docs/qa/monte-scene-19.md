# Monte — scena 19 w studiu: rozbudowa i koszt renderowania

Numeracja potwierdzona read-only w aktualnej bibliotece: po rozbiciu 7a/7b pozycja 19 to `krakow-18-patron` (klasztor, habit, myto). `krakow-19-andrzej` jest pozycją 20 i nie jest zmieniana w tym zadaniu.

## Wizualnie
- Zdumienie mieszkańców i LeBron w trykocie.
- Zmiana na habit ze złotym łańcuchem i reakcje mieszkańców.
- Kosz przy wejściu i pojedynczy rzut osobisty jako opłata; piłka startuje z faktycznej dłoni i nie zapętla lotu.
- Stała kamera zamiast kolejnego nieustannego zoomu; bez nowych napisów i dekoracyjnych cząstek.
- Wszystko na kopii renderowanej sceny. Bez zapisów SQL, zmian nagrań, tekstu, długości, trimów, ID i kolejności.
- Etapy wyznaczane proporcjonalnie do rzeczywistej długości odtwarzania; nie jest to ręczna synchronizacja ze słowami po odsłuchu.

## Wydajność
Dwie postacie w slotach peek otrzymywały filtr Canvas `blur()` podczas rysowania ich elementów. Ponadto na każdą klatkę nakładano dziesięć obracających się promieni w trybie `lighter`. Dla tej jednej sceny wyłączono rozmywanie i dodatkowe promienie; statyczne słońce LED i tło zostają. Nie obniżamy globalnie jakości eksportu.

Odtworzenie: `git archive 4c5e2fb533040609677858a04e9b2c8d23df14d6 src | tar -x -C tmp/scene19-baseline`, następnie `node scripts/benchmark-patron-scene.mjs tmp/scene19-baseline`.

Pomiar Node/@napi-rs/canvas, 1280×720, cache podglądu włączony, HD (fastMode=false), 30 próbek przez rzeczywistą długość 19.2 s; pierwsze 3 pominięte przy percentylach:

| | Mediana | p95 | Włączenia blur | Włączenia lighter |
|---|---:|---:|---:|---:|
| Produkcyjna baza | 41.20 ms | 46.83 ms | 60 | 30 |
| Nowa inscenizacja | 11.23 ms | 13.34 ms | 0 | 0 |

To pomiar porównawczy w sandboxie, nie diagnoza sterownika/GPU laptopa ani pomiar przeglądarki użytkownika. Nie sprawdzono wpływu odtwarzania nagrania na jego urządzeniu.

## Weryfikacja
- Typecheck/build PASS, 100 testów PASS, diff-check PASS.
- Test zabezpiecza numerację, brak modyfikacji danych źródłowych, trzy etapy oraz brak blur/lighter w tej scenie w obu formatach.
- 366 próbek opublikowanych Spider/Sushi pikselowo identycznych z bazą.
- Obejrzane cztery momenty nowej sceny w 720p; pełny odsłuch i odbiór na laptopie właściciela pozostają do sprawdzenia.
- Obrazy i benchmark: ignorowany katalog `tmp/patron-review/`.
