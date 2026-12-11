import { parseBlob } from 'music-metadata';
import type { ArtworkBlobRecord, AudioBlobRecord, Track } from '../types/music';
import { getFileExtension, isSupportedAudioCandidate, sanitizeFilenameTitle } from '../utils/format';
import { formatSyncTextToLrc, parseLyrics } from '../utils/lrcParser';
import { saveLocalTrackWithBlobs, StorageQuotaError, verifyAudioBlob } from './indexedDb';

export interface ImportFileOutcome {
  status: 'imported' | 'duplicate' | 'error' | 'cancelled';
  filename: string;
  track?: Track;
  error?: string;
}

export interface ImportProgressUpdate {
  currentIndex: number;
  totalFiles: number;
  filename: string;
  stage: 'reading' | 'metadata' | 'storing' | 'verifying';
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function computeFileFingerprint(file: File): Promise<string> {
  // Fast deterministic fingerprint: file size + head 64KB + tail 64KB hashed via SHA-256
  const chunkSize = 65536;
  const head = await file.slice(0, Math.min(chunkSize, file.size)).arrayBuffer();
  const tailStart = Math.max(0, file.size - chunkSize);
  const tail = await file.slice(tailStart, file.size).arrayBuffer();

  const sizeBytes = new TextEncoder().encode(`size:${file.size}:`);
  const combined = new Uint8Array(sizeBytes.byteLength + head.byteLength + tail.byteLength);
  combined.set(sizeBytes, 0);
  combined.set(new Uint8Array(head), sizeBytes.byteLength);
  combined.set(new Uint8Array(tail), sizeBytes.byteLength + head.byteLength);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', combined);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fallback_${file.size}_${file.name}`;
}

function checkBrowserAudioPlayability(file: File): { supported: boolean; reason?: string } {
  if (typeof document === 'undefined') return { supported: true };
  const audio = document.createElement('audio');
  const ext = getFileExtension(file.name);
  const mimeCandidates: string[] = [];

  if (file.type) {
    mimeCandidates.push(file.type);
  }
  const extMimeMap: Record<string, string[]> = {
    mp3: ['audio/mpeg', 'audio/mp3'],
    m4a: ['audio/mp4; codecs="mp4a.40.2"', 'audio/mp4', 'audio/x-m4a'],
    aac: ['audio/aac', 'audio/mp4'],
    wav: ['audio/wav', 'audio/wave', 'audio/x-wav'],
    ogg: ['audio/ogg; codecs="vorbis"', 'audio/ogg'],
    oga: ['audio/ogg'],
    opus: ['audio/ogg; codecs="opus"', 'audio/opus', 'audio/webm; codecs="opus"'],
    flac: ['audio/flac', 'audio/x-flac'],
    webm: ['audio/webm; codecs="opus"', 'audio/webm'],
  };
  if (extMimeMap[ext]) {
    mimeCandidates.push(...extMimeMap[ext]);
  }

  if (mimeCandidates.length === 0) return { supported: false, reason: 'Unrecognized audio format.' };

  const anyPlayable = mimeCandidates.some((mime) => {
    const res = audio.canPlayType(mime);
    return res === 'probably' || res === 'maybe';
  });

  if (!anyPlayable) {
    return {
      supported: false,
      reason: `This browser does not support playing ${ext ? `.${ext}` : file.type || 'this'} audio files.`,
    };
  }
  return { supported: true };
}

function probeDurationWithAudioElement(blob: Blob): Promise<number | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';

    const cleanup = () => {
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 3500);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      cleanup();
      resolve(dur);
    };

    audio.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };

    audio.src = url;
  });
}

