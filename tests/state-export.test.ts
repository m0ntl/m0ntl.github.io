import { describe, expect, it } from 'vitest';
import { realDataset } from './fixtures';
import { buildIndexes, emptyFilters } from '../src/data/model';
import { defaultViewState, parseViewState, serializeViewState } from '../src/data/urlState';
import { csvCell, toCsv, toJson, CSV_COLUMNS } from '../src/data/export';

const data = realDataset();
const idx = buildIndexes(data);

describe('URL state', () => {
  it('omits defaults', () => {
    expect(serializeViewState(defaultViewState())).toBe('');
  });

  it('round-trips search, filters, sort, view, density and grouping', () => {
    const state = {
      ...defaultViewState(),
      q: 'front door',
      searchAll: true,
      filters: { ...emptyFilters(), category: ['networking', 'security'], score: ['5', 'unknown'], fn: ['key-exchange'], publicEndpoint: ['supported'] },
      view: 'table' as const,
      density: 'compact' as const,
      group: 'score' as const,
      sort: 'coverage' as const,
    };
    const qs = serializeViewState(state);
    const parsed = parseViewState(qs.slice(1), idx.options);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.state).toEqual(state);
  });

  it('ignores invalid values and reports them', () => {
    const parsed = parseViewState('score=9,5&view=grid&density=huge&sort=random&foo=1&cat=networking', idx.options);
    expect(parsed.state.filters.score).toEqual(['5']);
    expect(parsed.state.filters.category).toEqual(['networking']);
    expect(parsed.state.view).toBe('heatmap');
    expect(parsed.invalid).toEqual(expect.arrayContaining(['score=9', 'view=grid', 'density=huge', 'sort=random', 'foo']));
  });

  it('keeps the reserved endpoint parameter', () => {
    expect(parseViewState('endpoint=abc', idx.options).invalid).toEqual([]);
    expect(serializeViewState(defaultViewState(), { endpoint: 'abc' })).toBe('?endpoint=abc');
  });
});

describe('export', () => {
  it('guards against formula injection and quotes special characters', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@x')).toBe("'@x");
    expect(csvCell('\tx')).toBe("'\tx");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
  });

  it('writes a UTF-8 BOM, the documented columns and one row per service, without criticality', () => {
    const csv = toCsv(data.services.slice(0, 3));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines.length).toBe(4);
    expect(csv).not.toMatch(/criticality/i);
    expect(lines[0]).toContain('score_rationale');
    expect(lines[0]).toContain('coverage_scored');
  });

  it('exports JSON records verbatim with dataset metadata and filter state', () => {
    const services = data.services.slice(0, 2);
    const parsed = JSON.parse(toJson(services, data.meta, defaultViewState(), '#/'));
    expect(parsed.services).toEqual(services);
    expect(parsed.dataset).toEqual(data.meta.dataset);
    expect(parsed.services[0].pqc.criticality).toBeDefined();
    expect(parsed.filterState).toBeDefined();
  });
});
