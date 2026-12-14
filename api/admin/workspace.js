import { saveWorkspaceRow } from '../_lib/workspaceRevision.js';
import { readJsonBody, sendJson, verifySessionAsync } from '../_lib/auth.js';
import { RETIRED_DEMO_EPISODE_IDS as RETIRED_IDS } from '../_lib/retiredEpisodes.js';
import { isSupabaseConfigured, supabaseRest } from '../_lib/supabase.js';

const WORKSPACE_ID = 'main';
const MAX_SNAPSHOTS = 20;
const AUTO_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Wspólna lista z frontendem — nie duplikuj jej tutaj (patrz api/_lib/retiredEpisodes.js).
const RETIRED_DEMO_EPISODE_IDS = new Set(RETIRED_IDS);

function removeRetiredDemoEpisodes(episodes) {
  return Array.isArray(episodes)
    ? episodes.filter((episode) => episode && !RETIRED_DEMO_EPISODE_IDS.has(episode.id))
    : [];
}

function getSafeActiveEpisodeId(episodes, activeEpisodeId) {
  const requested = typeof activeEpisodeId === 'string' ? activeEpisodeId : '';
  return episodes.some((episode) => episode.id === requested) ? requested : episodes[0]?.id || null;
}

function collectAudioManifest(episodes) {
  const ids = new Set();
  episodes.forEach((episode) => {
    const scenes = Array.isArray(episode?.scenes) ? episode.scenes : [];
    scenes.forEach((scene) => {
      if (typeof scene?.audioId === 'string' && scene.audioId) ids.add(scene.audioId);
    });
  });
  return [...ids].slice(0, 1000);
}

function buildWorkspaceSummary(characters, episodes, activeEpisodeId, noteLabel) {
  const safeChars = Array.isArray(characters) ? characters : [];
  const safeEps = Array.isArray(episodes) ? episodes : [];
  let totalScenes = 0;
  let recordedAudioCount = 0;
  let collabNotesCount = 0;

  const epDigest = safeEps.map((ep) => {
    const scenes = Array.isArray(ep?.scenes) ? ep.scenes : [];
    totalScenes += scenes.length;
    let epRecorded = 0;
    const notes = [];
    scenes.forEach((sc, idx) => {
      if (sc?.audioId) {
        epRecorded += 1;
        recordedAudioCount += 1;
      }
      const cNote = typeof sc?.collabNote === 'string' ? sc.collabNote.trim() : '';
      if (cNote) {
        collabNotesCount += 1;
        notes.push({
          sceneId: sc.id,
          sceneNumber: idx + 1,
          speakerId: sc.speakerId,
          textPreview: String(sc.text || '').slice(0, 80),
          collabNote: cNote.slice(0, 400),
        });
      }
    });
    return {
      id: ep?.id || '',
      title: String(ep?.title || '').slice(0, 140),
      aspectRatio: ep?.aspectRatio || '16:9',
      sceneCount: scenes.length,
      recordedCount: epRecorded,
      updatedAt: ep?.updatedAt || null,
      notes,
    };
  });

  return {
    episodeCount: safeEps.length,
    totalScenes,
    recordedAudioCount,
    collabNotesCount,
    activeEpisodeId: activeEpisodeId || null,
    characterNames: safeChars.map((c) => `${c?.id || '?'}:${String(c?.name || '').slice(0, 40)}`),
    lastChangeLabel: noteLabel ? String(noteLabel).slice(0, 120) : 'Auto-zapis',
    episodes: epDigest,
  };
}

