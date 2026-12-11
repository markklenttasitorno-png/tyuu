# REVISION 4 — REPAIR REAL SONG SEARCH; REMOVE AI-GENERATED / FAKE TRACK RESULTS
## Google AI Studio / Gemini — apply to the EXISTING cloud music-player project

The search feature is currently unacceptable. When I search for music, the app displays songs that appear to be AI-generated or invented by Gemini, especially generic trap tracks. I want to search for REAL, RELEASED SONGS by REAL ARTISTS using a real music catalog/search provider.

This is a targeted repair of the existing app. Do not rebuild it, do not remove the current player, do not remove selective liquid-glass styling, and do not change unrelated working features.

## 1. NON-NEGOTIABLE: SEARCH MUST RETURN REAL CATALOG RESULTS

The search box must query an actual external music catalog/provider through its official API or approved SDK.

It must NOT:
- Ask Gemini/any LLM to invent songs, artists, albums, track names, or search results.
- Generate fictional trap songs or AI music as search results.
- Fill the result list with hard-coded examples, demo records, seeded mock data, placeholder tracks, or random recommendations.
- Treat a text-generation response as a music catalog.
- Display a track unless its identity is backed by a real provider result or a user-imported local file.
- Silently switch to generated content when the provider returns no results, errors, or credentials are missing.

Disable any AI-generated music-result fallback in production. Search is a data-retrieval function, not a generative-AI function.

## 2. TRACE AND REMOVE THE CURRENT FAKE-RESULT SOURCE

Before editing, inspect the full search path:
- Search input component and submit/typing handlers.
- Search service / hook / state manager.
- Backend API route or server function.
- Provider SDK/API integration.
- Any Gemini model call connected to search.
- Any hard-coded arrays, demo catalog, fixtures, seed data, sample songs, fake recommendations, or fallback generators.
- Any local database records being mixed into online search.
- Result normalization and rendering.

Find the exact code path that creates the trap-song results. Remove that behavior from production search. Do not merely hide the tracks in the UI or filter out the word “trap”; that would leave the fake-result generator active.

Keep test fixtures isolated to automated tests and development-only environments. Production must never use them as real search results.

If an LLM is currently called to interpret a query, it may optionally help normalize the user's text, but the final search must go to the selected catalog API and every displayed result must come from that provider. Prefer direct query forwarding over an LLM step.

## 3. USE A REAL, DOCUMENTED MUSIC CATALOG SEARCH SOURCE

Investigate official, currently supported provider options and implement the best source that is actually accessible to this project.

### Spotify Web API
Use Spotify's official Search for Item endpoint for real catalog metadata where the app has valid authorization and access. Search can return tracks, albums, artists, and playlists. Use track search for song queries and preserve the returned Spotify track ID, URI, title, artist, album, artwork, duration, and external Spotify URL when supplied.

Important limitations to respect:
- Spotify Web API access requires authorization and current developer eligibility.
- Spotify catalog search metadata does not automatically grant full audio playback.
- The `preview_url` field is a 30-second preview and is deprecated; do not use it as a full track.
- Do not download Spotify catalog audio, rip streams, scrape player endpoints, or bypass Premium/account/region restrictions.
- Provide an “Open in Spotify” action when the app can identify a track but cannot play it directly.
- Follow Spotify attribution, branding, artwork, and developer platform rules.

Official references:
- Search endpoint: https://developer.spotify.com/documentation/web-api/reference/search
- Web API overview: https://developer.spotify.com/documentation/web-api

### YouTube Data API and official embedded playback
YouTube's official Data API can search for real videos and return video metadata. It is a video search/catalog source, not a raw audio-stream API.
- Search only for actual videos returned by the official API.
- Use the official YouTube embedded player for playback where allowed.
- Do not extract audio URLs, use unofficial download endpoints, remove ads, or bypass playback restrictions.
- Label results as YouTube videos when appropriate; do not represent them as Spotify tracks or as direct audio files.
- Use official video IDs and embed/player integration.
- Do not assume every result is embeddable or playable in every context; handle restrictions clearly.

