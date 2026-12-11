import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  formatDuration,
  getTrackAvailability,
  isSupportedAudioCandidate,
  sanitizeFilenameTitle,
} from './format';
import type { Track } from '../types/music';

test('formatDuration renders mm:ss, hh:mm:ss, and unknown durations cleanly', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatDuration(null), '--:--');
  assert.equal(formatDuration(NaN), '--:--');
});

test('formatBytes formats byte sizes cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(10 * 1024 * 1024), '10 MB');
});

test('isSupportedAudioCandidate validates extensions and MIME types accurately', () => {
  assert.equal(isSupportedAudioCandidate('song.mp3', 'audio/mpeg'), true);
  assert.equal(isSupportedAudioCandidate('track.m4a', 'video/mp4'), true);
  assert.equal(isSupportedAudioCandidate('track.flac', 'application/octet-stream'), true);
  assert.equal(isSupportedAudioCandidate('document.pdf', 'application/pdf'), false);
  assert.equal(isSupportedAudioCandidate('image.png', 'image/png'), false);
});

test('sanitizeFilenameTitle strips extension and underscores', () => {
  assert.equal(sanitizeFilenameTitle('01_Midnight_Glass.mp3'), '01 Midnight Glass');
});

test('getTrackAvailability distinguishes local offline, remote online, and Spotify limits', () => {
  const localTrack: Track = {
    id: 'l1',
    title: 'Local',
    artist: null,
    album: null,
    durationSeconds: 120,
    artworkUrl: null,
    artworkBlobKey: null,
    source: 'local',
    providerTrackId: null,
    remoteUrl: null,
    externalUrl: null,
    localBlobKey: 'aud_1',
    fileSizeBytes: 5000,
    mimeType: 'audio/mpeg',
    fingerprint: 'abc',
    isOfflineAvailable: true,
    isFavorite: false,
    createdAt: 1,
    updatedAt: 1,
  };
  assert.equal(getTrackAvailability(localTrack, false), 'offline_ready');

  const spotifyTrack: Track = {
    ...localTrack,
    id: 's1',
    source: 'spotify',
    localBlobKey: null,
    isOfflineAvailable: false,
  };
  assert.equal(getTrackAvailability(spotifyTrack, false, true), 'metadata_only');
  assert.equal(getTrackAvailability(spotifyTrack, true, false), 'metadata_only');
  assert.equal(getTrackAvailability(spotifyTrack, true, true), 'spotify_stream');
});
