import type { SpotifyConnectionState, SpotifySearchResultItem } from '../types/music';

export interface SpotifyStatusResponse extends SpotifyConnectionState {
  redirectUri: string;
}

export class SpotifySearchError extends Error {
  code: 'auth_required' | 'rate_limited' | 'not_configured' | 'provider_error' | 'network_error';
  status?: number;

  constructor(
    message: string,
    code: 'auth_required' | 'rate_limited' | 'not_configured' | 'provider_error' | 'network_error',
    status?: number
  ) {
    super(message);
    this.name = 'SpotifySearchError';
    this.code = code;
    this.status = status;
  }
}

function buildHeaders(sessionToken: string | null): HeadersInit {
  const headers: Record<string, string> = {};
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  return headers;
}

export async function fetchSpotifyStatus(sessionToken: string | null): Promise<SpotifyStatusResponse> {
  const res = await fetch('/api/spotify/status', {
    cache: 'no-store',
    headers: buildHeaders(sessionToken),
  });
  if (!res.ok) {
    throw new Error('Could not check Spotify connection status.');
  }
  return res.json();
}

export async function fetchSpotifyAuthUrl(): Promise<string> {
  const res = await fetch('/api/spotify/auth-url', { cache: 'no-store' });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Spotify authorization is unavailable.');
  }
  return data.url;
}

export async function disconnectSpotifySession(sessionToken: string | null): Promise<void> {
  await fetch('/api/spotify/disconnect', {
    method: 'POST',
    headers: buildHeaders(sessionToken),
  });
}

export async function searchSpotifyCatalog(
  query: string,
  sessionToken: string | null,
  signal?: AbortSignal
): Promise<SpotifySearchResultItem[]> {
  const params = new URLSearchParams({ q: query });
  let res: Response;
  try {
    res = await fetch(`/api/spotify/search?${params.toString()}`, {
      cache: 'no-store',
      headers: buildHeaders(sessionToken),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new SpotifySearchError('Could not reach Spotify search service.', 'network_error');
  }

  const data = (await res.json().catch(() => ({}))) as {
    tracks?: SpotifySearchResultItem[];
    error?: string;
  };
  if (!res.ok) {
    if (res.status === 401) {
      throw new SpotifySearchError(
        data.error || 'Spotify authorization is required.',
        'auth_required',
        401
      );
    }
    if (res.status === 429) {
      throw new SpotifySearchError(
        data.error || 'Spotify search rate limit reached. Retry shortly.',
        'rate_limited',
        429
      );
    }
    if (res.status === 503) {
      throw new SpotifySearchError(
        data.error || 'Spotify developer credentials are not configured.',
        'not_configured',
        503
      );
    }
    throw new SpotifySearchError(
      data.error || `Spotify search failed (${res.status}).`,
      'provider_error',
      res.status
    );
  }
  return data.tracks ?? [];
}

export async function fetchSpotifyPlaybackToken(sessionToken: string | null): Promise<string> {
  const res = await fetch('/api/spotify/playback-token', {
    cache: 'no-store',
    headers: buildHeaders(sessionToken),
  });
  const data = (await res.json().catch(() => ({}))) as { accessToken?: string; error?: string };
  if (!res.ok || !data.accessToken) {
    throw new Error(data.error || 'Spotify playback token unavailable.');
  }
  return data.accessToken;
}
