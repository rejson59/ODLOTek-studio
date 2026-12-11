/**
 * Lista skrótów klawiszowych (#pomoc).
 *
 * Trzymana w jednym miejscu, żeby modal pomocy, paleta poleceń i sam podpis
 * skrótu na przycisku nie opowiadały trzech różnych historii.
 */

export type ShortcutGroupId = 'nawigacja' | 'odtwarzanie' | 'edycja' | 'scena' | 'inne';

export interface ShortcutEntry {
  keys: string;
  description: string;
  group: ShortcutGroupId;
  /** Skrót działa tylko z klawiszem Cmd (macOS). */
  macOnly?: boolean;
}

export interface ShortcutGroup {
  id: ShortcutGroupId;
  label: string;
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  { id: 'nawigacja', label: 'Nawigacja' },
  { id: 'odtwarzanie', label: 'Odtwarzanie' },
  { id: 'edycja', label: 'Edycja i cofanie' },
  { id: 'scena', label: 'Scena i elementy' },
  { id: 'inne', label: 'Reszta' },
];

export const SHORTCUTS: ShortcutEntry[] = [
  { keys: 'Ctrl / Cmd + K', description: 'Paleta poleceń — wpisz, co chcesz zrobić', group: 'nawigacja' },
  { keys: '← / →', description: 'Poprzednia / następna scena', group: 'nawigacja' },
  { keys: 'Shift + N', description: 'Skocz do następnej sceny bez nagrania', group: 'nawigacja' },
  { keys: 'Kółko myszy', description: 'Przewijanie poziome na timeline (Ctrl + kółko = zoom)', group: 'nawigacja' },

  { keys: 'Spacja', description: 'Odtwórz / pauza od bieżącej sceny', group: 'odtwarzanie' },
  { keys: 'F', description: 'Pełny ekran (Esc zamyka)', group: 'odtwarzanie' },

  { keys: 'Ctrl + Z', description: 'Cofnij ostatnią zmianę (do 45 kroków)', group: 'edycja' },
  { keys: 'Ctrl + Shift + Z', description: 'Ponów cofniętą zmianę', group: 'edycja' },
  { keys: 'Ctrl + Shift + C', description: 'Kopiuj ustawienie obsady z tej sceny', group: 'edycja' },
  { keys: 'Ctrl + Shift + V', description: 'Wklej ustawienie obsady do tej sceny', group: 'edycja' },

  { keys: 'N', description: 'Dodaj nową scenę po aktywnej', group: 'scena' },
  { keys: 'D', description: 'Duplikuj aktywną scenę', group: 'scena' },
  { keys: 'Shift + Delete', description: 'Usuń aktywną scenę (można cofnąć Ctrl+Z)', group: 'scena' },
  { keys: 'Shift + ← / → / ↑ / ↓', description: 'Przesuń zaznaczony element o 1% (Alt = 0,2%)', group: 'scena' },
  { keys: 'I', description: 'Izolacja: przyciemnij wszystko poza zaznaczonym elementem', group: 'scena' },
  { keys: 'Shift + I', description: 'Izolacja: przełącz na kolejny element w scenie', group: 'scena' },
  { keys: 'Ctrl + L', description: 'Auto lip-sync: przelicz krzywą ruchu ust dla sceny', group: 'scena' },

  { keys: 'T', description: 'Otwórz tryb Telepromptera (szybkie nagrywanie)', group: 'inne' },
  { keys: 'R', description: 'Nagraj / stop mikrofon dla wybranej sceny', group: 'inne' },
  { keys: '?', description: 'Centrum pomocy: przewodnik, skróty, co nowego', group: 'inne' },
];

/** Filtrowanie po tekście i po skrócie — jedno pole na wszystko. */
export function filterShortcuts(entries: ShortcutEntry[], query: string): ShortcutEntry[] {
  const needle = query.trim().toLocaleLowerCase('pl-PL');
  if (!needle) return entries;
  return entries.filter((entry) =>
    `${entry.keys} ${entry.description}`.toLocaleLowerCase('pl-PL').includes(needle)
  );
}

/** Grupowanie w kolejności z `SHORTCUT_GROUPS`; puste grupy znikają. */
export function groupShortcuts(entries: ShortcutEntry[]): Array<ShortcutGroup & { items: ShortcutEntry[] }> {
  return SHORTCUT_GROUPS.map((group) => ({
    ...group,
    items: entries.filter((entry) => entry.group === group.id),
  })).filter((group) => group.items.length > 0);
}

/** Ile jest skrótów łącznie — do podpisu „N skrótów”. */
export function countShortcuts(entries: ShortcutEntry[] = SHORTCUTS): number {
  return entries.length;
}
