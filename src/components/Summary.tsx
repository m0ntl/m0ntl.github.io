import { useState } from 'react';
import { Link } from 'react-router';
import { Boxes } from 'lucide-react';
import { useReadyData } from '../data/DataContext';
import { SCORE_KEYS } from '../data/model';
import type { ScoreKey } from '../data/types';
import { formatNumber, formatPercent } from '../lib/format';
import { SCORE_ICONS } from '../visual/encodings';
import { CoverageMeter, DistributionBar, ScoreBadge } from './primitives';
import { DatasetLine } from './Layout';

interface Metric {
  id: string;
  label: string;
  value: number;
  scores?: ScoreKey[];
  icon?: ScoreKey;
  note?: string;
}

export function Summary({
  selectedScores,
  onApplyScores,
  onShowAll,
}: {
  selectedScores: string[];
  onApplyScores: (scores: ScoreKey[]) => void;
  onShowAll: () => void;
}) {
  const { idx } = useReadyData();
  const [showAll, setShowAll] = useState(false);
  const s = idx.summary;
  const metrics: Metric[] = [
    { id: 'inventory', label: 'Services inventoried', value: s.total },
    { id: 'unknown', label: 'Unknown readiness', value: s.byScore.unknown, scores: ['unknown'], icon: 'unknown' },
    { id: 'ready', label: 'Ready by default on scored paths', value: s.byScore['5'], scores: ['5'], icon: '5' },
    { id: 'config', label: 'Requiring configuration', value: s.requiringConfig, scores: ['4', '3'], icon: '3', note: 'Score 4 or 3' },
  ];
  const more: Metric[] = [
    { id: 'partial', label: 'Partially ready', value: s.byScore['2'], scores: ['2'], icon: '2' },
    { id: 'not-ready', label: 'Not ready', value: s.byScore['1'], scores: ['1'], icon: '1' },
    { id: 'not-possible', label: 'Quantum safety not possible', value: s.byScore['0'], scores: ['0'], icon: '0' },
    { id: 'na', label: 'Score not applicable', value: s.byScore['not-applicable'], scores: ['not-applicable'], icon: 'not-applicable' },
  ];
  const isSelected = (scores?: ScoreKey[]) =>
    !!scores && scores.length === selectedScores.length && scores.every((k) => selectedScores.includes(k));

  const card = (m: Metric) => {
    const Icon = m.icon ? SCORE_ICONS[m.icon] : Boxes;
    const pressed = isSelected(m.scores);
    return (
      <li key={m.id} className="min-w-0">
        <button
          type="button"
          className={`card flex h-full min-h-14 w-full flex-col items-start gap-x-3 px-3 py-1.5 text-left sm:flex-row sm:items-center transition-colors hover:border-[var(--accent)] ${
            pressed ? 'border-[var(--accent)] bg-accent-subtle' : ''
          }`}
          aria-pressed={m.scores ? pressed : undefined}
          onClick={() => (m.scores ? onApplyScores(m.scores) : onShowAll())}
        >
          <span className="text-stat font-semibold tabular sm:min-w-[3.5ch] sm:text-right">{formatNumber(m.value)}</span>
          <span className="grid min-w-0 gap-0.5">
            <span className="flex items-center gap-1.5 text-sm font-medium text-fg">
              {m.icon ? (
                <span className="score-badge score-fill flex-none p-0.5" data-score={m.icon} data-size="sm" aria-hidden="true">
                  <Icon size={12} strokeWidth={1.75} />
                </span>
              ) : (
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="flex-none text-muted" />
              )}
              <span>{m.label}</span>
            </span>
            {(m.id === 'inventory' || m.note) && (
              <span className="text-xs text-muted">{m.id === 'inventory' ? 'Show all services' : m.note}</span>
            )}
          </span>
        </button>
      </li>
    );
  };

  return (
    <section aria-labelledby="summary-heading" className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <div className="flex flex-wrap items-center gap-x-3">
          <h2 id="summary-heading" className="text-lg font-semibold">
            All inventoried services (not filtered)
          </h2>
          <button type="button" className="btn btn-ghost px-2 text-sm" aria-expanded={showAll} aria-controls="summary-cards" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show fewer statistics' : 'Show all statistics'}
          </button>
        </div>
        <DatasetLine />
      </div>
      <ul id="summary-cards" className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Summary statistics">
        {metrics.map(card)}
        {showAll && more.map(card)}
      </ul>
      <DistributionBar
        counts={s.byScore}
        total={s.total}
        label="Readiness distribution of all services"
        onSelect={(k) => onApplyScores([k])}
      />
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
        <div>
        <ul className="flex flex-wrap gap-x-1" aria-label="Filter by readiness score">
          {SCORE_KEYS.map((k) => (
            <li key={k}>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-xs hover:bg-accent-subtle"
                aria-pressed={isSelected([k])}
                onClick={() => onApplyScores([k])}
              >
                <ScoreBadge score={k} size="sm" reduced />
                <span className="tabular font-semibold">{s.byScore[k]}</span>
                <span className="sr-only">
                  {' '}
                  services ({formatPercent(s.byScore[k], s.total)}). Show these services
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          {s.numericIncomplete} of {s.numeric} numeric scores have incomplete endpoint coverage. {formatNumber(s.endpoints)} endpoints
          reviewed; many cannot be scored.
        </p>
        </div>
        <div className="grid gap-0.5">
          <CoverageMeter scored={s.numeric} relevant={s.relevant} label="Scoring coverage" />
          <p className="text-xs text-muted">
            Numeric scores ÷ services where a score is relevant; not the share quantum-safe.{' '}
            <Link to="/methodology?section=coverage" className="link">
              Definition
            </Link>

          </p>
        </div>
      </div>
    </section>
  );
}
