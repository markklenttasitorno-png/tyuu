/**
 * Unified Music Catalog Provider (iTunes Search API + Audius Open Catalog + Internet Archive)
 *
 * Works out-of-the-box with ZERO API keys required:
 * - Queries iTunes Search API for real commercial song metadata, artist names, albums, and artwork.
 * - Queries Audius Open Catalog & Internet Archive for full-length playable audio streams.
 * - Merges and relevance-ranks results so users find real songs immediately.
 */

export type CatalogProviderId = 'itunes' | 'audius' | 'archive' | 'jamendo';

export interface CatalogProviderTrack {
  provider: CatalogProviderId;
  providerTrackId: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number | null;
  artworkUrl: string | null;
  audioUrl: string | null;
  downloadUrl: string | null;
  downloadAllowed: boolean;
  externalUrl: string;
  genres: string[];
  year: number | null;
  isPlayable: boolean;
  matchScore?: number;
}

export interface CatalogProviderStatus {
  provider: 'itunes' | 'audius';
  configured: boolean;
  reason: string | null;
}

export class CatalogProviderError extends Error {
  status: number;
  code: 'not_configured' | 'rate_limited' | 'upstream_error' | 'timeout';

  constructor(
    message: string,
    status: number,
    code: 'not_configured' | 'rate_limited' | 'upstream_error' | 'timeout'
  ) {
    super(message);
    this.name = 'CatalogProviderError';
    this.status = status;
    this.code = code;
  }
}

const ITUNES_API_BASE = 'https://itunes.apple.com/search';
const AUDIUS_API_BASE = 'https://api.audius.co/v1';
const AUDIUS_APP_NAME = 'vespera';

const GENRE_TO_QUERY: Record<string, string> = {
  '80s': '80s pop rock hits',
  '2000s': '2000s top hits',
  rock: 'rock classics',
  indie: 'indie alternative',
  metal: 'heavy metal rock',
  pop: 'pop hits',
  'hip hop': 'hip hop rap',
  rap: 'rap hip hop',
  electronic: 'electronic dance',
};

export function getCatalogStatus(): CatalogProviderStatus & { jamendoConfigured: boolean } {
  return {
    provider: 'itunes',
    configured: true,
    reason: null,
    jamendoConfigured: Boolean(process.env.JAMENDO_CLIENT_ID && process.env.JAMENDO_CLIENT_ID !== 'MY_JAMENDO_CLIENT_ID'),
  };
}

export function mapJamendoTrack(item: any): CatalogProviderTrack {
  const genres = [
    ...(item.musicinfo?.tags?.genres || []),
    ...(item.musicinfo?.tags?.vartags || []),
  ];
  return {
    provider: 'jamendo',
    providerTrackId: String(item.id || Math.random()),
    title: item.name || 'Jamendo Track',
    artist: item.artist_name || 'Jamendo Artist',
    album: item.album_name || 'Jamendo Album',
    durationSeconds: item.duration || 210,
    artworkUrl: item.image || null,
    audioUrl: item.audio || null,
    downloadUrl: item.audiodownload || item.audio || null,
    downloadAllowed: Boolean(item.audiodownload_allowed !== false),
    externalUrl: item.shareurl || 'https://jamendo.com',
    genres: genres.length > 0 ? genres : ['Music'],
    year: parseYear(item.releasedate),
    isPlayable: Boolean(item.audio),
  };
}

interface iTunesTrackRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  trackViewUrl?: string;
  releaseDate?: string;
  primaryGenreName?: string;
}

interface iTunesSearchResponse {
  resultCount?: number;
  results?: iTunesTrackRaw[];
}

interface AudiusTrackRaw {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  tags?: string | null;
  release_date?: string | null;
  created_at?: string | null;
  permalink?: string | null;
  is_streamable?: boolean;
  is_stream_gated?: boolean;
  is_downloadable?: boolean;
  is_delete?: boolean;
  access?: {
    stream?: boolean;
    download?: boolean;
  } | null;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  } | null;
  user?: {
    name?: string;
    handle?: string;
  } | null;
}

interface AudiusTracksResponse {
  data?: AudiusTrackRaw[];
}

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string;
  date?: string;
  year?: string | number;
}

interface ArchiveSearchResponse {
  response?: {
    docs?: ArchiveDoc[];
  };
}

interface ArchiveFileRecord {
  name?: string;
  format?: string;
  length?: string | number;
}

interface ArchiveMetadataResponse {
  server?: string;
  dir?: string;
  files?: ArchiveFileRecord[];
  metadata?: {
    title?: string;
    creator?: string;
    date?: string;
  };
}

function normalizeHttpUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  if (url.startsWith('https://') || url.startsWith('http://')) {
    return url;
  }
  return null;
}

function parseYear(dateStr: string | undefined | null): number | null {
  if (dateStr && /^\d{4}/.test(dateStr)) {
    const parsedYear = Number(dateStr.slice(0, 4));
    if (Number.isFinite(parsedYear) && parsedYear > 1900) {
      return parsedYear;
    }
  }
  return null;
}

export function calculateMatchScore(track: { title: string; artist: string }, rawQuery: string): number {
  const queryTerms = rawQuery
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);

  if (queryTerms.length === 0) return 1;

  const titleLower = track.title.toLowerCase();
  const artistLower = track.artist.toLowerCase();

  let score = 0;
  for (const term of queryTerms) {
    if (titleLower.includes(term)) {
      score += 10;
      if (titleLower.startsWith(term)) score += 5;
    }
    if (artistLower.includes(term)) {
      score += 8;
      if (artistLower.startsWith(term)) score += 4;
    }
  }
  return score;
}

export function mapITunesTrack(item: iTunesTrackRaw, fallbackAudioUrl?: string | null): CatalogProviderTrack {
  const id = String(item.trackId || Math.random());
  const title = item.trackName?.trim() || 'Untitled Track';
  const artist = item.artistName?.trim() || 'Unknown Artist';
  const album = item.collectionName?.trim() || 'Single';
  const artworkUrl = normalizeHttpUrl(item.artworkUrl100?.replace('100x100bb', '600x600bb')) || normalizeHttpUrl(item.artworkUrl60);
  const durationSeconds = typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
    ? Math.round(item.trackTimeMillis / 1000)
    : 210;

  const externalUrl = normalizeHttpUrl(item.trackViewUrl) || 'https://music.apple.com';
  const genres = item.primaryGenreName ? [item.primaryGenreName] : ['Music'];
  const year = parseYear(item.releaseDate);

  // If we have a fallback full playable audio stream from Audius/Archive, use it; otherwise use iTunes preview if available
  const audioUrl = fallbackAudioUrl || normalizeHttpUrl(item.previewUrl);

  return {
    provider: 'itunes',
    providerTrackId: id,
    title,
    artist,
    album,
    durationSeconds,
    artworkUrl,
    audioUrl,
    downloadUrl: audioUrl,
    downloadAllowed: Boolean(audioUrl),
    externalUrl,
    genres,
    year,
    isPlayable: Boolean(audioUrl),
  };
}

export function mapAudiusTrack(item: AudiusTrackRaw): CatalogProviderTrack {
  const id = String(item.id || '').trim();
  const streamable =
    item.is_streamable !== false &&
    !item.is_stream_gated &&
    item.is_delete !== true &&
    item.access?.stream !== false;

  const audioUrl =
    id && streamable
      ? `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`
      : null;

  const artworkUrl =
    normalizeHttpUrl(item.artwork?.['480x480']) ||
    normalizeHttpUrl(item.artwork?.['1000x1000']) ||
    normalizeHttpUrl(item.artwork?.['150x150']);

  const externalUrl = item.permalink
    ? `https://audius.co${item.permalink.startsWith('/') ? '' : '/'}${item.permalink}`
    : 'https://audius.co';

  const artist = item.user?.name?.trim() || item.user?.handle?.trim() || 'Independent Artist';

  const rawTags = typeof item.tags === 'string' ? item.tags.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
  const genres = item.genre ? [item.genre, ...rawTags] : (rawTags.length > 0 ? rawTags : ['Music']);

  return {
    provider: 'audius',
    providerTrackId: id,
    title: item.title?.trim() || 'Untitled Track',
    artist,
    album: item.genre?.trim() ? `${item.genre.trim()} · Single` : 'Single',
    durationSeconds:
      typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
        ? Math.round(item.duration)
        : null,
    artworkUrl,
    audioUrl,
    downloadUrl: audioUrl,
    downloadAllowed: Boolean(audioUrl),
    externalUrl,
    genres,
    year: parseYear(item.release_date) ?? parseYear(item.created_at),
    isPlayable: Boolean(audioUrl),
  };
}

