import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useData, useReadyData } from '../data/DataContext';
import {
  activeFilterCount,
  buildGroups,
  canonicalOrder,
  computeResults,
  countByScore,
  emptyFilters,
  effectiveSort,
  facetCounts,
  matchInfo,
  matchesFilters,
  matchingEndpointIds,
  queryTerms,
  type FilterGroupId,
  type Filters,
} from '../data/model';
import type { ScoreKey, Service } from '../data/types';
import { type ViewState } from '../data/urlState';
import { isTypingTarget, useIsDesktop, useIsLarge, useIsTablet, useNavState, useShortcutsEnabled, useViewState, type NavState } from '../lib/hooks';
import { getItem, onStorageFailure, setItem, storageUnavailable } from '../lib/storage';
import { clearReturnContext, getReturnContext, setReturnContext } from '../lib/returnContext';
import { formatNumber } from '../lib/format';
import { categoryIcon, SCORE_ICONS } from '../visual/encodings';
import { Heatmap } from '../components/Heatmap';
import { ServiceTable } from '../components/ServiceTable';
import { FilterPanel } from '../components/Filters';
import { Summary } from '../components/Summary';
import { Legend, ScopeNote } from '../components/Legend';
import { ServiceDetails, withoutEndpoint, type PrevNext } from '../components/Details';
import { MiniBar } from '../components/primitives';
import {
  ActiveChips,
  BackToTop,
  EmptyState,
  ExportMenu,
  FiltersButton,
  FiltersDrawer,
  IntroBanner,
  JumpMenu,
  SearchBox,
  ViewOptions,
  ViewToggle,
} from '../components/Controls';
import { REPO_URL } from '../components/Layout';
import { NotFoundContent } from './NotFound';
import { scoreLabel } from '../data/DataContext';

const SITE_TITLE = 'PQC-Azure: Azure Services Post-Quantum Cryptography Readiness';

export function DashboardRoute() {
  const { state } = useData();
  const { id } = useParams();
  const nav = useNavState();
  if (state.status === 'loading') return <LoadingView />;
  if (state.status === 'error') return <LoadErrorView />;
  if (id && !nav.fromResults) return <StandaloneService id={id} />;
  return <Dashboard selectedId={id} />;
}

// ---------------------------------------------------------------- loading and error

function LoadingView() {
  useEffect(() => {
    document.title = SITE_TITLE;
  }, []);
  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-4">
      <h1 className="mb-3 text-2xl font-semibold sm:text-[1.875rem]">Azure services post-quantum cryptography readiness</h1>
      <div aria-busy="true" aria-describedby="loading-status" className="grid gap-4">
        <p id="loading-status" role="status" className="text-sm text-muted">
          Loading service data…
        </p>
        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(208px, 1fr))' }} aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="h-28 rounded-[6px] border border-line bg-surface" />
          ))}
        </div>
      </div>
    </div>
  );
}

