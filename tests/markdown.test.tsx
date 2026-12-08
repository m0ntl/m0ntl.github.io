import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tokenize, renderInline, safeHref } from '../src/lib/markdown';
import { realDataset } from './fixtures';

const refs = { PL: { title: 'Azure Private Link availability', url: 'https://learn.microsoft.com/azure/private-link/availability' } };
const html = (text: string) => renderToStaticMarkup(<>{renderInline(text, refs)}</>);

describe('inline Markdown renderer', () => {
  it('renders code spans, bold, italic and https links', () => {
    expect(html('use `X25519MLKEM768` now')).toBe('use <code>X25519MLKEM768</code> now');
    expect(html('**bold** and *italic*')).toBe('<strong>bold</strong> and <em>italic</em>');
    const link = html('[docs](https://learn.microsoft.com/a)');
    expect(link).toContain('href="https://learn.microsoft.com/a"');
    expect(link).toContain('target="_blank"');
    expect(link).toContain('rel="noopener noreferrer"');
    expect(link).toContain('(opens in a new tab)');
  });

  it('resolves shared [LABEL] references and leaves unknown labels literal', () => {
    const out = html('see [PL] and [ZZ]');
    expect(out).toContain('href="https://learn.microsoft.com/azure/private-link/availability"');
    expect(out).toContain('[ZZ]');
  });

  it('keeps <region>-style placeholders literal and never interprets HTML', () => {
    const { container } = render(<p>{renderInline('host <region>.example <b>x</b> <script>alert(1)</script>', refs)}</p>);
    expect(container.textContent).toBe('host <region>.example <b>x</b> <script>alert(1)</script>');
    expect(container.querySelector('b, script')).toBeNull();
  });

  it('drops javascript: and data: URLs but keeps the link text', () => {
    const out = html('[click](javascript:alert(1)) [img](data:text/html,x)');
    expect(out).not.toContain('href');
    expect(out).toContain('click');
    expect(safeHref('javascript:alert(1)')).toBeNull();
  });

  it('does not treat wildcard asterisks as italics', () => {
    const t = tokenize('default *.azurefd.net domains and Microsoft.* endpoints', refs);
    expect(t.every((x) => x.type === 'text')).toBe(true);
  });

  it('renders every text field in the dataset without throwing', () => {
    const data = realDataset();
    const realRefs = data.meta.sharedReferences;
    let n = 0;
    const visit = (v: unknown, key = ''): void => {
      if (typeof v === 'string') {
        if (['url', 'id', '$schema', 'schemaVersion', 'serviceId', 'ref'].includes(key)) return;
        renderToStaticMarkup(<>{renderInline(v, realRefs)}</>);
        n++;
      } else if (Array.isArray(v)) v.forEach((x) => visit(x, key));
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => visit(x, k));
    };
    visit(data.services);
    expect(n).toBeGreaterThan(5000);
  });
});
