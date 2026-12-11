import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Heart,
  ListMusic,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Search,
  Upload,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { CatalogSearchError } from '../services/catalogClient';
import type { CatalogSearchResultItem } from '../types/music';
import { formatDuration } from '../utils/format';
import {
  deriveGenreAlbums,
  filterTracksByGenre,
  HOME_GENRE_CATEGORIES,
  type HomeGenreCategory,
} from '../utils/genres';
import { Artwork } from '../components/Artwork';
import { GSoundLogo } from '../components/GSoundLogo';
import { PlaylistCard, TrackCard, TrackRow } from '../components/PlayerControls';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
}

const HomeGenreBrowser: React.FC = () => {
  const {
    tracks,
    playback,
    isOnline,
    catalogStatus,
    fetchGenreCatalog,
    saveCatalogTrack,
    playTrack,
    togglePlayback,
    addToQueue,
    setActiveNav,
    setIsImportDialogOpen,
  } = useMusicApp();

  const [selectedGenre, setSelectedGenre] = useState<HomeGenreCategory>('Rock');
  const [genreCatalogTracks, setGenreCatalogTracks] = useState<CatalogSearchResultItem[]>([]);
  const [isLoadingGenre, setIsLoadingGenre] = useState(false);
  const [genreError, setGenreError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const localGenreTracks = useMemo(
    () => filterTracksByGenre(tracks, selectedGenre),
    [tracks, selectedGenre]
  );

  const localGenreAlbums = useMemo(
    () => deriveGenreAlbums(tracks, selectedGenre),
    [tracks, selectedGenre]
  );

  useEffect(() => {
    abortRef.current?.abort();
    setGenreError(null);

    if (!isOnline || !catalogStatus.configured) {
      setGenreCatalogTracks([]);
      setIsLoadingGenre(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoadingGenre(true);

    void fetchGenreCatalog(selectedGenre, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setGenreCatalogTracks(items);
          setIsLoadingGenre(false);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof CatalogSearchError && err.code === 'not_configured') {
          setGenreCatalogTracks([]);
        } else {
          setGenreError(err instanceof Error ? err.message : 'Unable to load genre tracks.');
        }
        setIsLoadingGenre(false);
      });

    return () => controller.abort();
  }, [selectedGenre, isOnline, catalogStatus.configured, fetchGenreCatalog]);

  const catalogAlbums = useMemo(() => {
    const map = new Map<
      string,
      { name: string; artist: string; artworkUrl: string | null; items: CatalogSearchResultItem[] }
    >();
    for (const item of genreCatalogTracks) {
      const albumName = item.album || 'Single';
      const key = `${albumName.toLowerCase()}::${item.artist.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        if (!existing.artworkUrl && item.artworkUrl) existing.artworkUrl = item.artworkUrl;
      } else {
        map.set(key, {
          name: albumName,
          artist: item.artist,
          artworkUrl: item.artworkUrl,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).slice(0, 6);
  }, [genreCatalogTracks]);

  const handlePlayCatalogItem = async (item: CatalogSearchResultItem, playNow: boolean) => {
    const saved = await saveCatalogTrack(item);
    if (playNow) {
      if (playback.currentTrackId === saved.id) {
        await togglePlayback();
      } else {
        await playTrack(saved, [saved.id], 0);
      }
    } else {
      addToQueue(saved, false);
    }
  };

  const cycleNextGenre = () => {
    const idx = HOME_GENRE_CATEGORIES.indexOf(selectedGenre);
    setSelectedGenre(HOME_GENRE_CATEGORIES[(idx + 1) % HOME_GENRE_CATEGORIES.length]);
  };

  return (
    <section aria-label="Browse by genre" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">Browse Genres</h3>
        <button
          type="button"
          onClick={cycleNextGenre}
          aria-label={`Current genre ${selectedGenre}. Tap to cycle next genre`}
          className="min-h-[30px] px-3 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
        >
          {selectedGenre}
        </button>
      </div>

      {/* Category chips */}
      <div
        role="tablist"
        aria-label="Music genres and decades"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {HOME_GENRE_CATEGORIES.map((genre) => {
          const active = selectedGenre === genre;
          return (
            <button
              key={genre}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedGenre(genre)}
              className={`min-h-[40px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 glass-press ${
                active
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'glass-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {genre}
            </button>
          );
        })}
      </div>

      {/* Albums in selected genre */}
      {(localGenreAlbums.length > 0 || catalogAlbums.length > 0) && (
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            {selectedGenre} Albums
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {localGenreAlbums.slice(0, 5).map((album, idx) => (
              <button
                key={`local_alb_${album.name}_${idx}`}
                type="button"
                onClick={() => {
                  const first = tracks.find((t) => t.id === album.trackIds[0]);
                  if (first) void playTrack(first, album.trackIds, 0);
                }}
                className="glass-surface ios-spring-card rounded-[18px] p-3 text-left flex flex-col gap-2.5"
              >
                <Artwork
                  artworkUrl={album.artworkUrl}
                  artworkBlobKey={album.artworkBlobKey}
                  alt={`${album.name} album art`}
                  sizeClass="w-full aspect-square"
                  radiusClass="rounded-[12px]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate text-[var(--text-primary)]">
                    {album.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                    {album.artist ?? 'Unknown Artist'}
                  </p>
                </div>
              </button>
            ))}

            {catalogAlbums.slice(0, Math.max(0, 5 - localGenreAlbums.length)).map((album, idx) => (
              <button
                key={`cat_alb_${album.name}_${idx}`}
                type="button"
                onClick={() => {
                  if (album.items[0]) void handlePlayCatalogItem(album.items[0], true);
                }}
                className="glass-surface ios-spring-card rounded-[18px] p-3 text-left flex flex-col gap-2.5"
              >
                <Artwork
                  artworkUrl={album.artworkUrl}
                  alt={`${album.name} cover`}
                  sizeClass="w-full aspect-square"
                  radiusClass="rounded-[12px]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate text-[var(--text-primary)]">
                    {album.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                    {album.artist}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Songs in selected genre */}
      <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
        {localGenreTracks.map((track, idx) => (
          <TrackRow
            key={track.id}
            track={track}
            index={idx}
            queueContextIds={localGenreTracks.map((t) => t.id)}
          />
        ))}

        {isLoadingGenre && (
          <div className="p-6 flex items-center justify-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading {selectedGenre} tracks...</span>
          </div>
        )}

        {!isLoadingGenre &&
          genreCatalogTracks.map((item) => {
            const savedMatch = tracks.find(
              (t) =>
                t.providerTrackId === item.providerTrackId &&
                (t.source === 'youtube' || t.source === 'licensed_provider')
            );
            const isPlayingItem =
              savedMatch && playback.currentTrackId === savedMatch.id && playback.isPlaying;

            return (
              <div
                key={`gen_${item.providerTrackId}`}
                className="flex items-center gap-3 px-3 py-2.5 rounded-[16px] ios-row-spring hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              >
                <button
                  type="button"
                  disabled={!item.isPlayable}
                  onClick={() => item.isPlayable && void handlePlayCatalogItem(item, true)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left disabled:cursor-default"
                >
                  <Artwork
                    artworkUrl={item.artworkUrl}
                    alt={`${item.title} artwork`}
                    sizeClass="w-11 h-11"
                    radiusClass="rounded-[12px]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {item.artist} · {item.album}
                    </p>
                  </div>
                </button>
                <span className="font-mono-tabular text-xs text-[var(--text-muted)] hidden sm:inline shrink-0">
                  {formatDuration(item.durationSeconds)}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.isPlayable && (
                    <button
                      type="button"
                      onClick={() => void handlePlayCatalogItem(item, true)}
                      aria-label={isPlayingItem ? `Pause ${item.title}` : `Play ${item.title}`}
                      className="min-h-[40px] px-3.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-base)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press"
                    >
                      {isPlayingItem ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 translate-x-[1px]" />
                      )}
                      <span className="hidden sm:inline">{isPlayingItem ? 'Pause' : 'Play'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!item.isPlayable}
                    onClick={() => void handlePlayCatalogItem(item, false)}
                    aria-label={`Add ${item.title} to queue`}
                    className="min-h-[40px] min-w-[40px] rounded-full glass-surface flex items-center justify-center text-[var(--text-primary)] glass-press disabled:opacity-35"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${item.title} on YouTube`}
                      className="min-h-[40px] min-w-[40px] rounded-full glass-surface flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}

        {!isLoadingGenre &&
          localGenreTracks.length === 0 &&
          genreCatalogTracks.length === 0 && (
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No {selectedGenre} songs loaded yet
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {genreError
                    ? genreError
                    : !isOnline
                      ? `Import ${selectedGenre} MP3, M4A, or WAV files to browse them offline.`
                      : `No tracks returned for ${selectedGenre}. Import local files or try another category.`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsImportDialogOpen(true)}
                  className="min-h-[40px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] glass-press"
                >
                  Import audio
                </button>
                {isOnline && !catalogStatus.configured && (
                  <button
                    type="button"
                    onClick={() => setActiveNav('settings')}
                    className="min-h-[40px] px-4 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
                  >
                    Catalog setup
                  </button>
                )}
              </div>
            </div>
          )}
      </div>
    </section>
  );
};

export const HomePage: React.FC = () => {
  const {
    tracks,
    tracksById,
    playlists,
    historyMap,
    setActiveNav,
    setSelectedPlaylistId,
    setIsImportDialogOpen,
    isOnline,
    spotifyStatus,
  } = useMusicApp();

  const recentTracks = useMemo(
    () =>
      Object.values(historyMap)
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
        .map((entry) => tracksById[entry.trackId])
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [historyMap, tracksById]
  );

  const offlineTracks = useMemo(
    () => tracks.filter((t) => t.isOfflineAvailable && t.localBlobKey),
    [tracks]
  );
  const favoriteTracks = useMemo(() => tracks.filter((t) => t.isFavorite), [tracks]);

  if (tracks.length === 0 && playlists.length === 0) {
    return (
      <div className="space-y-6">
        {/* Clean Welcome Card */}
        <section className="glass-panel rounded-[26px] p-6 sm:p-9">
          <div className="max-w-2xl space-y-5">
            <button
              type="button"
              onClick={() => setActiveNav(isOnline ? 'search' : 'library')}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/[0.04] dark:bg-white/[0.06] border border-[var(--glass-border)] text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
            >
              <Disc3 className="w-3.5 h-3.5" />
              <span>{isOnline ? 'Local Library & Open Catalog' : 'Offline Local Mode'}</span>
            </button>

            <div className="space-y-3">
              <GSoundLogo size="lg" showTagline />
              <h2 className="text-2xl sm:text-4xl font-bold text-[var(--text-primary)] leading-tight">
                Your personal music library
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Upload MP3, M4A, or WAV tracks for full-length offline playback, or search and stream full tracks online with synced lyrics.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsImportDialogOpen(true)}
                className="min-h-[46px] px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm inline-flex items-center gap-2 shadow-lg glass-press"
              >
                <Upload className="w-4 h-4" />
                <span>Import audio files</span>
              </button>

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setActiveNav('search')}
                title={isOnline ? 'Search YouTube Music catalog' : 'Online search is unavailable while offline'}
                className="min-h-[46px] px-5 py-2.5 rounded-full glass-surface text-[var(--text-primary)] font-semibold text-sm inline-flex items-center gap-2 glass-press disabled:opacity-45"
              >
                <Search className="w-4 h-4 text-[var(--accent)]" />
                <span>{isOnline ? 'Search YouTube Music' : 'Offline mode'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Genre categories */}
        <HomeGenreBrowser />

        {/* Core features overview */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setIsImportDialogOpen(true)}
            className="glass-surface ios-spring-card rounded-[22px] p-5 text-left space-y-3"
          >
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Full-Length Uploads
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Imported MP3, M4A, WAV, OGG, and FLAC files stay in IndexedDB so your full tracks play offline.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('search')}
            className="glass-surface ios-spring-card rounded-[22px] p-5 text-left space-y-3"
          >
            <div className="w-10 h-10 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Search className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Full-Length Streaming
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Search and stream full-length songs via YouTube Music, or connect Spotify in Settings.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('playlists')}
            className="glass-surface ios-spring-card rounded-[22px] p-5 text-left space-y-3"
          >
            <div className="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/10 text-[var(--text-primary)] flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Synced Lyrics &amp; Playlists
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Fetches synced lyrics from LRCLIB automatically, supports local .lrc files, and manages custom playlists.
              </p>
            </div>
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Greeting & summary shortcuts */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="pb-1.5">
            <GSoundLogo size="md" showTagline />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            {getGreeting()}
          </h2>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <button
              type="button"
              onClick={() => setActiveNav('library')}
              className="px-3 py-1 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
            >
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} in library
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('downloads')}
              className="px-3 py-1 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
            >
              {offlineTracks.length} verified offline
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsImportDialogOpen(true)}
          className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm inline-flex items-center gap-2 glass-press self-start sm:self-auto"
        >
          <Upload className="w-4 h-4" />
          <span>Import music</span>
        </button>
      </section>

      {/* Quick shortcut tiles */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveNav('library')}
          className="glass-surface ios-spring-card rounded-[20px] p-4 flex items-center gap-3.5 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-rose-500/15 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Favorites</p>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              {favoriteTracks.length} {favoriteTracks.length === 1 ? 'track' : 'tracks'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('downloads')}
          className="glass-surface ios-spring-card rounded-[20px] p-4 flex items-center gap-3.5 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Offline Downloads</p>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              {offlineTracks.length} available offline
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('playlists')}
          className="glass-surface ios-spring-card rounded-[20px] p-4 flex items-center gap-3.5 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <ListMusic className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Playlists</p>
            <p className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'}
            </p>
          </div>
        </button>
      </section>

      {/* Genre categories */}
      <HomeGenreBrowser />

      {/* Continue listening */}
      {recentTracks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">Continue Listening</h3>
            <button
              type="button"
              onClick={() => setActiveNav('library')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              View library
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {recentTracks.slice(0, 5).map((track, idx) => (
              <TrackCard
                key={track.id}
                track={track}
                queueContextIds={recentTracks.map((t) => t.id)}
                index={idx}
              />
            ))}
          </div>
        </section>
      )}

      {/* Playlists */}
      {playlists.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">Your Playlists</h3>
            <button
              type="button"
              onClick={() => setActiveNav('playlists')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Manage playlists
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {playlists.slice(0, 5).map((pl) => (
              <PlaylistCard
                key={pl.id}
                playlist={pl}
                onOpen={() => {
                  setSelectedPlaylistId(pl.id);
                  setActiveNav('playlists');
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently added / Offline library */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            {recentTracks.length > 0 ? 'Recently Added & Offline' : 'Your Tracks'}
          </h3>
          <button
            type="button"
            onClick={() => setActiveNav('downloads')}
            className="text-xs font-semibold text-[var(--accent)] hover:underline"
          >
            Manage storage
          </button>
        </div>
        <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
          {tracks.slice(0, 8).map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              queueContextIds={tracks.map((t) => t.id)}
            />
          ))}
        </div>
      </section>

      {/* Online Discovery card */}
      {isOnline && (
        <section className="glass-surface rounded-[22px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {spotifyStatus.connected ? 'Online & Spotify Search Ready' : 'Online Catalog Search'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">
              {spotifyStatus.connected
                ? `Signed in as ${spotifyStatus.profile?.displayName}. Search full-length YouTube Music tracks and Spotify Web API.`
                : 'Search full-length songs via YouTube Music or browse your imported local library.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('search')}
            className="min-h-[44px] px-4 py-2 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 glass-press shrink-0"
          >
            <Search className="w-4 h-4 text-[var(--accent)]" />
            <span>Open Search</span>
          </button>
        </section>
      )}
    </div>
  );
};
