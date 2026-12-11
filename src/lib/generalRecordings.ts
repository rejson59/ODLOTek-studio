// „Nagrania ogólne” — bank głosu na zapas.
//
// Po co: nagrywasz linijkę, której nie chcesz jeszcze przypisywać do sceny
// (albo w ogóle nie ma jej w żadnym odcinku). Plik audio leci tam, gdzie każde
// inne nagranie (`/api/admin/audio`), a tutaj trzymamy tylko metadane: nazwę,
// długość i datę. Dzięki temu można wrócić do nagrania po tygodniu i wstawić
// je do dowolnej sceny jednym kliknięciem.

export interface GeneralRecording {
  id: string;
  /** Identyfikator pliku audio w chmurze (ten sam, którego używa scena). */
  audioId: string;
  label: string;
  durationSec: number;
  createdAt: number;
  /** Skąd nagranie trafiło do banku — do filtrowania i podpisów w liście. */
  source: 'recording' | 'scene';
}

const STORAGE_KEY = 'odlotek.generalRecordings.v1';
const MAX_ITEMS = 200;

function safeParse(raw: string | null): GeneralRecording[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is GeneralRecording => Boolean(item && item.audioId && item.id))
      .map((item) => ({
        id: String(item.id),
        audioId: String(item.audioId),
        label: String(item.label || 'Nagranie'),
        durationSec: Number(item.durationSec) || 0,
        createdAt: Number(item.createdAt) || Date.now(),
        source: item.source === 'scene' ? 'scene' : 'recording',
      }));
  } catch {
    return [];
  }
}

export function loadGeneralRecordings(): GeneralRecording[] {
  if (typeof localStorage === 'undefined') return [];
  return safeParse(localStorage.getItem(STORAGE_KEY)).sort((a, b) => b.createdAt - a.createdAt);
}

function persist(list: GeneralRecording[]): GeneralRecording[] {
  const trimmed = [...list].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* brak miejsca w localStorage nie może wysypać studia — lista zostaje w pamięci */
  }
  return trimmed;
}

export function addGeneralRecording(input: {
  audioId: string;
  label: string;
  durationSec: number;
  source?: GeneralRecording['source'];
}): GeneralRecording[] {
  const entry: GeneralRecording = {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `gr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    audioId: input.audioId,
    label: input.label.trim() || 'Nagranie',
    durationSec: Math.max(0, input.durationSec || 0),
    createdAt: Date.now(),
    source: input.source === 'scene' ? 'scene' : 'recording',
  };
  // Ten sam plik audio nie może wystąpić dwa razy — inaczej lista puchnie
  // od jednego nagrania zapisanego kilka razy pod rząd.
  const withoutDupe = loadGeneralRecordings().filter((item) => item.audioId !== entry.audioId);
  return persist([entry, ...withoutDupe]);
}

export function renameGeneralRecording(id: string, label: string): GeneralRecording[] {
  return persist(
    loadGeneralRecordings().map((item) => (item.id === id ? { ...item, label: label.trim() || item.label } : item))
  );
}

export function removeGeneralRecording(id: string): GeneralRecording[] {
  return persist(loadGeneralRecordings().filter((item) => item.id !== id));
}

/** „1:07” — do listy nagrań; sekundy pokazujemy dopiero poniżej minuty. */
export function formatRecordingLength(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
