import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../types/music';
import {
  buildRecentExcludeList,
  isSameTrackIdentity,
  normalizeMatchText,
  pickSimilarTracksBatch,
  shouldAutoplaySimilarOnTrackEnd,
} from './similarRadio';

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: overrides.id ?? 't1',
    title: overrides.title ?? 'Song',
    artist: overrides.artist ?? 'Artist',
    album: overrides.album ?? 'Album',
    durationSeconds: overrides.durationSeconds ?? 210,
    artworkUrl: null,
    artworkBlobKey: null,
    source: 'youtube',
    providerTrackId: overrides.providerTrackId ?? 'vid1',
    remoteUrl: null,
    externalUrl: null,
    localBlobKey: null,
    fileSizeBytes: null,
    mimeType: null,
    fingerprint: null,
    isOfflineAvailable: false,
    isFavorite: false,
    genre: overrides.genre ?? null,
    year: overrides.year ?? null,
    createdAt: 0,
    updatedAt: 0,
  };
}

test('shouldAutoplaySimilarOnTrackEnd triggers only when no upcoming queued songs remain', () => {
  // Single finished track, repeat off -> autoplay similar radio!
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'off',
      queueTrackIds: ['t1'],
      queueIndex: 0,
      shuffle: false,
    }),
    true
  );

  // User still has a queued song ahead -> play user queue first!
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'off',
      queueTrackIds: ['t1', 't2'],
      queueIndex: 0,
      shuffle: false,
    }),
    false
  );

  // Reached last song of queue -> trigger similar radio
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'off',
      queueTrackIds: ['t1', 't2'],
      queueIndex: 1,
      shuffle: false,
    }),
    true
  );

  // Shuffle over multi-track user queue -> keep user queue cycling unless radio mode is active
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'off',
      queueTrackIds: ['t1', 't2', 't3'],
      queueIndex: 2,
      shuffle: true,
    }),
    false
  );
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'off',
      queueTrackIds: ['t1', 't2', 't3'],
      queueIndex: 2,
      shuffle: true,
      isRadioActive: true,
    }),
    true
  );

  // Repeat or autoplayNext off -> do not trigger radio
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: true,
      repeatMode: 'all',
      queueTrackIds: ['t1'],
      queueIndex: 0,
      shuffle: false,
    }),
    false
  );
  assert.equal(
    shouldAutoplaySimilarOnTrackEnd({
      autoplayNext: false,
      repeatMode: 'off',
      queueTrackIds: ['t1'],
      queueIndex: 0,
      shuffle: false,
    }),
    false
  );
});

test('normalizeMatchText strips YouTube noise words and parenthetical tags', () => {
  assert.equal(
    normalizeMatchText('About You (Official Audio) [HD Remaster]'),
    'about you'
  );
});

test('isSameTrackIdentity matches by providerTrackId or normalized title + artist', () => {
  assert.equal(
    isSameTrackIdentity(
      { title: 'A', artist: 'B', providerTrackId: 'yt_123' },
      { title: 'C', artist: 'D', providerTrackId: 'yt_123' }
    ),
    true
  );
  assert.equal(
    isSameTrackIdentity(
      { title: 'All I Ever Need (Official Video)', artist: 'Austin Mahone' },
      { title: 'All I Ever Need', artist: 'Austin Mahone' }
    ),
    true
  );
  assert.equal(
    isSameTrackIdentity(
      { title: 'Take On Me', artist: 'a-ha' },
      { title: 'Eyes Without A Face', artist: 'Billy Idol' }
    ),
    false
  );
});

test('buildRecentExcludeList collects current, recent radio, and queued tracks without duplicates', () => {
  const t1 = makeTrack({ id: 't1', title: 'About You', artist: 'The 1975', providerTrackId: 'v1' });
  const t2 = makeTrack({ id: 't2', title: 'Take On Me', artist: 'a-ha', providerTrackId: 'v2' });
  const t3 = makeTrack({ id: 't3', title: 'All I Ever Need', artist: 'Austin Mahone', providerTrackId: 'v3' });

  const { excludeTitles, excludeVideoIds } = buildRecentExcludeList({
    tracksById: { t1, t2, t3 },
    queueTrackIds: ['t1', 't2'],
    currentTrack: t1,
    recentAutoIds: ['t3'],
  });

  assert.deepEqual(excludeTitles, [
    'About You - The 1975',
    'All I Ever Need - Austin Mahone',
    'Take On Me - a-ha',
  ]);
  assert.deepEqual(excludeVideoIds, ['v1', 'v3', 'v2']);
});

test('pickSimilarTracksBatch picks multiple unique tracks excluding current, queued, and recent', () => {
  const current = makeTrack({ id: 'c', title: 'Lucid Dreams', artist: 'Juice WRLD', providerTrackId: 'v0' });
  const queued = makeTrack({ id: 'q', title: 'XO Tour Llif3', artist: 'Lil Uzi Vert', providerTrackId: 'v1' });
  const recent = makeTrack({ id: 'r', title: 'All Girls Are The Same', artist: 'Juice WRLD', providerTrackId: 'v2' });

  const candidates = [
    { title: 'Lucid Dreams (Official Audio)', artist: 'Juice WRLD', providerTrackId: 'v0' },
    { title: 'XO Tour Llif3', artist: 'Lil Uzi Vert', providerTrackId: 'v1' },
    { title: 'Robbery', artist: 'Juice WRLD', providerTrackId: 'v3' },
    { title: 'Robbery (Lyrics)', artist: 'Juice WRLD', providerTrackId: 'v3_dup' },
    { title: 'All Girls Are The Same', artist: 'Juice WRLD', providerTrackId: 'v2' },
    { title: 'SAD!', artist: 'XXXTENTACION', providerTrackId: 'v4' },
    { title: 'Ransom', artist: 'Lil Tecca', providerTrackId: 'v5' },
    { title: 'Mood', artist: '24kGoldn', providerTrackId: 'v6' },
    { title: 'Better Now', artist: 'Post Malone', providerTrackId: 'v7' },
    { title: 'Extra Track', artist: 'Someone', providerTrackId: 'v8' },
  ];

  const picked = pickSimilarTracksBatch({
    candidates,
    currentTrack: current,
    queuedTracks: [queued],
    recentTracks: [recent],
    limit: 5,
  });

  assert.deepEqual(
    picked.map((p) => p.title),
    ['Robbery', 'SAD!', 'Ransom', 'Mood', 'Better Now']
  );
});
