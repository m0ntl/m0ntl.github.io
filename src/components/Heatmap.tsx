import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { useReadyData, scoreLabel } from '../data/DataContext';
import { countByScore, scoreKey, type Group, type MatchInfo } from '../data/model';
import type { Service } from '../data/types';
import type { Density } from '../data/urlState';
import { categoryIcon, SCORE_ICONS } from '../visual/encodings';
import { highlight } from '../lib/markdown';
import { MiniBar, ScopedBadges, ScoreBadge, coverageText, hasPlanned, hasPqPreview } from './primitives';
import { setReturnContext } from '../lib/returnContext';

const MIN_WIDTH: Record<Density, number> = { comfortable: 208, compact: 160, overview: 44 };
const GAP: Record<Density, number> = { comfortable: 8, compact: 6, overview: 4 };

export interface HeatmapProps {
  groups: Group[];
  density: Density;
  selectedId?: string;
  terms: string[];
  search: string;
  collapsed: Set<string>;
  onToggle: (key: string) => void;
  matchInfoFor: (id: string) => MatchInfo | null;
  headingOffset?: number;
}

interface TipState {
  text: string;
  sub?: string;
  x: number;
  y: number;
  below: boolean;
}

const Tile = memo(function Tile({
  service,
  groupKey,
  density,
  selected,
  terms,
  search,
  tabIndex,
  idx,
  label,
  onTip,
  onTipHide,
  matchInfo,
}: {
  service: Service;
  groupKey: string;
  density: Density;
  selected: boolean;
  terms: string[];
  search: string;
  tabIndex: number;
  idx: number;
  label: string;
  onTip: (el: HTMLElement, text: string, sub: string | undefined, immediate: boolean) => void;
  onTipHide: () => void;
  matchInfo: MatchInfo | null;
}) {
  const key = scoreKey(service.pqc.score);
  const Icon = SCORE_ICONS[key];
  const cov = coverageText(service);
  const descId = `tile-desc-${groupKey}-${service.id}`;
  const badges = [
    service.lifecycle === 'preview' ? 'Service preview' : null,
    hasPqPreview(service) ? 'PQ option preview' : null,
    hasPlanned(service) ? 'Planned algorithms' : null,
  ].filter(Boolean);
  // The accessible name repeats the visible tile text in reading order (WCAG 2.5.3 Label in Name):
  // name, score and label, the scoped badges, then coverage.
  const numeric = key !== 'unknown' && key !== 'not-applicable';
  const accessibleName = [
    `${service.name}, ${numeric ? `${key}, ${label}` : label}`,
    ...(density === 'compact' ? [] : badges),
    cov?.main,
    cov?.incomplete ? 'Remaining endpoints unscored' : null,
  ]
    .filter(Boolean)
    .join('. ');
  const description = matchInfo ? `Matched in ${matchInfo.label}: ${matchInfo.excerpt}` : '';
  const tipSub = density === 'overview' && cov ? `${cov.main}${cov.incomplete ? '; remaining endpoints unscored' : ''}` : undefined;
  const tileKey = `${service.id}::${groupKey}`;

  return (
    <div role="gridcell" className="flex min-w-0 flex-col">
      <Link
        to={{ pathname: `/services/${service.id}`, search }}
        state={{ fromResults: true, originCategory: groupKey }}
        className="tile score-fill focus-visible:outline-none"
        data-score={key}
        data-tile-key={tileKey}
        data-service-id={service.id}
        data-idx={idx}
        tabIndex={tabIndex}
        aria-current={selected ? 'true' : undefined}
        aria-label={accessibleName}
        aria-describedby={description ? descId : undefined}
        onClick={() => setReturnContext({ tileKey, serviceId: service.id, scrollY: window.scrollY })}
        onMouseEnter={(e) => onTip(e.currentTarget, service.name, tipSub ?? label, false)}
        onMouseLeave={onTipHide}
        onFocus={(e) => onTip(e.currentTarget, service.name, tipSub ?? label, true)}
        onBlur={onTipHide}
      >
        {density === 'overview' ? (
          <>
            <span className="flex flex-col items-center text-sm font-bold" aria-hidden="true">
              <Icon size={14} strokeWidth={2} />
              {key === 'unknown' ? '?' : key === 'not-applicable' ? '–' : key}
            </span>
          </>
        ) : (
          <>
            <span className="tile-name">{highlight(service.name, terms)}</span>{' '}
            <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
              <ScoreBadge score={key} size="sm" plain />
              {density === 'comfortable' && (
                <>
                  {' '}
                  <ScopedBadges service={service} compact />
                </>
              )}
            </span>{' '}
            {cov && (
              <span className="tile-meta">
                {cov.main}
                {cov.incomplete && (
                  <>
                    {' '}
                    <span className="block opacity-90">Remaining endpoints unscored</span>
                  </>
                )}
              </span>
            )}
          </>
        )}
      </Link>
      {description && (
        <span id={descId} className="sr-only">
          {description}
        </span>
      )}
      {matchInfo && density !== 'overview' && (
        <p className="mt-1 text-xs text-muted" aria-hidden="true">
          <span className="font-medium">Matched in: {matchInfo.label}</span> – {matchInfo.excerpt}
        </p>
      )}
    </div>
  );
});

