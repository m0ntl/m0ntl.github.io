// Remembers where a service was opened from, so closing it restores scroll and focus (Design.md §5.8).
export interface ReturnContext {
  tileKey?: string;
  serviceId: string;
  scrollY: number;
}

let current: ReturnContext | null = null;

export function setReturnContext(ctx: ReturnContext) {
  current = ctx;
}

export function getReturnContext(): ReturnContext | null {
  return current;
}

export function clearReturnContext() {
  current = null;
}

/** Per-history-entry UI memory (scroll position, expanded endpoints) for Back/Forward. */
const entryMemory = new Map<string, { scrollY?: number; panelScroll?: number; expanded?: string[] }>();

export function rememberEntry(key: string, patch: { scrollY?: number; panelScroll?: number; expanded?: string[] }) {
  entryMemory.set(key, { ...entryMemory.get(key), ...patch });
}

export function recallEntry(key: string) {
  return entryMemory.get(key);
}
