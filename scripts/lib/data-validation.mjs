// Ajv (JSON Schema 2020-12) validation of every file in data/ against data/schema/.
// Shared by scripts/validate-data.mjs, the Vite build plugin and the unit tests.
// Python (tools/validate_data.py) remains the authority for cross-file integrity.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function listServiceFiles(dataDir) {
  return readdirSync(join(dataDir, 'services'))
    .filter((f) => f.endsWith('.json'))
    .sort();
}

/** Returns all service records (unchanged), sorted by file name. */
export function readServices(dataDir) {
  return listServiceFiles(dataDir).map((f) => readJson(join(dataDir, 'services', f)));
}

/**
 * Validates meta.json, categories.json and every services/*.json file.
 * @returns {{ errors: string[], counts: { services: number } }}
 */
export function validateData(dataDir) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const schemaDir = join(dataDir, 'schema');
  const validators = {
    service: ajv.compile(readJson(join(schemaDir, 'service.schema.json'))),
    categories: ajv.compile(readJson(join(schemaDir, 'categories.schema.json'))),
    meta: ajv.compile(readJson(join(schemaDir, 'meta.schema.json'))),
  };
  const errors = [];
  const check = (validate, data, label) => {
    if (!validate(data)) {
      for (const e of validate.errors ?? []) {
        errors.push(`${label}${e.instancePath || ''}: ${e.message}`);
      }
    }
  };
  check(validators.meta, readJson(join(dataDir, 'meta.json')), 'meta.json');
  check(validators.categories, readJson(join(dataDir, 'categories.json')), 'categories.json');
  const files = listServiceFiles(dataDir);
  for (const file of files) {
    const record = readJson(join(dataDir, 'services', file));
    check(validators.service, record, `services/${file}`);
    if (record.id !== file.replace(/\.json$/, '')) {
      errors.push(`services/${file}: id "${record.id}" does not match the file name`);
    }
  }
  return { errors, counts: { services: files.length } };
}
