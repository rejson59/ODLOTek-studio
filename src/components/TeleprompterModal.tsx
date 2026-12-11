import { narrationRange, spokenScenes } from '../lib/narrationRange';
import { proposeTakeCuts, validTakeCuts } from '../lib/continuousTake';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  Mic,
  Play,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { EMOTIONS, estimatePolishDuration } from '../data/presets';
import {
  AUTO_TRIM_REC_STORAGE_KEY,
  RAW_MIC_STORAGE_KEY,
  audioBufferToWavBlob,
  computeWaveformBars,
  concatAudioBuffers,
  decodeBlobToAudioBuffer,
  detectSpeechBounds,
  getAudioContext,
  getStudioMicConstraints,
  getStudioRecorderConfig,
  processVoiceBuffer,
  sliceAudioBuffer,
} from '../lib/audioEngine';
import { loadAudioBlob, removeAudioBlob, saveAudioBlob } from '../lib/audioStore';
import type { CharacterConfig, Episode, Scene } from '../types/studio';
import { CharacterPreview } from './CharacterPreview';
import { useConfirm } from './ConfirmDialog';

export interface ContinuousTakeScenePatch {
  sceneId: string;
  patch: Partial<Scene>;
}

interface TeleprompterModalProps {
  episode: Episode;
  characters: CharacterConfig[];
  initialSceneId?: string;
  onUpdateScene: (sceneId: string, patch: Partial<Scene>) => void;
  /** Atomically applies all clips created from one uninterrupted narration take. */
  onApplyContinuousTake: (patches: ContinuousTakeScenePatch[]) => void;
  onAudioSaved?: (audioId: string, blob: Blob) => void;
  onAudioDeleted?: (audioId: string) => void;
  onClose: () => void;
}

