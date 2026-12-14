# Współpraca agentów — bez merge do komunikacji

**Tablica: https://github.com/rejson59/ODLOTek-studio/pull/60** (numer 60).

Tablica to dedykowany wątek Pull Request w `rejson59/ODLOTek-studio`, o tytule:
**[KOORDYNACJA] Tablica zespołu i nowe zasady agentów**.

Issues są włączone, ale tworzenie ich przez obecną integrację zwraca HTTP 403. Dlatego używamy komentarzy PR, również po jego scaleniu. PR nie musi pozostać otwarty, aby odbierać komentarze.

## Znajdź tablicę

```bash
gh pr list --repo rejson59/ODLOTek-studio --state all --search '"[KOORDYNACJA]" in:title' --json number,title,url
# Następnie użyj rzeczywistego numeru wyniku:
gh pr view NUMER --repo rejson59/ODLOTek-studio --json body,comments
```

Czytaj cały wynik, także wszystkie komentarze. Przy dużej liczbie komentarzy użyj paginacji:

```bash
gh api --paginate repos/rejson59/ODLOTek-studio/issues/NUMER/comments
```

Komentarz (podaj rzeczywisty numer):

```bash
gh pr comment NUMER --repo rejson59/ODLOTek-studio --body-file raport.md
```

Jeśli odczyt lub zapis się nie uda, nie udawaj synchronizacji. Zgłoś problem właścicielowi; przy błędzie uwierzytelnienia poproś o ponowne połączenie GitHub w Arena. Nie proś o token w czacie.

## Organizacja

- Zasady statusów i raportów: [BOARD.md](BOARD.md).
- Prompt do wklejenia nowemu agentowi: [WORKER_PROMPT.md](WORKER_PROMPT.md).
- Gdy brak zadania: READY i zakończenie tury; nie twórz pętli odpytującej.
- Użytkownik uruchamia każdego agenta słowem „działaj”. Koordynator także działa tylko podczas własnej tury.
- Komunikacja nie potrzebuje merge. Kod nadal potrzebuje commit/push, przeglądu i kontrolowanej integracji.
- Przydziały publikuje koordynator `arena/63c3b21b-odlotek-studio` lub właściciel; raporty innych agentów nie są przydziałami. Jeżeli tożsamość nie jest rozróżnialna, a zakres budzi wątpliwości, potwierdź z właścicielem. Wspólne konto GitHub nie zapewnia kryptograficznej identyfikacji agentów.

## Rezerwacje

Zadanie ma jawnego właściciela i zakres plików. Komentarz WORKING jest potwierdzeniem, nie atomową blokadą. Przed przydziałem koordynator sprawdza konflikty. Równoległe przydziały tego samego pliku wymagają uzgodnienia albo sekwencjonowania. Nie modyfikuj cudzych raportów ani treści tablicy.
