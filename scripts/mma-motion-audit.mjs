import { resolveAuditOutput } from './audit-output.mjs';
import { build } from 'esbuild';
import { createCanvas, Image } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';

class BrowserImage extends Image {
  // @ts-expect-error — celowo nadpisujemy natywny setter `src` z @napi-rs/canvas
  set src(value) { super.src = typeof value === 'string' && value.startsWith('/assets/') ? path.resolve('public', `.${value}`) : value; }
}
globalThis.Image = BrowserImage;
globalThis.document = { createElement: (tag) => {
  if (tag !== 'canvas') throw new Error(`Unsupported element: ${tag}`);
  return createCanvas(300, 150);
} };

const requestedEpisode = process.argv.find((arg) => arg.startsWith('--episode='))?.slice('--episode='.length);
const episodeKey = ['spider', 'salary', 'krakow'].includes(requestedEpisode) ? requestedEpisode : 'mma';
const reviewTitle = episodeKey === 'spider'
  ? 'Tajemniczy pajączek'
  : episodeKey === 'salary'
    ? 'Najdroższa wypłata w życiu'
    : episodeKey === 'krakow' ? '2,50 zł, odrzutowiec i klasztor w Krakowie' : 'MMA żuli w autobusie';
const bundleDir = path.resolve('tmp/mma-motion-bundle');
await build({
  entryPoints: [
    'src/lib/drawScene.ts',
    'src/data/featuredEpisodes.ts',
    'src/data/najdrozszaWyplataEpisode.ts',
    'src/data/krakowMonteCassinoEpisode.ts',
    'src/data/krakowCast.ts',
    'src/data/presets.ts',
  ],
  bundle: true,
  platform: 'node', format: 'esm', target: 'node22', splitting: true,
  outdir: bundleDir, chunkNames: 'chunks/[name]-[hash]',
});
const renderer = await import(path.join(bundleDir, 'lib/drawScene.js'));
const featured = await import(path.join(bundleDir, 'data/featuredEpisodes.js'));
const authored = await import(path.join(bundleDir, 'data/najdrozszaWyplataEpisode.js'));
const krakow = await import(path.join(bundleDir, 'data/krakowMonteCassinoEpisode.js'));
const presets = await import(path.join(bundleDir, 'data/presets.js'));
const episode = episodeKey === 'spider'
  ? featured.createPajaczekLopataEpisode()
  : episodeKey === 'salary'
    ? authored.createNajdrozszaWyplataEpisode()
    : episodeKey === 'krakow'
      ? krakow.createKrakowMonteCassinoEpisode()
      : featured.createMmaZuliAutobusEpisode();

// Sound effects were retired globally: both fresh productions and every built-in episode must stay free of legacy cue payloads.
const soundEffectLeaks = presets.DEFAULT_EPISODES.flatMap((candidate) => candidate.scenes
  .filter((scene) => Object.prototype.hasOwnProperty.call(scene, 'sfx'))
  .map((scene) => `${candidate.id}/${scene.id}`));
if (soundEffectLeaks.length) {
  throw new Error(`Legacy sound-effect cues remain in built-in content: ${soundEffectLeaks.join(', ')}`);
}

