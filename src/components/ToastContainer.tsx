import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 flex-shrink-0" />
          );

        const accentBorder =
          toast.type === 'success'
            ? 'border-emerald-500/40'
            : toast.type === 'error'
            ? 'border-rose-500/40'
            : 'border-slate-700';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto animate-toast-in flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-slate-900 border ${accentBorder} shadow-lg text-xs text-slate-100`}
          >
            <div className="mt-0.5">{icon}</div>
            <p className="flex-1 leading-relaxed break-words">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Close notification"
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors flex-shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
