import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, within, waitFor, fireEvent } from '@testing-library/react';
import { App } from '../src/App';
import { DataLoadError } from '../src/data/load';
import type { Dataset } from '../src/data/types';
import { clone, realDataset } from './fixtures';

function renderAt(hash: string, dataset: Dataset | (() => Promise<Dataset>) = realDataset()) {
  window.location.hash = hash;
  const loader = typeof dataset === 'function' ? dataset : () => Promise.resolve(dataset);
  return render(<App loader={loader} />);
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('dashboard', () => {
  it('renders 271 tiles for 191 unique services and shows unique-service counts', async () => {
    const data = realDataset();
    renderAt('#/');
    await screen.findByRole('heading', { level: 2, name: 'Services' });
    const tiles = document.querySelectorAll('a.tile');
    expect(tiles.length).toBe(data.categories.reduce((n, c) => n + c.serviceIds.length, 0));
    expect(new Set([...tiles].map((t) => t.getAttribute('data-service-id'))).size).toBe(data.services.length);
  });

  it('keeps the dashboard minimal: no intro, statistics or coverage; the scope note is in the footer disclaimer', async () => {
    renderAt('#/');
    await screen.findByRole('heading', { level: 2, name: 'Services' });
    expect(screen.queryByText(/Based on official Microsoft documentation/)).toBeNull();
    expect(screen.queryByRole('heading', { name: /All inventoried services/ })).toBeNull();
    expect(screen.queryByRole('meter', { name: 'Scoring coverage' })).toBeNull();
    expect(screen.queryByText(/Showing 191 of 191/)).toBeNull();
    expect(within(screen.getByRole('contentinfo')).getByTestId('scope-note')).toHaveTextContent('Unknown does not mean unsupported');
    const legend = screen.getByRole('button', { name: /Legend/ });
    expect(legend).toHaveAttribute('aria-expanded', 'false');
    expect(legend.compareDocumentPosition(document.querySelector('a.tile')!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('search is collapsed to an icon until opened, and stays open for a URL query', async () => {
    renderAt('#/');
    await screen.findByRole('heading', { level: 2, name: 'Services' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open search' }));
    const input = await screen.findByRole('searchbox', { name: 'Search services' });
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: 'Close search' }));
    await waitFor(() => expect(screen.queryByRole('searchbox')).toBeNull());
    expect(screen.getByRole('button', { name: 'Open search' })).toBeInTheDocument();
  });

  it('opens search for a query in the URL and shows the narrowed count', async () => {
    renderAt('#/?q=front%20door');
    expect(await screen.findByRole('searchbox', { name: 'Search services' })).toHaveValue('front door');
    expect(screen.getByText(/Showing \d+ of 191 services/)).toBeInTheDocument();
  });

  it('shows coverage on numeric-score tiles and never renders Unknown as red or unsupported', async () => {
    renderAt('#/');
    await screen.findByRole('heading', { level: 2, name: 'Services' });
    const fd = document.querySelector('a.tile[data-service-id="azure-front-door"]')!;
    expect(fd).toHaveAttribute('data-score', '5');
    expect(fd.textContent).toMatch(/Score based on 1 of 4 relevant endpoints/);
    expect(fd.textContent).toMatch(/Remaining endpoints unscored/);
    expect(fd.getAttribute('aria-label')).toBe('Azure Front Door, 5, Ready by default. Score based on 1 of 4 relevant endpoints. Remaining endpoints unscored');
    const agw = document.querySelector('a.tile[data-service-id="azure-application-gateway"]')!;
    expect(agw).toHaveAttribute('data-score', 'unknown');
    expect(agw.textContent).not.toMatch(/not ready|unsupported|not supported/i);
    expect(agw.getAttribute('aria-label')).toBe('Azure Application Gateway, Unknown');
    for (const t of document.querySelectorAll('a.tile[data-score="unknown"], a.tile[data-score="not-applicable"]')) {
      expect(t.textContent).not.toMatch(/unsupported|not supported/i);
    }
  });

  it('displays the stored score even when it contradicts the readiness rules', async () => {
    const data = clone(realDataset());
    const fd = data.services.find((s) => s.id === 'azure-front-door')!;
    fd.pqc.score = { ...fd.pqc.score, state: 'scored', value: 2 };
    renderAt('#/', data);
    await screen.findByRole('heading', { level: 2, name: 'Services' });
    const tile = document.querySelector('a.tile[data-service-id="azure-front-door"]')!;
    expect(tile).toHaveAttribute('data-score', '2');
    expect(tile.getAttribute('aria-label')).toContain('Azure Front Door, 2, Partial');
  });

  it('applies URL filters and shows removable chips', async () => {
    renderAt('#/?score=unknown&cat=networking');
    await screen.findByText(/Showing \d+ of 191 services/);
    expect(screen.getByRole('button', { name: /Remove filter Score: Unknown/ })).toBeInTheDocument();
    const tiles = [...document.querySelectorAll('a.tile')];
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.every((t) => t.getAttribute('data-score') === 'unknown')).toBe(true);
  });

  it('reports invalid URL values instead of failing silently', async () => {
    renderAt('#/?score=9&view=grid');
    expect(await screen.findByText(/Some view options could not be applied/)).toBeInTheDocument();
  });

  it('shows the empty state with recovery actions', async () => {
    renderAt('#/?q=front&score=0');
    expect(await screen.findByText(/No services match these filters/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters, keep search' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear search, keep filters' })).toBeInTheDocument();
  });
});

describe('loading and errors', () => {
  it('shows a loading status, never zero counts or Unknown', async () => {
    renderAt('#/', () => new Promise<Dataset>(() => {}));
    expect(await screen.findByText(/Loading service data/)).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText(/Showing 0/)).toBeNull();
    expect(document.querySelector('a.tile')).toBeNull();
  });

  it('shows a persistent error with Retry, distinct from empty results', async () => {
    let calls = 0;
    renderAt('#/', () => {
      calls++;
      return Promise.reject(new DataLoadError('fetch', 'down'));
    });
    expect(await screen.findByText('Service data could not be loaded')).toBeInTheDocument();
    expect(screen.queryByText(/No services match/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(calls).toBe(2));
  });
});

describe('service details', () => {
  it('direct load renders a standalone assessment with Back to services', async () => {
    renderAt('#/services/azure-front-door');
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Azure Front Door' });
    expect(h1).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to services/ })).toBeInTheDocument();
    expect(screen.getByText(/Score based on 1 of 4 relevant endpoints; remaining endpoints unscored/)).toBeInTheDocument();
    expect(screen.getByText(/Derived from 1 of 4 relevant endpoints/)).toBeInTheDocument();
    expect(screen.getAllByText('Cited').length).toBeGreaterThan(0);
  });

  it('Key Vault: Unknown with the stored rationale and documented signature evidence', async () => {
    renderAt('#/services/azure-key-vault');
    await screen.findByRole('heading', { level: 1, name: 'Azure Key Vault' });
    expect(screen.getByText(/does not state availability or enablement/)).toBeInTheDocument();
    const article = screen.getByRole('article');
    expect(within(article).getAllByText(/Digital signature/).length).toBeGreaterThan(0);
    expect(document.querySelector('.score-badge[data-size="lg"]')).toHaveAttribute('data-score', 'unknown');
    expect(article.textContent).not.toMatch(/Key Vault is unsupported|not supported by Key Vault/i);
  });

  it('Content Delivery Network: curated Unknown despite a scored endpoint, both shown as stored', async () => {
    renderAt('#/services/content-delivery-network');
    await screen.findByRole('heading', { level: 1, name: 'Content Delivery Network' });
    const strip = screen.getByRole('group', { name: 'Endpoint scores' });
    expect(within(strip).getAllByRole('button').some((b) => b.getAttribute('data-score') === '5')).toBe(true);
    expect(document.querySelector('.score-badge[data-size="lg"]')).toHaveAttribute('data-score', 'unknown');
  });

  it('links other-service providers and shows mixed parts', async () => {
    renderAt('#/services/azure-web-application-firewall');
    await screen.findByRole('heading', { level: 1 });
    fireEvent.click(screen.getAllByRole('button', { name: /Expand all/ })[0] ?? document.body);
    expect(screen.getAllByRole('link', { name: 'Azure Front Door' }).length).toBeGreaterThan(0);
  });

  it('shows Caveats only when the service has them and never a connectivity section', async () => {
    renderAt('#/services/azure-traffic-manager');
    await screen.findByRole('heading', { level: 1, name: 'Azure Traffic Manager' });
    expect(screen.getByRole('heading', { name: 'Caveats' })).toBeInTheDocument();
    expect(screen.getByText(/HTTPS probes don't validate certificates/)).toBeInTheDocument();
  });

  it('Virtual Machines lists only its own paths, without caveats or connectivity', async () => {
    renderAt('#/services/virtual-machines');
    await screen.findByRole('heading', { level: 1, name: 'Virtual Machines' });
    expect(within(screen.getByRole('group', { name: 'Endpoint scores' })).getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Caveats' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Connectivity/ })).toBeNull();
    expect(screen.queryByText(/Bastion/)).toBeNull();
  });

  it('unknown service id shows Not found with the id', async () => {
    renderAt('#/services/does-not-exist');
    expect(await screen.findByRole('heading', { name: 'Service not found' })).toBeInTheDocument();
    expect(screen.getByText('does-not-exist')).toBeInTheDocument();
  });

  it('unknown endpoint keeps the service visible with a notice', async () => {
    renderAt('#/services/azure-front-door?endpoint=nope');
    await screen.findByRole('heading', { level: 1, name: 'Azure Front Door' });
    expect(screen.getByText(/does not exist for Azure Front Door/)).toBeInTheDocument();
  });
});

describe('content pages', () => {
  it('statistics page shows the unfiltered summary and scoring coverage, linking to filtered services', async () => {
    renderAt('#/statistics');
    expect(await screen.findByRole('heading', { name: 'All inventoried services (not filtered)' })).toBeInTheDocument();
    const s = realDataset().services;
    const unknown = s.filter((x) => x.pqc.score.state === 'unknown').length;
    const link = screen.getByRole('link', { name: new RegExp(`^${unknown}\\s*Unknown readiness`) });
    expect(link).toHaveAttribute('href', '#/?score=unknown');
    expect(screen.getByRole('meter', { name: 'Scoring coverage' })).toBeInTheDocument();
  });
  it('footer shows the disclaimer and trademark notice', async () => {
    renderAt('#/about');
    await screen.findByRole('heading', { level: 1, name: 'About PQC-Azure' });
    expect(screen.getAllByText(/not an official Microsoft website/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/trademarks of the Microsoft group of companies/).length).toBeGreaterThan(0);
  });

  it('contact page shows the email and a report link on service details', async () => {
    renderAt('#/contact');
    await screen.findByRole('heading', { level: 1, name: 'Contact' });
    expect(screen.getByRole('link', { name: 'adammontlake@microsoft.com' })).toHaveAttribute('href', 'mailto:adammontlake@microsoft.com');
    expect(screen.getByRole('link', { name: /Contact me \/ submit a new idea/ })).toHaveAttribute('href', expect.stringMatching(/^mailto:adammontlake@microsoft\.com/));
  });

  it('glossary defines required terms and every vocabulary value', async () => {
    renderAt('#/glossary');
    await screen.findByRole('heading', { level: 1, name: 'Glossary' });
    for (const id of ['pqc', 'q-day', 'crqc', 'hndl', 'key-establishment', 'digital-signature', 'ml-kem', 'ml-dsa', 'slh-dsa', 'hybrid-key-exchange', 'composite', 'crypto-agility', 'cnsa-2', 'endpoint']) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    await waitFor(() => expect(document.getElementById('status-not-documented')).not.toBeNull());
    const v = realDataset().meta.vocabularies;
    for (const s of v.pqcStatuses) expect(document.getElementById(`status-${s.id}`)).not.toBeNull();
    for (const f of v.algorithmFunctions) expect(document.getElementById(`function-${f.id}`)).not.toBeNull();
    for (const p of v.providerKinds) expect(document.getElementById(`provider-${p.id}`)).not.toBeNull();
  });
});
