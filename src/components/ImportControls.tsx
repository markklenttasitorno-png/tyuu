import React, { useRef, useState } from 'react';
import { FileAudio, Link2, Loader2, Upload, X } from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';

export const ImportMusicButton: React.FC<{
  variant?: 'primary' | 'glass';
  label?: string;
  className?: string;
}> = ({ variant = 'primary', label = 'Import music', className = '' }) => {
  const { setIsImportDialogOpen } = useMusicApp();

  return (
    <button
      type="button"
      onClick={() => setIsImportDialogOpen(true)}
      className={`min-h-[44px] px-4 py-2 rounded-full flex items-center justify-center gap-2 text-sm font-semibold glass-press whitespace-nowrap shrink-0 ${
        variant === 'primary'
          ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
          : 'glass-surface text-[var(--text-primary)] hover:bg-white/10'
      } ${className}`}
    >
      <Upload className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
};

export const FileImportDialog: React.FC = () => {
  const {
    isImportDialogOpen,
    setIsImportDialogOpen,
    isImporting,
    importProgress,
    importFiles,
    cancelImport,
    addRemoteAudioTrack,
    isOnline,
  } = useMusicApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<'files' | 'url'>('files');
  const [isDragging, setIsDragging] = useState(false);

  const [remoteUrl, setRemoteUrl] = useState('');
  const [remoteTitle, setRemoteTitle] = useState('');
  const [remoteArtist, setRemoteArtist] = useState('');
  const [downloadImmediately, setDownloadImmediately] = useState(true);
  const [isSubmittingUrl, setIsSubmittingUrl] = useState(false);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await importFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsImportDialogOpen(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await importFiles(e.dataTransfer.files);
      setIsImportDialogOpen(false);
    }
  };

  const handleRemoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remoteUrl.trim()) return;
    setIsSubmittingUrl(true);
    try {
      const created = await addRemoteAudioTrack({
        url: remoteUrl,
        title: remoteTitle,
        artist: remoteArtist,
        downloadImmediately: isOnline && downloadImmediately,
      });
      if (created) {
        setRemoteUrl('');
        setRemoteTitle('');
        setRemoteArtist('');
        setIsImportDialogOpen(false);
      }
    } finally {
      setIsSubmittingUrl(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-hidden={!isImportDialogOpen}
      aria-labelledby="import-dialog-title"
      className={`vespera-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 ${
        isImportDialogOpen ? 'is-open' : ''
      }`}
      onClick={() => !isImporting && setIsImportDialogOpen(false)}
    >
      <div
        className="vespera-modal-panel glass-panel w-full max-w-lg rounded-[28px] p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 id="import-dialog-title" className="text-lg font-semibold text-[var(--text-primary)]">
              Add Audio to Library
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Audio files are stored locally in browser storage for offline playback.
            </p>
          </div>
          <button
            type="button"
            disabled={isImporting}
            onClick={() => setIsImportDialogOpen(false)}
            aria-label="Close import dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full glass-surface text-[var(--text-primary)] disabled:opacity-40 glass-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-black/20 border border-[var(--glass-border)]">
          <button
            type="button"
            onClick={() => setTab('files')}
            className={`flex-1 min-h-[40px] rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              tab === 'files'
                ? 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileAudio className="w-4 h-4" />
            <span>From Device Files</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('url')}
            className={`flex-1 min-h-[40px] rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              tab === 'url'
                ? 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Link2 className="w-4 h-4" />
            <span>Permitted Audio URL</span>
          </button>
        </div>

        {tab === 'files' ? (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.webm"
              multiple
              aria-label="Choose audio files from device"
              className="sr-only"
              onChange={(e) => void handleFilesSelected(e.target.files)}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => void handleDrop(e)}
              className={`rounded-[20px] border border-dashed p-8 text-center flex flex-col items-center justify-center gap-3 transition-colors ${
                isDragging
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--glass-border)] bg-white/[0.03]'
              }`}
            >
              {isImporting && importProgress ? (
                <>
                  <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Importing {importProgress.currentIndex + 1} of {importProgress.totalFiles}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] truncate max-w-xs">
                      {importProgress.filename} ({importProgress.stage})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelImport}
                    className="mt-2 min-h-[40px] px-4 rounded-full glass-surface text-xs font-semibold text-rose-300"
                  >
                    Cancel import
                  </button>
                </>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Drop audio files here or browse your device
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      Supports MP3, M4A/AAC, WAV, OGG, Opus, and FLAC where supported by your browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm glass-press"
                  >
                    Choose Audio Files
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleRemoteSubmit(e)} className="flex flex-col gap-3.5">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Add a direct audio file URL that you own or have permission to stream and download (CORS-enabled).
            </p>
            <div>
              <label htmlFor="remote-url-input" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Direct Audio URL
              </label>
              <input
                id="remote-url-input"
                type="url"
                required
                placeholder="https://example.com/audio/track.mp3"
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-[14px] bg-black/20 border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="remote-title-input" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Title (optional)
                </label>
                <input
                  id="remote-title-input"
                  type="text"
                  placeholder="Derived from filename if blank"
                  value={remoteTitle}
                  onChange={(e) => setRemoteTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-[14px] bg-black/20 border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div>
                <label htmlFor="remote-artist-input" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Artist (optional)
                </label>
                <input
                  id="remote-artist-input"
                  type="text"
                  placeholder="Unknown Artist"
                  value={remoteArtist}
                  onChange={(e) => setRemoteArtist(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-[14px] bg-black/20 border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={downloadImmediately}
                disabled={!isOnline}
                onChange={(e) => setDownloadImmediately(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--accent)]"
              />
              <span>
                {isOnline
                  ? 'Save audio bytes offline immediately'
                  : 'Offline — will add reference only; save offline once reconnected'}
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={isSubmittingUrl || !remoteUrl.trim()}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm glass-press disabled:opacity-50"
              >
                {isSubmittingUrl ? 'Adding...' : 'Add Track'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
