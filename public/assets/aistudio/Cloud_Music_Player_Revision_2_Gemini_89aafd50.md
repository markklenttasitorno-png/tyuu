# REVISION 2 — MUSIC SOURCES, FULL-LENGTH PLAYBACK, LYRICS, SLIDERS, AND A CLEANER MUSIC-APP DESIGN
## For Google AI Studio / Gemini — modify the EXISTING deployed music-player project

You are continuing the existing music-player application. This is a targeted correction pass. Do not rebuild the project from scratch, remove the existing liquid-glass design system, or replace the app with a generic dashboard. Inspect the current source and fix the real problems while preserving working features.

The current application has several regressions:
- Songs stop at approximately 30 seconds, apparently because the app is using short catalog preview clips.
- Lyrics are missing or not functioning.
- The playback slider does not feel like a real draggable iOS-style control.
- Some sliders and glass UI surfaces have lost their intended appearance.
- The Home screen is missing music-era and genre discovery sections.
- The overall interface looks generic, unfamiliar, and overly AI-generated rather than like a recognizable, elegant music app.
- Expanding the mini-player by dragging causes the UI to jump/teleport instead of smoothly following the gesture.
- Some surfaces have too much shine or too much glass, while other surfaces have lost the glass treatment entirely.

The goal is a recognizable, simple, polished music application with selective liquid-glass surfaces, real playback, honest source attribution, real lyrics where licensed, and smooth lightweight motion.

---

# 1. FIX THE 30-SECOND SONG PROBLEM — DO NOT USE PREVIEW CLIPS AS FULL TRACKS

## Diagnose before changing providers
Inspect the actual source code and identify:
- Which music provider supplies the current track results.
- Whether the returned audio URL is a preview URL or a full playback stream.
- Whether there is a hard-coded 30-second timer stopping playback.
- Whether the player is loading a preview field instead of a full playback source.
- Whether the track duration is incorrectly set to 30 seconds.
- Whether the UI truncates playback even when the source is longer.
- Whether the provider's license/account tier only permits previews.

Do not assume the cause. Report the exact root cause found.

## Required behavior
- Never present a 30-second preview as if it were the full song.
- If a provider returns only a preview clip, label it “Preview” and show its real preview duration.
- Do not use preview results as the primary playable catalog.
- Prefer a provider that has a legitimate full-track playback integration available for this application's platform and intended use.
- Only show a full-length duration when the actual playable source reports it.
- Do not bypass provider restrictions, DRM, subscriptions, regional restrictions, or access controls.
- Do not scrape private player endpoints, extract protected audio, record streams, or convert protected streams into downloadable files.
- Do not claim that a provider offers full playback until it has been tested with a real eligible account and device.

## Provider selection and integration
Research currently supported official developer options before choosing a source. Evaluate:
1. Spotify's official playback SDK/API and its account, platform, region, and developer access requirements.
2. YouTube's official embedded player and available YouTube APIs. Do not assume the YouTube Data API provides raw audio or unrestricted background playback.
3. Other licensed music services that provide a documented playback SDK or API for third-party applications, including their commercial-use, account, subscription, geographic, and offline limitations.
4. A user-owned local audio library, which must remain fully functional regardless of third-party provider availability.

Implement the best compliant source that is actually available for this project. If no provider grants this web app full-track playback under the current configuration, explain the exact blocker and provide a working alternative such as user-imported full-length audio files, official provider playback/embedded player, a provider connection/setup flow, or clearly labeled preview playback only as a secondary feature.

Do not silently substitute another provider's preview clips. Do not fabricate full songs or extend a preview with silence/loops.

## Spotify-specific rules
- Use official Spotify authorization and playback interfaces only.
- Follow current Spotify developer requirements and account eligibility.
- If Premium or other eligibility is required, explain that in the UI.
- Spotify metadata/search results are not themselves playable audio URLs.
- Do not download Spotify catalog audio into the app for offline playback.
- Do not scrape or extract Spotify streams.
- When playback cannot be authorized, show “Open in Spotify” rather than a fake Play action.

## YouTube-specific rules
- Use the official YouTube embedded player where permitted.
- The YouTube Data API is for permitted metadata/search operations; do not treat it as a raw audio-stream API.
- Do not extract audio from YouTube videos, use unofficial download endpoints, or bypass ads, access restrictions, or playback rules.
- Respect the embedded player's restrictions and attribution requirements.
- If the official embed cannot provide the requested background/minimized playback behavior, explain the limitation and keep the local-file player working.

