const DB_NAME = 'odlotek-studio-media-v1';
const DB_VERSION = 1;
const AUDIO_STORE = 'audio_blobs';
const IMAGE_STORE = 'image_blobs';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE);
      }
      if (!db.objectStoreNames.contains(IMAGE_STORE)) {
        db.createObjectStore(IMAGE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putBlob(storeName: string, id: string, blob: Blob): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getBlob(storeName: string, id: string): Promise<Blob | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function deleteBlob(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllKeys(storeName: string): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAllKeys();
    req.onsuccess = () => resolve((req.result as string[]).map(String));
    req.onerror = () => reject(req.error);
  });
}

export const saveAudioBlob = (id: string, blob: Blob) => putBlob(AUDIO_STORE, id, blob);
export const loadAudioBlob = (id: string) => getBlob(AUDIO_STORE, id);
export const removeAudioBlob = (id: string) => deleteBlob(AUDIO_STORE, id);
export const listAudioKeys = () => getAllKeys(AUDIO_STORE);

export const saveImageBlob = (id: string, blob: Blob) => putBlob(IMAGE_STORE, id, blob);
export const loadImageBlob = (id: string) => getBlob(IMAGE_STORE, id);
export const removeImageBlob = (id: string) => deleteBlob(IMAGE_STORE, id);

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

// In-memory HTMLImageElement cache for Canvas rendering
const loadedImages = new Map<string, HTMLImageElement>();
const loadingImages = new Map<string, Promise<HTMLImageElement | null>>();

export function getCachedImage(key: string): HTMLImageElement | null {
  return loadedImages.get(key) ?? null;
}

export function preloadStaticImage(key: string, src: string): Promise<HTMLImageElement | null> {
  const existing = loadedImages.get(key);
  if (existing) return Promise.resolve(existing);
  const inflight = loadingImages.get(key);
  if (inflight) return inflight;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImages.set(key, img);
      loadingImages.delete(key);
      resolve(img);
    };
    img.onerror = () => {
      loadingImages.delete(key);
      resolve(null);
    };
    img.src = src;
  });
  loadingImages.set(key, promise);
  return promise;
}

export async function preloadCustomImage(imageId: string): Promise<HTMLImageElement | null> {
  const key = `custom:${imageId}`;
  const existing = loadedImages.get(key);
  if (existing) return existing;
  const inflight = loadingImages.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const blob = await loadImageBlob(imageId);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = url;
      });
      if (img) loadedImages.set(key, img);
      return img;
    } finally {
      loadingImages.delete(key);
    }
  })();

  loadingImages.set(key, promise);
  return promise;
}
