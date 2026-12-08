import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import * as Popover from '@radix-ui/react-popover';
import * as Dialog from '@radix-ui/react-dialog';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import {
  ArrowUp,
  Download,
  LayoutGrid,
  ListFilter,
  Search,
  SlidersHorizontal,
  Table2,
  X,
  Rows3,
} from 'lucide-react';
import { useReadyData } from '../data/DataContext';
import { FILTER_GROUPS, activeFilterCount, emptyFilters, type FilterGroupId, type Filters, type GroupBy, type SortKey, type ViewMode, type Group } from '../data/model';
import type { Density, ViewState } from '../data/urlState';
import { FilterPanel, GROUP_LABELS, optionLabel } from './Filters';
import { getItem, setItem } from '../lib/storage';
import { download, toCsv, toJson } from '../data/export';
import type { Service } from '../data/types';
import { useToast } from './Toasts';
import { categoryIcon } from '../visual/encodings';

const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

// ---------------------------------------------------------------- intro

export function IntroBanner() {
  const { idx } = useReadyData();
  const [dismissed, setDismissed] = useState(() => getItem('local', 'intro-dismissed') === '1');
  if (dismissed) return null;
  const s = idx.summary;
  return (
    <div className="flex items-start gap-3 rounded-[10px] border border-line bg-surface px-3 py-2 sm:px-4">
      <p className="min-w-0 flex-1 text-sm sm:text-[0.9375rem]">
        Based on official Microsoft documentation. Most services ({s.byScore.unknown} of {s.total}) are{' '}
        <strong>Unknown</strong>: not enough evidence to score, which does not mean unsupported.{' '}
        <Link to="/methodology" className="link">
          Methodology
        </Link>{' '}
        ·{' '}
        <Link to="/glossary" className="link">
          Glossary
        </Link>
      </p>
      <button
        type="button"
        className="btn btn-ghost btn-icon -my-2 -mr-2"
        aria-label="Dismiss introduction"
        onClick={() => {
          setItem('local', 'intro-dismissed', '1');
          setDismissed(true);
        }}
      >
        <X {...ICON} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- search

export const SearchBox = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (v: string) => void;
    onEnter: () => void;
    searchAll: boolean;
    onSearchAll: (v: boolean) => void;
    actions?: ReactNode;
  }
>(function SearchBox({ value, onChange, onEnter, searchAll, onSearchAll, actions }, ref) {
  return (
    <div className="grid min-w-0 flex-1 gap-1">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <label htmlFor="service-search" className="text-sm font-semibold">
          Search services
        </label>
        <span id="search-hint" className="text-xs text-muted">
          Service, acronym or algorithm, for example “AKS” or “ML-KEM”.
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[min(100%,16rem)] flex-1">
        <Search size={18} strokeWidth={1.75} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          ref={ref}
          id="service-search"
          type="search"
          className="input w-full pl-10 pr-11"
          value={value}
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. AKS or ML-KEM"
          aria-describedby="search-hint"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onEnter();
            }
          }}
        />
        {value && (
          <button
            type="button"
            className="btn btn-ghost btn-icon absolute right-0 top-0"
            aria-label="Clear search"
            onClick={() => {
              onChange('');
              (ref as React.RefObject<HTMLInputElement | null>)?.current?.focus();
            }}
          >
            <X {...ICON} />
          </button>
        )}
      </div>
      {actions}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-fg">
          <input type="checkbox" className="checkbox" checked={searchAll} onChange={(e) => onSearchAll(e.target.checked)} aria-describedby="search-all-hint" />
          Search all text
        </label>
        <span id="search-all-hint">
          {searchAll
            ? 'Also searches connectivity, caveats, protocols, notes, qualifiers and rationales.'
            : 'Off: names, descriptions, PQC summaries, endpoint titles and algorithm names.'}
        </span>
      </div>
    </div>
  );
});

// ---------------------------------------------------------------- view toggle

