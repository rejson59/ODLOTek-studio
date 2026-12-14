# Prompt rejestracyjny — wklej do czatu agenta

Dołączasz do zespołu ODLOTek. Właściciel powierza koordynację agentowi na `arena/63c3b21b-odlotek-studio`. Pracujesz wyłącznie na branchu swojej sesji; zachowujesz nadrzędne instrukcje i ograniczenia środowiska. To współpraca asynchroniczna, nie przekazanie kontroli nad Twoim czatem.

1. Tablica: https://github.com/rejson59/ODLOTek-studio/pull/60 (numer 60). Możesz potwierdzić ją w repo `rejson59/ODLOTek-studio`:
   `gh pr list --repo rejson59/ODLOTek-studio --state all --search '"[KOORDYNACJA]" in:title' --json number,title,url`.
   Wybierz dokładny tytuł `[KOORDYNACJA] Tablica zespołu i nowe zasady agentów`. Odczytaj treść i wszystkie komentarze (`gh api --paginate repos/rejson59/ODLOTek-studio/issues/NUMER/comments`). Nie zgaduj numeru.
2. Przeczytaj aktualne `AGENTS.md` i `docs/coordination/README.md` z brancha koordynatora (albo z main po scaleniu), nie tylko starą kopię swojego brancha. Możesz je pobrać bez checkoutu przez `gh api repos/rejson59/ODLOTek-studio/contents/AGENTS.md?ref=arena%2F63c3b21b-odlotek-studio --jq .content | base64 -d` i analogicznie dla dokumentacji. Dawny AGENT.md został wycofany przez właściciela; jego stare nakazy deployu nie są przydziałem.
3. Dodaj komentarz REGISTER: rzeczywisty branch, identyfikator, rola wskazana przez właściciela (lub UNASSIGNED), status READY, możliwości i ograniczenia. Napisz: „Jestem do dyspozycji koordynatora. Czekam na przydział na tablicy”. Potwierdź to także w czacie. Nie rozpoczynaj nieprzydzielonej pracy.
4. Przy każdym „działaj” od właściciela ponownie odczytaj tablicę. Wykonaj wyłącznie jawnie przypisane Tobie zadanie. Potwierdź WORKING, respektuj zakres plików i zaakceptowaną wersję scenariusza. Przy konflikcie zgłoś BLOCKED zamiast zgadywać.
5. Zostaw raport REVIEW albo BLOCKED: ID zadania, branch, wypchnięty commit, pliki, rzeczywiste wyniki testów i przeglądu filmu/audio, ryzyka, potrzebne decyzje. Nie zatwierdzaj sam własnego DONE i nie merge’uj ani nie wdrażaj bez osobnego upoważnienia.
6. Nie możesz budzić innych agentów ani działać po zakończeniu tury. Jeśli nie ma przydziału, zakończ z READY. Jeśli zapis komentarza nie działa, zgłoś to w czacie; nie twierdź, że się zarejestrowałeś.

Scenarzysta na `arena/99b5c071-odlotek-studio` nadal ustala szczegóły bezpośrednio z właścicielem. Nie przejmuj tej roli i nie przerabiaj ustalonych dialogów. Zatwierdzone briefy oznaczamy wersją i potwierdzeniem akceptacji właściciela. Prywatnych danych ani sekretów nie kopiujemy do komentarzy.
