import React, { useEffect, useState } from 'react';
import { Disc3, X } from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import type { Track } from '../types/music';

interface ArtworkProps {
  track?: Track | null;
  artworkUrl?: string | null;
  artworkBlobKey?: string | null;
  alt: string;
  sizeClass?: string;
  radiusClass?: string;
  objectFit?: 'cover' | 'contain';
  allowDetailModal?: boolean;
  className?: string;
}

export const Artwork: React.FC<ArtworkProps> = React.memo(({
  track,
  artworkUrl,
  artworkBlobKey,
  alt,
  sizeClass = 'w-12 h-12',
  radiusClass = 'rounded-[14px]',
  objectFit = 'cover',
  allowDetailModal = false,
  className = '',
}) => {
  const { artworkObjectUrls, setArtworkDetailTrack } = useMusicApp();
  const [imgFailed, setImgFailed] = useState(false);

  const blobKey = artworkBlobKey ?? track?.artworkBlobKey ?? null;
  const externalUrl = artworkUrl ?? track?.artworkUrl ?? null;
  const resolvedSrc = (blobKey ? artworkObjectUrls[blobKey] : null) || externalUrl;

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc) && !imgFailed;

  const content = showImage ? (
    <img
      src={resolvedSrc!}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`w-full h-full ${objectFit === 'contain' ? 'object-contain' : 'object-cover'} select-none pointer-events-none`}
    />
  ) : (
    <div
      className="w-full h-full flex items-center justify-center bg-black/15 dark:bg-white/[0.06] text-[var(--text-muted)]"
      aria-hidden="true"
    >
      <Disc3 className="w-1/2 h-1/2 stroke-[1.5]" />
    </div>
  );

  if (allowDetailModal && showImage && track) {
    return (
      <button
        type="button"
        onClick={() => setArtworkDetailTrack(track)}
        aria-label={`View full artwork for ${track.title}`}
        className={`relative overflow-hidden shrink-0 border border-[var(--glass-border)] ${sizeClass} ${radiusClass} ${className} group focus-visible:outline-2 focus-visible:outline-[var(--accent)]`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`relative overflow-hidden shrink-0 border border-[var(--glass-border)] ${sizeClass} ${radiusClass} ${className}`}
    >
      {content}
    </div>
  );
});

export const ArtworkDetailModal: React.FC = () => {
  const { artworkDetailTrack, setArtworkDetailTrack, artworkObjectUrls } = useMusicApp();
  const isOpen = Boolean(artworkDetailTrack);
  const [renderedTrack, setRenderedTrack] = useState<Track | null>(artworkDetailTrack);

  useEffect(() => {
    if (artworkDetailTrack) {
      setRenderedTrack(artworkDetailTrack);
    }
  }, [artworkDetailTrack]);

  const activeTrack = artworkDetailTrack ?? renderedTrack;

  const src = activeTrack
    ? (activeTrack.artworkBlobKey
        ? artworkObjectUrls[activeTrack.artworkBlobKey]
        : null) || activeTrack.artworkUrl
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-hidden={!isOpen}
      aria-label={activeTrack ? `Full artwork for ${activeTrack.title}` : 'Full artwork'}
      className={`vespera-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 sm:p-8 ${
        isOpen ? 'is-open' : ''
      }`}
      onClick={() => setArtworkDetailTrack(null)}
    >
      <div
        className="vespera-modal-panel glass-panel relative max-w-2xl w-full rounded-[28px] p-5 sm:p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate text-[var(--text-primary)]">
              {activeTrack?.title ?? ''}
            </h2>
            <p className="text-sm truncate text-[var(--text-secondary)]">
              {activeTrack?.artist ?? 'Unknown Artist'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setArtworkDetailTrack(null)}
            aria-label="Close full artwork view"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full glass-surface glass-press text-[var(--text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {src ? (
          <div className="w-full max-h-[70vh] flex items-center justify-center rounded-[20px] overflow-hidden bg-black/30">
            <img
              src={src}
              alt={`${activeTrack?.title ?? 'Track'} cover art`}
              referrerPolicy="no-referrer"
              className="max-h-[68vh] w-auto object-contain"
            />
          </div>
        ) : (
          <div className="h-64 flex items-center justify-center rounded-[20px] bg-white/[0.04] text-[var(--text-muted)]">
            No embedded artwork available
          </div>
        )}
      </div>
    </div>
  );
};