export async function importAudioFiles(params: {
  files: File[];
  existingFingerprints: Set<string>;
  signal?: AbortSignal;
  onProgress?: (update: ImportProgressUpdate) => void;
}): Promise<ImportFileOutcome[]> {
  const { files, existingFingerprints, signal, onProgress } = params;
  const outcomes: ImportFileOutcome[] = [];
  const seenInBatch = new Set<string>(existingFingerprints);

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (signal?.aborted) {
      outcomes.push({ status: 'cancelled', filename: file.name, error: 'Import cancelled.' });
      continue;
    }

    if (file.size === 0) {
      outcomes.push({
        status: 'error',
        filename: file.name,
        error: 'The selected file is empty (0 bytes).',
      });
      continue;
    }

    if (!isSupportedAudioCandidate(file.name, file.type)) {
      outcomes.push({
        status: 'error',
        filename: file.name,
        error: 'Unsupported file type. Select an MP3, M4A, AAC, WAV, OGG, Opus, or FLAC audio file.',
      });
      continue;
    }

    const playability = checkBrowserAudioPlayability(file);
    if (!playability.supported) {
      outcomes.push({
        status: 'error',
        filename: file.name,
        error: playability.reason ?? 'Unsupported audio codec.',
      });
      continue;
    }

    try {
      onProgress?.({ currentIndex: i, totalFiles: files.length, filename: file.name, stage: 'reading' });
      const fingerprint = await computeFileFingerprint(file);
      if (signal?.aborted) {
        outcomes.push({ status: 'cancelled', filename: file.name, error: 'Import cancelled.' });
        continue;
      }

      if (seenInBatch.has(fingerprint)) {
        outcomes.push({
          status: 'duplicate',
          filename: file.name,
          error: 'Already in your library.',
        });
        continue;
      }

      onProgress?.({ currentIndex: i, totalFiles: files.length, filename: file.name, stage: 'metadata' });

      let title = sanitizeFilenameTitle(file.name);
      let artist: string | null = null;
      let album: string | null = null;
      let genre: string[] | null = null;
      let year: number | null = null;
      let durationSeconds: number | null = null;
      let artworkRecord: ArtworkBlobRecord | null = null;
      let lyricsText: string | null = null;
      let lyricsKind: 'synced' | 'plain' | null = null;

      try {
        const metadata = await parseBlob(file, { duration: true });
        if (metadata.common.title?.trim()) {
          title = metadata.common.title.trim();
        }
        if (metadata.common.artist?.trim()) {
          artist = metadata.common.artist.trim();
        } else if (metadata.common.albumArtist?.trim()) {
          artist = metadata.common.albumArtist.trim();
        }
        if (metadata.common.album?.trim()) {
          album = metadata.common.album.trim();
        }
        if (Array.isArray(metadata.common.genres) && metadata.common.genres.length > 0) {
          const cleaned = metadata.common.genres.map((g: string) => g.trim()).filter(Boolean);
          if (cleaned.length > 0) genre = cleaned;
        }
        if (
          typeof metadata.common.year === 'number' &&
          Number.isFinite(metadata.common.year) &&
          metadata.common.year > 1900
        ) {
          year = metadata.common.year;
        }
        if (
          typeof metadata.format.duration === 'number' &&
          Number.isFinite(metadata.format.duration) &&
          metadata.format.duration > 0
        ) {
          durationSeconds = metadata.format.duration;
        }
        const pic = metadata.common.picture?.[0];
        if (pic && pic.data && pic.data.byteLength > 0) {
          const artKey = createId('art');
          const artBytes = new Uint8Array(pic.data);
          artworkRecord = {
            key: artKey,
            blob: new Blob([artBytes], { type: pic.format || 'image/jpeg' }),
            mimeType: pic.format || 'image/jpeg',
          };
        }
        const lyricsTags = metadata.common.lyrics;
        if (Array.isArray(lyricsTags) && lyricsTags.length > 0) {
          for (const tag of lyricsTags) {
            if (Array.isArray(tag.syncText) && tag.syncText.length > 0) {
              const lrc = formatSyncTextToLrc(tag.syncText);
              const parsed = parseLyrics(lrc);
              if (parsed) {
                lyricsText = lrc;
                lyricsKind = parsed.kind;
                break;
              }
            }
            if (tag.text && tag.text.trim()) {
              const parsed = parseLyrics(tag.text);
              if (parsed) {
                lyricsText = tag.text.trim();
                lyricsKind = parsed.kind;
                break;
              }
            }
          }
        }
      } catch {
        // Metadata parsing can fail on raw WAV/untagged files; fall back gracefully
      }

      if (durationSeconds === null) {
        durationSeconds = await probeDurationWithAudioElement(file);
      }

      if (signal?.aborted) {
        outcomes.push({ status: 'cancelled', filename: file.name, error: 'Import cancelled.' });
        continue;
      }

      onProgress?.({ currentIndex: i, totalFiles: files.length, filename: file.name, stage: 'storing' });

      const trackId = createId('trk');
      const blobKey = createId('aud');
      const now = Date.now();
      const mimeType = file.type || `audio/${getFileExtension(file.name) || 'mpeg'}`;

      const track: Track = {
        id: trackId,
        title,
        artist,
        album,
        durationSeconds,
        artworkUrl: null,
        artworkBlobKey: artworkRecord?.key ?? null,
        source: 'local',
        providerTrackId: null,
        remoteUrl: null,
        externalUrl: null,
        localBlobKey: blobKey,
        fileSizeBytes: file.size,
        mimeType,
        fingerprint,
        isOfflineAvailable: false,
        isFavorite: false,
        genre,
        year,
        lyricsText,
        lyricsKind,
        createdAt: now,
        updatedAt: now,
      };

      const audioRecord: AudioBlobRecord = {
        key: blobKey,
        blob: file,
        byteLength: file.size,
        mimeType,
        verifiedAt: now,
      };

      await saveLocalTrackWithBlobs({
        track,
        audioRecord,
        artworkRecord,
      });

      onProgress?.({ currentIndex: i, totalFiles: files.length, filename: file.name, stage: 'verifying' });

      const verification = await verifyAudioBlob(blobKey, file.size);
      if (!verification.valid) {
        outcomes.push({
          status: 'error',
          filename: file.name,
          error: 'Audio bytes could not be verified in local storage.',
        });
        continue;
      }

      const verifiedTrack: Track = {
        ...track,
        isOfflineAvailable: true,
        updatedAt: Date.now(),
      };
      await saveLocalTrackWithBlobs({
        track: verifiedTrack,
        audioRecord: { ...audioRecord, verifiedAt: Date.now() },
      });

      seenInBatch.add(fingerprint);
      outcomes.push({
        status: 'imported',
        filename: file.name,
        track: verifiedTrack,
      });
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        outcomes.push({
          status: 'error',
          filename: file.name,
          error: err.message,
        });
      } else {
        outcomes.push({
          status: 'error',
          filename: file.name,
          error: err instanceof Error ? err.message : 'Failed to import audio file.',
        });
      }
    }
  }

  return outcomes;
}
