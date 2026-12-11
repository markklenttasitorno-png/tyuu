import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Edit3,
  ListMusic,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { Artwork } from '../components/Artwork';
import { PlaylistCard, TrackRow } from '../components/PlayerControls';
import { ConfirmDialog, EmptyState } from '../components/States';

export const PlaylistPage: React.FC = () => {
  const {
    playlists,
    tracks,
    tracksById,
    selectedPlaylistId,
    setSelectedPlaylistId,
    createPlaylist,
    renamePlaylist,
    deletePlaylistById,
    reorderPlaylists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
    playPlaylist,
  } = useMusicApp();

  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingName, setEditingName] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddTracks, setShowAddTracks] = useState(false);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const pl = await createPlaylist(newName);
      setNewName('');
      setSelectedPlaylistId(pl.id);
    } finally {
      setCreating(false);
    }
  };

  if (selectedPlaylist) {
    const playlistTracks = selectedPlaylist.trackIds
      .map((id, idx) => ({ id, idx, track: tracksById[id] }))
      .filter((item) => Boolean(item.track));

    const firstTrack = playlistTracks[0]?.track ?? null;
    const offlineReadyCount = playlistTracks.filter((item) => item.track.isOfflineAvailable).length;

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedPlaylistId(null);
              setEditingName(null);
            }}
            className="min-h-[44px] px-4 rounded-full glass-surface text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 glass-press"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Playlists</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteId(selectedPlaylist.id)}
            aria-label={`Delete playlist ${selectedPlaylist.name}`}
            className="min-h-[44px] px-4 rounded-full glass-surface text-xs font-semibold text-rose-400 inline-flex items-center gap-2 glass-press"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
        </div>

        {/* Playlist Hero */}
        <div className="glass-surface rounded-[24px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end gap-5">
          <Artwork
            track={firstTrack}
            alt={`${selectedPlaylist.name} cover`}
            sizeClass="w-28 h-28 sm:w-36 sm:h-36"
            radiusClass="rounded-[20px]"
          />
          <div className="min-w-0 flex-1 space-y-3">
            {editingName !== null ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void renamePlaylist(selectedPlaylist.id, editingName);
                  setEditingName(null);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  aria-label="Playlist name"
                  autoFocus
                  className="min-h-[44px] px-4 rounded-full bg-black/25 border border-[var(--glass-border)] text-base font-semibold text-[var(--text-primary)] flex-1 max-w-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(null)}
                  className="min-h-[44px] px-3.5 rounded-full glass-surface text-xs text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-bold text-[var(--text-primary)] truncate">
                  {selectedPlaylist.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingName(selectedPlaylist.name)}
                  aria-label="Rename playlist"
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            )}

            <p className="text-xs text-[var(--text-secondary)]">
              {playlistTracks.length} {playlistTracks.length === 1 ? 'track' : 'tracks'} ·{' '}
              {offlineReadyCount} available offline
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={playlistTracks.length === 0}
                onClick={() => void playPlaylist(selectedPlaylist.id, 0)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-2 glass-press disabled:opacity-40"
              >
                <Play className="w-4 h-4" />
                <span>Play playlist</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddTracks(true)}
                className="min-h-[44px] px-4 rounded-full glass-panel text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 glass-press"
              >
                <Plus className="w-4 h-4" />
                <span>Add tracks</span>
              </button>
            </div>
          </div>
        </div>

        {/* Track list */}
        {playlistTracks.length === 0 ? (
          <EmptyState
            icon={<ListMusic className="w-6 h-6" />}
            title="This playlist is empty"
            description="Add local or saved tracks from your library."
            actionLabel="Add tracks"
            onAction={() => setShowAddTracks(true)}
          />
        ) : (
          <div className="glass-surface rounded-[22px] p-2 divide-y divide-[var(--glass-border)]/40">
            {playlistTracks.map(({ track, idx }) => (
              <div key={`${track.id}_${idx}`} className="flex items-center gap-1">
                <div className="flex flex-col shrink-0 pl-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void reorderPlaylistTracks(selectedPlaylist.id, idx, idx - 1)}
                    aria-label={`Move ${track.title} up`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-20"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === playlistTracks.length - 1}
                    onClick={() => void reorderPlaylistTracks(selectedPlaylist.id, idx, idx + 1)}
                    aria-label={`Move ${track.title} down`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-20"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <TrackRow
                    track={track}
                    index={idx}
                    queueContextIds={playlistTracks.map((t) => t.track.id)}
                    onRemoveFromContext={() => void removeTrackFromPlaylist(selectedPlaylist.id, idx)}
                    removeLabel="Remove from playlist"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add tracks modal */}
        <div
          role="dialog"
          aria-modal="true"
          aria-hidden={!showAddTracks}
          aria-label="Add tracks to playlist"
          data-open={showAddTracks ? 'true' : 'false'}
          className="vespera-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowAddTracks(false)}
        >
          <div
            data-open={showAddTracks ? 'true' : 'false'}
            className="vespera-modal-panel glass-panel w-full max-w-lg rounded-[28px] p-6 flex flex-col gap-4 max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Add Tracks to &ldquo;{selectedPlaylist.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTracks(false)}
                className="min-h-[40px] px-4 rounded-full glass-surface text-xs font-medium text-[var(--text-primary)]"
              >
                Done
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {tracks.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
                  Import audio files into your library first.
                </p>
              ) : (
                tracks.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-[14px] ios-row-spring hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Artwork
                        track={track}
                        alt={track.title}
                        sizeClass="w-10 h-10"
                        radiusClass="rounded-[10px]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate text-[var(--text-primary)]">
                          {track.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {track.artist ?? 'Unknown Artist'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void addTrackToPlaylist(selectedPlaylist.id, track.id)}
                      className="min-h-[40px] px-4 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold shrink-0 glass-press"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmDeleteId)}
          title="Delete playlist?"
          description="This deletes the playlist organization only. Your audio tracks remain in your library."
          confirmLabel="Delete playlist"
          destructive
          onConfirm={() => {
            if (confirmDeleteId) void deletePlaylistById(confirmDeleteId);
            setConfirmDeleteId(null);
          }}
          onCancel={() => setConfirmDeleteId(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Create playlist bar */}
      <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New playlist name..."
          aria-label="New playlist name"
          className="flex-1 max-w-md min-h-[44px] px-4 rounded-full glass-surface text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        <button
          type="submit"
          disabled={creating || !newName.trim()}
          className="min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center justify-center gap-2 glass-press disabled:opacity-40 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create playlist</span>
        </button>
      </form>

      {playlists.length === 0 ? (
        <EmptyState
          icon={<ListMusic className="w-6 h-6" />}
          title="No playlists created"
          description="Create a playlist above to group your local tracks and saved references."
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {playlists.map((pl, idx) => (
            <div key={pl.id} className="space-y-2">
              <PlaylistCard playlist={pl} onOpen={() => setSelectedPlaylistId(pl.id)} />
              {playlists.length > 1 && (
                <div className="flex items-center justify-end gap-1 px-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void reorderPlaylists(idx, idx - 1)}
                    aria-label={`Move ${pl.name} earlier`}
                    className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === playlists.length - 1}
                    onClick={() => void reorderPlaylists(idx, idx + 1)}
                    aria-label={`Move ${pl.name} later`}
                    className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
