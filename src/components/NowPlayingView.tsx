import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Minimize2,
  Minus,
  MoreHorizontal,
  Music2,
  Plus,
  RefreshCw,
  RotateCcw,
  Target,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useMusicApp, usePlaybackTime } from '../context/MusicAppContext';
import { getSourceLabel } from '../utils/format';
import {
  getActiveLyricIndex,
  getLineWordTimings,
  isInstrumentalGap,
  parseLyrics,
  type ParsedLyricLine,
  type ParsedLyricsResult,
} from '../utils/lrcParser';
import { Artwork } from './Artwork';
import { GlassVolumeSlider, PlaybackControls, ProgressSlider } from './PlayerControls';

const NowPlayingProgressDeck: React.FC<{
  duration: number;
  bufferedPercent: number;
  onSeek: (seconds: number) => void;
}> = React.memo(({ duration, bufferedPercent, onSeek }) => {
  const currentTime = usePlaybackTime();
  return (
    <ProgressSlider
      variant="apple"
      currentTime={currentTime}
      duration={duration}
      bufferedPercent={bufferedPercent}
      onSeek={onSeek}
    />
  );
});

const ActiveGlowLyricLine: React.FC<{
  line: ParsedLyricLine;
  lyricsOffset: number;
  isPlaying: boolean;
  isNowPlayingOpen: boolean;
  getLivePlaybackTime: () => number;
}> = React.memo(({ line, lyricsOffset, isPlaying, isNowPlayingOpen, getLivePlaybackTime }) => {
  const wordTimings = useMemo(() => getLineWordTimings(line), [line]);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const lastProgressRef = useRef<number[]>([]);

  const applyFrameProgress = useCallback(
    (force = false) => {
      const effectiveSec = getLivePlaybackTime() + lyricsOffset + 0.18;
      for (let i = 0; i < wordTimings.length; i++) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const seg = wordTimings[i];
        let p = 0;
        if (effectiveSec >= seg.endSec) {
          p = 1;
        } else if (effectiveSec > seg.startSec) {
          p = Math.max(
            0,
            Math.min(1, (effectiveSec - seg.startSec) / Math.max(0.06, seg.endSec - seg.startSec))
          );
        }

        const prev = lastProgressRef.current[i];
        if (!force && prev !== undefined && Math.abs(prev - p) < 0.004) {
          continue;
        }
        lastProgressRef.current[i] = p;

        const maskPct = (-14 + p * 128).toFixed(2);
        const wave = p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0;
        const glow = p <= 0 ? 0 : p >= 1 ? 0.54 : 0.76 + 0.24 * wave;

        let wordY = 1.0;
        let wordScale = 0.988;
        if (p >= 1) {
          wordY = -0.4;
          wordScale = 1.008;
        } else if (p > 0) {
          const attack = Math.min(1, p * 3);
          wordY = 1.0 - 1.4 * attack - wave * 4.4;
          wordScale = 0.988 + 0.02 * attack + wave * 0.064;
        }

        el.style.setProperty('--word-mask', `${maskPct}%`);
        el.style.setProperty('--word-glow', glow.toFixed(3));
        el.style.setProperty('--word-y', `${wordY.toFixed(2)}px`);
        el.style.setProperty('--word-scale', wordScale.toFixed(4));
      }
    },
    [getLivePlaybackTime, lyricsOffset, wordTimings]
  );

  useLayoutEffect(() => {
    lastProgressRef.current = [];
    applyFrameProgress(true);
  }, [applyFrameProgress]);

  useEffect(() => {
    if (!isPlaying || !isNowPlayingOpen) {
      applyFrameProgress(true);
      return;
    }
    let rafId = 0;
    const step = () => {
      applyFrameProgress(false);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, isNowPlayingOpen, applyFrameProgress]);

  return (
    <>
      {wordTimings.map((seg, idx) => (
        <React.Fragment key={`${seg.wordText}_${idx}`}>
          <span
            ref={(node) => {
              wordRefs.current[idx] = node;
            }}
            data-word={seg.wordText}
            className="am-glow-word"
          >
            {seg.wordText}
          </span>
          {seg.trailingSpace}
        </React.Fragment>
      ))}
    </>
  );
});

const InstrumentalDotsIndicator: React.FC = () => (
  <div
    aria-label="Instrumental interlude"
    className="flex items-center gap-2.5 py-2.5 px-1"
  >
    <span className="am-instrumental-dot" />
    <span className="am-instrumental-dot" />
    <span className="am-instrumental-dot" />
  </div>
);

interface SyncedLyricsViewProps {
  parsedLyrics: ParsedLyricsResult;
  lyricsOffset: number;
  isPlaying: boolean;
  isLyricsExpanded: boolean;
  isNowPlayingOpen: boolean;
  currentTrackId: string;
  trackDuration: number;
  lyricsScrollRef: React.RefObject<HTMLDivElement | null>;
  userScrollingUntilRef: React.MutableRefObject<number>;
  suppressClickUntilRef: React.MutableRefObject<number>;
  showResyncLyrics: boolean;
  setShowResyncLyrics: React.Dispatch<React.SetStateAction<boolean>>;
  isAligningLyrics: boolean;
  onAlignToLine: (line: ParsedLyricLine) => void;
  onCancelAlign: () => void;
  getLivePlaybackTime: () => number;
  onSeekLine: (seconds: number) => void;
}

