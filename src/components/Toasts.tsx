import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Info, X } from 'lucide-react';

export interface ToastInput {
  message: ReactNode;
  kind?: 'info' | 'error';
  /** Errors and messages requiring action persist until closed. */
  persist?: boolean;
  icon?: ReactNode;
}

interface ToastItem extends ToastInput {
  id: number;
}

const ToastContext = createContext<(t: ToastInput) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (t: ToastInput) => {
      const id = next.current++;
      setItems((list) => [...list.slice(-2), { ...t, id }]);
      if (!t.persist && t.kind !== 'error') setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);
  const polite = items.filter((t) => t.kind !== 'error');
  const errors = items.filter((t) => t.kind === 'error');
  const render = (t: ToastItem) => (
    <div key={t.id} className="toast raised pointer-events-auto flex max-w-[calc(100vw-2rem)] items-start gap-3 rounded-[10px] px-4 py-3 text-sm">
      <span className="mt-0.5 text-accent">{t.icon ?? <Info size={18} strokeWidth={1.75} aria-hidden="true" />}</span>
      <div className="min-w-0 flex-1">{t.message}</div>
      {(t.persist || t.kind === 'error') && (
        <button type="button" className="btn btn-ghost btn-icon -my-2 -mr-2" onClick={() => dismiss(t.id)} aria-label="Dismiss message">
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4 no-print">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-2">
          {polite.map(render)}
        </div>
        <div role="alert" className="flex flex-col items-center gap-2">
          {errors.map(render)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}
