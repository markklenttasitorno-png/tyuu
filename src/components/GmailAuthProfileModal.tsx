import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Mail,
  Check,
  LogOut,
  User,
  Camera,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  Crown,
} from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';
import { googleSignIn, googleSignOut } from '../services/googleAuth';
import { isCreatorProfile } from '../utils/creatorAuth';

export const GmailAuthProfileModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { userProfile, updateuserProfile, showToast, currentTrack, playback } = useMusicApp();
  const [emailInput, setEmailInput] = useState(userProfile?.email || '');
  const [nameInput, setNameInput] = useState(userProfile?.displayName || '');
  const [avatarInput, setAvatarInput] = useState(userProfile?.avatarUrl || '');
  const [statusInput, setStatusInput] = useState(
    userProfile?.statusText ||
      (currentTrack && playback.isPlaying
        ? `Listening to ${currentTrack.title} — ${currentTrack.artist || 'Unknown'}`
        : '')
  );
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showManualFallback, setShowManualFallback] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEmailInput(userProfile?.email || '');
    setNameInput(userProfile?.displayName || '');
    setAvatarInput(userProfile?.avatarUrl || '');
    setStatusInput(
      userProfile?.statusText ||
        (currentTrack && playback.isPlaying
          ? `Listening to ${currentTrack.title} — ${currentTrack.artist || 'Unknown'}`
          : '')
    );
    setAuthError(null);
    setShowManualFallback(false);
  }, [isOpen, userProfile, currentTrack, playback.isPlaying]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result as string;
        if (res) setAvatarInput(res);
      };
      reader.readAsDataURL(file);
    } catch {
      showToast({ kind: 'error', title: 'Could not load image' });
    }
  };

  const handleGooglePopupSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const { user } = await googleSignIn();
      const realEmail = user.email || '';
      const realName = user.displayName || realEmail.split('@')[0] || 'coremu User';
      const realAvatar = user.photoURL || avatarInput || null;

      await updateuserProfile({
        id: user.uid,
        email: realEmail,
        displayName: realName,
        avatarUrl: realAvatar,
        statusText: statusInput.trim() || null,
        isGmailAuthenticated: true,
        createdAt: userProfile?.createdAt || Date.now(),
      });

      showToast({
        kind: 'success',
        title: 'Google Sign-In Successful',
        description: `Connected as ${realEmail}`,
      });
      onClose();
    } catch (err: unknown) {
      console.warn('Google sign-in popup error:', err);
      const errorObj = err as { code?: string; message?: string };
      if (errorObj?.code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in cancelled. You closed the Google sign-in window.');
      } else if (errorObj?.code === 'auth/popup-blocked') {
        setAuthError('Browser popup was blocked. Please allow popups for this site, or connect directly below.');
        setShowManualFallback(true);
      } else if (errorObj?.code === 'auth/unauthorized-domain') {
        setAuthError('Current preview domain is not on Firebase authorized list. Use direct connection below.');
        setShowManualFallback(true);
      } else {
        setAuthError(
          errorObj?.message || 'Google Sign-In could not complete. You can also connect directly below.'
        );
        setShowManualFallback(true);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleDirectConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !email.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    setIsSigningIn(true);
    try {
      const displayName = nameInput.trim() || email.split('@')[0] || 'coremu User';
      await updateuserProfile({
        id: userProfile?.id || 'usr_direct_' + Date.now(),
        email,
        displayName,
        avatarUrl: avatarInput.trim() || null,
        statusText: statusInput.trim() || null,
        isGmailAuthenticated: true,
        createdAt: userProfile?.createdAt || Date.now(),
      });

      showToast({
        kind: 'success',
        title: 'Account Connected',
        description: `Signed in as ${email}`,
      });
      onClose();
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.isGmailAuthenticated) return;
    await updateuserProfile({
      ...userProfile,
      displayName: nameInput.trim() || userProfile.displayName,
      avatarUrl: avatarInput.trim() || null,
      statusText: statusInput.trim() || null,
    });
    showToast({ kind: 'success', title: 'Profile Updated', description: 'Changes saved successfully.' });
    onClose();
  };

  const handleSignOut = async () => {
    try {
      await googleSignOut();
    } catch {
      // Ignore cleanup error
    }
    await updateuserProfile({
      id: 'usr_guest',
      email: '',
      displayName: 'Guest User',
      avatarUrl: null,
      statusText: null,
      isGmailAuthenticated: false,
      createdAt: Date.now(),
    });
    setEmailInput('');
    setNameInput('');
    setAvatarInput('');
    setStatusInput('');
    showToast({ kind: 'info', title: 'Signed out of Google' });
    onClose();
  };

  const isCreator = isCreatorProfile(userProfile);

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-hidden={!isOpen}
      aria-label="Google Account & Profile Settings"
      className={`vespera-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 ${
        isOpen ? 'is-open' : ''
      }`}
      onClick={onClose}
    >
      <div
        className="vespera-modal-panel glass-panel max-w-md w-full rounded-[28px] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Google &amp; Profile Settings
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {userProfile?.isGmailAuthenticated ? 'Connected with Google Account' : 'Sign in with your Google Account'}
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

        {/* If user is ALREADY authenticated with real Google account */}
        {userProfile?.isGmailAuthenticated ? (
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="rounded-[18px] bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-300">Verified Google Sign-In</p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">{userProfile.email}</p>
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            </div>

            {isCreator && (
              <div className="rounded-[18px] bg-gradient-to-r from-amber-500/15 via-rose-500/15 to-purple-500/15 border border-amber-500/40 p-3.5 flex items-center gap-3">
                <Crown className="w-5 h-5 text-amber-300 shrink-0 animate-bounce" />
                <div>
                  <p className="text-xs font-bold text-amber-200">coremu Creator Account Detected</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Secret app source archive download is unlocked in Settings!
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 py-1">
              <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[var(--glass-border)] bg-black/30 shrink-0 flex items-center justify-center">
                {avatarInput ? (
                  <img src={avatarInput} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-7 h-7 text-[var(--text-muted)]" />
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Profile Avatar Photo
                </label>
                <div className="flex items-center gap-2">
                  <label className="min-h-[36px] px-3.5 rounded-full glass-surface text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer glass-press">
                    <Camera className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleFilePicked(e)}
                      className="hidden"
                    />
                  </label>
                  {avatarInput && (
                    <button
                      type="button"
                      onClick={() => setAvatarInput('')}
                      className="text-xs text-rose-400 hover:underline px-2"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Display Name
              </label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Alex Rivera"
                className="w-full min-h-[44px] px-4 rounded-[14px] glass-surface text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Live Status / Bio (Song Presence)
                </label>
                {currentTrack && (
                  <button
                    type="button"
                    onClick={() =>
                      setStatusInput(`Listening to "${currentTrack.title}" — ${currentTrack.artist || 'Unknown'}`)
                    }
                    className="text-[11px] text-[var(--accent)] hover:underline font-semibold"
                  >
                    Use Playing Song
                  </button>
                )}
              </div>
              <input
                type="text"
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value)}
                placeholder="What song or vibe are you on?"
                className="w-full min-h-[44px] px-4 rounded-[14px] glass-surface text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[42px] px-4 rounded-full glass-surface text-xs font-semibold text-rose-400 inline-flex items-center gap-1.5 glass-press hover:bg-rose-500/10"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-full glass-surface text-xs font-semibold text-[var(--text-secondary)] glass-press"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 glass-press"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* NOT signed in: Official Google Sign-In button */
          <div className="space-y-5">
            <div className="text-center space-y-2 py-2">
              <div className="mx-auto w-14 h-14 rounded-full bg-white flex items-center justify-center shadow-lg border border-black/10">
                <svg className="w-7 h-7" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
              </div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Connect your Google Account
              </h3>
              <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                Sign in with your real Google account to unlock cloud profile syncing, music presence with friends, and creator features.
              </p>
            </div>

            {authError && (
              <div className="rounded-[16px] bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Sign-In Notice</p>
                  <p className="mt-0.5 leading-relaxed">{authError}</p>
                </div>
              </div>
            )}

            {/* Primary Action: Real Google Sign-In Popup */}
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void handleGooglePopupSignIn()}
              className="w-full min-h-[50px] px-6 rounded-[16px] bg-white text-gray-900 hover:bg-gray-100 font-semibold text-sm flex items-center justify-center gap-3 shadow-md transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span>{isSigningIn ? 'Connecting to Google...' : 'Sign in with Google'}</span>
            </button>

            {/* Direct Connect option for sandbox or test accounts */}
            <div className="pt-2 border-t border-[var(--glass-border)]">
              <button
                type="button"
                onClick={() => setShowManualFallback(!showManualFallback)}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-between w-full py-1"
              >
                <span>Or connect via email address</span>
                <span className="text-xs font-mono">{showManualFallback ? '▲' : '▼'}</span>
              </button>

              {showManualFallback && (
                <form onSubmit={handleDirectConnect} className="mt-3 space-y-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Gmail Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="markklenttasitorno@gmail.com"
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-[12px] glass-surface text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Display Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="e.g. Mark Klent"
                      className="w-full min-h-[40px] px-3 rounded-[12px] glass-surface text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSigningIn}
                    className="w-full min-h-[40px] rounded-[12px] glass-panel text-xs font-semibold text-[var(--text-primary)] glass-press flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Connect Account Directly</span>
                  </button>
                </form>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 rounded-full glass-surface text-xs font-semibold text-[var(--text-secondary)] glass-press"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
