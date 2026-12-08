# TODO

Deferred work and known limitations of PQC-Azure. Numbers are for dataset 2.0.0 (catalog retrieved 2026-12-07) and were computed from `data/services/*.json`; recompute them when the data changes.

## License decision

- [ ] Choose a license for the repository. The repository has no license file. **The choice requires the owner's approval**; do not add a license without it.

## Unknown services and coverage gaps

- [ ] Reduce Unknown scores with new official Microsoft evidence (never by guessing). **125 of 188 services are Unknown**; 41 have a numeric score and 22 are Not applicable, so scoring coverage is 41 ÷ 166 ≈ 25 %.
- [ ] 344 of 449 endpoints are `not-documented` or otherwise Unknown. Each is a candidate for re-checking the official documentation.
- [ ] 26 of the 41 numeric service scores rest on incomplete endpoint coverage (for example Azure Front Door: 1 of 4 relevant endpoints scored).
- [ ] Apply the schema 2.0.0 scope rule (network routes, other services and individual guest-OS protocols are not endpoints; METHODOLOGY.md "Unit of assessment") to the rest of the data. So far only the Virtual Machines family (Virtual Machines, Scale Sets, Spot VMs, Dedicated Host) was reviewed. Candidates include Data Science Virtual Machines (its only endpoint is VM remote access), Azure Lab Services, Microsoft Dev Box, and endpoints titled "Private endpoint", "Private Link", "hybrid" or "VNet" in other services.
- [ ] Spot-check the rewritten service descriptions against the official product pages; several were written for new or renamed services (for example Foundry IQ, Foundry Safety, Azure SRE Agent, Azure Storage Discovery).
- [ ] One endpoint has post-quantum evidence that cannot be scored because availability or enablement is not stated: Azure Key Vault "Data-plane key operations" (ML-DSA via a prerelease SDK; AES-256 enablement not stated). Re-check when Microsoft documents availability and enablement.
- [ ] Every listed service is Unknown in these categories: Databases (14), Integration (7), Migration (6), Virtual desktop infrastructure (3), Media (1) and Mixed reality (1). Counts are category listings; a service can be listed in several categories.

## Data-model gaps

These ideas from earlier drafts are not modelled in the data (Design.md §7, "Ideas from earlier drafts that the data does not model"). Adding any of them is a data change first: bump the schema version, then update `data/README.md`, `data/meta.json`, the validators, Design.md and the UI.

- [ ] Per-record `lastVerified` dates and the **Needs re-verification** badge (staleness after 180 days). The optional `lastVerified` and `history` fields exist in the schema but are unpopulated; only `meta.dataset.catalogRetrievedOn` exists.
- [ ] Aliases (abbreviations and former names exist only inside service names).
- [ ] Structured configuration steps (GA, Preview, Announced, complexity). Today only algorithm `availability`/`enablement` and the endpoint `notes` describe configuration.
- [ ] Regional notes (including sovereign clouds), version dependencies and announcements. This information is currently only inside verbatim text.
- [ ] An excluded-services page and `data/excluded-services.json`, **only if** the data ever excludes a service. Today no service is excluded: all 188 cataloged services are in the heatmap, including the 17 Not applicable ones.

## Possible duplicate catalog entries

The catalog lists some services twice under different names. They are kept as separate services, exactly as the catalog lists them (`data/MIGRATION-REPORT.md`, ambiguity 7). Merging them is an editorial data decision for the owner, not a UI change.

- [ ] Decide whether to merge or keep:
  - *Azure Content Delivery Network* (`azure-content-delivery-network`) and *Content Delivery Network* (`content-delivery-network`)
  - *Azure App Configuration* (`azure-app-configuration`) and *App Configuration* (`app-configuration`)
  - *Defender External Attack Surface Management* (`defender-external-attack-surface-management`) and *Microsoft Defender External Attack Surface Management* (`microsoft-defender-external-attack-surface-management`)
  - *Azure SQL* (`azure-sql`) and *Azure SQL Database* (`azure-sql-database`)
  - Any further pairs: the migration report's list ends with "…", so review the inventory for others.

## Future feature: Risk-based service prioritization

Introduce a second dimension that ranks Azure services by their importance and urgency for quantum-readiness remediation.

The future prioritization model should consider:

- Internet-facing versus internal-only services
- Exposure to untrusted networks
- Sensitivity of protected information
- Harvest-now-decrypt-later exposure
- Criticality of the workload
- Cryptographic dependencies
- Business impact
- Remediation complexity

Internet-facing services should generally receive higher initial priority than purely internal services, subject to the actual threat model.

This future feature should allow users to distinguish between:

1. How quantum-ready a service is.
2. How urgently the service should be remediated.

**Current state (data layer only):** each service already stores a quantum-readiness criticality (`pqc.criticality`, 0–5 from exposure and impact; see [METHODOLOGY.md](./METHODOLOGY.md#criticality)). It exists in the data only: the website does not display it, filter or sort by it, or include it in the CSV export (the verbatim JSON export contains it). It is not remediation urgency and is never combined with the readiness score. No ranking, prioritization UI or algorithm is built. Remediation complexity and per-workload business impact remain deferred.

## Other ideas not implemented

- [ ] A "My architecture" view where users select their services and see a combined summary.
- [ ] Side-by-side comparison of services.

## Continuous integration and deployment

- [x] CI and Pages workflow: [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) runs the data checks, lint, type checking, unit tests, build and Playwright e2e tests on pushes to `main` and on pull requests. Only pushes and manual dispatches on `main` deploy `dist/` to GitHub Pages. A failing check blocks deployment. Existing CI and the latest `main` deployment succeeded.
- [x] Repository protections: all external fork contributors require workflow approval; `main` requires PRs, resolved conversations and up-to-date CI without bypass; only the owner may create upstream branches; the Pages environment allows only `main`. The trusted collaborator retains write access and no independent merge approval is required, by the owner's decision.
- [x] Restrict allowed actions to the six official actions used by the CI/Pages workflow.
- [ ] After merging the SHA-pinned workflow into `main`, enable repository-wide full-length SHA pin enforcement in Actions settings. Do not enable it while `main` still references action tags.
- [ ] A separate, non-blocking scheduled or manual link-check workflow (for example lychee over `data/**/*.json` and the Markdown files) that reports broken documentation links instead of removing them. Not added (owner's decision).

## Validation not yet performed

- [ ] **Usability testing** with representative architecture, security and non-specialist risk users, against the task-based acceptance criteria in Design.md §15. Automated checks do not prove comprehensibility; record observed failures and iterate.
- [ ] **Manual screen reader verification** with at least one desktop and one mobile screen reader (touch exploration), as required by Design.md §15. Automated axe checks are necessary but not sufficient.
- [ ] **Lighthouse audit** on the live site (target 90 or higher for Performance, Accessibility, Best Practices and SEO on the dashboard).
- [ ] **Live deployment verification.**
  - [x] Push the implementation branch and merge its pull request to `main`.
  - [x] Set the repository's Pages source to **GitHub Actions** (Settings → Pages).
  - [x] Check that the workflow and latest `main` deployment pass.
  - [x] Restrict the `github-pages` environment to `main` only.
  - [ ] Verify the published site at <https://m0ntl.github.io/>, including a direct load and refresh of a deep link (for example a service details URL).
