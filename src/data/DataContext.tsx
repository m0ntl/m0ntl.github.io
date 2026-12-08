import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DataLoadError, loadDataset } from './load';
import { buildIndexes, type Indexes } from './model';
import type { Dataset, Meta, ScoreKey, VocabEntry } from './types';

export type LoadState =
  | { status: 'loading' }
  | { status: 'error'; error: DataLoadError }
  | { status: 'ready'; data: Dataset; idx: Indexes };

const DataContext = createContext<{ state: LoadState; retry: () => void }>({
  state: { status: 'loading' },
  retry: () => {},
});

export function DataProvider({ children, loader = loadDataset }: { children: ReactNode; loader?: () => Promise<Dataset> }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    loader()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data, idx: buildIndexes(data) });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e instanceof DataLoadError ? e : new DataLoadError('malformed', (e as Error)?.message ?? String(e));
        setState({ status: 'error', error: err });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, loader]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const value = useMemo(() => ({ state, retry }), [state, retry]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  return useContext(DataContext);
}

/** Only call below a component that has checked status === 'ready'. */
export function useReadyData(): { data: Dataset; idx: Indexes } {
  const { state } = useContext(DataContext);
  if (state.status !== 'ready') throw new Error('Data not loaded');
  return { data: state.data, idx: state.idx };
}

// ---------------------------------------------------------------- vocabulary lookups

type VocabName = Exclude<keyof Meta['vocabularies'], 'connectivityKinds' | 'pqcStatuses'> | 'pqcStatuses' | 'connectivityKinds';

export function vocabEntry(meta: Meta, vocab: VocabName, id: string): VocabEntry | undefined {
  const list = meta.vocabularies[vocab] as VocabEntry[];
  return list.find((e) => e.id === id);
}

export function vocabLabel(meta: Meta, vocab: VocabName, id: string): string {
  return vocabEntry(meta, vocab, id)?.label ?? id;
}

/** Score labels: numeric values from scoreValues, states from scoreStates (both in meta.json). */
export function scoreLabel(meta: Meta, key: ScoreKey): string {
  if (key === 'unknown' || key === 'not-applicable') return vocabLabel(meta, 'scoreStates', key);
  return vocabLabel(meta, 'scoreValues', key);
}

export function scoreDefinition(meta: Meta, key: ScoreKey): string {
  if (key === 'unknown' || key === 'not-applicable') return vocabEntry(meta, 'scoreStates', key)?.description ?? '';
  return vocabEntry(meta, 'scoreValues', key)?.description ?? '';
}