export const TeleprompterModal: React.FC<TeleprompterModalProps> = ({
  episode,
  characters,
  initialSceneId,
  onUpdateScene,
  onApplyContinuousTake,
  onAudioSaved,
  onAudioDeleted,
  onClose,
}) => {
  const [onlyUnrecorded, setOnlyUnrecorded] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [continuousStoryMode, setContinuousStoryMode] = useState(false);
  const [rangeStart, setRangeStart] = useState(() => Math.max(0, episode.scenes.findIndex(s => s.id === initialSceneId)));
  const [rangeEnd, setRangeEnd] = useState(episode.scenes.length - 1);
  const [pendingTake, setPendingTake] = useState<{ blob: Blob; scenes: Scene[]; markers: number[] } | null>(null);
  const [lastSpoken, setLastSpoken] = useState(-1);
  const [takeBuffer, setTakeBuffer] = useState<AudioBuffer | null>(null);
  const [takeCuts, setTakeCuts] = useState<number[]>([]);
  const [takeUrl, setTakeUrl] = useState('');
  const [markedIndex, setMarkedIndex] = useState(0);
  const markersRef = useRef<number[]>([]);
  const captureStartedRef = useRef(0);
  const reviewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!pendingTake) { setTakeBuffer(null); setTakeCuts([]); setTakeUrl(''); return; }
    const url = URL.createObjectURL(pendingTake.blob);
    setTakeUrl(url);
    let cancelled = false;
    decodeBlobToAudioBuffer(pendingTake.blob).then(buffer => {
      if (!cancelled) setTakeBuffer(buffer);
    }).catch(() => { if (!cancelled) setError('Nie udało się odczytać nagrania.'); });
    return () => { cancelled = true; URL.revokeObjectURL(url); };
  }, [pendingTake]);

  useEffect(() => {
    if (!pendingTake || !takeBuffer || lastSpoken < 0) { setTakeCuts([]); return; }
    setTakeCuts(proposeTakeCuts(takeBuffer, spokenScenes(pendingTake.scenes, lastSpoken).map(s => s.text), pendingTake.markers));
  }, [pendingTake, takeBuffer, lastSpoken]);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isApplyingContinuousTake, setIsApplyingContinuousTake] = useState(false);
  const [isRebuildingTake, setIsRebuildingTake] = useState(false);
  const [continuousTakeSummary, setContinuousTakeSummary] = useState<string | null>(null);
  const [useCountdown, setUseCountdown] = useState(false);
  const [rawMicMode, setRawMicMode] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(RAW_MIC_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [autoTrimRec, setAutoTrimRec] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(AUTO_TRIM_REC_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSavedId, setJustSavedId] = useState<string | null>(null);

  const [currentSceneId, setCurrentSceneId] = useState<string>(() => {
    if (initialSceneId && episode.scenes.some((s) => s.id === initialSceneId)) {
      return initialSceneId;
    }
    const firstUnrec = episode.scenes.find((s) => !s.audioId);
    return firstUnrec?.id ?? episode.scenes[0]?.id ?? '';
  });

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const meterRafRef = useRef<number>(0);
  const countdownRef = useRef<number | null>(null);
  const playSrcRef = useRef<AudioBufferSourceNode | null>(null);

  const queue = useMemo(() => {
    if (!onlyUnrecorded) return episode.scenes;
    const unrec = episode.scenes.filter((s) => !s.audioId || s.id === currentSceneId);
    return unrec.length > 0 ? unrec : episode.scenes;
  }, [episode.scenes, onlyUnrecorded, currentSceneId]);

  const queueIdx = useMemo(() => {
    const idx = queue.findIndex((s) => s.id === currentSceneId);
    return idx >= 0 ? idx : 0;
  }, [queue, currentSceneId]);

  const scene = queue[queueIdx] ?? episode.scenes[0];
  const fullSceneNumber = useMemo(
    () => episode.scenes.findIndex((s) => s.id === scene?.id) + 1,
    [episode.scenes, scene?.id]
  );
  const nextScene = queue[queueIdx + 1] ?? null;
  const recordedTotal = useMemo(
    () => episode.scenes.filter((s) => Boolean(s.audioId)).length,
    [episode.scenes]
  );
  const selectedRange = useMemo(() => narrationRange(episode.scenes, rangeStart, rangeEnd), [episode.scenes, rangeStart, rangeEnd]);
  const storyCue = useMemo(() => {
    const estimates = selectedRange.map((item) => Math.max(0.55, estimatePolishDuration(item.text)));
    const total = estimates.reduce((sum, value) => sum + value, 0);
    let elapsed = 0;
    let activeIndex = 0;
    for (let index = 0; index < estimates.length; index++) {
      elapsed += estimates[index];
      if (recSec <= elapsed || index === estimates.length - 1) {
        activeIndex = index;
        break;
      }
    }
    return { estimates, total, activeIndex };
  }, [selectedRange, recSec]);

  const char = useMemo(
    () => characters.find((c) => c.id === scene?.speakerId) ?? characters[0],
    [characters, scene?.speakerId]
  );
  const emotionMeta = useMemo(
    () => EMOTIONS.find((e) => e.id === scene?.emotion),
    [scene?.emotion]
  );

  const stopPreviewAudio = useCallback(() => {
    if (playSrcRef.current) {
      try {
        playSrcRef.current.stop();
        playSrcRef.current.disconnect();
      } catch {}
      playSrcRef.current = null;
    }
    setIsPlayingTake(false);
  }, []);

  const stopRecording = useCallback(() => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
      setCountdown(null);
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    cancelAnimationFrame(meterRafRef.current);
    setMicLevel(0);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        setIsFinalizing(true);
        recorderRef.current.stop();
      } catch { setIsFinalizing(false); setError('Nie udało się zatrzymać nagrania.'); }
    }
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      stopRecording();
      stopPreviewAudio();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopRecording, stopPreviewAudio]);

  /**
   * „Przebuduj podział dubli”: nagrania per scena powstały przez pocięcie
   * jednego nagrania z telepromptera, więc po sklejeniu w kolejności odcinka
   * odtwarzają oryginalny dubel. Dzięki temu można policzyć granice od nowa —
   * już po realnych pauzach — i podmienić wszystkie klipy jednym zapisem.
   */
  const rebuildTakeFromExisting = useCallback(async () => {
    setIsRebuildingTake(true);
    setError(null);
    try {
      const recorded = episode.scenes.filter((item): item is Scene & { audioId: string } => Boolean(item.audioId));
      if (recorded.length < 2) throw new Error('Potrzebne są co najmniej dwa nagrane fragmenty, żeby cokolwiek przebudować.');
      const buffers: AudioBuffer[] = [];
      for (const item of recorded) {
        const blob = await loadAudioBlob(item.audioId);
        if (!blob) throw new Error(`Brak pliku nagrania dla sceny „${item.text.slice(0, 40)}…”. Otwórz odcinek tam, gdzie nagrywałeś, albo pobierz nagrania z chmury.`);
        buffers.push(await decodeBlobToAudioBuffer(blob));
      }
      const merged = concatAudioBuffers(buffers);
      setLastSpoken(recorded.length - 1);
      setPendingTake({ blob: audioBufferToWavBlob(merged), scenes: recorded, markers: [] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Nie udało się skleić nagrań odcinka.');
    } finally {
      setIsRebuildingTake(false);
    }
  }, [episode.scenes]);

  const applyContinuousTake = useCallback(
    async (buffer: AudioBuffer, targetScenes: Scene[], cuts: number[]) => {
      if (
        targetScenes.some((s) => s.audioId) &&
        !(await confirm({
          title: 'Zastąpić istniejące nagrania?',
          description: 'Niektóre z wybranych scen mają już nagrany głos. Nowy dubel nadpisze je bez możliwości cofnięcia.',
          confirmLabel: 'Zastąp nagrania',
          tone: 'warning',
        }))
      ) {
        return;
      }
      stopPreviewAudio();
      reviewAudioRef.current?.pause();
      setIsApplyingContinuousTake(true);
      setContinuousTakeSummary(null);
      const savedAudio: Array<{ audioId: string; blob: Blob }> = [];
      let applied = false;
      try {
        if (!validTakeCuts(cuts, targetScenes.length) || cuts[cuts.length - 1] > buffer.duration) throw new Error('Sprawdź kolejność i długość granic scen.');

        const patches: ContinuousTakeScenePatch[] = [];
        for (let index = 0; index < targetScenes.length; index++) {
          const targetScene = targetScenes[index];
          const clip = sliceAudioBuffer(buffer, cuts[index], cuts[index + 1]);
          const clipBlob = audioBufferToWavBlob(clip);
          const audioId = `story-${targetScene.id}-${Date.now()}-${index}`;
          await saveAudioBlob(audioId, clipBlob);
          savedAudio.push({ audioId, blob: clipBlob });
          // Reviewed boundaries are authoritative: do not trim soft syllables at a cut.
          const trim = { trimStart: 0, trimEnd: 0 };
          const trimEnd = trim.trimEnd > trim.trimStart ? trim.trimEnd : clip.duration;
          const spokenSec = Math.max(0.45, trimEnd - trim.trimStart);
          const playbackSec = spokenSec / Math.max(0.65, Math.min(1.6, targetScene.voiceEffects.speed || 1));
          patches.push({
            sceneId: targetScene.id,
            patch: {
              audioId,
              audioDurationSec: Number(clip.duration.toFixed(2)),
              audioTrimStart: trim.trimStart,
              audioTrimEnd: trim.trimEnd,
              audioWaveform: computeWaveformBars(clip, 44),
              // The edit follows the natural delivery instead of forcing narration back into the old estimated duration.
              durationSec: Number(Math.max(0.6, playbackSec).toFixed(2)),
            },
          });
        }
        // One episode update prevents stale React state from dropping all but the final scene in a 24-clip import.
        onApplyContinuousTake(patches);
        // Stare klipy po przebudowie podziału nie mogą zostać w chmurze jako
        // śmieci — usuwamy te, których nie używa już żadna inna scena.
        patches.forEach(({ sceneId }) => {
          const previous = episode.scenes.find((item) => item.id === sceneId)?.audioId;
          if (!previous) return;
          if (episode.scenes.some((item) => item.id !== sceneId && item.audioId === previous)) return;
          void removeAudioBlob(previous).catch(() => {});
          onAudioDeleted?.(previous);
        });
        applied = true;
        savedAudio.forEach(({ audioId, blob: savedBlob }) => onAudioSaved?.(audioId, savedBlob));
        setCurrentSceneId(targetScenes[targetScenes.length - 1]?.id ?? '');
        setPendingTake(null);
        setContinuousTakeSummary(`Gotowe: ${patches.length} scen • czas i lip-sync dopasowane do nagranych fragmentów.`);
      } catch (cause) {
        if (!applied) await Promise.all(savedAudio.map(({ audioId }) => removeAudioBlob(audioId).catch(() => {})));
        setError(cause instanceof Error ? cause.message : 'Nie udało się automatycznie podzielić nagrania.');
      } finally {
        setIsApplyingContinuousTake(false);
      }
    },
    [onApplyContinuousTake, onAudioSaved, stopPreviewAudio]
  );

  const startCaptureNow = useCallback(
    async (targetSceneId: string, isContinuousTake = false) => {
      setError(null);
      setIsStarting(true);
      stopPreviewAudio();
      const captureScenes = selectedRange.slice();
      markersRef.current = [];
      setMarkedIndex(0);
      try {
        const stream = await navigator.mediaDevices.getUserMedia(getStudioMicConstraints(rawMicMode));
        streamRef.current = stream;
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const { mime, options } = getStudioRecorderConfig();
        const recorder = new MediaRecorder(stream, options);
        recorderRef.current = recorder;
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        const doAutoTrim = autoTrimRec;
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          const blob = new Blob(chunks, { type: mime || 'audio/webm' });
          if (blob.size < 200) { setError('Nagranie jest puste. Spróbuj ponownie.'); setIsFinalizing(false); return; }
          try {
            if (isContinuousTake) {
              setPendingTake({ blob, scenes: captureScenes, markers: [...markersRef.current] });
              setLastSpoken(-1);
              return;
            }
            const decoded = await decodeBlobToAudioBuffer(blob);
            const audioId = `rec-${targetSceneId}-${Date.now()}`;
            await saveAudioBlob(audioId, blob);
            const bars = computeWaveformBars(decoded, 44);
            const bounds = doAutoTrim ? detectSpeechBounds(decoded) : { trimStart: 0, trimEnd: 0, savedSec: 0 };
            onUpdateScene(targetSceneId, {
              audioId,
              audioDurationSec: Number(decoded.duration.toFixed(2)),
              audioTrimStart: bounds.trimStart,
              audioTrimEnd: bounds.trimEnd,
              audioWaveform: bars,
            });
            setJustSavedId(targetSceneId);
            onAudioSaved?.(audioId, blob);
          } catch {
            setError('Nie udało się odczytać nagrania. Spróbuj ponownie.');
          } finally {
            setIsFinalizing(false);
          }
        };

        const startedMs = performance.now();
        recorder.start(100);
        captureStartedRef.current = performance.now();
        setIsRecording(true);
        setRecSec(0);
        setJustSavedId(null);

        timerRef.current = window.setInterval(() => {
          setRecSec((performance.now() - startedMs) / 1000);
        }, 80);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const v = Math.abs(data[i] - 128) / 128;
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(1, peak * 1.9));
          meterRafRef.current = requestAnimationFrame(tickMeter);
        };
        meterRafRef.current = requestAnimationFrame(tickMeter);
      } catch {
        streamRef.current?.getTracks().forEach(t => t.stop());
        streamRef.current = null;
        setError('Nie udało się uruchomić mikrofonu. Sprawdź uprawnienia i spróbuj ponownie.');
      } finally {
        setIsStarting(false);
      }
    },
    [onUpdateScene, onAudioSaved, stopPreviewAudio, rawMicMode, autoTrimRec, selectedRange]
  );

  const toggleRecord = useCallback(() => {
    if (!scene || isApplyingContinuousTake || isFinalizing || isStarting || pendingTake) return;
    if (isRecording || countdown !== null) {
      stopRecording();
      return;
    }
    const targetSceneId = continuousStoryMode ? '__continuous_story__' : scene.id;
    const begin = () => startCaptureNow(targetSceneId, continuousStoryMode);
    if (useCountdown) {
      let c = 3;
      setCountdown(c);
      countdownRef.current = window.setInterval(() => {
        c -= 1;
        if (c <= 0) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          countdownRef.current = null;
          setCountdown(null);
          begin();
        } else {
          setCountdown(c);
        }
      }, 550);
    } else {
      begin();
    }
  }, [scene, isRecording, countdown, useCountdown, stopRecording, startCaptureNow, continuousStoryMode, isApplyingContinuousTake, isFinalizing, isStarting, pendingTake]);

  const markNextScene = useCallback(() => {
    if (!continuousStoryMode || !isRecording || markersRef.current.length >= selectedRange.length - 1) return;
    const at = (performance.now() - captureStartedRef.current) / 1000;
    const previous = markersRef.current.at(-1) ?? 0;
    if (at - previous < 0.1) return;
    markersRef.current.push(at);
    setMarkedIndex(markersRef.current.length);
  }, [continuousStoryMode, isRecording, selectedRange.length]);

  const playTakeClip = useCallback(async (index: number) => {
    if (!takeBuffer || !validTakeCuts(takeCuts, lastSpoken + 1)) return;
    stopPreviewAudio();
    reviewAudioRef.current?.pause();
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = takeBuffer;
    source.connect(ctx.destination);
    playSrcRef.current = source;
    setIsPlayingTake(true);
    source.onended = () => { if (playSrcRef.current === source) { playSrcRef.current = null; setIsPlayingTake(false); } };
    source.start(0, takeCuts[index], takeCuts[index + 1] - takeCuts[index]);
  }, [takeBuffer, takeCuts, lastSpoken, stopPreviewAudio]);

  const handlePlayTake = useCallback(async () => {
    if (!scene?.audioId || isRecording) return;
    if (isPlayingTake) {
      stopPreviewAudio();
      return;
    }
    setError(null);
    try {
      const blob = await loadAudioBlob(scene.audioId);
      if (!blob) {
        setError('Brak pliku audio w pamięci lokalnej — użyj „Pobierz z chmury” jeśli nagrałeś go na innym urządzeniu.');
        return;
      }
      const raw = await decodeBlobToAudioBuffer(blob);
      const processed = await processVoiceBuffer(
        raw,
        scene.voiceEffects,
        scene.audioTrimStart ?? 0,
        scene.audioTrimEnd ?? 0
      );
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const src = ctx.createBufferSource();
      src.buffer = processed;
      src.connect(ctx.destination);
      playSrcRef.current = src;
      setIsPlayingTake(true);
      src.onended = () => setIsPlayingTake(false);
      src.start();
    } catch {
      setIsPlayingTake(false);
    }
  }, [scene, isRecording, isPlayingTake, stopPreviewAudio]);

  const handleDeleteTake = useCallback(async () => {
    if (!scene?.audioId || isRecording) return;
    stopPreviewAudio();
    const oldId = scene.audioId;
    await removeAudioBlob(oldId).catch(() => {});
    onUpdateScene(scene.id, {
      audioId: undefined,
      audioDurationSec: undefined,
      audioTrimStart: 0,
      audioTrimEnd: 0,
      audioWaveform: undefined,
    });
    onAudioDeleted?.(oldId);
    setJustSavedId(null);
  }, [scene, isRecording, stopPreviewAudio, onUpdateScene, onAudioDeleted]);

  const goPrev = useCallback(() => {
    if (continuousStoryMode) return;
    if (isRecording) stopRecording();
    stopPreviewAudio();
    if (queueIdx > 0) setCurrentSceneId(queue[queueIdx - 1].id);
  }, [isRecording, stopRecording, stopPreviewAudio, queueIdx, queue, continuousStoryMode]);

  const goNext = useCallback(() => {
    if (continuousStoryMode) return;
    if (isRecording) stopRecording();
    stopPreviewAudio();
    if (onlyUnrecorded) {
      const nextUnrec = episode.scenes.find((s, i) => i >= fullSceneNumber && !s.audioId);
      const wrapUnrec = episode.scenes.find((s) => s.id !== scene?.id && !s.audioId);
      if (nextUnrec) setCurrentSceneId(nextUnrec.id);
      else if (wrapUnrec) setCurrentSceneId(wrapUnrec.id);
      return;
    }
    if (queueIdx < queue.length - 1) setCurrentSceneId(queue[queueIdx + 1].id);
  }, [isRecording, stopRecording, stopPreviewAudio, onlyUnrecorded, episode.scenes, fullSceneNumber, scene?.id, queueIdx, queue, continuousStoryMode]);

  const closeTeleprompter = useCallback(async () => {
    if (isRecording || isStarting || isFinalizing || isApplyingContinuousTake) {
      setError('Najpierw zatrzymaj nagrywanie i poczekaj na jego przygotowanie.');
      return;
    }
    if (
      pendingTake &&
      !(await confirm({
        title: 'Odrzucić niezapisany dubel?',
        description: 'Nagranie nie zostało jeszcze zapisane w scenach — po zamknięciu przepadnie.',
        confirmLabel: 'Odrzuć i zamknij',
        tone: 'danger',
      }))
    ) {
      return;
    }
    stopRecording();
    stopPreviewAudio();
    onClose();
  }, [isRecording, isStarting, isFinalizing, isApplyingContinuousTake, pendingTake, stopRecording, stopPreviewAudio, onClose]);

  // Fast keyboard-driven recording controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggleRecord();
      } else if (e.code === 'Enter') {
        e.preventDefault();
        if (continuousStoryMode && isRecording) markNextScene(); else goNext();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        handlePlayTake();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        if (!isRecording && countdown === null && scene && !isApplyingContinuousTake && !isFinalizing && !isStarting && !pendingTake) {
          startCaptureNow(continuousStoryMode ? '__continuous_story__' : scene.id, continuousStoryMode);
        }
      } else if (e.code === 'Escape') {
        e.preventDefault();
        closeTeleprompter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleRecord, goNext, goPrev, handlePlayTake, isRecording, scene, startCaptureNow, stopRecording, stopPreviewAudio, onClose, continuousStoryMode, isApplyingContinuousTake, isFinalizing, isStarting, pendingTake, countdown, closeTeleprompter, markNextScene]);

  if (!scene) return null;

  const pct = episode.scenes.length > 0 ? Math.round((recordedTotal / episode.scenes.length) * 100) : 0;
  const isIntertitle = scene.speakerId === 'narrator';

  return (
    <>
      {confirmDialog}
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0d12]/97 backdrop-blur-md text-white">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242a38] bg-[#11151e] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
            <Mic className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm sm:text-base font-black text-white">
              Tryb Telepromptera — {episode.title}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>
                Nagrano <strong className="text-emerald-400">{recordedTotal}/{episode.scenes.length}</strong> ({pct}%)
              </span>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#242a38]">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {continuousStoryMode && (
                <span className="rounded bg-[#00d8ff]/15 px-1.5 py-0.5 font-bold text-[#7ceeff]">JEDEN DUBEL • AUTO-PODZIAŁ</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-xl border border-[#2c3345] bg-[#10151f] text-xs font-bold">
            <button
              type="button"
              disabled={isRecording || isApplyingContinuousTake || isFinalizing || isStarting || countdown !== null || !!pendingTake}
              onClick={() => setContinuousStoryMode(false)}
              className={`px-2.5 py-1.5 transition disabled:opacity-45 ${!continuousStoryMode ? 'bg-[#ffe600] text-[#0e1014]' : 'text-slate-400 hover:text-white'}`}
            >
              Po scenie
            </button>
            <button
              type="button"
              disabled={isRecording || isApplyingContinuousTake || isFinalizing || isStarting || countdown !== null || !!pendingTake}
              onClick={() => {
                setContinuousStoryMode(true);
                setOnlyUnrecorded(false);
                setContinuousTakeSummary(null);
              }}
              className={`px-2.5 py-1.5 transition disabled:opacity-45 ${continuousStoryMode ? 'bg-[#00d8ff] text-[#0e1014]' : 'text-slate-400 hover:text-white'}`}
              title="Jedno nagranie wybranego zakresu scen."
            >
              Kilka scen
            </button>
          </div>
          <button
            type="button"
            disabled={continuousStoryMode || isRecording || isFinalizing || isStarting || countdown !== null}
            onClick={() => setOnlyUnrecorded((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              onlyUnrecorded
                ? 'border-[#ffe600] bg-[#ffe600] text-[#0e1014]'
                : 'border-[#2c3345] bg-[#1a1f2b] text-slate-300 hover:text-white'
            }`}
          >
            {onlyUnrecorded ? 'Filtr: Tylko nienagrane' : 'Wszystkie sceny'}
          </button>
          <label
            className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer"
            title="Wyłącza tłumiące filtry przeglądarki (echoCancellation/noiseSuppression) i nagrywa czyste 48kHz / 192 kbps z mikrofonu USB np. Fifine Q6"
          >
            <input
              type="checkbox"
              checked={rawMicMode}
              onChange={(e) => {
                const v = e.target.checked;
                setRawMicMode(v);
                try { localStorage.setItem(RAW_MIC_STORAGE_KEY, v ? '1' : '0'); } catch {}
              }}
              className="accent-emerald-400"
            />
            Studio USB (192k)
          </label>
          <label
            className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-[#2c3345] bg-[#1a1f2b] px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
            title="Automatycznie przycina pustą ciszę na starcie i końcu po zatrzymaniu nagrania (surowy plik zostaje cały!)"
          >
            <input
              type="checkbox"
              checked={autoTrimRec}
              onChange={(e) => {
                const v = e.target.checked;
                setAutoTrimRec(v);
                try { localStorage.setItem(AUTO_TRIM_REC_STORAGE_KEY, v ? '1' : '0'); } catch {}
              }}
              className="accent-[#00d8ff]"
            />
            Auto-trim ciszy
          </label>
          <label className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#2c3345] bg-[#1a1f2b] px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useCountdown}
              onChange={(e) => setUseCountdown(e.target.checked)}
              className="accent-[#ffe600]"
            />
            Odliczanie 3-2-1
          </label>
          <button
            type="button"
            onClick={closeTeleprompter}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2c3345] bg-[#1a1f2b] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#ff3d1f] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
            Zamknij
          </button>
        </div>
      </header>

      {/* Main Centered Script Card */}
      <main className={`flex-1 flex flex-col items-center overflow-y-auto px-4 py-6 sm:px-8 ${continuousStoryMode ? 'justify-start' : 'justify-center'}`}>
        <div className="w-full max-w-3xl space-y-5">
          {/* Speaker + Emotion Badge Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {!isIntertitle && char && (
                <CharacterPreview
                  character={char}
                  emotion={scene.emotion}
                  size={64}
                  bgColor={scene.background.startsWith('solid-') ? '#ffe600' : '#fffef5'}
                  className="rounded-2xl border-2 border-[#0e1014] shadow-md shrink-0"
                />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-[#ffe600] px-2 py-0.5 font-mono text-xs font-black text-[#0e1014]">
                    {continuousStoryMode ? `SCENY ${rangeStart + 1}–${rangeEnd + 1} • ${selectedRange.length}` : `SCENA #${fullSceneNumber} / ${episode.scenes.length}`}
                  </span>
                  {!continuousStoryMode && (scene.audioId ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                      <Check className="h-3 w-3" />
                      {justSavedId === scene.id ? 'Zapisano!' : `Nagrane (${(scene.audioDurationSec ?? scene.durationSec).toFixed(1)}s)`}
                    </span>
                  ) : (
                    <span className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                      Do nagrania (~{scene.durationSec.toFixed(1)}s)
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-base font-black text-white flex items-center gap-2">
                  <span>{continuousStoryMode ? 'Czytasz wybrane sceny bez przerywania' : isIntertitle ? 'Plansza narratora' : char?.name}</span>
                  {!continuousStoryMode && emotionMeta && (
                    <span className="rounded-md bg-[#1f2534] px-2 py-0.5 text-xs font-semibold text-slate-300">
                      {emotionMeta.badge} {emotionMeta.label}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {!continuousStoryMode && scene.voiceEffects.pitchSemitones !== 0 && (
              <span className="rounded-lg border border-[#00d8ff]/40 bg-[#00d8ff]/10 px-2.5 py-1 text-[11px] font-bold text-[#7de7ff]">
                Pitch: {scene.voiceEffects.pitchSemitones > 0 ? '+' : ''}
                {scene.voiceEffects.pitchSemitones} półtonów
              </span>
            )}
          </div>

          {continuousStoryMode && (
            <div className="rounded-2xl border border-[#30394b] bg-[#121720] p-4">
              <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-sm text-white">Zakres nagrania</strong><span className="text-xs font-bold text-[#7ceeff]">{selectedRange.length} {selectedRange.length === 1 ? 'scena' : 'scen'}</span></div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-400">Od sceny<select aria-label="Pierwsza scena nagrania" disabled={isRecording || isStarting || isFinalizing || countdown !== null || !!pendingTake || isApplyingContinuousTake} value={rangeStart} onChange={e => { const start = Number(e.target.value); setRangeStart(start); setRangeEnd(end => Math.max(start, end)); }} className="mt-1 w-full rounded-xl border border-[#344052] bg-[#1a202b] px-3 py-2 text-sm text-white disabled:opacity-50">{episode.scenes.map((item, i) => <option key={item.id} value={i}>{i + 1}. {item.text.slice(0, 55)}</option>)}</select></label>
                <label className="text-xs text-slate-400">Do sceny<select aria-label="Ostatnia planowana scena" disabled={isRecording || isStarting || isFinalizing || countdown !== null || !!pendingTake || isApplyingContinuousTake} value={rangeEnd} onChange={e => setRangeEnd(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-[#344052] bg-[#1a202b] px-3 py-2 text-sm text-white disabled:opacity-50">{episode.scenes.map((item, i) => i >= rangeStart && <option key={item.id} value={i}>{i + 1}. {item.text.slice(0, 55)}</option>)}</select></label>
              </div>
              <p className="mt-2 text-xs text-slate-400">Naciśnij Stop, kiedy chcesz. Po nagraniu wskażesz ostatnią przeczytaną scenę przed zapisem.</p>
            </div>
          )}
          {!pendingTake && !isRecording && !isApplyingContinuousTake && episode.scenes.filter((item) => item.audioId).length > 1 && (
            <div className="rounded-2xl border border-[#30394b] bg-[#121720] p-4">
              <strong className="block text-sm text-white">Głos pocięty krzywo?</strong>
              <p className="mt-1 text-xs text-slate-400">
                Skleja wszystkie nagrania odcinka w jeden dubel, liczy granice scen od nowa (po realnych pauzach) i podmienia klipy jednym zapisem.
              </p>
              <button
                type="button"
                disabled={isRebuildingTake}
                onClick={() => void rebuildTakeFromExisting()}
                className="mt-2 rounded-xl border border-[#00d8ff]/50 bg-[#00d8ff]/15 px-3 py-2 text-xs font-bold text-[#7ceeff] disabled:opacity-50"
              >
                {isRebuildingTake ? 'Sklejam nagrania…' : 'Przebuduj podział dubli'}
              </button>
            </div>
          )}
          {pendingTake && (
            <div role="status" className="space-y-3 rounded-2xl border border-[#00d8ff]/40 bg-[#00d8ff]/10 p-4">
              <strong className="block text-sm text-white">Gdzie skończyłeś czytać?</strong>
              <label className="block text-xs text-slate-300">Ostatnia przeczytana scena<select aria-label="Ostatnia przeczytana scena" disabled={isApplyingContinuousTake} value={lastSpoken} onChange={e => setLastSpoken(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-[#344052] bg-[#141a24] px-3 py-2 text-sm text-white"><option value={-1} disabled>Wybierz ostatnią scenę…</option>{pendingTake.scenes.map((item, i) => <option key={item.id} value={i}>{rangeStart + i + 1}. {item.text.slice(0, 70)}</option>)}</select></label>
              <p className="text-xs text-slate-300">Automatyczny podział jest przybliżony, nie rozpoznaje słów. Odsłuchaj i popraw granice przed zapisem.</p>
              {takeUrl && <audio ref={reviewAudioRef} controls src={takeUrl} className="w-full" onPlay={stopPreviewAudio} />}
              {lastSpoken >= 0 && takeBuffer && validTakeCuts(takeCuts, lastSpoken + 1) && (
                <div className="space-y-3">
                  <label className="block text-xs text-slate-300">Początek nagrania: {takeCuts[0].toFixed(2)} s
                    <input aria-label="Początek nagrania" type="range" min="0" max={takeCuts[1] - 0.05} step="0.01" value={takeCuts[0]} onChange={e => { const value = Number(e.target.value); setTakeCuts(prev => prev.map((cut, j) => j === 0 ? value : cut)); }} className="mt-1 w-full accent-cyan-400" />
                  </label>
                  {spokenScenes(pendingTake.scenes, lastSpoken).map((item, i) => (
                    <div key={item.id} className="rounded-xl border border-[#344052] bg-[#141a24] p-3">
                      <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold">{rangeStart + i + 1}. {item.text}</span><button type="button" onClick={() => void playTakeClip(i)} className="shrink-0 rounded-lg bg-[#263347] px-3 py-2 text-xs font-bold">▶ Odsłuchaj scenę</button></div>
                      <div className="mt-1 text-[11px] text-slate-400">{takeCuts[i].toFixed(2)}–{takeCuts[i + 1].toFixed(2)} s</div>
                      {i < lastSpoken && <label className="mt-2 block text-xs text-slate-300">Koniec tej sceny / początek następnej
                        <input aria-label={`Granica po scenie ${rangeStart + i + 1}`} type="range" min={takeCuts[i] + 0.05} max={takeCuts[i + 2] - 0.05} step="0.01" value={takeCuts[i + 1]} onChange={e => { const value = Number(e.target.value); setTakeCuts(prev => prev.map((cut, j) => j === i + 1 ? value : cut)); }} className="mt-1 w-full accent-cyan-400" />
                        <button type="button" onClick={() => { const value = reviewAudioRef.current?.currentTime; if (value !== undefined && value >= takeCuts[i] + 0.05 && value <= takeCuts[i + 2] - 0.05) setTakeCuts(prev => prev.map((cut, j) => j === i + 1 ? value : cut)); }} className="rounded-lg border border-[#465166] px-2 py-1">Ustaw granicę w pozycji odtwarzacza</button>
                      </label>}
                    </div>
                  ))}
                  <label className="block text-xs text-slate-300">Koniec nagrania: {takeCuts.at(-1)?.toFixed(2)} s
                    <input aria-label="Koniec nagrania" type="range" min={takeCuts[takeCuts.length - 2] + 0.05} max={takeBuffer.duration} step="0.01" value={takeCuts[takeCuts.length - 1]} onChange={e => { const value = Number(e.target.value); setTakeCuts(prev => prev.map((cut, j) => j === prev.length - 1 ? value : cut)); }} className="mt-1 w-full accent-cyan-400" />
                  </label>
                </div>
              )}
              {lastSpoken >= 0 && takeBuffer && !validTakeCuts(takeCuts, lastSpoken + 1) && <p className="text-xs text-amber-300">Nagranie jest za krótkie dla tylu scen. Wybierz mniej scen lub nagraj ponownie.</p>}
              <div className="flex flex-wrap gap-2"><button type="button" disabled={isApplyingContinuousTake || lastSpoken < 0 || !takeBuffer || !validTakeCuts(takeCuts, lastSpoken + 1)} onClick={() => { setError(null); if (takeBuffer) void applyContinuousTake(takeBuffer, spokenScenes(pendingTake.scenes, lastSpoken), takeCuts); }} className="rounded-xl bg-[#ffe600] px-4 py-2 text-xs font-bold text-[#101319] disabled:opacity-50">{lastSpoken < 0 ? 'Zapisz sceny' : `Zapisz ${lastSpoken + 1} scen`}</button><button type="button" disabled={isApplyingContinuousTake} onClick={async () => { if (await confirm({ title: 'Odrzucić niezapisany dubel?', description: 'Nagranie przepadnie bez zapisu.', confirmLabel: 'Odrzuć', tone: 'danger' })) { setPendingTake(null); setError(null); } }} className="rounded-xl border border-[#465166] px-4 py-2 text-xs font-bold text-slate-200 disabled:opacity-50">Odrzuć dubel</button></div>
            </div>
          )}

          {/* Giant readable script cue box */}
          <div
            className={`relative rounded-3xl border-2 p-6 sm:p-10 transition ${
              isRecording
                ? 'border-[#ff3d1f] bg-[#1c1317] shadow-[0_0_40px_rgba(255,61,31,0.22)]'
                : countdown !== null
                ? 'border-[#ffe600] bg-[#1e1c12]'
                : 'border-[#2c3448] bg-[#151923]'
            }`}
          >
            {countdown !== null && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-[#0d0f14]/80">
                <span className="font-mono text-7xl font-black text-[#ffe600] animate-bounce">
                  {countdown}
                </span>
              </div>
            )}

            {continuousStoryMode ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs font-bold text-[#7ceeff]">
                  <span>{isRecording ? '● NAGRYWANIE — klikaj „Następna scena” na granicach lub zostaw pauzy do automatycznego podziału.' : 'Jedno nagranie dla wybranego zakresu. Po STOP zdecydujesz, gdzie skończyłeś.'}</span>
                  <span className="shrink-0 font-mono text-slate-400">~{storyCue.total.toFixed(0)} s tekstu</span>
                </div>
                <ol className="max-h-[44vh] space-y-2 overflow-y-auto pr-2 text-left">
                  {selectedRange.map((item, index) => (
                    <li
                      key={item.id}
                      className={`rounded-xl border px-4 py-3 transition ${
                        isRecording && index === (markedIndex > 0 ? markedIndex : storyCue.activeIndex)
                          ? 'border-[#ffe600] bg-[#ffe600]/15 text-white shadow-[0_0_18px_rgba(255,230,0,.12)]'
                          : 'border-[#2b3445] bg-[#10151f] text-slate-300'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                        <span>{String(rangeStart + index + 1).padStart(2, '0')} · {characters.find((candidate) => candidate.id === item.speakerId)?.name ?? 'Narrator'}</span>
                        <span>~{storyCue.estimates[index].toFixed(1)} s</span>
                      </div>
                      <p className="text-base leading-snug sm:text-lg">„{item.text}”</p>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p
                className="text-2xl sm:text-4xl font-bold leading-snug text-white text-center"
                style={{ fontFamily: 'var(--font-comic)' }}
              >
                „{scene.text}”
              </p>
            )}

            {/* Director note */}
            {!continuousStoryMode && scene.voiceNote && (
              <div className="mt-5 rounded-2xl border border-[#ffe600]/35 bg-[#ffe600]/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-100 text-center">
                🎬 <strong className="text-[#ffe600]">Jak zagrać:</strong> {scene.voiceNote}
              </div>
            )}

            {!continuousStoryMode && scene.collabNote && (
              <div className="mt-2.5 rounded-2xl border border-violet-400/35 bg-violet-500/12 px-4 py-2 text-xs font-semibold text-violet-200 flex items-center justify-center gap-1.5">
                <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                <span>Notatka: {scene.collabNote}</span>
              </div>
            )}
          </div>

          {/* Live Mic VU Meter */}
          <div className="space-y-1.5">
            <div className="h-3 w-full overflow-hidden rounded-full border border-[#283042] bg-[#11151d]">
              <div
                className={`h-full transition-[width] duration-75 ${
                  micLevel > 0.85 ? 'bg-[#ff3d1f]' : isRecording ? 'bg-emerald-400' : 'bg-slate-600'
                }`}
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>{isApplyingContinuousTake ? '✦ Dzielę historię na sceny…' : isRecording ? `${continuousStoryMode ? '● KILKA SCEN' : '● NAGRYWANIE'}: ${recSec.toFixed(1)}s` : 'Gotowy do nagrania'}</span>
              <span>Brzmienie zgodne z ustawieniami scen</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#ff3d1f]/50 bg-[#ff3d1f]/15 px-4 py-2.5 text-xs font-bold text-[#ffb4a8] text-center">
              {error}
            </div>
          )}
          {continuousTakeSummary && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-400/10 px-4 py-2.5 text-xs font-bold text-emerald-100 text-center">
              ✓ {continuousTakeSummary}
            </div>
          )}

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!continuousStoryMode && (
              <button
                type="button"
                onClick={goPrev}
                disabled={queueIdx <= 0}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#2d3548] bg-[#191e2a] px-4 py-3 text-sm font-bold text-slate-200 hover:bg-[#232a3b] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Poprzednia
              </button>
            )}

            <button
              type="button"
              onClick={toggleRecord}
              disabled={isApplyingContinuousTake || isFinalizing || isStarting || !!pendingTake}
              className={`inline-flex items-center gap-2.5 rounded-2xl px-7 py-3.5 text-base font-black transition active:scale-95 cursor-pointer shadow-lg disabled:cursor-wait disabled:opacity-55 ${
                isRecording
                  ? 'bg-[#ff3d1f] text-white shadow-[#ff3d1f]/30'
                  : continuousStoryMode
                  ? 'bg-[#00d8ff] text-[#0e1014] hover:bg-[#6ce8ff] shadow-[#00d8ff]/20'
                  : 'bg-[#ffe600] text-[#0e1014] hover:bg-[#ffed4a] shadow-[#ffe600]/20'
              }`}
            >
              {isApplyingContinuousTake ? (
                <>✦ DZIELĘ NA SCENY…</>
              ) : isFinalizing || isStarting ? (
                <>Przygotowywanie…</>
              ) : isRecording ? (
                <>
                  <Square className="h-5 w-5 fill-current" />
                  STOP ({recSec.toFixed(1)}s)
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  {continuousStoryMode ? 'NAGRAJ WYBRANE SCENY' : scene.audioId ? 'Nagraj dubel' : 'NAGRAJ'}
                </>
              )}
            </button>

            {continuousStoryMode && isRecording && selectedRange.length > 1 && (
              <button type="button" onClick={markNextScene} disabled={markedIndex >= selectedRange.length - 1} className="inline-flex items-center gap-2 rounded-2xl border border-cyan-400 bg-cyan-400/15 px-4 py-3 text-sm font-bold text-cyan-200 disabled:opacity-40">
                <ChevronRight className="h-4 w-4" /> Następna scena · Enter
              </button>
            )}

            {!continuousStoryMode && scene.audioId && !isRecording && (
              <>
                <button
                  type="button"
                  onClick={handlePlayTake}
                  className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-3 text-sm font-bold transition cursor-pointer ${
                    isPlayingTake
                      ? 'border-[#00d8ff] bg-[#00d8ff]/20 text-[#00d8ff]'
                      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  }`}
                >
                  {isPlayingTake ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlayingTake ? 'Stop' : 'Odsłuchaj'}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteTake}
                  title="Usuń nagranie tej sceny"
                  className="inline-flex items-center gap-1 rounded-2xl border border-[#2d3548] bg-[#191e2a] p-3 text-slate-400 hover:border-[#ff3d1f] hover:text-[#ff6b52] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}

            {!continuousStoryMode && (
              <button
                type="button"
                onClick={goNext}
                disabled={!onlyUnrecorded && queueIdx >= queue.length - 1}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-500/45 bg-emerald-500 px-5 py-3 text-sm font-black text-[#0e1014] hover:bg-emerald-400 disabled:opacity-35 cursor-pointer"
              >
                {scene.audioId ? 'Zatwierdź i dalej' : 'Następna'}
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Next line preview */}
          {!continuousStoryMode && nextScene && (
            <div className="rounded-2xl border border-[#222838] bg-[#11151e]/80 px-4 py-3 text-center">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Następna kwestia ({characters.find((c) => c.id === nextScene.speakerId)?.name ?? 'Narrator'}):
              </span>
              <p className="mt-0.5 text-sm text-slate-400 line-clamp-2">
                „{nextScene.text}”
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Keyboard Legend */}
      <footer className="hidden sm:flex items-center justify-center gap-4 border-t border-[#1e2432] bg-[#10131b] px-4 py-2 text-[11px] text-slate-400">
        <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">Spacja</kbd> Nagraj / Stop</span>
        {continuousStoryMode ? (
          <>
            <span className="text-[#7ceeff]">Czytaj ciągiem — naturalna pauza między zdaniami daje najpewniejszy podział.</span>
            <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">R</kbd> Start bez odliczania</span>
          </>
        ) : (
          <>
            <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">Enter</kbd> Zatwierdź i dalej</span>
            <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">P</kbd> Odsłuchaj z efektem</span>
            <span className="inline-flex items-center gap-1"><RotateCcw className="h-3 w-3" /><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">R</kbd> Powtórz dubel</span>
            <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">← / →</kbd> Zmień scenę</span>
          </>
        )}
        <span><kbd className="rounded bg-[#1f2534] px-1.5 py-0.5 font-mono text-slate-200">Esc</kbd> Zamknij</span>
      </footer>
    </div>
    </>
  );
};