Official reference:
- https://developers.google.com/youtube/v3/docs/search/list

### Other catalog providers
You may evaluate other providers only after checking their current official documentation, developer access, licensing, territory and playback restrictions. Do not choose a provider solely because a sample endpoint appears to work. Verify it with a real request from this project's backend.

Do not use a provider whose current API is unavailable, restricted, unstable, or not authorized for the app. Do not rely on an undocumented endpoint.

### Provider choice must be explicit
At completion, state:
- Which exact provider is used for online song search.
- Which official endpoint/SDK is called.
- Whether it returns real tracks, videos, or metadata only.
- What credentials/authorization are needed.
- Which playback action is supported for each result.
- Any account, region, subscription, or developer restrictions.

Do not claim Spotify playback just because Spotify search metadata works.

## 4. IMPLEMENT A REAL SEARCH REQUEST FLOW

When the user searches for a song:
1. Read the user's actual query.
2. Send it to the configured provider's official search endpoint.
3. Request track results (and only include albums/artists if the UI explicitly supports those tabs).
4. Parse the provider's actual response.
5. Normalize it into the app's track-result model.
6. Render only records returned by the provider.
7. Keep the provider identity attached to each result.
8. Show loading, empty, error, and authentication states honestly.

Do not have Gemini generate a list before or after the API call.

Support:
- Song title.
- Artist name.
- Title + artist.
- Album name where supported.
- Partial title/artist queries.
- Common punctuation and whitespace variations.
- Pagination or “Load more” using the provider's paging mechanism.
- A clear search reset/clear action.
- Debouncing for text input if live search is used, without losing the final query.
- Cancellation or request IDs so stale responses cannot overwrite newer searches.

Do not add a generic “AI recommended trap songs” section to search results.

## 5. REAL RESULT DATA AND PROVENANCE

Every online result must preserve a real provider identity. Normalize fields such as:
- `provider`
- `providerItemId`
- `providerUri`
- `title`
- `artists`
- `albumTitle`
- `artworkUrl`
- `durationMs` (only if provider returns a real duration)
- `releaseDate` (only if provider returns it)
- `externalUrl`
- `playbackType`
- `isPlayable`
- `previewUrl` (only if supplied, and always explicitly preview-only)

Never fabricate missing artist names, album titles, artwork, duration, popularity, or release dates. Omit unavailable fields or display “Unknown” where appropriate.

Keep online catalog results separate from:
- User-imported local audio files.
- User-created playlists.
- Recently played local tracks.
- Development fixtures.

A local imported file may appear in the user's Library, but it must not be presented as a result from Spotify, YouTube, or another catalog provider.

## 6. RESULT UI — FAMILIAR MUSIC SEARCH, NOT AN AI CONTENT FEED

Preserve the current visual design and selective liquid-glass styling. Do not redesign the entire application.

Search screen should have:
- A familiar search field near the top.
- A clear search icon and clear-text control.
- Search results in a clean vertical music list.
- Real album artwork thumbnails from the provider where allowed.
- Track title as the primary label.
- Artist and album as secondary labels.
- Real duration only when supplied.
- A small, subtle provider/source indication where needed.
- A clear play/open action that reflects what is actually possible.

Avoid:
- Giant generic AI cards.
- Random gradients and decorative blobs.
- Fictional track cover art.
- Fake waveform graphics presented as audio.
- Fake play buttons.
- Unrelated AI chat responses in the result list.
- Trap-only or genre-biased results unless the user actually searched for trap.

The result order should follow the provider's relevance/ranking unless the user selects a supported sort option. Do not secretly bias results toward a genre.

## 7. SEARCH AND PLAYBACK ARE DIFFERENT CAPABILITIES

A real catalog search result is not necessarily a playable full track.

