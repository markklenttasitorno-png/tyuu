# BUILD SPECIFICATION — REAL CLOUD-HOSTED MUSIC PLAYER
## Google AI Studio / Gemini Build: implementation brief

You are building a production-oriented, real music-player web application that will be deployed as a live website and used from a phone or desktop browser. This is not a concept design, not a Figma prototype, not a simulated phone, not a fake player, and not a page full of non-functional buttons.

Build the actual application, connect its real playback and storage flows, run it, test it, fix errors, and provide the complete deployable project. Do not stop after generating a plan, screenshots, a visual mockup, or isolated components.

The product should feel like a premium native music app with a refined liquid-glass visual language. It must still be a real web application running on a cloud host. The cloud hosts the application and its account/library services; the user's browser or installed PWA performs audio playback. Do not describe this as a cloud phone or pretend that audio is playing on a remote simulated device.

---

# 1. NON-NEGOTIABLE PRODUCT REQUIREMENTS

1. Deliver a functioning, responsive web application with a real URL after deployment.
2. Implement actual audio playback for audio files the user owns or is legally allowed to use.
3. Support importing audio from the user's device through a file picker and, where supported, drag-and-drop.
4. Support saving tracks into the user's library and downloading/importing files into the app.
5. Support offline playback for eligible user-provided/imported audio by storing the actual audio bytes locally in browser storage. A track must remain playable after the device goes offline, after the app has been installed as a PWA, and after the app is reopened, subject to browser storage limits and the user's device retaining site data.
6. Provide a real online discovery/search area only while a network connection is available. When offline, hide or disable online search and show the offline library clearly. Do not fake search results.
7. Support a “Save offline” action for tracks for which the app has the legal right and technical ability to store the actual audio file. Never show a completed download state unless the audio bytes have actually been saved and verified.
8. Support persistent playlists, favorites, recently played, queue, playback position, and library metadata.
9. Include robust loading, empty, permission-denied, storage-full, unsupported-format, network-error, and playback-error states.
10. Do not use placeholder audio, generated DJ mixes, AI-generated mashups, fake waveforms, fake progress, fake download percentages, or fabricated song catalogs.
11. Do not make buttons decorative. Every visible interactive control must perform its stated action or be clearly disabled with an explanation.
12. Do not claim that a song is available from Spotify unless it is actually provided through an official Spotify integration and the user has authorized it.
13. Do not scrape Spotify, extract Spotify streams, bypass DRM, or copy Spotify's offline downloads into this app.

## Important Spotify and licensing boundary

Spotify does not provide a general-purpose API that lets an independent third-party web app download Spotify catalog audio as ordinary files for offline playback. Spotify's official playback integrations have eligibility, account, platform, and playback restrictions. The Spotify Web Playback SDK generally requires an eligible Spotify Premium account and must be used according to Spotify's current developer terms. Spotify's Web API provides catalog metadata and controls in permitted contexts; it does not give this app unrestricted access to downloadable MP3/AAC copies of Spotify tracks.

Therefore implement Spotify as an honest, official integration only:
- Use Spotify OAuth through the current supported authorization flow and request only scopes needed for the features actually implemented.
- If supported for this application and account, use Spotify's official Web Playback SDK for streaming playback. Respect Premium requirements, region availability, browser support, and Spotify developer-mode/user allowlist requirements.
- Alternatively, use official Spotify embed/player links where the SDK is not eligible. Clearly show that Spotify controls playback and availability.
- Display the Spotify attribution and link/open-in-Spotify action wherever required by Spotify's current terms.
- Never represent a Spotify track as downloaded offline by this app. Spotify offline downloads remain within official Spotify clients. If a Spotify item cannot be played through an authorized integration, show an honest “Open in Spotify” action rather than a fake play button.
- Do not mix, remix, generate, or alter songs. Play the actual track supplied by the authorized provider or the actual audio file imported by the user.
- Before implementing the Spotify connection, consult current official Spotify developer documentation and terms. If the intended use is not allowed, do not implement it; explain the limitation in the app and keep the user-owned-file player fully functional.

The app must still be a complete, useful music player even if Spotify integration is unavailable. Its guaranteed offline feature applies to user-imported audio files and other files for which the app has explicit download rights.

---

# 2. PRODUCT IDENTITY AND EXPERIENCE

