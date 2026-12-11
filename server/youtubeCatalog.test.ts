import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getYouTubeCatalogStatus,
  getYouTubeGenreCatalog,
  parseDurationText,
  parseYouTubeMusicItem,
  searchYouTubeCatalog,
} from './youtubeCatalog';

test('getYouTubeCatalogStatus returns configured status', () => {
  const status = getYouTubeCatalogStatus();
  assert.equal(status.provider, 'youtube');
  assert.equal(status.configured, true);
  assert.equal(status.reason, null);
});

test('parseDurationText parses mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(parseDurationText('5:55'), 355);
  assert.equal(parseDurationText('1:02:26'), 3746);
  assert.equal(parseDurationText('invalid'), null);
});

test('parseYouTubeMusicItem normalizes real artist, album, duration, and high-res artwork', () => {
  const parsed = parseYouTubeMusicItem({
    playlistItemData: { videoId: 'BSTsnWoslP4' },
    thumbnail: {
      musicThumbnailRenderer: {
        thumbnail: {
          thumbnails: [
            {
              url: 'https://lh3.googleusercontent.com/abc=w120-h120-l90-rj',
              width: 120,
              height: 120,
            },
          ],
        },
      },
    },
    flexColumns: [
      {
        musicResponsiveListItemFlexColumnRenderer: {
          text: { runs: [{ text: 'Bohemian Rhapsody' }] },
        },
      },
      {
        musicResponsiveListItemFlexColumnRenderer: {
          text: { runs: [{ text: 'Queen • A Night At The Opera • 5:55' }] },
        },
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.provider, 'youtube');
  assert.equal(parsed.providerTrackId, 'BSTsnWoslP4');
  assert.equal(parsed.title, 'Bohemian Rhapsody');
  assert.equal(parsed.artist, 'Queen');
  assert.equal(parsed.album, 'A Night At The Opera');
  assert.equal(parsed.durationSeconds, 355);
  assert.ok(parsed.artworkUrl?.includes('=w544-h544-l90-rj'));
  assert.equal(parsed.externalUrl, 'https://music.youtube.com/watch?v=BSTsnWoslP4');
});

test('searchYouTubeCatalog returns real YouTube Music songs with real artist metadata', async () => {
  const results = await searchYouTubeCatalog('Queen Bohemian Rhapsody');
  assert.ok(results.length > 0, 'Expected results for Queen Bohemian Rhapsody');

  const first = results[0];
  assert.equal(first.provider, 'youtube');
  assert.ok(first.title.toLowerCase().includes('bohemian rhapsody'));
  assert.ok(first.artist.toLowerCase().includes('queen'));
  assert.ok(typeof first.durationSeconds === 'number' && first.durationSeconds > 120);
  assert.equal(first.isPlayable, true);
  assert.ok(first.externalUrl.includes('music.youtube.com'));
});

test('getYouTubeGenreCatalog returns individual songs rather than multi-hour playlists', async () => {
  const results = await getYouTubeGenreCatalog('Rock');
  assert.ok(results.length > 0, 'Expected Rock genre tracks');
  for (const track of results) {
    assert.ok(
      typeof track.durationSeconds === 'number' && track.durationSeconds < 900,
      `Expected individual song duration (< 15 min), got ${track.durationSeconds} for ${track.title}`
    );
  }
});
