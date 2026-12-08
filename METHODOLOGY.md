# PQC-Azure assessment methodology

This document explains how PQC-Azure assesses the post-quantum cryptography (PQC) readiness of Azure services. The website's Methodology page (`#/methodology`, <https://m0ntl.github.io/#/methodology>) describes the same rules; the two must stay identical in meaning.

- **Methodology version:** the readiness methodology version is `meta.dataset.scoringVersion` in [data/meta.json](./data/meta.json) (currently **1.0.0**). The criticality methodology version is `meta.dataset.criticalityVersion` (currently **1.0.0**). Each version is incremented whenever its rules change.
- **Precise reference:** the rules are implemented in [tools/compute_scores.py](./tools/compute_scores.py) and [tools/compute_criticality.py](./tools/compute_criticality.py). Their docstrings are the authoritative wording; this document restates them in plain language. The website only displays the stored results and never recomputes them.
- **Numbers in this document** are for dataset version 2.0.0 (catalog retrieved 2026-12-07) and were computed from `data/services/*.json`.

PQC-Azure is an independent, community-maintained project. It is not an official Microsoft website and is not affiliated with, endorsed by, or maintained by Microsoft Corporation. Always verify current product capabilities using official Microsoft documentation before making security or architecture decisions.

## Q-Day

In this project, **Q-Day** is the point at which a cryptographically relevant quantum computer (CRQC) exists: a quantum computer able to break the public-key algorithms in wide use today, such as RSA and elliptic-curve key exchange and signatures (ECDH, ECDSA). Nobody knows when, or whether, this will happen. PQC-Azure makes no prediction about the date; it records what official Microsoft documentation says about each Azure service today.

## Threat model

Post-quantum cryptography replaces or complements quantum-vulnerable public-key algorithms with algorithms designed to resist quantum attacks, such as ML-KEM (key establishment, NIST FIPS 203), ML-DSA (signatures, FIPS 204) and SLH-DSA (signatures, FIPS 205). The threats this project considers are:

- **Harvest now, decrypt later (HNDL).** An adversary records encrypted traffic today and stores it until a CRQC can recover the session keys. Data that must stay confidential for many years is exposed now, even though Q-Day has not arrived. This is why **key establishment** (key exchange) on network paths matters most today, and why the assessment is organized around communication paths.
- **Forgery after Q-Day.** Quantum-vulnerable signatures and certificates could be forged once a CRQC exists. This does not expose past traffic, but long-lived trust anchors, code signing and identity systems take a long time to migrate.
- **Symmetric cryptography** is affected much less. Symmetric items appear in the data only when the source documents them; the project does not apply a minimum symmetric strength.

