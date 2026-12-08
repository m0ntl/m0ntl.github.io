export interface DataValidationResult {
  errors: string[];
  counts: { services: number };
}
export function validateData(dataDir: string): DataValidationResult;
export function listServiceFiles(dataDir: string): string[];
export function readServices(dataDir: string): unknown[];
