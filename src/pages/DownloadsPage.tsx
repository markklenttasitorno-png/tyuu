import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { formatBytes, formatRelativeDate, getSourceLabel } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { ConfirmDialog, EmptyState } from '../components/States';

export const StorageUsagePanel: React.FC = () => {
  const { storageDiagnostics, requestPersistentStoragePermission, refreshStorageDiagnostics } =
    useMusicApp();

  const usage = storageDiagnostics?.usageBytes ?? null;
  const quota = storageDiagnostics?.quotaBytes ?? null;
  const pct = usage !== null && quota && quota > 0 ? Math.min(100, (usage / quota) * 100) : null;

  return (
    <section className="glass-surface rounded-[22px] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Browser Offline Storage
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              <span className="font-mono-tabular">
                {formatBytes(storageDiagnostics?.audioBytesTotal ?? 0)}
              </span>{' '}
              used by verified offline audio ({storageDiagnostics?.offlineTrackCount ?? 0} files)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshStorageDiagnostics()}
            aria-label="Refresh storage diagnostics"
            className="min-h-[40px] min-w-[40px] rounded-full glass-panel flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {storageDiagnostics?.persistenceSupported && !storageDiagnostics?.isPersisted && (
            <button
              type="button"
              onClick={() => void requestPersistentStoragePermission()}
              className="min-h-[40px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap"
            >
              Request Persistent Storage
            </button>
          )}
          {storageDiagnostics?.isPersisted && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Persistent storage enabled</span>
            </span>
          )}
        </div>
      </div>

      {pct !== null && (
        <div className="space-y-1.5">
          <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] rounded-full"
              style={{ width: `${Math.max(pct, 1)}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
            Origin total: {formatBytes(usage)} of {formatBytes(quota)} browser quota
          </p>
        </div>
      )}

      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Offline audio files are stored inside this browser's IndexedDB. Browser storage can still be removed if you clear site data or if your device runs low on disk space and evicts site storage.
      </p>
    </section>
  );
};

export const DownloadsPage: React.FC = () => {
  const {
    tracks,
    downloadsMap,
    playTrack,
    saveTrackOffline,
    cancelTrackDownload,
    removeOfflineFile,
    verifyTrackOffline,
    setIsImportDialogOpen,
    isOnline,
    showToast,
  } = useMusicApp();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmClearSelected, setConfirmClearSelected] = useState(false);

  const offlineTracks = tracks.filter((t) => t.isOfflineAvailable && t.localBlobKey);
  const remoteEligible = tracks.filter(
    (t) => t.source === 'licensed_provider' && t.remoteUrl && !t.isOfflineAvailable
  );
  const activeOrFailedDownloads = Object.values(downloadsMap).filter(
    (d) => d.status !== 'complete' && d.status !== 'cancelled'
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleClearSelected = async () => {
    for (const id of selectedIds) {
      const track = tracks.find((t) => t.id === id);
      if (track) {
        await removeOfflineFile(track, track.source === 'local');
      }
    }
    setSelectedIds(new Set());
    setConfirmClearSelected(false);
  };

  const handleDownloadAllRemote = async () => {
    for (const track of remoteEligible) {
      try {
        await saveTrackOffline(track);
      } catch {
        // Error recorded per track in downloadsMap
      }
    }
  };

  return (
    <div className="space-y-6">
      <StorageUsagePanel />

      {/* Active / Failed remote downloads */}
      {activeOrFailedDownloads.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Download Activity
          </h3>
          <div className="glass-surface rounded-[20px] p-2 divide-y divide-[var(--glass-border)]/40">
            {activeOrFailedDownloads.map((dl) => {
              const track = tracks.find((t) => t.id === dl.trackId);
              const pct =
                dl.totalBytes && dl.totalBytes > 0
                  ? Math.min(100, Math.round((dl.bytesReceived / dl.totalBytes) * 100))
                  : null;
              return (
                <div key={dl.trackId} className="p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {dl.title}
                      </p>
                      <span className="font-mono-tabular text-xs text-[var(--text-secondary)] shrink-0">
                        {dl.status === 'downloading'
                          ? dl.totalBytes
                            ? `${formatBytes(dl.bytesReceived)} / ${formatBytes(dl.totalBytes)} (${pct}%)`
                            : `${formatBytes(dl.bytesReceived)} downloaded`
                          : dl.status === 'verifying'
                            ? 'Verifying bytes...'
                            : 'Failed'}
                      </span>
                    </div>

                    {dl.status === 'downloading' || dl.status === 'verifying' ? (
                      <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        {pct !== null ? (
                          <div
                            className="h-full bg-[var(--accent)] rounded-full transition-[width]"
                            style={{ width: `${pct}%` }}
                          />
                        ) : (
                          <div className="h-full w-1/3 bg-[var(--accent)] rounded-full animate-pulse" />
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-rose-400 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{dl.error ?? 'Download failed'}</span>
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5">
                    {(dl.status === 'downloading' || dl.status === 'verifying') && (
                      <button
                        type="button"
                        onClick={() => cancelTrackDownload(dl.trackId)}
                        aria-label={`Cancel ${dl.title}`}
                        className="min-h-[40px] px-3.5 rounded-full glass-panel text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Cancel</span>
                      </button>
                    )}
                    {dl.status === 'failed' && track && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => void saveTrackOffline(track)}
                        className="min-h-[40px] px-3.5 rounded-full glass-panel text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Pending permitted remote tracks */}
      {remoteEligible.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Online Tracks Available to Save Offline
            </h3>
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => void handleDownloadAllRemote()}
              className="min-h-[40px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold disabled:opacity-40"
            >
              Download All ({remoteEligible.length})
            </button>
          </div>
          <div className="glass-surface rounded-[20px] p-2 divide-y divide-[var(--glass-border)]/40">
            {remoteEligible.map((track) => (
              <div key={track.id} className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {track.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {track.artist ?? 'Unknown Artist'} · Remote Direct URL
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => void saveTrackOffline(track)}
                  className="min-h-[40px] px-4 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save offline</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Verified locally stored audio files */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Available Offline ({offlineTracks.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Verified audio bytes stored on this device.
            </p>
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="min-h-[40px] px-3.5 rounded-full glass-surface text-xs text-[var(--text-secondary)] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear selection</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearSelected(true)}
                className="min-h-[40px] px-4 rounded-full bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Selected ({selectedIds.size})</span>
              </button>
            </div>
          )}
        </div>

        {offlineTracks.length === 0 ? (
          <EmptyState
            icon={<Download className="w-6 h-6" />}
            title="No offline audio files stored"
            description="Import MP3, M4A, WAV, OGG, or FLAC files from your device or add a permitted audio URL to listen offline."
            actionLabel="Import audio"
            onAction={() => setIsImportDialogOpen(true)}
          />
        ) : (
          <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
            {offlineTracks.map((track, idx) => {
              const checked = selectedIds.has(track.id);
              return (
                <div key={track.id} className="p-3 flex items-center gap-3 rounded-[16px] ios-row-spring">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(track.id)}
                    aria-label={`Select ${track.title}`}
                    className="w-4 h-4 rounded accent-[var(--accent)] shrink-0"
                  />
                  <Artwork
                    track={track}
                    alt={`${track.title} artwork`}
                    sizeClass="w-11 h-11"
                    radiusClass="rounded-[12px]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {track.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-emerald-500 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verified offline</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{formatBytes(track.fileSizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Saved {formatRelativeDate(track.updatedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getSourceLabel(track.source, track.isPreview)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void playTrack(
                          track,
                          offlineTracks.map((t) => t.id),
                          idx
                        )
                      }
                      aria-label={`Play ${track.title}`}
                      className="min-h-[40px] min-w-[40px] rounded-full glass-panel flex items-center justify-center text-[var(--text-primary)] glass-press"
                    >
                      <Play className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await verifyTrackOffline(track);
                        showToast({
                          kind: ok ? 'success' : 'error',
                          title: ok ? 'Audio bytes verified' : 'Audio file missing',
                          description: track.title,
                        });
                      }}
                      aria-label={`Verify offline bytes for ${track.title}`}
                      title="Verify stored bytes"
                      className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-full glass-surface items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] glass-press"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeOfflineFile(track, track.source === 'local')}
                      aria-label={`Delete offline file for ${track.title}`}
                      title={
                        track.source === 'licensed_provider'
                          ? 'Remove offline audio bytes (keeps track URL)'
                          : 'Delete track from library'
                      }
                      className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 glass-press"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmClearSelected}
        title={`Remove ${selectedIds.size} offline file${selectedIds.size === 1 ? '' : 's'}?`}
        description="Local-only imported tracks will be removed from your library; tracks with a remote URL will remain as online-only entries."
        confirmLabel="Remove files"
        destructive
        onConfirm={() => void handleClearSelected()}
        onCancel={() => setConfirmClearSelected(false)}
      />
    </div>
  );
};
