import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSyncTextToLrc,
  getActiveLyricIndex,
  getLineWordRevealSegments,
  getLineWordTimings,
  getWordRevealProgress,
  isInstrumentalGap,
  parseLyrics,
} from './lrcParser';

test('parseLyrics parses timestamped LRC lines and ignores metadata tags', () => {
  const raw = `
[ti:Nightfall]
[ar:Vespera]
[00:12.50]First line
[00:25.00][01:02.25]Repeated chorus
  `;
  const parsed = parseLyrics(raw);
  assert.ok(parsed);
  assert.equal(parsed.kind, 'synced');
  assert.equal(parsed.hasWordTimestamps, false);
  assert.equal(parsed.lines.length, 3);
  assert.equal(parsed.lines[0].timeSeconds, 12.5);
  assert.equal(parsed.lines[0].endTimeSeconds, 25);
  assert.equal(parsed.lines[0].text, 'First line');
  assert.equal(parsed.lines[1].timeSeconds, 25);
  assert.equal(parsed.lines[2].timeSeconds, 62.25);
});

test('parseLyrics parses Enhanced LRC word timestamps cleanly without leaking tags', () => {
  const raw = `[00:10.00]<00:10.00>Is <00:10.40>this <00:10.80>real`;
  const parsed = parseLyrics(raw);
  assert.ok(parsed);
  assert.equal(parsed.kind, 'synced');
  assert.equal(parsed.hasWordTimestamps, true);
  assert.equal(parsed.lines[0].text, 'Is this real');
  assert.equal(parsed.lines[0].words?.length, 3);
  assert.equal(parsed.lines[0].words?.[1].timeSeconds, 10.4);
  assert.equal(parsed.lines[0].words?.[1].endTimeSeconds, 10.8);
  const progress = getWordRevealProgress(parsed.lines[0].words![1], null, 10.6);
  assert.ok(Math.abs(progress - 0.5) < 0.001);

  const segments = getLineWordRevealSegments(parsed.lines[0], 10.6);
  assert.equal(segments.length, 3);
  assert.equal(segments[0].progress, 1);
  assert.ok(Math.abs(segments[1].progress - 0.5) < 0.001);
  assert.equal(segments[2].progress, 0);
});

test('getLineWordRevealSegments derives progressive word fill for standard synced LRC lines', () => {
  const parsed = parseLyrics('[00:10.00]Sing along tonight\n[00:14.00]Next verse');
  assert.ok(parsed);
  const line = parsed.lines[0];

  const atStart = getLineWordRevealSegments(line, 10.0);
  assert.deepEqual(
    atStart.map((s) => s.progress),
    [0, 0, 0]
  );

  const midLine = getLineWordRevealSegments(line, 11.7);
  assert.equal(midLine[0].wordText, 'Sing');
  assert.equal(midLine[0].trailingSpace, ' ');
  assert.equal(midLine[0].progress, 1);
  assert.ok(midLine[1].progress > 0 && midLine[1].progress <= 1);
  assert.ok(midLine[2].progress < 1);

  const nearEnd = getLineWordRevealSegments(line, 13.9);
  assert.deepEqual(
    nearEnd.map((s) => s.progress),
    [1, 1, 1]
  );
});

test('getLineWordRevealSegments caps ultra-long instrumental gaps cleanly', () => {
  const parsed = parseLyrics('[00:10.00]Final word\n[00:55.00]After solo');
  assert.ok(parsed);
  const afterNaturalPhrase = getLineWordRevealSegments(parsed.lines[0], 20.0);
  assert.deepEqual(
    afterNaturalPhrase.map((s) => s.progress),
    [1, 1]
  );
});

test('getLineWordTimings adds subtle pause weighting on punctuation and monotonic bounds', () => {
  const parsed = parseLyrics('[00:05.00]Wait, listen closely now\n[00:09.00]Next');
  assert.ok(parsed);
  const timings = getLineWordTimings(parsed.lines[0]);
  assert.equal(timings.length, 4);
  assert.equal(timings[0].wordText, 'Wait,');
  for (let i = 0; i < timings.length; i++) {
    assert.ok(timings[i].endSec > timings[i].startSec);
    if (i > 0) assert.ok(Math.abs(timings[i].startSec - timings[i - 1].endSec) < 0.001);
  }
});

