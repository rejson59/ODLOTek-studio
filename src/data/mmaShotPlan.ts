export type MmaSetVariant =
  | 'flat-hook'
  | 'night-route'
  | 'night-monarch'
  | 'night-party'
  | 'night-window'
  | 'dawn-reveal'
  | 'dawn-dizzy'
  | 'dawn-ring'
  | 'dawn-ambush'
  | 'dawn-fight'
  | 'dawn-aftermath'
  | 'dawn-ceremony'
  | 'kebab-arrival'
  | 'kebab-service'
  | 'kebab-victory'
  | 'kebab-credit';

export interface MmaShotPlan {
  /** Matches the creator-authorized scene id; renderer treats this as visual direction only. */
  id: string;
  /** Four readable chapters are exposed to the Studio review board. */
  act: 1 | 2 | 3 | 4;
  actLabel: string;
  shortLabel: string;
  /** A concise note for the editor; it never changes spoken creator copy. */
  visualIntent: string;
  set: MmaSetVariant;
  /** Visible review prompts, not generic quality buzzwords. */
  review: readonly [string, string, string];
}

/**
 * Visual bible for the authored "MMA na autobusie" episode.
 *
 * Keeping direction here makes the episode auditable in Studio and stops the
 * renderer from becoming a pile of unexplained scene-id conditionals. The map
 * is intentionally visual-only: text, credits, author attribution and story
 * data still live in creatorStoryEpisodes.ts.
 */
