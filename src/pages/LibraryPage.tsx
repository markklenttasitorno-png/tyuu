import React, { useMemo, useState } from 'react';
import { ArrowLeft, Disc3, Library, Search, User, X } from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import type { LibraryFilterTab, LibrarySortBy } from '../types/music';
import { deriveAlbums, deriveArtists, filterAndSortTracks } from '../utils/playbackQueue';
import { Artwork } from '../components/Artwork';
import { PlaylistCard, TrackRow } from '../components/PlayerControls';
import { EmptyState } from '../components/States';

const TABS: Array<{ id: LibraryFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'local', label: 'Local Files' },
];

export const LibraryPage: React.FC = () => {
  const {
    tracks,
    playlists,
    historyMap,
    setActiveNav,
    setSelectedPlaylistId,
    setIsImportDialogOpen,
  } = useMusicApp();

  const [tab, setTab] = useState<LibraryFilterTab>('all');
  const [sortBy, setSortBy] = useState<LibrarySortBy>('recently_added');
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedGroupTrackIds, setSelectedGroupTrackIds] = useState<{
    title: string;
    trackIds: string[];
  } | null>(null);

  const filteredTracks = useMemo(() => {
    const base = filterAndSortTracks({
      tracks,
      tab: tab === 'albums' || tab === 'artists' || tab === 'playlists' ? 'all' : tab,
      sortBy,
      query: filterQuery,
      historyMap,
    });
    if (selectedGroupTrackIds) {
      const set = new Set(selectedGroupTrackIds.trackIds);
      return base.filter((t) => set.has(t.id));
    }
    return base;
  }, [tracks, tab, sortBy, filterQuery, historyMap, selectedGroupTrackIds]);

  const albums = useMemo(() => deriveAlbums(tracks), [tracks]);
  const artists = useMemo(() => deriveArtists(tracks), [tracks]);

  return (
    <div className="space-y-5">
      {/* Filter tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setSelectedGroupTrackIds(null);
              }}
              className={`min-h-[40px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 glass-press ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'glass-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Local offline filter & sort toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter library (works offline)..."
            aria-label="Filter library"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-[14px] glass-surface text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] [&::-webkit-search-cancel-button]:hidden"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Clear library filter"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="library-sort" className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="library-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as LibrarySortBy)}
            className="min-h-[44px] px-3 rounded-[14px] glass-surface text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-raised)]"
          >
            <option value="recently_added">Recently added</option>
            <option value="title">Title</option>
            <option value="artist">Artist</option>
            <option value="album">Album</option>
            <option value="last_played">Last played</option>
          </select>
        </div>
      </div>

      {selectedGroupTrackIds && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedGroupTrackIds(null)}
            className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 glass-press"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
            {selectedGroupTrackIds.title}
          </h2>
        </div>
      )}

      {/* Playlists view */}
      {tab === 'playlists' && !selectedGroupTrackIds ? (
        playlists.length === 0 ? (
          <EmptyState
            icon={<Library className="w-6 h-6" />}
            title="No playlists yet"
            description="Create a playlist to organize local tracks and saved music."
            actionLabel="Go to Playlists"
            onAction={() => setActiveNav('playlists')}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {playlists.map((pl) => (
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
        )
      ) : tab === 'albums' && !selectedGroupTrackIds ? (
        albums.length === 0 ? (
          <EmptyState
            icon={<Disc3 className="w-6 h-6" />}
            title="No albums in library"
            description="Import audio files to see albums derived from embedded metadata."
            actionLabel="Import music"
            onAction={() => setIsImportDialogOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {albums
              .filter((a) => !filterQuery.trim() || a.name.toLowerCase().includes(filterQuery.toLowerCase()))
              .map((album, idx) => (
                <button
                  key={`${album.name}_${idx}`}
                  type="button"
                  onClick={() =>
                    setSelectedGroupTrackIds({
                      title: album.name,
                      trackIds: album.trackIds,
                    })
                  }
                  className="glass-surface ios-spring-card rounded-[20px] p-3.5 flex flex-col gap-3 text-left"
                >
                  <div className="aspect-square w-full">
                    <Artwork
                      artworkUrl={album.artworkUrl}
                      artworkBlobKey={album.artworkBlobKey}
                      alt={`${album.name} album art`}
                      sizeClass="w-full h-full"
                      radiusClass="rounded-[14px]"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate text-[var(--text-primary)]">{album.name}</p>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {album.artist ?? 'Unknown Artist'} · {album.trackCount} {album.trackCount === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>
                </button>
              ))}
          </div>
        )
      ) : tab === 'artists' && !selectedGroupTrackIds ? (
        artists.length === 0 ? (
          <EmptyState
            icon={<User className="w-6 h-6" />}
            title="No artists in library"
            description="Import audio files to browse by artist."
            actionLabel="Import music"
            onAction={() => setIsImportDialogOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {artists
              .filter((a) => !filterQuery.trim() || a.name.toLowerCase().includes(filterQuery.toLowerCase()))
              .map((artist, idx) => (
                <button
                  key={`${artist.name}_${idx}`}
                  type="button"
                  onClick={() =>
                    setSelectedGroupTrackIds({
                      title: artist.name,
                      trackIds: artist.trackIds,
                    })
                  }
                  className="glass-surface ios-spring-card rounded-[20px] p-3.5 flex flex-col gap-3 text-left"
                >
                  <div className="aspect-square w-full">
                    <Artwork
                      artworkUrl={artist.artworkUrl}
                      artworkBlobKey={artist.artworkBlobKey}
                      alt={`${artist.name} artwork`}
                      sizeClass="w-full h-full"
                      radiusClass="rounded-[14px]"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate text-[var(--text-primary)]">{artist.name}</p>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {artist.trackCount} {artist.trackCount === 1 ? 'track' : 'tracks'} · {artist.albumCount}{' '}
                      {artist.albumCount === 1 ? 'album' : 'albums'}
                    </p>
                  </div>
                </button>
              ))}
          </div>
        )
      ) : filteredTracks.length === 0 ? (
        <EmptyState
          icon={<Library className="w-6 h-6" />}
          title={tracks.length === 0 ? 'Your library is empty' : 'No matching tracks'}
          description={
            tracks.length === 0
              ? 'Import audio files from your device to get started.'
              : 'Try clearing your filter or switching tabs.'
          }
          actionLabel={tracks.length === 0 ? 'Import music' : undefined}
          onAction={tracks.length === 0 ? () => setIsImportDialogOpen(true) : undefined}
        />
      ) : (
        <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
          {filteredTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              queueContextIds={filteredTracks.map((t) => t.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
