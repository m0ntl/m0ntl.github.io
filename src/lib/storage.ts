// Browser storage with an in-memory fallback (Design.md §8: the site stays usable without storage).
type Area = 'local' | 'session';

const memory: Record<Area, Map<string, string>> = { local: new Map(), session: new Map() };
const failed = new Set<Area>();
const listeners = new Set<() => void>();

function area(kind: Area): Storage | null {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    const probe = '__pqc_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    if (!failed.has(kind)) {
      failed.add(kind);
      listeners.forEach((l) => l());
    }
    return null;
  }
}

const PREFIX = 'pqc-azure:';

export function getItem(kind: Area, key: string): string | null {
  const s = area(kind);
  if (s) {
    try {
      return s.getItem(PREFIX + key);
    } catch {
      /* fall through */
    }
  }
  return memory[kind].get(key) ?? null;
}

export function setItem(kind: Area, key: string, value: string): void {
  memory[kind].set(key, value);
  const s = area(kind);
  if (!s) return;
  try {
    s.setItem(PREFIX + key, value);
  } catch {
    if (!failed.has(kind)) {
      failed.add(kind);
      listeners.forEach((l) => l());
    }
  }
}

export function storageUnavailable(): boolean {
  return failed.size > 0;
}

export function onStorageFailure(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper. */
export function resetStorageState(): void {
  failed.clear();
  memory.local.clear();
  memory.session.clear();
}
