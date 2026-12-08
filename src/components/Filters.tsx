import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useReadyData, vocabLabel } from '../data/DataContext';
import { ALGORITHM_GROUPS, ENDPOINT_GROUPS, FILTERED_FACETS, TECHNICAL_GROUPS, type FilterGroupId, type Filters } from '../data/model';
import type { Dataset, ScoreKey } from '../data/types';
import { formatNumber } from '../lib/format';
import { ScoreBadge } from './primitives';

export const GROUP_LABELS: Record<FilterGroupId, string> = {
  category: 'Category',
  score: 'Score',
  status: 'Service PQC status',
  endpointStatus: 'Endpoint PQC status',
  provider: 'Provider',
  fn: 'Algorithm function',
  enablement: 'Algorithm enablement',
  availability: 'Algorithm availability',
  lifecycle: 'Lifecycle',
  evidence: 'Evidence',
  publicEndpoint: 'Public endpoint',
  privateEndpoint: 'Private endpoint',
  vnetIntegration: 'VNet integration',
  serviceEndpoints: 'Service endpoints',
};

export function optionLabel(data: Dataset, group: FilterGroupId, value: string): string {
  const m = data.meta;
  switch (group) {
    case 'category':
      return data.categories.find((c) => c.id === value)?.name ?? value;
    case 'score':
      return value === 'unknown' || value === 'not-applicable'
        ? vocabLabel(m, 'scoreStates', value)
        : `${value} · ${vocabLabel(m, 'scoreValues', value)}`;
    case 'status':
    case 'endpointStatus':
      return vocabLabel(m, 'pqcStatuses', value);
    case 'provider':
      return vocabLabel(m, 'providerKinds', value);
    case 'fn':
      return vocabLabel(m, 'algorithmFunctions', value);
    case 'enablement':
      return vocabLabel(m, 'algorithmEnablement', value);
    case 'availability':
      return vocabLabel(m, 'algorithmAvailability', value);
    case 'lifecycle':
      return 'Service preview';
    case 'evidence':
      return value === 'cited' ? 'Has cited sources' : 'Checked sources only';
    default:
      return vocabLabel(m, 'facetAvailability', value);
  }
}

function Disclosure({
  title,
  defaultOpen,
  forceOpen,
  children,
  level = 'group',
  badge,
}: {
  title: string;
  defaultOpen: boolean;
  forceOpen?: boolean;
  children: ReactNode;
  level?: 'group' | 'section';
  badge?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const isOpen = open || !!forceOpen;
  return (
    <div className={level === 'section' ? 'border-t border-line pt-2' : ''}>
      <button
        type="button"
        className={`flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left ${
          level === 'section' ? 'text-base font-semibold' : 'text-sm font-semibold'
        }`}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setOpen(!isOpen)}
      >
        <ChevronRight size={16} strokeWidth={1.75} className="chevron" aria-hidden="true" />
        <span className="flex-1">{title}</span>
        {badge ? <span className="chip tabular">{badge} selected</span> : null}
      </button>
      <div id={id} hidden={!isOpen} className="pb-2 pl-1">
        {children}
      </div>
    </div>
  );
}

export function FilterPanel({
  filters,
  counts,
  onChange,
  idPrefix,
}: {
  filters: Filters;
  counts: Record<FilterGroupId, Record<string, number>>;
  onChange: (group: FilterGroupId, values: string[]) => void;
  idPrefix: string;
}) {
  const { data, idx } = useReadyData();
  const servicesWithItems = useMemo(
    () => data.services.filter((s) => s.endpoints.some((e) => e.algorithms.items?.length)).length,
    [data.services],
  );
  const technicalActive = TECHNICAL_GROUPS.some((g) => filters[g].length > 0);

  const visibleOptions = (g: FilterGroupId) =>
    idx.options[g].filter((v) => g === 'score' || g === 'category' || idx.present[g].has(v) || filters[g].includes(v));

  const optionList = (g: FilterGroupId) => (
    <fieldset className="grid gap-0.5">
      <legend className="sr-only">{GROUP_LABELS[g]}</legend>
      {visibleOptions(g).map((v) => {
        const checked = filters[g].includes(v);
        const n = counts[g]?.[v] ?? 0;
        const disabled = !checked && n === 0;
        const inputId = `${idPrefix}-${g}-${v}`;
        return (
          <label
            key={v}
            htmlFor={inputId}
            className={`flex min-h-11 items-center gap-2.5 rounded-md px-1 text-sm ${disabled ? 'text-muted' : 'cursor-pointer hover:bg-accent-subtle'}`}
          >
            <input
              id={inputId}
              type="checkbox"
              className="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(g, checked ? filters[g].filter((x) => x !== v) : [...filters[g], v])}
            />
            <span className="min-w-0 flex-1">
              {g === 'score' ? <ScoreBadge score={v as ScoreKey} size="sm" /> : optionLabel(data, g, v)}
            </span>
            <span className="tabular text-xs text-muted" aria-label={`${formatNumber(n)} services`}>
              {formatNumber(n)}
            </span>
          </label>
        );
      })}
    </fieldset>
  );

  const group = (g: FilterGroupId, defaultOpen = false) => (
    <Disclosure key={g} title={GROUP_LABELS[g]} defaultOpen={defaultOpen || filters[g].length > 0} badge={filters[g].length}>
      {optionList(g)}
    </Disclosure>
  );

  return (
    <div className="grid gap-1">
      <p className="text-xs text-muted">
        Counts are unique services matching your search and the other filters. Options in one group combine with OR;
        different groups combine with AND.
      </p>
      {group('category', true)}
      {group('score', true)}
      <Disclosure title="Technical filters" defaultOpen={technicalActive} forceOpen={technicalActive} level="section">
        {group('status')}
        <div className="mt-2 rounded-md border border-line p-2">
          <p className="text-sm font-semibold">Matching endpoint / algorithm</p>
          <p className="mt-1 text-xs text-muted">
            Selected endpoint conditions must hold on the same endpoint. Algorithm conditions must hold on one documented
            algorithm item of that endpoint. Algorithm filters search only the structured post-quantum items documented for{' '}
            {servicesWithItems} services, not all cryptography a product uses.
          </p>
          {ENDPOINT_GROUPS.map((g) => group(g))}
          {ALGORITHM_GROUPS.map((g) => group(g))}
        </div>
        {group('lifecycle')}
        {group('evidence')}
        <div className="mt-2">
          <p className="text-sm font-semibold">Connectivity</p>
          <p className="mt-1 text-xs text-muted">
            Indexed from the opening words of each facet text; the assessment shows the full text. “See text” means the
            text is qualified or descriptive.
          </p>
          {FILTERED_FACETS.map((g) => group(g))}
        </div>
      </Disclosure>
    </div>
  );
}
