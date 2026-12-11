import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanTrackTitleForLyrics,
  extractPrimaryArtistForLyrics,
  selectBestLyricCandidate,
} from './lyricsProvider';

test('cleanTrackTitleForLyrics removes noisy video/remaster suffixes while preserving live/remix tags', () => {
  assert.equal(
    cleanTrackTitleForLyrics('Bohemian Rhapsody (Remastered 2011) [Official Audio]'),
    'Bohemian Rhapsody'
  );
  assert.equal(
    cleanTrackTitleForLyrics('Hotel California (Live at the Forum)'),
    'Hotel California (Live at the Forum)'
  );
});

test('extractPrimaryArtistForLyrics strips Topic suffix and collaborations cleanly', () => {
  assert.equal(extractPrimaryArtistForLyrics('Queen - Topic'), 'Queen');
  assert.equal(extractPrimaryArtistForLyrics('The Weeknd feat. Daft Punk'), 'The Weeknd');
});

test('selectBestLyricCandidate prefers synced lyrics with closest matching duration over radio edits or plain lyrics', () => {
  const picked = selectBestLyricCandidate(
    [
      {
        trackName: 'Bohemian Rhapsody',
        artistName: 'Queen',
        duration: 355,
        plainLyrics: 'Plain only text',
      },
      {
        trackName: 'Bohemian Rhapsody (Live)',
        artistName: 'Queen',
        duration: 420,
        syncedLyrics: '[00:10.00]Live version',
      },
      {
        trackName: 'Bohemian Rhapsody',
        artistName: 'Queen',
        albumName: 'A Night At The Opera',
        duration: 354,
        syncedLyrics: '[00:00.50]Is this the real life?',
      },
    ],
    {
      trackName: 'Bohemian Rhapsody',
      artistName: 'Queen',
      albumName: 'A Night At The Opera',
      durationSeconds: 355,
    }
  );

  assert.ok(picked);
  assert.equal(picked.kind, 'synced');
  assert.equal(picked.lyricsText, '[00:00.50]Is this the real life?');
  assert.equal(picked.provider, 'LRCLIB');
});

test('selectBestLyricCandidate avoids instrumental records when matching vocal tracks', () => {
  const picked = selectBestLyricCandidate(
    [
      {
        trackName: 'Midnight City',
        artistName: 'M83',
        duration: 243,
        instrumental: true,
        syncedLyrics: '[00:10.00](Instrumental)',
      },
      {
        trackName: 'Midnight City',
        artistName: 'M83',
        duration: 243,
        instrumental: false,
        syncedLyrics: '[00:25.00]Waiting in a car',
      },
    ],
    {
      trackName: 'Midnight City',
      artistName: 'M83',
      durationSeconds: 243,
    }
  );

  assert.ok(picked);
  assert.equal(picked.lyricsText, '[00:25.00]Waiting in a car');
});

