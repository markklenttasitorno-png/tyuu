export interface LyricsCandidate {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export interface LyricsLookupNormalizedQuery {
  cleanTitle: string;
  primaryArtist: string;
  versionTags: string[];
}

export interface PickedLyricsResult {
  found: true;
  kind: 'synced' | 'plain';
  lyricsText: string;
  instrumental: boolean;
  provider: 'LRCLIB' | 'Lyrics.ovh';
}

const VERSION_TAG_PATTERNS: Array<{ tag: string; regex: RegExp }> = [
  { tag: 'live', regex: /\b(live|in concert|unplugged)\b/i },
  { tag: 'remix', regex: /\b(remix|mix|vip|club edit|rework)\b/i },
  { tag: 'acoustic', regex: /\b(acoustic|stripped)\b/i },
  { tag: 'instrumental', regex: /\b(instrumental|karaoke|backing track)\b/i },
  { tag: 'radio', regex: /\b(radio edit|single version|clean|explicit)\b/i },
  { tag: 'sped_up', regex: /\b(sped up|nightcore|slowed|reverb)\b/i },
];

export function extractVersionTags(text: string): string[] {
  const tags: string[] = [];
  for (const entry of VERSION_TAG_PATTERNS) {
    if (entry.regex.test(text)) {
      tags.push(entry.tag);
    }
  }
  return tags;
}

export function cleanTrackTitleForLyrics(rawTitle: string): string {
  return rawTitle
    .replace(
      /\s*[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|lyrics?|audio|hd|4k|hq|remaster(?:ed)?(?:\s*\d{4})?|deluxe(?:\s*edition)?|album\s*version|explicit|clean|feat\.?[^\)\]]*|ft\.?[^\)\]]*)[\)\]]/gi,
      ''
    )
    .replace(/\s*-\s*(?:remaster(?:ed)?(?:\s*\d{4})?|official\s*(?:audio|video|lyric\s*video))$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPrimaryArtistForLyrics(rawArtist: string): string {
  const withoutTopic = rawArtist.replace(/\s*-\s*Topic$/i, '').trim();
  const split = withoutTopic.split(/\s*(?:,|&|feat\.?|ft\.?|featuring|with|x(?=\s))\s*/i)[0]?.trim();
  return split || withoutTopic;
}

export function normalizeLyricsQuery(trackName: string, artistName: string): LyricsLookupNormalizedQuery {
  const cleanTitle = cleanTrackTitleForLyrics(trackName) || trackName.trim();
  const primaryArtist = extractPrimaryArtistForLyrics(artistName);
  const versionTags = extractVersionTags(trackName);
  return {
    cleanTitle,
    primaryArtist,
    versionTags,
  };
}

function normalizeCmp(value: string | undefined | null): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreLyricCandidate(
  candidate: LyricsCandidate,
  target: {
    trackName: string;
    artistName: string;
    albumName?: string;
    durationSeconds?: number | null;
  }
): number {
  const hasSynced = Boolean(candidate.syncedLyrics && candidate.syncedLyrics.trim());
  const hasPlain = Boolean(candidate.plainLyrics && candidate.plainLyrics.trim());
  if (!hasSynced && !hasPlain) return -1000;

  let score = 0;

  if (hasSynced) {
    score += 60;
    // Reward enhanced LRC word timestamps cleanly when duration is absent or reasonably matched
    if (/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/.test(candidate.syncedLyrics!)) {
      const durDiff =
        typeof target.durationSeconds === 'number' &&
        target.durationSeconds > 0 &&
        typeof candidate.duration === 'number' &&
        candidate.duration > 0
          ? Math.abs(candidate.duration - target.durationSeconds)
          : 0;
      score += durDiff <= 8 ? 22 : 8;
    }
  } else {
    score += 10;
  }

  const targetTitleNorm = normalizeCmp(cleanTrackTitleForLyrics(target.trackName) || target.trackName);
  const candTitleNorm = normalizeCmp(cleanTrackTitleForLyrics(candidate.trackName ?? '') || candidate.trackName);
  if (targetTitleNorm && candTitleNorm) {
    if (candTitleNorm === targetTitleNorm) score += 35;
    else if (candTitleNorm.includes(targetTitleNorm) || targetTitleNorm.includes(candTitleNorm)) score += 15;
    else score -= 25;
  }

  const targetArtistNorm = normalizeCmp(extractPrimaryArtistForLyrics(target.artistName));
  const candArtistNorm = normalizeCmp(extractPrimaryArtistForLyrics(candidate.artistName ?? ''));
  if (targetArtistNorm && candArtistNorm) {
    if (candArtistNorm === targetArtistNorm) score += 30;
    else if (candArtistNorm.includes(targetArtistNorm) || targetArtistNorm.includes(candArtistNorm)) score += 18;
    else score -= 25;
  }

  if (
    target.albumName &&
    !/^(youtube music|single|unknown album)$/i.test(target.albumName) &&
    candidate.albumName
  ) {
    const targetAlbNorm = normalizeCmp(target.albumName);
    const candAlbNorm = normalizeCmp(candidate.albumName);
    if (targetAlbNorm && candAlbNorm && (candAlbNorm === targetAlbNorm || candAlbNorm.includes(targetAlbNorm))) {
      score += 12;
    }
  }

  const targetTags = new Set(extractVersionTags(target.trackName));
  const candTags = new Set(extractVersionTags(candidate.trackName ?? ''));
  for (const tag of ['live', 'remix', 'acoustic', 'instrumental', 'sped_up']) {
    if (targetTags.has(tag) !== candTags.has(tag)) {
      score -= 35;
    }
  }

  if (candidate.instrumental && !targetTags.has('instrumental')) {
    score -= 90;
  }

  if (
    typeof target.durationSeconds === 'number' &&
    Number.isFinite(target.durationSeconds) &&
    target.durationSeconds > 0 &&
    typeof candidate.duration === 'number' &&
    Number.isFinite(candidate.duration) &&
    candidate.duration > 0
  ) {
    const diff = Math.abs(candidate.duration - target.durationSeconds);
    if (diff <= 2) score += 45;
    else if (diff <= 5) score += 30;
    else if (diff <= 10) score += 12;
    else if (diff <= 20) score -= 35;
    else score -= 75;
  }

  return score;
}

export function selectBestLyricCandidate(
  candidates: LyricsCandidate[],
  target: {
    trackName: string;
    artistName: string;
    albumName?: string;
    durationSeconds?: number | null;
  }
): PickedLyricsResult | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  let best: LyricsCandidate | null = null;
  let bestScore = -999;

  for (const candidate of candidates) {
    const s = scoreLyricCandidate(candidate, target);
    if (s > bestScore) {
      bestScore = s;
      best = candidate;
    }
  }

  if (!best || bestScore < 0) return null;

  if (best.syncedLyrics && best.syncedLyrics.trim()) {
    return {
      found: true,
      kind: 'synced',
      lyricsText: best.syncedLyrics.trim(),
      instrumental: Boolean(best.instrumental),
      provider: 'LRCLIB',
    };
  }

  if (best.plainLyrics && best.plainLyrics.trim()) {
    return {
      found: true,
      kind: 'plain',
      lyricsText: best.plainLyrics.trim(),
      instrumental: Boolean(best.instrumental),
      provider: 'LRCLIB',
    };
  }

  return null;
}
