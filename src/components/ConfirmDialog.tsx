import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Check, Info, Loader2, Trash2, X } from 'lucide-react';

export type ConfirmTone = 'danger' | 'warning' | 'default';

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  /** Ikona akcji (domyślnie zależna od tonu). */
  icon?: React.ComponentType<{ className?: string }>;
}

interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const TONE_STYLES: Record<ConfirmTone, { badge: string; button: string; ring: string }> = {
  danger: {
    badge: 'bg-[#ff3d1f]/15 text-[#ff7a63]',
    button: 'bg-[#ff3d1f] text-white hover:brightness-110',
    ring: 'focus-visible:ring-[#ff3d1f]/60',
  },
  warning: {
    badge: 'bg-[#ffe600]/15 text-[#ffe600]',
    button: 'bg-[#ffe600] text-[#101319] hover:brightness-110',
    ring: 'focus-visible:ring-[#ffe600]/60',
  },
  default: {
    badge: 'bg-[#00d8ff]/15 text-[#7cecff]',
    button: 'bg-[#00d8ff] text-[#06212a] hover:brightness-110',
    ring: 'focus-visible:ring-[#00d8ff]/60',
  },
};

const DEFAULT_ICONS: Record<ConfirmTone, React.ComponentType<{ className?: string }>> = {
  danger: Trash2,
  warning: AlertTriangle,
  default: Info,
};

/**
 * Zamiennik `window.confirm` — spójny wizualnie, dostępny i obsługujący
 * operacje asynchroniczne (pokazuje stan „busy” zamiast zamrażać UI).
 *
 * Natywne okno blokowało całą stronę, nie dało się go ostylować i wyglądało
 * obco na telefonie. Komponent:
 *  - ma `role="dialog"`, `aria-modal` i opis powiązany przez `aria-describedby`,
 *  - zamyka się klawiszem Escape i klikiem w tło,
 *  - przenosi fokus na przycisk potwierdzenia i przywraca go po zamknięciu,
 *  - blokuje przewijanie tła.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Potwierdź',
  cancelLabel = 'Anuluj',
  tone = 'warning',
  icon,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 40);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !working) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [open, busy, working, onCancel]);

  const handleConfirm = useCallback(async () => {
    const result = onConfirm();
    if (result instanceof Promise) {
      setWorking(true);
      try {
        await result;
      } finally {
        setWorking(false);
      }
    }
  }, [onConfirm]);

  if (!open) return null;

  const styles = TONE_STYLES[tone];
  const Icon = icon ?? DEFAULT_ICONS[tone];
  const disabled = busy || working;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !disabled) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="w-full max-w-md rounded-t-3xl border border-[#2a3142] bg-[#141821] p-5 text-[#f4f5f7] shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${styles.badge}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-black leading-snug sm:text-lg">
              {title}
            </h2>
            {description && (
              <div id={descId} className="mt-1.5 text-sm leading-relaxed text-slate-300">
                {description}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={disabled}
            aria-label="Zamknij"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-[#1e2330] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2a3142] px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-[#1e2330] active:scale-[0.98] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={handleConfirm}
            disabled={disabled}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 ${styles.button} ${styles.ring} disabled:opacity-60`}
          >
            {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Hook do wygodnego użycia w miejscach, gdzie wcześniej był `window.confirm`.
 *
 * ```tsx
 * const { confirm, dialog } = useConfirm();
 * ...
 * if (await confirm({ title: 'Usunąć?', tone: 'danger' })) remove();
 * ...
 * return <>{dialog} ...</>;
 * ```
 */
export function useConfirm() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setOptions(next);
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  const dialog = (
    <ConfirmDialog
      open={Boolean(options)}
      title={options?.title ?? ''}
      description={options?.description}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      tone={options?.tone}
      icon={options?.icon}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );

  return { confirm, dialog };
}
