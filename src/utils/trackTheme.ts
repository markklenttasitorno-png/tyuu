export interface TrackThemePalette {
  bgBase: string;
  bgRaised: string;
  bgElevated: string;
  surfacePrimary: string;
  surfaceElevated: string;
  surfacePanel: string;
  surfacePill: string;
  borderColor: string;
  borderTopColor: string;
  accent: string;
  accentFg: string;
  accentStrong: string;
  accentSoft: string;
  themePrimary: string;
  themeSoft: string;
  themeSecondarySoft: string;
  hue: number;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linear = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function computeTrackHue(seedText: string): number {
  let hash = 2166136261;
  const normalized = seedText.trim().toLowerCase() || 'gsound';
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 360;
}

export function buildThemeFromHueAndSat(
  hue: number,
  saturation: number,
  isDark: boolean
): TrackThemePalette {
  const cleanHue = ((Math.round(hue) % 360) + 360) % 360;
  const sat = Math.max(40, Math.min(78, Math.round(saturation)));
  const accentLightness = isDark ? 68 : 42;
  const strongLightness = isDark ? 80 : 34;

  const [r, g, b] = hslToRgb(cleanHue, sat, accentLightness);
  const lum = relativeLuminance(r, g, b);
  const accentFg = lum > 0.34 ? '#080A0F' : '#FFFFFF';
  const secondaryHue = (cleanHue + 28) % 360;

  // Pure music-adaptive tonal surfaces (solid pure colors, zero translucent glass blur)
  const bgSat = isDark ? Math.max(28, Math.min(54, Math.round(sat * 0.72))) : Math.max(24, Math.min(48, Math.round(sat * 0.6)));
  const cardSat = isDark ? Math.max(24, Math.min(50, Math.round(sat * 0.66))) : Math.max(18, Math.min(40, Math.round(sat * 0.45)));

  const bgBase = isDark ? `hsl(${cleanHue}, ${bgSat}%, 9%)` : `hsl(${cleanHue}, ${bgSat}%, 94%)`;
  const bgRaised = isDark ? `hsl(${cleanHue}, ${cardSat}%, 13%)` : `hsl(${cleanHue}, ${cardSat}%, 98%)`;
  const bgElevated = isDark ? `hsl(${cleanHue}, ${cardSat}%, 17%)` : `hsl(${cleanHue}, ${cardSat}%, 91%)`;
  const surfacePanel = isDark ? `hsl(${cleanHue}, ${cardSat}%, 15%)` : `hsl(${cleanHue}, ${cardSat}%, 99%)`;
  const surfacePill = isDark ? `hsl(${cleanHue}, ${Math.min(62, cardSat + 10)}%, 24%)` : `hsl(${cleanHue}, ${Math.min(54, cardSat + 10)}%, 86%)`;
  const borderColor = isDark ? `hsl(${cleanHue}, ${cardSat}%, 23%)` : `hsl(${cleanHue}, ${cardSat}%, 82%)`;
  const borderTopColor = isDark ? `hsl(${cleanHue}, ${cardSat}%, 30%)` : `hsl(${cleanHue}, ${cardSat}%, 88%)`;

  return {
    bgBase,
    bgRaised,
    bgElevated,
    surfacePrimary: bgRaised,
    surfaceElevated: bgElevated,
    surfacePanel,
    surfacePill,
    borderColor,
    borderTopColor,
    accent: `hsl(${cleanHue}, ${sat}%, ${accentLightness}%)`,
    accentFg,
    accentStrong: `hsl(${cleanHue}, ${Math.min(84, sat + 6)}%, ${strongLightness}%)`,
    accentSoft: `hsla(${cleanHue}, ${sat}%, ${isDark ? 60 : 48}%, ${isDark ? 0.2 : 0.14})`,
    themePrimary: `hsl(${cleanHue}, ${sat}%, 52%)`,
    themeSoft: `hsla(${cleanHue}, ${sat}%, ${isDark ? 48 : 56}%, ${isDark ? 0.24 : 0.18})`,
    themeSecondarySoft: `hsla(${secondaryHue}, ${Math.max(34, sat - 8)}%, ${isDark ? 44 : 52}%, ${isDark ? 0.16 : 0.12})`,
    hue: cleanHue,
  };
}

export function buildTrackThemePalette(
  seedText: string,
  isDark: boolean,
  sampledRgb?: [number, number, number] | null
): TrackThemePalette {
  if (sampledRgb) {
    const [h, s] = rgbToHsl(sampledRgb[0], sampledRgb[1], sampledRgb[2]);
    if (s >= 14) {
      return buildThemeFromHueAndSat(h, Math.max(46, Math.min(76, s)), isDark);
    }
  }
  const hue = computeTrackHue(seedText);
  return buildThemeFromHueAndSat(hue, 60, isDark);
}
