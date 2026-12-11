import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Heart,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import type { Playlist, Track } from '../types/music';
import { formatDuration, getSourceLabel, getTrackAvailability } from '../utils/format';
import { Artwork } from './Artwork';

export const ApplePlayIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M8.2 5.45c0-.96 1.05-1.55 1.88-1.05l10.28 6.55c.78.5.78 1.6 0 2.1l-10.28 6.55c-.83.5-1.88-.09-1.88-1.05V5.45Z" />
  </svg>
);

export const ApplePauseIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <rect x="6.4" y="4.8" width="4.1" height="14.4" rx="1.5" />
    <rect x="13.5" y="4.8" width="4.1" height="14.4" rx="1.5" />
  </svg>
);

export const AppleSkipBackIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12.2 6.65c0-.8-.88-1.28-1.56-.84l-6.98 4.45c-.62.4-.62 1.28 0 1.68l6.98 4.45c.68.44 1.56-.04 1.56-.84V6.65Zm8.3 0c0-.8-.88-1.28-1.56-.84l-6.98 4.45c-.62.4-.62 1.28 0 1.68l6.98 4.45c.68.44 1.56-.04 1.56-.84V6.65Z" />
  </svg>
);

export const AppleSkipForwardIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M11.8 6.65c0-.8.88-1.28 1.56-.84l6.98 4.45c.62.4.62 1.28 0 1.68l-6.98 4.45c-.68.44-1.56-.04-1.56-.84V6.65Zm-8.3 0c0-.8.88-1.28 1.56-.84l6.98 4.45c.62.4.62 1.28 0 1.68l-6.98 4.45c-.68.44-1.56-.04-1.56-.84V6.65Z" />
  </svg>
);

