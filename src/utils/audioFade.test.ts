import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp01,
  clampCustomFadeSeconds,
  combineVolume,
  computeFadeGainAtProgress,
  computeOutroFadeGain,
  easeInOutCosine,
  resolveFadeInDurationMs,
  resolveOutroFadeSeconds,
} from './audioFade';

test('clamp01 clamps finite bounds and handles non-finite values', () => {
  assert.equal(clamp01(-0.4), 0);
  assert.equal(clamp01(1.8), 1);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(clamp01(Number.POSITIVE_INFINITY), 0);
});

test('clampCustomFadeSeconds enforces 1-12s range with 0.5s precision', () => {
  assert.equal(clampCustomFadeSeconds(0), 1);
  assert.equal(clampCustomFadeSeconds(20), 12);
  assert.equal(clampCustomFadeSeconds(5.4), 5.5);
  assert.equal(clampCustomFadeSeconds(undefined), 4);
});

test('resolveOutroFadeSeconds handles auto adaptive durations and manual numeric setting', () => {
  assert.equal(resolveOutroFadeSeconds({ duration: 200, enabled: false }), 0);
  assert.equal(resolveOutroFadeSeconds({ duration: 12, enabled: true }), 0);
  assert.equal(resolveOutroFadeSeconds({ duration: 60, fadeMode: 'auto', enabled: true }), 2.5);
  assert.equal(resolveOutroFadeSeconds({ duration: 150, fadeMode: 'auto', enabled: true }), 3.5);
  assert.equal(resolveOutroFadeSeconds({ duration: 220, fadeMode: 'auto', enabled: true }), 4.2);
  assert.equal(resolveOutroFadeSeconds({ duration: 320, fadeMode: 'auto', enabled: true }), 5.5);

  assert.equal(
    resolveOutroFadeSeconds({ duration: 200, fadeMode: 'manual', fadeSeconds: 8, enabled: true }),
    8
  );
  // Caps cleanly on short tracks so fade doesn't eat the whole song
  assert.equal(
    resolveOutroFadeSeconds({ duration: 20, fadeMode: 'manual', fadeSeconds: 12, enabled: true }),
    7
  );
});

test('resolveFadeInDurationMs scales smoothly within Apple Music bounds', () => {
  assert.equal(resolveFadeInDurationMs({ enabled: false }), 0);
  assert.equal(resolveFadeInDurationMs({ enabled: true, fadeMode: 'auto' }), 840);
  assert.equal(resolveFadeInDurationMs({ enabled: true, fadeMode: 'manual', fadeSeconds: 10 }), 1400);
  assert.equal(resolveFadeInDurationMs({ enabled: true, fadeMode: 'manual', fadeSeconds: 1 }), 550);
});

test('easeInOutCosine produces smooth Apple-style S-curve endpoints and midpoint', () => {
  assert.equal(easeInOutCosine(0), 0);
  assert.ok(Math.abs(easeInOutCosine(0.5) - 0.5) < 1e-12);
  assert.equal(easeInOutCosine(1), 1);
  assert.ok(easeInOutCosine(0.25) < 0.25);
  assert.ok(easeInOutCosine(0.75) > 0.75);
});

test('computeFadeGainAtProgress interpolates cleanly for fade-in and fade-out', () => {
  assert.equal(computeFadeGainAtProgress(0, 1, 0), 0);
  assert.equal(computeFadeGainAtProgress(0, 1, 1), 1);
  assert.ok(Math.abs(computeFadeGainAtProgress(1, 0.2, 0.5) - 0.6) < 1e-12);
});

test('computeOutroFadeGain tapers volume smoothly only near the end of normal-length tracks', () => {
  assert.equal(
    computeOutroFadeGain({ currentTime: 199, duration: 200, enabled: false }),
    1
  );
  assert.equal(
    computeOutroFadeGain({ currentTime: 14, duration: 15, enabled: true }),
    1
  );
  assert.equal(
    computeOutroFadeGain({ currentTime: 100, duration: 200, outroFadeSeconds: 2.6, enabled: true }),
    1
  );
  const midGain = computeOutroFadeGain({
    currentTime: 198.7,
    duration: 200,
    outroFadeSeconds: 2.6,
    enabled: true,
  });
  assert.ok(midGain > 0.05 && midGain < 1, `Expected mid outro gain between 0.05 and 1, got ${midGain}`);
  assert.equal(
    computeOutroFadeGain({ currentTime: 200.1, duration: 200, outroFadeSeconds: 2.6, enabled: true }),
    0.05
  );
});

test('combineVolume respects mute state and scales user volume by fade gain', () => {
  assert.equal(combineVolume(0.8, 0.5, true), 0);
  assert.ok(Math.abs(combineVolume(0.8, 0.5, false) - 0.4) < 1e-12);
});
