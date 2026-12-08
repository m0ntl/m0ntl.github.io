import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { Boxes } from 'lucide-react';
import { useData, useReadyData } from '../data/DataContext';
import { SCORE_KEYS } from '../data/model';
import type { ScoreKey } from '../data/types';
import { formatNumber, formatPercent } from '../lib/format';
import { SCORE_ICONS } from '../visual/encodings';
import { CoverageMeter, DistributionBar, ScoreBadge } from '../components/primitives';
import { DatasetLine } from '../components/Layout';

interface Metric {
  id: string;
  label: string;
  value: number;
  scores?: ScoreKey[];
  icon?: ScoreKey;
  note?: string;
}

const resultsUrl = (scores?: ScoreKey[]) => (scores ? `/?score=${scores.join(',')}` : '/');

function StatisticsContent() {
  const { idx } = useReadyData();
  const navigate = useNavigate();
  const s = idx.summary;
  const metrics: Metric[] = [
    { id: 'inventory', label: 'Services inventoried', value: s.total, note: 'Show all services' },
    { id: 'unknown', label: 'Unknown readiness', value: s.byScore.unknown, scores: ['unknown'], icon: 'unknown' },
    { id: 'ready', label: 'Ready by default on scored paths', value: s.byScore['5'], scores: ['5'], icon: '5' },
    { id: 'config', label: 'Requiring configuration', value: s.requiringConfig, scores: ['4', '3'], icon: '3', note: 'Score 4 or 3' },
    { id: 'partial', label: 'Partially ready', value: s.byScore['2'], scores: ['2'], icon: '2' },
    { id: 'not-ready', label: 'Not ready', value: s.byScore['1'], scores: ['1'], icon: '1' },
    { id: 'not-possible', label: 'Quantum safety not possible', value: s.byScore['0'], scores: ['0'], icon: '0' },
    { id: 'na', label: 'Score not applicable', value: s.byScore['not-applicable'], scores: ['not-applicable'], icon: 'not-applicable' },
  ];

  const card = (m: Metric) => {
    const Icon = m.icon ? SCORE_ICONS[m.icon] : Boxes;
    return (
      <li key={m.id} className="min-w-0">
        <Link
          to={resultsUrl(m.scores)}
          className="card flex h-full min-h-14 w-full flex-col items-start gap-x-3 px-3 py-1.5 text-left text-fg no-underline transition-colors hover:border-[var(--accent)] sm:flex-row sm:items-center"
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
            {m.note && <span className="text-xs text-muted">{m.note}</span>}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="grid gap-6">
      <section aria-labelledby="summary-heading" className="grid gap-2">
        <h2 id="summary-heading" className="text-lg font-semibold">
          All inventoried services (not filtered)
        </h2>
        <p className="text-sm text-muted">
          Counts cover every inventoried service and ignore the search and filters on the Services page. Select a statistic to
          show those services.
        </p>
        <ul id="summary-cards" className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Summary statistics">
          {metrics.map(card)}
        </ul>
      </section>

      <section aria-labelledby="distribution-heading" className="grid gap-2">
        <h2 id="distribution-heading" className="text-lg font-semibold">
          Readiness distribution
        </h2>
        <DistributionBar
          counts={s.byScore}
          total={s.total}
          label="Readiness distribution of all services"
          onSelect={(k) => navigate(resultsUrl([k]))}
        />
        <ul className="flex flex-wrap gap-x-1" aria-label="Filter by readiness score">
          {SCORE_KEYS.map((k) => (
            <li key={k}>
              <Link
                to={resultsUrl([k])}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-xs text-fg no-underline hover:bg-accent-subtle"
              >
                <ScoreBadge score={k} size="sm" reduced />
                <span className="tabular font-semibold">{s.byScore[k]}</span>
                <span className="sr-only">
                  {' '}
                  services ({formatPercent(s.byScore[k], s.total)}). Show these services
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="coverage-heading" className="grid max-w-2xl gap-2">
        <h2 id="coverage-heading" className="text-lg font-semibold">
          Scoring coverage
        </h2>
        <CoverageMeter scored={s.numeric} relevant={s.relevant} label="Scoring coverage" />
        <p className="text-sm text-muted">
          Numeric scores ÷ services where a score is relevant; not the share quantum-safe.{' '}
          <Link to="/methodology?section=coverage" className="link">
            Definition
          </Link>
        </p>
        <p className="text-sm text-muted">
          {s.numericIncomplete} of {s.numeric} numeric scores have incomplete endpoint coverage. {formatNumber(s.endpoints)} endpoints
          reviewed; many cannot be scored.
        </p>
      </section>

      <DatasetLine />
    </div>
  );
}

export default function StatisticsPage() {
  const { state } = useData();
  useEffect(() => {
    document.title = 'Statistics – PQC-Azure';
  }, []);
  return (
    <div className="page-enter mx-auto grid max-w-[1200px] gap-4 px-3 py-6 sm:px-4">
      <h1 id="page-title" tabIndex={-1} className="text-2xl font-semibold outline-none sm:text-[1.875rem]">
        Statistics
      </h1>
      {state.status === 'ready' ? (
        <StatisticsContent />
      ) : state.status === 'loading' ? (
        <p role="status" className="text-sm text-muted">
          Loading service data…
        </p>
      ) : (
        <p role="alert" className="text-sm">
          Service data could not be loaded, so no statistics are shown.{' '}
          <Link to="/" className="link">
            Retry on the Services page
          </Link>
          .
        </p>
      )}
    </div>
  );
}
