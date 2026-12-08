// The single shared module for derived UI values (Design.md §12): indexes, filtering,
// disjunctive counts, search, sorting, grouping and the summary counts.
// It counts and filters stored values. It never computes scores, criticality or statuses.
import type {
  AnyScore,
  Category,
  Dataset,
  Endpoint,
  Meta,
  ScoreKey,
  Service,
} from './types';

export const SCORE_KEYS: ScoreKey[] = ['5', '4', '3', '2', '1', '0', 'unknown', 'not-applicable'];
export const NUMERIC_SCORE_KEYS: ScoreKey[] = ['5', '4', '3', '2', '1', '0'];

export function scoreKey(score: AnyScore): ScoreKey {
  if (score.state === 'scored' && typeof score.value === 'number' && score.value >= 0 && score.value <= 5) {
    return String(score.value) as ScoreKey;
  }
  if (score.state === 'not-applicable') return 'not-applicable';
  return 'unknown';
}

export const isNumericKey = (k: ScoreKey) => k !== 'unknown' && k !== 'not-applicable';

// ---------------------------------------------------------------- filters

export type FilteredFacet = 'publicEndpoint' | 'privateEndpoint' | 'vnetIntegration' | 'serviceEndpoints';
export const FILTERED_FACETS: FilteredFacet[] = ['publicEndpoint', 'privateEndpoint', 'vnetIntegration', 'serviceEndpoints'];

export type FilterGroupId =
  | 'category'
  | 'score'
  | 'status'
  | 'endpointStatus'
  | 'provider'
  | 'fn'
  | 'enablement'
  | 'availability'
  | 'lifecycle'
  | 'evidence'
  | 'publicEndpoint'
  | 'privateEndpoint'
  | 'vnetIntegration'
  | 'serviceEndpoints';

export const FILTER_GROUPS: FilterGroupId[] = [
  'category',
  'score',
  'status',
  'endpointStatus',
  'provider',
  'fn',
  'enablement',
  'availability',
  'lifecycle',
  'evidence',
  'publicEndpoint',
  'privateEndpoint',
  'vnetIntegration',
  'serviceEndpoints',
];

/** Filters that must be satisfied by one endpoint (and, for algorithm filters, one item). */
export const ENDPOINT_GROUPS: FilterGroupId[] = ['endpointStatus', 'provider'];
export const ALGORITHM_GROUPS: FilterGroupId[] = ['fn', 'enablement', 'availability'];
export const TECHNICAL_GROUPS: FilterGroupId[] = FILTER_GROUPS.filter((g) => g !== 'category' && g !== 'score');

export type Filters = Record<FilterGroupId, string[]>;

export function emptyFilters(): Filters {
  return Object.fromEntries(FILTER_GROUPS.map((g) => [g, []])) as unknown as Filters;
}

export function activeFilterCount(filters: Filters): number {
  return FILTER_GROUPS.reduce((n, g) => n + filters[g].length, 0);
}

function has(values: string[], v: string | undefined): boolean {
  return values.length === 0 || (v !== undefined && values.includes(v));
}

function endpointMatches(e: Endpoint, f: Filters): boolean {
  return has(f.endpointStatus, e.readiness.status) && has(f.provider, e.readiness.provider?.kind);
}

/** Same-endpoint / same-item rule (Design.md §11). */
function matchesEndpointGroup(s: Service, f: Filters): boolean {
  const algoActive = f.fn.length + f.enablement.length + f.availability.length > 0;
  const epActive = f.endpointStatus.length + f.provider.length > 0;
  if (!algoActive && !epActive) return true;
  return s.endpoints.some((e) => {
    if (!endpointMatches(e, f)) return false;
    if (!algoActive) return true;
    return (e.algorithms.items ?? []).some(
      (i) => has(f.fn, i.function) && has(f.enablement, i.enablement) && has(f.availability, i.availability),
    );
  });
}

export function endpointHasCited(e: Endpoint): boolean {
  return e.sources.some((src) => src.role === 'cited');
}

function matchesEvidence(s: Service, values: string[]): boolean {
  if (values.length === 0) return true;
  return values.some((v) =>
    v === 'cited' ? s.endpoints.some(endpointHasCited) : s.endpoints.some((e) => !endpointHasCited(e)),
  );
}

export function matchesFilters(s: Service, f: Filters): boolean {
  return (
    (f.category.length === 0 || s.categories.some((c) => f.category.includes(c))) &&
    has(f.score, scoreKey(s.pqc.score)) &&
    has(f.status, s.pqc.status) &&
    has(f.lifecycle, s.lifecycle) &&
    matchesEvidence(s, f.evidence) &&
    FILTERED_FACETS.every((k) => has(f[k], s.connectivity[k].availability)) &&
    matchesEndpointGroup(s, f)
  );
}

