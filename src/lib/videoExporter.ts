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
  getCanvasSize,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  renderIntroCard,
  renderOutroCard,
  renderSceneFrame,
} from './drawScene';

export interface ExportOptions {
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  preferMp4: boolean;
  includeDemoAudio: boolean;
  onProgress?: (pct: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
  durationSec: number;
  engine: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'ffmpeg-mp4' | 'mediarecorder-webm';
}

function drawAtGlobalTime(
  ctx: CanvasRenderingContext2D,
  episode: Episode,
  characters: CharacterConfig[],
  resolved: ResolvedSceneAudio[],
  introDur: number,
  outroDur: number,
  t: number
) {
  if (introDur > 0 && t < introDur) {
    renderIntroCard(ctx, episode, t);
    return;
  }

  let cursor = introDur;
  for (let i = 0; i < episode.scenes.length; i++) {
    const scene = episode.scenes[i];
    const res = resolved[i];
    if (t < cursor + res.totalDurationSec || i === episode.scenes.length - 1 && outroDur <= 0) {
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
        true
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
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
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

async function canUseWebCodecsMp4(w: number, h: number, fps: number): Promise<{ ok: boolean; videoCodec: string }> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined' || typeof VideoFrame === 'undefined' || typeof AudioData === 'undefined') {
    return { ok: false, videoCodec: '' };
  }
  const candidates = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'];
  let videoCodec = '';
  for (const codec of candidates) {
    try {
      const sup = await VideoEncoder.isConfigSupported({
        codec,
        width: w,
        height: h,
        bitrate: w >= 1920 || h >= 1920 ? 8_000_000 : 4_500_000,
        framerate: fps,
      });
      if (sup.supported) {
        videoCodec = codec;
        break;
      }
    } catch {
      // ignore
    }
  }
  if (!videoCodec) return { ok: false, videoCodec: '' };

  try {
    const aSup = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: 2,
      sampleRate: 48000,
      bitrate: 192_000,
    });
    if (!aSup.supported) return { ok: false, videoCodec: '' };
  } catch {
    return { ok: false, videoCodec: '' };
  }

  return { ok: true, videoCodec };
}

/** Fast, exact offline WebCodecs H.264 + AAC MP4 export */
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
  videoCodec: string,
  opts: ExportOptions
): Promise<ExportResult> {
  const totalDur = mixedAudio.duration;
  const totalFrames = Math.max(1, Math.ceil(totalDur * fps));

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: w, height: h },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: mixedAudio.sampleRate },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => { encodeError = err instanceof Error ? err : new Error(String(err)); },
  });
  videoEncoder.configure({
    codec: videoCodec,
    width: w,
    height: h,
    bitrate: w >= 1920 || h >= 1920 ? 8_000_000 : 4_500_000,
    framerate: fps,
    avc: { format: 'avc' },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => { encodeError = err instanceof Error ? err : new Error(String(err)); },
  });
  audioEncoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: 2,
    sampleRate: mixedAudio.sampleRate,
    bitrate: 192_000,
  });

  // Encode stereo planar f32 audio in 1024-sample chunks
  opts.onProgress?.(18, 'Kodowanie ścieżki audio AAC (głos + SFX + muzyka)...');
  const ch0 = mixedAudio.getChannelData(0);
  const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
  const sr = mixedAudio.sampleRate;
  const chunkSize = 4096;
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
  }

  // Render & encode video frames offline (faster than realtime!)
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const frameDurUs = Math.round(1_000_000 / fps);
  for (let f = 0; f < totalFrames; f++) {
    if (opts.signal?.aborted) throw new Error('Anulowano eksport');
    if (encodeError) throw encodeError;

    const t = f / fps;
    drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, t);

    const frame = new VideoFrame(canvas, {
      timestamp: f * frameDurUs,
      duration: frameDurUs,
    });
    videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
    frame.close();

    // Yield periodically to keep browser responsive & prevent encoder queue overflow
    if (videoEncoder.encodeQueueSize > 12) {
      await new Promise((r) => setTimeout(r, 8));
    } else if (f % 15 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (f % 6 === 0 || f === totalFrames - 1) {
      const pct = 22 + Math.round(((f + 1) / totalFrames) * 73);
      opts.onProgress?.(pct, `Renderowanie klatki ${f + 1} / ${totalFrames} (${w}×${h} MP4)...`);
    }
  }

  opts.onProgress?.(96, 'Finalizowanie pliku MP4...');
  await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
  videoEncoder.close();
  audioEncoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  opts.onProgress?.(100, 'Gotowe! MP4 gotowy na YouTube.');
  return { blob, ext: 'mp4', mimeType: 'video/mp4', durationSec: totalDur, engine: 'webcodecs-mp4' };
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
  const totalDur = mixedAudio.duration;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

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
    videoBitsPerSecond: w >= 1920 || h >= 1920 ? 8_000_000 : 4_800_000,
    audioBitsPerSecond: 192_000,
  });
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, 0);
  recorder.start(250);
  src.start();
  const t0 = performance.now();

  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (opts.signal?.aborted) {
        try { src.stop(); } catch {}
        recorder.stop();
        reject(new Error('Anulowano eksport'));
        return;
      }
      const elapsed = (performance.now() - t0) / 1000;
      drawAtGlobalTime(ctx, episode, characters, resolved, introDur, outroDur, Math.min(totalDur, elapsed));
      const pct = 20 + Math.min(72, Math.round((elapsed / totalDur) * 72));
      opts.onProgress?.(pct, `Nagrywanie wideo ${elapsed.toFixed(1)}s / ${totalDur.toFixed(1)}s...`);
      if (elapsed >= totalDur + 0.08) {
        try { src.stop(); } catch {}
        recorder.stop();
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  await stopped;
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
  opts.onProgress?.(3, 'Ładowanie grafik i logo ODLOTek...');
  await preloadAllEpisodeAssets(episode);

  const demoMode = opts.includeDemoAudio ? (episode.demoVoiceMode === 'silent' ? 'silent' : 'babble') : 'silent';
  const resolved: ResolvedSceneAudio[] = [];
  for (let i = 0; i < episode.scenes.length; i++) {
    if (opts.signal?.aborted) throw new Error('Anulowano eksport');
    opts.onProgress?.(5 + Math.round((i / episode.scenes.length) * 10), `Przetwarzanie audio sceny ${i + 1}/${episode.scenes.length}...`);
    resolved.push(await resolveSceneAudio(episode.scenes[i], characters, demoMode, 48000));
  }

  const introDur = episode.includeIntro ? INTRO_DURATION_SEC : 0;
  const outroDur = episode.includeOutro ? OUTRO_DURATION_SEC : 0;

  opts.onProgress?.(16, 'Miksowanie głosów, SFX i muzyki w tle...');
  const mixedAudio = await mixFullEpisodeAudio(episode, resolved, introDur, outroDur, 48000);

  const { w, h } = getCanvasSize(episode.aspectRatio, opts.resolution);
  if (opts.preferMp4) {
    const wc = await canUseWebCodecsMp4(w, h, opts.fps);
    if (wc.ok) {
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
          wc.videoCodec,
          opts
        );
      } catch (err) {
        if (opts.signal?.aborted) throw err;
        console.warn('WebCodecs MP4 fallback to MediaRecorder:', err);
      }
    }
  }

  return exportWithMediaRecorder(episode, characters, resolved, mixedAudio, introDur, outroDur, w, h, opts.fps, opts);
}
