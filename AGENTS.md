# AGENTS.md – context for AI coding agents

This file gives AI agents (and humans) the context they need to work in this repository. Read it before making changes.

## Purpose of this repository

`m0ntl/m0ntl.github.io` is a GitHub Pages **user site**, published at `https://m0ntl.github.io/`.

It is **PQC-Azure**, an independent, community-maintained (not official Microsoft) website. PQC-Azure shows an interactive, color-coded heatmap of the **post-quantum cryptography (PQC) readiness of Microsoft Azure services**. It helps architects, security engineers and compliance leads understand their exposure to quantum computing threats ("Q-Day", harvest-now-decrypt-later) and what to configure. Every assessment links to official Microsoft documentation.

Key constraints (full detail in [Design.md](./Design.md)):

- 100% client-side static site on GitHub Pages: no backend, no database, no SSR, no CDN assets at runtime, no analytics, no tracking and no cookies.
- Stack: React 19, TypeScript (strict), Vite (`base` = `/`, configurable via `VITE_BASE_PATH`), Tailwind CSS v4, Radix UI, Lucide icons, Fontsource (Inter, JetBrains Mono), React Router 7 (`HashRouter`), Vitest and Playwright with axe. Data types are generated from the existing JSON Schemas and validated with Ajv at build and test time (no Zod: the JSON Schemas are the single contract). Deployment uses GitHub Actions to GitHub Pages (`.github/workflows/deploy.yml`); the repository's Pages source must be set to GitHub Actions.
- Readiness data lives in static JSON under `data/`, separate from the presentation layer.
- Never invent cryptographic readiness claims. If evidence is missing, record that as `not-documented` or unknown, never as a guess.
- Do all development on a feature branch (`feature/pqc-azure`), not directly on `main`. Do not choose a license without the owner's approval.

**[Design.md](./Design.md) is the main specification.** It describes the site, its purpose, users, visual design, methodology, data architecture, testing, deployment and how to build it. When Design.md and other files disagree, follow Design.md unless the owner says otherwise. Record any intentional deviation in the documentation.

## Current state

- The data layer is complete: 203 services, 489 assessed endpoints and 21 categories, migrated from a former `services.md` source that has since been removed.
- The website is implemented on `feature/pqc-azure` (committed locally, not pushed or deployed). `index.html` is the Vite entry page and `main.css` the main stylesheet; the app is in `src/`. Implementation choices and deviations from Design.md (for example the adjusted dark Unknown fill and the tile accessible names) are recorded in Design.md §21. The old "spinning wheel" site files have been removed.
- The docs Design.md §17 requires exist: `README.md`, `METHODOLOGY.md`, `CONTRIBUTING.md`, `TODO.md` and the GitHub issue forms. The website's Methodology page (`src/pages/Methodology.tsx`) and `METHODOLOGY.md` must stay identical in meaning. `data/excluded-services.json` and an excluded-services page are not needed because the data excludes no service (Design.md §6).
- Not done yet (tracked in `TODO.md`): link-check workflow, push, pull request, switching the Pages source to GitHub Actions and live deployment; license choice; manual screen reader and usability testing; Lighthouse audit.
- **Design.md follows the data:** Design.md has been aligned with the implemented data model. It describes endpoint-based readiness, the stored 0–5 scores and criticality, the 21 categories, the 284 listings of 203 unique services (no primary category), and the data-driven UI (no capabilities, aliases, assessment status, confidence, per-record dates or configuration steps; Design.md §7 table "Ideas from earlier drafts that the data does not model"). The JSON Schemas in `data/schema/` are authoritative for the data files, and [data/README.md](./data/README.md) §7 explains how the frontend consumes them. If the model changes, change the data and schema first, then Design.md.
- **UX requirements:** Design.md requires a minimal Services page: no intro banner and no statistics (they are on the separate Statistics page, `#/statistics`), search collapsed to an icon in the sticky toolbar (`/` opens it), the result count only while search or filters narrow the results, the legend as a collapsed disclosure below the results, and the scope note ("Unknown does not mean unsupported") in the footer disclaimer. It also requires progressively disclosed view options and technical filters, full wrapping names in Comfortable tiles, and algorithm records that stack according to available component width (including the docked panel). Keep numeric-score endpoint coverage visible, explain Unknown without denying documented-but-unscorable PQ evidence, automatically reveal search results, use same-item/same-endpoint technical filters, and preserve navigation context. Section 15 records data-grounded UX decisions and task-based acceptance criteria; these are specification requirements; the UI implements them, but it has not been usability-tested with users.
- **Scores:** every service (`pqc.score`) and endpoint (`score`) stores a 0–5 quantum-readiness score (5 ready by default … 1 not ready, 0 not possible) or the state `unknown` / `not-applicable`. Scores are generated by `tools/compute_scores.py` from the readiness data plus `tools/score_overrides.json`; never hand-edit them. Undocumented services are `unknown`, not 0 or 1. Distribution of services: 5 × 2, 3 × 7, 2 × 3, 1 × 21, 0 × 1, not applicable × 12, unknown × 157. Design.md §5.3/§7 describe this scoring.
- **Criticality:** every service also stores `pqc.criticality`, how important it is to be quantum ready (0–5, or `not-applicable`), independent of readiness: `value = exposure points (internet-facing 3, customer-network 2, internal 1) + impact points (critical 3, high 2, moderate 1, low 0) - 1`. It is generated by `tools/compute_criticality.py` from the curated factors in `tools/criticality_factors.json`; never hand-edit it. Distribution: 5 × 7, 4 × 32, 3 × 85, 2 × 51, 1 × 15, not applicable × 13. Only the data layer exists; the ranking UI stays deferred and the site does not display criticality (only the verbatim JSON export contains it) (Design.md §7 "Quantum-readiness criticality" and §18). Schema/dataset version is 1.2.0.

