// Only public metadata is ever projected; story text, submitter and notes stay private.
// Tytuł jest zawsze publiczny. `public_title` zostaje na wypadek historii
// sprzed zmiany — wtedy bierzemy je; dla nowych wierszy wystarczy `title`.
export function publicStory(row) {
  const title = typeof row?.public_title === 'string' && row.public_title.trim()
    ? row.public_title
    : row?.title;
  if (!row || typeof title !== 'string' || !title.trim() || !['new', 'planned', 'processing', 'recorded'].includes(row.status)) return null;
  return {
    title: title.slice(0, 120),
    status: row.status,
    videoUrl: row.status === 'recorded' ? safeVideoUrl(row.video_url) : null,
  };
}

export function safeVideoUrl(value) {
  if (!value || typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'instagram.com', 'www.instagram.com'];
    if (url.protocol !== 'https:' || !allowed.includes(host) || url.username || url.password || url.port) return null;
    return url.toString();
  } catch { return null; }
}

/**
 * Kolejność na stronie głównej: to, co się robi, ma być najwyżej; niżej plany,
 * na końcu nowe zgłoszenia. „Zrobione” trafiają między te grupy (są nowsze od
 * planów, więc trzymają miejsce w środku). W obrębie grupy zostaje kolejność
 * z bazy (najnowsze pierwsze). Grupowanie robimy tutaj, a nie tylko w SQL, bo „Pokaż więcej”
 * dokleja kolejne strony — bez tego druga porcja zaczynałaby listę od nowa.
 */
const STATUS_ORDER = { processing: 0, planned: 1, new: 2 };

export function sortByStatusPriority(stories) {
  return [...stories].sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));
}