test('isInstrumentalGap detects intros and long breaks between verses', () => {
  const parsed = parseLyrics('[00:12.00]First line\n[00:30.00]After guitar solo\n[00:33.00]Close line');
  assert.ok(parsed);
  assert.equal(isInstrumentalGap(parsed.lines, -1, 3.0), true);
  assert.equal(isInstrumentalGap(parsed.lines, -1, 11.9), false);
  assert.equal(isInstrumentalGap(parsed.lines, 0, 12.5), false);
  assert.equal(isInstrumentalGap(parsed.lines, 0, 22.0), true);
  assert.equal(isInstrumentalGap(parsed.lines, 1, 31.5), false);
});

test('parseLyrics falls back to plain lyrics when no timestamps exist', () => {
  const parsed = parseLyrics('Line one\n\nLine two');
  assert.ok(parsed);
  assert.equal(parsed.kind, 'plain');
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].timeSeconds, null);
  assert.equal(parsed.lines[1].text, 'Line two');
});

test('getActiveLyricIndex finds the current line accurately with optional offset', () => {
  const parsed = parseLyrics('[00:05.00]A\n[00:10.00]B\n[00:20.00]C');
  assert.ok(parsed);
  assert.equal(getActiveLyricIndex(parsed.lines, 2), -1);
  assert.equal(getActiveLyricIndex(parsed.lines, 5.1), 0);
  assert.equal(getActiveLyricIndex(parsed.lines, 14.5), 1);
  assert.equal(getActiveLyricIndex(parsed.lines, 25), 2);
  assert.equal(getActiveLyricIndex(parsed.lines, 9.4, 0.5), 1);
});

test('formatSyncTextToLrc serializes millisecond timestamps cleanly', () => {
  const lrc = formatSyncTextToLrc([
    { timestamp: 12500, text: 'Hello' },
    { timestamp: 62250, text: 'World' },
  ]);
  assert.equal(lrc, '[00:12.50]Hello\n[01:02.25]World');
});

test('parseLyrics applies [offset:ms] tags and caps line endTimeSeconds at empty break timestamps', () => {
  const raw = `
[offset:500]
[00:10.50]First phrase
[00:14.00]
[00:25.00]After break
  `;
  const parsed = parseLyrics(raw);
  assert.ok(parsed);
  assert.equal(parsed.kind, 'synced');
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].timeSeconds, 10.0);
  assert.equal(parsed.lines[0].endTimeSeconds, 13.5);
  assert.equal(parsed.lines[1].timeSeconds, 24.5);
});

test('parseLyrics treats instrumental marker lines as breaks and caps enhanced last-word runaway', () => {
  const raw = `
[00:10.00]<00:10.00>Keep <00:10.50>singing
[00:12.00](Instrumental Break)
[00:45.00]<00:45.00>Back <00:45.40>again
  `;
  const parsed = parseLyrics(raw);
  assert.ok(parsed);
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].text, 'Keep singing');
  assert.equal(parsed.lines[0].endTimeSeconds, 12);
  const timings = getLineWordTimings(parsed.lines[0]);
  assert.ok(timings[1].endSec <= 12.5);
  assert.equal(isInstrumentalGap(parsed.lines, 0, 20.0), true);
});

test('getLineWordTimings finishes sung phrase naturally before long instrumental turns and outro', () => {
  const parsed = parseLyrics('[00:10.00]Hold on tight tonight\n[00:22.00]Final chorus line');
  assert.ok(parsed);
  const timings = getLineWordTimings(parsed.lines[0]);
  const lastWordEnd = timings[timings.length - 1].endSec;
  assert.ok(lastWordEnd < 16.0, `Expected vocal phrase to finish before instrumental, got ${lastWordEnd}`);
  assert.equal(isInstrumentalGap(parsed.lines, 0, 18.0, 180), true);
  assert.equal(isInstrumentalGap(parsed.lines, 1, 35.0, 60), true);
});


