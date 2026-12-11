import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { ZipArchive } from 'archiver';
import {
  CatalogProviderError,
  getCatalogByGenre,
  getCatalogStatus,
  searchCatalog,
} from './catalogProvider.ts';
import {
  normalizeLyricsQuery,
  selectBestLyricCandidate,
  type LyricsCandidate,
} from './lyricsProvider.ts';
import {
  findYouTubeEmbedAlternates,
  getYouTubeCatalogStatus,
  getYouTubeGenreCatalog,
  searchYouTubeCatalog,
} from './youtubeCatalog.ts';
import { findSimilarTracksWithGemini } from './similarSongs.ts';

dotenv.config();

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface PendingAuthState {
  codeVerifier: string;
  createdAt: number;
}

interface SpotifySession {
  id: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
  profile: {
    id: string;
    displayName: string;
    product: string;
    country?: string;
    imageUrl: string | null;
  };
}

const pendingStates = new Map<string, PendingAuthState>();
const spotifySessions = new Map<string, SpotifySession>();

function cleanupExpiredStates() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [state, entry] of pendingStates.entries()) {
    if (entry.createdAt < cutoff) pendingStates.delete(state);
  }
}

function getBaseUrl(): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    return appUrl.replace(/\/+$/, '');
  }
  return `http://localhost:${process.env.PORT || 3000}`;
}

function getRedirectUri(): string {
  const explicit = process.env.SPOTIFY_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${getBaseUrl()}/auth/callback`;
}

function getSpotifyCredentials() {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim() || '';
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

function signSessionId(sessionId: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(sessionId).digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(token: string | undefined | null): string | null {
  if (!token || !token.includes('.')) return null;
  const idx = token.lastIndexOf('.');
  const sessionId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(sessionId).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sessionId;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function extractSession(req: express.Request): SpotifySession | null {
  const authHeader = req.headers.authorization;
  let signedToken: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    signedToken = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    signedToken = cookies.vespera_sid ?? null;
  }
  const sessionId = verifySignedToken(signedToken);
  if (!sessionId) return null;
  return spotifySessions.get(sessionId) ?? null;
}

async function ensureValidSpotifyToken(session: SpotifySession): Promise<string | null> {
  if (Date.now() < session.expiresAt - 60_000) {
    return session.accessToken;
  }
  if (!session.refreshToken) return null;
  const { clientId, clientSecret, configured } = getSpotifyCredentials();
  if (!configured) return null;

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
    client_id: clientId,
  });

  const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${authHeader}`,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return null;

  session.accessToken = data.access_token;
  if (data.refresh_token) session.refreshToken = data.refresh_token;
  session.expiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
  return session.accessToken;
}

