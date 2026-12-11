import assert from 'node:assert/strict';
import { build } from 'esbuild';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const outdir = path.resolve('tmp/voice-bank-test');
await build({ entryPoints: ['src/lib/voicePresetBank.ts'], outdir, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
const {
  normalizeVoiceEffects,
  captureVoicePreset,
  applyVoicePreset,
  addVoicePreset,
  removeVoicePreset,
  renameVoicePreset,
  findVoicePreset,
  scenesWithSpeaker,
  loadVoicePresets,
  persistVoicePresets,
  VOICE_BANK_KEY,
  MAX_VOICE_PRESETS,
} = await import(pathToFileURL(path.join(outdir, 'voicePresetBank.js')).href);

const base = {
  presetId: 'studio_pro',
  pitchSemitones: -3,
  speed: 1,
  gain: 1.1,
  noiseGate: true,
  compressor: true,
  normalize: true,
  echoAmount: 0.1,
  reverbAmount: 0,
  filterMode: 'none',
  subLayer: false,
  studioEnhance: true,
  deEsser: true,
};

// --- normalizacja
const wild = normalizeVoiceEffects({ presetId: 'studio_pro', pitchSemitones: 40, speed: 9, gain: 0.01, echoAmount: 3, reverbAmount: -5 });
assert.equal(wild.pitchSemitones, 12, 'pitch przycięty do 12');
assert.equal(wild.speed, 1.5, 'speed przycięty do 1.5');
assert.equal(wild.gain, 0.3, 'gain przycięty do 0.3');
assert.equal(wild.echoAmount, 0.8, 'echo przycięty do 0.8');
assert.equal(wild.reverbAmount, 0, 'reverb nie schodzi pod 0');
assert.equal(normalizeVoiceEffects(undefined).presetId, 'original', 'brak efektów = oryginał');
assert.equal(normalizeVoiceEffects({ presetId: 'studio_pro', pitchSemitones: NaN }).pitchSemitones, 0, 'NaN nie przecieka');

// --- zapis presetu
const p1 = captureVoicePreset(base, '  Menel nosowy  ', 1000);
assert.equal(p1.name, 'Menel nosowy', 'nazwa przycięta i bez spacji');
assert.equal(p1.createdAt, 1000, 'czas zapisany');
assert.notEqual(p1.effects, base, 'efekty skopiowane, nie referencja');
assert.equal(p1.effects.pitchSemitones, -3, 'wartości zachowane');
assert.equal(captureVoicePreset(base, '   ', 1).name, 'Moje brzmienie', 'pusta nazwa ma fallback');
assert.equal(captureVoicePreset(base, 'x'.repeat(80), 1).name.length, 32, 'nazwa przycięta do 32 znaków');

// --- nakładanie nie psuje banku
const applied = applyVoicePreset(p1);
applied.pitchSemitones = 9;
assert.equal(p1.effects.pitchSemitones, -3, 'apply zwraca kopię — bank nietknięty');

// --- lista: nowy na początek, duplikat nazwy nadpisuje
let list = [p1];
const p2 = captureVoicePreset({ ...base, speed: 1.2 }, 'Szef przez telefon', 2000);
list = addVoicePreset(list, p2);
assert.deepEqual(list.map((p) => p.name), ['Szef przez telefon', 'Menel nosowy'], 'nowy na początek');
const p1b = captureVoicePreset({ ...base, gain: 2 }, 'menel NOSOWY', 3000);
list = addVoicePreset(list, p1b);
assert.equal(list.length, 2, 'ta sama nazwa nie dubluje');
assert.equal(list[0].id, p1b.id, 'nadpisany trafia na górę');
assert.equal(list[0].effects.gain, 2, 'nowe wartości wygrywają');

// --- limit
let many = [];
for (let i = 0; i < MAX_VOICE_PRESETS + 5; i += 1) {
  many = addVoicePreset(many, captureVoicePreset(base, `preset ${i}`, i + 1));
}
assert.equal(many.length, MAX_VOICE_PRESETS, 'twardy limit listy');

// --- usuwanie, zmiana nazwy, szukanie
assert.equal(removeVoicePreset(list, p2.id).length, 1, 'usuwanie po id');
assert.equal(findVoicePreset(renameVoicePreset(list, p2.id, 'Telefon'), p2.id).name, 'Telefon', 'zmiana nazwy');
assert.equal(renameVoicePreset(list, p2.id, '   ').length, 2, 'pusta nazwa nie kasuje wpisu');
assert.equal(findVoicePreset(renameVoicePreset(list, p2.id, '   '), p2.id).name, 'Szef przez telefon', 'pusta nazwa nie nadpisuje');
assert.equal(findVoicePreset(list, p2.id)?.name, 'Szef przez telefon', 'szukanie po id');
assert.equal(findVoicePreset(list, 'brak'), null, 'nieznane id = null');
assert.equal(findVoicePreset(list, null), null, 'brak id = null');

// --- filtrowanie scen po postaci
const scenes = [
  { id: 'a', speakerId: 'odlotek' },
  { id: 'b', speakerId: 'szef' },
  { id: 'c', speakerId: 'odlotek' },
];
assert.deepEqual(scenesWithSpeaker(scenes, 'odlotek').map((s) => s.id), ['a', 'c'], 'sceny jednej postaci');

// --- zapis / odczyt
persistVoicePresets(list);
assert.ok(store.get(VOICE_BANK_KEY), 'klucz zapisany');
assert.deepEqual(loadVoicePresets().map((p) => p.name), ['menel NOSOWY', 'Szef przez telefon'], 'odczyt w tej samej kolejności');
store.set(VOICE_BANK_KEY, 'nie-json');
assert.deepEqual(loadVoicePresets(), [], 'śmieci w localStorage = pusta lista');
store.set(VOICE_BANK_KEY, JSON.stringify([{ id: 'x' }, { id: 'y', name: 'Bez efektów' }, { id: 'z', name: 'Dobry', effects: base }]));
assert.deepEqual(loadVoicePresets().map((p) => p.name), ['Dobry'], 'wpisy bez efektów odsiane');
store.delete(VOICE_BANK_KEY);
assert.deepEqual(loadVoicePresets(), [], 'brak klucza = pusta lista');

console.log('Bank brzmień głosu: OK');
