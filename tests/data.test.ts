import { describe, expect, it } from 'vitest';
import { validateData } from '../scripts/lib/data-validation.mjs';
import { DATA, realDataset } from './fixtures';
import { SCORE_KEYS, buildGroups, buildIndexes, effectiveSort, scoreKey, summarize } from '../src/data/model';

describe('data files', () => {
  it('validate against the JSON Schemas with Ajv', () => {
    const { errors, counts } = validateData(DATA);
    expect(errors).toEqual([]);
    expect(counts.services).toBe(realDataset().meta.dataset.serviceCount);
  });

  it('every shared reference used by a service resolves in meta.sharedReferences', () => {
    const { meta, services } = realDataset();
    const missing: string[] = [];
    for (const s of services) {
      for (const src of s.sources) if ('ref' in src && !meta.sharedReferences[src.ref]) missing.push(`${s.id}: ${src.ref}`);
    }
    expect(missing).toEqual([]);
  });
});

describe('counting rules', () => {
  const data = realDataset();
  const idx = buildIndexes(data);

  it('summary counts equal counts computed directly from the stored scores', () => {
    const s = summarize(data.services);
    const direct = Object.fromEntries(SCORE_KEYS.map((k) => [k, 0]));
    for (const svc of data.services) {
      const sc = svc.pqc.score;
      const k = sc.state === 'scored' ? String(sc.value) : sc.state === 'not-applicable' ? 'not-applicable' : 'unknown';
      direct[k] = (direct[k] ?? 0) + 1;
    }
    expect(s.byScore).toEqual(direct);
    expect(s.total).toBe(data.services.length);
    expect(s.requiringConfig).toBe(direct['4']! + direct['3']!);
    expect(s.numeric).toBe(SCORE_KEYS.slice(0, 6).reduce((n, k) => n + direct[k]!, 0));
    expect(s.relevant).toBe(data.services.length - direct['not-applicable']!);
    expect(s.numericIncomplete).toBe(
      data.services.filter((x) => x.pqc.score.state === 'scored' && x.pqc.score.coverage.scored < x.pqc.score.coverage.relevant).length,
    );
  });

  it('matches the documented reference values for dataset 1.2.0', () => {
    if (data.meta.dataset.datasetVersion !== '1.2.0') return;
    const s = summarize(data.services);
    expect(s.total).toBe(196);
    expect(s.byScore).toMatchObject({ '5': 2, '4': 0, '3': 6, '2': 2, '1': 21, '0': 1, unknown: 151, 'not-applicable': 13 });
    expect(s.numeric).toBe(32);
    expect(s.relevant).toBe(183);
    expect(s.numericIncomplete).toBe(31);
    expect(s.endpoints).toBe(469);
  });

  it('Group by Category renders one tile per listing (276) for the unique services (196)', () => {
    const groups = buildGroups(data.services, data.categories, idx.byId, 'category', effectiveSort(null, 'heatmap', 'category'), []);
    const tiles = groups.reduce((n, g) => n + g.services.length, 0);
    const listings = data.categories.reduce((n, c) => n + c.serviceIds.length, 0);
    expect(tiles).toBe(listings);
    expect(new Set(groups.flatMap((g) => g.services.map((s) => s.id))).size).toBe(data.services.length);
    if (data.meta.dataset.datasetVersion === '1.2.0') expect(tiles).toBe(276);
  });

  it('Group by Readiness score shows each service exactly once', () => {
    const groups = buildGroups(data.services, data.categories, idx.byId, 'score', 'name-asc', []);
    const ids = groups.flatMap((g) => g.services.map((s) => s.id));
    expect(ids.length).toBe(data.services.length);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of groups) for (const s of g.services) expect(scoreKey(s.pqc.score)).toBe(g.key);
  });
});
