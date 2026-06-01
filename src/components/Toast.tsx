import { useEffect } from "react";
import { Check, AlertCircle, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export default function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div key={toast.id}>
          <ToastItem toast={toast} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 2800);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const styles = {
    success: "border-emerald-200/80 dark:border-emerald-900/50",
    error: "border-rose-200/80 dark:border-rose-900/50",
    info: "border-[var(--color-border)]",
  }[toast.type];

  const icons = {
    success: <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
    error: <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
    info: <Info className="w-4 h-4 text-[var(--color-accent)]" />,
  };

  return (
    <div
      className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border glass-panel animate-fade-in ${styles}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icons[toast.type]}
        <p className="text-sm font-medium text-[var(--color-ink)] truncate">
          {toast.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="p-1 rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-border)]/50 focus-ring shrink-0"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
