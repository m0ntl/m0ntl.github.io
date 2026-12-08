// CLI: validate data/ with Ajv. Exit code 1 on any schema error.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateData } from './lib/data-validation.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { errors, counts } = validateData(join(root, 'data'));
if (errors.length) {
  console.error(`Ajv data validation FAILED (${errors.length} errors):`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`Ajv data validation passed: meta.json, categories.json and ${counts.services} service records.`);