export function ViewToggle({ view, onChange }: { view: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <div role="group" aria-label="Results view" className="inline-flex">
      <button type="button" className="btn rounded-r-none" aria-pressed={view === 'heatmap'} onClick={() => onChange('heatmap')}>
        <LayoutGrid {...ICON} />
        <span className="hidden sm:inline">Heatmap</span>
        <span className="sr-only sm:hidden">Heatmap</span>
      </button>
      <button type="button" className="btn -ml-px rounded-l-none" aria-pressed={view === 'table'} onClick={() => onChange('table')}>
        <Table2 {...ICON} />
        <span className="hidden sm:inline">Table</span>
        <span className="sr-only sm:hidden">Table</span>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- view options

const SORT_LABELS: Record<SortKey, string> = {
  catalog: 'Catalog order',
  'name-asc': 'Name A–Z',
  'name-desc': 'Name Z–A',
  'score-desc': 'Score, high to low',
  'score-asc': 'Score, low to high',
  coverage: 'Number of scored endpoints',
};

function Radio<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  note,
}: {
  legend: string;
  name: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  note?: ReactNode;
}) {
  return (
    <fieldset className="grid gap-0.5">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      {options.map((o) => (
        <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-1 text-sm hover:bg-accent-subtle">
          <input type="radio" name={name} className="accent-[var(--accent)]" style={{ width: 18, height: 18 }} checked={value === o.id} onChange={() => onChange(o.id)} />
          {o.label}
        </label>
      ))}
      {note && <p className="text-xs text-muted">{note}</p>}
    </fieldset>
  );
}