function LoadErrorView() {
  const { state, retry } = useData();
  const error = state.status === 'error' ? state.error : null;
  useEffect(() => {
    document.title = `Service data could not be loaded – PQC-Azure`;
  }, []);
  return (
    <div className="mx-auto max-w-[1600px] px-3 py-6 sm:px-4">
      <h1 className="mb-3 text-2xl font-semibold sm:text-[1.875rem]">Azure services post-quantum cryptography readiness</h1>
      <div role="alert" className="card grid max-w-2xl gap-3 p-5">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <AlertTriangle size={20} strokeWidth={1.75} aria-hidden="true" /> Service data could not be loaded
        </p>
        <p className="text-sm">
          {error?.kind === 'unsupported-schema'
            ? 'The data uses a schema version this site does not support.'
            : error?.kind === 'malformed'
              ? 'The data files are malformed.'
              : 'The data files could not be fetched. Check your connection.'}{' '}
          No readiness information is shown, rather than an incomplete inventory.
        </p>
        <p className="text-xs text-muted">{error?.message}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={retry}>
            <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" /> Retry
          </button>
          <a className="btn" href={REPO_URL} target="_blank" rel="noopener noreferrer">
            Open the GitHub repository<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <p className="text-sm">
          The <Link to="/methodology" className="link">Methodology</Link>, <Link to="/glossary" className="link">Glossary</Link> and{' '}
          <Link to="/about" className="link">About</Link> pages remain available.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- standalone assessment (direct load)

function StandaloneService({ id }: { id: string }) {
  const { idx } = useReadyData();
  const location = useLocation();
  const navigate = useNavigate();
  const service = idx.byId.get(id);
  const params = new URLSearchParams(location.search);
  const terms = queryTerms(params.get('q') ?? '');
  const all = params.get('all') === '1';
  useEffect(() => {
    document.title = service ? `${service.name} – PQC-Azure` : 'Service not found – PQC-Azure';
  }, [service]);
  if (!service) return <NotFoundContent missingServiceId={id} />;
  const entry = idx.search.get(service.id)!;
  return (
    <div className="page-enter mx-auto max-w-[960px] px-3 py-4 sm:px-4">
      <ServiceDetails
        service={service}
        presentation="standalone"
        backLabel="Back to services"
        onClose={() => navigate({ pathname: '/', search: withoutEndpoint(location.search) })}
        prevNext={null}
        onNavigate={() => {}}
        outsideResults={false}
        terms={terms}
        targetEndpoint={params.get('endpoint') ?? undefined}
        matchingEndpoints={matchingEndpointIds(entry, terms, all)}
      />
    </div>
  );
}

// ---------------------------------------------------------------- dashboard

function useStickyHeight(ref: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--toolbar-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    const ro = new ResizeObserver(set);
    ro.observe(el);
    set();
    return () => {
      ro.disconnect();
      document.documentElement.style.setProperty('--toolbar-h', '0px');
    };
  }, [ref]);
}

