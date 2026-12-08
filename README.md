# PQC-Azure

**Azure Services Post-Quantum Cryptography Readiness**: an interactive, color-coded heatmap of what official Microsoft documentation says about post-quantum cryptography (PQC) in each Azure service.

- **Live site:** <https://m0ntl.github.io/> (deployed through GitHub Actions; see [TODO.md](./TODO.md) for remaining validation)
- **Independent project:** PQC-Azure is community-maintained and is not an official Microsoft website (see the [disclaimer](#disclaimer)).

## What it shows

The site covers all 188 services of the Azure products catalog (21 categories, 449 assessed endpoints, dataset 2.0.0). Readiness is assessed per endpoint (a communication path or cryptographic operation) and summarized as a stored score from 5 (ready by default) to 0 (not possible), plus **Unknown** (not enough evidence to score, which is not "unsupported") and **Not applicable**. Most services (129 of 188) are Unknown because the examined documentation does not mention PQC. Every assessment links to the official Microsoft pages it is based on. The rules are in [METHODOLOGY.md](./METHODOLOGY.md) and on the site's Methodology page.

Features: search (names, abbreviations in names, endpoint titles and algorithm names, optionally all text), category, score and technical filters with disjunctive counts, heatmap in three densities grouped by category or score, table view, service details with endpoint cards, algorithm records and sources, shareable URLs for every view, CSV and JSON export, light/dark/system themes, keyboard navigation and screen-reader support.

## Technology

100 % client-side static site, built with Node.js and served by GitHub Pages. There is no backend, database, server-side rendering, analytics, tracking, cookies or runtime CDN.

- React 19, TypeScript (strict), Vite, React Router 7 (`HashRouter`)
- Tailwind CSS v4 ([main.css](./main.css) holds the design tokens), Radix UI primitives, Lucide icons
- Self-hosted fonts via Fontsource: Inter and JetBrains Mono (Latin subset)
- Types generated from the JSON Schemas in [data/schema/](./data/schema/) with `json-schema-to-typescript`; data validated with Ajv at build and test time (never in the browser)
- Vitest and Testing Library for unit tests; Playwright with axe for end-to-end and accessibility tests
- Python 3 and `jsonschema` for the data tooling in [tools/](./tools/)

## Local development

Requirements: Node.js 22.12 or later, Python 3 with `pip install jsonschema`.

```
npm ci
npm run dev        # http://localhost:5173/
```

`index.html` is the Vite entry page and `main.css` the main stylesheet. The app is in [src/](./src/); see [AGENTS.md](./AGENTS.md) for a map of every file.

## Build

```
npm run build      # generates types, validates data/ with Ajv, writes dist/
npm run preview    # serves dist/ at http://localhost:4173/
```

## Tests, lint and data validation

```
# Data (Python)
python tools/validate_data.py          # expect "RESULT: PASS" (1 known warning: content-delivery-network rollup)
python -m unittest tools.test_schema

# Frontend
npm run lint
npm run typecheck
npm test                               # Vitest: data validation, counting, filters, search, URL state, export, renderer, contrast, UI
npm run build
npm run test:e2e                       # Playwright + axe against the built site
```

The e2e tests start `vite preview` themselves and use the locally installed Microsoft Edge. To use Playwright's Chromium instead, run `npx playwright install chromium` once and set `PW_CHANNEL=chromium`. Review screenshots are written to `e2e/screenshots/` (git-ignored).

## Deployment to GitHub Pages

This is a GitHub Pages **user site**, served from the domain root, so the Vite base path is `/`. Set `VITE_BASE_PATH` (for example `/repo-name/`) to build for a project site, and `VITE_SITE_URL` for the absolute Open Graph URLs. Routing uses the URL hash (`#/services/azure-front-door`), so deep links and refreshes work without server rewrites.

Deployment uses the GitHub Actions workflow [.github/workflows/deploy.yml](./.github/workflows/deploy.yml). On pushes to `main` it runs all checks (Python data checks, lint, type checking, unit tests, build, Playwright e2e and accessibility tests with Chromium), uploads `dist/` with `actions/upload-pages-artifact` and publishes it with `actions/deploy-pages`. Manual runs deploy only when run on `main`. Pull requests run the checks without deploying, and a failing check blocks deployment. Actions are pinned to full commit SHAs and checkout does not persist credentials.

One-time setup: set **Settings → Pages → Source** to **GitHub Actions**. Do not use "Deploy from a branch": it would serve the unbuilt source files (the root `index.html` loads TypeScript) and show a blank page. Restrict the `github-pages` environment to the `main` branch; do not allow feature branches or tags. To preview exactly what will be published, run `npm run build` and `npm run preview`.

Repository security settings require approval for all external contributors' fork workflows, restrict upstream branch creation to the owner, and protect `main` with pull requests, resolved conversations and an up-to-date CI check, without an administrator bypass. A second reviewer is not required. External contributors should fork; see [CONTRIBUTING.md](./CONTRIBUTING.md). The trusted collaborator retains write access, so this is not an owner-only merge policy.

The Actions allowlist permits only the six official actions used by this workflow, including its nested artifact upload. After the SHA-pinned workflow is merged into `main`, enable **Require actions to be pinned to a full-length commit SHA** in Actions settings. Enabling it before that merge would block runs of the older workflow on `main`.

## How the site uses `data/`

The data in [data/](./data/) is the source of truth; the website only displays it and never recomputes scores, statuses or criticality. At build time, [scripts/vite-plugin-pqc-data.ts](./scripts/vite-plugin-pqc-data.ts) validates every file with Ajv, copies the JSON files into `dist/data/` and writes `dist/data/services.json`, all service records unchanged in one array (a build artifact, not committed). The browser loads `meta.json`, `categories.json` and `services.json`, checks the schema major version, and builds its indexes once ([src/data/model.ts](./src/data/model.ts)). Labels and definitions come from `meta.json` vocabularies.

Sizes at dataset 2.0.0: `services.json` is about 0.70 MB raw and **about 139 KB gzipped**; the initial JavaScript is about 154 KB gzipped, CSS about 9 KB gzipped, fonts 88 KB.

See [data/README.md](./data/README.md) for the data model, vocabulary and validation.

## Adding services and updating assessments

The data is changed, never the UI. In short:

1. Edit or add `data/services/<id>.json` (and add a new id to its categories in `data/categories.json`). Keep assessment text verbatim and back every claim with official Microsoft documentation, marking sources `cited` or `checked`. Write the `description` as a neutral, factual statement of what the service does, add `caveats` only when they concern cryptography, and do not add endpoints for network routes or other services (see [METHODOLOGY.md](./METHODOLOGY.md#unit-of-assessment-the-endpoint)).
2. Regenerate stored values: `python tools/compute_scores.py`, and for criticality edit `tools/criticality_factors.json` and run `python tools/compute_criticality.py`. Never hand-edit a score.
3. Run the data checks and the frontend tests above.

Details are in [CONTRIBUTING.md](./CONTRIBUTING.md), Design.md §13 and [data/README.md](./data/README.md). To report an error, use **Report a mistake** on any assessment or the [issue forms](./.github/ISSUE_TEMPLATE/). Ideas, collaboration and migration updates are welcome on the site's Contact page.

## License

No license has been chosen yet. The decision is the owner's and is tracked in [TODO.md](./TODO.md).

## Disclaimer

PQC-Azure is an independent, community-maintained project created by Microsoft technology enthusiasts. It is not an official Microsoft website and is not affiliated with, endorsed by, or maintained by Microsoft Corporation.

Information is provided for educational and informational purposes only. Cryptographic capabilities and service readiness may change over time. Always verify current product capabilities using official Microsoft documentation before making security or architecture decisions.

Microsoft, Azure, and related product names are trademarks of the Microsoft group of companies.
