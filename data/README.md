# Azure services – PQC readiness data

```
data/
  meta.json                 dataset info, provenance text, vocabularies (labels)
  categories.json           21 catalog categories: id, name, order, ordered serviceIds
  services/<id>.json        one self-contained record per service (188)
  schema/
    service.schema.json     service record
    categories.schema.json
    meta.schema.json
  MIGRATION-REPORT.md       completeness report, ambiguities, assumptions
tools/
  compute_scores.py         computes the 0-5 quantum-readiness scores and writes them into services/*.json
  score_overrides.json      curated score exceptions (with rationale) that the rules can't express
  compute_criticality.py    computes the 0-5 quantum-readiness criticality of every service (pqc.criticality)
  criticality_factors.json  curated exposure/impact factors per service (input of compute_criticality.py)
  validate_data.py          schema + integrity checks + stored scores and criticality up to date
  test_schema.py            negative schema tests, scoring-rule tests and criticality-rule tests
```

This layout follows the repository's [Design.md](../Design.md) §12 (`data/services/<id>.json`, `data/categories.json`, `data/meta.json`).

## 1. What the source contains

`services.md` had three views of the same 203 services (three of them were removed after the migration, leaving 200, four more later, leaving 196, and five storage services later merged into Storage Accounts, leaving 191, then three more removed by the owner, leaving 188; see [MIGRATION-REPORT.md](./MIGRATION-REPORT.md)):

1. **Catalog** – 21 categories, 284 listings (66 services appear in 2–4 categories, with an optional `*(Preview)*` marker and sometimes a category-specific description).
2. **Summary table** – one overall PQC status per service.
3. **Connectivity details** – per service, always the same shape:
   - five network-connectivity facets (public endpoint, private endpoint, VNet integration/injection, service endpoints, other exposure) – free text,
   - `Caveats`, `Sources` (bare URLs and shared `[PL]`-style labels), a PQC summary,
   - 1–6 **assessed endpoints** (489 total), each with PQ status, protocols/TLS, PQC algorithms, notes and source links.

Key finding: **PQC readiness is assessed per *endpoint (communication path)*, not per connectivity facet.** One endpoint ("Public / private endpoint – HTTPS") can span several facets, and some endpoints (SFTP, MACsec, guest-OS TLS, signing keys) match none.

**Schema 2.0.0 removed the connectivity facets**, together with the service-level `Sources` that backed them and the shared `[PL]`-style references. How traffic reaches a service (public or private IP, Private Link, VNet integration, service endpoints, firewall rules, VPN/ExpressRoute) does not change the algorithms negotiated on its cryptographic paths, and the endpoints already record those paths' protocols and algorithms. 2.0.0 also replaced the catalog marketing descriptions with neutral, factual `description`s (dropping `descriptionByCategory`). `caveats` became optional, keeping only cryptography-relevant text verbatim (6 services). The Virtual Machines family (Virtual Machines, Virtual Machine Scale Sets, Spot Virtual Machines, Dedicated Host) lost its endpoints for management access (RDP/SSH), Azure Bastion and hybrid VPN/ExpressRoute access with managed-disk Private Link: network routes and other services are not endpoints of a service (see [METHODOLOGY.md](../METHODOLOGY.md#unit-of-assessment-the-endpoint)).

## 2. Model

```mermaid
erDiagram
  CATEGORY ||--o{ SERVICE : "lists (many-to-many, by id)"
  SERVICE ||--|| PQC-ROLLUP : "pqc {status, summary, score, criticality}"
  SERVICE ||--|{ ENDPOINT : "assessed paths"
  ENDPOINT ||--|| READINESS : "status, qualifier, parts, provider"
  ENDPOINT ||--|| SCORE : "state, value 0-5, basis, rationale"
  ENDPOINT ||--o{ ALGORITHM : "only when PQ is documented"
  ENDPOINT ||--|{ SOURCE : "cited | checked"
  READINESS }o--o| SERVICE : "provider.serviceId (e.g. WAF -> Front Door)"
```

