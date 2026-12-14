import { ScreenplayLibrary } from './ScreenplayLibrary';
import type { SubmittedStory } from './StoriesInboxTab';
import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  CheckCircle2,
  ListOrdered,
  ChevronRight,
  Copy,
  MoreHorizontal,
  Pencil,
  Play,
  Clock3,
  Download,
  FileText as FileScript,
  Film,
  LayoutList,
  Library,
  LibraryBig,
  Lightbulb,
  Link2,
  Mic,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { useConfirm } from './ConfirmDialog';
import { StudioContextMenu } from './StudioContextMenu';
import { blobToDataUrl, dataUrlToBlob, loadAudioBlob, saveAudioBlob } from '../lib/audioStore';
import { parseScriptToScenes } from '../lib/scriptParser';
import { removeRetiredDemoEpisodes } from '../lib/episodePolicy';
import { generateTitlesForEpisode, titleScore, describeTitle } from '../lib/titleLab';
import {
  collectLocalPresets,
  describeBundle,
  pullAndMergeCloudPresets,
  saveCloudPresets,
  summarizeBundle,
} from '../lib/cloudPresets';
import {
  addSeriesTemplate,
  applySeriesDefaults,
  createSeriesTemplate,
  duplicateSeason,
  findSeriesTemplate,
  loadSeriesTemplates,
  persistSeriesTemplates,
  removeSeriesTemplate,
  titleWithPrefix,
} from '../lib/seriesTemplates';
import {
  addJob,
  createJob,
  formatJobLabel,
  groupByEpisode,
  loadQueue,
  moveJob,
  nextJob,
  persistQueue,
  queueStats,
  removeJob,
  setJobStatus,
  type ExportJob,
} from '../lib/exportQueue';
import {
  createSlot,
  DEFAULT_PUBLISH_TIME,
  dayStats,
  formatSlotLine,
  groupByDay,
  loadSlots,
  nextFreeDay,
  overdueSlots,
  persistSlots,
  platformLabels,
  PUBLISH_PLATFORMS,
  removeSlot,
  shiftSlot,
  toDateString,
  toggleSlotDone,
  upsertSlot,
  upcomingSlots,
  type PublishPlatform,
  type PublishSlot,
} from '../lib/publishCalendar';
import {
  chunkCues,
  cuesToScenes,
  describeImport,
  parseTranscript,
} from '../lib/transcriptImport';
import {
  addLibraryItem,
  createLibraryItem,
  filterLibrary,
  formatLibraryLine,
  isEpisodePublished,
  itemFromSlot,
  libraryStats,
  loadLibrary,
  persistLibrary,
  removeLibraryItem,
  updateLibraryItem,
  type LibraryItem,
} from '../lib/publishLibrary';
import {
  autoDetectSteps,
  JOURNAL_STEPS,
  journalProgress,
  loadJournal,
  persistJournal,
  setJournalSteps,
  toggleJournalStep,
  type JournalState,
  type JournalStepId,
} from '../lib/productionJournal';
import {
  addIdea,
  createIdea,
  filterIdeas,
  IDEA_STATUSES,
  ideaCounts,
  loadIdeas,
  persistIdeas,
  removeIdea,
  updateIdea,
  type Idea,
  type IdeaStatus,
} from '../lib/ideaBank';
import type { AspectRatio, CharacterConfig, Episode } from '../types/studio';

interface EpisodesTabProps {
  episodes: Episode[];
  activeEpisodeId: string;
  characters: CharacterConfig[];
  onSelectEpisode: (id: string) => void;
  onChangeEpisodes: (next: Episode[]) => void;
  onChangeCharacters: (next: CharacterConfig[]) => void;
  onOpenStudio: () => void;
  onOpenScreenplay: (story: SubmittedStory) => void;
  onUnauthorized?: () => void;
}

type EpisodeFilter = 'all' | 'recording' | 'ready';
type EpisodeSort = 'recent' | 'title' | 'duration';

function episodeDuration(ep: Episode) {
  return ep.scenes.reduce((total, scene) => total + (scene.audioDurationSec || scene.durationSec) + scene.pauseAfterSec, 0);
}

