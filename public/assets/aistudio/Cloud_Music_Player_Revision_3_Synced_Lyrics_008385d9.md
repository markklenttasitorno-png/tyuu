# REVISION 3 — REAL, TRACK-MATCHED, FULLY SYNCHRONIZED KARAOKE-STYLE LYRICS
## Google AI Studio / Gemini — implement this in the EXISTING music-player app

This is a focused implementation request. The current app's search is now working, but the lyrics feature is not: it displays “Lyrics aren't available for this track” for songs that should be matched. I want real lyrics that correspond to the exact song currently playing, synchronized to the song's actual playback position, with an Apple Music-inspired word/line highlight animation.

Do not replace the app, redesign unrelated screens, remove its selective liquid-glass styling, or create sample lyrics. Inspect the current project and implement the feature end to end.

## 1. Do not settle for a permanent “lyrics unavailable” placeholder

First diagnose why the current lyrics feature always fails. Inspect:
- The current lyrics API/provider and its actual endpoint.
- Whether API credentials are missing, invalid, restricted, or not being sent.
- Whether the backend/server route is configured and reachable.
- Whether CORS, authentication, quota, rate limits, or response parsing causes failure.
- Whether the app is searching with the wrong title/artist/album.
- Whether the app is discarding results because it expects synchronized lyrics but the provider returns plain lyrics, or vice versa.
- Whether a provider response is being mapped to the wrong fields.
- Whether the app's current track metadata is available at the time lyrics lookup starts.
- Whether stale asynchronous responses are being rejected incorrectly.
- Whether lyrics lookup is being attempted against a preview ID or unrelated provider ID.

Do not simply change the empty-state text. Fix the actual cause and report it.

Add useful development diagnostics for each lookup: provider name, normalized query, identifiers used, response status, result type (synced/plain/none), and a safe error code. Never log API secrets or full copyrighted lyric text.

## 2. Use a legitimate source that can provide synchronized lyrics

I specifically require timestamped synchronized lyrics. Plain lyrics that merely appear in a scrollable panel do not satisfy this task.

Research and choose a lyrics provider with an official documented API and licensing that permits synchronized lyric display in this type of app. Investigate options such as Musixmatch and other licensed lyrics-data providers. Verify current:
- API access and product availability.
- Whether synchronized lyrics with line or word timestamps are actually returned.
- Whether access requires a commercial agreement, approval, paid plan, or separate credentials.
- Attribution and display requirements.
- Usage limits, territory restrictions, and caching restrictions.
- Whether the intended web app may display lyrics alongside third-party music playback.

Do not assume a provider supports synchronized lyrics merely because it offers a lyrics API. Do not assume that a public API returns full lyrics. Verify the exact product/endpoint and the access tier.

Do not scrape lyrics websites, search-engine snippets, Apple Music, Spotify, YouTube Music, or private endpoints. Do not extract lyrics from app interfaces. Do not generate missing lyrics and present them as official. Do not copy copyrighted lyrics into source code or fixtures.

If the selected provider requires credentials or approval, implement the integration correctly with server-side secret storage and give me the exact setup steps. Never put private API keys in browser code, client bundles, or a public repository.

If no currently available provider can lawfully return full synchronized lyrics under the app's current credentials, do not fake it. Explain the precise provider/access blocker and make the integration ready for the required approved credentials. Keep a clear unavailable state only for tracks that truly have no accessible licensed synchronized lyrics.

## 3. Match lyrics to the EXACT recording currently playing

The lyrics must match the actual selected track, not merely a similar title.

Use identifiers in this priority order:
1. ISRC, when supplied by the music catalog/provider.
2. A stable track ID shared with the lyrics provider, where supported.
3. Exact normalized title + primary artist + album/version.
4. A carefully validated title + artist fallback only if the match confidence is high.

Distinguish:
- Original studio recording.
- Live recording.
- Remix.
- Radio edit.
- Acoustic version.
- Remaster.
- Cover version.
- Explicit/clean version where relevant.

