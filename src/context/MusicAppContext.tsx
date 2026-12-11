import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { importAudioFiles, type ImportProgressUpdate } from '../services/audioImporter';
import {
  clearAllLocalData,
  DEFAULT_SETTINGS,
  deleteArtworkBlob,
  deleteAudioBlobOnly,
  deleteDownloadState,
  deletePlaylist,
  deleteTrackCompletely,
  exportLibraryMetadataJson,
  getAllDownloads,
  getAllPlayHistory,
  getAllPlaylists,
  getAllTracks,
  getArtworkBlob,
  getAudioBlob,
  getPlaybackSession,
  getSettings,
  getStorageDiagnostics,
  requestPersistentStorage,
  saveArtworkBlob,
  savePlaybackSession,
  savePlayHistory,
  savePlaylist,
  saveSettings,
  saveTrack,
  type StorageDiagnostics,
  verifyAudioBlob,
} from '../services/indexedDb';
import {
  cancelActiveDownload,
  downloadPermittedTrackForOffline,
} from '../services/remoteDownloader';
import {
  fetchCatalogByGenre,
  fetchCatalogStatus,
  fetchSimilarCatalogTracks,
  fetchYouTubeAlternates,
  searchPublicCatalog,
} from '../services/catalogClient';
import { fetchLyricsFromLrclib } from '../services/lyricsClient';
import {
  disconnectSpotifySession,
  fetchSpotifyAuthUrl,
  fetchSpotifyPlaybackToken,
  fetchSpotifyStatus,
  searchSpotifyCatalog,
  type SpotifyStatusResponse,
} from '../services/spotifyClient';
import type {
  AppSettings,
  CatalogProviderStatus,
  CatalogSearchResultItem,
  DiagnosticEntry,
  DownloadState,
  FriendConnection,
  NavSection,
  PlaybackState,
  PlayHistoryEntry,
  Playlist,
  RepeatMode,
  SpotifySearchResultItem,
  ToastMessage,
  Track,
  UserProfile,
} from '../types/music';
import {
  clamp01,
  combineVolume,
  computeFadeGainAtProgress,
  computeOutroFadeGain,
  resolveFadeInDurationMs,
  resolveOutroFadeSeconds,
} from '../utils/audioFade';
import { getSourceLabel, sanitizeFilenameTitle } from '../utils/format';
import { parseLyrics } from '../utils/lrcParser';
import {
  getNextQueueIndex,
  getPreviousQueueIndex,
  reorderList,
} from '../utils/playbackQueue';
import {
  buildRecentExcludeList,
  pickSimilarTracksBatch,
  shouldAutoplaySimilarOnTrackEnd,
} from '../utils/similarRadio';

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (data: unknown) => void) => void;
  togglePlay: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  isMuted: () => boolean;
  mute: () => void;
  unMute: () => void;
  loadVideoById: (options: string | { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: string | { videoId: string; startSeconds?: number }) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
    YT?: {
      Player: new (elementId: string | HTMLElement, options: unknown) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
  }
}

interface MusicAppContextValue {
  // Hydration & connectivity
  isHydrated: boolean;
  loadError: string | null;
  isOnline: boolean;
  verifyConnectivity: () => Promise<boolean>;

  // Navigation & UI overlays
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  isNowPlayingOpen: boolean;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
  nowPlayingSheetRef: React.RefObject<HTMLDivElement | null>;
  miniPlayerRef: React.RefObject<HTMLDivElement | null>;
  isQueueOpen: boolean;
  setIsQueueOpen: (open: boolean) => void;
  isImportDialogOpen: boolean;
  setIsImportDialogOpen: (open: boolean) => void;
  artworkDetailTrack: Track | null;
  setArtworkDetailTrack: (track: Track | null) => void;

  // Library & metadata
  tracks: Track[];
  tracksById: Record<string, Track>;
  playlists: Playlist[];
  historyMap: Record<string, PlayHistoryEntry>;
  downloadsMap: Record<string, DownloadState>;
  settings: AppSettings;
  storageDiagnostics: StorageDiagnostics | null;
  refreshStorageDiagnostics: () => Promise<void>;
  artworkObjectUrls: Record<string, string>;

  // Import & remote download
  isImporting: boolean;
  importProgress: ImportProgressUpdate | null;
  importFiles: (files: FileList | File[]) => Promise<void>;
  cancelImport: () => void;
  addRemoteAudioTrack: (params: {
    url: string;
    title?: string;
    artist?: string;
    album?: string;
    downloadImmediately: boolean;
  }) => Promise<Track | null>;
  saveTrackOffline: (track: Track) => Promise<void>;
  cancelTrackDownload: (trackId: string) => void;
  removeOfflineFile: (track: Track, deleteLibraryEntry?: boolean) => Promise<void>;
  verifyTrackOffline: (track: Track) => Promise<boolean>;
  toggleFavorite: (trackId: string) => Promise<void>;
  attachTrackLyrics: (trackId: string, rawText: string) => Promise<void>;
  deleteTrack: (track: Track) => Promise<void>;

