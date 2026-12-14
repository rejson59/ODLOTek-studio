# Integracja i porządkowanie branchy

## Zakres zweryfikowany

Baza przeglądu: `53a94a479c58c34d9dc44620a83168fcc5f374ca`.
Pobrano pełną historię (`git fetch --unshallow origin`). Początkowy checkout był płytki, dlatego same liczniki ahead/behind nie wystarczały.

- 45 zdalnych gałęzi `arena/…` w chwili przeglądu.
- 41 już zawierało się w historii `main`: kwalifikują się do usunięcia po ponownym sprawdzeniu SHA.
- `arena/85c6d625-odlotek-studio`: dwa nowe commity, 23-scenowy odcinek krakowski. Scalony na gałąź integracyjną bez konfliktów.
- Trzy starsze rozbieżne gałęzie pozostają zachowane. Ich scalenie wymaga selektywnego przeniesienia zmian i testów regresji, nie zastąpienia aktualnych plików starymi.

Szczegółowy spis i SHA do odzyskania: `branch-inventory.json` (stan przed usuwaniem).

## Gałęzie chronione w tej operacji

- `main` — integracja wyłącznie przez pull request.
- `arena/051ddd4d-odlotek-studio` — bieżąca sesja integracyjna.
- `arena/7a9c516d-odlotek-studio` — aktywna praca wskazana przez właściciela; nie scalać, nie usuwać, nie zmieniać.

## Niescalone historyczne prace — nie usuwać

1. `arena/0ee11d66-podlotek-studio`: storyboard, paleta, oś czasu, pajączek, zmiany auth i workspace. Część funkcji istnieje obecnie w innej implementacji. Stary schemat auth i layout nie powinny nadpisywać aktualnych zabezpieczeń i UI.
2. `arena/381b1053-podlotek-studio`: tablet, zamykanie inspektora, rozmiar podglądu. Historyczna zmiana zmniejsza zwiniętą oś do 62 px — późniejsze poprawki dokumentują problemy z ucinaniem ścieżek. Konieczna weryfikacja na docelowym układzie.
3. `arena/9c80d206-odlotek-studio`: prywatne scenariusze historii, biblioteka, poprawki reżyserii, dodatkowe migracje. Starsze ustalenia o narratorze i moderacji nie mogą zastąpić późniejszych decyzji twórcy. Nowe migracje wymagają osobnego przeglądu.

## Weryfikacja integracji Krakowa

- `npm run build`: sukces (pozostaje ostrzeżenie o dużym chunku aplikacji).
- `npm test`: 73/73, w tym test renderowania wszystkich 23 scen Krakowa, przejścia i wybrane różnice klatek ruchu.
- `npm run audit:mma`: sukces (kod 0); nie zastępuje oceny artystycznej animacji.
- Nie wykonywano zapisów w produkcyjnej bazie, przywracania odcinków ani czyszczenia notatek.
- Bank pomysłów lokalny w przeglądarce nie był dostępny do przeglądu.

## Zasada usuwania

Usuwać wyłącznie branche ze spisu, które nadal wskazują dokładnie zapisany SHA i których tip jest przodkiem aktualnego `main`. Aktywna gałąź jest wykluczona niezależnie od stanu scalenia. Nie kasować branchy niescalonych ani nowo znalezionych. Usunięcie brancha nie usuwa jego commitów z historii `main`.

## Wynik pierwszego porządkowania

Usunięto 41 historycznych, już scalonych branchy. Każdy SHA ponownie sprawdzono bezpośrednio przed usunięciem. Dziennik: `branch-cleanup-results.json`. Chronionych branchy nie modyfikowano.
