# Zwiastun Monte — oryginalne 16:9 w pionie z ruchomym rozmyciem

Zamówienie: początek odcinka do `krakow-19-andrzej` („A co z Andrzejem Cieślikiem?”), włącznie, zachęta tylko na końcu.

Przycisk w Eksporcie Monte: **Eksportuj zwiastun Monte**. Używa wybranej rozdzielczości/FPS i zapisanych oryginalnych nagrań. Nie tworzy nowego odcinka, nie zmienia scen, przerw, tekstu/audio, danych chmurowych czy renderowania pełnego filmu. Intro oryginalnego odcinka pozostaje zgodne z jego ustawieniem. Standardowe outro zastępuje plansza 2,6 s.

Renderer najpierw rysuje oryginalną poziomą scenę na osobnym canvas 16:9, potem składa cały kadr (contain, bez crop) na 9:16. Za nim ta sama bieżąca klatka w cover z rozmyciem i delikatnym przyciemnieniem. Brak nagłówka/CTA w trakcie opowieści. Dopiero po pytaniu: „CO BYŁO DALEJ? / Pełny film na kanale / ODLOTek / JAK POWSTAŁO MONTE CASINO?”. Plansza tekstowa, nie dograny głos.

Oba silniki (WebCodecs i MediaRecorder) korzystają z tego samego kompozytora. onTwos wyłączone, wymuszone oryginalne nagrania wszystkich scen (bez demo/ciszy), limit całkowity 180 s. Przekroczenie limitu lub brak nagrań zwraca błąd — nie skraca ani nie zastępuje nagrań. Nazwa pobrania zawiera zwiastun-9x16.

Weryfikacja: 117 testów PASS, typecheck/build PASS (istniejące ostrzeżenie chunków); 366 klatek opublikowanych Spider/Sushi identycznych. Testy: zakres 20 scen/niezmienność oryginału, pełny contain 16:9 w 9:16, blur, brak CTA przed końcem, CTA na końcu, render smoke. Obejrzany lokalny podgląd `tmp/monte-trailer-preview.png`.

**Nie powstał jeszcze końcowy MP4 z nagraniami z biblioteki.** Nie wykonano pełnego browserowego eksportu ani odsłuchu, nie zmierzono wydajności blur na laptopie. Do wykonania w zalogowanym studio: eksport przyciskiem, kontrola długości, obrazu i audio-sync, pobranie i upload. Próg 3 min dotyczy długości; klasyfikacja Shorts i kwestie muzyki/Content ID pozostają po stronie YouTube.
