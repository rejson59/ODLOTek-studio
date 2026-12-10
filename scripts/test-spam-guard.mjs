import assert from 'node:assert/strict';
import {
  describeReview,
  evaluateStorySubmission,
  hasRealContent,
  isLowDiversity,
  isRepeatedCopy,
  looksRepetitive,
  normalizeForCompare,
  similarity,
} from '../api/_lib/spamGuard.js';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const base = {
  formOpenedAt: NOW - 30_000,
  title: 'Jak zgubiłem klucze w tramwaju',
  content:
    'Wsiadłem do tramwaju numer 7, wysiadłem na rynku i dopiero po godzinie zorientowałem się, że kluczy nie ma w kieszeni. Wróciłem na pętlę i leżały na ławce. Do dziś nie wiem, jak to się stało.',
  now: NOW,
};

// ── narzędzia ───────────────────────────────────────────────────────────────
assert.equal(normalizeForCompare('Żółć! "test"'), 'zolctest');
assert.equal(similarity('to samo', 'to samo'), 1);
assert.ok(similarity('zupełnie inna historia o psie', 'rachunek za prąd i woda') < 0.4);
assert.equal(isRepeatedCopy('kiedy waliem konia', 'kiedy waliem konia kiedy waliem konia'), true);
assert.equal(isRepeatedCopy('sushi', 'to jest zupełnie inna historia o sushi w mieście'), false);
assert.equal(hasRealContent('🤣🤣🤣', 3), false);
assert.equal(hasRealContent('...!!!---', 3), false);
assert.equal(hasRealContent('Bardzo długa historia', 3), true);

// ── REGRESJA: to NIE MOŻE blokować prawdziwych historii ─────────────────────
// Przypadek zgłoszony przez użytkownika: kolega napisał historię, zobaczył
// „wysłano”, a historia przepadła (dostała ciche 201 i nie trafiła do bazy).
// Te przypadki muszą ZAWSZE kończyć się zapisem (allow albo review).
const realPeople = [
  ['szybko wypełniony formularz', { ...base, formOpenedAt: NOW - 1000 }],
  ['wklejony szkic z localStorage', { ...base, formOpenedAt: undefined }],
  ['bez interpunkcji', { ...base, content: 'bylem w sklepie i koleszka mi powiedzial ze mam brudne buty wiec poszedlem do kibla i wyczyscilem je papierem' }],
  ['przedłużone litery', { ...base, title: 'Nooooo ale urwał', content: 'Szef krzyczał tak głośno, że słyszał go cały blok. Nooooo ale urwał, myślałem, że mnie zabije na miejscu.' }],
  ['powtórzenia w zdaniu', { ...base, title: 'Tak, tak, tak myślałem', content: 'Tak, tak, tak myślałem, że to się uda. A potem okazało się, że nie. I tak, tak, tak zostałem z niczym.' }],
  ['krótkie powtórzenie w treści', { ...base, title: 'Kebab po pracy', content: 'Zamówiłem kebab, tak tak tak, i okazało się, że nie mają mięsa. Musiałem jeść samą bułkę z sosem.' }],
  ['same wielkie litery', { ...base, title: 'NIE WIERZE CO SIE STALO', content: 'POSZEDLEM DO PRACY I SZEF MI POWIEDZIAL ZE ZWOLNIA MNIE ZA SPOZNIENIA. NIE WIERZE DO DZISIAJ.' }],
  ['emoji w treści', { ...base, title: 'Wpadka po schodach 😂😂', content: 'Spadłem ze schodów w szkole 😂😂😂 i cała klasa to widziała. Do dziś mi to wypominają 😭' }],
  ['tytuł powtórzony w treści', { ...base, title: 'Wpadka po schodach', content: 'Wpadka po schodach zdarzyła się w mojej szkole. Spadłem przy całej klasie i nauczycielka nawet nie spytała, czy się nie potłukłem.' }],
  ['nowe zgłoszenie po wielu historiach w dobie', { ...base, recent: Array.from({ length: 7 }, (_, i) => ({ title: `inna ${i}`, content: `inna tresc numer ${i} o czyms zupelnie innym`, createdAt: NOW - (i + 1) * 3 * HOUR })) }],
  ['długi tekst z jednym słowem powtórzonym 2×', { ...base, title: 'Historia o psie', content: 'Mój pies uciekł z domu i biegał po całym osiedlu. Biegał biegał, aż w końcu złapałem go przy sklepie. Wtedy okazało się, że ma cudzą obrożę.' }],
];
for (const [label, input] of realPeople) {
  const result = evaluateStorySubmission(input);
  assert.notEqual(result.action, 'reject', `odrzucono prawdziwą historię: ${label}`);
}

// ── Znany spam: odrzucony, ale zawsze z komunikatem (nigdy cicho) ───────────
const knownSpamRow = {
  title: 'kiedy waliem koniakiedy waliem konia',
  content: 'kiedy waliem konia kiedy waliem konia kiedy waliem konia kiedy waliem konia',
  createdAt: NOW - 2 * HOUR,
  status: 'spam',
};
const spamRepeat = evaluateStorySubmission({ ...base, ...{ title: knownSpamRow.title, content: knownSpamRow.content }, recent: [knownSpamRow] });
assert.equal(spamRepeat.action, 'reject');
assert.equal(spamRepeat.reason, 'known-spam');
assert.ok(spamRepeat.message.length > 10, 'komunikat przy znanym spamię');
assert.notEqual(spamRepeat.silent, true, 'odrzucenie nie może być ciche');