export function ViewOptions({
  state,
  sort,
  onChange,
}: {
  state: ViewState;
  sort: SortKey;
  onChange: (next: Partial<ViewState>) => void;
}) {
  const catalogAllowed = state.view === 'heatmap' && state.group === 'category';
  const nonDefault = [
    state.view === 'heatmap' && state.density !== 'comfortable' ? (state.density === 'compact' ? 'Compact' : 'Overview') : null,
    state.view === 'heatmap' && state.group === 'score' ? 'By score' : null,
    state.sort ? SORT_LABELS[sort] : null,
  ].filter(Boolean);
  const sortOptions = (Object.keys(SORT_LABELS) as SortKey[])
    .filter((k) => k !== 'catalog' || catalogAllowed)
    .map((k) => ({ id: k, label: SORT_LABELS[k] }));
  return (
    <Popover.Root>
      <Popover.Trigger className="btn">
        <SlidersHorizontal {...ICON} />
        View options{nonDefault.length ? `: ${nonDefault.join(', ')}` : ''}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover grid w-[min(20rem,calc(100vw-2rem))] gap-4 overflow-y-auto p-4" style={{ maxHeight: 'var(--radix-popover-content-available-height)' }} align="end" sideOffset={6} collisionPadding={8}>
          {state.view === 'heatmap' && (
            <>
              <Radio<Density>
                legend="Density"
                name="density"
                value={state.density}
                onChange={(density) => onChange({ density })}
                options={[
                  { id: 'comfortable', label: 'Comfortable' },
                  { id: 'compact', label: 'Compact' },
                  { id: 'overview', label: 'Overview' },
                ]}
                note="Overview shows only the score symbol; select a tile for its name, scope and coverage, or use Table view."
              />
              <Radio<GroupBy>
                legend="Group by"
                name="group"
                value={state.group}
                onChange={(group) => onChange({ group, sort: group === 'score' && state.sort === 'catalog' ? null : state.sort })}
                options={[
                  { id: 'category', label: 'Category' },
                  { id: 'score', label: 'Readiness score' },
                ]}
              />
            </>
          )}
          <Radio<SortKey>
            legend={state.view === 'heatmap' ? 'Sort within groups' : 'Sort'}
            name="sort"
            value={sort}
            onChange={(s) => onChange({ sort: s === (catalogAllowed ? 'catalog' : 'name-asc') ? null : s })}
            options={sortOptions}
            note="Unknown and Not applicable always sort last. Number of scored endpoints uses stored coverage."
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ---------------------------------------------------------------- export

export function ExportMenu({ services, state, disabled }: { services: Service[]; state: ViewState; disabled: boolean }) {
  const { data } = useReadyData();
  const toast = useToast();
  const n = services.length;
  const stamp = data.meta.dataset.datasetVersion;
  return (
    <Popover.Root>
      <Popover.Trigger className="btn" disabled={disabled || n === 0}>
        <Download {...ICON} />
        Export {n} {n === 1 ? 'service' : 'services'}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover grid w-[min(22rem,calc(100vw-2rem))] gap-3 overflow-y-auto p-4" style={{ maxHeight: 'var(--radix-popover-content-available-height)' }} align="end" sideOffset={6} collisionPadding={8}>
          <p className="text-sm">
            Exports the {n} unique {n === 1 ? 'service' : 'services'} in the current results, in the current order. Filters
            are not changed.
          </p>
          <button
            type="button"
            className="btn justify-start"
            onClick={() => {
              download(`pqc-azure-services-${stamp}.csv`, toCsv(services), 'text/csv;charset=utf-8');
              toast({ message: `Exported ${n} services as CSV` });
            }}
          >
            <Download {...ICON} /> Service summary (CSV)
          </button>
          <p className="-mt-2 text-xs text-muted">One row per service with score, rationale and coverage. No endpoint-level evidence.</p>
          <button
            type="button"
            className="btn justify-start"
            onClick={() => {
              download(`pqc-azure-services-${stamp}.json`, toJson(services, data.meta, state, window.location.hash), 'application/json');
              toast({ message: `Exported ${n} services as JSON` });
            }}
          >
            <Download {...ICON} /> Full records and evidence (JSON)
          </button>
          <p className="-mt-2 text-xs text-muted">
            The stored records unchanged, with endpoints and sources. Includes the stored criticality, which this site does not
            display.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ---------------------------------------------------------------- active chips

export function ActiveChips({
  filters,
  onRemove,
  onClearAll,
  hasQuery,
}: {
  filters: Filters;
  onRemove: (g: FilterGroupId, v: string) => void;
  onClearAll: () => void;
  hasQuery: boolean;
}) {
  const { data } = useReadyData();
  const chips = FILTER_GROUPS.flatMap((g) => filters[g].map((v) => ({ g, v })));
  if (!chips.length && !hasQuery) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters" role="group">
      {chips.map(({ g, v }) => (
        <button
          key={`${g}:${v}`}
          type="button"
          className="chip chip-enter min-h-11 hover:bg-accent-subtle"
          style={{ background: 'var(--accent-subtle)', borderColor: 'var(--accent)' }}
          onClick={() => onRemove(g, v)}
          aria-label={`Remove filter ${GROUP_LABELS[g]}: ${optionLabel(data, g, v)}`}
        >
          {GROUP_LABELS[g]}: {optionLabel(data, g, v)}
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      ))}
      <button type="button" className="btn btn-ghost px-2 text-sm" onClick={onClearAll}>
        Clear search and filters
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- filters drawer (draft)

export function FiltersDrawer({
  open,
  onOpenChange,
  filters,
  countsFor,
  resultCountFor,
  onApply,
  returnFocus,
}: {
  returnFocus?: () => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  filters: Filters;
  countsFor: (f: Filters) => Record<FilterGroupId, Record<string, number>>;
  resultCountFor: (f: Filters) => number;
  onApply: (f: Filters) => void;
}) {
  const [draft, setDraft] = useState<Filters>(filters);
  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);
  const n = resultCountFor(draft);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="drawer-left"
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            if (!returnFocus) return;
            e.preventDefault();
            returnFocus();
          }}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-2">
            <Dialog.Title className="text-lg font-semibold">Filters</Dialog.Title>
            <Dialog.Close className="btn btn-ghost btn-icon" aria-label="Cancel and close filters">
              <X {...ICON} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <FilterPanel
              filters={draft}
              counts={countsFor(draft)}
              idPrefix="drawer"
              onChange={(g, values) => setDraft({ ...draft, [g]: values })}
            />
          </div>
          <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-line bg-raised px-4 py-3">
            <button type="button" className="btn btn-primary flex-1" onClick={() => onApply(draft)}>
              Show {n} {n === 1 ? 'service' : 'services'}
            </button>
            <Dialog.Close className="btn">Cancel</Dialog.Close>
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(emptyFilters())}>
              Clear filters
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const FiltersButton = forwardRef<HTMLButtonElement, { filters: Filters; onClick: () => void }>(function FiltersButton(
  { filters, onClick },
  ref,
) {
  const n = activeFilterCount(filters);
  return (
    <button ref={ref} type="button" className="btn" onClick={onClick} aria-haspopup="dialog">
      <ListFilter {...ICON} />
      Filters
      {n > 0 && (
        <span className="chip tabular" aria-label={`${n} selected`}>
          {n}
        </span>
      )}
    </button>
  );
});

// ---------------------------------------------------------------- jump to category

export function JumpMenu({ groups, onJump }: { groups: Group[]; onJump: (key: string) => void }) {
  const { idx } = useReadyData();
  const cats = groups.filter((g) => g.kind === 'category');
  if (!cats.length) return null;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="btn">
        <Rows3 {...ICON} />
        <span className="hidden sm:inline">Jump to category</span>
        <span className="sr-only sm:hidden">Jump to category</span>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="popover max-h-[70vh] w-72 overflow-y-auto p-1" align="start" sideOffset={6} collisionPadding={8}>
          {cats.map((g) => {
            const Icon = categoryIcon(g.key);
            return (
              <Dropdown.Item
                key={g.key}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm outline-none data-[highlighted]:bg-accent-subtle"
                onSelect={() => onJump(g.key)}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="flex-1">{idx.categoryById.get(g.key)?.name}</span>
                <span className="tabular text-xs text-muted">{g.services.length}</span>
              </Dropdown.Item>
            );
          })}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

// ---------------------------------------------------------------- empty state

export function EmptyIllustration() {
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) cells.push(<rect key={`${r}${c}`} x={4 + c * 22} y={4 + r * 22} width={18} height={18} rx={3} />);
  return (
    <svg width="96" height="72" viewBox="0 0 96 72" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} className="text-muted">
      {cells}
    </svg>
  );
}

export function EmptyState({
  filters,
  query,
  searchMatchCount,
  onClearFilters,
  onClearSearch,
  onClearAll,
}: {
  filters: Filters;
  query: string;
  searchMatchCount: number;
  onClearFilters: () => void;
  onClearSearch: () => void;
  onClearAll: () => void;
}) {
  const { data } = useReadyData();
  const chips = FILTER_GROUPS.flatMap((g) => filters[g].map((v) => `${GROUP_LABELS[g]}: ${optionLabel(data, g, v)}`));
  const hasFilters = chips.length > 0;
  const algo = filters.fn.length + filters.enablement.length + filters.availability.length > 0;
  return (
    <div className="card grid justify-items-center gap-3 p-8 text-center">
      <EmptyIllustration />
      <h3>No services match {hasFilters ? 'these filters' : 'this search'}</h3>
      {query && <p className="text-sm">Search: “{query}”</p>}
      {hasFilters && (
        <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Active filters">
          {chips.map((c) => (
            <li key={c} className="chip">
              {c}
            </li>
          ))}
        </ul>
      )}
      {query && hasFilters && searchMatchCount > 0 && (
        <p className="text-sm">
          Your search matches {searchMatchCount} {searchMatchCount === 1 ? 'service' : 'services'} outside the active filters.
        </p>
      )}
      {algo && (
        <p className="max-w-prose text-sm text-muted">
          Algorithm filters only match services with structured post-quantum algorithm items, and all selected algorithm
          conditions must hold on the same item.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {hasFilters && query && (
          <button type="button" className="btn btn-primary" onClick={onClearFilters}>
            Clear filters, keep search
          </button>
        )}
        {hasFilters && query && (
          <button type="button" className="btn" onClick={onClearSearch}>
            Clear search, keep filters
          </button>
        )}
        {hasFilters && !query && (
          <button type="button" className="btn btn-primary" onClick={onClearFilters}>
            Clear all filters
          </button>
        )}
        {!hasFilters && query && (
          <button type="button" className="btn btn-primary" onClick={onClearSearch}>
            Clear search
          </button>
        )}
        {hasFilters && query && (
          <button type="button" className="btn" onClick={onClearAll}>
            Clear search and filters
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- back to top

export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > window.innerHeight * 2);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      className="btn btn-icon raised fixed bottom-4 right-4 z-20 rounded-full no-print"
      aria-label="Back to top"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        document.getElementById('service-search')?.focus({ preventScroll: true });
      }}
    >
      <ArrowUp {...ICON} />
    </button>
  );
}
