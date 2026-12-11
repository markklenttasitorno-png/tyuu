import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Home,
  Library,
  ListMusic,
  Maximize,
  Minimize,
  Search,
  Settings,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { useFullscreen } from '../hooks/useFullscreen';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { NavSection } from '../types/music';
import { buildTrackThemePalette } from '../utils/trackTheme';
import { GSoundLogo } from './GSoundLogo';
import { ArtworkDetailModal } from './Artwork';
import { ErrorBoundary } from './ErrorBoundary';
import { FileImportDialog, ImportMusicButton } from './ImportControls';
import { MiniPlayer } from './MiniPlayer';
import { NowPlayingView } from './NowPlayingView';
import { QueueDrawer } from './QueueDrawer';
import { OfflineStatusIndicator, ToastSystem } from './States';

const PAGE_TITLES: Record<NavSection, string> = {
  home: 'Your Music',
  search: 'Search & Discover',
  library: 'Your Library',
  downloads: 'Offline Downloads',
  playlists: 'Playlists',
  settings: 'Settings',
};

const PAGE_TITLES_SHORT: Record<NavSection, string> = {
  home: 'Home',
  search: 'Search',
  library: 'Library',
  downloads: 'Downloads',
  playlists: 'Playlists',
  settings: 'Settings',
};

const DESKTOP_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Your Library', icon: Library },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
];

const MOBILE_NAV: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'downloads', label: 'Offline', icon: Download },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
];

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`min-h-[44px] rounded-full glass-surface text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 glass-press whitespace-nowrap shrink-0 ${
          compact ? 'px-3.5' : 'w-full px-4'
        }`}
      >
        <Smartphone className="w-4 h-4 text-[var(--accent)]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`min-h-[44px] rounded-full glass-surface text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 glass-press whitespace-nowrap shrink-0 ${
            compact ? 'px-3.5' : 'w-full px-4'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[var(--accent)]" />
          <span>Install on iOS</span>
        </button>

        <div
          role="dialog"
          aria-modal="true"
          aria-hidden={!showIOSGuide}
          aria-label="Install coremu on iOS"
          className={`vespera-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 ${
            showIOSGuide ? 'is-open' : ''
          }`}
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="vespera-modal-panel glass-panel max-w-sm w-full rounded-[28px] p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Install coremu on iPhone / iPad
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              1. Tap the Share button in Safari.
              <br />
              2. Scroll down and select Add to Home Screen.
              <br />
              Note: iOS Safari limits offline storage eviction if the app is unused for extended periods.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold glass-press"
            >
              Got it
            </button>
          </div>
        </div>
      </>
    );
  }

  return null;
};

