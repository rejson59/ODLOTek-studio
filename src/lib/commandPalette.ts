/**
 * Paleta poleceń (#29) — `Ctrl/Cmd + K`.
 *
 * Zamiast szukać przycisku w pięciu zakładkach, wpisujesz „zablokuj” albo „eksport”.
 * Wyszukiwanie jest odporne na polskie znaki („zablokuj” znajdzie „Zablokuj scenę”,
 * „glosnosc” znajdzie „Głośność”) i premiuje trafienia na początku wyrazu.
 * Ostatnio używane polecenia lądują na górze, bo w praktyce używa się kilku.
 */

export interface CommandDef {
  id: string;
  label: string;
  group: string;
  /** Dodatkowe słowa kluczowe (synonimy, angielskie nazwy). */
  keywords?: string[];
  /** Co się stanie — dopisek po prawej. */
  hint?: string;
  /** Skrót klawiszowy, jeśli polecenie go ma. */
  shortcut?: string;
  /** Polecenie niedostępne w danej chwili (np. brak nagrania). */
  disabled?: boolean;
}

export interface CommandMatch {
  command: CommandDef;
  score: number;
}

export const COMMAND_RECENTS_KEY = 'odlotek.commandRecents.v1';
export const MAX_RECENTS = 8;

/** Normalizacja: małe litery, bez ogonków, pojedyncze spacje. */
export function normalizeCommandText(text: string): string {
  return (text || '')
    .toLocaleLowerCase('pl-PL')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

function subsequenceScore(needle: string, haystack: string): number {
  let i = 0;
  let gaps = 0;
  let lastIndex = -1;
  for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
    if (haystack[j] === needle[i]) {
      if (lastIndex >= 0) gaps += j - lastIndex - 1;
      lastIndex = j;
      i += 1;
    }
  }
  if (i < needle.length) return 0;
  return Math.max(1, 12 - gaps);
}

/** Ocena jednego polecenia: 0 = brak trafienia. */
export function scoreCommand(command: CommandDef, query: string): number {
  const q = normalizeCommandText(query);
  if (!q) return 1;
  const label = normalizeCommandText(command.label);
  const group = normalizeCommandText(command.group);
  const keywords = (command.keywords ?? []).map(normalizeCommandText);
  const haystack = [label, group, ...keywords].join(' ');

  let score = 0;
  if (label === q) score = 100;
  else if (label.startsWith(q)) score = 90;
  else if (label.split(' ').some((word) => word.startsWith(q))) score = 80;
  else if (label.includes(q)) score = 60;
  else if (keywords.some((word) => word === q)) score = 55;
  else if (keywords.some((word) => word.startsWith(q))) score = 50;
  else if (group.startsWith(q)) score = 40;
  else if (haystack.includes(q)) score = 30;
  else score = subsequenceScore(q, haystack) * 0.8;

  // Krótsza etykieta = mniej szumu, więc lekka premia.
  if (score > 0) score += Math.max(0, 12 - label.length / 4);
  return Math.round(score * 10) / 10;
}

export interface SearchOptions {
  recents?: string[];
  limit?: number;
  /** Pokaż też polecenia niedostępne (są wtedy wyszarzone). */
  includeDisabled?: boolean;
}

/** Wyszukiwanie: trafienia po ocenie, potem ostatnio używane, potem alfabet. */
export function searchCommands(
  commands: CommandDef[],
  query: string,
  options: SearchOptions = {}
): CommandMatch[] {
  const { recents = [], limit = 12, includeDisabled = true } = options;
  const recentRank = new Map(recents.map((id, index) => [id, index]));
  const matches: CommandMatch[] = [];
  for (const command of commands) {
    if (!includeDisabled && command.disabled) continue;
    const score = scoreCommand(command, query);
    if (score <= 0) continue;
    const recentBoost = recentRank.has(command.id) ? 6 - (recentRank.get(command.id) as number) : 0;
    matches.push({ command, score: score + recentBoost });
  }
  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const ra = recentRank.has(a.command.id) ? (recentRank.get(a.command.id) as number) : 99;
    const rb = recentRank.has(b.command.id) ? (recentRank.get(b.command.id) as number) : 99;
    if (ra !== rb) return ra - rb;
    return a.command.label.localeCompare(b.command.label, 'pl');
  });
  return matches.slice(0, limit);
}

/** Grupy do wyświetlenia (kolejność pierwszego wystąpienia). */
export function groupMatches(matches: CommandMatch[]): Array<{ group: string; items: CommandMatch[] }> {
  const order: string[] = [];
  const buckets = new Map<string, CommandMatch[]>();
  for (const match of matches) {
    const group = match.command.group;
    if (!buckets.has(group)) {
      buckets.set(group, []);
      order.push(group);
    }
    buckets.get(group)!.push(match);
  }
  return order.map((group) => ({ group, items: buckets.get(group)! }));
}

/** Przesuwa zaznaczenie w liście z zawijaniem. */
export function moveSelection(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return ((index + delta) % length + length) % length;
}

export function pushRecent(recents: string[], id: string, max = MAX_RECENTS): string[] {
  if (!id) return recents;
  return [id, ...recents.filter((entry) => entry !== id)].slice(0, max);
}

export function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(COMMAND_RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string').slice(0, MAX_RECENTS);
  } catch {
    return [];
  }
}

