import { useState } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { SCORE_KEYS } from '../data/model';
import { useReadyData, scoreDefinition } from '../data/DataContext';
import { BADGE_ICONS } from '../visual/encodings';
import { ScoreBadge, StatusChip } from './primitives';

function LegendBody() {
  const { data } = useReadyData();
  return (
    <div className="grid gap-1 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <ul className="contents" aria-label="Readiness scores">
          {SCORE_KEYS.map((k) => (
            <li key={k} className="inline-flex" title={scoreDefinition(data.meta, k)}>
              <ScoreBadge score={k} size="sm" />
            </li>
          ))}
        </ul>
        <span className="pill" title="Catalog marker for the service; says nothing about the maturity of its PQ option">
          <BADGE_ICONS.preview size={12} strokeWidth={1.75} aria-hidden="true" /> Service preview
        </span>
        <span className="pill">
          <BADGE_ICONS.preview size={12} strokeWidth={1.75} aria-hidden="true" /> PQ option preview
        </span>
        <span className="pill">
          <BADGE_ICONS.planned size={12} strokeWidth={1.75} aria-hidden="true" /> Planned algorithms
        </span>
        <ul className="contents" aria-label="PQC status chips">
          {data.meta.vocabularies.pqcStatuses.map((s) => (
            <li key={s.id} className="inline-flex">
              <StatusChip status={s.id} />
            </li>
          ))}
        </ul>
        <span className="text-xs">
          <Link to="/methodology?section=scores" className="link">
            How scores work
          </Link>{' '}
          ·{' '}
          <Link to="/glossary?term=status-not-documented" className="link">
            Definitions
          </Link>
        </span>
      </div>
      <p className="text-xs text-muted">
        Services can appear in more than one category; group counts list each category’s services, all other counts count each
        service once.
      </p>
    </div>
  );
}

export function Legend() {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Legend" className="border-y border-line py-1">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 text-sm font-semibold"
        aria-expanded={open}
        aria-controls="legend-body"
        onClick={() => setOpen(!open)}
      >
        <ChevronRight size={16} strokeWidth={1.75} className="chevron" aria-hidden="true" />
        Legend: readiness scores and PQC status
      </button>
      <div id="legend-body" hidden={!open} className="pb-3">
        <LegendBody />
      </div>
    </section>
  );
}
