/**
 * Testy odcinka „Woda na telefonie” („Wylałem wodę na telefon… i sprzedała mnie na Vinted”).
 *
 * Weryfikują:
 *   1. Chronologię, unikalność ID i dosłowną wierność dialogów/narracji ze scenariuszem.
 *   2. Powiązanie z historią ze skrzynki twórcy (`creatorStoryEpisodes.ts`) i obecność w `DEFAULT_EPISODES`.
 *   3. Kompletną obsadę (`DEFAULT_CHARACTERS`) i tła (`BACKGROUNDS`) oraz brak starych pól `sfx`.
 *   4. Ciągłość czapki ODLOTka (S1–S18 w czapce, S19–S29 bazowy `odlotek` bez czapki).
 *   5. Rzeczywisty render na `@napi-rs/canvas` wszystkich 32 ujęć w 16:9:
 *      brak pustych/czarnych klatek, realny ruch między początkiem a końcem każdej sceny,
 *      oraz twarde cięcie do czerni na finale `woda-29-ciecie`.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';

class BrowserImage extends Image {
  // @ts-expect-error — nadpisujemy setter `src` dla zasobów w `public/`
  set src(value) { super.src = typeof value === 'string' && value.startsWith('/assets/') ? path.resolve('public', `.${value}`) : value; }
}
globalThis.Image = BrowserImage;
globalThis.document = {
  createElement: (tag) => {
    if (tag !== 'canvas') throw new Error(`Unsupported element: ${tag}`);
    return createCanvas(300, 150);
  },
};

const bundleDir = path.resolve('tmp/test-woda-episode');
await build({
  entryPoints: [
    'src/lib/drawScene.ts',
    'src/data/wodaNaTelefonieEpisode.ts',
    'src/data/wodaNaTelefonieCast.ts',
    'src/data/creatorStoryEpisodes.ts',
    'src/data/presets.ts',
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  splitting: true,
  outdir: bundleDir,
  chunkNames: 'chunks/[name]-[hash]',
});

const { renderSceneFrame } = await import(path.join(bundleDir, 'lib/drawScene.js'));
const woda = await import(path.join(bundleDir, 'data/wodaNaTelefonieEpisode.js'));
const castMod = await import(path.join(bundleDir, 'data/wodaNaTelefonieCast.js'));
const creatorStories = await import(path.join(bundleDir, 'data/creatorStoryEpisodes.js'));
const presets = await import(path.join(bundleDir, 'data/presets.js'));

const episode = woda.createWodaNaTelefonieEpisode();

function renderShot(scene, frac, w = 480, h = 270) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const dur = Math.max(0.6, scene.durationSec);
  const time = Math.min(dur - 0.02, Math.max(0.02, dur * frac));
  renderSceneFrame(
    ctx,
    scene,
    presets.DEFAULT_CHARACTERS,
    '16:9',
    'none',
    false,
    time,
    dur,
    scene.speakerId === 'narrator' ? 0 : 0.45,
    true,
    { fastMode: true }
  );
  return ctx.getImageData(0, 0, w, h).data;
}

function diffRatio(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    if (d > 24) diff++;
  }
  return diff / (a.length / 4);
}

function meanLuma(data) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return sum / (data.length / 4);
}

test('Woda na telefonie: 32 ujęcia w dokładnej kolejności, format 16:9, tryb podkładania własnego głosu', () => {
  assert.equal(episode.id, woda.WODA_NA_TELEFONIE_EPISODE_ID);
  assert.equal(episode.aspectRatio, '16:9');
  assert.equal(episode.demoVoiceMode, 'silent');
  assert.equal(episode.scenes.length, 32);
  assert.deepEqual(
    episode.scenes.map((s) => s.id),
    [...woda.WODA_NA_TELEFONIE_SCENE_IDS]
  );

  // Powiązanie z historią w skrzynce twórcy i obecność w DEFAULT_EPISODES
  assert.equal(creatorStories.hasProducedStoryEpisode(woda.WODA_NA_TELEFONIE_STORY_ID), true);
  assert.equal(
    creatorStories.getProducedStoryEpisode(woda.WODA_NA_TELEFONIE_STORY_ID)?.id,
    woda.WODA_NA_TELEFONIE_EPISODE_ID
  );
  assert.ok(
    presets.DEFAULT_EPISODES.some((ep) => ep.id === woda.WODA_NA_TELEFONIE_EPISODE_ID),
    'Odcinek musi być zarejestrowany w DEFAULT_EPISODES'
  );
});

test('Woda na telefonie: dosłowna wierność tekstu ze scenariuszem i wskazówki reżyserskie do nagrania głosu', () => {
  const expectedLines = [
    ['woda-01-zalanie', 'Pewnego dnia wylałem wodę na telefon.'],
    ['woda-02-zycie', 'Ale zamiast się wyłączyć, telefon zaczął sam coś klikać.'],
    ['woda-03-groza', 'Najpierw się przestraszyłem, że zaraz pokaże się moja historia przeglądania.'],
    ['woda-04-kasyno', 'Ale nie. Woda weszła na jakieś kasyno.'],
    ['woda-05-gracz', 'Założyła sobie konto szybciej, niż ja potrafię wpisać hasło do własnego Wi-Fi.'],
    ['woda-06-automat', 'Kliknęła w automat, a ja już widziałem, jak przegrywa wszystkie moje pieniądze.'],
    ['woda-07-wygrana', 'Tyle że ta woda w kilka sekund wygrała dwadzieścia tysięcy złotych.'],
    ['woda-08-szacunek', 'W tym momencie uznałem, że nie będę jej przeszkadzał. Ewidentnie wiedziała, co robi.'],
    ['woda-09-bank', 'Potem założyła konto bankowe i przelała tam całą wygraną.'],
    ['woda-10a-podzial', 'Próbowałem jej wyjaśnić, że to mój telefon, więc może podzielimy się po połowie.'],
    ['woda-10b-cisza', 'Nie chciała ze mną rozmawiać.'],
    ['woda-11-fortnite', 'Myślałem, że teraz zacznie wydawać te pieniądze. Ale ona weszła na moje konto w Fortnite.'],
    ['woda-12-skrzynka', 'Wylądowała, otworzyła pierwszą skrzynkę i po pięciu sekundach znalazła ten legendarny, ultra rzadki token.'],
    ['woda-13-niesprawiedliwosc', 'Ja go szukałem tyle czasu, że na widok skrzynki otwierają mi się już ręce automatycznie.'],
    ['woda-14-tiktok', 'Ale widocznie granie jej się znudziło, bo chwilę później założyła sobie TikToka.'],
    ['woda-15-sesja', 'Zrobiła sobie zdjęcie. Nawet nie wiem, jakim cudem, ale wyszła na nim lepiej ode mnie.'],
    ['woda-16-miliony', 'Po piętnastu minutach miała pięć milionów wyświetleń.'],
    ['woda-17-porownanie', 'Ja pod swoim ostatnim filmem miałem dwanaście. Z czego cztery razy sam sprawdzałem, czy się dobrze wrzucił.'],
    ['woda-18-vinted', 'I wtedy weszła na Vinted.'],
    ['woda-19-czapka', 'Najpierw sprzedała moją czapkę.'],
    ['woda-20-krzeslo', 'Potem krzesło.'],
    ['woda-21-wyprzedaz', 'Zanim zdążyłem się pozbierać, zaczęła sprzedawać wszystko, co miałem.'],
    ['woda-22-mieszkanie', 'Moje mieszkanie poszło za dwadzieścia pięć złotych.'],
    ['woda-23-ogloszenie', 'A potem wystawiła mnie. Za dwadzieścia.'],
    ['woda-24-obraza', 'Rozumiem, że mieszkanie było umeblowane… ale bez przesady.'],
    ['woda-25-wiadomosc', 'Napisał jakiś gość, czy aktualne. Miałem nadzieję, że chociaż teraz woda stanie po mojej stronie.'],
    ['woda-26a-negocjacje', 'Gość zapytał, czy zejdzie do piętnastu.'],
    ['woda-26b-zeszla', 'Zeszła.'],
    ['woda-27a-final-kariera', 'W jeden dzień ta woda wygrała w kasynie, zrobiła karierę w internecie i sprzedała całe moje mieszkanie.'],
    ['woda-27b-final-wartosc', 'A ja właśnie się dowiedziałem, że dla obcego typa nie jestem wart nawet dwudziestu złotych.'],
    ['woda-28-kupujacy', 'Dzień dobry. A to jeszcze podlega zwrotowi?'],
    ['woda-29-ciecie', ''],
  ];

  const byId = new Map(episode.scenes.map((s) => [s.id, s]));
  for (const [id, text] of expectedLines) {
    const sc = byId.get(id);
    assert.ok(sc, `Brak sceny ${id}`);
    assert.equal(sc.text, text, `Niezgodny tekst w scenie ${id}`);
    assert.ok(sc.voiceNote && sc.voiceNote.trim().length > 10, `Brak notatki lektorskiej w scenie ${id}`);
    assert.equal(Object.prototype.hasOwnProperty.call(sc, 'sfx'), false, `Legacy sfx w scenie ${id}`);
  }
});

test('Woda na telefonie: obsada, tła, lip-sync Kupującego oraz ciągłość czapki przed/po scenie 19', () => {
  const knownChars = new Set(presets.DEFAULT_CHARACTERS.map((c) => c.id));
  const knownBgs = new Set(presets.BACKGROUNDS.map((b) => b.id));

  for (const ch of castMod.WODA_CAST) {
    assert.equal(ch.bodyShape, 'pill', `Postać ${ch.id} musi mieć bodyShape='pill'`);
    assert.ok(knownChars.has(ch.id), `Postać ${ch.id} musi być w DEFAULT_CHARACTERS`);
  }

  for (const scene of episode.scenes) {
    assert.ok(knownBgs.has(scene.background), `Nieznane tło ${scene.background} w ${scene.id}`);
    if (scene.speakerId !== 'narrator') {
      assert.ok(knownChars.has(scene.speakerId), `Nieznany mówca ${scene.speakerId} w ${scene.id}`);
    }
    for (const ex of scene.extras) {
      assert.ok(knownChars.has(ex.characterId), `Nieznany aktor ${ex.characterId} w ${scene.id}`);
    }
  }

  // Kupujący mówi bezpośrednio w scenie 28
  const buyerScene = episode.scenes.find((s) => s.id === 'woda-28-kupujacy');
  assert.equal(buyerScene.speakerId, castMod.WODA_KUPUJACY);

  // Scena 17 = ODLOTek w trybie narratora
  const narratorScene = episode.scenes.find((s) => s.id === 'woda-17-porownanie');
  assert.equal(narratorScene.speakerId, castMod.WODA_ODLOTEK_CZAPKA);

  // Ciągłość czapki: po scenie 19 ODLOTek już nigdy nie ma wariantu w czapce!
  const idx19 = episode.scenes.findIndex((s) => s.id === 'woda-19-czapka');
  for (let i = idx19; i < episode.scenes.length; i++) {
    const sc = episode.scenes[i];
    assert.notEqual(sc.speakerId, castMod.WODA_ODLOTEK_CZAPKA, `${sc.id} po sprzedaży czapki nie może mieć czapki`);
    assert.equal(
      sc.extras.some((ex) => ex.characterId === castMod.WODA_ODLOTEK_CZAPKA),
      false,
      `${sc.id} po sprzedaży czapki nie może mieć aktora w czapce`
    );
  }
});

test('Woda na telefonie: wszystkie 32 sceny renderują się poprawnie i mają realny ruch (plus cięcie do czerni w S29)', () => {
  for (const scene of episode.scenes) {
    const fStart = renderShot(scene, 0.12);
    const fMid = renderShot(scene, 0.52);
    const fEnd = renderShot(scene, 0.88);

    assert.ok(meanLuma(fStart) > 15, `${scene.id} początek nie może być czarną klatką`);
    assert.ok(meanLuma(fMid) > 15, `${scene.id} środek nie może być czarną klatką`);

    if (scene.id === 'woda-29-ciecie') {
      // Scenariusz: „Cięcie do czerni.” na końcówce ujęcia
      assert.ok(meanLuma(fEnd) < 2, 'woda-29-ciecie musi wykonać cięcie do czerni przy 88% czasu ujęcia');
    } else {
      assert.ok(meanLuma(fEnd) > 15, `${scene.id} koniec nie może być czarną klatką`);
    }

    const motion = Math.max(diffRatio(fStart, fMid), diffRatio(fMid, fEnd), diffRatio(fStart, fEnd));
    assert.ok(
      motion > 0.012,
      `${scene.id} ma za mało ruchu (${(motion * 100).toFixed(2)}% pikseli) — ujęcie nie może być statycznym slajdem`
    );
  }
});
