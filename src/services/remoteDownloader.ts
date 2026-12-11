import type { DownloadState, Track } from '../types/music';
import {
  saveAudioBlob,
  saveDownloadState,
  saveTrack,
  StorageQuotaError,
  verifyAudioBlob,
} from './indexedDb';

const activeControllers = new Map<string, AbortController>();

export function cancelActiveDownload(trackId: string): boolean {
  const controller = activeControllers.get(trackId);
  if (controller) {
    controller.abort();
    activeControllers.delete(trackId);
    return true;
  }
  return false;
}

export async function downloadPermittedTrackForOffline(params: {
  track: Track;
  onStateChange: (state: DownloadState) => void;
  onTrackUpdated: (track: Track) => void;
}): Promise<void> {
  const { track, onStateChange, onTrackUpdated } = params;

  if (track.source === 'spotify') {
    throw new Error(
      'Spotify tracks cannot be downloaded into this app. Offline listening is available in the official Spotify app.'
    );
  }
  if (!track.remoteUrl) {
    throw new Error('This track does not have a permitted downloadable audio URL.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(track.remoteUrl);
  } catch {
    throw new Error('Invalid audio URL.');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS audio URLs are supported.');
  }

  const controller = new AbortController();
  activeControllers.set(track.id, controller);

  const emit = async (partial: Omit<DownloadState, 'trackId' | 'title' | 'remoteUrl' | 'updatedAt'>) => {
    const state: DownloadState = {
      trackId: track.id,
      title: track.title,
      remoteUrl: track.remoteUrl!,
      updatedAt: Date.now(),
      ...partial,
    };
    await saveDownloadState(state);
    onStateChange(state);
  };

  try {
    await emit({
      status: 'downloading',
      bytesReceived: 0,
      totalBytes: null,
      error: null,
    });

    const response = await fetch(track.remoteUrl, {
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status} while fetching audio.`);
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    const isAudioContentType =
      contentType.startsWith('audio/') ||
      contentType === 'application/ogg' ||
      contentType === 'application/octet-stream';

    if (contentType && !isAudioContentType) {
      throw new Error(`Unexpected response content type (${contentType}). Expected an audio file.`);
    }

    const contentLengthHeader = response.headers.get('content-length');
    const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : null;
    const validTotalBytes = totalBytes && Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : null;

    let finalBlob: Blob;
    let bytesReceived = 0;

    if (response.body) {
      const reader = response.body.getReader();
      const chunks: BlobPart[] = [];
      let lastEmitAt = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          bytesReceived += value.byteLength;
          const now = Date.now();
          if (now - lastEmitAt > 120) {
            lastEmitAt = now;
            await emit({
              status: 'downloading',
              bytesReceived,
              totalBytes: validTotalBytes,
              error: null,
            });
          }
        }
      }
      finalBlob = new Blob(chunks, { type: contentType || track.mimeType || 'audio/mpeg' });
    } else {
      finalBlob = await response.blob();
      bytesReceived = finalBlob.size;
    }

    if (finalBlob.size === 0) {
      throw new Error('Downloaded file was empty (0 bytes).');
    }

    await emit({
      status: 'verifying',
      bytesReceived: finalBlob.size,
      totalBytes: validTotalBytes ?? finalBlob.size,
      error: null,
    });

    const blobKey = track.localBlobKey || `aud_${track.id}`;
    await saveAudioBlob({
      key: blobKey,
      blob: finalBlob,
      byteLength: finalBlob.size,
      mimeType: finalBlob.type || contentType || 'audio/mpeg',
      verifiedAt: Date.now(),
    });

    const verified = await verifyAudioBlob(blobKey, finalBlob.size);
    if (!verified.valid) {
      throw new Error('Stored audio bytes failed verification.');
    }

    const updatedTrack: Track = {
      ...track,
      localBlobKey: blobKey,
      fileSizeBytes: verified.byteLength,
      mimeType: verified.mimeType ?? track.mimeType,
      isOfflineAvailable: true,
      updatedAt: Date.now(),
    };
    await saveTrack(updatedTrack);
    onTrackUpdated(updatedTrack);

    await emit({
      status: 'complete',
      bytesReceived: verified.byteLength,
      totalBytes: verified.byteLength,
      error: null,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      await emit({
        status: 'cancelled',
        bytesReceived: 0,
        totalBytes: null,
        error: 'Download cancelled.',
      });
      return;
    }
    const message =
      err instanceof StorageQuotaError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Download failed.';
    await emit({
      status: 'failed',
      bytesReceived: 0,
      totalBytes: null,
      error: message,
    });
    throw err;
  } finally {
    activeControllers.delete(track.id);
  }
}