function shortRuntime(seconds: number) {
  const rounded = Math.max(0, Math.round(seconds));
  if (rounded < 60) return `${rounded}s`;
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export const EpisodesTab: React.FC<EpisodesTabProps> = ({
  episodes,
  activeEpisodeId,
  characters,
  onSelectEpisode,
  onChangeEpisodes,
  onChangeCharacters,
  onOpenStudio,
  onOpenScreenplay,
  onUnauthorized,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [newAspect, setNewAspect] = useState<AspectRatio>('9:16');
  const [rawScript, setRawScript] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [episodeMenu, setEpisodeMenu] = useState<{ episodeId: string; x: number; y: number } | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ episodeId: string; value: string } | null>(null);
  /** Ziarno generatora tytułów (#23) — „Losuj inne” przestawia propozycje. */
  const [titleSeed, setTitleSeed] = useState(0);
  const [filter, setFilter] = useState<EpisodeFilter>('all');
  const [showPublished, setShowPublished] = useState(false);
  // Dziennik produkcji i bank pomysłów — trzymane lokalnie.
  const [journal, setJournal] = useState<JournalState>(() => loadJournal());
  const [ideas, setIdeas] = useState<Idea[]>(() => loadIdeas());
  const [ideaText, setIdeaText] = useState('');
  const [ideaTags, setIdeaTags] = useState('');
  const [ideaFilter, setIdeaFilter] = useState<IdeaStatus | 'all'>('all');
  // Szablony serii (#17) i duplikat sezonu (#18).
  const [seriesTemplates, setSeriesTemplates] = useState(() => loadSeriesTemplates());
  const [seriesTemplateId, setSeriesTemplateId] = useState<string>('');
  const [seriesName, setSeriesName] = useState('');
  const [seasonDialog, setSeasonDialog] = useState<{ prefix: string; label: string } | null>(null);
  // Presety w chmurze (#28).
  const [cloudBusy, setCloudBusy] = useState<'pull' | 'push' | null>(null);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);

  const commitSeries = (next: ReturnType<typeof loadSeriesTemplates>) => {
    setSeriesTemplates(next);
    persistSeriesTemplates(next);
  };
  const activeSeries = findSeriesTemplate(seriesTemplates, seriesTemplateId);

  // Kalendarz publikacji (#20) — plan wypuszczania, trzymany lokalnie.
  const [slots, setSlots] = useState<PublishSlot[]>(() => loadSlots());
  const [slotEpisodeId, setSlotEpisodeId] = useState<string>('');
  const [slotDate, setSlotDate] = useState<string>('');
  const [slotTime, setSlotTime] = useState<string>(DEFAULT_PUBLISH_TIME);
  const [slotPlatforms, setSlotPlatforms] = useState<PublishPlatform[]>(['shorts']);

  // Napisy z ASR (#9): wklejony SRT/VTT → sceny z czasami.
  const [asrOpen, setAsrOpen] = useState(false);
  const [asrText, setAsrText] = useState('');
  const asrPreview = useMemo(() => {
    const parsed = parseTranscript(asrText);
    const cues = chunkCues(parsed.cues);
    return { format: parsed.format, cues, drafts: cuesToScenes(cues) };
  }, [asrText]);

  // Biblioteka publikacji (#26) — co już wyszło i gdzie to leży.
  const [library, setLibrary] = useState<LibraryItem[]>(() => loadLibrary());
  const [libQuery, setLibQuery] = useState('');
  const [libPlatform, setLibPlatform] = useState<PublishPlatform | 'all'>('all');
  const [libYear, setLibYear] = useState<string>('all');
  const [libSlotId, setLibSlotId] = useState('');
  const [libUrl, setLibUrl] = useState('');
  const commitLibrary = (next: LibraryItem[]) => {
    setLibrary(next);
    persistLibrary(next);
  };

  // Kolejka eksportów (#24) — co jeszcze wyjechać z odcinków.
  const [queue, setQueue] = useState<ExportJob[]>(() => loadQueue());
  const commitQueue = (next: ExportJob[]) => {
    setQueue(next);
    persistQueue(next);
  };
  const enqueueExport = (episode: Episode, format: 'mp4' | 'wav' | 'srt' = 'mp4') => {
    const job = createJob({ episodeId: episode.id, title: episode.title, format, aspect: episode.aspectRatio });
    if (!job) return;
    const next = addJob(queue, job);
    if (next.length === queue.length) {
      setStatusMsg('Ten odcinek już czeka w kolejce w tym formacie.');
      return;
    }
    commitQueue(next);
    setStatusMsg(`Dodano do kolejki: ${episode.title} · ${formatJobLabel(job)}`);
  };

  const commitSlots = (next: PublishSlot[]) => {
    setSlots(next);
    persistSlots(next);
  };
  const plannedUpcoming = upcomingSlots(slots, Date.now(), 12);
  const plannedOverdue = overdueSlots(slots, Date.now());
  // Dni od dziś w przód plus zaległe (niewypuszczone z przeszłości) na górze.
  const todayKey = toDateString(new Date());
  const plannedDays = groupByDay(slots.filter((slot) => slot.date >= todayKey || !slot.done)).slice(0, 6);

  // Biblioteka publikacji: statystyki i widok po filtrach.
  const libStats = libraryStats(library);
  const libVisible = filterLibrary(library, { query: libQuery, platform: libPlatform, year: libYear });
  const libSlotChoices = slots.filter((slot) => slot.done || isEpisodePublished(library, slot.episodeId));

  const addSlotToLibrary = () => {
    const slot = libSlotChoices.find((entry) => entry.id === libSlotId) ?? libSlotChoices[0];
    if (!slot) {
      setStatusMsg('Najpierw oznacz slot w kalendarzu jako wypuszczony.');
      return;
    }
    const item = itemFromSlot(slot, libUrl);
    if (!item) {
      setStatusMsg('Nie udało się dodać wpisu — sprawdź datę slota.');
      return;
    }
    const next = addLibraryItem(library, item);
    if (next === library) {
      setStatusMsg('Ten odcinek już jest w bibliotece z tym linkiem.');
      return;
    }
    commitLibrary(next);
    setLibUrl('');
    setStatusMsg(`Dodano do biblioteki: ${item.title}`);
  };

  const addEpisodeToLibrary = (episodeId: string) => {
    const episode = episodes.find((ep) => ep.id === episodeId);
    if (!episode) return;
    const slot = slots.find((entry) => entry.episodeId === episodeId && entry.done);
    const item = createLibraryItem({
      episodeId,
      title: episode.title,
      publishedAt: slot?.date ?? todayKey,
      platforms: slot?.platforms ?? [],
      url: libUrl || undefined,
    });
    if (!item) return;
    const next = addLibraryItem(library, item);
    if (next === library) {
      setStatusMsg('Ten odcinek już jest w bibliotece.');
      return;
    }
    commitLibrary(next);
    setStatusMsg(`Dodano do biblioteki: ${episode.title}`);
  };

  const planSlot = () => {
    const episodeId = slotEpisodeId || activeEpisodeId || episodes[0]?.id || '';
    const episode = episodes.find((ep) => ep.id === episodeId);
    if (!episode) {
      setStatusMsg('Najpierw stwórz odcinek, potem go zaplanuj.');
      return;
    }
    const date = slotDate || nextFreeDay(slots, toDateString(new Date())) || toDateString(new Date());
    const slot = createSlot({
      episodeId,
      title: episode.title,
      date,
      time: slotTime,
      platforms: slotPlatforms,
    });
    if (!slot) {
      setStatusMsg('Nieprawidłowa data publikacji.');
      return;
    }
    commitSlots(upsertSlot(slots, slot));
    setSlotDate('');
    setStatusMsg(`Zaplanowano „${episode.title}” na ${formatSlotLine(slot)}`);
  };

  const commitJournal = (next: JournalState) => {
    setJournal(next);
    persistJournal(next);
  };
  const toggleStep = (episodeId: string, step: JournalStepId) => commitJournal(toggleJournalStep(journal, episodeId, step));
  const autoFillJournal = (episode: Episode) => {
    const auto = autoDetectSteps(episode);
    const manual = (Object.keys(journal[episode.id]?.done ?? {}) as JournalStepId[]).filter((step) => journal[episode.id]?.done[step]);
    const merged = Array.from(new Set([...auto, ...manual]));
    commitJournal(setJournalSteps(journal, episode.id, merged));
  };
  const commitIdeas = (next: Idea[]) => {
    setIdeas(next);
    persistIdeas(next);
  };
  const handleAddIdea = () => {
    const idea = createIdea(ideaText, ideaTags);
    if (!idea) return;
    commitIdeas(addIdea(ideas, idea));
    setIdeaText('');
    setIdeaTags('');
  };
  const [sort, setSort] = useState<EpisodeSort>('recent');
  const importRef = useRef<HTMLInputElement | null>(null);

  const totals = useMemo(() => {
    const sceneCount = episodes.reduce((total, ep) => total + ep.scenes.length, 0);
    const recorded = episodes.reduce(
      (total, ep) => total + ep.scenes.filter((scene) => Boolean(scene.audioId)).length,
      0
    );
    const totalDuration = episodes.reduce((total, ep) => total + episodeDuration(ep), 0);
    return { sceneCount, recorded, totalDuration, ready: episodes.filter((ep) => ep.scenes.length > 0 && ep.scenes.every((scene) => Boolean(scene.audioId))).length };
  }, [episodes]);

  const visibleEpisodes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pl-PL');
    return episodes
      .filter((ep) => {
        const recorded = ep.scenes.filter((scene) => Boolean(scene.audioId)).length;
        const matchesQuery = !normalizedQuery || `${ep.title} ${ep.description || ''}`.toLocaleLowerCase('pl-PL').includes(normalizedQuery);
        const matchesFilter =
          filter === 'all' ||
          (filter === 'ready' && ep.scenes.length > 0 && recorded === ep.scenes.length) ||
          (filter === 'recording' && recorded < ep.scenes.length);
        return matchesQuery && matchesFilter && !ep.published;
      })
      .slice()
      .sort((a, b) => {
        if (sort === 'title') return a.title.localeCompare(b.title, 'pl');
        if (sort === 'duration') return episodeDuration(b) - episodeDuration(a);
        return b.updatedAt - a.updatedAt;
      });
  }, [episodes, filter, query, sort]);

  /** Wydane odcinki — osobna sekcja, domyślnie zwinięta. */
  const publishedEpisodes = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pl-PL');
    return episodes
      .filter((ep) => {
        if (!ep.published) return false;
        const recorded = ep.scenes.filter((scene) => Boolean(scene.audioId)).length;
        const matchesQuery = !normalizedQuery || `${ep.title} ${ep.description || ''}`.toLocaleLowerCase('pl-PL').includes(normalizedQuery);
        const matchesFilter =
          filter === 'all' ||
          (filter === 'ready' && ep.scenes.length > 0 && recorded === ep.scenes.length) ||
          (filter === 'recording' && recorded < ep.scenes.length);
        return matchesQuery && matchesFilter;
      })
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [episodes, filter, query]);

  /**
   * Ile scen powstanie z wklejonego tekstu — liczone NA ŻYWO, bez klikania.
   * Wcześniej liczba scen pojawiała się dopiero po utworzeniu projektu,
   * więc nie było wiadomo, czy tekst się dobrze rozbił.
   */
  const parsedSceneCount = useMemo(() => {
    const raw = rawScript.trim();
    if (!raw) return 0;
    try {
      return parseScriptToScenes(raw, characters, newAspect === '9:16' ? 'solid-cyan' : 'solid-blue').length;
    } catch {
      return 0;
    }
  }, [rawScript, characters, newAspect]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const openEpisode = (id: string) => {
    onSelectEpisode(id);
    onOpenStudio();
  };

  const createFromScript = () => {
    const scenes = parseScriptToScenes(rawScript, characters, newAspect === '9:16' ? 'solid-cyan' : 'solid-blue');
    if (scenes.length === 0) {
      flash('Wpisz chociaż jedną linijkę scenariusza.');
      return;
    }
    const id = `ep-${Date.now()}`;
    // Tytuł z prefiksem serii; resztę ustawień nadpisze szablon (jeśli wybrany).
    const ep: Episode = {
      id,
      title: titleWithPrefix(newTitle.trim() || `Nowy scenariusz (${newAspect})`, activeSeries?.defaults.titlePrefix),
      description: 'Scenariusz z własnego tekstu twórcy',
      aspectRatio: newAspect,
      subtitleStyle: newAspect === '9:16' ? 'shorts-pop' : 'classic',
      bgmId: 'none',
      bgmVolume: 0,
      bgmDucking: false,
      boilEnabled: true,
      includeIntro: true,
      includeOutro: true,
      outroText: 'Wyślij swoją historię: odlotek.vercel.app',
      demoVoiceMode: 'babble',
      updatedAt: Date.now(),
      scenes,
    };
    const finalEpisode = activeSeries ? applySeriesDefaults(ep, activeSeries.defaults) : ep;
    onChangeEpisodes([finalEpisode, ...episodes]);
    onSelectEpisode(id);
    setNewTitle('');
    setRawScript('');
    onOpenStudio();
  };

  /**
   * Odcinek z napisów ASR (#9): SRT/VTT z Whispera albo YouTube → sceny
   * z tekstem i realnym czasem kwestii. Dzięki temu nie przepisujemy
   * transkryptu ręcznie, a długości scen od razu pasują do nagrania.
   */
  const createFromAsr = () => {
    const { cues, drafts } = asrPreview;
    if (cues.length === 0) {
      flash('Nie rozpoznałem napisów. Wklej SRT albo VTT (z „-->”).');
      return;
    }
    const template = parseScriptToScenes(
      drafts.map((draft) => draft.text).join('\n'),
      characters,
      newAspect === '9:16' ? 'solid-cyan' : 'solid-blue'
    );
    const id = `ep-${Date.now()}`;
    const scenes = drafts.map((draft, index) => {
      const base = template[index] ?? template[template.length - 1];
      return {
        ...base,
        id: `${id}-s${index + 1}`,
        text: draft.text,
        durationSec: draft.durationSec,
        pauseAfterSec: draft.pauseAfterSec,
        audioId: undefined,
        audioDurationSec: undefined,
        audioWaveform: undefined,
        audioLipEnvelope: undefined,
      };
    });
    const ep: Episode = {
      id,
      title: titleWithPrefix(newTitle.trim() || `Odcinek z napisów (${newAspect})`, activeSeries?.defaults.titlePrefix),
      description: 'Scenariusz z napisów ASR (SRT/VTT) — tekst i czasy z transkryptu',
      aspectRatio: newAspect,
      subtitleStyle: newAspect === '9:16' ? 'shorts-pop' : 'classic',
      bgmId: 'none',
      bgmVolume: 0,
      bgmDucking: false,
      boilEnabled: true,
      includeIntro: true,
      includeOutro: true,
      outroText: 'Wyślij swoją historię: odlotek.vercel.app',
      demoVoiceMode: 'babble',
      updatedAt: Date.now(),
      scenes,
    };
    const finalEpisode = activeSeries ? applySeriesDefaults(ep, activeSeries.defaults) : ep;
    onChangeEpisodes([finalEpisode, ...episodes]);
    onSelectEpisode(id);
    setAsrOpen(false);
    setAsrText('');
    setNewTitle('');
    flash(`Utworzono odcinek z ${scenes.length} scen z napisów.`);
    onOpenStudio();
  };

  /**
   * Duplikat odcinka: nowe id scen, ten sam tekst, kadry i tła; nagrania
   * (audioId) zostają współdzielone, bo pliki już leżą w chmurze.
   * Kopia zawsze ląduje w odcinkach w pracy — nie w wydanych.
   */
  const duplicateEpisode = (id: string) => {
    const source = episodes.find((item) => item.id === id);
    if (!source) return;
    const stamp = Date.now().toString(36);
    const copy: Episode = {
      ...source,
      id: `${source.id}-kopia-${stamp}`,
      title: `${source.title} (kopia)`,
      published: false,
      updatedAt: Date.now(),
      scenes: source.scenes.map((scene, index) => ({ ...scene, id: `${scene.id}-kopia-${stamp}-${index}` })),
    };
    onChangeEpisodes([copy, ...episodes]);
    onSelectEpisode(copy.id);
    setEpisodeMenu(null);
  };

  const applyRename = () => {
    if (!renameTarget) return;
    const title = renameTarget.value.trim();
    if (title) {
      onChangeEpisodes(
        episodes.map((item) => (item.id === renameTarget.episodeId ? { ...item, title, updatedAt: Date.now() } : item))
      );
    }
    setRenameTarget(null);
  };

  const deleteEpisode = async (id: string) => {
    if (episodes.length <= 1) return;
    const episode = episodes.find((item) => item.id === id);
    const recordings = episode?.scenes.filter((scene) => scene.audioId).length ?? 0;
    const accepted = await confirm({
      title: `Usunąć odcinek „${episode?.title ?? 'bez tytułu'}”?`,
      description: (
        <>
          Tej operacji nie można cofnąć.
          {recordings > 0 && (
            <>
              {' '}
              Odcinek ma <strong>{recordings}</strong>{' '}
              {recordings === 1 ? 'nagranie' : recordings < 5 ? 'nagrania' : 'nagrań'} — znikną razem z nim.
            </>
          )}{' '}
          Jeśli chcesz zachować kopię, najpierw pobierz backup projektu.
        </>
      ),
      confirmLabel: 'Usuń odcinek',
      tone: 'danger',
    });
    if (!accepted) return;
    const next = episodes.filter((item) => item.id !== id);
    onChangeEpisodes(next);
    if (activeEpisodeId === id) onSelectEpisode(next[0].id);
  };

  /**
   * Eksport pełnej kopii studia (z nagraniami).
   *
   * Wcześniej cały JSON powstawał jednym `JSON.stringify` w pamięci — przy
   * projekcie ze ~130 MB nagrań telefon kończył pracę crashem karty.
   * Teraz plik jest składany z kawałków (`Blob` z części), a audio dokładamy
   * jedno po drugim, więc w RAM trzymamy najwyżej jeden fragment naraz.
   */
  const handleExportBackup = async () => {
    const audioIds = new Set<string>();
    for (const ep of episodes) {
      for (const scene of ep.scenes) {
        if (scene.audioId) audioIds.add(scene.audioId);
      }
    }

    const header = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      characters,
      episodes,
    });
    // Zamiast doklejać audioMap do obiektu (i stringifikować całość), otwieramy
    // obiekt ręcznie: bez zamykającego `}`, żeby wstawić kolejne pole.
    const parts: BlobPart[] = [header.slice(0, -1) + ',"audioMap":{'];

    let first = true;
    let count = 0;
    for (const audioId of audioIds) {
      const blob = await loadAudioBlob(audioId);
      if (!blob) continue;
      const dataUrl = await blobToDataUrl(blob);
      parts.push(`${first ? '' : ','}${JSON.stringify(audioId)}:${JSON.stringify(dataUrl)}`);
      first = false;
      count += 1;
      // Oddech dla przeglądarki między plikami (UI nie zamarza).
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    parts.push('}}');

    const backupBlob = new Blob(parts, { type: 'application/json' });
    const filename = `ODLOTek-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const message = `Pobrano kopię: ${episodes.length} odc., ${count} nagrań.`;

    // File System Access API (Chrome/Edge/Android): zapis strumieniowy na dysk,
    // bez drugiej kopii pliku w pamięci.
    const picker = (
      window as unknown as {
        showSaveFilePicker?: (opts: unknown) => Promise<{
          createWritable: () => Promise<WritableStream<Uint8Array>>;
        }>;
      }
    ).showSaveFilePicker;

    if (typeof picker === 'function') {
      try {
        const handle = await picker({
          suggestedName: filename,
          types: [{ description: 'Kopia projektu ODLOTek', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await backupBlob.stream().pipeTo(writable);
        flash(message);
        return;
      } catch (err: unknown) {
        // Anulowanie okna wyboru to nie błąd.
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Inny problem z zapisem → zwykłe pobranie niżej.
      }
    }

    const url = URL.createObjectURL(backupBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    // Zwolnij URL dopiero, gdy przeglądarka zacznie pobieranie.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    flash(message);
  };

  const handleImportBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.audioMap && typeof data.audioMap === 'object') {
        for (const [id, dataUrl] of Object.entries(data.audioMap)) {
          if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
            await saveAudioBlob(id, await dataUrlToBlob(dataUrl));
          }
        }
      }
      if (Array.isArray(data.characters) && data.characters.length > 0) onChangeCharacters(data.characters);
      if (Array.isArray(data.episodes)) {
        const importedEpisodes = removeRetiredDemoEpisodes(data.episodes);
        if (importedEpisodes.length > 0) {
          onChangeEpisodes(importedEpisodes);
          onSelectEpisode(importedEpisodes[0].id);
        }
      }
      flash('Wczytano kopię studia.');
    } catch {
      flash('Nie udało się odczytać kopii JSON.');
    }
    event.target.value = '';
  };

  /** Karta odcinka — wspólna dla listy roboczej i sekcji „Wydane”.
   *  Wydzielona, żeby wydane odcinki miały własną sekcję, a nie mieszały się
   *  z tymi w pracy (wcześniej przełącznik „Pokaż wydane” wrzucał wszystko do jednej listy). */
  const renderEpisodeCard = (episode: Episode, index: number) => {
              const active = episode.id === activeEpisodeId;
              const recorded = episode.scenes.filter((scene) => Boolean(scene.audioId)).length;
              const duration = episodeDuration(episode);
              const completed = episode.scenes.length > 0 && recorded === episode.scenes.length;
              const progress = episode.scenes.length ? Math.round((recorded / episode.scenes.length) * 100) : 0;
              const accent = episode.aspectRatio === '9:16' ? '#00d8ff' : '#ffe600';
              return (
                <article
                  key={episode.id}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setEpisodeMenu({ episodeId: episode.id, x: event.clientX, y: event.clientY });
                  }}
                  className={`group relative overflow-hidden rounded-2xl border transition ${
                    active ? 'border-[#ffe600]/80 bg-[#1d2331] shadow-[0_8px_30px_rgba(255,230,0,.06)]' : 'border-[#293145] bg-[#151a24] hover:border-[#4b5874]'
                  }`}
                >
                  <div className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: active ? '#ffe600' : accent }} />
                  <div className="flex gap-3 p-3 pl-4 sm:p-4 sm:pl-5">
                    <button
                      onClick={() => openEpisode(episode.id)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      title={`Otwórz ${episode.title} w Studio`}
                    >
                      <div className={`flex h-14 w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border ${episode.aspectRatio === '9:16' ? 'border-[#00d8ff]/35 bg-[#00d8ff]/10' : 'border-[#ffe600]/35 bg-[#ffe600]/10'}`}>
                        <span className={`font-mono text-[13px] font-black ${episode.aspectRatio === '9:16' ? 'text-[#00d8ff]' : 'text-[#ffe600]'}`}>#{index + 1}</span>
                        <span className="text-[8px] font-extrabold uppercase text-slate-400">{episode.aspectRatio}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {episode.published && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-slate-300">wydany</span>}
                          {active && <span className="rounded-full bg-[#ffe600] px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#101319]">otwarty</span>}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                              completed
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : recorded > 0
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-slate-500/15 text-slate-300'
                            }`}
                          >
                            {completed ? <CheckCircle2 className="h-3 w-3" /> : null}
                            {completed
                              ? 'gotowy do nagrania'
                              : recorded > 0
                                ? `nagrywanie głosu · ${progress}%`
                                : 'do dogrania głosu'}
                          </span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-black text-white">{episode.title}</h3>
                        {/* Podgląd tekstu — wcześniej karta pokazywała tylko opis
                            techniczny, więc nie było wiadomo, O CZYM jest historia. */}
                        {episode.scenes[0]?.text ? (
                          <p className="mt-0.5 line-clamp-1 text-xs italic text-slate-500">
                            „{episode.scenes[0].text}”
                          </p>
                        ) : episode.description ? (
                          <p className="mt-0.5 truncate text-xs text-slate-500">{episode.description}</p>
                        ) : null}
                        <div className="mt-2 flex items-center gap-3 text-[10px] font-semibold text-slate-400">
                          <span>{episode.scenes.length} scen</span>
                          <span>{shortRuntime(duration)}</span>
                          <span className={recorded ? 'text-emerald-300' : 'text-slate-500'}>🎙 {recorded}/{episode.scenes.length}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0c1018]">
                          <div className="h-full rounded-full transition-all" style={{ width: `${progress}%`, backgroundColor: completed ? '#34d399' : accent }} />
                        </div>
                      </div>
                    </button>
                    <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          const rect = event.currentTarget.getBoundingClientRect();
                          setEpisodeMenu({ episodeId: episode.id, x: rect.left, y: rect.bottom });
                        }}
                        aria-label={`Więcej opcji: ${episode.title}`}
                        title="Więcej opcji"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => openEpisode(episode.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${active ? 'bg-[#ffe600] text-[#101319]' : 'bg-[#262e40] text-slate-200 group-hover:bg-[#00d8ff] group-hover:text-[#101319]'}`}
                      >
                        Studio <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Dziennik produkcji: co jest już zrobione przy tym odcinku. */}
                  <div className="flex flex-wrap items-center gap-1 border-t border-[#242b3a] px-3 py-2 pl-4 sm:px-4 sm:pl-5">
                    {JOURNAL_STEPS.map((step) => {
                      const done = Boolean(journal[episode.id]?.done[step.id]);
                      return (
                        <button
                          key={step.id}
                          type="button"
                          title={step.hint}
                          onClick={() => toggleStep(episode.id, step.id)}
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold transition ${
                            done ? 'bg-emerald-500/15 text-emerald-300' : 'bg-[#0f131c] text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {done ? '✓' : '○'} {step.label}
                        </button>
                      );
                    })}
                    <span className="ml-auto font-mono text-[10px] font-black text-slate-500">{journalProgress(journal, episode.id).pct}%</span>
                    <button
                      type="button"
                      onClick={() => autoFillJournal(episode)}
                      title="Uzupełnij na podstawie danych odcinka (tekst, nagrania, opis)"
                      className="rounded-full bg-[#1b2231] px-2 py-0.5 text-[9.5px] font-bold text-[#00d8ff] hover:bg-[#243044]"
                    >
                      Auto
                    </button>
                  </div>
                </article>
              );
  };

  return (
    <main className="mx-auto max-w-[1540px] space-y-4 p-3 sm:p-5 lg:p-7">
      {episodeMenu && (() => {
        const target = episodes.find((item) => item.id === episodeMenu.episodeId);
        if (!target) return null;
        const close = () => setEpisodeMenu(null);
        return (
          <StudioContextMenu
            x={episodeMenu.x}
            y={episodeMenu.y}
            title={target.title}
            onClose={close}
            items={[
              { label: 'Otwórz w studiu', icon: <Play />, action: () => { openEpisode(target.id); close(); } },
              { label: 'Zmień tytuł…', icon: <Pencil />, action: () => { setRenameTarget({ episodeId: target.id, value: target.title }); close(); } },
              { label: 'Duplikuj odcinek', icon: <Copy />, action: () => duplicateEpisode(target.id), hint: 'z nagraniami' },
              { label: 'Dodaj do kolejki eksportów', icon: <Download />, action: () => { enqueueExport(target); close(); }, hint: 'MP4' },
              { label: target.published ? 'Przywróć do pracy' : 'Oznacz jako wydany', icon: target.published ? <ArchiveRestore /> : <Archive />, action: () => { onChangeEpisodes(episodes.map((item) => item.id === target.id ? { ...item, published: !item.published, updatedAt: Date.now() } : item)); close(); } },
              { label: 'Usuń odcinek', icon: <Trash2 />, danger: true, disabled: episodes.length <= 1, hint: 'nieodwracalne', action: () => { close(); void deleteEpisode(target.id); } },
            ]}
          />
        );
      })()}

      {renameTarget && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Zmień tytuł odcinka">
          <div className="w-full max-w-sm rounded-2xl border border-[#2a3345] bg-[#10141c] p-4 shadow-2xl">
            <h2 className="text-sm font-black text-white">Zmień tytuł odcinka</h2>
            <input
              autoFocus
              value={renameTarget.value}
              onChange={(event) => setRenameTarget({ ...renameTarget, value: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyRename();
                if (event.key === 'Escape') setRenameTarget(null);
              }}
              className="mt-3 w-full rounded-xl border border-[#2f394d] bg-[#0d1119] px-3 py-2 text-sm text-white focus:border-[#ffe600] focus:outline-none"
            />
            {(() => {
              const targetEpisode = episodes.find((item) => item.id === renameTarget.episodeId);
              if (!targetEpisode) return null;
              const proposals = generateTitlesForEpisode(targetEpisode, titleSeed);
              return (
                <div className="mt-3 rounded-xl border border-[#2a3345] bg-[#0d1119] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Tytuły z tego scenariusza</span>
                    <button type="button" onClick={() => setTitleSeed((seed) => seed + 1)} className="rounded-lg bg-[#1b2231] px-2 py-0.5 text-[10px] font-bold text-[#00d8ff] hover:bg-[#243044]">Losuj inne</button>
                  </div>
                  <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto">
                    {proposals.map((proposal) => (
                      <button
                        key={proposal.id}
                        type="button"
                        onClick={() => setRenameTarget({ episodeId: renameTarget.episodeId, value: proposal.title })}
                        title={`${proposal.why} · ${describeTitle(proposal.title)}`}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-[#1b2231]"
                      >
                        <span className={`shrink-0 font-mono text-[10px] font-black ${proposal.score >= 70 ? 'text-emerald-400' : proposal.score >= 50 ? 'text-[#ffe600]' : 'text-slate-500'}`}>{proposal.score}</span>
                        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-200">{proposal.title}</span>
                        <span className="shrink-0 text-[9.5px] text-slate-600">{proposal.title.length}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
            <p className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-500">
              <span>Obecny tytuł</span>
              <span className={titleScore(renameTarget.value) >= 55 ? 'text-emerald-400' : 'text-amber-300'}>
                {renameTarget.value.trim().length}/100 znaków · ocena {titleScore(renameTarget.value)}
              </span>
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setRenameTarget(null)} className="min-h-10 rounded-xl px-3 text-xs font-bold text-slate-300 hover:bg-white/10">Anuluj</button>
              <button type="button" onClick={applyRename} className="min-h-10 rounded-xl bg-[#ffe600] px-4 text-xs font-extrabold text-[#101319] active:scale-95">Zapisz</button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog}
      {statusMsg && (
        <div role="status" className="rounded-2xl border border-[#ffe600]/40 bg-[#ffe600]/10 px-4 py-3 text-xs font-bold text-[#ffe600] shadow-lg shadow-[#ffe600]/5">
          {statusMsg}
        </div>
      )}

      <section className="relative overflow-hidden rounded-3xl border border-[#30384b] bg-[radial-gradient(circle_at_84%_0%,rgba(0,216,255,.17),transparent_34%),linear-gradient(135deg,#171c28,#11141c_58%,#171221)] p-4 sm:p-6">
        <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full border border-[#ffe600]/15 bg-[#ffe600]/5 blur-2xl" />
        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#00d8ff]/30 bg-[#00d8ff]/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#7ceeff]">
              <LayoutList className="h-3.5 w-3.5" /> Scenariusze historii
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Każda historia to scenariusz</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-400">Od zgłoszenia, przez tekst i głos, do gotowego filmu. Wszystko w jednym miejscu.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportBackup}
              className="inline-flex items-center gap-2 rounded-xl border border-[#35405a] bg-[#151a26]/90 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:border-[#ffe600] hover:text-white active:scale-95"
              title="Pobierz kopię wszystkich projektów i nagrań"
            >
              <Download className="h-4 w-4 text-[#ffe600]" /> Kopia
            </button>
            <button
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#35405a] bg-[#151a26]/90 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:border-[#00d8ff] hover:text-white active:scale-95"
            >
              <Upload className="h-4 w-4 text-[#00d8ff]" /> Wczytaj
            </button>
            <input ref={importRef} type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Scenariusze', value: episodes.length, icon: FileScript, color: 'text-[#ffe600]', bg: 'bg-[#ffe600]/10' },
            { label: 'Sceny w tekście', value: totals.sceneCount, icon: Video, color: 'text-[#00d8ff]', bg: 'bg-[#00d8ff]/10' },
            { label: 'Dograne', value: `${totals.recorded}/${totals.sceneCount}`, icon: Mic, color: 'text-emerald-300', bg: 'bg-emerald-500/10' },
            { label: 'Długość', value: shortRuntime(totals.totalDuration), icon: Clock3, color: 'text-violet-300', bg: 'bg-violet-500/10' },
          ].map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="rounded-2xl border border-white/[.07] bg-[#0b0f17]/60 p-3 backdrop-blur-sm">
              <div className={`mb-2 flex h-7 w-7 items-center justify-center rounded-lg ${bg}`}><Icon className={`h-4 w-4 ${color}`} /></div>
              <div className="text-lg font-black text-white">{value}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </section>

      <ScreenplayLibrary onOpen={onOpenScreenplay} onUnauthorized={onUnauthorized} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.18fr)_minmax(390px,.82fr)]">
        <section className="overflow-hidden rounded-3xl border border-[#293145] bg-[#11151e]">
          <div className="border-b border-[#252c3d] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-black text-white">Twoje scenariusze</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {totals.ready === episodes.length
                    ? 'Wszystkie mają komplet głosu — można nagrywać'
                    : `${totals.ready} z ${episodes.length} ma komplet głosu • ${episodes.length - totals.ready} czeka na dogranie`}
                </p>
              </div>
              <div className="relative w-full sm:max-w-[240px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Szukaj odcinka..."
                  className="w-full rounded-xl border border-[#30394e] bg-[#0d1119] py-2 pl-9 pr-3 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-[#30394e] bg-[#0c1018] p-1">
                {([
                  ['all', 'Wszystkie'],
                  ['recording', 'Do nagrania'],
                  ['ready', 'Gotowe'],
                ] as Array<[EpisodeFilter, string]>).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setFilter(id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition ${filter === id ? 'bg-[#ffe600] text-[#11151e]' : 'text-slate-400 hover:text-white'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as EpisodeSort)}
                  className="rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1.5 text-[10px] font-bold text-slate-300 focus:border-[#00d8ff] focus:outline-none"
                >
                  <option value="recent">Ostatnio zmieniane</option>
                  <option value="title">Tytuł A–Z</option>
                  <option value="duration">Najdłuższe</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2 p-3 sm:p-4">
            {visibleEpisodes.map((episode, index) => renderEpisodeCard(episode, index))}

            {episodes.some((ep) => ep.published) && (
              <section className="mt-4 border-t border-[#242b3a] pt-3" aria-label="Wydane odcinki">
                <button
                  type="button"
                  onClick={() => setShowPublished((value) => !value)}
                  aria-expanded={showPublished}
                  className="flex w-full items-center gap-2 rounded-xl px-1 py-2 text-left"
                >
                  <Archive className="h-4 w-4 text-slate-400" />
                  <span className="text-xs font-black uppercase tracking-wide text-slate-300">Wydane odcinki</span>
                  <span className="rounded-full bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{publishedEpisodes.length}</span>
                  <span className="ml-auto text-[11px] font-bold text-slate-500">{showPublished ? 'Zwiń' : 'Rozwiń'}</span>
                  <ChevronRight className={`h-4 w-4 text-slate-500 transition-transform ${showPublished ? 'rotate-90' : ''}`} />
                </button>
                {showPublished && (
                  <div className="mt-1 space-y-2">
                    {publishedEpisodes.length === 0 ? (
                      <p className="px-1 py-3 text-xs text-slate-500">Żaden wydany odcinek nie pasuje do wyszukiwania.</p>
                    ) : (
                      publishedEpisodes.map((episode, index) => renderEpisodeCard(episode, index))
                    )}
                  </div>
                )}
              </section>
            )}

            {visibleEpisodes.length === 0 && publishedEpisodes.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-5 py-10 text-center">
                <Search className="mx-auto h-6 w-6 text-slate-600" />
                <p className="mt-2 text-sm font-bold text-slate-300">Nie ma takiego odcinka</p>
                <button onClick={() => { setQuery(''); setFilter('all'); }} className="mt-2 text-xs font-bold text-[#00d8ff] hover:text-white">Pokaż wszystkie odcinki</button>
              </div>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#121722]">
          <div className="border-b border-[#293145] bg-[linear-gradient(120deg,rgba(255,230,0,.11),transparent_45%)] p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ffe600] text-[#121722]"><Sparkles className="h-4 w-4" /></span>
              <div>
                <h2 className="text-base font-black text-white">Nowy scenariusz</h2>
                <p className="text-xs text-slate-400">Wklej historię — Studio rozbije ją na sceny. Tekst zostaje Twój.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-4 sm:p-5">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Tytuł historii (np. MMA żuli w autobusie)"
                className="min-w-0 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2.5 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
              />
              <div className="flex rounded-xl border border-[#30394e] bg-[#0c1018] p-1">
                {(['9:16', '16:9'] as const).map((aspect) => (
                  <button
                    key={aspect}
                    onClick={() => setNewAspect(aspect)}
                    className={`rounded-lg px-2.5 py-1.5 text-[10px] font-black transition ${newAspect === aspect ? aspect === '9:16' ? 'bg-[#00d8ff] text-[#101319]' : 'bg-[#ffe600] text-[#101319]' : 'text-slate-500 hover:text-white'}`}
                  >
                    {aspect}
                  </button>
                ))}
              </div>
            </div>

            {/* Szablon serii (#17): odcinek dziedziczy format, styl napisów, tło i intro. */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#30394e] bg-[#0c1018] px-2 py-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Seria</span>
              <select
                value={seriesTemplateId}
                onChange={(event) => setSeriesTemplateId(event.target.value)}
                aria-label="Szablon serii"
                className="min-w-0 flex-1 rounded-lg border border-[#2b3345] bg-[#0d1119] px-2 py-1 text-[11px] font-semibold text-white focus:border-[#ffe600] focus:outline-none"
              >
                <option value="">Bez szablonu (domyślne)</option>
                {seriesTemplates.map((template) => (
                  <option key={template.id} value={template.id}>{template.name}</option>
                ))}
              </select>
              {activeSeries && (
                <span className="rounded-full bg-[#ffe600]/15 px-2 py-0.5 text-[9.5px] font-bold text-[#ffe600]">
                  {activeSeries.defaults.aspectRatio} · {activeSeries.defaults.characterIds.length} postaci
                </span>
              )}
              <input
                value={seriesName}
                onChange={(event) => setSeriesName(event.target.value)}
                placeholder="nazwa nowej serii"
                className="w-32 rounded-lg border border-[#2b3345] bg-[#0d1119] px-2 py-1 text-[10.5px] text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const source = episodes.find((ep) => ep.id === activeEpisodeId) ?? episodes[0];
                  if (!source) { flash('Najpierw stwórz odcinek, z którego weźmiemy ustawienia.'); return; }
                  const template = createSeriesTemplate(seriesName || source.title, source, characters);
                  commitSeries(addSeriesTemplate(seriesTemplates, template));
                  setSeriesTemplateId(template.id);
                  setSeriesName('');
                  flash(`Zapisano szablon serii „${template.name}”.`);
                }}
                className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#00d8ff] hover:bg-[#2c3345]"
              >
                Zapisz szablon
              </button>
            </div>

            <textarea
              rows={12}
              value={rawScript}
              onChange={(event) => setRawScript(event.target.value)}
              className="w-full resize-y rounded-2xl border border-[#30394e] bg-[#0b0f17] p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#ffe600] focus:outline-none"
              placeholder={'Słuchajcie, Załoga. Pamiętacie tę zasadę…\nMój ziomek o niej zapomniał i przez przypadek…\n\nKażda linia = jedna scena. Możesz też poprzedzić ją postacją:\nODLOTEK [ironiczny]: Twoja kwestia...'}
            />

            {/* Licznik scen na żywo. Wcześniej były tu trzy statyczne kafelki
                „1 Wklej / 2 Wybierz / 3 Dograj” — zawsze takie same, nic nie
                mówiły o tym, co się stanie po kliknięciu. */}
            <div className="flex items-center justify-between rounded-xl border border-[#2a3347] bg-[#0c1018] px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Z tekstu powstanie</span>
              <span className="font-mono text-[11px] font-black text-[#ffe600]">
                {parsedSceneCount} {parsedSceneCount === 1 ? 'scena' : parsedSceneCount < 5 ? 'sceny' : 'scen'}
              </span>
            </div>

            <button
              onClick={createFromScript}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffe600] py-3 text-sm font-black text-[#101319] transition hover:bg-[#ffed4a] active:scale-[.99]"
            >
              <Plus className="h-4 w-4" /> Utwórz scenariusz i otwórz Studio
            </button>

            {/* Napisy z ASR (#9) — transkrypt z czasami zamiast przepisywania. */}
            <div className="rounded-xl border border-[#2a3347] bg-[#0c1018] p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Masz napisy z ASR?</span>
                <span className="text-[10px] text-slate-600">SRT / VTT z Whispera albo YouTube → sceny z realnym czasem</span>
                <button
                  type="button"
                  onClick={() => setAsrOpen((value) => !value)}
                  className="ml-auto rounded-lg bg-[#1b2231] px-2 py-1 text-[10px] font-bold text-[#7ceeff] hover:bg-[#232c3c]"
                >
                  {asrOpen ? 'Zamknij' : 'Wklej napisy'}
                </button>
              </div>
              {asrOpen && (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={asrText}
                    onChange={(event) => setAsrText(event.target.value)}
                    rows={6}
                    placeholder={'1\n00:00:00,000 --> 00:00:02,400\nDzień dobry, tu Ryszard.\n\n2\n00:00:02,400 --> 00:00:05,000\nPrzyszedłem po podatek.'}
                    className="w-full resize-y rounded-lg border border-[#30394e] bg-[#0b0f17] p-2 font-mono text-[11px] leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[10px] font-bold ${asrPreview.cues.length > 0 ? 'text-emerald-300' : 'text-slate-500'}`}>
                      {asrText.trim() ? describeImport(asrPreview.cues, asrPreview.drafts) : 'Wklej plik napisów — pokażę, ile z tego wyjdzie scen.'}
                    </span>
                    <button
                      type="button"
                      disabled={asrPreview.cues.length === 0}
                      onClick={createFromAsr}
                      className="ml-auto rounded-lg bg-[#00d8ff] px-3 py-1.5 text-[11px] font-black text-[#101319] hover:bg-[#5ce7ff] disabled:opacity-40"
                    >
                      Utwórz odcinek z napisów
                    </button>
                  </div>
                  {asrPreview.drafts.length > 0 && (
                    <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-lg bg-[#0a0e15] p-1.5">
                      {asrPreview.drafts.slice(0, 8).map((draft, index) => (
                        <p key={`${draft.startSec}-${index}`} className="truncate text-[10px] text-slate-400">
                          <span className="font-mono text-[#00d8ff]">{draft.durationSec.toFixed(1)}s</span> {draft.text}
                        </p>
                      ))}
                      {asrPreview.drafts.length > 8 && (
                        <p className="text-[10px] text-slate-600">…i jeszcze {asrPreview.drafts.length - 8}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

      {/* SERIE (#17) I DUPLIKAT SEZONU (#18). */}
      <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#11151e]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#293145] p-4 sm:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300"><Library className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">Serie i sezony</h2>
            <p className="text-xs text-slate-500">Szablony ustawień dla nowych odcinków i kopiowanie całego sezonu bez nagrań.</p>
          </div>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          {seriesTemplates.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-5 text-center text-xs text-slate-500">
              Brak szablonów. Wybierz odcinek w formularzu „Nowy scenariusz” i kliknij „Zapisz szablon”.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {seriesTemplates.map((template) => (
                <div key={template.id} className="flex items-center gap-1.5 rounded-xl border border-[#252c3d] bg-[#0d1119] px-2.5 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold text-white">{template.name}</p>
                    <p className="text-[9.5px] text-slate-500">{template.defaults.aspectRatio} · {template.defaults.characterIds.length} postaci</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSeriesTemplateId(template.id)}
                    className="rounded-lg bg-[#232838] px-2 py-0.5 text-[10px] font-bold text-[#00d8ff] hover:bg-[#2c3345]"
                    title="Używaj w nowych odcinkach"
                  >
                    Użyj
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = removeSeriesTemplate(seriesTemplates, template.id);
                      commitSeries(next);
                      if (seriesTemplateId === template.id) setSeriesTemplateId('');
                    }}
                    className="rounded-lg p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                    title="Usuń szablon"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* PRESETY W CHMURZE (#28) — ustawienia, brzmienia i serie w Supabase. */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#00d8ff]/25 bg-[#00d8ff]/5 p-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black text-white">Presety w chmurze</p>
              <p className="text-[10px] text-slate-500">
                Lokalnie: {describeBundle(summarizeBundle(collectLocalPresets()))}. Synchronizacja nie nadpisuje tego, co już masz.
              </p>
            </div>
            <div className="ml-auto flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={cloudBusy !== null}
                onClick={async () => {
                  setCloudBusy('push');
                  setCloudMsg(null);
                  try {
                    const counts = await saveCloudPresets(collectLocalPresets());
                    setCloudMsg(`☁️ Wgrano: ${describeBundle(counts)}`);
                  } catch (err) {
                    setCloudMsg(`⚠️ ${err instanceof Error ? err.message : 'Nie udało się wgrać presetów.'}`);
                  } finally {
                    setCloudBusy(null);
                  }
                }}
                className="rounded-lg bg-[#00d8ff] px-2.5 py-1 text-[10px] font-black text-[#101319] hover:bg-[#5ce7ff] disabled:opacity-50"
              >
                {cloudBusy === 'push' ? 'Wgrywam…' : 'Wgraj do chmury'}
              </button>
              <button
                type="button"
                disabled={cloudBusy !== null}
                onClick={async () => {
                  setCloudBusy('pull');
                  setCloudMsg(null);
                  try {
                    const result = await pullAndMergeCloudPresets();
                    setSeriesTemplates(loadSeriesTemplates());
                    window.dispatchEvent(new Event('odlotek:presets-updated'));
                    setCloudMsg(`☁️ Pobrano i scalono: ${describeBundle(result)}`);
                  } catch (err) {
                    setCloudMsg(`⚠️ ${err instanceof Error ? err.message : 'Nie udało się pobrać presetów.'}`);
                  } finally {
                    setCloudBusy(null);
                  }
                }}
                className="rounded-lg bg-[#232838] px-2.5 py-1 text-[10px] font-bold text-[#7ceeff] hover:bg-[#2c3345] disabled:opacity-50"
              >
                {cloudBusy === 'pull' ? 'Pobieram…' : 'Pobierz z chmury'}
              </button>
            </div>
            {cloudMsg && <p className="w-full text-[10px] font-bold text-slate-300">{cloudMsg}</p>}
          </div>

          <div className="rounded-2xl border border-[#252c3d] bg-[#0d1119] p-3">
            <p className="text-[11px] font-black text-white">Duplikat sezonu</p>
            <p className="mb-2 text-[10px] text-slate-500">Kopiuje wszystkie odcinki o tytule zaczynającym się od prefiksu. Nagrania nie są kopiowane.</p>
            <div className="flex flex-wrap gap-1.5">
              <input
                value={seasonDialog?.prefix ?? ''}
                onChange={(event) => setSeasonDialog({ prefix: event.target.value, label: seasonDialog?.label ?? 'sezon 2' })}
                placeholder="prefiks tytułu, np. MENEL #"
                className="min-w-0 flex-1 rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1.5 text-[11px] text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
              />
              <input
                value={seasonDialog?.label ?? ''}
                onChange={(event) => setSeasonDialog({ prefix: seasonDialog?.prefix ?? '', label: event.target.value })}
                placeholder="nazwa sezonu, np. sezon 2"
                className="w-40 rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1.5 text-[11px] text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const prefix = seasonDialog?.prefix ?? '';
                  const label = seasonDialog?.label || 'sezon 2';
                  const sourceIds = episodes
                    .filter((ep) => prefix.trim() && ep.title.toLocaleLowerCase('pl-PL').startsWith(prefix.trim().toLocaleLowerCase('pl-PL')))
                    .map((ep) => ep.id);
                  if (sourceIds.length === 0) {
                    flash('Żaden odcinek nie zaczyna się od tego prefiksu.');
                    return;
                  }
                  const result = duplicateSeason(episodes, sourceIds, label);
                  onChangeEpisodes(result.episodes);
                  setSeasonDialog(null);
                  flash(`Skopiowano ${result.count} odcinków jako „${label}”.`);
                }}
                className="rounded-lg bg-[#ffe600] px-3 py-1.5 text-[11px] font-black text-[#101319] hover:bg-[#fff06b]"
              >
                Duplikuj sezon
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* KOLEJKA EKSPORTÓW (#24) — co jeszcze wyjechać z odcinków. */}
      <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#11151e]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#293145] p-4 sm:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00d8ff]/15 text-[#00d8ff]"><ListOrdered className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">Kolejka eksportów</h2>
            <p className="text-xs text-slate-500">Co jeszcze ma wyjechać — kolejnność, formaty, status.</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1 text-[10px] font-bold">
            <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">Czeka: <span className="text-[#00d8ff]">{queueStats(queue).queued}</span></span>
            <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">Gotowe: <span className="text-emerald-400">{queueStats(queue).done}</span></span>
            {queueStats(queue).error > 0 && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-red-300">Błędy: {queueStats(queue).error}</span>}
          </div>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
          {queue.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-6 text-center text-xs text-slate-500">
              Pusto. W menu odcinka (⋯) wybierz „Dodaj do kolejki eksportów”.
            </p>
          ) : (
            <>
              {(() => {
                const next = nextJob(queue);
                const nextEpisode = next ? episodes.find((ep) => ep.id === next.episodeId) : null;
                return next && nextEpisode ? (
                  <button
                    type="button"
                    onClick={() => { openEpisode(nextEpisode.id); onOpenStudio(); }}
                    className="flex w-full flex-wrap items-center gap-2 rounded-2xl border border-[#00d8ff]/40 bg-[#00d8ff]/10 px-3 py-2 text-left hover:bg-[#00d8ff]/15"
                  >
                    <span className="text-[10px] font-black uppercase tracking-wide text-[#7ceeff]">Następne</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-white">{next.title}</span>
                    <span className="font-mono text-[10px] text-slate-400">{formatJobLabel(next)}</span>
                    <span className="rounded-lg bg-[#00d8ff] px-2 py-1 text-[10px] font-black text-[#101319]">Otwórz studio</span>
                  </button>
                ) : null;
              })()}
              <div className="space-y-2">
                {groupByEpisode(queue).map((group) => (
                  <div key={group.episodeId} className="rounded-2xl border border-[#252c3d] bg-[#0d1119] p-3">
                    <p className="mb-1.5 truncate text-[11px] font-black text-white">{group.title}</p>
                    <div className="space-y-1">
                      {group.jobs.map((job) => (
                        <div key={job.id} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#121724] px-2 py-1.5">
                          <span className="font-mono text-[10px] font-bold text-slate-300">{formatJobLabel(job)}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                              job.status === 'done'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : job.status === 'running'
                                ? 'bg-[#00d8ff]/20 text-[#7ceeff]'
                                : job.status === 'error'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-[#1b2231] text-slate-400'
                            }`}
                          >
                            {job.status === 'done' ? 'gotowe' : job.status === 'running' ? 'eksportuje' : job.status === 'error' ? 'błąd' : 'w kolejce'}
                          </span>
                          <span className="ml-auto flex items-center gap-1">
                            <button type="button" onClick={() => commitQueue(moveJob(queue, job.id, -1))} title="Wyżej w kolejce" className="rounded bg-[#1b2231] px-1.5 py-0.5 text-[10px] font-bold text-slate-400 hover:text-white">↑</button>
                            <button type="button" onClick={() => commitQueue(moveJob(queue, job.id, 1))} title="Niżej w kolejce" className="rounded bg-[#1b2231] px-1.5 py-0.5 text-[10px] font-bold text-slate-400 hover:text-white">↓</button>
                            <button
                              type="button"
                              onClick={() => commitQueue(setJobStatus(queue, job.id, job.status === 'done' ? 'queued' : 'done'))}
                              title={job.status === 'done' ? 'Wróć do kolejki' : 'Oznacz jako wyeksportowane'}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-black ${job.status === 'done' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#1b2231] text-slate-400 hover:text-white'}`}
                            >
                              ✓
                            </button>
                            <button type="button" onClick={() => commitQueue(removeJob(queue, job.id))} title="Usuń z kolejki" className="rounded p-0.5 text-slate-600 hover:bg-red-500/15 hover:text-red-400">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {queueStats(queue).done > 0 && (
                <button
                  type="button"
                  onClick={() => commitQueue(queue.filter((job) => job.status !== 'done'))}
                  className="text-[10px] font-bold text-slate-500 hover:text-white"
                >
                  Wyczyść ukończone
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* KALENDARZ PUBLIKACJI (#20) — kiedy co wychodzi i na jakich platformach. */}
      <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#11151e]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#293145] p-4 sm:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ffe600]/15 text-[#ffe600]"><CalendarDays className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">Kalendarz publikacji</h2>
            <p className="text-xs text-slate-500">Kiedy co wychodzi — plan trzymany lokalnie, bez wysyłania do platform.</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1 text-[10px] font-bold">
            <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">W planie: <span className="text-[#00d8ff]">{plannedUpcoming.length}</span></span>
            {plannedOverdue.length > 0 && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-300">Zaległe: {plannedOverdue.length}</span>
            )}
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_96px_auto]">
            <select
              value={slotEpisodeId || activeEpisodeId || episodes[0]?.id || ''}
              onChange={(event) => setSlotEpisodeId(event.target.value)}
              aria-label="Odcinek do zaplanowania"
              className="min-w-0 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white focus:border-[#00d8ff] focus:outline-none"
            >
              {episodes.length === 0 && <option value="">Brak odcinków</option>}
              {episodes.map((ep) => (
                <option key={ep.id} value={ep.id}>{ep.title}</option>
              ))}
            </select>
            <input
              type="date"
              value={slotDate}
              onChange={(event) => setSlotDate(event.target.value)}
              aria-label="Data publikacji"
              className="rounded-xl border border-[#30394e] bg-[#0c1018] px-2 py-2 text-xs font-semibold text-white focus:border-[#00d8ff] focus:outline-none"
            />
            <input
              type="time"
              value={slotTime}
              onChange={(event) => setSlotTime(event.target.value)}
              aria-label="Godzina publikacji"
              className="rounded-xl border border-[#30394e] bg-[#0c1018] px-2 py-2 text-xs font-semibold text-white focus:border-[#00d8ff] focus:outline-none"
            />
            <button
              type="button"
              onClick={planSlot}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ffe600] px-4 py-2 text-xs font-black text-[#101319] transition hover:bg-[#fff06b] active:scale-95"
            >
              <CalendarDays className="h-4 w-4" /> Zaplanuj
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Platformy</span>
            {PUBLISH_PLATFORMS.map((platform) => {
              const on = slotPlatforms.includes(platform.id);
              return (
                <button
                  key={platform.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setSlotPlatforms((prev) =>
                      prev.includes(platform.id) ? prev.filter((id) => id !== platform.id) : [...prev, platform.id]
                    )
                  }
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${on ? 'text-[#101319]' : 'bg-[#0d1119] text-slate-400 hover:text-white'}`}
                  style={on ? { backgroundColor: platform.color } : undefined}
                >
                  {platform.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSlotDate(nextFreeDay(slots, toDateString(new Date())) || '')}
              className="ml-auto rounded-lg bg-[#0d1119] px-2 py-1 text-[10px] font-bold text-[#00d8ff] hover:bg-[#161d2a]"
            >
              Pierwszy wolny dzień
            </button>
          </div>

          {plannedDays.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-6 text-center text-xs text-slate-500">
              Pusto. Zaplanuj pierwszy odcinek — data i godzina wystarczą.
            </p>
          ) : (
            <div className="space-y-2">
              {plannedDays.map((day) => {
                const stats = dayStats(slots, day.date);
                return (
                  <div key={day.date} className="rounded-2xl border border-[#252c3d] bg-[#0d1119] p-3">
                    <div className="mb-1.5 flex items-center gap-2 text-[11px] font-black text-white">
                      <CalendarDays className="h-3.5 w-3.5 text-[#ffe600]" />
                      {day.date}
                      <span className="font-mono text-[10px] font-bold text-slate-500">{stats.done}/{stats.total} wypuszczone</span>
                    </div>
                    <div className="space-y-1">
                      {day.slots.map((slot) => (
                        <div key={slot.id} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#121724] px-2 py-1.5">
                          <span className={`font-mono text-[10px] font-black ${slot.done ? 'text-emerald-400' : 'text-[#00d8ff]'}`}>{slot.time}</span>
                          <span className={`min-w-0 flex-1 truncate text-[11px] font-semibold ${slot.done ? 'text-slate-500 line-through' : 'text-slate-100'}`}>{slot.title}</span>
                          <span className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500">{platformLabels(slot)}</span>
                          <button
                            type="button"
                            onClick={() => commitSlots(toggleSlotDone(slots, slot.id))}
                            title={slot.done ? 'Cofnij oznaczenie' : 'Oznacz jako wypuszczone'}
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${slot.done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#1b2231] text-slate-400 hover:text-white'}`}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={() => commitSlots(shiftSlot(slots, slot.id, 1))}
                            title="Przesuń o dzień"
                            className="rounded-md bg-[#1b2231] px-1.5 py-0.5 text-[10px] font-bold text-slate-400 hover:text-white"
                          >
                            +1d
                          </button>
                          <button
                            type="button"
                            onClick={() => commitSlots(removeSlot(slots, slot.id))}
                            title="Usuń z kalendarza"
                            className="rounded-md p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* BIBLIOTEKA PUBLIKACJI (#26) — co już wyszło, gdzie leży i jak poszło. */}
      <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#11151e]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#293145] p-4 sm:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#a855f7]/15 text-[#c084fc]"><LibraryBig className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">Biblioteka publikacji</h2>
            <p className="text-xs text-slate-500">Linki do wypuszczonych odcinków i liczby — trzymane lokalnie, bez API platform.</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1 text-[10px] font-bold">
            <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">Wpisy: <span className="text-white">{libStats.count}</span></span>
            {libStats.views > 0 && (
              <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">
                Wyśw.: <span className="text-[#00d8ff]">{libStats.views.toLocaleString('pl-PL')}</span>
              </span>
            )}
            {libStats.averageViews > 0 && (
              <span className="rounded-full bg-[#0d1119] px-2 py-0.5 text-slate-400">
                Średnio: <span className="text-[#7cecff]">{libStats.averageViews.toLocaleString('pl-PL')}</span>
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {libSlotChoices.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <select
                value={libSlotId || libSlotChoices[0]?.id || ''}
                onChange={(event) => setLibSlotId(event.target.value)}
                aria-label="Slot z kalendarza"
                className="min-w-0 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white focus:border-[#00d8ff] focus:outline-none"
              >
                {libSlotChoices.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.date} · {slot.title}
                  </option>
                ))}
              </select>
              <input
                value={libUrl}
                onChange={(event) => setLibUrl(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') addSlotToLibrary(); }}
                placeholder="link do publikacji (opcjonalnie)"
                className="min-w-0 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
              />
              <button
                type="button"
                onClick={addSlotToLibrary}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#a855f7] px-4 py-2 text-xs font-black text-white transition hover:bg-[#b975ff] active:scale-95"
              >
                <Plus className="h-4 w-4" /> Dodaj z kalendarza
              </button>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-4 text-center text-[11px] text-slate-500">
              Oznacz slot w kalendarzu jako wypuszczony (✓), żeby dodać go do biblioteki z linkiem.
            </p>
          )}

          {library.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-1">
                <input
                  value={libQuery}
                  onChange={(event) => setLibQuery(event.target.value)}
                  placeholder="Szukaj po tytule lub notatce…"
                  className="min-w-0 flex-1 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-1.5 text-[11px] font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
                />
                {PUBLISH_PLATFORMS.map((platform) => (
                  <button
                    key={platform.id}
                    type="button"
                    aria-pressed={libPlatform === platform.id}
                    onClick={() => setLibPlatform((prev) => (prev === platform.id ? 'all' : platform.id))}
                    className={`rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${libPlatform === platform.id ? 'text-[#101319]' : 'bg-[#0d1119] text-slate-400 hover:text-white'}`}
                    style={libPlatform === platform.id ? { backgroundColor: platform.color } : undefined}
                  >
                    {platform.label}
                  </button>
                ))}
                {libStats.years.length > 0 && (
                  <select
                    value={libYear}
                    onChange={(event) => setLibYear(event.target.value)}
                    aria-label="Rok publikacji"
                    className="rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1 text-[10px] font-bold text-white focus:border-[#00d8ff] focus:outline-none"
                  >
                    <option value="all">Wszystkie lata</option>
                    {libStats.years.map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                )}
              </div>

              {libVisible.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-4 text-center text-[11px] text-slate-500">
                  Nic nie pasuje do filtrów.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {libVisible.map((item) => (
                    <div key={item.id} className="rounded-xl border border-[#252c3d] bg-[#0d1119] px-2.5 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[11.5px] font-bold text-white">{item.title}</span>
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#1b2231] px-1.5 py-0.5 text-[10px] font-bold text-[#00d8ff] hover:bg-[#252f42]"
                          >
                            <Link2 className="h-3 w-3" /> Otwórz
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => commitLibrary(removeLibraryItem(library, item.id))}
                          title="Usuń z biblioteki"
                          className="rounded-md p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-500">{formatLibraryLine(item)}</p>
                      {item.note && <p className="text-[10px] text-slate-600">{item.note}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                        <label className="flex items-center gap-1">
                          Wyśw.
                          <input
                            type="number"
                            min={0}
                            defaultValue={item.views ?? ''}
                            onBlur={(event) => {
                              const raw = event.target.value.trim();
                              if (raw === '') return;
                              commitLibrary(updateLibraryItem(library, item.id, { views: Number(raw) }));
                            }}
                            className="w-20 rounded-md border border-[#30394e] bg-[#0c1018] px-1.5 py-0.5 text-[10px] font-bold text-white focus:border-[#00d8ff] focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          Polub.
                          <input
                            type="number"
                            min={0}
                            defaultValue={item.likes ?? ''}
                            onBlur={(event) => {
                              const raw = event.target.value.trim();
                              if (raw === '') return;
                              commitLibrary(updateLibraryItem(library, item.id, { likes: Number(raw) }));
                            }}
                            className="w-16 rounded-md border border-[#30394e] bg-[#0c1018] px-1.5 py-0.5 text-[10px] font-bold text-white focus:border-[#00d8ff] focus:outline-none"
                          />
                        </label>
                        <span className="ml-auto text-slate-600">{item.episodeId}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {episodes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#252c3d] pt-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Dodaj odcinek ręcznie</span>
              {episodes.slice(0, 6).map((ep) => {
                const added = isEpisodePublished(library, ep.id);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    disabled={added}
                    onClick={() => addEpisodeToLibrary(ep.id)}
                    title={added ? 'Już w bibliotece' : `Dodaj „${ep.title}”`}
                    className={`max-w-[180px] truncate rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      added ? 'bg-emerald-500/10 text-emerald-400/70' : 'bg-[#1b2231] text-slate-300 hover:bg-[#252f42] hover:text-white'
                    }`}
                  >
                    {added ? '✓ ' : '+ '}{ep.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* BANK POMYSŁÓW — zanim pomysł stanie się scenariuszem. */}
      <section className="overflow-hidden rounded-3xl border border-[#30384b] bg-[#11151e]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#293145] p-4 sm:p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00d8ff]/15 text-[#00d8ff]"><Lightbulb className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">Bank pomysłów</h2>
            <p className="text-xs text-slate-500">Pomysły, które jeszcze nie są scenariuszem. Trzymane lokalnie.</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            {IDEA_STATUSES.map((status) => (
              <span key={status.id} className="rounded-full bg-[#0d1119] px-2 py-0.5 text-[10px] font-bold text-slate-400">
                {status.label}: <span className={status.color}>{ideaCounts(ideas)[status.id]}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
            <input
              value={ideaText}
              onChange={(event) => setIdeaText(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') handleAddIdea(); }}
              placeholder="Pomysł, np. menel, który tłumaczy, że bilet to komunizm"
              className="min-w-0 rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
            />
            <input
              value={ideaTags}
              onChange={(event) => setIdeaTags(event.target.value)}
              placeholder="tagi, po przecinku"
              className="rounded-xl border border-[#30394e] bg-[#0c1018] px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#00d8ff] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddIdea}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00d8ff] px-4 py-2 text-xs font-black text-[#101319] transition hover:bg-[#5ce7ff] active:scale-95"
            >
              <Plus className="h-4 w-4" /> Dodaj
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {([['all', 'Wszystkie'], ...IDEA_STATUSES.map((status) => [status.id, status.label] as [IdeaStatus, string])] as Array<[IdeaStatus | 'all', string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setIdeaFilter(id)}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold transition ${ideaFilter === id ? 'bg-[#ffe600] text-[#101319]' : 'bg-[#0d1119] text-slate-400 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {ideas.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#35405a] bg-[#0d1119] px-4 py-6 text-center text-xs text-slate-500">
              Pusto. Wrzuć pierwszy pomysł — nie musi być dopracowany.
            </p>
          ) : filterIdeas(ideas, { status: ideaFilter }).length === 0 ? (
            <p className="px-1 py-3 text-xs text-slate-500">Nic w tym statusie.</p>
          ) : (
            <div className="space-y-2">
              {filterIdeas(ideas, { status: ideaFilter }).map((idea) => (
                <div key={idea.id} className="flex flex-wrap items-start gap-2 rounded-2xl border border-[#252c3d] bg-[#0d1119] p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-100">{idea.text}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {idea.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-[#1b2231] px-2 py-0.5 text-[9.5px] font-bold text-slate-400">#{tag}</span>
                      ))}
                      <span className="text-[9.5px] text-slate-600">{new Date(idea.createdAt).toLocaleDateString('pl-PL')}</span>
                    </div>
                  </div>
                  <select
                    value={idea.status}
                    onChange={(event) => commitIdeas(updateIdea(ideas, idea.id, { status: event.target.value as IdeaStatus }))}
                    className="rounded-lg border border-[#30394e] bg-[#0c1018] px-2 py-1 text-[10px] font-bold text-slate-300 focus:border-[#00d8ff] focus:outline-none"
                  >
                    {IDEA_STATUSES.map((status) => (
                      <option key={status.id} value={status.id}>{status.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setNewTitle(idea.text.slice(0, 70));
                      setRawScript(idea.text);
                      commitIdeas(updateIdea(ideas, idea.id, { status: 'script' }));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    title="Wstaw do „Nowy scenariusz” i oznacz jako napisane"
                    className="rounded-lg bg-[#232838] px-2 py-1 text-[10px] font-bold text-[#ffe600] hover:bg-[#31384e]"
                  >
                    Do scenariusza
                  </button>
                  <button
                    type="button"
                    onClick={() => commitIdeas(removeIdea(ideas, idea.id))}
                    title="Usuń pomysł"
                    className="rounded-lg p-1 text-slate-600 transition hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      </div>
    </main>
  );
};
