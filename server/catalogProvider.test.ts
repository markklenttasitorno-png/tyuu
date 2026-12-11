import test from 'node:test';
import assert from 'node:assert/strict';
import { getCatalogStatus, mapAudiusTrack, mapJamendoTrack, calculateMatchScore } from './catalogProvider';

test('getCatalogStatus works out-of-the-box via Audius/Archive when JAMENDO_CLIENT_ID is unset', () => {
  const prev = process.env.JAMENDO_CLIENT_ID;
  delete process.env.JAMENDO_CLIENT_ID;
  try {
    const status = getCatalogStatus();
    assert.equal(status.configured, true);
    assert.equal(status.jamendoConfigured, false);
  } finally {
    if (prev !== undefined) process.env.JAMENDO_CLIENT_ID = prev;
  }
});

test('calculateMatchScore ranks exact matches higher than partial matches', () => {
  const track1 = { title: 'Daft Punk - One More Time', artist: 'Daft Punk' };
  const track2 = { title: 'Random Song', artist: 'Unknown' };

  const score1 = calculateMatchScore(track1, 'daft punk');
  const score2 = calculateMatchScore(track2, 'daft punk');

  assert.ok(score1 > score2);
  assert.equal(score2, 0);
});

test('mapAudiusTrack normalizes full-track stream URL, artwork, genres, and duration', () => {
  const mapped = mapAudiusTrack({
    id: '93v00',
    title: 'Star Hunter (Cinematic Synthwave)',
    duration: 292,
    genre: 'Electronic',
    tags: 'synthwave,80s,cinematic',
    release_date: '2022-08-29T17:01:00Z',
    permalink: '/artist/star-hunter',
    is_streamable: true,
    is_stream_gated: false,
    is_downloadable: true,
    access: { stream: true, download: true },
    artwork: { '480x480': 'https://example.com/art-480.jpg' },
    user: { name: 'Synth Artist' },
  });

  assert.equal(mapped.provider, 'audius');
  assert.equal(mapped.providerTrackId, '93v00');
  assert.equal(mapped.artist, 'Synth Artist');
  assert.equal(mapped.durationSeconds, 292);
  assert.equal(mapped.year, 2022);
  assert.equal(mapped.isPlayable, true);
  assert.ok(mapped.audioUrl?.includes('/tracks/93v00/stream'));
  assert.equal(mapped.downloadAllowed, true);
  assert.deepEqual(mapped.genres, ['Electronic', 'synthwave', '80s', 'cinematic']);
});

test('mapAudiusTrack marks gated or non-streamable tracks unplayable', () => {
  const gated = mapAudiusTrack({
    id: 'locked1',
    title: 'Locked Track',
    is_streamable: true,
    is_stream_gated: true,
  });
  assert.equal(gated.isPlayable, false);
  assert.equal(gated.audioUrl, null);
});

test('mapJamendoTrack normalizes audio, download permission, and year', () => {
  const mapped = mapJamendoTrack({
    id: '555',
    name: 'Midnight Highway',
    artist_name: 'Neon Drive',
    album_name: 'Outrun',
    duration: 215,
    audio: 'https://cdn.jamendo.com/555.mp3',
    audiodownload: 'https://cdn.jamendo.com/555-dl.mp3',
    audiodownload_allowed: true,
    releasedate: '2023-05-12',
    musicinfo: { tags: { genres: ['synthwave'], vartags: ['80s'] } },
  });

  assert.equal(mapped.provider, 'jamendo');
  assert.equal(mapped.isPlayable, true);
  assert.equal(mapped.downloadAllowed, true);
  assert.equal(mapped.year, 2023);
  assert.deepEqual(mapped.genres, ['synthwave', '80s']);
});