Create a premium music player with a restrained, high-quality “liquid glass” interface. The visual language should communicate depth, translucency, fluidity, and precision without sacrificing legibility or performance.

Design references in words:
- A dark, near-black base canvas with subtle atmospheric gradients.
- Floating translucent panels with a fine inner highlight, soft edge refraction illusion, restrained blur, and layered shadows.
- Album artwork is the main visual color source. Artwork must remain unaltered: do not recolor, tint, crop faces, or apply a heavy filter that changes the cover art. Use `object-fit: cover` only where the original artwork is intended to fill a square cover; provide a detail view that shows the complete image when needed.
- Use a clear typographic hierarchy, generous spacing, crisp icons, and high contrast.
- Motion should feel continuous and physical: surfaces expand, settle, and recede with easing; they must not flicker, jump, or move unpredictably.
- Glass effects must not obscure text or controls. On devices that cannot render backdrop blur efficiently, fall back to a solid translucent surface.
- Do not imitate Spotify branding or copy another service's exact screen layout. Create an original identity.

Suggested design tokens (adjust only if there is a clear design reason):
- Background: #080A0F
- Raised background: #10141D
- Glass surface: rgba(255,255,255,0.075)
- Glass stronger surface: rgba(255,255,255,0.12)
- Hairline border: rgba(255,255,255,0.13)
- Primary text: #F6F7FB
- Secondary text: #A7ADBA
- Muted text: #747D8D
- Accent: a cool ice-blue or soft violet, used sparingly
- Corner radii: 14 px for compact controls, 20 px for cards, 28–36 px for large sheets
- Base spacing unit: 4 px
- Main content maximum width: approximately 1200 px on desktop
- Touch targets: at least 44 × 44 CSS px wherever practical

Create a cohesive design system with reusable tokens and components. Avoid one-off styling that makes screens inconsistent.

---

# 3. APPLICATION STRUCTURE AND NAVIGATION

Build the following core areas:

A. Home
- Personalized greeting or neutral “Your music” heading.
- Continue listening row based on real play history.
- Recently played list.
- Favorites shortcut.
- Playlists section.
- Offline downloads section with real local availability indicators.
- Online discovery content only when online and when a real provider/catalog is connected.
- A clear “Import music” action if the library is empty.

B. Search / Discover
- Search input with a clear button.
- Search must only execute when online.
- While offline, show a clear offline state and allow navigation to downloaded library content.
- Results must come from a connected, authorized provider or a real configured catalog. Never invent results.
- Search results should distinguish local files from provider catalog items.
- If Spotify is connected, show its provider identity and supported actions accurately.
- Include debounce, loading, empty, error, and retry states.

C. Your Library
- Tabs or filters: All, Albums, Artists, Playlists, Downloads, Favorites, and Local Files.
- Sort by recently added, title, artist, album, and last played.
- Search/filter within the local library must work offline.
- Each track must show its actual title, artist, artwork if embedded/provided, duration when known, and source.
- Missing metadata must be represented gracefully, not replaced with fabricated artist or album names.

D. Now Playing
- Large cover art.
- Track title and artist.
- Provider/source indicator.
- Play/pause, previous, next, seek, elapsed time, total duration.
- Shuffle and repeat modes.
- Queue access.
- Favorite toggle.
- Save offline / remove offline only when supported by the source and licensing rights.
- Output/volume control where supported by the browser.
- A real playback progress indicator driven by the HTML audio element or authorized provider SDK.
- Do not fake playback when no playable source exists.

E. Queue
- Current track, upcoming tracks, reorder by drag-and-drop where supported.
- Remove an item.
- Clear queue with confirmation.
- Tap a queue item to play it.
- Queue state persists across navigation and, where practical, reloads.

F. Playlists
- Create, rename, delete, and reorder playlists.
- Add/remove tracks.
- Play a playlist.
- Store playlist metadata persistently.
- A playlist can contain local tracks and authorized provider references, but show their different availability and offline capabilities.

G. Downloads / Offline
- Show actual locally stored audio files, file size, download date, and availability.
- Download one track or multiple selected eligible tracks.
- Show real byte progress when the browser/API exposes it. Otherwise show an indeterminate progress state, not a made-up percentage.
- Cancel an in-progress download.
- Retry failed downloads.
- Delete offline file while retaining the library entry if desired.
- Provide storage usage and a way to clear selected downloads.
- Verify a stored file can be read before showing “Available offline”.
- Explain that browser storage can be cleared by the user or evicted by the browser under storage pressure. Request persistent storage when supported, but do not promise that it can never be removed.