export const MMA_SHOT_PLANS: readonly MmaShotPlan[] = [
  {
    id: 'mma01-hook', act: 1, actLabel: 'AKT I · NOCNY KURS', shortLabel: 'Hak: monarcha', set: 'flat-hook',
    visualIntent: 'Błyskawiczne przedstawienie stawki: narrator kontra nieprawdopodobny przyszły król.',
    review: ['czy korona jest czytelna', 'czy hak mieści się w pierwszym kadrze', 'czy narrator nie zasłania reveal-u'],
  },
  {
    id: 'mma02-rule', act: 1, actLabel: 'AKT I · NOCNY KURS', shortLabel: 'Zasada nocnego', set: 'night-route',
    visualIntent: 'Szeroki nocny autobus ma sprzedać zasadę i poczucie ostatniego kursu.',
    review: ['nocny wyświetlacz trasy', 'głębia siedzeń i szyb', 'miejsce na napis'],
  },
  {
    id: 'mma03-monarch', act: 1, actLabel: 'AKT I · NOCNY KURS', shortLabel: 'Zapowiedź monarchy', set: 'night-monarch',
    visualIntent: 'Dyskretne złote światło i poręcze zapowiadają koronację, bez zdradzania puenty.',
    review: ['czy światło prowadzi do bohatera', 'czy autobus nadal jest nocny', 'czy korona nie jest naklejką'],
  },
  {
    id: 'mma04-impreza', act: 1, actLabel: 'AKT I · NOCNY KURS', shortLabel: 'Powrót z imprezy', set: 'night-party',
    visualIntent: 'Niestabilny powrót: postać i uchwyty delikatnie bujają się w tym samym rytmie.',
    review: ['czy pijany ruch jest czytelny', 'czy twarz pozostaje czysta', 'czy podłoga kotwiczy stopy'],
  },
  {
    id: 'mma05-odpływa', act: 1, actLabel: 'AKT I · NOCNY KURS', shortLabel: 'Zaśnięcie przy szybie', set: 'night-window',
    visualIntent: 'Cichy kontrast do imprezy: siedzisko, para na szybie i minimalny ślad snu.',
    review: ['czy Ziomek naprawdę siedzi', 'czy oczy są zamknięte', 'czy okno czyta się jako noc'],
  },
  {
    id: 'mma06-zegarek', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: '06:00', set: 'dawn-reveal',
    visualIntent: 'Pierwszy promień dnia, zegarek i wyświetlacz autobusu mają razem powiedzieć: przespał kurs.',
    review: ['czy 06:00 jest czytelne', 'czy światło poranka nie przepala bieli', 'czy zegarek prowadzi oko'],
  },
  {
    id: 'mma07-helikopter', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Helikopter w głowie', set: 'dawn-dizzy',
    visualIntent: 'Poranny autobus jest realny, ale górne światła tworzą subtelny wir dezorientacji.',
    review: ['czy zawrót głowy nie zasłania twarzy', 'czy rytm jest lekki', 'czy poranek zostaje spójny'],
  },
  {
    id: 'mma08-ring', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Nielegalny ring', set: 'dawn-ring',
    visualIntent: 'Aisle, walidatory i odległy tłum składają się w ring na kółkach.',
    review: ['czy ring ma pełny krąg', 'czy kasowniki są fizyczne', 'czy widać głębię autobusu'],
  },
  {
    id: 'mma09-bójka', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Kierowca walczy', set: 'dawn-ring',
    visualIntent: 'Walka zaczyna się w środku kręgu, a linie podłogi prowadzą do kontaktu.',
    review: ['czy postacie są wystarczająco blisko', 'czy tłum zostaje w tle', 'czy kamera nie gubi akcji'],
  },
  {
    id: 'mma10-kasowniki', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Oktagon z kasowników', set: 'dawn-ring',
    visualIntent: 'Puenta jest dosłowna wizualnie: walidatory ramują ośmiokąt na gumowej podłodze.',
    review: ['czy ośmiokąt nie wygląda jak UI', 'czy walidatory są po bokach', 'czy bohaterowie są na planie akcji'],
  },
  {
    id: 'mma11-namierzony', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Namierzenie', set: 'dawn-ambush',
    visualIntent: 'Dwa dyskretne kierunki spojrzeń zamykają Ziomka w osi autobusu.',
    review: ['czy napięcie nie zasłania postaci', 'czy linie prowadzą do Zioma', 'czy zagrożenie czyta się bez tekstu'],
  },
  {
    id: 'mma12-do-pętli', act: 2, actLabel: 'AKT II · POBUDKA I RING', shortLabel: 'Wrzut do ringu', set: 'dawn-ambush',
    visualIntent: 'Blocking przesuwa bohatera w środek, a linie pociągnięcia sprzedają przymus.',
    review: ['czy ruch ma kierunek', 'czy nie przykrywa to napisów', 'czy tłum dalej zamyka ring'],
  },
  {
    id: 'mma13-brak-odwrotu', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Brak odwrotu', set: 'dawn-fight',
    visualIntent: 'Bilet i zielony skan walidatora zmieniają żart w fizyczną pułapkę.',
    review: ['czy skan ma źródło', 'czy bilet jest czytelny', 'czy kontrast walki rośnie'],
  },
  {
    id: 'mma14-tryb-przetrwania', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Tryb przetrwania', set: 'dawn-fight',
    visualIntent: 'Scuff marks oraz przesunięcie blokingu pokazują, że Ziomek przyjmuje pozycję.',
    review: ['czy zmiana postawy jest widoczna', 'czy podłoga ma kontakt', 'czy przeciwnik ma dystans'],
  },
  {
    id: 'mma15-lewy-prawy', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Lewy, prawy, BUM', set: 'dawn-fight',
    visualIntent: 'Jedyny mocny burst w walce: kolizja, ruch postaci i kasownik w tej samej osi.',
    review: ['czy burst jest za postaciami', 'czy kontakt nie zasłania twarzy', 'czy ruch nie jest przypadkowy'],
  },
  {
    id: 'mma16-nokaut', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Nokaut', set: 'dawn-aftermath',
    visualIntent: 'Krótki, czytelny hit: debris, flash i wolna przestrzeń po ciosie.',
    review: ['czy nokaut jest jednym mocnym beatem', 'czy jasny flash nie męczy', 'czy scena ma oddech po hitcie'],
  },
  {
    id: 'mma17-bilet-po-kontroli', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Kierowca na podłodze', set: 'dawn-aftermath',
    visualIntent: 'Szerokie ujęcie po walce: kierowca leży na rzeczywistej podłodze obok biletu.',
    review: ['czy kierowca jest na ziemi', 'czy bilet ma kontakt z podłogą', 'czy żart pozostaje czytelny'],
  },
  {
    id: 'mma18-cisza', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Absolutna cisza', set: 'dawn-ceremony',
    visualIntent: 'Po chaosie set ma zamilknąć: przygaszony display, pojedynczy pył i zatrzymany tłum.',
    review: ['czy cisza ma mniej elementów', 'czy BGM jest wyciszone', 'czy kadr nie jest pusty'],
  },
  {
    id: 'mma19-koronacja', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Korona z kartonu', set: 'dawn-ceremony',
    visualIntent: 'Pasażerowie klęczą, proporzec wisi na poręczach, a korona jest na głowie Zioma.',
    review: ['czy korona siedzi na głowie', 'czy gesty są ceremonialne', 'czy proporzec wygląda na część autobusu'],
  },
  {
    id: 'mma20-król', act: 3, actLabel: 'AKT III · WALKA I KORONA', shortLabel: 'Nowy król', set: 'dawn-ceremony',
    visualIntent: 'Krótszy triumf po ceremonii: światło i tłum wspierają bohatera, nie konkurują z nim.',
    review: ['czy bohater jest centralny', 'czy światło prowadzi wzrok', 'czy finał aktu jest czytelny'],
  },
  {
    id: 'mma21-władca', act: 4, actLabel: 'AKT IV · KEBABOWY EPILOG', shortLabel: 'Władca dba o lud', set: 'kebab-arrival',
    visualIntent: 'Pierwszy szeroki kadr pod lokalem ustanawia cel podróży i skalę ekipy.',
    review: ['czy lokal jest czytelny', 'czy jest droga do wejścia', 'czy postać nie zasłania szyldu'],
  },
  {
    id: 'mma22-rollo', act: 4, actLabel: 'AKT IV · KEBABOWY EPILOG', shortLabel: 'Mega rollo', set: 'kebab-service',
    visualIntent: 'Witryna, rożen, para i rollo tworzą nagrodę po całej akcji.',
    review: ['czy rollo czyta się od razu', 'czy para jest subtelna', 'czy wnętrze lokalu ma głębię'],
  },
  {
    id: 'mma23-szacunek', act: 4, actLabel: 'AKT IV · KEBABOWY EPILOG', shortLabel: 'Szacunek na dzielni', set: 'kebab-victory',
    visualIntent: 'Ciepłe światło lokalu i małe bliki robią z ekipowego kadru zasłużoną puentę.',
    review: ['czy ekipa ma wspólny rytm', 'czy bliki nie są konfetti', 'czy odcinek kończy się szeroko'],
  },
  {
    id: 'mma24-dzięki', act: 4, actLabel: 'AKT IV · KEBABOWY EPILOG', shortLabel: 'Pozdrowienie autora', set: 'kebab-credit',
    visualIntent: 'Spokojniejszy kadr końcowy zostawia czytelne miejsce na pozdrowienie autora.',
    review: ['czy autor ma miejsce w napisach', 'czy światło jest spokojne', 'czy finał nie wygląda jak przypadkowa stopklatka'],
  },
] as const;

const byId = new Map(MMA_SHOT_PLANS.map((plan) => [plan.id, plan]));

export function getMmaShotPlan(sceneId: string | undefined | null): MmaShotPlan | undefined {
  return sceneId ? byId.get(sceneId) : undefined;
}

export function getMmaActPlans(act: MmaShotPlan['act']): readonly MmaShotPlan[] {
  return MMA_SHOT_PLANS.filter((plan) => plan.act === act);
}
