import type {
  AppSettings,
  ArtworkBlobRecord,
  AudioBlobRecord,
  DownloadState,
  PlaybackState,
  PlayHistoryEntry,
  Playlist,
  Track,
} from '../types/music';

const DB_NAME = 'vespera-music-db';
const DB_VERSION = 1;

export const STORES = {
  tracks: 'tracks',
  audioBlobs: 'audioBlobs',
  artworkBlobs: 'artworkBlobs',
  playlists: 'playlists',
  playHistory: 'playHistory',
  settings: 'settings',
  downloads: 'downloads',
} as const;

export class StorageQuotaError extends Error {
  constructor(message = 'Browser storage quota exceeded. Free up space in Downloads or Settings.') {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

export interface PersistedPlaybackSession {
  id: 'playback_session';
  currentTrackId: string | null;
  currentTime: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: PlaybackState['repeatMode'];
  queueTrackIds: string[];
  queueIndex: number;
  updatedAt: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'user_settings',
  theme: 'dark',
  backgroundMode: 'pure',
  fullCoverBackdrop: false,
  customBackgroundBlobKey: null,
  customBackgroundDim: 0.35,
  autoplayNext: true,
  soundFade: true,
  fadeMode: 'auto',
  fadeSeconds: 4,
  resumePositionOnLoad: true,
  defaultVolume: 0.85,
  refreshRate: 60,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.tracks)) {
        const trackStore = db.createObjectStore(STORES.tracks, { keyPath: 'id' });
        trackStore.createIndex('createdAt', 'createdAt');
        trackStore.createIndex('fingerprint', 'fingerprint');
      }
      if (!db.objectStoreNames.contains(STORES.audioBlobs)) {
        db.createObjectStore(STORES.audioBlobs, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.artworkBlobs)) {
        db.createObjectStore(STORES.artworkBlobs, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.playlists)) {
        db.createObjectStore(STORES.playlists, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.playHistory)) {
        const historyStore = db.createObjectStore(STORES.playHistory, { keyPath: 'trackId' });
        historyStore.createIndex('lastPlayedAt', 'lastPlayedAt');
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.downloads)) {
        db.createObjectStore(STORES.downloads, { keyPath: 'trackId' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

function wrapRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      const err = req.error;
      if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
        reject(new StorageQuotaError());
      } else {
        reject(err ?? new Error('IndexedDB request failed'));
      }
    };
  });
}

function wrapTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => {
      const err = tx.error;
      if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
        reject(new StorageQuotaError());
      } else {
        reject(err ?? new Error('IndexedDB transaction aborted'));
      }
    };
    tx.onerror = () => {
      const err = tx.error;
      if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
        reject(new StorageQuotaError());
      } else {
        reject(err ?? new Error('IndexedDB transaction error'));
      }
    };
  });
}

export async function getAllTracks(): Promise<Track[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.tracks, 'readonly');
  const store = tx.objectStore(STORES.tracks);
  return wrapRequest(store.getAll());
}

export async function saveTrack(track: Track): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.tracks, 'readwrite');
  tx.objectStore(STORES.tracks).put(track);
  await wrapTransaction(tx);
}

export async function saveLocalTrackWithBlobs(params: {
  track: Track;
  audioRecord: AudioBlobRecord;
  artworkRecord?: ArtworkBlobRecord | null;
}): Promise<void> {
  const db = await openDatabase();
  const storeNames: string[] = [STORES.tracks, STORES.audioBlobs];
  if (params.artworkRecord) storeNames.push(STORES.artworkBlobs);

  const tx = db.transaction(storeNames, 'readwrite');
  tx.objectStore(STORES.audioBlobs).put(params.audioRecord);
  if (params.artworkRecord) {
    tx.objectStore(STORES.artworkBlobs).put(params.artworkRecord);
  }
  tx.objectStore(STORES.tracks).put(params.track);
  await wrapTransaction(tx);
}

export async function verifyAudioBlob(
  key: string,
  expectedMinBytes = 1
): Promise<{ valid: boolean; byteLength: number; mimeType: string | null }> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORES.audioBlobs, 'readonly');
    const record = (await wrapRequest(tx.objectStore(STORES.audioBlobs).get(key))) as
      | AudioBlobRecord
      | undefined;
    if (!record || !(record.blob instanceof Blob) || record.blob.size < expectedMinBytes) {
      return { valid: false, byteLength: 0, mimeType: null };
    }
    // Read first few bytes to verify the blob is genuinely readable from device storage
    await record.blob.slice(0, Math.min(64, record.blob.size)).arrayBuffer();
    return {
      valid: true,
      byteLength: record.blob.size,
      mimeType: record.mimeType || record.blob.type || null,
    };
  } catch {
    return { valid: false, byteLength: 0, mimeType: null };
  }
}

export async function getAudioBlob(key: string): Promise<AudioBlobRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.audioBlobs, 'readonly');
  const record = await wrapRequest(tx.objectStore(STORES.audioBlobs).get(key));
  return (record as AudioBlobRecord | undefined) ?? null;
}

export async function saveAudioBlob(record: AudioBlobRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.audioBlobs, 'readwrite');
  tx.objectStore(STORES.audioBlobs).put(record);
  await wrapTransaction(tx);
}

export async function getArtworkBlob(key: string): Promise<ArtworkBlobRecord | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.artworkBlobs, 'readonly');
  const record = await wrapRequest(tx.objectStore(STORES.artworkBlobs).get(key));
  return (record as ArtworkBlobRecord | undefined) ?? null;
}

export async function saveArtworkBlob(record: ArtworkBlobRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.artworkBlobs, 'readwrite');
  tx.objectStore(STORES.artworkBlobs).put(record);
  await wrapTransaction(tx);
}