H. Settings
- Theme: dark default; optional light mode only if fully implemented.
- Audio behavior: autoplay preference, crossfade only if genuinely implemented, playback resume.
- Storage usage and offline file management.
- Spotify connection/disconnection and account status if implemented.
- Privacy, data export, clear local data.
- App version and support/diagnostics information.

---

# 4. RESPONSIVE LAYOUT — SCREEN BY SCREEN

Build a real responsive layout, not a fixed desktop canvas shrunk onto a phone.

## 4.1 Desktop layout

Use a three-region composition:
1. Left navigation rail/sidebar, approximately 240–280 px wide.
2. Main content region, flexible width, with a comfortable maximum width.
3. Optional right-side queue/details panel, approximately 280–340 px, which can collapse.

The left sidebar contains:
- App mark and app name.
- Home.
- Search.
- Your Library.
- Downloads.
- Playlists.
- Settings near the bottom.
- A compact account/connection indicator.

The main content region:
- Top bar with page title, optional search, and user/account menu.
- Content grid with consistent gutters.
- Responsive card sizes.
- Avoid horizontal overflow.
- Use a sticky or fixed mini-player at the bottom of the main content area, with enough bottom padding so it never covers the last list item.

The mini-player:
- Left: small artwork, title, artist.
- Center: previous, play/pause, next, progress bar, elapsed/remaining time.
- Right: volume/output, queue, and expand-now-playing action.
- At narrower widths, collapse secondary controls in a predictable order; never let the track title overlap controls.

## 4.2 Mobile layout

Use a mobile-first single-column layout:
- Top app bar with app title/mark and account or settings action.
- Main content fills available width.
- Bottom navigation with Home, Search, Library, and Downloads.
- Mini-player sits directly above bottom navigation.
- Safe-area insets must be respected on iOS and Android browsers/PWA.
- No control may be hidden behind the browser gesture area, device notch, or bottom navigation.
- Use vertical scrolling for content; avoid nested scroll traps.
- Cards should adapt to screen width and never clip important text.
- The mini-player should show artwork, title/artist, play/pause, and an expand affordance.
- Opening Now Playing should present a full-screen sheet/page with a clear close/back action.
- Use touch-friendly hit areas and avoid hover-only interactions.

## 4.3 Tablet layout

Between mobile and desktop:
- Use a compact sidebar or navigation rail.
- Main content may use two columns.
- Queue panel can become a slide-over drawer.
- Preserve the same player controls and visual hierarchy.

## 4.4 Layout measurement and spacing rules

Use a consistent 4 px spacing scale:
- 4 px: icon-to-label micro spacing.
- 8 px: compact control groups.
- 12 px: list row internal spacing.
- 16 px: standard card padding and mobile page gutters.
- 20–24 px: section spacing.
- 28–32 px: major section separation.
- 40–48 px: hero section breathing room.

Use CSS grid/flexbox and fluid sizing (`minmax`, `clamp`, percentages) instead of absolute positioning for primary layout. Absolute positioning is acceptable for decorative highlights and overlays only. Test at widths 320, 360, 390, 430, 768, 1024, 1280, and 1440 CSS px.

---

# 5. LIQUID-GLASS VISUAL SYSTEM — PIECE BY PIECE

Implement a real visual system, not just a blur filter on every element.

## 5.1 Background layer
- Use a nearly black base.
- Add two or three large, low-opacity radial gradients that move very slowly or remain static.
- Gradients should be subtle enough that text contrast is unaffected.
- Do not use a large image as the entire background.
- Avoid expensive full-screen animated filters on mobile.

## 5.2 Glass panel construction
Each glass panel should have:
- A translucent background color.
- `backdrop-filter: blur(...) saturate(...)` where supported.
- A thin border with slightly brighter top edge.
- A subtle inset highlight.
- A soft shadow that separates it from the background.
- A fallback background for browsers without backdrop-filter.
- Correct stacking context and z-index.
- No accidental click interception from decorative pseudo-elements.

Suggested implementation approach:
- Base surface: `rgba(255,255,255,0.06–0.10)`.
- Border: `1px solid rgba(255,255,255,0.10–0.16)`.
- Blur: approximately 16–28 px for large panels; 10–18 px for compact controls.
- Shadow: soft and broad, not a hard black outline.
- Use `::before` for a restrained upper-edge sheen and `::after` only if needed for a very subtle reflection.
- Set `pointer-events: none` on decorative pseudo-elements.

