// Antyspam dla zgłoszeń historii.
//
// ZASADA NADRZĘDNA: prawdziwy człowiek MUSI móc wysłać historię.
// Wolimy wpuścić jednego spamera do kolejki „Do sprawdzenia” (jedno kliknięcie
// w studio), niż odciąć kogoś, kto napisał 600 znaków o tym, jak zgubił klucze.
//
// Dlatego decyzje są dwustanowe:
//   allow     → zapisze się normalnie (status 'new'),
//   review    → ZAPISZE SIĘ, ale z notatką antyspamu (“do sprawdzenia”),
//   reject    → jedyny przypadek, gdy nic nie zapisujemy: powtórzony spam
//               albo kobieta/bot wysyłający bez przerwy. Zawsze z komunikatem,
//               nigdy po cichu.
//
// Wcześniejsza wersja „udawała sukces” botom (201 + nic nie zapisywała).
// Efekt: kolega kliknął „Wyślij”, zobaczył „wysłano”, a historia przepadła.
// To było gorsze niż spam.

/** Zgłoszenia krótsze niż to nie mają szans być historią. */
export const MIN_TITLE = 3;
export const MIN_CONTENT = 30;
export const MAX_CONTENT = 6000;

/** Ile zgłoszeń dziennie, zanim zaczniemy przepuszczać do „do sprawdzenia”. */
export const SOFT_MAX_PER_DAY = 8;

/** Po tylu podejrzanych zgłoszeniach blokada. */
export const STRIKES_FOR_BLOCK = 3;
export const BLOCK_MS = 60 * 60 * 1000;

/** Usuwa znaki interpunkcyjne, spacje i wielkość liter — do porównań. */
export function normalizeForCompare(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // „ł” nie ma rozkładu Unicode, więc trzeba je podmienić ręcznie.
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9ąćęłńóśźż]+/gi, '');
}

