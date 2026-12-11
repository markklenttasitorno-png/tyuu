import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronUp,
  ListMusic,
  Loader2,
  Maximize2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMusicApp, usePlaybackTime } from '../context/MusicAppContext';
import { formatDuration, getSourceLabel } from '../utils/format';
import { Artwork } from './Artwork';
import {
  ApplePauseIcon,
  ApplePlayIcon,
  AppleSkipBackIcon,
  AppleSkipForwardIcon,
  GlassVolumeSlider,
  ProgressSlider,
} from './PlayerControls';

const DesktopMiniProgressSlider: React.FC<{
  duration: number;
  bufferedPercent: number;
  onSeek: (sec: number) => void;
}> = React.memo(({ duration, bufferedPercent, onSeek }) => {
  const currentTime = usePlaybackTime();
  return (
    <ProgressSlider
      currentTime={currentTime}
      duration={duration}
      bufferedPercent={bufferedPercent}
      onSeek={onSeek}
    />
  );
});

const MobileMiniProgressHairline: React.FC<{ duration: number }> = React.memo(({ duration }) => {
  const currentTime = usePlaybackTime();
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <>
      <div className="md:hidden absolute left-5 right-5 bottom-0.5 h-[2px] rounded-full bg-[var(--glass-border)] overflow-hidden pointer-events-none">
        <div
          className="h-full bg-[var(--accent)] transition-[width] duration-150 linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <span className="sr-only">
        {formatDuration(currentTime)} of {formatDuration(duration)}
      </span>
    </>
  );
});

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    playback,
    isOnline,
    isNowPlayingOpen,
    togglePlayback,
    playPrevious,
    playNext,
    seek,
    setVolume,
    toggleMute,
    openNowPlaying,
    nowPlayingSheetRef,
    miniPlayerRef,
    isQueueOpen,
    setIsQueueOpen,
  } = useMusicApp();

  const cardRef = miniPlayerRef;
  const [hasEntered, setHasEntered] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    didDrag: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
  }>({
    active: false,
    didDrag: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
  });
  const suppressClickUntilRef = useRef<number>(0);
  const dragRafRef = useRef<number>(0);
  const pendingDragPointRef = useRef<{ x: number; y: number } | null>(null);

  const resetDragVisuals = useCallback((preserveSheetForExpand = false) => {
    if (dragRafRef.current) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = 0;
    }
    pendingDragPointRef.current = null;
    const el = cardRef.current;
    if (el) {
      el.classList.remove('is-dragging');
      el.style.transform = '';
      el.style.opacity = '';
    }
    const sheetEl = nowPlayingSheetRef.current;
    if (sheetEl && !preserveSheetForExpand) {
      void sheetEl.offsetHeight;
      sheetEl.classList.remove('is-dragging');
      sheetEl.style.transform = '';
      sheetEl.style.opacity = '';
      sheetEl.style.visibility = '';
      sheetEl.style.borderRadius = '';
      sheetEl.style.pointerEvents = '';
    }
    dragStateRef.current.active = false;
    dragStateRef.current.didDrag = false;
    dragStateRef.current.pointerId = -1;
  }, [cardRef, nowPlayingSheetRef]);

  const applyDragMove = useCallback((clientX: number, clientY: number) => {
    const state = dragStateRef.current;
    if (!state.active) return;

    const dy = clientY - state.startY;
    const dx = clientX - state.startX;

    if (!state.didDrag) {
      if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) {
        state.didDrag = true;
        cardRef.current?.classList.add('is-dragging');
        if (nowPlayingSheetRef.current) {
          nowPlayingSheetRef.current.classList.add('is-dragging');
          nowPlayingSheetRef.current.style.visibility = 'visible';
          nowPlayingSheetRef.current.style.pointerEvents = 'none';
        }
      } else {
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    state.velocityY = (clientY - state.lastY) / dt;
    state.lastY = clientY;
    state.lastTime = now;

    const viewportH = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 800;

    if (dy < 0) {
      const sheetStart = Math.max(0, viewportH - 96);
      const sheetY = Math.max(0, sheetStart + dy * 1.18);
      const progress = Math.min(1, Math.max(0, -dy / Math.max(220, viewportH * 0.48)));
      if (nowPlayingSheetRef.current) {
        nowPlayingSheetRef.current.style.visibility = 'visible';
        nowPlayingSheetRef.current.style.transform = `translate3d(0, ${sheetY}px, 0)`;
        nowPlayingSheetRef.current.style.opacity = '1';
      }
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(0, ${dy * 0.82}px, 0)`;
        cardRef.current.style.opacity = String(Math.max(0, 1 - progress * 2.2));
      }
    } else {
      const damped = Math.min(44, dy * 0.42);
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(0, ${damped}px, 0)`;
        cardRef.current.style.opacity = '1';
      }
      if (nowPlayingSheetRef.current) {
        nowPlayingSheetRef.current.style.transform = `translate3d(0, ${viewportH}px, 0)`;
        nowPlayingSheetRef.current.style.opacity = '0';
      }
    }
  }, [cardRef, nowPlayingSheetRef]);

  const scheduleDragMove = useCallback((clientX: number, clientY: number) => {
    pendingDragPointRef.current = { x: clientX, y: clientY };
    if (dragRafRef.current) return;
    dragRafRef.current = window.requestAnimationFrame(() => {
      dragRafRef.current = 0;
      const pt = pendingDragPointRef.current;
      if (pt) {
        applyDragMove(pt.x, pt.y);
      }
    });
  }, [applyDragMove]);

  const finishDrag = useCallback((clientY: number, cancelled = false) => {
    if (dragRafRef.current) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = 0;
    }
    pendingDragPointRef.current = null;
    const state = dragStateRef.current;
    if (!state.active) return;
    const dy = clientY - state.startY;
    const wasDrag = state.didDrag;
    const velocityY = state.velocityY;

    const shouldExpand = !cancelled && wasDrag && (dy < -48 || velocityY < -0.28);
    resetDragVisuals(shouldExpand);

    if (wasDrag) {
      suppressClickUntilRef.current = Date.now() + 280;
      if (shouldExpand) {
        openNowPlaying();
      }
    }
  }, [openNowPlaying, resetDragVisuals]);

  useEffect(() => {
    const onWinPointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
      scheduleDragMove(e.clientX, e.clientY);
    };
    const onWinPointerUp = (e: PointerEvent) => {
      if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
      finishDrag(e.clientY, false);
    };
    const onWinPointerCancel = (e: PointerEvent) => {
      if (!dragStateRef.current.active || dragStateRef.current.pointerId !== e.pointerId) return;
      finishDrag(e.clientY, true);
    };

    window.addEventListener('pointermove', onWinPointerMove, { passive: true });
    window.addEventListener('pointerup', onWinPointerUp);
    window.addEventListener('pointercancel', onWinPointerCancel);
    return () => {
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerUp);
      window.removeEventListener('pointercancel', onWinPointerCancel);
    };
  }, [scheduleDragMove, finishDrag]);

  const handleSeek = useCallback(
    (sec: number) => {
      void seek(sec);
    },
    [seek]
  );

  if (!currentTrack) {
    return null;
  }

  const canSkipNext =
    playback.queueTrackIds.length > 1 || playback.repeatMode === 'all' || isOnline;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (
      e.target instanceof Element &&
      e.target.closest('button[data-no-drag], [data-no-drag], [role="slider"], input, a')
    ) {
      return;
    }
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      didDrag: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
    };
  };

  const handleExpandTap = () => {
    if (Date.now() < suppressClickUntilRef.current) return;
    openNowPlaying();
  };

  const handleExpandKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openNowPlaying();
    }
  };

  return (
    <div
      ref={cardRef}
      role="region"
      aria-label="Mini audio player"
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onAnimationEnd={() => setHasEntered(true)}
      onPointerDown={handlePointerDown}
      className={`mini-player-drag ${hasEntered ? '' : 'animate-enter-player'} ${
        isNowPlayingOpen ? 'is-hidden-behind-sheet' : ''
      } ios-liquid-bar relative overflow-hidden rounded-[24px] lg:rounded-[22px] px-3 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-3 touch-none select-none cursor-grab active:cursor-grabbing`}
    >
      {/* Subtle drag handle hint on mobile */}
      <div
        aria-hidden="true"
        className="lg:hidden absolute top-1 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-full bg-[var(--text-primary)]/20 pointer-events-none"
      />

      {/* Left: Artwork + Track Info (tap or drag up expands Now Playing) */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 lg:flex-initial lg:w-[280px] touch-none">
        <div
          role="button"
          tabIndex={0}
          onClick={handleExpandTap}
          onKeyDown={handleExpandKeyDown}
          aria-label={`Expand Now Playing for ${currentTrack.title}`}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left rounded-[14px] py-0.5 touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <Artwork
            track={currentTrack}
            alt={`${currentTrack.title} artwork`}
            sizeClass="w-11 h-11 sm:w-12 sm:h-12"
            radiusClass="rounded-[13px]"
          />
          <div className="min-w-0 flex-1 pointer-events-none">
            <p className="text-sm font-semibold truncate text-[var(--text-primary)] leading-tight">
              {currentTrack.title}
            </p>
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex items-center gap-1.5">
              {playback.playbackError ? (
                <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 truncate">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span className="truncate">{playback.playbackError}</span>
                </span>
              ) : playback.needsUserGesture && !playback.isPlaying ? (
                <span className="text-[var(--accent)] truncate">Tap play to start</span>
              ) : (
                <>
                  <span className="truncate">{currentTrack.artist ?? 'Unknown Artist'}</span>
                  <span className="hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline shrink-0 text-[var(--text-muted)]">
                    {getSourceLabel(currentTrack.source, currentTrack.isPreview)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Center: Transport + Progress on tablet/desktop */}
      <div className="hidden md:flex flex-col items-center gap-1 flex-1 max-w-xl min-w-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-no-drag
            onClick={() => void playPrevious()}
            aria-label="Previous track"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
          >
            <AppleSkipBackIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-no-drag
            onClick={() => void togglePlayback()}
            aria-label={playback.isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full am-liquid-glass-orb flex items-center justify-center"
          >
            {playback.isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : playback.isPlaying ? (
              <ApplePauseIcon className="w-4 h-4 am-icon-morph" />
            ) : (
              <ApplePlayIcon className="w-4 h-4 am-icon-morph" />
            )}
          </button>
          <button
            type="button"
            data-no-drag
            disabled={!canSkipNext}
            onClick={() => void playNext()}
            aria-label="Next track"
            title={canSkipNext ? 'Next track' : 'Add another track to skip forward'}
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press disabled:opacity-35"
          >
            <AppleSkipForwardIcon className="w-4 h-4" />
          </button>
        </div>
        <DesktopMiniProgressSlider
          duration={playback.duration}
          bufferedPercent={playback.bufferedPercent}
          onSeek={handleSeek}
        />
      </div>

      {/* Right: Mobile quick transport + Desktop volume / queue / expand */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          data-no-drag
          onClick={() => void togglePlayback()}
          aria-label={playback.isPlaying ? 'Pause' : 'Play'}
          className="md:hidden w-11 h-11 rounded-full am-liquid-glass-orb flex items-center justify-center"
        >
          {playback.isBuffering ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : playback.isPlaying ? (
            <ApplePauseIcon className="w-4 h-4 am-icon-morph" />
          ) : (
            <ApplePlayIcon className="w-4 h-4 am-icon-morph" />
          )}
        </button>

        <button
          type="button"
          data-no-drag
          disabled={!canSkipNext}
          onClick={() => void playNext()}
          aria-label="Next track"
          title={canSkipNext ? 'Next track' : 'Add another track to skip forward'}
          className="md:hidden min-h-[42px] min-w-[42px] rounded-full am-liquid-glass-btn flex items-center justify-center disabled:opacity-35"
        >
          <AppleSkipForwardIcon className="w-4 h-4" />
        </button>

        {/* Desktop volume */}
        <div className="hidden lg:flex items-center gap-1.5 mr-1">
          <button
            type="button"
            data-no-drag
            onClick={toggleMute}
            aria-label={playback.isMuted ? 'Unmute audio' : 'Mute audio'}
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {playback.isMuted || playback.volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <GlassVolumeSlider
            value={playback.volume}
            isMuted={playback.isMuted}
            onChange={setVolume}
            widthClass="w-20"
            ariaLabel="Playback volume"
          />
        </div>

        <button
          type="button"
          data-no-drag
          onClick={() => setIsQueueOpen(!isQueueOpen)}
          aria-label={isQueueOpen ? 'Close queue' : 'Open queue'}
          aria-expanded={isQueueOpen}
          className={`hidden sm:flex min-h-[44px] min-w-[44px] rounded-full items-center justify-center glass-press ${
            isQueueOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <button
          type="button"
          data-no-drag
          onClick={handleExpandTap}
          aria-label="Open full Now Playing view"
          className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-full items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
        >
          <ChevronUp className="w-5 h-5 md:hidden" />
          <Maximize2 className="w-4 h-4 hidden md:block" />
        </button>
      </div>

      {/* Subtle mobile bottom progress hairline */}
      <MobileMiniProgressHairline duration={playback.duration} />
    </div>
  );
};