// The small Spider short has non-negotiable authored facts: only literal replies move the man's mouth,
// the third arrival visibly carries a shovel, and the same sparse door set must still play as three actions.
const spiderStoryChecks = episodeKey === 'spider' ? (() => {
  const expectedIds = [
    'spider-lopata-01-narrator-arrival',
    'spider-lopata-02-man-no',
    'spider-lopata-03-narrator-corner-one',
    'spider-lopata-04-narrator-day-two',
    'spider-lopata-05-man-no-shovel',
    'spider-lopata-06-narrator-corner-two',
    'spider-lopata-07-narrator-day-three',
    'spider-lopata-08-man-yes',
    'spider-lopata-09-narrator-corner-final',
  ];
  const actualIds = episode.scenes.map((scene) => scene.id);
  if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
    throw new Error(`Spider chronology drifted: expected ${expectedIds.join(', ')}, got ${actualIds.join(', ')}`);
  }
  const manSpeech = episode.scenes
    .filter((scene) => scene.speakerId === 'spider-mezczyzna')
    .map((scene) => scene.id);
  const expectedManSpeech = [
    'spider-lopata-02-man-no',
    'spider-lopata-05-man-no-shovel',
    'spider-lopata-08-man-yes',
  ];
  if (JSON.stringify(manSpeech) !== JSON.stringify(expectedManSpeech)) {
    throw new Error(`Spider lip-sync role split drifted: expected ${expectedManSpeech.join(', ')}, got ${manSpeech.join(', ')}`);
  }
  const thirdArrival = episode.scenes.find((scene) => scene.id === 'spider-lopata-07-narrator-day-three');
  const yesReply = episode.scenes.find((scene) => scene.id === 'spider-lopata-08-man-yes');
  if (thirdArrival?.prop?.id !== 'lopata' || yesReply?.prop?.id !== 'lopata') {
    throw new Error('Spider day three must show the shovel both on arrival and during “Tak, mam łopatę.”');
  }
  return {
    sceneChronology: 'pass',
    manLipSyncScenes: manSpeech,
    dayThreeShovelArrival: 'pass',
    soundEffects: 'removed from all built-in episodes',
    finalReturnScene: 'spider-lopata-09-narrator-corner-final',
  };
})() : null;

// The payout adaptation is tied to one planned inbox story. Guard the scene order, props and actual quoted speakers.
const salaryStoryChecks = episodeKey === 'salary' ? (() => {
  const ids = episode.scenes.map((scene) => scene.id);
  if (new Set(ids).size !== ids.length) throw new Error('Salary episode contains duplicate scene IDs.');
  if (ids.length !== 23) throw new Error(`Salary episode must stay at 23 authored shots; got ${ids.length}.`);
  const sceneById = new Map(episode.scenes.map((scene) => [scene.id, scene]));
  for (const [sceneId, speakerId] of [
    ['wyplata-16-ekspert-silownia', 'seba'],
    ['wyplata-17-ekspert-chod', 'szef'],
    ['wyplata-20-komentarz-mamy', 'baba'],
  ]) {
    if (sceneById.get(sceneId)?.speakerId !== speakerId) {
      throw new Error(`${sceneId} must be lip-synced to ${speakerId}.`);
    }
  }
  for (const sceneId of ['wyplata-06-bankomat-reveal', 'wyplata-07-darmowa-toaleta', 'wyplata-09-pomylka']) {
    if (sceneById.get(sceneId)?.prop?.id !== 'bankomat') {
      throw new Error(`${sceneId} must preserve the visible ATM prop.`);
    }
  }
  const reveal = ids.indexOf('wyplata-20-komentarz-mamy');
  if (ids[reveal - 1] !== 'wyplata-19-komentarz-mamy-reveal' || sceneById.get(ids[reveal - 1]).pauseAfterSec < 0.5) {
    throw new Error('The mother reveal needs a held setup shot before her direct quote.');
  }
  return {
    sourceStoryId: '4b34ac3f-de20-4cb3-bacf-2840a25d85e6',
    sceneCount: ids.length,
    directQuoteLipSync: ['seba', 'szef', 'baba'],
    atmPropContinuity: 'pass',
    heldMotherReveal: 'pass',
  };
})() : null;