## Source identity and duration
Every track in the UI must carry a source type, for example:
- Local file
- Spotify
- YouTube embed
- Other licensed provider
- Preview only

The track model must distinguish:
- `previewUrl` from `playbackSource`
- `previewDuration` from `duration`
- metadata-only entries from playable tracks
- full-track playback from preview-only playback

Do not use a field named `url` ambiguously for both preview and full audio. Do not show a fake duration. The progress bar must use the actual media/provider duration.

Acceptance tests:
- Select a track known to be full-length through an eligible authorized source and verify it plays beyond 30 seconds.
- Select a preview-only result and verify it is clearly marked Preview and ends at its real duration.
- Verify there is no arbitrary 30-second stop timer.
- Verify a metadata-only result cannot trigger a fake player.
- Verify local imported full-length tracks play for their full duration.

---

# 2. MAKE LYRICS FUNCTIONAL — USE A LEGITIMATE LYRICS SOURCE

Lyrics must be a real feature, not decorative sample text.

## Source requirements
- Research and integrate a legitimate lyrics provider with a documented API and licensing terms suitable for this application.
- Evaluate licensed providers such as Musixmatch or other providers that explicitly support lyrics display for the intended app type and territory.
- Check current API access, attribution requirements, display restrictions, synchronization support, quotas, pricing, and commercial-use terms before implementation.
- Do not assume Spotify or YouTube Music exposes unrestricted full lyrics through its public developer API.
- Do not scrape lyrics from search-engine snippets, lyric websites, Spotify/YouTube interfaces, or private endpoints.
- Do not ask Gemini to reproduce full copyrighted song lyrics from its training data.
- Do not use generated or guessed lyrics and pretend they are official.
- Do not copy full lyrics from Apple Music or another app without a license.
- If a lyrics provider only permits a short excerpt, display only the allowed excerpt and explain the limitation.

## Lyrics matching
Match lyrics to the currently playing track using reliable identifiers where available:
- ISRC
- provider track ID
- title + artist + album as a fallback

Do not match only by song title if multiple recordings or remixes exist. Display a clear unavailable state if the match is uncertain.

## Lyrics display behavior
Support these states:
1. Synchronized line-by-line lyrics, only when the provider supplies licensed timestamps.
2. Plain licensed lyrics, only when the provider permits display but does not provide timestamps.
3. No lyrics available.
4. Lyrics loading.
5. Provider unavailable or quota exceeded.

For synchronized lyrics:
- Highlight the current line based on the real playback position.
- Keep the active line around the center of the lyrics area.
- Use a smooth, restrained scroll transition.
- Do not jump several lines due to inaccurate timing.
- Do not animate lyric timing independently of the actual track.
- Pause lyric progression when playback pauses.
- Correct lyric position after seeking.
- Handle track changes and stale network responses safely.

For plain lyrics:
- Display the licensed text in a readable scrollable area.
- Do not highlight words or lines as if synchronized.
- Do not claim karaoke mode.

If lyrics are unavailable:
- Show a clean message: “Lyrics aren't available for this track.”
- Keep the rest of Now Playing fully usable.
- Never fill the space with invented lyrics.

---

# 3. REBUILD THE PLAYBACK SLIDER AS A REAL DRAGGABLE IOS-STYLE CONTROL

The slider must be a genuine interactive control connected to playback time. It must not be a decorative line.

## Functional behavior
- Dragging the thumb must seek the real audio element or authorized provider player.
- The thumb position must reflect actual playback time.
- Elapsed and total time labels must reflect the actual source.
- Pointer/touch movement must update the thumb smoothly while dragging.
- On release, commit the seek to the media engine and reconcile with the actual playback position.
- Support touch, mouse, stylus, keyboard arrows, Home/End, and accessible slider semantics.
- Handle pointer cancellation and loss of pointer capture.
- Do not let a drag accidentally trigger a parent tap or expand/collapse gesture.
- During drag, avoid snapping the thumb back to an old playback time due to competing state updates.
- If seeking is unsupported by a provider, disable the control honestly and explain why.