export const DesktopSidebar: React.FC = React.memo(() => {
  const {
    activeNav,
    setActiveNav,
    setSelectedPlaylistId,
    isOnline,
    userProfile,
    currentTrack,
    playback,
    openNowPlaying,
  } = useMusicApp();

  return (
    <aside
      aria-label="Primary sidebar navigation"
      className="hidden lg:flex w-[252px] shrink-0 flex-col justify-between border-r border-[var(--glass-border)] glass-surface p-4 z-20 animate-enter-nav"
    >
      <div className="space-y-6">
        <div className="px-1 pt-1 animate-enter-mark">
          <GSoundLogo size="md" showTagline />
        </div>

        <nav aria-label="Main navigation" className="space-y-1">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  if (item.id !== 'playlists') setSelectedPlaylistId(null);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-4 rounded-full flex items-center gap-3 text-sm font-medium transition-colors duration-300 glass-press ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 transition-colors duration-300 ${active ? 'text-[var(--accent)]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2.5 pt-4 border-t border-[var(--glass-border)]">
        <PWAInstallButton />

        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          aria-current={activeNav === 'settings' ? 'page' : undefined}
          className={`w-full min-h-[44px] px-4 rounded-full flex items-center gap-3 text-sm font-medium transition-colors duration-300 glass-press ${
            activeNav === 'settings'
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/25'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.05] border border-transparent'
          }`}
        >
          <Settings className={`w-4 h-4 shrink-0 transition-colors duration-300 ${activeNav === 'settings' ? 'text-[var(--accent)]' : ''}`} />
          <span>Settings &amp; Profile</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (currentTrack) {
              openNowPlaying();
            } else {
              setActiveNav('settings');
            }
          }}
          className="w-full text-left px-3.5 py-2.5 rounded-[20px] bg-[var(--accent-soft)]/50 border border-[var(--glass-border)] text-xs space-y-1 glass-press"
        >
          <p className="font-semibold text-[var(--text-primary)] truncate flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                playback.isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-[var(--text-muted)]'
              }`}
            />
            {currentTrack && playback.isPlaying
              ? currentTrack.title
              : userProfile?.isGmailAuthenticated
                ? userProfile.displayName
                : 'Guest / Local Mode'}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {currentTrack && playback.isPlaying
              ? `Listening to: ${currentTrack.artist || 'Unknown Artist'}`
              : !isOnline
                ? 'Offline mode active'
                : userProfile?.isGmailAuthenticated
                  ? userProfile.email
                  : 'Tap to open profile & settings'}
          </p>
        </button>
      </div>
    </aside>
  );
});

export const TopBar: React.FC = React.memo(() => {
  const {
    activeNav,
    setActiveNav,
    isQueueOpen,
    setIsQueueOpen,
    setIsImportDialogOpen,
    currentTrack,
  } = useMusicApp();
  const { isFullscreen, isSupported: isFullscreenSupported, toggleFullscreen } = useFullscreen();

  return (
    <header className="absolute top-0 inset-x-0 z-30 border-b border-[var(--glass-border)] ios-liquid-bar px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 pt-safe">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setActiveNav('home')}
          aria-label="Go to Home"
          className="lg:hidden flex items-center shrink-0"
        >
          <GSoundLogo size="sm" />
        </button>
        <h1 className="hidden sm:block text-base sm:text-lg font-semibold text-[var(--text-primary)] truncate">
          <span>{PAGE_TITLES[activeNav]}</span>
        </h1>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <OfflineStatusIndicator compact />
        <div className="hidden sm:block">
          <ImportMusicButton variant="glass" label="Import" />
        </div>
        <button
          type="button"
          onClick={() => setIsImportDialogOpen(true)}
          aria-label="Import audio files"
          className="sm:hidden min-h-[44px] min-w-[44px] rounded-full glass-surface flex items-center justify-center text-[var(--text-primary)] glass-press"
        >
          <Upload className="w-4 h-4 text-[var(--accent)]" />
        </button>
        <button
          type="button"
          onClick={() => setIsQueueOpen(!isQueueOpen)}
          aria-label="Toggle playback queue"
          aria-expanded={isQueueOpen}
          className={`min-h-[44px] min-w-[44px] px-3.5 rounded-full flex items-center justify-center gap-2 text-xs font-semibold transition-colors duration-200 glass-press ${
            isQueueOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25'
              : 'glass-surface text-[var(--text-primary)]'
          } ${!currentTrack ? 'hidden sm:flex' : 'flex'}`}
        >
          <ListMusic className="w-4 h-4" />
          <span className="hidden md:inline">Queue</span>
        </button>
        {isFullscreenSupported && (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen immersive mode'}
            className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center glass-press transition-colors duration-200 ${
              isFullscreen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25'
                : 'glass-surface text-[var(--text-primary)]'
            }`}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          aria-label="Open Settings"
          aria-current={activeNav === 'settings' ? 'page' : undefined}
          className={`lg:hidden min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center glass-surface glass-press transition-colors duration-200 ${
            activeNav === 'settings' ? 'text-[var(--accent)] border border-[var(--accent)]/35' : 'text-[var(--text-primary)]'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
});

export const MobileBottomNavigation: React.FC = React.memo(() => {
  const { activeNav, setActiveNav, setSelectedPlaylistId } = useMusicApp();
  const activeIdx = MOBILE_NAV.findIndex((item) => item.id === activeNav);
  const trackGridRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    didDrag: boolean;
    pointerId: number;
    startX: number;
  }>({ active: false, didDrag: false, pointerId: -1, startX: 0 });

  const [dragTranslatePct, setDragTranslatePct] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const computeDragPosition = (clientX: number) => {
    const el = trackGridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const cellWidth = rect.width / MOBILE_NAV.length;
    // Center the slider pill on pointer, clamped cleanly within [0, 400]% of a cell width
    const relX = clientX - rect.left - cellWidth / 2;
    const maxOffset = rect.width - cellWidth;
    const clampedX = Math.max(0, Math.min(maxOffset, relX));
    const pct = (clampedX / cellWidth) * 100;
    const idx = Math.max(0, Math.min(MOBILE_NAV.length - 1, Math.round(clampedX / cellWidth)));
    return { pct, idx };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    dragRef.current = {
      active: true,
      didDrag: false,
      pointerId: e.pointerId,
      startX: e.clientX,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const dx = Math.abs(e.clientX - state.startX);
    if (dx > 3) {
      state.didDrag = true;
    }
    if (state.didDrag) {
      const pos = computeDragPosition(e.clientX);
      if (pos) {
        setDragTranslatePct(pos.pct);
        setHoverIdx(pos.idx);
      }
    }
  };

  const finishDrag = (e?: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const state = dragRef.current;
    if (!state.active) return;
    if (e && state.pointerId === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    const wasDrag = state.didDrag;
    const targetIdx = hoverIdx;
    dragRef.current.active = false;
    dragRef.current.didDrag = false;
    dragRef.current.pointerId = -1;
    setDragTranslatePct(null);
    setHoverIdx(null);

    if (wasDrag) {
      justDraggedRef.current = true;
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 150);

      if (!cancelled && targetIdx !== null && MOBILE_NAV[targetIdx]) {
        const target = MOBILE_NAV[targetIdx];
        setActiveNav(target.id);
        if (target.id !== 'playlists') setSelectedPlaylistId(null);
      }
    }
  };

  const pillTranslatePct =
    dragTranslatePct !== null ? dragTranslatePct : Math.max(0, activeIdx) * 100;
  const pillVisible = dragTranslatePct !== null || activeIdx >= 0;
  const effectiveIdx = hoverIdx !== null ? hoverIdx : activeIdx;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] w-[min(430px,calc(100vw-24px))] z-40 ios-liquid-bar rounded-full p-1.5 select-none overflow-hidden touch-none"
    >
      <div
        ref={trackGridRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        onLostPointerCapture={() => finishDrag(undefined, true)}
        className="relative z-10 grid grid-cols-5 items-center touch-none cursor-grab active:cursor-grabbing"
      >
        {/* Refractive Liquid Glass gliding pill (stretches smoothly while dragging and bounces on release) */}
        <div
          aria-hidden="true"
          className={`glass-active-pill pointer-events-none absolute inset-y-0 left-0 w-1/5 rounded-full ${
            pillVisible ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transform: `translate3d(${pillTranslatePct}%, 0, 0) ${
              dragTranslatePct !== null ? 'scale(1.18, 0.88)' : 'scale(1, 1)'
            }`,
            transition:
              dragTranslatePct !== null
                ? 'none'
                : 'transform 380ms cubic-bezier(0.32, 1.46, 0.48, 1), opacity 180ms ease, background 400ms ease',
          }}
        />

        {MOBILE_NAV.map((item, idx) => {
          const Icon = item.icon;
          const active = idx === effectiveIdx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                if (justDraggedRef.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                setActiveNav(item.id);
                if (item.id !== 'playlists') setSelectedPlaylistId(null);
              }}
              aria-current={activeNav === item.id ? 'page' : undefined}
              className={`relative z-10 min-h-[48px] px-1 rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors glass-press ${
                active
                  ? 'text-[var(--text-primary)] font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] transition-transform duration-200 ${
                  active ? 'scale-110 text-[var(--text-primary)]' : ''
                }`}
              />
              <span className="truncate max-w-full leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeNav,
    currentTrack,
    isNowPlayingOpen,
    closeNowPlaying,
    settings,
    customBackgroundUrl,
    artworkObjectUrls,
  } = useMusicApp();
  const [sampledRgb, setSampledRgb] = useState<[number, number, number] | null>(null);

  const effectiveBackgroundMode =
    settings.backgroundMode ?? (settings.fullCoverBackdrop ? 'music' : 'pure');
  const hasActiveWallpaper = effectiveBackgroundMode === 'photo' && Boolean(customBackgroundUrl);
  const wallpaperDim = Math.max(0, Math.min(0.85, settings.customBackgroundDim ?? 0.35));

  const resolvedArtUrl = currentTrack
    ? (currentTrack.artworkBlobKey && artworkObjectUrls[currentTrack.artworkBlobKey]) ||
      currentTrack.artworkUrl ||
      null
    : null;

  useEffect(() => {
    setSampledRgb(null);
    if (!resolvedArtUrl || typeof Image === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 12;
        canvas.height = 12;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 12, 12);
        const data = ctx.getImageData(0, 0, 12, 12).data;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 120) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const chroma = max - min;
          const weight = 0.25 + (chroma / 255) * 2.5;
          sumR += r * weight;
          sumG += g * weight;
          sumB += b * weight;
          weightSum += weight;
        }

        if (weightSum > 0 && !cancelled) {
          setSampledRgb([
            Math.round(sumR / weightSum),
            Math.round(sumG / weightSum),
            Math.round(sumB / weightSum),
          ]);
        }
      } catch {
        // Cross-origin canvas read blocked; deterministic track metadata palette applies automatically
      }
    };

    img.src = resolvedArtUrl;
    return () => {
      cancelled = true;
    };
  }, [resolvedArtUrl]);

  const trackTheme = useMemo(() => {
    if (!currentTrack || effectiveBackgroundMode !== 'music') return null;
    const seed = `${currentTrack.title} - ${currentTrack.artist || ''} - ${currentTrack.album || ''}`;
    return buildTrackThemePalette(seed, settings.theme === 'dark', sampledRgb);
  }, [currentTrack, effectiveBackgroundMode, settings.theme, sampledRgb]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const rootStyle = root.style;

    if (hasActiveWallpaper) {
      root.setAttribute('data-has-wallpaper', 'true');
    } else {
      root.removeAttribute('data-has-wallpaper');
    }

    const entries: Array<[string, string]> = trackTheme
      ? [
          ['--bg-base', trackTheme.bgBase],
          ['--bg-raised', trackTheme.bgRaised],
          ['--bg-elevated', trackTheme.bgElevated],
          ['--glass-surface', trackTheme.surfacePrimary],
          ['--glass-surface-strong', trackTheme.surfacePanel],
          ['--glass-floating', trackTheme.surfaceElevated],
          ['--glass-active-pill', trackTheme.surfacePill],
          ['--glass-fallback', trackTheme.surfacePrimary],
          ['--glass-border', trackTheme.borderColor],
          ['--glass-border-top', trackTheme.borderTopColor],
          ['--accent', trackTheme.accent],
          ['--accent-fg', trackTheme.accentFg],
          ['--accent-strong', trackTheme.accentStrong],
          ['--accent-soft', trackTheme.accentSoft],
          ['--track-theme-primary', trackTheme.themePrimary],
          ['--track-theme-soft', trackTheme.themeSoft],
          ['--track-theme-secondary-soft', trackTheme.themeSecondarySoft],
        ]
      : [];

    const keys = [
      '--bg-base',
      '--bg-raised',
      '--bg-elevated',
      '--glass-surface',
      '--glass-surface-strong',
      '--glass-floating',
      '--glass-active-pill',
      '--glass-fallback',
      '--glass-border',
      '--glass-border-top',
      '--accent',
      '--accent-fg',
      '--accent-strong',
      '--accent-soft',
      '--track-theme-primary',
      '--track-theme-soft',
      '--track-theme-secondary-soft',
    ];

    if (entries.length > 0) {
      for (const [k, v] of entries) {
        rootStyle.setProperty(k, v);
      }
    } else {
      for (const k of keys) {
        rootStyle.removeProperty(k);
      }
    }

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const nextColor =
        trackTheme?.bgBase || (settings.theme === 'dark' ? '#000000' : '#ffffff');
      meta.setAttribute('content', nextColor);
    }

    return () => {
      root.removeAttribute('data-has-wallpaper');
      for (const k of keys) {
        rootStyle.removeProperty(k);
      }
    };
  }, [trackTheme, settings.theme, hasActiveWallpaper]);

  return (
    <div className="relative h-[100dvh] w-full flex overflow-hidden transition-colors duration-500">
      {hasActiveWallpaper && customBackgroundUrl && (
        <>
          <img
            src={customBackgroundUrl}
            alt=""
            aria-hidden="true"
            data-testid="custom-wallpaper-bg"
            className="fixed inset-0 z-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="fixed inset-0 z-0 pointer-events-none transition-colors duration-300"
            style={{
              backgroundColor:
                settings.theme === 'dark'
                  ? `rgba(0, 0, 0, ${wallpaperDim})`
                  : `rgba(255, 255, 255, ${wallpaperDim})`,
            }}
          />
        </>
      )}
      <div className="vespera-ambient-bg" data-testid="pure-music-color-bg" />

      <DesktopSidebar />

      <div className="relative z-10 flex-1 min-w-0 flex flex-col h-full">
        <TopBar />

        <main
          className={`app-workspace-shell ${isNowPlayingOpen ? 'is-sheet-open' : ''} flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-[4.5rem] sm:pt-20 animate-enter-main ${
            currentTrack
              ? 'pb-[calc(env(safe-area-inset-bottom,0px)+170px)] lg:pb-28'
              : 'pb-[calc(env(safe-area-inset-bottom,0px)+92px)] lg:pb-8'
          }`}
        >
          <div key={activeNav} className="max-w-[1200px] w-full mx-auto animate-view-enter">
            {children}
          </div>
        </main>

        {currentTrack && (
          <div className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] w-[min(460px,calc(100vw-24px))] z-30 lg:absolute lg:left-6 lg:right-6 lg:bottom-4 lg:translate-x-0 lg:w-auto">
            <div className="lg:max-w-[1200px] lg:mx-auto">
              <MiniPlayer />
            </div>
          </div>
        )}
      </div>

      <QueueDrawer />
      <MobileBottomNavigation />
      <ErrorBoundary fallbackTitle="Now Playing could not be rendered" onReset={closeNowPlaying}>
        <NowPlayingView />
      </ErrorBoundary>
      <FileImportDialog />
      <ArtworkDetailModal />
      <ToastSystem />
    </div>
  );
};
