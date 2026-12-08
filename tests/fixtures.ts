import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkDataset } from '../src/data/load';
import type { Dataset, Service } from '../src/data/types';

export const ROOT = join(__dirname, '..');
export const DATA = join(ROOT, 'data');

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

let cached: Dataset | null = null;

/** The real dataset from data/, shaped like the browser loader's result. */
export function realDataset(): Dataset {
  if (cached) return cached;
  const services = readdirSync(join(DATA, 'services'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => readJson(join(DATA, 'services', f)));
  cached = checkDataset(readJson(join(DATA, 'meta.json')), readJson(join(DATA, 'categories.json')), services);
  return cached;
}

export function service(id: string): Service {
  const s = realDataset().services.find((x) => x.id === id);
  if (!s) throw new Error(`No service ${id}`);
  return s;
}

/** Deep clone so tests can modify a record safely. */
export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