Do not attach the original recording's lyrics timing to a remix or live version without verifying that it is the same recording. Do not match by title alone. If confidence is low, show “Synchronized lyrics could not be matched to this version” and allow retry; do not show incorrect lyrics.

When the user changes tracks:
- Cancel or invalidate the previous lookup.
- Clear the previous track's lyric timing immediately.
- Load lyrics for the new track.
- Prevent a slow previous response from overwriting the new track's lyrics.
- Keep the player responsive while lyrics load.

## 4. Implement real timestamp-driven synchronization

The lyrics animation must be driven by the actual playback clock, never by a separate timer that simply advances words at an estimated pace.

Support provider timestamp formats correctly. Normalize the provider's response into a structure such as:

- lyric lines, each with a start timestamp and end timestamp;
- word segments, each with its own start and end timestamp, when supplied;
- the original licensed text and the exact timing metadata;
- track/provider identifiers and attribution metadata.

If the provider supplies word-level timestamps, use them for the moving white highlight across individual words. If it supplies only line-level timestamps, highlight the current line as a whole. Do not invent word timings by dividing a line's duration evenly and call that true word synchronization.

The current active line/word must be calculated from the media player's actual `currentTime` or the official playback SDK's position. Use the provider's documented time units and convert carefully (milliseconds vs seconds).

Synchronization requirements:
- Highlight begins at the correct timestamp.
- Highlight progresses across words according to their actual timestamps.
- Highlight stops when playback is paused.
- Resume continues from the current song position.
- Seeking immediately recalculates the active line and word.
- Previous/next track clears the old active lyric state.
- Buffering does not cause the highlight to run ahead.
- Playback-rate changes, if supported, remain aligned.
- When the track ends, the highlight stops.
- Handle missing, overlapping, or malformed timestamps gracefully.
- Avoid continuous React/component re-rendering at audio-frame frequency; use an efficient animation loop or scheduled updates with cleanup.
- Do not use a fixed `setInterval` that guesses lyric timing independently of playback.

If the player is using an official provider SDK, synchronize against that SDK's real playback position and documented events. Do not assume the browser audio element controls an external provider player.

## 5. Apple Music-inspired flowing white lyric highlight

I want the visual behavior associated with Apple Music's synchronized lyrics: lyrics are initially subdued, and the active sung words turn bright white in time with the song. The white highlight should flow naturally across the words as they are sung.

This is a visual reference for interaction quality, not a request to copy Apple Music's proprietary source code or exact interface.

### Resting lyric appearance
- Center the lyric block in the available Now Playing lyrics area.
- Use a refined, readable typeface and generous line spacing.
- Inactive lyric lines use subdued neutral grey/white with enough contrast to remain readable.
- The active line becomes brighter.
- The currently sung word becomes crisp white as its timestamp is reached.
- Do not use neon, rainbow colors, colored gradients, glowing text, or heavy text shadows.
- Do not make all lyrics bright white at once.

### Word highlight animation
When word-level timing exists:
- Each word changes from subdued neutral text to bright white according to its own timestamp.
- The white transition should feel like a soft flowing reveal, not a sudden flashing switch.
- Use a restrained opacity/color transition and a subtle mask/clip reveal if appropriate.
- The highlight must follow the word timing precisely.
- Keep punctuation attached to the correct word.
- Preserve natural spaces between words.
- Do not animate words ahead of the actual vocal timing.
- Do not make the highlight move when playback is paused.

When only line-level timestamps exist:
- Transition the whole current line from subdued grey to white at the line's start.
- Do not pretend that individual words are synchronized.
- Use a subtle line transition, not fake karaoke timing.

### Motion quality
- Smooth, restrained, and lightweight.
- No bouncing letters.
- No per-character scaling.
- No exaggerated blur or glow.
- No animation that shifts the layout horizontally.
- Use stable line boxes so the page does not jump as text changes.
- The active line can be slightly more prominent, but do not resize it enough to cause layout movement.
- Prefer transform/opacity/mask effects that are GPU-friendly.
- Respect `prefers-reduced-motion`.

