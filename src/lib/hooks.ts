import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { getItem, setItem } from './storage';
import { parseViewState, serializeViewState, type ViewState } from '../data/urlState';
import type { FilterGroupId } from '../data/model';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', cb);
      return () => mql.removeEventListener('change', cb);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1280px)');
export const useIsLarge = () => useMediaQuery('(min-width: 1024px)');
export const useIsTablet = () => useMediaQuery('(min-width: 768px)');

// ---------------------------------------------------------------- theme

export type ThemePref = 'light' | 'dark' | 'system';

export function useTheme(): [ThemePref, (t: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>(() => (getItem('local', 'theme') as ThemePref) || 'system');
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  useEffect(() => {
    const dark = pref === 'dark' || (pref === 'system' && systemDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [pref, systemDark]);
  const update = useCallback((t: ThemePref) => {
    setItem('local', 'theme', t);
    setPref(t);
  }, []);
  return [pref, update];
}

// ---------------------------------------------------------------- shortcuts preference

const shortcutListeners = new Set<() => void>();
export function shortcutsEnabled(): boolean {
  return getItem('local', 'shortcuts') !== 'off';
}
export function setShortcutsEnabled(on: boolean) {
  setItem('local', 'shortcuts', on ? 'on' : 'off');
  shortcutListeners.forEach((l) => l());
}
export function useShortcutsEnabled(): boolean {
  return useSyncExternalStore(
    (cb) => {
      shortcutListeners.add(cb);
      return () => shortcutListeners.delete(cb);
    },
    shortcutsEnabled,
    () => true,
  );
}

/** True when a single-character shortcut must not be intercepted. */
export function isTypingTarget(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (t.closest('[role="dialog"][aria-modal="true"], [role="menu"], [role="listbox"]')) return true;
  return false;
}

// ---------------------------------------------------------------- navigation state

export interface NavState {
  /** Opened from the dashboard results (responsive panel/drawer/page). */
  fromResults?: boolean;
  /** Service ids of the assessments this one was opened from (provider links). */
  parents?: string[];
  /** Category of the tile that opened the service. */
  originCategory?: string;
}

export function useNavState(): NavState {
  const location = useLocation();
  return (location.state as NavState | null) ?? {};
}

// ---------------------------------------------------------------- URL view state

export function useViewState(options: Record<FilterGroupId, string[]>) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const parsed = useMemo(() => parseViewState(params, options), [params, options]);
  const endpoint = params.get('endpoint') ?? undefined;

  const update = useCallback(
    (next: Partial<ViewState>, opts: { push?: boolean; pathname?: string } = {}) => {
      const state = { ...parsed.state, ...next };
      navigate(
        { pathname: opts.pathname ?? location.pathname, search: serializeViewState(state, { endpoint }) },
        { replace: !opts.push, state: location.state },
      );
    },
    [parsed.state, navigate, location.pathname, location.state, endpoint],
  );

  /** Drops parameters that could not be applied. */
  const resetInvalid = useCallback(() => {
    navigate(
      { pathname: location.pathname, search: serializeViewState(parsed.state, { endpoint }) },
      { replace: true, state: location.state },
    );
  }, [navigate, location.pathname, location.state, parsed.state, endpoint]);

  return { state: parsed.state, invalid: parsed.invalid, update, resetInvalid, search: location.search, endpoint };
}
