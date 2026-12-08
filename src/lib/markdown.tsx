// Purpose-built inline Markdown renderer for the verbatim data text (Design.md §12).
// Supports exactly: `code`, **bold**, *italic*, [text](http(s)://…) links and [LABEL] shared
// references. Everything else is literal text (including <region>-style placeholders).
// Produces React nodes; never interprets HTML.
import { Fragment, createContext, useContext, type ReactNode } from 'react';
import { ExternalLink as ExternalIcon } from 'lucide-react';

export type SharedRefs = Record<string, { title: string; url: string }>;

export const MarkdownContext = createContext<{ refs: SharedRefs }>({ refs: {} });

export type Token =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; children: Token[] }
  | { type: 'italic'; children: Token[] }
  | { type: 'link'; href: string; children: Token[] }
  | { type: 'ref'; label: string; title: string; href: string };

const LINK_RE = /^\[([^\]\n]+)\]\(([^)\s]*)\)/;
const REF_RE = /^\[([A-Z][A-Z0-9]*)\](?!\()/;
const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

export function safeHref(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Finds the closing single `*` for an italic span starting at `start` (the opening `*`). */
function findItalicEnd(s: string, start: number): number {
  for (let j = start + 2; j < s.length && j - start < 200; j++) {
    const c = s[j];
    if (c === '\n' || c === '`') return -1;
    if (c === '*') {
      if (s[j + 1] === '*') return -1;
      if (isWordChar(s[j - 1]) && !isWordChar(s[j + 1])) return j;
      return -1;
    }
  }
  return -1;
}

export function tokenize(input: string, refs: SharedRefs): Token[] {
  const out: Token[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ type: 'text', text: buf });
    buf = '';
  };
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    const rest = input.slice(i);
    if (ch === '`') {
      const end = input.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: 'code', text: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: 'bold', children: tokenize(input.slice(i + 2, end), refs) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '*' && !isWordChar(input[i - 1]) && isWordChar(input[i + 1])) {
      const end = findItalicEnd(input, i);
      if (end > 0) {
        flush();
        out.push({ type: 'italic', children: tokenize(input.slice(i + 1, end), refs) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const link = LINK_RE.exec(rest);
      if (link) {
        flush();
        const href = safeHref(link[2]!);
        const children = tokenize(link[1]!, refs);
        // Unsafe schemes (javascript:, data:, …) keep only their visible text.
        if (href) out.push({ type: 'link', href, children });
        else out.push(...children);
        i += link[0].length;
        continue;
      }
      const ref = REF_RE.exec(rest);
      const shared = ref ? refs[ref[1]!] : undefined;
      if (ref && shared && safeHref(shared.url)) {
        flush();
        out.push({ type: 'ref', label: ref[1]!, title: shared.title, href: safeHref(shared.url)! });
        i += ref[0].length;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  flush();
  return out;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Wraps case-insensitive occurrences of the terms in <mark> without altering the text. */
export function highlight(text: string, terms: string[] | undefined, keyPrefix = 'h'): ReactNode {
  if (!terms || terms.length === 0) return text;
  const re = new RegExp(`(${terms.filter(Boolean).map(escapeRe).join('|')})`, 'gi');
  const parts = text.split(re);
  if (parts.length === 1) return text;
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={`${keyPrefix}${i}`} className="mark">
        {p}
      </mark>
    ) : (
      <Fragment key={`${keyPrefix}${i}`}>{p}</Fragment>
    ),
  );
}

export function ExternalAnchor({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const safe = safeHref(href);
  if (!safe) return <>{children}</>;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className={className ?? 'link'}>
      {children}
      <ExternalIcon aria-hidden="true" className="ml-0.5 inline h-3 w-3 align-baseline" strokeWidth={1.75} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function renderTokens(tokens: Token[], terms: string[] | undefined, key: string): ReactNode[] {
  return tokens.map((t, i) => {
    const k = `${key}.${i}`;
    switch (t.type) {
      case 'text':
        return <Fragment key={k}>{highlight(t.text, terms, k)}</Fragment>;
      case 'code':
        return <code key={k}>{highlight(t.text, terms, k)}</code>;
      case 'bold':
        return <strong key={k}>{renderTokens(t.children, terms, k)}</strong>;
      case 'italic':
        return <em key={k}>{renderTokens(t.children, terms, k)}</em>;
      case 'link':
        return (
          <ExternalAnchor key={k} href={t.href}>
            {renderTokens(t.children, terms, k)}
          </ExternalAnchor>
        );
      case 'ref':
        return (
          <ExternalAnchor key={k} href={t.href}>
            <abbr title={t.title}>[{t.label}]</abbr>
            <span className="sr-only"> {t.title}</span>
          </ExternalAnchor>
        );
    }
  });
}

export function renderInline(text: string, refs: SharedRefs, terms?: string[]): ReactNode[] {
  return renderTokens(tokenize(text, refs), terms, 'm');
}

/** Renders one inline-Markdown data field. */
export function Md({ text, terms, as: Tag = 'span', className }: {
  text: string;
  terms?: string[];
  as?: 'span' | 'p' | 'div';
  className?: string;
}) {
  const { refs } = useContext(MarkdownContext);
  return <Tag className={`md ${className ?? ''}`}>{renderInline(text, refs, terms)}</Tag>;
}
