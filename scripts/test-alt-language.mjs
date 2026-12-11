import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/alt-language-test');
await build({ entryPoints: ['src/lib/altLanguage.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  ALT_LANGUAGES,
  findAltLanguage,
  resolveAltLanguage,
  hasAltText,
  withAltText,
  altCoverage,
  buildAltCues,
  buildAltSubtitleFile,
  altSubtitleFilename,
  nextUntranslatedSceneId,
  wrapAltCaption,
} = await import(pathToFileURL(path.join(outdir, 'altLanguage.js')).href);

const scene = (id, text, textAlt) => ({ id, text, textAlt, speakerId: 'odlotek', audioDurationSec: 2, durationSec: 2, pauseAfterSec: 0 });
const episode = (scenes, altLanguageCode = 'en') => ({
  id: 'e1',
  title: 'Menel i bilet',
  description: '',
  aspectRatio: '9:16',
  scenes,
  altLanguageCode,
  includeIntro: false,
  includeOutro: false,
  outroText: '',
});

// --- języki
assert.equal(ALT_LANGUAGES.length >= 4, true, 'kilka języków w ofercie');
assert.equal(findAltLanguage('de').label, 'Niemiecki', 'znany kod znajduje język');
assert.equal(findAltLanguage('xx').code, 'en', 'nieznany kod → domyślny');
assert.equal(resolveAltLanguage({ altLanguageCode: undefined }).code, 'en', 'brak kodu → angielski');
assert.equal(resolveAltLanguage({ altLanguageCode: 'uk' }).code, 'uk', 'kod z odcinka');

// --- tekst per scena
assert.equal(hasAltText({ textAlt: '  ' }), false, 'same spacje = brak tłumaczenia');
assert.equal(hasAltText({ textAlt: 'A guy and a ticket' }), true, 'tekst = jest tłumaczenie');
assert.deepEqual(withAltText(scene('s1', 'Menel'), '  Guy  '), { textAlt: 'Guy' }, 'przycina spacje');
assert.deepEqual(withAltText(scene('s1', 'Menel'), '   '), { textAlt: undefined }, 'pusty tekst czyści tłumaczenie');
assert.ok((withAltText(scene('s1', 'Menel'), 'x'.repeat(2000)).textAlt).length <= 1200, 'limit długości');

// --- pokrycie
const scenes = [
  scene('s1', 'Menel i bilet', 'A guy and a ticket'),
  scene('s2', 'Szef się śmieje', undefined),
  scene('s3', '   ', 'ignored'),
  scene('s4', 'Nikt nie mówił', 'Nobody said'),
];
const coverage = altCoverage(scenes);
assert.equal(coverage.total, 3, 'sceny z tekstem liczą się do pokrycia');
assert.equal(coverage.translated, 2, 'policzone tłumaczenia');
assert.equal(coverage.pct, 67, 'procent pokrycia');
assert.deepEqual(coverage.missingSceneIds, ['s2'], 'brakujące sceny');
assert.equal(altCoverage([]).pct, 0, 'brak scen = 0%');

// --- cue i pliki
const ep = episode(scenes);
const cues = buildAltCues(ep);
assert.equal(cues.length, 2, 'tylko przetłumaczone sceny dają cue');
assert.ok(cues[0].endSec > cues[0].startSec, 'cue ma dodatnią długość');
assert.equal(cues[1].sceneIndex, 3, 'indeks sceny zachowany');

const srt = buildAltSubtitleFile(ep, 'srt');
assert.ok(srt.startsWith('1\n'), 'SRT zaczyna się od numeru');
assert.match(srt, /00:00:\d\d,\d{3} --> /, 'SRT ma przecinek w milisekundach');
assert.ok(srt.includes('A guy and a ticket'), 'tłumaczenie w pliku');
assert.ok(!srt.includes('Szef się śmieje'), 'nietłumaczona scena nie trafia do pliku');

const vtt = buildAltSubtitleFile(ep, 'vtt');
assert.ok(vtt.startsWith('WEBVTT'), 'VTT ma nagłówek');
assert.match(vtt, /00:00:\d\d\.\d{3} --> /, 'VTT ma kropkę w milisekundach');

assert.equal(buildAltSubtitleFile(episode([scene('s1', 'Menel')]), 'srt'), null, 'brak tłumaczeń = brak pliku');

// --- zawijanie
const wrapped = wrapAltCaption('To jest bardzo długa kwestia która powinna zostać zawinięta na kilka linii', 20);
assert.ok(wrapped.split('\n').length > 1, 'długi tekst zawinięty');
assert.ok(wrapped.split('\n').every((line) => line.length <= 20), 'linie w limicie');
assert.equal(wrapAltCaption('  krótko  '), 'krótko', 'krótki tekst bez zmian');

// --- nazwa pliku
assert.equal(altSubtitleFilename('Menel i bilet', 'en', 'srt'), 'ODLOTek-menel-i-bilet.en.srt', 'slug + kod + rozszerzenie');
assert.equal(altSubtitleFilename('Śliskie wyjście', 'de', 'vtt'), 'ODLOTek-sliskie-wyjscie.de.vtt', 'polskie znaki w slugu');
assert.equal(altSubtitleFilename('', 'en', 'srt'), 'ODLOTek-odcinek.en.srt', 'pusty tytuł ma fallback');

// --- skok do następnej nietłumaczonej
assert.equal(nextUntranslatedSceneId(scenes, 0), 's2', 'znajduje brak tłumaczenia');
assert.equal(nextUntranslatedSceneId(scenes, 2), 's2', 'zawija');
assert.equal(nextUntranslatedSceneId([scene('a', 'x', 'y')]), null, 'wszystko przetłumaczone = null');
assert.equal(nextUntranslatedSceneId([], 0), null, 'brak scen = null');

console.log('Druga ścieżka językowa: OK');
