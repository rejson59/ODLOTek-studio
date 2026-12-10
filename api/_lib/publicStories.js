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
    // Tylko do sortowania po stronie serwera — nie wychodzi do klienta.
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : null,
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
 * Kolejność na stronie głównej.
 *
 * Priorytet ma RĘCZNA kolejność (`sort_order`, mniejsza liczba = wyżej):
 * właściciel ustawia ją strzałkami w panelu, bo chce decydować, co ludzie
 * zobaczą najpierw — nie algorytm. Wiersze bez `sort_order` spadają niżej
 * i układają się po staremu: to, co się robi, najwyżej; niżej plany,
 * na końcu nowe zgłoszenia. W obrębie grupy zostaje kolejność z bazy
 * (najnowsze pierwsze).
 *
 * Grupowanie robimy tutaj, a nie tylko w SQL, bo „Pokaż więcej” dokleja
 * kolejne strony — bez tego druga porcja zaczynałaby listę od nowa.
 */
const STATUS_ORDER = { processing: 0, planned: 1, new: 2 };

export function sortByStatusPriority(stories) {
  return [...stories].sort((a, b) => {
    const am = a.sortOrder;
    const bm = b.sortOrder;
    const aHas = typeof am === 'number' && Number.isFinite(am);
    const bHas = typeof bm === 'number' && Number.isFinite(bm);
    // Ręcznie ustawione zawsze przed automatycznymi.
    if (aHas && bHas) return am - bm;
    if (aHas) return -1;
    if (bHas) return 1;
    return (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
  });
}