Design decisions

| Decision | Reason |
|---|---|
| One file per service, self-contained records; categories/meta separate | Small diffs, no merge conflicts, each file loads independently. Only cross-file links are category ids and `provider.serviceId`, both checked by `validate_data.py`. |
| No connectivity facets or service-level sources (2.0.0) | Network reachability does not change a path's cryptography, and the facets drew attention away from the endpoints. Schema 1.x had five required facets `{availability, text}` and connectivity `sources` (URLs or shared `[LABEL]` references). |
| `description` is authored; `caveats` is optional | One neutral, factual statement of what the service does (no marketing, no PQC claims). Caveats keep only cryptography-relevant source text, verbatim; omitted when none applies. |
| `endpoints[]` is a separate list with its own `readiness` | Matches where the source assesses PQC (see §1). |
| Assessment prose kept verbatim as inline-Markdown strings (`protocols`, `notes`, `title`, `caveats`, `summary`) | No loss of assessment information. Only fields that are filtered on (status, algorithms, provider, source role) are structured. |
| Omitted property = no information; `"Not documented"` = a source statement | Missing, unknown and not-documented are never conflated. No empty strings, no `null`s (schema forbids both). |
| Normalised only where the source already shares: categories | Endpoint citations stay embedded; de-duplicating them would add a join for ~1.1k short items. |
| Ids: kebab-case, derived from the name (`azure-front-door`); endpoint ids unique per service (`<service>/<endpoint>`) | Stable keys for URLs and history. Never rename or reuse; file name must equal `id`. |
| Versioning: `schemaVersion` (semver, `^2\.x`) in every file, `datasetVersion` in `meta.json` | Major = breaking; minor = additive. `additionalProperties:false` everywhere so new fields require a deliberate schema bump. |

## 3. PQC readiness vocabulary

Only values the source uses are in the vocabulary. Definitions are in `meta.json → vocabularies.pqcStatuses`.