## Visual style — neutral, no colored progress fill
The user explicitly does not want a colored slider/progress fill. Use a neutral monochrome treatment:
- Track: translucent neutral white/grey glass.
- Played portion: a slightly brighter neutral white/grey, not a blue, purple, green, red, or accent-colored fill.
- Thumb: neutral white/soft grey glass with a subtle edge highlight.
- No colored gradient, neon, rainbow, or glowing colored shadow.
- Do not use a colorful active state.

## Hold / drag expansion interaction
- Resting state: thin, elegant, minimal track.
- Pointer down: track and thumb begin to expand smoothly.
- While dragging: track becomes thicker and the thumb grows slightly.
- The thumb should appear as a soft translucent glass capsule/circle with a restrained inner highlight.
- The track should expand without changing the layout around it.
- On release: return smoothly to the resting size.
- Do not make the slider jump or suddenly change dimensions.
- Keep the time labels aligned and stable.

Suggested motion:
- Pointer down: 100–140 ms transition to a larger track.
- Thumb scale: approximately 1.0 to 1.18–1.28 while actively held.
- Track thickness: approximately 3–4 px resting, 6–8 px active, adjusted for screen density.
- Release: 160–220 ms settle back to resting size.
- Use a restrained ease-out; no large spring bounce.
- Use transform for thumb scaling and a small controlled track-thickness transition.
- Respect reduced motion.

Important: “No colors” means no colored progress accent; it does not mean invisible. Preserve contrast using neutral white/grey tones.

---

# 4. APPLY THE SAME REAL SLIDER FEEL TO VOLUME

The volume slider must also be genuinely draggable and connected to the actual audio engine.
- Dragging continuously changes actual media volume.
- Its position reflects actual volume.
- Holding or dragging expands the track and thumb.
- Releasing returns it to its resting size.
- Use the same neutral monochrome glass appearance.
- Support vertical volume in expanded Now Playing where space allows.
- Use a horizontal or compact alternative on narrow screens.
- Add keyboard and accessibility support.
- Respect browser/provider volume limitations.

Build one reusable slider component with orientation and value bindings rather than inconsistent separate implementations.

---

# 5. RESTORE SELECTIVE LIQUID GLASS — DO NOT REMOVE IT EVERYWHERE

The previous visual correction over-reduced or removed glass styling from parts of the application. That was not the request.

Keep the existing design language and use liquid glass selectively. The goal is a balanced, elegant interface, not an entirely flat UI and not an interface where every surface is shiny glass.

## Surfaces that SHOULD retain or receive liquid glass
- Floating bottom navigation pill.
- Floating mini-player/media capsule.
- Expanded Now Playing sheet.
- Search field and small filter controls where appropriate.
- Small floating popovers and queue drawer.
- Volume and playback slider thumbs/tracks.
- A limited number of floating action surfaces.

## Surfaces that should remain simpler
- Dense track lists.
- Long library rows.
- Ordinary page backgrounds.
- Large areas of text and lyrics.
- Most static content cards.

Use solid or lightly translucent raised surfaces for dense information. Do not put a strong glass panel behind every list row.

## Glass styling
- Use restrained backdrop blur, approximately 10–16 px on key floating controls where performance permits.
- Use subtle saturation and translucent dark surfaces.
- Use a fine low-contrast border.
- Use a very restrained inner highlight.
- Use a soft shadow to separate floating controls from the background.
- Avoid bright glossy streaks, exaggerated reflections, metallic chrome, heavy bloom, and neon.
- Keep text and icons crisp.
- Use a solid translucent fallback if blur is unsupported or too expensive.

The floating bottom navigation is especially important:
- It must remain a floating capsule above the bottom edge.
- It must have a visible but restrained glass blur.
- It must not be a flat, opaque bar.
- The selected item indicator should be softly elevated and consistent with the app's restrained palette.
- The whole pill should feel like a carefully designed iOS-style control, not a large glowing button.

Do not globally remove `backdrop-filter`, glass tokens, border highlights, or shadows. Inspect and repair the individual components.

---

# 6. MAKE MINI-PLAYER EXPANSION ACTUALLY FOLLOW THE FINGER

Current problem: dragging the mini-player upward causes the expanded player to teleport/jump instead of smoothly following the finger.

Fix the gesture and transition architecture.

