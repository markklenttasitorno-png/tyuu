import type {
  LibraryFilterTab,
  LibrarySortBy,
  PlayHistoryEntry,
  RepeatMode,
  Track,
} from '../types/music';

export interface AlbumSummary {
  name: string;
  artist: string | null;
  artworkUrl: string | null;
  artworkBlobKey: string | null;
  trackCount: number;
  trackIds: string[];
}

export interface ArtistSummary {
  name: string;
  trackCount: number;
  albumCount: number;
  artworkUrl: string | null;
  artworkBlobKey: string | null;
  trackIds: string[];
}

export function getNextQueueIndex(params: {
  queueLength: number;
  currentIndex: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  fromTrackEnd?: boolean;
  randomValue?: number;
  forwardOnlyOnOff?: boolean;
}): number | null {
  const {
    queueLength,
    currentIndex,
    repeatMode,
    shuffle,
    fromTrackEnd = false,
    randomValue = Math.random(),
    forwardOnlyOnOff = false,
  } = params;

  if (queueLength <= 0) return null;

  if (fromTrackEnd && repeatMode === 'one') {
    return currentIndex >= 0 && currentIndex < queueLength ? currentIndex : 0;
  }

  if (queueLength === 1) {
    if (repeatMode === 'all' || repeatMode === 'one') {
      return 0;
    }
    return null;
  }

  if (shuffle) {
    const candidates: number[] = [];
    if (repeatMode === 'off' && forwardOnlyOnOff) {
      for (let i = Math.max(0, currentIndex + 1); i < queueLength; i++) {
        candidates.push(i);
      }
      if (candidates.length === 0) {
        return null;
      }
    } else {
      for (let i = 0; i < queueLength; i++) {
        if (i !== currentIndex) candidates.push(i);
      }
    }
    const clamped = Math.max(0, Math.min(0.999999, randomValue));
    return candidates[Math.floor(clamped * candidates.length)];
  }

  const next = currentIndex + 1;
  if (next < queueLength) {
    return next;
  }
  if (repeatMode === 'all') {
    return 0;
  }
  return null;
}

export function getPreviousQueueIndex(params: {
  queueLength: number;
  currentIndex: number;
  currentTimeSeconds: number;
  repeatMode: RepeatMode;
}): { action: 'restart' | 'jump' | 'none'; index: number | null } {
  const { queueLength, currentIndex, currentTimeSeconds, repeatMode } = params;
  if (queueLength <= 0) return { action: 'none', index: null };

  if (currentTimeSeconds > 3 && currentIndex >= 0 && currentIndex < queueLength) {
    return { action: 'restart', index: currentIndex };
  }

  const prev = currentIndex - 1;
  if (prev >= 0) {
    return { action: 'jump', index: prev };
  }
  if (repeatMode === 'all') {
    return { action: 'jump', index: queueLength - 1 };
  }
  if (currentIndex >= 0 && currentIndex < queueLength) {
    return { action: 'restart', index: currentIndex };
  }
  return { action: 'none', index: null };
}

export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function filterAndSortTracks(params: {
  tracks: Track[];
  tab: LibraryFilterTab;
  sortBy: LibrarySortBy;
  query: string;
  historyMap: Record<string, PlayHistoryEntry>;
}): Track[] {
  const { tracks, tab, sortBy, query, historyMap } = params;
  const q = query.trim().toLowerCase();

  let filtered = tracks.filter((track) => {
    if (tab === 'downloads') {
      if (!track.isOfflineAvailable || !track.localBlobKey) return false;
    } else if (tab === 'favorites') {
      if (!track.isFavorite) return false;
    } else if (tab === 'local') {
      if (track.source !== 'local') return false;
    }

    if (!q) return true;
    const haystack = [track.title, track.artist ?? '', track.album ?? '']
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  filtered = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'recently_added':
        return b.createdAt - a.createdAt;
      case 'title':
        return a.title.localeCompare(b.title);
      case 'artist':
        return (a.artist ?? 'zzz').localeCompare(b.artist ?? 'zzz') || a.title.localeCompare(b.title);
      case 'album':
        return (a.album ?? 'zzz').localeCompare(b.album ?? 'zzz') || a.title.localeCompare(b.title);
      case 'last_played': {
        const aTime = historyMap[a.id]?.lastPlayedAt ?? 0;
        const bTime = historyMap[b.id]?.lastPlayedAt ?? 0;
        return bTime - aTime || b.createdAt - a.createdAt;
      }
    }
  });

  return filtered;
}

export function deriveAlbums(tracks: Track[]): AlbumSummary[] {
  const map = new Map<string, AlbumSummary>();
  for (const track of tracks) {
    const albumName = track.album?.trim() || 'Unknown Album';
    const key = `${albumName.toLowerCase()}::${(track.artist ?? 'Unknown Artist').toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.trackCount += 1;
      existing.trackIds.push(track.id);
      if (!existing.artworkUrl && track.artworkUrl) existing.artworkUrl = track.artworkUrl;
      if (!existing.artworkBlobKey && track.artworkBlobKey) existing.artworkBlobKey = track.artworkBlobKey;
    } else {
      map.set(key, {
        name: albumName,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        artworkBlobKey: track.artworkBlobKey,
        trackCount: 1,
        trackIds: [track.id],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function deriveArtists(tracks: Track[]): ArtistSummary[] {
  const map = new Map<string, ArtistSummary & { albums: Set<string> }>();
  for (const track of tracks) {
    const artistName = track.artist?.trim() || 'Unknown Artist';
    const key = artistName.toLowerCase();
    const albumKey = (track.album?.trim() || 'Unknown Album').toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.trackCount += 1;
      existing.trackIds.push(track.id);
      existing.albums.add(albumKey);
      existing.albumCount = existing.albums.size;
      if (!existing.artworkUrl && track.artworkUrl) existing.artworkUrl = track.artworkUrl;
      if (!existing.artworkBlobKey && track.artworkBlobKey) existing.artworkBlobKey = track.artworkBlobKey;
    } else {
      const albums = new Set<string>([albumKey]);
      map.set(key, {
        name: artistName,
        trackCount: 1,
        albumCount: 1,
        albums,
        artworkUrl: track.artworkUrl,
        artworkBlobKey: track.artworkBlobKey,
        trackIds: [track.id],
      });
    }
  }
  return Array.from(map.values())
    .map(({ albums: _albums, ...summary }) => summary)
    .sort((a, b) => a.name.localeCompare(b.name));
}