Do not apply extreme blur to every card. Use glass on key surfaces and simpler raised surfaces for dense lists to maintain readability and performance.

## 5.3 Artwork treatment
- Use real album artwork from embedded file metadata, user-selected images, or an authorized provider response.
- Preserve the original artwork colors and proportions.
- Use rounded corners with a consistent radius.
- Use a neutral fallback tile only when artwork is genuinely unavailable.
- Do not generate fake album covers for real songs.
- Do not use a random cover image as if it belonged to a track.

## 5.4 Buttons and controls
- Primary play button: circular, clearly dominant, with a restrained highlight and press response.
- Secondary buttons: transparent glass or minimal icon buttons.
- Disabled state: visibly subdued and non-interactive.
- Focus state: visible keyboard outline.
- Active state: clear but not excessively bright.
- Iconography must be consistent (one icon family, consistent stroke weight).
- Provide accessible labels for icon-only buttons.

## 5.5 Typography
- Use a high-quality system font stack or a properly licensed web font.
- Track title: strong and readable.
- Artist and metadata: secondary contrast.
- Page headings: consistent size and weight.
- Avoid tiny metadata text; keep essential information comfortably readable.
- Use truncation only where necessary and expose the complete title in Now Playing or accessible labels.

---

# 6. ANIMATION SPECIFICATION — FRAME-BY-FRAME BEHAVIOR

The following describes the intended visual sequence and timing. Implement with CSS transitions, keyframes, and a small amount of JavaScript only where state coordination is required. Do not create a video or pretend that an animation is functional. Motion must be tied to actual UI state.

Use transform and opacity wherever possible. Avoid animating layout-heavy properties such as width, height, top, and left unless necessary. Prefer `transform`, `opacity`, and controlled blur changes. Respect `prefers-reduced-motion`.

## 6.1 App first-load entrance (approximately 500–650 ms)
Frame sequence:
- 0 ms: background is visible; main panels are at their final layout positions but transparent and slightly translated down.
- 60 ms: app mark fades in from opacity 0 to 1 with a 4 px upward movement.
- 120 ms: sidebar/navigation fades in; no scale overshoot.
- 180 ms: main content fades in with a 6–8 px upward settle.
- 240 ms: mini-player fades in after the main content, with a subtle 4 px rise.
- 360 ms: artwork cards finish a very slight scale settle from 0.985 to 1.0.
- 500–650 ms: all motion completes; controls are fully interactive.

Do not delay interaction until every decorative animation finishes. Content should be usable as soon as it renders.

## 6.2 Opening Now Playing from the mini-player (approximately 420–520 ms)
Use a shared-element style transition if technically practical:
- 0 ms: mini-player is visible at the bottom.
- 40 ms: the mini-player surface brightens slightly and the artwork begins expanding.
- 80 ms: a full-screen or near-full-screen glass sheet begins moving upward from the bottom.
- 120 ms: sheet opacity rises from 0 to 1; backdrop darkens subtly.
- 160 ms: artwork grows smoothly toward its large square presentation.
- 220 ms: title and artist fade in below artwork.
- 280 ms: transport controls fade in and move into their final positions.
- 340 ms: progress bar and secondary actions appear.
- 420–520 ms: sheet settles with no bounce that shifts controls.

The transition must preserve the actual current track and playback state. Do not restart the song when opening Now Playing.

## 6.3 Closing Now Playing (approximately 350–450 ms)
- 0 ms: close/back action is activated.
- 50 ms: secondary controls fade down.
- 100 ms: title and artist begin fading.
- 140 ms: artwork scales down toward the mini-player artwork position.
- 180 ms: sheet begins translating downward.
- 240 ms: background returns to its normal brightness.
- 350–450 ms: mini-player is restored and fully interactive.

Closing the sheet must not pause playback unless the user explicitly presses pause.

## 6.4 Glass button press (approximately 140–190 ms)
- 0 ms: pointer/touch down.
- 30 ms: button surface becomes fractionally brighter.
- 50 ms: scale compresses gently to approximately 0.97–0.985.
- 90 ms: highlight intensity peaks.
- On release: return to scale 1.0 over approximately 100 ms.
- If action fails, show a clear error state; do not leave the button visually “pressed”.