## Required behavior
- The compact mini-player begins in a stable fixed position above the floating bottom navigation.
- When the user touches the designated drag surface, capture the pointer.
- As the finger moves upward, the mini-player/sheet follows the finger continuously and proportionally.
- The sheet must not wait until release and then suddenly appear at full size.
- Use a stable start position and calculate movement from the gesture's initial coordinates.
- Clamp the drag distance to the available screen travel.
- Interpolate opacity, artwork scale, corner radius, and background dimming from normalized drag progress.
- On release, use distance and velocity thresholds to decide whether to complete expansion or return to the mini-player.
- Animate from the exact release progress to the final state; do not reset to zero before completing.
- Downward drag from the expanded header should similarly track the finger and then close or snap back.
- Tapping the mini-player should expand it without requiring a drag.
- Do not hijack scroll gestures from lyrics or lists.
- Avoid double triggering tap and drag.
- Support pointer cancellation and orientation changes.

## No-teleport implementation guidance
Use one persistent player surface or a shared-element-style transition where practical. Do not unmount one player and mount a visually unrelated second player at the end of the gesture.

Maintain one visual state:
- `collapsed`
- `draggingUp`
- `expanded`
- `draggingDown`
- `settling`

Maintain normalized progress from 0 to 1:
- 0 = collapsed mini-player.
- 1 = expanded Now Playing.
- During a drag, progress updates continuously.
- On release, animate from the current progress to 0 or 1.

Use transforms and opacity for gesture frame updates. Avoid changing many layout dimensions on every pointer move. Keep the audio engine and current track state mounted and persistent.

Suggested timing after release:
- Complete expansion: 180–280 ms from current progress, adjusted by remaining distance and velocity.
- Return to collapsed: 160–240 ms.
- Complete collapse: 180–260 ms.
- No overshoot or bounce that moves content out of alignment.

Test repeated expand/collapse at least 20 times while audio is playing. The app must not crash, pause, reset the track, freeze, or leave an invisible overlay.

---

# 7. RESTORE HOME DISCOVERY — ERAS AND GENRES

The Home screen must look and function like a music app, not an unrelated productivity dashboard or generic AI-generated app.

Add clear, familiar music discovery sections, using real catalog data from a configured authorized provider when online. If no provider is configured, show well-designed genre/era entry points that filter the local library, and label that they browse the user's library rather than a global catalog.

## Era collections
Add “Explore by era” with:
- 1980s
- 1990s
- 2000s

Do not imply every track in the era exists in the app. Populate with real provider catalog data when available, or filter local tracks using actual metadata when not.

## Genre collections
Add recognizable genre shortcuts:
- Rock
- Indie
- Metal
- Pop
- Hip-hop
- Rap

If genre metadata is unavailable, do not guess. Local library filtering must work offline. Online catalog discovery must be clearly separated from local library content.

## Home page hierarchy
1. A clear “Home” or “Your music” header.
2. Recently played / continue listening, only if real play history exists.
3. Genre shortcuts.
4. Explore by era.
5. Playlists and albums from the real library/provider.
6. New or recommended music only if the connected provider actually returns it.
7. Import Music action when the local library is empty.

Use familiar music-app patterns: horizontal genre chips or compact category cards, album/playlist artwork grids, concise track lists, clear section headings, consistent artwork sizing, and predictable navigation.

Do not invent Radio, Podcasts, AI DJ, social feeds, random decorative graphs, dashboards, statistics, or business-style cards unless genuinely implemented and useful.

---

# 8. VISUAL DIRECTION — ELEGANT, FAMILIAR, NOT “AI-GENERATED”

Desired direction:
- Simple, elegant, familiar to music-app users, polished, clean, consistent.
- Subtle liquid glass on floating controls.
- Strong album-art presentation.
- Clear hierarchy.
- No unnecessary decoration.

Avoid excessive glow, neon gradients, shiny metallic surfaces, random glowing orbs, decorative blobs, overly large rounded cards everywhere, too many floating panels, unnecessary glass blur on every element, excessive animation on ordinary list rows, random accent colors, dashboard-style layouts, and AI-generated filler text or fake recommendations.

Use a consistent spacing scale, restrained color palette, and one coherent icon family. Album artwork should provide most of the visual color. Do not recolor actual album artwork.

