import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/title-lab-test');
await build({ entryPoints: ['src/lib/titleLab.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  extractKeywords,
  firstHook,
  titleScore,
  generateTitles,
  generateTitlesForEpisode,
  isTitleExportSafe,
  describeTitle,
  TITLE_MAX,
  TITLE_STYLES,
} = await import(pathToFileURL(path.join(outdir, 'titleLab.js')).href);

const texts = [
  'Menel w Żabce tłumaczy, że bilet to komunizm.',
  'Szef mówi, że bilet to podatek od biedy.',
  'Menel kiwa głową, bo bilet i komunizm to jedno.',
];

// --- słowa kluczowe
const keywords = extractKeywords(texts);
assert.ok(keywords.includes('menel'), 'wyłapuje menel');
assert.ok(keywords.includes('bilet'), 'wyłapuje bilet');
assert.ok(!keywords.includes('że'), 'stopwords odsiane');
assert.ok(!keywords.some((w) => w.length < 4), 'krótkie słowa odsiane');
assert.equal(keywords.length, 6, 'domyślny limit 6');
assert.deepEqual(extractKeywords([], 3), [], 'brak tekstu = brak słów');
assert.deepEqual(extractKeywords(['!!! ... 123'], 3), [], 'same znaki = brak słów');

// --- hook
assert.equal(firstHook(texts), 'Menel w Żabce tłumaczy, że bilet to komunizm', 'pierwsze zdanie bez kropki');
assert.ok(firstHook(['a'.repeat(200)], 20).endsWith('…'), 'długie zdanie skrócone z wielokropkiem');
assert.equal(firstHook([]), '', 'brak tekstu = pusty hook');

// --- ocena tytułu
const short = titleScore('Menel');
const ideal = titleScore('Menel w Żabce tłumaczy, że bilet to komunizm');
const tooLong = titleScore('x'.repeat(TITLE_MAX + 20));
assert.ok(ideal > short, 'sensowna długość bije za krótki');
assert.ok(tooLong < ideal, 'przekroczenie limitu obniża ocenę');
assert.equal(titleScore('   '), 0, 'pusty tytuł = 0');
assert.ok(titleScore('MENEL KRZYCZY NA CAŁY BLOK TERAZ') < ideal, 'krzyk obniża ocenę');
assert.ok(titleScore('Menel i bilet, o którym nikt nie mówił') > 40, 'normalny tytuł ma sensowną ocenę');

// --- generator
const titles = generateTitles({ texts, characters: ['Menel', 'Szef'], durationSec: 45 });
assert.ok(titles.length >= 4, 'generator daje kilka propozycji');
assert.equal(new Set(titles.map((t) => t.title.toLowerCase())).size, titles.length, 'brak duplikatów');
assert.ok(titles.every((t) => t.title.length <= TITLE_MAX), 'każdy tytuł w limicie');
assert.ok(titles.every((t) => t.score >= 0 && t.score <= 100), 'oceny w zakresie 0..100');
const styleIds = new Set(titles.map((t) => t.style));
assert.ok(TITLE_STYLES.every((s) => typeof s.label === 'string'), 'style mają etykiety');
assert.ok(styleIds.size >= 3, 'propozycje są z różnych stylów');
assert.ok(titles[0].score >= titles[titles.length - 1].score, 'posortowane po ocenie');
assert.ok(titles.some((t) => /\d/.test(t.title)), 'jest propozycja z liczbą');

// ziarno zmienia dobór, ale nie wywala generatora
const other = generateTitles({ texts, characters: ['Menel'] }, 2);
assert.ok(other.length >= 4, 'inne ziarno też daje propozycje');
assert.ok(other.every((t) => t.title.length > 0), 'inne ziarno nie robi pustych tytułów');

// puste wejście nie wywala
const empty = generateTitles({ texts: [] });
assert.ok(empty.length >= 4, 'bez tekstu nadal coś proponuje');
assert.ok(empty.every((t) => t.title.length > 0), 'bez tekstu bez pustych tytułów');

// --- z odcinka
const episode = {
  id: 'e1',
  title: 'Test',
  description: '',
  aspectRatio: '9:16',
  scenes: [
    { id: 's1', speakerId: 'odlotek', text: 'Menel i bilet', durationSec: 4, pauseAfterSec: 0.2 },
    { id: 's2', speakerId: 'szef', text: 'Bilet to podatek', durationSec: 3, pauseAfterSec: 0 },
  ],
};
const fromEpisode = generateTitlesForEpisode(episode);
assert.ok(fromEpisode.length >= 4, 'tytuły z odcinka');
assert.ok(fromEpisode.some((t) => /sekund/i.test(t.title)), 'liczy długość odcinka');

// --- bezpieczeństwo eksportu
assert.equal(isTitleExportSafe('Menel w Żabce i bilet'), true, 'dobry tytuł przechodzi');
assert.equal(isTitleExportSafe(''), false, 'pusty nie przechodzi');
assert.equal(isTitleExportSafe('x'.repeat(150)), false, 'za długi nie przechodzi');

// --- opisy
assert.match(describeTitle('Menel w Żabce tłumaczy bilet'), /dobr/i, 'opis dla dobrego tytułu');
assert.match(describeTitle('x'.repeat(150)), /długi|ogólny|krzyczy/i, 'opis dla złego tytułu');

console.log('Generator tytułów: OK');
