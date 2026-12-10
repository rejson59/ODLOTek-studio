import assert from 'node:assert/strict';
import {
  evaluateStorySubmission,
  hasRealContent,
  looksRepetitive,
  isRepeatedCopy,
  normalizeForCompare,
  similarity,
} from '../api/_lib/spamGuard.js';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const base = {
  formOpenedAt: NOW - 30_000,
  title: 'Jak zgubiłem klucze w tramwaju',
  content: 'Wsiadłem do tramwaju numer 7, wysiadłem na rynku i dopiero po godzinie zorientowałem się, że kluczy nie ma w kieszeni. Wróciłem na pętle i leżały na ławce.',
  now: NOW,
};

// --- normalizacja i podobieństwo ---
assert.equal(normalizeForCompare('Żółć! "test"'), 'zolctest');
assert.equal(similarity('to samo', 'to samo'), 1);
// Dice celowo NIE łapie powtórek — od tego jest isRepeatedCopy.
assert.ok(similarity('kiedy waliem konia', 'kiedy waliem konia kiedy waliem konia') > 0.5);
assert.equal(isRepeatedCopy('kiedy waliem konia', 'kiedy waliem konia kiedy waliem konia'), true);
assert.equal(isRepeatedCopy('sushi', 'to jest zupełnie inna historia o sushi w mieście'), false);
assert.ok(similarity('zupełnie inna historia o psie', 'rachunek za prąd i woda') < 0.4);

// --- powtarzalność (przypadek z bazy) ---
assert.equal(looksRepetitive('kiedy waliem koniakiedy waliem koniakiedy waliem konia'), true);
assert.equal(looksRepetitive('aaaaaaaa'), true);
assert.equal(looksRepetitive('Looooooool ale akcja'), true);
assert.equal(looksRepetitive('Normalna historia o tym, jak zabłądziłem w lesie i spotkałem dzika.'), false);

// --- treść ---
assert.equal(hasRealContent('🤣🤣🤣', 3), false);
assert.equal(hasRealContent('...!!!---', 3), false);
assert.equal(hasRealContent('Ok', 3), false);
assert.equal(hasRealContent('Bardzo długa historia', 3), true);

// --- decyzje ---
assert.equal(evaluateStorySubmission(base).action, 'allow');

// honeypot → ciche przyjęcie (bot nie wie, że wpadł)
assert.equal(evaluateStorySubmission({ ...base, honeypot: 'http://spam' }).action, 'silent-accept');
assert.equal(evaluateStorySubmission({ ...base, honeypot: 'http://spam' }).reason, 'honeypot');

// formularz wypełniony w 1 s → bot
assert.equal(evaluateStorySubmission({ ...base, formOpenedAt: NOW - 1000 }).action, 'silent-accept');
assert.equal(evaluateStorySubmission({ ...base, formOpenedAt: NOW - 1000 }).reason, 'too-fast-form');
// brak znacznika czasu nie blokuje zwykłych użytkowników
assert.equal(evaluateStorySubmission({ ...base, formOpenedAt: undefined }).action, 'allow');

// same emotki
assert.equal(evaluateStorySubmission({ ...base, title: '🤣🤣🤣' }).reason, 'no-content');
assert.equal(evaluateStorySubmission({ ...base, content: '!!! ... ???' }).reason, 'no-content');

// powtarzalny tekst
assert.equal(
  evaluateStorySubmission({ ...base, title: 'kiedy waliem koniakiedy waliem konia', content: 'x'.repeat(80) }).reason,
  'repetitive'
);

// za szybko (20 s)
const justSent = [{ title: 'inna', content: 'inna treść', createdAt: NOW - 5000 }];
assert.equal(evaluateStorySubmission({ ...base, recent: justSent }).reason, 'too-soon');

// limit godzinowy (3)
const threeThisHour = [1, 2, 3].map((i) => ({ title: `t${i}`, content: `c${i}`, createdAt: NOW - i * 10 * 60_000 }));
assert.equal(evaluateStorySubmission({ ...base, recent: threeThisHour }).reason, 'hour-limit');

// limit dzienny (6) — rozłożone w ciągu dnia, żeby nie złapać limitu godzinowego
const sixToday = [1, 2, 3, 4, 5, 6].map((i) => ({ title: `t${i}`, content: `c${i}`, createdAt: NOW - i * 3 * HOUR }));
assert.equal(evaluateStorySubmission({ ...base, recent: sixToday }).reason, 'day-limit');

// duplikat tytułu — nawet z inną interpunkcją i wielkością liter
const sameTitle = [{ title: 'JAK ZGUBIŁEM KLUCZE, w tramwaju!', content: 'coś innego', createdAt: NOW - 5 * HOUR }];
assert.equal(evaluateStorySubmission({ ...base, recent: sameTitle }).reason, 'duplicate-title');

// duplikat treści (prawie to samo)
const sameContent = [{ title: 'Inny tytuł', content: base.content.replace('rynek', 'ryneczek'), createdAt: NOW - 5 * HOUR }];
assert.equal(evaluateStorySubmission({ ...base, recent: sameContent }).reason, 'duplicate-content');

// blokada po kilku podejrzanych próbach
assert.equal(evaluateStorySubmission({ ...base, strikes: 3 }).reason, 'strikes');
assert.equal(evaluateStorySubmission({ ...base, blockedUntil: NOW + HOUR }).action, 'reject');

// każdy odrzucony ma komunikat dla użytkownika po polsku
for (const reason of ['no-content', 'repetitive', 'too-soon', 'hour-limit', 'day-limit', 'duplicate-title', 'duplicate-content', 'strikes', 'blocked']) {
  const sample = [
    { ...base, title: '🤣' },
    { ...base, title: 'kiedy waliem koniakiedy waliem konia', content: 'x'.repeat(80) },
    { ...base, recent: justSent },
    { ...base, recent: threeThisHour },
    { ...base, recent: sixToday },
    { ...base, recent: sameTitle },
    { ...base, recent: sameContent },
    { ...base, strikes: 3 },
    { ...base, blockedUntil: NOW + HOUR },
  ][['no-content', 'repetitive', 'too-soon', 'hour-limit', 'day-limit', 'duplicate-title', 'duplicate-content', 'strikes', 'blocked'].indexOf(reason)];
  const result = evaluateStorySubmission(sample);
  assert.equal(result.reason, reason);
  assert.ok(result.message && result.message.length > 10, `komunikat dla ${reason}`);
}

console.log('Antyspam: reguły zgłoszeń OK');