Represent these states accurately:
- Full playback available through an authorized provider integration.
- Official embedded video playback available.
- Preview-only playback.
- Metadata only / open in provider.
- Local imported audio file.

If a result is metadata-only, show “Open in [provider]” rather than a fake Play button.
If a result has only a short preview, label it “Preview” and show its actual duration.
Do not loop, extend, or synthesize previews to make them appear full length.
Do not create AI music to fill playback gaps.

The existing local-file player must continue to play user-imported full-length audio files without requiring an online music catalog login.

## 8. SEARCH FAILURE STATES MUST BE HONEST AND DEBUGGABLE

If the provider returns zero results:
- Show “No matching songs found.”
- Do not fill the screen with generated songs.

If credentials are missing:
- Show a clear setup/authentication state.
- Do not silently use mock data.

If the provider returns 401/403:
- Show an authorization/access error and log a safe diagnostic code.

If the provider returns 429:
- Respect rate limits and retry guidance.
- Do not fabricate cached results.

If the network is unavailable:
- Show that online search requires an internet connection.
- Keep local Library search available offline.
- Do not present old demo results as current online search.

If parsing fails:
- Log the provider and safe error details.
- Show a retry action.
- Do not ask Gemini to invent replacement records.

Never expose API secrets in frontend code, browser logs, or public repositories. Put private credentials in server-side secret storage and use the provider's supported OAuth flow.

## 9. HOME DISCOVERY MUST ALSO USE REAL DATA

The Home screen's era and genre sections must not be populated with invented songs.

For online discovery:
- Use real provider catalog results or provider-supported editorial/playlists.
- Preserve provider provenance and links.
- Do not invent playlists, artists, releases, or recommendations.

For offline/local discovery:
- Filter actual imported tracks using their metadata.
- If a genre or era has no matching local tracks, show an honest empty state.
- Do not create fake tracks to make a section look populated.

Keep the existing 1980s, 1990s, 2000s, Rock, Indie, Metal, Pop, Hip-hop, and Rap entry points if they were already requested, but make them filter actual data.

## 10. REQUIRED TESTS

Run real searches through the configured provider, not mocked responses.

Test these queries:
- A well-known song title.
- A well-known artist name.
- A title + artist combination.
- A partial title.
- A query that should return no matches.
- A query while the provider credentials are missing or invalid.
- A query while offline.
- A query with pagination / load more if supported.

For each successful query:
- Verify the returned title and artist match the provider response.
- Verify the artwork and external link belong to that exact provider item.
- Verify the result has a provider ID.
- Verify no LLM-generated or fixture result is mixed in.
- Verify the play/open button matches the actual playback capability.
- Verify no preview is mislabeled as a full song.

Search for several genres, including rock, indie, metal, pop, hip-hop, and rap, and confirm the result list reflects the query instead of always returning trap.

Add a production safeguard that rejects any online result without a valid provider ID and provider source. Keep mock fixtures available only in automated tests or an explicitly labeled developer preview mode.

## 11. COMPLETION REPORT — SHOW EVIDENCE

After implementation, report:
1. The exact reason the app was showing invented trap songs.
2. The files/functions where the fake generator or fallback was removed.
3. The real provider and official endpoint now used.
4. Whether real provider credentials were configured and tested.
5. The exact test queries executed.
6. A few returned result titles/artists and their provider IDs as evidence.
7. What happens when the provider returns no results or is offline.
8. Which results are playable, preview-only, embedded, or metadata-only.
9. Any remaining setup required from me.

Do not say “fixed” merely because the UI looks correct. Prove that a real provider request ran and the displayed results came from that response.

## FINAL ACCEPTANCE CONDITION

When I search for a real song or artist, the app must return real catalog entries from a legitimate music provider. Gemini must not invent songs, artists, albums, artwork, or trap tracks. If the provider is unavailable, show an honest error or empty state. Never replace real search with AI-generated music content.
