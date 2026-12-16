import { AlertTriangle, X } from 'lucide-react';
import { useEffect } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#020817]/80 backdrop-blur-xs"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="relative z-10 w-full max-w-md rounded-lg border border-[#152852] bg-[#0A1633] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#152852] bg-[#060F24] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-4 w-4 ${
                tone === 'danger' ? 'text-rose-400' : 'text-amber-400'
              }`}
            />
            <h2 id="confirm-dialog-title" className="text-sm font-semibold text-slate-100">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-slate-400 hover:bg-[#152852] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 text-xs text-slate-300 leading-relaxed" id="confirm-dialog-desc">
          {description}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#152852] bg-[#060F24] px-5 py-3.5 text-xs">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#152852] bg-[#040C1E] px-3.5 py-1.5 font-medium text-slate-300 hover:border-[#0099FF]/50 hover:text-white"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-md px-3.5 py-1.5 font-semibold text-white transition-colors ${
              tone === 'danger'
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-amber-600 hover:bg-amber-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
