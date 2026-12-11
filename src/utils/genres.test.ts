import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../types/music';
import {
  deriveGenreAlbums,
  filterTracksByGenre,
  HOME_GENRE_CATEGORIES,
  trackMatchesGenre,
} from './genres';

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: overrides.id ?? 't_1',
    title: overrides.title ?? 'Sample',
    artist: overrides.artist ?? 'Artist',
    album: overrides.album ?? 'Album',
    durationSeconds: 180,
    artworkUrl: null,
    artworkBlobKey: null,
    source: 'local',
    providerTrackId: null,
    remoteUrl: null,
    externalUrl: null,
    localBlobKey: 'aud_1',
    fileSizeBytes: 1000,
    mimeType: 'audio/mpeg',
    fingerprint: null,
    isOfflineAvailable: true,
    isFavorite: false,
    genre: null,
    year: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

test('HOME_GENRE_CATEGORIES exposes all 9 required categories', () => {
  assert.deepEqual(HOME_GENRE_CATEGORIES, [
    '80s',
    '2000s',
    'Rock',
    'Indie',
    'Metal',
    'Pop',
    'Hip Hop',
    'Rap',
    'Electronic',
  ]);
});

test('trackMatchesGenre matches decade years and normalized genre tags', () => {
  const track80s = makeTrack({ id: 't80', year: 1984, genre: ['Synthpop'] });
  const track2000s = makeTrack({ id: 't00', year: 2005, genre: ['Alternative Rock'] });
  const hipHop = makeTrack({ id: 'thh', genre: ['Hip-Hop'] });
  const metal = makeTrack({ id: 'tm', genre: ['Heavy Metal'] });
  const elec = makeTrack({ id: 'te', genre: ['House / Electronic'] });

  assert.equal(trackMatchesGenre(track80s, '80s'), true);
  assert.equal(trackMatchesGenre(track80s, '2000s'), false);
  assert.equal(trackMatchesGenre(track2000s, '2000s'), true);
  assert.equal(trackMatchesGenre(track2000s, 'Rock'), true);
  assert.equal(trackMatchesGenre(hipHop, 'Hip Hop'), true);
  assert.equal(trackMatchesGenre(hipHop, 'Rap'), true);
  assert.equal(trackMatchesGenre(metal, 'Metal'), true);
  assert.equal(trackMatchesGenre(elec, 'Electronic'), true);
});

test('filterTracksByGenre and deriveGenreAlbums group matching songs and albums', () => {
  const tracks = [
    makeTrack({ id: '1', title: 'Track A', album: 'Neon', artist: 'Band 1', genre: ['Indie'] }),
    makeTrack({ id: '2', title: 'Track B', album: 'Neon', artist: 'Band 1', genre: ['Indie Rock'] }),
    makeTrack({ id: '3', title: 'Track C', album: 'Pulse', artist: 'DJ', genre: ['Techno'] }),
  ];

  const indieTracks = filterTracksByGenre(tracks, 'Indie');
  assert.equal(indieTracks.length, 2);

  const indieAlbums = deriveGenreAlbums(tracks, 'Indie');
  assert.equal(indieAlbums.length, 1);
  assert.equal(indieAlbums[0].name, 'Neon');
  assert.equal(indieAlbums[0].trackCount, 2);
});
