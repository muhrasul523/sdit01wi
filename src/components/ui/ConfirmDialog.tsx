import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Ya, Hapus',
  cancelLabel = 'Batal',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClick={onCancel}
    >
      <div
        className="animate-modal-enter prism-glass w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl border border-rose-300/60 dark:border-rose-800/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2
                id="confirm-dialog-title"
                className="text-base font-extrabold text-slate-900 dark:text-sky-50"
              >
                {title}
              </h2>
              <p
                id="confirm-dialog-desc"
                className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80 leading-relaxed"
              >
                {message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup peringatan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-sky-200/60 dark:border-cyan-900/50">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-sky-200/80 dark:border-cyan-800/50 bg-white/85 dark:bg-slate-900/75 px-4 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 text-xs font-bold text-white shadow-sm cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
