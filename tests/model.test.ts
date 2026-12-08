import { describe, expect, it } from 'vitest';
import { clone, realDataset, service } from './fixtures';
import {
  buildGroups,
  buildIndexes,
  canonicalOrder,
  compareServices,
  computeResults,
  emptyFilters,
  facetCounts,
  matchInfo,
  matchesFilters,
  matchingEndpointIds,
  queryTerms,
  scoreKey,
} from '../src/data/model';
import type { Service } from '../src/data/types';

const data = realDataset();
const idx = buildIndexes(data);

function search(q: string, all = false) {
  return computeResults(data, idx, q, all, emptyFilters()).results.map((s) => s.id);
}

describe('search', () => {
  it('finds abbreviations and former names that appear in service names', () => {
    expect(search('AKS')).toContain('azure-kubernetes-service');
    expect(search('formerly azure ad')).toContain(data.services.find((s) => /formerly Azure AD/i.test(s.name))!.id);
  });

  it('is case-insensitive, normalizes whitespace and requires every term', () => {
    expect(search('  FRONT    door ')).toContain('azure-front-door');
    expect(search('front zzzzzz')).toEqual([]);
  });

  it('matches algorithm item names and explains non-name matches', () => {
    const ids = search('MLKEM768');
    expect(ids).toContain('azure-front-door');
    const info = matchInfo(idx.search.get('azure-front-door')!, queryTerms('MLKEM768'), false);
    expect(info?.label).toMatch(/Endpoint|Algorithm|PQC summary/);
    expect(matchingEndpointIds(idx.search.get('azure-front-door')!, queryTerms('MLKEM768'), false)).toContain(
      service('azure-front-door').endpoints[0]!.id,
    );
  });

  it('only searches protocols, notes and caveats when Search all text is on', () => {
    expect(search('TLSv1.2')).not.toContain('azure-front-door');
    expect(search('TLSv1.2', true)).toContain('azure-front-door');
    expect(search('appliances')).not.toContain('visual-studio');
    expect(search('appliances', true)).toContain('visual-studio');
  });
});

function fakeService(id: string, endpoints: Service['endpoints']): Service {
  const base = clone(service('azure-front-door'));
  return { ...base, id, name: id, endpoints } as Service;
}

describe('same-endpoint / same-item filter rule', () => {
  const fd = service('azure-front-door');
  const pq = fd.endpoints[0]!;
  // Two endpoints: one opt-in key exchange item on endpoint A, one default-on signature item on endpoint B.
  const split = fakeService('split', [
    { ...clone(pq), id: 'a', algorithms: { text: 'x', items: [{ name: 'A', function: 'key-exchange', availability: 'available', enablement: 'opt-in' }] } },
    {
      ...clone(pq),
      id: 'b',
      readiness: { status: 'pq-hybrid-documented', provider: { kind: 'operating-system' } },
      algorithms: { text: 'y', items: [{ name: 'B', function: 'signature', availability: 'available', enablement: 'default-on' }] },
    },
  ] as Service['endpoints']);

  it('does not combine conditions from different algorithm items', () => {
    const f = { ...emptyFilters(), fn: ['key-exchange'], enablement: ['default-on'] };
    expect(matchesFilters(split, f)).toBe(false);
    expect(matchesFilters(split, { ...emptyFilters(), fn: ['signature'], enablement: ['default-on'] })).toBe(true);
  });

  it('requires endpoint conditions on the same endpoint as the algorithm item', () => {
    expect(matchesFilters(split, { ...emptyFilters(), provider: ['service'], fn: ['signature'] })).toBe(false);
    expect(matchesFilters(split, { ...emptyFilters(), provider: ['operating-system'], fn: ['signature'] })).toBe(true);
    expect(matchesFilters(split, { ...emptyFilters(), provider: ['operating-system'], endpointStatus: ['pq-hybrid-documented'] })).toBe(true);
  });

  it('combines values within a filter with OR and filters with AND', () => {
    expect(matchesFilters(split, { ...emptyFilters(), fn: ['signature', 'certificates'] })).toBe(true);
    expect(matchesFilters(split, { ...emptyFilters(), fn: ['signature'], lifecycle: ['preview'] })).toBe(false);
  });
});

describe('disjunctive facet counts', () => {
  it('ignore the selections in their own group and keep zero-count options', () => {
    const f = { ...emptyFilters(), score: ['5'] };
    const counts = facetCounts(data.services, f, idx.options);
    const all = facetCounts(data.services, emptyFilters(), idx.options);
    expect(counts.score).toEqual(all.score);
    expect(counts.score['4']).toBe(0);
    const total = Object.values(all.category).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(data.services.length); // counts are not additive across categories
    expect(counts.category.networking).toBe(data.services.filter((s) => s.categories.includes('networking') && scoreKey(s.pqc.score) === '5').length);
  });

  it('apply the same-item rule', () => {
    const f = { ...emptyFilters(), enablement: ['default-on'] };
    const counts = facetCounts(data.services, f, idx.options);
    const expected = data.services.filter((s) =>
      s.endpoints.some((e) => (e.algorithms.items ?? []).some((i) => i.function === 'signature' && i.enablement === 'default-on')),
    ).length;
    expect(counts.fn.signature).toBe(expected);
  });
});

describe('sorting', () => {
  it('puts Unknown then Not applicable last in both score directions', () => {
    for (const sort of ['score-desc', 'score-asc'] as const) {
      const keys = [...data.services].sort(compareServices(sort)!).map((s) => scoreKey(s.pqc.score));
      const firstUnknown = keys.indexOf('unknown');
      const firstNa = keys.indexOf('not-applicable');
      expect(keys.slice(firstUnknown).every((k) => k === 'unknown' || k === 'not-applicable')).toBe(true);
      expect(keys.slice(firstNa).every((k) => k === 'not-applicable')).toBe(true);
    }
  });

  it('canonical catalog order takes the first occurrence of each service in category order', () => {
    const groups = buildGroups(data.services, data.categories, idx.byId, 'category', 'catalog', []);
    const order = canonicalOrder(data.services, groups, 'catalog');
    expect(order.length).toBe(data.services.length);
    expect(order[0]!.id).toBe(data.categories[0]!.serviceIds[0]);
  });
});

describe('stored values are displayed, not recomputed', () => {
  it('scoreKey reads the stored score even when it contradicts the readiness data', () => {
    const tampered = clone(service('azure-front-door'));
    tampered.pqc.score = { ...tampered.pqc.score, state: 'scored', value: 2 };
    expect(scoreKey(tampered.pqc.score)).toBe('2');
  });
});