// Odcinek krakowski (Rev 31): 24 ujęcia (scena 7 rozbita na 7a i 7b), dokładnie
// w kolejności scenariusza, nowa obsada (ODLOTek wyłącznie narratorem) i
// rekwizyty pojawiające się dokładnie na słowach narratora.
const krakowStoryChecks = episodeKey === 'krakow' ? (() => {
  const ids = episode.scenes.map((scene) => scene.id);
  const expected = [...krakow.KRAKOW_MONTE_CASSINO_SCENE_IDS];
  if (JSON.stringify(ids) !== JSON.stringify(expected)) {
    throw new Error(`Kraków chronology drifted: expected ${expected.join(', ')}, got ${ids.join(', ')}`);
  }
  if (ids.length !== 24) throw new Error(`Kraków episode must stay at 24 authored shots (scena 7 = 7a + 7b); got ${ids.length}.`);
  const sceneById = new Map(episode.scenes.map((scene) => [scene.id, scene]));
  const newcomerIds = new Set(presets.DEFAULT_CHARACTERS.map((character) => character.id));
  const referenced = new Set(episode.scenes.flatMap((scene) => [
    ...(scene.speakerId === 'narrator' ? [] : [scene.speakerId]),
    ...scene.extras.map((extra) => extra.characterId),
  ]));
  const missingCast = [...referenced].filter((id) => id !== 'odlotek' && !newcomerIds.has(id));
  if (missingCast.length) throw new Error(`Kraków episode references unknown characters: ${missingCast.join(', ')}`);
  // Narrator jest narratorem: ODLOTek nigdy nie jest „bohaterem akcji” w tle.
  const odlotekAsExtra = episode.scenes.filter((scene) => scene.extras.some((extra) => extra.characterId === 'odlotek'));
  if (odlotekAsExtra.length) throw new Error('ODLOTek must stay narrator-only (found as scene extra).');
  const expectedBackgrounds = [
    'room-kasyno-street', 'room-kasyno', 'room-rynek', 'room-rynek-gruz', 'room-hejnal-tower', 'room-montecassino',
  ];
  const usedBackgrounds = new Set(episode.scenes.map((scene) => scene.background));
  const missingBackgrounds = expectedBackgrounds.filter((bg) => !usedBackgrounds.has(bg));
  if (missingBackgrounds.length) throw new Error(`Kraków episode misses sets: ${missingBackgrounds.join(', ')}`);
  for (const scene of episode.scenes) {
    if (!scene.text.trim()) throw new Error(`${scene.id} has no spoken text.`);
    if (!scene.voiceNote?.trim()) throw new Error(`${scene.id} has no voice direction note.`);
    if (!(scene.durationSec > 0)) throw new Error(`${scene.id} has no duration.`);
  }
  for (const [sceneId, propId] of [
    ['krakow-04-bulka', 'bulka-z-serem'],
    ['krakow-08-honor', 'monety-2-50'],
    ['krakow-12-rynek-bida', 'papiery-trening'],
    ['krakow-14-hejnal', 'trabka'],
    ['krakow-15-budowa', 'pergamin-plan'],
    ['krakow-16-zbroja', 'zbroja'],
  ]) {
    if (sceneById.get(sceneId)?.prop?.id !== propId) {
      throw new Error(`${sceneId} must keep the visible ${propId} prop.`);
    }
  }
  // Rekwizyt musi wejść wtedy, gdy narrator mówi słowo — nie od pierwszej klatki.
  for (const [sceneId, expected] of [
    ['krakow-04-bulka', 0.58], // „pół bułki z serem”
    ['krakow-08-honor', 0.06], // „dwa pięćdziesiąt” — monety od razu
    ['krakow-16-zbroja', 0.22], // „uzbrojeniem”
  ]) {
    const scene = sceneById.get(sceneId);
    if (scene?.propEnterAt !== expected) {
      throw new Error(`${sceneId} must reveal its prop at ${expected} of the shot (got ${scene?.propEnterAt}).`);
    }
  }
  // Monety w scenie 3 (dłoń wyciągająca je z kieszeni) i pięciozłotówka w scenie 22
  // są RUCHOME: rysuje je warstwa animacji (`monteCassino.ts`), więc statyczny
  // rekwizyt byłby duplikatem.
  for (const sceneId of ['krakow-03-kieszen', 'krakow-22-pieciozlotowka']) {
    const scene = sceneById.get(sceneId);
    if (scene?.prop && scene.prop.id !== 'none') {
      throw new Error(`${sceneId} must animate its coin instead of pinning a static prop.`);
    }
  }
  // Puenta siedzi na EKRANIE automatu (rysowanym proceduralnie), nie w bannerze —
  // banner zasłaniałby maszynę, na której ta puenta ma być widoczna.
  const loserScreen = sceneById.get('krakow-07a-cytryny');
  if (!loserScreen?.text?.includes('Spróbuj ponownie, frajerze')) {
    throw new Error('krakow-07a-cytryny must keep the „SPRÓBUJ PONOWNIE, FRAJERZE” punchline.');
  }
  if (loserScreen?.prop) {
    throw new Error('krakow-07a-cytryny must show the machine screen, not a pinned prop.');
  }
  // Scena 7b: Andrzej gapi się w PUSTY ekran — bez rekwizytu i bez bannera.
  const deathStare = sceneById.get('krakow-07b-wryty');
  if (!deathStare?.text?.includes('pusty ekran')) {
    throw new Error('krakow-07b-wryty must describe the empty screen.');
  }
  if (deathStare?.prop || deathStare?.bannerText) {
    throw new Error('krakow-07b-wryty must stay a clean close-up (no pinned prop, no banner).');
  }
  // LeBron w scenie 17 jest gigantem — i jest w kadrze od pierwszej klatki
  // (właściciel: postacie nie mogą wjeżdżać dopiero pod koniec ujęcia i znikać).
  const giant = sceneById.get('krakow-17-paker');
  const lebronExtra = giant?.extras?.find((extra) => extra.characterId === 'krakow-lebron');
  // Próg 1,05: gigant ma być wyraźnie większy od ludzi obok, ale nie może
  // wychodzić czubkiem głowy za górną krawędź kadru (przy 1,25 był ucinany).
  if (!lebronExtra || !(lebronExtra.scale >= 1.05)) {
    throw new Error('krakow-17-paker must show the giant LeBron (scale >= 1.05).');
  }
  if (typeof lebronExtra.enterAt === 'number' && lebronExtra.enterAt > 0.01) {
    throw new Error('krakow-17-paker: giant LeBron must be present from the first frame.');
  }
  // Scena 23: tabliczka „ZASTĘPCA” jest rysowana proceduralnie, więc postać
  // awansowanego Andrzeja musi być w kadrze, a biedny Andrzej po drugiej stronie.
  const finale = sceneById.get('krakow-23-final');
  const finaleCast = (finale?.extras ?? []).map((extra) => extra.characterId).sort();
  if (JSON.stringify(finaleCast) !== JSON.stringify(['krakow-andrzej', 'krakow-andrzej-zastepca'])) {
    throw new Error('krakow-23-final must show both Andrzejs (before/after) in one frame.');
  }
  return {
    sceneCount: ids.length,
    narratorOnly: 'pass',
    newCast: [...referenced].filter((id) => id !== 'odlotek').sort(),
    sets: expectedBackgrounds,
    slotProps: 'pass',
  };
})() : null;
const fps = 30;
const output = resolveAuditOutput(process.argv.find((arg) => arg.startsWith('--out='))?.slice('--out='.length), episodeKey);
// Odcinek powstaje w JEDNYM formacie — tym zapisanym w `aspectRatio`. Audyt
// renderuje więc tylko ten format; drugi to już inna produkcja (Short), którą
// robi się świadomie z panelu, a nie przy okazji kontroli jakości.
const ASPECT_PRESETS = {
  '16:9': { id: 'horizontal', aspect: '16:9', frameW: 480, frameH: 270, contactW: 1280, contactH: 654, thumbW: 320, thumbH: 180, sigW: 64, sigH: 36 },
  '9:16': { id: 'vertical', aspect: '9:16', frameW: 270, frameH: 480, contactW: 1080, contactH: 1098, thumbW: 270, thumbH: 480, sigW: 36, sigH: 64 },
};
const auditAspect = episode.aspectRatio === '9:16' ? '9:16' : '16:9';
const audits = [ASPECT_PRESETS[auditAspect]];
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

