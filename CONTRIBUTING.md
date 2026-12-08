# Contributing to PQC-Azure

Thank you for helping keep PQC-Azure accurate. PQC-Azure is an independent, community-maintained project. It is not an official Microsoft website and is not affiliated with, endorsed by, or maintained by Microsoft Corporation.

Before you start, read:

- [METHODOLOGY.md](./METHODOLOGY.md): the status vocabulary, scoring rules, criticality and evidence policy.
- [data/README.md](./data/README.md): the data model, examples and validation.
- [Design.md](./Design.md) §13: the evidence management process this guide follows.

The website is a presentation layer over the JSON data in `data/`. Almost every contribution is a **data change**; no UI code change is needed to add a service or update an assessment.

## Ground rules

- **Never invent readiness claims.** If official evidence is missing, record the endpoint as `not-documented` (its score is then Unknown). Do not guess.
- **Official Microsoft sources only:** Microsoft Learn (`learn.microsoft.com` and its source repositories), `azure.microsoft.com`, and `code.visualstudio.com` for Visual Studio Code. Blogs, Tech Community posts, Azure Updates and third-party sites are not accepted as evidence. Standards documents (NIST FIPS, IETF) may define algorithms but do not prove Azure support.
- **Keep assessment text verbatim.** Do not paraphrase or "fix" wording taken from the documentation. The exception is `description`: write it yourself as a neutral, factual statement of what the service does, without marketing language or PQC claims.
- **Assess only the service's own cryptographic paths.** Network routes to a service (public or private IPs, Private Link, VNet integration, service endpoints, firewalls, VPN/ExpressRoute), other services (for example Azure Bastion) and individual protocols inside a guest OS are not endpoints. A guest-OS TLS stack with documented PQC is one endpoint (provider `operating-system`) where the customer administers that OS; state in its notes which direction (inbound, outbound) it covers. See [METHODOLOGY.md](./METHODOLOGY.md#unit-of-assessment-the-endpoint).
- **Caveats are optional** and only for cryptography-relevant statements (TLS, certificates, keys, signing, algorithms). Omit the field otherwise.
- **Never hand-edit a score or a criticality.** Both are generated (see below). For a case the scoring rules cannot express, add an entry with a written rationale to [tools/score_overrides.json](./tools/score_overrides.json).
- **Ids are stable.** A service id equals its file name, is kebab-case, and is never renamed or reused.

## Add a service

Follow AGENTS.md rule 3:

1. Create `data/services/<id>.json`, following [data/schema/service.schema.json](./data/schema/service.schema.json) and the examples in [data/README.md](./data/README.md). Record every endpoint with its `readiness`, `algorithms` (with structured `items` only when post-quantum support is documented), `notes` and `sources`. If the service is reached only through the Azure portal or Azure Resource Manager and has no endpoint of its own, record its endpoints as `not-applicable` (see [METHODOLOGY.md](./METHODOLOGY.md), "Unit of assessment").
2. Add the id to the `serviceIds` of each matching category in [data/categories.json](./data/categories.json). The categories must match the service's `categories`.
3. Run `python tools/compute_scores.py` to generate the scores.
4. Add an entry for the service to [tools/criticality_factors.json](./tools/criticality_factors.json) (exposure and impact, optional `note`), unless its readiness score is Not applicable (those services must have no entry). Then run `python tools/compute_criticality.py`.
5. Update `serviceCount` in [data/meta.json](./data/meta.json) and run the [checks](#run-the-checks-locally).
6. Update the affected documentation (see [Documentation](#documentation)).

To suggest a service without making the change yourself, open a [Suggest a missing service](https://github.com/m0ntl/m0ntl.github.io/issues/new?template=missing-service.yml) issue.

## Update a readiness assessment

Follow the process in Design.md §13:

1. Edit the endpoint `readiness`, `algorithms` (including structured `items` when post-quantum support is documented), `notes` and `sources` in `data/services/<id>.json`. Keep source text verbatim and back every claim with an official Microsoft source.
2. Regenerate the stored values:
   - `python tools/compute_scores.py` (never hand-edit a score; use `tools/score_overrides.json` with a rationale for an exception).
   - If exposure or impact changed, edit `tools/criticality_factors.json`, then run `python tools/compute_criticality.py`. Also run it when a readiness change makes a score Not applicable or no longer Not applicable.
3. Run `python tools/validate_data.py` and `python -m unittest tools.test_schema`.
4. Update the affected documentation.

If you change the scoring or criticality rules themselves, bump `scoringVersion` or `criticalityVersion` in `data/meta.json` and update [METHODOLOGY.md](./METHODOLOGY.md) and the website's Methodology page so they stay identical in meaning. Schema changes bump `schemaVersion` (minor for additive, major for breaking changes).

## Submit supporting documentation

Open a [Submit new evidence](https://github.com/m0ntl/m0ntl.github.io/issues/new?template=new-evidence.yml) issue with the service id, endpoint id, the official Microsoft URL, and a quote of what it states. In the data, every source has a `role`:

- **cited**: the page supports the recorded finding.
- **checked**: the page was reviewed and contains no relevant PQC statement.

A cited source supports the finding as recorded; it is not by itself proof of post-quantum support.

## Correct an inaccurate assessment

Open a [Report an inaccurate assessment](https://github.com/m0ntl/m0ntl.github.io/issues/new?template=inaccurate-assessment.yml) issue. The **Report a mistake** link on each service page pre-fills the service id, name, dataset version and endpoint. Include official Microsoft documentation that supports the correction. The issue forms are in [.github/ISSUE_TEMPLATE/](./.github/ISSUE_TEMPLATE/).

## Git workflow

- Fork the repository, create a feature branch in your fork, and open a pull request to `main`. Outside contributors do not need collaborator access. New branches in the upstream repository are restricted to its owner; `adammontlake` retains trusted write access.
- Never commit directly to `main`. Its ruleset requires a pull request, resolved review conversations and the up-to-date CI check. No second-person approval is required, so the owner can merge owner-authored pull requests after checks pass.
- All external contributors require approval before fork pull request workflows run. Maintainers must inspect the latest submitted code, scripts, dependencies and workflow changes before approving execution; approval to run is not approval to merge.
- Pull requests run all checks but do not deploy. Only pushes or manual runs on `main` can deploy, and the `github-pages` environment independently allows only `main`. A failing check blocks deployment.
- Keep actions pinned to full commit SHAs when updating their versions. Do not execute untrusted pull request code with `pull_request_target`, privileged tokens or self-hosted runners.
- Never commit secrets. Do not add analytics, tracking, cookies or third-party runtime dependencies (the site is fully static and loads no CDN assets at runtime).

## Run the checks locally

Run these from the repository root before opening a pull request.

### Data checks (Python 3)

```
pip install jsonschema
python tools/validate_data.py          # expect "RESULT: PASS" with 1 known warning (content-delivery-network rollup)
python -m unittest tools.test_schema   # schema negatives, scoring rules and criticality rules
```

`tools/validate_data.py` also fails when stored scores or criticality are stale; regenerate them with `python tools/compute_scores.py` and `python tools/compute_criticality.py`.

### Frontend checks (Node.js)

```
npm ci
npm run lint
npm run typecheck
npm test                          # Vitest unit tests, including Ajv data validation
npm run build
npm run test:e2e                  # Playwright end-to-end tests, including axe accessibility checks
```

The same checks run in GitHub Actions on every pull request ([.github/workflows/deploy.yml](./.github/workflows/deploy.yml)); pushes to `main` also deploy the site.

`npm run test:e2e` serves the build with `vite preview` on port 4173, so run `npm run build` first. By default it uses the locally installed Microsoft Edge (`msedge` channel), so no browser download is needed. To use Playwright's own Chromium instead, run `npx playwright install chromium` once and set `PW_CHANNEL=chromium`.

## Documentation

Every change must keep the documentation current. Check each of these and update whatever your change made inaccurate: [Design.md](./Design.md), [AGENTS.md](./AGENTS.md), [data/README.md](./data/README.md), [data/MIGRATION-REPORT.md](./data/MIGRATION-REPORT.md), `data/meta.json` (vocabularies and `dataset` fields), [README.md](./README.md), [METHODOLOGY.md](./METHODOLOGY.md), this file and [TODO.md](./TODO.md).

## License

No license has been chosen for this repository yet. The choice requires the owner's approval and is tracked in [TODO.md](./TODO.md). Do not add a license file in a pull request.

## Disclaimer

PQC-Azure is an independent, community-maintained project created by Microsoft technology enthusiasts. It is not an official Microsoft website and is not affiliated with, endorsed by, or maintained by Microsoft Corporation. Information is provided for educational and informational purposes only. Cryptographic capabilities and service readiness may change over time. Always verify current product capabilities using official Microsoft documentation before making security or architecture decisions.

Microsoft, Azure, and related product names are trademarks of the Microsoft group of companies.
