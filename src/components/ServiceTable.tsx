import { Link } from 'react-router';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useReadyData } from '../data/DataContext';
import { scoreKey, type SortKey } from '../data/model';
import type { Service } from '../data/types';
import { highlight } from '../lib/markdown';
import { setReturnContext } from '../lib/returnContext';
import { useIsDesktop, useIsTablet } from '../lib/hooks';
import { BADGE_ICONS } from '../visual/encodings';
import { EndpointStrip, ScoreBadge, StatusChip } from './primitives';

type Col = 'name' | 'score' | 'coverage';

function sortState(col: Col, sort: SortKey): 'ascending' | 'descending' | undefined {
  if (col === 'name') return sort === 'name-asc' ? 'ascending' : sort === 'name-desc' ? 'descending' : undefined;
  if (col === 'score') return sort === 'score-asc' ? 'ascending' : sort === 'score-desc' ? 'descending' : undefined;
  return sort === 'coverage' ? 'descending' : undefined;
}

function nextSort(col: Col, sort: SortKey): SortKey {
  if (col === 'name') return sort === 'name-asc' ? 'name-desc' : 'name-asc';
  if (col === 'score') return sort === 'score-desc' ? 'score-asc' : 'score-desc';
  return 'coverage';
}

function coverageCell(s: Service) {
  const { scored, relevant } = s.pqc.score.coverage;
  if (relevant === 0) return 'No relevant endpoints to score';
  return `${scored} of ${relevant} relevant endpoint${relevant === 1 ? '' : 's'} scored`;
}

export function ServiceTable({
  services,
  sort,
  onSort,
  terms,
  search,
  selectedId,
}: {
  services: Service[];
  sort: SortKey;
  onSort: (s: SortKey) => void;
  terms: string[];
  search: string;
  selectedId?: string;
}) {
  const { idx } = useReadyData();
  const isTablet = useIsTablet();
  const isDesktop = useIsDesktop();

  const nameLink = (s: Service) => (
    <Link
      to={{ pathname: `/services/${s.id}`, search }}
      state={{ fromResults: true }}
      className="link font-semibold"
      data-tile-key={`${s.id}::table`}
      data-service-id={s.id}
      aria-current={s.id === selectedId ? 'true' : undefined}
      onClick={() => setReturnContext({ tileKey: `${s.id}::table`, serviceId: s.id, scrollY: window.scrollY })}
    >
      {highlight(s.name, terms)}
    </Link>
  );

  if (!isTablet) {
    return (
      <ul className="grid gap-2" aria-label="Services">
        {services.map((s) => (
          <li key={s.id} className="card grid gap-2 p-3">
            <div className="text-sm">{nameLink(s)}</div>
            <div className="flex flex-wrap items-center gap-2">
              <ScoreBadge score={s.pqc.score} size="md" />
              <StatusChip status={s.pqc.status} />
              {s.lifecycle === 'preview' && (
                <span className="pill">
                  <BADGE_ICONS.preview size={12} strokeWidth={1.75} aria-hidden="true" /> Service preview
                </span>
              )}
            </div>
            <p className="text-xs text-muted">Endpoint scoring coverage: {coverageCell(s)}</p>
          </li>
        ))}
      </ul>
    );
  }

  const header = (col: Col, label: string) => {
    const state = sortState(col, sort);
    const Icon = state === 'ascending' ? ArrowUp : state === 'descending' ? ArrowDown : ArrowUpDown;
    return (
      <th scope="col" aria-sort={state}>
        <button type="button" className="inline-flex min-h-11 items-center gap-1 font-semibold" onClick={() => onSort(nextSort(col, sort))}>
          {label}
          <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{state ? `, sorted ${state}` : ', sortable'}</span>
        </button>
      </th>
    );
  };

  return (
    <div
      className="card overflow-auto"
      style={{ maxHeight: 'calc(100vh - var(--header-h) - var(--toolbar-h) - 24px)' }}
      role="region"
      aria-label="Services table (scrolls)"
      tabIndex={0}
    >
      <table className="data-table">
        <caption className="sr-only">Filtered services, one row per unique service</caption>
        <thead>
          <tr>
            {header('name', 'Name')}
            <th scope="col">Categories</th>
            {header('score', 'Score')}
            <th scope="col">PQC status</th>
            {header('coverage', 'Endpoint scoring coverage')}
            <th scope="col">Preview</th>
            {isDesktop && <th scope="col">Endpoints</th>}
          </tr>
        </thead>
        <tbody>
          {services.map((s) => (
            <tr key={s.id} data-score={scoreKey(s.pqc.score)}>
              <th scope="row" className="min-w-48 max-w-72 text-left font-normal">
                {nameLink(s)}
              </th>
              <td className="min-w-40 text-muted">{s.categories.map((c) => idx.categoryById.get(c)?.name ?? c).join(' · ')}</td>
              <td>
                <ScoreBadge score={s.pqc.score} size="md" />
              </td>
              <td>
                <StatusChip status={s.pqc.status} />
              </td>
              <td className="min-w-44 tabular">{coverageCell(s)}</td>
              <td>
                {s.lifecycle === 'preview' ? (
                  <span className="pill">
                    <BADGE_ICONS.preview size={12} strokeWidth={1.75} aria-hidden="true" /> Service preview
                  </span>
                ) : null}
              </td>
              {isDesktop && (
                <td>
                  <EndpointStrip service={s} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
