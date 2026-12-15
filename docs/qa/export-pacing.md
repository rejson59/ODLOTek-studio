# Eksport — tempo bez redukcji jakości

- Dodany przycisk „Szybki MP4 • Full HD / 30 FPS”: 1080p, 30 FPS, MP4, Turbo, pełne klatki (onTwos off). Uruchamia tylko ustawienia, nie sam eksport. Nie zmienia danych odcinka.
- Balanced: krótsze chłodzenie co 8 klatek zamiast co 4. Quiet zachowuje dotychczasowe chłodzenie; Turbo bez wymuszonego snu. Użytkownik ma nadal wybór temperatury/obciążenia.
- Czasowy budżet oddawania UI co 16 ms zamiast raz na 24 klatki — lepsza responsywność Cancel w ciężkich ujęciach. To kooperacyjny yield, nie gwarancja 16ms latency.
- Racjonalny zegar MP4: timestamp=round(frame*1e6/fps), duration jako różnica kolejnych timestampów. Koniec godziny dokładnie 3600000000 µs bez narastającego błędu zaokrąglonej długości klatki.
- Klatka kluczowa na zmianie sceny, nie tylko co 4 s: brak zależności nowego ujęcia od poprzedniego przy cięciu. Może nieznacznie zwiększyć plik/koszt kodowania.
- Bez zmiany bitrate, renderera scen, klatek, treści, nagrań ani SQL.

Dowody: test zegara przez godzinę dla 24/30/60 FPS; model samego chłodzenia 300 klatek przy 12 ms pracy: 375 → 74 ms wymuszonego snu. **To nie jest pomiar przyspieszenia pełnego MP4**. Nie wykonano browserowego WebCodecs exportu ani odsłuchu pliku. Do próby na urządzeniu właściciela: ten sam fragment, FPS/rozdzielczość, onTwos off, porównać Balanced przed/po oraz Turbo, czas całkowity i audio-sync na początku/końcu.

112 testów/typecheck/build PASS, 366 klatek opublikowanych Spider/Sushi identycznych pikselowo. Build ma istniejące ostrzeżenie rozmiaru chunków. Miniatury: `deliverables/monte-miniaturki` — trzy pliki JPG i opis; nie zapisano ich do chmurowej biblioteki.

## Galeria miniaturek w aplikacji

Po uwadze właściciela: trzy gotowe JPG są teraz także w `public/assets/krakow/thumbnails`, a zakładka Miniatury aktywnego odcinka Monte pokazuje je na górze: trzy karty, wybór powiększenia i osobny link pobrania dla każdego JPG. `activeEpisodeId` przekazywany z App; inne odcinki nie otrzymują tej galerii. Obrazy nie są edytowalnym ThumbnailConfig: wybór powiększenia celowo nie nadpisuje edytora ani YouTube. Brak zapisu do biblioteki/SQL.

114 testów/typecheck/build PASS. Test galerii renderuje HTML przez React SSR, sprawdza linki download, scope epizodu oraz wszystkie trzy rzeczywiste assety (1280×720, <2MB, identyczne z dostarczonymi JPG). Brak interaktywnego przeglądu w uwierzytelnionym studio.