## File map

| Path | Contents |
|---|---|
| [Design.md](./Design.md) | Main design record and build specification for PQC-Azure: objective and scope (§1), target users and tasks (§2), Git and deploy workflow (§3), tech stack (§4), visual and interaction design (§5: readiness colors, icons, tokens, typography, heatmap, table, details panel, motion), service inventory and its facts (§6), assessment methodology as implemented in the data: endpoint unit, status vocabulary, stored scores, criticality, evidence and the ideas the data does not model (§7), routes and URL state (§8), service details (§9), reference services for UI fixtures (§10), search, filters, summary counts and export (§11), data architecture and how the site loads, types, validates and renders the data (§12), evidence management (§13), disclaimer (§14), UX and accessibility (§15), testing (§16), repository docs to create (§17), deferred prioritization feature (§18), execution order (§19), deliverables and definition of done (§20). |
| [AGENTS.md](./AGENTS.md) | This file: repository purpose, file map and agent working rules. |
| [README.md](./README.md) | Project overview, live URL, stack, local development, build, test and data commands, deployment and base path, how the site consumes `data/` (with the gzipped data size), how to add services and update assessments, disclaimer. |
| [METHODOLOGY.md](./METHODOLOGY.md) | The assessment methodology (Q-Day, threat model, endpoint unit, status vocabulary, scoring rules with worked examples, Unknown vs Not documented vs Not applicable, criticality, evidence policy, limitations, version history). Must match the website's Methodology page. |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to add services, update assessments, submit evidence, report errors, and run the data and frontend checks. |
| [TODO.md](./TODO.md) | Deferred work and known limitations: license decision, coverage gaps, data-model gaps, duplicate catalog entries, the deferred prioritization feature, the missing link-check workflow, deployment steps and validation not yet performed. |
| [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) | CI and GitHub Pages deployment: Python data checks, `npm ci`, lint, typecheck, unit tests, build (`VITE_BASE_PATH=/`), Playwright e2e with Chromium (`PW_CHANNEL=chromium`), then upload `dist/` and deploy on pushes to `main` and `feature/pqc-azure`; pull requests run checks only. |
| [.github/ISSUE_TEMPLATE/](./.github/ISSUE_TEMPLATE/) | Issue forms: `inaccurate-assessment.yml` (the site pre-fills `service-id`, `service-name`, `dataset-version`, `endpoint-id`; keep these field ids), `missing-service.yml`, `new-evidence.yml`, `config.yml`. |
| [index.html](./index.html) | Vite entry page: meta and Open Graph tags (`%SITE_URL%` is filled at build time), favicons, and the inline script that applies the stored theme before first paint. |
| [main.css](./main.css) | Main stylesheet: Tailwind CSS v4 entry, self-hosted font faces, design tokens (colors, score fills, motion) for light and dark themes, component styles, reduced-motion and print rules. Components must not hard-code hex values. |
| [package.json](./package.json), `package-lock.json` | npm scripts and dependencies (see Commands). |
| [vite.config.ts](./vite.config.ts) | Vite and Vitest configuration: base path from `VITE_BASE_PATH` (default `/`), site URL from `VITE_SITE_URL`, React, Tailwind and the data plugin. |
| `tsconfig*.json`, [eslint.config.js](./eslint.config.js), [playwright.config.ts](./playwright.config.ts) | TypeScript (strict), ESLint (incl. jsx-a11y and a ban on `dangerouslySetInnerHTML`) and Playwright configuration (local Edge by default, `PW_CHANNEL=chromium` for Playwright's Chromium). |
| [scripts/](./scripts/) | `gen-types.mjs` (TypeScript types from `data/schema/` into the git-ignored `src/data/generated/`), `validate-data.mjs` and `lib/data-validation.mjs` (Ajv validation shared by CLI, build and tests), `vite-plugin-pqc-data.ts` (build-time validation, copies `data/` JSON into `dist/data/`, writes the concatenated `dist/data/services.json`, serves it in dev, preloads the Inter font), `render-icons.mjs` (renders the PNG favicons and Open Graph image with Playwright and Edge). |
| [src/](./src/) | The React app. `data/` holds the loader (`load.ts`, schema-major check and error kinds), the shared counting/filtering/search/sort module (`model.ts`; it never computes scores), URL state (`urlState.ts`), export (`export.ts`), the data context and the type facade (`types.ts`). `lib/` holds the inline Markdown renderer (`markdown.tsx`), storage with in-memory fallback, formatting and hooks. `visual/encodings.ts` maps vocabulary values and category ids to icons (labels always come from `meta.json`). `components/` and `pages/` implement the dashboard (Services page), heatmap, table, filters, legend, details, Statistics (`pages/Statistics.tsx`: unfiltered summary counts, distribution and scoring coverage), Methodology, Glossary, About and Not found pages. |
| [tests/](./tests/) | Vitest unit and component tests: Ajv validation of all data, counting rules (284 tiles, unique-service counts), filters (same-item rule, disjunctive counts), search, sorting, URL state, export (formula injection, verbatim JSON), Markdown renderer (incl. a sweep of every text field), loader errors, visual mappings, WCAG contrast and colour-blindness ΔE of the tokens, and UI rendering of stored values. |
| [e2e/](./e2e/) | Playwright tests: first screen at 1440 × 900 and 320 × 568 (search icon visible, no statistics on the Services page), responsive overflow, search open/clear/close, keyboard grid, details and focus return, URL round trip, history, filters drawer, Statistics page links, axe checks in both themes (incl. the Statistics page), reduced motion, no external requests, error states, storage and clipboard denial, 500-service performance, and review screenshots (written to the git-ignored `e2e/screenshots/`). |
| [public/](./public/) | Static files copied as-is: `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `og-image.png`. |
| [data/README.md](./data/README.md) | Data documentation: directory layout, the ER model, design decisions, the PQC status vocabulary and its meaning, annotated examples, extensibility, validation commands, and frontend consumption guidance. |
| [data/MIGRATION-REPORT.md](./data/MIGRATION-REPORT.md) | Completeness report of the `services.md` → JSON migration: source vs converted counts, normalizations, judgement-based interpretations, known source ambiguities (such as the CDN rollup mismatch and duplicate catalog entries), and what the source does not contain. |
| [data/meta.json](./data/meta.json) | Dataset metadata (`dataset.datasetVersion`, `scoringVersion`, `criticalityVersion`, `catalogRetrievedOn`, `serviceCount`), source and provenance text, `sharedReferences` (`[PL]`, `[X1]` and similar labels → URLs), and `vocabularies` (labels and definitions for every enum, including score and criticality states, bases, exposure, impact and values 0–5; these must equal the schema enums). |
| [data/categories.json](./data/categories.json) | The 21 catalog categories: `id`, `name`, `order`, and an ordered `serviceIds` list. Membership must match each service's `categories`. |
| [data/services/](./data/services/) `<id>.json` | One self-contained record per service (203 files). Fields: `id` (equals the file name, kebab-case, never renamed or reused), `name`, `categories`, `description`/`descriptionByCategory`, `url`, `lifecycle`, `connectivity` (5 required facets, each `{availability, text}`), `caveats`, `sources`, the `pqc` rollup `{status, summary, score, criticality}`, and `endpoints[]`. Each endpoint has `readiness` (`status`, `qualifier`, `parts`, `provider`), `score` (generated), `protocols`, `algorithms` (`text` plus structured `items` only when PQ is documented), `notes` and `sources` (`role`: `cited`/`checked`). Text fields are inline Markdown, kept verbatim. |
| [data/schema/service.schema.json](./data/schema/service.schema.json) | JSON Schema (draft 2020-12) for service records. It enforces consistency rules: `pq-hybrid-documented` ⇒ `algorithms.items` and `provider`; `mixed` ⇔ `parts`; `other-service` ⇒ `serviceId`; score `value` ⇔ `state: scored`, and `curated` scores need a `rationale`; `pqc.criticality` is required, and `value`/`exposure`/`impact` ⇔ `state: scored`. It sets `additionalProperties: false` and allows no empty strings or `null`s. |
| [data/schema/categories.schema.json](./data/schema/categories.schema.json) | JSON Schema for `categories.json`. |
| [data/schema/meta.schema.json](./data/schema/meta.schema.json) | JSON Schema for `meta.json`. |
| [tools/migrate_services_md.py](./tools/migrate_services_md.py) | One-off, reproducible converter from `services.md` to `data/`. It defines status mappings, id overrides, facet classification and hand-curated PQ algorithm items. It **overwrites `data/`**, and it can't run now because `services.md` was removed. Do not run it unless the source is restored and you intend to discard manual edits. |
| [tools/compute_scores.py](./tools/compute_scores.py) | Computes the 0–5 quantum-readiness score of every endpoint and service from the readiness data and `tools/score_overrides.json`, and writes it into `data/services/*.json`. The rules are in its docstring. `--check` only reports stale files. Run it after changing readiness data or the overrides. |
| [tools/score_overrides.json](./tools/score_overrides.json) | Curated score exceptions (`services` by id, `endpoints` by `<service id>/<endpoint id>`), each with a mandatory rationale. Used for Not applicable, score 0 and cases the rules can't express. |
| [tools/compute_criticality.py](./tools/compute_criticality.py) | Computes the 0–5 quantum-readiness criticality of every service from `tools/criticality_factors.json` and writes it into `pqc.criticality` of `data/services/*.json`. The rules are in its docstring. `--check` only reports stale files. Run it after changing the factors or the readiness data. |
| [tools/criticality_factors.json](./tools/criticality_factors.json) | Curated exposure (`internet-facing`, `customer-network`, `internal`) and impact (`critical`, `high`, `moderate`, `low`) per service, with an optional `note`, or a `not-applicable` entry with a rationale. Every service needs an entry except those whose readiness score is not applicable (those must have none). |
| [tools/validate_data.py](./tools/validate_data.py) | Validates every data file against its schema, plus integrity checks: file name = id, unique ids, category membership and order, `provider.serviceId` and `sources[].ref` resolve, vocabularies equal schema enums, stored scores equal what `compute_scores.py` derives, and stored criticality equals what `compute_criticality.py` derives (every service needs a factors entry except those whose readiness score is not applicable). It warns on rollup mismatches. The completeness check against `services.md` is skipped while that file is absent. |
| [tools/test_schema.py](./tools/test_schema.py) | `unittest` negative tests proving the service schema rejects inconsistent data (including score and criticality rules), plus tests of the scoring and criticality rules and that stored values are current. |
| `tools/__pycache__/`, `node_modules/`, `dist/`, `src/data/generated/`, `test-results/`, `playwright-report/`, `e2e/screenshots/` | Generated output, git-ignored. Don't edit or commit it. |

## Commands

Run these from the repository root. They require Python 3 and `pip install jsonschema`.

```
python tools/validate_data.py          # expect "RESULT: PASS" (1 known warning: content-delivery-network rollup)
python -m unittest tools.test_schema   # 19 tests: schema negatives, scoring rules and criticality rules
python tools/compute_scores.py         # regenerate stored scores after changing readiness data or tools/score_overrides.json
python tools/compute_criticality.py    # regenerate stored criticality after changing tools/criticality_factors.json
```

Run all three after any change to `data/` or `tools/`.

Frontend (Node.js 22.12 or later; run from the repository root):

```
npm ci                 # install dependencies
npm run dev            # development server at http://localhost:5173/
npm run lint           # ESLint
npm run typecheck      # generate types from data/schema, then tsc (app and tooling)
npm test               # Vitest unit tests (incl. Ajv validation of every data file)
npm run build          # generate types, validate data with Ajv, build into dist/
npm run test:e2e       # Playwright + axe against `vite preview` of dist/ (build first; uses local Edge, PW_CHANNEL=chromium for Chromium)
npm run validate:data  # Ajv validation only
npm run icons          # re-render the PNG favicons and Open Graph image
```

Run lint, typecheck, unit tests, build and the e2e tests after any change to the frontend, and the Python checks too when `data/` or `tools/` changed (the frontend tests read `data/`).

## Working rules for agents

1. **Always evaluate the documentation for every section you change, and keep all docs up to date in the same change.** Before finishing any task, check each of these documents and update whatever your change made inaccurate or incomplete:
   - [Design.md](./Design.md): the main file describing the site, its purpose and how to build it. Update the relevant section if you change requirements, architecture, data model, design, workflow or scope, or if you deliberately deviate from it.
   - [AGENTS.md](./AGENTS.md) (this file): update the file map whenever you add, remove, rename or repurpose files. Also update the purpose, current state, commands and rules whenever they change.
   - The docs in [data/](./data/): [data/README.md](./data/README.md) (layout, model, vocabulary, examples, validation, frontend guidance) and [data/MIGRATION-REPORT.md](./data/MIGRATION-REPORT.md) (counts, interpretations, ambiguities). Also update `meta.json` vocabularies and `dataset` fields when statuses, counts or versions change.
   - `README.md`, `METHODOLOGY.md`, `CONTRIBUTING.md` and `TODO.md`. The website's Methodology page and `METHODOLOGY.md` must stay identical in meaning. Bump the methodology version when the rules change.
   
   If a document needs no change, confirm that deliberately. Don't assume it.
2. Treat the JSON Schemas as the contract. Additive changes bump the minor `schemaVersion`, and breaking changes bump the major. Update `meta.json` vocabularies, `validate_data.py` and `data/README.md` with them.
3. To add a service, create `data/services/<id>.json` and add the id to the matching `categories.json` `serviceIds`. Then run `python tools/compute_scores.py`, add a `tools/criticality_factors.json` entry (unless its readiness score is not applicable), run `python tools/compute_criticality.py` and the validators. No UI code change should be needed. When readiness evidence changes, update the endpoint `readiness`/`algorithms`, then re-run `compute_scores.py`; never hand-edit a score (use `tools/score_overrides.json` with a rationale instead).
4. Keep source text verbatim, and back every readiness claim with an official Microsoft source (Design.md §13). Mark sources as `cited` (supports the finding) or `checked` (reviewed, no PQC content).
5. Follow the Git workflow in Design.md §3. Never commit secrets, and do not add analytics or third-party runtime dependencies.