### Lyrics scrolling
- Keep the active line near the visual center.
- Scroll only when the active line changes enough to require it.
- Use a short, smooth easing transition.
- Do not fight the user's manual scrolling.
- If the user manually scrolls away, temporarily pause auto-centering and provide a clear way to return to the current lyric.
- Do not allow the lyrics panel to steal gestures intended for the player sheet.
- Keep the album artwork/player controls usable while lyrics are visible.

## 6. Lyrics layout inside Now Playing

Preserve the existing player design and selective liquid-glass surfaces. Do not put a large, heavy glass slab behind every lyric line.

The lyrics view should have:
- A clear “Lyrics” label or tab.
- The current song's lyrics in the main reading area.
- A restrained active-line treatment.
- A subtle “Back to artwork” or artwork view control if the app already supports alternate Now Playing views.
- A clear loading state that does not flash the unavailable message.
- A genuine no-match state only after the provider lookup completes.
- A retry action for temporary errors.
- Small provider attribution where required by the provider's license.

The lyric view should not cover the playback timeline or make the player controls inaccessible. On small screens, use a sensible scrollable lyrics region.

## 7. Lookup, caching, and performance

- Use a server-side lyrics endpoint so private provider credentials remain secret.
- Validate and sanitize lookup inputs.
- Cache only if the provider's terms permit it, and obey cache duration and territory restrictions.
- Avoid sending duplicate requests for the same track on every render.
- Debounce only user-initiated search, not playback synchronization.
- Keep a request ID or cancellation mechanism to prevent stale results.
- Handle network offline, timeout, quota, invalid credentials, and provider outage distinctly.
- Do not let a lyrics provider failure stop music playback.
- Do not block the main player while lyrics load.
- Avoid downloading huge lyric catalogs unnecessarily.
- Clean up animation frames, event listeners, and observers when the lyric view closes or track changes.

## 8. Required tests — do not mark complete without them

Test with at least three tracks for which the chosen provider legitimately returns synchronized timestamps, subject to the account's actual access.

For each test:
1. Confirm the matched artist/title/version is correct.
2. Confirm the provider response actually contains timestamps.
3. Start playback and verify the correct line/word turns white at the corresponding playback position.
4. Pause and verify the highlight freezes.
5. Resume and verify it continues in sync.
6. Seek forward and backward and verify the highlight jumps to the correct timestamp.
7. Change tracks and verify old lyrics disappear immediately.
8. Simulate a slow response and verify stale lyrics never overwrite the current track.
9. Test a track with no synchronized lyrics and verify the app reports that accurately.
10. Test a network/provider error and verify playback remains functional.

Also test:
- A live or remix version to ensure incorrect lyrics are not attached.
- A long title and long lyric line.
- Small mobile screen dimensions.
- Reduced-motion setting.
- Manual lyric scrolling.
- Track buffering and pause/resume.

If you cannot test with real provider credentials, state that synchronized playback remains unverified. Do not mark the feature complete just because a demo animation works.

## 9. Completion report

After implementation, tell me:
- The exact lyrics provider and official product/API used.
- Whether it provides word-level or line-level timestamps.
- Whether the current app credentials are authorized for synchronized full lyrics.
- Whether any account, paid plan, commercial agreement, or approval is still required.
- How exact recording matching is performed.
- How the white lyric highlight is synchronized to playback.
- Which real tracks were tested and which tests passed.
- Any remaining limitation.

## Final acceptance condition

I do not want a lyrics panel that always says “Lyrics aren't available.” I want real, licensed, correctly matched, timestamped synchronized lyrics. The sung words should turn bright white in a smooth Apple Music-inspired flowing highlight exactly when they are sung. The highlight must follow the actual track position, freeze on pause, and resynchronize after seeking. If the provider does not return word timestamps, use honest line-level synchronization and state that limitation—never fake word timing.
