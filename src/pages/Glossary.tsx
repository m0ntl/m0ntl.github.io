import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useData } from '../data/DataContext';
import { ExternalAnchor } from '../lib/markdown';
import { HndlTimeline, ProsePage, type TocItem } from './Methodology';

interface Term {
  id: string;
  term: string;
  body: ReactNode;
}

const CONCEPTS: Term[] = [
  {
    id: 'pqc',
    term: 'Post-quantum cryptography (PQC)',
    body: 'Public-key algorithms designed to resist attacks by both classical and quantum computers, such as ML-KEM, ML-DSA and SLH-DSA. They run on today’s computers.',
  },
  {
    id: 'q-day',
    term: 'Q-Day',
    body: 'The point at which a cryptographically relevant quantum computer exists and can break widely used public-key algorithms such as RSA and elliptic-curve cryptography. Its date is unknown; this site makes no prediction.',
  },
  {
    id: 'crqc',
    term: 'Cryptographically relevant quantum computer (CRQC)',
    body: 'A quantum computer large and reliable enough to break today’s public-key cryptography, for example by running Shor’s algorithm against RSA or elliptic-curve keys.',
  },
  {
    id: 'hndl',
    term: 'Harvest now, decrypt later (HNDL)',
    body: (
      <>
        Recording encrypted data today in order to decrypt it once a CRQC exists. It makes quantum-vulnerable key
        establishment a present-day risk for long-lived secrets.
        <HndlTimeline />
      </>
    ),
  },
  {
    id: 'key-establishment',
    term: 'Key establishment (key exchange)',
    body: 'How two parties agree on a shared secret key, for example the key exchange in a TLS handshake. Classical methods (ECDH, finite-field Diffie-Hellman, RSA key transport) are vulnerable to a CRQC; ML-KEM is a post-quantum replacement.',
  },
  {
    id: 'digital-signature',
    term: 'Digital signature',
    body: 'A value that proves who created data and that it was not changed, used in certificates, code signing and authentication. Post-quantum signatures include ML-DSA and SLH-DSA.',
  },
  {
    id: 'ml-kem',
    term: 'ML-KEM',
    body: (
      <>
        Module-Lattice-Based Key-Encapsulation Mechanism, standardized by NIST in{' '}
        <ExternalAnchor href="https://csrc.nist.gov/pubs/fips/203/final">FIPS 203</ExternalAnchor>, with parameter sets
        ML-KEM-512, ML-KEM-768 and ML-KEM-1024. Used for post-quantum key establishment, often in a hybrid such as
        X25519MLKEM768.
      </>
    ),
  },
  {
    id: 'ml-dsa',
    term: 'ML-DSA',
    body: (
      <>
        Module-Lattice-Based Digital Signature Algorithm, standardized by NIST in{' '}
        <ExternalAnchor href="https://csrc.nist.gov/pubs/fips/204/final">FIPS 204</ExternalAnchor>, with parameter sets
        ML-DSA-44, ML-DSA-65 and ML-DSA-87.
      </>
    ),
  },
  {
    id: 'slh-dsa',
    term: 'SLH-DSA',
    body: (
      <>
        Stateless Hash-Based Digital Signature Algorithm, standardized by NIST in{' '}
        <ExternalAnchor href="https://csrc.nist.gov/pubs/fips/205/final">FIPS 205</ExternalAnchor>. Its security rests on hash
        functions only.
      </>
    ),
  },
  {
    id: 'hybrid-key-exchange',
    term: 'Hybrid key exchange',
    body: 'A key exchange that combines a classical algorithm (for example X25519 or ECDH P-256) with a post-quantum one (ML-KEM), so the result stays secure as long as either part is unbroken. TLS 1.3 groups such as X25519MLKEM768 and SecP256r1MLKEM768 are hybrids.',
  },
  {
    id: 'composite',
    term: 'Composite algorithm',
    body: 'A single algorithm identifier that bundles a classical and a post-quantum component, for example a composite ML-DSA signature in an X.509 certificate, so that both must be verified.',
  },
  {
    id: 'crypto-agility',
    term: 'Cryptographic agility',
    body: 'The ability to change algorithms, key sizes or protocols without redesigning a system, which makes migrations such as the move to post-quantum cryptography easier.',
  },
  {
    id: 'cnsa-2',
    term: 'CNSA 2.0',
    body: 'The US National Security Agency’s Commercial National Security Algorithm Suite 2.0 for national security systems, which specifies post-quantum algorithms (including ML-KEM-1024 and ML-DSA-87) and a transition timeline. This site does not use CNSA 2.0 as an assessment criterion.',
  },
  {
    id: 'endpoint',
    term: 'Endpoint (as used here)',
    body: (
      <>
        A communication path or cryptographic operation of a service that was assessed, for example “Front Door -&gt; origin
        (public origin, HTTPS)”. Readiness is assessed per endpoint; see the{' '}
        <Link to="/methodology?section=endpoint" className="link">
          methodology
        </Link>
        .
      </>
    ),
  },
];

