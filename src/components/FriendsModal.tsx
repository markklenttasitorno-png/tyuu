import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Users, UserPlus, Check, X, Music, Radio, Mail, Sparkles, Disc3 } from 'lucide-react';
import { useMusicApp, usePlaybackTime } from '../context/MusicAppContext';
import { FriendConnection } from '../types/music';
import { formatDuration } from '../utils/format';

const BroadcastElapsed: React.FC<{ duration: number }> = ({ duration }) => {
  const currentTime = usePlaybackTime();
  return (
    <>
      {formatDuration(currentTime)} / {formatDuration(duration)}
    </>
  );
};

export const FriendsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const {
    userProfile,
    friends,
    sendFriendRequest,
    acceptFriendRequest,
    removeFriend,
    coListenWithFriend,
    showToast,
    currentTrack,
    playback,
  } = useMusicApp();

  const [inputVal, setInputVal] = useState('');
  const [isSending, setIsSending] = useState(false);

  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const pendingRequests = friends.filter((f) => f.status === 'pending');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputVal.trim();
    if (!query) return;
    setIsSending(true);
    await new Promise((r) => setTimeout(r, 400));
    try {
      await sendFriendRequest(query);
      setInputVal('');
      showToast({
        kind: 'success',
        title: 'Friend request sent',
        description: `Invitation sent to ${query}`,
      });
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Could not add friend',
        description: err instanceof Error ? err.message : 'Please check email or username.',
      });
    } finally {
      setIsSending(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-hidden={!isOpen}
      aria-label="Friends & Co-Listening"
      className={`vespera-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 ${
        isOpen ? 'is-open' : ''
      }`}
      onClick={onClose}
    >
      <div
        className="vespera-modal-panel glass-panel max-w-lg w-full rounded-[28px] p-6 space-y-5 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Discord Friends &amp; Co-Listening
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {userProfile?.isGmailAuthenticated
                  ? `Signed in as ${userProfile.displayName}`
                  : 'Add friends by email & listen together in sync'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[36px] min-w-[36px] rounded-full glass-surface flex items-center justify-center text-[var(--text-primary)]"
          >
            ✕
          </button>
        </div>

        {/* User's Real-Time Song Presence Card */}
        <div className="shrink-0 p-3.5 rounded-[20px] bg-[var(--bg-elevated)] border border-[var(--glass-border)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Radio className={`w-3.5 h-3.5 ${playback.isPlaying ? 'animate-pulse text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-muted)]'}`} />
              Your Real-Time Song Broadcast
            </span>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${playback.isPlaying ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-[var(--glass-surface)] text-[var(--text-secondary)]'}`}>
              {playback.isPlaying ? 'LIVE BROADCASTING' : currentTrack ? 'PAUSED' : 'IDLE'}
            </span>
          </div>

          {currentTrack ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[12px] bg-[var(--glass-surface)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 overflow-hidden">
                {currentTrack.artworkUrl ? (
                  <img src={currentTrack.artworkUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Music className="w-5 h-5 text-[var(--accent)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {currentTrack.title}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {currentTrack.artist || 'Unknown Artist'} · <BroadcastElapsed duration={playback.duration} />
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              No song currently playing. Play any song in Home or Search to broadcast your live presence to friends.
            </p>
          )}
        </div>

        {/* Add Friend Form */}
        <form onSubmit={handleSend} className="shrink-0 space-y-2">
          <label className="block text-xs font-semibold text-[var(--text-primary)]">
            Add Friend by Gmail or Username
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="friend@gmail.com or username"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-[14px] glass-surface text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
            <button
              type="submit"
              disabled={isSending}
              className="min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press disabled:opacity-50 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Friend</span>
            </button>
          </div>
        </form>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
          {/* Pending Requests */}
          {pendingRequests.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                Pending Requests ({pendingRequests.length})
              </p>
              <div className="space-y-2">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-[16px] bg-white/[0.04] border border-[var(--glass-border)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-black/30 border border-white/10 flex items-center justify-center font-bold text-sm text-[var(--text-primary)] shrink-0 overflow-hidden">
                        {req.avatarUrl ? (
                          <img src={req.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          req.displayName.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {req.displayName}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          {req.userEmail}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void acceptFriendRequest(req.id)}
                        aria-label={`Accept friend request from ${req.displayName}`}
                        className="min-h-[36px] px-3.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 glass-press"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeFriend(req.id)}
                        aria-label={`Decline request from ${req.displayName}`}
                        className="min-h-[36px] min-w-[36px] rounded-full glass-surface text-rose-400 flex items-center justify-center glass-press"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Friends List */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Friends List ({acceptedFriends.length})
            </p>
            {acceptedFriends.length === 0 ? (
              <div className="text-center py-8 rounded-[20px] bg-white/[0.02] border border-[var(--glass-border)] space-y-2">
                <Users className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                <p className="text-sm font-medium text-[var(--text-primary)]">No friends added yet</p>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                  Add friends by email to see what music they are listening to and jump directly into co-listening sessions.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {acceptedFriends.map((friend) => (
                  <div
                    key={friend.id}
                    className="p-3.5 rounded-[20px] bg-[var(--bg-elevated)] border border-[var(--glass-border)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-11 h-11 rounded-full bg-[var(--glass-surface)] border border-[var(--glass-border)] flex items-center justify-center font-bold text-sm text-[var(--text-primary)] shrink-0 overflow-hidden">
                          {friend.avatarUrl ? (
                            <img src={friend.avatarUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            friend.displayName.slice(0, 1).toUpperCase()
                          )}
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--bg-elevated)]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {friend.displayName}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {friend.userEmail}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void removeFriend(friend.id)}
                        className="text-xs text-[var(--text-muted)] hover:text-rose-500 p-1"
                        title="Remove friend"
                      >
                        Remove
                      </button>
                    </div>

                    {/* Now Playing Presence Card */}
                    {friend.currentTrack ? (
                      <div className="rounded-[16px] bg-[var(--glass-surface)] border border-emerald-500/35 p-3 flex items-center justify-between gap-3 shadow-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <Radio className="w-4 h-4 animate-pulse" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-800 dark:text-emerald-300">
                                LISTENING TO
                              </span>
                              <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {friend.currentTrack.title}
                              </p>
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                              {friend.currentTrack.artist || 'Unknown Artist'} · {formatDuration(friend.currentTrack.currentTime)} / {formatDuration(friend.currentTrack.duration)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void coListenWithFriend(friend)}
                          className="min-h-[36px] px-3.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press shrink-0"
                        >
                          <Disc3 className="w-3.5 h-3.5 animate-spin" />
                          <span>Co-Listen</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--text-muted)] italic pl-1">
                        Not currently listening to music.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-[var(--glass-border)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold glass-press"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
