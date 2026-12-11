import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { searchYouTubeCatalog, type YouTubeTrack } from './youtubeCatalog.ts';

export interface SimilarSeedInput {
  title: string;
  artist?: string | null;
  album?: string | null;
  genres?: string | null;
  year?: number | null;
  excludeTitles?: string[];
  excludeVideoIds?: string[];
}

export interface SimilarCandidate {
  title: string;
  artist: string;
}

export interface SimilarSongsResult {
  vibeSummary: string;
  tracks: YouTubeTrack[];
}

export function normalizeSongMatch(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(official|audio|video|lyrics|lyric|hd|4k|remaster(ed)?|feat\.?|ft\.?)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDecadeLabel(year?: number | null): string | null {
  if (!year || !Number.isFinite(year) || year < 1940 || year > 2035) return null;
  const decade = Math.floor(year / 10) * 10;
  return `${decade}s`;
}

export function buildSimilarSongsPrompt(seed: SimilarSeedInput): string {
  const title = seed.title.trim();
  const artist = seed.artist?.trim() || 'Unknown Artist';
  const decade = getDecadeLabel(seed.year);
  const details: string[] = [
    `Last played track: "${title}" by ${artist}`,
    seed.album ? `Album: ${seed.album}` : '',
    seed.genres ? `Genre tags: ${seed.genres}` : '',
    seed.year ? `Release year: ${seed.year}${decade ? ` (${decade} era)` : ''}` : '',
  ].filter(Boolean);

  const excludeList = (seed.excludeTitles ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 16);

  return [
    'Analyze the musical DNA of the last played song: its exact release era/decade nostalgia, sub-genre, drum groove & tempo, instrumentation (synths, 808s, guitars, pianos, samples), vocal delivery, and emotional atmosphere.',
    'Recommend 7 real, iconic or deeply fitting songs by DIFFERENT artists that lock into that exact same nostalgic era, genre, and sonic vibe.',
    'Do NOT just repeat more songs by the same artist or remixes/versions of the same song.',
    'Examples of strict era + vibe matching:',
    '- A 2010s nostalgic hip-hop / melodic rap cut -> pair with iconic 2010s nostalgic hip-hop / melodic rap cuts (e.g. J. Cole, Drake, Kid Cudi, Kendrick Lamar, Wiz Khalifa, Mac Miller, Kanye West) rather than modern 2024 trap or pop.',
    '- A dreamy 80s synthpop track -> pair with lush nostalgic 80s synthwave / new-wave cuts across artists.',
    '- A late-2000s/early-2010s R&B ballad -> pair with smooth nostalgic 2000s/2010s R&B across artists.',
    '',
    details.join('\n'),
    excludeList.length > 0
      ? `\nDo NOT include any of these already played or queued songs:\n- ${excludeList.join('\n- ')}`
      : '',
    '',
    'Return JSON with a concise 3-6 word vibeSummary (like "2010s Nostalgic Hip-Hop" or "Dreamy 80s Synthpop") and 7 distinct { title, artist } recommendations.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildFallbackSearchQueries(seed: SimilarSeedInput): {
  vibeSummary: string;
  queries: string[];
} {
  const decade = getDecadeLabel(seed.year);
  const cleanGenre = (seed.genres ?? '')
    .split(/[,/]/)
    .map((g) => g.trim())
    .filter(Boolean)[0];
  const title = seed.title.trim();
  const artist = (seed.artist ?? '').trim();

  const vibeParts = [decade, cleanGenre || 'Nostalgic', 'Mix'].filter(Boolean);
  const vibeSummary =
    vibeParts.length >= 2 ? vibeParts.slice(0, 3).join(' ') : `${artist || title} Vibe Mix`;

  const queries: string[] = [];
  if (decade && cleanGenre) {
    queries.push(`${decade} ${cleanGenre} hits`);
    queries.push(`nostalgic ${decade} ${cleanGenre}`);
  } else if (cleanGenre) {
    queries.push(`${cleanGenre} nostalgic hits`);
  }
  if (artist) {
    queries.push(`${artist} mix type song`);
  }
  queries.push(`${title} ${artist} similar vibe`.trim());

  return {
    vibeSummary,
    queries: Array.from(new Set(queries)).slice(0, 3),
  };
}

export function filterSimilarCandidates(
  candidates: SimilarCandidate[],
  seedTitle: string,
  seedArtist?: string | null,
  excludeTitles: string[] = []
): SimilarCandidate[] {
  const blockedTitles = new Set<string>();
  const normSeedTitle = normalizeSongMatch(seedTitle);
  const normSeedArtist = normalizeSongMatch(seedArtist);
  if (normSeedTitle) blockedTitles.add(normSeedTitle);

  for (const ex of excludeTitles) {
    const raw = ex.split(' - ')[0] || ex;
    const normEx = normalizeSongMatch(raw);
    if (normEx) blockedTitles.add(normEx);
    const normFull = normalizeSongMatch(ex);
    if (normFull) blockedTitles.add(normFull);
  }

  const out: SimilarCandidate[] = [];
  const seenKeys = new Set<string>();
  const seenArtists = new Set<string>();

  for (const cand of candidates) {
    const cleanTitle = (cand.title ?? '').trim();
    const cleanArtist = (cand.artist ?? '').trim();
    if (!cleanTitle || !cleanArtist) continue;

    const nTitle = normalizeSongMatch(cleanTitle);
    const nArtist = normalizeSongMatch(cleanArtist);
    if (!nTitle || !nArtist) continue;
    if (blockedTitles.has(nTitle) || blockedTitles.has(`${nTitle} ${nArtist}`)) continue;
    if (normSeedArtist && nTitle === normSeedTitle && nArtist === normSeedArtist) continue;

    const dedupKey = `${nTitle}::${nArtist}`;
    if (seenKeys.has(dedupKey)) continue;
    // Keep artist diversity across radio queue suggestions
    if (seenArtists.has(nArtist)) continue;

    seenKeys.add(dedupKey);
    seenArtists.add(nArtist);
    out.push({ title: cleanTitle, artist: cleanArtist });
  }

  return out;
}

const rejectedGeminiKeys = new Set<string>();

export function isUsableGeminiApiKey(rawKey?: string | null): boolean {
  const key = (rawKey ?? '').trim();
  if (!key) return false;
  if (key === 'MY_GEMINI_API_KEY') return false;
  if (/^__[A-Z0-9_]+__$/i.test(key)) return false;
  if (/^(your[-_]?|placeholder|replace[-_]?|changeme|null|undefined)/i.test(key)) {
    return false;
  }
  if (rejectedGeminiKeys.has(key)) return false;
  return true;
}

export function isGeminiAuthError(err: unknown): boolean {
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');
  return /\b(401|403)\b|UNAUTHENTICATED|API_KEY_INVALID|API key not valid|ACCESS_TOKEN_TYPE_UNSUPPORTED|PERMISSION_DENIED/i.test(
    text
  );
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!isUsableGeminiApiKey(apiKey)) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function pickBestResolvedTrack(
  results: YouTubeTrack[],
  candidate: SimilarCandidate,
  excludedVideoIds: Set<string>,
  excludedTitles: Set<string>
): YouTubeTrack | null {
  const targetTitle = normalizeSongMatch(candidate.title);
  const targetArtist = normalizeSongMatch(candidate.artist);

  const eligible = results.filter((item) => {
    if (!item.providerTrackId || excludedVideoIds.has(item.providerTrackId)) return false;
    const nItemTitle = normalizeSongMatch(item.title);
    if (excludedTitles.has(nItemTitle)) return false;
    return true;
  });

  if (eligible.length === 0) return null;

  const exactish = eligible.find((item) => {
    const t = normalizeSongMatch(item.title);
    const a = normalizeSongMatch(item.artist);
    return (
      (t.includes(targetTitle) || targetTitle.includes(t)) &&
      (a.includes(targetArtist) || targetArtist.includes(a))
    );
  });

  if (exactish) return exactish;

  const titleMatch = eligible.find((item) => {
    const t = normalizeSongMatch(item.title);
    return t.includes(targetTitle) || targetTitle.includes(t);
  });

  return titleMatch ?? eligible[0];
}

function buildExcludedSets(seed: SimilarSeedInput) {
  const excludedVideoIds = new Set((seed.excludeVideoIds ?? []).filter(Boolean));
  const excludedTitles = new Set<string>();
  const seedNorm = normalizeSongMatch(seed.title);
  if (seedNorm) excludedTitles.add(seedNorm);
  for (const ex of seed.excludeTitles ?? []) {
    const raw = ex.split(' - ')[0] || ex;
    const norm = normalizeSongMatch(raw);
    if (norm) excludedTitles.add(norm);
  }
  return { excludedVideoIds, excludedTitles };
}

async function fallbackYouTubeSimilarSearch(seed: SimilarSeedInput): Promise<SimilarSongsResult> {
  const { vibeSummary, queries } = buildFallbackSearchQueries(seed);
  const { excludedVideoIds, excludedTitles } = buildExcludedSets(seed);
  const normSeedArtist = normalizeSongMatch(seed.artist);
  const seenArtists = new Set<string>();
  const finalTracks: YouTubeTrack[] = [];

  for (const query of queries) {
    if (finalTracks.length >= 5) break;
    try {
      const results = await searchYouTubeCatalog(query);
      for (const item of results) {
        if (finalTracks.length >= 6) break;
        if (!item.providerTrackId || excludedVideoIds.has(item.providerTrackId)) continue;
        const nTitle = normalizeSongMatch(item.title);
        const nArtist = normalizeSongMatch(item.artist);
        if (!nTitle || excludedTitles.has(nTitle)) continue;
        if (normSeedArtist && nArtist === normSeedArtist) continue;
        if (nArtist && seenArtists.has(nArtist)) continue;

        excludedVideoIds.add(item.providerTrackId);
        excludedTitles.add(nTitle);
        if (nArtist) seenArtists.add(nArtist);
        finalTracks.push(item);
      }
    } catch {
      // Try next fallback query
    }
  }

  return {
    vibeSummary,
    tracks: finalTracks,
  };
}

export async function findSimilarTracksWithGemini(
  seed: SimilarSeedInput
): Promise<SimilarSongsResult> {
  const ai = createGeminiClient();
  if (!ai) {
    return fallbackYouTubeSimilarSearch(seed);
  }

  try {
    const prompt = buildSimilarSongsPrompt(seed);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are an expert music curator and sonic historian. Identify the true era, genre, and sonic DNA of a song and suggest real commercial tracks by varied artists with matching instrumentation, nostalgia, and vibe.',
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            vibeSummary: {
              type: Type.STRING,
              description: 'Short 3-6 word label describing the identified sonic vibe and era.',
            },
            candidates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: 'Exact song title.',
                  },
                  artist: {
                    type: Type.STRING,
                    description: 'Primary recording artist name.',
                  },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '{}')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(rawText || '{}') as {
      vibeSummary?: string;
      candidates?: SimilarCandidate[];
    };

    const vibeSummary =
      typeof parsed.vibeSummary === 'string' && parsed.vibeSummary.trim()
        ? parsed.vibeSummary.trim()
        : 'Similar Vibe Mix';

    const filtered = filterSimilarCandidates(
      Array.isArray(parsed.candidates) ? parsed.candidates : [],
      seed.title,
      seed.artist,
      seed.excludeTitles ?? []
    ).slice(0, 6);

    if (filtered.length === 0) {
      return fallbackYouTubeSimilarSearch(seed);
    }

    const { excludedVideoIds, excludedTitles } = buildExcludedSets(seed);

    const resolvedLists = await Promise.all(
      filtered.map(async (cand) => {
        try {
          const list = await searchYouTubeCatalog(`${cand.title} ${cand.artist}`);
          return { cand, list };
        } catch {
          return { cand, list: [] as YouTubeTrack[] };
        }
      })
    );

    const finalTracks: YouTubeTrack[] = [];
    for (const { cand, list } of resolvedLists) {
      const picked = pickBestResolvedTrack(list, cand, excludedVideoIds, excludedTitles);
      if (!picked) continue;
      excludedVideoIds.add(picked.providerTrackId);
      const nPickedTitle = normalizeSongMatch(picked.title);
      if (nPickedTitle) excludedTitles.add(nPickedTitle);
      finalTracks.push(picked);
    }

    if (finalTracks.length === 0) {
      return fallbackYouTubeSimilarSearch(seed);
    }

    return {
      vibeSummary,
      tracks: finalTracks,
    };
  } catch (err) {
    const activeKey = process.env.GEMINI_API_KEY?.trim();
    if (isGeminiAuthError(err)) {
      if (activeKey) {
        rejectedGeminiKeys.add(activeKey);
      }
      console.info('Gemini API key unavailable for similar-song curation; using YouTube catalog radio.');
    } else {
      const msg = err instanceof Error ? err.message : 'Unexpected Gemini lookup error';
      console.info('Gemini similar-song lookup skipped, using YouTube catalog radio:', msg);
    }
    return fallbackYouTubeSimilarSearch(seed);
  }
}
