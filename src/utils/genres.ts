import type { Track } from '../types/music';
import { deriveAlbums, type AlbumSummary } from './playbackQueue';

export const HOME_GENRE_CATEGORIES = [
  '80s',
  '2000s',
  'Rock',
  'Indie',
  'Metal',
  'Pop',
  'Hip Hop',
  'Rap',
  'Electronic',
] as const;

export type HomeGenreCategory = (typeof HOME_GENRE_CATEGORIES)[number];

const GENRE_KEYWORDS: Record<HomeGenreCategory, string[]> = {
  '80s': ['80s', '1980', 'eighties', 'synthwave', 'new wave', 'synthpop', 'retrowave'],
  '2000s': ['2000s', '00s', '2000', 'nu-metal', 'emo'],
  Rock: ['rock', 'alt rock', 'alternative', 'classic rock', 'hard rock', 'punk', 'grunge'],
  Indie: ['indie', 'indie rock', 'indie pop', 'indie folk', 'lo-fi', 'lofi', 'shoegaze'],
  Metal: ['metal', 'heavy metal', 'thrash', 'metalcore', 'death metal', 'black metal', 'doom'],
  Pop: ['pop', 'synth pop', 'dream pop', 'electropop', 'dance pop'],
  'Hip Hop': ['hip hop', 'hip-hop', 'hiphop', 'boom bap', 'r&b', 'urban'],
  Rap: ['rap', 'trap', 'mc', 'freestyle', 'hip hop', 'hip-hop', 'hiphop'],
  Electronic: [
    'electronic',
    'electronica',
    'edm',
    'house',
    'techno',
    'trance',
    'ambient',
    'dubstep',
    'drum and bass',
    'dnb',
    'synth',
    'electro',
  ],
};

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[_/]+/g, ' ').trim();
}

export function trackMatchesGenre(track: Track, category: HomeGenreCategory): boolean {
  if (category === '80s' && typeof track.year === 'number' && track.year >= 1980 && track.year <= 1989) {
    return true;
  }
  if (category === '2000s' && typeof track.year === 'number' && track.year >= 2000 && track.year <= 2009) {
    return true;
  }

  const keywords = GENRE_KEYWORDS[category];
  const rawTags = Array.isArray(track.genre) ? track.genre : [];
  const normalizedTags = rawTags.map(normalizeToken).filter(Boolean);

  for (const tag of normalizedTags) {
    if (keywords.some((kw) => tag === kw || tag.includes(kw))) {
      return true;
    }
  }

  // Fallback check against album/title hints if no explicit genre tag was attached
  if (normalizedTags.length === 0) {
    const metaText = `${track.album ?? ''} ${track.title}`.toLowerCase();
    if (category === '80s' && /\b(80s|198\d)\b/.test(metaText)) return true;
    if (category === '2000s' && /\b(2000s|200\d|00s)\b/.test(metaText)) return true;
  }

  return false;
}

export function filterTracksByGenre(tracks: Track[], category: HomeGenreCategory): Track[] {
  return tracks.filter((track) => trackMatchesGenre(track, category));
}

export function deriveGenreAlbums(tracks: Track[], category: HomeGenreCategory): AlbumSummary[] {
  const matching = filterTracksByGenre(tracks, category);
  return deriveAlbums(matching);
}
