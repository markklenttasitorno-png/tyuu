import type { RepeatMode, Track } from '../types/music';

export function shouldAutoplaySimilarOnTrackEnd(params: {
  autoplayNext: boolean;
  repeatMode: RepeatMode;
  queueTrackIds: string[];
  queueIndex: number;
  shuffle: boolean;
  isRadioActive?: boolean;
}): boolean {
  const {
    autoplayNext,
    repeatMode,
    queueTrackIds,
    queueIndex,
    shuffle,
    isRadioActive = false,
  } = params;
  if (!autoplayNext) return false;
  if (repeatMode !== 'off') return false;
  if (queueTrackIds.length === 0) return false;

  // If the user enabled shuffle over a multi-track user playlist (not radio), keep cycling their queued songs.
  if (shuffle && queueTrackIds.length > 1 && !isRadioActive) {
    return false;
  }

  // Trigger similar-song radio when there are no upcoming queued songs left after the current track.
  return queueIndex < 0 || queueIndex >= queueTrackIds.length - 1;
}

export function normalizeMatchText(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(official|audio|video|lyrics|lyric|hd|4k|remaster(ed)?|feat\.?|ft\.?)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSameTrackIdentity(
  a: { title: string; artist?: string | null; providerTrackId?: string | null },
  b: { title: string; artist?: string | null; providerTrackId?: string | null }
): boolean {
  if (a.providerTrackId && b.providerTrackId && a.providerTrackId === b.providerTrackId) {
    return true;
  }
  const titleA = normalizeMatchText(a.title);
  const titleB = normalizeMatchText(b.title);
  if (!titleA || !titleB) return false;
  if (titleA === titleB) {
    const artistA = normalizeMatchText(a.artist);
    const artistB = normalizeMatchText(b.artist);
    if (!artistA || !artistB) return true;
    return artistA.includes(artistB) || artistB.includes(artistA);
  }
  return false;
}

export function buildRecentExcludeList(params: {
  tracksById: Record<string, Track>;
  queueTrackIds: string[];
  currentTrack: Track;
  recentAutoIds?: string[];
  limit?: number;
}): { excludeTitles: string[]; excludeVideoIds: string[] } {
  const { tracksById, queueTrackIds, currentTrack, recentAutoIds = [], limit = 16 } = params;
  const titleSet = new Set<string>();
  const videoIdSet = new Set<string>();

  const pushTrack = (track: Track | undefined | null) => {
    if (!track) return;
    if (track.title) {
      const label = track.artist ? `${track.title} - ${track.artist}` : track.title;
      titleSet.add(label);
    }
    if (track.providerTrackId) {
      videoIdSet.add(track.providerTrackId);
    }
  };

  pushTrack(currentTrack);
  for (const id of [...recentAutoIds].reverse()) {
    pushTrack(tracksById[id]);
    if (titleSet.size >= limit) break;
  }
  for (const id of [...queueTrackIds].reverse()) {
    pushTrack(tracksById[id]);
    if (titleSet.size >= limit) break;
  }

  return {
    excludeTitles: Array.from(titleSet).slice(0, limit),
    excludeVideoIds: Array.from(videoIdSet).slice(0, limit * 2),
  };
}

export function pickSimilarTracksBatch<
  T extends { title: string; artist?: string | null; providerTrackId?: string | null }
>(params: {
  candidates: T[];
  currentTrack: { title: string; artist?: string | null; providerTrackId?: string | null };
  queuedTracks: Array<{ title: string; artist?: string | null; providerTrackId?: string | null }>;
  recentTracks?: Array<{ title: string; artist?: string | null; providerTrackId?: string | null }>;
  limit?: number;
}): T[] {
  const {
    candidates,
    currentTrack,
    queuedTracks,
    recentTracks = [],
    limit = 5,
  } = params;

  const blocked = [currentTrack, ...queuedTracks, ...recentTracks];
  const chosen: T[] = [];

  for (const cand of candidates) {
    if (chosen.length >= limit) break;
    const isBlocked = blocked.some((ref) => isSameTrackIdentity(cand, ref));
    if (isBlocked) continue;
    const isDuplicateInBatch = chosen.some((ref) => isSameTrackIdentity(cand, ref));
    if (isDuplicateInBatch) continue;
    chosen.push(cand);
  }

  return chosen;
}