const signature = (ctx, w, h) => {
  const probes = [
    [0.07, 0.09], [0.23, 0.21], [0.50, 0.18], [0.77, 0.25], [0.93, 0.11],
    [0.11, 0.46], [0.32, 0.55], [0.50, 0.48], [0.68, 0.60], [0.89, 0.48],
    [0.16, 0.78], [0.38, 0.75], [0.57, 0.84], [0.78, 0.73], [0.91, 0.89],
  ];
  return probes.flatMap(([rx, ry]) => [...ctx.getImageData(Math.round(w * rx), Math.round(h * ry), 1, 1).data]);
};
const signatureDelta = (a, b) => a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0) / a.length;
// Piętnaście sond łapie ruch tylko wtedy, gdy pixel pod sondą naprawdę się zmieni.
// Miniatura 48 px liczy ruch CAŁEGO kadru (kurz, światła w oknach, iskry), więc
// „martwe ujęcie" znaczy tu martwe naprawdę, a nie „ruch ominął sondy".
const thumbData = (ctx, w, h, target) => {
  target.ctx.clearRect(0, 0, target.canvas.width, target.canvas.height);
  target.ctx.drawImage(ctx.canvas, 0, 0, target.canvas.width, target.canvas.height);
  return [...target.ctx.getImageData(0, 0, target.canvas.width, target.canvas.height).data];
};
const allResults = [];

