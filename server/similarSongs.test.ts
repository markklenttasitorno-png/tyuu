import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackSearchQueries,
  buildSimilarSongsPrompt,
  filterSimilarCandidates,
  getDecadeLabel,
  isGeminiAuthError,
  isUsableGeminiApiKey,
  normalizeSongMatch,
} from './similarSongs';

test('normalizeSongMatch strips video/audio qualifiers and punctuation', () => {
  assert.equal(
    normalizeSongMatch('Eyes Without A Face (Official Music Video) [4K]'),
    'eyes without a face'
  );
});

test('getDecadeLabel computes decade string cleanly', () => {
  assert.equal(getDecadeLabel(2013), '2010s');
  assert.equal(getDecadeLabel(1998), '1990s');
  assert.equal(getDecadeLabel(null), null);
});

test('isUsableGeminiApiKey rejects empty, placeholder, and AI Studio sentinel tokens', () => {
  assert.equal(isUsableGeminiApiKey(undefined), false);
  assert.equal(isUsableGeminiApiKey(''), false);
  assert.equal(isUsableGeminiApiKey('MY_GEMINI_API_KEY'), false);
  assert.equal(isUsableGeminiApiKey('__AI_STUDIO_GEMINI_API_KEY_PLACEHOLDER_TOKEN__'), false);
  assert.equal(isUsableGeminiApiKey('AIzaSyDemoValidKey1234567890abcdef'), true);
});

test('isGeminiAuthError identifies 401/403 API key errors accurately', () => {
  assert.equal(
    isGeminiAuthError(
      new Error('{"error":{"code":401,"message":"API key not valid.","status":"UNAUTHENTICATED"}}')
    ),
    true
  );
  assert.equal(isGeminiAuthError(new Error('Network timeout')), false);
});

test('buildSimilarSongsPrompt includes seed metadata, era nostalgia instructions, and exclusions', () => {
  const prompt = buildSimilarSongsPrompt({
    title: 'Love Yourz',
    artist: 'J. Cole',
    album: '2014 Forest Hills Drive',
    genres: 'Hip-Hop, Nostalgic Rap',
    year: 2014,
    excludeTitles: ['Crooked Smile - J. Cole'],
  });

  assert.match(prompt, /Love Yourz/);
  assert.match(prompt, /J\. Cole/);
  assert.match(prompt, /2014 Forest Hills Drive/);
  assert.match(prompt, /Hip-Hop, Nostalgic Rap/);
  assert.match(prompt, /2014 \(2010s era\)/);
  assert.match(prompt, /Crooked Smile - J\. Cole/);
  assert.match(prompt, /DIFFERENT artists/);
});

test('buildFallbackSearchQueries targets decade and genre for catalog fallback', () => {
  const res = buildFallbackSearchQueries({
    title: 'Love Yourz',
    artist: 'J. Cole',
    genres: 'Hip-Hop',
    year: 2014,
  });

  assert.equal(res.vibeSummary, '2010s Hip-Hop Mix');
  assert.ok(res.queries.some((q) => q.includes('2010s') && q.includes('Hip-Hop')));
});

test('filterSimilarCandidates removes seed song, excluded tracks, and duplicate artists', () => {
  const filtered = filterSimilarCandidates(
    [
      { title: 'About You', artist: 'The 1975' },
      { title: 'Somebody Else (Official Audio)', artist: 'The 1975' },
      { title: 'Take On Me', artist: 'a-ha' },
      { title: 'The Sun Always Shines on T.V.', artist: 'a-ha' },
      { title: 'Eyes Without A Face', artist: 'Billy Idol' },
      { title: 'Right Now (Na Na Na)', artist: 'Akon' },
    ],
    'About You',
    'The 1975',
    ['Somebody Else - The 1975']
  );

  assert.deepEqual(filtered, [
    { title: 'Take On Me', artist: 'a-ha' },
    { title: 'Eyes Without A Face', artist: 'Billy Idol' },
    { title: 'Right Now (Na Na Na)', artist: 'Akon' },
  ]);
});
