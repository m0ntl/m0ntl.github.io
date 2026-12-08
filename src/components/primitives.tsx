import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react';
import * as RTooltip from '@radix-ui/react-tooltip';
import { Link } from 'react-router';
import { useReadyData, scoreLabel, vocabEntry, vocabLabel } from '../data/DataContext';
import { SCORE_KEYS, scoreKey } from '../data/model';
import type { AnyScore, Endpoint, ScoreKey, Service } from '../data/types';
import { BADGE_ICONS, SCORE_ICONS, SCORE_SYMBOL, STATUS_ICONS } from '../visual/encodings';
import { formatNumber, formatPercent } from '../lib/format';

const ICON = { strokeWidth: 1.75, 'aria-hidden': true } as const;

// ---------------------------------------------------------------- tooltip

export function Tip({
  content,
  children,
  side = 'top',
  delay = 300,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}) {
  return (
    <RTooltip.Root delayDuration={delay}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content side={side} sideOffset={6} className="tooltip" collisionPadding={8}>
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

// ---------------------------------------------------------------- score badge

export function ScoreBadge({
  score,
  size = 'md',
  plain = false,
  reduced = false,
  className = '',
}: {
  score: AnyScore | ScoreKey;
  size?: 'sm' | 'md' | 'lg';
  plain?: boolean;
  reduced?: boolean;
  className?: string;
}) {
  const { data } = useReadyData();
  const key = typeof score === 'string' ? score : scoreKey(score);
  const Icon = SCORE_ICONS[key];
  const label = scoreLabel(data.meta, key);
  const iconSize = size === 'lg' ? 20 : size === 'md' ? 16 : 14;
  const numeric = key !== 'unknown' && key !== 'not-applicable';
  return (
    <span
      className={`score-badge ${plain ? '' : 'score-fill'} ${className}`}
      data-score={key}
      data-size={size}
      data-plain={plain}
    >
      <Icon size={iconSize} {...ICON} />
      {reduced ? (
        <span aria-hidden="true">{SCORE_SYMBOL[key]}</span>
      ) : numeric ? (
        <span>
          {key} · {label}
        </span>
      ) : key === 'unknown' ? (
        <span>
          <span aria-hidden="true">? · </span>
          {label}
        </span>
      ) : (
        <span>{label}</span>
      )}
      {reduced && <span className="sr-only">{label}</span>}
    </span>
  );
}

/** Accessible score phrase, e.g. "score 5, Ready by default" / "score unknown". */
export function scorePhrase(label: string, key: ScoreKey): string {
  if (key === 'unknown') return 'score unknown';
  if (key === 'not-applicable') return 'score not applicable';
  return `score ${key}, ${label}`;
}

// ---------------------------------------------------------------- status chip

export function StatusChip({ status, withTooltip = false }: { status: string; withTooltip?: boolean }) {
  const { data } = useReadyData();
  const entry = vocabEntry(data.meta, 'pqcStatuses', status);
  const Icon = STATUS_ICONS[status] ?? STATUS_ICONS['not-documented']!;
  const chip = (
    <span className="chip" data-status={status}>
      <Icon size={14} {...ICON} />
      {entry?.label ?? status}
    </span>
  );
  if (!withTooltip || !entry?.description) return chip;
  return (
    <Tip content={entry.description}>
      <button type="button" className="inline-flex min-h-11 items-center rounded-full" aria-label={`${entry.label}: ${entry.description}`}>
        {chip}
      </button>
    </Tip>
  );
}

// ---------------------------------------------------------------- scoped badges

export function hasPlanned(s: Service): boolean {
  return s.endpoints.some((e) => (e.algorithms.items ?? []).some((i) => i.availability === 'planned'));
}
export function hasPqPreview(s: Service): boolean {
  return s.endpoints.some((e) => (e.algorithms.items ?? []).some((i) => i.availability === 'preview'));
}

export function ScopedBadges({ service, compact = false }: { service: Service; compact?: boolean }) {
  const items: { key: string; label: string; Icon: typeof BADGE_ICONS.preview }[] = [];
  if (service.lifecycle === 'preview') items.push({ key: 'svc', label: 'Service preview', Icon: BADGE_ICONS.preview });
  if (hasPqPreview(service)) items.push({ key: 'pq', label: 'PQ option preview', Icon: BADGE_ICONS.preview });
  if (hasPlanned(service)) items.push({ key: 'plan', label: 'Planned algorithms', Icon: BADGE_ICONS.planned });
  if (!items.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {items.map(({ key, label, Icon }) => (
        <span key={key} className={compact ? 'tile-meta inline-flex items-center gap-1' : 'pill'}>
          <Icon size={12} {...ICON} />
          {label}{' '}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------- coverage text

export function coverageText(s: Service): { main: string; incomplete: boolean } | null {
  const key = scoreKey(s.pqc.score);
  if (key === 'unknown' || key === 'not-applicable') return null;
  const { scored, relevant } = s.pqc.score.coverage;
  return {
    main: `Score based on ${scored} of ${relevant} relevant endpoint${relevant === 1 ? '' : 's'}`,
    incomplete: scored < relevant,
  };
}

// ---------------------------------------------------------------- glossary term

export function GlossaryTerm({ term, children }: { term: string; children: ReactNode }) {
  return (
    <Link to={`/glossary?term=${encodeURIComponent(term)}`} className="glossary-term">
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------- element width

export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// ---------------------------------------------------------------- distribution bars

export function distributionText(meta: Parameters<typeof scoreLabel>[0], counts: Record<ScoreKey, number>, total: number) {
  return SCORE_KEYS.filter((k) => counts[k] > 0)
    .map((k) => `${scoreLabel(meta, k)}${k.length === 1 ? ` (${k})` : ''}: ${counts[k]} (${formatPercent(counts[k], total)})`)
    .join('; ');
}

export function DistributionBar({
  counts,
  total,
  height = 20,
  label,
  onSelect,
}: {
  counts: Record<ScoreKey, number>;
  total: number;
  height?: number;
  label: string;
  onSelect?: (k: ScoreKey) => void;
}) {
  const { data } = useReadyData();
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const keys = SCORE_KEYS.filter((k) => counts[k] > 0);
  return (
    <div
      ref={ref}
      className="dist-bar"
      style={{ height }}
      role="img"
      aria-label={`${label}: ${distributionText(data.meta, counts, total)}`}
    >
      {keys.map((k) => {
        const pct = total ? counts[k] / total : 0;
        const px = pct * width;
        const interactive = !!onSelect && px >= 44 && height >= 20;
        const seg = (
          <span
            key={k}
            className="score-fill"
            data-score={k}
            style={{ width: `${pct * 100}%`, cursor: interactive ? 'pointer' : undefined }}
            onClick={interactive ? () => onSelect?.(k) : undefined}
            aria-hidden="true"
          >
            {height >= 16 && px >= 28 ? <span className="tabular">{counts[k]}</span> : null}
          </span>
        );
        if (height < 16) return seg;
        return (
          <Tip
            key={k}
            content={`${scoreLabel(data.meta, k)}: ${formatNumber(counts[k])} (${formatPercent(counts[k], total)})`}
          >
            {seg}
          </Tip>
        );
      })}
    </div>
  );
}

export function MiniBar({ counts, total, label }: { counts: Record<ScoreKey, number>; total: number; label: string }) {
  return <DistributionBar counts={counts} total={total} height={6} label={label} />;
}

// ---------------------------------------------------------------- coverage meter

export function CoverageMeter({ scored, relevant, label }: { scored: number; relevant: number; label: string }) {
  if (relevant === 0) return <p className="text-sm text-muted">No relevant endpoints to score</p>;
  const pct = scored / relevant;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular text-muted">
          {scored} of {relevant} ({formatPercent(scored, relevant)})
        </span>
      </div>
      <div
        className="meter mt-1"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={relevant}
        aria-valuenow={scored}
        aria-valuetext={`${scored} of ${relevant}`}
      >
        <span style={{ width: `${pct * 100}%` }} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- endpoint strip

export const EndpointSquare = forwardRef<HTMLSpanElement, { endpoint: Endpoint }>(function EndpointSquare(
  { endpoint },
  ref,
) {
  return <span ref={ref} className="endpoint-square score-fill" data-score={scoreKey(endpoint.score)} />;
});

export function endpointStripText(meta: Parameters<typeof scoreLabel>[0], s: Service): string {
  return s.endpoints
    .map((e, i) => `Endpoint ${i + 1}: ${scoreLabel(meta, scoreKey(e.score))}`)
    .join('; ');
}

/** Non-interactive strip with a complete text equivalent (table view). */
export function EndpointStrip({ service }: { service: Service }) {
  const { data } = useReadyData();
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`Endpoint scores: ${endpointStripText(data.meta, service)}`}>
      {service.endpoints.map((e) => (
        <Tip key={e.id} content={`${e.title}: ${scoreLabel(data.meta, scoreKey(e.score))}`}>
          <EndpointSquare endpoint={e} />
        </Tip>
      ))}
    </span>
  );
}

export function ProviderLabel({ kind }: { kind: string }) {
  const { data } = useReadyData();
  return <>{vocabLabel(data.meta, 'providerKinds', kind)}</>;
}

export function Spinnerless({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