for (const auditSpec of audits) {
  const aspectDir = `${output}/${auditSpec.id}`;
  const frameRoot = `${aspectDir}/frames`;
  fs.mkdirSync(frameRoot, { recursive: true });
  const sceneResults = [];

  for (const scene of episode.scenes) {
    const fullDuration = scene.durationSec + scene.pauseAfterSec;
    const totalFrames = Math.max(1, Math.ceil(fullDuration * fps));
    const picks = new Set(Array.from({ length: 12 }, (_, index) => Math.min(totalFrames - 1, Math.round(index * (totalFrames - 1) / 11))));
    const selected = [];
    const sceneFrameDir = `${frameRoot}/${scene.id}`;
    fs.mkdirSync(sceneFrameDir, { recursive: true });
    const frame = createCanvas(auditSpec.frameW, auditSpec.frameH);
    const ctx = frame.getContext('2d');
    const small = createCanvas(auditSpec.sigW, auditSpec.sigH);
    const smallTarget = { canvas: small, ctx: small.getContext('2d') };
    let previousSignature = null;
    let previousSmall = null;
    let activeMotionFrames = 0;
    let stillRun = 0;
    let maxStillRun = 0;
    let lowLumaFrames = 0;

    for (let index = 0; index < totalFrames; index++) {
      const time = Math.min(fullDuration - 1 / fps, index / fps);
      ctx.clearRect(0, 0, auditSpec.frameW, auditSpec.frameH);
      renderer.renderSceneFrame(
        ctx, scene, presets.DEFAULT_CHARACTERS, auditSpec.aspect, episode.subtitleStyle,
        episode.boilEnabled, time, scene.durationSec, 0.45, true, { fastMode: true }
      );
      const currentSignature = signature(ctx, auditSpec.frameW, auditSpec.frameH);
      const averageLuma = currentSignature.filter((_, index) => index % 4 !== 3).reduce((sum, value) => sum + value, 0) / (currentSignature.length * 0.75);
      if (averageLuma < 4) lowLumaFrames++;
      const currentSmall = thumbData(ctx, auditSpec.frameW, auditSpec.frameH, smallTarget);
      const smallDelta = previousSmall ? signatureDelta(previousSmall, currentSmall) : 0;
      if (previousSignature) {
        const delta = signatureDelta(previousSignature, currentSignature);
        if (delta > 0.42 || smallDelta > 0.9) {
          activeMotionFrames++;
          stillRun = 0;
        } else {
          stillRun++;
          maxStillRun = Math.max(maxStillRun, stillRun);
        }
      }
      previousSignature = currentSignature;
      previousSmall = currentSmall;
      // Keep every real playback frame, not only a contact-sheet sample. The adjacent review player advances these exact PNGs at 30 FPS.
      fs.writeFileSync(`${sceneFrameDir}/${String(index).padStart(5, '0')}.png`, frame.toBuffer('image/png'));
      if (picks.has(index)) {
        const snapshot = createCanvas(auditSpec.frameW, auditSpec.frameH);
        snapshot.getContext('2d').drawImage(frame, 0, 0);
        selected.push({ index, time, canvas: snapshot });
      }
    }

    const contact = createCanvas(auditSpec.contactW, auditSpec.contactH);
    const cctx = contact.getContext('2d');
    cctx.fillStyle = '#09111a'; cctx.fillRect(0, 0, auditSpec.contactW, auditSpec.contactH);
    cctx.fillStyle = '#eaffff'; cctx.font = '800 20px sans-serif';
    cctx.fillText(`${scene.id}  ·  ${totalFrames} klatek przy ${fps} FPS  ·  ${fullDuration.toFixed(2)} s  ·  ${auditSpec.aspect}`, 18, 28);
    selected.forEach((item, index) => {
      const x = (index % 4) * auditSpec.thumbW;
      const y = 42 + Math.floor(index / 4) * (auditSpec.thumbH + 26);
      cctx.drawImage(item.canvas, x, y, auditSpec.thumbW, auditSpec.thumbH);
      cctx.fillStyle = '#ffe600'; cctx.font = '700 14px monospace';
      cctx.fillText(`${item.time.toFixed(2)} s · f${item.index}`, x + 9, y + auditSpec.thumbH - 9);
    });
    fs.writeFileSync(`${aspectDir}/${scene.id}.png`, contact.toBuffer('image/png'));
    sceneResults.push({
      id: scene.id,
      renderedFrames: totalFrames,
      durationSec: Number(fullDuration.toFixed(2)),
      nonBlankFrames: totalFrames - lowLumaFrames,
      motionFrames: activeMotionFrames,
      maxConsecutiveNearStaticFrames: maxStillRun,
      motionRatio: Number((activeMotionFrames / Math.max(1, totalFrames)).toFixed(3)),
      contactChecks: selected.length,
      frameDirectory: `${auditSpec.id}/frames/${scene.id}`,
    });
  }

  const totalFrames = sceneResults.reduce((sum, scene) => sum + scene.renderedFrames, 0);
  allResults.push({
    aspect: auditSpec.aspect,
    totalFrames,
    totalDurationSec: Number(sceneResults.reduce((sum, scene) => sum + scene.durationSec, 0).toFixed(2)),
    scenes: sceneResults,
  });
}
if (episodeKey === 'mma') {
  // Odcinek MMA jest w produkcji: żadne ujęcie nie może stać jak slajd.
  const deadShots = allResults.flatMap((aspect) => aspect.scenes
    .filter((scene) => scene.motionFrames < 10 || scene.maxConsecutiveNearStaticFrames > scene.renderedFrames * 0.6)
    .map((scene) => `${aspect.aspect}/${scene.id}: ${scene.motionFrames} ruchomych / ${scene.maxConsecutiveNearStaticFrames} statycznych pod rząd`));
  if (deadShots.length) {
    throw new Error(`MMA action audit found dead shots: ${deadShots.join('; ')}`);
  }
}
if (episodeKey === 'spider') {
  const motionFailures = allResults.flatMap((aspect) => aspect.scenes
    .filter((scene) => scene.motionFrames < 10)
    .map((scene) => `${aspect.aspect}/${scene.id}: ${scene.motionFrames}`));
  if (motionFailures.length) {
    throw new Error(`Spider action audit found insufficiently animated scenes: ${motionFailures.join('; ')}`);
  }
}

