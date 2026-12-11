import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlayHistoryEntry, Track } from '../types/music';
import {
  deriveAlbums,
  deriveArtists,
  filterAndSortTracks,
  getNextQueueIndex,
  getPreviousQueueIndex,
  reorderList,
} from './playbackQueue';

function makeTrack(overrides: Partial<Track> & { id: string; title: string }): Track {
  return {
    artist: null,
    album: null,
    durationSeconds: 180,
    artworkUrl: null,
    artworkBlobKey: null,
    source: 'local',
    providerTrackId: null,
    remoteUrl: null,
    externalUrl: null,
    localBlobKey: 'blob_1',
    fileSizeBytes: 1024,
    mimeType: 'audio/mpeg',
    fingerprint: null,
    isOfflineAvailable: true,
    isFavorite: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

test('getNextQueueIndex handles off, all, one, and shuffle modes', () => {
  assert.equal(
    getNextQueueIndex({ queueLength: 3, currentIndex: 0, repeatMode: 'off', shuffle: false }),
    1
  );
  assert.equal(
    getNextQueueIndex({ queueLength: 3, currentIndex: 2, repeatMode: 'off', shuffle: false }),
    null
  );
  assert.equal(
    getNextQueueIndex({ queueLength: 3, currentIndex: 2, repeatMode: 'all', shuffle: false }),
    0
  );
  assert.equal(
    getNextQueueIndex({
      queueLength: 3,
      currentIndex: 1,
      repeatMode: 'one',
      shuffle: false,
      fromTrackEnd: true,
    }),
    1
  );
  const shuffled = getNextQueueIndex({
    queueLength: 4,
    currentIndex: 2,
    repeatMode: 'off',
    shuffle: true,
    randomValue: 0.5,
  });
  assert.notEqual(shuffled, 2);
  assert.ok(shuffled !== null && shuffled >= 0 && shuffled < 4);

  assert.equal(
    getNextQueueIndex({
      queueLength: 1,
      currentIndex: 0,
      repeatMode: 'off',
      shuffle: false,
      fromTrackEnd: false,
    }),
    null
  );
  assert.equal(
    getNextQueueIndex({
      queueLength: 2,
      currentIndex: 1,
      repeatMode: 'off',
      shuffle: true,
      forwardOnlyOnOff: true,
    }),
    null
  );
});

test('getPreviousQueueIndex restarts after 3 seconds or jumps back earlier', () => {
  assert.deepEqual(
    getPreviousQueueIndex({
      queueLength: 3,
      currentIndex: 1,
      currentTimeSeconds: 8,
      repeatMode: 'off',
    }),
    { action: 'restart', index: 1 }
  );
  assert.deepEqual(
    getPreviousQueueIndex({
      queueLength: 3,
      currentIndex: 1,
      currentTimeSeconds: 1.5,
      repeatMode: 'off',
    }),
    { action: 'jump', index: 0 }
  );
  assert.deepEqual(
    getPreviousQueueIndex({
      queueLength: 3,
      currentIndex: 0,
      currentTimeSeconds: 1,
      repeatMode: 'all',
    }),
    { action: 'jump', index: 2 }
  );
});

test('reorderList moves items without mutating input array', () => {
  const input = ['a', 'b', 'c', 'd'];
  const moved = reorderList(input, 0, 2);
  assert.deepEqual(moved, ['b', 'c', 'a', 'd']);
  assert.deepEqual(input, ['a', 'b', 'c', 'd']);
});

test('filterAndSortTracks filters tabs, search query, and sorts accurately', () => {
  const tracks: Track[] = [
    makeTrack({ id: 't1', title: 'Breeze', artist: 'Alpha', createdAt: 100, isFavorite: true }),
    makeTrack({
      id: 't2',
      title: 'Aurora',
      artist: 'Zeta',
      createdAt: 300,
      source: 'spotify',
      localBlobKey: null,
      isOfflineAvailable: false,
    }),
    makeTrack({ id: 't3', title: 'Cascade', artist: 'Beta', createdAt: 200 }),
  ];
  const historyMap: Record<string, PlayHistoryEntry> = {
    t1: { trackId: 't1', lastPlayedAt: 500, playCount: 2, lastPositionSeconds: 10 },
    t3: { trackId: 't3', lastPlayedAt: 900, playCount: 1, lastPositionSeconds: 0 },
  };

  assert.deepEqual(
    filterAndSortTracks({ tracks, tab: 'downloads', sortBy: 'title', query: '', historyMap }).map(
      (t) => t.id
    ),
    ['t1', 't3']
  );
  assert.deepEqual(
    filterAndSortTracks({ tracks, tab: 'favorites', sortBy: 'title', query: '', historyMap }).map(
      (t) => t.id
    ),
    ['t1']
  );
  assert.deepEqual(
    filterAndSortTracks({ tracks, tab: 'all', sortBy: 'last_played', query: '', historyMap }).map(
      (t) => t.id
    ),
    ['t3', 't1', 't2']
  );
  assert.deepEqual(
    filterAndSortTracks({ tracks, tab: 'all', sortBy: 'title', query: 'aur', historyMap }).map(
      (t) => t.id
    ),
    ['t2']
  );
});

test('deriveAlbums and deriveArtists group tracks and handle missing metadata gracefully', () => {
  const tracks: Track[] = [
    makeTrack({ id: '1', title: 'One', artist: 'Nora', album: 'Nightfall' }),
    makeTrack({ id: '2', title: 'Two', artist: 'Nora', album: 'Nightfall' }),
    makeTrack({ id: '3', title: 'Three', artist: null, album: null }),
  ];

  const albums = deriveAlbums(tracks);
  assert.equal(albums.length, 2);
  assert.equal(albums.find((a) => a.name === 'Nightfall')?.trackCount, 2);
  assert.equal(albums.find((a) => a.name === 'Unknown Album')?.trackCount, 1);

  const artists = deriveArtists(tracks);
  assert.equal(artists.length, 2);
  assert.equal(artists.find((a) => a.name === 'Nora')?.albumCount, 1);
  assert.equal(artists.find((a) => a.name === 'Unknown Artist')?.trackCount, 1);
});
