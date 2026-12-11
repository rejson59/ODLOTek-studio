/**
 * „Co nowego" — krótka historia zmian widoczna w studiu.
 *
 * Wpisów nie generujemy z commitów: mają być pisane językiem twórcy, nie deva.
 * Kolejność: od najnowszego. Id wpisu jest stabilne, bo na nim opiera się
 * znacznik „przeczytane” (localStorage).
 */

export interface ChangelogEntry {
  id: string;
  /** `YYYY-MM-DD` — data wejścia na produkcję. */
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG_SEEN_KEY = 'odlotek.changelogSeen.v1';

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2026-12-11-muzyka-grupy',
    date: '2026-12-11',
    title: 'Podkład muzyczny z duckingiem i grupy postaci',
    items: [
      'Możesz wgrać własny podkład (mp3/wav) do odcinka i ustawić głośność.',
      'Ducking: muzyka automatycznie schodzi −18 dB pod mową i wraca po kwestii.',
      'Grupy postaci: zapisz skład sceny (kto + miny + miejsca) i wstawiaj go jednym klikiem.',
    ],
  },
  {
    id: '2026-12-11-menu-asr-warianty',
    date: '2026-12-11',
    title: 'Menu „⋯” na kartach odcinków, napisy z ASR i warianty A/B',
    items: [
      'Karty odcinków mają jedno menu „⋯” — tytuł nie jest już zasłaniany przez cztery ikony.',
      'W menu: short 9:16, notatki, zmiana tytułu, duplikat, archiwum i usunięcie.',
      'Napisy z ASR: wklej SRT/VTT (Whisper, YouTube) i dostań odcinek ze scenami i realnym czasem.',
      'Warianty A/B sceny: zapisz stan kadru, przełączaj wersje i zostaw lepszą.',
    ],
  },
  {
    id: '2026-12-11-pomoc',
    date: '2026-12-11',
    title: 'Centrum pomocy, izolacja elementu i auto lip-sync',
    items: [
      'Przewodnik po studiu — 6 kroków, tylko przy pierwszym wejściu.',
      'Lista skrótów z wyszukiwaniem, pogrupowana (nawigacja, edycja, scena).',
      'Izolacja elementu: „I” przyciemnia wszystko poza wybraną postacią, rekwizytem albo napisem.',
      'Auto lip-sync: „Ctrl+L” liczy krzywą ust z nagrania i zapisuje ją przy scenie.',
    ],
  },
  {
    id: '2026-12-11-retencja-biblioteka',
    date: '2026-12-11',
    title: 'Audyt tempa i biblioteka publikacji',
    items: [
      'Kontrola jakości pokazuje teraz „Retencję”: hook, dłużyzny, przestoje i monotonne miny.',
      'Biblioteka publikacji: linki do wypuszczonych odcinków, wyświetlenia i polubienia.',
      'Dodawanie do biblioteki prosto z wypuszczonego slota kalendarza.',
    ],
  },
  {
    id: '2026-12-11-presety-chmura',
    date: '2026-12-11',
    title: 'Presety w chmurze',
    items: [
      'Ustawienia sceny, brzmienia głosu i szablony serii można wgrać do Supabase.',
      'Pobieranie scala presety po id — nic z drugiego komputera nie znika.',
    ],
  },
  {
    id: '2026-12-11-sceny-serie',
    date: '2026-12-11',
    title: 'Wielokrotny wybór scen, szablony serii, duplikat sezonu',
    items: [
      'Zaznacz wiele scen (Shift = zakres) i zablokuj, zmień czas, usuń albo przesuń jednym klikiem.',
      'Szablon serii: proporcje, napisy, muzyka i obsada ustawiane raz dla całego sezonu.',
      'Duplikat sezonu tworzy kopię odcinków bez nagrań i bez znacznika publikacji.',
    ],
  },
];

export function latestChangelogId(): string {
  return CHANGELOG[0]?.id ?? '';
}

/** Wpisy nowsze niż ostatnio widziany (przy braku znacznika — wszystkie). */
export function unseenChangelog(lastSeenId: string | null): ChangelogEntry[] {
  if (!lastSeenId) return CHANGELOG;
  const index = CHANGELOG.findIndex((entry) => entry.id === lastSeenId);
  if (index < 0) return CHANGELOG;
  return CHANGELOG.slice(0, index);
}

export function hasUnseenChanges(lastSeenId: string | null): boolean {
  return unseenChangelog(lastSeenId).length > 0;
}

export function loadChangelogSeen(): string | null {
  try {
    return localStorage.getItem(CHANGELOG_SEEN_KEY);
  } catch {
    return null;
  }
}

export function persistChangelogSeen(id: string): void {
  try {
    localStorage.setItem(CHANGELOG_SEEN_KEY, id);
  } catch {
    /* tryb prywatny — trudno, znacznik zostaje w pamięci sesji */
  }
}

/** Format daty wpisu do nagłówka: „11 grudnia 2026". */
export function formatChangelogDate(date: string): string {
  const months = [
    'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
    'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
  ];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const [, year, month, day] = match;
  const name = months[Number(month) - 1] ?? '';
  return `${Number(day)} ${name} ${year}`;
}