## 6.5 Sidebar / navigation selection (approximately 180–260 ms)
- 0 ms: user selects a navigation item.
- 40 ms: active indicator begins moving or fading to the new item.
- 80 ms: icon and label transition to active contrast.
- 120 ms: page content begins a subtle opacity transition.
- 180–260 ms: content is settled.
- Avoid sliding the entire page horizontally for every navigation change.

## 6.6 Playlist card open (approximately 280–360 ms)
- 0 ms: user taps playlist.
- 40 ms: card highlight appears.
- 80 ms: card scales to approximately 0.99.
- 120 ms: playlist detail view begins fading in.
- 180 ms: cover image and title appear.
- 240 ms: track list appears with a small stagger (about 20–30 ms per row, capped so long lists do not create a long delay).
- 280–360 ms: transition completes.

## 6.7 Download state animation
- Start: show a small active download indicator.
- During transfer: update progress from actual byte counts only when available.
- Completion: transition to a check icon and “Available offline” only after bytes are stored and verified.
- Failure: show a warning/error icon and Retry action.
- Cancellation: return to the non-downloaded state and clean up partial data.
- Do not animate a fake progress bar from 0 to 100%.

## 6.8 Playback state animation
- Play: icon morphs or crossfades to pause over 120–180 ms; audio playback starts only after the actual media element/provider confirms playback.
- Pause: audio pauses immediately; icon transitions to play.
- Buffering: show a subtle spinner or progress indicator only while genuinely buffering.
- Track change: update metadata and artwork from the real next track; use a 150–220 ms crossfade in UI elements, not an unauthorized audio remix.
- Seek: progress thumb follows actual seek position; update time labels from real media time.
- End of track: advance according to queue/repeat rules; do not fake a continuing progress bar.

## 6.9 Reduced-motion behavior
When `prefers-reduced-motion: reduce` is active:
- Remove large sheet travel and scale effects.
- Use short opacity changes or immediate state changes.
- Do not animate background gradients.
- Preserve all functionality.

---

# 7. REAL AUDIO ENGINE

Use the browser's actual audio playback capabilities for local/imported files.

Recommended baseline:
- HTMLAudioElement for reliable playback and browser media integration.
- One persistent audio element managed by a central playback service/context so route changes do not reset playback.
- Object URLs for temporary playback of imported files, with careful lifecycle cleanup.
- IndexedDB for persistent binary audio storage and track metadata.
- Media Session API where supported, including metadata, play/pause, previous/next, and seek action handlers.
- Page Visibility API only for sensible state handling; do not stop playback merely because the app is backgrounded unless the browser/platform requires it.
- Use a real queue and playback state machine.

Implement:
- `play(track)`
- `pause()`
- `togglePlayback()`
- `seek(seconds)`
- `setVolume(value)`
- `setShuffle(enabled)`
- `setRepeat(mode)`
- `playNext()`
- `playPrevious()`
- `addToQueue(track)`
- `removeFromQueue(trackId)`
- `playQueueItem(index)`

Track states must distinguish:
- playable local file
- authorized online provider track
- metadata-only track
- unavailable track
- offline-available local file
- download in progress
- download failed

Do not allow a metadata-only Spotify result to enter the local audio engine as if it had a direct audio URL.

Handle browser autoplay restrictions:
- Do not attempt audible playback before a user gesture when the browser blocks it.
- Show a clear “Tap play to start” state.
- Do not treat a rejected `play()` promise as success.

Supported file formats depend on browser and device. Detect actual support using the browser's media capabilities where possible. At minimum, handle common MP3, M4A/AAC, WAV, OGG, and FLAC where the browser supports them. If unsupported, show a useful message and do not silently add a broken track.

---

# 8. IMPORTING, SAVING, AND OFFLINE PLAYBACK

## 8.1 Import from file
- Use a real file picker (`input type=file`) with appropriate audio file filters.
- Allow multiple file selection.
- Validate MIME type and file extension, but do not rely on extension alone.
- Read embedded metadata when feasible using a maintained metadata parser.
- Extract title, artist, album, duration, and embedded artwork when present.
- If metadata is absent, use the filename as a provisional title and label unknown fields honestly.
- Save actual file bytes in IndexedDB.
- Generate a stable internal track ID.
- Prevent accidental duplicate imports using a file fingerprint strategy that does not require uploading the file to a server.
- Show import progress for large files.
- Provide cancel and error handling.

