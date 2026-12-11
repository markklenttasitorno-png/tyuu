import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, Loader2, WifiOff, X } from 'lucide-react';
import { useMusicApp } from '../context/MusicAppContext';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading your library...' }) => (
  <div
    className="flex flex-col items-center justify-center gap-3 py-16 px-4 text-center"
    role="status"
    aria-live="polite"
  >
    <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
    <p className="text-sm text-[var(--text-secondary)]">{label}</p>
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="glass-surface rounded-[24px] p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-3 max-w-lg mx-auto my-6">
    {icon && (
      <div className="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent)]">
        {icon}
      </div>
    )}
    <h3 className="text-lg font-semibold text-[var(--text-primary)] text-balance">{title}</h3>
    <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-sm">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-2 min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm glass-press whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
}> = ({ title, description, retryLabel = 'Retry', onRetry }) => (
  <div
    role="alert"
    className="glass-surface rounded-[20px] p-6 border border-rose-400/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
  >
    <div className="flex items-start gap-3">
      <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{description}</p>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[44px] px-4 py-2 rounded-full glass-panel text-xs font-semibold text-[var(--text-primary)] glass-press whitespace-nowrap shrink-0"
      >
        {retryLabel}
      </button>
    )}
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  const dialogContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-labelledby="confirm-dialog-title"
      className={`vespera-modal-backdrop fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4 ${
        open ? 'is-open' : ''
      }`}
      onClick={onCancel}
    >
      <div
        className="vespera-modal-panel glass-panel w-full max-w-md rounded-[28px] p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-3 mt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-full glass-surface text-sm font-medium text-[var(--text-primary)] glass-press"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] px-5 py-2 rounded-full text-sm font-semibold glass-press ${
              destructive
                ? 'bg-rose-500 text-white hover:bg-rose-600'
                : 'bg-[var(--accent)] text-[var(--accent-fg)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return dialogContent;
  return createPortal(dialogContent, document.body);
};

export const OfflineStatusIndicator: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isOnline } = useMusicApp();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2 rounded-[14px] border border-amber-400/35 bg-amber-500/15 text-amber-200 ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-xs'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span className="font-medium whitespace-nowrap">
        {compact ? 'Offline' : 'Offline — Local library remains playable'}
      </span>
    </div>
  );
};

export const ToastSystem: React.FC = () => {
  const { toasts, dismissToast } = useMusicApp();
  const [exitingIds, setExitingIds] = useState<Record<string, boolean>>({});

  if (toasts.length === 0) return null;

  const handleClose = (id: string) => {
    setExitingIds((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      dismissToast(id);
      setExitingIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 180);
  };

  return (
    <div
      aria-live="polite"
      className="fixed top-[calc(env(safe-area-inset-top,0px)+64px)] lg:top-20 right-3 sm:right-6 z-[90] flex flex-col gap-2.5 w-[min(360px,calc(100vw-24px))] pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error' || toast.kind === 'warning'
              ? AlertCircle
              : Info;
        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-400'
            : toast.kind === 'error'
              ? 'text-rose-400'
              : toast.kind === 'warning'
                ? 'text-amber-300'
                : 'text-[var(--accent)]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`vespera-toast pointer-events-auto glass-panel rounded-[20px] p-3.5 flex items-start gap-3 ${
              exitingIds[toast.id] ? 'is-exiting' : ''
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                  {toast.description}
                </p>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={toast.onAction}
                  className="mt-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleClose(toast.id)}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
