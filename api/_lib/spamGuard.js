// Antyspam dla zgłoszeń historii. Jeden moduł, żeby reguły były w jednym miejscu
// i żeby dały się przetestować bez bazy.
//
// Co łapie (każda warstwa osobno, suma decyduje o wyniku):
//  1. honeypot          — ukryte pole wypełnione przez bota,
//  2. czas wypełnienia  — formularz wysłany w < 4 s od otwarcia = bot,
//  3. zbyt szybko       — ta sama osoba wysyła częściej niż co 20 s,
//  4. limit godzinowy   — 3 zgłoszenia na godzinę,
//  5. limit dzienny     — 6 zgłoszeń na dobę,
//  6. duplikaty treści  — ten sam tytuł albo bardzo podobna treść,
//  7. powtarzalne znaki — „aaaaaaa”, „kiedy waliem koniakiedy waliem konia”,
//  8. brak wartości     — sama emotka, same znaki interpunkcyjne,
//  9. blokada           — po 3 podejrzanych zgłoszeniach drobna przerwa.

/** Ile czasu musi minąć od otwarcia formularza do wysłania. */
export const MIN_FILL_MS = 4000;
/** Najkrótszy odstęp między dwoma zgłoszeniami tej samej osoby. */
export const MIN_GAP_MS = 20_000;
export const MAX_PER_HOUR = 3;
export const MAX_PER_DAY = 6;
/** Po tylu podejrzanych zgłoszeniach blokujemy na krótko. */
export const STRIKES_FOR_BLOCK = 3;
export const BLOCK_MS = 60 * 60 * 1000;

/** Usuwa znaki interpunkcyjne, spacje i wielkość liter — do porównań. */
export function normalizeForCompare(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // „ł” nie ma rozkładu Unicode (nie da się go zapisać jako l + ogonek),
    // więc trzeba je podmienić ręcznie — inaczej porównania tytułów nie łapią
    // wariantów „klucze”/„kłucze”.
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9ąćęłńóśźż]+/gi, '');
}

/** 0..1 — jak bardzo dwie treści są podobne (współczynnik Dice’a na dwuznakach). */
export function similarity(a, b) {
  const x = normalizeForCompare(a);
  const y = normalizeForCompare(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return x === y ? 1 : 0;
  const bigrams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const key = s.slice(i, i + 2);
      out.set(key, (out.get(key) || 0) + 1);
    }
    return out;
  };
  const bx = bigrams(x);
  const by = bigrams(y);
  let overlap = 0;
  for (const [key, count] of bx) {
    const other = by.get(key);
    if (other) overlap += Math.min(count, other);
  }
  return (2 * overlap) / (x.length - 1 + (y.length - 1));
}

/**
 * Czy jedna treść jest po prostu drugą powtórzoną kilka razy?
 * Dice na dwuznakach tego nie widzi (długi tekst „rozmywa” wynik), a to
 * najczęstszy spam: „kiedy waliem koniakiedy waliem konia”.
 */
export function isRepeatedCopy(shortText, longText) {
  const a = normalizeForCompare(shortText);
  const b = normalizeForCompare(longText);
  if (a.length < 8 || b.length < 8) return false;
  if (b.length < a.length * 1.5) return false;
  // Policz, ile razy krótszy tekst mieści się w dłuższym.
  let count = 0;
  let idx = b.indexOf(a);
  while (idx !== -1) {
    count += 1;
    idx = b.indexOf(a, idx + a.length);
  }
  return count >= 2;
}

/**
 * Wykrywa „wklejone w kółko” i „rozciągnięte litery”.
 * Przykłady: „kiedy waliem koniakiedy waliem konia”, „aaaaaaaa”, „Looooool”.
 */
export function looksRepetitive(text) {
  const s = String(text ?? '').toLowerCase().trim();
  if (!s) return false;

  // Ta sama litera 5+ razy pod rząd.
  if (/(.)\1{4,}/u.test(s)) return true;

  // Ten sam fragment (3+ znaki) powtórzony 3+ razy.
  if (/(.{3,20}?)\1{2,}/u.test(s)) return true;

  // Brak spacji w długim tekście — boty sklejają słowa.
  const words = s.split(/\s+/).filter(Boolean);
  if (s.length > 60 && words.length <= 2) return true;

  // Zbyt mało różnych słów w długim tekście.
  if (words.length >= 8 && new Set(words).size / words.length < 0.35) return true;

  return false;
}

