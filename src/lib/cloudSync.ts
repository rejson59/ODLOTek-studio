import type { BrandingConfig, CharacterConfig, Episode, ThumbnailConfig } from '../types/studio';
import { listAudioKeys, loadAudioBlob, saveAudioBlob } from './audioStore';
import { getSafeActiveEpisodeId, removeRetiredDemoEpisodes } from './episodePolicy';

export interface WorkspacePayload {
  activeEpisodeId: string;
  polishRev: number;
  characters: CharacterConfig[];
  episodes: Episode[];
  thumbnail: ThumbnailConfig;
  branding: BrandingConfig;
}

export interface RemoteWorkspaceRow {
  id: string;
  revision: number;
  updated_at: string;
  updated_by: string;
  client_id: string | null;
  polish_rev: number;
  active_episode_id: string | null;
  characters: CharacterConfig[];
  episodes: Episode[];
  thumbnail: ThumbnailConfig;
  branding: BrandingConfig;
  audio_manifest: string[];
  summary: Record<string, unknown>;
}

export interface WorkspaceSnapshotMeta {
  id: string;
  revision: number;
  created_at: string;
  label: string;
  summary?: {
    episodeCount?: number;
    totalScenes?: number;
    recordedAudioCount?: number;
    collabNotesCount?: number;
  };
}

const CLIENT_ID_KEY = 'odlotek_v1_cloud_client_id';
const LAST_REV_KEY = 'odlotek_v1_cloud_rev';

export function getCloudClientId(): string {
  try {
    let id = localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev-anon';
  }
}

export function getLastSyncedRevision(): number {
  try {
    const raw = localStorage.getItem(LAST_REV_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function setLastSyncedRevision(rev: number): void {
  try {
    localStorage.setItem(LAST_REV_KEY, String(rev));
  } catch {}
}

export function collectReferencedAudioIds(episodes: Episode[]): string[] {
  const set = new Set<string>();
  for (const ep of removeRetiredDemoEpisodes(episodes)) {
    for (const sc of ep.scenes) {
      if (sc.audioId) set.add(sc.audioId);
    }
  }
  return Array.from(set);
}

export async function fetchCloudWorkspace(): Promise<{
  exists: boolean;
  workspace: RemoteWorkspaceRow | null;
  localDev?: boolean;
  unauthorized?: boolean;
}> {
  const res = await fetch('/api/admin/workspace', { credentials: 'include' });
  if (res.status === 401) return { exists: false, workspace: null, unauthorized: true };
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return {
    exists: Boolean(data?.exists && data?.workspace),
    workspace: data?.workspace ?? null,
    localDev: Boolean(data?.localDev),
  };
}

export async function pushCloudWorkspace(
  payload: WorkspacePayload,
  opts?: {
    label?: string;
    createSnapshot?: boolean;
    force?: boolean;
    expectedRevision?: number | null;
  }
): Promise<{
  ok: boolean;
  conflict?: boolean;
  unauthorized?: boolean;
  revision?: number;
  updatedAt?: string;
  remoteRevision?: number;
}> {
  // Guard against stale tabs/backups putting retired sample projects back in the cloud.
  const episodes = removeRetiredDemoEpisodes(payload.episodes);
  const safePayload: WorkspacePayload = {
    ...payload,
    episodes,
    activeEpisodeId: getSafeActiveEpisodeId(episodes, payload.activeEpisodeId),
  };
  const audioManifest = collectReferencedAudioIds(episodes);
  const res = await fetch('/api/admin/workspace', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...safePayload,
      clientId: getCloudClientId(),
      audioManifest,
      label: opts?.label || 'Auto-zapis',
      createSnapshot: Boolean(opts?.createSnapshot),
      force: Boolean(opts?.force),
      expectedRevision: opts?.expectedRevision ?? null,
    }),
  });
  if (res.status === 401) return { ok: false, unauthorized: true };
  const data = await res.json().catch(() => ({}));
  if (res.status === 409) {
    return { ok: false, conflict: true, remoteRevision: Number(data?.remoteRevision || 0) };
  }
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  if (typeof data?.revision === 'number') setLastSyncedRevision(data.revision);
  return {
    ok: true,
    revision: data.revision,
    updatedAt: data.updatedAt,
  };
}