const SyncedLyricsContent: React.FC<SyncedLyricsViewProps> = React.memo(
  ({
    parsedLyrics,
    lyricsOffset,
    isPlaying,
    isLyricsExpanded,
    isNowPlayingOpen,
    currentTrackId,
    trackDuration,
    lyricsScrollRef,
    userScrollingUntilRef,
    suppressClickUntilRef,
    showResyncLyrics,
    setShowResyncLyrics,
    isAligningLyrics,
    onAlignToLine,
    onCancelAlign,
    getLivePlaybackTime,
    onSeekLine,
  }) => {
    const currentTime = usePlaybackTime();
    const activeLyricRef = useRef<HTMLElement | null>(null);

    const activeLyricIdx = useMemo(
      () => getActiveLyricIndex(parsedLyrics.lines, currentTime, lyricsOffset),
      [parsedLyrics.lines, currentTime, lyricsOffset]
    );

    const showInstrumentalDots = useMemo(
      () =>
        isInstrumentalGap(
          parsedLyrics.lines,
          activeLyricIdx,
          currentTime + lyricsOffset + 0.18,
          trackDuration
        ),
      [parsedLyrics.lines, activeLyricIdx, currentTime, lyricsOffset, trackDuration]
    );

    const centerActiveLyric = useCallback(
      (instant = false) => {
        const container = lyricsScrollRef.current;
        const activeEl = activeLyricRef.current;
        if (!container || !activeEl) return;
        const containerRect = container.getBoundingClientRect();
        const activeRect = activeEl.getBoundingClientRect();
        if (containerRect.height <= 0) return;
        const targetTop =
          container.scrollTop +
          (activeRect.top - containerRect.top) -
          container.clientHeight / 2 +
          activeRect.height / 2;
        container.scrollTo({
          top: Math.max(0, targetTop),
          behavior: instant ? ('instant' as ScrollBehavior) : 'smooth',
        });
      },
      [lyricsScrollRef]
    );

    useEffect(() => {
      if (!isNowPlayingOpen || (activeLyricIdx < 0 && !showInstrumentalDots) || isAligningLyrics) return;
      if (Date.now() < userScrollingUntilRef.current) return;
      setShowResyncLyrics(false);
      centerActiveLyric(false);
    }, [
      isNowPlayingOpen,
      activeLyricIdx,
      showInstrumentalDots,
      isAligningLyrics,
      centerActiveLyric,
      userScrollingUntilRef,
      setShowResyncLyrics,
    ]);

    useEffect(() => {
      if (!isNowPlayingOpen) return;
      userScrollingUntilRef.current = 0;
      setShowResyncLyrics(false);
      if (activeLyricIdx < 0) return;

      const rafId = window.requestAnimationFrame(() => {
        centerActiveLyric(true);
      });
      const t1 = window.setTimeout(() => {
        if (Date.now() >= userScrollingUntilRef.current) {
          centerActiveLyric(true);
        }
      }, 150);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(t1);
      };
    }, [
      isNowPlayingOpen,
      isLyricsExpanded,
      currentTrackId,
      activeLyricIdx,
      centerActiveLyric,
      userScrollingUntilRef,
      setShowResyncLyrics,
    ]);

    return (
      <>
        <div
          className={`${
            isLyricsExpanded
              ? 'space-y-7 pt-32 pb-40 sm:pt-40 sm:pb-48'
              : 'space-y-5 pt-28 pb-36 sm:pt-36 sm:pb-44'
          }`}
        >
          {activeLyricIdx < 0 && showInstrumentalDots && !isAligningLyrics && (
            <div ref={(el) => { activeLyricRef.current = el; }}>
              <InstrumentalDotsIndicator />
            </div>
          )}

          {parsedLyrics.lines.map((line, idx) => {
            const inInstrumentalPause = showInstrumentalDots && !isAligningLyrics;
            const isActive = idx === activeLyricIdx && !inInstrumentalPause;
            const isPast =
              activeLyricIdx >= 0 &&
              (idx < activeLyricIdx || (idx === activeLyricIdx && inInstrumentalPause));
            const dist = activeLyricIdx >= 0 ? Math.abs(idx - activeLyricIdx) : 0;
            const showBreakHere = idx === activeLyricIdx && inInstrumentalPause;
            return (
              <React.Fragment key={`${line.timeSeconds ?? idx}_${idx}`}>
                <button
                  ref={(el) => {
                    if (isActive) activeLyricRef.current = el;
                  }}
                  type="button"
                  onClick={() => {
                    if (Date.now() < suppressClickUntilRef.current) return;
                    if (isAligningLyrics) {
                      onAlignToLine(line);
                      return;
                    }
                    if (line.timeSeconds !== null) {
                      const target = Math.max(0, line.timeSeconds - lyricsOffset);
                      onSeekLine(target);
                      window.requestAnimationFrame(() => centerActiveLyric(true));
                    }
                  }}
                  className={`vespera-lyric-line block w-full text-left rounded-[12px] py-1 px-1 origin-left ${
                    isLyricsExpanded
                      ? 'text-[1.85rem] sm:text-[2.55rem] md:text-[3rem] leading-[1.22] tracking-tight'
                      : 'text-[1.45rem] sm:text-[1.85rem] leading-[1.28] tracking-tight'
                  } ${
                    isAligningLyrics
                      ? 'font-bold text-[var(--text-primary)] opacity-85 hover:opacity-100 ring-1 ring-transparent hover:ring-[var(--glass-border-top)]'
                      : isActive
                        ? 'is-active font-bold text-[var(--text-primary)] opacity-100 scale-[1.03] -translate-y-0.5'
                        : isPast
                          ? 'font-bold text-[var(--text-primary)] opacity-32 scale-[0.965] -translate-y-0.5 hover:opacity-75'
                          : dist === 1
                            ? 'font-bold text-[var(--text-primary)] opacity-58 scale-[0.995] hover:opacity-85'
                            : 'font-bold text-[var(--text-primary)] opacity-34 scale-[0.975] translate-y-0.5 hover:opacity-75'
                  }`}
                >
                  {isActive && !isAligningLyrics ? (
                    <ActiveGlowLyricLine
                      line={line}
                      lyricsOffset={lyricsOffset}
                      isPlaying={isPlaying}
                      isNowPlayingOpen={isNowPlayingOpen}
                      getLivePlaybackTime={getLivePlaybackTime}
                    />
                  ) : (
                    line.text
                  )}
                </button>
                {showBreakHere && (
                  <div ref={(el) => { activeLyricRef.current = el; }}>
                    <InstrumentalDotsIndicator />
                  </div>
                )}
              </React.Fragment>
            );
          })}
          <p className="pt-4 text-[11px] font-medium text-[var(--text-muted)]">
            Synced lyrics via LRCLIB · Tap any line to jump
          </p>
        </div>

        {showResyncLyrics && activeLyricIdx >= 0 && !isAligningLyrics && (
          <button
            type="button"
            onClick={() => {
              userScrollingUntilRef.current = 0;
              setShowResyncLyrics(false);
              centerActiveLyric(false);
            }}
            className="absolute bottom-3 right-2 z-10 min-h-[36px] px-3.5 rounded-full am-liquid-glass-chip text-xs font-semibold shadow-lg"
          >
            Sync to current
          </button>
        )}
      </>
    );
  }
);

