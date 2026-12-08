import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useData } from '../data/DataContext';
import { NUMERIC_SCORE_KEYS, SCORE_KEYS, scoreKey, summarize } from '../data/model';
import type { Dataset, Service } from '../data/types';
import { formatDate, formatPercent } from '../lib/format';
import { ExternalAnchor } from '../lib/markdown';

export interface TocItem {
  id: string;
  label: string;
}

/** Prose page shell: 70ch text with a sticky table of contents at 1280 px and wider. */
export function ProsePage({ title, intro, toc, children }: { title: string; intro?: ReactNode; toc: TocItem[]; children: ReactNode }) {
  const location = useLocation();
  useEffect(() => {
    document.title = `${title} – PQC-Azure`;
  }, [title]);
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const target = p.get('section') ?? p.get('term');
    const el = target ? document.getElementById(target) : null;
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.focus({ preventScroll: true });
    } else if (location.key !== 'default') {
      document.getElementById('page-title')?.focus({ preventScroll: true });
    }
  }, [location.search, location.key]);
  return (
    <div className="page-enter mx-auto max-w-[1200px] px-3 py-6 sm:px-4 xl:grid xl:grid-cols-[220px_minmax(0,1fr)] xl:gap-10">
      <nav aria-label="On this page" className="mb-6 xl:sticky xl:top-[72px] xl:mb-0 xl:self-start">
        <p className="eyebrow mb-1">On this page</p>
        <ul className="flex flex-wrap gap-x-3 text-sm xl:grid xl:gap-1">
          {toc.map((t) => (
            <li key={t.id}>
              <a
                href={`#${location.pathname}?section=${t.id}`}
                className="inline-flex min-h-11 items-center link xl:min-h-0 xl:py-1"
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(t.id);
                  el?.scrollIntoView({ block: 'start' });
                  el?.focus({ preventScroll: true });
                }}
              >
                {t.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <article className="prose min-w-0">
        <h1 id="page-title" tabIndex={-1} className="outline-none">
          {title}
        </h1>
        {intro}
        {children}
      </article>
    </div>
  );
}

export function Sec({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="scroll-mt-24">
      <h2 id={id} tabIndex={-1} className="outline-none">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function HndlTimeline() {
  const steps = [
    ['Today', 'Encrypted traffic is recorded'],
    ['Q-Day', 'A quantum computer breaks classical key exchange'],
    ['Afterwards', 'Recorded data is decrypted'],
  ];
  return (
    <figure className="not-prose my-4">
      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Harvest now, decrypt later timeline">
        {steps.map(([when, what], i) => (
          <li key={when} className="card relative p-3">
            <p className="eyebrow">
              {i + 1}. {when}
            </p>
            <p className="mt-1 text-sm font-medium">{what}</p>
            {i < 2 && (
              <span aria-hidden="true" className="absolute -right-2 top-1/2 hidden -translate-y-1/2 text-accent sm:block">
                →
              </span>
            )}
          </li>
        ))}
      </ol>
      <figcaption className="mt-2 text-sm text-muted">
        Why key exchange matters now: traffic recorded today can be decrypted once a quantum computer can recover the session
        keys.
      </figcaption>
    </figure>
  );
}

function DerivationDiagram() {
  const box = 'card p-3 text-sm';
  return (
    <figure className="my-4">
      <div className="grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]" role="group" aria-label="Score derivation diagram">
        <div className={box}>
          <p className="font-semibold">1. Endpoint evidence</p>
          <p className="mt-1">Readiness status, provider, and the structured algorithm items (availability, enablement).</p>
        </div>
        <div aria-hidden="true" className="self-center text-center text-accent">→</div>
        <div className={box}>
          <p className="font-semibold">2. Endpoint score</p>
          <p className="mt-1">
            Not applicable → Not applicable; not documented → Unknown; classical only → 1; PQ documented → 5 / 4 (3 if the
            OS provides it) / 2 / Unknown; mixed → aggregate of parts.
          </p>
        </div>
        <div aria-hidden="true" className="self-center text-center text-accent">→</div>
        <div className={box}>
          <p className="font-semibold">3. Service score</p>
          <p className="mt-1">
            Lowest scored endpoint; quantum-safe (≥ 3) plus classical-only (≤ 1) gives 2. Unknown and Not applicable endpoints
            are ignored and recorded as coverage.
          </p>
        </div>
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        Curated exceptions with a written rationale can override a result. The site displays stored scores; it never
        recomputes them.
      </figcaption>
    </figure>
  );
}

function ScoreValueTable({ data }: { data: Dataset }) {
  const v = data.meta.vocabularies;
  return (
    <div className="overflow-x-auto" role="region" aria-label="Score values" tabIndex={0}>
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Score</th>
            <th scope="col">Label</th>
            <th scope="col">Meaning</th>
          </tr>
        </thead>
        <tbody>
          {v.scoreValues.map((s) => (
            <tr key={s.id}>
              <th scope="row">{s.id}</th>
              <td>{s.label}</td>
              <td>{s.description}</td>
            </tr>
          ))}
          {v.scoreStates
            .filter((s) => s.id !== 'scored')
            .map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.label}</th>
                <td>{s.label}</td>
                <td>{s.description}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function Example({ s, children }: { s: Service | undefined; children: (s: Service) => ReactNode }) {
  if (!s) return null;
  const k = scoreKey(s.pqc.score);
  return (
    <div className="card my-3 p-4">
      <h3 className="mt-0">
        <Link to={`/services/${s.id}`} className="link">
          {s.name}
        </Link>{' '}
        <span className="text-base font-normal text-muted">
          (stored score: {k === 'unknown' ? 'Unknown' : k === 'not-applicable' ? 'Not applicable' : k}, coverage{' '}
          {s.pqc.score.coverage.scored} of {s.pqc.score.coverage.relevant})
        </span>
      </h3>
      {children(s)}
      <p className="text-sm">
        <span className="font-semibold">Stored rationale: </span>“{s.pqc.score.rationale}”
      </p>
    </div>
  );
}

const TOC: TocItem[] = [
  { id: 'q-day', label: 'Q-Day' },
  { id: 'threat-model', label: 'Threat model' },
  { id: 'endpoint', label: 'Unit of assessment' },
  { id: 'statuses', label: 'PQC status vocabulary' },
  { id: 'algorithms', label: 'Algorithms' },
  { id: 'scores', label: 'Readiness scoring' },
  { id: 'coverage', label: 'Coverage' },
  { id: 'examples', label: 'Worked examples' },
  { id: 'unknown', label: 'Unknown, Not documented, Not applicable' },
  { id: 'criticality', label: 'Criticality' },
  { id: 'evidence', label: 'Evidence policy' },
  { id: 'limitations', label: 'Limitations' },
  { id: 'versions', label: 'Version history' },
];

export default function MethodologyPage() {
  const { state } = useData();
  const data = state.status === 'ready' ? state.data : null;
  const summary = useMemo(() => (data ? summarize(data.services) : null), [data]);
  const byId = useMemo(() => new Map((data?.services ?? []).map((s) => [s.id, s])), [data]);
  const epStatus = useMemo(() => {
    const c: Record<string, number> = {};
    data?.services.forEach((s) => s.endpoints.forEach((e) => (c[e.readiness.status] = (c[e.readiness.status] ?? 0) + 1)));
    return c;
  }, [data]);
  const citedEndpoints = data ? data.services.reduce((n, s) => n + s.endpoints.filter((e) => e.sources.some((x) => x.role === 'cited')).length, 0) : 0;
  const d = data?.meta.dataset;
  const v = data?.meta.vocabularies;

  return (
    <ProsePage
      title="Methodology"
      toc={TOC}
      intro={
        <p>
          How PQC-Azure assesses the post-quantum cryptography (PQC) readiness of Azure services. The same rules are in{' '}
          <ExternalAnchor href="https://github.com/m0ntl/m0ntl.github.io/blob/main/METHODOLOGY.md">METHODOLOGY.md</ExternalAnchor>.
          {d && (
            <>
              {' '}
              Methodology (scoring) version <strong>{d.scoringVersion}</strong>, criticality version {d.criticalityVersion}, dataset{' '}
              {d.datasetVersion}, catalog retrieved <time dateTime={d.catalogRetrievedOn}>{formatDate(d.catalogRetrievedOn)}</time>.
            </>
          )}{' '}
          The rules are implemented in <code>tools/compute_scores.py</code> and <code>tools/compute_criticality.py</code>; this
          site only displays the stored results.
        </p>
      }
    >
      <Sec id="q-day" title="Q-Day">
        <p>
          In this project, <strong>Q-Day</strong> is the point at which a cryptographically relevant quantum computer (CRQC)
          exists: a quantum computer able to break the public-key algorithms in wide use today, such as RSA and elliptic-curve
          key exchange and signatures (ECDH, ECDSA). Nobody knows when, or whether, this will happen. PQC-Azure makes no
          prediction about the date; it records what official Microsoft documentation says about each Azure service today.
        </p>
      </Sec>
      <Sec id="threat-model" title="Threat model">
        <p>
          Post-quantum cryptography replaces or complements quantum-vulnerable public-key algorithms with algorithms designed to
          resist quantum attacks, such as ML-KEM (key establishment, NIST FIPS 203), ML-DSA (signatures, FIPS 204) and SLH-DSA
          (signatures, FIPS 205).
        </p>
        <ul>
          <li>
            <strong>Harvest now, decrypt later (HNDL).</strong> An adversary records encrypted traffic today and stores it until
            a CRQC can recover the session keys. Data that must stay confidential for many years is exposed now. This is why key
            establishment on network paths matters most today, and why the assessment is organized around communication paths.
          </li>
          <li>
            <strong>Forgery after Q-Day.</strong> Quantum-vulnerable signatures and certificates could be forged once a CRQC
            exists. This does not expose past traffic, but long-lived trust anchors, code signing and identity systems take a
            long time to migrate.
          </li>
          <li>
            <strong>Symmetric cryptography</strong> is affected much less. Symmetric items appear only when the source documents
            them; no minimum symmetric strength is applied.
          </li>
        </ul>
        <HndlTimeline />
        <p>
          Key exchange, signatures, certificates and symmetric encryption are different functions. A service can support
          post-quantum key exchange while still depending on classical signatures, so the function of every documented
          algorithm is recorded.
        </p>
      </Sec>
      <Sec id="endpoint" title="Unit of assessment: the endpoint">
        <p>
          Readiness is assessed <strong>per endpoint</strong>: a communication path or cryptographic operation of a service,
          such as “Front Door -&gt; origin (public origin, HTTPS)”. It is not assessed per capability or per network route.{' '}
          {data && <>Each of the {data.services.length} services has 1 to 7 assessed endpoints, {summary?.endpoints} in total.</>}
        </p>
        <p>An endpoint is a cryptographic path or operation that the service itself provides. These are not endpoints of a service:</p>
        <ul>
          <li>
            <strong>Network routes to it:</strong> public or private IP addresses, private endpoints, VNet integration, service
            endpoints, firewalls and VPN/ExpressRoute connectivity only decide how traffic reaches the service. They do not
            change the algorithms negotiated on the path.
          </li>
          <li>
            <strong>Other services:</strong> for example, Azure Bastion or managed disks are assessed in their own records.
          </li>
          <li>
            <strong>Individual protocols inside a guest operating system:</strong> for example, RDP or SSH to a virtual machine
            is not assessed separately. When the guest operating system’s TLS stack documents post-quantum support (Windows
            Schannel), it is recorded once as a guest-OS endpoint with provider <em>operating system</em>, because it applies to
            every protocol that uses that stack.
          </li>
        </ul>
        <p>
          <strong>Services with customer-controlled operating systems.</strong> A service gets such a guest-OS endpoint when the
          customer chooses and administers a guest operating system whose TLS stack is documented with post-quantum support in
          a generally available build. At dataset 2.0.0 that is Windows 11 (Schannel, version 24H2 and later): Virtual
          Machines and the services built on them, plus Azure Virtual Desktop, Microsoft Dev Box, Azure DevTest Labs and Azure
          Lab Services. Windows Server qualifies only from a preview build, and no Linux distribution is documented. For the
          last four services the endpoint is a maintainer assessment, and its notes state the direction it covers:{' '}
          <strong>outbound</strong> TLS client connections from the machine, and <strong>inbound</strong> TLS only when
          Schannel in the guest terminates it. Connections through a service-operated gateway or broker, RDP and SSH are not
          covered. Services whose customers control the OS but have no qualifying OS documented (Azure Kubernetes Service,
          Batch, Cloud Services and Data Science Virtual Machines) get no guest-OS endpoint, and their notes explain why.
        </p>
        <p>
          <strong>Control-plane-only services are Not applicable.</strong> The Azure control plane (the Azure portal and Azure
          Resource Manager, <code>management.azure.com</code>) is assessed once, in the Azure Resource Manager record. A service
          that is reached only through that control plane, with no data-plane endpoint, agent, client or connection of its own,
          gets no quantum-readiness score: its endpoints are Not applicable, so its score and its criticality are Not
          applicable. This is a maintainer assessment. Examples: Azure Advisor, Azure Lighthouse, Azure Managed Applications and
          Microsoft Cost Management. A service that also has a path of its own, such as an agent connection, a data-plane API or
          a data-movement path, is assessed on that path as usual. Azure Resource Manager itself keeps its score.
        </p>
        <p>
          Each endpoint records its readiness status (with an optional qualifier, the parts of a mixed status, and the provider
          of the capability), a generated score, the protocols, the algorithms (text, plus structured items only when
          post-quantum support is documented), notes, and sources. Each service also has a factual description of what it does
          and optional caveats that are relevant to cryptography.
        </p>
      </Sec>
      <Sec id="statuses" title="PQC status vocabulary">
        <p>Labels and definitions come from the dataset’s vocabulary.</p>
        {v && (
          <dl>
            {v.pqcStatuses.map((s) => (
              <div key={s.id} className="mb-3">
                <dt className="font-semibold">
                  {s.label}{' '}
                  <span className="font-normal text-muted">
                    ({epStatus[s.id] ?? 0} endpoints)
                  </span>
                </dt>
                <dd>{s.description}</dd>
              </div>
            ))}
          </dl>
        )}
        <p>
          The service-level status is the source’s rollup (Mixed is not used there). Rollup and endpoint statuses can
          disagree; both are shown as stored and neither is corrected from the other.
        </p>
        <p>
          <strong>Provider</strong> records who provides the documented capability: the service itself, another Azure service
          (linked), or the operating system. A <strong>qualifier</strong> narrows a status, for example “PQ signature key type
          only; not a transport/key-exchange feature”.
        </p>
      </Sec>
      <Sec id="algorithms" title="Algorithms: functions, forms, availability and enablement">
        <p>When post-quantum support is documented, each algorithm item records:</p>
        {v && (
          <ul>
            <li>Function: {v.algorithmFunctions.map((x) => x.label).join(', ')}</li>
            <li>Form: {v.algorithmForms.map((x) => x.label).join(', ')}</li>
            <li>Availability: {v.algorithmAvailability.map((x) => x.label).join(', ')}</li>
            <li>Enablement: {v.algorithmEnablement.map((x) => x.label).join(', ')}</li>
          </ul>
        )}
        <p>Functions are not interchangeable. “Not specified by source” means the documentation does not say; it is not a guess.</p>
      </Sec>
      <Sec id="scores" title="Readiness scoring">
        <p>
          Every service and every endpoint stores a score: a state (scored, Unknown or Not applicable), a value 0–5 when scored,
          a basis (derived by the rules, or curated with a written rationale) and, for services, a rationale and coverage.
        </p>
        {data && <ScoreValueTable data={data} />}
        <p>A score describes the assessed, scored paths only. Score 5 is not a claim that every endpoint or function is quantum safe.</p>
        <DerivationDiagram />
        <h3 id="endpoint-rules">Endpoint rules</h3>
        <ul>
          <li>Not applicable → Not applicable</li>
          <li>Not documented → Unknown</li>
          <li>Classical only (documented) → 1</li>
          <li>
            PQ hybrid documented → <strong>5</strong> if a generally available item is on by default; <strong>4</strong> if only
            opt-in generally available items (<strong>3</strong> when the provider is the operating system, because
            operating-system builds and settings are significant configuration); <strong>2</strong> if only preview items;
            otherwise <strong>Unknown</strong> (availability or enablement not stated)
          </li>
          <li>Mixed → the aggregate of its parts (as for a service)</li>
        </ul>
        <p>Planned items never count toward a score, and a preview-only item gives at most 2. Roadmaps and announcements never raise a score.</p>
        <h3 id="service-rule">Service rule</h3>
        <p>
          A service’s score is the <strong>lowest</strong> score among its scored endpoints, except that a mix of quantum-safe
          (≥ 3) and classical-only (≤ 1) paths gives <strong>2</strong>. Unknown and Not applicable endpoints are ignored and
          recorded as coverage. A service with no scored endpoint is Unknown, or Not applicable when every endpoint is.
        </p>
        <h3 id="curated">Curated exceptions</h3>
        <p>
          <code>tools/score_overrides.json</code> holds scores the rules cannot express (Not applicable, score 0, and special
          cases), each with a mandatory rationale. Services whose score is Not applicable stay in the heatmap.
        </p>
      </Sec>
      <Sec id="coverage" title="Coverage">
        <p>
          <strong>Endpoint scoring coverage</strong> (per service) is the number of scored endpoints out of the relevant (not Not
          applicable) endpoints, so a score based on partial evidence is visible.
          {summary && (
            <>
              {' '}
              {summary.numericIncomplete} of the {summary.numeric} services with a numeric score have incomplete coverage.
            </>
          )}
        </p>
        <p>
          <strong>Scoring coverage</strong> (site-wide) is the number of services with a numeric score divided by (services
          inventoried − Not applicable services)
          {summary && (
            <>
              : {summary.numeric} ÷ ({summary.total} − {summary.byScore['not-applicable']}) = {summary.numeric} ÷ {summary.relevant} ≈{' '}
              {formatPercent(summary.numeric, summary.relevant)}
            </>
          )}
          . It is neither the share of quantum-safe services nor the share reviewed: all {summary?.endpoints} endpoints were reviewed.
        </p>
      </Sec>
      <Sec id="examples" title="Worked examples">
        <p>Values below are read from the stored records.</p>
        <Example s={byId.get('azure-front-door')}>
          {(s) => (
            <p className="text-sm">
              The endpoint “{s.endpoints[0]?.title}” is PQ hybrid documented, provided by the service, with generally available
              hybrid ML-KEM key exchange on by default, so it scores 5. The other endpoints are Not documented (Unknown) and are
              ignored, so the service scores 5 based on {s.pqc.score.coverage.scored} of {s.pqc.score.coverage.relevant} relevant
              endpoints. The score does not certify the origin connections or Front Door (classic).
            </p>
          )}
        </Example>
        <Example s={byId.get('virtual-machines')}>
          {() => (
            <p className="text-sm">
              The guest-OS TLS endpoint (Windows, Schannel) is PQ hybrid documented with provider <em>operating system</em>; its
              hybrid ML-KEM groups are available now and opt-in, which gives 3. The only other endpoint, the platform channels
              (WireServer, IMDS), is Not applicable. Management protocols, Azure Bastion and hybrid connectivity are not endpoints
              of the VM service. The score reflects the guest operating system, not the Azure VM platform.
            </p>
          )}
        </Example>
        <Example s={byId.get('azure-key-vault')}>
          {() => (
            <p className="text-sm">
              One endpoint documents ML-DSA signature key types (qualifier: signature key type only, not a transport feature)
              and AES symmetric keys, but availability or enablement is not specified, so it cannot be scored. Key Vault is
              Unknown despite this evidence; Unknown does not mean unsupported, and the signature evidence does not make its TLS
              transport post-quantum.
            </p>
          )}
        </Example>
        <Example s={byId.get('content-delivery-network')}>
          {() => (
            <p className="text-sm">
              Its only PQ-documented endpoint is the Azure Front Door Standard/Premium migration target, a separate product that
              scores 5. A curated entry sets the service to Unknown because no PQC is documented for the CDN endpoints
              themselves. The service rollup status (Not documented) and that endpoint’s status are both shown as stored.
            </p>
          )}
        </Example>
      </Sec>
      <Sec id="unknown" title="Unknown, Not documented and Not applicable">
        <ul>
          <li>
            <strong>Not documented</strong> is an evidence status: the examined documentation does not mention PQC for that
            endpoint.
          </li>
          <li>
            <strong>Unknown</strong> is a score state: not enough usable evidence to assign a score. It usually follows from Not
            documented, but can also follow from PQ evidence without stated availability or enablement (Key Vault) or a curated
            decision (Content Delivery Network). Never a guess and never “not supported”.
          </li>
          <li>
            <strong>Not applicable</strong> means a score is irrelevant (no cryptographic channel of its own, including services
            reached only through the Azure portal or Azure Resource Manager; retired; or pass-through). It is not Unknown.
          </li>
        </ul>
        <h3>Why most services are Unknown</h3>
        <p>
          Most endpoints ({epStatus['not-documented'] ?? 0} of {summary?.endpoints}) are Not documented, and Not documented is
          always Unknown, never 0 or 1. Most services therefore have no scored endpoint and are Unknown by design. Improving
          coverage needs new official evidence, not assumptions.
        </p>
        {summary && data && (
          <div className="overflow-x-auto" role="region" aria-label="Service score distribution" tabIndex={0}>
            <table className="data-table">
              <caption className="sr-only">Service scores at dataset {d?.datasetVersion}</caption>
              <thead>
                <tr>
                  <th scope="col">Score</th>
                  <th scope="col">Services</th>
                </tr>
              </thead>
              <tbody>
                {SCORE_KEYS.map((k) => (
                  <tr key={k}>
                    <th scope="row">
                      {NUMERIC_SCORE_KEYS.includes(k)
                        ? `${k} ${v?.scoreValues.find((x) => x.id === k)?.label}`
                        : v?.scoreStates.find((x) => x.id === k)?.label}
                    </th>
                    <td className="tabular">{summary.byScore[k]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sec>
      <Sec id="criticality" title="Criticality (data only)">
        <p>
          Criticality answers a different question: <strong>how important is it that this service is quantum ready?</strong>{' '}
          It is stored per service as <code>value = exposure points + impact points − 1</code> (0–5). Exposure: Internet-facing 3,
          Customer network 2, Internal 1. Impact: Critical 3, High 2, Moderate 1, Low 0. It is Not applicable when the service
          does not need to be quantum ready.
        </p>
        <p>
          Exposure and impact are curated architectural judgements, not Microsoft claims and not readiness evidence.
          Criticality is not a readiness score, is never combined with it, and is not remediation urgency.{' '}
          <strong>This website does not display criticality</strong>; it is in the data (and in the verbatim JSON export) as
          groundwork for a deferred prioritization feature.
        </p>
      </Sec>
      <Sec id="evidence" title="Evidence policy">
        <ul>
          <li>
            Evidence is limited to Microsoft-managed documentation: Microsoft Learn (learn.microsoft.com and its source
            repositories), azure.microsoft.com, and code.visualstudio.com for Visual Studio Code. Blogs, Tech Community posts and
            Azure Updates were excluded.
          </li>
          <li>
            <strong>Cited</strong> marks a page cited for the finding. <strong>Checked</strong> marks a page that was reviewed
            and contained no relevant PQC statement. A cited source supports the recorded finding, whatever it is; it is not by
            itself proof of post-quantum support.
            {data && (
              <>
                {' '}
                {citedEndpoints} endpoints have at least one cited source; {(summary?.endpoints ?? 0) - citedEndpoints} have only
                checked sources.
              </>
            )}
          </li>
          <li>
            Standards bodies (for example{' '}
            <ExternalAnchor href="https://csrc.nist.gov/pubs/fips/203/final">NIST FIPS 203</ExternalAnchor>) define algorithms
            but are not evidence that an Azure service supports them.
          </li>
          <li>
            When evidence is missing, the data records Not documented and the score Unknown. Assessment text is kept verbatim.
            Service descriptions are neutral, factual statements of what each service does and make no PQC claims.
          </li>
          <li>
            <strong>Maintainer assessments:</strong> for some services the maintainer has assessed that they do not support PQC
            (recorded as Classical only (documented), score 1) or that a PQC assessment does not apply (Not applicable), although
            the Microsoft documentation does not state this explicitly. The notes of each affected endpoint begin with
            “Maintainer assessment:”, so these findings stay distinguishable from documented ones. Services reached only through
            the control plane are Not applicable by this rule (see Unit of assessment). One further assessment concerns a network
            route: a private endpoint to an Azure Functions app is assessed to support PQC like the App Service front end it
            reaches, recorded as a “Maintainer assessment:” note on that front-end endpoint. The maintainer also assessed that
            the customer controls a qualifying guest operating system in Azure Virtual Desktop, Microsoft Dev Box, Azure DevTest
            Labs and Azure Lab Services. Each of these services has a guest-OS endpoint (PQ hybrid documented, provided by the
            operating system, score 3), and the documented capability comes from the Windows documentation. Azure Kubernetes
            Service, Batch, Cloud Services and Data Science Virtual Machines have “Maintainer assessment:” notes explaining why
            they don’t have one.
          </li>
        </ul>
      </Sec>
      <Sec id="limitations" title="Assessment limitations">
        <ul>
          <li>
            Single catalog snapshot
            {d && (
              <>
                {' '}
                retrieved <time dateTime={d.catalogRetrievedOn}>{formatDate(d.catalogRetrievedOn)}</time>
              </>
            )}
            ; later catalog changes are not reflected.
          </li>
          <li>No per-record verification dates; some statements are time-sensitive and kept verbatim.</li>
          <li>No configuration steps: algorithm availability and enablement, endpoint notes and sources are the closest data.</li>
          <li>Documentation only; live endpoints are not tested.</li>
          <li>Sovereign clouds are not assessed separately; differences appear only in verbatim notes or caveats.</li>
          <li>Scores summarize scored paths, not architectures; check each item’s function.</li>
          <li>Possible duplicate catalog entries are kept as separate services, as the catalog lists them.</li>
        </ul>
      </Sec>
      <Sec id="versions" title="Version history">
        <ul>
          <li>Schema 1.0.0: migration of the former source into the data; endpoint statuses, algorithm items, sources. No scores.</li>
          <li>Scoring 1.0.0 (schema and dataset 1.1.0): the 0–5 score on every service and endpoint, with the rules above.</li>
          <li>Criticality 1.0.0 (schema and dataset 1.2.0): stored criticality on every service. Scoring rules unchanged.</li>
          <li>
            Schema and dataset 2.0.0: defined what is not an endpoint (network routes, other services, individual guest-OS
            protocols). Removed the connectivity facets, the service-level connectivity sources and the shared references.
            Rewrote descriptions as factual statements. Caveats became optional and keep only cryptography-relevant text.
            Removed the VM-family endpoints for management access, Azure Bastion and hybrid connectivity. Scoring and
            criticality rules unchanged.
          </li>
        </ul>
        {d && (
          <p>
            Current: dataset {d.datasetVersion}, scoring {d.scoringVersion}, criticality {d.criticalityVersion}.
          </p>
        )}
      </Sec>
    </ProsePage>
  );
}
