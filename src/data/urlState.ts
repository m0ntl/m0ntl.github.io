// Dashboard state <-> URL query string (inside the hash). Defaults are omitted (Design.md §8).
import {
  FILTER_GROUPS,
  SORT_KEYS,
  emptyFilters,
  type FilterGroupId,
  type Filters,
  type GroupBy,
  type SortKey,
  type ViewMode,
} from './model';

export type Density = 'comfortable' | 'compact' | 'overview';

export interface ViewState {
  q: string;
  searchAll: boolean;
  filters: Filters;
  view: ViewMode;
  density: Density;
  group: GroupBy;
  sort: SortKey | null;
}

export const PARAM_FOR_GROUP: Record<FilterGroupId, string> = {
  category: 'cat',
  score: 'score',
  status: 'status',
  endpointStatus: 'ep',
  provider: 'prov',
  fn: 'fn',
  enablement: 'en',
  availability: 'av',
  lifecycle: 'life',
  evidence: 'ev',
  publicEndpoint: 'pub',
  privateEndpoint: 'pe',
  vnetIntegration: 'vnet',
  serviceEndpoints: 'se',
};

/** Non-dashboard parameters that may legitimately appear in a service URL. */
const OTHER_PARAMS = new Set(['endpoint']);

export function defaultViewState(): ViewState {
  return {
    q: '',
    searchAll: false,
    filters: emptyFilters(),
    view: 'heatmap',
    density: 'comfortable',
    group: 'category',
    sort: null,
  };
}

export interface ParseResult {
  state: ViewState;
  /** Parameters or values that were ignored because they are not valid. */
  invalid: string[];
}

export function parseViewState(
  search: string | URLSearchParams,
  options: Record<FilterGroupId, string[]>,
): ParseResult {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const state = defaultViewState();
  const invalid: string[] = [];
  const known = new Set<string>(['q', 'all', 'view', 'density', 'group', 'sort', ...OTHER_PARAMS]);

  state.q = params.get('q') ?? '';
  const all = params.get('all');
  if (all !== null) {
    if (all === '1') state.searchAll = true;
    else invalid.push(`all=${all}`);
  }
  const view = params.get('view');
  if (view !== null) {
    if (view === 'table' || view === 'heatmap') state.view = view;
    else invalid.push(`view=${view}`);
  }
  const density = params.get('density');
  if (density !== null) {
    if (density === 'compact' || density === 'overview' || density === 'comfortable') state.density = density;
    else invalid.push(`density=${density}`);
  }
  const group = params.get('group');
  if (group !== null) {
    if (group === 'score' || group === 'category') state.group = group;
    else invalid.push(`group=${group}`);
  }
  const sort = params.get('sort');
  if (sort !== null) {
    if ((SORT_KEYS as string[]).includes(sort)) state.sort = sort as SortKey;
    else invalid.push(`sort=${sort}`);
  }
  for (const g of FILTER_GROUPS) {
    const name = PARAM_FOR_GROUP[g];
    known.add(name);
    const raw = params.get(name);
    if (raw === null) continue;
    const values = raw.split(',').filter(Boolean);
    for (const v of values) {
      if (options[g].includes(v)) {
        if (!state.filters[g].includes(v)) state.filters[g].push(v);
      } else {
        invalid.push(`${name}=${v}`);
      }
    }
    // Keep a stable option order regardless of URL order.
    state.filters[g].sort((a, b) => options[g].indexOf(a) - options[g].indexOf(b));
  }
  for (const key of params.keys()) {
    if (!known.has(key)) invalid.push(key);
  }
  return { state, invalid };
}

export function serializeViewState(state: ViewState, extra?: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  if (state.q.trim()) p.set('q', state.q);
  if (state.searchAll) p.set('all', '1');
  for (const g of FILTER_GROUPS) {
    if (state.filters[g].length) p.set(PARAM_FOR_GROUP[g], state.filters[g].join(','));
  }
  if (state.view !== 'heatmap') p.set('view', state.view);
  if (state.density !== 'comfortable') p.set('density', state.density);
  if (state.group !== 'category') p.set('group', state.group);
  if (state.sort) p.set('sort', state.sort);
  for (const [k, v] of Object.entries(extra ?? {})) if (v) p.set(k, v);
  const s = p.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : '';
}