if (episodeKey === 'krakow') {
  // W tym odcinku każdy kadr ma realny ruch: bębny, kurz, gołębie, lampy, rzut monetą.
  const deadShots = allResults.flatMap((aspect) => aspect.scenes
    .filter((scene) => scene.motionFrames < 6 || scene.maxConsecutiveNearStaticFrames > scene.renderedFrames * 0.72)
    .map((scene) => `${aspect.aspect}/${scene.id}: ${scene.motionFrames} ruchomych / ${scene.maxConsecutiveNearStaticFrames} statycznych pod rząd`));
  if (deadShots.length) {
    throw new Error(`Kraków action audit found dead shots: ${deadShots.join('; ')}`);
  }
}

const summary = {
  fps,
  audit: 'Every playback frame is retained as an ordered PNG sequence and can be played back at 30 FPS in review.html. Contact images remain temporal navigation aids, not substitutes for frame-by-frame review.',
  spiderStoryChecks,
  salaryStoryChecks,
  krakowStoryChecks,
  aspects: allResults,
};
fs.writeFileSync(`${output}/summary.json`, JSON.stringify(summary, null, 2));
fs.writeFileSync(`${output}/review.html`, `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${reviewTitle} — pełny przegląd temporalny</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background:#08111a; color:#eaffff; }
    body { margin:0; min-height:100vh; display:grid; grid-template-columns:minmax(0,1fr) 340px; background:radial-gradient(circle at 40% 0,#123149 0,#08111a 58%); }
    main { padding:20px; display:flex; min-width:0; flex-direction:column; align-items:center; gap:13px; }
    h1 { margin:0; font-size:18px; letter-spacing:.04em; text-transform:uppercase; color:#ffe600; }
    #stage { width:min(960px,calc(100vw - 400px)); max-height:calc(100vh - 140px); min-height:180px; object-fit:contain; background:#000; box-shadow:0 18px 50px #0009; }
    #status { font:700 13px ui-monospace, SFMono-Regular, monospace; color:#bdeefe; }
    .controls { width:min(960px,calc(100vw - 400px)); display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    button,select { border:1px solid #365166; border-radius:7px; background:#142434; color:#eaffff; padding:7px 10px; font-weight:750; cursor:pointer; }
    button:hover,select:hover { border-color:#00d8ff; background:#1d364a; }
    button.primary { background:#14506a; border-color:#00d8ff; }
    input[type=range] { flex:1 1 260px; accent-color:#ffe600; }
    aside { padding:16px; overflow:auto; border-left:1px solid #284154; background:#0b1621; }
    aside h2 { font-size:12px; margin:0 0 10px; color:#7ceeff; text-transform:uppercase; }
    #scenes { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; }
    .scene { min-height:35px; padding:4px; font-size:10px; line-height:1.1; text-align:left; }
    .scene.active { color:#12151c; background:#ffe600; border-color:#ffe600; }
    .help { margin:5px 0 16px; color:#8aa2b3; font-size:11px; line-height:1.45; }
    @media (max-width:800px) { body { grid-template-columns:1fr; } aside { border-left:0; border-top:1px solid #284154; } #stage,.controls { width:calc(100vw - 32px); } #stage { max-height:60vh; } }
  </style>
</head>
<body>
  <main>
    <h1>${reviewTitle} — pełny pass klatka po klatce</h1>
    <img id="stage" alt="Aktualna klatka ${reviewTitle}" />
    <div id="status">Ładowanie sekwencji…</div>
    <div class="controls">
      <select id="aspect" aria-label="Format kadru"></select>
      <button id="prev" title="Poprzednia klatka">← klatka</button>
      <button id="play" class="primary">▶ odtwórz 30 FPS</button>
      <button id="next" title="Następna klatka">klatka →</button>
      <input id="scrub" type="range" min="0" value="0" aria-label="Pełny timeline klatek" />
    </div>
  </main>
  <aside>
    <h2>Chronologiczny pass</h2>
    <p class="help">Każdy krok i odtwarzanie używają zapisanych klatek renderera. Kliknij ujęcie, aby wejść w jego pierwszą klatkę; strzałki klawiatury przesuwają pojedyncze klatki, spacja przełącza odtwarzanie.</p>
    <div id="scenes"></div>
  </aside>
  <script type="module">
    const summary = await fetch('./summary.json').then((response) => response.json());
    const fps = summary.fps;
    const stage = document.querySelector('#stage');
    const status = document.querySelector('#status');
    const aspectSelect = document.querySelector('#aspect');
    const scrub = document.querySelector('#scrub');
    const scenesElement = document.querySelector('#scenes');
    let aspectIndex = 0, current = 0, playing = false, timer = 0;
    const buildFrames = () => {
      const aspect = summary.aspects[aspectIndex];
      return aspect.scenes.flatMap((scene) => Array.from({ length: scene.renderedFrames }, (_, index) => ({ scene, local: index })));
    };
    let frames = buildFrames();
    summary.aspects.forEach((aspect, index) => aspectSelect.add(new Option(aspect.aspect, String(index))));
    const imagePath = (entry) => './' + entry.scene.frameDirectory + '/' + String(entry.local).padStart(5, '0') + '.png';
    const render = () => {
      const entry = frames[current];
      if (!entry) return;
      stage.src = imagePath(entry);
      scrub.max = String(Math.max(0, frames.length - 1));
      scrub.value = String(current);
      status.textContent = summary.aspects[aspectIndex].aspect + ' · ' + entry.scene.id + ' · klatka ' + (entry.local + 1) + '/' + entry.scene.renderedFrames + ' · globalnie ' + (current + 1) + '/' + frames.length + ' · ' + (entry.local / fps).toFixed(2) + ' s';
      [...scenesElement.children].forEach((button) => button.classList.toggle('active', button.dataset.scene === entry.scene.id));
    };
    const buildSceneButtons = () => {
      scenesElement.replaceChildren();
      let offset = 0;
      summary.aspects[aspectIndex].scenes.forEach((scene, index) => {
        const button = document.createElement('button');
        button.className = 'scene'; button.dataset.scene = scene.id; button.textContent = String(index + 1).padStart(2, '0') + ' · ' + scene.id.replace(/^mma\\d+-/, '');
        button.onclick = () => { current = offset; render(); };
        scenesElement.append(button); offset += scene.renderedFrames;
      });
    };
    const step = (delta) => { current = Math.max(0, Math.min(frames.length - 1, current + delta)); render(); };
    const togglePlayback = () => {
      playing = !playing; document.querySelector('#play').textContent = playing ? '❚❚ pauza' : '▶ odtwórz 30 FPS';
      cancelAnimationFrame(timer); let prior = 0, carry = 0;
      const tick = (now) => {
        if (!playing) return;
        if (!prior) prior = now;
        carry += now - prior; prior = now;
        while (carry >= 1000 / fps) { if (current >= frames.length - 1) { playing = false; document.querySelector('#play').textContent = '▶ odtwórz 30 FPS'; render(); return; } current++; carry -= 1000 / fps; }
        render(); timer = requestAnimationFrame(tick);
      };
      if (playing) timer = requestAnimationFrame(tick);
    };
    document.querySelector('#prev').onclick = () => step(-1);
    document.querySelector('#next').onclick = () => step(1);
    document.querySelector('#play').onclick = togglePlayback;
    scrub.oninput = () => { current = Number(scrub.value); render(); };
    aspectSelect.onchange = () => { aspectIndex = Number(aspectSelect.value); current = 0; frames = buildFrames(); buildSceneButtons(); render(); };
    document.addEventListener('keydown', (event) => { if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); } if (event.key === 'ArrowRight') { event.preventDefault(); step(1); } if (event.key === ' ') { event.preventDefault(); togglePlayback(); } });
    buildSceneButtons(); render();
  </script>
</body>
</html>`);
fs.writeFileSync(`${output}/README.txt`, `${reviewTitle} full temporal audit\n\nEvery rendered playback frame is kept under horizontal/frames and vertical/frames.\nOpen review.html through any static HTTP server to scrub one frame at a time or play a full 30 FPS pass.\nFor example: npx vite --host 0.0.0.0 --port 5180 --root ${output}\n\nThe PNG contact sheets are quick navigation aids only. summary.json includes all-frame counts and motion metrics.\n`);
console.log(JSON.stringify(summary, null, 2));
