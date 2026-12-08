// Loads meta.json, categories.json and the concatenated services asset (Design.md §12).
// The browser never validates against the schema; it only checks the schema major version.
import type { CategoriesFile, Dataset, Meta, Service } from './types';

export const SUPPORTED_SCHEMA_MAJOR = 1;

export type LoadErrorKind = 'fetch' | 'malformed' | 'unsupported-schema';

export class DataLoadError extends Error {
  constructor(
    public kind: LoadErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'DataLoadError';
  }
}

function major(version: unknown): number | null {
  if (typeof version !== 'string') return null;
  const m = /^(\d+)\.\d+\.\d+$/.exec(version);
  return m ? Number(m[1]) : null;
}

async function fetchJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await fetcher(url, { cache: 'no-cache' });
  } catch (e) {
    throw new DataLoadError('fetch', `Network error while loading ${url}: ${(e as Error).message}`);
  }
  if (!res.ok) throw new DataLoadError('fetch', `Loading ${url} failed with HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new DataLoadError('malformed', `${url} is not valid JSON`);
  }
}

/** Shape and version checks only. Full validation happens at build and test time with Ajv. */
export function checkDataset(metaRaw: unknown, categoriesRaw: unknown, servicesRaw: unknown): Dataset {
  const meta = metaRaw as Meta;
  const cats = categoriesRaw as CategoriesFile;
  if (!meta || typeof meta !== 'object' || !meta.dataset || !meta.vocabularies) {
    throw new DataLoadError('malformed', 'meta.json is missing its dataset or vocabularies');
  }
  if (major(meta.schemaVersion) !== SUPPORTED_SCHEMA_MAJOR) {
    throw new DataLoadError('unsupported-schema', `meta.json schema version ${String(meta.schemaVersion)} is not supported`);
  }
  if (!cats || !Array.isArray(cats.categories)) {
    throw new DataLoadError('malformed', 'categories.json has no categories list');
  }
  if (major(cats.schemaVersion) !== SUPPORTED_SCHEMA_MAJOR) {
    throw new DataLoadError('unsupported-schema', `categories.json schema version ${String(cats.schemaVersion)} is not supported`);
  }
  if (!Array.isArray(servicesRaw) || servicesRaw.length === 0) {
    throw new DataLoadError('malformed', 'The services asset is not a non-empty array');
  }
  for (const s of servicesRaw as Service[]) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.pqc || !Array.isArray(s.endpoints)) {
      throw new DataLoadError('malformed', 'A service record is malformed');
    }
    if (major(s.schemaVersion) !== SUPPORTED_SCHEMA_MAJOR) {
      throw new DataLoadError('unsupported-schema', `Service ${s.id} uses unsupported schema version ${String(s.schemaVersion)}`);
    }
  }
  const categories = [...cats.categories].sort((a, b) => a.order - b.order);
  return { meta, categories, services: servicesRaw as Service[] };
}

export async function loadDataset(base: string = import.meta.env.BASE_URL, fetcher: typeof fetch = fetch): Promise<Dataset> {
  const [meta, categories, services] = await Promise.all([
    fetchJson(`${base}data/meta.json`, fetcher),
    fetchJson(`${base}data/categories.json`, fetcher),
    fetchJson(`${base}data/services.json`, fetcher),
  ]);
  return checkDataset(meta, categories, services);
}