export async function listWorkspaceSnapshots(): Promise<WorkspaceSnapshotMeta[]> {
  const res = await fetch('/api/admin/workspace?snapshots=1', { credentials: 'include' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.snapshots) ? data.snapshots : [];
}

export async function fetchWorkspaceSnapshot(snapshotId: string): Promise<WorkspacePayload | null> {
  const res = await fetch(
    `/api/admin/workspace?snapshotId=${encodeURIComponent(snapshotId)}`,
    { credentials: 'include' }
  );
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  const payload = (data?.snapshot?.payload as WorkspacePayload | undefined) ?? null;
  if (!payload || !Array.isArray(payload.episodes)) return null;
  const episodes = removeRetiredDemoEpisodes(payload.episodes);
  return {
    ...payload,
    episodes,
    activeEpisodeId: getSafeActiveEpisodeId(episodes, payload.activeEpisodeId),
  };
}

export async function listCloudAudioIds(): Promise<string[]> {
  const res = await fetch('/api/admin/audio?list=1', { credentials: 'include' });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.ids) ? data.ids : [];
}

export async function uploadAudioToCloud(audioId: string, blob: Blob): Promise<boolean> {
  if (!audioId || blob.size === 0 || blob.size > 4.2 * 1024 * 1024) return false;
  const res = await fetch(`/api/admin/audio?id=${encodeURIComponent(audioId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': blob.type || 'audio/webm' },
    body: blob,
  });
  return res.ok;
}

export async function downloadAudioFromCloud(audioId: string): Promise<Blob | null> {
  const res = await fetch(`/api/admin/audio?id=${encodeURIComponent(audioId)}`, {
    credentials: 'include',
  });
  if (!res.ok) return null;
  return res.blob();
}

export async function deleteAudioFromCloud(audioId: string): Promise<void> {
  await fetch(`/api/admin/audio?id=${encodeURIComponent(audioId)}`, {
    method: 'DELETE',
    credentials: 'include',
  }).catch(() => {});
}

/** Bidirectionally syncs referenced voice audio clips between IndexedDB and Supabase Storage */
export async function syncAudioBlobs(
  episodes: Episode[],
  onProgress?: (info: { done: number; total: number; direction: 'up' | 'down' }) => void
): Promise<{ uploaded: number; downloaded: number; cloudCount: number }> {
  const needed = collectReferencedAudioIds(episodes);
  if (needed.length === 0) {
    return { uploaded: 0, downloaded: 0, cloudCount: 0 };
  }

  const [localKeys, remoteIds] = await Promise.all([
    listAudioKeys().catch(() => [] as string[]),
    listCloudAudioIds().catch(() => [] as string[]),
  ]);
  const localSet = new Set(localKeys);
  const remoteSet = new Set(remoteIds);

  const toUpload = needed.filter((id) => localSet.has(id) && !remoteSet.has(id));
  const toDownload = needed.filter((id) => !localSet.has(id) && remoteSet.has(id));

  let uploaded = 0;
  let downloaded = 0;

  for (let i = 0; i < toUpload.length; i++) {
    const id = toUpload[i];
    const blob = await loadAudioBlob(id).catch(() => null);
    if (blob) {
      const ok = await uploadAudioToCloud(id, blob).catch(() => false);
      if (ok) {
        uploaded += 1;
        remoteSet.add(id);
      }
    }
    onProgress?.({ done: i + 1, total: toUpload.length, direction: 'up' });
  }

  // Download missing recordings in small batches of 3
  for (let i = 0; i < toDownload.length; i += 3) {
    const slice = toDownload.slice(i, i + 3);
    await Promise.all(
      slice.map(async (id) => {
        const blob = await downloadAudioFromCloud(id).catch(() => null);
        if (blob && blob.size > 0) {
          await saveAudioBlob(id, blob).catch(() => {});
          downloaded += 1;
        }
      })
    );
    onProgress?.({
      done: Math.min(toDownload.length, i + slice.length),
      total: toDownload.length,
      direction: 'down',
    });
  }

  return {
    uploaded,
    downloaded,
    cloudCount: needed.filter((id) => remoteSet.has(id)).length,
  };
}