/** 0..1 — jak podobne są dwie treści (Dice na dwuznakach). */
export function similarity(a, b) {
  const x = normalizeForCompare(a);
  const y = normalizeForCompare(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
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
 * Czy jedna treść jest drugą powtórzoną kilka razy?
 * „kiedy waliem koniakiedy waliem konia” — Dice tego nie widzi.
 */
export function isRepeatedCopy(shortText, longText) {
  const a = normalizeForCompare(shortText);
  const b = normalizeForCompare(longText);
  if (a.length < 8 || b.length < 8) return false;
  if (b.length < a.length * 1.5) return false;
  let count = 0;
  let idx = b.indexOf(a);
  while (idx !== -1) {
    count += 1;
    idx = b.indexOf(a, idx + a.length);
  }
  return count >= 2;
}

/**
 * Wykrywa wyłącznie SYGNATURY BOTA:
 *  - ta sama litera 7+ razy („aaaaaa”, „SOOOOOOO”),
 *  - ten sam fragment 3+ znaków dokładnie powtórzony 3+ razy,
 *  - długi tekst sklejony bez ani jednej spacji.
 *
 * Czego CELOWO nie łapie (wcześniej łapało i blokowało ludzi):
 *  - słów z przedłużonymi literami („Nooooo ale urwał!”),
 *  - krótkich powtórzeń w normalnym zdaniu („tak, tak, tak myślałem”),
 *  - niskiej różnorodności słów w opowiadaniu.
 * Spam z niską różnorodnością i tak wyląduje w „do sprawdzenia”,
 * więc nie musimy go odrzucać.
 */
export function looksRepetitive(text) {
  const s = String(text ?? '').toLowerCase().trim();
  if (!s) return false;

  // Ta sama litera 8+ razy pod rząd. Próg celowo wysoki: „Nooooo!”, „Loooool”
  // i „taaaak” to normalny polski, a boty sypią „aaaaaaaaaa…”.
  if (/(.)\1{6,}/u.test(s)) return true;

  // Ten sam fragment powtórzony trzy razy DOKŁADNIE pod rząd.
  if (/(.{3,24}?)\1{2,}/u.test(s)) return true;

  // Długi ciąg bez spacji (boty sklejają wszystko w jedno „słowo”).
  const words = s.split(/\s+/).filter(Boolean);
  if (s.length > 80 && words.length <= 2) return true;

  return false;
}

/**
 * Czy tekst to w kółko te same dwa–trzy słowa?
 * „kiedy waliem konia kiedy waliem konia kiedy waliem konia” — tak.
 * „Wpadka po schodach zdarzyła się w mojej szkole…” — nie, ma dziesiątki słów.
 *
 * Sprawdzamy tylko DŁUŻSZE teksty (40+ znaków) i bardzo niską różnorodność,
 * żeby nie karać krótkich, konkretnych wpisów.
 */
export function isLowDiversity(text) {
  const s = normalizeForCompare(text);
  if (s.length < 40) return false;
  const words = String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((w) => normalizeForCompare(w))
    .filter((w) => w.length > 1);
  if (words.length < 6) return false;
  return new Set(words).size <= 4;
}

/**
 * Krótki wpis złożony głównie z przekleństw — to nie historia, to zaczepka.
 * Sprawdzamy tylko gdy tekst jest krótki (< 80 znaków); dłuższa historia
 * z przekleństwem w środku przechodzi normalnie (to styl, nie spam).
 */
export function isProfanityOnly(text) {
  const s = String(text ?? '').toLowerCase();
  if (s.length >= 80) return false;
  const words = s.split(/[^a-ząćęłńóśźż]+/i).filter((w) => w.length > 2);
  if (words.length === 0) return false;
  const bad = words.filter((w) => /^(chuj|huj|kurwa|jebać|jebac|jebany|pierdol|pizda|skurwysyn)/.test(w)).length;
  return bad >= 2;
}

/** Czy tekst ma w ogóle liter (a nie same emotki / przecinki). */
export function hasRealContent(text, minLetters) {
  const letters = String(text ?? '').match(/\p{L}/gu);
  return Boolean(letters && letters.length >= minLetters);
}

/** Średnia długość zdania — boty nie stawiają kropek. */
function sentenceQuality(text) {
  const s = String(text ?? '').trim();
  const sentences = s.split(/[.!?…]+/).map((x) => x.trim()).filter(Boolean);
  const withCapitals = sentences.filter((x) => /^\p{Lu}/u.test(x)).length;
  return {
    sentences: sentences.length,
    avgLength: sentences.length ? s.length / sentences.length : s.length,
    ratioCapitalized: sentences.length ? withCapitals / sentences.length : 0,
  };
}

/** Powody „do sprawdzenia” — wszystkie nieblokujące, każdy wart jeden rzut oka. */
function reviewReasons({ title, content, formOpenedAt, now, recent }) {
  const reasons = [];

  // Za krótkie jak na historię. NIE blokujemy — krótka anegdota bywa dobra —
  // ale 80 znaków to zwykle żart, a nie materiał na odcinek. Właściciel
  // decyduje jednym klikiem w studio.
  if (content.trim().length < 200) reasons.push('bardzo-krotkie');

  // Formularz wypełniony podejrzanie szybko — MOŻE bot, ale człowiek, któremu
  // przeglądarka odtworzyła szkic z localStorage, też bywa szybki. Nie blokujemy.
  const opened = Number(formOpenedAt);
  if (Number.isFinite(opened) && opened > 0 && now - opened >= 0 && now - opened < 4000) {
    reasons.push('szybkie-formularz');
  }

  if (looksRepetitive(title) || looksRepetitive(content)) {
    reasons.push('powtorzenia');
  }

  // Ten sam tytuł w ciągu doby — może ktoś wysłał dwa razy przez pomyłkę.
  const titleKey = normalizeForCompare(title);
  if (recent.some((r) => normalizeForCompare(r.title) === titleKey)) {
    reasons.push('ten-sam-tytul');
  }

  // Bardzo podobna treść w ciągu doby.
  if (recent.some((r) => similarity(r.content, content) >= 0.85)) {
    reasons.push('podobna-tresc');
  }

  // Kilka zgłoszeń z rzędu w krótkim czasie, ale nie tyle, żeby blokować.
  const lastHour = recent.filter((r) => now - r.createdAt < 60 * 60 * 1000).length;
  if (lastHour >= 3) reasons.push('kilka-na-godzine');

  const lastDay = recent.filter((r) => now - r.createdAt < 24 * 60 * 60 * 1000).length;
  if (lastDay >= SOFT_MAX_PER_DAY) reasons.push('duzo-na-dobe');

  // Zero interpunkcji w długim tekście — typowe dla wklejonego szumu.
  // Tylko przy dłuższym tekście, żeby nie karać krótkich wpisów bez kropek.
  if (content.length > 200) {
    const q = sentenceQuality(content);
    if (q.sentences <= 1 && !/[.!?…]/.test(content)) reasons.push('brak-zdan');
  }

  return reasons;
}

/**
 * Pasmo jednej sylaby: „cipacipacipa”, „lalalalala”, „babababa”.
 * To nie literówka, nie styl — takiego tekstu nikt nie pisze ręcznie.
 * Sprawdzamy tylko, gdy tekst jest złożony z POWTARZAJĄCEGO się wzorca
 * i nie ma choćby kilku różnych słów (żeby „Wpadka po schodach” nie wpadła).
 */
export function isSyllableLoop(text) {
  const s = normalizeForCompare(text);
  if (s.length < 8) return false;
  // Najkrótszy okres, który pokrywa cały napis.
  const period = shortestPeriod(s);
  if (!period || period > 6) return false;
  // „cipacipa” → okres 4, 2 powtórzenia. Wymagamy 4+ powtórzeń (16+ znaków),
  // bo przy 2 powtórzeniach zwykłe słowa też by wpadały („mamamama”).
  // Dodatkowo tekst musi być W CAŁOŚCI z tego wzorca — czyli nie ma w nim
  // ani jednego innego słowa. To wyklucza normalne zdania.
  return s.length / period >= 4;
}

/** Długość najkrótszego okresu pokrywającego cały napis (KMP). */
function shortestPeriod(s) {
  const n = s.length;
  const fail = new Array(n).fill(0);
  for (let i = 1, k = 0; i < n; i++) {
    while (k > 0 && s[i] !== s[k]) k = fail[k - 1];
    if (s[i] === s[k]) k += 1;
    fail[i] = k;
  }
  const period = n - fail[n - 1];
  return n % period === 0 ? period : 0;
}

/**
 * Ten sam krótki wzorzec w tytule i treści. Przypadek z ataku:
 * tytuł „cipa”, treść „cipacipacipacipa” — każdy element osobno jest za krótki
 * dla innych reguł, ale razem to oczywisty szum.
 */
export function isSamePatternSpam(title, content) {
  const t = normalizeForCompare(title);
  const c = normalizeForCompare(content);
  if (t.length < 3 || c.length < 8) return false;
  // Krótki tytuł (≤ 8 znaków) powtórzony w treści 3+ razy — to szum.
  // „cipa” w „cipacipacipacipa”, „cipacipa” w „cipacipacipacipa”.
  if (t.length > 8) return false;
  let count = 0;
  let idx = c.indexOf(t);
  while (idx !== -1) {
    count += 1;
    if (count >= 3) return true;
    idx = c.indexOf(t, idx + 1);
  }
  return false;
}

/**
 * Znane frazy trolla. Nie da się ich wszystkich przewidzieć, ale te powtarzają
 * się co do słowa — a bot/troll nie kombinuje, kopiuje. Lista jest celowo
 * krótka i konkretna, żeby nie łapać przypadkiem normalnych historii.
 */
const KNOWN_SPAM_PHRASES = [/waliem\s+konia/i, /wali[łl]em\s+konia/i, /jeba[cć]\s+ten\s+kana[łl]/i];

export function matchesKnownPhrase(text) {
  const s = String(text ?? '');
  return KNOWN_SPAM_PHRASES.some((re) => re.test(s));
}

/** Czy to ten sam spam, który już odrzuciliśmy — z tolerancją na warianty. */
function matchesKnownSpam({ title, content }, recent) {
  if (matchesKnownPhrase(title) || matchesKnownPhrase(content)) return true;
  const t = normalizeForCompare(title);
  const c = normalizeForCompare(content);
  return recent.some((r) => {
    if (r.status !== 'spam') return false;
    if (!t || !c) return false;
    // Identyczny tytuł LUB wklejona w kółko ta sama treść.
    if (normalizeForCompare(r.title) === t) return true;
    if (isRepeatedCopy(r.title, content) || isRepeatedCopy(r.title, title)) return true;
    return similarity(r.content, content) >= 0.9;
  });
}

/**
 * Główna decyzja. Zwraca jedno z:
 *   { action: 'allow',  reasons: [] }
 *   { action: 'review', reasons: [...], message? }   → zapisujemy z notatką
 *   { action: 'reject', reason, message }             → nic nie zapisujemy
 */
/**
 * TWARDY LIMIT POWODZI. To jedyne miejsce, gdzie „człowiek zawsze przechodzi”
 * przestaje obowiązywać — bo nikt nie pisze 10 historii w 10 minut.
 *
 * Kontekst: ktoś wrzucił 16 zgłoszeń z jednego IP w 4 minuty, każde z nich
 * grzecznie lądowało w bazie jako „Do sprawdzenia”. Notatka nie jest karą —
 * trollowi wszystko jedno, a właściciel musi to ręcznie usunąć.
 *
 * Progi dobrane tak, żeby nie uderzyć w normalne użycie:
 *  - ponad 12 zgłoszeń w ciągu doby → blokada do jutra,
 *  - 8+ zgłoszeń w ciągu godziny → blokada na godzinę.
 * Prawdziwy autor pisze 1–3 historie. Zapas jest ogromny.
 */
export const FLOOD_PER_HOUR = 8;
export const FLOOD_PER_DAY = 12;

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

  // Honeypot: człowiek nigdy nie wypełnia ukrytego pola. Zero zapisu, zero
  // komunikatu o sukcesie — ale też nie odrzucamy „z błędem”, bo bot ma się
  // tylko domyślić, że nie warto. Zapisujemy zdarzenie do statystyk.
  if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
    return { action: 'reject', reason: 'honeypot', silent: true, message: '' };
  }

  // ── Blokady twarde (naprawdę trzeba kogoś powstrzymać) ──────────────────
  if (blockedUntil && now < blockedUntil) {
    return {
      action: 'reject',
      reason: 'blocked',
      message: 'Za dużo zgłoszeń w krótkim czasie z tego adresu. Spróbuj ponownie za około godzinę.',
    };
  }

  // Powódź: za dużo zgłoszeń w krótkim oknie. Twarda blokada, bo tu nie ma
  // wątpliwości — to nie czyjaś historia, tylko seryjne wrzucanie.
  const inLastHour = recent.filter((r) => now - r.createdAt < 60 * 60 * 1000).length;
  const inLastDay = recent.filter((r) => now - r.createdAt < 24 * 60 * 60 * 1000).length;
  if (inLastHour >= FLOOD_PER_HOUR) {
    return {
      action: 'reject',
      reason: 'flood-hour',
      message: 'Wysłałeś bardzo dużo historii w ostatniej godzinie. Wróć za godzinę — serio, tyle tekstu się nie pisze w 5 minut.',
    };
  }
  if (inLastDay >= FLOOD_PER_DAY) {
    return {
      action: 'reject',
      reason: 'flood-day',
      message: 'Dziś wysłałeś już bardzo dużo historii. Wróć jutro — nic nie ucieknie.',
    };
  }

  // Znany spam (fraza trolla albo powtórka odrzuconego) — nie zapisujemy w kółko.
  // Sprawdzamy zawsze, także gdy w oknie 24h nie ma jeszcze żadnego wiersza.
  if (matchesKnownSpam({ title, content }, recent)) {
    return {
      action: 'reject',
      reason: 'known-spam',
      message: 'Ta historia została już zgłoszona i odrzucona.',
    };
  }

  if (strikes >= STRIKES_FOR_BLOCK) {
    return {
      action: 'reject',
      reason: 'strikes',
      message: 'Kilka zgłoszeń z tego adresu zostało odrzuconych. Odczekaj godzinę i wróć.',
    };
  }

  // ── Walidacja treści — komunikat, nie ciche odrzucenie ──────────────────
  if (!hasRealContent(title, MIN_TITLE)) {
    return {
      action: 'reject',
      reason: 'no-title',
      message: 'Tytuł musi zawierać chociaż kilka liter.',
    };
  }
  if (!hasRealContent(content, 20)) {
    return {
      action: 'reject',
      reason: 'no-content',
      message: 'Treść musi zawierać chociaż kilka liter — same emotki nie wystarczą.',
    };
  }

  // Tekst złożony z tych samych dwóch–trzech słów to nie historia, tylko szum.
  // Odrzucamy z jasnym komunikatem — nie po cichu.
  if (isLowDiversity(content) || (isLowDiversity(title) && looksRepetitive(content))) {
    return {
      action: 'reject',
      reason: 'gibberish',
      message: 'Ta treść to te same słowa w kółko. Napisz historię swoimi słowami — nawet krótko.',
    };
  }

  // Pasmo jednej sylaby: „cipacipacipacipa” — nie historia, tylko szum.
  if (isSyllableLoop(title) || isSyllableLoop(content) || isSamePatternSpam(title, content)) {
    return {
      action: 'reject',
      reason: 'syllable-loop',
      message: 'Ta historia to jedno słowo klepane w kółko. Napisz, co się faktycznie stało.',
    };
  }

  // Krótka zaczepka z samych przekleństw — nie historia. Komunikat, nie cisza.
  // Liczy się CAŁOŚĆ wpisu (tytuł + treść), bo ludzie klną w obu miejscach.
  if (content.length < 80 && isProfanityOnly(`${title} ${content}`)) {
    return {
      action: 'reject',
      reason: 'profanity',
      message: 'To nie jest historia, tylko zaczepka. Napisz, co się faktycznie stało.',
    };
  }

  // ── Wszystko inne: ZAPISUJEMY. Podejrzane trafia do „do sprawdzenia”. ──
  const reasons = reviewReasons({
    title,
    content,
    formOpenedAt,
    now,
    recent: recent.map((r) => ({
      ...r,
      createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.parse(r.created_at) || 0,
    })),
  });

  if (reasons.length > 0) {
    return { action: 'review', reasons };
  }

  return { action: 'allow', reasons: [] };
}

/** Ludzki opis powodów, wrzucany do `admin_note` w studio. */
export function describeReview(reasons) {
  const labels = {
    'szybkie-formularz': 'formularz wysłany bardzo szybko',
    powtorzenia: 'powtórzone fragmenty / rozciągnięte litery',
    'ten-sam-tytul': 'ten sam tytuł już był w ciągu doby',
    'podobna-tresc': 'bardzo podobna treść była już w ciągu doby',
    'kilka-na-godzine': '3+ zgłoszenia w godzinie',
    'duzo-na-dobe': '8+ zgłoszeń w dobie',
    'brak-zdan': 'brak interpunkcji w długim tekście',
    'bardzo-krotkie': 'bardzo krótkie (poniżej 200 znaków) — sprawdź, czy to historia',
  };
  return `Do sprawdzenia: ${(reasons || []).map((r) => labels[r] || r).join(', ')}`;
}
