export type AudioSource = 'local' | 'spotify' | 'licensed_provider' | 'youtube';

export type RepeatMode = 'off' | 'one' | 'all';

export type TrackAvailability =
  | 'offline_ready'
  | 'online_stream'
  | 'spotify_stream'
  | 'metadata_only'
  | 'unavailable';

export type LyricsKind = 'synced' | 'plain';

export interface Track {
  id: string;
  title: string;
  artist: string | null;
  album: string | null;
  durationSeconds: number | null;
  artworkUrl: string | null;
  artworkBlobKey: string | null;
  source: AudioSource;
  providerTrackId: string | null;
  remoteUrl: string | null;
  externalUrl: string | null;
  localBlobKey: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  fingerprint: string | null;
  isOfflineAvailable: boolean;
  isFavorite: boolean;
  isPreview?: boolean;
  genre?: string[] | null;
  year?: number | null;
  lyricsText?: string | null;
  lyricsKind?: LyricsKind | null;
  lyricsChecked?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AudioBlobRecord {
  key: string;
  blob: Blob;
  byteLength: number;
  mimeType: string;
  verifiedAt: number;
}

export interface ArtworkBlobRecord {
  key: string;
  blob: Blob;
  mimeType: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string | null;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlayHistoryEntry {
  trackId: string;
  lastPlayedAt: number;
  playCount: number;
  lastPositionSeconds: number;
}

export interface PlaybackState {
  currentTrackId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  needsUserGesture: boolean;
  currentTime: number;
  duration: number;
  bufferedPercent: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  queueTrackIds: string[];
  queueIndex: number;
  playbackError: string | null;
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'verifying'
  | 'complete'
  | 'failed'
  | 'cancelled';

export interface DownloadState {
  trackId: string;
  title: string;
  remoteUrl: string;
  status: DownloadStatus;
  bytesReceived: number;
  totalBytes: number | null;
  error: string | null;
  updatedAt: number;
}

export interface AppSettings {
  id: 'user_settings';
  theme: 'dark' | 'light';
  backgroundMode?: 'pure' | 'music' | 'photo';
  fullCoverBackdrop: boolean;
  customBackgroundBlobKey?: string | null;
  customBackgroundDim?: number;
  autoplayNext: boolean;
  soundFade?: boolean;
  fadeMode?: 'auto' | 'manual';
  fadeSeconds?: number;
  resumePositionOnLoad: boolean;
  defaultVolume: number;
  refreshRate?: number;
  crossfadeNoteDismissed?: boolean;
}

export type NavSection =
  | 'home'
  | 'search'
  | 'library'
  | 'downloads'
  | 'playlists'
  | 'settings';

export type LibraryFilterTab =
  | 'all'
  | 'albums'
  | 'artists'
  | 'playlists'
  | 'downloads'
  | 'favorites'
  | 'local';

export type LibrarySortBy =
  | 'recently_added'
  | 'title'
  | 'artist'
  | 'album'
  | 'last_played';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  statusText: string | null;
  isGmailAuthenticated: boolean;
  createdAt: number;
}

export type FriendRequestStatus = 'pending' | 'accepted';

export interface FriendConnection {
  id: string;
  userEmail: string;
  displayName: string;
  avatarUrl: string | null;
  status: FriendRequestStatus;
  currentTrack?: {
    title: string;
    artist: string | null;
    currentTime: number;
    duration: number;
    isPlaying: boolean;
    updatedAt: number;
  } | null;
}

export interface SpotifyAccountProfile {
  id: string;
  displayName: string;
  email?: string;
  product?: string;
  images?: Array<{ url: string }>;
}

export interface SpotifyConnectionState {
  configured: boolean;
  connected: boolean;
  profile: SpotifyAccountProfile | null;
  canStreamInBrowser: boolean;
  reason: string | null;
}

export interface SpotifySearchResultItem {
  providerTrackId: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  artworkUrl: string | null;
  externalUrl: string;
  uri: string;
  isPlayable: boolean;
}

export interface CatalogProviderStatus {
  provider: 'youtube';
  configured: boolean;
  reason: string | null;
}

export interface CatalogSearchResultItem {
  provider: 'youtube';
  providerTrackId: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number | null;
  artworkUrl: string | null;
  audioUrl: string | null;
  downloadUrl: string | null;
  downloadAllowed: boolean;
  externalUrl: string;
  embedUrl?: string | null;
  genres?: string[];
  year?: number | null;
  isPlayable: boolean;
}

export interface DiagnosticEntry {
  id: string;
  timestamp: number;
  category: 'playback' | 'search' | 'storage' | 'provider';
  level: 'info' | 'warning' | 'error';
  message: string;
}

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}