function TileGrid({
  group,
  label,
  cols,
  density,
  selectedId,
  terms,
  search,
  onTip,
  onTipHide,
  matchInfoFor,
  showHint,
}: {
  group: Group;
  label: string;
  cols: number;
  density: Density;
  selectedId?: string;
  terms: string[];
  search: string;
  onTip: (el: HTMLElement, text: string, sub: string | undefined, immediate: boolean) => void;
  onTipHide: () => void;
  matchInfoFor: (id: string) => MatchInfo | null;
  showHint: (v: boolean) => void;
}) {
  const { data } = useReadyData();
  const gridRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = group.services.length;
  const activeIdx = Math.min(active, count - 1);

  const focusIdx = (i: number) => {
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-idx="${i}"]`);
    if (el) {
      setActive(i);
      el.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const target = e.target as HTMLElement;
    const idxAttr = target.getAttribute('data-idx');
    if (idxAttr === null) return;
    const i = Number(idxAttr);
    let next = -1;
    switch (e.key) {
      case 'ArrowRight':
        next = Math.min(count - 1, i + 1);
        break;
      case 'ArrowLeft':
        next = Math.max(0, i - 1);
        break;
      case 'ArrowDown':
        next = i + cols < count ? i + cols : i;
        break;
      case 'ArrowUp':
        next = i - cols >= 0 ? i - cols : i;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    focusIdx(next);
  };

  const rows: Service[][] = [];
  for (let i = 0; i < count; i += cols) rows.push(group.services.slice(i, i + cols));

  return (
    // The grid is a composite widget: its tiles carry the roving tabindex, not the container.
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus
    <div
      ref={gridRef}
      role="grid"
      aria-label={`${label} services`}
      aria-rowcount={rows.length}
      aria-colcount={cols}
      onKeyDown={onKeyDown}
      onFocus={(e) => {
        const idx = (e.target as HTMLElement).getAttribute('data-idx');
        if (idx !== null) setActive(Number(idx));
        showHint(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) showHint(false);
      }}
    >
      {rows.map((row, r) => (
        <div key={r} role="row" className="heatmap-row" style={{ ['--cols' as string]: cols }} aria-rowindex={r + 1}>
          {row.map((s, c) => {
            const idx = r * cols + c;
            return (
              <Tile
                key={s.id}
                service={s}
                groupKey={group.key}
                density={density}
                selected={s.id === selectedId}
                terms={terms}
                search={search}
                tabIndex={idx === activeIdx ? 0 : -1}
                idx={idx}
                label={scoreLabel(data.meta, scoreKey(s.pqc.score))}
                onTip={onTip}
                onTipHide={onTipHide}
                matchInfo={matchInfoFor(s.id)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Heatmap({ groups, density, selectedId, terms, search, collapsed, onToggle, matchInfoFor }: HeatmapProps) {
  const { data, idx } = useReadyData();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hintGroup, setHintGroup] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const tipTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  const cols = useMemo(() => {
    const min = MIN_WIDTH[density];
    const gap = GAP[density];
    if (!width) return density === 'overview' ? 12 : 4;
    return Math.max(1, Math.floor((width + gap) / (min + gap)));
  }, [width, density]);

  const onTip = useCallback((el: HTMLElement, text: string, sub: string | undefined, immediate: boolean) => {
    window.clearTimeout(tipTimer.current);
    window.clearTimeout(hideTimer.current);
    const show = () => {
      const r = el.getBoundingClientRect();
      const below = r.top < 120;
      setTip({ text, sub, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below });
    };
    if (immediate) show();
    else tipTimer.current = window.setTimeout(show, 300);
  }, []);
  const onTipHide = useCallback(() => {
    window.clearTimeout(tipTimer.current);
    hideTimer.current = window.setTimeout(() => setTip(null), 120);
  }, []);

  useEffect(() => {
    if (!tip) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setTip(null);
    };
    const onScroll = () => setTip(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [tip]);

  return (
    <div ref={containerRef} className="heatmap" data-density={density}>
      {groups.map((g) => {
        const isCategory = g.kind === 'category';
        const cat = isCategory ? idx.categoryById.get(g.key) : undefined;
        const name = isCategory ? (cat?.name ?? g.key) : scoreLabel(data.meta, g.key as never);
        const Icon = isCategory ? categoryIcon(g.key) : SCORE_ICONS[g.key as keyof typeof SCORE_ICONS];
        const isCollapsed = collapsed.has(g.key);
        const headingId = `group-${g.key}`;
        const regionId = `group-body-${g.key}`;
        const n = g.services.length;
        return (
          <section key={g.key} className="category-section mb-6" aria-labelledby={headingId} data-group={g.key}>
            <div className="category-header -mx-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 py-1">
              <h3 id={headingId} className="m-0">
                <button
                  type="button"
                  className="btn btn-ghost -ml-2 gap-2 px-2 text-[1.125rem] font-semibold"
                  aria-expanded={!isCollapsed}
                  aria-controls={regionId}
                  data-group-toggle={g.key}
                  onClick={() => onToggle(g.key)}
                >
                  <ChevronRight size={18} strokeWidth={1.75} className="chevron" aria-hidden="true" />
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className="text-left">
                    {isCategory ? name : g.key.length === 1 ? `Score ${g.key} · ${name}` : name}
                  </span>
                  <span className="sr-only">, </span>
                  <span className="text-sm font-normal text-muted tabular">
                    {n} {n === 1 ? 'service' : 'services'}
                  </span>
                </button>
              </h3>
              {isCategory && (
                <div className="w-32 min-w-24 sm:w-40">
                  <MiniBar counts={countByScore(g.services)} total={n} label={`${name} readiness`} />
                </div>
              )}
            </div>
            <div id={regionId} className="collapsible" data-collapsed={isCollapsed}>
              <div>
                {!isCollapsed && hintGroup === g.key && (
                  <p className="mb-2 text-xs text-muted" role="note">
                    Arrow keys move between services; Home and End jump to the first and last; Enter opens the assessment.
                  </p>
                )}
                {!isCollapsed && (
                  <TileGrid
                    group={g}
                    label={name}
                    cols={cols}
                    density={density}
                    selectedId={selectedId}
                    terms={terms}
                    search={search}
                    onTip={onTip}
                    onTipHide={onTipHide}
                    matchInfoFor={matchInfoFor}
                    showHint={(v) => setHintGroup(v ? g.key : null)}
                  />
                )}
              </div>
            </div>
          </section>
        );
      })}
      {tip && (
        <div
          role="tooltip"
          className="tooltip fixed"
          data-interactive="true"
          style={{
            left: Math.max(8, Math.min(tip.x, window.innerWidth - 8)),
            top: tip.y,
            transform: `translate(-50%, ${tip.below ? '0' : '-100%'})`,
          }}
          onMouseEnter={() => window.clearTimeout(hideTimer.current)}
          onMouseLeave={onTipHide}
        >
          <div className="font-semibold">{tip.text}</div>
          {tip.sub && <div className="text-muted">{tip.sub}</div>}
        </div>
      )}
    </div>
  );
}