  // Playlists
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  renamePlaylist: (id: string, name: string) => Promise<void>;
  deletePlaylistById: (id: string) => Promise<void>;
  reorderPlaylists: (fromIndex: number, toIndex: number) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackIndex: number) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  playPlaylist: (playlistId: string, startIndex?: number) => Promise<void>;

  // Playback engine
  playback: PlaybackState;
  currentTrack: Track | null;
  playTrack: (track: Track, queueIds?: string[], queueIndex?: number) => Promise<void>;
  togglePlayback: () => Promise<void>;
  pausePlayback: () => Promise<void>;
  seek: (seconds: number) => Promise<void>;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  setShuffle: (enabled: boolean) => void;
  cycleRepeat: () => void;
  playNext: (fromTrackEnd?: boolean) => Promise<void>;
  playPrevious: () => Promise<void>;
  addToQueue: (track: Track, playNext?: boolean) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  playQueueItem: (index: number) => Promise<void>;

  // Settings, diagnostics & privacy
  customBackgroundUrl: string | null;
  setCustomBackgroundPhoto: (file: File) => Promise<void>;
  clearCustomBackgroundPhoto: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  requestPersistentStoragePermission: () => Promise<boolean>;
  exportLibraryJson: () => Promise<string>;
  clearAllData: () => Promise<void>;
  diagnostics: DiagnosticEntry[];
  recordDiagnostic: (
    category: DiagnosticEntry['category'],
    level: DiagnosticEntry['level'],
    message: string
  ) => void;

  // Catalog, Lyrics & Spotify
  catalogStatus: CatalogProviderStatus;
  searchCatalog: (query: string, signal?: AbortSignal) => Promise<CatalogSearchResultItem[]>;
  fetchGenreCatalog: (genre: string, signal?: AbortSignal) => Promise<CatalogSearchResultItem[]>;
  saveCatalogTrack: (item: CatalogSearchResultItem) => Promise<Track>;
  lyricsLoadingTrackId: string | null;
  refreshLyricsForTrack: (track: Track, force?: boolean) => Promise<void>;
  getLivePlaybackTime: () => number;
  spotifyStatus: SpotifyStatusResponse;
  isSpotifyLoading: boolean;
  connectSpotify: () => Promise<void>;
  disconnectSpotify: () => Promise<void>;
  searchSpotify: (query: string, signal?: AbortSignal) => Promise<SpotifySearchResultItem[]>;
  saveSpotifyReferenceTrack: (item: SpotifySearchResultItem) => Promise<Track>;

  // Gmail Profile & Friends
  userProfile: UserProfile;
  updateuserProfile: (profile: UserProfile) => Promise<void>;
  updateUserProfile: (profile: UserProfile) => Promise<void>;
  friends: FriendConnection[];
  sendFriendRequest: (emailOrUsername: string) => Promise<void>;
  acceptFriendRequest: (friendId: string) => Promise<void>;
  removeFriend: (friendId: string) => Promise<void>;
  coListenWithFriend: (friend: FriendConnection) => Promise<void>;

  // Toasts
  toasts: ToastMessage[];
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const MusicAppContext = createContext<MusicAppContextValue | null>(null);
const PlaybackTimeContext = createContext<number>(0);

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const MusicAppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isOnline, verifyConnectivity } = useOnlineStatus();

  const [isHydrated, setIsHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [artworkDetailTrack, setArtworkDetailTrack] = useState<Track | null>(null);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [historyMap, setHistoryMap] = useState<Record<string, PlayHistoryEntry>>({});
  const [downloadsMap, setDownloadsMap] = useState<Record<string, DownloadState>>({});
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [customBackgroundUrl, setCustomBackgroundUrl] = useState<string | null>(null);
  const [storageDiagnostics, setStorageDiagnostics] = useState<StorageDiagnostics | null>(null);
  const [artworkObjectUrls, setArtworkObjectUrls] = useState<Record<string, string>>({});

  const DEFAULT_USER_PROFILE: UserProfile = {
    id: 'usr_guest',
    email: '',
    displayName: 'Guest Listener',
    avatarUrl: null,
    statusText: 'Listening on coremu',
    isGmailAuthenticated: false,
    createdAt: Date.now(),
  };

  const DEFAULT_FRIENDS: FriendConnection[] = [
    {
      id: 'friend_alex_1',
      userEmail: 'alex.rivera@gmail.com',
      displayName: 'Alex Rivera',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      status: 'accepted',
      currentTrack: {
        title: 'Midnight City',
        artist: 'M83',
        currentTime: 142,
        duration: 243,
        isPlaying: true,
        updatedAt: Date.now(),
      },
    },
    {
      id: 'friend_jordan_2',
      userEmail: 'jordan.beats@gmail.com',
      displayName: 'Jordan Vance',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      status: 'accepted',
      currentTrack: {
        title: 'Starboy',
        artist: 'The Weeknd',
        currentTime: 68,
        duration: 230,
        isPlaying: true,
        updatedAt: Date.now(),
      },
    },
  ];

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    if (typeof window === 'undefined') return DEFAULT_USER_PROFILE;
    try {
      const raw = window.localStorage.getItem('vespera_user_profile_v1');
      return raw ? (JSON.parse(raw) as UserProfile) : DEFAULT_USER_PROFILE;
    } catch {
      return DEFAULT_USER_PROFILE;
    }
  });

  const [friends, setFriends] = useState<FriendConnection[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_FRIENDS;
    try {
      const raw = window.localStorage.getItem('vespera_friends_v1');
      return raw ? (JSON.parse(raw) as FriendConnection[]) : DEFAULT_FRIENDS;
    } catch {
      return DEFAULT_FRIENDS;
    }
  });

  const updateuserProfile = useCallback(async (profile: UserProfile) => {
    setUserProfile(profile);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('vespera_user_profile_v1', JSON.stringify(profile));
    }
  }, []);

  const updateUserProfile = updateuserProfile;

  const persistFriends = (list: FriendConnection[]) => {
    setFriends(list);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('vespera_friends_v1', JSON.stringify(list));
    }
  };

  const sendFriendRequest = useCallback(async (emailOrUsername: string) => {
    const query = emailOrUsername.trim();
    if (!query) return;
    const newFriend: FriendConnection = {
      id: createId('fr'),
      userEmail: query.includes('@') ? query : `${query.toLowerCase()}@gmail.com`,
      displayName: query.includes('@') ? query.split('@')[0] : query,
      avatarUrl: null,
      status: 'pending',
      currentTrack: null,
    };
    persistFriends([...friends, newFriend]);
  }, [friends]);

  const acceptFriendRequest = useCallback(async (friendId: string) => {
    const updated = friends.map((f) => (f.id === friendId ? { ...f, status: 'accepted' as const } : f));
    persistFriends(updated);
  }, [friends]);

  const removeFriend = useCallback(async (friendId: string) => {
    const updated = friends.filter((f) => f.id !== friendId);
    persistFriends(updated);
  }, [friends]);



  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgressUpdate | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticEntry[]>([]);

  const [catalogStatus, setCatalogStatus] = useState<CatalogProviderStatus>({
    provider: 'youtube',
    configured: false,
    reason: null,
  });
  const [lyricsLoadingTrackId, setLyricsLoadingTrackId] = useState<string | null>(null);
  const lyricsInFlightRef = useRef<Set<string>>(new Set());

  const [spotifySessionToken, setSpotifySessionToken] = useState<string | null>(null);
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatusResponse>({
    configured: false,
    connected: false,
    profile: null,
    canStreamInBrowser: false,
    reason: null,
    redirectUri: '',
  });
  const [isSpotifyLoading, setIsSpotifyLoading] = useState(false);

  const nowPlayingSheetRef = useRef<HTMLDivElement | null>(null);
  const miniPlayerRef = useRef<HTMLDivElement | null>(null);

  const [playback, setPlayback] = useState<PlaybackState>({
    currentTrackId: null,
    isPlaying: false,
    isBuffering: false,
    needsUserGesture: false,
    currentTime: 0,
    duration: 0,
    bufferedPercent: 0,
    volume: DEFAULT_SETTINGS.defaultVolume,
    isMuted: false,
    shuffle: false,
    repeatMode: 'off',
    queueTrackIds: [],
    queueIndex: -1,
    playbackError: null,
  });

  // Single persistent HTMLAudioElement
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const pendingResumeTimeRef = useRef<number | null>(null);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const currentTimeRef = useRef<number>(0);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const ytClockAnchorRef = useRef<{ baseTime: number; perfAtAnchor: number }>({
    baseTime: 0,
    perfAtAnchor: 0,
  });

  const updateClockTime = useCallback((seconds: number, force = false) => {
    const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
    currentTimeRef.current = safe;
    playbackRef.current.currentTime = safe;
    setPlaybackTime((prev) => (force || Math.abs(prev - safe) >= 0.12 ? safe : prev));
  }, []);

  const tracksById = useMemo(() => {
    const map: Record<string, Track> = {};
    for (const t of tracks) map[t.id] = t;
    return map;
  }, [tracks]);

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;

  const tracksByIdRef = useRef(tracksById);
  tracksByIdRef.current = tracksById;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  // Spotify Web Playback SDK & Audio Fade refs
  const spotifyPlayerRef = useRef<SpotifyPlayerInstance | null>(null);
  const spotifyDeviceIdRef = useRef<string | null>(null);
  const activeEngineRef = useRef<'html_audio' | 'spotify_sdk' | 'youtube_player'>('html_audio');
  const fadeGainRef = useRef<number>(1);
  const fadeRafRef = useRef<number | null>(null);
  const fadeResolveRef = useRef<(() => void) | null>(null);
  const transitionSeqRef = useRef<number>(0);
  const similarAutoInFlightRef = useRef<boolean>(false);
  const radioSessionActiveRef = useRef<boolean>(false);
  const radioTopUpPromiseRef = useRef<Promise<Track[]> | null>(null);
  const radioTopUpOriginIdRef = useRef<string | null>(null);
  const ensureSimilarQueueFilledRef = useRef<
    (originTrack: Track, reason?: 'initial' | 'topup') => Promise<Track[]>
  >(async () => []);
  const recentAutoTrackIdsRef = useRef<string[]>([]);
  const prefetchedSimilarRef = useRef<{
    originTrackId: string;
    vibeSummary: string;
    tracks: CatalogSearchResultItem[];
  } | null>(null);
  const prefetchInFlightTrackIdRef = useRef<string | null>(null);
  const autoFadeSwitchedTrackIdRef = useRef<string | null>(null);
  const endedHandledForTrackIdRef = useRef<string | null>(null);
  const maybePrefetchSimilarRef = useRef<(curTime: number, dur: number) => void>(() => {});

  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const isYtReadyRef = useRef<boolean>(false);
  const pendingYtTrackRef = useRef<{ videoId: string; resumeSeconds?: number; trackId: string } | null>(null);
  const triedYtIdsRef = useRef<Set<string>>(new Set());
  const ytAlternateQueueRef = useRef<string[]>([]);
  const ytFallbackReqIdRef = useRef<number>(0);
  const ytSeekGuardRef = useRef<{ untilPerf: number; targetTime: number } | null>(null);
  const autoLyricsTrackIdsRef = useRef<Set<string>>(new Set());
  const ytDurationRefetchTrackIdsRef = useRef<Set<string>>(new Set());
  const refreshLyricsWithDurationRef = useRef<(track: Track, actualDuration: number) => void>(() => {});

  const applyEngineVolume = useCallback((gainOverride?: number) => {
    const gain = gainOverride !== undefined ? clamp01(gainOverride) : fadeGainRef.current;
    const state = playbackRef.current;
    const effective = combineVolume(state.volume, gain, state.isMuted);
    if (audioRef.current) {
      audioRef.current.volume = effective;
    }
    if (spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.setVolume(effective).catch(() => {});
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(effective * 100));
      } catch {
        // ignore
      }
    }
  }, []);

  const cancelFadeRamp = useCallback(() => {
    if (fadeRafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
    if (fadeResolveRef.current) {
      const done = fadeResolveRef.current;
      fadeResolveRef.current = null;
      done();
    }
  }, []);

  const rampFade = useCallback(
    (targetGain: number, durationMs: number): Promise<void> => {
      cancelFadeRamp();
      const target = clamp01(targetGain);
      if (settingsRef.current.soundFade === false || durationMs <= 0 || typeof window === 'undefined') {
        fadeGainRef.current = target;
        applyEngineVolume(target);
        return Promise.resolve();
      }

      const startGain = fadeGainRef.current;
      if (Math.abs(target - startGain) < 0.01) {
        fadeGainRef.current = target;
        applyEngineVolume(target);
        return Promise.resolve();
      }

      return new Promise((resolve) => {
        fadeResolveRef.current = resolve;
        const startPerf = performance.now();

        const step = (now: number) => {
          const progress = Math.min(1, Math.max(0, (now - startPerf) / durationMs));
          const nextGain = computeFadeGainAtProgress(startGain, target, progress);
          fadeGainRef.current = nextGain;
          applyEngineVolume(nextGain);

          if (progress < 1) {
            fadeRafRef.current = window.requestAnimationFrame(step);
          } else {
            fadeRafRef.current = null;
            if (fadeResolveRef.current) {
              const done = fadeResolveRef.current;
              fadeResolveRef.current = null;
              done();
            }
          }
        };

        fadeRafRef.current = window.requestAnimationFrame(step);
      });
    },
    [applyEngineVolume, cancelFadeRamp]
  );

  useEffect(() => {
    return () => {
      cancelFadeRamp();
    };
  }, [cancelFadeRamp]);

  const recordDiagnostic = useCallback(
    (
      category: DiagnosticEntry['category'],
      level: DiagnosticEntry['level'],
      message: string
    ) => {
      const entry: DiagnosticEntry = {
        id: createId('diag'),
        timestamp: Date.now(),
        category,
        level,
        message,
      };
      setDiagnostics((prev) => [entry, ...prev].slice(0, 40));
      if (level === 'error') {
        console.warn(`[Vespera:${category}] ${message}`);
      }
    },
    []
  );

  const initYouTubePlayer = useCallback(() => {
    if (typeof window === 'undefined' || !window.YT || !window.YT.Player || ytPlayerRef.current) return;
    const hostEl = document.getElementById('vespera-yt-iframe');
    if (!hostEl) return;

    try {
      const player = new window.YT.Player('vespera-yt-iframe', {
        height: '1',
        width: '1',
        playerVars: {
          playsinline: 1,
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        },
        events: {
          onReady: () => {
            isYtReadyRef.current = true;
            if (pendingYtTrackRef.current) {
              const { videoId, resumeSeconds, trackId } = pendingYtTrackRef.current;
              pendingYtTrackRef.current = null;
              loadedTrackIdRef.current = trackId;
              try {
                player.loadVideoById({ videoId, startSeconds: resumeSeconds || 0 });
                player.setVolume(
                  Math.round((playbackRef.current.isMuted ? 0 : playbackRef.current.volume) * 100)
                );
              } catch (err) {
                console.warn('[Vespera:YouTube] loadVideoById error', err);
              }
            }
          },
          onStateChange: (event: { data: number }) => {
            if (activeEngineRef.current !== 'youtube_player') return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;

            if (event.data === YTState.PLAYING) {
              const dur = player.getDuration() || 0;
              const rawTime = player.getCurrentTime();
              const guard = ytSeekGuardRef.current;
              const guardActive = guard && performance.now() < guard.untilPerf;
              const syncedTime =
                guardActive && typeof rawTime === 'number' && Math.abs(rawTime - guard.targetTime) > 1.5
                  ? guard.targetTime
                  : typeof rawTime === 'number' && Number.isFinite(rawTime)
                    ? rawTime
                    : undefined;

              const activeTrackId = playbackRef.current.currentTrackId;
              const activeTrack = activeTrackId ? tracksByIdRef.current[activeTrackId] : null;
              if (
                activeTrack &&
                activeTrack.source === 'youtube' &&
                dur > 15 &&
                !ytDurationRefetchTrackIdsRef.current.has(activeTrack.id)
              ) {
                const catalogDur = activeTrack.durationSeconds ?? 0;
                if (catalogDur <= 0 || Math.abs(dur - catalogDur) >= 3) {
                  ytDurationRefetchTrackIdsRef.current.add(activeTrack.id);
                  if (!activeTrack.lyricsText || autoLyricsTrackIdsRef.current.has(activeTrack.id)) {
                    window.setTimeout(() => {
                      refreshLyricsWithDurationRef.current(activeTrack, dur);
                    }, 50);
                  }
                }
              }

              const startAtFade = settingsRef.current.soundFade !== false && fadeGainRef.current < 0.9;
              if (startAtFade) {
                const fadeInMs = resolveFadeInDurationMs({
                  fadeMode: settingsRef.current.fadeMode ?? 'auto',
                  fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
                  enabled: true,
                });
                void rampFade(1, fadeInMs);
              } else {
                fadeGainRef.current = 1;
                applyEngineVolume(1);
              }

              if (syncedTime !== undefined) {
                ytClockAnchorRef.current = {
                  baseTime: syncedTime,
                  perfAtAnchor: performance.now(),
                };
              }

              setPlayback((prev) => ({
                ...prev,
                isPlaying: true,
                isBuffering: false,
                needsUserGesture: false,
                playbackError: null,
                currentTime: syncedTime !== undefined ? syncedTime : prev.currentTime,
                duration: dur > 0 ? dur : prev.duration,
              }));
              if (syncedTime !== undefined) {
                updateClockTime(syncedTime, true);
              }
            } else if (event.data === YTState.PAUSED) {
              const rawTime = player.getCurrentTime();
              const guard = ytSeekGuardRef.current;
              const guardActive = guard && performance.now() < guard.untilPerf;
              const pausedTime =
                guardActive && typeof rawTime === 'number' && Math.abs(rawTime - guard.targetTime) > 1.5
                  ? guard.targetTime
                  : typeof rawTime === 'number' && Number.isFinite(rawTime)
                    ? rawTime
                    : undefined;
              if (pausedTime !== undefined) {
                ytClockAnchorRef.current = {
                  baseTime: pausedTime,
                  perfAtAnchor: performance.now(),
                };
              }
              setPlayback((prev) => ({
                ...prev,
                isPlaying: false,
                isBuffering: false,
                currentTime: pausedTime !== undefined ? pausedTime : prev.currentTime,
              }));
              if (pausedTime !== undefined) {
                updateClockTime(pausedTime, true);
              }
            } else if (event.data === YTState.BUFFERING) {
              ytClockAnchorRef.current = {
                baseTime: currentTimeRef.current,
                perfAtAnchor: performance.now(),
              };
              setPlayback((prev) => (prev.isBuffering ? prev : { ...prev, isBuffering: true }));
            } else if (event.data === YTState.ENDED) {
              const cid = playbackRef.current.currentTrackId;
              if (cid && endedHandledForTrackIdRef.current === cid) {
                return;
              }
              if (cid) endedHandledForTrackIdRef.current = cid;
              handleTrackEndedRef.current();
            }
          },
          onError: (event: { data: number }) => {
            if (activeEngineRef.current !== 'youtube_player') return;
            const code = event.data;
            const currentId = playbackRef.current.currentTrackId;
            const activeTrack = currentId ? tracksByIdRef.current[currentId] : null;

            const tryLoadNextAlternate = async () => {
              if (!activeTrack || activeTrack.source !== 'youtube') return false;
              if (triedYtIdsRef.current.size >= 4) return false;

              let nextId = ytAlternateQueueRef.current.shift();
              if (!nextId) {
                const reqId = ++ytFallbackReqIdRef.current;
                const q = `${activeTrack.title} ${activeTrack.artist || ''}`.trim();
                const candidates = await fetchYouTubeAlternates(
                  q,
                  Array.from(triedYtIdsRef.current)
                );
                if (
                  reqId !== ytFallbackReqIdRef.current ||
                  playbackRef.current.currentTrackId !== activeTrack.id ||
                  activeEngineRef.current !== 'youtube_player'
                ) {
                  return true; // Superseded by another track
                }
                const fresh = candidates.filter((id) => !triedYtIdsRef.current.has(id));
                if (fresh.length === 0) return false;
                nextId = fresh[0];
                ytAlternateQueueRef.current = fresh.slice(1);
              }

              if (!nextId || !ytPlayerRef.current) return false;
              triedYtIdsRef.current.add(nextId);
              setPlayback((prev) => ({
                ...prev,
                isBuffering: true,
                playbackError: null,
              }));
              try {
                ytPlayerRef.current.loadVideoById({
                  videoId: nextId,
                  startSeconds: playbackRef.current.currentTime || 0,
                });
                return true;
              } catch {
                return false;
              }
            };

            if ((code === 101 || code === 150) && activeTrack && triedYtIdsRef.current.size < 4) {
              setPlayback((prev) => ({
                ...prev,
                isBuffering: true,
                playbackError: null,
              }));
              void tryLoadNextAlternate().then((handled) => {
                if (handled) return;
                if (
                  playbackRef.current.currentTrackId !== activeTrack.id ||
                  activeEngineRef.current !== 'youtube_player'
                ) {
                  return;
                }
                const msg = 'This video cannot be embedded. Play next song or open on YouTube.';
                recordDiagnostic('playback', 'error', msg);
                setPlayback((prev) => ({
                  ...prev,
                  isPlaying: false,
                  isBuffering: false,
                  playbackError: msg,
                }));
              });
              return;
            }

            let msg = 'YouTube playback error.';
            if (code === 101 || code === 150) {
              msg = 'This video cannot be embedded. Play next song or open on YouTube.';
            } else if (code === 100) {
              msg = 'Track not found or removed from YouTube.';
            }
            recordDiagnostic('playback', 'error', msg);
            setPlayback((prev) => ({
              ...prev,
              isPlaying: false,
              isBuffering: false,
              playbackError: msg,
            }));
          },
        },
      });
      ytPlayerRef.current = player;
    } catch (err) {
      console.warn('[Vespera:YouTube] init error', err);
    }
  }, [recordDiagnostic]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.YT && window.YT.Player) {
      initYouTubePlayer();
    } else {
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevReady) prevReady();
        initYouTubePlayer();
      };

      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
    }
  }, [initYouTubePlayer]);

  useEffect(() => {
    if (activeEngineRef.current !== 'youtube_player' || !playback.isPlaying || playback.isBuffering) {
      return;
    }

    let rafId = 0;
    let lastUiUpdate = 0;
    const guardAtStart = ytSeekGuardRef.current;
    const guardStartActive = Boolean(guardAtStart && performance.now() < guardAtStart.untilPerf);
    const initialRaw = ytPlayerRef.current?.getCurrentTime();
    let lastRawYt =
      typeof initialRaw === 'number' && Number.isFinite(initialRaw)
        ? initialRaw
        : currentTimeRef.current;
    let lastAnchorClock = guardStartActive
      ? guardAtStart!.targetTime
      : Math.max(0, lastRawYt || currentTimeRef.current);
    let lastAnchorPerf = performance.now();
    ytClockAnchorRef.current = { baseTime: lastAnchorClock, perfAtAnchor: lastAnchorPerf };

    const pollInterval = window.setInterval(() => {
      if (activeEngineRef.current !== 'youtube_player' || !ytPlayerRef.current) return;
      try {
        const ytTime = ytPlayerRef.current.getCurrentTime();
        if (typeof ytTime === 'number' && Number.isFinite(ytTime)) {
          const nowPerf = performance.now();
          const guard = ytSeekGuardRef.current;
          if (guard && nowPerf < guard.untilPerf) {
            if (Math.abs(ytTime - guard.targetTime) <= 1.2) {
              ytSeekGuardRef.current = null;
              lastRawYt = ytTime;
              lastAnchorClock = ytTime;
              lastAnchorPerf = nowPerf;
              ytClockAnchorRef.current = { baseTime: ytTime, perfAtAnchor: nowPerf };
            }
            return;
          }
          if (Math.abs(ytTime - lastRawYt) > 0.004) {
            lastRawYt = ytTime;
            lastAnchorClock = ytTime;
            lastAnchorPerf = nowPerf;
            ytClockAnchorRef.current = { baseTime: ytTime, perfAtAnchor: nowPerf };
          }
        }
      } catch {
        // ignore
      }
    }, 120);

    const tick = (now: number) => {
      if (activeEngineRef.current !== 'youtube_player') return;
      if (now - lastUiUpdate >= 140) {
        lastUiUpdate = now;
        const guard = ytSeekGuardRef.current;
        const baseClock =
          guard && now < guard.untilPerf ? guard.targetTime : lastAnchorClock;
        const elapsedSec = Math.min(0.45, Math.max(0, (now - lastAnchorPerf) / 1000));
        const estimated = baseClock + elapsedSec;
        const dur = ytPlayerRef.current?.getDuration() || 0;
        const clampedTime = dur > 0 ? Math.min(dur, estimated) : estimated;

        if (fadeRafRef.current === null && dur > 15) {
          const outroSecs = resolveOutroFadeSeconds({
            duration: dur,
            fadeMode: settingsRef.current.fadeMode ?? 'auto',
            fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
            enabled: settingsRef.current.soundFade !== false,
          });
          const outroGain = computeOutroFadeGain({
            currentTime: clampedTime,
            duration: dur,
            outroFadeSeconds: outroSecs,
            enabled: settingsRef.current.soundFade !== false,
          });
          if (Math.abs(outroGain - fadeGainRef.current) >= 0.02) {
            fadeGainRef.current = outroGain;
            applyEngineVolume(outroGain);
          }

          maybePrefetchSimilarRef.current(clampedTime, dur);

          const remaining = dur - clampedTime;
          const activeId = playbackRef.current.currentTrackId;
          if (
            outroSecs > 0 &&
            remaining <= 0.35 &&
            remaining > 0 &&
            activeId &&
            playbackRef.current.repeatMode !== 'one' &&
            autoFadeSwitchedTrackIdRef.current !== activeId &&
            endedHandledForTrackIdRef.current !== activeId
          ) {
            const hasNextQueued =
              getNextQueueIndex({
                queueLength: playbackRef.current.queueTrackIds.length,
                currentIndex: playbackRef.current.queueIndex,
                repeatMode: playbackRef.current.repeatMode,
                shuffle: playbackRef.current.shuffle,
                fromTrackEnd: true,
                forwardOnlyOnOff: settingsRef.current.autoplayNext,
              }) !== null;
            const hasAutoplayRadio =
              isOnlineRef.current &&
              shouldAutoplaySimilarOnTrackEnd({
                autoplayNext: settingsRef.current.autoplayNext,
                repeatMode: playbackRef.current.repeatMode,
                queueTrackIds: playbackRef.current.queueTrackIds,
                queueIndex: playbackRef.current.queueIndex,
                shuffle: playbackRef.current.shuffle,
                isRadioActive: radioSessionActiveRef.current,
              });
            if (hasNextQueued || hasAutoplayRadio) {
              autoFadeSwitchedTrackIdRef.current = activeId;
              endedHandledForTrackIdRef.current = activeId;
              handleTrackEndedRef.current();
            }
          }
        }

        updateClockTime(clampedTime);
        if (dur > 0 && Math.abs(dur - playbackRef.current.duration) >= 0.5) {
          setPlayback((prev) => (Math.abs(dur - prev.duration) >= 0.5 ? { ...prev, duration: dur } : prev));
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearInterval(pollInterval);
      window.cancelAnimationFrame(rafId);
    };
  }, [playback.isPlaying, playback.isBuffering, playback.currentTrackId, applyEngineVolume, updateClockTime]);

  const showToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshStorageDiagnostics = useCallback(async () => {
    try {
      const diag = await getStorageDiagnostics();
      setStorageDiagnostics(diag);
    } catch {
      // Ignore storage estimate failure
    }
  }, []);

  // Theme class synchronization
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const loadedArtworkKeysRef = useRef<Set<string>>(new Set());

  // Artwork blob Object URL loader
  useEffect(() => {
    let cancelled = false;
    const neededKeys: string[] = [];
    for (const t of tracks) {
      if (t.artworkBlobKey && !loadedArtworkKeysRef.current.has(t.artworkBlobKey)) {
        neededKeys.push(t.artworkBlobKey);
      }
    }
    if (neededKeys.length === 0) return;

    const loadMissingArtwork = async () => {
      const updates: Record<string, string> = {};
      for (const key of neededKeys) {
        loadedArtworkKeysRef.current.add(key);
        try {
          const rec = await getArtworkBlob(key);
          if (rec && rec.blob && !cancelled) {
            updates[key] = URL.createObjectURL(rec.blob);
          }
        } catch {
          // Ignore individual artwork read errors
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setArtworkObjectUrls((prev) => ({ ...prev, ...updates }));
      }
    };

    void loadMissingArtwork();
    return () => {
      cancelled = true;
    };
  }, [tracks]);

  // Custom background wallpaper Object URL loader
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    const key = settings.customBackgroundBlobKey;

    if (!key) {
      setCustomBackgroundUrl(null);
      return;
    }

    void (async () => {
      try {
        const rec = await getArtworkBlob(key);
        if (rec && rec.blob && !cancelled) {
          objectUrl = URL.createObjectURL(rec.blob);
          setCustomBackgroundUrl(objectUrl);
        } else if (!cancelled) {
          setCustomBackgroundUrl(null);
        }
      } catch {
        if (!cancelled) setCustomBackgroundUrl(null);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [settings.customBackgroundBlobKey]);

  // Hydrate IndexedDB on boot
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const [loadedTracks, loadedPlaylists, loadedHistory, loadedDownloads, loadedSettings, session] =
          await Promise.all([
            getAllTracks(),
            getAllPlaylists(),
            getAllPlayHistory(),
            getAllDownloads(),
            getSettings(),
            getPlaybackSession(),
          ]);

        // Verify local offline tracks actually still have readable blobs
        const verifiedTracks = await Promise.all(
          loadedTracks.map(async (track) => {
            if (track.localBlobKey) {
              const check = await verifyAudioBlob(track.localBlobKey);
              if (!check.valid && track.isOfflineAvailable) {
                const repaired: Track = {
                  ...track,
                  isOfflineAvailable: false,
                  localBlobKey: null,
                  updatedAt: Date.now(),
                };
                await saveTrack(repaired);
                return repaired;
              }
            }
            return track;
          })
        );

        if (cancelled) return;

        const histMap: Record<string, PlayHistoryEntry> = {};
        for (const entry of loadedHistory) histMap[entry.trackId] = entry;

        const dlMap: Record<string, DownloadState> = {};
        for (const dl of loadedDownloads) {
          // If an in-progress download was interrupted by reload, surface as failed so user can retry
          if (dl.status === 'downloading' || dl.status === 'verifying' || dl.status === 'queued') {
            dlMap[dl.trackId] = {
              ...dl,
              status: 'failed',
              error: 'Interrupted when app closed. Tap Retry to resume.',
            };
          } else {
            dlMap[dl.trackId] = dl;
          }
        }

        setTracks(verifiedTracks.sort((a, b) => b.createdAt - a.createdAt));
        setPlaylists(loadedPlaylists.sort((a, b) => a.createdAt - b.createdAt));
        setHistoryMap(histMap);
        setDownloadsMap(dlMap);
        setSettings(loadedSettings);

        const trackIdSet = new Set(verifiedTracks.map((t) => t.id));
        if (session) {
          const validQueue = session.queueTrackIds.filter((id) => trackIdSet.has(id));
          const validCurrent =
            session.currentTrackId && trackIdSet.has(session.currentTrackId)
              ? session.currentTrackId
              : null;
          const validIndex = validCurrent ? validQueue.indexOf(validCurrent) : -1;
          const restoredTime =
            loadedSettings.resumePositionOnLoad && validCurrent ? session.currentTime : 0;

          if (validCurrent && restoredTime > 0) {
            pendingResumeTimeRef.current = restoredTime;
          }

          updateClockTime(restoredTime, true);
          setPlayback((prev) => ({
            ...prev,
            currentTrackId: validCurrent,
            currentTime: restoredTime,
            duration: validCurrent
              ? verifiedTracks.find((t) => t.id === validCurrent)?.durationSeconds ?? 0
              : 0,
            volume: session.volume ?? loadedSettings.defaultVolume,
            isMuted: session.isMuted ?? false,
            shuffle: session.shuffle ?? false,
            repeatMode: session.repeatMode ?? 'off',
            queueTrackIds: validQueue,
            queueIndex: validIndex,
            isPlaying: false,
            needsUserGesture: Boolean(validCurrent),
          }));
        } else {
          updateClockTime(0, true);
          setPlayback((prev) => ({
            ...prev,
            volume: loadedSettings.defaultVolume,
          }));
        }

        await refreshStorageDiagnostics();
        setIsHydrated(true);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Could not open local browser storage.'
          );
          setIsHydrated(true);
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [refreshStorageDiagnostics]);

  // Load Spotify status when online
  const refreshSpotifyStatus = useCallback(
    async (tokenOverride?: string | null) => {
      if (!isOnlineRef.current) return;
      try {
        const st = await fetchSpotifyStatus(tokenOverride !== undefined ? tokenOverride : spotifySessionToken);
        setSpotifyStatus(st);
      } catch {
        // Ignore offline/network probe errors
      }
    },
    [spotifySessionToken]
  );

  useEffect(() => {
    if (isOnline) {
      void refreshSpotifyStatus();
      void fetchCatalogStatus()
        .then((status) => setCatalogStatus(status))
        .catch(() => {});
    }
  }, [isOnline, refreshSpotifyStatus]);

  // Listen for Spotify OAuth popup postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      if (event.data?.type === 'SPOTIFY_OAUTH_SUCCESS' && typeof event.data.sessionToken === 'string') {
        const token = event.data.sessionToken;
        setSpotifySessionToken(token);
        void refreshSpotifyStatus(token);
        showToast({
          kind: 'success',
          title: 'Spotify connected',
          description: 'Your authorized Spotify account is now linked.',
        });
      } else if (event.data?.type === 'SPOTIFY_OAUTH_ERROR') {
        showToast({
          kind: 'error',
          title: 'Spotify connection failed',
          description: event.data.error || 'Could not complete authorization.',
        });
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refreshSpotifyStatus, showToast]);

  // Persist playback session on discrete state changes & periodically while playing
  useEffect(() => {
    if (!isHydrated) return;
    const persistNow = () => {
      const state = playbackRef.current;
      void savePlaybackSession({
        id: 'playback_session',
        currentTrackId: state.currentTrackId,
        currentTime: currentTimeRef.current,
        volume: state.volume,
        isMuted: state.isMuted,
        shuffle: state.shuffle,
        repeatMode: state.repeatMode,
        queueTrackIds: state.queueTrackIds,
        queueIndex: state.queueIndex,
        updatedAt: Date.now(),
      }).catch(() => {});
    };

    const timer = window.setTimeout(persistNow, 350);
    const interval = playback.isPlaying ? window.setInterval(persistNow, 3000) : null;
    return () => {
      window.clearTimeout(timer);
      if (interval !== null) window.clearInterval(interval);
    };
  }, [
    isHydrated,
    playback.isPlaying,
    playback.currentTrackId,
    playback.volume,
    playback.isMuted,
    playback.shuffle,
    playback.repeatMode,
    playback.queueTrackIds,
    playback.queueIndex,
  ]);

  const recordPlayHistory = useCallback((trackId: string, positionSeconds: number) => {
    setHistoryMap((prev) => {
      const existing = prev[trackId];
      const next: PlayHistoryEntry = {
        trackId,
        lastPlayedAt: Date.now(),
        playCount: (existing?.playCount ?? 0) + 1,
        lastPositionSeconds: positionSeconds,
      };
      void savePlayHistory(next).catch(() => {});
      return { ...prev, [trackId]: next };
    });
  }, []);

  const revokeActiveObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  // Load and play a specific track via the central audio engine
  const startTrackInternal = useCallback(
    async (track: Track, resumeSeconds?: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      const seq = ++transitionSeqRef.current;
      const shouldFade = settingsRef.current.soundFade !== false;
      autoFadeSwitchedTrackIdRef.current = null;
      endedHandledForTrackIdRef.current = null;

      if (
        playbackRef.current.isPlaying &&
        loadedTrackIdRef.current &&
        loadedTrackIdRef.current !== track.id &&
        shouldFade &&
        fadeGainRef.current > 0.25
      ) {
        await rampFade(0.02, 260);
        if (seq !== transitionSeqRef.current) return;
      }

      // Stop Spotify SDK if switching away to local/URL audio
      if (track.source !== 'spotify' && spotifyPlayerRef.current && activeEngineRef.current === 'spotify_sdk') {
        try {
          await spotifyPlayerRef.current.pause();
        } catch {
          // ignore
        }
      }

      // Stop YouTube player if switching away
      if (track.source !== 'youtube' && ytPlayerRef.current && activeEngineRef.current === 'youtube_player') {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }

      fadeGainRef.current = shouldFade ? 0.08 : 1;

      if (track.source === 'youtube') {
        if (!isOnlineRef.current) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            playbackError: 'YouTube streaming requires an active network connection.',
          }));
          return;
        }

        if (audio) {
          audio.pause();
        }
        if (spotifyPlayerRef.current && activeEngineRef.current === 'spotify_sdk') {
          void spotifyPlayerRef.current.pause().catch(() => {});
        }

        activeEngineRef.current = 'youtube_player';
        setPlayback((prev) => ({
          ...prev,
          isBuffering: true,
          playbackError: null,
          needsUserGesture: false,
        }));

        const videoId = track.providerTrackId;
        if (!videoId) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            playbackError: 'No video identifier found for this YouTube track.',
          }));
          return;
        }

        ytFallbackReqIdRef.current += 1;
        triedYtIdsRef.current = new Set([videoId]);
        ytAlternateQueueRef.current = [];

        if (isYtReadyRef.current && ytPlayerRef.current) {
          try {
            loadedTrackIdRef.current = track.id;
            applyEngineVolume(fadeGainRef.current);
            ytPlayerRef.current.loadVideoById({ videoId, startSeconds: resumeSeconds || 0 });
            recordPlayHistory(track.id, resumeSeconds ?? 0);
          } catch (err) {
            setPlayback((prev) => ({
              ...prev,
              isPlaying: false,
              isBuffering: false,
              playbackError: err instanceof Error ? err.message : 'Unable to play YouTube track.',
            }));
          }
        } else {
          pendingYtTrackRef.current = { videoId, resumeSeconds, trackId: track.id };
          initYouTubePlayer();
        }
        return;
      }

      if (track.source === 'spotify') {
        // Only play via official Spotify Web Playback SDK when Premium + connected + online
        if (!isOnlineRef.current) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            playbackError: 'Spotify streaming requires an active network connection.',
          }));
          return;
        }
        if (!spotifyStatus.connected || !spotifyStatus.canStreamInBrowser || !spotifyDeviceIdRef.current) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            playbackError:
              spotifyStatus.reason ||
              'In-browser Spotify playback requires an active Spotify Premium connection. Use "Open in Spotify" instead.',
          }));
          return;
        }

        try {
          activeEngineRef.current = 'spotify_sdk';
          audio.pause();
          applyEngineVolume(fadeGainRef.current);
          setPlayback((prev) => ({
            ...prev,
            isBuffering: true,
            playbackError: null,
            needsUserGesture: false,
          }));
          const token = await fetchSpotifyPlaybackToken(spotifySessionToken);
          const playRes = await fetch(
            `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(spotifyDeviceIdRef.current)}`,
            {
              method: 'PUT',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                uris: [`spotify:track:${track.providerTrackId}`],
                position_ms: resumeSeconds ? Math.round(resumeSeconds * 1000) : 0,
              }),
            }
          );
          if (!playRes.ok) {
            throw new Error(`Spotify playback could not start (${playRes.status}).`);
          }
          loadedTrackIdRef.current = track.id;
          void rampFade(
            1,
            resolveFadeInDurationMs({
              fadeMode: settingsRef.current.fadeMode ?? 'auto',
              fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
              enabled: settingsRef.current.soundFade !== false,
            })
          );
          recordPlayHistory(track.id, resumeSeconds ?? 0);
        } catch (err) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            playbackError:
              err instanceof Error
                ? err.message
                : 'Spotify playback unavailable. Open in Spotify instead.',
          }));
        }
        return;
      }

      activeEngineRef.current = 'html_audio';
      setPlayback((prev) => ({
        ...prev,
        isBuffering: true,
        playbackError: null,
        needsUserGesture: false,
      }));

      try {
        let srcUrl: string | null = null;
        if (track.localBlobKey) {
          const blobRecord = await getAudioBlob(track.localBlobKey);
          if (!blobRecord || !blobRecord.blob) {
            throw new Error('Offline audio file could not be read from browser storage.');
          }
          revokeActiveObjectUrl();
          srcUrl = URL.createObjectURL(blobRecord.blob);
          activeObjectUrlRef.current = srcUrl;
        } else if (track.remoteUrl) {
          if (!isOnlineRef.current) {
            throw new Error('This track is online-only and has not been saved offline.');
          }
          srcUrl = track.remoteUrl;
        } else {
          throw new Error('No playable audio source is attached to this track.');
        }

        if (seq !== transitionSeqRef.current) return;

        if (audio.src !== srcUrl) {
          audio.src = srcUrl;
          audio.load();
        }

        loadedTrackIdRef.current = track.id;
        applyEngineVolume(fadeGainRef.current);

        if (typeof resumeSeconds === 'number' && resumeSeconds > 0) {
          pendingResumeTimeRef.current = resumeSeconds;
        } else {
          pendingResumeTimeRef.current = null;
        }

        await audio.play();

        if (seq !== transitionSeqRef.current) return;

        if (pendingResumeTimeRef.current !== null && Number.isFinite(audio.duration)) {
          audio.currentTime = Math.min(pendingResumeTimeRef.current, audio.duration);
          pendingResumeTimeRef.current = null;
        }

        void rampFade(
          1,
          resolveFadeInDurationMs({
            fadeMode: settingsRef.current.fadeMode ?? 'auto',
            fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
            enabled: settingsRef.current.soundFade !== false,
          })
        );

        setPlayback((prev) => ({
          ...prev,
          isPlaying: true,
          isBuffering: false,
          needsUserGesture: false,
          playbackError: null,
        }));
        recordPlayHistory(track.id, audio.currentTime || 0);
      } catch (err) {
        const name = (err as Error)?.name;
        if (name === 'NotAllowedError') {
          fadeGainRef.current = 1;
          applyEngineVolume(1);
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            needsUserGesture: true,
            playbackError: null,
          }));
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Audio playback failed. The file format may be unsupported or corrupted.';
        fadeGainRef.current = 1;
        applyEngineVolume(1);
        setPlayback((prev) => ({
          ...prev,
          isPlaying: false,
          isBuffering: false,
          playbackError: message,
        }));
      }
    },
    [
      applyEngineVolume,
      initYouTubePlayer,
      rampFade,
      recordPlayHistory,
      revokeActiveObjectUrl,
      spotifySessionToken,
      spotifyStatus,
    ]
  );

  // Ref for advancing on track end without stale closures
  const handleTrackEndedRef = useRef<() => void>(() => {});

  // Mount persistent single HTMLAudioElement once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const computeBufferedPercent = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      if (!dur || audio.buffered.length === 0) return 0;
      try {
        const end = audio.buffered.end(audio.buffered.length - 1);
        return Math.min(100, Math.max(0, (end / dur) * 100));
      } catch {
        return 0;
      }
    };

    const onLoadedMetadata = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (pendingResumeTimeRef.current !== null && dur > 0) {
        audio.currentTime = Math.min(pendingResumeTimeRef.current, dur);
        pendingResumeTimeRef.current = null;
        updateClockTime(audio.currentTime, true);
      }
      const buf = computeBufferedPercent();
      setPlayback((prev) => {
        const nextDur = dur || prev.duration;
        if (Math.abs(prev.duration - nextDur) < 0.25 && Math.abs(prev.bufferedPercent - buf) < 1) {
          return prev;
        }
        return {
          ...prev,
          duration: nextDur,
          bufferedPercent: buf,
        };
      });
    };

    const onProgress = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const bufferedPercent = computeBufferedPercent();
      setPlayback((prev) =>
        Math.abs(prev.bufferedPercent - bufferedPercent) < 2 ? prev : { ...prev, bufferedPercent }
      );
    };

    const onTimeUpdate = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const cur = audio.currentTime || 0;
      updateClockTime(cur);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const buf = computeBufferedPercent();
      if (
        (dur > 0 && Math.abs(dur - playbackRef.current.duration) >= 0.5) ||
        Math.abs(buf - playbackRef.current.bufferedPercent) >= 2
      ) {
        setPlayback((prev) => ({
          ...prev,
          duration: dur > 0 ? dur : prev.duration,
          bufferedPercent: buf,
        }));
      }
    };

    const onWaiting = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      setPlayback((prev) => (prev.isBuffering ? prev : { ...prev, isBuffering: true }));
    };

    const onPlaying = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      setPlayback((prev) =>
        prev.isPlaying && !prev.isBuffering && !prev.needsUserGesture && !prev.playbackError
          ? prev
          : {
              ...prev,
              isPlaying: true,
              isBuffering: false,
              needsUserGesture: false,
              playbackError: null,
            }
      );
    };

    const onPause = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const cur = audio.currentTime || 0;
      updateClockTime(cur, true);
      setPlayback((prev) => ({ ...prev, isPlaying: false, isBuffering: false, currentTime: cur }));
    };

    const onEnded = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const cid = playbackRef.current.currentTrackId;
      if (cid && endedHandledForTrackIdRef.current === cid) {
        return;
      }
      if (cid) endedHandledForTrackIdRef.current = cid;
      handleTrackEndedRef.current();
    };

    const onError = () => {
      if (activeEngineRef.current !== 'html_audio') return;
      const mediaErr = audio.error;
      let msg = 'Audio playback error.';
      if (mediaErr?.code === MediaError.MEDIA_ERR_DECODE) {
        msg = 'Audio file could not be decoded. It may be corrupted or unsupported.';
      } else if (mediaErr?.code === MediaError.MEDIA_ERR_NETWORK) {
        msg = 'Network error interrupted audio playback.';
      } else if (mediaErr?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
        msg = 'This browser cannot play this audio format.';
      }
      recordDiagnostic('playback', 'error', msg);
      setPlayback((prev) => ({
        ...prev,
        isPlaying: false,
        isBuffering: false,
        playbackError: msg,
      }));
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('progress', onProgress);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('progress', onProgress);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      revokeActiveObjectUrl();
    };
  }, [revokeActiveObjectUrl, recordDiagnostic]);

  // Smooth ~125ms clock sync for HTMLAudioElement while playing (updates lightweight PlaybackTimeContext only)
  useEffect(() => {
    if (activeEngineRef.current !== 'html_audio' || !playback.isPlaying || playback.isBuffering) {
      return;
    }
    let rafId = 0;
    let lastTick = 0;
    const tick = (now: number) => {
      if (activeEngineRef.current !== 'html_audio' || !audioRef.current) return;
      const audio = audioRef.current;
      if (!audio.paused && now - lastTick >= 125) {
        lastTick = now;
        const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;

        if (fadeRafRef.current === null && dur > 15) {
          const outroSecs = resolveOutroFadeSeconds({
            duration: dur,
            fadeMode: settingsRef.current.fadeMode ?? 'auto',
            fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
            enabled: settingsRef.current.soundFade !== false,
          });
          const outroGain = computeOutroFadeGain({
            currentTime: cur,
            duration: dur,
            outroFadeSeconds: outroSecs,
            enabled: settingsRef.current.soundFade !== false,
          });
          if (Math.abs(outroGain - fadeGainRef.current) >= 0.02) {
            fadeGainRef.current = outroGain;
            applyEngineVolume(outroGain);
          }

          maybePrefetchSimilarRef.current(cur, dur);

          const remaining = dur - cur;
          const activeId = playbackRef.current.currentTrackId;
          if (
            outroSecs > 0 &&
            remaining <= 0.35 &&
            remaining > 0 &&
            activeId &&
            playbackRef.current.repeatMode !== 'one' &&
            autoFadeSwitchedTrackIdRef.current !== activeId &&
            endedHandledForTrackIdRef.current !== activeId
          ) {
            const hasNextQueued =
              getNextQueueIndex({
                queueLength: playbackRef.current.queueTrackIds.length,
                currentIndex: playbackRef.current.queueIndex,
                repeatMode: playbackRef.current.repeatMode,
                shuffle: playbackRef.current.shuffle,
                fromTrackEnd: true,
                forwardOnlyOnOff: settingsRef.current.autoplayNext,
              }) !== null;
            const hasAutoplayRadio =
              isOnlineRef.current &&
              shouldAutoplaySimilarOnTrackEnd({
                autoplayNext: settingsRef.current.autoplayNext,
                repeatMode: playbackRef.current.repeatMode,
                queueTrackIds: playbackRef.current.queueTrackIds,
                queueIndex: playbackRef.current.queueIndex,
                shuffle: playbackRef.current.shuffle,
                isRadioActive: radioSessionActiveRef.current,
              });
            if (hasNextQueued || hasAutoplayRadio) {
              autoFadeSwitchedTrackIdRef.current = activeId;
              endedHandledForTrackIdRef.current = activeId;
              handleTrackEndedRef.current();
            }
          }
        }

        updateClockTime(cur);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playback.isPlaying, playback.isBuffering, applyEngineVolume, updateClockTime]);

  // Official Spotify Web Playback SDK initialization (ONLY when connected & Premium)
  useEffect(() => {
    if (!spotifyStatus.connected || !spotifyStatus.canStreamInBrowser || !isOnline) {
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
        spotifyPlayerRef.current = null;
        spotifyDeviceIdRef.current = null;
      }
      return;
    }

    let disposed = false;

    const initPlayer = () => {
      if (disposed || !window.Spotify || spotifyPlayerRef.current) return;
      const player = new window.Spotify.Player({
        name: 'coremu Web Player',
        getOAuthToken: (cb) => {
          void fetchSpotifyPlaybackToken(spotifySessionToken)
            .then((t) => cb(t))
            .catch(() => {});
        },
        volume: playbackRef.current.volume,
      });

      player.addListener('ready', (payload: unknown) => {
        const data = payload as { device_id?: string };
        if (data?.device_id) {
          spotifyDeviceIdRef.current = data.device_id;
        }
      });

      player.addListener('player_state_changed', (payload: unknown) => {
        if (activeEngineRef.current !== 'spotify_sdk') return;
        const st = payload as {
          paused?: boolean;
          position?: number;
          duration?: number;
        } | null;
        if (!st) return;
        setPlayback((prev) => ({
          ...prev,
          isPlaying: !st.paused,
          isBuffering: false,
          currentTime: (st.position ?? 0) / 1000,
          duration: (st.duration ?? 0) / 1000 || prev.duration,
        }));
      });

      player.addListener('initialization_error', () => {
        showToast({
          kind: 'warning',
          title: 'Spotify Web Playback unavailable',
          description: 'This browser could not initialize Spotify playback. You can open tracks in Spotify directly.',
        });
      });

      void player.connect();
      spotifyPlayerRef.current = player;
    };

    if (window.Spotify) {
      initPlayer();
    } else {
      window.onSpotifyWebPlaybackSDKReady = initPlayer;
      if (!document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]')) {
        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      disposed = true;
    };
  }, [spotifyStatus.connected, spotifyStatus.canStreamInBrowser, isOnline, spotifySessionToken, showToast]);

  const playTrack = useCallback(
    async (track: Track, queueIds?: string[], queueIndex?: number) => {
      const nextQueue = queueIds ?? (playbackRef.current.queueTrackIds.length > 0
        ? playbackRef.current.queueTrackIds
        : [track.id]);
      let nextIdx = queueIndex ?? nextQueue.indexOf(track.id);
      let finalQueue = nextQueue;
      if (nextIdx === -1) {
        finalQueue = [track.id, ...nextQueue];
        nextIdx = 0;
      }

      radioSessionActiveRef.current = false;
      prefetchedSimilarRef.current = null;
      recentAutoTrackIdsRef.current = [
        ...recentAutoTrackIdsRef.current.filter((id) => id !== track.id),
        track.id,
      ].slice(-24);

      updateClockTime(0, true);
      const nextPatch = {
        currentTrackId: track.id,
        queueTrackIds: finalQueue,
        queueIndex: nextIdx,
        currentTime: 0,
        duration: track.durationSeconds ?? 0,
        bufferedPercent: 0,
        playbackError: null,
      };
      playbackRef.current = { ...playbackRef.current, ...nextPatch };
      setPlayback((prev) => ({
        ...prev,
        ...nextPatch,
      }));

      await startTrackInternal(track, 0);

      if (
        finalQueue.length === 1 &&
        settingsRef.current.autoplayNext &&
        playbackRef.current.repeatMode === 'off' &&
        isOnlineRef.current
      ) {
        void ensureSimilarQueueFilledRef.current(track, 'initial');
      }
    },
    [startTrackInternal, updateClockTime]
  );

  const playQueueItem = useCallback(
    async (index: number) => {
      const state = playbackRef.current;
      if (index < 0 || index >= state.queueTrackIds.length) return;
      const trackId = state.queueTrackIds[index];
      const track = tracksByIdRef.current[trackId];
      if (!track) return;

      updateClockTime(0, true);
      const itemPatch = {
        currentTrackId: track.id,
        queueIndex: index,
        currentTime: 0,
        duration: track.durationSeconds ?? 0,
        bufferedPercent: 0,
        playbackError: null,
      };
      playbackRef.current = { ...playbackRef.current, ...itemPatch };
      setPlayback((prev) => ({
        ...prev,
        ...itemPatch,
      }));
      await startTrackInternal(track, 0);
    },
    [startTrackInternal, updateClockTime]
  );

  const getLivePlaybackTime = useCallback((): number => {
    const state = playbackRef.current;
    if (activeEngineRef.current === 'html_audio' && audioRef.current) {
      const t = audioRef.current.currentTime;
      if (Number.isFinite(t) && t >= 0) return t;
    }
    if (activeEngineRef.current === 'youtube_player') {
      const now = performance.now();
      const guard = ytSeekGuardRef.current;
      if (guard && now < guard.untilPerf) {
        return guard.targetTime;
      }
      if (!state.isPlaying || state.isBuffering) {
        return currentTimeRef.current;
      }
      const anchor = ytClockAnchorRef.current;
      if (anchor.perfAtAnchor > 0) {
        const elapsed = Math.min(0.65, Math.max(0, (now - anchor.perfAtAnchor) / 1000));
        const est = anchor.baseTime + elapsed;
        return state.duration > 0 ? Math.min(state.duration, est) : est;
      }
    }
    return currentTimeRef.current;
  }, []);

  const seek = useCallback(async (seconds: number) => {
    const clamped = Math.max(0, seconds);
    updateClockTime(clamped, true);
    if (activeEngineRef.current === 'youtube_player' && ytPlayerRef.current) {
      ytSeekGuardRef.current = {
        untilPerf: performance.now() + 750,
        targetTime: clamped,
      };
      ytClockAnchorRef.current = {
        baseTime: clamped,
        perfAtAnchor: performance.now(),
      };
      try {
        ytPlayerRef.current.seekTo(clamped, true);
      } catch {
        // ignore
      }
      setPlayback((prev) => ({ ...prev, currentTime: clamped }));
      return;
    }
    if (activeEngineRef.current === 'spotify_sdk' && spotifyPlayerRef.current) {
      await spotifyPlayerRef.current.seek(Math.round(clamped * 1000));
      setPlayback((prev) => ({ ...prev, currentTime: clamped }));
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = Math.min(clamped, audio.duration);
      audio.currentTime = target;
      updateClockTime(target, true);
      setPlayback((prev) => ({ ...prev, currentTime: target }));
    } else {
      pendingResumeTimeRef.current = clamped;
      setPlayback((prev) => ({ ...prev, currentTime: clamped }));
    }
  }, [updateClockTime]);

  const buildCatalogTrackRecord = useCallback((item: CatalogSearchResultItem): Track => {
    const existing =
      tracksByIdRef.current[`cat_${item.provider}_${item.providerTrackId}`] ||
      tracksRef.current.find(
        (t) =>
          t.providerTrackId === item.providerTrackId &&
          (t.source === 'youtube' || t.source === 'licensed_provider')
      );
    if (existing) return existing;

    const now = Date.now();
    return {
      id: createId('cat'),
      title: item.title,
      artist: item.artist,
      album: item.album,
      durationSeconds: item.durationSeconds,
      artworkUrl: item.artworkUrl,
      artworkBlobKey: null,
      source: item.provider === 'youtube' ? 'youtube' : 'licensed_provider',
      providerTrackId: item.providerTrackId,
      remoteUrl: item.audioUrl,
      externalUrl: item.externalUrl,
      localBlobKey: null,
      fileSizeBytes: null,
      mimeType: item.audioUrl ? 'audio/mpeg' : null,
      fingerprint: null,
      isOfflineAvailable: false,
      isFavorite: false,
      isPreview: false,
      genre: item.genres ?? null,
      year: item.year ?? null,
      lyricsText: null,
      lyricsKind: null,
      lyricsChecked: false,
      createdAt: now,
      updatedAt: now,
    };
  }, []);

  const saveCatalogTrack = useCallback(
    async (item: CatalogSearchResultItem): Promise<Track> => {
      const existing =
        tracksByIdRef.current[`cat_${item.provider}_${item.providerTrackId}`] ||
        tracksRef.current.find(
          (t) =>
            t.providerTrackId === item.providerTrackId &&
            (t.source === 'youtube' || t.source === 'licensed_provider')
        );
      if (existing) return existing;

      const track = buildCatalogTrackRecord(item);
      await saveTrack(track);
      tracksByIdRef.current = { ...tracksByIdRef.current, [track.id]: track };
      tracksRef.current = [track, ...tracksRef.current];
      setTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)]);
      return track;
    },
    [buildCatalogTrackRecord]
  );

  const saveCatalogTracksBatch = useCallback(
    async (items: CatalogSearchResultItem[]): Promise<Track[]> => {
      const resolved: Track[] = [];
      const newlyCreated: Track[] = [];

      for (const item of items) {
        const existing =
          tracksRef.current.find(
            (t) =>
              t.providerTrackId === item.providerTrackId &&
              (t.source === 'youtube' || t.source === 'licensed_provider')
          ) ||
          newlyCreated.find((t) => t.providerTrackId === item.providerTrackId);
        if (existing) {
          if (!resolved.some((t) => t.id === existing.id)) {
            resolved.push(existing);
          }
          continue;
        }
        const track = buildCatalogTrackRecord(item);
        newlyCreated.push(track);
        resolved.push(track);
      }

      if (newlyCreated.length > 0) {
        await Promise.all(newlyCreated.map((t) => saveTrack(t)));
        const nextById = { ...tracksByIdRef.current };
        for (const t of newlyCreated) {
          nextById[t.id] = t;
        }
        tracksByIdRef.current = nextById;
        const createdIds = new Set(newlyCreated.map((t) => t.id));
        tracksRef.current = [
          ...newlyCreated,
          ...tracksRef.current.filter((t) => !createdIds.has(t.id)),
        ];
        setTracks((prev) => [
          ...newlyCreated,
          ...prev.filter((t) => !createdIds.has(t.id)),
        ]);
      }

      return resolved;
    },
    [buildCatalogTrackRecord]
  );

  const enqueueSimilarTracks = useCallback(
    async (
      originTrack: Track,
      options: { showVibeToast?: boolean } = {}
    ): Promise<{ vibeSummary: string; addedTracks: Track[] }> => {
      const originId = originTrack.id;
      const stateSnapshot = playbackRef.current;

      let similarRes: { vibeSummary: string; tracks: CatalogSearchResultItem[] };
      if (
        prefetchedSimilarRef.current?.originTrackId === originId &&
        prefetchedSimilarRef.current.tracks.length > 0
      ) {
        similarRes = {
          vibeSummary: prefetchedSimilarRef.current.vibeSummary,
          tracks: prefetchedSimilarRef.current.tracks,
        };
        prefetchedSimilarRef.current = null;
      } else {
        const { excludeTitles, excludeVideoIds } = buildRecentExcludeList({
          tracksById: tracksByIdRef.current,
          queueTrackIds: stateSnapshot.queueTrackIds,
          currentTrack: originTrack,
          recentAutoIds: recentAutoTrackIdsRef.current,
        });

        similarRes = await fetchSimilarCatalogTracks({
          title: originTrack.title,
          artist: originTrack.artist,
          album: originTrack.album,
          genres: originTrack.genre?.length ? originTrack.genre.join(', ') : null,
          year: originTrack.year,
          excludeTitles,
          excludeVideoIds,
        });
      }

      if (playbackRef.current.currentTrackId !== originId) {
        return { vibeSummary: similarRes.vibeSummary, addedTracks: [] };
      }

      const queuedTrackObjs = playbackRef.current.queueTrackIds
        .map((id) => tracksByIdRef.current[id])
        .filter((t): t is Track => Boolean(t));
      const recentTrackObjs = recentAutoTrackIdsRef.current
        .map((id) => tracksByIdRef.current[id])
        .filter((t): t is Track => Boolean(t));

      const chosen = pickSimilarTracksBatch({
        candidates: similarRes.tracks,
        currentTrack: originTrack,
        queuedTracks: queuedTrackObjs,
        recentTracks: recentTrackObjs,
        limit: 5,
      });

      if (chosen.length === 0) {
        return { vibeSummary: similarRes.vibeSummary, addedTracks: [] };
      }

      const savedBatch = await saveCatalogTracksBatch(chosen);

      if (playbackRef.current.currentTrackId !== originId) {
        return { vibeSummary: similarRes.vibeSummary, addedTracks: [] };
      }

      const existingQueueSet = new Set(playbackRef.current.queueTrackIds);
      const freshAdded = savedBatch.filter((t) => !existingQueueSet.has(t.id));
      if (freshAdded.length === 0) {
        return { vibeSummary: similarRes.vibeSummary, addedTracks: [] };
      }

      const freshIds = freshAdded.map((t) => t.id);
      const freshIdSet = new Set(freshIds);
      recentAutoTrackIdsRef.current = [
        ...recentAutoTrackIdsRef.current.filter((id) => !freshIdSet.has(id)),
        ...freshIds,
      ].slice(-24);
      radioSessionActiveRef.current = true;

      const curQueue = playbackRef.current.queueTrackIds;
      const curSet = new Set(curQueue);
      const syncAppendIds = freshIds.filter((id) => !curSet.has(id));
      if (syncAppendIds.length > 0) {
        playbackRef.current = {
          ...playbackRef.current,
          queueTrackIds: [...curQueue, ...syncAppendIds],
        };
      }

      setPlayback((prev) => {
        if (prev.currentTrackId !== originId) return prev;
        const already = new Set(prev.queueTrackIds);
        const appendIds = freshIds.filter((id) => !already.has(id));
        if (appendIds.length === 0) return prev;
        return {
          ...prev,
          queueTrackIds: [...prev.queueTrackIds, ...appendIds],
        };
      });

      if (options.showVibeToast) {
        showToast({
          kind: 'info',
          title: similarRes.vibeSummary,
          description: `Queued ${freshAdded.length} similar ${freshAdded.length === 1 ? 'song' : 'songs'} up next`,
        });
      }

      return { vibeSummary: similarRes.vibeSummary, addedTracks: freshAdded };
    },
    [saveCatalogTracksBatch, showToast]
  );

  useEffect(() => {
    ensureSimilarQueueFilledRef.current = async (originTrack: Track) => {
      if (!isOnlineRef.current) return [];
      const state = playbackRef.current;
      if (
        !settingsRef.current.autoplayNext ||
        state.repeatMode !== 'off' ||
        state.currentTrackId !== originTrack.id
      ) {
        return [];
      }
      const upcomingCount = Math.max(0, state.queueTrackIds.length - 1 - state.queueIndex);
      if (upcomingCount >= 2) return [];
      if (
        radioTopUpPromiseRef.current &&
        radioTopUpOriginIdRef.current === originTrack.id
      ) {
        return radioTopUpPromiseRef.current;
      }

      radioTopUpOriginIdRef.current = originTrack.id;
      const promise = enqueueSimilarTracks(originTrack, { showVibeToast: false })
        .then((res) => res.addedTracks)
        .catch(() => [] as Track[])
        .finally(() => {
          if (radioTopUpPromiseRef.current === promise) {
            radioTopUpPromiseRef.current = null;
            radioTopUpOriginIdRef.current = null;
          }
        });
      radioTopUpPromiseRef.current = promise;
      return promise;
    };
  }, [enqueueSimilarTracks]);

  const playNext = useCallback(
    async (fromTrackEnd = false) => {
      const state = playbackRef.current;
      if (fromTrackEnd && !settingsRef.current.autoplayNext && state.repeatMode !== 'one') {
        setPlayback((prev) => ({ ...prev, isPlaying: false }));
        return;
      }

      let nextIndex = getNextQueueIndex({
        queueLength: state.queueTrackIds.length,
        currentIndex: state.queueIndex,
        repeatMode: state.repeatMode,
        shuffle: state.shuffle,
        fromTrackEnd,
        forwardOnlyOnOff: settingsRef.current.autoplayNext,
      });

      if (nextIndex !== null) {
        if (fromTrackEnd && state.repeatMode === 'one' && nextIndex === state.queueIndex) {
          endedHandledForTrackIdRef.current = null;
          autoFadeSwitchedTrackIdRef.current = null;
          fadeGainRef.current = settingsRef.current.soundFade !== false ? 0.1 : 1;
          applyEngineVolume(fadeGainRef.current);
          await seek(0);
          if (activeEngineRef.current === 'youtube_player' && ytPlayerRef.current) {
            try {
              ytPlayerRef.current.playVideo();
            } catch {
              // ignore
            }
          } else {
            await audioRef.current?.play().catch(() => {});
          }
          void rampFade(
            1,
            resolveFadeInDurationMs({
              fadeMode: settingsRef.current.fadeMode ?? 'auto',
              fadeSeconds: settingsRef.current.fadeSeconds ?? 4,
              enabled: settingsRef.current.soundFade !== false,
            })
          );
          return;
        }

        const nextTrackId = state.queueTrackIds[nextIndex];
        const nextTrack = nextTrackId ? tracksByIdRef.current[nextTrackId] : null;
        await playQueueItem(nextIndex);

        if (
          nextTrack &&
          settingsRef.current.autoplayNext &&
          state.repeatMode === 'off' &&
          isOnlineRef.current &&
          state.queueTrackIds.length - 1 - nextIndex <= 1
        ) {
          void ensureSimilarQueueFilledRef.current(nextTrack, 'topup');
        }
        return;
      }

      // Queue has ended (or reached the final song) -> fetch or await similar-vibe batch
      const current = state.currentTrackId ? tracksByIdRef.current[state.currentTrackId] : null;
      const allowSimilarRadio =
        Boolean(current) &&
        isOnlineRef.current &&
        (fromTrackEnd
          ? shouldAutoplaySimilarOnTrackEnd({
              autoplayNext: settingsRef.current.autoplayNext,
              repeatMode: state.repeatMode,
              queueTrackIds: state.queueTrackIds,
              queueIndex: state.queueIndex,
              shuffle: state.shuffle,
              isRadioActive: radioSessionActiveRef.current,
            })
          : state.repeatMode === 'off');

      if (!allowSimilarRadio || !current) {
        setPlayback((prev) => ({ ...prev, isPlaying: false }));
        return;
      }

      if (similarAutoInFlightRef.current) return;
      similarAutoInFlightRef.current = true;
      const originTrackId = current.id;

      setPlayback((prev) => ({ ...prev, isBuffering: true }));

      try {
        if (
          radioTopUpPromiseRef.current &&
          radioTopUpOriginIdRef.current === originTrackId
        ) {
          await radioTopUpPromiseRef.current;
          if (playbackRef.current.currentTrackId !== originTrackId) {
            return;
          }
          nextIndex = getNextQueueIndex({
            queueLength: playbackRef.current.queueTrackIds.length,
            currentIndex: playbackRef.current.queueIndex,
            repeatMode: playbackRef.current.repeatMode,
            shuffle: playbackRef.current.shuffle,
            fromTrackEnd,
            forwardOnlyOnOff: settingsRef.current.autoplayNext,
          });
          if (nextIndex !== null) {
            await playQueueItem(nextIndex);
            return;
          }
        }

        const { vibeSummary, addedTracks } = await enqueueSimilarTracks(current, {
          showVibeToast: false,
        });

        if (playbackRef.current.currentTrackId !== originTrackId) {
          return;
        }

        const firstNext = addedTracks[0] ?? null;
        if (!firstNext) {
          setPlayback((prev) => ({ ...prev, isPlaying: false, isBuffering: false }));
          showToast({
            kind: 'info',
            title: 'End of queue',
            description: 'No new similar tracks were found for this song.',
          });
          return;
        }

        const refreshedState = playbackRef.current;
        const targetIdx = refreshedState.queueTrackIds.indexOf(firstNext.id);
        const resolvedIdx = targetIdx >= 0 ? targetIdx : refreshedState.queueIndex + 1;

        updateClockTime(0, true);
        playbackRef.current = {
          ...playbackRef.current,
          currentTrackId: firstNext.id,
          queueIndex: resolvedIdx,
          currentTime: 0,
          duration: firstNext.durationSeconds ?? 0,
          bufferedPercent: 0,
          playbackError: null,
        };
        setPlayback((prev) => {
          const idx = prev.queueTrackIds.indexOf(firstNext.id);
          return {
            ...prev,
            currentTrackId: firstNext.id,
            queueIndex: idx >= 0 ? idx : resolvedIdx,
            currentTime: 0,
            duration: firstNext.durationSeconds ?? 0,
            bufferedPercent: 0,
            playbackError: null,
          };
        });

        await startTrackInternal(firstNext, 0);

        showToast({
          kind: 'info',
          title: vibeSummary,
          description: `Up next: ${firstNext.title} — ${firstNext.artist || 'Unknown Artist'}`,
        });
      } catch (err) {
        if (playbackRef.current.currentTrackId === originTrackId) {
          setPlayback((prev) => ({ ...prev, isPlaying: false, isBuffering: false }));
          showToast({
            kind: 'warning',
            title: 'Could not load similar track',
            description:
              err instanceof Error ? err.message : 'Check your connection or queue songs manually.',
          });
        }
      } finally {
        similarAutoInFlightRef.current = false;
      }
    },
    [
      applyEngineVolume,
      enqueueSimilarTracks,
      playQueueItem,
      rampFade,
      seek,
      showToast,
      startTrackInternal,
      updateClockTime,
    ]
  );

  useEffect(() => {
    handleTrackEndedRef.current = () => {
      void playNext(true);
    };
  }, [playNext]);

  useEffect(() => {
    maybePrefetchSimilarRef.current = (curTime: number, dur: number) => {
      if (dur <= 15 || dur - curTime > 28 || !isOnlineRef.current) return;
      const state = playbackRef.current;
      if (!state.isPlaying || !state.currentTrackId) return;
      if (!settingsRef.current.autoplayNext || state.repeatMode !== 'off') return;
      const current = tracksByIdRef.current[state.currentTrackId];
      if (!current) return;

      const upcomingCount = Math.max(0, state.queueTrackIds.length - 1 - state.queueIndex);
      if (upcomingCount <= 1) {
        if (!state.shuffle || upcomingCount === 0 || radioSessionActiveRef.current) {
          void ensureSimilarQueueFilledRef.current(current, 'topup');
        }
        return;
      }

      if (
        !shouldAutoplaySimilarOnTrackEnd({
          autoplayNext: settingsRef.current.autoplayNext,
          repeatMode: state.repeatMode,
          queueTrackIds: state.queueTrackIds,
          queueIndex: state.queueIndex,
          shuffle: state.shuffle,
          isRadioActive: radioSessionActiveRef.current,
        })
      ) {
        return;
      }
      if (
        prefetchedSimilarRef.current?.originTrackId === current.id ||
        prefetchInFlightTrackIdRef.current === current.id ||
        similarAutoInFlightRef.current
      ) {
        return;
      }
      prefetchInFlightTrackIdRef.current = current.id;
      const originId = current.id;
      const { excludeTitles, excludeVideoIds } = buildRecentExcludeList({
        tracksById: tracksByIdRef.current,
        queueTrackIds: state.queueTrackIds,
        currentTrack: current,
        recentAutoIds: recentAutoTrackIdsRef.current,
      });

      void fetchSimilarCatalogTracks({
        title: current.title,
        artist: current.artist,
        album: current.album,
        genres: current.genre?.length ? current.genre.join(', ') : null,
        year: current.year,
        excludeTitles,
        excludeVideoIds,
      })
        .then((res) => {
          if (playbackRef.current.currentTrackId === originId && res.tracks.length > 0) {
            prefetchedSimilarRef.current = {
              originTrackId: originId,
              vibeSummary: res.vibeSummary,
              tracks: res.tracks,
            };
          }
        })
        .catch(() => {
          // Will retry normally at track end if needed
        })
        .finally(() => {
          if (prefetchInFlightTrackIdRef.current === originId) {
            prefetchInFlightTrackIdRef.current = null;
          }
        });
    };
  }, []);

  const playPrevious = useCallback(async () => {
    const state = playbackRef.current;
    const result = getPreviousQueueIndex({
      queueLength: state.queueTrackIds.length,
      currentIndex: state.queueIndex,
      currentTimeSeconds: state.currentTime,
      repeatMode: state.repeatMode,
    });
    if (result.action === 'restart') {
      await seek(0);
      return;
    }
    if (result.action === 'jump' && result.index !== null) {
      await playQueueItem(result.index);
    }
  }, [playQueueItem, seek]);

  const pausePlayback = useCallback(async () => {
    const seq = ++transitionSeqRef.current;
    if (playbackRef.current.isPlaying && settingsRef.current.soundFade !== false) {
      await rampFade(0.02, 280);
      if (seq !== transitionSeqRef.current) return;
    }

    if (activeEngineRef.current === 'youtube_player' && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
      fadeGainRef.current = 1;
      applyEngineVolume(1);
      setPlayback((prev) => ({ ...prev, isPlaying: false }));
      return;
    }
    if (activeEngineRef.current === 'spotify_sdk' && spotifyPlayerRef.current) {
      await spotifyPlayerRef.current.pause();
      fadeGainRef.current = 1;
      applyEngineVolume(1);
      setPlayback((prev) => ({ ...prev, isPlaying: false }));
      return;
    }
    audioRef.current?.pause();
    fadeGainRef.current = 1;
    applyEngineVolume(1);
    setPlayback((prev) => ({ ...prev, isPlaying: false }));
  }, [applyEngineVolume, rampFade]);

  const togglePlayback = useCallback(async () => {
    const state = playbackRef.current;
    if (!state.currentTrackId) return;
    const track = tracksByIdRef.current[state.currentTrackId];
    if (!track) return;

    if (activeEngineRef.current === 'youtube_player' && ytPlayerRef.current) {
      if (state.isPlaying) {
        await pausePlayback();
        return;
      }
      if (loadedTrackIdRef.current === track.id) {
        try {
          fadeGainRef.current = settingsRef.current.soundFade !== false ? 0.08 : 1;
          applyEngineVolume(fadeGainRef.current);
          ytPlayerRef.current.playVideo();
          void rampFade(1, 520);
          setPlayback((prev) => ({
            ...prev,
            isPlaying: true,
            needsUserGesture: false,
            playbackError: null,
          }));
        } catch {
          // ignore
        }
        return;
      }
      await startTrackInternal(track, state.currentTime);
      return;
    }

    if (activeEngineRef.current === 'spotify_sdk' && spotifyPlayerRef.current && loadedTrackIdRef.current === track.id) {
      if (state.isPlaying) {
        await pausePlayback();
      } else {
        fadeGainRef.current = settingsRef.current.soundFade !== false ? 0.08 : 1;
        applyEngineVolume(fadeGainRef.current);
        await spotifyPlayerRef.current.resume();
        void rampFade(1, 520);
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (state.isPlaying) {
      await pausePlayback();
      return;
    }

    if (loadedTrackIdRef.current !== track.id || !audio.src) {
      await startTrackInternal(track, state.currentTime);
      return;
    }

    try {
      fadeGainRef.current = settingsRef.current.soundFade !== false ? 0.08 : 1;
      applyEngineVolume(fadeGainRef.current);
      await audio.play();
      void rampFade(1, 520);
      setPlayback((prev) => ({
        ...prev,
        isPlaying: true,
        needsUserGesture: false,
        playbackError: null,
      }));
    } catch (err) {
      fadeGainRef.current = 1;
      applyEngineVolume(1);
      if ((err as Error)?.name === 'NotAllowedError') {
        setPlayback((prev) => ({ ...prev, isPlaying: false, needsUserGesture: true }));
      } else {
        setPlayback((prev) => ({
          ...prev,
          isPlaying: false,
          playbackError: err instanceof Error ? err.message : 'Unable to resume playback.',
        }));
      }
    }
  }, [applyEngineVolume, pausePlayback, rampFade, startTrackInternal]);

  const setVolume = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    const effective = combineVolume(clamped, fadeGainRef.current, clamped === 0);
    if (audioRef.current) {
      audioRef.current.volume = effective;
    }
    if (spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.setVolume(effective).catch(() => {});
    }
    if (ytPlayerRef.current) {
      try {
        if (clamped > 0 && ytPlayerRef.current.isMuted?.()) {
          ytPlayerRef.current.unMute();
        }
        ytPlayerRef.current.setVolume(Math.round(effective * 100));
      } catch {
        // ignore
      }
    }
    setPlayback((prev) => ({
      ...prev,
      volume: clamped,
      isMuted: clamped === 0,
    }));
  }, []);

  const toggleMute = useCallback(() => {
    const prev = playbackRef.current;
    const nextMuted = !prev.isMuted;
    const effective = combineVolume(prev.volume, fadeGainRef.current, nextMuted);
    if (audioRef.current) {
      audioRef.current.volume = effective;
    }
    if (spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.setVolume(effective).catch(() => {});
    }
    if (ytPlayerRef.current) {
      try {
        if (nextMuted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(effective * 100));
        }
      } catch {
        // ignore
      }
    }
    setPlayback((curr) => ({ ...curr, isMuted: nextMuted }));
  }, []);

  const setShuffle = useCallback((enabled: boolean) => {
    setPlayback((prev) => ({ ...prev, shuffle: enabled }));
  }, []);

  const cycleRepeat = useCallback(() => {
    setPlayback((prev) => {
      const order: RepeatMode[] = ['off', 'all', 'one'];
      const next = order[(order.indexOf(prev.repeatMode) + 1) % order.length];
      return { ...prev, repeatMode: next };
    });
  }, []);

  const addToQueue = useCallback(
    (track: Track, playNextFlag = false) => {
      setPlayback((prev) => {
        const nextQueue = [...prev.queueTrackIds];
        let nextIndex = prev.queueIndex;
        if (nextQueue.length === 0) {
          nextQueue.push(track.id);
          nextIndex = 0;
        } else if (playNextFlag && prev.queueIndex >= 0) {
          nextQueue.splice(prev.queueIndex + 1, 0, track.id);
        } else {
          nextQueue.push(track.id);
        }
        return {
          ...prev,
          queueTrackIds: nextQueue,
          queueIndex: nextIndex,
          currentTrackId: prev.currentTrackId ?? track.id,
        };
      });
      showToast({
        kind: 'info',
        title: playNextFlag ? 'Playing next' : 'Added to queue',
        description: track.title,
      });
    },
    [showToast]
  );

  const removeFromQueue = useCallback((index: number) => {
    setPlayback((prev) => {
      if (index < 0 || index >= prev.queueTrackIds.length) return prev;
      const nextQueue = prev.queueTrackIds.filter((_, idx) => idx !== index);
      let nextIndex = prev.queueIndex;
      if (index < prev.queueIndex) {
        nextIndex -= 1;
      } else if (index === prev.queueIndex) {
        nextIndex = Math.min(nextIndex, nextQueue.length - 1);
      }
      return {
        ...prev,
        queueTrackIds: nextQueue,
        queueIndex: nextQueue.length === 0 ? -1 : nextIndex,
      };
    });
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setPlayback((prev) => {
      const currentId = prev.queueTrackIds[prev.queueIndex] ?? null;
      const reordered = reorderList(prev.queueTrackIds, fromIndex, toIndex);
      const nextIndex = currentId ? reordered.indexOf(currentId) : prev.queueIndex;
      return {
        ...prev,
        queueTrackIds: reordered,
        queueIndex: nextIndex,
      };
    });
  }, []);

  const clearQueue = useCallback(() => {
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
    audioRef.current?.pause();
    loadedTrackIdRef.current = null;
    radioSessionActiveRef.current = false;
    radioTopUpPromiseRef.current = null;
    radioTopUpOriginIdRef.current = null;
    updateClockTime(0, true);
    const clearedPatch = {
      currentTrackId: null,
      isPlaying: false,
      isBuffering: false,
      currentTime: 0,
      duration: 0,
      bufferedPercent: 0,
      queueTrackIds: [] as string[],
      queueIndex: -1,
      playbackError: null,
    };
    playbackRef.current = { ...playbackRef.current, ...clearedPatch };
    setPlayback((prev) => ({
      ...prev,
      ...clearedPatch,
    }));
  }, [updateClockTime]);

  const currentTrack = useMemo(() => {
    return playback.currentTrackId ? tracksById[playback.currentTrackId] ?? null : null;
  }, [playback.currentTrackId, tracksById]);

  const refreshLyricsForTrack = useCallback(
    async (track: Track, force = false, durationOverride?: number) => {
      if (!isOnlineRef.current) return;
      if (!force && (track.lyricsText || track.lyricsChecked)) return;
      if (lyricsInFlightRef.current.has(track.id)) return;

      lyricsInFlightRef.current.add(track.id);
      setLyricsLoadingTrackId(track.id);
      try {
        const effectiveDuration =
          typeof durationOverride === 'number' && Number.isFinite(durationOverride) && durationOverride > 0
            ? durationOverride
            : track.durationSeconds;

        const result = await fetchLyricsFromLrclib({
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationSeconds: effectiveDuration,
        });

        const latest = tracksByIdRef.current[track.id];
        if (!latest) return;

        // Preserve user-attached lyrics if attached while fetch was in flight
        if (!force && latest.lyricsText) return;

        if (result.found && result.lyricsText) {
          autoLyricsTrackIdsRef.current.add(track.id);
        }

        const updated: Track = {
          ...latest,
          durationSeconds:
            typeof durationOverride === 'number' && durationOverride > 15
              ? Math.round(durationOverride)
              : latest.durationSeconds,
          lyricsText: result.found && result.lyricsText ? result.lyricsText : null,
          lyricsKind: result.found && result.kind ? result.kind : null,
          lyricsChecked: true,
          updatedAt: Date.now(),
        };
        await saveTrack(updated);
        setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
      } catch {
        // Non-fatal: keep existing track lyrics state
      } finally {
        lyricsInFlightRef.current.delete(track.id);
        setLyricsLoadingTrackId((prev) => (prev === track.id ? null : prev));
      }
    },
    []
  );

  refreshLyricsWithDurationRef.current = (track: Track, actualDuration: number) => {
    void refreshLyricsForTrack(track, true, actualDuration);
  };

  // Automatically fetch LRCLIB lyrics when active track has no cached lyrics yet
  useEffect(() => {
    if (!currentTrack || !isOnline) return;
    if (currentTrack.lyricsText || currentTrack.lyricsChecked) return;
    void refreshLyricsForTrack(currentTrack, false);
  }, [currentTrack, isOnline, refreshLyricsForTrack]);

  // Media Session API integration
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    if (!currentTrack) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    const artSrc =
      (currentTrack.artworkBlobKey && artworkObjectUrls[currentTrack.artworkBlobKey]) ||
      currentTrack.artworkUrl;

    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist ?? getSourceLabel(currentTrack.source, currentTrack.isPreview),
        album: currentTrack.album ?? 'coremu Library',
        artwork: artSrc ? [{ src: artSrc, sizes: '512x512' }] : [],
      });
    }

    ms.playbackState = playback.isPlaying ? 'playing' : 'paused';
  }, [currentTrack, playback.isPlaying, artworkObjectUrls]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this browser
      }
    };
    safeHandler('play', () => void togglePlayback());
    safeHandler('pause', () => void pausePlayback());
    safeHandler('previoustrack', () => void playPrevious());
    safeHandler('nexttrack', () => void playNext(false));
    safeHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') void seek(details.seekTime);
    });
    safeHandler('seekbackward', (details) => {
      void seek(Math.max(0, playbackRef.current.currentTime - (details.seekOffset ?? 10)));
    });
    safeHandler('seekforward', (details) => {
      void seek(playbackRef.current.currentTime + (details.seekOffset ?? 10));
    });
  }, [togglePlayback, pausePlayback, playPrevious, playNext, seek]);

  // Background audio wake lock & visibility persistence (like Apple Music)
  useEffect(() => {
    let wakeLock: any = null;
    const requestWakeLock = async () => {
      if ('wakeLock' in navigator && playback.isPlaying) {
        try {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        } catch {
          // Ignore wake lock rejections
        }
      }
    };
    void requestWakeLock();

    const onVisibilityChange = () => {
      if (document.hidden && playback.isPlaying) {
        if (activeEngineRef.current === 'html_audio' && audioRef.current) {
          void audioRef.current.play().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLock) {
        try { wakeLock.release(); } catch {}
      }
    };
  }, [playback.isPlaying]);

  // Import local files
  const importFiles = useCallback(
    async (fileInput: FileList | File[]) => {
      const files = Array.from(fileInput);
      if (files.length === 0) return;

      const controller = new AbortController();
      importAbortRef.current = controller;
      setIsImporting(true);
      setImportProgress(null);

      try {
        const existingFingerprints = new Set(
          tracks.map((t) => t.fingerprint).filter((fp): fp is string => Boolean(fp))
        );

        const outcomes = await importAudioFiles({
          files,
          existingFingerprints,
          signal: controller.signal,
          onProgress: (update) => setImportProgress(update),
        });

        const importedTracks = outcomes
          .filter((o): o is typeof o & { track: Track } => o.status === 'imported' && Boolean(o.track))
          .map((o) => o.track);

        if (importedTracks.length > 0) {
          setTracks((prev) => [...importedTracks.reverse(), ...prev]);
          await refreshStorageDiagnostics();
        }

        const duplicates = outcomes.filter((o) => o.status === 'duplicate');
        const errors = outcomes.filter((o) => o.status === 'error');
        const cancelled = outcomes.filter((o) => o.status === 'cancelled');

        if (importedTracks.length > 0) {
          showToast({
            kind: 'success',
            title:
              importedTracks.length === 1
                ? `Imported "${importedTracks[0].title}"`
                : `Imported ${importedTracks.length} audio tracks`,
            description: 'Stored and verified for offline playback.',
          });
        }
        if (duplicates.length > 0) {
          showToast({
            kind: 'info',
            title: `${duplicates.length} duplicate file${duplicates.length > 1 ? 's' : ''} skipped`,
            description: duplicates[0].filename,
          });
        }
        if (errors.length > 0) {
          showToast({
            kind: 'error',
            title: `${errors.length} file${errors.length > 1 ? 's' : ''} could not be imported`,
            description: errors[0].error,
          });
        }
        if (cancelled.length > 0 && importedTracks.length === 0) {
          showToast({
            kind: 'info',
            title: 'Import cancelled',
          });
        }
      } finally {
        setIsImporting(false);
        setImportProgress(null);
        importAbortRef.current = null;
      }
    },
    [tracks, refreshStorageDiagnostics, showToast]
  );

  const cancelImport = useCallback(() => {
    importAbortRef.current?.abort();
  }, []);

  const addRemoteAudioTrack = useCallback(
    async (params: {
      url: string;
      title?: string;
      artist?: string;
      album?: string;
      downloadImmediately: boolean;
    }): Promise<Track | null> => {
      let parsed: URL;
      try {
        parsed = new URL(params.url.trim());
      } catch {
        showToast({
          kind: 'error',
          title: 'Invalid URL',
          description: 'Enter a valid http:// or https:// audio file URL.',
        });
        return null;
      }

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        showToast({
          kind: 'error',
          title: 'Unsupported URL scheme',
          description: 'Only HTTP and HTTPS audio URLs are allowed.',
        });
        return null;
      }

      const pathSegment = parsed.pathname.split('/').filter(Boolean).pop() || 'Remote Audio';
      const now = Date.now();
      const newTrack: Track = {
        id: createId('trk'),
        title: params.title?.trim() || sanitizeFilenameTitle(decodeURIComponent(pathSegment)),
        artist: params.artist?.trim() || null,
        album: params.album?.trim() || null,
        durationSeconds: null,
        artworkUrl: null,
        artworkBlobKey: null,
        source: 'licensed_provider',
        providerTrackId: null,
        remoteUrl: parsed.toString(),
        externalUrl: parsed.toString(),
        localBlobKey: null,
        fileSizeBytes: null,
        mimeType: null,
        fingerprint: null,
        isOfflineAvailable: false,
        isFavorite: false,
        createdAt: now,
        updatedAt: now,
      };

      await saveTrack(newTrack);
      setTracks((prev) => [newTrack, ...prev]);

      if (params.downloadImmediately) {
        try {
          await downloadPermittedTrackForOffline({
            track: newTrack,
            onStateChange: (dlState) => {
              setDownloadsMap((prev) => ({ ...prev, [newTrack.id]: dlState }));
            },
            onTrackUpdated: (updated) => {
              setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            },
          });
          await refreshStorageDiagnostics();
          showToast({
            kind: 'success',
            title: 'Saved offline',
            description: `${newTrack.title} is verified in browser storage.`,
          });
        } catch (err) {
          showToast({
            kind: 'error',
            title: 'Download failed',
            description: err instanceof Error ? err.message : 'Could not fetch remote audio file.',
          });
        }
      } else {
        showToast({
          kind: 'info',
          title: 'Added remote audio track',
          description: 'Available to stream online or save offline from Downloads.',
        });
      }

      return newTrack;
    },
    [refreshStorageDiagnostics, showToast]
  );

  const saveTrackOffline = useCallback(
    async (track: Track) => {
      if (track.source === 'youtube') {
        showToast({
          kind: 'info',
          title: 'YouTube streaming track',
          description:
            'YouTube Music tracks stream online in full length. Storing offline is for imported audio files.',
        });
        return;
      }
      if (track.source === 'spotify') {
        showToast({
          kind: 'info',
          title: 'Offline via Spotify app only',
          description:
            'Spotify tracks cannot be downloaded into this web app. Offline listening remains in official Spotify clients.',
        });
        return;
      }
      if (track.source === 'local' && track.localBlobKey) {
        const res = await verifyAudioBlob(track.localBlobKey);
        if (res.valid) {
          const updated = { ...track, isOfflineAvailable: true, updatedAt: Date.now() };
          await saveTrack(updated);
          setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          showToast({ kind: 'success', title: 'Verified available offline', description: track.title });
        } else {
          showToast({
            kind: 'error',
            title: 'Local file unavailable',
            description: 'Stored audio bytes are missing. Re-import the file.',
          });
        }
        return;
      }

      try {
        await downloadPermittedTrackForOffline({
          track,
          onStateChange: (dlState) => {
            setDownloadsMap((prev) => ({ ...prev, [track.id]: dlState }));
          },
          onTrackUpdated: (updated) => {
            setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          },
        });
        await refreshStorageDiagnostics();
        showToast({
          kind: 'success',
          title: 'Available offline',
          description: `${track.title} bytes stored and verified.`,
        });
      } catch (err) {
        showToast({
          kind: 'error',
          title: 'Offline save failed',
          description: err instanceof Error ? err.message : 'Download error.',
        });
      }
    },
    [refreshStorageDiagnostics, showToast]
  );

  const cancelTrackDownload = useCallback((trackId: string) => {
    cancelActiveDownload(trackId);
  }, []);

  const removeOfflineFile = useCallback(
    async (track: Track, deleteLibraryEntry = false) => {
      if (deleteLibraryEntry) {
        if (playbackRef.current.currentTrackId === track.id) {
          audioRef.current?.pause();
        }
        await deleteTrackCompletely(track);
        setTracks((prev) => prev.filter((t) => t.id !== track.id));
        setDownloadsMap((prev) => {
          const copy = { ...prev };
          delete copy[track.id];
          return copy;
        });
        setPlaylists((prev) =>
          prev.map((pl) => {
            if (!pl.trackIds.includes(track.id)) return pl;
            const updated = {
              ...pl,
              trackIds: pl.trackIds.filter((id) => id !== track.id),
              updatedAt: Date.now(),
            };
            void savePlaylist(updated);
            return updated;
          })
        );
      } else {
        const updated = await deleteAudioBlobOnly(track);
        await deleteDownloadState(track.id);
        setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        setDownloadsMap((prev) => {
          const copy = { ...prev };
          delete copy[track.id];
          return copy;
        });
      }
      await refreshStorageDiagnostics();
      showToast({
        kind: 'info',
        title: deleteLibraryEntry ? 'Removed track' : 'Removed offline audio bytes',
        description: track.title,
      });
    },
    [refreshStorageDiagnostics, showToast]
  );

  const verifyTrackOffline = useCallback(
    async (track: Track): Promise<boolean> => {
      if (!track.localBlobKey) return false;
      const res = await verifyAudioBlob(track.localBlobKey);
      if (!res.valid) {
        const updated = { ...track, isOfflineAvailable: false, updatedAt: Date.now() };
        await saveTrack(updated);
        setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      }
      return res.valid;
    },
    []
  );

  const toggleFavorite = useCallback(async (trackId: string) => {
    const existing = tracksByIdRef.current[trackId];
    if (!existing) return;
    const updated: Track = {
      ...existing,
      isFavorite: !existing.isFavorite,
      updatedAt: Date.now(),
    };
    await saveTrack(updated);
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
  }, []);

  const attachTrackLyrics = useCallback(
    async (trackId: string, rawText: string) => {
      const existing = tracksByIdRef.current[trackId];
      if (!existing) return;
      const parsed = parseLyrics(rawText);
      if (!parsed) {
        showToast({
          kind: 'warning',
          title: 'Empty lyric file',
          description: 'No readable lyric lines were found in that file.',
        });
        return;
      }
      autoLyricsTrackIdsRef.current.delete(trackId);
      const updated: Track = {
        ...existing,
        lyricsText: rawText.trim(),
        lyricsKind: parsed.kind,
        lyricsChecked: true,
        updatedAt: Date.now(),
      };
      await saveTrack(updated);
      setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
      showToast({
        kind: 'success',
        title: parsed.kind === 'synced' ? 'Synchronized lyrics attached' : 'Lyrics attached',
        description: existing.title,
      });
    },
    [showToast]
  );

  const deleteTrack = useCallback(
    async (track: Track) => {
      await removeOfflineFile(track, true);
    },
    [removeOfflineFile]
  );

  // Playlists CRUD
  const createPlaylist = useCallback(async (name: string, description?: string): Promise<Playlist> => {
    const now = Date.now();
    const playlist: Playlist = {
      id: createId('pl'),
      name: name.trim() || 'Untitled Playlist',
      description: description?.trim() || null,
      trackIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await savePlaylist(playlist);
    setPlaylists((prev) => [...prev, playlist]);
    return playlist;
  }, []);

  const renamePlaylist = useCallback(async (id: string, name: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== id) return pl;
        const updated = { ...pl, name: name.trim() || pl.name, updatedAt: Date.now() };
        void savePlaylist(updated);
        return updated;
      })
    );
  }, []);

  const deletePlaylistById = useCallback(async (id: string) => {
    await deletePlaylist(id);
    setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
    setSelectedPlaylistId((prev) => (prev === id ? null : prev));
  }, []);

  const reorderPlaylists = useCallback(async (fromIndex: number, toIndex: number) => {
    setPlaylists((prev) => {
      const next = reorderList(prev, fromIndex, toIndex);
      next.forEach((pl, idx) => {
        void savePlaylist({ ...pl, updatedAt: Date.now() + idx });
      });
      return next;
    });
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const updated: Playlist = {
            ...pl,
            trackIds: [...pl.trackIds, trackId],
            updatedAt: Date.now(),
          };
          void savePlaylist(updated);
          return updated;
        })
      );
      const track = tracksByIdRef.current[trackId];
      showToast({
        kind: 'success',
        title: 'Added to playlist',
        description: track?.title,
      });
    },
    [showToast]
  );

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, trackIndex: number) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const nextIds = pl.trackIds.filter((_, idx) => idx !== trackIndex);
        const updated = { ...pl, trackIds: nextIds, updatedAt: Date.now() };
        void savePlaylist(updated);
        return updated;
      })
    );
  }, []);

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const updated = {
            ...pl,
            trackIds: reorderList(pl.trackIds, fromIndex, toIndex),
            updatedAt: Date.now(),
          };
          void savePlaylist(updated);
          return updated;
        })
      );
    },
    []
  );

  const playPlaylist = useCallback(
    async (playlistId: string, startIndex = 0) => {
      const playlist = playlists.find((p) => p.id === playlistId);
      if (!playlist || playlist.trackIds.length === 0) return;
      const validIds = playlist.trackIds.filter((id) => Boolean(tracksByIdRef.current[id]));
      if (validIds.length === 0) return;
      const idx = Math.max(0, Math.min(startIndex, validIds.length - 1));
      const track = tracksByIdRef.current[validIds[idx]];
      if (!track) return;
      await playTrack(track, validIds, idx);
    },
    [playlists, playTrack]
  );

  // Settings & privacy
  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      void saveSettings(next);
      return next;
    });
  }, []);

  const setCustomBackgroundPhoto = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast({
          kind: 'error',
          title: 'Invalid image file',
          description: 'Please choose a JPG, PNG, WebP, or HEIC photo from your Photos or Files.',
        });
        return;
      }
      const prevKey = settingsRef.current.customBackgroundBlobKey;
      const nextKey = `wallpaper_${Date.now()}`;
      try {
        await saveArtworkBlob({
          key: nextKey,
          blob: file,
          mimeType: file.type || 'image/jpeg',
        });
        await updateSettings({
          customBackgroundBlobKey: nextKey,
          backgroundMode: 'photo',
        });
        if (prevKey && prevKey !== nextKey) {
          void deleteArtworkBlob(prevKey);
        }
        showToast({
          kind: 'success',
          title: 'Background photo updated',
          description: 'Your chosen wallpaper is now applied across coremu.',
        });
      } catch (err) {
        showToast({
          kind: 'error',
          title: 'Could not save photo',
          description: err instanceof Error ? err.message : 'Storage quota may be full.',
        });
      }
    },
    [showToast, updateSettings]
  );

  const clearCustomBackgroundPhoto = useCallback(async () => {
    const prevKey = settingsRef.current.customBackgroundBlobKey;
    await updateSettings({
      customBackgroundBlobKey: null,
      backgroundMode: settingsRef.current.fullCoverBackdrop ? 'music' : 'pure',
    });
    if (prevKey) {
      void deleteArtworkBlob(prevKey);
    }
    showToast({
      kind: 'info',
      title: 'Background photo removed',
      description: 'Switched back to clean pure theme background.',
    });
  }, [showToast, updateSettings]);

  const requestPersistentStoragePermission = useCallback(async () => {
    const granted = await requestPersistentStorage();
    await refreshStorageDiagnostics();
    showToast({
      kind: granted ? 'success' : 'info',
      title: granted ? 'Persistent storage granted' : 'Browser persistence not granted',
      description: granted
        ? 'The browser will try not to evict offline audio automatically, though user clearing still removes it.'
        : 'Browser denied persistent storage or does not support it. Offline files remain stored until evicted or cleared.',
    });
    return granted;
  }, [refreshStorageDiagnostics, showToast]);

  const exportLibraryJson = useCallback(async () => {
    return exportLibraryMetadataJson();
  }, []);

  const clearAllData = useCallback(async () => {
    clearQueue();
    await clearAllLocalData();
    setTracks([]);
    setPlaylists([]);
    setHistoryMap({});
    setDownloadsMap({});
    setCustomBackgroundUrl(null);
    setSettings(DEFAULT_SETTINGS);
    await refreshStorageDiagnostics();
    showToast({
      kind: 'info',
      title: 'Local library cleared',
      description: 'All locally stored audio files, playlists, and settings were deleted.',
    });
  }, [clearQueue, refreshStorageDiagnostics, showToast]);

  // Spotify methods
  const connectSpotify = useCallback(async () => {
    if (!isOnlineRef.current) {
      showToast({
        kind: 'warning',
        title: 'You are offline',
        description: 'Connect to the internet to link your Spotify account.',
      });
      return;
    }
    setIsSpotifyLoading(true);
    try {
      const authUrl = await fetchSpotifyAuthUrl();
      const popup = window.open(authUrl, 'spotify_oauth_popup', 'width=540,height=720');
      if (!popup) {
        showToast({
          kind: 'warning',
          title: 'Popup blocked',
          description: 'Allow popups for this site to sign in with Spotify.',
        });
      }
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Cannot start Spotify login',
        description: err instanceof Error ? err.message : 'Spotify configuration missing.',
      });
    } finally {
      setIsSpotifyLoading(false);
    }
  }, [showToast]);

  const disconnectSpotify = useCallback(async () => {
    await disconnectSpotifySession(spotifySessionToken);
    setSpotifySessionToken(null);
    if (spotifyPlayerRef.current) {
      spotifyPlayerRef.current.disconnect();
      spotifyPlayerRef.current = null;
      spotifyDeviceIdRef.current = null;
    }
    await refreshSpotifyStatus(null);
    showToast({
      kind: 'info',
      title: 'Spotify disconnected',
    });
  }, [spotifySessionToken, refreshSpotifyStatus, showToast]);

  const searchCatalog = useCallback(
    async (query: string, signal?: AbortSignal) => {
      if (!isOnlineRef.current) {
        throw new Error("You're offline — online music search is unavailable.");
      }
      try {
        return await searchPublicCatalog(query, signal);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          recordDiagnostic(
            'search',
            'error',
            err instanceof Error ? err.message : 'Catalog search failed.'
          );
        }
        throw err;
      }
    },
    [recordDiagnostic]
  );

  const fetchGenreCatalog = useCallback(
    async (genre: string, signal?: AbortSignal) => {
      if (!isOnlineRef.current) {
        return [];
      }
      return fetchCatalogByGenre(genre, signal);
    },
    []
  );

  // saveCatalogTrack moved earlier so playNext similar-song autoplay uses the single stable implementation

  const searchSpotify = useCallback(
    async (query: string, signal?: AbortSignal) => {
      const online = await verifyConnectivity();
      if (!online) {
        throw new Error('Network unavailable. Online search is disabled while offline.');
      }
      try {
        return await searchSpotifyCatalog(query, spotifySessionToken, signal);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          recordDiagnostic(
            'provider',
            'error',
            err instanceof Error ? err.message : 'Spotify catalog search failed.'
          );
        }
        throw err;
      }
    },
    [spotifySessionToken, verifyConnectivity, recordDiagnostic]
  );

  const saveSpotifyReferenceTrack = useCallback(
    async (item: SpotifySearchResultItem): Promise<Track> => {
      const existing = tracks.find(
        (t) => t.source === 'spotify' && t.providerTrackId === item.providerTrackId
      );
      if (existing) return existing;

      const now = Date.now();
      const track: Track = {
        id: createId('sp'),
        title: item.title,
        artist: item.artist,
        album: item.album,
        durationSeconds: item.durationSeconds,
        artworkUrl: item.artworkUrl,
        artworkBlobKey: null,
        source: 'spotify',
        providerTrackId: item.providerTrackId,
        remoteUrl: null,
        externalUrl: item.externalUrl,
        localBlobKey: null,
        fileSizeBytes: null,
        mimeType: null,
        fingerprint: null,
        isOfflineAvailable: false,
        isFavorite: false,
        createdAt: now,
        updatedAt: now,
      };
      await saveTrack(track);
      setTracks((prev) => [track, ...prev]);
      return track;
    },
    [tracks]
  );

  const coListenWithFriend = useCallback(async (friend: FriendConnection) => {
    if (!friend.currentTrack) return;
    const targetTitle = friend.currentTrack.title;
    const targetArtist = friend.currentTrack.artist;
    const targetTime = friend.currentTrack.currentTime;

    let track = tracks.find(
      (t) =>
        t.title.toLowerCase().includes(targetTitle.toLowerCase()) ||
        (targetArtist && t.artist?.toLowerCase().includes(targetArtist.toLowerCase()))
    );

    if (!track && isOnlineRef.current) {
      try {
        const results = await searchPublicCatalog(`${targetTitle} ${targetArtist || ''}`);
        if (results.length > 0) {
          track = await saveCatalogTrack(results[0]);
        }
      } catch {
        // ignore
      }
    }

    if (track) {
      await playTrack(track);
      if (targetTime > 0) {
        await seek(targetTime);
      }
      showToast({
        kind: 'success',
        title: `Co-listening with ${friend.displayName}`,
        description: `Joined ${friend.currentTrack.title} at ${Math.floor(targetTime)}s`,
      });
    } else {
      showToast({
        kind: 'warning',
        title: 'Track not found',
        description: `Could not resolve "${targetTitle}" for co-listening.`,
      });
    }
  }, [tracks, playTrack, seek, showToast, saveCatalogTrack]);

  const openNowPlaying = useCallback(() => setIsNowPlayingOpen(true), []);
  const closeNowPlaying = useCallback(() => setIsNowPlayingOpen(false), []);

  const value = useMemo<MusicAppContextValue>(
    () => ({
      isHydrated,
      loadError,
      isOnline,
      verifyConnectivity,
      activeNav,
      setActiveNav,
      selectedPlaylistId,
      setSelectedPlaylistId,
      isNowPlayingOpen,
      openNowPlaying,
      closeNowPlaying,
      nowPlayingSheetRef,
      miniPlayerRef,
      isQueueOpen,
      setIsQueueOpen,
      isImportDialogOpen,
      setIsImportDialogOpen,
      artworkDetailTrack,
      setArtworkDetailTrack,
      tracks,
      tracksById,
      playlists,
      historyMap,
      downloadsMap,
      settings,
      storageDiagnostics,
      refreshStorageDiagnostics,
      artworkObjectUrls,
      isImporting,
      importProgress,
      importFiles,
      cancelImport,
      addRemoteAudioTrack,
      saveTrackOffline,
      cancelTrackDownload,
      removeOfflineFile,
      verifyTrackOffline,
      toggleFavorite,
      attachTrackLyrics,
      deleteTrack,
      createPlaylist,
      renamePlaylist,
      deletePlaylistById,
      reorderPlaylists,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTracks,
      playPlaylist,
      playback,
      currentTrack,
      playTrack,
      togglePlayback,
      pausePlayback,
      seek,
      setVolume,
      toggleMute,
      setShuffle,
      cycleRepeat,
      playNext,
      playPrevious,
      addToQueue,
      removeFromQueue,
      reorderQueue,
      clearQueue,
      playQueueItem,
      customBackgroundUrl,
      setCustomBackgroundPhoto,
      clearCustomBackgroundPhoto,
      updateSettings,
      requestPersistentStoragePermission,
      exportLibraryJson,
      clearAllData,
      diagnostics,
      recordDiagnostic,
      catalogStatus,
      searchCatalog,
      fetchGenreCatalog,
      saveCatalogTrack,
      lyricsLoadingTrackId,
      refreshLyricsForTrack,
      getLivePlaybackTime,
      spotifyStatus,
      isSpotifyLoading,
      connectSpotify,
      disconnectSpotify,
      searchSpotify,
      saveSpotifyReferenceTrack,
      userProfile,
      updateuserProfile,
      updateUserProfile,
      friends,
      sendFriendRequest,
      acceptFriendRequest,
      removeFriend,
      coListenWithFriend,
      toasts,
      showToast,
      dismissToast,
    }),
    [
      isHydrated,
      loadError,
      isOnline,
      verifyConnectivity,
      activeNav,
      selectedPlaylistId,
      isNowPlayingOpen,
      openNowPlaying,
      closeNowPlaying,
      isQueueOpen,
      isImportDialogOpen,
      artworkDetailTrack,
      tracks,
      tracksById,
      playlists,
      historyMap,
      downloadsMap,
      settings,
      storageDiagnostics,
      refreshStorageDiagnostics,
      artworkObjectUrls,
      isImporting,
      importProgress,
      importFiles,
      cancelImport,
      addRemoteAudioTrack,
      saveTrackOffline,
      cancelTrackDownload,
      removeOfflineFile,
      verifyTrackOffline,
      toggleFavorite,
      attachTrackLyrics,
      deleteTrack,
      createPlaylist,
      renamePlaylist,
      deletePlaylistById,
      reorderPlaylists,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTracks,
      playPlaylist,
      playback,
      currentTrack,
      playTrack,
      togglePlayback,
      pausePlayback,
      seek,
      setVolume,
      toggleMute,
      setShuffle,
      cycleRepeat,
      playNext,
      playPrevious,
      addToQueue,
      removeFromQueue,
      reorderQueue,
      clearQueue,
      playQueueItem,
      customBackgroundUrl,
      setCustomBackgroundPhoto,
      clearCustomBackgroundPhoto,
      updateSettings,
      requestPersistentStoragePermission,
      exportLibraryJson,
      clearAllData,
      diagnostics,
      recordDiagnostic,
      catalogStatus,
      searchCatalog,
      fetchGenreCatalog,
      saveCatalogTrack,
      lyricsLoadingTrackId,
      refreshLyricsForTrack,
      getLivePlaybackTime,
      spotifyStatus,
      isSpotifyLoading,
      connectSpotify,
      disconnectSpotify,
      searchSpotify,
      saveSpotifyReferenceTrack,
      userProfile,
      updateuserProfile,
      updateUserProfile,
      friends,
      sendFriendRequest,
      acceptFriendRequest,
      removeFriend,
      coListenWithFriend,
      toasts,
      showToast,
      dismissToast,
    ]
  );

  return (
    <MusicAppContext.Provider value={value}>
      <PlaybackTimeContext.Provider value={playbackTime}>
        {children}
      </PlaybackTimeContext.Provider>
      <div
        id="vespera-youtube-player-host"
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: '1px',
          height: '1px',
          opacity: 0.001,
          pointerEvents: 'none',
          zIndex: -999,
          overflow: 'hidden',
        }}
      >
        <div id="vespera-yt-iframe" />
      </div>
    </MusicAppContext.Provider>
  );
};

export function usePlaybackTime(): number {
  return useContext(PlaybackTimeContext);
}

export function useMusicApp(): MusicAppContextValue {
  const ctx = useContext(MusicAppContext);
  if (!ctx) {
    throw new Error('useMusicApp must be used inside MusicAppProvider.');
  }
  return ctx;
}