## 8.2 Download/import through a file
The user can select a file from their device and add it to the library. This is a local import, not a download from Spotify. Once stored in IndexedDB, the app can play it offline.

## 8.3 Save offline
For a local imported track:
- The file is already local; mark it offline-available after verifying the stored blob.
For a remote track:
- Only download if the source explicitly grants download rights and exposes a permitted file URL or download API.
- Fetch the actual file bytes.
- Validate response status and content type.
- Store bytes in IndexedDB.
- Verify the stored record and byte length.
- Then mark it “Available offline”.
For Spotify:
- Do not download catalog audio into this app. Show “Offline listening is available in the Spotify app” or the appropriate official-provider message.

## 8.4 IndexedDB data model
Design a versioned database with stores similar to:
- `tracks`: track metadata, source, provider IDs, duration, artwork reference, file reference, created/updated timestamps.
- `audioBlobs`: actual Blob/ArrayBuffer audio content for eligible local files.
- `playlists`: playlist metadata and ordered track IDs.
- `playlistItems`: playlist-to-track relations if needed.
- `playHistory`: track ID, last played, play count, last known position.
- `settings`: preferences and schema/version metadata.
- `downloads`: download job state and metadata for permitted remote downloads.

Use database transactions for writes. Handle schema migrations. Do not put large binary audio blobs in localStorage. localStorage may be used only for small non-sensitive preferences if needed.

## 8.5 Offline-first behavior
- App shell should load offline after it has been installed/visited and the service worker has cached the required assets.
- Local library and playback must work without a network connection.
- Search/discovery and provider streaming require a connection and should be disabled or clearly unavailable offline.
- Do not make the whole app unusable because Spotify cannot connect.
- Detect online/offline transitions and update the UI.
- Do not assume `navigator.onLine` guarantees internet access; handle real request failures too.
- Use a service worker for app-shell caching and PWA behavior. Do not cache protected Spotify streams or provider content in violation of terms.
- Request persistent storage using supported browser APIs, but gracefully continue if denied.
- Provide a storage-management screen and explain browser/device storage limitations.

## 8.6 PWA installation
Create:
- Web app manifest with app name, short name, icons, theme color, display mode, and start URL.
- Service worker with versioned app-shell caching and safe update behavior.
- Install instructions or install prompt when the browser supports it.
- Offline fallback page.
- Correct icons at required sizes; use an original app mark.
- Test installation and launch on Android Chrome and desktop Chromium. Document iOS Safari PWA limitations if relevant.

---

# 9. CLOUD ARCHITECTURE AND ACCOUNT DATA

The app is cloud-hosted, but offline audio bytes should remain in the user's browser/device unless a legitimate, secure cloud-upload feature is explicitly added.

Use a sensible architecture:
- Frontend: React + TypeScript or the platform's best supported equivalent.
- Styling: CSS variables and reusable components; avoid a large dependency for simple animation.
- Backend: a secure managed backend or serverless API only where needed.
- Database: store user account data, playlists, settings, and metadata if account sync is implemented.
- Authentication: secure provider-supported authentication; never store plaintext passwords.
- Secrets: server-side environment variables only. Never expose API secrets in browser code.
- Storage: IndexedDB for local offline audio. Cloud object storage only for files the user explicitly uploads and has rights to store, with access controls and clear privacy behavior.
- Deployment: deploy to a real hosting provider and return the live URL and build/deployment instructions.

If account sync is implemented:
- Sync metadata and playlists separately from local audio blobs.
- Clearly show whether a track's audio is stored only on this device or also in cloud storage.
- Resolve sync conflicts safely.
- Never silently upload a user's entire music folder.
- Ask explicit consent before any cloud upload.
- Provide account deletion/export flows.

Do not create a fake login screen. If authentication is not needed for the first working release, allow local guest use and explain that the library is stored on that device. If sign-in is added, it must actually authenticate and persist account state.

---

# 10. SPOTIFY INTEGRATION REQUIREMENTS

Implement only what official Spotify developer tools currently permit.

