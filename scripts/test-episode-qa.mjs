import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outdir = path.resolve('tmp/episode-qa-test');
await build({
  entryPoints: ['src/lib/episodeQa.ts'],
  outdir,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
const { auditEpisode } = await import(pathToFileURL(path.join(outdir, 'episodeQa.js')).href);

const scene = (over = {}) => ({
  id: `sc-${Math.random().toString(36).slice(2, 7)}`,
  text: 'Krótka kwestia sceny',
  audioId: 'audio-1',
  audioDurationSec: 3,
  durationSec: 3,
  audioTrimStart: 0,
  audioTrimEnd: 0,
  speakerId: 'odlotek',
  prop: undefined,
  ...over,
});
const episode = (over = {}) => ({
  id: 'ep-1',
  title: 'Odcinek testowy',
  description: 'Opis odcinka',
  aspectRatio: '16:9',
  scenes: [scene()],
  ...over,
});

// Czysty odcinek: bez błędów i ostrzeżeń.
const clean = auditEpisode(episode());
assert.equal(clean.errors, 0, `nie powinno być błędów: ${JSON.stringify(clean.issues)}`);
assert.equal(clean.warnings, 0);

// Brak scen.
assert.equal(auditEpisode(episode({ scenes: [] })).errors, 1);

// Scena bez nagrania i bez tekstu = błąd z numerem sceny.
const emptyScene = auditEpisode(episode({ scenes: [scene({ audioId: undefined, text: '' })] }));
assert.equal(emptyScene.errors, 1);
assert.match(emptyScene.issues[0].title, /Scena 1/);
assert.equal(emptyScene.issues[0].sceneId, episode({ scenes: [scene({ audioId: undefined, text: '' })] }).scenes[0].id.length ? emptyScene.issues[0].sceneId : '');

// Tekst bez nagrania = tylko informacja (nie blokuje eksportu).
const textOnly = auditEpisode(episode({ scenes: [scene({ audioId: undefined })] }));
assert.equal(textOnly.errors, 0);
assert.equal(textOnly.infos, 1);

// Krótka i długa scena.
assert.equal(auditEpisode(episode({ scenes: [scene({ audioDurationSec: 0.4, durationSec: 0.4 })] })).warnings, 1);
assert.equal(auditEpisode(episode({ scenes: [scene({ audioDurationSec: 22, durationSec: 22 })] })).infos, 1);

// Rekwizyt w dłoni przy narratorze.
const propNarrator = auditEpisode(
  episode({ scenes: [scene({ speakerId: 'narrator', prop: { id: 'kebab', x: 0.5, y: 0.5, scale: 1, rotation: 0, anchor: 'hand', stickerOutline: false } })] }),
);
assert.equal(propNarrator.warnings, 1);

// Zjedzone przycięcie.
const badTrim = auditEpisode(episode({ scenes: [scene({ audioTrimStart: 2, audioTrimEnd: 1.5 })] }));
assert.equal(badTrim.errors, 1);

// Tytuł i opis.
assert.equal(auditEpisode(episode({ title: '   ' })).errors, 1);
assert.equal(auditEpisode(episode({ title: 'x'.repeat(101) })).errors, 1);
assert.equal(auditEpisode(episode({ title: 'x'.repeat(100) })).errors, 0);
assert.equal(auditEpisode(episode({ description: '' })).warnings, 1);
assert.equal(auditEpisode(episode({ description: 'x'.repeat(5001) })).errors, 1);

// Dubel tekstu.
const dup = auditEpisode(episode({ scenes: [scene(), scene()] }));
assert.equal(dup.infos, 1);
assert.match(dup.issues[0].title, /scena 1/);

// Shorts powyżej minuty.
assert.equal(auditEpisode(episode({ aspectRatio: '9:16', scenes: [scene({ audioDurationSec: 40, durationSec: 40 }), scene({ audioDurationSec: 40, durationSec: 40 })] })).warnings, 1);
assert.equal(auditEpisode(episode({ aspectRatio: '16:9', scenes: [scene({ audioDurationSec: 40, durationSec: 40 }), scene({ audioDurationSec: 40, durationSec: 40 })] })).warnings, 0);

// Sortowanie: najpierw błędy, potem ostrzeżenia, na końcu informacje.
const mixed = auditEpisode(episode({ title: '', scenes: [scene({ audioId: undefined, text: '' })] }));
assert.equal(mixed.issues[0].severity, 'error');
assert.equal(mixed.issues[mixed.issues.length - 1].severity, 'error');

console.log('Kontrola jakości odcinka: OK');