function Dashboard({ selectedId }: { selectedId?: string }) {
  const { data, idx } = useReadyData();
  const { state: vs, invalid, update, resetInvalid, search, endpoint } = useViewState(idx.options);
  const location = useLocation();
  const navigate = useNavigate();
  const nav = (location.state as NavState | null) ?? {};
  const isDesktop = useIsDesktop();
  const isLarge = useIsLarge();
  const isTablet = useIsTablet();
  const shortcuts = useShortcutsEnabled();
  const searchRef = useRef<HTMLInputElement>(null);
  const filtersBtnRef = useRef<HTMLButtonElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [panelEl, setPanelEl] = useState<HTMLElement | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [qInput, setQInput] = useState(vs.q);
  const [storageNotice, setStorageNotice] = useState(storageUnavailable());
  useStickyHeight(stickyRef);
  useEffect(() => onStorageFailure(() => setStorageNotice(true)), []);

  useEffect(() => {
    setQInput((cur) => (cur === vs.q ? cur : vs.q));
  }, [vs.q]);

  const terms = useMemo(() => queryTerms(vs.q), [vs.q]);
  const rs = useMemo(() => computeResults(data, idx, vs.q, vs.searchAll, vs.filters), [data, idx, vs.q, vs.searchAll, vs.filters]);
  const sort = effectiveSort(vs.sort, vs.view, vs.group);
  const groups = useMemo(
    () => buildGroups(rs.results, data.categories, idx.byId, vs.group, sort, vs.filters.category),
    [rs.results, data.categories, idx.byId, vs.group, sort, vs.filters.category],
  );
  const ordered = useMemo(() => canonicalOrder(rs.results, groups, sort), [rs.results, groups, sort]);
  const selected = selectedId ? idx.byId.get(selectedId) : undefined;
  const filterCount = activeFilterCount(vs.filters);
  const browsing = !vs.q.trim() && filterCount === 0;

  const presentation: 'panel' | 'drawer' | 'page' | null = selected ? (isDesktop ? 'panel' : isLarge ? 'drawer' : 'page') : null;
  const docked = presentation === 'panel';
  const pageMode = presentation === 'page';
  const showSidebar = isDesktop && !docked;

  useEffect(() => {
    document.title = selected ? `${selected.name} – PQC-Azure` : SITE_TITLE;
  }, [selected]);

  // ------------------------------------------------ state updates
  const setFilters = useCallback((filters: Filters, push = true) => update({ filters }, { push }), [update]);
  const onSearch = (q: string) => {
    setQInput(q);
    update({ q });
  };
  const applyScores = (scores: ScoreKey[]) => {
    update({ filters: { ...vs.filters, score: scores } }, { push: true });
    requestAnimationFrame(() => document.getElementById('results-heading')?.scrollIntoView({ block: 'start' }));
  };
  const clearAll = () => {
    setQInput('');
    update({ q: '', filters: emptyFilters() }, { push: true });
  };

  // ------------------------------------------------ collapse state
  const [browseCollapsed, setBrowseCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(getItem('session', 'collapsed') ?? '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const [filterCollapsed, setFilterCollapsed] = useState<Record<string, boolean>>({});
  const filterKey = `${vs.q}|${vs.searchAll}|${JSON.stringify(vs.filters)}`;
  useEffect(() => setFilterCollapsed({}), [filterKey]);
  const collapsed = useMemo(() => {
    const set = new Set<string>();
    for (const g of groups) {
      const v = browsing ? (browseCollapsed[g.key] ?? !isTablet) : (filterCollapsed[g.key] ?? false);
      if (v) set.add(g.key);
    }
    return set;
  }, [groups, browsing, browseCollapsed, filterCollapsed, isTablet]);
  const setCollapsedFor = (keys: string[], value: boolean) => {
    if (browsing) {
      const next = { ...browseCollapsed };
      keys.forEach((k) => (next[k] = value));
      setBrowseCollapsed(next);
      setItem('session', 'collapsed', JSON.stringify(next));
    } else {
      const next = { ...filterCollapsed };
      keys.forEach((k) => (next[k] = value));
      setFilterCollapsed(next);
    }
  };
  const toggleGroup = (key: string) => setCollapsedFor([key], !collapsed.has(key));

  // ------------------------------------------------ live result count
  const [announce, setAnnounce] = useState('');
  const countText = `Showing ${formatNumber(rs.results.length)} of ${formatNumber(data.services.length)} services`;
  useEffect(() => {
    const t = setTimeout(() => setAnnounce(countText), 700);
    return () => clearTimeout(t);
  }, [countText]);

  // ------------------------------------------------ open, navigate, close
  const openService = useCallback(
    (s: Service, originCategory?: string) => {
      setReturnContext({ serviceId: s.id, tileKey: originCategory ? `${s.id}::${originCategory}` : undefined, scrollY: window.scrollY });
      navigate({ pathname: `/services/${s.id}`, search: withoutEndpoint(search) }, { state: { fromResults: true, originCategory } satisfies NavState });
    },
    [navigate, search],
  );
  const goTo = useCallback(
    (s: Service) => {
      const ctx = getReturnContext();
      setReturnContext({ serviceId: s.id, tileKey: nav.originCategory ? `${s.id}::${nav.originCategory}` : undefined, scrollY: ctx?.scrollY ?? window.scrollY });
      navigate({ pathname: `/services/${s.id}`, search: withoutEndpoint(search) }, { state: { fromResults: true, originCategory: nav.originCategory } satisfies NavState });
    },
    [navigate, search, nav.originCategory],
  );
  const close = useCallback(() => {
    const parents = [...(nav.parents ?? [])];
    const parent = parents.pop();
    if (parent) {
      navigate({ pathname: `/services/${parent}`, search: withoutEndpoint(search) }, { state: { fromResults: true, parents, originCategory: nav.originCategory } satisfies NavState });
      return;
    }
    navigate({ pathname: '/', search: withoutEndpoint(search) });
  }, [navigate, search, nav.parents, nav.originCategory]);

  // Return focus and scroll to the originating tile when details close.
  const prevSelected = useRef<string | undefined>(selectedId);
  const prevPageMode = useRef(pageMode);
  useEffect(() => {
    const wasPage = prevPageMode.current;
    if (prevSelected.current && !selectedId) {
      const ctx = getReturnContext();
      requestAnimationFrame(() => {
        if (ctx && wasPage) window.scrollTo(0, ctx.scrollY);
        const byKey = ctx?.tileKey ? document.querySelector<HTMLElement>(`[data-tile-key="${CSS.escape(ctx.tileKey)}"]`) : null;
        const byId = ctx ? document.querySelector<HTMLElement>(`[data-service-id="${CSS.escape(ctx.serviceId)}"]`) : null;
        const target = byKey ?? byId;
        if (target) {
          target.setAttribute('tabindex', '0');
          target.focus({ preventScroll: !wasPage ? false : true });
          if (!wasPage) target.scrollIntoView({ block: 'nearest' });
        } else {
          document.getElementById('results-heading')?.focus();
        }
        clearReturnContext();
      });
    }
    if (selectedId && pageMode && !prevSelected.current) window.scrollTo(0, 0);
    prevSelected.current = selectedId;
    prevPageMode.current = pageMode;
  }, [selectedId, pageMode]);

  // Keep the selected tile visible when the docked panel reflows the grid.
  useEffect(() => {
    if (!docked || !selectedId) return;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`a[aria-current="true"][data-service-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ block: 'nearest' }),
    );
  }, [docked, selectedId]);

  // Escape closes a docked panel or full-page assessment (the drawer handles its own Escape).
  useEffect(() => {
    if (!selected || presentation === 'drawer') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[data-radix-popper-content-wrapper], [role="dialog"][data-state="open"]')) return;
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, presentation, close]);

  // "/" focuses search.
  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e)) return;
      if (pageMode) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcuts, pageMode]);

  // ------------------------------------------------ prev / next
  const prevNext: PrevNext | null = useMemo(() => {
    if (!selected) return null;
    const i = ordered.findIndex((s) => s.id === selected.id);
    if (i < 0) return null;
    return { prev: ordered[i - 1], next: ordered[i + 1], index: i, total: ordered.length };
  }, [selected, ordered]);
  const outsideResults = !!selected && !rs.results.some((s) => s.id === selected.id);

  // ------------------------------------------------ jump / scroll spy
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  useEffect(() => {
    if (vs.view !== 'heatmap') return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>('section[data-group]'));
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => visible.set((e.target as HTMLElement).dataset.group!, e.isIntersecting));
        const first = sections.find((s) => visible.get(s.dataset.group!));
        setActiveGroup(first?.dataset.group ?? null);
      },
      { rootMargin: '-140px 0px -50% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [groups, vs.view, collapsed]);

  const jumpTo = (key: string) => {
    const section = document.querySelector<HTMLElement>(`section[data-group="${CSS.escape(key)}"]`);
    if (!section) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    const btn = section.querySelector<HTMLElement>('[data-group-toggle]');
    btn?.focus({ preventScroll: true });
    const header = section.querySelector('.category-header');
    header?.classList.remove('jump-highlight');
    void (header as HTMLElement | null)?.offsetWidth;
    header?.classList.add('jump-highlight');
  };

  // ------------------------------------------------ drawer helpers (draft counts)
  const countsFor = useCallback((f: Filters) => facetCounts(rs.searchMatches, f, idx.options), [rs.searchMatches, idx.options]);
  const resultCountFor = useCallback((f: Filters) => rs.searchMatches.filter((s) => matchesFilters(s, f)).length, [rs.searchMatches]);

  const matchInfoFor = useCallback(
    (id: string) => (terms.length ? matchInfo(idx.search.get(id)!, terms, vs.searchAll) : null),
    [terms, idx.search, vs.searchAll],
  );

  const onSearchEnter = () => {
    if (rs.results.length === 1) {
      const s = rs.results[0]!;
      const firstTile = document.querySelector<HTMLElement>(`[data-service-id="${CSS.escape(s.id)}"]`);
      const key = firstTile?.dataset.tileKey;
      openService(s, key?.split('::')[1]);
    }
  };

  const hiddenCategories =
    vs.view === 'heatmap' && vs.group === 'category'
      ? data.categories.filter((c) => !vs.filters.category.length || vs.filters.category.includes(c.id)).length - groups.length
      : 0;
  const tileCount = groups.reduce((n, g) => n + g.services.length, 0);

  const selectedEntry = selected ? idx.search.get(selected.id) : undefined;
  const details = selected ? (
    <ServiceDetails
      service={selected}
      presentation={presentation!}
      onClose={close}
      backLabel="Back to results"
      prevNext={outsideResults ? null : prevNext}
      onNavigate={goTo}
      outsideResults={outsideResults}
      terms={terms}
      targetEndpoint={endpoint}
      matchingEndpoints={selectedEntry ? matchingEndpointIds(selectedEntry, terms, vs.searchAll) : []}
      originCategory={nav.originCategory}
      scrollContainer={docked ? panelEl : null}
    />
  ) : null;

  if (selectedId && !selected) return <NotFoundContent missingServiceId={selectedId} />;

  const sidebarTop = 'calc(var(--header-h) + var(--toolbar-h) + 8px)';

  return (
    <>
      <div className={`mx-auto max-w-[1600px] px-3 sm:px-4 ${docked ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_560px] xl:gap-6 2xl:grid-cols-[minmax(0,1fr)_640px]' : ''}`}>
        <div hidden={pageMode} className="min-w-0">
          <div className="grid gap-2 pt-3">
            <p className="eyebrow lg:hidden">Independent community project</p>
            <h1 className="text-xl font-semibold leading-7 sm:text-2xl xl:text-[1.875rem] xl:leading-9">Azure services post-quantum cryptography readiness</h1>
            <IntroBanner />
            {invalid.length > 0 && (
              <div role="status" className="card flex flex-wrap items-center gap-2 p-3 text-sm">
                <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Some view options could not be applied: {invalid.join(', ')}.</span>
                <button type="button" className="btn btn-ghost px-2" onClick={resetInvalid}>
                  Remove them
                </button>
                <Link to="/" className="link">
                  Reset all view options
                </Link>
              </div>
            )}
            {storageNotice && (
              <p role="status" className="card p-3 text-sm">
                Preferences cannot be saved in this browser. They will last for this visit only.
              </p>
            )}
          </div>

          <div ref={stickyRef} className="sticky z-20 -mx-3 border-b border-line bg-bg px-3 pb-1 pt-2 sm:-mx-4 sm:px-4" style={{ top: 'var(--header-h)' }}>
            <SearchBox
              ref={searchRef}
              value={qInput}
              onChange={onSearch}
              onEnter={onSearchEnter}
              searchAll={vs.searchAll}
              onSearchAll={(searchAll) => update({ searchAll }, { push: true })}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  {!showSidebar && <FiltersButton ref={filtersBtnRef} filters={vs.filters} onClick={() => setDrawerOpen(true)} />}
                  {!showSidebar && vs.view === 'heatmap' && vs.group === 'category' && <JumpMenu groups={groups} onJump={jumpTo} />}
                  <ViewToggle view={vs.view} onChange={(view) => update({ view }, { push: true })} />
                </div>
              }
            />
          </div>

          <div className="mt-3 grid gap-3">
            <Summary selectedScores={vs.filters.score} onApplyScores={applyScores} onShowAll={clearAll} />
            <a href="#results-heading" className="sr-only-focusable btn self-start" onClick={(e) => { e.preventDefault(); document.getElementById('results-heading')?.focus(); }}>
              Skip to services results
            </a>
          </div>

          <div className={`mt-3 ${showSidebar ? 'xl:grid xl:grid-cols-[280px_minmax(0,1fr)] xl:gap-6' : ''}`}>
            {showSidebar && (
              <aside aria-label="Categories and filters" className="sticky self-start overflow-y-auto pr-1" style={{ top: sidebarTop, maxHeight: `calc(100vh - var(--header-h) - var(--toolbar-h) - 16px)` }}>
                {vs.view === 'heatmap' && (
                  <nav aria-label="Category index" className="mb-4">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="eyebrow">{vs.group === 'category' ? 'Categories' : 'Readiness scores'}</p>
                      <span className="flex">
                        <button type="button" className="btn btn-ghost px-1.5 text-xs" onClick={() => setCollapsedFor(groups.map((g) => g.key), false)}>
                          Expand all
                        </button>
                        <button type="button" className="btn btn-ghost px-1.5 text-xs" onClick={() => setCollapsedFor(groups.map((g) => g.key), true)}>
                          Collapse all
                        </button>
                      </span>
                    </div>
                    <ul className="grid gap-0.5">
                      {groups.map((g) => {
                        const Icon = g.kind === 'category' ? categoryIcon(g.key) : SCORE_ICONS[g.key as ScoreKey];
                        const name = g.kind === 'category' ? idx.categoryById.get(g.key)?.name : scoreLabel(data.meta, g.key as ScoreKey);
                        const active = activeGroup === g.key;
                        return (
                          <li key={g.key}>
                            <button
                              type="button"
                              className={`grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-2 py-1 text-left text-sm ${active ? 'bg-accent-subtle font-semibold' : 'hover:bg-accent-subtle'}`}
                              aria-current={active ? 'true' : undefined}
                              onClick={() => jumpTo(g.key)}
                            >
                              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                              <span className="truncate">{name}</span>
                              <span className="tabular text-xs text-muted">{g.services.length}</span>
                              {g.kind === 'category' && (
                                <span className="col-start-2 col-end-4 mt-1">
                                  <MiniBar counts={countByScore(g.services)} total={g.services.length} label={`${name} readiness`} />
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </nav>
                )}
                <section aria-labelledby="filters-heading">
                  <h2 id="filters-heading" className="eyebrow mb-1">
                    Filters
                  </h2>
                  <FilterPanel
                    filters={vs.filters}
                    counts={rs.counts}
                    idPrefix="side"
                    onChange={(g: FilterGroupId, values) => setFilters({ ...vs.filters, [g]: values })}
                  />
                </section>
              </aside>
            )}

            <section aria-labelledby="results-heading" className="min-w-0">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <h2 id="results-heading" tabIndex={-1} className="outline-none">
                      Services
                    </h2>
                    <p className="text-sm text-muted tabular">
                      {countText}
                      {vs.view === 'heatmap' && rs.results.length > 0 && vs.group === 'category' && ` · ${formatNumber(tileCount)} tiles`}
                    </p>
                    <p className="sr-only" role="status" aria-live="polite">
                      {announce}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {vs.view === 'heatmap' && rs.results.length > 0 && !showSidebar && (
                      <>
                        <button type="button" className="btn btn-ghost px-2 text-sm" onClick={() => setCollapsedFor(groups.map((g) => g.key), false)}>
                          Expand all
                        </button>
                        <button type="button" className="btn btn-ghost px-2 text-sm" onClick={() => setCollapsedFor(groups.map((g) => g.key), true)}>
                          Collapse all
                        </button>
                      </>
                    )}
                    <ViewOptions state={vs} sort={sort} onChange={(next: Partial<ViewState>) => update(next)} />
                    <ExportMenu services={ordered} state={vs} disabled={false} />
                  </div>
                </div>
                <ActiveChips
                  filters={vs.filters}
                  hasQuery={!!vs.q}
                  onRemove={(g, v) => setFilters({ ...vs.filters, [g]: vs.filters[g].filter((x) => x !== v) })}
                  onClearAll={clearAll}
                />
                <ScopeNote>
                  {vs.view === 'heatmap' && rs.results.length > 0 && (
                    <>
                      {vs.group === 'category'
                        ? 'Services can appear in more than one category; totals count each service once.'
                        : 'Each service appears once, in its readiness score group.'}
                      {hiddenCategories > 0 && ` ${hiddenCategories} ${hiddenCategories === 1 ? 'category' : 'categories'} hidden (no matching services).`}
                    </>
                  )}
                </ScopeNote>
                <Legend />
                {vs.view === 'heatmap' && vs.density === 'overview' && rs.results.length > 0 && (
                  <p className="text-sm text-muted">
                    Overview shows only the score symbol. Select a tile to see its name, scope and coverage, or switch to{' '}
                    <button type="button" className="link" onClick={() => update({ view: 'table' }, { push: true })}>
                      Table view
                    </button>
                    .
                  </p>
                )}
              </div>
              <div className="mt-3">
                {rs.results.length === 0 ? (
                  <EmptyState
                    filters={vs.filters}
                    query={vs.q}
                    searchMatchCount={rs.searchMatches.length}
                    onClearFilters={() => setFilters(emptyFilters())}
                    onClearSearch={() => onSearch('')}
                    onClearAll={clearAll}
                  />
                ) : vs.view === 'heatmap' ? (
                  <Heatmap
                    groups={groups}
                    density={vs.density}
                    selectedId={selectedId}
                    terms={terms}
                    search={withoutEndpoint(search)}
                    collapsed={collapsed}
                    onToggle={toggleGroup}
                    matchInfoFor={matchInfoFor}
                  />
                ) : (
                  <ServiceTable services={ordered} sort={sort} onSort={(s) => update({ sort: s }, { push: true })} terms={terms} search={withoutEndpoint(search)} selectedId={selectedId} />
                )}
              </div>
            </section>
          </div>
        </div>

        {docked && (
          <aside
            ref={(el) => {
              panelRef.current = el;
              setPanelEl(el);
            }}
            aria-label={`Assessment: ${selected!.name}`}
            className="docked-panel raised sticky mt-4 self-start overflow-y-auto rounded-[10px] p-4 print-full"
            style={{ top: 'calc(var(--header-h) + 8px)', maxHeight: 'calc(100vh - var(--header-h) - 16px)' }}
          >
            {details}
          </aside>
        )}

        {pageMode && <div className="page-enter py-4">{details}</div>}
      </div>

      {presentation === 'drawer' && (
        <Dialog.Root open onOpenChange={(o) => !o && close()}>
          <Dialog.Portal>
            <Dialog.Overlay className="overlay" />
            <Dialog.Content
              className="drawer-right p-4 print-full"
              style={{ width: 'min(640px, 100vw)' }}
              aria-describedby={undefined}
              onCloseAutoFocus={(e) => e.preventDefault()}
              ref={(el) => setPanelEl(el)}
            >
              <Dialog.Title className="sr-only">Assessment: {selected!.name}</Dialog.Title>
              {details}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {!showSidebar && (
        <FiltersDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          filters={vs.filters}
          countsFor={countsFor}
          resultCountFor={resultCountFor}
          returnFocus={() => filtersBtnRef.current?.focus()}
          onApply={(f) => {
            setDrawerOpen(false);
            setFilters(f);
          }}
        />
      )}
      {!pageMode && <BackToTop />}
    </>
  );
}
