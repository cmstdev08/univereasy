import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useToast, type ToastVariant } from '@/contexts/ToastContext';

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; iconColor: string; Icon: typeof Info }
> = {
  success: {
    border: 'border-l-4 border-l-[var(--color-success)]',
    iconColor: 'text-[var(--color-success)]',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-l-4 border-l-[var(--color-danger)]',
    iconColor: 'text-[var(--color-danger)]',
    Icon: AlertCircle,
  },
  warning: {
    border: 'border-l-4 border-l-[var(--color-warning)]',
    iconColor: 'text-[var(--color-warning)]',
    Icon: TriangleAlert,
  },
  info: {
    border: 'border-l-4 border-l-[var(--color-primary)]',
    iconColor: 'text-[var(--color-primary)]',
    Icon: Info,
  },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-4 z-[60] flex w-full max-w-sm flex-col gap-2.5"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        const Icon = style.Icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto saltmoor-card bg-[var(--bg-surface)] p-3.5 shadow-lg flex items-start gap-3 ${style.border}`}
          >
            <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${style.iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Đóng thông báo"
              className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