export const ProgressSlider: React.FC<{
  currentTime: number;
  duration: number;
  bufferedPercent?: number;
  disabled?: boolean;
  onSeek: (seconds: number) => void;
  compact?: boolean;
  variant?: 'inline' | 'apple';
}> = ({
  currentTime,
  duration,
  bufferedPercent = 0,
  disabled = false,
  onSeek,
  compact = false,
  variant = 'inline',
}) => {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const pointerIdRef = React.useRef<number>(-1);
  const startXRef = React.useRef<number>(0);
  const lastSeekSentAtRef = React.useRef<number>(0);
  const scrubRef = React.useRef<number | null>(null);

  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [isPressed, setIsPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const effectiveDuration = duration > 0 ? duration : 0;
  const isInteractive = !disabled && effectiveDuration > 0;
  const displayTime = scrubValue !== null ? scrubValue : currentTime;
  const pct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (displayTime / effectiveDuration) * 100))
      : 0;
  const clampedBuffered = Math.min(100, Math.max(pct, bufferedPercent));

  const computeTimeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el || effectiveDuration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * effectiveDuration;
  };

  const commitSeekLive = (time: number, force = false) => {
    const now = performance.now();
    if (force || now - lastSeekSentAtRef.current >= 85) {
      lastSeekSentAtRef.current = now;
      onSeek(time);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    setIsPressed(true);
    setIsDragging(true);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }

    const nextTime = computeTimeFromClientX(e.clientX);
    scrubRef.current = nextTime;
    setScrubValue(nextTime);
    commitSeekLive(nextTime, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed || pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const nextTime = computeTimeFromClientX(e.clientX);
    scrubRef.current = nextTime;
    setScrubValue(nextTime);
    commitSeekLive(nextTime, false);
  };

  const finishInteraction = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed) return;
    if (e && pointerIdRef.current === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    const finalTime = scrubRef.current;
    pointerIdRef.current = -1;
    scrubRef.current = null;
    setIsPressed(false);
    setIsDragging(false);
    setScrubValue(null);
    if (finalTime !== null) {
      onSeek(finalTime);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 5;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -5;
    else if (e.key === 'PageUp') delta = 15;
    else if (e.key === 'PageDown') delta = -15;
    else if (e.key === 'Home') {
      e.preventDefault();
      onSeek(0);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      onSeek(effectiveDuration);
      return;
    }

    if (delta !== 0) {
      e.preventDefault();
      onSeek(Math.min(effectiveDuration, Math.max(0, displayTime + delta)));
    }
  };

  const sliderTrack = (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={isInteractive ? 0 : -1}
      aria-label="Seek audio position"
      aria-valuemin={0}
      aria-valuemax={Math.round(effectiveDuration)}
      aria-valuenow={Math.round(displayTime)}
      aria-valuetext={`${formatDuration(displayTime)} of ${formatDuration(effectiveDuration)}`}
      aria-disabled={!isInteractive}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={finishInteraction}
      onLostPointerCapture={() => finishInteraction()}
      onKeyDown={handleKeyDown}
      className={`relative flex-1 w-full flex items-center h-7 touch-none group/seek ${
        isInteractive ? 'cursor-pointer' : 'cursor-default opacity-60'
      }`}
    >
      <div
        style={{
          transition:
            'height 260ms cubic-bezier(0.22, 1.28, 0.36, 1), background-color 220ms ease, box-shadow 220ms ease',
        }}
        className={`relative w-full rounded-full overflow-hidden ${
          isPressed
            ? 'h-3 bg-[var(--text-primary)]/18'
            : variant === 'apple'
              ? 'h-1.5 bg-[var(--text-primary)]/16'
              : 'h-1.5 bg-[var(--glass-border)]'
        }`}
      >
        {clampedBuffered > 0 && (
          <div
            className="absolute inset-y-0 left-0 bg-[var(--text-muted)]/30 rounded-full pointer-events-none"
            style={{ width: `${clampedBuffered}%` }}
          />
        )}
        <div
          className="relative h-full rounded-full pointer-events-none bg-[var(--text-primary)]"
          style={{
            width: `${pct}%`,
            transition: isPressed ? 'background-color 180ms ease' : 'width 100ms linear',
          }}
        />
      </div>

      {isInteractive && (
        <div
          aria-hidden="true"
          style={{
            left: `${pct}%`,
            transition: isPressed
              ? 'transform 260ms cubic-bezier(0.22, 1.28, 0.36, 1), width 240ms cubic-bezier(0.22, 1.28, 0.36, 1), height 240ms cubic-bezier(0.22, 1.28, 0.36, 1), background-color 200ms ease, box-shadow 220ms ease, opacity 180ms ease'
              : 'transform 280ms cubic-bezier(0.22, 1.2, 0.36, 1), width 240ms ease, height 240ms ease, opacity 180ms ease',
          }}
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full ${
            isDragging
              ? 'w-7 h-5 opacity-100 bg-white/95 border border-white shadow-lg scale-105'
              : isPressed
                ? 'w-6 h-6 opacity-100 bg-white/95 border border-white shadow-md'
                : variant === 'apple'
                  ? 'w-2.5 h-2.5 opacity-0 group-hover/seek:opacity-100 group-focus-within/seek:opacity-100 bg-[var(--text-primary)] shadow'
                  : 'w-3 h-3 opacity-0 group-hover/seek:opacity-100 group-focus-within/seek:opacity-100 bg-[var(--text-primary)] border border-[var(--bg-base)] shadow'
          }`}
        />
      )}
    </div>
  );

  if (variant === 'apple') {
    const remaining = Math.max(0, effectiveDuration - displayTime);
    return (
      <div data-no-drag className="w-full flex flex-col gap-0.5 select-none">
        {sliderTrack}
        {!compact && (
          <div className="flex items-center justify-between text-[11px] font-medium font-mono-tabular text-[var(--text-secondary)]">
            <span>{formatDuration(displayTime)}</span>
            <span>{effectiveDuration > 0 ? `-${formatDuration(remaining)}` : '--:--'}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div data-no-drag className="w-full flex items-center gap-2.5 select-none">
      {!compact && (
        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] w-10 text-right shrink-0">
          {formatDuration(displayTime)}
        </span>
      )}
      {sliderTrack}
      {!compact && (
        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)] w-10 shrink-0">
          {formatDuration(effectiveDuration > 0 ? effectiveDuration : null)}
        </span>
      )}
    </div>
  );
};

export const GlassVolumeSlider: React.FC<{
  value: number;
  isMuted: boolean;
  onChange: (value: number) => void;
  widthClass?: string;
  ariaLabel?: string;
}> = ({
  value,
  isMuted,
  onChange,
  widthClass = 'w-24',
  ariaLabel = 'Playback volume',
}) => {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const pointerIdRef = React.useRef<number>(-1);
  const [isPressed, setIsPressed] = useState(false);

  const effectiveValue = isMuted ? 0 : Math.max(0, Math.min(1, value));
  const pct = Math.round(effectiveValue * 100);

  const computeValFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return effectiveValue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return effectiveValue;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(ratio * 100) / 100;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    setIsPressed(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    onChange(computeValFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed || pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    onChange(computeValFromClientX(e.clientX));
  };

  const finishInteraction = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed) return;
    if (e && pointerIdRef.current === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    pointerIdRef.current = -1;
    setIsPressed(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = effectiveValue + 0.05;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = effectiveValue - 0.05;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 1;
    if (next !== null) {
      e.preventDefault();
      onChange(Math.max(0, Math.min(1, Math.round(next * 100) / 100)));
    }
  };

  return (
    <div
      ref={trackRef}
      data-no-drag
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${pct}%`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={finishInteraction}
      onLostPointerCapture={() => finishInteraction()}
      onKeyDown={handleKeyDown}
      className={`relative ${widthClass} h-7 flex items-center cursor-pointer touch-none select-none group/vol`}
    >
      <div
        className={`relative w-full rounded-full overflow-hidden transition-[height,background-color] duration-200 ${
          isPressed ? 'h-2.5 bg-[var(--glass-border)]' : 'h-1.5 bg-[var(--glass-border)]'
        }`}
      >
        <div
          className="h-full rounded-full bg-[var(--text-primary)] pointer-events-none"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        aria-hidden="true"
        style={{ left: `${pct}%` }}
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-[width,height,opacity,transform] duration-200 ${
          isPressed
            ? 'w-5 h-4 opacity-100 bg-[var(--accent)] border-2 border-[var(--bg-base)] shadow-md scale-105'
            : 'w-3 h-3 opacity-0 group-hover/vol:opacity-100 group-focus-within/vol:opacity-100 bg-[var(--text-primary)] border border-[var(--bg-base)] shadow'
        }`}
      />
    </div>
  );
};

export const PlaybackControls: React.FC<{ size?: 'compact' | 'large' }> = React.memo(
  ({ size = 'compact' }) => {
  const {
    playback,
    currentTrack,
    isOnline,
    togglePlayback,
    playPrevious,
    playNext,
    setShuffle,
    cycleRepeat,
  } = useMusicApp();

  const hasTrack = Boolean(currentTrack);
  const canSkipNext =
    hasTrack && (playback.queueTrackIds.length > 1 || playback.repeatMode === 'all' || isOnline);
  const isLarge = size === 'large';

  const skipBtnClass = isLarge
    ? 'w-[54px] h-[54px] rounded-full am-liquid-glass-btn flex items-center justify-center disabled:opacity-35 shrink-0'
    : 'w-10 h-10 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center glass-press disabled:opacity-35 shrink-0';

  const utilityBtnBase = isLarge
    ? 'w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 disabled:opacity-35 shrink-0'
    : 'w-9 h-9 rounded-full flex items-center justify-center glass-press disabled:opacity-35 shrink-0';

  return (
    <div className={`flex items-center justify-center ${isLarge ? 'gap-3.5 sm:gap-5' : 'gap-2 sm:gap-3'}`}>
      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => setShuffle(!playback.shuffle)}
        aria-label={playback.shuffle ? 'Disable shuffle' : 'Enable shuffle'}
        aria-pressed={playback.shuffle}
        title={hasTrack ? 'Toggle shuffle' : 'Select a track first'}
        className={`${utilityBtnBase} ${
          playback.shuffle
            ? 'am-liquid-glass-chip text-[var(--accent)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90'
        }`}
      >
        <Shuffle className={isLarge ? 'w-[18px] h-[18px]' : 'w-4 h-4'} />
      </button>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => void playPrevious()}
        aria-label="Previous track"
        title={hasTrack ? 'Restart or previous track' : 'No track loaded'}
        className={skipBtnClass}
      >
        <AppleSkipBackIcon className={isLarge ? 'w-6 h-6 -translate-x-[1px]' : 'w-4 h-4'} />
      </button>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={() => void togglePlayback()}
        aria-label={playback.isPlaying ? 'Pause' : 'Play'}
        className={`${
          isLarge ? 'w-[74px] h-[74px]' : 'w-11 h-11'
        } rounded-full am-liquid-glass-orb flex items-center justify-center disabled:opacity-35 shrink-0`}
      >
        {playback.isBuffering ? (
          <Loader2
            key="buffering"
            className={`${isLarge ? 'w-7 h-7' : 'w-5 h-5'} animate-spin`}
          />
        ) : playback.isPlaying ? (
          <ApplePauseIcon
            key="pause"
            className={`${isLarge ? 'w-8 h-8' : 'w-5 h-5'} am-icon-morph`}
          />
        ) : (
          <ApplePlayIcon
            key="play"
            className={`${isLarge ? 'w-8 h-8' : 'w-5 h-5'} am-icon-morph`}
          />
        )}
      </button>

      <button
        type="button"
        disabled={!canSkipNext}
        onClick={() => void playNext()}
        aria-label="Next track"
        title={
          canSkipNext
            ? 'Next track'
            : 'Add another track to your queue to skip forward'
        }
        className={skipBtnClass}
      >
        <AppleSkipForwardIcon className={isLarge ? 'w-6 h-6 translate-x-[1px]' : 'w-4 h-4'} />
      </button>

      <button
        type="button"
        disabled={!hasTrack}
        onClick={cycleRepeat}
        aria-label={`Repeat mode: ${playback.repeatMode}`}
        title={hasTrack ? `Repeat: ${playback.repeatMode}` : 'Select a track first'}
        className={`${utilityBtnBase} ${
          playback.repeatMode !== 'off'
            ? 'am-liquid-glass-chip text-[var(--accent)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90'
        }`}
      >
        {playback.repeatMode === 'one' ? (
          <Repeat1 className={isLarge ? 'w-[18px] h-[18px]' : 'w-4 h-4'} />
        ) : (
          <Repeat className={isLarge ? 'w-[18px] h-[18px]' : 'w-4 h-4'} />
        )}
      </button>
    </div>
  );
});

export const DownloadButton: React.FC<{ track: Track }> = ({ track }) => {
  const { downloadsMap, saveTrackOffline, cancelTrackDownload, isOnline } = useMusicApp();
  const dl = downloadsMap[track.id];

  if (track.source === 'spotify') {
    return (
      <a
        href={track.externalUrl || 'https://open.spotify.com'}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${track.title} in Spotify`}
        title="Offline listening is available in the official Spotify app"
        className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        <span>Open in Spotify</span>
      </a>
    );
  }

  if (track.isOfflineAvailable && track.localBlobKey) {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
        title="Verified in browser offline storage"
      >
        <Check className="w-3.5 h-3.5" />
        <span>Offline</span>
      </span>
    );
  }

  if (dl && (dl.status === 'downloading' || dl.status === 'verifying' || dl.status === 'queued')) {
    const pct =
      dl.totalBytes && dl.totalBytes > 0
        ? Math.round((dl.bytesReceived / dl.totalBytes) * 100)
        : null;
    return (
      <button
        type="button"
        onClick={() => cancelTrackDownload(track.id)}
        aria-label={`Cancel download for ${track.title}`}
        className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span className="font-mono-tabular">{pct !== null ? `${pct}%` : 'Saving...'}</span>
        <X className="w-3.5 h-3.5" />
      </button>
    );
  }

  if (dl && dl.status === 'failed') {
    return (
      <button
        type="button"
        disabled={!isOnline}
        onClick={() => void saveTrackOffline(track)}
        aria-label={`Retry download for ${track.title}`}
        title={dl.error ?? 'Download failed'}
        className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Retry</span>
      </button>
    );
  }

  if (track.remoteUrl) {
    return (
      <button
        type="button"
        disabled={!isOnline}
        onClick={() => void saveTrackOffline(track)}
        aria-label={`Save ${track.title} offline`}
        title={isOnline ? 'Save audio offline to browser storage' : 'Offline — connect to download'}
        className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 glass-press"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Save offline</span>
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
      <AlertTriangle className="w-3.5 h-3.5" />
      <span>Unavailable</span>
    </span>
  );
};

