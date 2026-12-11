import type { CatalogProviderStatus, CatalogSearchResultItem } from '../types/music';

/**
 * Swappable Client Catalog Service
 * Communicates solely with /api/catalog/* so switching online catalog providers
 * only touches server/catalogProvider.ts and this file.
 */

export class CatalogSearchError extends Error {
  code: 'not_configured' | 'rate_limited' | 'provider_error' | 'network_error';
  status?: number;

  constructor(
    message: string,
    code: 'not_configured' | 'rate_limited' | 'provider_error' | 'network_error',
    status?: number
  ) {
    super(message);
    this.name = 'CatalogSearchError';
    this.code = code;
    this.status = status;
  }
}

export async function fetchCatalogStatus(signal?: AbortSignal): Promise<CatalogProviderStatus> {
  try {
    const res = await fetch('/api/catalog/status', {
      cache: 'no-store',
      signal,
    });
    if (!res.ok) {
      return {
        provider: 'youtube',
        configured: false,
        reason: 'Could not verify YouTube catalog status.',
      };
    }
    return (await res.json()) as CatalogProviderStatus;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      provider: 'youtube',
      configured: false,
      reason: 'Offline or catalog status unreachable.',
    };
  }
}

async function requestCatalogEndpoint(
  url: string,
  signal?: AbortSignal
): Promise<CatalogSearchResultItem[]> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new CatalogSearchError(
      'Unable to reach the catalog service. Check your connection and try again.',
      'network_error'
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    tracks?: CatalogSearchResultItem[];
    error?: string;
    code?: string;
  };

  if (res.status === 503 || data.code === 'not_configured') {
    throw new CatalogSearchError(
      data.error ||
        'YouTube Music catalog search is temporarily unavailable.',
      'not_configured',
      503
    );
  }

  if (res.status === 429) {
    throw new CatalogSearchError(
      data.error || 'Catalog rate limit reached. Wait a moment and retry.',
      'rate_limited',
      429
    );
  }

  if (!res.ok) {
    throw new CatalogSearchError(
      data.error || `Catalog request failed (${res.status}).`,
      'provider_error',
      res.status
    );
  }

  return data.tracks ?? [];
}

export async function searchPublicCatalog(
  query: string,
  signal?: AbortSignal
): Promise<CatalogSearchResultItem[]> {
  const params = new URLSearchParams({ q: query });
  return requestCatalogEndpoint(`/api/catalog/search?${params.toString()}`, signal);
}

export async function fetchCatalogByGenre(
  genre: string,
  signal?: AbortSignal
): Promise<CatalogSearchResultItem[]> {
  const params = new URLSearchParams({ genre });
  return requestCatalogEndpoint(`/api/catalog/genre?${params.toString()}`, signal);
}

export async function fetchYouTubeAlternates(
  query: string,
  excludeVideoIds: string[],
  signal?: AbortSignal
): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      exclude: excludeVideoIds.filter(Boolean).join(','),
    });
    const res = await fetch(`/api/catalog/youtube-alternates?${params.toString()}`, {
      cache: 'no-store',
      signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { videoIds?: string[] };
    return Array.isArray(data.videoIds) ? data.videoIds : [];
  } catch {
    return [];
  }
}

export async function fetchSimilarCatalogTracks(params: {
  title: string;
  artist?: string | null;
  album?: string | null;
  genres?: string | null;
  year?: number | null;
  excludeTitles?: string[];
  excludeVideoIds?: string[];
  signal?: AbortSignal;
}): Promise<{ vibeSummary: string; tracks: CatalogSearchResultItem[] }> {
  let res: Response;
  try {
    res = await fetch('/api/catalog/similar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        title: params.title,
        artist: params.artist ?? null,
        album: params.album ?? null,
        genres: params.genres ?? null,
        year: params.year ?? null,
        excludeTitles: params.excludeTitles ?? [],
        excludeVideoIds: params.excludeVideoIds ?? [],
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new CatalogSearchError(
      'Unable to reach similar-song radio service.',
      'network_error'
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    vibeSummary?: string;
    tracks?: CatalogSearchResultItem[];
    error?: string;
  };

  if (!res.ok) {
    throw new CatalogSearchError(
      data.error || `Similar-song radio failed (${res.status}).`,
      'provider_error',
      res.status
    );
  }

  return {
    vibeSummary: data.vibeSummary || 'Similar Vibe Mix',
    tracks: Array.isArray(data.tracks) ? data.tracks : [],
  };
}