/** Option values offered per filter group, in display order. */
export function filterOptions(meta: Meta, categories: Category[]): Record<FilterGroupId, string[]> {
  const v = meta.vocabularies;
  const ids = (list: { id: string }[]) => list.map((x) => x.id);
  const facet = ids(v.facetAvailability);
  return {
    category: categories.map((c) => c.id),
    score: [...SCORE_KEYS],
    status: ids(v.pqcStatuses).filter((s) => s !== 'mixed'),
    endpointStatus: ids(v.pqcStatuses),
    provider: ids(v.providerKinds),
    fn: ids(v.algorithmFunctions),
    enablement: ids(v.algorithmEnablement),
    availability: ids(v.algorithmAvailability),
    lifecycle: ['preview'],
    evidence: ['cited', 'checked-only'],
    publicEndpoint: facet,
    privateEndpoint: facet,
    vnetIntegration: facet,
    serviceEndpoints: facet,
  };
}

/** Values present anywhere in the dataset (other technical filters omit absent values). */
export function presentValues(services: Service[]): Record<FilterGroupId, Set<string>> {
  const out = Object.fromEntries(FILTER_GROUPS.map((g) => [g, new Set<string>()])) as unknown as Record<
    FilterGroupId,
    Set<string>
  >;
  for (const s of services) {
    s.categories.forEach((c) => out.category.add(c));
    out.score.add(scoreKey(s.pqc.score));
    out.status.add(s.pqc.status);
    if (s.lifecycle) out.lifecycle.add(s.lifecycle);
    for (const k of FILTERED_FACETS) out[k].add(s.connectivity[k].availability);
    for (const e of s.endpoints) {
      out.endpointStatus.add(e.readiness.status);
      if (e.readiness.provider) out.provider.add(e.readiness.provider.kind);
      out.evidence.add(endpointHasCited(e) ? 'cited' : 'checked-only');
      for (const i of e.algorithms.items ?? []) {
        out.fn.add(i.function);
        out.enablement.add(i.enablement);
        out.availability.add(i.availability);
      }
    }
  }
  return out;
}

/**
 * Disjunctive facet counts: for each option, the number of unique services matching the search,
 * all other groups and that option, ignoring the current selections in its own group.
 */
export function facetCounts(
  candidates: Service[],
  filters: Filters,
  options: Record<FilterGroupId, string[]>,
): Record<FilterGroupId, Record<string, number>> {
  const out = {} as Record<FilterGroupId, Record<string, number>>;
  for (const g of FILTER_GROUPS) {
    const others: Filters = { ...filters, [g]: [] };
    const pool = candidates.filter((s) => matchesFilters(s, others));
    const counts: Record<string, number> = {};
    for (const value of options[g]) {
      const single: Filters = { ...filters, [g]: [value] };
      counts[value] = pool.filter((s) => matchesFilters(s, single)).length;
    }
    out[g] = counts;
  }
  return out;
}

// ---------------------------------------------------------------- search

export interface SearchField {
  label: string;
  text: string;
  endpointId?: string;
}

export interface SearchEntry {
  basic: string;
  full: string;
  nameLower: string;
  basicFields: SearchField[];
  fullFields: SearchField[];
}

export const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function queryTerms(q: string): string[] {
  const n = normalize(q);
  return n ? Array.from(new Set(n.split(' '))) : [];
}