export const TrackRow: React.FC<{
  track: Track;
  index?: number;
  queueContextIds?: string[];
  onRemoveFromContext?: () => void;
  removeLabel?: string;
}> = React.memo(({ track, index, queueContextIds, onRemoveFromContext, removeLabel = 'Remove' }) => {
  const {
    playback,
    playTrack,
    togglePlayback,
    toggleFavorite,
    addToQueue,
    playlists,
    addTrackToPlaylist,
    deleteTrack,
    isOnline,
    spotifyStatus,
  } = useMusicApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const swipeRef = useRef<{
    active: boolean;
    startX: number;
    currentX: number;
    didSwipe: boolean;
  }>({ active: false, startX: 0, currentX: 0, didSwipe: false });

  const isCurrent = playback.currentTrackId === track.id;
  const isPlayingCurrent = isCurrent && playback.isPlaying;
  const availability = getTrackAvailability(track, isOnline, spotifyStatus.canStreamInBrowser);
  const canPlay =
    availability === 'offline_ready' ||
    availability === 'online_stream' ||
    availability === 'spotify_stream';

  const handlePlayClick = () => {
    if (!canPlay) return;
    if (isCurrent) {
      void togglePlayback();
    } else {
      const ctxQueue = queueContextIds ?? [track.id];
      const idx = index !== undefined ? index : ctxQueue.indexOf(track.id);
      void playTrack(track, ctxQueue, idx >= 0 ? idx : 0);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (
      e.target instanceof Element &&
      e.target.closest('button, [role="button"], a, input, [data-no-swipe]')
    ) {
      return;
    }
    swipeRef.current = {
      active: true,
      startX: e.clientX,
      currentX: 0,
      didSwipe: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s.active) return;
    const dx = e.clientX - s.startX;
    if (Math.abs(dx) > 10) {
      s.didSwipe = true;
      s.currentX = Math.max(-100, Math.min(100, dx));
      const el = e.currentTarget;
      if (el) {
        el.style.transform = `translate3d(${s.currentX}px, 0, 0)`;
        el.style.transition = 'none';
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s.active) return;
    s.active = false;
    const el = e.currentTarget;
    if (el) {
      el.style.transition = 'transform 360ms cubic-bezier(0.32, 1.48, 0.46, 1)';
      el.style.transform = '';
    }
    if (s.didSwipe && Math.abs(s.currentX) > 55) {
      addToQueue(track, false);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (!s.active) return;
    s.active = false;
    const el = e.currentTarget;
    if (el) {
      el.style.transition = 'transform 360ms cubic-bezier(0.32, 1.48, 0.46, 1)';
      el.style.transform = '';
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-[16px] ios-row-spring touch-pan-y ${
        isCurrent
          ? 'bg-[var(--accent-soft)] border border-[var(--accent)]/25'
          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
      }`}
    >
      <div className="relative shrink-0">
        <Artwork track={track} alt={`${track.title} artwork`} sizeClass="w-11 h-11" radiusClass="rounded-[12px]" />
        <button
          type="button"
          disabled={!canPlay}
          onClick={handlePlayClick}
          aria-label={
            !canPlay
              ? `${track.title} is unavailable to play here`
              : isPlayingCurrent
                ? `Pause ${track.title}`
                : `Play ${track.title}`
          }
          className={`absolute inset-0 rounded-[12px] flex items-center justify-center transition-opacity ${
            canPlay
              ? isCurrent
                ? 'bg-black/45 text-white opacity-100'
                : 'bg-black/50 text-white opacity-0 group-hover:opacity-100 focus:opacity-100'
              : 'opacity-0 cursor-not-allowed'
          }`}
        >
          {isPlayingCurrent ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-[1px]" />}
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={handlePlayClick}
          disabled={!canPlay}
          className="text-left w-full block disabled:cursor-default"
        >
          <p
            className={`text-sm font-medium truncate ${
              isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {track.title}
          </p>
          <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex items-center gap-1.5">
            <span className="truncate">{track.artist ?? 'Unknown Artist'}</span>
            {track.album && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate hidden sm:inline">{track.album}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{getSourceLabel(track.source, track.isPreview)}</span>
          </p>
        </button>
      </div>

      <div className="hidden md:flex items-center gap-2 shrink-0">
        <DownloadButton track={track} />
      </div>

      <button
        type="button"
        onClick={() => void toggleFavorite(track.id)}
        aria-label={track.isFavorite ? `Remove ${track.title} from favorites` : `Favorite ${track.title}`}
        aria-pressed={track.isFavorite}
        className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full glass-press ${
          track.isFavorite ? 'text-rose-400' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Heart className={`w-4 h-4 ${track.isFavorite ? 'fill-current' : ''}`} />
      </button>

      <span className="font-mono-tabular text-xs text-[var(--text-muted)] w-11 text-right hidden sm:inline shrink-0">
        {formatDuration(track.durationSeconds)}
      </span>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={`More actions for ${track.title}`}
          aria-expanded={menuOpen}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {menuOpen && <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />}
        <div
          aria-hidden={!menuOpen}
          className={`vespera-popover-menu absolute right-0 top-11 z-50 w-56 rounded-[22px] p-1.5 flex flex-col gap-0.5 text-left ${
            menuOpen ? 'is-open' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => {
              addToQueue(track, true);
              setMenuOpen(false);
            }}
            className="w-full min-h-[40px] px-3 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
          >
            <ListPlus className="w-4 h-4" />
            <span>Play next</span>
          </button>
          <button
            type="button"
            onClick={() => {
              addToQueue(track, false);
              setMenuOpen(false);
            }}
            className="w-full min-h-[40px] px-3 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
          >
            <ListPlus className="w-4 h-4" />
            <span>Add to queue</span>
          </button>
          {playlists.length > 0 && (
            <div className="border-t border-[var(--glass-border)] my-1 pt-1">
              <p className="px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                Add to playlist
              </p>
              <div className="max-h-36 overflow-y-auto">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      void addTrackToPlaylist(pl.id, track.id);
                      setMenuOpen(false);
                    }}
                    className="w-full min-h-[36px] px-3 rounded-full text-xs text-[var(--text-primary)] hover:bg-[var(--accent-soft)] truncate text-left"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {track.externalUrl && (
            <a
              href={track.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="w-full min-h-[40px] px-3 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{track.source === 'spotify' ? 'Open in Spotify' : 'Open on YouTube Music'}</span>
            </a>
          )}
          {onRemoveFromContext && (
            <button
              type="button"
              onClick={() => {
                onRemoveFromContext();
                setMenuOpen(false);
              }}
              className="w-full min-h-[40px] px-3 rounded-full text-xs font-medium text-amber-500 dark:text-amber-300 hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
            >
              <X className="w-4 h-4" />
              <span>{removeLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void deleteTrack(track);
              setMenuOpen(false);
            }}
            className="w-full min-h-[40px] px-3 rounded-full text-xs font-medium text-rose-500 dark:text-rose-400 hover:bg-rose-500/15 flex items-center gap-2.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete from library</span>
          </button>
        </div>
      </div>
    </div>
  );
});

export const TrackCard: React.FC<{
  track: Track;
  queueContextIds?: string[];
  index?: number;
}> = React.memo(({ track, queueContextIds, index }) => {
  const { playback, playTrack, togglePlayback, isOnline, spotifyStatus } = useMusicApp();
  const isCurrent = playback.currentTrackId === track.id;
  const isPlayingCurrent = isCurrent && playback.isPlaying;
  const availability = getTrackAvailability(track, isOnline, spotifyStatus.canStreamInBrowser);
  const canPlay =
    availability === 'offline_ready' ||
    availability === 'online_stream' ||
    availability === 'spotify_stream';

  const handlePress = () => {
    if (!canPlay) return;
    if (isCurrent) {
      void togglePlayback();
    } else {
      const ctx = queueContextIds ?? [track.id];
      const idx = index ?? ctx.indexOf(track.id);
      void playTrack(track, ctx, idx >= 0 ? idx : 0);
    }
  };

  return (
    <div className="glass-surface ios-spring-card rounded-[20px] p-3.5 flex flex-col gap-3 animate-card-settle group">
      <div className="relative aspect-square w-full">
        <button
          type="button"
          disabled={!canPlay}
          onClick={handlePress}
          aria-label={isPlayingCurrent ? `Pause ${track.title}` : `Play ${track.title}`}
          className="w-full h-full block rounded-[14px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-default"
        >
          <Artwork
            track={track}
            alt={`${track.title} cover`}
            sizeClass="w-full h-full"
            radiusClass="rounded-[14px]"
          />
        </button>
        {canPlay && (
          <button
            type="button"
            onClick={handlePress}
            aria-label={isPlayingCurrent ? `Pause ${track.title}` : `Play ${track.title}`}
            className={`absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full flex items-center justify-center shadow-lg glass-press ${
              isCurrent
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'bg-[#080A0F]/85 text-white border border-white/20 hover:scale-105'
            }`}
          >
            {isPlayingCurrent ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-[1px]" />}
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={!canPlay}
        onClick={handlePress}
        className="text-left min-w-0 disabled:cursor-default"
      >
        <p className="text-sm font-semibold truncate text-[var(--text-primary)]">{track.title}</p>
        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
          {track.artist ?? 'Unknown Artist'} ·{' '}
          {track.isOfflineAvailable ? 'Offline' : getSourceLabel(track.source, track.isPreview)}
        </p>
      </button>
    </div>
  );
});

export const PlaylistCard: React.FC<{
  playlist: Playlist;
  onOpen: () => void;
}> = React.memo(({ playlist, onOpen }) => {
  const { tracksById, playPlaylist } = useMusicApp();
  const firstTrack = playlist.trackIds.map((id) => tracksById[id]).find(Boolean) ?? null;
  const offlineCount = playlist.trackIds.filter(
    (id) => tracksById[id]?.isOfflineAvailable
  ).length;

  return (
    <div className="glass-surface ios-spring-card rounded-[20px] p-3.5 flex flex-col gap-3 animate-card-settle group">
      <div className="relative aspect-square w-full">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open playlist ${playlist.name}`}
          className="w-full h-full block rounded-[14px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <Artwork
            track={firstTrack}
            alt={`${playlist.name} cover`}
            sizeClass="w-full h-full"
            radiusClass="rounded-[14px]"
          />
        </button>
        {playlist.trackIds.length > 0 && (
          <button
            type="button"
            onClick={() => void playPlaylist(playlist.id, 0)}
            aria-label={`Play playlist ${playlist.name}`}
            className="absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shadow-lg glass-press"
          >
            <Play className="w-4 h-4 translate-x-[1px]" />
          </button>
        )}
      </div>
      <button type="button" onClick={onOpen} className="text-left min-w-0">
        <p className="text-sm font-semibold truncate text-[var(--text-primary)]">{playlist.name}</p>
        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
          {playlist.trackIds.length} {playlist.trackIds.length === 1 ? 'track' : 'tracks'} · {offlineCount} offline
        </p>
      </button>
    </div>
  );
});
