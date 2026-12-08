import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  Info,
} from 'lucide-react';
import { useReadyData, scoreLabel, vocabEntry, vocabLabel } from '../data/DataContext';
import { scoreKey, endpointHasCited } from '../data/model';
import type { Algorithm, Endpoint, Service, ServiceSource } from '../data/types';
import { ExternalAnchor, Md, highlight } from '../lib/markdown';
import { domainOf, formatDate } from '../lib/format';
import { isTypingTarget, useShortcutsEnabled, type NavState } from '../lib/hooks';
import { rememberEntry, recallEntry } from '../lib/returnContext';
import { FACET_ICONS, FUNCTION_ICONS, PROVIDER_ICONS, BADGE_ICONS } from '../visual/encodings';
import { GlossaryTerm, ScoreBadge, StatusChip, Tip, coverageText } from './primitives';
import { REPO_URL } from './Layout';
import { useToast } from './Toasts';

const ICON = { strokeWidth: 1.75, 'aria-hidden': true } as const;

export interface PrevNext {
  prev?: Service;
  next?: Service;
  index: number;
  total: number;
}

export function reportIssueUrl(s: Service, datasetVersion: string, endpointId?: string): string {
  const p = new URLSearchParams({
    template: 'inaccurate-assessment.yml',
    title: `Assessment: ${s.name}`,
    'service-id': s.id,
    'service-name': s.name,
    'dataset-version': datasetVersion,
  });
  if (endpointId) p.set('endpoint-id', endpointId);
  return `${REPO_URL}/issues/new?${p.toString()}`;
}

function H({ level, children, id, className }: { level: number; children: ReactNode; id?: string; className?: string }) {
  const Tag = `h${Math.min(level, 6)}` as 'h2';
  return (
    <Tag id={id} className={className} tabIndex={id ? -1 : undefined}>
      {children}
    </Tag>
  );
}

/** Collapses secondary prose after three lines with a labelled Show more control. */
function ClampText({ text, terms }: { text: string; terms?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setOverflow(el.scrollHeight > el.clientHeight + 2);
  }, [text]);
  return (
    <div>
      <div ref={ref} style={open ? undefined : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        <Md text={text} terms={terms} />
      </div>
      {(overflow || open) && (
        <button type="button" className="link mt-1 min-h-11 text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
          toast({ message: `Copied ${label}` });
        } catch {
          toast({ message: <span>Copy failed. Select and copy manually: <code className="select-all">{value}</code></span>, persist: true });
        }
      }}
    >
      {done ? <Check size={16} {...ICON} /> : <Copy size={16} {...ICON} />}
    </button>
  );
}

