import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const resultsHeading = (page: Page) => page.getByRole('heading', { level: 2, name: 'Services', exact: true });

const pages = [
  { name: 'dashboard', hash: '#/', ready: 'Expand all' },
  { name: 'statistics', hash: '#/statistics', ready: 'All inventoried services (not filtered)' },
  { name: 'service details', hash: '#/services/azure-front-door', ready: 'Readiness by endpoint' },
  { name: 'methodology', hash: '#/methodology', ready: 'Worked examples' },
  { name: 'glossary', hash: '#/glossary', ready: 'Concepts' },
  { name: 'contact', hash: '#/contact', ready: 'Report a bug or a mistake' },
];

for (const scheme of ['light', 'dark'] as const) {
  for (const p of pages) {
    test(`axe: ${p.name} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(`/${p.hash}`);
      await expect(page.getByText(p.ready).first()).toBeVisible();
      const results = await new AxeBuilder({ page: page as never }).withTags(TAGS).analyze();
      const summary = results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help} — ${v.nodes[0]?.target.join(' ')}`);
      expect(summary).toEqual([]);
    });
  }
}

test('axe: docked details panel over the dashboard', async ({ page }) => {
  await page.goto('/#/');
  await page.locator('a.tile[data-service-id="azure-key-vault"]').first().click();
  await expect(page.getByRole('complementary', { name: /Assessment/ })).toBeVisible();
  const results = await new AxeBuilder({ page: page as never }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
});

test('reduced motion: tiles do not move or animate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/');
  const tile = page.locator('a.tile').first();
  await tile.hover();
  const t = await tile.evaluate((el) => ({ transform: getComputedStyle(el).transform, duration: getComputedStyle(el).transitionDuration }));
  expect(t.transform === 'none' || t.transform === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true);
  expect(t.duration.split(',').every((d) => parseFloat(d) === 0)).toBe(true);
});

test('no runtime requests leave the site origin', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173/') && !r.url().startsWith('data:')) external.push(r.url());
  });
  await page.goto('/#/');
  await expect(resultsHeading(page)).toBeVisible();
  await page.goto('/#/statistics');
  await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();
  await page.goto('/#/methodology');
  await expect(page.getByRole('heading', { level: 1, name: 'Methodology' })).toBeVisible();
  expect(external).toEqual([]);
});

test.describe('error states', () => {
  test('failed fetch shows a persistent error with Retry that recovers', async ({ page }) => {
    let fail = true;
    await page.route('**/data/services.json', (route) => (fail ? route.abort() : route.continue()));
    await page.goto('/#/');
    await expect(page.getByText('Service data could not be loaded')).toBeVisible();
    await expect(page.locator('a.tile')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Methodology' }).first()).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: /Retry/ }).click();
    await expect(resultsHeading(page)).toBeVisible();
  });

  test('unsupported schema is reported, not rendered', async ({ page }) => {
    await page.route('**/data/meta.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      await route.fulfill({ response: res, json: { ...json, schemaVersion: '3.0.0' } });
    });
    await page.goto('/#/');
    await expect(page.getByText('Service data could not be loaded')).toBeVisible();
    await expect(page.getByText(/schema version this site does not support/)).toBeVisible();
  });

  test('malformed data is reported', async ({ page }) => {
    await page.route('**/data/services.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"oops":' }));
    await page.goto('/#/');
    await expect(page.getByText(/data files are malformed/)).toBeVisible();
  });

  test('blocked storage keeps the site usable and says so', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
      Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('denied'); } });
    });
    await page.goto('/#/');
    await expect(resultsHeading(page)).toBeVisible();
    await expect(page.getByText(/Preferences cannot be saved/)).toBeVisible();
  });

  test('clipboard denial offers a manual copy instead of claiming success', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
    });
    await page.goto('/#/services/azure-front-door');
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByText(/could not be copied automatically/)).toBeVisible();
    await expect(page.getByLabel('Assessment link')).toHaveValue(/#\/services\/azure-front-door/);
    await expect(page.getByText('Link copied')).toHaveCount(0);
  });
});

test('performance: 500 synthetic services filter and search within 100 ms', async ({ page }) => {
  const real = (await (await page.request.get('/data/services.json')).json()) as { id: string; name: string; categories: string[] }[];
  const services = Array.from({ length: 500 }, (_, i) => {
    const s = structuredClone(real[i % real.length]!);
    if (i >= real.length) {
      s.id = `${s.id}-copy-${i}`;
      s.name = `${s.name} copy ${i}`;
    }
    return s;
  });
  const categories = (await (await page.request.get('/data/categories.json')).json()) as { categories: { id: string; serviceIds: string[] }[] };
  for (const c of categories.categories) c.serviceIds = services.filter((s) => s.categories.includes(c.id)).map((s) => s.id);
  await page.route('**/data/services.json', (route) => route.fulfill({ json: services }));
  await page.route('**/data/categories.json', (route) => route.fulfill({ json: categories }));
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Open search' }).click();
  await page.getByLabel('Search services').fill('a');
  await expect(page.getByText(/of 500 services/).first()).toBeVisible();
  await page.getByLabel('Search services').fill('');
  const timings = await page.evaluate(async () => {
    const input = document.getElementById('service-search') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const measure = async (value: string) => {
      const t0 = performance.now();
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    };
    const out: number[] = [];
    for (const q of ['a', 'az', 'azure', 'front', 'ml-kem', '']) out.push(await measure(q));
    return out;
  });
  console.log('500-service search update times (ms):', timings.map((t) => t.toFixed(1)).join(', '));
  expect(Math.max(...timings.slice(1, -1))).toBeLessThan(100);
});

test('screenshots for review', async ({ page }) => {
  test.setTimeout(180_000);
  mkdirSync('e2e/screenshots', { recursive: true });
  const shots: [string, number, number, string, 'light' | 'dark'][] = [];
  for (const w of [320, 375, 768, 1024, 1280, 1440]) {
    shots.push([`dashboard-${w}-light`, w, 900, '#/', 'light'], [`dashboard-${w}-dark`, w, 900, '#/', 'dark']);
  }
  shots.push(
    ['dashboard-compact', 1440, 900, '#/?density=compact', 'light'],
    ['dashboard-overview', 1440, 900, '#/?density=overview', 'light'],
    ['table-1440', 1440, 900, '#/?view=table', 'light'],
    ['table-375', 375, 900, '#/?view=table', 'dark'],
    ['details-key-vault-1440', 1440, 900, '#/services/azure-key-vault', 'light'],
    ['details-key-vault-375', 375, 900, '#/services/azure-key-vault', 'dark'],
    ['zoom-200-640', 640, 450, '#/', 'light'],
    ['dashboard-search-1440', 1440, 900, '#/?q=front', 'light'],
    ['statistics-1440', 1440, 900, '#/statistics', 'light'],
    ['statistics-375', 375, 900, '#/statistics', 'dark'],
  );
  for (const [name, w, h, hash, scheme] of shots) {
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto(`/${hash}`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `e2e/screenshots/${name}.png` });
  }
  // Docked panel with the Azure Local endpoint that has 10 algorithm items (stacked records in a 560 px panel).
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#/?q=azure%20local');
  await page.locator('a.tile[data-service-id="azure-local"]').first().click();
  const panel = page.getByRole('complementary', { name: /Assessment/ });
  await panel.getByRole('button', { name: 'Expand all' }).click().catch(() => {});
  await expect(panel.locator('.algo-stack').first()).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'e2e/screenshots/details-azure-local-docked.png', fullPage: false });
});