Expected behavior:
1. A Spotify connect button starts official OAuth.
2. The app handles redirect/callback safely and validates state/PKCE as required.
3. Tokens are handled securely and refreshed according to the supported flow.
4. The UI clearly indicates whether the account is connected.
5. Search/catalog results are displayed only when the authorized API returns them.
6. Playback is enabled only if the current Spotify SDK/API, account tier, device, region, and developer app configuration permit it.
7. If playback cannot be started, show the actual reason when available and provide an Open in Spotify action.
8. Do not expose tokens in logs, URLs, analytics, or client error messages.
9. Do not scrape web player internals or reverse engineer private endpoints.
10. Do not download or cache Spotify audio for offline use.
11. Do not create derivative mixes, remixes, or mashups.

If Spotify developer credentials are missing, build a proper integration settings panel and setup documentation, but do not pretend it is connected. Keep the local player fully usable while waiting for credentials.

---

# 11. DATA MODEL AND STATE MANAGEMENT

Use typed models. Example conceptual types:

`Track`
- `id: string`
- `title: string`
- `artist: string | null`
- `album: string | null`
- `durationSeconds: number | null`
- `artworkUrl: string | null`
- `source: "local" | "spotify" | "licensed_provider"`
- `providerTrackId: string | null`
- `localBlobKey: string | null`
- `isOfflineAvailable: boolean`
- `createdAt: number`
- `updatedAt: number`

`Playlist`
- `id: string`
- `name: string`
- `trackIds: string[]`
- `createdAt: number`
- `updatedAt: number`

`PlaybackState`
- `currentTrackId: string | null`
- `isPlaying: boolean`
- `isBuffering: boolean`
- `currentTime: number`
- `duration: number`
- `volume: number`
- `shuffle: boolean`
- `repeatMode: "off" | "one" | "all"`
- `queueTrackIds: string[]`
- `queueIndex: number`

`DownloadState`
- `trackId: string`
- `status: "queued" | "downloading" | "verifying" | "complete" | "failed" | "cancelled"`
- `bytesReceived: number`
- `totalBytes: number | null`
- `error: string | null`

Use a single source of truth for playback state. Avoid duplicate audio elements or separate components that each believe they own the current track.

---

# 12. ACCESSIBILITY, PRIVACY, AND RELIABILITY

Accessibility:
- Semantic buttons and headings.
- Keyboard navigation on desktop.
- Visible focus indicators.
- Screen-reader labels for icon-only controls.
- Sufficient contrast.
- Captions are not relevant to ordinary audio playback, but any spoken-word content should retain its metadata where available.
- Respect reduced-motion settings.
- Do not communicate status by color alone.

Privacy:
- Do not upload local music without explicit user consent.
- Do not send audio files to analytics.
- Do not expose OAuth tokens or secrets.
- Provide a clear delete-local-library action with confirmation.
- Explain what is stored locally versus in the cloud.

Reliability:
- Handle corrupted files and failed metadata parsing.
- Handle storage quota errors.
- Handle interrupted downloads.
- Handle network changes during online playback.
- Handle missing artwork and missing metadata.
- Handle browser refresh while a track is playing.
- Do not promise uninterrupted background playback on browsers that restrict it.
- Provide understandable error messages and recovery actions.

---

# 13. REQUIRED COMPONENT INVENTORY

Build and wire real components, including:
- `AppShell`
- `DesktopSidebar`
- `MobileBottomNavigation`
- `TopBar`
- `HomePage`
- `SearchPage`
- `LibraryPage`
- `DownloadsPage`
- `PlaylistPage`
- `SettingsPage`
- `MiniPlayer`
- `NowPlayingView`
- `PlaybackControls`
- `ProgressSlider`
- `QueueDrawer`
- `TrackRow`
- `TrackCard`
- `PlaylistCard`
- `Artwork`
- `ImportMusicButton`
- `FileImportDialog`
- `DownloadButton`
- `StorageUsagePanel`
- `OfflineStatusIndicator`
- `SpotifyConnectionPanel` (only if implemented)
- `Toast/NotificationSystem`
- `ConfirmDialog`
- `EmptyState`
- `ErrorState`
- `LoadingState`

These names are a suggested organization, not permission to create empty placeholder components. Each component must have a defined role and working behavior.

---

# 14. TEST PLAN — DO NOT SKIP

Run the app and test the actual behavior. Report the results honestly.

## Core playback
- Import one valid MP3 file.
- Confirm its metadata appears.
- Play, pause, seek, adjust volume, and play to completion.
- Confirm the progress display follows actual audio time.
- Play a second track using Next.
- Confirm Previous behavior.
- Confirm shuffle and repeat modes.
- Confirm the queue works.
- Confirm playback does not restart when navigating between pages or opening/closing Now Playing.

