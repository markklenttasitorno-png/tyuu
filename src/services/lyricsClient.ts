import type { LyricsKind } from '../types/music';

export interface LrclibLookupResult {
  found: boolean;
  kind: LyricsKind | null;
  lyricsText: string | null;
  instrumental?: boolean;
  provider?: 'LRCLIB' | 'Lyrics.ovh' | null;
}

export async function fetchLyricsFromLrclib(params: {
  title: string;
  artist?: string | null;
  album?: string | null;
  durationSeconds?: number | null;
  signal?: AbortSignal;
}): Promise<LrclibLookupResult> {
  const qs = new URLSearchParams();
  qs.set('track_name', params.title.trim());
  if (params.artist?.trim()) {
    qs.set('artist_name', params.artist.trim());
  }
  if (params.album?.trim()) {
    qs.set('album_name', params.album.trim());
  }
  if (
    typeof params.durationSeconds === 'number' &&
    Number.isFinite(params.durationSeconds) &&
    params.durationSeconds > 0
  ) {
    qs.set('duration', String(Math.round(params.durationSeconds)));
  }

  try {
    const res = await fetch(`/api/lyrics?${qs.toString()}`, {
      cache: 'no-store',
      signal: params.signal,
    });
    if (!res.ok) {
      return { found: false, kind: null, lyricsText: null };
    }
    const data = (await res.json()) as LrclibLookupResult;
    return {
      found: Boolean(data.found && data.lyricsText),
      kind: data.kind ?? null,
      lyricsText: data.lyricsText ?? null,
      instrumental: data.instrumental,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { found: false, kind: null, lyricsText: null };
  }
}
