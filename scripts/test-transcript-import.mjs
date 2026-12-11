import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/transcript-import-test');
await build({ entryPoints: ['src/lib/transcriptImport.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  parseTimestamp,
  parseSrt,
  parseVtt,
  parseTranscript,
  chunkCues,
  cuesToScenes,
  rescaleCues,
  toSrt,
  describeImport,
  DEFAULT_IMPORT_OPTIONS,
} = await import(pathToFileURL(path.join(outdir, 'transcriptImport.js')).href);

// --- czasy
assert.equal(parseTimestamp('00:00:05,500'), 5.5, 'SRT z przecinkiem');
assert.equal(parseTimestamp('00:00:05.500'), 5.5, 'VTT z kropką');
assert.equal(parseTimestamp('01:02:03,000'), 3723, 'godziny');
assert.equal(parseTimestamp('01:02.500'), 62.5, 'mm:ss.ms');
assert.equal(parseTimestamp('bzdura'), null, 'śmieć odrzucony');
assert.equal(parseTimestamp('1:2:3:4'), null, 'za dużo członów');

const SRT = `1
00:00:00,000 --> 00:00:02,400
Dzień dobry, tu Ryszard.

2
00:00:02,400 --> 00:00:05,000
<i>Przyszedłem</i> po podatek.

3
00:00:09,000 --> 00:00:11,000
I po piwo.
`;
const srt = parseSrt(SRT);
assert.equal(srt.length, 3, 'trzy kwestie');
assert.equal(srt[0].text, 'Dzień dobry, tu Ryszard.', 'tekst pierwszej');
assert.equal(srt[1].text, 'Przyszedłem po podatek.', 'tagi <i> usunięte');
assert.equal(srt[2].start, 9, 'czasy zachowane');

const VTT = `WEBVTT

NOTE to jest komentarz, nie kwestia

00:00:01.000 --> 00:00:03.000 align:start position:10%
Pierwsza linia
druga linia

00:00:04.000 --> 00:00:06.000
Druga kwestia
`;
const vtt = parseVtt(VTT);
assert.equal(vtt.length, 2, 'komentarz NOTE pominięty');
assert.equal(vtt[0].text, 'Pierwsza linia druga linia', 'linie sklejone');
assert.equal(vtt[0].start, 1, 'cue settings nie psują czasu');

assert.equal(parseTranscript(SRT).format, 'srt', 'rozpoznany SRT');
assert.equal(parseTranscript(VTT).format, 'vtt', 'rozpoznany VTT');
assert.equal(parseTranscript('zwykły tekst bez czasów').format, 'none', 'brak czasów = none');
assert.deepEqual(parseTranscript('nic tu nie ma').cues, [], 'brak cue');

// --- dzielenie długich kwestii
const longCue = [{ start: 0, end: 10, text: 'a'.repeat(30) + ' ' + 'b'.repeat(30) + ' ' + 'c'.repeat(30) }];
const chunked = chunkCues(longCue, { maxChars: 40 });
assert.equal(chunked.length, 3, 'długa kwestia podzielona');
assert.ok(chunked.every((cue) => cue.text.length <= 40), 'każdy fragment mieści się w limicie');
assert.ok(chunked.every((cue, i) => (i === 0 ? true : cue.start >= chunked[i - 1].end - 1e-9)), 'czasy rosną');
assert.equal(chunked[chunked.length - 1].end, 10, 'koniec zachowany');
assert.ok(chunked.every((cue) => cue.end > cue.start), 'każdy fragment ma dodatni czas');

// --- scalanie krótkich ogonków
const shorties = [
  { start: 0, end: 0.5, text: 'No' },
  { start: 0.5, end: 1.2, text: 'i co?' },
];
const mergedCues = chunkCues(shorties, { maxChars: 90, minSec: 0.9, sceneBreakSec: 1.2 });
assert.equal(mergedCues.length, 1, 'krótkie kwestie scalone');
assert.equal(mergedCues[0].text, 'No i co?', 'tekst scalony');
assert.equal(mergedCues[0].end, 1.2, 'koniec z ostatniej');

// duża pauza rozdziela scany nawet przy krótkim tekście
const gapped = [
  { start: 0, end: 0.5, text: 'Hmm' },
  { start: 5, end: 5.5, text: 'Dobra.' },
];
assert.equal(chunkCues(gapped).length, 2, 'pauza 4,5 s rozdziela sceny');

// scalanie nie przekracza maxChars
const nearlyLong = [
  { start: 0, end: 0.5, text: 'x'.repeat(60) },
  { start: 0.5, end: 1, text: 'y'.repeat(60) },
];
assert.equal(chunkCues(nearlyLong, { maxChars: 90 }).length, 2, 'nie skleja ponad limit znaków');

// --- sceny
const drafts = cuesToScenes(parseSrt(SRT));
assert.equal(drafts.length, 3, 'scena na kwestię');
assert.equal(drafts[0].durationSec, 2.4, 'długość pierwszej');
assert.equal(drafts[1].pauseAfterSec, 1.2, 'pauza przycięta do 1,2 s');
assert.equal(drafts[2].pauseAfterSec, 0, 'ostatnia bez pauzy');
assert.equal(drafts[0].startSec, 0, 'start zachowany');
assert.ok(drafts.every((d) => d.durationSec >= 0.4), 'minimalna długość sceny');

// --- skalowanie do nagrania
const scaled = rescaleCues(parseSrt(SRT), 22);
assert.equal(scaled[2].end, 22, 'koniec dopasowany do audio');
assert.equal(rescaleCues(parseSrt(SRT), 0).length, 3, 'audio 0 = bez zmian');
assert.deepEqual(rescaleCues([], 10), [], 'puste cue');

// --- eksport SRT
const back = toSrt([
  { start: 0, end: 1.5, text: 'Raz' },
  { start: 61.25, end: 62, text: 'Dwa' },
]);
assert.match(back, /^1\n00:00:00,000 --> 00:00:01,500\nRaz\n/, 'format SRT');
assert.match(back, /2\n00:01:01,250 --> 00:01:02,000\nDwa/, 'minuty i milisekundy');
assert.equal(parseSrt(back).length, 2, 'eksport czytelny dla własnego parsera');

// --- opis
assert.match(describeImport(srt, drafts), /3 kwestii → 3 scen/, 'opis importu');
assert.match(describeImport([], []), /Nie rozpoznałem/, 'opis pustego');
assert.equal(DEFAULT_IMPORT_OPTIONS.maxChars, 90, 'domyślny limit znaków');

console.log('Napisy z ASR: OK');