Do not copy another service's branding or exact proprietary screen. Use familiar music-player conventions with an original visual identity.

---

# 9. KEEP THE REAL PLAYER FUNCTIONAL

All UI changes must remain connected to the existing real audio engine:
- One persistent audio element/controller.
- One source of truth for current track and playback state.
- Mini-player and expanded player show the same track and state.
- Seeking controls actual playback.
- Volume controls actual playback.
- Previous/next use the actual queue.
- Track changes update real metadata and artwork.
- Lyrics follow real playback time only when timestamped licensed lyrics are available.
- Navigating Home, Library, Search, or Settings must not restart playback.
- Opening or closing Now Playing must not reload the media source.
- Offline local files continue to work without login or internet.
- Provider errors must not crash the local player.

---

# 10. REQUIRED TESTS

## Full-length playback
- Play a real full-length authorized track and confirm it continues beyond 30 seconds.
- Play a preview-only result and confirm it is labeled as a preview.
- Verify the app has no arbitrary 30-second timeout.
- Verify duration is taken from the real source.
- Import and play a local full-length audio file.

## Lyrics
- Test a track with licensed synchronized lyrics.
- Test a track with licensed plain lyrics.
- Test a track without available lyrics.
- Test pause, resume, seek, and track change.
- Confirm lyrics do not advance while paused.
- Confirm no fabricated lyrics appear.

## Sliders
- Drag playback slider from beginning to middle to end.
- Hold the thumb and verify it grows smoothly.
- Release and verify it returns to resting size.
- Verify no colored fill is used.
- Confirm actual playback position changes.
- Repeat for volume and confirm actual volume changes.
- Test keyboard and touch interaction.
- Confirm slider gestures do not trigger player expansion.

## Liquid glass
- Confirm floating navigation remains glass with subtle blur.
- Confirm mini-player remains glass.
- Confirm Now Playing remains glass.
- Confirm ordinary dense list rows are simpler.
- Confirm the interface is not overly shiny or neon.
- Confirm fallback rendering is readable without backdrop blur.

## Gestures and stability
- Drag mini-player slowly upward and confirm it follows the finger continuously.
- Release before threshold and confirm it smoothly returns.
- Drag past threshold and confirm it smoothly completes.
- Drag down from expanded header and confirm it follows the finger.
- Repeat at least 20 times during playback.
- Test orientation changes and pointer cancellation.
- Confirm no stuck overlay, body-scroll lock, crash, or playback reset.

## Home and discovery
- Confirm 1980s, 1990s, and 2000s sections are visible.
- Confirm Rock, Indie, Metal, Pop, Hip-hop, and Rap shortcuts are visible.
- Confirm each category filters actual local or provider data.
- Confirm empty categories are handled honestly.
- Confirm Home looks and behaves like a music application.

---

# 11. IMPLEMENTATION AND REPORTING

Inspect the current app before editing. Do not remove the existing glass design globally. Do not replace the application with a new template.

Fix in this order:
1. Identify and fix the 30-second preview/full-track source issue.
2. Implement a legitimate lyrics provider or an honest lyrics-unavailable state.
3. Make playback and volume sliders genuinely draggable, neutral-colored, and hold-expandable.
4. Restore selective liquid-glass styling to floating navigation, mini-player, Now Playing, and slider controls.
5. Fix the mini-player drag transition so it tracks the finger continuously without teleporting.
6. Restore era and genre discovery on Home.
7. Refine the overall interface into a familiar, elegant music app.
8. Run the tests above and verify the production build.

At completion, report:
- Which provider currently supplies audio.
- Whether it provides full tracks or previews under the app's current configuration.
- Which provider is used for lyrics and its license/attribution requirements.
- Which features require credentials, subscriptions, or additional developer approval.
- What changed in slider and drag gesture implementation.
- Which glass surfaces were retained and refined.
- Which Home discovery sections were restored.
- Which tests passed and which remain blocked.

Never claim full-length streaming, synchronized lyrics, offline provider downloads, or a deployed fix unless that exact feature was implemented and tested.

**Final direction:** make this feel like a real, familiar, premium music player. Keep liquid glass on selected floating controls, not every surface. Make sliders physically responsive and neutral-colored. Make the mini-player follow the finger smoothly. Use legitimate full-track and lyrics sources only. Never fake content or bypass provider restrictions.