| `readiness.status` | Source wording | Means | Does **not** mean |
|---|---|---|---|
| `pq-hybrid-documented` | "PQ hybrid documented" (service level: "… (see entry for scope)") | Docs describe PQ support for this path | Enabled by default (see `algorithms.items[].enablement`) or hybrid KEX (the source also uses it for ML-DSA – see `function`/`form`) |
| `classical-only-documented` | "Classical only (documented)" (service level: "… on some endpoints; no PQ") | Docs enumerate only classical algorithms | That the docs say PQ is unsupported (most notes say they don't) |
| `not-documented` | "Not documented" | Examined docs don't mention PQC | Unsupported, or classical-only |
| `not-applicable` | "N/A" | Assessment doesn't apply (retired, control-plane only, no TLS termination…) | Unknown |
| `mixed` | "N/A (platform channels); Not documented (hybrid VPN/ExpressRoute)" | Several scopes with different statuses; `readiness.parts[]` lists them. No endpoint uses it at dataset 2.0.0 (the only one was removed with the VM-family hybrid paths) | – |

**Maintainer assessments:** for 29 services the owner assessed that they do not support PQC (20, recorded as `classical-only-documented`) or that a PQC assessment does not apply (9, `not-applicable`), although the Microsoft documentation does not state this explicitly. The `notes` of each affected endpoint begin with "Maintainer assessment:", so these findings stay distinguishable from documented ones; [MIGRATION-REPORT.md](./MIGRATION-REPORT.md) lists the services. By the owner's rule, a service reached only through the control plane (Azure portal or Azure Resource Manager), with no endpoint of its own, is `not-applicable` on every endpoint and has no `tools/criticality_factors.json` entry; the control plane itself is assessed in `azure-resource-manager` ([METHODOLOGY.md](../METHODOLOGY.md), "Unit of assessment"). The owner also approved guest-OS endpoints (`pq-hybrid-documented`, provider `operating-system`, score 3, notes starting "Maintainer assessment:" and stating the connection direction covered) for four services whose customers administer a Windows 11 guest OS: Azure Virtual Desktop, Microsoft Dev Box, Azure DevTest Labs and Azure Lab Services. Azure Kubernetes Service, Batch, Cloud Services and Data Science Virtual Machines carry "Maintainer assessment:" notes explaining why they have no such endpoint.

Dimensions the source distinguishes, and where they live

| Distinction | Field |
|---|---|
| Current vs future | `algorithms.items[].availability`: `available` / `planned` / `unspecified` (`preview` reserved) |
| Default vs opt-in | `algorithms.items[].enablement`: `default-on` / `opt-in` / `unspecified` |
| Algorithm vs protocol support | `protocols` (text) vs `algorithms.items[]` (`function`: key-exchange, signature, certificates, cryptographic-api, symmetric-encryption; `form`: hybrid, pure, composite; optional `standard`) |
| Native vs dependency-based | `readiness.provider`: `service` / `other-service` (+ `serviceId`) / `operating-system` |
| Service-wide vs path-specific | service `pqc` rollup vs per-endpoint `readiness` |
| Qualified status | `readiness.qualifier` (e.g. "PQ signature key type only; not a transport/key-exchange feature") |

Schema-enforced consistency: `pq-hybrid-documented` ⇒ `algorithms.items` and `provider` required; any other status ⇒ neither allowed; `mixed` ⇔ `parts`; `other-service` ⇒ `serviceId`.

### Quantum-readiness score (schema 1.1)

Every service (`pqc.score`) and every endpoint (`endpoints[].score`) carries a score object, because the static site reads only these JSON files. It is **generated, not hand-edited**: run `python tools/compute_scores.py` after changing readiness data or `tools/score_overrides.json` (`--check` reports stale files; `validate_data.py` fails when stored scores are out of date).

| Field | Meaning |
|---|---|
| `state` | `scored` (numeric `value` 0-5), `unknown` (no usable evidence; never a guess) or `not-applicable` (a score is irrelevant, e.g. DDoS Protection, retired or pass-through services). `value` exists only when `scored`. |
| `value` | 5 ready by default · 4 minimal config · 3 significant config · 2 partial (preview only, or a mix of quantum-safe and classical-only paths) · 1 not ready (classical only documented, no PQ option documented) · 0 not possible (documented to preclude quantum safety, e.g. no in-transit encryption at all; only via a curated entry). |
| `basis` | `derived` (rules) or `curated` (entry in `tools/score_overrides.json`; `rationale` is then required). |
| `rationale` | Why (always present at service level). |
| `coverage` | Service level only: `{scored, relevant}` endpoints, so a UI can flag partial evidence (for example, App Service scores 5 on 2 of 5 endpoints; the other 3 are undocumented). |

Rules (scoring version `meta.dataset.scoringVersion`, documented in the `tools/compute_scores.py` docstring): `not-applicable` → not-applicable; `not-documented` → unknown; `classical-only-documented` → 1; `pq-hybrid-documented` → 5 if a generally available item is on by default, 4 if only opt-in (3 when the provider is the operating system, because OS builds and settings are significant configuration), 2 if only preview, otherwise unknown (availability/enablement not stated); `mixed` → aggregate of its parts. A service is the lowest score of its scored endpoints, except that quantum-safe (≥ 3) plus classical-only (≤ 1) paths give 2. Unknown and not-applicable endpoints are ignored, and a service with no scored endpoint is unknown (or not-applicable when all endpoints are). Because most services are `not-documented`, most scores are `unknown` by design.

### Quantum-readiness criticality (schema 1.2)

Every service carries `pqc.criticality`: **how important it is that the service is quantum ready**, independent of how ready it is (`pqc.score`). An internet-facing gateway such as Azure Front Door is critical; an internal configuration store such as App Configuration is not. It is **generated, not hand-edited**: edit the curated factors in `tools/criticality_factors.json`, then run `python tools/compute_criticality.py` (`--check` reports stale files; `validate_data.py` fails when stored values are out of date). The factors are architectural judgements about typical use, not Microsoft statements and not readiness claims, so they never touch the `unknown` rule above.

| Field | Meaning |
|---|---|
| `state` | `scored` (numeric `value` 0-5) or `not-applicable` (the service does not need to be quantum ready). There is no `unknown`: every service is assessed. |
| `value` | `exposure points + impact points - 1`, from 0 (minimal) to 5 (critical). Only when `scored`. |
| `exposure` | `internet-facing` (3): reached from the public internet by end users, devices, partners or untrusted clients, or tunnels across the internet · `customer-network` (2): used by the customer's own workloads, administrators or on-premises systems · `internal` (1): private by design. Only when `scored`. |
| `impact` | `critical` (3): credentials, keys, identity or the traffic of many workloads · `high` (2): customer data of a workload, often long-lived (harvest-now-decrypt-later) · `moderate` (1): operational data, telemetry, configuration, code, metadata · `low` (0): public or non-sensitive data. Only when `scored`. |
| `basis` | `derived` (computed from the factors, or from a not-applicable readiness score) or `curated` (a `not-applicable` entry in `tools/criticality_factors.json`). |
| `rationale` | Always present: the arithmetic plus the optional per-service `note` from the factors file. |

Not applicable is derived automatically when the service's readiness score is not applicable (22 services: no cryptographic channel of its own, including services reached only through the Azure portal or Azure Resource Manager, retired or pass-through such as DDoS Protection, Load Balancer, Virtual Network, Azure Advisor and Web Application Firewall; they must have no factors entry) and curated for `sdks` (a client library with no channel of its own). Current distribution of the 188 services (criticality version `meta.dataset.criticalityVersion`): 5 × 7, 4 × 28, 3 × 77, 2 × 44, 1 × 9, 0 × 0, not applicable × 23. Value 0 is reserved (internal with low impact). Bump `criticalityVersion` when the rules or factor definitions change.

## 4. Examples

Service with one endpoint, not applicable (`azure-load-balancer`, abridged):

```json
{
  "id": "azure-load-balancer",
  "name": "Azure Load Balancer",
  "categories": ["networking"],
  "description": "Layer 4 load balancer that distributes TCP and UDP traffic across backend instances …",
  "pqc": { "status": "not-applicable", "summary": "Not applicable - Layer 4 pass-through load balancer …" },
  "endpoints": [ { "id": "public-standard-public-ip-and-internal-frontends-health-probes",
                   "readiness": { "status": "not-applicable" },
                   "algorithms": { "text": "None documented" }, "…": "…" } ]
}
```

PQ documented, with algorithms, enablement and provider (`azure-front-door` endpoint 0, abridged):

```json
{
  "readiness": { "status": "pq-hybrid-documented", "provider": { "kind": "service" } },
  "protocols": "TLS 1.2 and 1.3 supported … Hybrid groups require TLS 1.3 and a compatible client …",
  "algorithms": {
    "text": "Hybrid post-quantum ML-KEM: SecP256r1MLKEM768 …",
    "items": [
      { "name": "SecP256r1MLKEM768",  "function": "key-exchange", "form": "hybrid", "availability": "available", "enablement": "default-on" },
      { "name": "SecP384r1MLKEM1024", "function": "key-exchange", "form": "hybrid", "availability": "available", "enablement": "opt-in",
        "note": "Selectable in a Custom key exchange policy; not listed in the Standard or Enhanced policies." }
    ]
  }
}
```

PQ inherited from another service (`azure-web-application-firewall`): `"provider": { "kind": "other-service", "serviceId": "azure-front-door" }`.

Mixed (no endpoint at dataset 2.0.0; shape kept in the schema): `"readiness": { "status": "mixed", "parts": [ { "scope": "platform channels", "status": "not-applicable" }, { "scope": "hybrid VPN/ExpressRoute", "status": "not-documented" } ] }`.

Cryptography-relevant caveat (`azure-traffic-manager`): `"caveats": "HTTPS probes don't validate certificates."`.

Planned vs current: an item documented as available has `availability: "available"` (for example `MLDsa44`, `MLDsa65`, `MLDsa87` in `azure-key-vault`), and an item that Microsoft documents only as a future capability has `availability: "planned"`. No record currently has a `planned` item; the schema, vocabulary and UI support it.

Sources distinguish pages that support a finding from pages the author only reviewed: `{ "title", "url", "role": "cited" | "checked" }`.

## 5. Extensibility (reserved, unpopulated)

| Future need | How |
|---|---|
| New services | Add `data/services/<id>.json`, add its id to the category's `serviceIds`. No code change. |
| New PQ algorithm / standard | New `algorithms.items[]` entry (`name` is free text; `standard` optional). |
| New status value | Extend `pqcStatus` enum + `meta` vocabulary (minor/major as appropriate). |
| Verification dates / history | Optional `lastVerified` (service, `pqc`, endpoint) and `history[]` (`asOf`, `status`, `note`, `sources`) already in the schema; none populated because the source has only one snapshot. |
| Regional / SKU / build differences, timelines | Currently in `notes` text. Add a structured optional field (e.g. `conditions[]`) when needed; deliberately not pre-populated. |

## 6. Validation

```
pip install jsonschema
python tools/validate_data.py          # schema + integrity + stored scores and criticality current
python tools/compute_scores.py         # recompute scores into data/services/*.json (use --check to only verify)
python tools/compute_criticality.py    # recompute criticality into data/services/*.json (use --check to only verify)
python -m unittest tools.test_schema   # negative schema tests + scoring-rule and criticality-rule tests
```

`validate_data.py` checks: every file against its schema; file name = `id`; unique service/endpoint ids; categories exist and `categories.json` membership equals the services' `categories`; `provider.serviceId` resolves; vocabularies in `meta.json` equal the schema enums (including the score and criticality vocabularies); every stored endpoint and service score equals what `compute_scores.py` derives from the rules and `score_overrides.json`; every service has a factors entry (except those with a not-applicable readiness score) and its stored `pqc.criticality` equals what `compute_criticality.py` derives; and service rollup vs endpoint statuses (warning only). The completeness check against `services.md` was removed in 2.0.0: that file is gone, and the data now deliberately differs from it (descriptions, connectivity, VM-family endpoints).

## 7. Frontend guidance

Load order: `meta.json` + `categories.json` first (small; give labels/filters/layout), then services.

- **Design.md §12 is the contract for this repository's site:** the data is shipped as static assets rather than bundled into JavaScript. A build step copies `data/` and writes one concatenated `services` asset (derived, not committed; records unchanged), so the dashboard needs a single request. Adding a service needs no code change. In this repository that build step is `scripts/vite-plugin-pqc-data.ts` (it also validates `data/` with Ajv), the browser loader is `src/data/load.ts` (schema-major check, distinct fetch/malformed/unsupported-schema errors), and the shared counting, filtering and search module is `src/data/model.ts`.
- **Other consumers, with a bundler:** `import.meta.glob('/data/services/*.json', { eager: true })`.
- **No bundler:** `fetch` the ids from `categories.json` (`new Set(cats.flatMap(c => c.serviceIds))`) and `Promise.all` the service files (HTTP/2 on GitHub Pages handles ~200 small gzipped files well; whole set ≈ 0.7 MB raw, a fraction of that gzipped). Fetch a single record lazily for a details page. If a single request is preferred, concatenate the files in a build step; records are self-contained, so nothing else changes.
- **Don't hand-write types:** generate them from the schema (e.g. `json-schema-to-typescript`) and validate at build time with Ajv (`ajv/dist/2020`) using the same schema; do not re-declare the model in another schema language. Do not validate in the browser.
- **Derive indexes in memory once**, e.g.:

```ts
const byId = new Map(services.map(s => [s.id, s]));
const byCategory = Object.groupBy(services.flatMap(s => s.categories.map(c => [c, s] as const)), ([c]) => c);
const hasPq = (s: Service) => s.endpoints.some(e => e.readiness.status === 'pq-hybrid-documented');
const withCaveats = services.filter(s => s.caveats !== undefined);
const statusCounts = Object.groupBy(services, s => s.pqc.status);
```

- **Heatmap tile colour:** use `service.pqc.score` (`state` + `value`): 0-5 map to the colours in Design.md §5.3, `unknown` to the hatched gray, `not-applicable` to the neutral "not applicable" style. Show `coverage` visibly next to numeric scores, including on tiles: "Score based on 2 of 5 relevant endpoints", with remaining endpoints labelled unscored. Review is not the same as a numeric score; 26 of 42 numeric service scores have incomplete endpoint coverage at dataset 2.0.0. Never describe score 5 as whole-service certification. `service.pqc.status` remains the source's rollup; keep its values visually distinct and never merge `not-documented` with `classical-only-documented` or `not-applicable`. Never compute scores in the browser; they are already in the JSON.
- **Unknown is not always undocumented:** Azure Key Vault has PQ signature/symmetric evidence but cannot be scored because availability/enablement are insufficiently specified. Content Delivery Network has a curated Unknown service score despite a scored endpoint for a separate migration target. Show the stored rationale, summary and endpoint qualifications, not a blanket "no PQ documentation" explanation. Site-wide scoring coverage is numeric service scores divided by services with a relevant score, not the percentage reviewed or quantum-safe.
- **Categories:** a service has no primary category; 64 of the 188 services are listed in 2-4 categories (267 listings). A category-based heatmap therefore shows a service in each of its categories, and every other count must be of unique services (Design.md §5.8). `categories.json` has no icon field; the frontend maps category ids to icons (Design.md §5.6).
- **Criticality:** `service.pqc.criticality` (`state` + `value` 0-5, plus `exposure`, `impact`, `rationale`) is a separate dimension from readiness. Do not use score colours for it (Design.md §5.1); show it as a distinct badge, sort or filter column once the deferred prioritization feature (Design.md §18) is built, and never compute it in the browser. The first website release does not display it.
- **Detail view:** show `endpoints[]` as the PQC table; link `provider.serviceId` to the other service while preserving navigation context. Keep the score rationale, summary, endpoint qualifiers and limitations visible within their expanded section. Endpoint `sources` with `role === 'cited'` support the recorded finding, not necessarily PQ support; show `checked` separately ("reviewed, no PQC content found") and preserve `sourcesNote`.
- **Long-content layout:** Comfortable tiles show full wrapping service names. Endpoint titles reach 282 characters, and one endpoint contains 10 structured algorithm items in dataset 2.0.0. In narrow components (including desktop details panels), stack labelled algorithm records instead of compressing a wide table; keep each item's function, availability, enablement and full note together. The secondary description may collapse, but notes and scoring limitations must not be independently clamped (Design.md §5.10/§5.13).
- **Search and filters:** index `name`, `description`, `pqc.summary`, endpoint titles and `endpoints[].algorithms.items[].name`; broader prose is opt-in as specified in Design.md §11. There is no alias field. Reveal matching groups even when mobile browsing categories were collapsed. Combined algorithm conditions must match one item, with active endpoint status/provider conditions on that same endpoint; do not imply a capability by combining different items or endpoints. Design.md §11 defines option counts, filter scope and recovery.
- **Rendering text:** fields are inline Markdown (code spans, `**bold**`, `*italic*`, a few links) and may contain literal placeholders such as `<region>`. Render them with a small purpose-built renderer that produces React nodes (supports exactly these constructs, `http(s)` links only, everything else literal; never `dangerouslySetInnerHTML`), as specified in Design.md §12; a Markdown library with a sanitizer is an alternative for other consumers.
- **Caching/versioning:** check `meta.dataset.datasetVersion` and `schemaVersion` major before using the data.
