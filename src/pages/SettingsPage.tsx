import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Maximize,
  Minimize,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  User,
  Users,
  Crown,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { useFullscreen } from '../hooks/useFullscreen';
import { PWAInstallButton } from '../components/AppShell';
import { ConfirmDialog } from '../components/States';
import { GmailAuthProfileModal } from '../components/GmailAuthProfileModal';
import { FriendsModal } from '../components/FriendsModal';
import { StorageUsagePanel } from './DownloadsPage';
import { isCreatorProfile } from '../utils/creatorAuth';
import {
  clampCustomFadeSeconds,
  MAX_CUSTOM_FADE_SECONDS,
  MIN_CUSTOM_FADE_SECONDS,
} from '../utils/audioFade';

export const SpotifyConnectionPanel: React.FC = () => {
  const { spotifyStatus, isSpotifyLoading, connectSpotify, disconnectSpotify, isOnline } =
    useMusicApp();
  const [copied, setCopied] = useState(false);

  const callbackUrl =
    spotifyStatus.redirectUri ||
    (typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '');

  const handleCopy = async () => {
    if (!callbackUrl) return;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section className="glass-surface rounded-[22px] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Optional Spotify Integration
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {!isOnline
              ? 'Offline — Spotify connection requires an active internet connection.'
              : spotifyStatus.connected && spotifyStatus.profile
                ? `Connected as ${spotifyStatus.profile.displayName} (${spotifyStatus.profile.product} tier)`
                : spotifyStatus.configured
                  ? 'Server credentials detected. Connect Spotify optionally via OAuth.'
                  : 'Optional — local audio, playlists, and public catalog search work without Spotify.'}
          </p>
        </div>

        <div className="shrink-0">
          {spotifyStatus.connected ? (
            <button
              type="button"
              onClick={() => void disconnectSpotify()}
              className="min-h-[44px] px-4 rounded-full glass-panel text-xs font-semibold text-rose-300 glass-press"
            >
              Disconnect Spotify
            </button>
          ) : (
            <button
              type="button"
              disabled={!isOnline || !spotifyStatus.configured || isSpotifyLoading}
              onClick={() => void connectSpotify()}
              className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold glass-press disabled:opacity-40"
            >
              {isSpotifyLoading ? 'Opening...' : 'Connect Spotify'}
            </button>
          )}
        </div>
      </div>

      {spotifyStatus.reason && (
        <p className="text-xs text-amber-300 leading-relaxed">{spotifyStatus.reason}</p>
      )}

      <div className="rounded-[16px] bg-black/[0.04] dark:bg-white/[0.05] border border-[var(--glass-border)] p-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">
          Guest / Local Mode &amp; Spotify Notes
        </p>
        <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
          <li>
            Disconnecting or skipping Spotify never limits or deletes your local tracks, playlists, or offline IndexedDB storage.
          </li>
          <li>
            When configured with SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET, Spotify Web API adds catalog search and Premium Web Playback SDK streaming.
          </li>
        </ul>

        {callbackUrl && (
          <div className="pt-2 space-y-1">
            <p className="font-medium text-[var(--text-primary)]">OAuth Redirect URI for Spotify Dashboard:</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-[10px] bg-black/[0.06] dark:bg-white/[0.07] font-mono-tabular text-[11px] text-[var(--accent)] truncate">
                {callbackUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="Copy Spotify Redirect URI"
                className="min-h-[36px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1 shrink-0 glass-press"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        <a
          href="https://developer.spotify.com/dashboard"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline pt-1 font-medium"
        >
          <span>Open Spotify Developer Dashboard</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </section>
  );
};

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    exportLibraryJson,
    clearAllData,
    tracks,
    playback,
    diagnostics,
    catalogStatus,
    isOnline,
    verifyConnectivity,
    showToast,
    userProfile,
    friends,
    currentTrack,
    customBackgroundUrl,
    setCustomBackgroundPhoto,
    clearCustomBackgroundPhoto,
  } = useMusicApp();

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isGmailModalOpen, setIsGmailModalOpen] = useState(false);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  const [isExportingBundle, setIsExportingBundle] = useState(false);
  const [detectedHz, setDetectedHz] = useState<number | null>(null);
  const bgPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const { isFullscreen, isSupported: isFullscreenSupported, toggleFullscreen } = useFullscreen();

  useEffect(() => {
    let frameCount = 0;
    let start = 0;
    let handle = 0;
    const measure = (time: number) => {
      if (!start) start = time;
      frameCount++;
      if (frameCount < 45) {
        handle = requestAnimationFrame(measure);
      } else {
        const elapsed = time - start;
        const fps = Math.round((frameCount * 1000) / elapsed);
        if (fps >= 135) setDetectedHz(144);
        else if (fps >= 105) setDetectedHz(120);
        else if (fps >= 75) setDetectedHz(90);
        else setDetectedHz(60);
      }
    };
    handle = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(handle);
  }, []);

  const isCreator = isCreatorProfile(userProfile);

  const handleDownloadCreatorBundle = async () => {
    if (!isCreator || !userProfile?.email) return;
    setIsExportingBundle(true);
    try {
      const emailParam = encodeURIComponent(userProfile.email.trim());
      const res = await fetch(`/api/dev/export-bundle?email=${emailParam}`, {
        headers: {
          'x-user-email': userProfile.email.trim(),
        },
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({ error: 'Export failed' }))) as { error?: string };
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `encore-music-player-full-source-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast({
        kind: 'success',
        title: 'Full Source Code Downloaded',
        description: 'Saved entire coremu repository as a .zip file.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not download archive';
      showToast({
        kind: 'error',
        title: 'Download Failed',
        description: msg,
      });
    } finally {
      setIsExportingBundle(false);
    }
  };

  const effectiveBackgroundMode =
    settings.backgroundMode ?? (settings.fullCoverBackdrop ? 'music' : 'pure');
  const wallpaperDimPct = Math.round((settings.customBackgroundDim ?? 0.35) * 100);
  const fadeEnabled = settings.soundFade !== false;
  const effectiveFadeMode = settings.fadeMode ?? 'auto';
  const effectiveFadeSeconds = clampCustomFadeSeconds(settings.fadeSeconds);

  const handleBackgroundPhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await setCustomBackgroundPhoto(file);
  };

  const handleExportJson = async () => {
    const json = await exportLibraryJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vespera-library-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast({
      kind: 'success',
      title: 'Exported library metadata',
      description: 'JSON metadata saved (audio binary files stay on your device).',
    });
  };

  const acceptedFriendsCount = friends.filter((f) => f.status === 'accepted').length;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Secret Developer Backup for markklenttasitorno@gmail.com */}
      {isCreator && (
        <section className="glass-surface rounded-[24px] p-6 space-y-4 border-2 border-amber-500/50 bg-gradient-to-br from-amber-500/15 via-rose-500/10 to-purple-500/15 shadow-xl animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-13 h-13 rounded-2xl bg-amber-500/25 border border-amber-500/50 flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
                <Crown className="w-7 h-7 animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-amber-200">
                    coremu Creator Backup &amp; Offline Source
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/30 text-amber-200 border border-amber-400/50 uppercase tracking-wider">
                    Secret Developer Access
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                  Logged in as <strong className="text-amber-300">{userProfile?.email}</strong>. Download the complete, self-contained coremu source repository (React 19, TypeScript, Express, Vite, falling snow logo, synchronized glow lyrics, audio engine, and configurations) as a ZIP archive to continue development on your local machine if token session runs out.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isExportingBundle}
              onClick={() => void handleDownloadCreatorBundle()}
              className="min-h-[48px] px-6 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-gray-950 text-xs font-bold shadow-lg hover:brightness-110 active:scale-[0.98] inline-flex items-center justify-center gap-2 shrink-0 transition-all disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              <span>{isExportingBundle ? 'Packing App Source ZIP...' : 'Download Full App (.zip)'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Gmail Account & Profile */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-[var(--glass-border)] bg-black/30 flex items-center justify-center shrink-0">
              {userProfile?.avatarUrl ? (
                <img src={userProfile.avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-[var(--text-muted)]" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {userProfile?.isGmailAuthenticated ? userProfile.displayName : 'Gmail Account & Profile'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {currentTrack && playback.isPlaying
                  ? `🎵 Listening to: ${currentTrack.title} — ${currentTrack.artist || 'Unknown'}`
                  : userProfile?.isGmailAuthenticated
                    ? `${userProfile.email} · ${userProfile.statusText || 'Online'}`
                    : 'Sign in with Google / Gmail & customize profile photo & status'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsGmailModalOpen(true)}
            className="min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold glass-press shrink-0"
          >
            {userProfile?.isGmailAuthenticated ? 'Edit Profile & Account' : 'Sign in with Gmail'}
          </button>
        </div>
      </section>

      {/* Discord-style Friends & Co-Listening */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)] shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Discord Friends &amp; Co-Listening ({acceptedFriendsCount})
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Add friends by email, view live listening presence, and join their exact track position.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsFriendsModalOpen(true)}
            className="min-h-[44px] px-5 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] glass-press shrink-0"
          >
            Open Friends Panel
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Appearance</h2>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Pure Theme</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Pure OLED Black (#000000) in Dark Mode and Pure White (#FFFFFF) in Light Mode.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-[var(--glass-border)] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              aria-pressed={settings.theme === 'dark'}
              onClick={() => void updateSettings({ theme: 'dark' })}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors glass-press ${
                settings.theme === 'dark'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Pure Black</span>
            </button>
            <button
              type="button"
              aria-pressed={settings.theme === 'light'}
              onClick={() => void updateSettings({ theme: 'light' })}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors glass-press ${
                settings.theme === 'light'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Pure White</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[var(--glass-border)]">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Background Style
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Keep Pure Black/White, adapt colors to the playing track, or show your own wallpaper photo.
            </p>
          </div>
          <div
            role="group"
            aria-label="Background style"
            className="flex flex-wrap items-center gap-1 p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-[var(--glass-border)] shrink-0 self-start sm:self-auto"
          >
            <button
              type="button"
              aria-pressed={effectiveBackgroundMode === 'pure'}
              onClick={() =>
                void updateSettings({ backgroundMode: 'pure', fullCoverBackdrop: false })
              }
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors glass-press ${
                effectiveBackgroundMode === 'pure'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Pure
            </button>
            <button
              type="button"
              aria-pressed={effectiveBackgroundMode === 'music'}
              onClick={() =>
                void updateSettings({ backgroundMode: 'music', fullCoverBackdrop: true })
              }
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors glass-press ${
                effectiveBackgroundMode === 'music'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Music Color
            </button>
            <button
              type="button"
              aria-pressed={effectiveBackgroundMode === 'photo'}
              onClick={() => {
                if (!customBackgroundUrl) {
                  bgPhotoInputRef.current?.click();
                } else {
                  void updateSettings({ backgroundMode: 'photo', fullCoverBackdrop: false });
                }
              }}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors glass-press ${
                effectiveBackgroundMode === 'photo'
                  ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Photo
            </button>
          </div>
        </div>

        {/* Custom Background Photo Picker (Photos App / Gallery / Files) */}
        <div className="pt-4 border-t border-[var(--glass-border)] space-y-3">
          <input
            ref={bgPhotoInputRef}
            type="file"
            accept="image/*"
            aria-label="Choose background photo from Photos or Files"
            onChange={(e) => void handleBackgroundPhotoPicked(e)}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 rounded-[14px] overflow-hidden border border-[var(--glass-border)] bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center shrink-0">
                {customBackgroundUrl ? (
                  <img
                    src={customBackgroundUrl}
                    alt="Selected background wallpaper preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImagePlus className="w-6 h-6 text-[var(--text-muted)]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Background Photo
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {customBackgroundUrl
                    ? 'Custom photo saved locally. Liquid Glass bars reflect your wallpaper.'
                    : 'Choose any image from your Photos app, Gallery, or Files.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => bgPhotoInputRef.current?.click()}
                className="min-h-[40px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-2 glass-press"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{customBackgroundUrl ? 'Change Photo' : 'Choose from Photos / Files'}</span>
              </button>
              {customBackgroundUrl && (
                <button
                  type="button"
                  onClick={() => void clearCustomBackgroundPhoto()}
                  aria-label="Remove background photo"
                  className="min-h-[40px] px-3.5 rounded-full glass-panel text-xs font-semibold text-rose-500 dark:text-rose-400 inline-flex items-center gap-1.5 glass-press"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          {customBackgroundUrl && (
            <div className="flex items-center gap-3 pt-1">
              <label
                htmlFor="wallpaper-dim-slider"
                className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
              >
                Wallpaper Dimness
              </label>
              <input
                id="wallpaper-dim-slider"
                type="range"
                min={0}
                max={80}
                step={5}
                value={wallpaperDimPct}
                aria-label="Wallpaper dimness"
                onChange={(e) =>
                  void updateSettings({
                    customBackgroundDim: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 accent-[var(--accent)] cursor-pointer"
              />
              <span className="font-mono-tabular text-xs text-[var(--text-primary)] w-10 text-right shrink-0">
                {wallpaperDimPct}%
              </span>
            </div>
          )}
        </div>

        {isFullscreenSupported && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[var(--glass-border)]">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Immersive Fullscreen
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Hide the system gesture bar and status bar for an edge-to-edge full app experience.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="min-h-[42px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-2 glass-press shrink-0 self-start sm:self-auto"
            >
              {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
            </button>
          </div>
        )}
      </section>

      {/* Audio Behavior */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">Audio &amp; Playback</h2>

        <div className="flex items-center justify-between gap-4">
          <div id="setting-autoplay-label">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Autoplay &amp; Similar-Song Radio
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Advance your queue automatically, or play matching vibe songs when no tracks are queued.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoplayNext}
            aria-labelledby="setting-autoplay-label"
            onClick={() => void updateSettings({ autoplayNext: !settings.autoplayNext })}
            className="ios-switch"
          >
            <span className="ios-switch-thumb" />
          </button>
        </div>

        <div className="pt-3 border-t border-[var(--glass-border)] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div id="setting-fade-label">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Sound Fade (Apple Music style)
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Smoothly fade audio volume and hand off seamlessly into the next song at track end.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={fadeEnabled}
              aria-labelledby="setting-fade-label"
              onClick={() => void updateSettings({ soundFade: !fadeEnabled })}
              className="ios-switch"
            >
              <span className="ios-switch-thumb" />
            </button>
          </div>

          {fadeEnabled && (
            <div className="rounded-[16px] bg-black/[0.03] dark:bg-white/[0.04] border border-[var(--glass-border)] p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Fade Activation Timing
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    {effectiveFadeMode === 'auto'
                      ? 'Automatic adjusts fade timing (2.5s–5.5s) to match each song length.'
                      : `Starts fading out and switching during the last ${effectiveFadeSeconds}s of each track.`}
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Sound fade timing mode"
                  className="flex items-center gap-1 p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-[var(--glass-border)] shrink-0 self-start sm:self-auto"
                >
                  <button
                    type="button"
                    aria-pressed={effectiveFadeMode === 'auto'}
                    onClick={() => void updateSettings({ fadeMode: 'auto' })}
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors glass-press ${
                      effectiveFadeMode === 'auto'
                        ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Automatic
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveFadeMode === 'manual'}
                    onClick={() =>
                      void updateSettings({
                        fadeMode: 'manual',
                        fadeSeconds: effectiveFadeSeconds,
                      })
                    }
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors glass-press ${
                      effectiveFadeMode === 'manual'
                        ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Custom Seconds
                  </button>
                </div>
              </div>

              {effectiveFadeMode === 'manual' && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--glass-border)]">
                  <label
                    htmlFor="fade-seconds-slider"
                    className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
                  >
                    Last seconds to fade
                  </label>
                  <input
                    id="fade-seconds-slider"
                    type="range"
                    min={MIN_CUSTOM_FADE_SECONDS}
                    max={MAX_CUSTOM_FADE_SECONDS}
                    step={0.5}
                    value={effectiveFadeSeconds}
                    aria-label="Fade trigger seconds slider"
                    onChange={(e) =>
                      void updateSettings({
                        fadeSeconds: clampCustomFadeSeconds(Number(e.target.value)),
                      })
                    }
                    className="flex-1 min-w-[140px] accent-[var(--accent)] cursor-pointer"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      id="fade-seconds-number"
                      type="number"
                      min={MIN_CUSTOM_FADE_SECONDS}
                      max={MAX_CUSTOM_FADE_SECONDS}
                      step={0.5}
                      value={effectiveFadeSeconds}
                      aria-label="Fade trigger seconds number"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') return;
                        const parsed = Number(raw);
                        if (Number.isFinite(parsed)) {
                          void updateSettings({
                            fadeSeconds: clampCustomFadeSeconds(parsed),
                          });
                        }
                      }}
                      className="w-16 h-9 px-2 rounded-[10px] bg-black/[0.06] dark:bg-white/[0.08] border border-[var(--glass-border)] text-center font-mono-tabular text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    />
                    <span className="text-xs text-[var(--text-secondary)] font-medium">sec</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--glass-border)]">
          <div id="setting-resume-label">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Resume playback position on reload
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Restores your last track, queue, and timestamp when reopening coremu.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.resumePositionOnLoad}
            aria-labelledby="setting-resume-label"
            onClick={() =>
              void updateSettings({ resumePositionOnLoad: !settings.resumePositionOnLoad })
            }
            className="ios-switch"
          >
            <span className="ios-switch-thumb" />
          </button>
        </div>
      </section>

      {/* Display & Refresh Rate Performance */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Display &amp; Refresh Rate Performance
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Select your phone's native display refresh rate to optimize rendering smoothness.
            </p>
          </div>
          <div className="shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {detectedHz ? `Real Screen: ~${detectedHz} Hz` : 'Detecting screen...'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[60, 90, 120, 144].map((hz) => {
            const isSelected = (settings.refreshRate ?? 60) === hz;
            const isHigher = detectedHz ? hz > detectedHz : hz > 60;
            return (
              <button
                key={hz}
                type="button"
                onClick={() => {
                  void updateSettings({ refreshRate: hz });
                  if (isHigher) {
                    showToast({
                      kind: 'warning',
                      title: 'Display Refresh Rate',
                      description: "switching to higher refresh rate than your phone doesn't work, your phone acts like a pipeline that only produce that exact refresh rate. Always pick the Same refresh rate your phone has",
                    });
                  } else {
                    showToast({
                      kind: 'success',
                      title: 'Display Refresh Rate',
                      description: `Display refresh rate set to ${hz} Hz.`,
                    });
                  }
                }}
                className={`min-h-[44px] rounded-[16px] px-3 py-2.5 text-xs font-semibold flex flex-col items-center justify-center gap-0.5 glass-press transition-colors ${
                  isSelected
                    ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-md'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] text-[var(--text-primary)] border border-[var(--glass-border)]'
                }`}
              >
                <span className="text-sm font-bold">{hz} Hz</span>
                <span className="text-[10px] opacity-75">
                  {detectedHz === hz ? 'Screen Match' : hz === 60 ? 'Standard' : 'High FPS'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <StorageUsagePanel />

      {/* Online Music Catalog Status */}
      <section className="glass-surface rounded-[22px] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              YouTube Music Catalog
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {catalogStatus.configured
                ? 'Active — searching real full-length songs directly via YouTube Music (YOUTUBE_API_KEY optional).'
                : 'Unavailable — check internet connectivity or retry catalog status.'}
            </p>
          </div>
          <a
            href="https://music.youtube.com"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0"
          >
            <span>YouTube Music</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <SpotifyConnectionPanel />

      {/* Privacy & Data Management */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Privacy &amp; Local Data
          </h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Your imported audio files never leave this device. All {tracks.length} library{' '}
          {tracks.length === 1 ? 'entry' : 'entries'}, playlists, and offline audio bytes live in your browser&apos;s IndexedDB.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="min-h-[44px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 glass-press"
          >
            <Download className="w-4 h-4" />
            <span>Export Library Metadata (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="min-h-[44px] px-4 rounded-full glass-surface border border-rose-400/30 text-xs font-semibold text-rose-400 inline-flex items-center gap-2 glass-press"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear All Local Data</span>
          </button>
        </div>
      </section>

      {/* PWA, Connectivity & Non-sensitive Diagnostics */}
      <section className="glass-surface rounded-[22px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                App &amp; Diagnostics
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Network: {isOnline ? 'Online' : 'Offline'} · Queue: {playback.queueTrackIds.length}{' '}
                {playback.queueTrackIds.length === 1 ? 'track' : 'tracks'} · IndexedDB Ready
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={async () => {
                const ok = await verifyConnectivity();
                showToast({
                  kind: ok ? 'success' : 'warning',
                  title: ok ? 'Network reachable' : 'Offline',
                  description: ok
                    ? 'Catalog & host APIs responded normally.'
                    : 'Could not reach server; offline mode active.',
                });
              }}
              className="min-h-[44px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 glass-press"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Connection</span>
            </button>
          </div>
        </div>

        <div className="rounded-[16px] bg-black/[0.04] dark:bg-white/[0.05] border border-[var(--glass-border)] p-3.5 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Recent Session Events
          </p>
          {diagnostics.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No warnings or playback errors recorded in this session.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {diagnostics.slice(0, 12).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-3 text-[var(--text-secondary)]"
                >
                  <span className="min-w-0">
                    <span
                      className={`font-semibold uppercase text-[10px] mr-1.5 ${
                        entry.level === 'error'
                          ? 'text-rose-400'
                          : entry.level === 'warning'
                            ? 'text-amber-300'
                            : 'text-[var(--accent)]'
                      }`}
                    >
                      [{entry.category}]
                    </span>
                    <span>{entry.message}</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all local music data?"
        description="This permanently removes all imported audio files, playlists, play history, and settings from this browser."
        confirmLabel="Delete everything"
        destructive
        onConfirm={() => {
          void clearAllData();
          setConfirmClearAll(false);
        }}
        onCancel={() => setConfirmClearAll(false)}
      />

      <GmailAuthProfileModal
        isOpen={isGmailModalOpen}
        onClose={() => setIsGmailModalOpen(false)}
      />

      <FriendsModal
        isOpen={isFriendsModalOpen}
        onClose={() => setIsFriendsModalOpen(false)}
      />
    </div>
  );
};
