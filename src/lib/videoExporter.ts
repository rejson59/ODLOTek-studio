import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { CharacterConfig, Episode } from '../types/studio';
import {
  computeTextLipSync,
  getAudioContext,
  mixFullEpisodeAudio,
  resolveSceneAudio,
  type ResolvedSceneAudio,
} from './audioEngine';
import { preloadCustomImage, preloadStaticImage } from './audioStore';
import {
  clearBackgroundCache,
  getCanvasSize,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  renderIntroCard,
  renderOutroCard,
  renderSceneFrame,
} from './drawScene';

export type ExportThermalMode = 'quiet' | 'balanced' | 'turbo';

export interface ExportOptions {
  resolution: '720p' | '1080p';
  fps: 24 | 30 | 60;
  preferMp4: boolean;
  includeDemoAudio: boolean;
  /** Controls CPU/GPU cooling pauses & queue depth so laptop fans stay calm without losing video quality */
  thermalMode?: ExportThermalMode;
  onProgress?: (pct: number, stage: string, meta?: { hwAccelerated?: boolean; etaSec?: number }) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
  durationSec: number;
  engine: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'ffmpeg-mp4' | 'mediarecorder-webm';
  hwAccelerated?: boolean;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function formatEta(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 1) return 'chwilka...';
  const s = Math.ceil(sec);
  if (s < 60) return `ok. ${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `ok. ${m} min ${rem < 10 ? '0' : ''}${rem} s`;
}

/** Efficient variable bitrate tuned for crisp bold 2D cartoon animation (no artifacts, less encoder heat & smaller file!) */
function getTargetBitrate(w: number, h: number, fps: number): number {
  const isFhd = w >= 1920 || h >= 1920;
  const base = isFhd ? 6_000_000 : 3_800_000;
  return fps >= 60 ? Math.round(base * 1.35) : base;
}

function drawAtGlobalTime(
  ctx: CanvasRenderingContext2D,
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  introDur: number,
  outroDur: number,
  t: number,
  thermalMode: ExportThermalMode
) {
  if (introDur > 0 && t < introDur) {
    renderIntroCard(ctx, episode, t);
    return;
  }

  let cursor = introDur;
  for (let i = 0; i < episode.scenes.length; i++) {
    const scene = episode.scenes[i];
    const res = resolved[i];
    if (t < cursor + res.totalDurationSec || (i === episode.scenes.length - 1 && outroDur <= 0)) {
      const localT = Math.max(0, t - cursor);
      let mouthOpen = 0;
      if (localT <= res.speakDurationSec) {
        if (res.lipEnvelope) {
          const idx = Math.min(res.lipEnvelope.length - 1, Math.floor(localT * 60));
          mouthOpen = res.lipEnvelope[idx] ?? 0;
        } else {
          mouthOpen = computeTextLipSync(scene.text, localT, res.speakDurationSec);
        }
      }
      // Reuse full-resolution cached room backgrounds & bokeh blur offscreen instead of redrawing 100s of paths + CPU Gaussian blur every frame!
      renderSceneFrame(
        ctx,
        scene,
        characters,
        episode.aspectRatio,
        episode.subtitleStyle,
        episode.boilEnabled,
        localT,
        res.speakDurationSec,
        mouthOpen,
        true,
        {
          previewCache: true,
          fastMode: false,
          skipCharBlur: thermalMode !== 'turbo',
        }
      );
      return;
    }
    cursor += res.totalDurationSec;
  }

  const mainChar = characters.find((c) => c.id === 'odlotek') ?? characters[0];
  renderOutroCard(ctx, episode, mainChar, Math.max(0, t - cursor));
}

async function preloadAllEpisodeAssets(episode: Episode) {
  try {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    }
  } catch {}
  await preloadStaticImage('logo', '/branding/odlotek-logo.png');
  const promises: Promise<unknown>[] = [];
  for (const sc of episode.scenes) {
    if (sc.customBgImageId) promises.push(preloadCustomImage(sc.customBgImageId));
    if (sc.prop?.customImageId) promises.push(preloadCustomImage(sc.prop.customImageId));
  }
  await Promise.all(promises);
}

interface WebCodecsProbe {
  ok: boolean;
  configs: Array<{
    codec: string;
    hardwareAcceleration: HardwareAcceleration;
    isHw: boolean;
    supportsVbr: boolean;
  }>;
}

async function probeWebCodecsMp4(w: number, h: number, fps: number): Promise<WebCodecsProbe> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof AudioEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof AudioData === 'undefined'
  ) {
    return { ok: false, configs: [] };
  }

  try {
    const aSup = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 192_000,
    });
    if (!aSup.supported) return { ok: false, configs: [] };
  } catch {
    return { ok: false, configs: [] };
  }

  const bitrate = getTargetBitrate(w, h, fps);
  // Prefer dedicated low-wattage GPU media engine (QuickSync / VideoToolbox / NVENC / VCE) BEFORE software CPU H.264!
  const candidates = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'];
  const configs: WebCodecsProbe['configs'] = [];

  for (const hw of ['prefer-hardware', 'no-preference'] as const) {
    for (const codec of candidates) {
      let matched = false;
      try {
        const sup = await VideoEncoder.isConfigSupported({
          codec,
          width: w,
          height: h,
          bitrate,
          framerate: fps,
          hardwareAcceleration: hw,
          bitrateMode: 'variable',
        });
        if (sup.supported) {
          configs.push({ codec, hardwareAcceleration: hw, isHw: hw === 'prefer-hardware', supportsVbr: true });
          matched = true;
        }
      } catch {
        // ignore and retry without bitrateMode
      }
      if (!matched) {
        try {
          const sup2 = await VideoEncoder.isConfigSupported({
            codec,
            width: w,
            height: h,
            bitrate,
            framerate: fps,
            hardwareAcceleration: hw,
          });
          if (sup2.supported) {
            configs.push({ codec, hardwareAcceleration: hw, isHw: hw === 'prefer-hardware', supportsVbr: false });
            matched = true;
          }
        } catch {
          // ignore
        }
      }
      if (matched) break;
    }
  }

  return { ok: configs.length > 0, configs };
}

/** Fast, cool, thermally-paced offline WebCodecs H.264 + AAC MP4 export */
async function exportWithWebCodecsMp4(
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  mixedAudio: AudioBuffer,
  introDur: number,
  outroDur: number,
  w: number,
  h: number,
  fps: number,
  codecCfg: { codec: string; hardwareAcceleration: HardwareAcceleration; isHw: boolean; supportsVbr: boolean },
  opts: ExportOptions
): Promise<ExportResult> {
  const thermalMode: ExportThermalMode = opts.thermalMode ?? 'quiet';
  const totalDur = mixedAudio.duration;
  const totalFrames = Math.max(1, Math.ceil(totalDur * fps));
  const bitrate = getTargetBitrate(w, h, fps);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: w, height: h },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: mixedAudio.sampleRate },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  try {
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure({
      codec: codecCfg.codec,
      width: w,
      height: h,
      bitrate,
      framerate: fps,
      hardwareAcceleration: codecCfg.hardwareAcceleration,
      ...(codecCfg.supportsVbr ? { bitrateMode: 'variable' as const } : {}),
      avc: { format: 'avc' },
    });

    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: mixedAudio.sampleRate,
      bitrate: 192_000,
    });

    // Encode stereo planar f32 audio in 4096-sample chunks with gentle yields to avoid CPU spike
    opts.onProgress?.(18, 'Kodowanie ścieżki audio AAC (głos + SFX + muzyka)...', {
      hwAccelerated: codecCfg.isHw,
    });
    const ch0 = mixedAudio.getChannelData(0);
    const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
    const sr = mixedAudio.sampleRate;
    const chunkSize = 4096;
    let chunkIdx = 0;
    for (let offset = 0; offset < mixedAudio.length; offset += chunkSize) {
      if (opts.signal?.aborted) throw new Error('Anulowano eksport');
      if (encodeError) throw encodeError;
      const count = Math.min(chunkSize, mixedAudio.length - offset);
      const planar = new Float32Array(count * 2);
      planar.set(ch0.subarray(offset, offset + count), 0);
      planar.set(ch1.subarray(offset, offset + count), count);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: sr,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sr) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
      chunkIdx++;
      if (chunkIdx % 48 === 0) {
        await sleep(thermalMode === 'quiet' ? 6 : 0);
      }
    }

    // Opaque 2D context skips alpha compositing overhead on every single exported frame
    const ctx = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d')!;

    // Thermal backpressure limits: keep encoder queue shallow so laptop CPU/GPU never pegs at 100% turbo!
    const maxQueue = thermalMode === 'quiet' ? 1 : thermalMode === 'balanced' ? 3 : 8;
    const frameDurUs = Math.round(1_000_000 / fps);
    const loopStart = performance.now();
    let lastProgressAt = 0;

    for (let f = 0; f < totalFrames; f++) {
      if (opts.signal?.aborted) throw new Error('Anulowano eksport');
      if (encodeError) throw encodeError;

      const frameStart = performance.now();
      const t = f / fps;
      drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, t, thermalMode);

      const frame = new VideoFrame(canvas, {
        timestamp: f * frameDurUs,
        duration: frameDurUs,
      });
      videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
      frame.close();

      const workMs = performance.now() - frameStart;

      // Drain encoder queue first so software/hardware encoder threads don't saturate all cores
      while (videoEncoder.encodeQueueSize > maxQueue) {
        if (opts.signal?.aborted) throw new Error('Anulowano eksport');
        if (encodeError) throw encodeError;
        await sleep(thermalMode === 'quiet' ? 14 : thermalMode === 'balanced' ? 8 : 6);
      }

      // Adaptive duty-cycle cooling pauses (setTimeout works even if the user switches tabs!)
      if (thermalMode === 'quiet') {
        // ~35% duty cycle: lets CPU boost drop back down & keeps fans whisper-quiet
        const restMs = Math.min(48, Math.max(12, Math.round(workMs * 1.8)));
        await sleep(restMs);
      } else if (thermalMode === 'balanced') {
        // ~65% duty cycle: fast export with noticeably cooler temps than raw tight loop
        if (f % 2 === 0) {
          const restMs = Math.min(20, Math.max(4, Math.round(workMs * 0.6)));
          await sleep(restMs);
        }
      } else if (f % 12 === 0) {
        await sleep(0);
      }

      // Throttle React progress updates to ~5 Hz instead of 50+ Hz re-renders
      const now = performance.now();
      if (now - lastProgressAt >= 180 || f === totalFrames - 1) {
        lastProgressAt = now;
        const pct = 22 + Math.round(((f + 1) / totalFrames) * 73);
        let etaSec: number | undefined;
        let etaTxt = '';
        if (f >= 16 && f < totalFrames - 1) {
          const elapsedSec = (now - loopStart) / 1000;
          const fpsRate = (f + 1) / Math.max(0.1, elapsedSec);
          etaSec = (totalFrames - f - 1) / Math.max(0.1, fpsRate);
          etaTxt = ` • ${formatEta(etaSec)}`;
        }
        opts.onProgress?.(
          pct,
          `Klatka ${f + 1} / ${totalFrames} (${w}×${h} MP4)${etaTxt}`,
          { hwAccelerated: codecCfg.isHw, etaSec }
        );
      }
    }

    opts.onProgress?.(96, 'Finalizowanie pliku MP4...', { hwAccelerated: codecCfg.isHw });
    await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
    if (encodeError) throw encodeError;
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    opts.onProgress?.(100, 'Gotowe! MP4 gotowy na YouTube.', { hwAccelerated: codecCfg.isHw });
    return {
      blob,
      ext: 'mp4',
      mimeType: 'video/mp4',
      durationSec: totalDur,
      engine: 'webcodecs-mp4',
      hwAccelerated: codecCfg.isHw,
    };
  } finally {
    try {
      if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {}
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {}
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Universal fallback using browser MediaRecorder (+ optional local FFmpeg MP4 conversion) */
async function exportWithMediaRecorder(
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  mixedAudio: AudioBuffer,
  introDur: number,
  outroDur: number,
  w: number,
  h: number,
  fps: number,
  opts: ExportOptions
): Promise<ExportResult> {
  const thermalMode: ExportThermalMode = opts.thermalMode ?? 'quiet';
  const totalDur = mixedAudio.duration;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d')!;

  const audioCtx = getAudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const src = audioCtx.createBufferSource();
  src.buffer = mixedAudio;
  src.connect(dest);

  const canvasStream = canvas.captureStream(fps);
  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mp4Candidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'];
  const webmCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const list = opts.preferMp4 ? [...mp4Candidates, ...webmCandidates] : [...webmCandidates, ...mp4Candidates];
  const chosenMime = list.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(combined, {
    ...(chosenMime ? { mimeType: chosenMime } : {}),
    videoBitsPerSecond: getTargetBitrate(w, h, fps),
    audioBitsPerSecond: 192_000,
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  try {
    drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, 0, thermalMode);
    recorder.start(250);
    src.start();
    const t0 = performance.now();
    const minFrameGapMs = 1000 / fps;
    let lastDrawAt = t0;
    let lastProgressAt = 0;

    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (opts.signal?.aborted) {
          try {
            src.stop();
          } catch {}
          recorder.stop();
          reject(new Error('Anulowano eksport'));
          return;
        }
        const now = performance.now();
        const elapsed = (now - t0) / 1000;
        // Cap Canvas redraws strictly to target FPS instead of over-rendering at 120/144 Hz display refresh!
        if (now - lastDrawAt >= minFrameGapMs - 2) {
          lastDrawAt = now;
          drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, Math.min(totalDur, elapsed), thermalMode);
        }
        if (now - lastProgressAt >= 200) {
          lastProgressAt = now;
          const pct = 20 + Math.min(72, Math.round((elapsed / totalDur) * 72));
          const rem = Math.max(0, totalDur - elapsed);
          opts.onProgress?.(pct, `Nagrywanie wideo ${elapsed.toFixed(1)}s / ${totalDur.toFixed(1)}s • ${formatEta(rem)}`, {
            etaSec: rem,
          });
        }
        if (elapsed >= totalDur + 0.08) {
          try {
            src.stop();
          } catch {}
          recorder.stop();
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    await stopped;
  } finally {
    canvasStream.getTracks().forEach((tr) => tr.stop());
    canvas.width = 0;
    canvas.height = 0;
  }

  const rawMime = chosenMime || 'video/webm';
  const rawBlob = new Blob(chunks, { type: rawMime });

  if (rawMime.includes('mp4')) {
    opts.onProgress?.(100, 'Gotowe! MP4 gotowy na YouTube.');
    return { blob: rawBlob, ext: 'mp4', mimeType: 'video/mp4', durationSec: totalDur, engine: 'mediarecorder-mp4' };
  }

  // Try optional local FFmpeg conversion if user wanted MP4
  if (opts.preferMp4) {
    try {
      const cap = await fetch('/api/capabilities');
      if (cap.ok) {
        const { serverMp4 } = (await cap.json()) as { serverMp4?: boolean };
        if (serverMp4) {
          opts.onProgress?.(94, 'Konwersja do MP4 (FFmpeg H.264/AAC)...');
          const conv = await fetch('/api/convert-mp4', { method: 'POST', body: rawBlob });
          if (conv.ok) {
            const mp4Blob = await conv.blob();
            opts.onProgress?.(100, 'Gotowe! MP4 gotowy na YouTube.');
            return { blob: mp4Blob, ext: 'mp4', mimeType: 'video/mp4', durationSec: totalDur, engine: 'ffmpeg-mp4' };
          }
        }
      }
    } catch {
      // Fall back cleanly to WebM (accepted directly by YouTube!)
    }
  }

  opts.onProgress?.(100, 'Gotowe! WebM gotowy do wrzucenia na YouTube.');
  return { blob: rawBlob, ext: 'webm', mimeType: rawMime, durationSec: totalDur, engine: 'mediarecorder-webm' };
}

export async function exportEpisodeVideo(
  episode: Episode,
  characters: CharacterConfig[],
  opts: ExportOptions
): Promise<ExportResult> {
  if (episode.scenes.length === 0) {
    throw new Error('Odcinek nie ma żadnych scen do wyeksportowania.');
  }
  const thermalMode: ExportThermalMode = opts.thermalMode ?? 'quiet';

  opts.onProgress?.(3, 'Ładowanie grafik i logo ODLOTek...');
  await preloadAllEpisodeAssets(episode);

  const demoMode = opts.includeDemoAudio ? (episode.demoVoiceMode === 'silent' ? 'silent' : 'babble') : 'silent';
  const resolved: ResolvedSceneAudio[] = [];
  for (let i = 0; i < episode.scenes.length; i++) {
    if (opts.signal?.aborted) throw new Error('Anulowano eksport');
    opts.onProgress?.(
      5 + Math.round((i / episode.scenes.length) * 10),
      `Przetwarzanie audio sceny ${i + 1}/${episode.scenes.length}...`
    );
    resolved.push(await resolveSceneAudio(episode.scenes[i], characters, demoMode, 48000));
    if (thermalMode === 'quiet' && i % 3 === 2) {
      await sleep(6);
    }
  }

  const introDur = episode.includeIntro ? INTRO_DURATION_SEC : 0;
  const outroDur = episode.includeOutro ? OUTRO_DURATION_SEC : 0;

  opts.onProgress?.(16, 'Miksowanie głosów, SFX i muzyki w tle...');
  const mixedAudio = await mixFullEpisodeAudio(episode, resolved, introDur, outroDur, 48000);

  const { w, h } = getCanvasSize(episode.aspectRatio, opts.resolution);
  try {
    if (opts.preferMp4) {
      const wc = await probeWebCodecsMp4(w, h, opts.fps);
      if (wc.ok) {
        for (const cfg of wc.configs) {
          try {
            return await exportWithWebCodecsMp4(
              episode,
              characters,
              resolved,
              mixedAudio,
              introDur,
              outroDur,
              w,
              h,
              opts.fps,
              cfg,
              opts
            );
          } catch (err) {
            if (opts.signal?.aborted) throw err;
            console.warn(`WebCodecs MP4 (${cfg.codec}, ${cfg.hardwareAcceleration}) fallback:`, err);
          }
        }
      }
    }

    return await exportWithMediaRecorder(episode, characters, resolved, mixedAudio, introDur, outroDur, w, h, opts.fps, opts);
  } finally {
    // Release high-res offscreen background/watermark GPU textures immediately after export finishes or cancels!
    clearBackgroundCache();
  }
}
