import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DataLoadError, checkDataset, loadDataset } from '../src/data/load';
import { clone, realDataset, ROOT } from './fixtures';
import { CATEGORY_ICONS, FACET_ICONS, FUNCTION_ICONS, PROVIDER_ICONS, SCORE_ICONS, STATUS_ICONS } from '../src/visual/encodings';
import { SCORE_KEYS } from '../src/data/model';
import { scoreLabel } from '../src/data/DataContext';

const data = realDataset();
const metaRaw = clone(data.meta);
const catsRaw = { schemaVersion: '1.2.0', categories: data.categories };

function fakeFetch(map: Record<string, () => Response | Promise<Response>>): typeof fetch {
  return (async (url: string) => {
    const key = Object.keys(map).find((k) => String(url).endsWith(k));
    if (!key) throw new TypeError('network down');
    return map[key]!();
  }) as typeof fetch;
}
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });

describe('data loader', () => {
  it('loads meta, categories and the concatenated services asset', async () => {
    const ds = await loadDataset(
      '/',
      fakeFetch({ 'meta.json': () => json(metaRaw), 'categories.json': () => json(catsRaw), 'services.json': () => json(data.services) }),
    );
    expect(ds.services.length).toBe(data.services.length);
    expect(ds.categories.map((c) => c.order)).toEqual([...ds.categories.map((c) => c.order)].sort((a, b) => a - b));
  });

  it('distinguishes network failure, malformed data and unsupported schema', async () => {
    await expect(loadDataset('/', fakeFetch({}))).rejects.toMatchObject({ kind: 'fetch' });
    await expect(
      loadDataset('/', fakeFetch({ 'meta.json': () => new Response('{nope', { status: 200 }), 'categories.json': () => json(catsRaw), 'services.json': () => json([]) })),
    ).rejects.toMatchObject({ kind: 'malformed' });
    await expect(
      loadDataset('/', fakeFetch({ 'meta.json': () => new Response('', { status: 404 }), 'categories.json': () => json(catsRaw), 'services.json': () => json([]) })),
    ).rejects.toMatchObject({ kind: 'fetch' });
    expect(() => checkDataset({ ...metaRaw, schemaVersion: '2.0.0' }, catsRaw, data.services)).toThrow(DataLoadError);
    const future = clone(data.services);
    future[0]!.schemaVersion = '2.0.0';
    try {
      checkDataset(metaRaw, catsRaw, future);
      throw new Error('should fail');
    } catch (e) {
      expect((e as DataLoadError).kind).toBe('unsupported-schema');
    }
    expect(() => checkDataset(metaRaw, catsRaw, [])).toThrow(/non-empty array/);
  });
});

describe('data-to-visual mappings', () => {
  const v = data.meta.vocabularies;

  it('every score state and value has an icon and a label from meta.json', () => {
    for (const k of SCORE_KEYS) {
      expect(SCORE_ICONS[k]).toBeDefined();
      const label = scoreLabel(data.meta, k);
      const fromMeta = [...v.scoreValues, ...v.scoreStates].find((e) => e.id === k)?.label;
      expect(label).toBe(fromMeta);
    }
    expect(v.scoreValues.map((e) => e.id).sort()).toEqual(['0', '1', '2', '3', '4', '5']);
  });

  it('every status, facet, algorithm function and provider kind has an encoding', () => {
    for (const s of v.pqcStatuses) expect(STATUS_ICONS[s.id]).toBeDefined();
    for (const f of v.connectivityKinds) expect(FACET_ICONS[f.id]).toBeDefined();
    for (const f of v.algorithmFunctions) expect(FUNCTION_ICONS[f.id]).toBeDefined();
    for (const p of v.providerKinds) expect(PROVIDER_ICONS[p.id]).toBeDefined();
  });

  it('every score state and value has a fill in main.css', () => {
    const css = readFileSync(join(ROOT, 'main.css'), 'utf8');
    for (const k of SCORE_KEYS) expect(css).toContain(`.score-fill[data-score='${k}']`);
  });

  it('lists categories without an explicit icon (they use the generic fallback)', () => {
    const missing = data.categories.map((c) => c.id).filter((id) => !CATEGORY_ICONS[id]);
    // Make the gap visible in the test output; the fallback icon keeps the UI working.
    if (missing.length) console.warn(`Categories using the fallback icon: ${missing.join(', ')}`);
    expect(missing).toEqual([]);
  });
});
