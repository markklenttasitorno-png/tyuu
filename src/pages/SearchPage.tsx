import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Disc3,
  ExternalLink,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { CatalogSearchError } from '../services/catalogClient';
import { SpotifySearchError } from '../services/spotifyClient';
import type { CatalogSearchResultItem, SpotifySearchResultItem } from '../types/music';
import { formatDuration } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/PlayerControls';
import { EmptyState, ErrorState } from '../components/States';

type CatalogStatus =
  | 'idle'
  | 'not_configured'
  | 'loading'
  | 'results'
  | 'no_results'
  | 'offline'
  | 'rate_limited'
  | 'error';

type SpotifyUiStatus =
  | 'idle'
  | 'not_configured'
  | 'auth_required'
  | 'loading'
  | 'results'
  | 'no_results'
  | 'rate_limited'
  | 'error';

export const SearchPage: React.FC = () => {
  const {
    tracks,
    playback,
    isOnline,
    catalogStatus: catalogProviderStatus,
    searchCatalog,
    saveCatalogTrack,
    spotifyStatus,
    searchSpotify,
    saveSpotifyReferenceTrack,
    playTrack,
    togglePlayback,
    addToQueue,
    setActiveNav,
    setIsImportDialogOpen,
    connectSpotify,
    showToast,
  } = useMusicApp();

  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  // Public catalog state
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('idle');
  const [catalogResults, setCatalogResults] = useState<CatalogSearchResultItem[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogReqIdRef = useRef(0);
  const catalogAbortRef = useRef<AbortController | null>(null);

  // Optional Spotify state
  const [spotifyUiStatus, setSpotifyUiStatus] = useState<SpotifyUiStatus>('idle');
  const [spotifyResults, setSpotifyResults] = useState<SpotifySearchResultItem[]>([]);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const spotifyReqIdRef = useRef(0);
  const spotifyAbortRef = useRef<AbortController | null>(null);

  // Debounce typing cleanly (300ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      catalogAbortRef.current?.abort();
      spotifyAbortRef.current?.abort();
      setActiveQuery('');
      setCatalogResults([]);
      setCatalogError(null);
      setCatalogStatus(isOnline ? 'idle' : 'offline');
      setSpotifyResults([]);
      setSpotifyError(null);
      setSpotifyUiStatus('idle');
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveQuery(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, isOnline]);

  const executeCatalogSearch = useCallback(
    async (term: string) => {
      catalogAbortRef.current?.abort();
      if (!term) {
        setCatalogResults([]);
        setCatalogError(null);
        setCatalogStatus(isOnline ? 'idle' : 'offline');
        return;
      }

      if (!isOnline) {
        setCatalogResults([]);
        setCatalogError(null);
        setCatalogStatus('offline');
        return;
      }

      if (!catalogProviderStatus.configured) {
        setCatalogResults([]);
        setCatalogError(catalogProviderStatus.reason);
        setCatalogStatus('not_configured');
        return;
      }

      const controller = new AbortController();
      catalogAbortRef.current = controller;
      const reqId = ++catalogReqIdRef.current;

      setCatalogStatus('loading');
      setCatalogError(null);

      try {
        const results = await searchCatalog(term, controller.signal);
        if (reqId !== catalogReqIdRef.current) return;
        setCatalogResults(results);
        setCatalogStatus(results.length === 0 ? 'no_results' : 'results');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (reqId !== catalogReqIdRef.current) return;

        if (err instanceof CatalogSearchError && err.code === 'not_configured') {
          setCatalogStatus('not_configured');
          setCatalogError(err.message);
        } else if (err instanceof CatalogSearchError && err.code === 'rate_limited') {
          setCatalogStatus('rate_limited');
          setCatalogError(err.message);
        } else {
          setCatalogStatus('error');
          setCatalogError(
            err instanceof Error ? err.message : 'Catalog search failed. Please retry.'
          );
        }
        setCatalogResults([]);
      }
    },
    [isOnline, catalogProviderStatus.configured, catalogProviderStatus.reason, searchCatalog]
  );

  const executeSpotifySearch = useCallback(
    async (term: string) => {
      spotifyAbortRef.current?.abort();
      if (!term || !isOnline) {
        setSpotifyResults([]);
        setSpotifyError(null);
        setSpotifyUiStatus('idle');
        return;
      }

      if (!spotifyStatus.configured) {
        setSpotifyResults([]);
        setSpotifyError(null);
        setSpotifyUiStatus('not_configured');
        return;
      }

      if (!spotifyStatus.connected) {
        setSpotifyResults([]);
        setSpotifyError(null);
        setSpotifyUiStatus('auth_required');
        return;
      }

      const controller = new AbortController();
      spotifyAbortRef.current = controller;
      const reqId = ++spotifyReqIdRef.current;

      setSpotifyUiStatus('loading');
      setSpotifyError(null);

      try {
        const results = await searchSpotify(term, controller.signal);
        if (reqId !== spotifyReqIdRef.current) return;
        setSpotifyResults(results);
        setSpotifyUiStatus(results.length === 0 ? 'no_results' : 'results');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (reqId !== spotifyReqIdRef.current) return;

        if (err instanceof SpotifySearchError) {
          if (err.code === 'auth_required') setSpotifyUiStatus('auth_required');
          else if (err.code === 'rate_limited') setSpotifyUiStatus('rate_limited');
          else if (err.code === 'not_configured') setSpotifyUiStatus('not_configured');
          else setSpotifyUiStatus('error');
          setSpotifyError(err.message);
        } else {
          setSpotifyUiStatus('error');
          setSpotifyError(err instanceof Error ? err.message : 'Could not search Spotify.');
        }
        setSpotifyResults([]);
      }
    },
    [isOnline, searchSpotify, spotifyStatus.configured, spotifyStatus.connected]
  );

  useEffect(() => {
    if (!activeQuery) return;
    void executeCatalogSearch(activeQuery);
    void executeSpotifySearch(activeQuery);
  }, [activeQuery, executeCatalogSearch, executeSpotifySearch]);

  useEffect(() => {
    return () => {
      catalogAbortRef.current?.abort();
      spotifyAbortRef.current?.abort();
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed === activeQuery) {
      void executeCatalogSearch(trimmed);
      void executeSpotifySearch(trimmed);
    } else {
      setActiveQuery(trimmed);
    }
  };

  const handleClear = () => {
    catalogAbortRef.current?.abort();
    spotifyAbortRef.current?.abort();
    setQuery('');
    setActiveQuery('');
    setCatalogResults([]);
    setCatalogError(null);
    setCatalogStatus(isOnline ? 'idle' : 'offline');
    setSpotifyResults([]);
    setSpotifyError(null);
    setSpotifyUiStatus('idle');
  };

  const localMatches = activeQuery
    ? tracks.filter((t) => {
        const hay = `${t.title} ${t.artist ?? ''} ${t.album ?? ''}`.toLowerCase();
        return hay.includes(activeQuery.toLowerCase());
      })
    : [];

  const handleCatalogPlayOrQueue = async (item: CatalogSearchResultItem, playNow: boolean) => {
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

  const handleSpotifyPlayOrAdd = async (item: SpotifySearchResultItem, playNow: boolean) => {
    const refTrack = await saveSpotifyReferenceTrack(item);
    if (playNow) {
      if (!spotifyStatus.canStreamInBrowser) {
        showToast({
          kind: 'info',
          title: 'Playback requires Spotify Premium',
          description: 'Added reference to your library. Open in Spotify to listen.',
        });
        return;
      }
      await playTrack(refTrack, [refTrack.id], 0);
    } else {
      addToQueue(refTrack, false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search form with Enter submit, explicit Search button, and Clear */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isOnline
                ? 'Search real songs, artists, or albums on YouTube Music...'
                : 'Offline: search your local downloaded library...'
            }
            aria-label="Search music"
            className="w-full min-h-[48px] pl-11 pr-11 rounded-full glass-panel text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search query"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={!query.trim()}
          className="min-h-[48px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold glass-press shrink-0 disabled:opacity-40"
        >
          Search
        </button>
      </form>

      {/* Offline state banner for online catalog search */}
      {!isOnline && (
        <div
          role="status"
          className="glass-surface rounded-[20px] p-5 border border-amber-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <WifiOff className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Online search is unavailable while offline
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                You can still search and play tracks stored on this device, or manage Offline Downloads.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('downloads')}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold shrink-0"
          >
            Go to Downloads
          </button>
        </div>
      )}

      {!activeQuery ? (
        <div className="space-y-4">
          <EmptyState
            icon={<Search className="w-6 h-6" />}
            title={isOnline ? 'Search songs, artists, or albums' : 'Search offline library'}
            description={
              isOnline
                ? 'Type any song or artist to search your uploaded library and full-length streaming tracks.'
                : 'Type a title, artist, or album to filter tracks stored on this device.'
            }
          />
          {isOnline && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-[var(--text-muted)] mr-1">Try searching:</span>
              {['Bohemian Rhapsody', 'Billie Eilish', 'The Weeknd'].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setQuery(suggestion);
                    setActiveQuery(suggestion);
                  }}
                  className="min-h-[36px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Local Library Matches (works offline & online) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Local &amp; Saved Library
              </h2>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                {localMatches.length} {localMatches.length === 1 ? 'match' : 'matches'}
              </span>
            </div>

            {localMatches.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] glass-surface rounded-[18px] p-5">
                No tracks in your local library match &ldquo;{activeQuery}&rdquo;.
              </p>
            ) : (
              <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
                {localMatches.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    queueContextIds={localMatches.map((t) => t.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* YouTube Music Songs Catalog */}
          {isOnline && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  YouTube Music Songs
                </h2>
                <span className="text-xs text-[var(--text-secondary)]">
                  Full Songs
                </span>
              </div>

              {catalogStatus === 'not_configured' ? (
                <div className="glass-surface rounded-[20px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Catalog provider key not configured
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      {catalogError ||
                        'Configure catalog settings or import your own MP3, M4A, or WAV files.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsImportDialogOpen(true)}
                      className="min-h-[44px] px-4 py-2 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Import audio
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveNav('settings')}
                      className="min-h-[44px] px-4 py-2 rounded-full glass-surface text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Settings
                    </button>
                  </div>
                </div>
              ) : catalogStatus === 'loading' ? (
                <div
                  role="status"
                  className="glass-surface rounded-[20px] p-8 flex items-center justify-center gap-3"
                >
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
                  <span className="text-sm text-[var(--text-secondary)]">
                    Searching YouTube Music for &ldquo;{activeQuery}&rdquo;...
                  </span>
                </div>
              ) : catalogStatus === 'rate_limited' ? (
                <div
                  role="alert"
                  className="glass-surface rounded-[20px] p-5 border border-amber-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Catalog search rate limit reached
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {catalogError || 'Please wait a moment before searching again.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void executeCatalogSearch(activeQuery)}
                    className="min-h-[40px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : catalogStatus === 'error' ? (
                <ErrorState
                  title="Online catalog search failed"
                  description={catalogError || 'Could not retrieve catalog results.'}
                  onRetry={() => void executeCatalogSearch(activeQuery)}
                />
              ) : catalogStatus === 'no_results' ? (
                <p className="text-sm text-[var(--text-secondary)] glass-surface rounded-[18px] p-5">
                  No catalog tracks found for &ldquo;{activeQuery}&rdquo;. Try another artist or song title.
                </p>
              ) : catalogStatus === 'results' ? (
                <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
                  {catalogResults.map((item) => {
                    const savedMatch = tracks.find(
                      (t) =>
                        t.providerTrackId === item.providerTrackId &&
                        (t.source === 'youtube' || t.source === 'licensed_provider')
                    );
                    const isPlayingTrack =
                      savedMatch &&
                      playback.currentTrackId === savedMatch.id &&
                      playback.isPlaying;

                    return (
                      <div
                        key={item.providerTrackId}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-[16px] ios-row-spring hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                      >
                        <button
                          type="button"
                          disabled={!item.isPlayable}
                          onClick={() => item.isPlayable && void handleCatalogPlayOrQueue(item, true)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left disabled:cursor-default"
                        >
                          <Artwork
                            artworkUrl={item.artworkUrl}
                            alt={`${item.title} cover`}
                            sizeClass="w-11 h-11"
                            radiusClass="rounded-[12px]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex items-center gap-1.5">
                              <span className="truncate">{item.artist}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate hidden sm:inline">{item.album}</span>
                              {item.isPlayable && (
                                <>
                                  <span aria-hidden="true" className="hidden sm:inline">
                                    ·
                                  </span>
                                  <span className="text-[var(--accent)] shrink-0">Full Track</span>
                                </>
                              )}
                            </p>
                          </div>
                        </button>

                        <span className="font-mono-tabular text-xs text-[var(--text-muted)] hidden sm:inline shrink-0">
                          {formatDuration(item.durationSeconds)}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.isPlayable ? (
                            <button
                              type="button"
                              onClick={() => void handleCatalogPlayOrQueue(item, true)}
                              aria-label={
                                isPlayingTrack
                                  ? `Pause ${item.title}`
                                  : `Play ${item.title}`
                              }
                              className="min-h-[40px] px-3.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press"
                            >
                              {isPlayingTrack ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 translate-x-[1px]" />
                              )}
                              <span className="hidden sm:inline">
                                {isPlayingTrack ? 'Pause' : 'Play'}
                              </span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={!item.isPlayable}
                            onClick={() => void handleCatalogPlayOrQueue(item, false)}
                            aria-label={`Add ${item.title} to queue`}
                            title="Add track to queue"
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
                              className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 glass-press"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span className="hidden md:inline">Open</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          )}

          {/* Optional Spotify Catalog Section */}
          {isOnline && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Spotify Catalog (Optional)
                </h2>
                {spotifyStatus.connected && (
                  <span className="text-xs text-[var(--text-secondary)]">
                    Official Spotify Web API
                  </span>
                )}
              </div>

              {spotifyUiStatus === 'not_configured' || spotifyUiStatus === 'auth_required' ? (
                <div className="glass-surface rounded-[20px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {spotifyStatus.configured
                        ? 'Spotify account not linked'
                        : 'Spotify integration not configured'}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      {spotifyStatus.configured
                        ? 'Optionally connect Spotify to search your Spotify catalog here.'
                        : 'Public catalog search above works without Spotify. Add Spotify developer keys in Settings if desired.'}
                    </p>
                  </div>
                  {spotifyStatus.configured ? (
                    <button
                      type="button"
                      onClick={() => void connectSpotify()}
                      className="min-h-[44px] px-4 py-2 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] shrink-0"
                    >
                      Connect Spotify
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveNav('settings')}
                      className="min-h-[44px] px-4 py-2 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] shrink-0"
                    >
                      Open Settings
                    </button>
                  )}
                </div>
              ) : spotifyUiStatus === 'loading' ? (
                <div className="glass-surface rounded-[20px] p-6 flex items-center justify-center gap-3">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
                  <span className="text-sm text-[var(--text-secondary)]">Searching Spotify...</span>
                </div>
              ) : spotifyUiStatus === 'rate_limited' || spotifyUiStatus === 'error' ? (
                <ErrorState
                  title="Spotify search error"
                  description={spotifyError || 'Could not reach Spotify search.'}
                  onRetry={() => void executeSpotifySearch(activeQuery)}
                />
              ) : spotifyUiStatus === 'no_results' ? (
                <p className="text-sm text-[var(--text-secondary)] glass-surface rounded-[18px] p-5">
                  No Spotify tracks found for &ldquo;{activeQuery}&rdquo;.
                </p>
              ) : spotifyUiStatus === 'results' ? (
                <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
                  {spotifyResults.map((item) => (
                    <div
                      key={item.providerTrackId}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-[16px] ios-row-spring hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                    >
                      <Artwork
                        artworkUrl={item.artworkUrl}
                        alt={`${item.title} cover`}
                        sizeClass="w-11 h-11"
                        radiusClass="rounded-[12px]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {item.artist} · {item.album} · Spotify
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs text-[var(--text-muted)] hidden sm:inline shrink-0">
                        {formatDuration(item.durationSeconds)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {spotifyStatus.canStreamInBrowser && item.isPlayable ? (
                          <button
                            type="button"
                            onClick={() => void handleSpotifyPlayOrAdd(item, true)}
                            aria-label={`Play ${item.title} via Spotify`}
                            className="min-h-[40px] px-3.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Play</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void handleSpotifyPlayOrAdd(item, false)}
                          aria-label={`Add ${item.title} reference to library and queue`}
                          className="min-h-[40px] min-w-[40px] rounded-full glass-surface flex items-center justify-center text-[var(--text-primary)] glass-press"
                          title="Save Spotify reference to library"
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.title} in Spotify`}
                          className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 glass-press"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Open in Spotify</span>
                        </a>
                      </div>
                    </div>
                  ))}
                  <div className="px-3 py-2 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
                    <Disc3 className="w-3.5 h-3.5" />
                    <span>
                      Metadata provided by Spotify. Offline downloads remain exclusively inside official Spotify apps.
                    </span>
                  </div>
                </div>
              ) : null}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
