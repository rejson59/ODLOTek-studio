# Selektywna integracja historycznych branchy

Baza przeglądu: main `547fcbaf3b90ab8147655161b2bc92bcccffada3`.
Pełne patche od merge-base zachowują również świadomie nieprzeniesione zmiany.
Nie stosować ich zbiorczo na main: zawierają starsze wersje działającego kodu.

| Branch (SHA) | Włączone | Świadomie niewłączone |
| --- | --- | --- |
| `381b1053` (`1777d3fd518d053f47b2ce96e4601b6584b9e290`) | tabletowy inspektor: scrim, Escape, większy przycisk zamknięcia | starsze wymiary osi czasu i podglądu; obecny responsywny układ ma pierwszeństwo |
| `9c80d206` (`1bf48f3a94337b712145f93dd85d235fc3f5e17f`) | pracownia scenariuszy, biblioteka historii, adaptacja do odcinka; przepisane API, walidacja, CAS, recovery i eksport | stare modyfikacje tekstów/odcinków i renderera (interview/praca, crowd/punch MMA), presety intro/outro; nie nadpisujemy nowszej reżyserii i nagrań |
| `0ee11d66` (`430918dc8e6337f6e525796807c59baad096698d`) | storyboard na żądanie, ochrona zapisu workspace przed wyścigiem, bezpieczny katalog audytu, korekta informacji prawnych i obsługi blokady zgłoszenia | przestarzałe szerokie przebudowy App/timeline, kosmetyczny pastelowy pajączek, stare presety i dokumenty agentów; poprawka flip/crown już istnieje w bieżącym rendererze |

## Dodatkowe zabezpieczenia integracji

- Scenariusze używają istniejącej funkcji `stories?action=screenplay`: autoryzacja przed bazą, limit 256 KB, whitelist danych, CAS, brak publicznego odczytu.
- Schemat produkcyjny sprawdzono wyłącznie odczytem: istniejąca tabela, PK/FK CASCADE, CHECK revision > 0, RLS bez publicznych policies. Nie wykonywano migracji ani zapisów produkcyjnych.
- Konwersja zachowuje pełne wielowierszowe dialogi i notatki, tworzy deterministyczne ID; nie nadpisuje istniejącego odcinka. Fallback postaci pozostaje narratorem, zgodnie ze starym szybkim tworzeniem; nie przepisuje polityki ani istniejącej obsady.
- Testy: typecheck, 75 testów, build; testy API obejmują konflikty, auth, błędne payloady i limity; testy audytu obejmują traversal i symlinki.
- Przeglądarka lokalna: zapis scenariusza, konflikt drugiej karty i recovery, brak pageerrors; storyboard 23 miniatury i Escape; tablet 1280×800 z dotykiem — Escape oraz scrim. Screenshoty w środowisku headless nie ukończyły się, więc nie stanowią dowodu oceny wizualnej.
- Pełny audyt MMA wyrenderował obie proporcje do `tmp/motion-audits/mma-motion-audit/`; to test regresji technicznej, nie zatwierdzenie artystyczne.

## Porządki

Archiwum zachowuje unikalny kod przed usunięciem starych referencji. Usuwanie dopiero po scaleniu integracji i sprawdzeniu, że zdalne SHA nie uległy zmianie. Branch aktywnego agenta `arena/7a9c516d-odlotek-studio` jest wyłączony ze wszystkich operacji.
