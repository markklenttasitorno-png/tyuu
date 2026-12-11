import type { AudioSource, Track, TrackAvailability } from '../types/music';

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--';
  }
  const whole = Math.floor(seconds);
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown size';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatRelativeDate(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return 'Unknown';
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function sanitizeFilenameTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_]+/g, ' ').trim() || 'Untitled Audio';
}

export function getSourceLabel(source: AudioSource, _isPreview = false): string {
  switch (source) {
    case 'local':
      return 'Local File';
    case 'licensed_provider':
      return 'Full Track';
    case 'youtube':
      return 'YouTube Music';
    case 'spotify':
      return 'Spotify';
  }
}

export function getTrackAvailability(track: Track, isOnline: boolean, spotifyStreamable = false): TrackAvailability {
  if (track.source === 'local') {
    return track.isOfflineAvailable && track.localBlobKey ? 'offline_ready' : 'unavailable';
  }
  if (track.source === 'youtube') {
    return isOnline ? 'online_stream' : 'unavailable';
  }
  if (track.source === 'licensed_provider') {
    if (track.isOfflineAvailable && track.localBlobKey) {
      return 'offline_ready';
    }
    if (track.remoteUrl) {
      return isOnline ? 'online_stream' : 'unavailable';
    }
    return 'unavailable';
  }
  if (track.source === 'spotify') {
    if (!isOnline) return 'metadata_only';
    return spotifyStreamable ? 'spotify_stream' : 'metadata_only';
  }
  return 'unavailable';
}

const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  'mp3',
  'm4a',
  'aac',
  'wav',
  'ogg',
  'oga',
  'opus',
  'flac',
  'webm',
  'mp4',
]);

const SUPPORTED_AUDIO_MIME_PREFIXES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/x-flac',
  'audio/webm',
];

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isSupportedAudioCandidate(filename: string, mimeType: string): boolean {
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  const ext = getFileExtension(filename);
  if (normalizedMime) {
    if (normalizedMime.startsWith('audio/')) {
      return true;
    }
    if (SUPPORTED_AUDIO_MIME_PREFIXES.includes(normalizedMime)) {
      return true;
    }
    if (normalizedMime === 'application/ogg') {
      return true;
    }
    // Some browsers report application/octet-stream or video/mp4 for m4a/flac
    if (
      (normalizedMime === 'application/octet-stream' || normalizedMime === 'video/mp4') &&
      SUPPORTED_AUDIO_EXTENSIONS.has(ext)
    ) {
      return true;
    }
    return false;
  }
  return SUPPORTED_AUDIO_EXTENSIONS.has(ext);
}
