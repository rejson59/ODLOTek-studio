import assert from 'node:assert/strict';

/**
 * Kopia zapasowa jest składana z kawałków (bez jednego wielkiego
 * `JSON.stringify`), więc musimy pilnować, że wynik nadal jest poprawnym
 * JSON-em z wszystkimi kluczami. Ten test odtwarza dokładnie tę logikę.
 */
function buildBackupJson({ characters, episodes, audio }) {
  const header = JSON.stringify({
    version: 1,
    exportedAt: '2026-12-09T00:00:00.000Z',
    characters,
    episodes,
  });
  const parts = [header.slice(0, -1) + ',"audioMap":{'];
  let first = true;
  for (const [id, dataUrl] of Object.entries(audio)) {
    parts.push(`${first ? '' : ','}${JSON.stringify(id)}:${JSON.stringify(dataUrl)}`);
    first = false;
  }
  parts.push('}}');
  return parts.join('');
}

const characters = [{ id: 'odlotek', name: 'ODLOTek' }];
const episodes = [{ id: 'ep-1', title: 'Test „cudzysłowy” i \\ backslash', scenes: [] }];

// 1) Z nagraniami
const withAudio = JSON.parse(
  buildBackupJson({
    characters,
    episodes,
    audio: {
      au1: 'data:audio/webm;base64,AAA',
      au2: 'data:audio/wav;base64,BBB',
    },
  })
);
assert.deepEqual(Object.keys(withAudio), ['version', 'exportedAt', 'characters', 'episodes', 'audioMap']);
assert.equal(withAudio.version, 1);
assert.deepEqual(Object.keys(withAudio.audioMap), ['au1', 'au2']);
assert.equal(withAudio.audioMap.au2, 'data:audio/wav;base64,BBB');
assert.equal(withAudio.episodes[0].title, episodes[0].title);
assert.deepEqual(withAudio.characters, characters);

// 2) Bez nagrań — audioMap musi być pustym obiektem, nie `undefined`
const noAudio = JSON.parse(buildBackupJson({ characters, episodes, audio: {} }));
assert.deepEqual(noAudio.audioMap, {});
assert.equal(noAudio.episodes.length, 1);

// 3) Znaki specjalne w ID nagrania
const weird = JSON.parse(buildBackupJson({ characters, episodes, audio: { 'a"b': 'data:audio/webm;base64,X' } }));
assert.deepEqual(Object.keys(weird.audioMap), ['a"b']);

console.log('Składanie kopii zapasowej (strumieniowo, poprawny JSON): OK');
