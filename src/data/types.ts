// Friendly names for the types generated from data/schema (never hand-written).
import type {
  Algorithm,
  AzureServicePQCReadinessRecord,
  Connectivity,
  Endpoint,
  EndpointSource,
  Facet,
  ServiceSource,
  PqcStatus,
  ServiceStatus,
} from './generated/service';
import type { AzureCatalogCategories } from './generated/categories';
import type { DatasetMetadataSharedReferencesAndVocabularies } from './generated/meta';

export type Service = AzureServicePQCReadinessRecord;
export type { Algorithm, Connectivity, Endpoint, EndpointSource, Facet, ServiceSource, PqcStatus, ServiceStatus };
export type ServiceScore = Service['pqc']['score'];
export type EndpointScore = Endpoint['score'];
export type AnyScore = { state?: 'scored' | 'unknown' | 'not-applicable'; value?: number };
export type CategoriesFile = AzureCatalogCategories;
export type Category = AzureCatalogCategories['categories'][number];
export type Meta = DatasetMetadataSharedReferencesAndVocabularies;
export type Vocabularies = Meta['vocabularies'];
export type VocabEntry = { id: string; label: string; description?: string };

export type FacetKey = keyof Connectivity;
export type FacetAvailability = Facet['availability'];
export type AlgorithmFunction = Algorithm['function'];
export type AlgorithmForm = NonNullable<Algorithm['form']>;
export type AlgorithmAvailability = Algorithm['availability'];
export type AlgorithmEnablement = Algorithm['enablement'];
export type ProviderKind = NonNullable<Endpoint['readiness']['provider']>['kind'];
export type SourceRole = EndpointSource['role'];

/** A score key used for display, filters and grouping: '5'..'0', 'unknown', 'not-applicable'. */
export type ScoreKey = '5' | '4' | '3' | '2' | '1' | '0' | 'unknown' | 'not-applicable';

export interface Dataset {
  meta: Meta;
  categories: Category[];
  services: Service[];
}