/** Plain-text approximation of inline Markdown for search excerpts. */
export function stripMarkdown(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1')
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSearchEntry(s: Service, meta: Meta, categoryName: (id: string) => string): SearchEntry {
  const basicFields: SearchField[] = [
    { label: 'Description', text: s.description },
    ...Object.entries(s.descriptionByCategory ?? {}).map(([cat, text]) => ({
      label: `Description (${categoryName(cat)})`,
      text,
    })),
    { label: 'PQC summary', text: s.pqc.summary },
    ...s.endpoints.map((e) => ({ label: 'Endpoint', text: e.title, endpointId: e.id })),
    ...s.endpoints.flatMap((e) =>
      (e.algorithms.items ?? []).map((i) => ({ label: 'Algorithm', text: i.name, endpointId: e.id })),
    ),
  ];
  const facetLabel = (k: string) => meta.vocabularies.connectivityKinds.find((c) => c.id === k)?.label ?? k;
  const extra: SearchField[] = [
    ...Object.entries(s.connectivity).map(([k, f]) => ({ label: `Connectivity: ${facetLabel(k)}`, text: f.text })),
    { label: 'Caveats', text: s.caveats },
    { label: 'Score rationale', text: s.pqc.score.rationale },
    ...s.endpoints.flatMap((e) => {
      const list: SearchField[] = [
        { label: 'Protocols', text: e.protocols, endpointId: e.id },
        { label: 'Algorithms', text: e.algorithms.text, endpointId: e.id },
      ];
      if (e.notes) list.push({ label: 'Endpoint notes', text: e.notes, endpointId: e.id });
      if (e.readiness.qualifier) list.push({ label: 'Qualifier', text: e.readiness.qualifier, endpointId: e.id });
      if (e.score.rationale) list.push({ label: 'Score rationale', text: e.score.rationale, endpointId: e.id });
      for (const i of e.algorithms.items ?? []) {
        if (i.note) list.push({ label: 'Algorithm note', text: i.note, endpointId: e.id });
      }
      return list;
    }),
  ];
  const fullFields = [...basicFields, ...extra];
  const join = (fields: SearchField[]) => normalize([s.name, ...fields.map((f) => f.text)].join(' \u0000 '));
  return {
    basic: join(basicFields),
    full: join(fullFields),
    nameLower: normalize(s.name),
    basicFields,
    fullFields,
  };
}

export function matchesSearch(entry: SearchEntry, terms: string[], all: boolean): boolean {
  if (terms.length === 0) return true;
  const hay = all ? entry.full : entry.basic;
  return terms.every((t) => hay.includes(t));
}

export interface MatchInfo {
  label: string;
  excerpt: string;
}

/** "Matched in" for results whose match is not (only) in the name. */
export function matchInfo(entry: SearchEntry, terms: string[], all: boolean): MatchInfo | null {
  if (terms.length === 0) return null;
  const missing = terms.filter((t) => !entry.nameLower.includes(t));
  if (missing.length === 0) return null;
  const fields = all ? entry.fullFields : entry.basicFields;
  for (const f of fields) {
    const lower = normalize(f.text);
    const hit = missing.find((t) => lower.includes(t));
    if (!hit) continue;
    const plain = stripMarkdown(f.text);
    const idx = plain.toLowerCase().indexOf(hit);
    let excerpt = plain;
    if (plain.length > 90) {
      const start = Math.max(0, (idx < 0 ? 0 : idx) - 30);
      excerpt = `${start > 0 ? '…' : ''}${plain.slice(start, start + 90)}${start + 90 < plain.length ? '…' : ''}`;
    }
    return { label: f.label, excerpt };
  }
  return null;
}

/** Endpoints whose searchable fields contain any query term (opened automatically in details). */
export function matchingEndpointIds(entry: SearchEntry, terms: string[], all: boolean): string[] {
  if (terms.length === 0) return [];
  const fields = all ? entry.fullFields : entry.basicFields;
  const ids = new Set<string>();
  for (const f of fields) {
    if (!f.endpointId) continue;
    const lower = normalize(f.text);
    if (terms.some((t) => lower.includes(t))) ids.add(f.endpointId);
  }
  return [...ids];
}

// ---------------------------------------------------------------- sorting and grouping

export type SortKey = 'catalog' | 'name-asc' | 'name-desc' | 'score-desc' | 'score-asc' | 'coverage';
export const SORT_KEYS: SortKey[] = ['catalog', 'name-asc', 'name-desc', 'score-desc', 'score-asc', 'coverage'];
export type GroupBy = 'category' | 'score';
export type ViewMode = 'heatmap' | 'table';

/** Catalog order exists only for the Category heatmap; elsewhere the default is Name A-Z. */
export function effectiveSort(sort: SortKey | null, view: ViewMode, group: GroupBy): SortKey {
  const catalogAllowed = view === 'heatmap' && group === 'category';
  if (!sort) return catalogAllowed ? 'catalog' : 'name-asc';
  if (sort === 'catalog' && !catalogAllowed) return 'name-asc';
  return sort;
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function byName(a: Service, b: Service): number {
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function scoreRank(s: Service, direction: 1 | -1): number {
  const k = scoreKey(s.pqc.score);
  if (k === 'unknown') return 1000;
  if (k === 'not-applicable') return 1001;
  return direction * Number(k);
}

export function compareServices(sort: SortKey): ((a: Service, b: Service) => number) | null {
  switch (sort) {
    case 'name-asc':
      return byName;
    case 'name-desc':
      return (a, b) => -byName(a, b) || (a.id < b.id ? -1 : 1);
    case 'score-desc':
      return (a, b) => scoreRank(a, -1) - scoreRank(b, -1) || byName(a, b);
    case 'score-asc':
      return (a, b) => scoreRank(a, 1) - scoreRank(b, 1) || byName(a, b);
    case 'coverage':
      return (a, b) =>
        b.pqc.score.coverage.scored - a.pqc.score.coverage.scored ||
        b.pqc.score.coverage.relevant - a.pqc.score.coverage.relevant ||
        byName(a, b);
    default:
      return null;
  }
}

export interface Group {
  key: string;
  kind: GroupBy;
  services: Service[];
  /** Category groups: all services listed in the category (unfiltered), for context. */
  totalInGroup?: number;
}

export function buildGroups(
  results: Service[],
  categories: Category[],
  byId: Map<string, Service>,
  group: GroupBy,
  sort: SortKey,
  selectedCategories: string[],
): Group[] {
  const resultSet = new Set(results.map((s) => s.id));
  const cmp = compareServices(sort);
  if (group === 'score') {
    return SCORE_KEYS.map((k) => {
      const list = results.filter((s) => scoreKey(s.pqc.score) === k);
      return { key: k, kind: 'score' as const, services: cmp ? [...list].sort(cmp) : list };
    }).filter((g) => g.services.length > 0);
  }
  const groups: Group[] = [];
  for (const c of categories) {
    if (selectedCategories.length && !selectedCategories.includes(c.id)) continue;
    const list = c.serviceIds.filter((id) => resultSet.has(id)).map((id) => byId.get(id)!);
    if (list.length === 0) continue;
    groups.push({
      key: c.id,
      kind: 'category',
      services: cmp ? [...list].sort(cmp) : list,
      totalInGroup: c.serviceIds.length,
    });
  }
  return groups;
}

/** Canonical unique-service order for export and Previous/Next (Design.md §11). */
export function canonicalOrder(results: Service[], groups: Group[], sort: SortKey): Service[] {
  const cmp = compareServices(sort);
  if (cmp) return [...results].sort(cmp);
  const seen = new Set<string>();
  const out: Service[] = [];
  for (const g of groups) {
    for (const s of g.services) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        out.push(s);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- summary

export interface Summary {
  total: number;
  byScore: Record<ScoreKey, number>;
  numeric: number;
  relevant: number;
  numericIncomplete: number;
  endpoints: number;
  listings: number;
  requiringConfig: number;
}

export function summarize(services: Service[]): Summary {
  const byScore = Object.fromEntries(SCORE_KEYS.map((k) => [k, 0])) as Record<ScoreKey, number>;
  let numericIncomplete = 0;
  let endpoints = 0;
  let listings = 0;
  for (const s of services) {
    const k = scoreKey(s.pqc.score);
    byScore[k] += 1;
    if (isNumericKey(k) && s.pqc.score.coverage.scored < s.pqc.score.coverage.relevant) numericIncomplete += 1;
    endpoints += s.endpoints.length;
    listings += s.categories.length;
  }
  const numeric = NUMERIC_SCORE_KEYS.reduce((n, k) => n + byScore[k], 0);
  return {
    total: services.length,
    byScore,
    numeric,
    relevant: services.length - byScore['not-applicable'],
    numericIncomplete,
    endpoints,
    listings,
    requiringConfig: byScore['4'] + byScore['3'],
  };
}

export function countByScore(services: Service[]): Record<ScoreKey, number> {
  const out = Object.fromEntries(SCORE_KEYS.map((k) => [k, 0])) as Record<ScoreKey, number>;
  for (const s of services) out[scoreKey(s.pqc.score)] += 1;
  return out;
}

// ---------------------------------------------------------------- indexes

export interface Indexes {
  byId: Map<string, Service>;
  categoryById: Map<string, Category>;
  search: Map<string, SearchEntry>;
  options: Record<FilterGroupId, string[]>;
  present: Record<FilterGroupId, Set<string>>;
  summary: Summary;
}

export function buildIndexes(data: Dataset): Indexes {
  const byId = new Map(data.services.map((s) => [s.id, s]));
  const categoryById = new Map(data.categories.map((c) => [c.id, c]));
  const categoryName = (id: string) => categoryById.get(id)?.name ?? id;
  const search = new Map(data.services.map((s) => [s.id, buildSearchEntry(s, data.meta, categoryName)]));
  return {
    byId,
    categoryById,
    search,
    options: filterOptions(data.meta, data.categories),
    present: presentValues(data.services),
    summary: summarize(data.services),
  };
}

export interface ResultSet {
  /** Services matching the search only (before filters). */
  searchMatches: Service[];
  /** Services matching search and filters. */
  results: Service[];
  counts: Record<FilterGroupId, Record<string, number>>;
}

export function computeResults(
  data: Dataset,
  idx: Indexes,
  q: string,
  searchAll: boolean,
  filters: Filters,
): ResultSet {
  const terms = queryTerms(q);
  const searchMatches = terms.length
    ? data.services.filter((s) => matchesSearch(idx.search.get(s.id)!, terms, searchAll))
    : data.services;
  const results = searchMatches.filter((s) => matchesFilters(s, filters));
  const counts = facetCounts(searchMatches, filters, idx.options);
  return { searchMatches, results, counts };
}
