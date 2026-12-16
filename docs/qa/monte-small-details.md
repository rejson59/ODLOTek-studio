# Drobne detale — gołębie i gruz
Baza e7be8a6, branch arena/d3329d49-odlotek-studio. Zakres po obrazach image-13 i image-14.

- Usunięto13 identycznych plam gołębi wrysowanych w tło rynku. W scenach11–13 są4 mniejsze ptaki z właściwego rig-u (skrzydło, ogon, nogi, oko), różnymi kierunkami, rozmiarem, spokojnym ruchem głowy i drobnym przesunięciem. Siedzą poniżej dywanu, blisko górnej granicy napisów. Scena10 nadal ma odrębne stado zrywające się przy lądowaniu; nie dubluje już ptaków z tła.
- Dwa skrzydła lecącego gołębia nie mają już identycznej geometrii nałożonej w tym samym miejscu.
- Scena14: gruz miasta przeniesiony za hejnalistę, więc nie przecina twarzy i trąbki jednolitym pasem. Nadal rośnie i kurzy się zgodnie z dotychczasowym czasem sceny.
- Odłamki:10 zamiast16 elementów w powietrzu, mniejsze nieregularne kształty zamiast prostokątnych kartoników. Na gruzowisku18 zamiast26 kamieni, również nieregularne.

Wygenerowano54 próbki9 scen w obu formatach, obejrzano poziome kadry12 i14 oraz pionowe12 i14 (pion14 przed ostatnią zmianą kształtu drobnych kamieni). Dowody w images/monte-details.139 testów, typecheck/build/diff-check PASS;366 klatek opublikowanych Spider/Sushi identycznych z bazą. Nowe testy sprawdzają ruch i pas podłoża ptaków oraz kolejność warstw gruzu. Nie deklarujemy pełnego seansu ani odsłuchu. Bez zmian dialogów/audio/ID/czasów, postaci, miniatur i SQL.