const LYRICS_OFFSET_STORAGE_KEY = 'vespera_lyrics_offset_v1';

function readTrackOffset(trackId: string | undefined): number {
  if (!trackId || typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LYRICS_OFFSET_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = map[trackId];
    return typeof val === 'number' && Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function saveTrackOffset(trackId: string | undefined, offset: number): void {
  if (!trackId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LYRICS_OFFSET_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (Math.abs(offset) < 0.01) {
      delete map[trackId];
    } else {
      map[trackId] = Math.round(offset * 10) / 10;
    }
    window.localStorage.setItem(LYRICS_OFFSET_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export const NowPlayingView: React.FC = () => {
  const {
    isNowPlayingOpen,
    closeNowPlaying,
    nowPlayingSheetRef,
    currentTrack,
    playback,
    lyricsLoadingTrackId,
    refreshLyricsForTrack,
    getLivePlaybackTime,
    seek,
    setVolume,
    toggleMute,
    toggleFavorite,
    attachTrackLyrics,
    isQueueOpen,
    setIsQueueOpen,
    downloadsMap,
    saveTrackOffline,
    cancelTrackDownload,
    isOnline,
    settings,
    customBackgroundUrl,
  } = useMusicApp();

  const sheetRef = nowPlayingSheetRef;
  const lyricsFileRef = useRef<HTMLInputElement | null>(null);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const userScrollingUntilRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);

  const [showLyrics, setShowLyrics] = useState(false);
  const [isLyricsExpanded, setIsLyricsExpanded] = useState(false);
  const [showResyncLyrics, setShowResyncLyrics] = useState(false);
  const [isAligningLyrics, setIsAligningLyrics] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [lyricsOffset, setLyricsOffset] = useState(0);

  const dragRef = useRef<{
    active: boolean;
    didDrag: boolean;
    fromLyrics: boolean;
    pointerId: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
  }>({
    active: false,
    didDrag: false,
    fromLyrics: false,
    pointerId: -1,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
  });

  useEffect(() => {
    if (!isNowPlayingOpen) {
      setIsLyricsExpanded(false);
      setMoreMenuOpen(false);
      setIsAligningLyrics(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (moreMenuOpen) {
          setMoreMenuOpen(false);
        } else if (isAligningLyrics) {
          setIsAligningLyrics(false);
        } else if (isLyricsExpanded) {
          setIsLyricsExpanded(false);
        } else {
          closeNowPlaying();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNowPlayingOpen, isLyricsExpanded, isAligningLyrics, moreMenuOpen, closeNowPlaying]);

  useEffect(() => {
    setShowResyncLyrics(false);
    setMoreMenuOpen(false);
    setIsAligningLyrics(false);
    userScrollingUntilRef.current = 0;
    setLyricsOffset(readTrackOffset(currentTrack?.id));
  }, [currentTrack?.id]);

  const parsedLyrics = useMemo(
    () => parseLyrics(currentTrack?.lyricsText),
    [currentTrack?.lyricsText]
  );

  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    if (
      el.style.transform ||
      el.style.opacity ||
      el.style.visibility ||
      el.style.borderRadius ||
      el.classList.contains('is-dragging')
    ) {
      void el.offsetHeight;
      el.classList.remove('is-dragging');
      el.style.transform = '';
      el.style.opacity = '';
      el.style.visibility = '';
      el.style.borderRadius = '';
      el.style.pointerEvents = '';
    }
  }, [isNowPlayingOpen, sheetRef]);

  const sheetDragRafRef = useRef<number>(0);
  const pendingSheetDragYRef = useRef<number | null>(null);

  const resetSheetDrag = useCallback(
    (preserveForClose = false) => {
      if (sheetDragRafRef.current) {
        window.cancelAnimationFrame(sheetDragRafRef.current);
        sheetDragRafRef.current = 0;
      }
      pendingSheetDragYRef.current = null;
      const el = sheetRef.current;
      if (el && !preserveForClose) {
        void el.offsetHeight;
        el.classList.remove('is-dragging');
        el.style.transform = '';
        el.style.opacity = '';
        el.style.visibility = '';
        el.style.borderRadius = '';
        el.style.pointerEvents = '';
      }
      dragRef.current.active = false;
      dragRef.current.didDrag = false;
      dragRef.current.fromLyrics = false;
      dragRef.current.pointerId = -1;
    },
    [sheetRef]
  );

  const applySheetDragMove = useCallback(
    (clientY: number) => {
      const state = dragRef.current;
      if (!state.active) return;
      const dy = clientY - state.startY;
      if (!state.didDrag) {
        if (state.fromLyrics) {
          const scroller = lyricsScrollRef.current;
          const atTop = !scroller || scroller.scrollTop <= 2;
          if (!atTop || dy < 0) {
            if (dy < -4) state.active = false;
            return;
          }
        }
        if (dy > 8) {
          state.didDrag = true;
          sheetRef.current?.classList.add('is-dragging');
        } else {
          return;
        }
      }

      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      state.velocityY = (clientY - state.lastY) / dt;
      state.lastY = clientY;
      state.lastTime = now;

      const clampedDy = Math.max(0, dy);
      if (sheetRef.current) {
        sheetRef.current.style.transform = `translate3d(0, ${clampedDy}px, 0)`;
        sheetRef.current.style.opacity = '1';
      }
    },
    [sheetRef]
  );

  const scheduleSheetDragMove = useCallback(
    (clientY: number) => {
      pendingSheetDragYRef.current = clientY;
      if (sheetDragRafRef.current) return;
      sheetDragRafRef.current = window.requestAnimationFrame(() => {
        sheetDragRafRef.current = 0;
        const y = pendingSheetDragYRef.current;
        if (y !== null) {
          applySheetDragMove(y);
        }
      });
    },
    [applySheetDragMove]
  );

  const finishSheetDrag = useCallback(
    (clientY: number, cancelled = false) => {
      if (sheetDragRafRef.current) {
        window.cancelAnimationFrame(sheetDragRafRef.current);
        sheetDragRafRef.current = 0;
      }
      pendingSheetDragYRef.current = null;
      const state = dragRef.current;
      if (!state.active) return;
      const dy = clientY - state.startY;
      const wasDrag = state.didDrag;
      const velocityY = state.velocityY;

      const shouldClose = !cancelled && wasDrag && (dy > 90 || velocityY > 0.4);
      resetSheetDrag(shouldClose);

      if (wasDrag) {
        suppressClickUntilRef.current = Date.now() + 260;
        if (shouldClose) {
          closeNowPlaying();
        }
      }
    },
    [closeNowPlaying, resetSheetDrag]
  );

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      scheduleSheetDragMove(e.clientY);
    };
    const onWinUp = (e: PointerEvent) => {
      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      finishSheetDrag(e.clientY, false);
    };
    const onWinCancel = (e: PointerEvent) => {
      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      finishSheetDrag(e.clientY, true);
    };
    window.addEventListener('pointermove', onWinMove, { passive: true });
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    return () => {
      if (sheetDragRafRef.current) {
        window.cancelAnimationFrame(sheetDragRafRef.current);
        sheetDragRafRef.current = 0;
      }
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
  }, [scheduleSheetDragMove, finishSheetDrag]);

  const handleSeekAndCenter = useCallback(
    (seconds: number) => {
      userScrollingUntilRef.current = 0;
      setShowResyncLyrics(false);
      void seek(seconds);
    },
    [seek]
  );

  const handleAlignToLine = useCallback(
    (line: ParsedLyricLine) => {
      if (line.timeSeconds === null || !currentTrack?.id) {
        setIsAligningLyrics(false);
        return;
      }
      const liveNow = getLivePlaybackTime();
      const computed = Math.max(
        -15,
        Math.min(15, Math.round((line.timeSeconds - liveNow - 0.18) * 10) / 10)
      );
      setLyricsOffset(computed);
      saveTrackOffset(currentTrack.id, computed);
      userScrollingUntilRef.current = 0;
      setIsAligningLyrics(false);
    },
    [currentTrack?.id, getLivePlaybackTime]
  );

  const handleCancelAlign = useCallback(() => {
    setIsAligningLyrics(false);
  }, []);

  if (!currentTrack) return null;

  const isLoadingLyrics = lyricsLoadingTrackId === currentTrack.id;
  const isActivelyPlaying = playback.isPlaying && !playback.isBuffering;
  const dl = downloadsMap[currentTrack.id];

  const adjustLyricsOffset = (delta: number) => {
    setLyricsOffset((prev) => {
      const next = Math.max(-15, Math.min(15, Math.round((prev + delta) * 10) / 10));
      saveTrackOffset(currentTrack.id, next);
      return next;
    });
    userScrollingUntilRef.current = 0;
  };

  const resetLyricsOffset = () => {
    setLyricsOffset(0);
    saveTrackOffset(currentTrack.id, 0);
    userScrollingUntilRef.current = 0;
  };

  const beginSheetDrag = (
    e: React.PointerEvent<HTMLElement>,
    options: { allowButtons?: boolean; fromLyrics?: boolean } = {}
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (
      e.target instanceof Element &&
      e.target.closest(
        options.allowButtons
          ? '[role="slider"], input, a, [data-no-drag]'
          : 'button, a, input, [role="slider"], [data-no-drag]'
      )
    ) {
      return;
    }
    dragRef.current = {
      active: true,
      didDrag: false,
      fromLyrics: Boolean(options.fromLyrics),
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocityY: 0,
    };
  };

  const handleLyricsFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentTrack) return;
    try {
      const text = await file.text();
      await attachTrackLyrics(currentTrack.id, text);
      setShowLyrics(true);
      userScrollingUntilRef.current = 0;
    } catch {
      // Error handled via context toast if invalid
    }
  };

  const toggleLyricsPanel = () => {
    userScrollingUntilRef.current = 0;
    setShowResyncLyrics(false);
    if (showLyrics) {
      setIsLyricsExpanded(false);
      setIsAligningLyrics(false);
      setShowLyrics(false);
    } else {
      setShowLyrics(true);
    }
  };

  const toggleSingMode = () => {
    userScrollingUntilRef.current = 0;
    setShowResyncLyrics(false);
    if (!showLyrics) {
      setShowLyrics(true);
      setIsLyricsExpanded(true);
    } else {
      setIsLyricsExpanded((v) => !v);
    }
  };

  const isDesktopSplitLyrics = showLyrics && !isLyricsExpanded;
  const effectiveBackgroundMode =
    settings.backgroundMode ?? (settings.fullCoverBackdrop ? 'music' : 'pure');
  const hasActiveWallpaper = effectiveBackgroundMode === 'photo' && Boolean(customBackgroundUrl);
  const wallpaperDim = Math.max(0, Math.min(0.85, settings.customBackgroundDim ?? 0.35));

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      aria-hidden={!isNowPlayingOpen}
      data-lyrics-open={showLyrics ? 'true' : 'false'}
      data-lyrics-expanded={isLyricsExpanded ? 'true' : 'false'}
      className={`now-playing-sheet fixed inset-0 z-[60] flex flex-col overflow-hidden ${
        isNowPlayingOpen ? 'is-open pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Translucent Liquid Glass Optical Aura or Custom Background Photo */}
      {!hasActiveWallpaper && (
        <div
          aria-hidden="true"
          className="now-playing-glass-backdrop pointer-events-none absolute inset-0 z-0"
        />
      )}
      {hasActiveWallpaper && customBackgroundUrl ? (
        <>
          <img
            src={customBackgroundUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-[1.03] select-none"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-colors duration-300"
            style={{
              background: showLyrics
                ? settings.theme === 'dark'
                  ? `linear-gradient(180deg, rgba(0, 0, 0, ${Math.min(0.82, wallpaperDim + 0.22)}) 0%, rgba(0, 0, 0, ${Math.min(0.92, wallpaperDim + 0.35)}) 100%)`
                  : `linear-gradient(180deg, rgba(255, 255, 255, ${Math.min(0.82, wallpaperDim + 0.22)}) 0%, rgba(255, 255, 255, ${Math.min(0.92, wallpaperDim + 0.35)}) 100%)`
                : settings.theme === 'dark'
                  ? `rgba(0, 0, 0, ${wallpaperDim})`
                  : `rgba(255, 255, 255, ${wallpaperDim})`,
            }}
          />
        </>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
            style={{
              backgroundImage:
                effectiveBackgroundMode === 'music'
                  ? 'radial-gradient(66% 54% at 18% 10%, var(--track-theme-soft, transparent) 0%, transparent 74%), radial-gradient(60% 50% at 84% 20%, var(--track-theme-secondary-soft, transparent) 0%, transparent 72%), linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, transparent 28%)'
                  : settings.theme === 'dark'
                    ? 'radial-gradient(75% 40% at 50% 0%, rgba(255, 255, 255, 0.08) 0%, transparent 70%)'
                    : 'radial-gradient(75% 40% at 50% 0%, rgba(255, 255, 255, 0.55) 0%, transparent 70%)',
            }}
          />
          {showLyrics && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                background:
                  settings.theme === 'dark'
                    ? 'linear-gradient(180deg, rgba(0, 0, 0, 0.16) 0%, rgba(0, 0, 0, 0.34) 100%)'
                    : 'linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.34) 100%)',
              }}
            />
          )}
        </>
      )}

      <input
        ref={lyricsFileRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={(e) => void handleLyricsFilePicked(e)}
        className="hidden"
        aria-hidden="true"
      />

      {moreMenuOpen && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setMoreMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`np-stretch-layer relative z-30 flex flex-col h-full w-full mx-auto pt-safe pb-safe transition-[max-width,padding,transform,opacity] duration-300 ${
          isDesktopSplitLyrics
            ? 'max-w-5xl px-5 sm:px-8 lg:px-12'
            : isLyricsExpanded
              ? 'max-w-4xl px-5 sm:px-10'
              : 'max-w-lg sm:max-w-xl px-5 sm:px-8'
        }`}
      >
        {/* Minimal Apple Music Top Grabber + Collapse / More Header */}
        <header
          onPointerDown={(e) => beginSheetDrag(e)}
          className="relative shrink-0 pt-2.5 pb-1.5 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-[var(--text-primary)]/20 mx-auto mb-2.5"
          />
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={closeNowPlaying}
              aria-label="Collapse Now Playing"
              className="w-10 h-10 rounded-full am-liquid-glass-chip flex items-center justify-center shrink-0"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            <div className="min-w-0 flex-1 text-center px-2">
              {isLyricsExpanded ? (
                <div className="inline-flex items-center gap-2.5 max-w-full">
                  <Artwork
                    track={currentTrack}
                    alt={`${currentTrack.title} cover art`}
                    sizeClass="w-8 h-8"
                    radiusClass="rounded-[8px]"
                    className="shadow-sm shrink-0"
                  />
                  <div className="min-w-0 text-left">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {currentTrack.artist ?? 'Unknown Artist'}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    Now Playing
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {getSourceLabel(currentTrack.source, currentTrack.isPreview)}
                    {currentTrack.isOfflineAvailable ? ' · Offline' : ''}
                  </p>
                </>
              )}
            </div>

            <div className="relative flex items-center gap-1.5 shrink-0">
              {isLyricsExpanded && parsedLyrics?.kind === 'synced' && (
                <div
                  role="group"
                  aria-label="Lyrics timing offset"
                  className="hidden sm:inline-flex items-center rounded-full am-liquid-glass-chip px-1 py-0.5 mr-1"
                >
                  <button
                    type="button"
                    onClick={() => adjustLyricsOffset(-0.2)}
                    aria-label="Delay lyrics by 0.2 seconds"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={resetLyricsOffset}
                    title="Reset lyrics timing offset"
                    className="px-1.5 font-mono-tabular text-[11px] text-[var(--text-primary)]"
                  >
                    {lyricsOffset > 0
                      ? `+${lyricsOffset.toFixed(1)}s`
                      : `${lyricsOffset.toFixed(1)}s`}
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustLyricsOffset(0.2)}
                    aria-label="Advance lyrics by 0.2 seconds"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-label="Track and lyrics options"
                aria-expanded={moreMenuOpen}
                className="w-10 h-10 rounded-full am-liquid-glass-chip flex items-center justify-center shrink-0"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {/* Clean Apple Music Liquid Glass Actions Popover */}
              <div
                aria-hidden={!moreMenuOpen}
                className={`vespera-popover-menu absolute right-0 top-12 z-40 w-64 rounded-[22px] p-2 flex flex-col gap-1 text-left ${
                  moreMenuOpen ? 'is-open' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    lyricsFileRef.current?.click();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>{parsedLyrics ? 'Replace .lrc / .txt lyrics' : 'Attach .lrc / .txt lyrics'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShowLyrics(true);
                    userScrollingUntilRef.current = 0;
                    void refreshLyricsForTrack(currentTrack, true);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>Refresh lyrics lookup</span>
                </button>

                {parsedLyrics?.kind === 'synced' && (
                  <div className="border-t border-black/10 dark:border-white/14 my-0.5 pt-1.5 px-2 pb-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Lyrics timing
                      </span>
                      <div className="inline-flex items-center rounded-full bg-black/[0.06] dark:bg-white/[0.1] border border-black/10 dark:border-white/16 px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => adjustLyricsOffset(-0.2)}
                          aria-label="Delay lyrics by 0.2 seconds"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={resetLyricsOffset}
                          title="Reset timing offset"
                          className="px-1.5 font-mono-tabular text-[11px] text-[var(--text-primary)]"
                        >
                          {lyricsOffset > 0
                            ? `+${lyricsOffset.toFixed(1)}s`
                            : `${lyricsOffset.toFixed(1)}s`}
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustLyricsOffset(0.2)}
                          aria-label="Advance lyrics by 0.2 seconds"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setShowLyrics(true);
                        userScrollingUntilRef.current = 0;
                        setIsAligningLyrics(true);
                      }}
                      className="w-full min-h-[36px] px-2.5 rounded-[10px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2"
                    >
                      <Target className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                      <span>Tap line to align beat</span>
                    </button>
                  </div>
                )}

                <div className="border-t border-black/10 dark:border-white/14 my-0.5 pt-1 flex flex-col gap-0.5">
                  {currentTrack.source === 'spotify' ? (
                    <a
                      href={currentTrack.externalUrl || 'https://open.spotify.com'}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMoreMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>Open in Spotify</span>
                    </a>
                  ) : currentTrack.isOfflineAvailable && currentTrack.localBlobKey ? (
                    <div className="w-full min-h-[38px] px-3 rounded-[12px] text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-2.5">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Verified offline</span>
                    </div>
                  ) : dl &&
                    (dl.status === 'downloading' ||
                      dl.status === 'verifying' ||
                      dl.status === 'queued') ? (
                    <button
                      type="button"
                      onClick={() => {
                        cancelTrackDownload(currentTrack.id);
                        setMoreMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
                    >
                      <X className="w-4 h-4 shrink-0" />
                      <span>Cancel offline download</span>
                    </button>
                  ) : dl && dl.status === 'failed' ? (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void saveTrackOffline(currentTrack);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-[var(--accent-soft)] flex items-center gap-2.5 disabled:opacity-40"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>Retry offline save</span>
                    </button>
                  ) : currentTrack.remoteUrl ? (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void saveTrackOffline(currentTrack);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5 disabled:opacity-40"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Save audio offline</span>
                    </button>
                  ) : null}

                  {currentTrack.externalUrl && currentTrack.source !== 'spotify' && (
                    <a
                      href={currentTrack.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMoreMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] flex items-center gap-2.5"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>Open source link</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Adaptive Stage: Hero Artwork OR Borderless Apple Music Lyrics */}
        <div
          className={`flex-1 min-h-0 flex flex-col ${
            isDesktopSplitLyrics
              ? 'lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-4'
              : ''
          }`}
        >
          {/* Track Identity & Artwork */}
          {!isLyricsExpanded && (
            <section
              onPointerDown={(e) => beginSheetDrag(e)}
              className={`shrink-0 touch-none select-none transition-all duration-300 ${
                showLyrics
                  ? 'py-2 lg:col-start-1 lg:row-start-1 lg:pt-4 lg:pb-1'
                  : 'flex-1 min-h-0 flex flex-col justify-center gap-5 py-2'
              }`}
            >
              {showLyrics ? (
                <div className="flex items-center lg:flex-col lg:items-start gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsLyricsExpanded(false);
                      setShowLyrics(false);
                    }}
                    aria-label="Show album artwork"
                    title="Back to album artwork"
                    className={`shrink-0 rounded-[14px] lg:rounded-[22px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--accent)] am-artwork-breathe ${
                      isActivelyPlaying ? 'is-playing' : 'is-paused'
                    }`}
                  >
                    <Artwork
                      track={currentTrack}
                      alt={`${currentTrack.title} cover art`}
                      sizeClass="w-12 h-12 lg:w-56 lg:h-56"
                      radiusClass="rounded-[14px] lg:rounded-[22px]"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-3 min-w-0 flex-1 w-full">
                    <div className="min-w-0 flex-1">
                      <h1 className="text-base lg:text-xl font-bold text-[var(--text-primary)] leading-snug truncate">
                        {currentTrack.title}
                      </h1>
                      <p className="text-xs lg:text-sm text-[var(--text-secondary)] truncate mt-0.5">
                        {currentTrack.artist ?? 'Unknown Artist'}
                        {currentTrack.album ? ` · ${currentTrack.album}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleFavorite(currentTrack.id)}
                      aria-label={
                        currentTrack.isFavorite
                          ? `Remove ${currentTrack.title} from favorites`
                          : `Favorite ${currentTrack.title}`
                      }
                      aria-pressed={currentTrack.isFavorite}
                      className={`w-10 h-10 rounded-full am-liquid-glass-chip flex items-center justify-center shrink-0 ${
                        currentTrack.isFavorite ? 'text-rose-500' : ''
                      }`}
                    >
                      <Heart
                        className={`w-[18px] h-[18px] ${currentTrack.isFavorite ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-center my-auto py-1">
                    <div
                      className={`am-artwork-breathe rounded-[22px] ${
                        isActivelyPlaying ? 'is-playing' : 'is-paused'
                      }`}
                    >
                      <Artwork
                        track={currentTrack}
                        alt={`${currentTrack.title} cover art`}
                        sizeClass="w-[min(66vw,272px)] h-[min(66vw,272px)] sm:w-[310px] sm:h-[310px]"
                        radiusClass="rounded-[22px]"
                        allowDetailModal
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="min-w-0 flex-1">
                      <h1 className="text-xl sm:text-[1.45rem] font-bold text-[var(--text-primary)] leading-tight truncate">
                        {currentTrack.title}
                      </h1>
                      <p className="text-sm sm:text-[15px] text-[var(--text-secondary)] truncate mt-0.5">
                        {currentTrack.artist ?? 'Unknown Artist'}
                        {currentTrack.album ? ` · ${currentTrack.album}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleFavorite(currentTrack.id)}
                      aria-label={
                        currentTrack.isFavorite
                          ? `Remove ${currentTrack.title} from favorites`
                          : `Favorite ${currentTrack.title}`
                      }
                      aria-pressed={currentTrack.isFavorite}
                      className={`w-10 h-10 rounded-full am-liquid-glass-chip flex items-center justify-center shrink-0 ${
                        currentTrack.isFavorite ? 'text-rose-500' : ''
                      }`}
                    >
                      <Heart
                        className={`w-[18px] h-[18px] ${currentTrack.isFavorite ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {/* Borderless Apple Music Synced Lyrics Stage */}
          {showLyrics && (
            <section
              data-testid="lyrics-surface"
              className={`relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
                isDesktopSplitLyrics
                  ? 'lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:h-full'
                  : ''
              }`}
            >
              {isAligningLyrics && parsedLyrics?.kind === 'synced' && (
                <div className="shrink-0 z-20 mt-2 mb-1 flex items-center justify-between gap-2 rounded-[16px] am-liquid-glass-chip px-3.5 py-2.5 shadow-lg">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Tap the line you hear right now to lock sync
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelAlign}
                    className="shrink-0 text-xs font-semibold text-[var(--accent)] hover:underline px-1.5 py-0.5"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div
                ref={lyricsScrollRef}
                onPointerDown={(e) => beginSheetDrag(e, { allowButtons: true, fromLyrics: true })}
                onWheel={() => {
                  userScrollingUntilRef.current = Date.now() + 5000;
                  if (parsedLyrics?.kind === 'synced') setShowResyncLyrics(true);
                }}
                onTouchMove={() => {
                  const el = lyricsScrollRef.current;
                  if (el && el.scrollHeight > el.clientHeight + 8) {
                    userScrollingUntilRef.current = Date.now() + 5000;
                    if (parsedLyrics?.kind === 'synced') setShowResyncLyrics(true);
                  }
                }}
                className={`am-lyrics-mask flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain flex flex-col ${
                  isLyricsExpanded ? 'px-1 sm:px-6' : 'px-0.5 sm:px-2'
                }`}
              >
                {isLoadingLyrics ? (
                  <div className="m-auto flex flex-col items-center justify-center text-center gap-3 py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
                    <p className="text-sm text-[var(--text-secondary)]">Searching for lyrics...</p>
                  </div>
                ) : parsedLyrics?.kind === 'synced' ? (
                  <SyncedLyricsContent
                    parsedLyrics={parsedLyrics}
                    lyricsOffset={lyricsOffset}
                    isPlaying={isActivelyPlaying}
                    isLyricsExpanded={isLyricsExpanded}
                    isNowPlayingOpen={isNowPlayingOpen}
                    currentTrackId={currentTrack.id}
                    trackDuration={playback.duration || currentTrack.durationSeconds || 0}
                    lyricsScrollRef={lyricsScrollRef}
                    userScrollingUntilRef={userScrollingUntilRef}
                    suppressClickUntilRef={suppressClickUntilRef}
                    showResyncLyrics={showResyncLyrics}
                    setShowResyncLyrics={setShowResyncLyrics}
                    isAligningLyrics={isAligningLyrics}
                    onAlignToLine={handleAlignToLine}
                    onCancelAlign={handleCancelAlign}
                    getLivePlaybackTime={getLivePlaybackTime}
                    onSeekLine={handleSeekAndCenter}
                  />
                ) : parsedLyrics?.kind === 'plain' ? (
                  <div
                    className={
                      isLyricsExpanded
                        ? 'space-y-4 pt-12 pb-20'
                        : 'space-y-3.5 pt-10 pb-16'
                    }
                  >
                    {parsedLyrics.lines.map((line, idx) => (
                      <p
                        key={idx}
                        className={`leading-relaxed font-semibold text-[var(--text-primary)] ${
                          isLyricsExpanded
                            ? 'text-xl sm:text-2xl'
                            : 'text-base sm:text-xl'
                        }`}
                      >
                        {line.text}
                      </p>
                    ))}
                    <p className="pt-4 text-[11px] text-[var(--text-muted)]">
                      Plain lyrics (no synced timestamps for this recording)
                    </p>
                  </div>
                ) : (
                  <div className="m-auto flex flex-col items-center justify-center text-center gap-3.5 max-w-sm py-8 px-3">
                    <div className="w-12 h-12 rounded-full am-liquid-glass-chip flex items-center justify-center text-[var(--text-secondary)]">
                      <Music2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">
                        Lyrics not available
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        No synced or plain lyrics matched this track. Retry lookup or attach a local .lrc / .txt file.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => void refreshLyricsForTrack(currentTrack, true)}
                        className="min-h-[40px] px-4 rounded-full am-liquid-glass-chip text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry lookup</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => lyricsFileRef.current?.click()}
                        className="min-h-[40px] px-4 rounded-full am-liquid-glass-chip text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Attach .lrc / .txt</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Apple Music Bottom Control Deck */}
          <footer
            onPointerDown={(e) => beginSheetDrag(e)}
            className={`shrink-0 touch-none select-none ${
              isDesktopSplitLyrics
                ? 'lg:col-start-1 lg:row-start-2 lg:self-start pt-2 pb-4 space-y-3'
                : isLyricsExpanded
                  ? 'pt-2 pb-3 space-y-2.5'
                  : 'pt-2 pb-4 space-y-3'
            }`}
          >
            {playback.playbackError && !isLyricsExpanded && (
              <div
                role="alert"
                className="rounded-[14px] border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2.5"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{playback.playbackError}</span>
                </span>
                {currentTrack.externalUrl && (
                  <a
                    href={currentTrack.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {playback.needsUserGesture &&
              !playback.isPlaying &&
              !playback.playbackError &&
              !isLyricsExpanded && (
                <p className="text-xs text-center text-[var(--text-secondary)] font-medium">
                  Tap Play to start listening
                </p>
              )}

            <NowPlayingProgressDeck
              duration={playback.duration}
              bufferedPercent={playback.bufferedPercent}
              onSeek={handleSeekAndCenter}
            />

            <PlaybackControls size={isLyricsExpanded ? 'compact' : 'large'} />

            {/* Horizontal Apple Music Volume Slider */}
            {!isLyricsExpanded && (
              <div className="flex items-center gap-2.5 px-1 pt-0.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={playback.isMuted || playback.volume === 0 ? 'Unmute audio' : 'Mute audio'}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
                >
                  {playback.isMuted || playback.volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume1 className="w-4 h-4" />
                  )}
                </button>
                <GlassVolumeSlider
                  value={playback.volume}
                  isMuted={playback.isMuted}
                  onChange={setVolume}
                  widthClass="flex-1"
                  ariaLabel="Playback volume"
                />
                <button
                  type="button"
                  onClick={() => setVolume(1)}
                  aria-label="Maximum volume"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 3-Button Apple Music Bottom Dock: Lyrics · Sing · Queue */}
            <div className="flex items-center justify-around pt-1">
              <button
                type="button"
                onClick={toggleLyricsPanel}
                aria-label={showLyrics ? 'Hide lyrics' : 'Show lyrics'}
                aria-pressed={showLyrics}
                title={showLyrics ? 'Back to artwork' : 'Show lyrics'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 ${
                  showLyrics
                    ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-md scale-105'
                    : 'am-liquid-glass-chip'
                }`}
              >
                <MessageSquareQuote className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={toggleSingMode}
                aria-label={isLyricsExpanded ? 'Exit full lyrics' : 'Expand lyrics to sing'}
                aria-pressed={isLyricsExpanded}
                title={isLyricsExpanded ? 'Exit full lyrics' : 'Sing mode'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 ${
                  isLyricsExpanded
                    ? 'bg-[var(--text-primary)] text-[var(--bg-base)] shadow-md scale-105'
                    : 'am-liquid-glass-chip'
                }`}
              >
                {isLyricsExpanded ? (
                  <Minimize2 className="w-[18px] h-[18px]" />
                ) : (
                  <Maximize2 className="w-[18px] h-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  closeNowPlaying();
                  setIsQueueOpen(!isQueueOpen);
                }}
                aria-label="Open playback queue"
                title="Playing next"
                className="w-11 h-11 rounded-full am-liquid-glass-chip flex items-center justify-center"
              >
                <ListMusic className="w-[18px] h-[18px]" />
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