function AlgorithmRecords({ items }: { items: Algorithm[] }) {
  const { data } = useReadyData();
  const m = data.meta;
  const fn = (i: Algorithm) => {
    const Icon = FUNCTION_ICONS[i.function]!;
    return (
      <span className="inline-flex items-center gap-1">
        <Icon size={14} {...ICON} />
        {vocabLabel(m, 'algorithmFunctions', i.function)}
      </span>
    );
  };
  const form = (i: Algorithm) => (i.form ? vocabLabel(m, 'algorithmForms', i.form) : 'Not provided');
  const avail = (i: Algorithm) => (
    <span className="pill">
      {i.availability === 'planned' && <BADGE_ICONS.planned size={12} {...ICON} />}
      {i.availability === 'preview' && <BADGE_ICONS.preview size={12} {...ICON} />}
      {vocabLabel(m, 'algorithmAvailability', i.availability)}
    </span>
  );
  const enable = (i: Algorithm) => <span className="pill">{vocabLabel(m, 'algorithmEnablement', i.enablement)}</span>;
  const name = (i: Algorithm) => (
    <span className="inline-flex items-center gap-1">
      <code className="font-mono text-sm font-semibold" style={{ background: 'none', padding: 0 }}>
        {i.name}
      </code>
      <CopyButton value={i.name} label={`algorithm name ${i.name}`} />
    </span>
  );
  return (
    <div className="algo-container">
      <table className="algo-table">
        <caption className="sr-only">Documented post-quantum algorithm items</caption>
        <thead>
          <tr>
            <th scope="col">Algorithm</th>
            <th scope="col">Function</th>
            <th scope="col">Form</th>
            <th scope="col">Standard</th>
            <th scope="col">Availability</th>
            <th scope="col">Enablement</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i, n) => (
            <FragmentRows key={n}>
              <tr>
                <th scope="row" className="font-normal">{name(i)}</th>
                <td>{fn(i)}</td>
                <td>{form(i)}</td>
                <td>{i.standard ? <Md text={i.standard} /> : '—'}</td>
                <td>{avail(i)}</td>
                <td>{enable(i)}</td>
              </tr>
              {i.note && (
                <tr>
                  <td colSpan={6} className="pt-0 text-muted">
                    <span className="sr-only">Note on {i.name}: </span>
                    <Md text={i.note} />
                  </td>
                </tr>
              )}
            </FragmentRows>
          ))}
        </tbody>
      </table>
      <ul className="algo-stack" aria-label="Documented post-quantum algorithm items">
        {items.map((i, n) => (
          <li key={n} className="rounded-md border border-line p-3">
            <div>{name(i)}</div>
            <dl className="mt-1 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">Function</dt>
              <dd>{fn(i)}</dd>
              <dt className="text-muted">Form</dt>
              <dd>{form(i)}</dd>
              {i.standard && (
                <>
                  <dt className="text-muted">Standard</dt>
                  <dd><Md text={i.standard} /></dd>
                </>
              )}
              <dt className="text-muted">Availability</dt>
              <dd>{avail(i)}</dd>
              <dt className="text-muted">Enablement</dt>
              <dd>{enable(i)}</dd>
              {i.note && (
                <>
                  <dt className="text-muted">Note</dt>
                  <dd><Md text={i.note} /></dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FragmentRows({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function SourceItem({ title, url, role }: { title: string; url: string; role?: 'cited' | 'checked' }) {
  return (
    <li className="flex flex-wrap items-start gap-x-2 gap-y-1 text-sm">
      <span className="min-w-0 flex-1">
        <ExternalAnchor href={url}>
          <Md text={title} />
        </ExternalAnchor>
        <span className="ml-2 text-xs text-muted">{domainOf(url)}</span>
      </span>
      {role === 'cited' && (
        <span className="pill" style={{ background: 'var(--accent-subtle)', borderColor: 'var(--accent)' }} title="Supports the finding">
          Cited
        </span>
      )}
      {role === 'checked' && (
        <span className="pill" style={{ background: 'transparent', borderColor: 'var(--border-strong)' }} title="Reviewed; no post-quantum content found">
          Checked
        </span>
      )}
    </li>
  );
}

function EndpointSources({ e }: { e: Endpoint }) {
  const { data } = useReadyData();
  const cited = e.sources.filter((s) => s.role === 'cited');
  const checked = e.sources.filter((s) => s.role === 'checked');
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">Sources</p>
      {cited.length > 0 ? (
        <ul className="grid gap-1.5">{cited.map((s, i) => <SourceItem key={i} {...s} />)}</ul>
      ) : (
        <p className="text-sm text-muted">
          Only checked sources recorded for this endpoint. Checked: {vocabEntry(data.meta, 'sourceRoles', 'checked')?.description}
        </p>
      )}
      {checked.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted">{cited.length ? 'Also reviewed' : 'Reviewed'}</p>
          <ul className="mt-1 grid gap-1.5">{checked.map((s, i) => <SourceItem key={i} {...s} />)}</ul>
        </div>
      )}
      {e.sourcesNote && (
        <p className="text-sm text-muted">
          Source note: <Md text={e.sourcesNote} />
        </p>
      )}
      <p className="text-xs text-muted">
        A cited source supports the recorded finding (which may concern classical algorithms or a limitation); it is not by
        itself proof of post-quantum support.
      </p>
    </div>
  );
}

export function withoutEndpoint(search: string): string {
  const sp = new URLSearchParams(search);
  sp.delete('endpoint');
  const qs = sp.toString().replace(/%2C/g, ',');
  return qs ? `?${qs}` : '';
}

function ProviderInfo({ e, service, parents }: { e: Endpoint; service: Service; parents: string[] }) {
  const { data, idx } = useReadyData();
  const location = useLocation();
  const p = e.readiness.provider;
  if (!p) return null;
  const Icon = PROVIDER_ICONS[p.kind]!;
  const other = p.serviceId ? idx.byId.get(p.serviceId) : undefined;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-sm">
      <Icon size={16} {...ICON} />
      <span>{vocabLabel(data.meta, 'providerKinds', p.kind)}</span>
      {other && (
        <>
          :{' '}
          <Link
            to={{ pathname: `/services/${other.id}`, search: withoutEndpoint(location.search) }}
            state={{ fromResults: true, parents: [...parents, service.id] } satisfies NavState}
            className="link font-medium"
          >
            {other.name}
          </Link>
        </>
      )}
    </p>
  );
}

function EndpointCard({
  e,
  n,
  service,
  open,
  onToggle,
  level,
  terms,
  parents,
}: {
  e: Endpoint;
  n: number;
  service: Service;
  open: boolean;
  onToggle: () => void;
  level: number;
  terms?: string[];
  parents: string[];
}) {
  const { data } = useReadyData();
  const key = scoreKey(e.score);
  const functions = Array.from(new Set((e.algorithms.items ?? []).map((i) => i.function)));
  const bodyId = `ep-body-${e.id}`;
  const statusBlock = (
    <div className="flex flex-wrap items-center gap-2">
      <ScoreBadge score={e.score} size="md" />
      <StatusChip status={e.readiness.status} withTooltip />
      {e.readiness.qualifier && (
        <span className="text-sm">
          <span className="text-muted">Qualifier: </span>
          <Md text={e.readiness.qualifier} terms={terms} />
        </span>
      )}
    </div>
  );
  const parts = e.readiness.parts && (
    <ul className="grid gap-1 text-sm" aria-label="Scopes">
      {e.readiness.parts.map((p, i) => (
        <li key={i} className="flex flex-wrap items-center gap-2">
          <Md text={p.scope} />: <StatusChip status={p.status} />
        </li>
      ))}
    </ul>
  );
  return (
    <li className="card scroll-mt-32" id={`endpoint-${e.id}`} data-endpoint-id={e.id}>
      <H level={level} className="m-0 text-base font-semibold">
        <button
          type="button"
          className="flex w-full items-start gap-2 rounded-[10px] p-3 text-left focus-ring-inset"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          data-endpoint-toggle={e.id}
        >
          <ChevronRight size={18} {...ICON} className="chevron mt-0.5 flex-none" />
          <span className="min-w-0 flex-1" style={{ overflowWrap: 'anywhere' }}>
            <span className="sr-only">Endpoint {n}: </span>
            <Md text={e.title} terms={terms} />
          </span>
        </button>
      </H>
      {!open && (
        <div className="grid gap-2 px-3 pb-3 pl-9">
          {statusBlock}
          {parts}
          {e.readiness.provider && <ProviderInfo e={e} service={service} parents={parents} />}
          {functions.length > 0 && (
            <p className="text-sm">
              <span className="text-muted">Documented algorithm functions: </span>
              {functions.map((f) => vocabLabel(data.meta, 'algorithmFunctions', f)).join(', ')}
            </p>
          )}
        </div>
      )}
      <div id={bodyId} hidden={!open} className="grid gap-3 px-3 pb-4 pl-9">
        {statusBlock}
        {e.score.rationale && (
          <p className="text-sm">
            <span className="font-medium">Score rationale: </span>
            <Md text={e.score.rationale} terms={terms} />
          </p>
        )}
        {key === 'unknown' && e.readiness.status === 'not-documented' && (
          <p className="text-sm text-muted">Not documented: the examined documentation does not mention post-quantum cryptography for this path. This is not a statement that it is unsupported.</p>
        )}
        {parts}
        {e.readiness.provider && <ProviderInfo e={e} service={service} parents={parents} />}
        <div className="text-sm">
          <p className="font-semibold">Protocols / TLS</p>
          <Md as="p" text={e.protocols} terms={terms} />
        </div>
        <div className="text-sm">
          <p className="font-semibold">PQC / hybrid algorithms</p>
          <Md as="p" text={e.algorithms.text} terms={terms} />
        </div>
        {e.algorithms.items && <AlgorithmRecords items={e.algorithms.items} />}
        {e.notes && (
          <div className="text-sm">
            <p className="font-semibold">Notes</p>
            <Md as="p" text={e.notes} terms={terms} />
          </div>
        )}
        <EndpointSources e={e} />
        <p className="text-xs text-muted">
          <a className="link" href={reportIssueUrl(service, data.meta.dataset.datasetVersion, e.id)} target="_blank" rel="noopener noreferrer">
            Report an issue with this endpoint<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </div>
    </li>
  );
}

function ServiceSourceItem({ src }: { src: ServiceSource }) {
  const { data } = useReadyData();
  if ('ref' in src) {
    const shared = data.meta.sharedReferences[src.ref];
    return (
      <li className="text-sm">
        {shared ? (
          <>
            <ExternalAnchor href={shared.url}>{shared.title}</ExternalAnchor>{' '}
            <span className="text-xs text-muted">[{src.ref}] {domainOf(shared.url)}</span>
          </>
        ) : (
          <span>[{src.ref}]</span>
        )}
        {src.note && (
          <span className="ml-1 text-muted">
            – <Md text={src.note} />
          </span>
        )}
      </li>
    );
  }
  let readable = src.url;
  try {
    const u = new URL(src.url);
    readable = `${u.hostname}${u.pathname}${u.hash}`;
  } catch {
    /* keep raw */
  }
  return (
    <li className="text-sm" style={{ overflowWrap: 'anywhere' }}>
      <ExternalAnchor href={src.url}>{readable}</ExternalAnchor>
      {src.note && (
        <span className="ml-1 text-muted">
          – <Md text={src.note} />
        </span>
      )}
    </li>
  );
}

export function ServiceDetails({
  service,
  presentation,
  onClose,
  backLabel,
  prevNext,
  onNavigate,
  outsideResults,
  terms,
  targetEndpoint,
  matchingEndpoints,
  originCategory,
  scrollContainer,
}: {
  service: Service;
  presentation: 'panel' | 'drawer' | 'page' | 'standalone';
  onClose: () => void;
  backLabel: string;
  prevNext: PrevNext | null;
  onNavigate: (s: Service) => void;
  outsideResults: boolean;
  terms: string[];
  targetEndpoint?: string;
  matchingEndpoints: string[];
  originCategory?: string;
  scrollContainer?: HTMLElement | null;
}) {
  const { data, idx } = useReadyData();
  const location = useLocation();
  const nav = (location.state as NavState | null) ?? {};
  const parents = nav.parents ?? [];
  const toast = useToast();
  const shortcuts = useShortcutsEnabled();
  const [copied, setCopied] = useState(false);
  const headingRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const base = presentation === 'page' || presentation === 'standalone' ? 1 : 2;
  const key = scoreKey(service.pqc.score);
  const cov = coverageText(service);
  const d = data.meta.dataset;
  const unknownEndpoint = targetEndpoint && !service.endpoints.some((e) => e.id === targetEndpoint);

  const initialOpen = useMemo(() => {
    const remembered = recallEntry(location.key)?.expanded;
    if (remembered) return new Set(remembered);
    const set = new Set<string>();
    if (service.endpoints.length <= 3) service.endpoints.forEach((e) => set.add(e.id));
    matchingEndpoints.forEach((id) => set.add(id));
    if (targetEndpoint) set.add(targetEndpoint);
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.id, location.key]);
  const [openSet, setOpenSet] = useState<Set<string>>(initialOpen);
  useEffect(() => setOpenSet(initialOpen), [initialOpen]);
  useEffect(() => {
    rememberEntry(location.key, { expanded: [...openSet] });
  }, [openSet, location.key]);

  // Focus the heading when the service changes; scroll to a targeted endpoint.
  useEffect(() => {
    const target = targetEndpoint && document.getElementById(`endpoint-${targetEndpoint}`);
    if (target) {
      target.scrollIntoView({ block: 'start' });
      target.querySelector<HTMLElement>('[data-endpoint-toggle]')?.focus({ preventScroll: true });
    } else {
      document.getElementById('details-heading')?.focus({ preventScroll: presentation === 'panel' });
    }
  }, [service.id, targetEndpoint, presentation]);

  // Compact sticky header once the main heading scrolls away.
  useEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setStuck(!entry!.isIntersecting), {
      root: scrollContainer ?? null,
      rootMargin: presentation === 'standalone' || presentation === 'page' ? '-56px 0px 0px 0px' : '0px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, [scrollContainer, presentation, service.id]);

  // [ and ] move to the previous and next service.
  useEffect(() => {
    if (!prevNext || !shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e)) return;
      if (e.key === '[' && prevNext.prev) {
        e.preventDefault();
        onNavigate(prevNext.prev);
      } else if (e.key === ']' && prevNext.next) {
        e.preventDefault();
        onNavigate(prevNext.next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prevNext, onNavigate, shortcuts]);

  const shareUrl = `${window.location.origin}${window.location.pathname}#/services/${service.id}${location.search}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast({ message: 'Link copied', icon: <Check size={18} {...ICON} /> });
    } catch {
      toast({
        message: (
          <span>
            The link could not be copied automatically. Select it and copy it manually:{' '}
            <input readOnly value={shareUrl} className="input mt-1 w-full text-sm" aria-label="Assessment link" onFocus={(e) => e.currentTarget.select()} />
          </span>
        ),
        persist: true,
      });
    }
  };

  const toggle = (id: string) =>
    setOpenSet((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  };

  const openEndpoint = (id: string) => {
    setOpenSet((s) => new Set(s).add(id));
    requestAnimationFrame(() => {
      const el = document.getElementById(`endpoint-${id}`);
      el?.scrollIntoView({ block: 'start' });
      el?.querySelector<HTMLElement>('[data-endpoint-toggle]')?.focus({ preventScroll: true });
    });
  };

  const categoriesOrdered = originCategory && service.categories.includes(originCategory)
    ? [originCategory, ...service.categories.filter((c) => c !== originCategory)]
    : service.categories;

  const sections = [
    ['sec-endpoints', 'Readiness by endpoint'],
    ['sec-description', 'Description'],
    ['sec-connectivity', 'Connectivity'],
    ['sec-caveats', 'Caveats'],
    ['sec-sources', 'Connectivity sources'],
  ] as const;

  const backButton = (
    <button type="button" className="btn" onClick={onClose}>
      <ArrowLeft size={18} {...ICON} />
      {backLabel}
    </button>
  );

  return (
    <article className="details-content grid gap-5" aria-labelledby="details-heading" key={service.id}>
      {stuck && (
        <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 border-b border-line bg-raised px-4 py-1 no-print" style={presentation === 'standalone' || presentation === 'page' ? { top: 56 } : undefined}>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={backLabel}>
            <ArrowLeft size={18} {...ICON} />
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{service.name}</span>
          <ScoreBadge score={service.pqc.score} size="sm" />
        </div>
      )}
      <div className="grid gap-2 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {backButton}
          <button type="button" className="btn" onClick={copyLink}>
            {copied ? <Check size={18} {...ICON} /> : <Copy size={18} {...ICON} />}
            Copy link
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {prevNext && (
            <>
              <button type="button" className="btn" disabled={!prevNext.prev} onClick={() => prevNext.prev && onNavigate(prevNext.prev)}>
                <ChevronLeft size={18} {...ICON} /> Previous
                <span className="sr-only"> service</span>
              </button>
              <button type="button" className="btn" disabled={!prevNext.next} onClick={() => prevNext.next && onNavigate(prevNext.next)}>
                Next<span className="sr-only"> service</span> <ChevronRight size={18} {...ICON} />
              </button>
              <span className="text-sm text-muted tabular">
                Service {prevNext.index + 1} of {prevNext.total}
              </span>
            </>
          )}
          <a className="btn" href={reportIssueUrl(service, d.datasetVersion)} target="_blank" rel="noopener noreferrer">
            <Flag size={18} {...ICON} /> Report issue<span className="sr-only"> with this assessment (opens in a new tab)</span>
          </a>
        </div>
        {outsideResults && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Info size={16} {...ICON} /> Outside current results: this service does not match your current search or filters.
          </p>
        )}
      </div>

      <header className="grid gap-2" ref={headingRef}>
        <H level={base} id="details-heading" className="outline-none" >
          <span style={{ overflowWrap: 'anywhere' }}>{highlight(service.name, terms)}</span>
        </H>
        <p className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
          {categoriesOrdered.map((c, i) => (
            <span key={c}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <Link to={`/?cat=${c}`} className="link">
                {idx.categoryById.get(c)?.name ?? c}
              </Link>
            </span>
          ))}
          {service.lifecycle === 'preview' && (
            <span className="pill ml-2">
              <BADGE_ICONS.preview size={12} {...ICON} /> Service preview
            </span>
          )}
        </p>
        <p className="text-sm">
          <ExternalAnchor href={service.url}>Azure product page</ExternalAnchor>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ScoreBadge score={service.pqc.score} size="lg" />
          <StatusChip status={service.pqc.status} withTooltip />
        </div>
        {cov ? (
          <p className="text-sm font-medium">
            {cov.main}
            {cov.incomplete ? '; remaining endpoints unscored' : ''}.
          </p>
        ) : (
          <p className="text-sm font-medium">
            {key === 'unknown'
              ? `Unknown: not enough evidence to assign a score. ${service.pqc.score.coverage.scored} of ${service.pqc.score.coverage.relevant} relevant endpoints have a numeric score.`
              : 'Not applicable: a quantum-readiness score is irrelevant for this service. This is not a security guarantee.'}
          </p>
        )}
        <div className="prose grid gap-2 text-[0.9375rem]">
          <p>
            <span className="font-semibold">Score rationale: </span>
            <Md text={service.pqc.score.rationale} terms={terms} />
          </p>
          <p>
            <span className="font-semibold">PQC summary: </span>
            <Md text={service.pqc.summary} terms={terms} />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Endpoint scores">
          {service.endpoints.map((e, i) => {
            const k = scoreKey(e.score);
            const label = scoreLabel(data.meta, k);
            return (
              <Tip key={e.id} content={`${e.title.slice(0, 140)}${e.title.length > 140 ? '…' : ''} – ${label}`}>
                <button
                  type="button"
                  className="endpoint-square-lg score-fill"
                  data-score={k}
                  aria-label={`Endpoint ${i + 1}: ${label}. Show endpoint`}
                  onClick={() => openEndpoint(e.id)}
                >
                  <span aria-hidden="true">{i + 1}</span>
                </button>
              </Tip>
            );
          })}
        </div>
      </header>

      <nav aria-label="Jump to section" className="flex flex-wrap gap-1 no-print">
        {sections.map(([id, label]) => (
          <button key={id} type="button" className="btn btn-ghost px-2 text-sm" onClick={() => jumpTo(id)}>
            {label}
          </button>
        ))}
      </nav>

      {unknownEndpoint && (
        <p role="status" className="card p-3 text-sm">
          The endpoint “{targetEndpoint}” in this link does not exist for {service.name}. The endpoint list is shown below.
        </p>
      )}

      <section aria-labelledby="sec-endpoints" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <H level={base + 1} id="sec-endpoints" className="outline-none">
              Readiness by endpoint
            </H>
            <p className="text-sm text-muted">
              An <GlossaryTerm term="endpoint">endpoint</GlossaryTerm> is a communication path or cryptographic operation
              assessed here.
            </p>
          </div>
          {service.endpoints.length > 3 && (
            <div className="flex gap-1 no-print">
              <button type="button" className="btn btn-ghost text-sm" onClick={() => setOpenSet(new Set(service.endpoints.map((e) => e.id)))}>
                Expand all
              </button>
              <button type="button" className="btn btn-ghost text-sm" onClick={() => setOpenSet(new Set())}>
                Collapse all
              </button>
            </div>
          )}
        </div>
        <ol className="grid gap-2">
          {service.endpoints.map((e, i) => (
            <EndpointCard
              key={e.id}
              e={e}
              n={i + 1}
              service={service}
              open={openSet.has(e.id)}
              onToggle={() => toggle(e.id)}
              level={base + 2}
              terms={terms}
              parents={parents}
            />
          ))}
        </ol>
        <p className="text-sm text-muted">
          Configuration steps are not modelled in this dataset; see the cited sources.{' '}
          {service.endpoints.every((e) => !endpointHasCited(e)) && 'No endpoint of this service has a cited source; only checked sources are recorded.'}
        </p>
      </section>

      <section aria-labelledby="sec-description" className="grid gap-2">
        <H level={base + 1} id="sec-description" className="outline-none">
          Description
        </H>
        <div className="prose text-[0.9375rem]">
          <ClampText text={service.description} terms={terms} />
          {Object.entries(service.descriptionByCategory ?? {}).map(([cat, text]) => (
            <div key={cat} className="mt-2">
              <p className="text-sm font-semibold">In {idx.categoryById.get(cat)?.name ?? cat}:</p>
              <ClampText text={text} terms={terms} />
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="sec-connectivity" className="grid gap-2">
        <H level={base + 1} id="sec-connectivity" className="outline-none">
          Connectivity
        </H>
        <p className="text-sm text-muted">Where the service is reachable. This is context, not readiness evidence.</p>
        <dl className="grid gap-3">
          {data.meta.vocabularies.connectivityKinds
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((k) => {
              const facet = service.connectivity[k.id as keyof Service['connectivity']];
              if (!facet) return null;
              const Icon = FACET_ICONS[k.id]!;
              return (
                <div key={k.id} className="grid gap-1 border-b border-line pb-3">
                  <dt className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <Icon size={16} {...ICON} />
                    {k.label}
                    <span className="pill font-normal">{vocabLabel(data.meta, 'facetAvailability', facet.availability)}</span>
                  </dt>
                  <dd className="text-sm">
                    <ClampText text={facet.text} terms={terms} />
                  </dd>
                </div>
              );
            })}
        </dl>
      </section>

      <section aria-labelledby="sec-caveats" className="grid gap-2">
        <H level={base + 1} id="sec-caveats" className="outline-none">
          Caveats
        </H>
        <Md as="p" className="prose text-[0.9375rem]" text={service.caveats} terms={terms} />
      </section>

      <section aria-labelledby="sec-sources" className="grid gap-2">
        <H level={base + 1} id="sec-sources" className="outline-none">
          Connectivity sources
        </H>
        <ul className="grid gap-1.5">
          {service.sources.map((src, i) => (
            <ServiceSourceItem key={i} src={src} />
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted">
        Dataset: catalog retrieved <time dateTime={d.catalogRetrievedOn}>{formatDate(d.catalogRetrievedOn)}</time> · dataset{' '}
        {d.datasetVersion} · scoring {d.scoringVersion}
      </p>
      <p className="hidden text-xs print:block">
        Source: PQC-Azure (independent community project) <ExternalLink size={10} {...ICON} />
      </p>
    </article>
  );
}
