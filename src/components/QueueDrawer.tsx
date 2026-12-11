import React, { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, ListMusic, Trash2, X } from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { formatDuration } from '../utils/format';
import { Artwork } from './Artwork';
import { ConfirmDialog } from './States';

export const QueueDrawer: React.FC = () => {
  const {
    isQueueOpen,
    setIsQueueOpen,
    playback,
    tracksById,
    playQueueItem,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = useMusicApp();

  const [confirmClear, setConfirmClear] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const queueItems = playback.queueTrackIds
    .map((id, idx) => ({ id, idx, track: tracksById[id] }))
    .filter((item) => Boolean(item.track));

  const body = (
    <div className="flex flex-col h-full w-full">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--glass-border)] shrink-0">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Playback Queue</h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            ({queueItems.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          {queueItems.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              aria-label="Clear playback queue"
              className="min-h-[40px] px-3 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500 flex items-center gap-1 glass-press"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsQueueOpen(false)}
            aria-label="Close queue panel"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {queueItems.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">Queue is empty</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Play a track or add songs from your library to build a queue.
            </p>
          </div>
        ) : (
          queueItems.map(({ track, idx }) => {
            const isCurrent = idx === playback.queueIndex;
            return (
              <div
                key={`${track.id}_${idx}`}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    reorderQueue(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                className={`flex items-center gap-2 p-2 rounded-[14px] border ios-row-spring ${
                  isCurrent
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/30'
                    : 'bg-black/[0.03] dark:bg-white/[0.03] border-transparent hover:border-[var(--glass-border)]'
                }`}
              >
                <span
                  className="text-[var(--text-muted)] cursor-grab hidden sm:inline-flex"
                  aria-hidden="true"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => void playQueueItem(idx)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <Artwork
                    track={track}
                    alt={`${track.title} artwork`}
                    sizeClass="w-9 h-9"
                    radiusClass="rounded-[10px]"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-semibold truncate ${
                        isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {track.artist ?? 'Unknown Artist'} · {formatDuration(track.durationSeconds)}
                    </p>
                  </div>
                </button>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => reorderQueue(idx, idx - 1)}
                    aria-label={`Move ${track.title} up in queue`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queueItems.length - 1}
                    onClick={() => reorderQueue(idx, idx + 1)}
                    aria-label={`Move ${track.title} down in queue`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    aria-label={`Remove ${track.title} from queue`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear playback queue?"
        description="This stops playback and removes all queued tracks. Your library and playlists will not be affected."
        confirmLabel="Clear queue"
        destructive
        onConfirm={() => {
          clearQueue();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );

  return (
    <>
      {/* Desktop docked right panel with smooth width/slide animation */}
      <aside
        aria-label="Queue panel"
        aria-hidden={!isQueueOpen}
        className={`hidden xl:flex shrink-0 border-l border-[var(--glass-border)] glass-surface flex-col h-full vespera-desktop-queue ${
          isQueueOpen ? 'is-open' : ''
        }`}
      >
        <div className="w-[320px] shrink-0 h-full flex flex-col">{body}</div>
      </aside>

      {/* Mobile / tablet slide-over drawer with smooth backdrop fade + slide */}
      <div
        aria-hidden={!isQueueOpen}
        className={`xl:hidden vespera-modal-backdrop fixed inset-0 z-[55] flex justify-end bg-black/60 ${
          isQueueOpen ? 'is-open' : ''
        }`}
        onClick={() => setIsQueueOpen(false)}
      >
        <aside
          aria-label="Queue drawer"
          className="vespera-drawer-right w-full max-w-sm h-full glass-panel rounded-l-[28px] flex flex-col pt-safe pb-safe"
          onClick={(e) => e.stopPropagation()}
        >
          {body}
        </aside>
      </div>
    </>
  );
};