// ── Szum: te same słowa w kółko ────────────────────────────────────────────
assert.equal(isLowDiversity('kiedy waliem konia kiedy waliem konia kiedy waliem konia kiedy waliem konia'), true);
assert.equal(isLowDiversity('Wpadka po schodach zdarzyła się w mojej szkole. Spadłem przy całej klasie i nauczycielka nawet nie spytała, czy się nie potłukłem.'), false);
const gibberish = evaluateStorySubmission({
  ...base,
  title: 'kiedy waliem koniakiedy waliem konia',
  content: 'kiedy waliem konia kiedy waliem konia kiedy waliem konia kiedy waliem konia',
});
assert.equal(gibberish.action, 'reject');
// Ta konkretna fraza jest już na liście znanego spamu, więc łapie ją
// wcześniejsza reguła — ważne, że nie zapisujemy i że jest komunikat.
assert.ok(['gibberish', 'known-spam'].includes(gibberish.reason), gibberish.reason);
assert.ok(gibberish.message.length > 10);
assert.notEqual(gibberish.silent, true, 'nigdy cicho');

// Ten sam mechanizm dla treści z tych samych słów, ale bez znanej frazy.
const pureGibberish = evaluateStorySubmission({
  ...base,
  title: 'historyjka',
  content: 'rower rower rower rower rower rower rower rower rower rower',
});
assert.equal(pureGibberish.action, 'reject');
assert.equal(pureGibberish.reason, 'gibberish');
assert.ok(pureGibberish.message.length > 10);

// Krótka zaczepka z przekleństwami.
const profanity = evaluateStorySubmission({
  ...base,
  title: 'najgorszy dzień',
  content: 'Kurwa, chuj, pierdolę to wszystko dzisiaj',
});
assert.equal(profanity.action, 'reject');
assert.equal(profanity.reason, 'profanity');
assert.ok(profanity.message.length > 10);
assert.notEqual(profanity.silent, true);

// Historia z przekleństwem w środku NIE jest blokowana.
assert.notEqual(
  evaluateStorySubmission({
    ...base,
    title: 'Kierowca autobusu',
    content: 'Kurwa, ale mnie wkurzył ten kierowca, bo zamknął mi drzwi przed nosem i musiałem czekać dwadzieścia minut na następny autobus.',
  }).action,
  'reject'
);

// ── Honeypot: jedyny cichy przypadek (bot, nie człowiek) ────────────────────
const bot = evaluateStorySubmission({ ...base, honeypot: 'http://spam.example' });
assert.equal(bot.action, 'reject');
assert.equal(bot.silent, true);

// ── Podejrzane, ale NIE blokowane → zapis z notatką ────────────────────────
const reviewCases = [
  {
    label: 'ten sam tytuł',
    input: { ...base, recent: [{ title: 'JAK ZGUBIŁEM KLUCZE W TRAMWAJU', content: 'coś zupełnie innego', createdAt: NOW - 5 * HOUR, status: 'planned' }] },
    expectedReason: 'ten-sam-tytul',
  },
  {
    label: 'podobna treść',
    input: { ...base, recent: [{ title: 'Inny tytuł', content: base.content.replace('rynek', 'ryneczek'), createdAt: NOW - 5 * HOUR, status: 'new' }] },
    expectedReason: 'podobna-tresc',
  },
  {
    label: 'szybki formularz',
    input: { ...base, formOpenedAt: NOW - 1000 },
    expectedReason: 'szybkie-formularz',
  },
  {
    label: '3 w godzinie',
    input: { ...base, recent: [1, 2, 3].map((i) => ({ title: `t${i}`, content: `c${i} bardzo inna tresc`, createdAt: NOW - i * 10 * 60_000, status: 'new' })) },
    expectedReason: 'kilka-na-godzine',
  },
];
for (const { label, input, expectedReason } of reviewCases) {
  const result = evaluateStorySubmission(input);
  assert.equal(result.action, 'review', `powinno trafić do sprawdzenia: ${label}`);
  assert.ok(result.reasons.includes(expectedReason), `${label}: ${result.reasons}`);
  assert.ok(describeReview(result.reasons).startsWith('Do sprawdzenia'), 'opis dla studio');
}

// ── Twarde limity (naprawdę trzeba kogoś zatrzymać) ────────────────────────
assert.equal(evaluateStorySubmission({ ...base, blockedUntil: NOW + HOUR }).action, 'reject');
assert.equal(evaluateStorySubmission({ ...base, blockedUntil: NOW + HOUR }).reason, 'blocked');
assert.equal(evaluateStorySubmission({ ...base, strikes: 3 }).reason, 'strikes');
const twentyToday = Array.from({ length: 20 }, (_, i) => ({ title: `x${i}`, content: `y${i} tresc`, createdAt: NOW - i * 60_000, status: 'new' }));
assert.equal(evaluateStorySubmission({ ...base, recent: twentyToday }).reason, 'day-limit');

// ── Walidacje z komunikatem ────────────────────────────────────────────────
assert.equal(evaluateStorySubmission({ ...base, title: '🤣🤣🤣' }).reason, 'no-title');
assert.equal(evaluateStorySubmission({ ...base, content: '!!! ... ???' }).reason, 'no-content');

// ── Sygnatury bota ─────────────────────────────────────────────────────────
assert.equal(looksRepetitive('aaaaaaaa'), true);
assert.equal(looksRepetitive('kiedy waliem koniakiedy waliem koniakiedy waliem konia'), true);
assert.equal(looksRepetitive('Normalna historia o tym, jak zabłądziłem w lesie i spotkałem dzika.'), false);
assert.equal(looksRepetitive('Nooooo ale urwał'), false, 'przedłużone litery to nie bot');
assert.equal(looksRepetitive('Looooool ale akcja'), false, 'przedłużone litery to nie bot');

console.log(`Antyspam: ${realPeople.length} prawdziwych historii nigdy nie ginie, spam trafia do sprawdzenia`);
