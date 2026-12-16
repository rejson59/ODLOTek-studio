# Formularz historii: obowiązkowy wybór + odświeżanie tablicy

- Domyślny storyType=null. Brak domyślnej zgody na „real”.
- Najpierw dwa przyciski Z życia / Pasta–wymyślone (aria-pressed); dopiero wybór pokazuje dane autora, kategorię, tytuł, treść, zgodę i wysyłkę. Dodatkowa walidacja JS; API już odrzuca nieprawidłowy/brakujący typ.
- Stare szkice przywracają treść, ale nie typ: wcześniejsze domyślne real nie jest świadomym wyborem. Treść nie ginie przy zmianie typu.
- Publiczna tablica odpytywana co20s tylko w widocznej karcie oraz przy focus/visibilitychange. Po własnej wysyłce natychmiastowe odświeżenie (anulowanie ewentualnego starszego requestu).
- Odświeżanie w tle obejmuje wszystkie załadowane strony i zastępuje snapshot, nie dopisuje duplikatów ani nie zwija paginacji. Jedno żądanie/batch na raz. Błąd w tle zachowuje dotychczasowe dane; cleanup anuluje request i usuwa timer/listenery.
- Wyłącznie dotychczasowy publiczny endpoint no-store. Bez Supabase realtime, nowych publicznych uprawnień, pomijania moderacji, SQL lub ujawniania treści/podpisów.

Weryfikacja: 119 testów PASS, typecheck/build PASS (istniejące ostrzeżenie bundla). Test SSR sprawdza stan bez wyboru: brak tytułu i textarea, dwa niezaznaczone przyciski. Test schedulerów sprawdza timer, focus, visibility, pauzę w ukrytej karcie i cleanup. Istniejące testy API/prywatności przechodzą. Brak produkcyjnej próbnej wysyłki ani browserowego E2E — nie tworzono zgłoszeń użytkownika.