/** Czy tekst ma w ogóle treść (a nie samą emotkę czy przecinki). */
export function hasRealContent(text, minLetters = 3) {
  const letters = String(text ?? '').match(/\p{L}/gu);
  return Boolean(letters && letters.length >= minLetters);
}

/**
 * Główna decyzja. Zwraca:
 *  - { action: 'allow' }
 *  - { action: 'reject', reason, message }        → pokazujemy użytkownikowi błąd
 *  - { action: 'silent-accept', reason }          → botowi udajemy sukces
 */
export function evaluateStorySubmission(input) {
  const {
    formOpenedAt,
    title,
    content,
    honeypot,
    recent = [], // [{ title, content, createdAt(ms), status }]
    now = Date.now(),
    strikes = 0,
    blockedUntil = 0,
  } = input || {};

  if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
    return { action: 'silent-accept', reason: 'honeypot' };
  }

  if (blockedUntil && now < blockedUntil) {
    return {
      action: 'reject',
      reason: 'blocked',
      message: `Za dużo zgłoszeń w krótkim czasie. Spróbuj ponownie po ${new Date(blockedUntil).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.`,
    };
  }

  const opened = Number(formOpenedAt);
  if (Number.isFinite(opened) && opened > 0) {
    const elapsed = now - opened;
    // Ujemny czas = ktoś grzebie w znacznikach; zerowy = formularz nie zdążył się pokazać.
    if (elapsed < 0 || elapsed < MIN_FILL_MS) {
      return { action: 'silent-accept', reason: 'too-fast-form' };
    }
  }

  if (!hasRealContent(title, 3) || !hasRealContent(content, 20)) {
    return {
      action: 'reject',
      reason: 'no-content',
      message: 'Wpisz tytuł i historię normalnymi słowami — same emotki nie wystarczą.',
    };
  }

  if (looksRepetitive(title) || looksRepetitive(content) || isRepeatedCopy(title, content) || isRepeatedCopy(content.slice(0, 60), content)) {
    return {
      action: 'reject',
      reason: 'repetitive',
      message: 'Ten tekst wygląda na wklejony w kółko. Napisz historię po swojemu.',
    };
  }

  const titleKey = normalizeForCompare(title);
  const sorted = [...recent].sort((a, b) => b.createdAt - a.createdAt);

  const lastAny = sorted[0];
  if (lastAny && now - lastAny.createdAt < MIN_GAP_MS) {
    return {
      action: 'reject',
      reason: 'too-soon',
      message: 'Właśnie wysłałeś historię. Odczekaj chwilę przed następną.',
    };
  }

  const lastHour = sorted.filter((r) => now - r.createdAt < 60 * 60 * 1000).length;
  if (lastHour >= MAX_PER_HOUR) {
    return {
      action: 'reject',
      reason: 'hour-limit',
      message: `Maksymalnie ${MAX_PER_HOUR} historie na godzinę. Wróć za jakiś czas!`,
    };
  }

  const lastDay = sorted.filter((r) => now - r.createdAt < 24 * 60 * 60 * 1000).length;
  if (lastDay >= MAX_PER_DAY) {
    return {
      action: 'reject',
      reason: 'day-limit',
      message: `Maksymalnie ${MAX_PER_DAY} historii na dobę — tyle wystarczy.`,
    };
  }

  // Duplikaty: ten sam tytuł (także po sklejeniu i bez znaków) albo bardzo podobna treść.
  for (const r of sorted) {
    if (now - r.createdAt > 24 * 60 * 60 * 1000) continue;
    if (normalizeForCompare(r.title) === titleKey) {
      return {
        action: 'reject',
        reason: 'duplicate-title',
        message: 'Historia o tym tytule już do nas trafiła. Zmień tytuł albo rozwiń inną historię.',
      };
    }
    if (similarity(r.content, content) >= 0.85) {
      return {
        action: 'reject',
        reason: 'duplicate-content',
        message: 'Bardzo podobna historia już do nas trafiła. Napisz coś nowego!',
      };
    }
  }

  // Powtarzające się podejrzane próby → krótka przerwa.
  if (strikes >= STRIKES_FOR_BLOCK) {
    return {
      action: 'reject',
      reason: 'strikes',
      message: 'Wykryliśmy kilka nieudanych prób. Zrób sobie krótką przerwę i wróć.',
    };
  }

  return { action: 'allow' };
}
