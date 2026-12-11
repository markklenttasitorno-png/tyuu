export type FadeMode = 'auto' | 'manual';

export const MIN_CUSTOM_FADE_SECONDS = 1;
export const MAX_CUSTOM_FADE_SECONDS = 12;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clampCustomFadeSeconds(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 4;
  return Math.round(Math.max(MIN_CUSTOM_FADE_SECONDS, Math.min(MAX_CUSTOM_FADE_SECONDS, value)) * 2) / 2;
}

/**
 * Resolves how many seconds before the end of a track the fade-out/switch activates.
 * - In 'auto' mode (Apple Music style): adapts smoothly to track length (2.5s - 5.5s).
 * - In 'manual' mode: uses the user's configured seconds (1s - 12s), capped safely for shorter tracks.
 */
export function resolveOutroFadeSeconds(params: {
  duration: number;
  fadeMode?: FadeMode;
  fadeSeconds?: number;
  enabled: boolean;
}): number {
  const { duration, fadeMode = 'auto', fadeSeconds = 4, enabled } = params;
  if (!enabled) return 0;
  if (!Number.isFinite(duration) || duration <= 15) return 0;

  let targetSeconds: number;
  if (fadeMode === 'manual') {
    targetSeconds = clampCustomFadeSeconds(fadeSeconds);
  } else {
    // Apple Music Auto-Mix adaptive fade curve based on song duration
    if (duration < 90) {
      targetSeconds = 2.5;
    } else if (duration < 180) {
      targetSeconds = 3.5;
    } else if (duration < 270) {
      targetSeconds = 4.2;
    } else {
      targetSeconds = 5.5;
    }
  }

  // Never consume more than 35% of the track with the outro fade
  return Math.min(targetSeconds, duration * 0.35);
}

/**
 * Resolves the fade-in duration (ms) for an incoming track when switching.
 */
export function resolveFadeInDurationMs(params: {
  fadeMode?: FadeMode;
  fadeSeconds?: number;
  enabled: boolean;
}): number {
  const { fadeMode = 'auto', fadeSeconds = 4, enabled } = params;
  if (!enabled) return 0;
  const baseSeconds = fadeMode === 'manual' ? clampCustomFadeSeconds(fadeSeconds) : 3.5;
  // Crisp Apple Music style attack: ~550ms to 1400ms
  return Math.round(Math.max(550, Math.min(1400, baseSeconds * 240)));
}

export function easeInOutCosine(t: number): number {
  const clamped = clamp01(t);
  return 0.5 * (1 - Math.cos(Math.PI * clamped));
}

export function computeFadeGainAtProgress(
  fromGain: number,
  toGain: number,
  progress: number
): number {
  const start = clamp01(fromGain);
  const end = clamp01(toGain);
  const eased = easeInOutCosine(progress);
  return clamp01(start + (end - start) * eased);
}

export function computeOutroFadeGain(params: {
  currentTime: number;
  duration: number;
  outroFadeSeconds?: number;
  enabled: boolean;
}): number {
  const { currentTime, duration, outroFadeSeconds = 2.6, enabled } = params;
  if (!enabled) return 1;
  if (!Number.isFinite(duration) || duration <= 15) return 1;
  if (!Number.isFinite(currentTime) || currentTime < 0) return 1;
  if (outroFadeSeconds <= 0) return 1;

  const remaining = duration - currentTime;
  if (remaining >= outroFadeSeconds) return 1;
  if (remaining <= 0) return 0.05;

  const progress = 1 - remaining / outroFadeSeconds;
  return computeFadeGainAtProgress(1, 0.05, progress);
}

export function combineVolume(
  userVolume: number,
  fadeGain: number,
  isMuted: boolean
): number {
  if (isMuted) return 0;
  return clamp01(userVolume) * clamp01(fadeGain);
}