export default async function handler(req, res) {
  const noIndex = { 'X-Robots-Tag': 'noindex, nofollow, noarchive' };

  if (!(await verifySessionAsync(req))) {
    return sendJson(res, 401, { error: 'Brak autoryzacji. Zaloguj się do studia.' }, noIndex);
  }

  if (!isSupabaseConfigured()) {
    return sendJson(res, 503, { error: 'Supabase nie jest skonfigurowane.' }, noIndex);
  }

  if (req.method === 'GET') {
    const url = new URL(req.url || '/', 'http://localhost');
    const snapshotId = url.searchParams.get('snapshotId');
    const wantSnapshots = url.searchParams.get('snapshots') === '1';

    try {
      if (snapshotId) {
        if (!UUID_RE.test(snapshotId)) {
          return sendJson(res, 400, { error: 'Nieprawidłowe ID wersji.' }, noIndex);
        }
        const { data } = await supabaseRest(
          `odlotek_workspace_snapshots?id=eq.${encodeURIComponent(snapshotId)}&select=id,revision,created_at,label,summary,payload&limit=1`
        );
        const snap = Array.isArray(data) ? data[0] : null;
        if (!snap) return sendJson(res, 404, { error: 'Nie znaleziono wersji.' }, noIndex);
        const snapshotEpisodes = removeRetiredDemoEpisodes(snap?.payload?.episodes);
        const safeSnapshot = {
          ...snap,
          payload: {
            ...snap.payload,
            episodes: snapshotEpisodes,
            activeEpisodeId: getSafeActiveEpisodeId(snapshotEpisodes, snap?.payload?.activeEpisodeId),
          },
        };
        return sendJson(res, 200, { snapshot: safeSnapshot }, noIndex);
      }

      if (wantSnapshots) {
        const { data } = await supabaseRest(
          `odlotek_workspace_snapshots?workspace_id=eq.${WORKSPACE_ID}&select=id,revision,created_at,label,summary&order=created_at.desc&limit=${MAX_SNAPSHOTS}`
        );
        return sendJson(res, 200, { snapshots: Array.isArray(data) ? data : [] }, noIndex);
      }

      const { data } = await supabaseRest(
        `odlotek_workspace?id=eq.${WORKSPACE_ID}&select=id,revision,updated_at,updated_by,client_id,polish_rev,active_episode_id,characters,episodes,thumbnail,branding,audio_manifest,summary&limit=1`
      );
      const row = Array.isArray(data) ? data[0] : null;
      if (!row) {
        return sendJson(res, 200, { exists: false, workspace: null }, noIndex);
      }
      const episodes = removeRetiredDemoEpisodes(row.episodes);
      const workspace = {
        ...row,
        episodes,
        active_episode_id: getSafeActiveEpisodeId(episodes, row.active_episode_id),
        audio_manifest: collectAudioManifest(episodes),
      };
      return sendJson(res, 200, { exists: true, workspace }, noIndex);
    } catch (err) {
      console.error('Workspace GET error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się pobrać projektu z chmury.' }, noIndex);
    }
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req, 3.8 * 1024 * 1024);
    } catch (err) {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Projekt przekracza limit pojedynczego zapisu (3.8 MB).' }, noIndex);
      }
      return sendJson(res, 400, { error: 'Nieprawidłowy JSON projektu.' }, noIndex);
    }

    if (!Array.isArray(body?.episodes) || !Array.isArray(body?.characters)) {
      return sendJson(res, 400, { error: 'Brak wymaganych pól characters/episodes.' }, noIndex);
    }

    // An old offline tab or backup cannot resurrect the two retired sample projects.
    // This is ID-only and never deletes any recorded audio object from Storage.
    const episodes = removeRetiredDemoEpisodes(body.episodes);
    const activeEpisodeId = getSafeActiveEpisodeId(episodes, body.activeEpisodeId);
    const label = String(body?.label || 'Auto-zapis').trim().slice(0, 120) || 'Auto-zapis';
    const forceSnapshot = body?.createSnapshot === true;
    const forceOverwrite = body?.force === true;
    const expectedRevision =
      typeof body?.expectedRevision === 'number' && Number.isFinite(body.expectedRevision)
        ? body.expectedRevision
        : null;

    try {
      // Inspect existing revision for optimistic conflict protection across devices
      const { data: existingRows } = await supabaseRest(
        `odlotek_workspace?id=eq.${WORKSPACE_ID}&select=revision,updated_at,client_id&limit=1`
      );
      const existing = Array.isArray(existingRows) ? existingRows[0] : null;
      const currentRev = existing ? Number(existing.revision || 0) : 0;

      if (existing && !forceOverwrite && expectedRevision !== currentRev) {
        return sendJson(
          res,
          409,
          {
            error: 'W chmurze jest inna wersja projektu. Odśwież synchronizację przed zapisem.',
            remoteRevision: currentRev,
            remoteUpdatedAt: existing.updated_at,
          },
          noIndex
        );
      }

      const nextRevision = currentRev + 1;
      const nowIso = new Date().toISOString();
      const audioManifest = collectAudioManifest(episodes);
      const summary = buildWorkspaceSummary(
        body.characters,
        episodes,
        activeEpisodeId,
        label
      );

      const rowPayload = {
        id: WORKSPACE_ID,
        revision: nextRevision,
        updated_at: nowIso,
        updated_by: String(body?.updatedBy || 'studio').slice(0, 40),
        client_id: body?.clientId ? String(body.clientId).slice(0, 64) : null,
        polish_rev: typeof body?.polishRev === 'number' ? Math.floor(body.polishRev) : 13,
        active_episode_id: activeEpisodeId,
        characters: body.characters,
        episodes,
        thumbnail: body.thumbnail && typeof body.thumbnail === 'object' ? body.thumbnail : {},
        branding: body.branding && typeof body.branding === 'object' ? body.branding : {},
        audio_manifest: audioManifest,
        summary,
      };

      const saved = await saveWorkspaceRow(supabaseRest, existing, rowPayload);
      if (!saved) {
        const { data: latestRows } = await supabaseRest(
          `odlotek_workspace?id=eq.${WORKSPACE_ID}&select=revision,updated_at&limit=1`
        );
        const latest = Array.isArray(latestRows) ? latestRows[0] : null;
        return sendJson(res, 409, {
          error: 'Projekt został zmieniony podczas zapisu. Odśwież synchronizację przed ponowieniem.',
          remoteRevision: Number(latest?.revision || 0),
          remoteUpdatedAt: latest?.updated_at || null,
        }, noIndex);
      }

      // Rolling snapshot (explicit OR every 5 minutes since latest snapshot)
      let shouldSnap = forceSnapshot || nextRevision === 1;
      if (!shouldSnap) {
        const { data: lastSnaps } = await supabaseRest(
          `odlotek_workspace_snapshots?workspace_id=eq.${WORKSPACE_ID}&select=created_at&order=created_at.desc&limit=1`
        );
        const lastSnapAt = Array.isArray(lastSnaps) && lastSnaps[0]?.created_at
          ? Date.parse(lastSnaps[0].created_at)
          : 0;
        if (!lastSnapAt || Date.now() - lastSnapAt >= AUTO_SNAPSHOT_INTERVAL_MS) {
          shouldSnap = true;
        }
      }

      if (shouldSnap) {
        await supabaseRest('odlotek_workspace_snapshots', {
          method: 'POST',
          prefer: 'return=minimal',
          body: {
            workspace_id: WORKSPACE_ID,
            revision: nextRevision,
            label,
            summary,
            payload: {
              activeEpisodeId: rowPayload.active_episode_id,
              polishRev: rowPayload.polish_rev,
              characters: rowPayload.characters,
              episodes: rowPayload.episodes,
              thumbnail: rowPayload.thumbnail,
              branding: rowPayload.branding,
              audioManifest,
            },
          },
        }).catch((e) => console.warn('Snapshot save skipped:', e?.message));

        // Przycinanie migawek: trzymamy najnowsze MAX_SNAPSHOTS.
        //
        // Wcześniej jednym zapytaniem pobierano maks. 50 nadmiarowych wpisów,
        // więc jeśli migawki powstawały szybciej, niż udawało się je usuwać
        // (a tak było: 68 wierszy przy limicie 20), kolejka rosła w
        // nieskończoność. Teraz pętla usuwa wszystko powyżej limitu,
        // z twardym bezpiecznikiem na liczbę iteracji.
        for (let pass = 0; pass < 10; pass += 1) {
          const { data: stale } = await supabaseRest(
            `odlotek_workspace_snapshots?workspace_id=eq.${WORKSPACE_ID}&select=id&order=created_at.desc&offset=${MAX_SNAPSHOTS}&limit=100`
          ).catch(() => ({ data: [] }));
          const ids = (Array.isArray(stale) ? stale : [])
            .map((row) => row.id)
            .filter((id) => UUID_RE.test(id));
          if (ids.length === 0) break;

          await supabaseRest(
            `odlotek_workspace_snapshots?id=in.(${ids.join(',')})`,
            { method: 'DELETE' }
          ).catch(() => {});

          // Mniej niż pełna strona = to była ostatnia partia.
          if (ids.length < 100) break;
        }
      }

      return sendJson(
        res,
        200,
        {
          ok: true,
          revision: nextRevision,
          updatedAt: nowIso,
          snapshotSaved: shouldSnap,
          summary,
        },
        noIndex
      );
    } catch (err) {
      console.error('Workspace PUT error:', err?.message);
      return sendJson(res, 500, { error: 'Nie udało się zapisać projektu w chmurze.' }, noIndex);
    }
  }

  res.setHeader('Allow', 'GET, PUT, POST');
  return sendJson(res, 405, { error: 'Metoda niedozwolona.' }, noIndex);
}
