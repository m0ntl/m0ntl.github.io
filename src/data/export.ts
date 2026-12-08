// Browser-side export of the currently filtered services (Design.md §11).
import type { Meta, Service } from './types';
import { scoreKey } from './model';
import type { ViewState } from './urlState';

export const CSV_COLUMNS = [
  'id',
  'name',
  'categories',
  'lifecycle',
  'score_state',
  'score_value',
  'score_rationale',
  'coverage_scored',
  'coverage_relevant',
  'pqc_status',
  'pqc_summary',
  'endpoints',
  'url',
] as const;

/** Prefixes cells that a spreadsheet could interpret as a formula. */
export function csvCell(value: string | number | undefined): string {
  let s = value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(services: Service[]): string {
  const rows = [CSV_COLUMNS.join(',')];
  for (const s of services) {
    const sc = s.pqc.score;
    const k = scoreKey(sc);
    rows.push(
      [
        s.id,
        s.name,
        s.categories.join(';'),
        s.lifecycle,
        sc.state ?? k,
        sc.state === 'scored' ? sc.value : undefined,
        sc.rationale,
        sc.coverage.scored,
        sc.coverage.relevant,
        s.pqc.status,
        s.pqc.summary,
        s.endpoints.length,
        s.url,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  // UTF-8 BOM so spreadsheet tools detect the encoding.
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function toJson(services: Service[], meta: Meta, state: ViewState, query: string): string {
  return JSON.stringify(
    {
      exportedFrom: 'PQC-Azure',
      dataset: meta.dataset,
      filterState: {
        query: state.q,
        searchAllText: state.searchAll,
        filters: state.filters,
        sort: state.sort,
        url: query,
      },
      serviceCount: services.length,
      services,
    },
    null,
    2,
  );
}

export function download(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