export default function GlossaryPage() {
  const { state } = useData();
  const meta = state.status === 'ready' ? state.data.meta : null;

  const vocabTerms = useMemo(() => {
    if (!meta) return [] as { group: string; items: Term[] }[];
    const v = meta.vocabularies;
    const map = (prefix: string, list: { id: string; label: string; description?: string }[], fallback?: string) =>
      list.map((e) => ({ id: `${prefix}-${e.id}`, term: e.label, body: e.description ?? fallback ?? '' }));
    return [
      { group: 'PQC statuses', items: map('status', v.pqcStatuses) },
      {
        group: 'Readiness scores',
        items: [
          ...v.scoreValues.map((e) => ({ id: `score-${e.id}`, term: `${e.id} · ${e.label}`, body: e.description ?? '' })),
          ...map('score', v.scoreStates.filter((e) => e.id !== 'scored')),
        ],
      },
      { group: 'Score basis', items: map('basis', v.scoreBases) },
      { group: 'Algorithm functions', items: map('function', v.algorithmFunctions, 'Algorithm function recorded on an algorithm item.') },
      { group: 'Algorithm forms', items: map('form', v.algorithmForms, 'Algorithm form recorded on an algorithm item.') },
      { group: 'Algorithm availability', items: map('availability', v.algorithmAvailability, 'Availability recorded on an algorithm item.') },
      { group: 'Algorithm enablement', items: map('enablement', v.algorithmEnablement, 'Enablement recorded on an algorithm item.') },
      { group: 'Providers', items: map('provider', v.providerKinds, 'Who provides the documented capability for an endpoint.') },
      {
        group: 'Connectivity facets',
        items: v.connectivityKinds.map((e) => ({ id: `facet-${e.id}`, term: e.label, body: 'A connectivity facet of a service: where it is reachable. Context only, not readiness evidence.' })),
      },
      { group: 'Connectivity availability', items: map('facet-availability', v.facetAvailability) },
      { group: 'Source roles', items: map('source', v.sourceRoles) },
    ];
  }, [meta]);

  const toc: TocItem[] = [{ id: 'concepts', label: 'Concepts' }, ...vocabTerms.map((g) => ({ id: `group-${g.group.toLowerCase().replace(/\s+/g, '-')}`, label: g.group }))];

  const entry = (t: Term) => (
    <div key={t.id} className="mb-4">
      <dt id={t.id} tabIndex={-1} className="scroll-mt-24 font-semibold outline-none focus-visible:outline-2">
        {t.term}
      </dt>
      <dd className="mt-0.5">{t.body}</dd>
    </div>
  );

  return (
    <ProsePage
      title="Glossary"
      toc={toc}
      intro={<p>Plain-language definitions of the terms and data values used on this site. Data vocabulary definitions are taken from the dataset.</p>}
    >
      <section aria-labelledby="concepts">
        <h2 id="concepts" tabIndex={-1} className="outline-none">
          Concepts
        </h2>
        <dl>{CONCEPTS.map(entry)}</dl>
      </section>
      {vocabTerms.map((g) => {
        const id = `group-${g.group.toLowerCase().replace(/\s+/g, '-')}`;
        return (
          <section key={g.group} aria-labelledby={id}>
            <h2 id={id} tabIndex={-1} className="outline-none">
              {g.group}
            </h2>
            <dl>{g.items.map(entry)}</dl>
          </section>
        );
      })}
      {!meta && state.status === 'loading' && <p role="status">Loading the data vocabulary…</p>}
      {state.status === 'error' && <p role="alert">The data vocabulary could not be loaded; the concepts above remain available.</p>}
    </ProsePage>
  );
}