## Offline
- Import at least two audio files.
- Close/reopen the app.
- Disconnect the network.
- Confirm the app shell opens.
- Confirm the local library loads.
- Confirm both imported tracks play.
- Confirm local search/filter still works.
- Confirm online search is disabled and honestly labeled.
- Confirm a track is not marked offline until its actual bytes are stored and verified.
- Test storage-full/error handling where practical.

## UI and responsive
- Test 320, 360, 390, 430, 768, 1024, 1280, and 1440 px widths.
- Confirm there is no horizontal overflow.
- Confirm mobile bottom navigation and mini-player do not overlap.
- Confirm Now Playing opens and closes correctly.
- Confirm every visible button works.
- Confirm keyboard focus is visible.
- Confirm reduced-motion preference is respected.
- Confirm the app remains readable if backdrop-filter is unavailable.

## Spotify
- If credentials and eligible account access are available, test OAuth, search, and permitted playback.
- If not, verify the app clearly shows “Not connected / setup required” and does not show fake Spotify playback.
- Verify there is no Spotify audio download feature.

## Deployment
- Build the production bundle.
- Fix all TypeScript, lint, and build errors.
- Deploy the app to a real cloud host.
- Open the deployed URL and test the production build.
- Confirm the service worker and PWA manifest are served correctly.
- Provide setup instructions for environment variables and Spotify credentials, if applicable.

---

# 15. DEFINITION OF DONE

The work is not complete until all of the following are true:
- A live deployed web app exists and the URL opens.
- The app is not merely a screenshot or non-functional prototype.
- A user can import a real audio file from their device.
- The imported file is stored in browser IndexedDB.
- The file can be played using actual browser audio playback.
- The track can be played again after closing and reopening the app.
- The same track can be played with the device offline.
- The library, playlists, queue, and playback controls work.
- Search is genuinely online-only and does not fabricate results.
- Offline/download status reflects actual stored bytes.
- The UI is responsive on mobile, tablet, and desktop.
- Liquid-glass surfaces and animations are implemented with performance fallbacks.
- No fake song, fake playback, fake download, or fake Spotify connection is present.
- Any Spotify feature is compliant with official Spotify requirements and limitations.
- The production build and deployment have been tested.

---

# 16. BUILD EXECUTION INSTRUCTIONS FOR GEMINI

Work in implementation mode. Do not answer with only an architecture explanation.

1. Inspect the available project and determine the actual framework and deployment environment.
2. If an existing project is present, preserve its working structure and integrate the application rather than replacing it blindly.
3. Create the complete app architecture and all required screens.
4. Implement the audio engine and IndexedDB persistence before polishing decorative UI.
5. Implement import, offline playback, playlists, queue, and real player controls.
6. Implement responsive layout and the liquid-glass design system.
7. Implement the specified animations and reduced-motion fallbacks.
8. Implement Spotify only through current official interfaces and only to the extent permitted. If credentials are unavailable, leave a clearly labeled setup flow and do not fake it.
9. Run the application, inspect it at the required viewport sizes, and fix defects.
10. Run production build checks and deploy to a real cloud host.
11. Provide the live URL, project structure, setup steps, required environment variables, test results, and a precise list of any incomplete features.

Do not:
- Stop at a plan.
- Return only code snippets without integrating them.
- Replace functional features with placeholders.
- Use mock songs or fabricated search results.
- create an artificial DJ, remix, mashup, or generated music feature.
- claim a Spotify song is playable or downloadable when it is not.
- claim offline support unless actual audio bytes are saved and verified.
- claim deployment unless a real deployed URL is provided.
- silently omit features that cannot be implemented. Explain the exact blocker and implement the closest compliant working alternative.

If the environment cannot deploy the project directly, still produce the complete runnable project and give exact deployment steps, clearly stating that deployment has not yet occurred. Never invent a live URL.

The priority order is:
1. Real working local-file playback.
2. Real persistent offline library.
3. Real playlists, queue, and player controls.
4. Responsive premium UI.
5. Liquid-glass transitions and animations.
6. Authorized Spotify integration where permitted.
7. Production deployment and verification.

Build this as a serious, usable music application. Functionality and honesty take priority over visual theatrics, but the finished interface should still feel polished and premium.