Key exchange, signatures, certificates and symmetric encryption are different functions. A service can support post-quantum key exchange while still depending on classical signatures, so the data records the function of every documented algorithm (see [Algorithms](#algorithms-functions-forms-availability-and-enablement)).

## Unit of assessment: the endpoint

Readiness is assessed **per endpoint**, meaning a communication path of a service, such as "Front Door -> origin (public origin, HTTPS)" or "Guest-OS-terminated TLS endpoints on Windows VMs (Schannel)". It is not assessed per capability or per network route. Each of the 188 services has 1 to 7 assessed endpoints, 451 in total.

An endpoint is a cryptographic path or operation that the service itself provides. These are **not** endpoints of a service:

- **Network routes to it.** Public or private IP addresses, private endpoints (Private Link), VNet integration, service endpoints, firewalls and VPN/ExpressRoute connectivity only decide how traffic reaches the service. They do not change the algorithms negotiated on the path.
- **Other services.** For example, Azure Bastion or managed disks are assessed in their own records.
- **Individual protocols inside a guest operating system.** For example, RDP or SSH to a virtual machine is not assessed separately. When the guest operating system's TLS stack documents post-quantum support (Windows Schannel), it is recorded once as a guest-OS endpoint with provider *operating system*, because it applies to every protocol that uses that stack.

**Services with customer-controlled operating systems.** A service gets such a guest-OS endpoint when the customer chooses and administers a guest operating system whose TLS stack is documented with post-quantum support in a generally available build. At dataset 2.0.0 that is Windows 11 (Schannel, version 24H2 and later): Virtual Machines and the services built on them, plus Azure Virtual Desktop, Microsoft Dev Box, Azure DevTest Labs and Azure Lab Services. Windows Server qualifies only from a preview build, and no Linux distribution is documented. For the last four services the endpoint is a maintainer assessment, and its notes state the direction it covers: **outbound** TLS client connections from the machine, and **inbound** TLS only when Schannel in the guest terminates it. Connections through a service-operated gateway or broker, RDP and SSH are not covered. Services whose customers control the OS but have no qualifying OS documented (Azure Kubernetes Service, Batch, Cloud Services and Data Science Virtual Machines) get no guest-OS endpoint, and their notes explain why.
**Control-plane-only services are Not applicable.** The Azure control plane (the Azure portal and Azure Resource Manager, `management.azure.com`) is assessed once, in the Azure Resource Manager record. A service that is reached **only** through that control plane, with no data-plane endpoint, agent, client or connection of its own, gets no quantum-readiness score: its endpoints are Not applicable, so its score and its criticality are Not applicable. This is a maintainer assessment (see the [evidence policy](#evidence-policy)). Examples: Azure Advisor, Azure Lighthouse, Azure Managed Applications and Microsoft Cost Management. A service that also has a path of its own, such as an agent connection, a data-plane API or a data-movement path, is assessed on that path as usual. Azure Resource Manager itself keeps its score.

Each endpoint records its readiness status (with an optional qualifier, the parts of a mixed status, and the provider of the capability), a generated score, the protocols (text), the algorithms (text, plus structured items only when post-quantum support is documented), notes, and its sources. Each service records a rollup (`pqc.status`, `pqc.summary`, `pqc.score`, `pqc.criticality`), a factual description of what the service does, and optional caveats that are relevant to cryptography.

## PQC status vocabulary

Labels and definitions come from `vocabularies.pqcStatuses` in [data/meta.json](./data/meta.json).

| Status | Label | What it means | What it does **not** mean |
|---|---|---|---|
| `pq-hybrid-documented` | PQ hybrid documented | Official Microsoft documentation describes post-quantum (hybrid or other PQ) support for this path. | That post-quantum is enabled by default (see the item's enablement), or that it is hybrid key exchange. The source also uses this label for post-quantum signature support such as ML-DSA, so read each item's function and form. |
| `classical-only-documented` | Classical only (documented) | The documentation lists only classical algorithms for this path. | That the documentation states post-quantum is unsupported. Most notes say it does not. |
| `not-documented` | Not documented | The official Microsoft documentation examined does not mention PQC for this path. | That the path is unsupported or classical-only. It is a statement about the documentation, not about the product. |
| `not-applicable` | Not applicable | A PQC assessment does not apply, for example a retired service, a control-plane-only service, or no TLS termination. | Unknown. |
| `mixed` | Mixed | The endpoint covers several scopes with different statuses; `readiness.parts` lists them. Defined, but no current endpoint uses it. | – |

The service-level `pqc.status` is the source's rollup (`mixed` is not used there). The rollup and the endpoint statuses can disagree; both are shown as stored and neither is corrected from the other. The only such case at dataset 2.0.0 is Content Delivery Network (see the [worked examples](#worked-examples)).

Endpoint statuses at dataset 2.0.0: Not documented 316, Not applicable 42, Classical only (documented) 75, PQ hybrid documented 14, Mixed 0.

### Provider and qualifier

- `readiness.provider` records who provides the documented capability: **Provided by the service itself** (`service`), **Provided by another Azure service** (`other-service`, with the `serviceId` of that service), or **Provided by the operating system** (`operating-system`).
- `readiness.qualifier` narrows a status, for example "PQ signature key type only; not a transport/key-exchange feature".

## Algorithms: functions, forms, availability and enablement

When post-quantum support is documented, `algorithms.items[]` describes each algorithm in a structured way, next to the verbatim `algorithms.text`. At dataset 2.0.0, 14 endpoints of 13 services have structured items. Labels come from [data/meta.json](./data/meta.json).

| Property | Values (label) |
|---|---|
| Function (`function`) | `key-exchange` (Key exchange), `signature` (Digital signature), `certificates` (Certificates / PKI), `cryptographic-api` (Cryptographic API), `symmetric-encryption` (Symmetric encryption) |
| Form (`form`) | `hybrid` (Hybrid (classical + PQ)), `pure` (Pure PQ), `composite` (Composite) |
| Availability (`availability`) | `available` (Available now), `planned` (Planned), `preview` (Preview), `unspecified` (Not specified by source). `preview` is defined but no current item uses it. |
| Enablement (`enablement`) | `default-on` (On by default), `opt-in` (Opt-in), `unspecified` (Not specified by source) |

Functions are not interchangeable. "Not specified by source" means the documentation does not say; it is not a guess in either direction.

## Readiness scoring

Every service (`pqc.score`) and every endpoint (`endpoints[].score`) stores a score object:

- `state`: `scored`, `unknown` or `not-applicable`
- `value`: 0 to 5, only when the state is `scored`
- `basis`: `derived` (computed by the rules) or `curated` (set in [tools/score_overrides.json](./tools/score_overrides.json) with a written rationale)
- `rationale`: always present on services, required when curated
- `coverage` (services only): `scored` of `relevant` endpoints

| Score | Label | Meaning |
|---|---|---|
| 5 | Ready by default | Quantum-safe (hybrid or PQ) cryptography is generally available and on by default; no customer action required. |
| 4 | Minimal config | Generally available and quantum-safe after minimal configuration: a single Azure setting, policy or SKU choice, with no application, client or migration work. |
| 3 | Significant config | Generally available but needs significant effort, for example operating-system upgrades and settings, customer-owned components, or client or application changes. |
| 2 | Partial | Only a preview option exists, or the service mixes quantum-safe paths (score 3 or higher) with classical-only paths (score 1 or lower). |
| 1 | Not ready | Official documentation shows only classical cryptography and no quantum-safe option is documented. A remediation could still become available. |
| 0 | Not possible | Official documentation shows the path cannot be quantum safe (for example, in-transit encryption is not supported at all). Reserved; used only with a cited rationale. |
| Unknown | Unknown | Evidence is missing or too incomplete to score. Never a guess and never a statement that the service is unsupported. |
| Not applicable | Not applicable | A quantum-readiness score is irrelevant (for example retired services, services with no cryptographic channel of their own such as DDoS Protection or services reached only through the Azure portal or Azure Resource Manager, or pass-through services). |

A score describes the assessed, scored paths only. A score of 5 is not a claim that every endpoint or every cryptographic function of a service is quantum safe.

### Endpoint rules

These rules restate the docstring of `tools/compute_scores.py`:

| Endpoint status | Endpoint score |
|---|---|
| `not-applicable` | Not applicable |
| `not-documented` | Unknown |
| `classical-only-documented` | 1 |
| `pq-hybrid-documented` | **5** if a generally available item is on by default; **4** if only opt-in generally available items (**3** when the provider is the operating system: operating-system builds and settings are significant configuration); **2** if only preview items; otherwise **Unknown** (availability or enablement not stated) |
| `mixed` | The aggregate of its parts (see the service rule) |

Items whose availability is `planned` never count toward a score, and a preview-only item gives at most 2. Roadmaps and announcements never raise a score.

### Service rule

A service's score is the **aggregate of its scored endpoints**. Unknown and Not applicable endpoints are ignored, and the `coverage` field records how many endpoints were scored. The aggregate is the **lowest** score, except that a mix of quantum-safe (≥ 3) and classical-only (≤ 1) paths gives **2**. A service with no scored endpoint is Unknown, or Not applicable when every endpoint is Not applicable.

### Coverage

- **Service coverage** is `pqc.score.coverage`: the number of scored endpoints out of the relevant (not Not applicable) endpoints. A score based on partial evidence is therefore visible. At dataset 2.0.0, 30 of the 57 services with a numeric score have incomplete coverage.
- **Scoring coverage** across the site is the number of services with a numeric score divided by (services inventoried − Not applicable services): 57 ÷ (188 − 22) = 57 ÷ 166 ≈ 34 %.

### Curated exceptions

[tools/score_overrides.json](./tools/score_overrides.json) holds scores that the rules cannot express, each with a mandatory rationale grounded in the documented evidence: Not applicable, score 0, and other special cases. At dataset 2.0.0 it contains 4 service entries (Azure Resource Manager Templates and Azure Private Link: Not applicable; Content Delivery Network: Unknown; Azure Elastic SAN: 0) and 2 endpoint entries (the Azure Elastic SAN iSCSI data path: 0; the Microsoft Entra External ID custom URL domain path through a customer-owned Azure Front Door: 3). Services whose score is Not applicable stay in the heatmap.

### Generation

`python tools/compute_scores.py` writes the scores into the JSON records, and `python tools/validate_data.py` fails when a stored score is stale. Scores are never edited by hand.

## Worked examples

The values below are quoted from the stored records at dataset 2.0.0.

### Azure Front Door (`azure-front-door`): score 5, coverage 1 of 4

| Endpoint | Status | Documented items | Endpoint score |
|---|---|---|---|
| Public edge endpoint - HTTPS (client -> Front Door; default \*.azurefd.net domains and custom domains), Front Door Standard/Premium | PQ hybrid documented, provided by the service | `SecP256r1MLKEM768` and `X25519MLKEM768`: key exchange, hybrid, available now, on by default; `SecP384r1MLKEM1024`: key exchange, hybrid, available now, opt-in | **5**: a generally available item is on by default |
| Front Door -> origin (public origin, HTTPS) | Not documented | – | Unknown |
| Private Link origins (Premium; Front Door-managed private endpoint to origin) | Not documented | – | Unknown |
| Azure Front Door (classic) / Microsoft CDN (classic) HTTPS endpoint | Not documented | – | Unknown |

Service rule: the three Unknown endpoints are ignored, so the only scored endpoint gives the service score **5**, coverage **1 of 4**. Stored rationale: "Derived from 1 of 4 relevant endpoints with documented evidence (endpoint scores 5). 3 other endpoints are not documented or not scorable and not counted." The score does not certify the origin connections or Front Door (classic).

### Virtual Machines (`virtual-machines`): score 3, coverage 1 of 1

The endpoint "Guest-OS-terminated TLS endpoints on Windows VMs (Schannel)" is PQ hybrid documented with provider **operating-system**. Its items `x25519_mlkem768`, `secp256r1_mlkem768` and `secp384r1_mlkem1024` are key exchange, hybrid, available now and opt-in (algorithm text: "TLS 1.3 only; disabled by default"). Only opt-in generally available items, provided by the operating system, give **3**.

The only other endpoint is the platform channels WireServer and IMDS (plain HTTP to platform and link-local addresses), which is Not applicable. The service score is **3** with coverage **1 of 1** (the Not applicable endpoint is not relevant). Stored rationale: "Derived from 1 of 1 relevant endpoints with documented evidence (endpoint scores 3)." Management protocols, Azure Bastion and hybrid connectivity are not endpoints of the VM service (see [Unit of assessment](#unit-of-assessment-the-endpoint)). The score 3 reflects the guest operating system, not the Azure VM platform.

### Azure Key Vault (`azure-key-vault`): Unknown despite post-quantum evidence

Key Vault has three relevant endpoints. The HTTPS data plane and the private endpoint / service endpoint paths are Not documented. The endpoint "Data-plane key operations (key types/algorithms exposed through the vault endpoint)" is PQ hybrid documented with the qualifier "PQ signature key type only; not a transport/key-exchange feature". Its items are:

- `MLDsa44`, `MLDsa65`, `MLDsa87`: digital signature, pure PQ, availability and enablement **not specified by source** (evidenced only by a prerelease .NET SDK reference).
- "AES-256 symmetric keys (AES-KW, AES-GCM, AES-CBC)": symmetric encryption, available now, enablement **not specified by source**.

No generally available item is on by default or opt-in, and no item is preview-only, so the endpoint is **Unknown** and the service is **Unknown** with coverage **0 of 3**. Stored rationale: "Some post-quantum evidence is documented but it does not state availability or enablement, so it cannot be scored." Unknown here does not mean unsupported, and the signature evidence does not make Key Vault's TLS transport post-quantum: its summary states "No PQ TLS documented".

### Content Delivery Network (`content-delivery-network`): curated Unknown

Two endpoints (the CDN edge endpoint and CDN-to-origin connections) are Not documented. The third, "Migration target - Azure Front Door Standard/Premium endpoint (`*.azurefd.net`, client to Front Door) [separate product]", is PQ hybrid documented, provided by another service (`azure-front-door`), and scores 5. The rules alone would therefore give the service 5. A curated entry sets the service to **Unknown** instead (coverage remains **1 of 3**), with the rationale: "The only documented post-quantum path belongs to the Azure Front Door Standard/Premium migration target, a separate product. No PQC is documented for Azure CDN (classic) endpoints, so the service itself cannot be scored." The service rollup status is Not documented while one endpoint is PQ hybrid documented; both are kept as stored, and `tools/validate_data.py` reports this as its one known rollup warning.

## Unknown, Not documented and Not applicable

- **Not documented** is an evidence status: the documentation examined does not mention PQC for that endpoint.
- **Unknown** is a score state: there is not enough usable evidence to assign a score. It usually follows from Not documented, but it can also follow from post-quantum evidence that does not state availability or enablement (Key Vault), or from a curated decision (Content Delivery Network). Unknown is never a guess and never means "not supported".
- **Not applicable** means a score is irrelevant, for example because the service has no cryptographic channel of its own (including services reached only through the Azure portal or Azure Resource Manager), is retired, or is pass-through. It is not the same as Unknown.

### Why most services are Unknown

Most endpoints (314 of 451) are Not documented or otherwise Unknown: the official documentation examined does not mention post-quantum cryptography for them. Under the rules, Not documented is always Unknown, never 0 or 1, so most services have no scored endpoint and are Unknown by design. Improving coverage requires new official evidence, not assumptions.

Service scores at dataset 2.0.0 (188 services):

| Score | Services |
|---|---|
| 5 Ready by default | 3 |
| 4 Minimal config | 0 |
| 3 Significant config | 10 |
| 2 Partial | 1 |
| 1 Not ready | 42 |
| 0 Not possible | 1 |
| Unknown | 109 |
| Not applicable | 22 |

Endpoint scores at dataset 2.0.0 (451 endpoints): 5 × 6, 3 × 11, 1 × 78, 0 × 1, Unknown × 314, Not applicable × 41. Scoring coverage is 57 ÷ 166 ≈ 34 %.

## Criticality

Criticality answers a different question from readiness: **how important is it that this service is quantum ready?** Each service stores it in `pqc.criticality`, generated by `python tools/compute_criticality.py` from curated factors in [tools/criticality_factors.json](./tools/criticality_factors.json).

- **Formula:** `value = exposure points + impact points - 1`, from 0 to 5.
- **Exposure:** Internet-facing 3 (designed to be reached from the public internet by end users, devices, partners or other untrusted clients, or tunnels across the internet); Customer network 2 (used by the customer's own workloads, administrators or on-premises systems, over public or private endpoints); Internal 1 (private by design: platform-internal, in-VNet or hardware-bound).
- **Impact:** Critical 3 (protects credentials, keys, identity or the traffic of many workloads); High 2 (customer data of a workload at rest or in transit, often long-lived, harvest-now-decrypt-later); Moderate 1 (operational data, telemetry, configuration, code or metadata); Low 0 (public, ephemeral or non-sensitive data).
- **Values:** 5 Critical, 4 High, 3 Elevated, 2 Moderate, 1 Low, 0 Minimal.
- **Not applicable:** the service does not need to be quantum ready. It is derived when the readiness score is Not applicable and curated otherwise (one service at dataset 2.0.0: SDKs). There is no Unknown criticality.
- **Examples:** Azure Front Door is Internet-facing (3) with critical impact (3): 3 + 3 - 1 = 5. Azure Key Vault is Customer network (2) with critical impact (3): 2 + 3 - 1 = 4.
- **Distribution at dataset 2.0.0:** 5 × 7, 4 × 28, 3 × 77, 2 × 44, 1 × 9, 0 × 0, Not applicable × 23.

Exposure and impact are curated architectural judgements, not Microsoft claims and not readiness evidence. **Criticality is not a readiness score**: it is never combined with the score and is not remediation urgency. The website does not display criticality (it is not a filter, sort or column, and it is not in the CSV export). It is present only in the data, and therefore in the verbatim JSON export, as groundwork for the deferred prioritization feature described in [TODO.md](./TODO.md).

## Evidence policy

- **Microsoft-only sources.** Evidence is limited to Microsoft-managed documentation: Microsoft Learn (`learn.microsoft.com` and its source repositories), `azure.microsoft.com`, and `code.visualstudio.com` for Visual Studio Code. Blogs, Tech Community posts and Azure Updates were excluded.
- **Cited versus checked.** Every endpoint has at least one source with a role. **Cited** marks a page the source cites for the finding. **Checked** marks a page that was reviewed and, per the source, contained no relevant PQC statement. A cited source supports the recorded finding, whatever it is (including "not documented"); it is not by itself proof of post-quantum support. At dataset 2.0.0, 291 endpoints have at least one cited source and 160 have only checked sources.
- **Standards bodies** (for example NIST FIPS 203, 204 and 205, and IETF RFCs or drafts) may be used to define algorithms, but not as evidence that an Azure service supports them.
- **No invented claims.** When evidence is missing, the data records Not documented and the score Unknown. Assessment text is kept verbatim. Service descriptions are neutral, factual statements of what each service does and make no PQC claims.
- **Maintainer assessments.** For some services the maintainer has assessed that they do not support PQC (recorded as Classical only (documented), score 1) or that a PQC assessment does not apply (Not applicable), although the Microsoft documentation does not state this explicitly. The notes of each affected endpoint begin with "Maintainer assessment:", so these findings stay distinguishable from documented ones. Services reached only through the control plane are Not applicable by this rule (see [Unit of assessment](#unit-of-assessment-the-endpoint)). At dataset 2.0.0 this applies to 31 services (22 Classical only, 9 Not applicable), listed in [data/MIGRATION-REPORT.md](./data/MIGRATION-REPORT.md). One further assessment concerns a network route rather than a service: the maintainer assessed that a private endpoint to an Azure Functions app supports PQC like the App Service front end it reaches, which is recorded as a "Maintainer assessment:" note on that front-end endpoint (a private endpoint is not an endpoint of its own). The maintainer also assessed that the customer controls a qualifying guest operating system in Azure Virtual Desktop, Microsoft Dev Box, Azure DevTest Labs and Azure Lab Services. Each of these services has a guest-OS endpoint (PQ hybrid documented, provided by the operating system, score 3), and the documented capability comes from the Windows documentation. Azure Kubernetes Service, Batch, Cloud Services and Data Science Virtual Machines have "Maintainer assessment:" notes explaining why they don't have one (see [Unit of assessment](#unit-of-assessment-the-endpoint)).

## Assessment limitations

- **Single catalog snapshot.** The inventory comes from the official Azure products catalog retrieved on 2026-12-07 (`meta.dataset.catalogRetrievedOn`). Services added, renamed or retired since then are not reflected.
- **No per-record verification dates.** Records carry no date of last verification; some statements in the text are time-sensitive and are kept verbatim. Readiness may have changed since the documentation was examined.
- **No configuration steps.** The data does not contain structured configuration instructions. Algorithm availability and enablement, the endpoint notes, and the linked sources are the closest information.
- **Documentation only.** Findings reflect what the examined official documentation states. The project does not test live endpoints.
- **Sovereign clouds** (Azure Government, Azure operated by 21Vianet) are not assessed separately. Any regional or sovereign-cloud difference stated by the source is only in the verbatim notes or caveats.
- **Scores summarize paths, not architectures.** A numeric score covers the scored endpoints only (see coverage), and the score does not separate functions: check each item's function before concluding, for example, that signatures are post-quantum.
- **Possible duplicate catalog entries** are kept as separate services, exactly as the catalog lists them.

## Version history

| Version | Change |
|---|---|
| Schema 1.0.0 (initial migration) | Migration of the former `services.md` source into `data/`: endpoint statuses, structured algorithm items, sources. No scores. |
| Scoring 1.0.0 (schema and dataset 1.1.0) | Introduced the 0–5 quantum-readiness score on every service and endpoint, with the endpoint rules, service rule, coverage and curated exceptions described above. |
| Criticality 1.0.0 (schema and dataset 1.2.0) | Introduced `pqc.criticality` (exposure + impact - 1) on every service. Scoring rules unchanged. |
| Schema and dataset 2.0.0 | Defined what is not an endpoint (network routes, other services, individual guest-OS protocols). Removed the connectivity facets, the service-level connectivity sources and the shared references. Rewrote descriptions as factual statements. Caveats became optional and keep only cryptography-relevant text. Removed the Virtual Machines, Virtual Machine Scale Sets, Spot Virtual Machines and Dedicated Host endpoints for management access, Azure Bastion and hybrid connectivity. Scoring and criticality rules unchanged. |

Current versions (`data/meta.json`): dataset 2.0.0, scoring 1.0.0, criticality 1.0.0.