export function persistRecents(recents: string[]): void {
  try {
    localStorage.setItem(COMMAND_RECENTS_KEY, JSON.stringify(recents.slice(0, MAX_RECENTS)));
  } catch {
    /* brak miejsca — lista zostaje w pamięci sesji */
  }
}

/** Domyślne polecenia studia — etykiety po polsku, synonimy po angielsku. */
export function buildStudioCommands(): CommandDef[] {
  return [
    { id: 'scene.add', label: 'Dodaj scenę', group: 'Scena', keywords: ['nowa', 'add scene', 'plus'], shortcut: 'Shift+N' },
    { id: 'scene.duplicate', label: 'Duplikuj scenę', group: 'Scena', keywords: ['kopiuj', 'duplicate'], shortcut: 'Ctrl+D' },
    { id: 'scene.delete', label: 'Usuń scenę', group: 'Scena', keywords: ['delete', 'skasuj'], shortcut: 'Delete' },
    { id: 'scene.lock', label: 'Zablokuj / odblokuj scenę', group: 'Scena', keywords: ['lock', 'klodka', 'zamroz'] },
    { id: 'scene.nextUnrecorded', label: 'Następna scena bez nagrania', group: 'Nagranie', keywords: ['next', 'nagraj', 'record'] },
    { id: 'scene.record', label: 'Nagraj / zatrzymaj nagranie', group: 'Nagranie', keywords: ['record', 'mikrofon', 'mic'], shortcut: 'R' },
    { id: 'scene.copyStaging', label: 'Kopiuj ustawienie sceny', group: 'Scena', keywords: ['staging', 'copy'], shortcut: 'Ctrl+Shift+C' },
    { id: 'scene.pasteStaging', label: 'Wklej ustawienie sceny', group: 'Scena', keywords: ['staging', 'paste'], shortcut: 'Ctrl+Shift+V' },
    { id: 'scene.reframe', label: 'Dopasuj kadr do pionu 9:16', group: 'Scena', keywords: ['reframe', 'pion', 'vertical'] },
    { id: 'view.tab.text', label: 'Panel: Tekst', group: 'Widok', keywords: ['tekst', 'napisy', 'dialog'] },
    { id: 'view.tab.voice', label: 'Panel: Głos', group: 'Widok', keywords: ['voice', 'glos', 'nagranie'] },
    { id: 'view.tab.scene', label: 'Panel: Postacie i kadr', group: 'Widok', keywords: ['cast', 'postacie'] },
    { id: 'view.tab.motion', label: 'Panel: Animacja', group: 'Widok', keywords: ['motion', 'ruch'] },
    { id: 'view.tab.background', label: 'Panel: Tło', group: 'Widok', keywords: ['background', 'tlo'] },
    { id: 'view.tab.fx', label: 'Panel: Kamera', group: 'Widok', keywords: ['camera', 'fx'] },
    { id: 'view.tab.props', label: 'Panel: Rekwizyty', group: 'Widok', keywords: ['props', 'rekwizyt'] },
    { id: 'playback.toggle', label: 'Odtwórz / pauza', group: 'Odtwarzanie', keywords: ['play', 'pause'], shortcut: 'Space' },
    { id: 'playback.scene', label: 'Odtwórz tę scenę', group: 'Odtwarzanie', keywords: ['play scene'] },
    { id: 'episode.export', label: 'Eksportuj MP4', group: 'Odcinek', keywords: ['export', 'mp4', 'render'] },
    { id: 'episode.qa', label: 'Kontrola jakości', group: 'Odcinek', keywords: ['qa', 'audyt', 'bledy'] },
    { id: 'episode.history', label: 'Historia wersji', group: 'Odcinek', keywords: ['history', 'migawka', 'wersje'] },
    { id: 'episode.teleprompter', label: 'Teleprompter', group: 'Odcinek', keywords: ['prompter', 'czytanie'] },
    { id: 'episode.picker', label: 'Zmień odcinek', group: 'Odcinek', keywords: ['switch', 'lista odcinkow'] },
    { id: 'app.undo', label: 'Cofnij', group: 'Edycja', keywords: ['undo', 'cofnij'], shortcut: 'Ctrl+Z' },
    { id: 'app.redo', label: 'Ponów', group: 'Edycja', keywords: ['redo'], shortcut: 'Ctrl+Y' },
    { id: 'scene.lipSync', label: 'Auto lip-sync sceny', group: 'Scena', keywords: ['lip', 'usta', 'sync', 'mowa'], shortcut: 'Ctrl+L' },
    { id: 'scene.isolate', label: 'Izolacja elementu', group: 'Scena', keywords: ['isolate', 'izolacja', 'solo', 'przyciemnij'], shortcut: 'I' },
    { id: 'app.shortcuts', label: 'Pomoc: skróty klawiszowe', group: 'Pomoc', keywords: ['shortcuts', 'skroty', 'help', 'pomoc'], shortcut: '?' },
    { id: 'app.changelog', label: 'Co nowego', group: 'Pomoc', keywords: ['changelog', 'nowosci', 'zmiany'] },
    { id: 'app.tutorial', label: 'Przewodnik po studiu', group: 'Pomoc', keywords: ['tutorial', 'przewodnik', 'onboarding'] },
  ];
}
