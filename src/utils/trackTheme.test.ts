import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThemeFromHueAndSat,
  buildTrackThemePalette,
  computeTrackHue,
  rgbToHsl,
} from './trackTheme';

test('computeTrackHue produces deterministic varied hues per track', () => {
  const hueA = computeTrackHue('Bohemian Rhapsody - Queen');
  const hueB = computeTrackHue('BIRDS OF A FEATHER - Billie Eilish');
  assert.equal(hueA, computeTrackHue('Bohemian Rhapsody - Queen'));
  assert.notEqual(hueA, hueB);
  assert.ok(hueA >= 0 && hueA < 360);
});

test('buildTrackThemePalette uses sampled artwork RGB when chromatic', () => {
  // Warm crimson artwork RGB
  const palette = buildTrackThemePalette('Fallback Seed', true, [215, 58, 62]);
  assert.ok(palette.hue <= 15 || palette.hue >= 345, `Expected red hue, got ${palette.hue}`);
  assert.ok(palette.accent.startsWith('hsl('));
  assert.ok(palette.themeSoft.startsWith('hsla('));
  assert.ok(palette.accentFg === '#080A0F' || palette.accentFg === '#FFFFFF');
});

test('buildThemeFromHueAndSat calibrates readable contrast and pure solid surfaces for light and dark themes', () => {
  const darkPalette = buildThemeFromHueAndSat(38, 68, true);
  const lightPalette = buildThemeFromHueAndSat(38, 68, false);
  assert.equal(darkPalette.accentFg, '#080A0F');
  assert.equal(lightPalette.accentFg, '#FFFFFF');
  assert.ok(darkPalette.bgBase.startsWith('hsl('));
  assert.ok(darkPalette.surfacePanel.startsWith('hsl('));
  assert.ok(lightPalette.bgBase.startsWith('hsl('));
  assert.ok(lightPalette.surfacePanel.startsWith('hsl('));
});

test('rgbToHsl converts neutral gray to zero saturation', () => {
  const [, s] = rgbToHsl(128, 128, 128);
  assert.equal(s, 0);
});
