import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/music-bed-test');
await build({ entryPoints: ['src/lib/musicBedHelpers.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  musicBedId,
  validateMusicFile,
  formatMusicSize,
  MUSIC_MAX_BYTES,
  MUSIC_BED_PREFIX,
} = await import(pathToFileURL(path.join(outdir, 'musicBedHelpers.js')).href);

assert.equal(musicBedId('ep-1'), 'bgm-ep-1', 'klucz podkładu');
assert.ok(musicBedId('x').startsWith(MUSIC_BED_PREFIX), 'prefiks klucza');
assert.equal(musicBedId('ep-1'), musicBedId('ep-1'), 'klucz stabilny');
assert.notEqual(musicBedId('ep-1'), musicBedId('ep-2'), 'różne odcinki = różne klucze');

// --- walidacja pliku
assert.equal(validateMusicFile(null).ok, false, 'brak pliku');
assert.match(validateMusicFile(null).error, /Nie wybrano/, 'komunikat o braku pliku');
assert.equal(validateMusicFile({ type: 'audio/mpeg', size: 1024 }).ok, true, 'mp3 przechodzi');
assert.equal(validateMusicFile({ type: '', size: 1024, name: 'loop.WAV' }).ok, true, 'rozpoznanie po rozszerzeniu');
assert.equal(validateMusicFile({ type: 'audio/mpeg', size: 0 }).ok, false, 'pusty plik');
assert.match(validateMusicFile({ type: 'audio/mpeg', size: 0 }).error, /pusty/, 'komunikat o pustym');
assert.equal(validateMusicFile({ type: 'audio/mpeg', size: MUSIC_MAX_BYTES + 1 }).ok, false, 'limit rozmiaru');
assert.match(validateMusicFile({ type: 'audio/mpeg', size: MUSIC_MAX_BYTES + 1 }).error, /za duży/, 'komunikat o rozmiarze');
assert.equal(validateMusicFile({ type: 'video/mp4', size: 100, name: 'film.mp4' }).ok, false, 'wideo odrzucone');
assert.match(validateMusicFile({ type: 'video/mp4', size: 100 }).error, /audio/, 'komunikat o typie');
assert.equal(validateMusicFile({ type: 'audio/ogg', size: 10, name: 'a.ogg' }).ok, true, 'ogg przechodzi');

// --- formatowanie
assert.equal(formatMusicSize(500), '500 B', 'bajty');
assert.equal(formatMusicSize(2048), '2 kB', 'kilobajty');
assert.equal(formatMusicSize(5 * 1024 * 1024), '5.0 MB', 'megabajty');
assert.equal(formatMusicSize(-5), '0 B', 'ujemne traktowane jak zero');

console.log('Podkład muzyczny: OK');