function buildPopupResultHtml(payload: Record<string, unknown>, message: string): string {
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeMsg = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>EnCore — Spotify Connection</title>
    <style>
      body { font-family: system-ui, sans-serif; background: #080a0f; color: #f6f7fb; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .box { max-width: 380px; text-align: center; padding: 24px; border-radius: 20px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); }
      p { color: #a7adba; font-size: 14px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="box">
      <p>${safeMsg}</p>
    </div>
    <script>
      (function () {
        var data = ${safePayload};
        if (window.opener) {
          window.opener.postMessage(data, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}

export function createApp(): express.Application {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  // Digital Asset Links verification for Android TWA APK
  app.get(['/.well-known/assetlinks.json', '/api/.well-known/assetlinks.json'], (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.vercel.corrmu.twa',
          sha256_cert_fingerprints: [
            'D9:6B:71:60:2B:60:21:7F:D4:A3:61:A4:BA:DB:4C:56:D6:A8:AD:03:4B:51:8B:41:32:E1:FD:D0:D4:2D:36:B6'
          ]
        }
      },
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.vercel.wencore.twa',
          sha256_cert_fingerprints: [
            '7F:0F:22:FC:BC:04:2E:C0:AA:CD:22:AA:D1:8E:00:02:83:D1:6C:23:20:18:70:CD:00:15:63:80:08:E1:78:20'
          ]
        }
      }
    ]);
  });

  // Health & connectivity check
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, timestamp: Date.now() });
  });

  // YouTube Music catalog status
  app.get('/api/catalog/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getYouTubeCatalogStatus());
  });

  // YouTube Music catalog search
  app.get('/api/catalog/search', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQ) {
      res.json({ tracks: [] });
      return;
    }

    try {
      const tracks = await searchYouTubeCatalog(rawQ);
      res.json({ tracks });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not reach YouTube music catalog.',
        code: 'not_configured',
      });
    }
  });

  // Genre/era catalog lookup via YouTube Music search
  app.get('/api/catalog/genre', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
    if (!rawGenre) {
      res.json({ tracks: [] });
      return;
    }

    try {
      const tracks = await getYouTubeGenreCatalog(rawGenre);
      res.json({ tracks });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not load genre tracks from YouTube Music.',
        code: 'not_configured',
      });
    }
  });

  // Find alternate YouTube video IDs when an embed is restricted (error 101 / 150)
  app.get('/api/catalog/youtube-alternates', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    if (!q) {
      res.json({ videoIds: [] });
      return;
    }
    const exclude = excludeRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const videoIds = await findYouTubeEmbedAlternates(q, exclude);
      res.json({ videoIds });
    } catch {
      res.json({ videoIds: [] });
    }
  });

  // Gemini-powered similar-song vibe identification + YouTube Music track resolution
  app.post('/api/catalog/similar', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body ?? {}) as {
      title?: unknown;
      artist?: unknown;
      album?: unknown;
      genres?: unknown;
      year?: unknown;
      excludeTitles?: unknown;
      excludeVideoIds?: unknown;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Track title is required to find similar songs.' });
      return;
    }

    const artist = typeof body.artist === 'string' ? body.artist.trim() : null;
    const album = typeof body.album === 'string' ? body.album.trim() : null;
    const genres = typeof body.genres === 'string' ? body.genres.trim() : null;
    const year = typeof body.year === 'number' && Number.isFinite(body.year) ? body.year : null;
    const excludeTitles = Array.isArray(body.excludeTitles)
      ? body.excludeTitles.filter((x): x is string => typeof x === 'string')
      : [];
    const excludeVideoIds = Array.isArray(body.excludeVideoIds)
      ? body.excludeVideoIds.filter((x): x is string => typeof x === 'string')
      : [];

    try {
      const result = await findSimilarTracksWithGemini({
        title,
        artist,
        album,
        genres,
        year,
        excludeTitles,
        excludeVideoIds,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not identify similar songs.',
      });
    }
  });

  // LRCLIB + Lyrics.ovh lyrics lookup proxy
  app.get('/api/lyrics', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const trackName = typeof req.query.track_name === 'string' ? req.query.track_name.trim() : '';
    const artistName = typeof req.query.artist_name === 'string' ? req.query.artist_name.trim() : '';
    const albumName = typeof req.query.album_name === 'string' ? req.query.album_name.trim() : '';
    const rawDuration = typeof req.query.duration === 'string' ? Number(req.query.duration) : NaN;
    const durationSeconds = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : null;

    if (!trackName) {
      res.json({ found: false, kind: null, lyricsText: null, provider: null });
      return;
    }

    const headers = {
      Accept: 'application/json',
      'User-Agent': 'EnCore/1.0 (https://lrclib.net)',
    };

    const { cleanTitle, primaryArtist } = normalizeLyricsQuery(trackName, artistName);
    const collectedCandidates: LyricsCandidate[] = [];

    try {
      // Step 1: Exact /api/get when artist_name is available
      if (artistName) {
        const getParams = new URLSearchParams({
          track_name: cleanTitle || trackName,
          artist_name: primaryArtist || artistName,
        });
        if (albumName && !/^(youtube music|single|unknown album)$/i.test(albumName)) {
          getParams.set('album_name', albumName);
        }
        if (durationSeconds !== null) {
          getParams.set('duration', String(Math.round(durationSeconds)));
        }

        try {
          const exactRes = await fetch(`https://lrclib.net/api/get?${getParams.toString()}`, {
            headers,
            signal: AbortSignal.timeout(6500),
          });

          if (exactRes.ok) {
            const exactData = (await exactRes.json()) as LyricsCandidate;
            if (exactData) {
              collectedCandidates.push(exactData);
              const durationCloseEnough =
                durationSeconds === null ||
                typeof exactData.duration !== 'number' ||
                Math.abs(exactData.duration - durationSeconds) <= 6;
              if (exactData.syncedLyrics && exactData.syncedLyrics.trim() && durationCloseEnough && !exactData.instrumental) {
                const picked = selectBestLyricCandidate([exactData], {
                  trackName,
                  artistName,
                  albumName,
                  durationSeconds,
                });
                if (picked) {
                  res.json(picked);
                  return;
                }
              }
            }
          }
        } catch {
          // Continue
        }
      }

      // Step 2: Structured /api/search with cleaned title + artist
      const searchParams = new URLSearchParams({
        track_name: cleanTitle || trackName,
      });
      if (primaryArtist) {
        searchParams.set('artist_name', primaryArtist);
      }

      try {
        const searchRes = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, {
          headers,
          signal: AbortSignal.timeout(6500),
        });
        if (searchRes.ok) {
          const list = (await searchRes.json()) as LyricsCandidate[];
          if (Array.isArray(list)) collectedCandidates.push(...list);
        }
      } catch {
        // Continue
      }

      // Step 3: Broad q search
      const hasSyncedYet = collectedCandidates.some((c) => Boolean(c.syncedLyrics && c.syncedLyrics.trim()));
      if (!hasSyncedYet) {
        const combinedQuery = [cleanTitle || trackName, primaryArtist].filter(Boolean).join(' ');
        if (combinedQuery) {
          try {
            const qParams = new URLSearchParams({ q: combinedQuery });
            const qRes = await fetch(`https://lrclib.net/api/search?${qParams.toString()}`, {
              headers,
              signal: AbortSignal.timeout(6500),
            });
            if (qRes.ok) {
              const list = (await qRes.json()) as LyricsCandidate[];
              if (Array.isArray(list)) collectedCandidates.push(...list);
            }
          } catch {
            // Continue
          }
        }
      }

      const bestLrclib = selectBestLyricCandidate(collectedCandidates, {
        trackName,
        artistName,
        albumName,
        durationSeconds,
      });

      if (bestLrclib) {
        res.json(bestLrclib);
        return;
      }
    } catch (err) {
      console.warn('LRCLIB lookup failed, falling back to lyrics.ovh:', err);
    }

    // Step 4: Fallback to lyrics.ovh (plain lyrics)
    if (primaryArtist || artistName) {
      try {
        const ovhArtist = encodeURIComponent(primaryArtist || artistName);
        const ovhTitle = encodeURIComponent(cleanTitle || trackName);
        const ovhRes = await fetch(`https://api.lyrics.ovh/v1/${ovhArtist}/${ovhTitle}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        });
        if (ovhRes.ok) {
          const ovhData = (await ovhRes.json()) as { lyrics?: string };
          if (ovhData.lyrics && ovhData.lyrics.trim()) {
            res.json({
              found: true,
              kind: 'plain',
              lyricsText: ovhData.lyrics.trim(),
              provider: 'lyrics.ovh',
            });
            return;
          }
        }
      } catch {
        // Not found
      }
    }

    res.json({ found: false, kind: null, lyricsText: null, provider: null });
  });

  // Spotify Auth status
  app.get('/api/spotify/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { configured } = getSpotifyCredentials();
    const session = extractSession(req);
    res.json({
      configured,
      connected: Boolean(session),
      profile: session ? session.profile : null,
      redirectUri: getRedirectUri(),
      reason: configured
        ? null
        : 'Spotify developer credentials are not configured on the server.',
    });
  });

  // Spotify login redirect
  app.get('/api/spotify/login', (_req, res) => {
    const { clientId, configured } = getSpotifyCredentials();
    if (!configured) {
      res.status(503).json({ error: 'Spotify is not configured on this server.' });
      return;
    }
    cleanupExpiredStates();
    const state = crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    pendingStates.set(state, { codeVerifier, createdAt: Date.now() });

    const scopes = [
      'user-read-private',
      'user-read-email',
      'streaming',
      'user-modify-playback-state',
      'user-read-playback-state',
    ].join(' ');

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: scopes,
      redirect_uri: getRedirectUri(),
      state,
      code_challenge_method: 'S256',
      code_challenge: codeChallenge,
    });

    res.redirect(`https://accounts.spotify.com/authorize?${params.toString()}`);
  });

  // Spotify OAuth callback
  app.get('/auth/callback', async (req, res) => {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const error = req.query.error as string | undefined;

    if (error) {
      res.send(buildPopupResultHtml({ success: false, error }, `Spotify login cancelled: ${error}`));
      return;
    }

    if (!code || !state || !pendingStates.has(state)) {
      res.status(400).send(buildPopupResultHtml({ success: false, error: 'invalid_state' }, 'Invalid state parameter.'));
      return;
    }

    const { codeVerifier } = pendingStates.get(state)!;
    pendingStates.delete(state);
    const { clientId, clientSecret } = getSpotifyCredentials();

    try {
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(),
        client_id: clientId,
        code_verifier: codeVerifier,
      });

      const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${authHeader}`,
        },
        body: tokenBody.toString(),
      });

      if (!tokenRes.ok) {
        res.status(tokenRes.status).send(buildPopupResultHtml({ success: false, error: 'token_exchange_failed' }, 'Token exchange failed.'));
        return;
      }

      const tokenData = (await tokenRes.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
      };

      const profRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!profRes.ok) {
        res.status(502).send(buildPopupResultHtml({ success: false, error: 'profile_fetch_failed' }, 'Failed to fetch Spotify profile.'));
        return;
      }

      const profile = (await profRes.json()) as {
        id: string;
        display_name: string;
        product: string;
        country?: string;
        images?: Array<{ url: string }>;
      };

      const sessionId = crypto.randomUUID();
      const signedToken = signSessionId(sessionId);

      spotifySessions.set(sessionId, {
        id: sessionId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token ?? null,
        expiresAt: Date.now() + tokenData.expires_in * 1000,
        profile: {
          id: profile.id,
          displayName: profile.display_name || profile.id,
          product: profile.product || 'free',
          country: profile.country,
          imageUrl: profile.images?.[0]?.url ?? null,
        },
      });

      res.setHeader(
        'Set-Cookie',
        `vespera_sid=${signedToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}`
      );

      res.send(
        buildPopupResultHtml(
          {
            success: true,
            token: signedToken,
            profile: {
              id: profile.id,
              displayName: profile.display_name,
              product: profile.product,
            },
          },
          'Connected Spotify successfully! You can close this window.'
        )
      );
    } catch {
      res.status(500).send(buildPopupResultHtml({ success: false, error: 'server_error' }, 'Internal server error while connecting Spotify.'));
    }
  });

  // Spotify logout
  app.post('/api/spotify/logout', (req, res) => {
    const session = extractSession(req);
    if (session) {
      spotifySessions.delete(session.id);
    }
    res.setHeader('Set-Cookie', 'vespera_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  // Spotify token for SDK
  app.get('/api/spotify/token', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSession(req);
    if (!session) {
      res.status(401).json({ error: 'No active Spotify session.' });
      return;
    }

    const token = await ensureValidSpotifyToken(session);
    if (!token) {
      res.status(401).json({ error: 'Could not refresh Spotify token.' });
      return;
    }

    res.json({
      accessToken: token,
      expiresAt: session.expiresAt,
      isPremium: session.profile.product === 'premium',
    });
  });

  // Creator export bundle
  const CREATOR_EMAIL = 'markklenttasitorno@gmail.com';

  const handleExportBundle = async (req: express.Request, res: express.Response) => {
    const rawEmail =
      (req.query.email as string) ||
      (req.body?.email as string) ||
      (req.headers['x-user-email'] as string) ||
      '';
    const email = rawEmail.toLowerCase().trim();

    if (email !== CREATOR_EMAIL) {
      res.status(403).json({
        error:
          'Forbidden: Secret project download is restricted to the authorized creator account (markklenttasitorno@gmail.com).',
      });
      return;
    }

    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `encore-music-player-full-source-${dateStr}.zip`;

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      const archive = new ZipArchive({
        zlib: { level: 9 },
      });

      archive.on('warning', (err: { code?: string }) => {
        if (err.code === 'ENOENT') {
          console.warn('Archive packing warning:', err);
        } else {
          throw err;
        }
      });

      archive.on('error', (err: unknown) => {
        console.error('Archive packing error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to generate project archive' });
        }
      });

      archive.pipe(res);

      const rootDir = process.cwd();

      // Core folders
      const dirsToInclude = ['src', 'server', 'public', 'api'];
      for (const dir of dirsToInclude) {
        const fullDir = path.join(rootDir, dir);
        if (fs.existsSync(fullDir)) {
          archive.directory(fullDir, dir);
        }
      }

      // Root files
      const filesToInclude = [
        'index.html',
        'server.ts',
        'vercel.json',
        'package.json',
        'tsconfig.json',
        'tsconfig.node.json',
        'vite.config.ts',
        '.env.example',
        'metadata.json',
        'firebase-applet-config.json',
      ];

      for (const file of filesToInclude) {
        const fullFile = path.join(rootDir, file);
        if (fs.existsSync(fullFile)) {
          archive.file(fullFile, { name: file });
        }
      }

      const readmeContent = `# EnCore Music Player — Complete Source Code Backup
Generated for markklenttasitorno@gmail.com on ${new Date().toUTCString()}

## How to Run This Project

### Option 1: Run Locally (Fastest)
1. Ensure Node.js 18 or 20+ is installed.
2. In terminal, run:
   npm install
   npm run dev
3. Open http://localhost:3000!

### Option 2: Deploy Free on Render (Recommended for full backend)
1. Push this folder to a GitHub repository.
2. Go to render.com -> New Web Service.
3. Build Command: npm install && npm run build
4. Start Command: npm start
5. Free 24/7 hosting with all YouTube Music search and lyrics working out of the box!

### Option 3: Deploy Free on Vercel
1. Push this folder to GitHub.
2. Import project into Vercel.
3. Pre-configured vercel.json & api/index.ts automatically route frontend and backend APIs!
`;
      archive.append(readmeContent, { name: 'README.md' });

      await archive.finalize();
    } catch (err) {
      console.error('Error streaming project export bundle:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error while building bundle.' });
      }
    }
  };

  app.get('/api/dev/export-bundle', handleExportBundle);
  app.post('/api/dev/export-bundle', handleExportBundle);

  return app;
}