async function queryITunes(query: string): Promise<CatalogProviderTrack[]> {
  const params = new URLSearchParams({
    term: query,
    entity: 'song',
    limit: '20',
  });

  try {
    const res = await fetch(`${ITUNES_API_BASE}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as iTunesSearchResponse;
    const results = data.results ?? [];
    return results.map((item) => mapITunesTrack(item));
  } catch {
    return [];
  }
}

async function queryAudius(query: string): Promise<CatalogProviderTrack[]> {
  const params = new URLSearchParams({
    query,
    limit: '15',
    app_name: AUDIUS_APP_NAME,
  });

  try {
    const res = await fetch(`${AUDIUS_API_BASE}/tracks/search?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as AudiusTracksResponse;
    return (data.data ?? []).map(mapAudiusTrack).filter((t) => t.isPlayable);
  } catch {
    return [];
  }
}

async function queryArchive(query: string): Promise<CatalogProviderTrack[]> {
  const archiveUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
    `mediatype:audio AND (title:(${query}) OR creator:(${query})) AND format:(VBR MP3 OR MP3)`
  )}&fl[]=identifier,title,creator,date,year&rows=6&output=json`;

  try {
    const res = await fetch(archiveUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as ArchiveSearchResponse;
    const docs = data.response?.docs ?? [];

    const promises = docs.map(async (doc): Promise<CatalogProviderTrack | null> => {
      const id = doc.identifier;
      if (!id) return null;
      try {
        const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (!metaRes.ok) return null;
        const meta = (await metaRes.json()) as ArchiveMetadataResponse;
        const server = meta.server;
        const dir = meta.dir;
        const files = meta.files ?? [];
        const mp3 = files.find(
          (f) => f.name && (f.format === 'VBR MP3' || f.format === 'MP3' || f.name.endsWith('.mp3'))
        );
        if (!server || !dir || !mp3?.name) return null;

        const audioUrl = `https://${server}${dir}/${mp3.name}`;
        return {
          provider: 'archive',
          providerTrackId: id,
          title: (doc.title || meta.metadata?.title || id).trim(),
          artist: (doc.creator || meta.metadata?.creator || 'Archive Artist').trim(),
          album: 'Archive Collection',
          durationSeconds: 240,
          artworkUrl: null,
          audioUrl,
          downloadUrl: audioUrl,
          downloadAllowed: true,
          externalUrl: `https://archive.org/details/${id}`,
          genres: ['Audio Archive'],
          year: parseYear(String(doc.year || doc.date || meta.metadata?.date || '')),
          isPlayable: true,
        };
      } catch {
        return null;
      }
    });

    const resolved = await Promise.all(promises);
    return resolved.filter((t): t is CatalogProviderTrack => Boolean(t && t.audioUrl));
  } catch {
    return [];
  }
}

export async function searchCatalog(query: string): Promise<CatalogProviderTrack[]> {
  const q = query.trim().slice(0, 200);
  if (!q) return [];

  // Query iTunes (real commercial metadata), Audius, and Archive in parallel
  const [itunesTracks, audiusTracks, archiveTracks] = await Promise.all([
    queryITunes(q).catch(() => []),
    queryAudius(q).catch(() => []),
    queryArchive(q).catch(() => []),
  ]);

  // If iTunes returned tracks, we can also attach available audio streams from audius/archive where possible or use iTunes preview/audioUrl
  const playableAudioPool = [...audiusTracks, ...archiveTracks];

  const merged: CatalogProviderTrack[] = [];
  for (const itTrack of itunesTracks) {
    // Find best audio stream match from pool if available, or keep iTunes audioUrl
    const match = playableAudioPool.find(
      (p) =>
        p.title.toLowerCase().includes(itTrack.title.toLowerCase()) ||
        itTrack.title.toLowerCase().includes(p.title.toLowerCase())
    );
    merged.push({
      ...itTrack,
      audioUrl: match?.audioUrl || itTrack.audioUrl,
      downloadUrl: match?.downloadUrl || itTrack.downloadUrl,
      provider: match ? match.provider : 'itunes',
      isPlayable: Boolean(match?.audioUrl || itTrack.audioUrl),
    });
  }

  // Add remaining playable tracks not in iTunes
  for (const audTrack of audiusTracks) {
    if (!merged.some((m) => m.title.toLowerCase() === audTrack.title.toLowerCase())) {
      merged.push(audTrack);
    }
  }

  const scored = merged.map((t) => ({
    ...t,
    matchScore: calculateMatchScore(t, q),
  }));

  scored.sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));

  const seen = new Set<string>();
  const unique: CatalogProviderTrack[] = [];
  for (const t of scored) {
    const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(t);
    }
  }

  return unique.slice(0, 30);
}

export async function getCatalogByGenre(genre: string): Promise<CatalogProviderTrack[]> {
  const normalized = genre.trim().toLowerCase();
  const searchQ = GENRE_TO_QUERY[normalized] || normalized;
  return searchCatalog(searchQ);
}
