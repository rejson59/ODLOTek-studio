# ODLOTek Studio (`pODLOTek-studio`)

Jednoosobowe studio webowe do tworzenia polskich **animowanych historii i Shortsów** w minimalistycznym stylu 2D (gruby kontur markera, proste ekspresyjne postacie ODLOTka, komediowy montaż, automatyczny lip-sync).

## Funkcje
- **Studio animacji (`16:9` YouTube & `9:16` Shorts)** — podgląd 60 FPS, ruchy kamery (`slow-zoom`, `punch-zoom`, `shake`, `dutch-tilt`, `flash-invert`), efekty ekranowe, automatyczne napisy (`Shorts POP`, `Klasyczne YT`, `Dymek komiksowy`), intro i outro z wybranym logo **ODLOTek**.
- **Nagrywarka mikrofonu + Zmieniacz głosu (Web Audio DSP)** — nagrywanie każdej kwestii bezpośrednio w przeglądarce, podgląd fali i przycinanie, zmiana tonu (`-12..+12` półtonów) **bez przyspieszania mowy**, bramka szumów, kompresor, normalizacja, echo, pogłos, filtry (`telefon`, `megafon`, `radio`, `zza ściany`), 11 gotowych presetów głosów.
- **Automatyczny lip-sync** — animacja ust i lekkie podskakiwanie postaci zsynchronizowane z głośnością Twojego nagrania (lub podgląd demo przed nagraniem).
- **14 wbudowanych SFX + 6 pętli muzyki w tle** — syntetyzowane proceduralnie (100% bez ryzyka Content ID), z automatycznym ściszaniem muzyki pod głos (*ducking*).
- **Kreator ODLOTka i Ekipy** — 6 gotowych, ogarniętych stylów postaci + 8 postaci startowych, edycja sylwetki, grubości kreski, twarzy, ubrań i nakryć głowy, podgląd 15 min na żywo.
- **Generator Miniaturek YT (`1280×720`)** i **Branding Kanału** (Baner `2560×1440` z liniami bezpiecznymi, Avatar `800×800`, Watermark `150×150`, opis i tagi SEO).
- **Eksport wideo `.mp4` / `.webm`** — szybki eksport H.264/AAC (WebCodecs + `mp4-muxer`) z automatycznym fallbackiem `MediaRecorder` / lokalny `ffmpeg`.
- **3 gotowe odcinki** (*Śliskie wyjście na sushi* `16:9`, *Nowy mikrofon* `9:16` oraz *ODLOTek w Żabce o 22:58* `16:9`) + szybki generator odcinków z tekstu scenariusza i pełny backup `.json` (z nagraniami z IndexedDB).

## Uruchomienie lokalne
```bash
npm install
npm run dev
```