export async function deleteArtworkBlob(key: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.artworkBlobs, 'readwrite');
  tx.objectStore(STORES.artworkBlobs).delete(key);
  await wrapTransaction(tx);
}

export async function deleteAudioBlobOnly(track: Track): Promise<Track> {
  const db = await openDatabase();
  const stores: string[] = [STORES.tracks];
  if (track.localBlobKey) stores.push(STORES.audioBlobs);
  const tx = db.transaction(stores, 'readwrite');
  if (track.localBlobKey) {
    tx.objectStore(STORES.audioBlobs).delete(track.localBlobKey);
  }
  const updated: Track = {
    ...track,
    localBlobKey: null,
    isOfflineAvailable: false,
    updatedAt: Date.now(),
  };
  tx.objectStore(STORES.tracks).put(updated);
  await wrapTransaction(tx);
  return updated;
}

export async function deleteTrackCompletely(track: Track): Promise<void> {
  const db = await openDatabase();
  const stores: string[] = [STORES.tracks, STORES.playHistory, STORES.downloads];
  if (track.localBlobKey) stores.push(STORES.audioBlobs);
  if (track.artworkBlobKey) stores.push(STORES.artworkBlobs);
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore(STORES.tracks).delete(track.id);
  tx.objectStore(STORES.playHistory).delete(track.id);
  tx.objectStore(STORES.downloads).delete(track.id);
  if (track.localBlobKey) {
    tx.objectStore(STORES.audioBlobs).delete(track.localBlobKey);
  }
  if (track.artworkBlobKey) {
    tx.objectStore(STORES.artworkBlobs).delete(track.artworkBlobKey);
  }
  await wrapTransaction(tx);
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.playlists, 'readonly');
  return wrapRequest(tx.objectStore(STORES.playlists).getAll());
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.playlists, 'readwrite');
  tx.objectStore(STORES.playlists).put(playlist);
  await wrapTransaction(tx);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.playlists, 'readwrite');
  tx.objectStore(STORES.playlists).delete(playlistId);
  await wrapTransaction(tx);
}

export async function getAllPlayHistory(): Promise<PlayHistoryEntry[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.playHistory, 'readonly');
  return wrapRequest(tx.objectStore(STORES.playHistory).getAll());
}

export async function savePlayHistory(entry: PlayHistoryEntry): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.playHistory, 'readwrite');
  tx.objectStore(STORES.playHistory).put(entry);
  await wrapTransaction(tx);
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readonly');
  const record = (await wrapRequest(tx.objectStore(STORES.settings).get('user_settings'))) as
    | AppSettings
    | undefined;
  return record ? { ...DEFAULT_SETTINGS, ...record } : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readwrite');
  tx.objectStore(STORES.settings).put(settings);
  await wrapTransaction(tx);
}

export async function getPlaybackSession(): Promise<PersistedPlaybackSession | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readonly');
  const record = (await wrapRequest(tx.objectStore(STORES.settings).get('playback_session'))) as
    | PersistedPlaybackSession
    | undefined;
  return record ?? null;
}

export async function savePlaybackSession(session: PersistedPlaybackSession): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readwrite');
  tx.objectStore(STORES.settings).put(session);
  await wrapTransaction(tx);
}

export async function getAllDownloads(): Promise<DownloadState[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.downloads, 'readonly');
  return wrapRequest(tx.objectStore(STORES.downloads).getAll());
}

export async function saveDownloadState(state: DownloadState): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.downloads, 'readwrite');
  tx.objectStore(STORES.downloads).put(state);
  await wrapTransaction(tx);
}

export async function deleteDownloadState(trackId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.downloads, 'readwrite');
  tx.objectStore(STORES.downloads).delete(trackId);
  await wrapTransaction(tx);
}

export async function clearAllLocalData(): Promise<void> {
  const db = await openDatabase();
  const allStores = Object.values(STORES);
  const tx = db.transaction(allStores, 'readwrite');
  for (const name of allStores) {
    tx.objectStore(name).clear();
  }
  await wrapTransaction(tx);
}

export interface StorageDiagnostics {
  usageBytes: number | null;
  quotaBytes: number | null;
  audioBytesTotal: number;
  offlineTrackCount: number;
  isPersisted: boolean | null;
  persistenceSupported: boolean;
}

export async function getStorageDiagnostics(): Promise<StorageDiagnostics> {
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let isPersisted: boolean | null = null;
  const persistenceSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.persist === 'function';

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const estimate = await navigator.storage.estimate();
        usageBytes = estimate.usage ?? null;
        quotaBytes = estimate.quota ?? null;
      }
      if (typeof navigator.storage.persisted === 'function') {
        isPersisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore browser storage estimation restrictions
    }
  }

  const db = await openDatabase();
  const tx = db.transaction(STORES.audioBlobs, 'readonly');
  const blobs = (await wrapRequest(tx.objectStore(STORES.audioBlobs).getAll())) as AudioBlobRecord[];
  const audioBytesTotal = blobs.reduce((acc, item) => acc + (item.byteLength || item.blob?.size || 0), 0);

  return {
    usageBytes,
    quotaBytes,
    audioBytesTotal,
    offlineTrackCount: blobs.length,
    isPersisted,
    persistenceSupported,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function exportLibraryMetadataJson(): Promise<string> {
  const [tracks, playlists, playHistory, settings] = await Promise.all([
    getAllTracks(),
    getAllPlaylists(),
    getAllPlayHistory(),
    getSettings(),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Vespera Music Player',
      tracks,
      playlists,
      playHistory,
      settings,
    },
    null,
    2
  );
}
